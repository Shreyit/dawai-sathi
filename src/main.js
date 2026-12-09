import './style.css'
import { LANGUAGES, SAMPLE, applyAction, dayKey, doseId, freshState, loadState, phraseSets, reply, route, whatsappText } from './brain.js'
import { AMBULANCE, EMERGENCY, ESANJEEVANI, indianMobile, pharmacyLinks, telLink, whatsappLink } from './connect.js'
import { t } from './i18n.js'
import { icon } from './icons.js'
import { LOGO, PARROT } from './art.js'
import { Recognition, cloudListen, say, speechCapabilities, stopSpeaking, translateToEnglish, understand, voiceName } from './voice.js'

const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]
const key = 'dawai-saathi.v1'
const WELCOME_KEY = 'dawai-saathi.welcome'
const TOUR_KEY = 'dawai-saathi.tour'
const storage = {
  getItem: name => window.localStorage.getItem(name),
  setItem: (name, value) => window.localStorage.setItem(name, value),
}
let state = loadState(storage)
let activeId = 'sugar'
let activeDay = dayKey()
let careFilter = 'family'
let boxState = 'IDLE'
let attempt = 0
let currentSession = 0
let recognition
let cloudHandle
let listeningTimer
let reminderTimer
let playbackTimer
let fallbackTimer
let micEnabled = false
let fallbackDose
let lastDebug
let keyboardIndex = -1
let toastTimer
let caps = { sarvam: false, openai: false, voice: null, listen: null, translate: false, understand: false }

const timeFormatter = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const clockFormatter = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' })
const sourceKeys = new Set(['mic', 'cloud', 'sample', 'text', 'button'])
const scriptFonts = {
  bn: 'Noto Sans Bengali', as: 'Noto Sans Bengali', ta: 'Noto Sans Tamil', te: 'Noto Sans Telugu', kn: 'Noto Sans Kannada',
  ml: 'Noto Sans Malayalam', gu: 'Noto Sans Gujarati', pa: 'Noto Sans Gurmukhi', or: 'Noto Sans Oriya', ur: 'Noto Naskh Arabic',
}
const medFor = id => state.meds.find(med => med.id === id)
const doseStatus = id => state.doses[doseId(id)] ?? 'pending'
const language = () => state.prefs.language
const langInfo = (code = language()) => LANGUAGES[code] ?? LANGUAGES.en
const tr = (name, vars) => t(language(), name, vars)
const readStore = name => { try { return window.localStorage.getItem(name) } catch { return 'done' } }
const writeStore = (name, value) => { try { window.localStorage.setItem(name, value) } catch {} }

function toast(message) {
  if (!message) return
  const node = $('#toast')
  node.textContent = message
  node.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => node.classList.remove('show'), 2200)
}

const contact = who => state.contacts?.[who] ?? freshState().contacts?.[who] ?? { name: who, phone: '' }

// Link sets for a reply. Each entry is a tap-to-confirm link or an in-app action.
function linksFor(kind, { medId, target } = {}) {
  const med = medFor(medId) ?? medFor(activeId)
  const code = language()
  const vars = person => ({ patient: state.patient ?? 'Asha', name: contact(person).name, chemist: contact('chemist').name, doctor: contact('doctor').name, medicine: med?.generic ?? med?.name ?? '', time: timeFormatter.format(new Date()) })
  const call = person => telLink(contact(person).phone)
    ? { label: tr('connect.call', { name: contact(person).name }), href: telLink(contact(person).phone), icon: 'phone', tone: 'call' }
    : { label: tr('connect.addnumber', { name: contact(person).name }), action: 'contacts', icon: 'user-plus', tone: 'add' }
  const chat = (person, kindText) => ({ label: tr('connect.whatsapp', { name: contact(person).name }), href: whatsappLink(contact(person).phone, whatsappText(kindText, code, vars(person))), icon: 'whatsapp', tone: 'whatsapp' })
  switch (kind) {
    case 'call': return target === 'chemist' ? [call('chemist'), chat('chemist', 'refill')] : [call(target), chat(target, 'family')]
    case 'refill': return [chat('chemist', 'refill'), { label: tr('connect.order'), action: 'order', icon: 'cart', tone: 'pharmacy' }]
    case 'order': return med ? pharmacyLinks(med.generic ?? med.name).map(link => ({ label: link.name, href: link.url, brand: link.id, icon: 'bag', tone: 'pharmacy' })) : []
    case 'clinical': return [call('doctor'), { label: tr('connect.esanjeevani'), href: ESANJEEVANI, brand: 'esanjeevani', icon: 'doctor', tone: 'doctor' }, { label: tr('connect.emergency'), href: `tel:${EMERGENCY}`, brand: EMERGENCY, icon: 'siren', tone: 'danger' }]
    default: return []
  }
}

// App Store artwork supplied by the providers, plus the health ministries' service artwork.
const brandArtwork = {
  '1mg': 'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/fc/fc/f6/fcfcf6c3-0b2f-3b2a-ab4f-4a22818e5cbb/Placeholder.mill/1200x630wa.jpg',
  pharmeasy: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/63/ed/99/63ed9974-6c74-3ed5-99d4-bb3d2b79c924/AppIcon-0-0-1x_U007emarketing-0-5-0-85-220.png/1200x630wa.png',
  apollo: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/6f/00/09/6f000967-0728-b40e-b383-77e8e05fc21d/AppIcon-0-0-1x_U007emarketing-0-6-0-85-220.png/1200x630wa.png',
  netmeds: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/24/3e/92/243e9297-f2db-2e87-9813-e7f1b588fa2f/AppIcon-0-0-1x_U007ephone-0-11-0-85-220.png/1200x630wa.png',
  '112': 'https://is1-ssl.mzstatic.com/image/thumb/Purple116/v4/7b/3f/de/7b3fdebf-2cf9-8f9a-3346-c6c20e5d3c9d/AppIcon-0-0-1x_U007emarketing-0-5-0-0-85-220.jpeg/1200x630wa.png',
  '108': 'https://sickle.nhm.gov.in/assests/images/nhmmp_logo.png',
  esanjeevani: 'https://mohfw.gov.in/sites/default/files/esanjeevani.png',
}

function serviceIcon(name, brand) {
  const artwork = brandArtwork[brand]
  if (!artwork) return icon(name)
  const format = brand === 'esanjeevani' || brand === '108' ? '' : ' app-artwork'
  return `<span class="service-logo${format}" aria-hidden="true">${icon(name)}<img src="${artwork}" alt="" width="32" height="32" decoding="async" referrerpolicy="no-referrer"></span>`
}

document.addEventListener('load', event => {
  if (event.target.matches?.('.service-logo img')) event.target.parentElement.classList.add('has-artwork')
}, true)

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

function linkMarkup(links) {
  return links.map((link, index) => link.href
    ? `<a class="action-link ${link.tone ?? ''}" href="${escapeHtml(link.href)}" ${link.href.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}>${serviceIcon(link.icon, link.brand)}<span>${escapeHtml(link.label)}</span></a>`
    : `<button type="button" class="action-link ${link.tone ?? ''}" data-link-action="${link.action}" data-index="${index}">${icon(link.icon)}<span>${escapeHtml(link.label)}</span></button>`).join('')
}

function showBoxActions(links) {
  const box = $('#box-actions')
  box.innerHTML = linkMarkup(links)
  box.hidden = !links.length
}

function persist(message = '') {
  try {
    storage.setItem(key, JSON.stringify(state))
    $('#saved-indicator').textContent = message
    toast(message)
  } catch {
    $('#saved-indicator').textContent = 'Browser storage is unavailable. Changes will last while this page stays open.'
  }
}

function nextDoseId() {
  const pending = state.meds.filter(med => doseStatus(med.id) === 'pending')
  const now = clockFormatter.format(new Date())
  return (pending.find(med => med.clock >= now) ?? pending[0])?.id
}

function paintBox(next) {
  boxState = next
  $('#device-stage').dataset.state = next
  $('#box-state span').textContent = tr(`status.${next}`)
  const listening = next === 'LISTENING'
  $('#listen span:last-child').textContent = listening ? tr('btn.stop') : tr('btn.listen')
  $('#device-button').setAttribute('aria-label', listening ? 'Stop listening' : 'Talk to your soundbox')
}

// Speaks through the voice adapter; `after` runs once, only for the current session.
function speak(text, during, after) {
  const session = currentSession
  $('#box-caption').textContent = text
  paintBox(during)
  let finished = false
  const done = () => {
    if (finished || session !== currentSession) return
    finished = true
    clearTimeout(playbackTimer)
    playbackTimer = undefined
    after()
  }
  if (!state.prefs.audio) return done()
  playbackTimer = setTimeout(() => { stopSpeaking(); done() }, 20000)
  say(text, langInfo(), voiceOptions()).then(done, done)
}

function stopSession() {
  currentSession += 1
  clearTimeout(listeningTimer)
  clearTimeout(playbackTimer)
  recognition?.abort()
  recognition = undefined
  cloudHandle?.stop(true)
  cloudHandle = undefined
  stopSpeaking()
  $('#chat-mic').setAttribute('aria-pressed', 'false')
  $('#assistant').classList.remove('listening')
}

function closeFallback() {
  clearTimeout(fallbackTimer)
  fallbackDose = undefined
  $('#confirm-fallback').hidden = true
}

function offerFallback() {
  const med = medFor(activeId)
  if (!med || activeDay !== dayKey() || doseStatus(med.id) !== 'pending') return false
  clearTimeout(fallbackTimer)
  fallbackDose = { id: med.id, day: activeDay }
  const copy = reply('fallback', language(), med)
  $('#fallback-copy').textContent = copy
  $('#confirm-fallback').hidden = false
  fallbackTimer = setTimeout(closeFallback, 25000)
  speak(copy, 'SPEAKING', () => paintBox('RETRY_NOISE'))
  return true
}

function retry(kind = 'noise') {
  attempt += 1
  speak(reply(kind, language()), 'SPEAKING', () => {
    paintBox('RETRY_NOISE')
    if (attempt >= 2) offerFallback()
  })
}

function selectDose(id) {
  stopSession()
  closeFallback()
  attempt = 0
  activeId = id
  activeDay = dayKey()
  paintBox('IDLE')
  renderSchedule()
}

function remind(id = 'sugar') {
  selectDose(id)
  showBoxActions([])
  const med = medFor(id)
  if (!med) return
  const canListen = micEnabled
  speak(reply('reminder', language(), med), 'REMINDING', () => {
    if (canListen) listen()
    else paintBox('IDLE')
  })
}

// Switches the reply language when cloud recognition detects a different supported language.
function adoptDetected(code) {
  if (!code) return
  if (language() === 'mix' && code === 'hi-IN') return
  const match = Object.entries(LANGUAGES).find(([id, info]) => info.sarvam === code && id !== 'mix')
  if (!match || match[0] === language()) return
  state.prefs.language = match[0]
  renderPreferences()
  persist(`Heard ${match[1].label}. Replying in ${match[1].native}.`)
}

// One listening turn. Cloud speech (auto language) when configured, otherwise browser recognition.
function startListening({ explicit = false, onText, onFail, onStart }) {
  stopSession()
  closeFallback()
  const session = currentSession
  if (caps.listen && navigator.mediaDevices?.getUserMedia && window.MediaRecorder) {
    // Short phrases are often misdetected (Tamil heard as Kannada), so a chosen Indian language is
    // passed as a hint. English and Hinglish keep auto-detection, where mixed speech is normal.
    const hint = ['en', 'mix'].includes(language()) ? 'unknown' : langInfo().sarvam ?? 'unknown'
    const handle = cloudListen({ maxMs: 8000, language: hint, onStart: () => { if (session === currentSession) { if (explicit) micEnabled = true; onStart() } } })
    cloudHandle = handle
    handle.result.then(({ transcript, language: detected }) => {
      if (session !== currentSession) return
      cloudHandle = undefined
      adoptDetected(detected)
      onText(transcript, 'cloud', undefined)
    }).catch(error => {
      if (session !== currentSession || error.code === 'cancelled') return
      cloudHandle = undefined
      if (error.code === 'not-allowed') micEnabled = false
      onFail(error.code === 'not-allowed' ? 'mic' : 'noise')
    })
    return
  }
  if (!Recognition) return onFail('mic')
  const recognizer = new Recognition()
  recognition = recognizer
  recognizer.lang = langInfo().speech
  recognizer.maxAlternatives = 1
  recognizer.interimResults = false
  recognizer.onstart = () => {
    if (session !== currentSession) return
    if (explicit) micEnabled = true
    onStart()
  }
  recognizer.onresult = event => {
    if (session !== currentSession) return
    const alternative = event.results[event.resultIndex]?.[0]
    if (alternative) onText(alternative.transcript, 'mic', alternative.confidence)
  }
  recognizer.onerror = event => {
    if (session !== currentSession) return
    stopSession()
    if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(event.error)) {
      micEnabled = false
      onFail('mic')
    } else onFail('noise')
  }
  recognizer.onend = () => {
    if (session !== currentSession) return
    stopSession()
    onFail('noise')
  }
  try {
    recognizer.start()
    onStart()
    listeningTimer = setTimeout(() => {
      if (session !== currentSession) return
      stopSession()
      onFail('noise')
    }, 8000)
  } catch {
    stopSession()
    onFail('mic')
  }
}

function listen(explicit = false) {
  if (typeof explicit !== 'boolean') explicit = false
  startListening({
    explicit,
    onStart: () => {
      paintBox('LISTENING')
      $('#box-caption').textContent = tr('soundbox.listening')
    },
    onText: (text, source, confidence) => processInput(text, source, confidence),
    onFail: kind => retry(kind),
  })
}

function toggleListening() {
  if (boxState === 'LISTENING') {
    stopSession()
    paintBox('IDLE')
    $('#box-caption').textContent = 'Listening stopped. You can type or try a sample.'
  } else listen(true)
}

function writeDose(intent, medId, source) {
  const result = applyAction(state, intent, medId, new Date(), source)
  if (state !== result.state) {
    state = result.state
    persist('Demo activity saved')
    renderSchedule()
    renderCare()
  }
  return result.outcome
}

function respond(result, source) {
  attempt = 0
  const med = medFor(result.medId)
  let outcome = result.intent
  if (['taken', 'skipped', 'refill'].includes(result.intent)) outcome = writeDose(result.intent, med.id, source)
  if (outcome === 'snooze') {
    clearTimeout(reminderTimer)
    reminderTimer = setTimeout(() => { if (dayKey() === activeDay) remind(med.id) }, 300000)
  }
  const logged = ['taken', 'already', 'skipped'].includes(outcome)
  const followUp = ['mic', 'cloud'].includes(source) && ['timing', 'strip', 'purpose'].includes(outcome)
  showBoxActions(linksFor(outcome, { medId: med?.id, target: result.target }))
  speak(replyText(outcome, result, med), 'SPEAKING', () => {
    if (followUp) return listen()
    paintBox(logged ? 'LOGGED' : 'IDLE')
  })
}

function replyText(outcome, result, med, code = language()) {
  if (outcome === 'call') {
    const person = contact(result.target)
    return reply(telLink(person.phone) ? 'call' : 'noNumber', code, null, state.meds, { name: person.name })
  }
  if (outcome === 'clinical') return `${reply('clinical', code, med, state.meds)} ${reply('emergency', code, med, state.meds)}`
  return reply(outcome, code, med, state.meds)
}

function processInput(text, source, confidence) {
  stopSession()
  closeFallback()
  showBoxActions([])
  const active = activeDay === dayKey() ? activeId : null
  const result = route(text, { source, confidence, activeId: active, noisy: $('#noise').checked })
  lastDebug = { text, ...result }
  renderDebug()
  paintBox('PROCESSING')
  if (result.intent === 'noise') return retry()
  if (result.intent !== 'help' || !hasSecondPass() || source === 'sample') return respond(result, source)
  // A dose report from the second pass never writes a dose directly; it opens the Confirm taken step.
  const session = currentSession
  secondPass(text, { activeId: active }).then(second => {
    if (session !== currentSession) return
    lastDebug = { ...lastDebug, translated: second.translated, intent: `${second.intent} (${second.by})` }
    renderDebug()
    if (['taken', 'skipped'].includes(second.intent)) return offerFallback() || respond({ ...second, intent: 'clarify' }, 'text')
    respond(second, 'text')
  }).catch(() => { if (session === currentSession) respond(result, source) })
}

const hasSecondPass = () => caps.understand || caps.translate
const CONTACT_ROLES = ['family', 'doctor', 'chemist']

// Checks a model guess the same way route() checks its own matches.
function checkGuess(guess, active, readOnly) {
  const base = { normalized: guess.english, source: 'text', mix: 'Model', medId: null, target: null }
  const medId = state.meds.some(med => med.id === guess.medId) ? guess.medId : null
  const { intent } = guess
  if (intent === 'call') return CONTACT_ROLES.includes(guess.target) ? { ...base, intent, target: guess.target } : { ...base, intent: 'clarify' }
  if (['clinical', 'schedule', 'source', 'help'].includes(intent) || (intent === 'purpose' && !medId)) return { ...base, intent }
  const doseWrite = intent === 'taken' || intent === 'skipped'
  if (doseWrite && medId && medId !== active) return { ...base, intent: 'clarify' }
  if (!medId && !(doseWrite && active)) return { ...base, intent: 'clarify' }
  if (readOnly && (doseWrite || intent === 'refill' || intent === 'snooze')) return { ...base, intent: 'readOnly' }
  return { ...base, intent, medId: medId ?? active }
}

// Second pass for phrases the router did not recognise: OpenAI picks a router intent, or Sarvam
// translates to English for the router. Replies are still written from the saved schedule.
async function secondPass(text, { activeId: active, readOnly = false }) {
  if (caps.understand) {
    try {
      const guess = await understand(text, state.meds)
      return { ...checkGuess(guess, active, readOnly), translated: guess.english, by: 'OpenAI' }
    } catch {}
  }
  if (!caps.translate) throw new Error('no second pass')
  const english = await translateToEnglish(text)
  return { ...route(english, { source: 'text', activeId: active, readOnly }), translated: english, by: 'translated' }
}

function renderDebug() {
  const values = lastDebug ? [
    ['Raw transcript', lastDebug.text], ['Input', lastDebug.source], ['Normalized', lastDebug.normalized],
    ['Language hint', lastDebug.mix], ['Confidence', lastDebug.confidence == null ? 'Unavailable' : Math.round(lastDebug.confidence * 100) + '%'],
    ['Intent', lastDebug.intent], ...(lastDebug.translated ? [['Translated', lastDebug.translated]] : []),
  ] : [['Input', 'Try a sample phrase to see the result.']]
  $('#speech-debug').replaceChildren(...values.map(([label, value]) => {
    const row = document.createElement('div')
    const term = document.createElement('dt')
    const detail = document.createElement('dd')
    term.textContent = label
    detail.textContent = value
    row.append(term, detail)
    return row
  }))
}

function renderSchedule() {
  const locale = language() === 'mix' ? 'en-IN' : langInfo().speech
  let date
  try { date = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(new Date()) }
  catch { date = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(new Date()) }
  $('#today-date').textContent = date
  const taken = state.meds.filter(med => doseStatus(med.id) === 'taken').length
  $('#day-count').textContent = tr('tally.count', { taken, total: state.meds.length })
  $('#tally-number').textContent = `${taken}/${state.meds.length}`
  $('#daily-tally').style.setProperty('--progress', taken / state.meds.length)
  const next = nextDoseId()
  $('#schedule-rows').innerHTML = state.meds.map(med => {
    const status = doseStatus(med.id)
    const selected = med.id === activeId && activeDay === dayKey()
    const level = Math.min(med.stock / 30, 1)
    const label = { taken: tr('dose.taken'), skipped: tr('dose.skipped') }[status] ?? tr('dose.pending')
    return `<button type="button" class="dose-row ${med.id === next ? 'is-next' : ''}" data-dose="${med.id}" aria-pressed="${selected}">
      <span class="pill-icon ${med.color}">${icon('pill')}</span>
      <span class="dose-name"><strong>${med.generic ?? med.name}${med.id === next ? ` <em class="next-badge">${tr('meds.upnext')}</em>` : ''}</strong>
        <span class="dose-generic">${tr('meds.for', { purpose: tr(`purpose.${med.id}`) })}</span>
        <small>${med.time} · ${tr(`meal.${med.meal}`)}</small><span class="stock-meter ${med.stock <= 3 ? 'low' : ''}" style="--level:${level}" aria-hidden="true"></span></span>
      <span class="dose-stock ${med.stock <= 3 ? 'low' : ''}">${tr('meds.left', { n: med.stock })}</span><span class="dose-state ${status}">${label}</span></button>`
  }).join('')
}

function renderCare() {
  const list = careFilter === 'family' ? state.events : state.tickets
  const open = state.tickets.filter(item => item.status === 'open').length
  $('#ticket-count').hidden = !open
  $('#ticket-count').textContent = open
  $$('[data-filter]').forEach(tab => tab.setAttribute('aria-pressed', tab.dataset.filter === careFilter))
  const feed = $('#activity-feed')
  if (!list.length) {
    const family = careFilter === 'family'
    feed.innerHTML = `<div class="empty">${icon(family ? 'message' : 'bag')}<div><strong>${tr(family ? 'family.empty.updates' : 'family.empty.refills')}</strong><p>${tr(family ? 'family.empty.updates.hint' : 'family.empty.refills.hint')}</p></div></div>`
    return
  }
  feed.innerHTML = list.slice(0, 12).map(item => {
    const med = medFor(item.medId)
    if (!med) return ''
    if (careFilter === 'family') {
      const title = tr(item.kind === 'taken' ? 'feed.taken' : 'feed.skipped', { med: med.name })
      const tag = sourceKeys.has(item.source) ? `<span class="feed-source">${tr(`feed.source.${item.source}`)}</span>` : ''
      return `<div class="feed-row ${item.kind}"><span class="feed-icon">${icon('message')}</span><div><strong>${title}</strong><small>${timeFormatter.format(item.at)} · Family preview</small></div>${tag}</div>`
    }
    const status = item.status === 'open' ? tr('feed.refill.open') : tr('feed.refill.sent')
    return `<div class="feed-row"><span class="feed-icon">${icon('bag')}</span><div><strong>${med.generic ?? med.name}</strong><small>Sharma Medical · ${status}</small></div>${item.status === 'open' ? `<button class="button outline dispatch" data-dispatch="${item.medId}">${tr('feed.dispatch')}</button>` : ''}</div>`
  }).join('')
}

function appendChat(text, from, sourceLabel = '', links = []) {
  const log = $('#chat-log')
  const message = document.createElement('div')
  message.className = `chat-message ${from === 'user' ? 'from-user' : ''}`
  const body = document.createElement('div')
  const paragraph = document.createElement('p')
  paragraph.textContent = text
  body.append(paragraph)
  if (from !== 'user') {
    const marker = document.createElement('span')
    marker.className = 'message-icon'
    marker.innerHTML = PARROT
    message.append(marker)
    const source = document.createElement('small')
    source.innerHTML = icon(sourceLabel === 'Safety handoff' ? 'doctor' : 'book')
    source.append(document.createTextNode(' ' + sourceLabel))
    body.append(source)
    if (links.length) {
      const row = document.createElement('div')
      row.className = 'action-links'
      row.innerHTML = linkMarkup(links)
      body.append(row)
    }
  }
  message.append(body)
  log.append(message)
  while (log.children.length > 25) log.firstElementChild.remove()
  log.scrollTop = log.scrollHeight
}

function talking(on) {
  $('.mascot-perch')?.classList.toggle('talking', on)
  parrot?.setMood(on ? 'talk' : 'idle')
}

function voiceOptions() {
  return { pace: state.prefs.slow ? 0.8 : 1 }
}

function speakAnswer(text, code) {
  if (!state.prefs.audio) return
  talking(true)
  say(text, langInfo(code), voiceOptions()).finally(() => talking(false))
}

function answer(text, intent, code, links = []) {
  appendChat(text, 'assistant', intent === 'clinical' ? 'Safety handoff' : ['schedule', 'timing', 'strip', 'stock', 'purpose'].includes(intent) ? 'From your prescription' : 'Saathi guide', links)
  speakAnswer(text, code)
}

function ask(text) {
  appendChat(text, 'user')
  const result = route(text, { activeId: activeDay === dayKey() ? activeId : null, readOnly: true })
  const code = result.mix === 'Latin script' && language() !== 'mix' ? 'en' : language()
  const finish = outcome => {
    const context = medFor(outcome.medId)
    const reply_ = outcome.intent === 'readOnly' ? t(code, 'ask.readonly') : replyText(outcome.intent, outcome, context, code)
    answer(reply_, outcome.intent, code, linksFor(outcome.intent, { medId: context?.id, target: outcome.target }))
  }
  if (result.intent !== 'help' || !hasSecondPass()) return finish(result)
  secondPass(text, { activeId: activeDay === dayKey() ? activeId : null, readOnly: true })
    .then(finish)
    .catch(() => finish(result))
}

function askCanned(kind) {
  appendChat(tr(`ask.chip.${kind}`), 'user')
  const code = language()
  const text = kind === 'schedule'
    ? reply('schedule', code, null, state.meds)
    : state.meds.map(med => reply(kind === 'stock' ? 'stock' : 'purpose', code, med, state.meds)).join(' ')
  answer(text, kind === 'stock' ? 'stock' : kind, code)
}

function toggleChatListening() {
  const button = $('#chat-mic')
  if (button.getAttribute('aria-pressed') === 'true') return stopSession()
  startListening({
    explicit: true,
    onStart: () => {
      button.setAttribute('aria-pressed', 'true')
      $('#assistant').classList.add('listening')
      parrot?.setMood('listen')
    },
    onText: text => {
      button.setAttribute('aria-pressed', 'false')
      if (text.trim()) ask(text.trim())
    },
    onFail: kind => {
      button.setAttribute('aria-pressed', 'false')
      appendChat(reply(kind, language()), 'assistant', 'Saathi guide')
    },
  })
}

function applyI18n() {
  const info = langInfo()
  document.documentElement.lang = info.speech.slice(0, 2)
  document.documentElement.dir = info.dir ?? 'ltr'
  $$('[data-i18n]').forEach(node => { node.textContent = tr(node.dataset.i18n, { name: node.dataset.name }) })
  $$('[data-i18n-placeholder]').forEach(node => { node.placeholder = tr(node.dataset.i18nPlaceholder) })
  $('#lang-current').textContent = language() === 'mix' ? 'Hinglish' : info.native
  const family = scriptFonts[language()]
  if (family && !document.querySelector(`link[data-font="${family}"]`)) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.dataset.font = family
    link.href = `https://fonts.googleapis.com/css2?family=${family.replaceAll(' ', '+')}:wght@400;600;700&display=swap`
    document.head.append(link)
  }
  document.documentElement.style.setProperty('--font', `"Geist", ${family ? `"${family}", ` : ''}"Mukta", "Noto Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`)
}

function renderVoiceInfo() {
  const info = langInfo()
  $('#voice-name').textContent = tr('settings.voice.label', { name: voiceName(info, caps) })
  const notes = [tr(caps.voice || caps.listen ? 'settings.provider.cloud' : 'settings.provider.browser')]
  if (caps.understand) notes.push(tr('settings.provider.understand'))
  $('#speech-provider-note').textContent = notes.join(' ')
}

function renderPreferences() {
  $('#language').value = language()
  const audio = $('#audio-button')
  audio.innerHTML = icon(state.prefs.audio ? 'volume' : 'muted')
  audio.setAttribute('aria-pressed', state.prefs.audio)
  audio.setAttribute('aria-label', state.prefs.audio ? 'Sound on' : 'Sound off')
  $('#large-text').checked = state.prefs.text
  $('#slow-voice').checked = state.prefs.slow
  document.documentElement.classList.toggle('large-text', state.prefs.text)
  applyI18n()
  paintBox(boxState)
  $('#phrases').replaceChildren(...(phraseSets[language()] ?? phraseSets.en).map(phrase => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = phrase
    button.addEventListener('click', () => { if (once(`chip:${phrase}`)) processInput(phrase, 'sample') })
    return button
  }))
  renderSchedule()
  renderCare()
  renderVoiceInfo()
  renderContacts()
}

function setLanguage(code, message = 'Voice preference saved') {
  if (!LANGUAGES[code]) return
  stopSession()
  closeFallback()
  paintBox('IDLE')
  state.prefs.language = code
  renderPreferences()
  persist(message)
  $('#box-caption').textContent = tr('soundbox.ready')
}

function openConnect(focus = 'family') {
  const order = state.meds.map(med => `<div class="order-row"><strong>${med.generic ?? med.name}</strong><div class="action-links">${linkMarkup(linksFor('order', { medId: med.id }))}</div></div>`).join('')
  const sectionIcons = { family: 'family', doctor: 'doctor', chemist: 'whatsapp', order: 'cart', emergency: 'siren' }
  const heading = (id, title) => `<h3><span class="section-icon">${serviceIcon(sectionIcons[id], id === 'emergency' ? EMERGENCY : undefined)}</span>${title}</h3>`
  const section = (id, title, links, extra = '') => `<section class="connect-section" data-section="${id}">${heading(id, title)}${extra}<div class="action-links">${linkMarkup(links)}</div></section>`
  $('#connect-body').innerHTML = [
    section('family', `${tr('contacts.family')} · ${escapeHtml(contact('family').name)}`, linksFor('call', { target: 'family' })),
    section('doctor', tr('connect.doctor'), [...linksFor('call', { target: 'doctor' }).slice(0, 1), { label: tr('connect.esanjeevani'), href: ESANJEEVANI, brand: 'esanjeevani', icon: 'doctor', tone: 'doctor' }]),
    section('chemist', `${tr('contacts.chemist')} · ${escapeHtml(contact('chemist').name)}`, linksFor('call', { target: 'chemist' })),
    `<section class="connect-section" data-section="order">${heading('order', tr('connect.order'))}<p class="microcopy">${tr('connect.order.hint')}</p>${order}</section>`,
    section('emergency', tr('connect.emergency'), [{ label: tr('connect.emergency'), href: `tel:${EMERGENCY}`, brand: EMERGENCY, icon: 'siren', tone: 'danger' }, { label: tr('connect.ambulance'), href: `tel:${AMBULANCE}`, brand: AMBULANCE, icon: 'ambulance', tone: 'danger' }]),
  ].join('')
  const dialog = $('#connect-dialog')
  if (!dialog.open) dialog.showModal()
  const target = $(`#connect-body [data-section="${focus}"]`)
  target?.classList.add('focus')
  target?.scrollIntoView({ block: 'nearest' })
  target?.querySelector('a, button')?.focus()
}

function renderContacts() {
  $('#contacts-fields').innerHTML = ['family', 'doctor', 'chemist'].map(who => {
    const person = contact(who)
    return `<fieldset class="contact-field"><legend>${tr(`contacts.${who}`)}</legend>
      <label><span>${tr('contacts.name')}</span><input name="${who}-name" value="${escapeHtml(person.name)}" maxlength="40" required autocomplete="off"></label>
      <label><span>${tr('contacts.phone')}</span><span class="phone-input"><b>+91</b><input name="${who}-phone" value="${escapeHtml(person.phone)}" inputmode="tel" autocomplete="off" placeholder="98765 43210"></span></label></fieldset>`
  }).join('')
}

// Ignores a repeat of the same action within a short window (double taps, double Enter).
const recent = new Map()
function once(key, ms = 700) {
  const now = Date.now()
  if (now - (recent.get(key) ?? 0) < ms) return false
  recent.set(key, now)
  return true
}

function bindEntry(form, input, submit) {
  $(form).addEventListener('submit', event => {
    event.preventDefault()
    const target = $(input)
    const value = target.value.trim()
    if (!value) return  // the field is cleared below, so a double tap on Send submits nothing twice
    target.value = ''
    submit(value)
  })
}

const actions = [
  ['Play 9 AM reminder', 'play', () => { jump('#soundbox'); remind() }],
  ['Talk to soundbox', 'mic', () => { jump('#soundbox'); toggleListening() }],
  ['Ask Saathi', 'chat', () => { jump('#assistant'); $('#chat-input').focus({ preventScroll: true }) }],
  ['Change language', 'globe', () => openLanguages()],
  ['Edit tablet counts', 'edit', () => openStock()],
  ['View family updates', 'family', () => jump('#care')],
  ['Settings', 'settings', () => jump('#settings')],
  ['Show me around', 'help', () => openTour()],
  ['Call family', 'phone', () => openConnect('family')],
  ['Call doctor', 'doctor', () => openConnect('doctor')],
  ['WhatsApp chemist', 'whatsapp', () => openConnect('chemist')],
  ['Order medicines', 'cart', () => openConnect('order')],
]
let tourModule
let parrot
let tourParrot
let tourParrotTimer
let parrotModule

// Loads the 3D parrot when WebGL works; the SVG parrot stays as the fallback.
function loadParrot() {
  parrotModule ??= import('./parrot3d.js').catch(() => null)
  return parrotModule
}

function mountHomeParrot() {
  loadParrot().then(module => {
    if (!module || parrot) return
    parrot = module.mountParrot($('#parrot-home'))
    if (parrot) $('.mascot-art').classList.add('has-3d')
  })
}

function mountTourParrot() {
  loadParrot().then(module => {
    if (!module) return
    tourParrot ??= module.mountParrot($('#parrot-tour'), { scale: 1.1 })
    if (tourParrot) $('#tour-mascot').classList.add('has-3d')
  })
}

function openTour() {
  tourModule ??= import('./tour.js')
  return tourModule.then(({ startTour }) => startTour({
    audio: () => state.prefs.audio,
    text: (name, vars) => tr(name, vars),
    say: text => say(text, langInfo(), voiceOptions()),
    stop: stopSpeaking,
    onOpen: () => {
      stopSession()
      closeFallback()
      paintBox('IDLE')
    },
    reveal,
    onStep: () => {
      tourParrot?.setMood('fly')
      clearTimeout(tourParrotTimer)
      tourParrotTimer = setTimeout(() => tourParrot?.setMood('talk'), 950)
    },
    onClose: () => {
      tourParrot?.setMood('idle')
      if (phone.matches) jump('#today')
      $('#tour-replay').focus({ preventScroll: true })
    },
  })).then(() => mountTourParrot()).catch(() => {})
}

let pendingLanguage
function renderLanguageGrid() {
  $('#lang-grid').innerHTML = Object.entries(LANGUAGES).map(([code, info]) => {
    const checked = code === pendingLanguage
    const sub = code === 'mix' ? 'Hindi + English' : info.label
    return `<button type="button" class="lang-option" role="radio" aria-checked="${checked}" data-lang="${code}" lang="${info.speech.slice(0, 2)}" dir="${info.dir ?? 'ltr'}"><b>${info.native}</b><span>${sub}</span></button>`
  }).join('')
}

function openLanguages() {
  pendingLanguage = language()
  renderLanguageGrid()
  const dialog = $('#lang-dialog')
  if (!dialog.open) dialog.showModal()
  $('#lang-grid [aria-checked="true"]')?.focus()
}

const VIEWS = { '#today': 'today', '#soundbox': 'today', '#schedule': 'medicines', '#assistant': 'ask', '#care': 'family', '#settings': 'settings' }
const CARDS = { today: '#soundbox', medicines: '#schedule', ask: '#assistant', family: '#care', settings: '#settings' }
const phone = matchMedia('(max-width: 820px)')
let spyLock = 0

function setView(view) {
  if (view) document.body.dataset.view = view
}

// Briefly animates a card's border so the person sees where they landed.
function spotlight(card) {
  if (!card) return
  card.classList.remove('spotlight')
  void card.offsetWidth
  card.classList.add('spotlight')
  clearTimeout(card.spotlightTimer)
  card.spotlightTimer = setTimeout(() => card.classList.remove('spotlight'), 3300)
  if (card.id === 'assistant') parrot?.setMood('happy')
}

function jump(hash) {
  const view = VIEWS[hash]
  if (!view) return
  if (location.hash !== hash) history.pushState(null, '', hash)
  spyLock = Date.now() + 1200
  setNav(hash === '#soundbox' ? '#today' : hash)
  const card = $(CARDS[view])
  if (phone.matches) {
    setView(view)
    window.scrollTo({ top: 0, behavior: 'instant' })
  } else {
    const target = view === 'today' ? $('#today') : card
    target.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  spotlight(card)
}

// Reveals the phone tab that holds an element (used by the tour).
function reveal(selector) {
  const node = selector && $(selector)
  if (!node || !phone.matches) return
  const card = node.closest('.card')
  const view = (card && Object.entries(CARDS).find(([, id]) => id === `#${card.id}`)?.[0]) || 'today'
  setView(view)
  setNav(view === 'today' ? '#today' : CARDS[view])
}

function moveIndicator() {
  const current = $('.app-nav a[aria-current]')
  const bar = $('.nav-indicator')
  if (!current || !bar) return
  bar.style.width = `${current.offsetWidth}px`
  bar.style.transform = `translateX(${current.offsetLeft}px)`
}

function setNav(current) {
  $$('.app-nav a').forEach(link => {
    if (link.getAttribute('href') === current) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  })
  moveIndicator()
}

function watchSections() {
  const sections = { soundbox: '#today', schedule: '#schedule', assistant: '#assistant', care: '#care', settings: '#settings' }
  const visible = new Map()
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => visible.set(entry.target.id, entry.intersectionRatio))
    if (phone.matches || Date.now() < spyLock) return
    if (scrollY < 120) return setNav('#today')
    const best = [...visible.entries()].sort((a, b) => b[1] - a[1])[0]
    if (best && best[1] > 0) setNav(sections[best[0]])
  }, { threshold: [0, 0.25, 0.5, 0.75, 1], rootMargin: '-80px 0px -35% 0px' })
  Object.keys(sections).forEach(id => observer.observe(document.getElementById(id)))
}

function showCommands() {
  const dialog = $('#commands')
  if (dialog.open) return
  $('#command-search').value = ''
  renderCommands()
  dialog.showModal()
  $('#command-search').focus()
}

function renderCommands() {
  keyboardIndex = -1
  const query = $('#command-search').value.toLowerCase().trim()
  const matches = actions.map(([label, symbol], index) => ({ label, symbol, index })).filter(item => item.label.toLowerCase().includes(query))
  $('#command-list').innerHTML = matches.length ? matches.map(item => `<button type="button" data-action="${item.index}">${icon(item.symbol)}${item.label}</button>`).join('') : '<p class="microcopy">No actions match your search.</p>'
}

function openStock() {
  $('#stock-error').textContent = ''
  $('#stock-fields').innerHTML = state.meds.map(med => `<label class="stock-field"><span>${med.name}</span><input type="number" min="0" max="999" step="1" required name="${med.id}" value="${med.stock}" inputmode="numeric"></label>`).join('')
  $('#stock-dialog').showModal()
}

function bindUI() {
  $('.app-nav').addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]')
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const hash = link.getAttribute('href')
    jump(hash)
    $(hash)?.focus({ preventScroll: true })
  })
  addEventListener('hashchange', () => {
    const hash = VIEWS[location.hash] ? location.hash : '#today'
    setNav(hash === '#soundbox' ? '#today' : hash)
    if (phone.matches) setView(VIEWS[hash])
  })
  $('#language').replaceChildren(...Object.entries(LANGUAGES).map(([value, info]) => new Option(value === 'mix' ? 'Hinglish' : `${info.native} · ${info.label}`, value)))
  $('#language').addEventListener('change', event => setLanguage(event.target.value))
  $('#lang-open').addEventListener('click', openLanguages)
  $('#lang-grid').addEventListener('click', event => {
    const option = event.target.closest('[data-lang]')
    if (!option) return
    pendingLanguage = option.dataset.lang
    renderLanguageGrid()
    $(`#lang-grid [data-lang="${pendingLanguage}"]`)?.focus()
    $('#lang-title').textContent = t(pendingLanguage, 'lang.title')
    $('#lang-dialog .lang-head p').textContent = t(pendingLanguage, 'lang.subtitle')
    $('#lang-continue').textContent = t(pendingLanguage, 'lang.continue')
  })
  $('#lang-grid').addEventListener('keydown', event => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    const options = $$('#lang-grid [data-lang]')
    const index = options.indexOf(document.activeElement)
    const step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1
    options[(index + step + options.length) % options.length]?.click()
  })
  $('#lang-continue').addEventListener('click', () => {
    const firstVisit = readStore(WELCOME_KEY) !== 'done'
    writeStore(WELCOME_KEY, 'done')
    setLanguage(pendingLanguage ?? language(), 'Language saved')
    $('#lang-dialog').close()
    if (firstVisit && readStore(TOUR_KEY) !== 'done') setTimeout(openTour, 250)
  })
  $('#lang-dialog').addEventListener('cancel', () => writeStore(WELCOME_KEY, 'done'))
  $('#audio-button').addEventListener('click', () => {
    state.prefs.audio = !state.prefs.audio
    if (!state.prefs.audio) {
      stopSession()
      paintBox('IDLE')
    }
    renderPreferences()
    persist('Sound preference saved')
  })
  $('#slow-voice').addEventListener('change', event => {
    state.prefs.slow = event.target.checked
    renderPreferences()
    persist('Speaking speed saved')
    // Plays the next reminder so the person hears the new speed straight away.
    const med = medFor(nextDoseId()) ?? state.meds[0]
    if (state.prefs.audio && med) speakAnswer(reply('reminder', language(), med, state.meds), language())
  })
  $('#large-text').addEventListener('change', event => {
    state.prefs.text = event.target.checked
    renderPreferences()
    persist('Text size saved')
  })
  $('#remind').addEventListener('click', () => { if (once('remind')) remind() })
  $('#listen').addEventListener('click', toggleListening)
  $('#device-button').addEventListener('click', toggleListening)
  $('#chat-mic').addEventListener('click', toggleChatListening)
  $$('[data-connect]').forEach(button => button.addEventListener('click', () => openConnect(button.dataset.connect)))
  document.addEventListener('click', event => {
    const action = event.target.closest('[data-link-action]')?.dataset.linkAction
    if (!action) return
    if (action === 'order') openConnect('order')
    if (action === 'contacts') {
      document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close())
      jump('#settings')
      $('#contacts-form input')?.focus({ preventScroll: true })
    }
  })
  $('#contacts-form').addEventListener('submit', event => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const next = {}
    for (const who of ['family', 'doctor', 'chemist']) {
      const name = String(fields.get(`${who}-name`) ?? '').trim().slice(0, 40)
      const raw = String(fields.get(`${who}-phone`) ?? '').trim()
      const phone = raw ? indianMobile(raw) : ''
      $(`#contacts-form [name="${who}-phone"]`).setAttribute('aria-invalid', String(phone === null))
      $(`#contacts-form [name="${who}-name"]`).setAttribute('aria-invalid', String(!name))
      if (!name || phone === null) {
        $('#contacts-error').textContent = tr('contacts.invalid')
        $(`#contacts-form [name="${who}-${name ? 'phone' : 'name'}"]`).focus()
        return
      }
      next[who] = { ...contact(who), name, phone }
    }
    $('#contacts-error').textContent = ''
    state.contacts = next
    persist('Contacts saved')
    renderContacts()
  })
  $('#schedule-rows').addEventListener('click', event => {
    const row = event.target.closest('[data-dose]')
    if (!row) return
    const id = row.dataset.dose
    selectDose(id)
    $('#box-caption').textContent = tr('soundbox.selected', { med: medFor(id).generic ?? medFor(id).name })
    $('#schedule-rows').querySelector(`[data-dose="${id}"]`)?.focus({ preventScroll: true })
  })
  $('#confirm-button').addEventListener('click', () => {
    if (!once('confirm', 1500)) return
    const mode = fallbackDose
    if (!mode || mode.day !== dayKey() || activeId !== mode.id || doseStatus(mode.id) !== 'pending') return closeFallback()
    stopSession()
    closeFallback()
    attempt = 0
    const outcome = writeDose('taken', mode.id, 'button')
    speak(reply(outcome, language(), medFor(mode.id)), 'SPEAKING', () => paintBox('LOGGED'))
    parrot?.setMood('happy')
  })
  $('#cancel-confirm').addEventListener('click', closeFallback)
  bindEntry('#voice-form', '#voice-input', value => processInput(value, 'text'))
  bindEntry('#chat-form', '#chat-input', ask)
  $$('[data-chat]').forEach(button => button.addEventListener('click', () => { if (once(`ask:${button.dataset.chat}`)) askCanned(button.dataset.chat) }))
  $$('[data-filter]').forEach(button => button.addEventListener('click', () => { careFilter = button.dataset.filter; renderCare() }))
  $('#activity-feed').addEventListener('click', event => {
    const medId = event.target.closest('[data-dispatch]')?.dataset.dispatch
    if (!medId) return
    state.tickets = state.tickets.map(ticket => ticket.medId === medId && ticket.status === 'open' ? { ...ticket, status: 'dispatched' } : ticket)
    persist('Refill preview saved')
    renderCare()
  })
  $('#stock-open').addEventListener('click', openStock)
  $('#stock-form').addEventListener('submit', event => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (SAMPLE.some(med => !fields.get(med.id) || !/^\d{1,3}$/.test(fields.get(med.id)))) {
      $('#stock-error').textContent = 'Enter a whole number from 0 to 999 for each medicine.'
      return
    }
    const changed = state.meds.filter(med => Number(fields.get(med.id)) !== med.stock).map(med => med.id)
    state.meds = state.meds.map(med => ({ ...med, stock: Number(fields.get(med.id)) }))
    for (const id of changed) if (medFor(id).stock <= 3) state = applyAction(state, 'refill', id).state
    persist('Tablet counts saved')
    renderSchedule()
    renderCare()
    $('#stock-dialog').close()
  })
  $('#reset-open').addEventListener('click', () => $('#reset-dialog').showModal())
  $('#reset-confirm').addEventListener('click', () => {
    clearTimeout(reminderTimer)
    state = { ...freshState(), prefs: state.prefs, contacts: state.contacts }
    $('#noise').checked = false
    lastDebug = undefined
    selectDose('sugar')
    renderDebug()
    renderCare()
    $('#chat-log').querySelectorAll('.chat-message:not(:first-child)').forEach(message => message.remove())
    $('#box-caption').textContent = tr('soundbox.ready')
    persist('Demo data reset')
    $('#reset-dialog').close()
  })
  $$('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()))
  $('#tour-replay').addEventListener('click', openTour)
  $$('[data-tour-replay]').forEach(button => button.addEventListener('click', openTour))
  $('#command-search').addEventListener('input', renderCommands)
  $('#command-list').addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action
    if (action == null) return
    $('#commands').close()
    actions[Number(action)][2]()
  })
  $('#commands').addEventListener('keydown', event => {
    const options = [...$('#command-list').querySelectorAll('button')]
    if (!options.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const direction = event.key === 'ArrowDown' ? 1 : -1
      keyboardIndex = keyboardIndex === -1 ? (direction === 1 ? 0 : options.length - 1) : (keyboardIndex + direction + options.length) % options.length
      options[keyboardIndex].focus()
    } else if (event.key === 'Enter' && event.target === $('#command-search')) {
      event.preventDefault()
      options[0].click()
    }
  })
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
      event.preventDefault()
      showCommands()
    }
  })
  addEventListener('storage', event => {
    if (event.key !== key) return
    state = loadState(storage)
    renderPreferences()
  })
  window.speechSynthesis?.addEventListener?.('voiceschanged', renderVoiceInfo)
}

$$('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon) })
$$('[data-art]').forEach(node => { node.innerHTML = node.dataset.art === 'logo' ? LOGO : PARROT })
bindUI()
renderPreferences()
renderDebug()
paintBox('IDLE')
$('#box-caption').textContent = tr('soundbox.ready')
watchSections()
document.body.dataset.view = VIEWS[location.hash] ?? 'today'
setNav(location.hash && VIEWS[location.hash] ? (location.hash === '#soundbox' ? '#today' : location.hash) : '#today')
addEventListener('resize', moveIndicator)
document.addEventListener('focusin', event => {
  if (!event.target.matches('input:not([type="checkbox"]), select, textarea') || !phone.matches) return
  document.body.classList.add('typing')
  setTimeout(() => event.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
})
document.addEventListener('focusout', () => setTimeout(() => {
  if (!document.activeElement?.matches?.('input:not([type="checkbox"]), select, textarea')) document.body.classList.remove('typing')
}, 50))
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js').catch(() => {})
document.fonts?.ready.then(moveIndicator)
addEventListener('pointermove', event => parrot?.lookAt(event.clientX, event.clientY), { passive: true })
// Tap ripple on interactive controls.
document.addEventListener('pointerdown', event => {
  const control = event.target.closest('.button, .chips button, .quick-tile, .action-link, .app-nav a, .icon-button, .lang-option, .lang-button, .dose-row, .device-touch, .activity-tabs button')
  if (!control || control.disabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const rect = control.getBoundingClientRect()
  const size = Math.max(rect.width, rect.height) * 2
  const wave = document.createElement('span')
  wave.className = 'ripple'
  Object.assign(wave.style, { width: `${size}px`, height: `${size}px`, left: `${event.clientX - rect.left - size / 2}px`, top: `${event.clientY - rect.top - size / 2}px` })
  control.append(wave)
  wave.addEventListener('animationend', () => wave.remove())
})
const loadScenes = () => import('./scenes.js').then(({ mountScenes }) => mountScenes()).catch(() => {})
if ('requestIdleCallback' in window) requestIdleCallback(() => { loadScenes(); mountHomeParrot() }, { timeout: 1200 })
else setTimeout(() => { loadScenes(); mountHomeParrot() }, 100)
speechCapabilities().then(result => { caps = result; renderVoiceInfo() })
if (readStore(WELCOME_KEY) !== 'done') setTimeout(openLanguages, 500)
else if (readStore(TOUR_KEY) !== 'done') setTimeout(openTour, 900)
