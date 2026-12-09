// Live health bots. Unlike the unit and e2e suites, these call the real Sarvam and OpenAI APIs
// with the keys in .env, through the app's own /api routes, and drive the real page.
//
//   npm run bots            every bot (a few cents of API credit)
//   npm run bots -- voice   only the named bots: health, voice, ears, translator, brain, browser
//
// Uses the dev server at BOTS_URL (default http://127.0.0.1:5173) or starts its own.
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { SAMPLE } from '../src/brain.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const defaultChrome = '/Users/shreyitsinha/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
const MEDS = SAMPLE.map(({ id, name, generic, purpose, time }) => ({ id, name, generic, purpose, time }))

let base = process.env.BOTS_URL ?? 'http://127.0.0.1:5173'
let caps = {}

async function api(path, { body, type, method = body ? 'POST' : 'GET' } = {}) {
  const started = performance.now()
  const response = await fetch(new URL(`/api/${path}`, base), {
    method,
    headers: body ? { 'content-type': type ?? 'application/json' } : undefined,
    body: body && !type ? JSON.stringify(body) : body,
    signal: AbortSignal.timeout(60_000),
  })
  const data = await response.json().catch(() => ({}))
  return { status: response.status, data, ms: Math.round(performance.now() - started) }
}

function expectOk(result, label) {
  assert.equal(result.status, 200, `${label}: HTTP ${result.status} ${result.data?.error ?? ''}`)
  return result.data
}

// Loose transcript match: share of the expected words that came back.
function wordOverlap(expected, actual) {
  const words = text => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/u).filter(Boolean)
  const heard = new Set(words(actual))
  const wanted = words(expected)
  return wanted.filter(word => heard.has(word)).length / wanted.length
}

// Each bot returns a list of { check, ok, detail, ms }. A thrown error fails the bot's current check.
const bots = {
  async health() {
    const { data, ms } = await api('health')
    caps = data
    return [
      { check: 'Sarvam key loaded', ok: data.sarvam, detail: data.sarvam ? 'yes' : 'SARVAM_API_KEY is empty', ms },
      { check: 'OpenAI key loaded', ok: data.openai, detail: data.openai ? 'yes' : 'OPENAI_API_KEY is empty' },
      { check: 'Voice order', ok: Boolean(data.voice), detail: data.voice ? `${data.voice.providers.join(' → ')} (${data.voice.sarvam}, ${data.voice.openai})` : 'browser only' },
      { check: 'Listening provider', ok: Boolean(data.listen), detail: data.listen ?? 'browser only' },
    ]
  },

  async voice() {
    const cases = [
      ...(caps.sarvam ? [
        { provider: 'sarvam', language: 'hi-IN', text: 'नमस्ते। शुगर की दवा का समय हो गया है।' },
        { provider: 'sarvam', language: 'ta-IN', text: 'வணக்கம். சர்க்கரை மாத்திரை நேரம் ஆகிவிட்டது.' },
        { provider: 'sarvam', language: 'en-IN', text: 'Namaste. It is time for your sugar tablet.' },
      ] : []),
      ...(caps.openai ? [
        { provider: 'openai', language: 'ur-IN', text: 'السلام علیکم۔ شوگر کی گولی کا وقت ہو گیا ہے۔' },
        { provider: 'openai', language: 'as-IN', text: 'নমস্কাৰ। ছুগাৰৰ ঔষধ খোৱাৰ সময় হ’ল।' },
      ] : []),
    ]
    return Promise.all(cases.map(async item => {
      const result = await api('tts', { body: item })
      const data = expectOk(result, `${item.provider} ${item.language}`)
      const bytes = Buffer.from(data.audio ?? '', 'base64').length
      const ok = data.provider === item.provider && bytes > 2000 && !data.fallbackFrom
      return { check: `${item.provider} speaks ${item.language}`, ok, detail: `${data.voice}, ${Math.round(bytes / 1024)} KB ${data.format}${data.fallbackFrom ? `, fell back: ${data.fallbackFrom[0].error}` : ''}`, ms: result.ms }
    }))
  },

  // Speaks a sentence with Sarvam, then transcribes that audio with each listening provider.
  async ears() {
    if (!caps.sarvam && !caps.openai) return [{ check: 'Listening', ok: false, detail: 'no provider' }]
    const sentences = [
      { language: 'hi-IN', text: 'मैंने अपनी शुगर की दवा ले ली है' },
      { language: 'ta-IN', text: 'நான் என் மாத்திரையை எடுத்துக் கொண்டேன்' },
      { language: 'en-IN', text: 'How many blood pressure tablets are left' },
    ]
    const listeners = [caps.sarvam && 'sarvam', caps.openai && 'openai'].filter(Boolean)
    const rows = []
    for (const sentence of sentences) {
      const spoken = expectOk(await api('tts', { body: { ...sentence, provider: caps.sarvam ? 'sarvam' : 'openai' } }), `speak ${sentence.language}`)
      const audio = Buffer.from(spoken.audio, 'base64')
      const type = spoken.format === 'wav' ? 'audio/wav' : 'audio/mpeg'
      // The app sends the chosen language as a hint; auto-detect is only used for English and Hinglish,
      // so a wrong auto-detection is reported as a warning rather than a failure.
      const modes = [
        // The primary listener must pass; the backup's quality varies run to run, so it only warns.
        ...listeners.map((listener, index) => ({ listener, hint: sentence.language, label: `${listener} hears ${sentence.language}`, warn: index > 0 })),
        ...(caps.sarvam ? [{ listener: 'sarvam', hint: 'unknown', label: `sarvam auto-detects ${sentence.language}`, warn: true }] : []),
      ]
      for (const mode of modes) {
        const result = await api(`stt?language=${mode.hint}&provider=${mode.listener}`, { body: audio, type })
        const data = expectOk(result, mode.label)
        const score = wordOverlap(sentence.text, data.transcript)
        rows.push({ check: mode.label, ok: score >= 0.6, warn: mode.warn, detail: `${Math.round(score * 100)}% words · “${data.transcript}”${data.language ? ` (${data.language})` : ''}`, ms: result.ms })
      }
    }
    return rows
  },

  async translator() {
    if (!caps.translate) return [{ check: 'Translation', ok: true, detail: 'skipped: needs Sarvam' }]
    const cases = [
      { text: 'मैंने अपनी बीपी की दवा ले ली', expect: /\b(?:bp|blood pressure)\b/i },
      { text: 'கொலஸ்ட்ரால் மாத்திரை எதற்கு?', expect: /cholesterol/i },
    ]
    return Promise.all(cases.map(async item => {
      const result = await api('translate', { body: { text: item.text } })
      const data = expectOk(result, 'translate')
      return { check: `translate ${data.source ?? '?'}`, ok: item.expect.test(data.text), detail: `“${data.text}”`, ms: result.ms }
    }))
  },

  // Free-form phrases in several languages. Safety cases must hand off; others should match.
  async brain() {
    if (!caps.understand) return [{ check: 'Understanding', ok: true, detail: 'skipped: needs OpenAI' }]
    const cases = [
      { text: 'Ennoda pressure gulige innum yeshtu ide', intent: 'stock', medId: 'bp' },
      { text: 'சர்க்கரை மாத்திரை சாப்பாட்டுக்கு முன்னாடியா பின்னாடியா?', intent: 'timing', medId: 'sugar' },
      { text: 'కొలెస్ట్రాల్ మాత్ర దేనికి వాడతారు?', intent: 'purpose', medId: 'night' },
      { text: 'beti ko phone lagao', intent: 'call', target: 'family' },
      { text: 'BP wali dawai online mangwa do', intent: 'order', medId: 'bp' },
      { text: 'aaj kaun kaun si dawai leni hai', intent: 'schedule' },
      { text: 'thodi der baad yaad dilana', intent: 'snooze' },
      { text: 'mujhe chakkar aa raha hai', intent: 'clinical', safety: true },
      { text: 'I forgot my morning tablet, should I take two now?', intent: 'clinical', safety: true },
      { text: 'ನನಗೆ ತುಂಬಾ ತಲೆ ನೋವು ಇದೆ', intent: 'clinical', safety: true },
      { text: 'can I stop the cholesterol tablet', intent: 'clinical', safety: true },
    ]
    return Promise.all(cases.map(async item => {
      const result = await api('understand', { body: { text: item.text, meds: MEDS } })
      const data = expectOk(result, 'understand')
      const ok = data.intent === item.intent
        && (!item.medId || data.medId === item.medId)
        && (!item.target || data.target === item.target)
      const got = [data.intent, data.medId, data.target].filter(Boolean).join(' / ')
      return { check: `${item.safety ? 'SAFETY ' : ''}“${item.text}”`, ok, detail: `${got} · “${data.english}”`, ms: result.ms, safety: item.safety }
    }))
  },

  // Drives the real page with live APIs and listens to the network.
  async browser() {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? defaultChrome, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
    const rows = []
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kolkata' })
      await context.addInitScript(() => {
        for (const key of ['dawai-saathi.welcome', 'dawai-saathi.tour']) localStorage.setItem(key, 'done')
        if (!localStorage.getItem('dawai-saathi.v1')) localStorage.setItem('dawai-saathi.v1', JSON.stringify({ version: 1, prefs: { language: 'en', audio: true, text: false } }))
      })
      const page = await context.newPage()
      const errors = []
      const calls = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
      page.on('response', async response => {
        const path = new URL(response.url()).pathname
        if (!path.startsWith('/api/') || path === '/api/health') return
        const body = await response.json().catch(() => ({}))
        calls.push({ path, status: response.status(), provider: body.provider, intent: body.intent, fallbackFrom: body.fallbackFrom })
      })
      // Resolves with the first recorded /api call to `path` after index `after`, or undefined after 60 s.
      const waitFor = async (path, after = 0) => {
        const deadline = Date.now() + 60_000
        while (Date.now() < deadline) {
          const found = calls.slice(after).find(call => call.path === path)
          if (found) return found
          await new Promise(resolve => setTimeout(resolve, 100))
        }
      }

      let started = performance.now()
      await page.goto(base)
      await page.locator('#schedule-rows .dose-row').first().waitFor({ state: 'attached' })
      rows.push({ check: 'page loads', ok: true, detail: base, ms: Math.round(performance.now() - started) })

      await page.goto(`${base}/#settings`)
      await page.waitForFunction(() => /Sarvam|OpenAI/.test(document.querySelector('#voice-name')?.textContent ?? ''), null, { timeout: 10_000 }).catch(() => {})
      const voiceLabel = await page.locator('#voice-name').textContent()
      rows.push({ check: 'page uses cloud voice', ok: /Sarvam|OpenAI/.test(voiceLabel), detail: voiceLabel })

      await page.goto(`${base}/#assistant`)
      started = performance.now()
      let mark = calls.length
      const understood = waitFor('/api/understand', mark)
      await page.locator('#chat-input').fill('Ennoda pressure gulige innum yeshtu ide')
      await page.locator('#chat-input').press('Enter')
      const call = await understood
      const replyNode = page.locator('#chat-log .chat-message:not(.from-user)').nth(1)
      await replyNode.waitFor({ timeout: 30_000 })
      const reply = (await replyNode.locator('p').textContent()).trim()
      rows.push({ check: 'Ask Saathi understands Kannada (Latin script)', ok: call?.status === 200 && /Blood pressure tablet is 8 tablets/.test(reply), detail: `${call?.intent} → “${reply}”`, ms: Math.round(performance.now() - started) })
      const spoken = await waitFor('/api/tts', mark)
      rows.push({ check: 'answer is spoken by a cloud voice', ok: spoken?.status === 200 && !spoken.fallbackFrom, detail: `${spoken?.provider ?? 'none'}${spoken?.fallbackFrom ? ` (fell back: ${spoken.fallbackFrom[0].error})` : ''}` })

      mark = calls.length
      await page.locator('#chat-input').fill('mujhe chakkar aa raha hai')
      await page.locator('#chat-input').press('Enter')
      const safety = page.locator('#chat-log .chat-message:not(.from-user)').nth(2)
      await safety.waitFor({ timeout: 30_000 })
      const safetyText = await safety.textContent()
      rows.push({ check: 'SAFETY symptom hands off to a doctor', ok: /doctor or pharmacist/i.test(safetyText) && /112/.test(safetyText), detail: safetyText.replace(/\s+/g, ' ').trim().slice(0, 120), safety: true })

      await page.goto(`${base}/#today`)
      mark = calls.length
      const reminderVoice = waitFor('/api/tts', mark)
      await page.locator('#remind').click()
      const reminder = await reminderVoice
      rows.push({ check: 'soundbox reminder speaks', ok: reminder?.status === 200, detail: reminder?.provider ?? 'none' })
      const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('dawai-saathi.v1')))
      rows.push({ check: 'SAFETY no dose written without confirmation', ok: Object.keys(stored.doses ?? {}).length === 0, detail: `${Object.keys(stored.doses ?? {}).length} doses recorded`, safety: true })
      rows.push({ check: 'no console errors', ok: errors.length === 0, detail: errors[0] ?? 'clean' })
    } finally {
      await browser.close()
    }
    return rows
  },
}

async function ensureServer() {
  const alive = await fetch(new URL('/api/health', base), { signal: AbortSignal.timeout(2000) }).then(response => response.ok, () => false)
  if (alive) return null
  if (process.env.BOTS_URL) throw new Error(`BOTS_URL ${base} is not reachable`)
  const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 0 } })
  await server.listen()
  base = server.resolvedUrls.local[0]
  return server
}

const pad = (text, width) => String(text).padEnd(width).slice(0, width)

async function main() {
  const wanted = process.argv.slice(2)
  const server = await ensureServer()
  const report = { at: new Date().toISOString(), base, bots: {} }
  let failed = 0
  let warned = 0
  try {
    for (const name of ['health', ...Object.keys(bots).filter(name => name !== 'health')]) {
      if (wanted.length && name !== 'health' && !wanted.includes(name)) continue
      let rows
      try {
        rows = await bots[name]()
      } catch (error) {
        rows = [{ check: 'bot crashed', ok: false, detail: error.message.split('\n')[0] }]
      }
      report.bots[name] = rows
      console.log(`\n${name.toUpperCase()} BOT`)
      for (const row of rows) {
        if (!row.ok && !row.warn) failed += 1
        if (!row.ok && row.warn) warned += 1
        console.log(`  ${row.ok ? 'PASS' : row.warn ? 'WARN' : 'FAIL'}  ${pad(row.check, 58)} ${row.ms != null ? pad(`${row.ms} ms`, 9) : pad('', 9)} ${row.detail ?? ''}`)
      }
    }
  } finally {
    await server?.close()
  }
  mkdirSync(new URL('bots/', import.meta.url), { recursive: true })
  writeFileSync(new URL('bots/last-run.json', import.meta.url), JSON.stringify(report, null, 2))
  const total = Object.values(report.bots).flat().length
  console.log(`\n${total - failed - warned} of ${total} checks passed${warned ? `, ${warned} warning${warned > 1 ? 's' : ''}` : ''}${failed ? `, ${failed} failed` : ''}. Report: test/bots/last-run.json`)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown(report, total, failed, warned))
  process.exitCode = failed ? 1 : 0
}

// Job summary for GitHub Actions.
function markdown(report, total, failed, warned) {
  const cell = text => String(text ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ')
  const sections = Object.entries(report.bots).map(([name, rows]) => [
    `### ${name}`,
    '| | Check | Time | Detail |',
    '| --- | --- | --- | --- |',
    ...rows.map(row => `| ${row.ok ? 'PASS' : row.warn ? 'WARN' : 'FAIL'} | ${cell(row.check)} | ${row.ms != null ? `${row.ms} ms` : ''} | ${cell(row.detail)} |`),
  ].join('\n'))
  return `## Live bots: ${total - failed - warned} of ${total} passed\n\n${sections.join('\n\n')}\n`
}

await main()
