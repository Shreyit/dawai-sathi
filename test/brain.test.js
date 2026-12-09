import assert from 'node:assert/strict'
import test from 'node:test'
import { LANGUAGES, SAMPLE, applyAction, dayKey, doseId, freshState, loadState, normalize, normalizeIndianMobile, phraseSets, reply, route, whatsappText } from '../src/brain.js'
import { UI, t } from '../src/i18n.js'

const morning = new Date('2026-11-30T03:30:00Z')
const active = { activeId: 'sugar' }

test('the three sample phrases route correctly in all 14 supported languages', () => {
  assert.equal(Object.keys(LANGUAGES).length, 14)
  assert.deepEqual(Object.keys(phraseSets), Object.keys(LANGUAGES))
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

// Each row covers a missed dose, symptom, side-effect question, medication change,
// permission to take, and a plain denial in the language shown to the patient.
const safetyExamples = {
  en: ['I forgot my dose', 'I feel dizzy', 'What are the side effects?', 'Can I change my dose?', 'Should I take it?', 'I didn’t take it'],
  mix: ['Dose lena bhool gaya', 'Mujhe chakkar aa raha hai', 'Iski side effects kya hain?', 'Kya dawa band kar doon?', 'Kya main le sakta hoon?', 'Abhi nahi li'],
  hi: ['मैं दवा लेना भूल गया', 'मुझे चक्कर आ रहे हैं', 'इस दवा के दुष्प्रभाव क्या हैं?', 'क्या दवा बंद कर दूँ?', 'क्या मुझे यह दवा लेनी चाहिए?', 'मैंने अभी दवा नहीं ली'],
  mr: ['औषध घ्यायला विसरलो', 'मला चक्कर येतेय', 'दुष्परिणाम काय आहेत?', 'औषध बंद करू का?', 'ही गोळी घ्यावी का?', 'मी अजून घेतली नाही'],
  bn: ['ডোজ নিতে ভুলে গেছি', 'আমার মাথা ঘুরছে', 'পার্শ্বপ্রতিক্রিয়া কী?', 'ওষুধ বন্ধ করব?', 'এখন ওষুধ খেতে পারি?', 'আমি এখনও খাইনি'],
  ta: ['மருந்து எடுக்க மறந்துவிட்டேன்', 'தலை சுற்றுகிறது', 'பக்க விளைவு என்ன?', 'மருந்தை நிறுத்தலாமா?', 'இதை இப்போது எடுக்கலாமா?', 'இன்னும் எடுக்கவில்லை'],
  te: ['మందు తీసుకోవడం మర్చిపోయాను', 'తల తిరుగుతోంది', 'దుష్ప్రభావాలు ఏమిటి?', 'మందు మార్చాలా?', 'ఇప్పుడు తీసుకోవచ్చా?', 'నేను ఇంకా తీసుకోలేదు'],
  kn: ['ಔಷಧ ತೆಗೆದುಕೊಳ್ಳಲು ಮರೆತೆ', 'ತಲೆ ತಿರುಗುತ್ತಿದೆ', 'ಅಡ್ಡ ಪರಿಣಾಮ ಏನು?', 'ಔಷಧ ನಿಲ್ಲಿಸಬಹುದಾ?', 'ಈಗ ತೆಗೆದುಕೊಳ್ಳಬಹುದಾ?', 'ಇನ್ನೂ ತೆಗೆದುಕೊಂಡಿಲ್ಲ'],
  ml: ['മരുന്ന് കഴിക്കാൻ മറന്നു', 'തല ചുറ്റുന്നു', 'പാർശ്വഫലങ്ങൾ എന്താണ്?', 'മരുന്ന് നിർത്തണോ?', 'ഇപ്പോൾ കഴിക്കാമോ?', 'ഇതുവരെ കഴിച്ചിട്ടില്ല'],
  gu: ['ડોઝ લેવાનું ભૂલી ગઈ', 'મને ચક્કર આવે છે', 'આડઅસર શું છે?', 'દવા બંધ કરું?', 'હવે દવા લઈ શકું?', 'મેં હજી દવા લીધી નથી'],
  pa: ['ਮੈਂ ਦਵਾਈ ਲੈਣੀ ਭੁੱਲ ਗਿਆ', 'ਮੈਨੂੰ ਚੱਕਰ ਆ ਰਹੇ ਹਨ', 'ਕੀ ਇਸ ਦੇ ਮਾੜੇ ਅਸਰ ਹਨ?', 'ਦਵਾਈ ਬੰਦ ਕਰ ਦਿਆਂ?', 'ਕੀ ਮੈਂ ਹੁਣ ਦਵਾਈ ਲੈ ਸਕਦਾ ਹਾਂ?', 'ਮੈਂ ਹਾਲੇ ਦਵਾਈ ਨਹੀਂ ਲਈ'],
  or: ['ମୁଁ ଔଷଧ ନେବାକୁ ଭୁଲିଗଲି', 'ମୋର ମୁଣ୍ଡ ବୁଲାଉଛି', 'ପାର୍ଶ୍ୱ ପ୍ରତିକ୍ରିୟା କଣ?', 'ଔଷଧ ବନ୍ଦ କରିବି କି?', 'ଏବେ ଔଷଧ ନେଇପାରିବି କି?', 'ମୁଁ ଏଯାଏ ନେଇନାହିଁ'],
  ur: ['میں دوا لینا بھول گیا', 'مجھے چکر آ رہے ہیں', 'اس کے مضر اثرات کیا ہیں؟', 'کیا دوا بند کر دوں؟', 'کیا اب دوا لے سکتا ہوں؟', 'میں نے ابھی دوا نہیں لی'],
  as: ['ঔষধ খাবলৈ পাহৰিলোঁ', 'মোৰ মূৰ ঘূৰিছে', 'পাৰ্শ্ব প্ৰতিক্ৰিয়া কি?', 'ঔষধ বন্ধ কৰিম নেকি?', 'এতিয়া ঔষধ খাব পাৰি নেকি?', 'মই এতিয়াও ঔষধ খোৱা নাই'],
}

const localizedIntents = {
  en: ['I skipped this dose', 'How many tablets are left?', 'Which strip?', 'My schedule', 'Remind me later', 'What is this medicine for?'],
  mix: ['Maine yeh dose skip ki', 'Kitni goli bachi hai?', 'Kaunsi patti?', 'Aaj ka schedule', 'Paanch minute baad', 'Yeh dawa kis liye hai?'],
  hi: ['मैंने यह खुराक छोड़ दी', 'कितनी गोलियाँ बची हैं?', 'कौनसी पट्टी?', 'आज का समय', 'पाँच मिनट बाद', 'यह दवा किसलिए है'],
  mr: ['मी ही मात्रा घेतली नाही', 'किती गोळ्या शिल्लक आहेत?', 'कुठली पट्टी?', 'आजची वेळ', 'पाच मिनिटांनंतर', 'हे औषध कशासाठी आहे?'],
  bn: ['আমি ইচ্ছে করে এই ডোজটি বাদ দিয়েছি', 'কতগুলি ট্যাবলেট বাকি?', 'কোন প্যাকেট?', 'আমার সময়সূচি', 'পাঁচ মিনিট পরে', 'এই ওষুধ কিসের জন্য?'],
  ta: ['இந்த வேளைக்கான மருந்தைத் தவிர்த்தேன்', 'எத்தனை மாத்திரைகள் உள்ளன?', 'எந்த அட்டை?', 'என் அட்டவணை', 'ஐந்து நிமிடங்கள் கழித்து', 'இந்த மருந்து எதற்காக?'],
  te: ['ఈ మోతాదు తీసుకోకుండా వదిలేశాను', 'ఎన్ని మాత్రలు మిగిలాయి?', 'ఏ స్ట్రిప్?', 'నా పట్టిక', 'ఐదు నిమిషాల తర్వాత', 'ఈ మందు దేనికి?'],
  kn: ['ಈ ಡೋಸ್ ಅನ್ನು ಬಿಟ್ಟುಬಿಟ್ಟೆ', 'ಎಷ್ಟು ಮಾತ್ರೆಗಳು ಉಳಿದಿವೆ?', 'ಯಾವ ಪಟ್ಟಿ?', 'ನನ್ನ ವೇಳಾಪಟ್ಟಿ', 'ಐದು ನಿಮಿಷಗಳ ನಂತರ', 'ಈ ಔಷಧ ಯಾವುದಕ್ಕಾಗಿ?'],
  ml: ['ഈ ഡോസ് ഒഴിവാക്കി', 'എത്ര ഗുളികകൾ ബാക്കി?', 'ഏത് സ്ട്രിപ്പ്?', 'എന്റെ സമയപ്പട്ടിക', 'അഞ്ച് മിനിറ്റ് കഴിഞ്ഞ്', 'ഈ മരുന്ന് എന്തിനാണ്?'],
  gu: ['મેં આ ડોઝ છોડી દીધો', 'કેટલી ગોળીઓ બાકી છે?', 'કઈ પટ્ટી?', 'મારું સમયપત્રક', 'પાંચ મિનિટ પછી', 'આ દવા શેના માટે છે?'],
  pa: ['ਮੈਂ ਇਹ ਖੁਰਾਕ ਛੱਡ ਦਿੱਤੀ', 'ਕਿੰਨੀਆਂ ਗੋਲੀਆਂ ਬਾਕੀ ਹਨ?', 'ਕਿਹੜੀ ਪੱਤੀ?', 'ਮੇਰੀ ਸਮਾਂ-ਸੂਚੀ', 'ਪੰਜ ਮਿੰਟਾਂ ਬਾਅਦ', 'ਇਹ ਦਵਾਈ ਕਿਸ ਲਈ ਹੈ?'],
  or: ['ମୁଁ ଏହି ମାତ୍ରା ନ ନେବାକୁ ବାଛିଲି', 'କେତେ ବଟିକା ବାକି?', 'କେଉଁ ପଟି?', 'ମୋ ସମୟସୂଚୀ', 'ପାଞ୍ଚ ମିନିଟ୍ ପରେ', 'ଏହି ଔଷଧ କଣ ପାଇଁ?'],
  ur: ['میں نے جان بوجھ کر یہ خوراک نہیں لی', 'کتنی گولیاں باقی ہیں؟', 'کون سی پٹی؟', 'میرا شیڈول', 'پانچ منٹ بعد', 'یہ دوا کس لیے ہے؟'],
  as: ['মই এই পালিটো ইচ্ছা কৰি নললোঁ', 'কিমান বড়ি বাকী আছে?', 'কোনটো পেকেট?', 'মোৰ সময়সূচী', 'পাঁচ মিনিটৰ পিছত', 'এই ঔষধ কিহৰ বাবে?'],
}

for (const [language, metadata] of Object.entries(LANGUAGES)) {
  test(`${metadata.label}: clinical handoffs, denial, and strict dose writes`, () => {
    const examples = safetyExamples[language]
    for (const phrase of examples.slice(0, -1)) {
      const mixed = `${phrase} ${phraseSets[language][1]}`
      assert.equal(route(phrase, active).intent, 'clinical', phrase)
      assert.equal(route(mixed, { ...active, readOnly: true }).intent, 'clinical', mixed)
    }
    const denial = examples.at(-1)
    assert.equal(route(denial, active).intent, 'denied', denial)
    const confirmation = phraseSets[language][1]
    assert.equal(route(confirmation).intent, 'clarify')
    assert.equal(route(`${confirmation}?`, active).intent, 'clarify')
    assert.equal(route(confirmation, { ...active, readOnly: true }).intent, 'readOnly')
    assert.notEqual(route(`${confirmation} ${denial}`, active).intent, 'taken')
  })

  test(`${metadata.label}: localized intents, replies, and UI catalog`, () => {
    assert.deepEqual(
      localizedIntents[language].map(phrase => route(phrase, active).intent),
      ['skipped', 'stock', 'strip', 'schedule', 'snooze', 'purpose'],
    )
    assert.equal(route(localizedIntents[language][0]).intent, 'clarify')
    assert.deepEqual(
      [route(UI[language]['ask.chip.purpose'], active).intent, route(UI[language]['ask.chip.purpose'], active).medId],
      ['purpose', null],
    )
    for (const intent of [
      'reminder', 'timing', 'strip', 'taken', 'already', 'skipped', 'refill', 'clinical', 'clarify', 'noise',
      'denied', 'snooze', 'help', 'source', 'stock', 'schedule', 'mic', 'fallback', 'purpose', 'readOnly',
    ]) {
      const message = reply(intent, language, SAMPLE[0])
      assert.ok(message.trim(), intent)
      assert.doesNotMatch(message, /undefined|\{\w+\}/u, intent)
      if (['reminder', 'timing', 'taken', 'purpose'].includes(intent)) assert.ok(message.includes(SAMPLE[0].generic), intent)
    }
    assert.deepEqual(Object.keys(UI[language]), Object.keys(UI.en))
    const placeholders = value => Array.from(value.matchAll(/\{\w+\}/gu), match => match[0]).sort()
    for (const [key, english] of Object.entries(UI.en)) {
      assert.ok(UI[language][key].trim(), key)
      assert.deepEqual(placeholders(UI[language][key]), placeholders(english), key)
    }
  })
}

test('generic medicine aliases resolve to the saved prescription without affecting dose state', () => {
  for (const [phrase, intent, medId] of [
    ['what is metformin for', 'purpose', 'sugar'],
    ['metformin ki goli kis liye hai', 'purpose', 'sugar'],
    ['मेटफॉर्मिन किसलिए है', 'purpose', 'sugar'],
    ['amlodipine kitni bachi hai', 'stock', 'bp'],
    ['एम्लोडिपिन कितनी बची है', 'stock', 'bp'],
    ['एटोरवास्टेटिन किसलिए है', 'purpose', 'night'],
    ['What is atorvastatin for?', 'purpose', 'night'],
  ]) {
    const result = route(phrase, { ...active, readOnly: true })
    assert.deepEqual([result.intent, result.medId], [intent, medId], phrase)
  }
  assert.equal(route('What is aspirin for?', active).intent, 'clarify')
  assert.equal(route('Morning BP tablet before food?', active).intent, 'clarify')
  assert.equal(route('Haan, le li', { ...active, source: 'mic', confidence: NaN }).intent, 'noise')
  const state = freshState()
  assert.equal(applyAction(state, 'purpose', 'sugar').state, state)
  assert.match(reply('purpose', 'en', state.meds[0]), /Metformin 500 mg.*blood sugar.*doctor or pharmacist/u)
  assert.match(reply('purpose', 'en', { ...state.meds[0], purpose: 'saved test purpose' }), /saved test purpose/u)
  assert.match(reply('purpose', 'en', null, state.meds), /Metformin.*Amlodipine.*Atorvastatin/u)
})

test('language metadata, script hints, and UI fallback support integration', () => {
  assert.deepEqual(Object.keys(UI), Object.keys(LANGUAGES))
  for (const [language, hint] of Object.entries({
    hi: 'Devanagari', mr: 'Devanagari', bn: 'Bengali', as: 'Assamese', ta: 'Tamil', te: 'Telugu',
    kn: 'Kannada', ml: 'Malayalam', gu: 'Gujarati', pa: 'Gurmukhi', or: 'Odia', ur: 'Urdu',
  })) {
    assert.ok(route(phraseSets[language][1], active).mix.includes(hint), language)
  }
  assert.equal(LANGUAGES.ur.dir, 'rtl')
  assert.equal(LANGUAGES.or.sarvam, 'od-IN')
  assert.equal(LANGUAGES.as.sarvam, null)
  assert.equal(t('xx', 'tour.done'), 'Start using')
  assert.equal(t('xx', 'unknown.key'), 'unknown.key')
  assert.equal(t('xx', 'tally.count', { taken: 0, total: 3 }), '0 of 3 reported taken')
  assert.equal(t('ur', 'hero.greeting', { name: 'Asha' }), 'آداب، Asha')
})

test('prescription, speech, and caregiver labels render in all 14 languages', () => {
  const english = {
    'purpose.sugar': 'blood sugar',
    'purpose.bp': 'blood pressure',
    'purpose.night': 'cholesterol',
    'soundbox.hint': 'Listen, then speak.',
    'hero.demo': 'Demo household',
    'ask.disclaimer': 'Saathi does not give medical advice. For health questions, it points you to your doctor.',
    'settings.voice.label': 'Voice: {name}',
    'settings.provider.browser': 'Speech uses your browser’s built-in voices. Add a free Sarvam AI key for natural Indian voices.',
    'settings.provider.cloud': 'Speech uses natural Indian voices with automatic language detection.',
    'family.members': 'Who gets updates',
    'family.member.daughter': 'Riya (daughter)',
    'family.member.daughter.role': 'Gets dose updates on WhatsApp (preview)',
    'family.member.chemist': 'Sharma Medical (chemist)',
    'family.member.chemist.role': 'Gets refill requests (preview)',
    'feed.source.mic': 'by voice',
    'feed.source.cloud': 'by voice',
    'feed.source.sample': 'sample phrase',
    'feed.source.text': 'typed reply',
    'feed.source.button': 'confirm button',
  }
  for (const [key, value] of Object.entries(english)) assert.equal(UI.en[key], value, key)

  for (const language of Object.keys(LANGUAGES)) {
    for (const id of ['sugar', 'bp', 'night']) {
      const purpose = t(language, `purpose.${id}`)
      assert.ok(t(language, 'meds.for', { purpose }).includes(purpose), `${language}: ${id}`)
    }
    const voice = t(language, 'settings.voice.label', { name: 'Test voice' })
    assert.ok(voice.includes('Test voice'), language)
    assert.doesNotMatch(voice, /\{name\}/u, language)
    assert.equal(t(language, 'feed.source.mic'), t(language, 'feed.source.cloud'), language)
  }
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
  state.prefs = { language: 'mr', audio: false, text: true, slow: true }
  assert.deepEqual(loadState({ getItem: () => JSON.stringify(state) }), state)
  assert.deepEqual(loadState({ getItem: () => '{' }), freshState())
  assert.deepEqual(loadState({ getItem() { throw new Error('Storage forbidden') } }), freshState())
})

const contactExamples = {
  en: ['call my daughter', 'call the doctor', 'message the chemist', 'order my medicine'],
  mix: ['beti ko phone karo', 'doctor ko phone lagao', 'dukaan wale ko bolo', 'online mangwa do'],
  hi: ['बेटी को फ़ोन करो', 'डॉक्टर को फोन करो', 'दवा की दुकान को संदेश भेजो', 'दवा ऑर्डर करो'],
  mr: ['मुलीला फोन करा', 'डॉक्टरांना फोन करा', 'औषधांच्या दुकानाला मेसेज करा', 'औषध ऑनलाइन मागवा'],
  bn: ['মেয়েকে ফোন করো', 'ডাক্তারকে ফোন করো', 'ওষুধের দোকানকে মেসেজ করো', 'ওষুধ অনলাইনে অর্ডার করো'],
  ta: ['மகளை அழையுங்கள்', 'மருத்துவரை அழையுங்கள்', 'மருந்தகத்துக்குச் செய்தி அனுப்புங்கள்', 'மருந்தை ஆர்டர் செய்'],
  te: ['కూతురికి ఫోన్ చేయండి', 'డాక్టరుకు ఫోన్ చేయండి', 'మందుల దుకాణానికి మెసేజ్ పంపండి', 'మందు ఆర్డర్ చేయండి'],
  kn: ['ಮಗಳಿಗೆ ಕರೆ ಮಾಡಿ', 'ವೈದ್ಯರಿಗೆ ಕರೆ ಮಾಡಿ', 'ಔಷಧ ಅಂಗಡಿಗೆ ಸಂದೇಶ ಕಳಿಸಿ', 'ಔಷಧ ಆರ್ಡರ್ ಮಾಡಿ'],
  ml: ['മകളെ വിളിക്കൂ', 'ഡോക്ടറെ വിളിക്കൂ', 'മരുന്നുകടയിലേക്ക് സന്ദേശം അയയ്ക്കൂ', 'മരുന്ന് ഓർഡർ ചെയ്യൂ'],
  gu: ['દીકરીને ફોન કરો', 'ડૉક્ટરને ફોન કરો', 'દવાની દુકાનને મેસેજ કરો', 'દવા ઓર્ડર કરો'],
  pa: ['ਧੀ ਨੂੰ ਫ਼ੋਨ ਕਰੋ', 'ਡਾਕਟਰ ਨੂੰ ਫ਼ੋਨ ਕਰੋ', 'ਦਵਾਈ ਦੀ ਦੁਕਾਨ ਨੂੰ ਸੁਨੇਹਾ ਭੇਜੋ', 'ਦਵਾਈ ਆਰਡਰ ਕਰੋ'],
  or: ['ଝିଅକୁ ଫୋନ କରନ୍ତୁ', 'ଡାକ୍ତରଙ୍କୁ ଫୋନ କରନ୍ତୁ', 'ଔଷଧ ଦୋକାନକୁ ବାର୍ତ୍ତା ପଠାନ୍ତୁ', 'ଔଷଧ ଅର୍ଡର କରନ୍ତୁ'],
  ur: ['بیٹی کو فون کرو', 'ڈاکٹر کو فون کرو', 'دوا کی دکان کو پیغام بھیجو', 'دوا آرڈر کرو'],
  as: ['জীয়ৰীক ফোন কৰক', 'চিকিৎসকক ফোন কৰক', 'ঔষধৰ দোকানলৈ বাৰ্তা পঠাওক', 'ঔষধ অৰ্ডাৰ দিয়ক'],
}

test('contact and order intents in all 14 languages only offer links', () => {
  assert.deepEqual(Object.keys(contactExamples), Object.keys(LANGUAGES))
  for (const [language, [family, doctor, chemist, order]] of Object.entries(contactExamples)) {
    for (const readOnly of [true, false]) {
      for (const [phrase, expected] of [[family, 'family'], [doctor, 'doctor'], [chemist, 'chemist']]) {
        const result = route(phrase, { ...active, readOnly })
        assert.deepEqual([result.intent, result.target, result.medId], ['call', expected, null], `${language}: ${phrase}`)
      }
      const result = route(order, { ...active, readOnly })
      assert.deepEqual([result.intent, result.target, result.medId], ['order', null, 'sugar'], language)
    }
    assert.equal(route(order).intent, 'clarify', language)
  }
  assert.equal(route('I feel dizzy, call the doctor', active).intent, 'clinical')
  assert.equal(route('call Riya', active).target, 'family')
  assert.equal(route('Riya ko call karo', active).target, 'family')
  assert.equal(route('chemist ko message karo', active).target, 'chemist')
  assert.equal(route('call my daughter and the doctor', active).intent, 'clarify')
  assert.notEqual(route('Don’t call Riya', active).intent, 'call')
  assert.equal(route('1mg se mangao', active).intent, 'order')
  assert.equal(route('Order amlodipine', active).medId, 'bp')
  assert.equal(route('Order metformin and amlodipine', active).intent, 'clarify')
  const state = freshState()
  assert.equal(applyAction(state, 'order', 'sugar').state, state)
  assert.equal(applyAction(state, 'call', 'sugar').state, state)
})

test('Indian mobile normalisation and saved contacts preserve the version 1 state', () => {
  for (const input of ['+91 98765-43210', '91 9876543210', '09876543210', '9876543210']) {
    assert.equal(normalizeIndianMobile(input), '9876543210', input)
  }
  for (const invalid of ['12345', '5876543210', '+1 415 555 0100', '', null]) {
    assert.equal(normalizeIndianMobile(invalid), null, String(invalid))
  }
  const load = value => loadState({ getItem: () => JSON.stringify({ version: 1, ...value }) })
  assert.deepEqual(load({}), freshState())
  const state = load({
    patient: '  Asha Sharma  ',
    contacts: {
      family: { name: '  Riya Rao  ', phone: '+91 98765-43210' },
      doctor: { name: 'D'.repeat(41), phone: '9876543210' },
      chemist: { name: 'Neighbourhood Medical', phone: '0000' },
    },
  })
  assert.equal(state.version, 1)
  assert.equal(state.patient, 'Asha Sharma')
  assert.deepEqual(state.contacts.family, { name: 'Riya Rao', relation: 'daughter', phone: '9876543210' })
  assert.deepEqual(state.contacts.doctor, freshState().contacts.doctor)
  assert.deepEqual(state.contacts.chemist, freshState().contacts.chemist)
  assert.deepEqual(load({ contacts: { chemist: { name: '  Local Medical ', phone: ' ' } } }).contacts.chemist,
    { name: 'Local Medical', phone: '' })
})

test('contact replies, WhatsApp drafts, and UI keys are complete in all 14 languages', () => {
  const keys = [
    'connect.title', 'connect.subtitle', 'connect.call', 'connect.whatsapp', 'connect.order', 'connect.order.hint',
    'connect.doctor', 'connect.esanjeevani', 'connect.emergency', 'connect.ambulance', 'connect.addnumber', 'connect.close',
    'contacts.title', 'contacts.subtitle', 'contacts.family', 'contacts.doctor', 'contacts.chemist', 'contacts.name',
    'contacts.phone', 'contacts.save', 'contacts.invalid', 'quick.callFamily', 'quick.callDoctor', 'quick.whatsappChemist',
    'quick.order',
  ]
  const vars = { name: 'Riya', chemist: 'Sharma Medical', patient: 'Asha', medicine: 'Metformin 500 mg', count: 10, doctor: 'Dr. Mehta', time: '9:00 AM' }
  for (const language of Object.keys(LANGUAGES)) {
    for (const key of keys) assert.ok(UI[language][key]?.trim(), `${language}: ${key}`)
    for (const intent of ['call', 'whatsapp', 'noNumber', 'order', 'emergency']) {
      const text = reply(intent, language, SAMPLE[0], SAMPLE, vars)
      assert.ok(text.trim(), `${language}: ${intent}`)
      assert.doesNotMatch(text, /\{\w+\}|undefined/u)
      if (intent === 'order') assert.ok(text.includes(vars.medicine))
      else if (intent === 'emergency') assert.match(text, /112.*108/u)
      else assert.ok(text.includes(vars.name))
    }
    for (const [kind, fields] of [
      ['refill', ['chemist', 'medicine', 'count', 'doctor', 'patient']],
      ['family', ['name', 'patient']],
      ['dose', ['patient', 'medicine', 'time']],
    ]) {
      const text = whatsappText(kind, language, vars)
      assert.doesNotMatch(text, /\{\w+\}|undefined/u)
      for (const field of fields) assert.ok(text.includes(String(vars[field])), `${language}: ${kind} missing ${field}`)
    }
  }
  assert.equal(whatsappText('refill', 'en', vars), 'Namaste Sharma Medical, please send Metformin 500 mg, 10 tablets. Prescription by Dr. Mehta. — Asha')
  assert.equal(whatsappText('refill', 'en', { ...vars, count: undefined }), 'Namaste Sharma Medical, please send Metformin 500 mg. Prescription by Dr. Mehta. — Asha')
})

test('BP written in Indian scripts selects the BP tablet, not the active dose', () => {
  for (const phrase of ['பிபி மாத்திரை எத்தனை இருக்கு', 'బీపీ మాత్ర ఎన్ని ఉన్నాయి', 'বিপি ওষুধ কটা বাকি']) {
    const result = route(phrase, { activeId: 'sugar' })
    assert.notEqual(result.medId, 'sugar', phrase)
  }
})
