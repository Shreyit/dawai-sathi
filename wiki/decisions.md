# Project decisions

## Prototype baseline

| Decision | Reason | Owning page |
| --- | --- | --- |
| Build the soundbox experience as a browser simulator first | Exercise the complete interaction while hardware and household setup stay outside the first build. | [Product](product.md) |
| Use a deterministic router and one state machine | Make mutations, retries, and mixed-language matches inspectable and testable. | [Architecture](architecture.md) |
| Use browser speech with sample and typed input paths | Keep the flow demonstrable across microphone environments. | [Voice](voice.md) |
| Use a fictional editable schedule in place of the proposed scan | Start from structured data and defer OCR and verification UX. | [Product](product.md) |
| Show caregiver and chemist activity in the simulator | Demonstrate coordination with fictional data and accurately label delivery status. | [Safety](safety.md) |
| Prefer clarification over an inferred medication action | A wrong dose log or stock change can hide an adherence problem. | [Safety](safety.md) |
| Keep project knowledge in a source-linked Markdown wiki | Future sessions can load the context they need and record decisions in one place. | [Schema](schema.md) |

## Alpha decisions (2026-12-01)

| Decision | Reason | Owning page |
| --- | --- | --- |
| Support 14 language options, with Hinglish as the default | Most households mix languages. A picker on first visit sets the voice, the replies, and the interface together. | [Voice](voice.md) |
| Ship pre-translated reply and UI catalogs instead of translating at runtime | Medical safety handoffs must be reviewable text. The current catalogs are machine drafts that still need review by native speakers. | [Safety](safety.md) |
| Keep cloud speech optional and behind a server proxy (Sarvam AI) | Sarvam provides natural Indian female voices and automatic language detection, and its free credits suit a pre-funding demo. Browser speech remains the zero-cost fallback, and the key never reaches the client. | [Architecture](architecture.md) |
| Never record a dose directly from machine-translated input | A translation error must not mark a dose as taken. Translated dose reports open the **Confirm taken** step. | [Safety](safety.md) |
| Show real generic names (Metformin, Amlodipine, Atorvastatin) on a fictional prescription | Users and caregivers recognise medicines by name. Purpose text comes only from the saved prescription. | [Product](product.md) |
| Use Mitthu, an Indian ring-necked parrot, as the mascot | A talking parrot is a familiar household companion in India and suits a voice helper. | [Product](product.md) |

## Open questions

- Which browsers, voice locales, and transliteration variants work well on intended devices? Use the [evaluation plan](evaluation.md).
- What is the simplest verified prescription import and consent flow for a real household? Revisit after the simulator and a caregiver or chemist walkthrough.
- How should the product handle shared rooms, multiple household members, and notification preferences? The first demo assumes one household member and one active dose context.

The [log](log.md) preserves changes to these decisions over time.
