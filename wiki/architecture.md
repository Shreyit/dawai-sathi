# Prototype architecture

Status is built. The prototype uses HTML, CSS, and JavaScript, with distinct presentation, speech adapters, and state logic. See [Evaluation](evaluation.md) for the 2026-12-01 verification results. The [product brief](product.md) owns scope and [Decisions](decisions.md) records the choices. The public repo must start without secret keys. [Submission requirements](submission.md)

## Data flow

One browser tab simulates the soundbox and companion. Browser speech, sample chips, and text produce input events with a source, transcript, and optional speech confidence. A deterministic router evaluates the event against the current dose and saved schedule. Only validated events write dose, stock, caregiver, or refill records. The inspector shows the source, raw transcript, normalized tokens, inferred language mix when available, speech confidence when reported, resolved intent or abstention, and reason for any blocked write. See [Voice](voice.md) and [Safety](safety.md).

| State | Behavior and transitions |
| --- | --- |
| `IDLE` | Show warm-white ring. A scheduled or manually triggered reminder opens a dose context. The main button can open a manual listening session when permission is available. |
| `REMINDING` | Speak the verified reminder. Pulse teal. Start the eight-second listening window after speech ends. |
| `LISTENING` | Pulse amber. Accept one final input per listening turn. A timeout or recognizer failure goes to retry. |
| `PROCESSING` | Stop recognition and evaluate source, context, confidence, and intent. Route to a response, committed confirmation, or retry. |
| `SPEAKING` | Pulse teal. Return to listening for relevant follow-ups. Return to idle or show logged status when the interaction ends. |
| `LOGGED` | Show green and display the completed dose. A repeat acknowledgement keeps the same dose and inventory. |
| `RETRY_NOISE` | Show orange and offer a short retry. After two failures in the same dose context, announce the selected dose and explain when to use **Confirm taken**. |

Cancel pending audio and recognizer callbacks when replacing or closing a session. A new session must not act on stale speech results. When speech playback fails, show the same response as text and keep sample and typed input usable. The scheduled slot is simulated while the demo is open. Record display times in India time for the default household.

## Data and writes

- Store the fictional schedule as medicines and scheduled dose occurrences. Give each occurrence a stable ID tied to its schedule slot and local date. Keep medicine identity, schedule, meal relation, optional packaging detail, and remaining stock separate.
- Keep dose state pending until explicit confirmation or an explicitly recorded skip. Timeout, snooze, and unclear input leave the dose pending. Store confirmation source and timestamp. A skip can add a caregiver preview without adjusting stock.
- Use the dose occurrence ID to make dose confirmation, stock decrement, and its caregiver feed event replay-safe. Keep the simulated records together in one state update. If adding local persistence, save and restore the aggregate consistently.
- Raise low stock at three tablets or fewer. Use one open refill ticket per medicine, even when an automatic low-stock signal and a spoken request arrive together. Use a fictional recipient and show the remaining count. Refill dispatch can be represented as a simulated queue status.
- Setup, caregiver updates, and chemist records must reflect their actual simulator status. Use visible text to describe mock delivery.

See [Evaluation](evaluation.md) for edge cases.
