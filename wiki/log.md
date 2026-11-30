# Project log

Append entries by date. For the latest implementation status, see [Current work](status.md). For the catalog, see the [index](index.md).

## 2026-11-30 — Founding brief and wiki baseline

Captured the [founding brief](../raw/project-brief.md), created the [agent guide](../AGENTS.md), and established the [wiki schema](schema.md). Recorded [prototype decisions](decisions.md), including a fictional schedule and simulated delivery with no clinical recommendations.

## 2026-11-30 — Wiki link check

Validated 15 Markdown files and 92 relative links. Every page is reachable from the agent guide and has an inbound link. Prototype behavior remains untested.

## 2026-12-01 — Prototype built and verified

Added `src/style.css` and updated `offerFallback` in `src/main.js` to speak the selected medicine and the **Confirm taken** instruction. `npm run build` passes, `npm run test:e2e` passes 24 of 24 headless Chromium checks, and `npm test` passes 6 of 6 unit tests. `npm test` is scoped to `test/brain.test.js` so it no longer picks up the browser runner. See [Evaluation](evaluation.md) for coverage.

Added a [90-second demo script](demo-script.md).

## 2026-12-01 — GitHub push

Pushed the prototype, tests, and wiki to [Shreyit/dawai-sathi](https://github.com/Shreyit/dawai-sathi) on `main` as commit 9d8f949.

## 2026-12-01 — Personal project

Updated the [README](../README.md) and [current work](status.md) to reflect Dawai Saathi's direction as a personal project.

## 2026-12-01 — UI polish

Added system dark mode, a daily progress ring, an "Up next" badge on the next pending dose (India time), per-medicine stock meters, a voice waveform during reminder, listening and speaking states, a save toast, and input-source tags in the family feed. Element IDs, status text, and feed text that the tests rely on are unchanged. `npm run build`, `npm test` (6 of 6), and `npm run test:e2e` (24 of 24) pass.

## 2026-12-01 — Onboarding tour and mobile layout

Added a first-visit onboarding tour (`src/tour.js`): seven coachmark steps in which the 3D mascot leaves the Ask Saathi card and flies to each highlighted area, with a spotlight, a speech-bubble card, Back, Next, Skip, Escape, arrow keys, and spoken step text when sound is on. Completion is stored under `dawai-saathi.tour`, reset keeps it, and the top-bar help button, the settings button, and the "Show me around" quick action replay it. Reduced motion places the mascot without animation. On phones the sidebar becomes a fixed five-tab bottom bar with 54px targets, the tour card docks at the bottom, and buttons, chips, and text are larger. Codex added eight tour and mobile checks. `npm run test:e2e` passes 32 of 32, and `npm test` passes 6 of 6.

## 2026-12-01 — Alpha redesign and 14 languages

Redesigned the UI with a light theme in ivory, peacock teal, and saffron. Added Plus Jakarta Sans and Mukta fonts, Noto fonts loaded for each script, Lucide icons, a new speech-bubble capsule logo, and Mitthu the parrot as the SVG mascot in place of the 3D box. Navigation moved to a top bar on desktop and a fixed bottom tab bar on phones. The grid now has balanced rows. Removed the pulsing dots and sparkle ornaments. First visit opens a language picker and then the parrot tour in the chosen language. Codex added 14-language replies, phrases, intent and clinical patterns, generic medicine names, a read-only `purpose` intent, the `src/i18n.js` UI catalog, and 37 unit tests. Added `src/voice.js`, which uses the best Indian female browser voice or Sarvam TTS, STT with automatic language detection, and translation through `server/speech.js`, served by Vite in dev and as `api/*.js` Vercel functions. Ask Saathi now speaks its answers and has a microphone button. Sarvam request formats are not yet verified with a live key.

