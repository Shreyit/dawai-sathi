// Voice adapters. Cloud speech (Sarvam or OpenAI, through /api) when configured; browser speech otherwise.
const synth = window.speechSynthesis
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition
const femaleNames = /female|swara|neerja|aarohi|kalpana|heera|lekha|veena|shruti|ananya|kavya|sapna|pallavi|vani|tanvi|aditi|raveena|priya|zira|google/i
const maleNames = /\b(?:male|madhur|prabhat|hemant|ravi|valluvar|mohan|arjun|kunal|rishi)\b/i

const NONE = { sarvam: false, openai: false, voice: null, listen: null, translate: false, understand: false }
const AUDIO_CACHE_SIZE = 40

let capabilities
let audio
let playToken = 0
// Reminders repeat the same sentences, so recent cloud audio is reused instead of fetched again.
const audioCache = new Map()

export function speechCapabilities() {
  capabilities ??= fetch('/api/health')
    .then(response => response.ok ? response.json() : NONE)
    .then(result => ({ ...NONE, ...result }))
    .catch(() => NONE)
  return capabilities
}

export const canRecognize = () => Boolean(Recognition) || Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder)

function voiceScore(voice, lang) {
  const name = voice.name
  let score = voice.lang.replace('_', '-').toLowerCase() === lang.toLowerCase() ? 4 : 0
  if (/natural|neural|online|premium|enhanced/i.test(name)) score += 5
  if (/google/i.test(name)) score += 2
  if (femaleNames.test(name) && !maleNames.test(name)) score += 3
  if (maleNames.test(name)) score -= 4
  return score
}

export function pickVoice(lang) {
  if (!synth) return null
  const base = lang.slice(0, 2).toLowerCase()
  const voices = synth.getVoices().filter(voice => voice.lang.replace('_', '-').toLowerCase().startsWith(base))
  return voices.sort((a, b) => voiceScore(b, lang) - voiceScore(a, lang))[0] ?? null
}

const title = word => word.charAt(0).toUpperCase() + word.slice(1)

// Name of the voice that will speak `language` (a LANGUAGES entry), given /api/health capabilities.
export function voiceName(language, caps = NONE) {
  const providers = caps.voice?.providers ?? []
  if (providers.includes('sarvam') && language.sarvam) return `${title(caps.voice.sarvam)} · Sarvam (Indian female voice)`
  if (providers.includes('openai')) return `${title(caps.voice.openai)} · OpenAI`
  return pickVoice(language.speech)?.name ?? 'Browser default'
}

export function stopSpeaking() {
  playToken += 1
  synth?.cancel()
  if (audio) {
    audio.pause()
    audio.src = ''
    audio = undefined
  }
}

function browserSay(text, lang, token, pace = 1) {
  return new Promise(resolve => {
    if (!synth) return resolve('none')
    try {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = lang
      const voice = pickVoice(lang)
      if (voice) utterance.voice = voice
      utterance.rate = 0.92 * pace
      utterance.pitch = 1.05
      utterance.onend = () => resolve('browser')
      utterance.onerror = () => resolve('browser')
      if (token !== playToken) return resolve('cancelled')
      synth.speak(utterance)
    } catch {
      resolve('none')
    }
  })
}

async function cloudAudio(text, lang, pace) {
  const key = `${lang}|${pace}|${text}`
  if (audioCache.has(key)) return audioCache.get(key)
  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: text.slice(0, 500), language: lang, pace }),
  })
  if (!response.ok) throw new Error('tts unavailable')
  const { audio: base64, format = 'wav' } = await response.json()
  const source = `data:audio/${format};base64,${base64}`
  audioCache.set(key, source)
  if (audioCache.size > AUDIO_CACHE_SIZE) audioCache.delete(audioCache.keys().next().value)
  return source
}

async function cloudSay(text, lang, token, pace) {
  const source = await cloudAudio(text, lang, pace)
  if (token !== playToken) return 'cancelled'
  return new Promise(resolve => {
    audio = new Audio(source)
    audio.onended = () => resolve('cloud')
    audio.onerror = () => resolve('cloud')
    audio.play().catch(() => resolve('blocked'))
  })
}

// Speaks text. `language` is a LANGUAGES entry; `pace` 0.8 is the slower speaking preference.
// Resolves when playback ends.
export async function say(text, language, { pace = 1 } = {}) {
  stopSpeaking()
  const token = playToken
  const { voice } = await speechCapabilities()
  if (token !== playToken) return 'cancelled'
  const providers = voice?.providers ?? []
  if (providers.includes('openai') || (providers.includes('sarvam') && language.sarvam)) {
    try {
      const result = await cloudSay(text, language.sarvam ?? language.speech, token, pace)
      if (result !== 'blocked') return result
    } catch {}
  }
  return browserSay(text, language.speech, token, pace)
}

// Cloud listening: records until silence or the time limit, then transcribes. `language` is a
// provider code hint such as 'ta-IN', or 'unknown' for automatic language detection.
export function cloudListen({ maxMs = 8000, onStart, language = 'unknown' } = {}) {
  let stop
  const result = new Promise((resolve, reject) => {
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(stream => {
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(item => MediaRecorder.isTypeSupported?.(item)) ?? ''
      const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
      const chunks = []
      const context = new AudioContext()
      const analyser = context.createAnalyser()
      context.createMediaStreamSource(stream).connect(analyser)
      const samples = new Uint8Array(analyser.fftSize)
      let heard = false
      let quietSince = performance.now()
      let cancelled = false
      const finish = () => {
        if (recorder.state !== 'inactive') recorder.stop()
      }
      const watch = setInterval(() => {
        analyser.getByteTimeDomainData(samples)
        const level = Math.sqrt(samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length)
        const now = performance.now()
        if (level > 0.04) {
          heard = true
          quietSince = now
        } else if (heard && now - quietSince > 1200) finish()
      }, 100)
      const limit = setTimeout(finish, maxMs)
      stop = (cancel = false) => {
        cancelled = cancel
        finish()
      }
      recorder.ondataavailable = event => event.data.size && chunks.push(event.data)
      recorder.onstop = async () => {
        clearInterval(watch)
        clearTimeout(limit)
        stream.getTracks().forEach(track => track.stop())
        context.close().catch(() => {})
        if (cancelled) return reject(Object.assign(new Error('cancelled'), { code: 'cancelled' }))
        if (!heard) return reject(Object.assign(new Error('no speech'), { code: 'no-speech' }))
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        try {
          const response = await fetch(`/api/stt?language=${encodeURIComponent(language)}`, { method: 'POST', headers: { 'content-type': blob.type }, body: blob })
          if (!response.ok) throw new Error('stt failed')
          resolve(await response.json())
        } catch (error) {
          reject(Object.assign(error, { code: 'network' }))
        }
      }
      recorder.start()
      onStart?.()
    }).catch(error => reject(Object.assign(error, { code: 'not-allowed' })))
  })
  return { result, stop: cancel => stop?.(cancel) }
}

export async function translateToEnglish(text) {
  const response = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: text.slice(0, 500), target: 'en-IN' }),
  })
  if (!response.ok) throw new Error('translate unavailable')
  return (await response.json()).text
}

// Maps free-form speech to one router intent with OpenAI. Only ids, names and times of the
// saved schedule are sent; the reply itself is still written by the deterministic router.
export async function understand(text, meds) {
  const response = await fetch('/api/understand', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      text: text.slice(0, 500),
      meds: meds.map(({ id, name, generic, purpose, time }) => ({ id, name, generic, purpose, time })),
    }),
  })
  if (!response.ok) throw new Error('understanding unavailable')
  return response.json()
}

export { Recognition }
