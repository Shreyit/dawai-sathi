// Speech and language proxy. Keys stay on the server; the browser only calls /api/*.
// Providers are optional: without keys every endpoint answers 501 and the app uses browser speech
// and the deterministic router alone.
const SARVAM = 'https://api.sarvam.ai'
const OPENAI = 'https://api.openai.com/v1'
const SARVAM_TTS_LANGUAGES = new Set(['hi-IN', 'bn-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'gu-IN', 'pa-IN', 'od-IN', 'en-IN'])
// Female voices per Sarvam model. The first one is the default.
const SARVAM_VOICES = {
  'bulbul:v3': ['priya', 'kavya', 'neha', 'ritu', 'pooja', 'simran', 'ishita', 'shreya', 'roopa', 'tanya', 'shruti', 'suhani', 'kavitha', 'rupali'],
  'bulbul:v2': ['anushka', 'manisha', 'vidya', 'arya'],
}
const OPENAI_VOICES = new Set(['coral', 'sage', 'shimmer', 'nova', 'alloy', 'ash', 'ballad', 'echo', 'fable', 'onyx', 'verse'])
const DEFAULT_INSTRUCTIONS = 'Speak like a warm, patient Indian woman talking to an elderly parent. Slow, clear, gentle, with a natural Indian accent. Pause briefly between sentences.'
const MAX_AUDIO_BYTES = 2_000_000
const MAX_TEXT = 500
const TIMEOUT_MS = 12_000

// Intents the deterministic router can answer. The model only picks one; it never writes the reply.
const INTENTS = ['taken', 'skipped', 'timing', 'strip', 'purpose', 'stock', 'refill', 'snooze', 'schedule', 'order', 'call', 'clinical', 'source', 'help']
const TARGETS = ['family', 'doctor', 'chemist']

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
const clamp = (value, min, max, fallback) => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback
}
const fail = (message, status = 502) => Object.assign(new Error(message), { status })

function sarvamVoices(model) {
  return SARVAM_VOICES[model] ?? SARVAM_VOICES['bulbul:v3']
}

// The requested voice if the model has it, then SARVAM_VOICE, then the model's default.
function activeSarvamVoice(settings, requested) {
  const voices = sarvamVoices(settings.sarvamModel)
  return [requested, settings.sarvamVoice].find(name => voices.includes(name)) ?? voices[0]
}

function config(env) {
  const sarvam = env.SARVAM_API_KEY?.trim() || ''
  const openai = env.OPENAI_API_KEY?.trim() || ''
  const provider = (env.VOICE_PROVIDER || 'auto').trim().toLowerCase()
  return {
    sarvam,
    openai,
    provider: ['auto', 'sarvam', 'openai', 'browser'].includes(provider) ? provider : 'auto',
    // Sarvam retired bulbul:v2 in late 2026; older .env files still name it.
    sarvamModel: [undefined, '', 'bulbul:v2'].includes(env.SARVAM_TTS_MODEL?.trim()) ? 'bulbul:v3' : env.SARVAM_TTS_MODEL.trim(),
    sarvamVoice: env.SARVAM_VOICE?.trim() || '',
    pace: clamp(env.SARVAM_PACE, 0.5, 2, 0.9),
    pitch: clamp(env.SARVAM_PITCH, -0.75, 0.75, 0),
    loudness: clamp(env.SARVAM_LOUDNESS, 0.3, 3, 1.2),
    model: env.OPENAI_MODEL?.trim() || 'gpt-5.6-luna',
    effort: env.OPENAI_REASONING_EFFORT?.trim() || '',
    openaiVoice: OPENAI_VOICES.has(env.OPENAI_VOICE) ? env.OPENAI_VOICE : 'coral',
    ttsModel: env.OPENAI_TTS_MODEL?.trim() || 'gpt-4o-mini-tts',
    instructions: env.OPENAI_VOICE_INSTRUCTIONS?.trim() || DEFAULT_INSTRUCTIONS,
    sttModel: env.OPENAI_STT_MODEL?.trim() || 'gpt-4o-mini-transcribe',
  }
}

// Voice providers to try for a language, best first.
function voiceOrder(settings, language) {
  const sarvam = settings.sarvam && SARVAM_TTS_LANGUAGES.has(language) ? ['sarvam'] : []
  const openai = settings.openai ? ['openai'] : []
  return { auto: [...sarvam, ...openai], sarvam, openai, browser: [] }[settings.provider]
}

async function call(url, init) {
  let response
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch (error) {
    throw fail(error.name === 'TimeoutError' ? 'provider timed out' : 'provider unreachable', 504)
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw fail(data?.error?.message ?? `provider error ${response.status}`)
  }
  return response
}

const sarvam = (settings, path, init) => call(SARVAM + path, { ...init, headers: { 'api-subscription-key': settings.sarvam, ...init.headers } }).then(response => response.json())
const openai = (settings, path, init) => call(OPENAI + path, { ...init, headers: { authorization: `Bearer ${settings.openai}`, ...init.headers } })

const speakers = {
  async sarvam(settings, { text, language, voice, pace }) {
    const speaker = activeSarvamVoice(settings, voice)
    const data = await sarvam(settings, '/text-to-speech', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        text,
        target_language_code: language,
        speaker,
        model: settings.sarvamModel,
        pace: clamp(settings.pace * pace, 0.5, 2, settings.pace),
        pitch: settings.pitch,
        loudness: settings.loudness,
        enable_preprocessing: true,
      }),
    })
    const audio = data.audios?.[0]
    if (!audio) throw fail('no audio returned')
    return { audio, format: 'wav', provider: 'sarvam', voice: speaker }
  },
  async openai(settings, { text, pace }) {
    const slower = pace < 1 ? ' Speak noticeably slower than usual, with longer pauses.' : ''
    const response = await openai(settings, '/audio/speech', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: settings.ttsModel,
        voice: settings.openaiVoice,
        input: text,
        instructions: settings.instructions + slower,
        response_format: 'mp3',
        ...(settings.ttsModel.startsWith('tts-') ? { speed: clamp(pace, 0.6, 1.2, 1) } : {}),
      }),
    })
    const audio = Buffer.from(await response.arrayBuffer()).toString('base64')
    return { audio, format: 'mpeg', provider: 'openai', voice: settings.openaiVoice }
  },
}

async function tts(request, settings) {
  const { text, language, voice, pace, provider } = await request.json()
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) return json({ error: 'text must be 1–500 characters' }, 400)
  // `provider` pins one voice (used by the health bots); otherwise the configured order applies.
  const order = voiceOrder(settings, language).filter(name => !provider || name === provider)
  if (!order.length) return json({ error: 'no voice for this language' }, 422)
  const options = { text, language, voice, pace: clamp(pace, 0.6, 1.2, 1) }
  // A fallback names the provider that failed and why, so health checks can see degraded voices.
  const skipped = []
  for (const name of order) {
    try {
      const result = await speakers[name](settings, options)
      return json(skipped.length ? { ...result, fallbackFrom: skipped } : result)
    } catch (error) {
      skipped.push({ provider: name, error: error.message })
    }
  }
  throw fail(skipped.map(item => `${item.provider}: ${item.error}`).join('; '))
}

// Medicine vocabulary helps transcription of brand and generic names.
const VOCABULARY = 'Dawai Saathi. Metformin, Amlodipine, Atorvastatin, sugar ki goli, BP ki goli, cholesterol, strip, dawai, Tata 1mg, PharmEasy, Apollo, Netmeds.'

async function stt(request, settings) {
  const url = new URL(request.url)
  const language = url.searchParams.get('language') || 'unknown'
  const provider = url.searchParams.get('provider')
  if (provider === 'openai' && !settings.openai) return json({ error: 'OpenAI transcription not configured' }, 501)
  const type = request.headers.get('content-type') || 'audio/webm'
  const bytes = await request.arrayBuffer()
  if (!bytes.byteLength || bytes.byteLength > MAX_AUDIO_BYTES) return json({ error: 'audio must be under 2 MB' }, 400)
  const file = () => new Blob([bytes], { type })
  const filename = `speech.${['ogg', 'mp4', 'wav', 'mpeg'].find(kind => type.includes(kind))?.replace('mpeg', 'mp3') ?? 'webm'}`
  if (settings.sarvam && provider !== 'openai') {
    const form = new FormData()
    form.append('file', file(), filename)
    form.append('model', 'saarika:v2.5')
    form.append('language_code', language)
    const data = await sarvam(settings, '/speech-to-text', { method: 'POST', body: form })
    return json({ transcript: data.transcript ?? '', language: data.language_code ?? null, provider: 'sarvam' })
  }
  const form = new FormData()
  form.append('file', file(), filename)
  form.append('model', settings.sttModel)
  form.append('prompt', VOCABULARY)
  if (language !== 'unknown') form.append('language', language.slice(0, 2))
  const data = await (await openai(settings, '/audio/transcriptions', { method: 'POST', body: form })).json()
  return json({ transcript: data.text ?? '', language: null, provider: 'openai' })
}

async function translate(request, settings) {
  if (!settings.sarvam) return json({ error: 'translation not configured' }, 501)
  const { text, target = 'en-IN' } = await request.json()
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) return json({ error: 'text must be 1–500 characters' }, 400)
  const data = await sarvam(settings, '/translate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ input: text, source_language_code: 'auto', target_language_code: target, model: 'mayura:v1' }),
  })
  return json({ text: data.translated_text ?? '', source: data.source_language_code ?? null, provider: 'sarvam' })
}

const SYSTEM = `You classify what an older adult in India said to a medicine reminder soundbox.
They may speak English, Hinglish, or any Indian language, in any script, with transcription errors.
Return the single intent that best matches, using only the medicines listed.

Intents:
- taken: they say they already took a dose. skipped: they say they skipped it on purpose.
- timing: when or how (before or after food) to take a medicine. strip: which strip, colour or packet it is.
- purpose: what a medicine is for. stock: how many tablets are left. refill: running low, ask the chemist for more.
- snooze: remind later. schedule: today's medicines or times. order: buy medicine online.
- call: call or message a person (family, doctor or chemist; set target).
- clinical: ANY missed or double dose, symptom, side effect, feeling unwell, dose change, stopping, or "should I / can I" question. When unsure between clinical and anything else, choose clinical.
- source: privacy or where the data goes. help: anything else.
Set medId only when one listed medicine is clearly meant; otherwise null.
"english" is a short faithful English rendering of what they said. Never give advice.`

function intentSchema(ids) {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['intent', 'medId', 'target', 'english'],
    properties: {
      intent: { type: 'string', enum: INTENTS },
      medId: { type: ['string', 'null'], enum: [...ids, null] },
      target: { type: ['string', 'null'], enum: [...TARGETS, null] },
      english: { type: 'string' },
    },
  }
}

function outputText(data) {
  if (typeof data.output_text === 'string') return data.output_text
  return (data.output ?? []).flatMap(item => item.content ?? []).find(part => part.type === 'output_text')?.text ?? ''
}

// Maps free-form speech to one router intent. Replies still come from the saved schedule.
async function understand(request, settings) {
  if (!settings.openai) return json({ error: 'understanding not configured' }, 501)
  const { text, meds } = await request.json()
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) return json({ error: 'text must be 1–500 characters' }, 400)
  const list = (Array.isArray(meds) ? meds : []).slice(0, 12)
    .filter(med => typeof med?.id === 'string' && /^[a-z0-9_-]{1,24}$/.test(med.id))
    .map(med => ({ id: med.id, name: String(med.name ?? '').slice(0, 60), generic: String(med.generic ?? '').slice(0, 60), purpose: String(med.purpose ?? '').slice(0, 40), time: String(med.time ?? '').slice(0, 12) }))
  const ids = list.map(med => med.id)
  const response = await openai(settings, '/responses', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: settings.model,
      store: false,
      max_output_tokens: 1200,
      ...(settings.effort ? { reasoning: { effort: settings.effort } } : {}),
      input: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: `Medicines: ${JSON.stringify(list)}\nThey said: ${JSON.stringify(text)}` },
      ],
      text: { format: { type: 'json_schema', name: 'soundbox_intent', strict: true, schema: intentSchema(ids) } },
    }),
  })
  let parsed
  try {
    parsed = JSON.parse(outputText(await response.json()))
  } catch {
    throw fail('model returned no intent')
  }
  const intent = INTENTS.includes(parsed.intent) ? parsed.intent : 'help'
  return json({
    intent,
    medId: ids.includes(parsed.medId) ? parsed.medId : null,
    target: TARGETS.includes(parsed.target) ? parsed.target : null,
    english: String(parsed.english ?? '').slice(0, MAX_TEXT),
    provider: 'openai',
  })
}

function health(settings) {
  const providers = [
    settings.sarvam && ['auto', 'sarvam'].includes(settings.provider) && 'sarvam',
    settings.openai && ['auto', 'openai'].includes(settings.provider) && 'openai',
  ].filter(Boolean)
  return json({
    sarvam: Boolean(settings.sarvam),
    openai: Boolean(settings.openai),
    voice: providers.length ? { providers, sarvam: activeSarvamVoice(settings), openai: settings.openaiVoice } : null,
    listen: settings.sarvam ? 'sarvam' : settings.openai ? 'openai' : null,
    translate: Boolean(settings.sarvam),
    understand: Boolean(settings.openai),
  })
}

const routes = { tts, stt, translate, understand }

export async function handle(name, request, env = process.env) {
  const settings = config(env)
  if (name === 'health') return health(settings)
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  if (!Object.hasOwn(routes, name)) return json({ error: 'not found' }, 404)
  if (!settings.sarvam && !settings.openai) return json({ error: 'speech provider not configured' }, 501)
  try {
    return await routes[name](request, settings)
  } catch (error) {
    return json({ error: error.message }, error.status ?? 500)
  }
}
