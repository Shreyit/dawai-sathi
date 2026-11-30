# Dawai Saathi agent guide

Dawai Saathi is a voice-first medicine routine helper for older adults and people managing daily medicines in India. Start with the [wiki index](wiki/index.md), then open the pages relevant to the task. Read [Safety](wiki/safety.md) before changing voice responses, medication state, or notifications. Read [Current work](wiki/status.md) before continuing a build or preparing a submission.

## Build rules

- Deliver one working path from reminder to confirmation to stock update and caregiver preview before broadening scope.
- Keep the web prototype small. Use a deterministic state machine, browser speech when supported, and the same intent router for simulated phrases and typed input. See [Architecture](wiki/architecture.md).
- Use fictional prescriptions and contacts in the demo. Medication responses come from the saved schedule. Route missed-dose and symptom questions to a human without supplying clinical advice.
- Require clear intent and an unambiguous scheduled dose for any confirmation. Apply its stock and feed updates only once.
- Check affected paths against [Evaluation](wiki/evaluation.md). Add actual setup, run, and test commands to the [README](README.md) when the project has runnable code.

## Maintain project memory

Use the [wiki schema](wiki/schema.md) to ingest sources, answer questions, or check the wiki. Update the page that owns a decision, link related pages, and append durable changes and verification to the [log](wiki/log.md). Keep the source notes in [raw](raw/project-brief.md) distinct from current decisions.
