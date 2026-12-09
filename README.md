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

Two optional providers improve speech and understanding. Both are configured in `.env`, which is gitignored:

```sh
cp .env.example .env   # then set SARVAM_API_KEY and/or OPENAI_API_KEY
npm run dev            # restart after editing .env
```

| Provider | What it adds |
| --- | --- |
| [Sarvam AI](https://dashboard.sarvam.ai) (free starter credits) | Natural Indian female voices (Bulbul), speech-to-text with automatic language detection, and translation |
| [OpenAI](https://platform.openai.com/api-keys) | Understanding of free-form questions in any language (`OPENAI_MODEL`). A fallback voice for Urdu, Assamese, or when Sarvam fails, and fallback transcription. |

Voice settings in `.env`:

| Variable | Effect |
| --- | --- |
| `VOICE_PROVIDER` | `auto` (Sarvam, then OpenAI, then browser), `sarvam`, `openai`, or `browser` |
| `SARVAM_VOICE` | A `bulbul:v3` female voice: `priya` (default), `kavya`, `neha`, `ritu`, `pooja`, `simran`, `ishita`, `shreya`, `roopa`, `tanya`, `shruti`, `suhani`, `kavitha`, or `rupali`. Sarvam retired `bulbul:v2`, so a v2 setting is upgraded to v3 automatically. |
| `SARVAM_PACE`, `SARVAM_PITCH`, `SARVAM_LOUDNESS` | Speed (0.5–2), pitch (−0.75 to 0.75), and loudness (0.3–3). Out-of-range values are clamped. |
| `OPENAI_VOICE`, `OPENAI_VOICE_INSTRUCTIONS` | Voice (`coral`, `sage`, `shimmer`, `nova`, …) and a plain-language speaking style for `gpt-4o-mini-tts` |

People can also turn on **Speak more slowly** in Settings, which slows every voice to 80%. Recent cloud audio is cached in the page, so a repeated reminder doesn't cost another request.

Keys stay on the server. The browser calls `/api/health`, `/api/tts`, `/api/stt`, `/api/translate`, and `/api/understand`. The Vite dev server serves these routes locally, and `api/*.js` serves them as Vercel functions, where the same variables are set as environment variables. Without keys, `/api/health` reports every provider as off and the app uses browser speech and the built-in router. `npm run test:e2e` sets `DAWAI_OFFLINE=1`, so tests never call paid APIs.

**Live health bots.** `npm run bots` checks the real providers with the keys in `.env`. It uses the dev server on port 5173 if one is running, otherwise it starts its own, and writes `test/bots/last-run.json`. A full run costs a few cents.

| Bot | Checks |
| --- | --- |
| `health` | Which keys are loaded, the voice order, and the listening provider |
| `voice` | Sarvam speaks Hindi, Tamil, and English. OpenAI speaks Urdu and Assamese. Fails if a voice falls back. |
| `ears` | Speaks a sentence, then transcribes it with each listening provider. Wrong auto-detection is a warning, because the app sends the chosen language as a hint. |
| `translator` | Sarvam translation into English |
| `brain` | 11 free-form phrases across languages, including 4 safety cases that must hand off to a doctor |
| `browser` | Drives the real page: cloud voice in use, a Kannada question understood and spoken, symptom handoff, reminder speech, no dose recorded without confirmation, no console errors |

Run some bots only with `npm run bots -- voice brain`.

**How OpenAI is used.** The deterministic router answers first. Only a phrase it can't place goes to `/api/understand`, with the saved medicine names and times. The model returns one intent from a fixed list and a medicine id from that list, using structured output with `store: false`. It never writes the reply. The app checks the guess the same way the router checks its own matches and then answers from the saved schedule. A guessed dose report opens **Confirm taken** and never records the dose by itself.

Prescription answers use only saved details. The app routes missed-dose, symptom, and dose-change questions to a doctor or pharmacist. If machine-translated input sounds like a dose report, the app asks for explicit confirmation before recording it.

## Repository bots

Three GitHub Actions bots run in `.github/workflows/`, with no AI and no Claude account:

| Bot | Role | What triggers it | What it does |
| --- | --- | --- | --- |
| **gotham-sentinel** | Code review | Every PR | Rule checks block co-author lines, env files and key-shaped strings. They also warn when code changes without tests, or when a safety change is missing from the log. |
| **nights-watch** | CI monitoring | Nightly at 02:00 IST, plus every `ci` and `ghost-protocol` run on `main` | Runs the live provider bots. It opens one issue per failing workflow, linked to the failing jobs' logs, labels it `recurring-failure` from the second failure, and closes it on recovery. |
| **ghost-protocol** | Release operations | Actions → ghost-protocol → Run workflow with a version such as `v0.2.0` | Generates release notes, runs every suite and a Vercel build, and then waits for approval on the `production` environment. Once approved, it bumps the version, tags, deploys to Vercel, publishes the GitHub release, and runs the live bots against the site. |

`ci` runs the offline suites on every push and PR.

One-time setup:

1. **Live bots:** run `gh secret set SARVAM_API_KEY` and `gh secret set OPENAI_API_KEY`; each prompts for the value, so keys never enter shell history. To change the model, set the repository variable `OPENAI_MODEL`.
2. **Vercel:** run `npx vercel link` and add the same two keys with `npx vercel env add SARVAM_API_KEY production`. Create a token at vercel.com/account/tokens, then set the `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` secrets; the IDs are in `.vercel/project.json`. Set the repository variable `PRODUCTION_URL` to the public domain.
3. **Approvals:** in Settings → Environments, create `production` and add yourself as a required reviewer.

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
