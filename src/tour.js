import gsap from 'gsap'
import { mountMascot } from './scenes.js'

export const TOUR_KEY = 'dawai-saathi.tour'

const steps = [
  { target: null, title: 'Namaste! I’m Saathi', text: 'I help you remember your medicines. Let me show you around. It takes less than a minute.' },
  { target: '#device-stage', title: 'This is your soundbox', text: 'It reminds you when a medicine is due and listens for your answer. Change its language from the menu just above.' },
  { target: '#remind', title: 'Hear a reminder', text: 'Tap here to play the 9 AM reminder. Then simply say “Haan, le li” or “Yes, I took it”.' },
  { target: '.examples', title: 'No microphone? No problem', text: 'Tap one of these phrases, or type your answer below. It works just like speaking.' },
  { target: '#schedule', title: 'Today’s medicines', text: 'Each medicine shows its time, whether to take it before or after food, and how many tablets are left.' },
  { target: '#assistant', title: 'Ask me questions', text: 'Ask about your schedule in your own words. For health worries, I will always point you to your doctor.' },
  { target: '#care', title: 'Your family stays informed', text: 'When you report a dose, your family sees it here. When tablets run low, a refill request goes to the chemist.' },
]

const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const $ = selector => document.querySelector(selector)
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max))
let options
let index = 0
let frame
let flyX
let flyY
let lastGoal

export function markTourDone() {
  try { localStorage.setItem(TOUR_KEY, 'done') } catch {}
}

export function tourSeen() {
  try { return localStorage.getItem(TOUR_KEY) === 'done' } catch { return true }
}

function say(text) {
  const speech = window.speechSynthesis
  if (!speech || !options.audio()) return
  try {
    speech.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-IN'
    utterance.rate = 0.95
    speech.speak(utterance)
  } catch {}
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
  options.scrollTo(clamp(y, 0, document.documentElement.scrollHeight - innerHeight))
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
      width: `${rect.width + pad * 2}px`, height: `${rect.height + pad * 2}px`, opacity: 1,
    })
  } else {
    Object.assign(spot.style, { left: `${vw / 2}px`, top: `${vh / 2}px`, width: '0px', height: '0px', opacity: 1 })
  }

  let cx
  let cy
  if (mobile()) {
    cx = null
    cy = vh - ch - 12
  } else if (!rect) {
    cx = (vw - cw) / 2
    cy = (vh - ch) / 2 + size / 3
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

  const cardTop = mobile() ? vh - ch - 12 : cy
  let gx
  let gy
  if (!rect) {
    gx = vw / 2 - size / 2
    gy = cardTop - size * 0.8
  } else {
    gx = clamp(rect.right - size * 0.7, 8, vw - size - 8)
    gy = clamp(rect.top - size * 0.6, 8, (mobile() ? cardTop : vh) - size - 4)
  }
  if (reduce.matches) gsap.set(mascot, { x: gx, y: gy })
  else {
    flyX(gx)
    flyY(gy)
    if (lastGoal && Math.hypot(gx - lastGoal[0], gy - lastGoal[1]) > 120) {
      const bob = mascot.firstElementChild
      gsap.timeline({ overwrite: true })
        .to(bob, { rotation: clamp((gx - lastGoal[0]) / 25, -16, 16), scale: 0.9, duration: 0.25, ease: 'power2.out' })
        .to(bob, { rotation: 0, scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.5)' })
    }
  }
  lastGoal = [gx, gy]
}

function loop() {
  place()
  frame = requestAnimationFrame(loop)
}

function render() {
  const step = steps[index]
  const last = index === steps.length - 1
  $('#tour-step').textContent = `${index + 1} of ${steps.length}`
  $('#tour-title').textContent = step.title
  $('#tour-text').textContent = step.text
  $('#tour-back').disabled = index === 0
  $('#tour-next').textContent = last ? 'Start using' : 'Next'
  $('#tour .tour-dots').innerHTML = steps.map((_, i) => `<i class="${i === index ? 'on' : ''}"></i>`).join('')
  const card = $('#tour .tour-card')
  if (!reduce.matches) gsap.fromTo(card, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out', overwrite: true })
  scrollToStep()
  say(`${step.title}. ${step.text}`)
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
  window.speechSynthesis?.cancel()
  const close = () => {
    cancelAnimationFrame(frame)
    frame = undefined
    if (dialog.open) dialog.close()
    document.body.classList.remove('touring')
    gsap.set('#tour-mascot .tour-mascot-bob', { clearProps: 'all' })
    options.onClose?.()
  }
  if (reduce.matches) return close()
  gsap.to('#tour-mascot .tour-mascot-bob', { scale: 0, opacity: 0, rotation: 20, duration: 0.35, ease: 'back.in(2)', onComplete: close })
  gsap.to('#tour .tour-card, #tour-spotlight', { opacity: 0, duration: 0.25 })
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
  const mascot = $('#tour-mascot')
  flyX = gsap.quickTo(mascot, 'x', { duration: 0.9, ease: 'power3.out' })
  flyY = gsap.quickTo(mascot, 'y', { duration: 0.9, ease: 'power3.out' })
}

export function startTour(config) {
  options = config
  const dialog = $('#tour')
  if (dialog.open) return
  document.querySelectorAll('dialog[open]').forEach(other => other.close())
  bind()
  index = 0
  lastGoal = undefined
  options.onOpen?.()
  document.body.classList.add('touring')
  gsap.set('#tour .tour-card, #tour-spotlight', { opacity: 1 })
  dialog.showModal()
  mountMascot($('#tour-mascot .scene'))

  const mascot = $('#tour-mascot')
  const home = document.querySelector('.mascot-art')?.getBoundingClientRect()
  const startX = home && home.bottom > 0 && home.top < innerHeight ? home.left : innerWidth - 120
  const startY = home && home.bottom > 0 && home.top < innerHeight ? home.top : innerHeight - 160
  gsap.set(mascot, { x: startX, y: startY })
  if (!reduce.matches) gsap.fromTo('#tour-mascot .tour-mascot-bob', { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: 'back.out(1.8)' })
  render()
  $('#tour-next').focus()
  cancelAnimationFrame(frame)
  loop()
}
