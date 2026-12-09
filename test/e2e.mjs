import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { t } from '../src/i18n.js'
import { installSpeechStubs } from './e2e/speech.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const screenshots = fileURLToPath(new URL('./e2e/screenshots/', import.meta.url))
const defaultChrome = '/Users/shreyitsinha/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
const desktop = { viewport: { width: 1440, height: 900 } }
const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
const schedule = '#schedule-rows [data-dose]'
const feed = '#activity-feed .feed-row'
const fallback = '#confirm-fallback'
const welcomeKey = 'dawai-saathi.welcome'
const tourKey = 'dawai-saathi.tour'
const tour = '#tour'
const languageDialog = '#lang-dialog'
const doseKeys = { Pending: 'dose.pending', Reported: 'dose.taken', Skipped: 'dose.skipped' }
const pharmacyHosts = ['www.1mg.com', 'pharmeasy.in', 'www.apollopharmacy.in', 'www.netmeds.com']
const indiaContactHosts = new Set([...pharmacyHosts, 'wa.me', 'esanjeevani.mohfw.gov.in'])
const phoneTabs = {
  today: ['#today', '#soundbox'],
  medicines: ['#schedule', '#schedule'],
  ask: ['#assistant', '#assistant'],
  family: ['#care', '#care'],
  settings: ['#settings', '#settings'],
}

async function expectText(locator, expected) {
  const actual = (await locator.innerText()).trim()
  if (expected instanceof RegExp) assert.match(actual, expected)
  else assert.equal(actual, expected)
}

async function submit(page, input, phrase) {
  const field = page.locator(input)
  await field.fill(phrase)
  await field.press('Enter')
}

const say = (page, phrase) => submit(page, '#voice-input', phrase)
const ask = (page, phrase) => submit(page, '#chat-input', phrase)
const caption = page => page.locator('#box-caption')
const answer = page => page.locator('#chat-log .chat-message:not(.from-user)').last()
const chip = (page, phrase) => page.locator('#phrases').getByRole('button', { name: phrase, exact: true })
const setEnglish = page => page.locator('#language').selectOption('en')
const storage = page => page.evaluate(() => JSON.parse(localStorage.getItem('dawai-saathi.v1')))
const browserTime = page => page.evaluate(() => Date.now())
const utterances = page => page.evaluate(() => window.testSpeech.utterances)

async function expectBoxState(page, state, language = 'en') {
  const label = t(language, `status.${state}`)
  await page.locator('#box-state span').filter({ hasText: label }).waitFor()
  await expectText(page.locator('#box-state span'), label)
}

async function expectUtterance(page, text, lang) {
  await page.waitForFunction(
    expected => window.testSpeech.utterances.some(utterance => (
      utterance.text === expected.text && utterance.lang === expected.lang
    )),
    { text, lang },
  )
}

async function expectDose(page, id, status, stock, language = 'en') {
  const row = page.locator(`${schedule}[data-dose="${id}"]`)
  await expectText(row.locator('.dose-state'), t(language, doseKeys[status]))
  await expectText(row.locator('.dose-stock'), t(language, 'meds.left', { n: stock }))
}

async function expectPending(page) {
  await expectText(page.locator('#day-count'), /^0 of 3\b/)
  for (const [id, stock] of [['sugar', 14], ['bp', 8], ['night', 5]]) {
    await expectDose(page, id, 'Pending', stock)
  }
  assert.equal(await page.locator(feed).count(), 0, 'Family previews')
  assert.equal(await page.locator('#ticket-count').isVisible(), false, 'Refill badge')
}

async function expectSugarReported(page, source, earliest, language = 'en') {
  await expectBoxState(page, 'LOGGED', language)
  await expectText(page.locator('#day-count'), t(language, 'tally.count', { taken: 1, total: 3 }))
  await expectDose(page, 'sugar', 'Reported', 13, language)
  await expectDose(page, 'bp', 'Pending', 8, language)
  await expectDose(page, 'night', 'Pending', 5, language)
  assert.equal(await page.locator(feed).count(), 1, 'Family previews')
  await expectText(page.locator(feed).locator('strong'), t(language, 'feed.taken', { med: 'Sugar tablet' }))
  await expectText(page.locator(feed).locator('.feed-source'), t(language, `feed.source.${source}`))

  const saved = await storage(page)
  assert.deepEqual(Object.values(saved.doses), ['taken'])
  assert.equal(saved.events.length, 1)
  assert.equal(saved.tickets.length, 0)
  const [event] = saved.events
  assert.deepEqual(
    { medicine: event.medId, kind: event.kind, source: event.source, stock: event.stock },
    { medicine: 'sugar', kind: 'taken', source, stock: 13 },
  )
  assert.ok(Number.isFinite(event.at) && event.at >= earliest && event.at <= await browserTime(page), 'Report timestamp falls within the interaction')
  const time = await page.evaluate(at => new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
  }).format(at), event.at)
  await expectText(page.locator(feed).locator('small'), `${time} · Family preview`)
}

async function setSugarStock(page, count) {
  await page.locator('#stock-open').click()
  const dialog = page.locator('#stock-dialog')
  await dialog.getByRole('spinbutton', { name: 'Sugar tablet', exact: true }).fill(String(count))
  await dialog.getByRole('button', { name: 'Save counts' }).click()
  assert.equal(await dialog.isVisible(), false, 'Stock dialog closed')
}

async function submitContactPhone(page, who, phone) {
  const form = page.locator('#contacts-form')
  await form.locator(`[name="${who}-phone"]`).fill(phone)
  await form.getByRole('button', { name: 'Save contacts', exact: true }).click()
}

async function expectIndiaContactLinks(page) {
  const hrefs = await page.locator('a.action-link[href]').evaluateAll(links => links.map(link => link.getAttribute('href')))
  assert.ok(hrefs.length > 0, 'At least one contact or pharmacy link is present')
  for (const href of hrefs) {
    if (href.startsWith('tel:')) {
      assert.match(href, /^tel:(?:\+91[6-9]\d{9}|112|108)$/u)
    } else {
      const url = new URL(href)
      assert.equal(url.protocol, 'https:')
      assert.ok(indiaContactHosts.has(url.hostname), `Unexpected contact destination: ${url.hostname}`)
      if (url.hostname === 'wa.me') assert.match(url.pathname, /^\/(?:91[6-9]\d{9})?$/u)
    }
  }
}

async function expectRefill(page) {
  await expectText(page.locator('#ticket-count'), '1')
  assert.ok(await page.locator('#ticket-count').isVisible())
  assert.equal(await page.locator(feed).count(), 1, 'Refill rows')
  await expectText(page.locator(feed).locator('strong'), 'Metformin 500 mg')
  await expectText(page.locator(feed).locator('small'), /Refill requested/)
  const { tickets } = await storage(page)
  assert.deepEqual(tickets.map(({ medId, status }) => ({ medId, status })), [{ medId: 'sugar', status: 'open' }])
  return tickets[0].id
}

async function expectInspector(page, expected) {
  const inspector = page.locator('.inspector')
  if (await inspector.getAttribute('open') === null) await inspector.locator('summary').click()
  for (const [label, value] of Object.entries(expected)) {
    const row = inspector.locator('#speech-debug > div').filter({
      has: page.getByText(label, { exact: true }),
    })
    await expectText(row.locator('dd'), value)
  }
}

const checks = []
function check(name, run, options = {}) {
  checks.push({ name, run, options })
}

check('Initial load, three rows, 0 of 3, no console errors', async page => {
  await page.waitForLoadState('networkidle')
  assert.equal(await page.locator(schedule).count(), 3)
  for (const [id, generic] of [
    ['sugar', /^Metformin 500 mg\b/], ['bp', /^Amlodipine 5 mg\b/], ['night', /^Atorvastatin 10 mg\b/],
  ]) await expectText(page.locator(`${schedule}[data-dose="${id}"] .dose-name strong`), generic)
  await expectPending(page)
})

check('9 AM reminder speaks before listening, then reads saved meal and strip details', async page => {
  await setEnglish(page)
  await page.locator('#listen').click()
  await expectBoxState(page, 'LISTENING')
  await page.locator('#listen').click()
  await page.evaluate(() => { window.testSpeech.holdPlayback = true })
  await page.locator('#remind').click()
  await expectBoxState(page, 'REMINDING')
  await expectText(caption(page), /Sugar tablet after breakfast/)
  await expectUtterance(page, await caption(page).innerText(), 'en-IN')
  assert.deepEqual((await utterances(page)).at(-1), { text: await caption(page).innerText(), lang: 'en-IN' })
  assert.equal(await page.evaluate(() => window.testSpeech.recognizers.length), 1, 'No new recognition during playback')
  await page.evaluate(() => {
    window.testSpeech.holdPlayback = false
    window.testSpeech.finishPlayback()
  })
  await expectBoxState(page, 'LISTENING')
  assert.equal(await page.evaluate(() => window.testSpeech.recognizers.length), 2)
  await chip(page, 'Before or after food?').click()
  await expectText(caption(page), /Sugar tablet after breakfast/)
  await say(page, 'Which strip is my sugar tablet?')
  await expectText(caption(page), /Sugar tablet.*Blue strip.*Check the printed medicine name/)
  await expectPending(page)
})

for (const [name, language, phrase] of [
  ['Hindi', 'hi', 'हाँ, ले ली'],
  ['Marathi', 'mr', 'हो, घेतली'],
  ['Hinglish', 'mix', 'Haan, le li'],
  ['English', 'en', 'Yes, I took it'],
]) {
  check(`${name} confirmation chip reports sugar once (14 → 13)`, async page => {
    await page.locator('#language').selectOption(language)
    await page.locator('#remind').click()
    await expectDose(page, 'sugar', 'Pending', 14, language)
    const earliest = await browserTime(page)
    await chip(page, phrase).click()
    await expectSugarReported(page, 'sample', earliest, language)
    const first = await storage(page)
    await chip(page, phrase).click()
    await expectSugarReported(page, 'sample', earliest, language)
    assert.deepEqual(await storage(page), first, 'Repeating the chip leaves the saved record unchanged')
  })
}

check('Denial, ok, and the ambiguous Sugar/BP question make no writes', async page => {
  await setEnglish(page)
  const initial = await storage(page)
  for (const [phrase, response] of [
    ['Abhi nahi li', /still marked as pending/],
    ['ok', /I can check your saved schedule/],
    ['Sugar and BP tablets before food?', /Which scheduled medicine/],
    ['I took my BP tablet', /Which scheduled medicine/],
  ]) {
    await say(page, phrase)
    await expectText(caption(page), response)
    await expectPending(page)
    assert.deepEqual(await storage(page), initial, phrase)
  }
})

check('Explicit skip of the selected BP dose preserves tablet counts', async page => {
  await page.locator('[data-dose="bp"]').click()
  await say(page, 'I skipped this dose')
  await expectDose(page, 'bp', 'Skipped', 8)
  await expectDose(page, 'sugar', 'Pending', 14)
  await expectDose(page, 'night', 'Pending', 5)
  await expectText(page.locator('#day-count'), /^0 of 3\b/)
  assert.equal(await page.locator(feed).count(), 1)
  await expectText(page.locator(feed).locator('strong'), 'Blood pressure tablet reported skipped')
})

check('Noise retries expose Confirm taken, which writes exactly once', async page => {
  await setEnglish(page)
  await page.locator('#device-button').click()
  await expectBoxState(page, 'LISTENING')
  await expectPending(page)
  await page.locator('#noise').check()
  await say(page, 'Yes, I took it')
  await expectBoxState(page, 'RETRY_NOISE')
  assert.equal(await page.locator(fallback).isVisible(), false, 'First unclear turn')
  await expectPending(page)
  await chip(page, 'Yes, I took it').click()
  await page.locator(fallback).waitFor({ state: 'visible' })
  await expectBoxState(page, 'RETRY_NOISE')
  await expectText(page.locator('#fallback-copy'), /Sugar tablet.*Press Confirm taken only if you already took it/)
  await expectPending(page)
  const earliest = await browserTime(page)
  await page.getByRole('button', { name: 'Confirm taken', exact: true }).click()
  assert.equal(await page.locator(fallback).isVisible(), false)
  await expectSugarReported(page, 'button', earliest)
  const first = await storage(page)
  await page.locator('#noise').uncheck()
  await say(page, 'Yes, I took it')
  await expectSugarReported(page, 'button', earliest)
  assert.deepEqual(await storage(page), first)
})

check('Fallback announcement speaks the selected dose and button instruction', async page => {
  await setEnglish(page)
  await page.locator('#noise').check()
  await say(page, 'Yes, I took it')
  await expectBoxState(page, 'RETRY_NOISE')
  await say(page, 'Yes, I took it')
  await page.locator(fallback).waitFor({ state: 'visible' })
  await expectUtterance(page, await page.locator('#fallback-copy').innerText(), 'en-IN')
  const spoken = (await utterances(page)).map(({ text }) => text).join(' ')
  assert.match(spoken, /Sugar tablet.*Confirm taken.*(?:already took|have taken)/i)
})

check('Low-confidence microphone result and timeout retry without writes', async page => {
  await setEnglish(page)
  await page.clock.install()
  await page.locator('#listen').click()
  await page.evaluate(() => window.testSpeech.recognizers.at(-1).result('Yes, I took it', 0.4))
  await expectBoxState(page, 'RETRY_NOISE')
  await expectInspector(page, { 'Raw transcript': 'Yes, I took it', Input: 'mic', Confidence: '40%', Intent: 'noise' })
  assert.equal(await page.locator(fallback).isVisible(), false)
  await expectPending(page)
  await page.locator('#listen').click()
  await page.clock.fastForward(8100)
  await page.locator(fallback).waitFor({ state: 'visible' })
  await expectPending(page)
})

check('Duplicate recognizer callbacks report the selected dose once', async page => {
  await setEnglish(page)
  await page.locator('#listen').click()
  const earliest = await browserTime(page)
  await page.evaluate(() => {
    const recognizer = window.testSpeech.recognizers.at(-1)
    recognizer.result('Yes, I took it', 0.96)
    recognizer.result('Yes, I took it', 0.96)
  })
  await expectSugarReported(page, 'mic', earliest)
  await expectInspector(page, { Input: 'mic', Confidence: '96%', Intent: 'taken' })
})

check('Changing the selected dose ignores stale recognizer callbacks', async page => {
  await setEnglish(page)
  await page.locator('#listen').click()
  await expectBoxState(page, 'LISTENING')
  await page.locator('[data-dose="bp"]').click()
  assert.equal(await page.locator('[data-dose="bp"]').getAttribute('aria-pressed'), 'true')
  await page.evaluate(() => window.testSpeech.recognizers[0].result('Yes, I took it', 0.98))
  await expectText(caption(page), /Selected Amlodipine 5 mg/)
  await expectPending(page)
})

for (const [name, recognition, synthesis] of [
  ['Microphone permission denied', 'denied', true],
  ['Web Speech absent', 'absent', false],
]) {
  check(`${name}: captions, chips, typed input, and inspector work`, async page => {
    await setEnglish(page)
    if (!synthesis) {
      await page.locator('#remind').click()
      await expectText(caption(page), /Sugar tablet after breakfast/)
    }
    await page.locator('#listen').click()
    await expectText(caption(page), /Microphone access is unavailable/)
    await chip(page, 'Before or after food?').click()
    await expectText(caption(page), /Sugar tablet after breakfast/)
    await expectInspector(page, { Input: 'sample', Confidence: 'Unavailable', Intent: 'timing' })
    await say(page, 'Which strip is my sugar tablet?')
    await expectText(caption(page), /Blue strip/)
    await expectInspector(page, { Input: 'text', Confidence: 'Unavailable', Intent: 'strip' })
    await expectPending(page)
  }, { recognition, synthesis })
}

check('Missed dose and dizziness hand off in the soundbox and Ask Saathi', async page => {
  await setEnglish(page)
  const initial = await storage(page)
  const clinical = 'Please ask your doctor or pharmacist about missed doses, symptoms, or changing how you take your medicine.'
  const emergency = 'If this feels like an emergency, call 112 now, or 108 for an ambulance.'
  const handoff = `${clinical} ${emergency}`
  for (const phrase of ['I missed my dose. Should I take it now?', 'I feel dizzy']) {
    await say(page, phrase)
    await expectText(caption(page), handoff)
    await page.locator('#box-actions a[href="https://esanjeevani.mohfw.gov.in/"]').waitFor()
    await page.locator('#box-actions a[href="tel:112"]').waitFor()
    await expectPending(page)
    await ask(page, phrase)
    await expectText(answer(page).locator('p'), handoff)
    await expectText(answer(page).locator('small'), 'Safety handoff')
    await answer(page).locator('a[href="https://esanjeevani.mohfw.gov.in/"]').waitFor()
    await answer(page).locator('a[href="tel:112"]').waitFor()
    await expectIndiaContactLinks(page)
    await expectPending(page)
    assert.deepEqual(await storage(page), initial, phrase)
  }
})

check('A typed call request for Riya without a number offers contact settings', async page => {
  const initial = await storage(page)
  await say(page, 'Riya ko call karo')
  await expectText(caption(page), 'I don’t have Riya’s number yet. Add it in Settings.')
  const actions = page.locator('#box-actions')
  const addNumber = actions.locator('button[data-link-action="contacts"]')
  await addNumber.waitFor({ state: 'visible' })
  await expectText(addNumber, 'Add Riya’s number in Settings')
  assert.equal(await actions.locator('a[href^="tel:"]').count(), 0)
  await expectIndiaContactLinks(page)
  assert.deepEqual(await storage(page), initial)
})

check('Saving a spaced Indian family mobile enables call and WhatsApp links for Riya', async page => {
  await submitContactPhone(page, 'family', '98765 43210')
  const saved = await storage(page)
  assert.equal(saved.contacts.family.phone, '9876543210')
  await say(page, 'Riya ko call karo')
  await expectText(caption(page), 'Shall I call Riya? Tap Call to confirm.')
  const actions = page.locator('#box-actions')
  await actions.locator('a[href="tel:+919876543210"]').waitFor({ state: 'visible' })
  const whatsapp = actions.locator('a[href^="https://wa.me/919876543210?"]')
  await whatsapp.waitFor({ state: 'visible' })
  assert.match(new URL(await whatsapp.getAttribute('href')).searchParams.get('text'), /Riya.*Asha/u)
  await expectIndiaContactLinks(page)
  assert.deepEqual(await storage(page), saved)
})

check('An invalid contact phone shows an error and keeps the previous saved contact', async page => {
  await submitContactPhone(page, 'family', '98765 43210')
  const saved = await storage(page)
  await submitContactPhone(page, 'family', 'abc')
  const error = page.locator('#contacts-error')
  await error.waitFor({ state: 'visible' })
  await expectText(error, 'Enter a 10-digit Indian mobile number')
  assert.deepEqual(await storage(page), saved)
  await page.reload()
  assert.equal(await page.locator('#contacts-form [name="family-phone"]').inputValue(), '9876543210')
})

check('A typed medicine order offers four Indian pharmacy searches in new tabs without writes', async page => {
  const initial = await storage(page)
  await say(page, 'Sugar ki dawai order karo')
  await expectText(caption(page), /You can order Metformin 500 mg/u)
  const links = await page.locator('#box-actions a[href]').evaluateAll(anchors => (
    anchors.map(anchor => ({ href: anchor.getAttribute('href'), target: anchor.target }))
  ))
  assert.deepEqual(links.map(link => new URL(link.href).hostname).sort(), [...pharmacyHosts].sort())
  for (const { href, target } of links) {
    assert.equal(target, '_blank')
    assert.match(href, /metformin/u)
  }
  await expectIndiaContactLinks(page)
  assert.deepEqual(await storage(page), initial)
})

check('WhatsApp chemist opens the contact dialog and focuses Sharma Medical’s section', async page => {
  await page.locator('[data-connect="chemist"]').click()
  const dialog = page.locator('#connect-dialog:modal')
  await dialog.waitFor({ state: 'visible' })
  const section = dialog.locator('[data-section="chemist"]')
  assert.ok(await section.evaluate(node => node.contains(document.activeElement)), 'Focus is inside the chemist section')
  const whatsapp = section.locator('a[href^="https://wa.me/"]')
  await whatsapp.waitFor({ state: 'visible' })
  await expectText(whatsapp, /Sharma Medical/u)
  assert.match(new URL(await whatsapp.getAttribute('href')).searchParams.get('text'), /Sharma Medical/u)
  await expectIndiaContactLinks(page)
})

check('Reset demo data keeps the saved contacts and clears dose reports', async page => {
  await submitContactPhone(page, 'family', '98765 43210')
  await submitContactPhone(page, 'chemist', '87654 32109')
  await chip(page, 'Yes, I took it').click()
  await expectBoxState(page, 'LOGGED')
  const before = await storage(page)
  assert.equal(before.contacts.family.phone, '9876543210')
  assert.equal(before.contacts.chemist.phone, '8765432109')
  assert.equal(before.events.length, 1)
  await page.locator('#reset-open').click()
  await page.locator('#reset-confirm').click()
  const saved = await storage(page)
  assert.deepEqual(saved.contacts, before.contacts)
  assert.equal(saved.events.length, 0)
  await expectPending(page)
})

check('Typed refill plus the three-tablet threshold keep one ticket', async page => {
  await setEnglish(page)
  await say(page, 'I need a refill')
  await expectText(caption(page), /refill request for the Sugar tablet/)
  await page.locator('[data-filter="refills"]').click()
  const first = await expectRefill(page)
  await say(page, 'I need a refill')
  assert.equal(await expectRefill(page), first)
  await setSugarStock(page, 3)
  await expectDose(page, 'sugar', 'Pending', 3)
  assert.equal(await expectRefill(page), first, 'Threshold retains the original ticket')
})

check('Microphone refill opens one ticket without reporting a dose', async page => {
  await setEnglish(page)
  await page.locator('#listen').click()
  await page.evaluate(() => window.testSpeech.recognizers.at(-1).result('I need a refill', 0.95))
  await expectText(caption(page), /refill request for the Sugar tablet/)
  await expectDose(page, 'sugar', 'Pending', 14)
  assert.equal(await page.locator(feed).count(), 0, 'Family previews')
  await page.locator('[data-filter="refills"]').click()
  await expectRefill(page)
})

check('Three tablets opens a ticket that speech reuses, ambiguous refill clarifies', async page => {
  await setEnglish(page)
  await say(page, 'I need a refill for sugar and BP')
  await expectText(caption(page), /Which scheduled medicine/)
  await expectPending(page)
  await setSugarStock(page, 3)
  await page.locator('[data-filter="refills"]').click()
  const first = await expectRefill(page)
  await page.locator('#listen').click()
  await page.evaluate(() => window.testSpeech.recognizers.at(-1).result('I need a refill', 0.95))
  await expectText(caption(page), /refill request for the Sugar tablet/)
  assert.equal(await expectRefill(page), first)
  await expectDose(page, 'sugar', 'Pending', 3)
})

check('Ask Saathi reads saved sugar stock and cannot report a dose', async page => {
  await setSugarStock(page, 11)
  const initial = await storage(page)
  await ask(page, 'How many sugar tablets are left?')
  await expectText(answer(page).locator('p'), /Sugar tablet is 11 tablets/)
  await expectText(answer(page).locator('small'), 'From your prescription')
  await ask(page, 'Haan, le li')
  await expectText(answer(page).locator('p'), /use the soundbox/)
  await expectDose(page, 'sugar', 'Pending', 11)
  assert.deepEqual(await storage(page), initial)
})

check('Ask Saathi purpose chip reads all three generic medicines aloud without writes', async page => {
  const initial = await storage(page)
  await page.locator('[data-chat="purpose"]').click()
  const message = answer(page).locator('p')
  for (const generic of [/Metformin 500 mg/u, /Amlodipine 5 mg/u, /Atorvastatin 10 mg/u]) {
    await expectText(message, generic)
  }
  await expectText(answer(page).locator('small'), 'From your prescription')
  await expectUtterance(page, await message.innerText(), 'en-IN')
  assert.deepEqual(await storage(page), initial)
})

check('Ask Saathi microphone answers a spoken question using the saved prescription', async page => {
  const initial = await storage(page)
  const microphone = page.getByRole('button', { name: 'Speak your question' })
  await microphone.click()
  assert.equal(await microphone.getAttribute('aria-pressed'), 'true')
  await page.evaluate(() => window.testSpeech.recognizers.at(-1).result('What is metformin for?', 0.98))
  const message = answer(page).locator('p')
  await expectText(message, /Metformin 500 mg.*for blood sugar/u)
  await expectUtterance(page, await message.innerText(), 'en-IN')
  assert.equal(await microphone.getAttribute('aria-pressed'), 'false')
  assert.deepEqual(await storage(page), initial)
})

check('Speech API reports browser fallback and rejects TTS without a key', async page => {
  const health = await page.request.get(new URL('/api/health', page.url()).href)
  assert.equal(health.status(), 200)
  assert.deepEqual(await health.json(), { sarvam: false, openai: false, voice: null, listen: null, translate: false, understand: false })
  const tts = await page.request.post(new URL('/api/tts', page.url()).href, {
    data: { text: 'Test speech', language: 'en-IN' },
  })
  assert.equal(tts.status(), 501)
})

// The model answer arrives after a network round trip, after the welcome message.
async function modelAnswer(page) {
  await page.locator('#chat-log .chat-message:not(.from-user)').nth(1).waitFor()
  return answer(page)
}

const understood = guess => ({
  health: { sarvam: false, openai: true, voice: null, listen: null, translate: false, understand: true },
  understand: { target: null, english: '', provider: 'openai', ...guess },
})

check('OpenAI understanding answers an unrecognised question from the saved schedule', async page => {
  const initial = await storage(page)
  await ask(page, 'Ennoda pressure gulige innum yeshtu ide')
  await expectText((await modelAnswer(page)).locator('p'), /stock count for the Blood pressure tablet is 8 tablets/)
  assert.deepEqual(await storage(page), initial)
}, { api: understood({ intent: 'stock', medId: 'bp', english: 'How many BP tablets are left?' }) })

check('OpenAI clinical guess hands off to a doctor without advice', async page => {
  await ask(page, 'தலை சுற்றுது')
  await expectText((await modelAnswer(page)).locator('p'), /ask your doctor or pharmacist/)
  await expectText(answer(page), /Safety handoff/)
}, { api: understood({ intent: 'clinical', medId: null, english: 'I feel dizzy' }) })

check('OpenAI dose report opens Confirm taken instead of writing the dose', async page => {
  await setEnglish(page)
  await page.locator('#remind').click()
  await say(page, 'மாத்திரை போட்டாச்சு')
  await page.locator(fallback).waitFor({ state: 'visible' })
  await expectPending(page)
  const earliest = await browserTime(page)
  await page.getByRole('button', { name: 'Confirm taken', exact: true }).click()
  await expectSugarReported(page, 'button', earliest)
}, { api: understood({ intent: 'taken', medId: 'sugar', english: 'I took the tablet' }) })

check('OpenAI guess naming a medicine outside the schedule is not trusted', async page => {
  const initial = await storage(page)
  await ask(page, 'some unknown words')
  await expectText((await modelAnswer(page)).locator('p'), /Which scheduled medicine do you mean/)
  assert.deepEqual(await storage(page), initial)
}, { api: understood({ intent: 'stock', medId: 'aspirin', english: 'How much aspirin is left?' }) })

check('Slower speaking preference persists and slows browser speech', async page => {
  await setEnglish(page)
  await page.locator('#slow-voice').check()
  assert.equal((await storage(page)).prefs.slow, true)
  await page.waitForFunction(() => window.testSpeech.utterances.length > 0)
  const rate = await page.evaluate(() => window.testSpeech.rates.at(-1))
  assert.ok(Math.abs(rate - 0.736) < 0.01, `rate ${rate}`)
  await page.reload()
  assert.equal(await page.locator('#slow-voice').isChecked(), true)
})

check('Keyboard controls work with sound muted and large text enabled', async page => {
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to dashboard' })
  assert.ok(await skip.evaluate(node => node === document.activeElement), 'Skip link receives initial keyboard focus')
  await page.keyboard.press('Enter')
  assert.ok(await page.locator('#today').evaluate(node => node === document.activeElement), 'Skip link focuses dashboard')
  const audio = page.locator('#audio-button')
  await audio.focus()
  await page.keyboard.press('Space')
  assert.equal(await audio.getAttribute('aria-pressed'), 'false')
  const text = page.locator('#large-text')
  const fontSize = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))
  const initialSize = await fontSize()
  await text.focus()
  await page.keyboard.press('Space')
  assert.ok(await text.isChecked())
  assert.ok(await fontSize() > initialSize, 'Root font size increases')
  await page.locator('#remind').focus()
  await page.keyboard.press('Enter')
  await expectText(caption(page), /after breakfast/)
  assert.equal((await utterances(page)).length, 0, 'Muted reminder still has a caption')
  await expectPending(page)
})

async function expectMobileWithoutOverflow(page) {
  const { scrollWidth, width, height } = await page.evaluate(() => ({
    scrollWidth: document.scrollingElement.scrollWidth, width: innerWidth, height: innerHeight,
  }))
  assert.equal(width, 390, 'Mobile layout viewport width')
  assert.equal(height, 844, 'Mobile layout viewport height')
  assert.ok(scrollWidth <= width, `Page scrollWidth ${scrollWidth}px exceeds viewport ${width}px`)
}

async function visitPhoneTab(page, view) {
  const [href, card] = phoneTabs[view]
  await page.locator(`nav.app-nav a[href="${href}"]`).click()
  await page.locator(`body[data-view="${view}"] ${card}`).waitFor({ state: 'visible' })
}

async function expectAllPhoneTabsWithoutOverflow(page) {
  for (const view of Object.keys(phoneTabs)) {
    await visitPhoneTab(page, view)
    await expectMobileWithoutOverflow(page)
  }
}

check('Mobile 390×844 has no horizontal page scroll on any tab', async page => {
  await page.waitForLoadState('networkidle')
  await expectAllPhoneTabsWithoutOverflow(page)
}, { viewport: mobile })

check('Phone tabs each show exactly one card, and Today also shows the hero', async page => {
  for (const [view, [href, card]] of Object.entries(phoneTabs)) {
    await visitPhoneTab(page, view)
    const visibleCards = page.locator('.dashboard > .card:visible')
    assert.deepEqual(await visibleCards.evaluateAll(cards => cards.map(node => `#${node.id}`)), [card])
    const currentLinks = page.locator('nav.app-nav a[aria-current="location"]')
    assert.deepEqual(await currentLinks.evaluateAll(links => links.map(link => link.getAttribute('href'))), [href])
    assert.equal(await page.locator('.hero').isVisible(), view === 'today', view)
  }
}, { viewport: mobile })

check('Desktop Ask Saathi navigation highlights the card and stays current after scrolling', async page => {
  const link = page.locator('nav.app-nav').getByRole('link', { name: 'Ask Saathi', exact: true })
  await page.waitForLoadState('networkidle')
  const startY = await page.evaluate(() => scrollY)
  await link.click()
  await page.locator('#assistant.spotlight').waitFor({ state: 'attached' })
  await page.evaluate(start => new Promise((resolve, reject) => {
    let previous = start
    let stableFrames = 0
    let frame
    const timeout = setTimeout(() => {
      cancelAnimationFrame(frame)
      reject(new Error('Ask Saathi scroll did not settle'))
    }, 5000)
    function observe() {
      stableFrames = scrollY !== start && scrollY === previous ? stableFrames + 1 : 0
      previous = scrollY
      if (stableFrames >= 5) {
        clearTimeout(timeout)
        resolve()
      } else frame = requestAnimationFrame(observe)
    }
    frame = requestAnimationFrame(observe)
  }), startY)
  assert.deepEqual(
    await page.locator('nav.app-nav a[aria-current="location"]').evaluateAll(links => links.map(item => item.getAttribute('href'))),
    ['#assistant'],
  )
}, { reducedMotion: 'no-preference' })

check('Pointerdown creates a button ripple that removes itself', async page => {
  const button = page.locator('#remind.button')
  const bounds = await button.boundingBox()
  assert.ok(bounds)
  await button.dispatchEvent('pointerdown', { clientX: bounds.x + bounds.width / 2, clientY: bounds.y + bounds.height / 2 })
  const ripple = button.locator('.ripple')
  await ripple.waitFor({ state: 'attached' })
  await ripple.waitFor({ state: 'detached' })
}, { reducedMotion: 'no-preference' })

check('Ask Saathi shows the WebGL parrot or its SVG fallback', async page => {
  await page.evaluate(() => new Promise(resolve => requestIdleCallback(() => resolve(), { timeout: 1500 })))
  await page.waitForLoadState('networkidle')
  const canvas = page.locator('#parrot-home canvas')
  const fallback = page.locator('#assistant .mascot-perch svg')
  const fallbackVisible = await fallback.isVisible()
    && await fallback.evaluate(svg => getComputedStyle(svg.closest('.mascot-perch')).opacity !== '0')
  assert.ok(await canvas.isVisible() || fallbackVisible, 'The parrot canvas or SVG is visible')
})

for (const reducedMotion of ['no-preference', 'reduce']) {
  check(`Speaking rings follow the ${reducedMotion} motion preference`, async page => {
    await page.evaluate(() => { window.testSpeech.holdPlayback = true })
    await say(page, 'Before or after food?')
    const stage = page.locator('#device-stage[data-state="SPEAKING"]')
    await stage.waitFor()
    await expectUtterance(page, await caption(page).innerText(), 'en-IN')
    const rings = stage.locator('.sound-rings i')
    assert.ok(await rings.count() > 0, 'The soundbox renders rings')
    const animationCounts = await rings.evaluateAll(elements => elements.map(element => element.getAnimations().length))
    assert.ok(animationCounts.every(count => reducedMotion === 'reduce' ? count === 0 : count > 0), animationCounts.join(', '))
    await page.evaluate(() => window.testSpeech.finishPlayback())
  }, { reducedMotion })
}

for (const [name, viewport] of [['desktop', desktop], ['mobile', mobile]]) {
  check(`${name} full-page screenshot`, async page => {
    await mkdir(screenshots, { recursive: true })
    await page.waitForLoadState('networkidle')
    if (viewport === mobile) await visitPhoneTab(page, 'today')
    await page.screenshot({ path: join(screenshots, `${name}.png`), fullPage: true, animations: 'disabled' })
  }, { viewport })
}

async function expectTourStep(page, step, language = 'en') {
  await page.locator(`${tour}:modal`).waitFor({ state: 'visible', timeout: 2000 })
  await page.waitForFunction(
    expected => document.querySelector('#tour-step')?.textContent.trim() === expected,
    t(language, 'tour.step', { i: step, n: 7 }),
    { timeout: 2000 },
  )
}

async function expectTourDone(page) {
  await page.locator(tour).waitFor({ state: 'hidden' })
  assert.equal(await page.locator(tour).evaluate(dialog => dialog.open), false, 'Tour dialog is closed')
  assert.equal(await page.evaluate(key => localStorage.getItem(key), tourKey), 'done')
}

async function expectNoAutoTour(page) {
  await assert.rejects(
    page.locator(`${tour}[open]`).waitFor({ state: 'attached', timeout: 2100 }),
    { name: 'TimeoutError' },
    'A completed tour should stay closed throughout the first-visit window',
  )
}

async function choosePickerLanguage(page, language) {
  await page.locator(`${languageDialog}:modal`).waitFor({ state: 'visible' })
  const option = page.locator(`${languageDialog} .lang-option[data-lang="${language}"]`)
  await option.click()
  assert.equal(await option.getAttribute('aria-checked'), 'true')
  await page.locator('#lang-continue').click()
  await page.locator(languageDialog).waitFor({ state: 'hidden' })
}

check('First visit shows 14 languages and Continue opens the Tamil tour', async page => {
  const picker = page.locator(`${languageDialog}:modal`)
  await picker.waitFor({ state: 'visible', timeout: 2000 })
  const locales = await picker.getByRole('radio').evaluateAll(options => options.map(option => option.dataset.lang))
  assert.deepEqual([...locales].sort(), ['as', 'bn', 'en', 'gu', 'hi', 'kn', 'mix', 'ml', 'mr', 'or', 'pa', 'ta', 'te', 'ur'])
  assert.equal(await page.evaluate(key => localStorage.getItem(key), welcomeKey), null)
  assert.equal(await page.locator(tour).evaluate(dialog => dialog.open), false)
  await choosePickerLanguage(page, 'ta')
  assert.equal(await page.locator('html').getAttribute('lang'), 'ta')
  assert.equal((await storage(page)).prefs.language, 'ta')
  assert.equal(await page.evaluate(key => localStorage.getItem(key), welcomeKey), 'done')
  await expectText(page.locator('#soundbox-title'), /\p{Script=Tamil}/u)
  await expectTourStep(page, 1, 'ta')
  await expectText(page.locator('#tour-title'), /\p{Script=Tamil}/u)
  await page.locator('#tour-skip').click()
  await expectTourDone(page)
}, { firstVisitWelcome: true, firstVisitTour: true, savedLanguage: null })

check('Escape closes the first-visit language picker and saves welcome completion', async page => {
  await page.locator(`${languageDialog}:modal`).waitFor({ state: 'visible', timeout: 2000 })
  await page.keyboard.press('Escape')
  await page.locator(languageDialog).waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate(key => localStorage.getItem(key), welcomeKey), 'done')
  await page.reload()
  await assert.rejects(
    page.locator(`${languageDialog}[open]`).waitFor({ state: 'attached', timeout: 2100 }),
    { name: 'TimeoutError' },
    'A completed welcome should stay closed after reload',
  )
}, { firstVisitWelcome: true, savedLanguage: null })

check('The app bar and Ctrl+K Change language action reopen the picker', async page => {
  await page.locator('#lang-open').click()
  const picker = page.locator(`${languageDialog}:modal`)
  await picker.waitFor({ state: 'visible' })
  assert.equal(await picker.locator('[data-lang="en"]').getAttribute('aria-checked'), 'true')
  await page.keyboard.press('Escape')
  await picker.waitFor({ state: 'hidden' })
  await page.keyboard.press('Control+k')
  await page.locator('#commands:modal').getByRole('button', { name: 'Change language', exact: true }).click()
  await picker.waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await picker.waitFor({ state: 'hidden' })
})

for (const [language, name, dir, script] of [
  ['ta', 'Tamil', 'ltr', /\p{Script=Tamil}/u],
  ['ur', 'Urdu', 'rtl', /\p{Script=Arabic}/u],
]) {
  check(`${name} mobile dashboard sets ${dir} and has no horizontal overflow`, async page => {
    await page.locator('#lang-open').click()
    await choosePickerLanguage(page, language)
    const html = page.locator('html')
    assert.equal(await html.getAttribute('lang'), language)
    assert.equal(await html.getAttribute('dir'), dir)
    await visitPhoneTab(page, 'today')
    await expectText(page.locator('#soundbox-title'), script)
    await page.waitForLoadState('networkidle')
    await expectAllPhoneTabsWithoutOverflow(page)
    await page.locator('#lang-open').click()
    const picker = page.locator(`${languageDialog}:modal`)
    await picker.waitFor({ state: 'visible' })
    assert.equal(await picker.locator(`[data-lang="${language}"]`).getAttribute('aria-checked'), 'true')
    await page.keyboard.press('Escape')
  }, { viewport: mobile })
}

const firstVisit = { firstVisitTour: true, reducedMotion: 'no-preference' }

check('First visit opens the modal tour, Back works, and finishing persists across reload', async page => {
  const dialog = page.locator(tour)
  const back = dialog.getByRole('button', { name: 'Back', exact: true })
  await expectTourStep(page, 1)
  await expectText(dialog.locator('#tour-title'), 'Namaste! I’m Mitthu')
  assert.equal(await page.evaluate(key => localStorage.getItem(key), tourKey), null)
  assert.ok(await back.isDisabled())
  for (const id of ['#tour-title', '#tour-text']) {
    assert.ok((await dialog.locator(id).innerText()).trim(), `${id} has content`)
  }
  for (const id of ['#tour-spotlight', '#tour-mascot']) {
    assert.equal(await page.locator(id).count(), 1, `${id} exists`)
  }
  for (let step = 2; step <= 7; step++) {
    await dialog.getByRole('button', { name: 'Next', exact: true }).click()
    await expectTourStep(page, step)
  }
  await expectText(dialog.locator('#tour-next'), 'Start using')
  await back.click()
  await expectTourStep(page, 6)
  await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  await expectTourStep(page, 7)
  await dialog.getByRole('button', { name: 'Start using', exact: true }).click()
  await expectTourDone(page)
  await page.reload()
  await expectNoAutoTour(page)
  await expectTourDone(page)
}, firstVisit)

check('Skip tour closes the first-visit modal and saves completion', async page => {
  await expectTourStep(page, 1)
  await page.locator(tour).getByRole('button', { name: 'Skip tour', exact: true }).click()
  await expectTourDone(page)
}, firstVisit)

check('Escape skips the first-visit tour and saves completion', async page => {
  await expectTourStep(page, 1)
  await page.keyboard.press('Escape')
  await expectTourDone(page)
}, firstVisit)

check('Top-bar replay and quick action reopen at step 1 after completion', async page => {
  const replay = page.locator('#tour-replay')
  assert.equal(await replay.getAttribute('aria-label'), 'Show me around')
  await replay.click()
  await expectTourStep(page, 1)
  await page.locator('#tour-next').click()
  await expectTourStep(page, 2)
  await page.locator('#tour-skip').click()
  await expectTourDone(page)
  await page.keyboard.press('Control+k')
  await page.locator('#commands').getByRole('button', { name: 'Show me around', exact: true }).click()
  await expectTourStep(page, 1)
  await page.locator('#tour-skip').click()
  await expectTourDone(page)
})

check('Resetting demo data preserves tour completion', async page => {
  await page.locator('#reset-open').click()
  await page.locator('#reset-confirm').click()
  await expectTourDone(page)
  await page.reload()
  await expectNoAutoTour(page)
})

check('Mobile tour reveals the right tabs and stays within 390×844 at every step', async page => {
  const tourViews = ['today', 'today', 'today', 'today', 'medicines', 'ask', 'family']
  for (let step = 1; step <= 7; step++) {
    await expectTourStep(page, step)
    const view = tourViews[step - 1]
    const [, target] = phoneTabs[view]
    assert.equal(await page.locator('body').getAttribute('data-view'), view, `Tour step ${step}`)
    await page.locator(target).waitFor({ state: 'visible' })
    await page.waitForFunction(() => {
      const card = document.querySelector('#tour .tour-card')
      if (!card) return false
      const { left, top, right, bottom, width, height } = card.getBoundingClientRect()
      return innerWidth === 390 && innerHeight === 844 && width > 0 && height > 0
        && left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight
        && document.scrollingElement.scrollWidth <= innerWidth
    }, undefined, { timeout: 2000 })
    if (step < 7) await page.locator('#tour-next').click()
  }
  await page.locator('#tour-next').click()
  await expectTourDone(page)
}, { ...firstVisit, viewport: mobile })

check('Mobile bottom navigation itself is fixed and has five in-viewport targets at least 44px tall', async page => {
  await visitPhoneTab(page, 'settings')
  const nav = page.locator('nav.app-nav')
  const links = nav.getByRole('link')
  assert.equal(await links.count(), 5)
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  const layout = await nav.evaluate(element => {
    const style = getComputedStyle(element)
    const bounds = [...element.querySelectorAll('a')].map(link => link.getBoundingClientRect().toJSON())
    return { position: style.position, inset: parseFloat(style.bottom), bottom: element.getBoundingClientRect().bottom, bounds, width: innerWidth, height: innerHeight }
  })
  assert.equal(layout.width, 390)
  assert.equal(layout.height, 844)
  assert.equal(layout.position, 'fixed')
  assert.ok(layout.inset >= 0 && layout.inset <= 48, 'Bottom inset fits the tab bar and mobile safe area')
  assert.ok(Math.abs(layout.height - layout.bottom - layout.inset) < 1, 'Tab bar follows the bottom inset')
  for (const [index, rect] of layout.bounds.entries()) {
    assert.ok(await links.nth(index).isVisible(), `Tab ${index + 1} is visible`)
    assert.ok(rect.height >= 44, `Tab ${index + 1} has a 44px tap target`)
    assert.ok(rect.width > 0 && rect.left >= 0 && rect.right <= layout.width
      && rect.top >= 0 && rect.bottom <= layout.height, `Tab ${index + 1} fits in the viewport`)
  }
}, { viewport: mobile })

check('First-visit tour remains operable with reduced motion', async page => {
  assert.ok(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
  for (let step = 1; step <= 7; step++) {
    await expectTourStep(page, step)
    await page.locator('#tour-next').click()
  }
  await expectTourDone(page)
}, { firstVisitTour: true })

async function runCheck(browser, url, { run, options }) {
  const {
    recognition = 'available', synthesis = true, viewport = desktop, firstVisitTour = false,
    firstVisitWelcome = false, savedLanguage = 'en', reducedMotion = 'reduce', api = {},
  } = options
  const context = await browser.newContext({ ...viewport, reducedMotion, timezoneId: 'Asia/Kolkata' })
  try {
    await context.addInitScript(installSpeechStubs, { recognition, synthesis })
    await context.addInitScript(({ flags, savedLanguage }) => {
      for (const key of flags) {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, 'done')
      }
      const key = 'dawai-saathi.v1'
      if (savedLanguage && localStorage.getItem(key) === null) {
        localStorage.setItem(key, JSON.stringify({ version: 1, prefs: { language: savedLanguage, audio: true, text: false } }))
      }
    }, {
      flags: [!firstVisitWelcome && welcomeKey, !firstVisitTour && tourKey].filter(Boolean),
      savedLanguage,
    })
    // Use the page's local font fallbacks so geometry and console checks work offline.
    await context.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }))
    // Stands in for provider-backed /api endpoints; the dev server itself runs without keys.
    for (const [name, body] of Object.entries(api)) {
      await context.route(`**/api/${name}*`, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }))
    }
    const page = await context.newPage()
    const errors = []
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(5000)
    const response = await page.goto(url, { timeout: 15000 })
    assert.ok(response?.ok(), `Page request returned ${response?.status()}`)
    if (firstVisitTour && !firstVisitWelcome) await expectTourStep(page, 1, savedLanguage ?? 'mix')
    await page.locator(schedule).first().waitFor({ state: 'attached' })
    await run(page)
    assert.deepEqual(errors, [], 'Browser console errors')
  } finally {
    await context.close()
  }
}

function reportFailure(name, error) {
  console.error(`FAIL ${name} — ${error.message.split('\n')[0]}`)
  if (error.code === 'ERR_ASSERTION') {
    console.error(`  Expected: ${JSON.stringify(error.expected)}. Actual: ${JSON.stringify(error.actual)}.`)
  }
  process.exitCode = 1
}

async function main() {
  let cacheDir
  let server
  let browser
  try {
    cacheDir = await mkdtemp(join(tmpdir(), 'dawai-saathi-e2e-'))
    const previousKey = process.env.SARVAM_API_KEY
    process.env.SARVAM_API_KEY = ''
    try {
      // Vite's speech middleware captures the environment when it is configured.
      process.env.DAWAI_OFFLINE = '1'
      server = await createServer({
        root, cacheDir, logLevel: 'error',
        server: { host: '127.0.0.1', port: 0, strictPort: true, watch: null, fs: { allow: [root, cacheDir] } },
      })
    } finally {
      if (previousKey === undefined) delete process.env.SARVAM_API_KEY
      else process.env.SARVAM_API_KEY = previousKey
    }
    await server.listen()
    const { port } = server.httpServer.address()
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? defaultChrome, headless: true })
    for (const scenario of checks.filter(item => !process.env.ONLY || item.name.includes(process.env.ONLY))) {
      try {
        await runCheck(browser, `http://127.0.0.1:${port}/`, scenario)
        console.log(`PASS ${scenario.name}`)
      } catch (error) {
        reportFailure(scenario.name, error)
      }
    }
  } catch (error) {
    reportFailure('Browser suite setup', error)
    for (const { name } of checks) console.error(`FAIL ${name} (setup blocked)`)
  } finally {
    try {
      await browser?.close()
    } finally {
      try {
        await server?.close()
      } finally {
        if (cacheDir) await rm(cacheDir, { recursive: true, force: true })
      }
    }
  }
}

// Node's default unit-test discovery also includes files under test/.
if (!process.env.NODE_TEST_CONTEXT) await main()
