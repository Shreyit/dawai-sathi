export const TOUR_KEY = 'dawai-saathi.tour'

const targets = [null, '#device-stage', '#remind', '.examples', '#schedule', '#assistant', '#care']
const steps = targets.map((target, i) => ({ target, title: () => options.text(`tour.${i + 1}.title`), text: () => options.text(`tour.${i + 1}.text`) }))

const $ = selector => document.querySelector(selector)
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max))
let options
let index = 0
let layoutObserver

export function markTourDone() {
  try { localStorage.setItem(TOUR_KEY, 'done') } catch {}
}

export function tourSeen() {
  try { return localStorage.getItem(TOUR_KEY) === 'done' } catch { return true }
}

function targetRect() {
  const selector = steps[index].target
  const node = selector && document.querySelector(selector)
  return node ? node.getBoundingClientRect() : null
}

function mobile() {
  return innerWidth <= 640
}

function scrollToStep() {
  const selector = steps[index].target
  options.reveal?.(selector)
  const node = selector && document.querySelector(selector)
  if (!node) return
  const rect = node.getBoundingClientRect()
  const top = rect.top + scrollY
  const card = $('#tour .tour-card').getBoundingClientRect()
  let y
  if (mobile()) {
    const room = innerHeight - card.height - 32
    y = rect.height + 88 < room ? top - 88 - (room - 88 - rect.height) / 2 : top - 88
  } else {
    y = rect.height < innerHeight - 160 ? top - (innerHeight - rect.height) / 2 : top - 96
  }
  window.scrollTo({ top: clamp(y, 0, document.documentElement.scrollHeight - innerHeight), behavior: 'instant' })
}

function place() {
  const dialog = $('#tour')
  if (!dialog.open) return
  const rect = targetRect()
  const spot = $('#tour-spotlight')
  const card = $('#tour .tour-card')
  const mascot = $('#tour-mascot')
  const size = mascot.offsetWidth
  const cw = card.offsetWidth
  const ch = card.offsetHeight
  const vw = document.documentElement.clientWidth
  const vh = innerHeight
  const pad = 8

  if (rect) {
    Object.assign(spot.style, {
      left: `${rect.left - pad}px`, top: `${rect.top - pad}px`,
      width: `${rect.width + pad * 2}px`, height: `${rect.height + pad * 2}px`,
    })
  } else {
    Object.assign(spot.style, { left: `${vw / 2}px`, top: `${vh / 2}px`, width: '0px', height: '0px' })
  }

  let cx
  let cy
  if (mobile()) {
    cx = null
    cy = vh - ch - 12
  } else if (!rect) {
    cx = (vw - cw) / 2
    cy = clamp((vh - ch) / 2 + size / 3, 12, vh - ch - 12)
  } else if (rect.right + 24 + cw <= vw - 16) {
    cx = rect.right + 24
    cy = clamp(rect.top + 24, 16, vh - ch - 16)
  } else if (rect.left - 24 - cw >= 16) {
    cx = rect.left - 24 - cw
    cy = clamp(rect.top + 24, 16, vh - ch - 16)
  } else if (rect.bottom + 24 + ch <= vh - 16) {
    cx = clamp(rect.left, 16, vw - cw - 16)
    cy = rect.bottom + 24
  } else if (rect.top - 24 - ch >= 16) {
    cx = clamp(rect.left, 16, vw - cw - 16)
    cy = rect.top - 24 - ch
  } else {
    cx = (vw - cw) / 2
    cy = vh - ch - 16
  }
  if (cx !== null) {
    card.style.left = `${cx}px`
    card.style.top = `${cy}px`
  } else {
    card.style.left = ''
    card.style.top = ''
  }

  const cardTop = card.getBoundingClientRect().top
  let gx
  let gy
  if (!rect) {
    gx = vw / 2 - size / 2
    gy = Math.max(8, cardTop - size * 0.8)
  } else {
    gx = clamp(rect.right - size * 0.7, 8, vw - size - 8)
    gy = clamp(rect.top - size * 0.6, 8, (mobile() ? cardTop : vh) - size - 4)
  }
  mascot.style.left = `${gx}px`
  mascot.style.top = `${gy}px`
}

function render() {
  const step = steps[index]
  const last = index === steps.length - 1
  options.onStep?.(index)
  $('#tour-step').textContent = options.text('tour.step', { i: index + 1, n: steps.length })
  $('#tour-title').textContent = step.title()
  $('#tour-text').textContent = step.text()
  $('#tour-back').disabled = index === 0
  $('#tour-back').textContent = options.text('tour.back')
  $('#tour-skip').textContent = options.text('tour.skip')
  $('#tour-next').textContent = last ? options.text('tour.done') : options.text('tour.next')
  $('#tour .tour-dots').innerHTML = steps.map((_, i) => `<i class="${i === index ? 'on' : ''}"></i>`).join('')
  scrollToStep()
  place()
  if (options.audio()) void options.say(`${step.title()}. ${step.text()}`)
}

function go(delta) {
  const next = index + delta
  if (next < 0) return
  if (next >= steps.length) return finish()
  index = next
  render()
  if (document.activeElement?.disabled || !$('#tour').contains(document.activeElement)) $('#tour-next').focus()
}

function finish() {
  const dialog = $('#tour')
  if (!dialog.open) return
  markTourDone()
  options.stop?.()
  removeEventListener('scroll', place)
  removeEventListener('resize', place)
  layoutObserver?.disconnect()
  dialog.close()
  document.body.classList.remove('touring')
  options.onClose?.()
}

let bound = false
function bind() {
  if (bound) return
  bound = true
  $('#tour-next').addEventListener('click', () => go(1))
  $('#tour-back').addEventListener('click', () => go(-1))
  $('#tour-skip').addEventListener('click', finish)
  $('#tour').addEventListener('cancel', event => {
    event.preventDefault()
    finish()
  })
  $('#tour').addEventListener('keydown', event => {
    if (event.target.closest('button')) return
    if (event.key === 'ArrowRight') go(1)
    if (event.key === 'ArrowLeft') go(-1)
  })
}

export function startTour(config) {
  options = config
  const dialog = $('#tour')
  if (dialog.open) return
  document.querySelectorAll('dialog[open]').forEach(other => other.close())
  bind()
  index = 0
  options.onOpen?.()
  document.body.classList.add('touring')
  dialog.showModal()
  addEventListener('scroll', place, { passive: true })
  addEventListener('resize', place)
  layoutObserver ??= new ResizeObserver(place)
  layoutObserver.observe($('#tour .tour-card'))
  layoutObserver.observe($('#today'))
  render()
  $('#tour-next').focus()
}
