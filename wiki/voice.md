# Voice behavior

Use browser recognition and synthesis when available. Keep sample chips and typed input available for permission failures, unsupported browsers, and demos without a microphone or audio. All input sources use the [same router](architecture.md). Use the selected language for output. Hinglish can use a Hindi voice where available, subject to listening tests. Show text when speech is unavailable.

## Intent routing

Normalize case, Unicode, spacing, punctuation, and supported transliteration variants. Keep the raw transcript visible in the simulator. Use bounded phrase matching with explicit negation handling and resolve mixed or conflicting utterances with a short clarification. Use fuzzy matches for suggesting a clarification. Require an explicit phrase match for a write. Medication names and packaging descriptions are hints for resolution against the saved schedule. Apply the [safety rules](safety.md) before issuing a response or writing state.

| Intent | Example | Result |
| --- | --- | --- |
| Meal timing | “Khane se pehle leni hai ya baad mein?” | Repeat the saved relation to a meal for the active dose. |
| Scheduled medicine | “Kaunsi goli hai? Strip kaisi dikhti hai?” | Read the verified name and any saved packaging description for a single resolved dose. |
| Confirm taken | “Haan, le li”, “हो, घेतली”, “Yes, I took it” | Log one unambiguous pending dose and update stock once. Bare “haan”, “ok”, and “yes” are insufficient. |
| Denial or explicit skip | “Abhi nahi li” / “I skipped this dose” | Denial leaves the dose pending. An explicit skip tied to a single pending dose records a self-reported skip with no stock change. |
| Missed dose or symptoms | “Subah ki dawai bhool gaya, ab le sakta hoon?” | Route to human support before interpreting timing or confirmation keywords. |
| Refill | “Sugar ki dawai khatam ho rahi hai” / “Refill manga do” | Resolve the medicine explicitly or ask which one, then open a simulated refill ticket. |
| Snooze | “Paanch minute baad yaad dilao” | Reschedule the reminder in the open simulator. Ask for clarification on “baad mein” without context. |

Seed variants include `sugar/shugar/diabetes/madhumeh`, `bp/b.p./pressure/raktachap`, `pehle/pahle/pahile`, `baad/nantar`, `goli/golee`, `khatam/khatm`, and `ghetli/घेतली`. A meal question takes precedence over a standalone “later” token. Negation, clinical questions, and conflicts take precedence over affirmative tokens. A refill request never logs a dose.

## Unclear input

The initial simulator threshold is 0.65 when recognition reports confidence. This is an uncalibrated starting value. Simulated noise, short input, and scores below the threshold lead to a retry without a write. For microphone results with no reported confidence, ask for a retry or offer a deliberate fallback before any write. Typed and sample inputs show their source and an unavailable speech confidence. Language mix is a heuristic when supported and can remain unknown.

After two unclear attempts, explain the retry and expose the fallback documented in [Safety](safety.md). In normal mode, the main button listens or repeats. A physical-style confirmation press requires an announced confirmation mode bound to one resolved dose. Cancel that mode on timeout or a dose change.

Example Hindi setup response for the sample schedule is “Namaste! Aapki teen dawaiyon ka schedule set ho gaya hai.” After a confirmed dose, say “Maine note kar liya hai.” A noisy turn can say “Thoda shor tha. Kripya phir se boliye.” Verify the language variants using [Evaluation](evaluation.md) before recording the walkthrough.
