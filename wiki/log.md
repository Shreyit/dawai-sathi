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

## 2026-12-01 — Slate and violet theme

Restyled the dashboard and dialogs with a slate canvas, violet controls, mint status accents, and squared controls with raised and inset edges. The soundbox uses a static CSS housing with an interactive mic dial. Removed GSAP, Lenis, and the animated Three.js scene. The tour uses direct placement and native scrolling while keeping its optional narration.

The production build and all 37 unit tests passed. A Chromium run of the 40 browser scenarios against the production bundle used request interception because the sandbox blocked localhost binding. Layout checks covered all 14 languages from 320px to 1440px.

## 2026-12-01 — India contact, ordering, and MCP server

Added `src/connect.js` with the India link rules: `tel:+91` calls, `wa.me` WhatsApp drafts, search links to Tata 1mg, PharmEasy, Apollo 24|7, and Netmeds (each returned HTTP 200 on 2026-12-01; Truemeds and MedPlus blocked automated checks and were left out), eSanjeevani, 112, and 108. Every link needs a tap, so nothing is dialled, sent, or ordered automatically. Codex added `call` and `order` intents, emergency and no-number replies, WhatsApp drafts in 14 languages, contact validation, and `mcp/server.mjs` with eight tools. `record_dose` requires `confirmed_by_patient`. The UI adds contact and order buttons in the Family card, a Contact & order sheet, action buttons under replies in the soundbox and Ask Saathi, and a contacts editor in Settings that stores numbers only in the browser. Results: 46 of 46 browser checks, 40 of 40 unit tests, the MCP stdio test, and the build pass.

## 2026-12-01 — Warm theme, 3D Mitthu, phone tabs

The user asked to replace the slate-and-violet brutalist theme. The new theme is warm and soft: a cream background with light colour gradients, rounded cards with soft shadows, and a colour for each section (teal soundbox, violet Ask Saathi, green medicines, rose family, indigo settings, saffron accents). Added entrance, hover, and press animations, tap ripples, a sliding nav indicator, and a rotating gradient border on the section you navigate to. Restored the 3D soundbox in `src/scenes.js`. It now vibrates while listening and speaking, sends sound rings out of the grille, and pulses green when a dose is recorded, with 2D sound rings around it. Codex built `src/parrot3d.js`, a frameless 3D Mitthu with idle, listen, talk, happy, and fly moods. It appears in the Ask Saathi card and in the tour, and the SVG parrot is the fallback. Phones now show one section per tab. The tour switches tabs as it moves. The contact sheet uses coloured icon tiles and monogram badges for each pharmacy. Results: 52 of 52 browser checks, 40 of 40 unit tests, the MCP test, and the build pass.

## 2026-12-01 — Slop removal pass

Applied the user's UI checklist. Replaced every decorative gradient with solid colours. Gradient syntax remains only in the functional dose-progress ring, the speaker-dot texture, and single-colour stock bars. Raised all text to at least 14px; phone tab labels are 13px. The root font size now follows the browser's text-size setting. Trimmed card and stage padding. Raised tap targets to at least 44px. Added guards against double taps on chips, the reminder, Confirm taken, and Ask Saathi chips. On phones, a focused field scrolls into view and the bottom tab bar hides while typing. Added `public/sw.js`, an offline cache: hashed assets are cache-first and the page is network-first, and it registers in production builds only. Results: 52 of 52 browser checks and 40 of 40 unit tests pass.
