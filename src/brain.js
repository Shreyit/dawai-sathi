export const LANGUAGES = {
  hi: ['हिन्दी', 'hi-IN'],
  mr: ['मराठी', 'mr-IN'],
  mix: ['Hinglish', 'hi-IN'],
  en: ['English', 'en-IN'],
}

export const SAMPLE = [
  { id: 'sugar', name: 'Sugar tablet', local: 'शुगर की दवा', clock: '09:00', time: '9:00 AM', slot: 'Morning', meal: 0, stock: 14, pack: 'Blue strip', color: 'blue' },
  { id: 'bp', name: 'Blood pressure tablet', local: 'बीपी की दवा', clock: '13:00', time: '1:00 PM', slot: 'Afternoon', meal: 1, stock: 8, pack: 'Pink strip', color: 'pink' },
  { id: 'night', name: 'Cholesterol tablet', local: 'कोलेस्ट्रॉल की दवा', clock: '21:00', time: '9:00 PM', slot: 'Night', meal: 2, stock: 5, pack: 'Silver strip', color: 'mint' },
]

const meals = {
  en: ['after breakfast', 'before lunch', 'after dinner'],
  hi: ['नाश्ते के बाद', 'दोपहर के खाने से पहले', 'रात के खाने के बाद'],
  mr: ['नाश्त्यानंतर', 'दुपारच्या जेवणाआधी', 'रात्रीच्या जेवणानंतर'],
  mix: ['breakfast ke baad', 'lunch se pehle', 'dinner ke baad'],
}

const medicineNames = {
  hi: SAMPLE.map(med => med.local),
  en: SAMPLE.map(med => med.name),
  mr: ['मधुमेहाची गोळी', 'बीपीची गोळी', 'कोलेस्ट्रॉलची गोळी'],
  mix: ['sugar ki goli', 'BP ki goli', 'cholesterol ki goli'],
}

const packNames = {
  en: SAMPLE.map(med => med.pack),
  hi: ['नीली पट्टी', 'गुलाबी पट्टी', 'चाँदी के रंग की पट्टी'],
  mr: ['निळी पट्टी', 'गुलाबी पट्टी', 'चंदेरी पट्टी'],
  mix: ['neeli strip', 'gulabi strip', 'silver strip'],
}

const replies = {
  en: {
    reminder: (name, meal) => `Namaste. Your schedule lists the ${name} ${meal}.`,
    timing: (name, meal) => `Your schedule lists the ${name} ${meal}.`,
    strip: (name, pack) => `The schedule lists the ${name}. Its saved packaging detail is ${pack}. Check the printed medicine name.`,
    taken: name => `I’ve noted that you took your ${name}.`,
    already: name => `You’ve already reported taking the ${name} for this dose.`,
    skipped: name => `I’ve noted that you skipped the ${name} for this dose.`,
    refill: name => `There’s a refill request for the ${name} in the demo queue.`,
    clinical: 'Please ask your doctor or pharmacist about missed doses, symptoms, or changing how you take your medicine.',
    clarify: 'Which scheduled medicine do you mean? You can choose a dose from the schedule.',
    noise: 'I couldn’t clearly hear that. Please try again, use a sample phrase, or type your reply.',
    denied: 'Your dose is still marked as pending.',
    snooze: 'I’ll repeat the reminder in five minutes while this page stays open.',
    help: 'I can check your saved schedule, meal timing, strip details, or stock. You can also report a dose or ask for a refill.',
    source: 'This demo uses your saved sample schedule. Caregiver updates and pharmacy requests appear as previews here.',
    stock: (name, count) => `The saved stock count for the ${name} is ${count} tablets.`,
    schedule: items => `Your saved schedule lists ${items.join(', ')}.`,
    mic: 'Microphone access is unavailable. Try a sample phrase or type your reply.',
    fallback: name => `This is the confirmation for your ${name}. Press Confirm taken only if you already took it.`,
  },
  hi: {
    reminder: (name, meal) => `नमस्ते। आपके समय-सारणी में ${name} ${meal} है।`,
    timing: (name, meal) => `आपके समय-सारणी में ${name} ${meal} है।`,
    strip: (name, pack) => `समय-सारणी में ${name} है। दर्ज पहचान ${pack} है। दवा का छपा नाम देख लें।`,
    taken: name => `मैंने दर्ज कर लिया कि आपने ${name} ले ली।`,
    already: name => `आप पहले ही बता चुके हैं कि आपने ${name} ले ली।`,
    skipped: name => `मैंने दर्ज कर लिया कि आपने ${name} नहीं ली।`,
    refill: name => `${name} के लिए रीफिल अनुरोध डेमो सूची में है।`,
    clinical: 'छूटी हुई खुराक, लक्षण या दवा में बदलाव के बारे में अपने डॉक्टर या फार्मासिस्ट से पूछें।',
    clarify: 'आप किस दवा की बात कर रहे हैं? सूची से दवा चुन सकते हैं।',
    noise: 'मुझे साफ़ सुनाई नहीं दिया। फिर से बोलें या अपना जवाब लिखें।',
    denied: 'यह खुराक अभी बाकी के रूप में दर्ज है।',
    snooze: 'यह पेज खुला रहा तो मैं पाँच मिनट में फिर याद दिलाऊँगा।',
    help: 'आप दवा का समय, खाने से उसका संबंध, पट्टी की पहचान या बची गोलियाँ पूछ सकते हैं।',
    source: 'यह डेमो दर्ज समय-सारणी का उपयोग करता है। संदेश और रीफिल यहाँ पूर्वावलोकन हैं।',
    stock: (name, count) => `${name} के लिए ${count} गोलियाँ दर्ज हैं।`,
    schedule: items => `दर्ज दवा का समय है ${items.join(', ')}।`,
    mic: 'माइक्रोफ़ोन उपलब्ध नहीं है। उदाहरण चुनें या अपना जवाब लिखें।',
    fallback: name => `यह ${name} की पुष्टि है। अगर आपने ले ली है, तभी पुष्टि बटन दबाएँ।`,
  },
  mr: {
    reminder: (name, meal) => `नमस्कार. वेळापत्रकात ${name} ${meal} आहे.`,
    timing: (name, meal) => `वेळापत्रकात ${name} ${meal} आहे.`,
    strip: (name, pack) => `वेळापत्रकात ${name} आहे. नोंदवलेली ओळख ${pack} आहे. छापलेले औषधाचे नाव तपासा.`,
    taken: name => `तुम्ही ${name} घेतल्याची नोंद केली आहे.`,
    already: name => `तुम्ही ${name} घेतल्याची नोंद आधीच आहे.`,
    skipped: name => `तुम्ही ${name} घेतली नसल्याची नोंद केली आहे.`,
    refill: name => `${name} साठीचा रिफिल डेमो यादीत आहे.`,
    clinical: 'चुकलेली मात्रा, लक्षणे किंवा औषधातील बदल याबद्दल डॉक्टर किंवा फार्मासिस्टना विचारा.',
    clarify: 'कोणते औषध? वेळापत्रकातून एक औषध निवडा.',
    noise: 'मला नीट ऐकू आले नाही. पुन्हा बोला किंवा उत्तर लिहा.',
    denied: 'ही मात्रा अजून बाकी म्हणून नोंदलेली आहे.',
    snooze: 'हे पान उघडे असल्यास पाच मिनिटांत पुन्हा आठवण देईन.',
    help: 'तुम्ही वेळ, जेवणाशी संबंधित सूचना, पट्टी किंवा उरलेल्या गोळ्यांबद्दल विचारू शकता.',
    source: 'हा डेमो जतन केलेले वेळापत्रक वापरतो. संदेश आणि रिफिल येथे पूर्वावलोकन आहेत.',
    stock: (name, count) => `${name} साठी ${count} गोळ्या शिल्लक आहेत.`,
    schedule: items => `जतन केलेले वेळापत्रक: ${items.join(', ')}.`,
    mic: 'मायक्रोफोन उपलब्ध नाही. उदाहरण निवडा किंवा उत्तर लिहा.',
    fallback: name => `ही ${name} ची पुष्टी आहे. घेतली असेल तरच पुष्टी बटण दाबा.`,
  },
  mix: {
    reminder: (name, meal) => `Namaste! Schedule mein ${name} ${meal} hai.`,
    timing: (name, meal) => `Schedule mein ${name} ${meal} hai.`,
    strip: (name, pack) => `Schedule mein ${name} hai. Saved detail ${pack} hai. Dawa ka printed naam check karein.`,
    taken: name => `Maine note kar liya hai ki aapne ${name} le li.`,
    already: name => `${name} lene ki entry pehle se hai.`,
    skipped: name => `Maine note kar liya hai ki aapne ${name} nahi li.`,
    refill: name => `${name} ka refill request demo queue mein hai.`,
    clinical: 'Missed dose, symptoms ya dawa mein badlav ke liye apne doctor ya pharmacist se poochhiye.',
    clarify: 'Kaunsi dawai? Schedule se ek dose chun sakte hain.',
    noise: 'Mujhe saaf sunai nahi diya. Phir se boliye, example chuniye, ya type kijiye.',
    denied: 'Yeh dose abhi pending hai.',
    snooze: 'Page khula raha toh paanch minute mein phir yaad dilaoonga.',
    help: 'Aap schedule, khane ka time, strip, ya kitni goli bachi hai pooch sakte hain.',
    source: 'Yeh demo saved schedule par chalta hai. Messages aur refills yahan preview hain.',
    stock: (name, count) => `${name} ki ${count} tablets bachi hain.`,
    schedule: items => `Saved schedule mein ${items.join(', ')} hai.`,
    mic: 'Microphone available nahi hai. Example chuniye ya apna jawab type kijiye.',
    fallback: name => `Yeh ${name} ka confirmation hai. Agar le li hai, tabhi confirm button dabaiye.`,
  },
}

const intentPatterns = {
  clinical: /miss(?:ed|ing)?|forgot|forget|bhool|bhul|chuk|visar|dizz|symptom|vomit|faint|pain|headache|nausea|sick|fever|tired|rash|bleed|safe|side effect|double|dosage|change|stop|should (?:i|we)|can (?:i|we)|le (?:sakta|sakti|lu|loon)|leni chahiye|skip kar|chakkar|bukhar|dard|ul[tṭ]i|भूल|छूट|चुक|विसर|चक्कर|गरगर|दुख|दर्द|उलट|दुगुनी|लक्षण|घ्यावी का|लेनी चाहिए|बंद कर/u,
  taken: /^(?:(?:haan|han|yes|ho|ji) )?(?:(?:maine |i )?(?:le li|kha li|le liya|kha liya|liya|took it|took my (?:sugar|bp|blood pressure|cholesterol) tablet|have taken it|taken|ghetli)|(?:हाँ |हां |जी )?(?:मैंने )?(?:दवा )?(?:ले ली|खा ली|ले लिया)|(?:हो )?(?:मी )?(?:गोळी )?घेतली)$/u,
  skipped: /^(?:i skipped (?:this dose|it)|maine (?:yeh |ye )?dose skip ki|मैंने यह खुराक छोड़ दी|मी ही मात्रा घेतली नाही)$/u,
  denied: /(?:\b(?:nahi|nahin|not|never|never took|didn t|nope)\b|नहीं|नही|नाही)/u,
  timing: /(?:\b(?:before|after|meal|food|pehle|pahle|pahile|nashta|nasta|breakfast|lunch|dinner|khane|khana|jevan|nantar)\b|खाने|खाना|नाश्त|पहले|आधी|नंतर|जेवण)/u,
  refill: /(?:\b(?:refill|running out|khatam|khatm|manga do|order more|samapt)\b|खत्म|ख़त्म|संपत|रिफिल)/u,
  stock: /(?:\b(?:stock|left|remaining|bachi|bache|kitni|kiti)\b|बची|बचे|शिल्लक|किती|कितनी)/u,
  strip: /(?:\b(?:strip|patti|packaging|colour|color|kaunsi|konsi|kuthli|which pill|which tablet)\b|पट्टी|कौनसी|कौन सी|कुठली)/u,
  snooze: /(?:\b(?:snooze|remind me later|(?:5|paanch|panch|five) minute[s]? (?:baad|later|mein)|thodi der baad)\b|पाँच मिनट बाद|पांच मिनट बाद|पाच मिनिटांनंतर)/u,
  schedule: /(?:\b(?:schedule|routine|today|aaj|time|when|kab|kevha)\b|आज|समय|वेळ|कब|कधी)/u,
  source: /\b(?:send|whatsapp|source|saved|data|privacy|family|chemist|pharmacy|demo)\b|संदेश|व्हाट्सऐप/u,
}

const aliases = {
  sugar: /\b(?:sugar|shugar|diabetes|madhumeh|safed goli)\b|शुगर|मधुमेह|चीनी की/u,
  bp: /\b(?:bp|b p|pressure|hypertension|raktachap|gulabi goli)\b|बीपी|ब्लड प्रेशर|रक्तदाब/u,
  night: /\b(?:cholesterol|night tablet|raat ki)\b|कोलेस्ट्रॉल|रात की/u,
}

export const phraseSets = {
  en: ['Before or after food?', 'Yes, I took it', 'I need a refill'],
  hi: ['खाने से पहले या बाद में?', 'हाँ, ले ली', 'शुगर की दवा खत्म हो रही है'],
  mr: ['जेवणाआधी की नंतर?', 'हो, घेतली', 'मधुमेहाची गोळी संपत आली आहे'],
  mix: ['Khane se pehle ya baad mein?', 'Haan, le li', 'Sugar ki dawai khatam ho rahi hai'],
}

export function normalize(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
}

export function route(text, { noisy = false, source = 'text', confidence, activeId, readOnly = false } = {}) {
  const normalized = normalize(text)
  const result = { normalized, source, confidence, mix: inferLanguage(normalized), intent: 'help', medId: null }
  if ((noisy && !readOnly) || normalized.length < 2 || (source === 'mic' && (confidence == null || confidence < 0.65))) {
    return { ...result, intent: 'noise' }
  }
  const named = Object.keys(aliases).filter(id => aliases[id].test(normalized))
  const intent = Object.keys(intentPatterns).find(key => intentPatterns[key].test(normalized)) ?? 'help'
  const explicit = named.length ? named : SAMPLE.filter(med => normalized.includes(med.slot.toLowerCase())).map(med => med.id)
  const medId = explicit[0] ?? activeId ?? null
  const requiresMed = ['timing', 'strip', 'taken', 'skipped', 'refill', 'stock', 'snooze'].includes(intent)
  const doseWrite = ['taken', 'skipped'].includes(intent)
  if (requiresMed && (explicit.length > 1 || !medId || (doseWrite && medId !== activeId))) {
    return { ...result, intent: 'clarify' }
  }
  if (readOnly && ['taken', 'skipped', 'refill', 'snooze'].includes(intent)) {
    return { ...result, intent: 'readOnly' }
  }
  return { ...result, intent, medId }
}

function inferLanguage(text) {
  const latin = /[a-z]/u.test(text)
  if (/\p{Script=Devanagari}/u.test(text)) return latin ? 'Devanagari + Latin' : 'Devanagari'
  if (/\b(?:ghetli|nantar|kuthli|jevan|kiti)\b/u.test(text)) return 'Romanized Marathi'
  if (/\b(?:haan|khatam|khane|goli|dawai|pehle|baad|liya)\b/u.test(text)) return 'Romanized Hindi / Hinglish'
  return latin ? 'Latin script' : 'Unresolved'
}

export function reply(intent, language, med, schedule = SAMPLE) {
  const catalog = replies[language] ?? replies.en
  const index = SAMPLE.findIndex(item => item.id === med?.id)
  const name = medicineNames[language]?.[index]
  switch (intent) {
    case 'reminder':
    case 'timing': return catalog[intent](name, meals[language][med.meal])
    case 'strip': return catalog.strip(name, packNames[language][index])
    case 'stock': return catalog.stock(name, med.stock)
    case 'taken':
    case 'already':
    case 'skipped':
    case 'refill':
    case 'fallback': return catalog[intent](name)
    case 'schedule': return catalog.schedule(schedule.map((item, i) => `${medicineNames[language][i]} (${item.time})`))
    default: return catalog[intent] ?? catalog.help
  }
}

export function dayKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

export function freshState() {
  return { version: 1, meds: SAMPLE.map(med => ({ ...med })), doses: {}, events: [], tickets: [], prefs: { language: 'mix', audio: true, text: false } }
}

export function loadState(storage) {
  try {
    const saved = JSON.parse(storage.getItem('dawai-saathi.v1'))
    if (saved?.version !== 1) return freshState()
    const initial = freshState()
    return {
      ...initial,
      meds: initial.meds.map(med => {
        const stock = saved.meds?.find?.(item => item.id === med.id)?.stock
        return Number.isInteger(stock) && stock >= 0 && stock <= 999 ? { ...med, stock } : med
      }),
      prefs: {
        language: Object.hasOwn(LANGUAGES, saved.prefs?.language) ? saved.prefs.language : initial.prefs.language,
        audio: typeof saved.prefs?.audio === 'boolean' ? saved.prefs.audio : initial.prefs.audio,
        text: saved.prefs?.text === true,
      },
      doses: saved.doses && typeof saved.doses === 'object' ? saved.doses : {},
      events: Array.isArray(saved.events) ? saved.events.filter(item => item && ['taken', 'skipped'].includes(item.kind) && SAMPLE.some(med => med.id === item.medId) && Number.isFinite(item.at)).slice(0, 100) : [],
      tickets: Array.isArray(saved.tickets) ? saved.tickets.filter(item => item && SAMPLE.some(med => med.id === item.medId) && Number.isFinite(item.at) && ['open', 'dispatched'].includes(item.status)) : [],
    }
  } catch {
    return freshState()
  }
}

export function doseId(medId, date) {
  return `${dayKey(date)}:${medId}`
}

export function applyAction(state, action, medId, date = new Date(), source = 'text') {
  const med = state.meds.find(item => item.id === medId)
  if (!med) return { state, outcome: 'clarify' }
  const at = date.getTime()
  if (action === 'refill') {
    if (state.tickets.some(ticket => ticket.medId === medId && ticket.status === 'open')) return { state, outcome: 'refill' }
    const ticket = { id: `${medId}:${at}`, medId, at, stock: med.stock, status: 'open' }
    return { state: { ...state, tickets: [ticket, ...state.tickets].slice(0, 50) }, outcome: 'refill' }
  }
  if (!['taken', 'skipped'].includes(action)) return { state, outcome: 'clarify' }
  const key = doseId(medId, date)
  if (state.doses[key]) return { state, outcome: state.doses[key] === 'taken' ? 'already' : 'skipped' }
  const stock = action === 'taken' ? Math.max(0, med.stock - 1) : med.stock
  const next = {
    ...state,
    meds: state.meds.map(item => item.id === medId ? { ...item, stock } : item),
    doses: { ...state.doses, [key]: action },
    events: [{ id: key, kind: action, medId, at, stock, source }, ...state.events].slice(0, 100),
  }
  return { state: action === 'taken' && stock <= 3 ? applyAction(next, 'refill', medId, date).state : next, outcome: action }
}
