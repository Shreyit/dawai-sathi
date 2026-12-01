import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import {
  LANGUAGES, SAMPLE, applyAction, doseId, freshState, loadState, normalizeIndianMobile, reply, route, whatsappText,
} from '../src/brain.js'
import { AMBULANCE, EMERGENCY, ESANJEEVANI, pharmacyLinks, telLink, whatsappLink } from '../src/connect.js'
import { t } from '../src/i18n.js'

const statePath = process.env.DAWAI_STATE
  ? resolve(process.env.DAWAI_STATE)
  : fileURLToPath(new URL('./household.json', import.meta.url))
const scheduleUri = 'dawai://schedule'
const stateKey = 'dawai-saathi.v1'

function readState() {
  let stored
  try {
    stored = readFileSync(statePath, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return freshState()
    throw error
  }
  // Preserve an unreadable or unsupported state file for recovery.
  if (JSON.parse(stored)?.version !== 1) throw new Error('Unsupported household state')
  return loadState({ getItem: key => key === stateKey ? stored : null })
}

function writeState(state) {
  const temporary = mkdtempSync(join(dirname(statePath), '.dawai-'))
  try {
    const file = join(temporary, 'household.json')
    writeFileSync(file, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 })
    renameSync(file, statePath)
  } finally {
    rmSync(temporary, { recursive: true, force: true })
  }
}

// A second process using this state file can retry after the current writer releases the lock.
function mutate(update) {
  mkdirSync(dirname(statePath), { recursive: true })
  const lockPath = statePath + '.lock'
  let lock
  try {
    lock = openSync(lockPath, 'wx', 0o600)
  } catch (error) {
    if (error.code === 'EEXIST') return failure('Household state is busy. Try again shortly.')
    throw error
  }
  try {
    const previous = readState()
    const { state, response } = update(previous)
    if (state !== previous) writeState(state)
    return response
  } finally {
    closeSync(lock)
    rmSync(lockPath, { force: true })
  }
}

function result(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data }
}

function failure(message) {
  return { content: [{ type: 'text', text: message }], isError: true }
}

function schedule(state, now = new Date()) {
  const times = ['after breakfast', 'before lunch', 'after dinner']
  return {
    patient: state.patient,
    medicines: state.meds.map(medicine => ({
      id: medicine.id,
      generic: medicine.generic,
      purpose: medicine.purpose,
      time: medicine.time,
      meal: times[medicine.meal],
      stock: medicine.stock,
      status: state.doses[doseId(medicine.id, now)] ?? 'pending',
    })),
  }
}

const server = new McpServer({ name: 'dawai-saathi', version: '1.0.0' }, {
  instructions: 'Use only the saved schedule for medicine information. Give no medical advice. Record a dose only after the patient explicitly confirms the selected medicine and whether it was taken or skipped. Present external links for the person to review and open themselves.',
})
const medicineId = z.enum(SAMPLE.map(medicine => medicine.id)).describe('Exact medicine ID from get_schedule')
const languageCode = z.enum(Object.keys(LANGUAGES)).default('en')
const contactRole = z.enum(['family', 'doctor', 'chemist'])
const note = 'The person must open the link and confirm on their phone or in WhatsApp.'

function tool(name, description, inputSchema, readOnly, callback) {
  server.registerTool(name, {
    description,
    inputSchema,
    annotations: { readOnlyHint: readOnly, openWorldHint: false },
  }, args => {
    try {
      return callback(args)
    } catch {
      return failure('Could not access the local household state.')
    }
  })
}

tool('get_schedule', 'Read the saved medicines, stock, and self-reported dose status for today in India time.', {}, true, () => result(schedule(readState())))

tool('ask', 'Answer from the saved prescription. For clinical questions, hand off to a human and provide the emergency numbers. This tool never records a dose or opens a link.', {
  question: z.string().trim().min(1).max(500),
  language: languageCode,
}, true, ({ question, language }) => {
  const state = readState()
  const { intent, medId, target } = route(question, { readOnly: true })
  const med = state.meds.find(item => item.id === medId)
  const contact = state.contacts[target]
  const replyIntent = intent === 'call' && !contact?.phone ? 'noNumber' : intent
  const answer = intent === 'readOnly'
    ? t(language, 'ask.readonly')
    : reply(replyIntent, language, med, state.meds, { name: contact?.name })
  const text = intent === 'clinical' ? `${answer} ${reply('emergency', language)}` : answer
  return result({ intent, medId, target, answer: text })
})

tool('record_dose', 'Record the patient’s own report. Confirm the medicine and taken or skipped status directly with the patient before passing confirmed_by_patient=true. A dose can be recorded only once per India day.', {
  medicine_id: medicineId,
  action: z.enum(['taken', 'skipped']),
  confirmed_by_patient: z.boolean().default(false).describe('True only after the patient explicitly confirms this medicine and action'),
}, false, ({ medicine_id, action, confirmed_by_patient }) => {
  if (confirmed_by_patient !== true) return failure('Patient confirmation is required before recording a dose.')
  return mutate(previous => {
    const now = new Date()
    const { state, outcome } = applyAction(previous, action, medicine_id, now, 'mcp')
    const medicine = schedule(state, now).medicines.find(item => item.id === medicine_id)
    return { state, response: result({ outcome, medicine }) }
  })
})

tool('request_refill', 'Open or reuse a local refill ticket and prepare a WhatsApp draft to the chemist for human review. This tool sends no messages and places no orders.', {
  medicine_id: medicineId,
}, false, ({ medicine_id }) => mutate(previous => {
  const { state } = applyAction(previous, 'refill', medicine_id, new Date(), 'mcp')
  const med = state.meds.find(item => item.id === medicine_id)
  const chemist = state.contacts.chemist
  const draft = whatsappText('refill', state.prefs.language, {
    chemist: chemist.name,
    medicine: med.generic,
    doctor: med.doctor,
    patient: state.patient,
  })
  const ticket = state.tickets.find(item => item.medId === medicine_id && item.status === 'open')
  return {
    state,
    response: result({
      ticket,
      url: whatsappLink(chemist.phone, draft),
      note: 'Choose the chemist if no recipient is prefilled. Confirm the medicine and quantity from the prescription before sending the draft.',
    }),
  }
}))

tool('contact_link', 'Prepare an Indian phone or WhatsApp link for a saved contact. The person must review and open it themselves. This tool does not call or send.', {
  who: contactRole,
  channel: z.enum(['call', 'whatsapp']),
  language: languageCode,
}, true, ({ who, channel, language }) => {
  const state = readState()
  const { name, phone } = state.contacts[who]
  if (channel === 'call') {
    const url = telLink(phone)
    return url ? result({ who, name, url, note }) : failure(reply('noNumber', language, undefined, state.meds, { name }))
  }
  const draft = whatsappText('family', language, { name, patient: state.patient })
  return result({
    who, name, url: whatsappLink(phone, draft),
    note: phone ? note : 'Choose and verify the intended recipient in WhatsApp before sending the draft.',
  })
})

tool('pharmacy_links', 'List Indian pharmacy search links for a saved medicine. Present them for the person to open and complete any order with a valid prescription.', {
  medicine_id: medicineId,
}, true, ({ medicine_id }) => {
  const { generic } = readState().meds.find(item => item.id === medicine_id)
  return result({
    medicine: generic,
    links: pharmacyLinks(generic),
    note: 'Keep a valid prescription ready. The person completes any order on the pharmacy website.',
  })
})

tool('doctor_options', 'Show India’s government telemedicine link, saved doctor phone link if available, and emergency contact options. The person chooses and opens links themselves.', {}, true, () => {
  const doctor = readState().contacts.doctor
  return result({
    doctor: { name: doctor.name, url: telLink(doctor.phone) },
    esanjeevani: { name: 'eSanjeevani', url: ESANJEEVANI },
    emergency: { number: EMERGENCY, url: `tel:${EMERGENCY}` },
    ambulance: { number: AMBULANCE, url: `tel:${AMBULANCE}` },
  })
})

tool('set_contact', 'Save the person’s chosen name or Indian mobile number for one local contact. An empty phone clears the stored number. This edit does not contact anyone.', {
  who: contactRole,
  name: z.string().trim().min(1).max(40).optional(),
  phone: z.string().trim().max(40).optional(),
}, false, ({ who, name, phone }) => {
  if (name === undefined && phone === undefined) return failure('Provide a name or mobile number to save.')
  const local = phone ? normalizeIndianMobile(phone) : phone
  if (local === null) return failure('Enter a 10-digit Indian mobile number.')
  return mutate(previous => {
    const contact = previous.contacts[who]
    const updated = { ...contact, name: name ?? contact.name, phone: local ?? contact.phone }
    const state = { ...previous, contacts: { ...previous.contacts, [who]: updated } }
    return { state, response: result({ who, name: updated.name, hasPhone: Boolean(updated.phone) }) }
  })
})

server.registerResource('schedule', scheduleUri, {
  title: 'Dawai Saathi saved schedule',
  description: 'Read-only saved medicines, stock, and dose reports for the current India day.',
  mimeType: 'application/json',
}, () => ({
  contents: [{ uri: scheduleUri, mimeType: 'application/json', text: JSON.stringify(schedule(readState())) }],
}))

await server.connect(new StdioServerTransport())
