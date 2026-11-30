// Speech provider proxy. Keys stay on the server; the browser only calls /api/*.
// Without SARVAM_API_KEY every endpoint answers 501 and the app falls back to browser speech.
const SARVAM = 'https://api.sarvam.ai'
const TTS_LANGUAGES = new Set(['hi-IN', 'bn-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'gu-IN', 'pa-IN', 'od-IN', 'en-IN'])
const FEMALE_VOICES = new Set(['anushka', 'manisha', 'vidya', 'arya'])
const MAX_AUDIO_BYTES = 2_000_000
const MAX_TEXT = 500

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

function key(env) {
  return env.SARVAM_API_KEY?.trim() || ''
}

async function sarvam(env, path, init) {
  const response = await fetch(SARVAM + path, { ...init, headers: { 'api-subscription-key': key(env), ...init.headers } })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data?.error?.message ?? `Provider error ${response.status}`), { status: 502 })
  return data
}

async function tts(request, env) {
  const { text, language, voice } = await request.json()
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) return json({ error: 'text must be 1–500 characters' }, 400)
  if (!TTS_LANGUAGES.has(language)) return json({ error: 'language not supported by provider' }, 422)
  const speaker = FEMALE_VOICES.has(voice) ? voice : (env.SARVAM_VOICE || 'anushka')
  const data = await sarvam(env, '/text-to-speech', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, target_language_code: language, speaker, model: 'bulbul:v2', pace: 0.92, enable_preprocessing: true }),
  })
  const audio = data.audios?.[0]
  if (!audio) return json({ error: 'no audio returned' }, 502)
  return json({ audio, format: 'wav', provider: 'sarvam', voice: speaker })
}

async function stt(request, env) {
  const url = new URL(request.url)
  const language = url.searchParams.get('language') || 'unknown'
  const type = request.headers.get('content-type') || 'audio/webm'
  const bytes = await request.arrayBuffer()
  if (!bytes.byteLength || bytes.byteLength > MAX_AUDIO_BYTES) return json({ error: 'audio must be under 2 MB' }, 400)
  const form = new FormData()
  form.append('file', new Blob([bytes], { type }), type.includes('ogg') ? 'speech.ogg' : type.includes('mp4') ? 'speech.mp4' : 'speech.webm')
  form.append('model', 'saarika:v2.5')
  form.append('language_code', language)
  const data = await sarvam(env, '/speech-to-text', { method: 'POST', body: form })
  return json({ transcript: data.transcript ?? '', language: data.language_code ?? null, provider: 'sarvam' })
}

async function translate(request, env) {
  const { text, target = 'en-IN' } = await request.json()
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) return json({ error: 'text must be 1–500 characters' }, 400)
  const data = await sarvam(env, '/translate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ input: text, source_language_code: 'auto', target_language_code: target, model: 'mayura:v1' }),
  })
  return json({ text: data.translated_text ?? '', source: data.source_language_code ?? null, provider: 'sarvam' })
}

const routes = { tts, stt, translate }

export async function handle(name, request, env = process.env) {
  if (name === 'health') return json({ sarvam: Boolean(key(env)) })
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  if (!key(env)) return json({ error: 'speech provider not configured' }, 501)
  try {
    return await routes[name](request, env)
  } catch (error) {
    return json({ error: error.message }, error.status ?? 500)
  }
}
