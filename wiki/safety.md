# Safety boundaries

The prototype supports following a saved schedule. The user remains the source of any statement that a dose was taken or skipped. Caregiver previews should say “reported taken” or “reported skipped.” The [founding brief](../raw/project-brief.md) identifies confident mishearing as the main product risk.

| Situation | Required behavior |
| --- | --- |
| Prescription setup | Use fictional prescriptions and contacts in this prototype. A future scan needs a human to confirm medicine identity, strength, quantity, timing, and meal relation before activation. |
| Meal timing or which pill | Read only explicitly saved details for a resolved medicine. Missing, conflicting, or ambiguous fields require clarification or human verification. Color and packaging are supplementary details. |
| Missed dose or symptom question | Give a short handoff to the prescribing clinician or pharmacist. Avoid suggesting a new time, dose, skipped dose, or double dose. In the demo, any caregiver escalation appears as a simulated feed event. |
| Unclear speech or ambiguous dose | Retry with zero changes to dose status, stock, and activity feeds. Ask which dose or medicine as appropriate. See [Voice](voice.md). |
| Dose acknowledgement | Require a clear affirmative report tied to one pending scheduled dose. Apply stock and feed changes once. A button may confirm only inside explicit confirmation mode with the selected dose spoken and the action explained. |
| Refill | Require a resolved medicine. Deduplicate repeated requests and show the actual queue status. A production flow needs consent and human fulfillment. |
| Microphone and telemetry | Listen during disclosed interaction windows. Keep debugging local to the demo view, use fictional data, and avoid collecting or exporting transcripts, recordings, prescriptions, or real contact details. Disclose when browser speech processing may use a remote service. |
| Language model | Use a model only to choose one router intent and one saved medicine id for phrases the router cannot place. Replies come from the saved schedule, never model text. Check the model's choice like a router match. A guessed dose report needs a Confirm taken tap. When unsure, the model is told to choose the clinical handoff. Send only medicine names and times, with `store: false`. |
| Message status | Say what the current system did. Label feed entries and refill tickets as simulated. Real notifications would require authorized recipients, consent, and delivery status. |

Example handoff copy for the demo is “Is baare mein apne doctor ya pharmacist se poochhiye.” Use short, calm wording and translate with a fluent reviewer before a real pilot.

See [Architecture](architecture.md) for write constraints and [Evaluation](evaluation.md) for the cases that exercise them.
