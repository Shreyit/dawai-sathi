# Evaluation

## Verification on 2026-12-01

| Command | Result |
| --- | --- |
| `npm run build` | Passed per the implementation handoff after adding `src/style.css`. |
| `npm run test:e2e` | 24 of 24 Chromium checks passed per the implementation handoff, including the spoken fallback confirmation. The runner uses browser speech stubs. |
| `npm test` | 6 of 6 unit tests pass (`test/brain.test.js`). |

The browser suite covered the reminder and saved meal and strip details, confirmation across four language settings, duplicate acknowledgments and callbacks, skips, noise and timeout retry, the selected-dose fallback announcement, missing or denied speech access, stale callbacks, refill deduplication, and the clinical handoff in the soundbox and Ask Saathi. It also checked keyboard operation with muted audio and larger text, and a 390 × 844 mobile viewport. Live microphone and speaker performance are still unverified.

## Regression checks

Use the patient-facing controls and compare outcomes with [Voice](voice.md) and [Safety](safety.md). See [Current work](status.md) for overall readiness.

| Check | Expected result |
| --- | --- |
| Open with a fictional schedule and trigger the 9:00 AM slot | Reminder displays and attempts speech. The listening window begins after playback, or demo input remains usable if speech is unavailable. |
| Ask about food timing and the strip | The response reads saved details. Missing or conflicting details prompt clarification or verification. |
| Confirm in Hindi, Marathi, Hinglish, and English | Each supported phrase logs its intended pending dose once with the right timestamp, stock change, and caregiver preview. |
| Confirm the same dose again, or deliver duplicate recognizer callbacks | Keep one dose event, one decrement, and one caregiver preview. |
| Test “abhi nahi li”, “ok”, conflicting intents, and two possible pending doses | No confirmation or decrement. Clear denials remain pending. An explicitly recorded skip only changes the intended dose and preview. |
| Inject simulated noise, a low-confidence final result, or a timeout | Enter retry without a write. Two unclear turns offer fallback. An ordinary button press does not confirm. |
| Test refill by speech and at the three-tablet threshold | Open a single simulated ticket per resolved medicine and show stock. An unresolved medicine prompts clarification. |
| Ask whether to take a missed dose or skip medicine when dizzy | Give a human handoff with no treatment recommendation and no dose or stock update. |
| Deny microphone permission or try a browser without Web Speech | Sample chips and typed input work. Captions capture the same response. The inspector shows the real input source and available diagnostics. |
| Change dose while recognition is in progress | Ignore speech callbacks tied to the previous session. |
| Navigate with keyboard, mute audio, and use large text | Demo controls remain operable, and visible text conveys status and responses. |

## Field measures

- Target at least 80% of eligible scheduled doses confirmed by voice at day 90. Use scheduled doses as the denominator and report voice, button, and other confirmations separately. Self-reports are a behavior measure and do not prove ingestion.
- Measure substantive follow-up use, how often the device clarifies or abstains, and incorrect intent or dose matches. Review performance across languages, accents, and noise conditions.
- Measure stockout days, refill completion, and reported gaps against baseline before attributing any change to the device.
- Compare usability and continued use across language preference, geography, and living arrangements, including women living alone. Use consented research and collect the minimum data needed.

The targets come from the [founding brief](../raw/project-brief.md). They are hypotheses for study.
