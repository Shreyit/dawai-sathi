# Product brief

Dawai Saathi helps older adults and people managing daily medicines follow a saved routine at home. Tiny English labels, several similar-looking strips, and smartphone-based workflows make it hard to remember which pill is scheduled and its relation to meals. A person should be able to hear a reminder, ask a question in their own words, and confirm a dose from their bedside or dining table. The [founding brief](../raw/project-brief.md) describes this setting and its intended impact.

| Person | Job |
| --- | --- |
| Patient | Hear a reminder in their preferred language, ask what is scheduled, and confirm taking it. |
| Family caregiver | Help enter the schedule, set the preferred language, and see self-reported dose updates. |
| Neighborhood chemist | Help verify setup where appropriate and receive a refill request with enough information to act. |

## First prototype

The browser shows a screenless soundbox simulation on the left and a companion panel on the right. The box has a speaker grille, a status ring, and a large button. Demo controls let an evaluator choose Hindi, Marathi, Hinglish, or English, trigger the morning reminder, inject noise, and use sample phrases or typed input. The companion shows a fictional morning sugar, afternoon blood pressure, and evening cholesterol schedule, editable stock counts and selected schedule fields, a WhatsApp-style feed, refill requests, and speech diagnostics. The [architecture](architecture.md) and [voice](voice.md) pages define the behavior.

The first walkthrough loads the sample schedule, triggers the morning reminder, asks about food timing, confirms the dose, and sees a timestamped entry and a one-tablet decrement. Then it shows a simulated refill request and a noisy utterance that leaves stock and dose state intact. The [safety rules](safety.md) govern every path.

## Product direction

A later device could take its schedule from a prescription scan reviewed by a human, deliver reminders without a phone in the room, and send authorized updates to family and a chemist. Real hardware, OCR, remote messaging, and refill fulfillment are future product work. Potential outcomes include greater independence, fewer stockouts, and easier coordination across households. The [evaluation plan](evaluation.md) specifies what evidence would support those claims.
