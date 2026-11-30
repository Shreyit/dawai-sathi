# Project log

Append entries by date. For the latest implementation status, see [Current work](status.md). For the catalog, see the [index](index.md).

## 2026-11-30 — Founding brief and wiki baseline

Captured the [founding brief](../raw/project-brief.md), created the [agent guide](../AGENTS.md), and established the [wiki schema](schema.md). Recorded [prototype decisions](decisions.md), including a fictional schedule and simulated delivery with no clinical recommendations. Checked the [public submission information](submission.md) and kept the date conflict and account-specific requirements open.

## 2026-11-30 — Wiki link check

Validated 15 Markdown files and 92 relative links. Every page is reachable from the agent guide and has an inbound link. Prototype behavior remains untested.

## 2026-11-30 — Round 2 submission requirements

Captured the [portal screenshot](../raw/round-2-submission-screenshot.md) and updated the [submission brief](submission.md), [current work](status.md), and [architecture](architecture.md). The screenshot supersedes the preliminary public dashboard copy for the deadline and artifact list. The full rules and time zone remain open.

## 2026-12-01 — Prototype built and verified

Added `src/style.css` and updated `offerFallback` in `src/main.js` to speak the selected medicine and the **Confirm taken** instruction. `npm run build` passes, `npm run test:e2e` passes 24 of 24 headless Chromium checks, and `npm test` passes 6 of 6 unit tests. `npm test` is scoped to `test/brain.test.js` so it no longer picks up the browser runner. See [Evaluation](evaluation.md) for coverage.

Recorded the passed Round 2 deadline and pending GitHub push, final video, and PDF deck in [Current work](status.md). Added a [90-second demo script](demo-script.md).

## 2026-12-01 — GitHub push

Pushed the prototype, tests, and wiki to [Shreyit/dawai-sathi](https://github.com/Shreyit/dawai-sathi) on `main` as commit 9d8f949. The demo video and PDF pitch deck remain pending.
