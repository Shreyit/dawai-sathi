# Dawai Saathi

Dawai Saathi is a personal project exploring a tabletop voice helper for daily medicine routines in India. It reminds a person in their preferred language, answers questions from a saved prescription schedule, records when they say they took a dose, and shows how family and a local chemist could coordinate refills.

The first build is a browser simulation of a screenless soundbox with one large button. The companion interface is for caregiver setup, demonstration, and debugging. Hindi, Marathi, Hinglish, and English are the initial language targets.

## Start here

- [Product brief](wiki/product.md) covers the people, problem, and prototype scope.
- [Project wiki](wiki/index.md) connects the product, voice behavior, safety, evaluation, and decisions.
- [Current work](wiki/status.md) shows build and verification status.
- [Demo script](wiki/demo-script.md) provides a 90-second walkthrough.
- [Agent guide](AGENTS.md) provides repository instructions for coding agents.

## Run the prototype

Requires Node 20 or later.

```sh
npm install
npm run dev      # http://127.0.0.1:5173
npm test         # router, dose and stock unit tests
npm run test:e2e # headless Chromium walk-through of wiki/evaluation.md (needs playwright-core's Chromium, or set CHROME_PATH)
npm run build    # production build in dist/
npm run preview  # serve dist/
```

The demo uses a fictional schedule and keeps its data in this browser's local storage. Use **Reset demo data** in Settings to start again. Browser speech recognition works in Chromium-based browsers. Sample phrases and typed replies use the same intent router and work everywhere.

## Voice and languages

Dawai Saathi supports 14 language options: English, Hinglish, Hindi, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi, Odia, Urdu, and Assamese. First-time visitors choose a language, then a short tour by Mitthu the parrot shows them around. The interface text, spoken replies, and sample phrases follow the chosen language. The translations are machine drafts that still need review by native speakers.

The app works without an API key. It uses the browser's speech recognition and picks the best available Indian female voice. Chrome and Edge give the best results, and Edge includes natural Indian voices such as Swara and Neerja.

For natural Indian voices and automatic language detection while listening, add a free [Sarvam AI](https://dashboard.sarvam.ai) key:

```sh
cp .env.example .env.local   # then set SARVAM_API_KEY=...
npm run dev
```

The key stays on the server. The browser calls `/api/tts`, `/api/stt`, and `/api/translate`. The Vite dev server serves these routes locally, and `api/*.js` provides them as Vercel functions in production, where you set `SARVAM_API_KEY` as an environment variable. Without a key, `/api/health` reports `sarvam: false` and the app uses browser speech.

Safety: replies come only from the saved prescription. Missed-dose, symptom, and dose-change questions go to a doctor or pharmacist. Machine-translated input can answer questions, but it cannot record a dose directly. It shows the **Confirm taken** step instead.

