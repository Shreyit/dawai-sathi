import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const server = fileURLToPath(new URL('../mcp/server.mjs', import.meta.url))

async function startClient(path) {
  const client = new Client({ name: 'dawai-mcp-test', version: '1.0.0' })
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [server],
    env: { DAWAI_STATE: path },
  }))
  return client
}

function payload(response) {
  assert.notEqual(response.isError, true, response.content[0]?.text)
  const data = JSON.parse(response.content[0].text)
  assert.deepEqual(response.structuredContent, data)
  return data
}

test('stdio MCP tools keep dose writes patient-confirmed and prepare India-only links', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dawai-mcp-'))
  const path = join(directory, 'household.json')
  let client
  try {
    client = await startClient(path)
    const call = (name, args = {}) => client.callTool({ name, arguments: args })
    const { tools } = await client.listTools()
    assert.deepEqual(tools.map(tool => tool.name).sort(), [
      'ask', 'contact_link', 'doctor_options', 'get_schedule', 'pharmacy_links', 'record_dose', 'request_refill', 'set_contact',
    ])
    const initial = payload(await call('get_schedule'))
    assert.deepEqual(initial.medicines[0], {
      id: 'sugar', generic: 'Metformin 500 mg', purpose: 'blood sugar',
      time: '9:00 AM', meal: 'after breakfast', stock: 14, status: 'pending',
    })
    const { resources } = await client.listResources()
    assert.ok(resources.some(resource => resource.uri === 'dawai://schedule'))
    const resource = await client.readResource({ uri: 'dawai://schedule' })
    assert.deepEqual(JSON.parse(resource.contents[0].text), initial)

    for (const confirmed of [{}, { confirmed_by_patient: false }]) {
      const refused = await call('record_dose', { medicine_id: 'sugar', action: 'taken', ...confirmed })
      assert.equal(refused.isError, true)
      assert.match(refused.content[0].text, /patient confirmation/i)
    }
    assert.deepEqual(payload(await call('get_schedule')), initial)
    const options = { medicine_id: 'sugar', action: 'taken', confirmed_by_patient: true }
    const recorded = payload(await call('record_dose', options))
    assert.equal(recorded.outcome, 'taken')
    assert.equal(recorded.medicine.stock, 13)
    const replay = payload(await call('record_dose', options))
    assert.equal(replay.outcome, 'already')
    assert.equal(replay.medicine.stock, 13)

    const clinical = payload(await call('ask', { question: 'I feel dizzy, call the doctor' }))
    assert.equal(clinical.intent, 'clinical')
    assert.match(clinical.answer, /doctor or pharmacist.*112.*108/u)
    const readOnly = payload(await call('ask', { question: 'What is Metformin for?', language: 'hi' }))
    assert.equal(readOnly.intent, 'purpose')
    assert.match(readOnly.answer, /Metformin 500 mg/u)

    const { links, note } = payload(await call('pharmacy_links', { medicine_id: 'sugar' }))
    assert.deepEqual(links.map(link => link.url), [
      'https://www.1mg.com/search/all?name=metformin',
      'https://pharmeasy.in/search/all?name=metformin',
      'https://www.apollopharmacy.in/search-medicines/metformin',
      'https://www.netmeds.com/products?q=metformin',
    ])
    assert.match(note, /valid prescription/)
    const doctors = payload(await call('doctor_options'))
    assert.equal(doctors.doctor.url, null)
    assert.equal(doctors.esanjeevani.url, 'https://esanjeevani.mohfw.gov.in/')
    assert.deepEqual([doctors.emergency, doctors.ambulance], [
      { number: '112', url: 'tel:112' }, { number: '108', url: 'tel:108' },
    ])

    const missing = await call('contact_link', { who: 'family', channel: 'call' })
    assert.equal(missing.isError, true)
    assert.match(missing.content[0].text, /Riya.*number/)
    const invalid = await call('set_contact', { who: 'family', phone: '+1 415 555 0100' })
    assert.equal(invalid.isError, true)
    assert.equal(payload(await call('set_contact', {
      who: 'family', name: ' Riya Rao ', phone: '+91 98765-43210',
    })).name, 'Riya Rao')
    const family = payload(await call('contact_link', { who: 'family', channel: 'call' }))
    assert.equal(family.url, 'tel:+919876543210')
    assert.match(family.note, /person.*confirm/)

    const refillArgs = { medicine_id: 'sugar' }
    const draft = payload(await call('request_refill', refillArgs))
    const genericUrl = new URL(draft.url)
    assert.equal(genericUrl.hostname, 'wa.me')
    assert.equal(genericUrl.pathname, '/')
    assert.match(genericUrl.searchParams.get('text'), /Metformin 500 mg/)
    payload(await call('set_contact', { who: 'chemist', phone: '09845678901' }))
    const repeatedDraft = payload(await call('request_refill', refillArgs))
    assert.equal(repeatedDraft.ticket.id, draft.ticket.id)
    assert.equal(new URL(repeatedDraft.url).pathname, '/919845678901')

    await client.close()
    client = await startClient(path)
    const persisted = payload(await call('get_schedule'))
    assert.equal(persisted.medicines[0].stock, 13)
    assert.equal(payload(await call('contact_link', { who: 'family', channel: 'call' })).url, 'tel:+919876543210')
    const file = JSON.parse(await readFile(path, 'utf8'))
    assert.equal(file.events.length, 1)
    assert.equal(file.tickets.length, 1)
  } finally {
    try {
      await client?.close()
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  }
})
