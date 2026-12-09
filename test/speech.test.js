import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { handle } from '../server/speech.js'

const realFetch = globalThis.fetch
const calls = []
afterEach(() => { globalThis.fetch = realFetch; calls.length = 0 })

// Stubs provider responses by URL; records every outbound request.
function stub(routes) {
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init })
    const match = Object.entries(routes).find(([part]) => String(url).includes(part))
    if (!match) throw new Error(`unexpected ${url}`)
    return match[1](init)
  }
}
const ok = body => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
const post = (path, body) => new Request(`http://localhost/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const read = response => response.json()
const MEDS = [{ id: 'sugar', name: 'Sugar tablet', generic: 'Metformin 500 mg', purpose: 'blood sugar', time: '9:00 AM' }, { id: 'bp', name: 'BP tablet', generic: 'Amlodipine 5 mg', purpose: 'blood pressure', time: '1:00 PM' }]

test('health reports nothing configured without keys', async () => {
  const body = await read(await handle('health', new Request('http://localhost/api/health'), {}))
  assert.deepEqual(body, { sarvam: false, openai: false, voice: null, listen: null, translate: false, understand: false })
})

test('health lists voice providers in order and never exposes keys', async () => {
  const body = await read(await handle('health', new Request('http://localhost/api/health'), { SARVAM_API_KEY: 's-secret', OPENAI_API_KEY: 'o-secret', OPENAI_VOICE: 'sage' }))
  assert.deepEqual(body.voice, { providers: ['sarvam', 'openai'], sarvam: 'priya', openai: 'sage' })
  assert.equal(body.listen, 'sarvam')
  assert.ok(!JSON.stringify(body).includes('secret'))
})

test('endpoints answer 501 without any key', async () => {
  const response = await handle('tts', post('tts', { text: 'Namaste', language: 'hi-IN' }), {})
  assert.equal(response.status, 501)
})

test('Sarvam voice uses the modulation settings and clamps them', async () => {
  stub({ 'api.sarvam.ai/text-to-speech': () => ok({ audios: ['UklGRg=='] }) })
  const env = { SARVAM_API_KEY: 'k', SARVAM_PACE: '5', SARVAM_PITCH: '0.2', SARVAM_LOUDNESS: '1.5', SARVAM_VOICE: 'kavya' }
  const body = await read(await handle('tts', post('tts', { text: 'Namaste', language: 'hi-IN', pace: 0.8 }), env))
  assert.equal(body.provider, 'sarvam')
  assert.equal(body.voice, 'kavya')
  const sent = JSON.parse(calls[0].init.body)
  assert.equal(sent.pace, 1.6) // SARVAM_PACE clamps to 2, times the slower preference 0.8
  assert.equal(sent.pitch, 0.2)
  assert.equal(sent.loudness, 1.5)
  assert.equal(sent.model, 'bulbul:v3')
})

test('a retired bulbul:v2 setting upgrades to v3 with a v3 voice', async () => {
  stub({ 'api.sarvam.ai/text-to-speech': () => ok({ audios: ['UklGRg=='] }) })
  const body = await read(await handle('tts', post('tts', { text: 'Namaste', language: 'hi-IN' }), { SARVAM_API_KEY: 'k', SARVAM_TTS_MODEL: 'bulbul:v2', SARVAM_VOICE: 'anushka' }))
  const sent = JSON.parse(calls[0].init.body)
  assert.equal(sent.model, 'bulbul:v3')
  assert.equal(sent.speaker, 'priya')
  assert.equal(body.voice, 'priya')
})

test('a pinned provider is the only one tried', async () => {
  stub({ 'api.openai.com/v1/audio/speech': () => new Response(new Uint8Array([1])) })
  const body = await read(await handle('tts', post('tts', { text: 'Namaste', language: 'hi-IN', provider: 'openai' }), { SARVAM_API_KEY: 'k', OPENAI_API_KEY: 'o' }))
  assert.equal(body.provider, 'openai')
  assert.deepEqual(calls.map(call => new URL(call.url).hostname), ['api.openai.com'])
})

test('voice falls back to OpenAI when Sarvam fails, and for languages Sarvam lacks', async () => {
  stub({
    'api.sarvam.ai': () => new Response('{"error":{"message":"quota"}}', { status: 429 }),
    'api.openai.com/v1/audio/speech': () => new Response(new Uint8Array([1, 2, 3])),
  })
  const env = { SARVAM_API_KEY: 'k', OPENAI_API_KEY: 'o' }
  const hindi = await read(await handle('tts', post('tts', { text: 'Namaste', language: 'hi-IN' }), env))
  assert.equal(hindi.provider, 'openai')
  assert.deepEqual(hindi.fallbackFrom, [{ provider: 'sarvam', error: 'quota' }])
  assert.equal(hindi.format, 'mpeg')
  assert.equal(hindi.audio, Buffer.from([1, 2, 3]).toString('base64'))
  calls.length = 0
  await handle('tts', post('tts', { text: 'آداب', language: 'ur-IN' }), env)
  assert.deepEqual(calls.map(call => new URL(call.url).hostname), ['api.openai.com'])
  assert.match(JSON.parse(calls[0].init.body).instructions, /Indian/)
})

test('VOICE_PROVIDER=browser turns cloud voices off', async () => {
  const response = await handle('tts', post('tts', { text: 'Namaste', language: 'hi-IN' }), { SARVAM_API_KEY: 'k', VOICE_PROVIDER: 'browser' })
  assert.equal(response.status, 422)
})

test('understand returns a checked router intent from structured output', async () => {
  stub({ 'api.openai.com/v1/responses': () => ok({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ intent: 'stock', medId: 'bp', target: null, english: 'How many BP tablets are left?' }) }] }] }) })
  const body = await read(await handle('understand', post('understand', { text: 'பிபி மாத்திரை எத்தனை இருக்கு', meds: MEDS }), { OPENAI_API_KEY: 'o', OPENAI_MODEL: 'gpt-5.6-luna' }))
  assert.deepEqual(body, { intent: 'stock', medId: 'bp', target: null, english: 'How many BP tablets are left?', provider: 'openai' })
  const sent = JSON.parse(calls[0].init.body)
  assert.equal(sent.model, 'gpt-5.6-luna')
  assert.equal(sent.store, false)
  assert.deepEqual(sent.text.format.schema.properties.medId.enum, ['sugar', 'bp', null])
})

test('understand drops unknown medicines and intents', async () => {
  stub({ 'api.openai.com/v1/responses': () => ok({ output_text: JSON.stringify({ intent: 'prescribe', medId: 'aspirin', target: 'police', english: 'x' }) }) })
  const body = await read(await handle('understand', post('understand', { text: 'something', meds: MEDS }), { OPENAI_API_KEY: 'o' }))
  assert.equal(body.intent, 'help')
  assert.equal(body.medId, null)
  assert.equal(body.target, null)
})

test('understand reports a provider failure without leaking it as success', async () => {
  stub({ 'api.openai.com': () => ok({ output: [] }) })
  const response = await handle('understand', post('understand', { text: 'hello', meds: MEDS }), { OPENAI_API_KEY: 'o' })
  assert.equal(response.status, 502)
})

test('translation needs Sarvam; transcription falls back to OpenAI', async () => {
  assert.equal((await handle('translate', post('translate', { text: 'namaste' }), { OPENAI_API_KEY: 'o' })).status, 501)
  stub({ 'api.openai.com/v1/audio/transcriptions': () => ok({ text: 'maine dawai le li' }) })
  const request = new Request('http://localhost/api/stt?language=unknown', { method: 'POST', headers: { 'content-type': 'audio/webm' }, body: new Uint8Array([1, 2, 3, 4]) })
  const body = await read(await handle('stt', request, { OPENAI_API_KEY: 'o' }))
  assert.deepEqual(body, { transcript: 'maine dawai le li', language: null, provider: 'openai' })
  const form = calls[0].init.body
  assert.equal(form.get('model'), 'gpt-4o-mini-transcribe')
  assert.match(form.get('prompt'), /Metformin/)
})
