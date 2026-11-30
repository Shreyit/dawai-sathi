import './style.css'
import { LANGUAGES, SAMPLE, applyAction, dayKey, doseId, freshState, loadState, phraseSets, reply, route } from './brain.js'
import { t } from './i18n.js'
import { icon } from './icons.js'
import { LOGO, PARROT } from './art.js'
import { Recognition, cloudListen, say, speechCapabilities, stopSpeaking, translateToEnglish, voiceName } from './voice.js'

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
let caps = { sarvam: false }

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

function talking(on) {
  $('.mascot-perch')?.classList.toggle('talking', on)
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
  say(text, langInfo()).then(done, done)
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
  talking(false)
  $('#chat-mic').setAttribute('aria-pressed', 'false')
}

function closeFallback() {
  clearTimeout(fallbackTimer)
  fallbackDose = undefined
  $('#confirm-fallback').hidden = true
}

function offerFallback() {
  const med = medFor(activeId)
  if (!med || activeDay !== dayKey() || doseStatus(med.id) !== 'pending') return
  clearTimeout(fallbackTimer)
  fallbackDose = { id: med.id, day: activeDay }
  const copy = reply('fallback', language(), med)
  $('#fallback-copy').textContent = copy
  $('#confirm-fallback').hidden = false
  fallbackTimer = setTimeout(closeFallback, 25000)
  speak(copy, 'SPEAKING', () => paintBox('RETRY_NOISE'))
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
  if (caps.sarvam && navigator.mediaDevices?.getUserMedia && window.MediaRecorder) {
    const handle = cloudListen({ maxMs: 8000, onStart: () => { if (session === currentSession) { if (explicit) micEnabled = true; onStart() } } })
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
  speak(reply(outcome, language(), med, state.meds), 'SPEAKING', () => {
    if (followUp) return listen()
    paintBox(logged ? 'LOGGED' : 'IDLE')
  })
}

function processInput(text, source, confidence) {
  stopSession()
  closeFallback()
  const active = activeDay === dayKey() ? activeId : null
  const result = route(text, { source, confidence, activeId: active, noisy: $('#noise').checked })
  lastDebug = { text, ...result }
  renderDebug()
  paintBox('PROCESSING')
  if (result.intent === 'noise') return retry()
  if (result.intent !== 'help' || !caps.sarvam || source === 'sample') return respond(result, source)
  // Unrecognised phrase: translate to English and route again. Translated text never writes a dose
  // directly; a recognised dose report opens the Confirm taken step instead.
  const session = currentSession
  translateToEnglish(text).then(english => {
    if (session !== currentSession) return
    const second = route(english, { source: 'text', activeId: active, noisy: false })
    lastDebug = { ...lastDebug, translated: english, intent: `${second.intent} (translated)` }
    renderDebug()
    if (['taken', 'skipped'].includes(second.intent)) return offerFallback()
    respond(second, 'text')
  }).catch(() => { if (session === currentSession) respond(result, source) })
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

function appendChat(text, from, sourceLabel = '') {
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
  }
  message.append(body)
  log.append(message)
  while (log.children.length > 25) log.firstElementChild.remove()
  log.scrollTop = log.scrollHeight
}

function speakAnswer(text, code) {
  if (!state.prefs.audio) return
  talking(true)
  say(text, langInfo(code)).finally(() => talking(false))
}

function answer(text, intent, code) {
  appendChat(text, 'assistant', intent === 'clinical' ? 'Safety handoff' : ['schedule', 'timing', 'strip', 'stock', 'purpose'].includes(intent) ? 'From your prescription' : 'Saathi guide')
  speakAnswer(text, code)
}

function ask(text) {
  appendChat(text, 'user')
  const result = route(text, { activeId: activeDay === dayKey() ? activeId : null, readOnly: true })
  const code = result.mix === 'Latin script' && language() !== 'mix' ? 'en' : language()
  const finish = outcome => {
    const context = medFor(outcome.medId)
    const reply_ = outcome.intent === 'readOnly' ? t(code, 'ask.readonly') : reply(outcome.intent, code, context, state.meds)
    answer(reply_, outcome.intent, code)
  }
  if (result.intent !== 'help' || !caps.sarvam) return finish(result)
  translateToEnglish(text)
    .then(english => finish(route(english, { activeId: activeDay === dayKey() ? activeId : null, readOnly: true })))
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
    onStart: () => button.setAttribute('aria-pressed', 'true'),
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
  document.documentElement.style.setProperty('--font', `"Plus Jakarta Sans", ${family ? `"${family}", ` : ''}"Mukta", "Noto Sans", system-ui, -apple-system, "Segoe UI", sans-serif`)
}

function renderVoiceInfo() {
  const info = langInfo()
  const cloud = caps.sarvam && Boolean(info.sarvam)
  $('#voice-name').textContent = tr('settings.voice.label', { name: voiceName(info.speech, cloud) })
  $('#speech-provider-note').textContent = tr(caps.sarvam ? 'settings.provider.cloud' : 'settings.provider.browser')
}

function renderPreferences() {
  $('#language').value = language()
  const audio = $('#audio-button')
  audio.innerHTML = icon(state.prefs.audio ? 'volume' : 'muted')
  audio.setAttribute('aria-pressed', state.prefs.audio)
  audio.setAttribute('aria-label', state.prefs.audio ? 'Sound on' : 'Sound off')
  $('#large-text').checked = state.prefs.text
  document.documentElement.classList.toggle('large-text', state.prefs.text)
  applyI18n()
  paintBox(boxState)
  $('#phrases').replaceChildren(...(phraseSets[language()] ?? phraseSets.en).map(phrase => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = phrase
    button.addEventListener('click', () => processInput(phrase, 'sample'))
    return button
  }))
  renderSchedule()
  renderCare()
  renderVoiceInfo()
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

function bindEntry(form, input, submit) {
  $(form).addEventListener('submit', event => {
    event.preventDefault()
    const target = $(input)
    const value = target.value.trim()
    if (!value) return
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
]
let smoothScroll
let tourModule

function openTour() {
  tourModule ??= import('./tour.js')
  return tourModule.then(({ startTour }) => startTour({
    scrollTo: y => smoothScroll ? smoothScroll(y) : window.scrollTo({ top: y }),
    audio: () => state.prefs.audio,
    text: (name, vars) => tr(name, vars),
    say: text => say(text, langInfo()),
    stop: stopSpeaking,
    onOpen: () => {
      stopSession()
      closeFallback()
      paintBox('IDLE')
    },
    onClose: () => $('#tour-replay').focus({ preventScroll: true }),
  })).catch(() => {})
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

function jump(hash) {
  const target = document.querySelector(hash)
  if (!target) return
  if (location.hash !== hash) history.pushState(null, '', hash)
  setNav(hash === '#soundbox' ? '#today' : hash)
  if (smoothScroll) smoothScroll(target)
  else target.scrollIntoView({ block: 'start' })
}

function setNav(current) {
  $$('.app-nav a').forEach(link => {
    if (link.getAttribute('href') === current) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  })
}

function watchSections() {
  const sections = { soundbox: '#today', schedule: '#schedule', assistant: '#assistant', care: '#care', settings: '#settings' }
  const visible = new Map()
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => visible.set(entry.target.id, entry.intersectionRatio))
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
  addEventListener('hashchange', () => setNav(location.hash || '#today'))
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
  $('#large-text').addEventListener('change', event => {
    state.prefs.text = event.target.checked
    renderPreferences()
    persist('Text size saved')
  })
  $('#remind').addEventListener('click', () => remind())
  $('#listen').addEventListener('click', toggleListening)
  $('#device-button').addEventListener('click', toggleListening)
  $('#chat-mic').addEventListener('click', toggleChatListening)
  $('#schedule-rows').addEventListener('click', event => {
    const row = event.target.closest('[data-dose]')
    if (!row) return
    const id = row.dataset.dose
    selectDose(id)
    $('#box-caption').textContent = tr('soundbox.selected', { med: medFor(id).generic ?? medFor(id).name })
    $('#schedule-rows').querySelector(`[data-dose="${id}"]`)?.focus({ preventScroll: true })
  })
  $('#confirm-button').addEventListener('click', () => {
    const mode = fallbackDose
    if (!mode || mode.day !== dayKey() || activeId !== mode.id || doseStatus(mode.id) !== 'pending') return closeFallback()
    stopSession()
    closeFallback()
    attempt = 0
    const outcome = writeDose('taken', mode.id, 'button')
    speak(reply(outcome, language(), medFor(mode.id)), 'SPEAKING', () => paintBox('LOGGED'))
  })
  $('#cancel-confirm').addEventListener('click', closeFallback)
  bindEntry('#voice-form', '#voice-input', value => processInput(value, 'text'))
  bindEntry('#chat-form', '#chat-input', ask)
  $$('[data-chat]').forEach(button => button.addEventListener('click', () => askCanned(button.dataset.chat)))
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
    state = { ...freshState(), prefs: state.prefs }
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
if (location.hash) setNav(location.hash)
speechCapabilities().then(result => { caps = result; renderVoiceInfo() })
import('./motion.js').then(({ mountMotion }) => { smoothScroll = mountMotion() }).catch(() => {})
const loadScenes = () => import('./scenes.js').then(({ mountScenes }) => mountScenes()).catch(() => {})
if ('requestIdleCallback' in window) requestIdleCallback(loadScenes, { timeout: 1200 })
else setTimeout(loadScenes, 100)
if (readStore(WELCOME_KEY) !== 'done') setTimeout(openLanguages, 500)
else if (readStore(TOUR_KEY) !== 'done') setTimeout(openTour, 900)
