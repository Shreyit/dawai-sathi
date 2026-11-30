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

## Open questions

- Does Dawai Saathi fit the shared Round 2 problem statement, and what else does the portal's full rules page require? See [Submission](submission.md).
- Which browsers, voice locales, and transliteration variants work well on intended devices? Use the [evaluation plan](evaluation.md).
- What is the simplest verified prescription import and consent flow for a real household? Revisit after the simulator and a caregiver or chemist walkthrough.
- How should the product handle shared rooms, multiple household members, and notification preferences? The first demo assumes one household member and one active dose context.

The [log](log.md) preserves changes to these decisions over time.
