import './style.css'
import { LANGUAGES, SAMPLE, applyAction, dayKey, doseId, freshState, loadState, phraseSets, reply, route } from './brain.js'
import { icon } from './icons.js'

const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]
const key = 'dawai-saathi.v1'
const speech = window.speechSynthesis
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition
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
let listeningTimer
let reminderTimer
let playbackTimer
let fallbackTimer
let micEnabled = false
let fallbackDose
let lastDebug
let keyboardIndex = -1

const statusLabels = {
  IDLE: 'Ready', REMINDING: 'Reminder', LISTENING: 'Listening', PROCESSING: 'Checking',
  SPEAKING: 'Speaking', LOGGED: 'Reported', RETRY_NOISE: 'Try again',
}
const dateFormatter = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })
const timeFormatter = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const medFor = id => state.meds.find(med => med.id === id)
const doseStatus = id => state.doses[doseId(id)] ?? 'pending'
const language = () => state.prefs.language
const localMeal = med => ['After breakfast', 'Before lunch', 'After dinner'][med.meal]
const clockFormatter = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' })
const sourceLabels = { mic: 'by voice', sample: 'sample phrase', text: 'typed reply', button: 'confirm button' }
let toastTimer

function toast(message) {
  if (!message) return
  const node = $('#toast')
  node.textContent = message
  node.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => node.classList.remove('show'), 2200)
}

function nextDoseId() {
  const pending = state.meds.filter(med => doseStatus(med.id) === 'pending')
  const now = clockFormatter.format(new Date())
  return (pending.find(med => med.clock >= now) ?? pending[0])?.id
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

function paintBox(next) {
  boxState = next
  $('#device-stage').dataset.state = next
  $('#box-state span').textContent = statusLabels[next]
  const listening = next === 'LISTENING'
  $('#listen span:last-child').textContent = listening ? 'Stop listening' : 'Talk to box'
  $('#device-button').setAttribute('aria-label', listening ? 'Stop listening' : 'Talk to your soundbox')
}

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
  if (!speech || !state.prefs.audio) return done()
  try {
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = LANGUAGES[language()][1]
    const voices = speech.getVoices()
    const voice = voices.find(item => item.lang === utterance.lang) ?? voices.find(item => item.lang.startsWith(utterance.lang.slice(0, 2)))
    if (voice) utterance.voice = voice
    utterance.rate = 0.9
    utterance.onend = done
    utterance.onerror = done
    playbackTimer = setTimeout(() => { speech.cancel(); done() }, 12000)
    speech.speak(utterance)
  } catch {
    done()
  }
}

function stopSession() {
  currentSession += 1
  clearTimeout(listeningTimer)
  clearTimeout(playbackTimer)
  recognition?.abort()
  recognition = undefined
  speech?.cancel()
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

function listen(explicit = false) {
  if (typeof explicit !== 'boolean') explicit = false
  if (!Recognition) return retry('mic')
  stopSession()
  closeFallback()
  const session = currentSession
  const recognizer = new Recognition()
  recognition = recognizer
  recognizer.lang = LANGUAGES[language()][1]
  recognizer.maxAlternatives = 1
  recognizer.interimResults = false
  recognizer.onstart = () => {
    if (session !== currentSession) return
    if (explicit) micEnabled = true
    paintBox('LISTENING')
  }
  recognizer.onresult = event => {
    if (session !== currentSession) return
    const alternative = event.results[event.resultIndex]?.[0]
    if (alternative) processInput(alternative.transcript, 'mic', alternative.confidence)
  }
  recognizer.onerror = event => {
    if (session !== currentSession) return
    stopSession()
    if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(event.error)) {
      micEnabled = false
      retry('mic')
    } else retry()
  }
  recognizer.onend = () => {
    if (session !== currentSession) return
    stopSession()
    retry()
  }
  try {
    recognizer.start()
    paintBox('LISTENING')
    $('#box-caption').textContent = 'Listening for up to eight seconds…'
    listeningTimer = setTimeout(() => {
      if (session !== currentSession) return
      stopSession()
      retry()
    }, 8000)
  } catch {
    stopSession()
    retry('mic')
  }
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

function processInput(text, source, confidence) {
  stopSession()
  closeFallback()
  const active = activeDay === dayKey() ? activeId : null
  const result = route(text, { source, confidence, activeId: active, noisy: $('#noise').checked })
  lastDebug = { text, ...result }
  renderDebug()
  paintBox('PROCESSING')
  if (result.intent === 'noise') return retry()
  attempt = 0
  const med = medFor(result.medId)
  let outcome = result.intent
  if (['taken', 'skipped', 'refill'].includes(result.intent)) outcome = writeDose(result.intent, med.id, source)
  if (outcome === 'snooze') {
    clearTimeout(reminderTimer)
    reminderTimer = setTimeout(() => { if (dayKey() === activeDay) remind(med.id) }, 300000)
  }
  const logged = ['taken', 'already', 'skipped'].includes(outcome)
  const followUp = source === 'mic' && ['timing', 'strip'].includes(outcome)
  speak(reply(outcome, language(), med, state.meds), 'SPEAKING', () => {
    if (followUp) return listen()
    paintBox(logged ? 'LOGGED' : 'IDLE')
  })
}

function renderDebug() {
  const values = lastDebug ? [
    ['Raw transcript', lastDebug.text], ['Input', lastDebug.source], ['Normalized', lastDebug.normalized],
    ['Language hint', lastDebug.mix], ['Confidence', lastDebug.confidence == null ? 'Unavailable' : Math.round(lastDebug.confidence * 100) + '%'],
    ['Intent', lastDebug.intent],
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
  $('#today-date').textContent = dateFormatter.format(new Date())
  const taken = state.meds.filter(med => doseStatus(med.id) === 'taken').length
  $('#day-count').textContent = `${taken} of ${state.meds.length} reported taken`
  $('#daily-tally').style.setProperty('--progress', taken / state.meds.length)
  const next = nextDoseId()
  $('#schedule-rows').innerHTML = state.meds.map(med => {
    const status = doseStatus(med.id)
    const selected = med.id === activeId && activeDay === dayKey()
    const level = Math.min(med.stock / 30, 1)
    return `<button type="button" class="dose-row ${med.id === next ? 'is-next' : ''}" data-dose="${med.id}" aria-pressed="${selected}">
      <span class="pill-icon ${med.color}">${icon('pill')}</span><span class="dose-name"><strong>${med.name}${med.id === next ? ' <em class="next-badge">Up next</em>' : ''}</strong><small>${med.time} · ${localMeal(med)}</small><span class="stock-meter ${med.stock <= 3 ? 'low' : ''}" style="--level:${level}" aria-hidden="true"></span></span>
      <span class="dose-stock ${med.stock <= 3 ? 'low' : ''}">${med.stock} left</span><span class="dose-state ${status}">${status === 'taken' ? 'Reported' : status === 'skipped' ? 'Skipped' : 'Pending'}</span></button>`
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
    feed.innerHTML = `<div class="empty">${icon(careFilter === 'family' ? 'message' : 'bag')}<div><strong>${careFilter === 'family' ? 'No dose updates yet' : 'No refill requests yet'}</strong><p>${careFilter === 'family' ? 'A reported dose will appear here.' : 'Try asking the soundbox for a refill.'}</p></div></div>`
    return
  }
  feed.innerHTML = list.slice(0, 12).map(item => {
    const med = medFor(item.medId)
    if (!med) return ''
    if (careFilter === 'family') {
      const kind = item.kind === 'taken' ? 'reported taken' : 'reported skipped'
      return `<div class="feed-row ${item.kind}"><span class="feed-icon">${icon('message')}</span><div><strong>${med.name} ${kind}</strong><small>${timeFormatter.format(item.at)} · Family preview</small></div>${sourceLabels[item.source] ? `<span class="feed-source">${sourceLabels[item.source]}</span>` : ''}</div>`
    }
    return `<div class="feed-row"><span class="feed-icon">${icon('bag')}</span><div><strong>${med.name}</strong><small>Sharma Medical · ${item.status === 'open' ? 'Refill requested' : 'Dispatch simulated'}</small></div>${item.status === 'open' ? `<button class="button outline dispatch" data-dispatch="${item.medId}">Dispatch</button>` : ''}</div>`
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
    marker.innerHTML = icon('spark')
    message.append(marker)
    const source = document.createElement('small')
    source.innerHTML = icon(sourceLabel === 'Safety handoff' ? 'shield' : 'book')
    source.append(document.createTextNode(' ' + sourceLabel))
    body.append(source)
  }
  message.append(body)
  log.append(message)
  while (log.children.length > 25) log.firstElementChild.remove()
  log.scrollTop = log.scrollHeight
}

function ask(text) {
  const result = route(text, { activeId: activeDay === dayKey() ? activeId : null, readOnly: true })
  const context = medFor(result.medId)
  const localized = result.mix === 'Devanagari' || result.mix.startsWith('Romanized') ? language() : 'en'
  const answer = result.intent === 'readOnly'
    ? 'To report a dose, snooze, or request a refill, use the soundbox controls.'
    : reply(result.intent, localized, context, state.meds)
  appendChat(text, 'user')
  appendChat(answer, 'assistant', result.intent === 'clinical' ? 'Safety handoff' : ['schedule', 'timing', 'strip', 'stock'].includes(result.intent) ? 'Sample schedule' : 'Saathi guide')
}

function renderPreferences() {
  $('#language').value = language()
  const audio = $('#audio-button')
  audio.innerHTML = icon(state.prefs.audio ? 'volume' : 'muted')
  audio.setAttribute('aria-pressed', state.prefs.audio)
  audio.setAttribute('aria-label', state.prefs.audio ? 'Sound on' : 'Sound off')
  $('#large-text').checked = state.prefs.text
  document.documentElement.classList.toggle('large-text', state.prefs.text)
  $('#phrases').replaceChildren(...phraseSets[language()].map(phrase => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = phrase
    button.addEventListener('click', () => processInput(phrase, 'sample'))
    return button
  }))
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
  ['Ask Saathi', 'spark', () => { jump('#assistant'); $('#chat-input').focus({ preventScroll: true }) }],
  ['Edit tablet counts', 'edit', () => openStock()],
  ['View care circle', 'heart', () => jump('#care')],
  ['Demo settings', 'settings', () => jump('#settings')],
  ['Show me around', 'help', () => openTour()],
]
let smoothScroll
let tourModule

function openTour() {
  tourModule ??= import('./tour.js')
  return tourModule.then(({ startTour }) => startTour({
    scrollTo: y => smoothScroll ? smoothScroll(y) : window.scrollTo({ top: y }),
    audio: () => state.prefs.audio,
    onOpen: () => {
      stopSession()
      closeFallback()
      paintBox('IDLE')
    },
    onClose: () => $('#tour-replay').focus({ preventScroll: true }),
  })).catch(() => {})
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
  $$('.sidebar nav a').forEach(link => {
    if (link.getAttribute('href') === current) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  })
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
  const menu = $('.sidebar nav')
  menu.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]')
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const hash = link.getAttribute('href')
    jump(hash)
    $(hash)?.focus({ preventScroll: true })
  })
  addEventListener('hashchange', () => setNav(location.hash || '#today'))
  $('#language').replaceChildren(...Object.entries(LANGUAGES).map(([value, [label]]) => new Option(label, value)))
  $('#language').addEventListener('change', event => {
    stopSession()
    closeFallback()
    paintBox('IDLE')
    state.prefs.language = event.target.value
    renderPreferences()
    persist('Voice preference saved')
    $('#box-caption').textContent = 'Voice language updated. Play a reminder or try a sample.'
  })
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
  $('#schedule-rows').addEventListener('click', event => {
    const row = event.target.closest('[data-dose]')
    if (!row) return
    const id = row.dataset.dose
    selectDose(id)
    $('#box-caption').textContent = `Selected ${medFor(id).name}. Talk to the box or use the sample phrases.`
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
  $$('[data-chat]').forEach(button => button.addEventListener('click', () => ask(button.dataset.chat)))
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
    $('#box-caption').textContent = 'Play the 9:00 AM reminder or try a sample phrase.'
    persist('Demo data reset')
    $('#reset-dialog').close()
  })
  $$('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()))
  $('#tour-replay').addEventListener('click', openTour)
  $$('[data-tour-replay]').forEach(button => button.addEventListener('click', openTour))
  $('#open-commands').addEventListener('click', showCommands)
  $('[data-command-open]').addEventListener('click', showCommands)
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
    renderSchedule()
    renderCare()
  })
}

$$('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon) })
bindUI()
renderPreferences()
renderSchedule()
renderCare()
renderDebug()
paintBox('IDLE')
if (location.hash) setNav(location.hash)
import('./motion.js').then(({ mountMotion }) => { smoothScroll = mountMotion() }).catch(() => {})
const loadScenes = () => import('./scenes.js').then(({ mountScenes }) => mountScenes()).catch(() => {})
if ('requestIdleCallback' in window) requestIdleCallback(loadScenes, { timeout: 1200 })
else setTimeout(loadScenes, 100)
let firstVisit = false
try { firstVisit = window.localStorage.getItem('dawai-saathi.tour') !== 'done' } catch {}
if (firstVisit) setTimeout(openTour, 900)
