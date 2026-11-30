import assert from 'node:assert/strict'
import test from 'node:test'
import { applyAction, dayKey, doseId, freshState, loadState, normalize, phraseSets, reply, route } from '../src/brain.js'

const morning = new Date('2026-11-30T03:30:00Z')
const active = { activeId: 'sugar' }

test('the sample phrases route through all four supported languages', () => {
  for (const [language, phrases] of Object.entries(phraseSets)) {
    assert.deepEqual(
      phrases.map(phrase => route(phrase, { ...active, source: 'sample' }).intent),
      ['timing', 'taken', 'refill'],
      language,
    )
  }
  assert.equal(normalize('  Haan, LE LI!  '), 'haan le li')
  assert.equal(normalize('गोळी'), 'गोळी')
})

test('clarification, negation, noise and medical advice cannot become dose reports', () => {
  assert.notEqual(route('Okay', active).intent, 'taken')
  assert.equal(route('Abhi nahi li', active).intent, 'denied')
  assert.equal(route('Haan, le li', { ...active, noisy: true }).intent, 'noise')
  assert.equal(route('Haan, le li', { ...active, source: 'mic', confidence: 0.3 }).intent, 'noise')
  assert.equal(route('Haan, le li', { ...active, source: 'mic' }).intent, 'noise')
  assert.equal(route('Haan, le li', { ...active, source: 'mic', confidence: 0.9 }).intent, 'taken')
  assert.equal(route('Haan, le li').intent, 'clarify')
  assert.equal(route('I took my blood pressure tablet', active).intent, 'clarify')
  assert.equal(route('Sugar and BP tablets before food?', active).intent, 'clarify')
  assert.equal(route('I missed my dose. Should I take it now?', active).intent, 'clinical')
  assert.equal(route('I feel dizzy after food', active).intent, 'clinical')
})

test('assistant reads saved data and leaves dose writes to the soundbox', () => {
  const state = freshState()
  state.meds[0].stock = 6
  const query = route('How many sugar tablets are left?', { ...active, readOnly: true })
  const med = state.meds.find(item => item.id === query.medId)
  assert.equal(query.intent, 'stock')
  assert.match(reply(query.intent, 'en', med, state.meds), /6 tablets/)
  assert.match(reply('timing', 'en', med), /after breakfast/)
  assert.equal(route('Haan, le li', { ...active, readOnly: true }).intent, 'readOnly')
  assert.equal(route('I need a refill', { ...active, readOnly: true }).intent, 'readOnly')
  assert.equal(route('I have a headache. Can I change my dose?', { ...active, readOnly: true }).intent, 'clinical')
})

test('confirming a dose twice saves one report and decrements inventory once', () => {
  const initial = freshState()
  const first = applyAction(initial, 'taken', 'sugar', morning, 'sample')
  assert.equal(first.outcome, 'taken')
  assert.equal(initial.meds[0].stock, 14)
  assert.equal(first.state.meds[0].stock, 13)
  assert.deepEqual(first.state.events, [{
    id: doseId('sugar', morning),
    kind: 'taken',
    medId: 'sugar',
    at: morning.getTime(),
    stock: 13,
    source: 'sample',
  }])
  const replay = applyAction(first.state, 'taken', 'sugar', morning, 'text')
  assert.equal(replay.outcome, 'already')
  assert.equal(replay.state, first.state)
})

test('skip and refill do not deduct inventory; low stock opens one ticket', () => {
  const initial = freshState()
  initial.meds[0].stock = 4
  const taken = applyAction(initial, 'taken', 'sugar', morning)
  const skipped = applyAction(taken.state, 'skipped', 'bp', morning)
  assert.equal(skipped.state.meds[0].stock, 3)
  assert.equal(skipped.state.meds[1].stock, initial.meds[1].stock)
  assert.equal(skipped.state.tickets.length, 1)
  assert.equal(skipped.state.tickets[0].stock, 3)
  const repeatRefill = applyAction(skipped.state, 'refill', 'sugar', morning)
  assert.equal(repeatRefill.state, skipped.state)
  const anotherRefill = applyAction(skipped.state, 'refill', 'night', morning)
  assert.equal(anotherRefill.state.tickets.length, 2)
  assert.deepEqual(anotherRefill.state.meds, skipped.state.meds)
})

test('India time defines the dose occurrence and loaded data keeps valid preferences', () => {
  assert.equal(dayKey(new Date('2026-11-30T18:29:59Z')), '2026-11-30')
  assert.equal(dayKey(new Date('2026-11-30T18:30:00Z')), '2026-12-01')
  const state = applyAction(freshState(), 'taken', 'sugar', morning).state
  state.prefs = { language: 'mr', audio: false, text: true }
  assert.deepEqual(loadState({ getItem: () => JSON.stringify(state) }), state)
  assert.deepEqual(loadState({ getItem: () => '{' }), freshState())
  assert.deepEqual(loadState({ getItem() { throw new Error('Storage forbidden') } }), freshState())
})
