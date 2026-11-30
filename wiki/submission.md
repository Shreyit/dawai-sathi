# Scaler × Wispr Flow submission

## Portal and timing

The destination is the official [India Runs on Voice portal](https://hackos.scaler.com/wispr/). The registered participant signs in through the [dashboard](https://hackos.scaler.com/wispr/dashboard.html) using their registered phone number and verification code.

The Round 2 deadline passed on **30 November 2026 at 11:59 p.m.** The portal allowed **one submission per team, with a single attempt**. The screenshot does not show the time zone, shared challenge statement, or full rules. [Submission screenshot notes](../raw/round-2-submission-screenshot.md)

## Submission checklist

- **GitHub repository.** Make it public and verify that the product starts from a fresh checkout without secret keys. Include the startup steps in the README.
- **YouTube demo.** Use a public or unlisted link. Show the working product in no more than three minutes.
- **Pitch deck.** Upload a PDF covering the problem, users, dependencies, and launch plan.
- **Live link.** Optional. A working link earns a small bonus.

Check that the required links open and the PDF renders before using the team's single submission attempt. The [current work page](status.md) tracks artifact readiness.

## Draft project description

Dawai Saathi is a voice-first medicine routine helper for older adults and people who manage daily medicines in India. A tabletop soundbox reminds them in the language they prefer. They can ask whether a scheduled dose goes before or after a meal, then say when they have taken it. The prototype uses a fictional schedule and shows how a self-reported dose updates the stock count, appears in a caregiver feed, and can prompt a refill request. When it cannot make out an utterance, it asks again. Questions about changing a dose go to a clinician or pharmacist.

## YouTube walkthrough · up to three minutes

Use the [90-second demo script](demo-script.md) to record the working prototype.

## PDF pitch deck

- **Problem and users.** Describe the home medication routine, the barriers created by small English labels, and the roles of patients, caregivers, and chemists. [Product brief](product.md)
- **Dependencies.** Describe the saved schedule, browser speech support, and typed or sample fallback. Identify the simulated caregiver and chemist flows. [Architecture](architecture.md) · [Safety](safety.md)
- **Launch plan.** Present a staged plan from simulator testing to a small supervised household pilot with a caregiver or chemist partner. Describe how the pilot would measure usability, self-reported adherence, and refill gaps. [Evaluation](evaluation.md)
