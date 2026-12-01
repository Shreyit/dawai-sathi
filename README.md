# Dawai Saathi

![Mitthu the parakeet and the Dawai Saathi soundbox](docs/dawai-saathi-hero.svg)

Dawai Saathi is a personal project exploring a tabletop voice helper for daily medicine routines in India. It reminds a person in their preferred language, answers questions from a saved prescription schedule, records when they say they took a dose, and shows how family and a local chemist could coordinate refills.

The browser demo uses a fictional household and prescription. It works with spoken input, sample phrases, or typed replies.

## What’s in the demo

- **Soundbox** · Play a reminder and ask which medicine is due, when to take it, or how many tablets are left. The 3D soundbox shows when it is speaking or listening.
- **Ask Saathi** · Get spoken or written answers from the saved prescription. Mitthu, the 3D parakeet, guides the onboarding tour and responds as you interact. A static SVG is available when WebGL is unavailable.
- **Medicine schedule** · See the sample medicines by generic name, meal timing, and stock. Reporting a dose updates the family preview and never decrements stock twice for the same dose.
- **Phone navigation** · Today, Medicines, Ask Saathi, Family, and Settings each have a dedicated tab. The tour opens the relevant tab at each step.
- **Contacts and refills** · Save Indian contact numbers, prepare WhatsApp drafts, or open pharmacy and teleconsultation links.

## How a request flows

```mermaid
flowchart LR
    Input["Speak, type, or pick a sample phrase"] --> Router["Route against the saved prescription"]
    Router --> Question["Schedule, timing, purpose, or stock"]
    Router --> Report["Clear report for the selected dose"]
    Router --> Clinical["Symptoms, missed doses, or dose changes"]
    Router --> Contact["Call, refill, or order request"]
    Question --> Answer["Read the saved details"]
    Report --> Log["Record once and update the family preview"]
    Clinical --> Handoff["Show doctor and India emergency options"]
    Contact --> Review["Review and open a link"]
```

## Start here

- [Product brief](wiki/product.md) covers the people, problem, and prototype scope.
- [Project wiki](wiki/index.md) connects the product, voice behavior, safety, evaluation, and decisions.
- [Current work](wiki/status.md) shows build and verification status.
- [Demo script](wiki/demo-script.md) provides a 90-second walkthrough.
- [Agent guide](AGENTS.md) provides repository instructions for coding agents.

## Run the prototype

Use Node.js 20.19 or 22.12 and later.

```sh
npm install
npm run dev      # http://127.0.0.1:5173
npm test         # router, dose and stock unit tests
npm run test:e2e # headless Chromium walk-through of wiki/evaluation.md (needs playwright-core's Chromium, or set CHROME_PATH)
npm run build    # production build in dist/
npm run preview  # serve dist/
```

The browser demo saves its settings, contacts, and dose reports in local storage. **Reset demo data** in Settings clears the activity and restores sample stock while keeping contacts and preferences.

## Voice and languages

Dawai Saathi supports 14 language options: English, Hinglish, Hindi, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi, Odia, Urdu, and Assamese. First-time visitors choose a language before the Mitthu tour. The interface, spoken replies, and sample phrases follow that choice. The translations are machine drafts pending native-speaker review.

The app starts without an API key and uses the speech recognition and voices available in your browser.

For natural Indian voices and automatic language detection while listening, add a free [Sarvam AI](https://dashboard.sarvam.ai) key:

```sh
cp .env.example .env.local   # then set SARVAM_API_KEY=...
npm run dev
```

The key stays on the server. The browser calls `/api/tts`, `/api/stt`, and `/api/translate`. The Vite dev server serves these routes locally, and `api/*.js` provides them as Vercel functions in production, where you set `SARVAM_API_KEY` as an environment variable. Without a key, `/api/health` reports `sarvam: false` and the app uses browser speech.

Prescription answers use only saved details. The app routes missed-dose, symptom, and dose-change questions to a doctor or pharmacist. If machine-translated input sounds like a dose report, the app asks for explicit confirmation before recording it.

## Contact and ordering (India)

Every action opens the person's own phone, WhatsApp, or a pharmacy site. The app never dials, sends, or orders anything by itself.

| Need | How it works |
| --- | --- |
| Call family, doctor, or chemist | `tel:+91…` link. Add 10-digit Indian mobile numbers in **Settings → Contacts**. They are stored only in this browser. |
| Message the chemist for a refill | WhatsApp link (`wa.me`) with a pre-written message in the chosen language |
| Order medicines online | Search links to Tata 1mg, PharmEasy, Apollo 24\|7, and Netmeds for the generic name. You complete the order there with a valid prescription. |
| Talk to a doctor | Your doctor's number, or [eSanjeevani](https://esanjeevani.mohfw.gov.in/), the free Government of India teleconsultation service |
| Emergency | 112 (national emergency) and 108 (ambulance) |

You can ask for these by voice too, for example "Riya ko call karo", "doctor ko phone lagao", or "dawai order karo". The soundbox replies and shows the matching buttons. Symptom questions always show the doctor, eSanjeevani, and 112 options.

## MCP server

`mcp/server.mjs` exposes Dawai Saathi to AI assistants through the Model Context Protocol, using the same router, safety rules, and India links as the app. Its tools are `get_schedule`, `ask`, `record_dose`, `request_refill`, `contact_link`, `pharmacy_links`, `doctor_options`, and `set_contact`. `record_dose` refuses unless `confirmed_by_patient` is true.

```sh
npm run mcp        # run over stdio
npm run test:mcp   # end-to-end MCP client test
```

Claude Code picks the server up from `.mcp.json` in this folder. The server keeps its own demo household in `mcp/household.json`, or in the path set by `DAWAI_STATE`.
