# Dawai Saathi design system

## Context and goals

Dawai Saathi is a voice-first medicine routine helper for older adults in India. The interface must let a person find their next dose, understand the saved instructions, and report a dose with confidence. The same tasks must work by touch and keyboard, with sound muted and speech recognition unavailable.

Use a light palette with purple for primary actions and pink for selected supporting details. The design should feel familiar and calm. Give people a clear primary action, familiar labels, and immediate feedback. The demo must use fictional prescriptions and contacts. Clinical requests, uncertain speech, and dose reporting must follow the [safety boundaries](safety.md).

In this document, **must** is a requirement and **should** is a recommendation.

## Design tokens and foundations

Use the named tokens consistently across views. Use equivalent `rem` sizes in CSS so browser text preferences and zoom remain effective.

### Type, spacing, and radius

| Token | Value | Use |
| --- | --- | --- |
| `font.family` | Geist | Devanagari falls back to Mukta. Other Indic scripts fall back to Noto for the relevant script. |
| `--text-sm` | 14px | Supporting copy, field hints, and status labels |
| `--text-md` | 16px | Body copy, controls, and input text |
| `--text-lg` | 18px | Prominent instructions and medicine names |
| `--text-xl` | 22px | Card and dialog titles |
| `--text-2xl` | 28px | Section headings |
| `--text-3xl` | 36px | Page headings |
| Phone tab label | 13px | The sole exception to the 14px text minimum |
| `--s-1` | 4px | Tight icon or label spacing |
| `--s-2` | 8px | Control and inline gaps |
| `--s-3` | 12px | Field and row spacing |
| `--s-4` | 16px | Standard card padding and mobile gutters |
| `--s-5` | 20px | Larger internal groups |
| `--s-6` | 24px | Desktop section spacing |
| `--s-8` | 32px | Major section breaks |
| `--r-sm` | 6px | Status badges |
| `--r-md` | 8px | Inputs and compact controls |
| `--r-lg` | 12px | Standard cards |
| `--r-xl` | 16px | Larger panels and dialogs |
| `--r-full` | 999px | Chips and toggle tracks |

Spacing must follow the 4px grid. Cards should use `--s-4` padding on phones and should only grow beyond `--s-6` when content warrants it. Text must wrap naturally, including Indic scripts and Urdu in right-to-left layouts. Body copy should use about 1.5 line height. Use logical CSS properties for inline spacing and alignment.

### Colour and focus

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#faf8fd` | Page canvas |
| `--surface` | `#ffffff` | Cards, dialogs, and controls |
| `--surface-muted` | `#f5f2fb` | Quiet panels and skeleton blocks |
| `--border` | `#e8e3f1` | Decorative separators |
| `--border-strong` | `#d5cde6` | Surface edges |
| `--text` | `#1c1726` | Primary text |
| `--text-2` | `#4f4860` | Secondary text |
| `--text-3` | `#6f6880` | Supplemental text and high-contrast control edges where needed |
| `--accent` | `#6e44e0` | Primary actions and selection |
| `--accent-hover` | `#5a33c8` | Stronger interaction feedback |
| `--accent-soft` | `#f0eafd` | Selected and informational surfaces |
| `--pink` | `#d23f7c` | Supporting accents |
| `--pink-soft` | `#fdecf3` | Supporting surfaces |
| `--success` / `--success-soft` | `#187a45` / `#e5f5ec` | Saved, reported, and resolved states |
| `--warning` / `--warning-soft` | `#a45108` / `#fdf0e1` | Unclear input or low stock |
| `--danger` / `--danger-soft` | `#c2262e` / `#fdeaea` | Errors, destructive actions, and emergency actions |
| `--focus` | 2px ring in `--accent` with a 2px offset | Keyboard focus |

Normal text must meet 4.5:1. Use `--text` on `--pink-soft` for small labels. White and `--pink` are about 4.43:1, below the normal-text threshold. The two pale border tokens are for decoration. When a boundary is needed to identify a control, it must reach 3:1 against the adjacent surface.

### Shadow and motion

| Token | Value |
| --- | --- |
| `--shadow-1` | `0 1px 2px rgb(28 23 38/5%)` |
| `--shadow-2` | `0 1px 2px rgb(28 23 38/4%), 0 8px 24px -12px rgb(28 23 38/14%), inset 0 1px 0 rgb(255 255 255/70%)` |
| `--shadow-3` | `0 24px 64px -16px rgb(28 23 38/28%)` for dialogs |
| `--t-instant` | 150ms |
| `--t-fast` | 200ms |
| `--t-normal` | 300ms |
| `--t-slow` | 600ms |
| Ease | `cubic-bezier(.2,.8,.2,1)` |

Quiet surfaces should use `--shadow-1`. Raised cards should use `--shadow-2` sparingly. Motion should communicate a tap, an opening panel, or a state change. Reduced motion must disable non-essential movement, including ripples, smooth scroll, mascot movement, and sound rings. Static feedback, captions, and focus indicators must remain available.

## Component-level rules

### Shared interaction states

Interactive components must follow these states. Passive containers must expose meaningful loading, error, and empty content where applicable. Interactive children inherit the shared states.

| State | Required behavior |
| --- | --- |
| Default | Show the control’s purpose and provide an accessible name. Show a text label for consequential actions. |
| Hover | Offer a visible cue on hover-capable pointers. All information and actions must also be available without hover. |
| Focus-visible | Apply `--focus`, leave it unobscured, and indicate the focused element independently of selection. |
| Active | Show immediate press feedback on tap, click, and keyboard activation. A static fill or outline must work under reduced motion. |
| Disabled | Prevent activation. If the reason matters to task completion, explain it in nearby text. Keep intentionally unavailable controls visually distinct. |
| Loading | Keep the action identifiable and guard repeat activation. Use a skeleton for unknown content or optimistic feedback for reversible operations. Keep medicine reports pending until the write succeeds. |
| Error | Describe the problem and the next action in plain language. Keep valid values, identify the affected control, and make the error available to assistive technology. |

Buttons must activate with Enter and Space. Links must activate with Enter and retain native link behavior. Pointer and touch targets must be at least 44×44 CSS pixels. Long strings must wrap without covering a control, clipping an essential label, or creating horizontal page scroll.

### Navigation and controls

| Component | Anatomy and variants | Behavior and layout |
| --- | --- | --- |
| App bar and navigation | Brand, section links, and utility buttons. Use a desktop top bar above 820px and a five-item bottom bar at 820px or below. | Use real links with one `aria-current` section. Desktop navigation must keep the selected link current after it scrolls to its section. Phones must show one selected card, with the hero also visible in Today. Keep tab labels visible, allow them to wrap, and reserve space for the bar and safe area. |
| Button | Text label, optional icon, and optional status text. Primary uses `--accent`. Secondary uses a visible boundary. Ghost is for low-emphasis actions. Danger uses `--danger`. | Use a native button for actions. Use `--accent-hover` on primary hover. Keep width stable while loading and block repeats. Wrap long labels. Stack buttons on narrow screens when side-by-side layout compresses the labels. |
| Icon button | Icon inside a 44×44px target with a localized accessible name. Variants include neutral, pressed, and contextual danger. | Give toggles `aria-pressed` and keep their accessible names stable when the state changes. A tooltip should supplement the label. Use text alongside icons for unfamiliar or consequential actions. |
| Chip | Short text with an optional icon. Variants include sample phrase and selected filter. | Sample phrases are buttons. Selectable filters expose their selection programmatically. Chips must wrap across rows and within a chip when necessary. If suggestions are unavailable, leave the typed entry available. |
| Input and entry | Persistent label, value, optional hint or error, and a separate submit action. Variants include text, chat, and Indian mobile number. | Use 16px or larger input text and the appropriate input mode. Associate hints and errors with the field and mark invalid fields programmatically. Retain the draft on errors. Opening the phone keyboard must leave the focused field and submit action visible or reachable through scrolling, including in a sheet. |
| Toggle | Visible setting label, optional hint, and a checkbox or switch with off and on states. | Space toggles the control. Its label should enlarge the clickable area. Use position and semantics to show state. On save failure, restore the previous value and explain what happened. Wrap the label while keeping the switch reachable. |

### Medicine, chat, and contact

| Component | Anatomy and variants | Behavior and layout |
| --- | --- | --- |
| Card | Heading, optional subtitle, main content, and optional actions. Variants include standard, status, and empty. | Use a heading that matches the content. Static cards must have no tab stop or pointer affordance. Hidden phone cards must leave the tab order. Known headings and actions should remain visible during loading. |
| Dose row | Medicine name and strength, time, meal relation, stock, and a status label. Variants include pending, reported taken, reported skipped, low stock, and selected. | Selection identifies the medicine for the conversation. A report needs a clear confirmation tied to one pending dose. Pending and reported states must have text. Wrap medicine and timing before clipping them. Put stock and status on a second line on phones if needed. Show a clear empty state when there are no scheduled doses. |
| Chat message | Speaker identity, message body, and optional source or action links. Variants include user, Saathi, safety handoff, and error. | Announce newly added answers once as polite updates. Long replies, medicine names, and links must wrap. Keep the input usable as the transcript grows. Empty chat should show an example question. When a reply is unavailable, preserve the user’s question and give an action such as “Try again”. |
| Action link | Meaningful text and optional icon. Variants include call, WhatsApp draft, pharmacy search, and emergency. | Show whom or where the link opens. Contact requests must present a link for the person to open and confirm. A missing number must show a Settings action. Pharmacy links should identify the destination. Emergency links must be clearly labelled and easy to reach. Disabled or missing destinations must have a readable explanation. |
| Soundbox stage | Device artwork, visible status, caption, and an accessible microphone action. States cover ready, reminding, listening, checking, speaking, reported, and try again. | Show state in text. When speech fails, offer a short retry plus typed input and sample phrases. An unclear report must keep dose and stock unchanged. Keep captions readable at narrow widths and large text. Decorative rings or vibration must respect reduced motion. |
| 3D mascot and fallback | WebGL mascot plus an SVG fallback. The mascot can be idle, listening, speaking, celebrating, or moving in the tour. | Keep both out of the tab order when decorative. Show the SVG when WebGL cannot render. Speech, written instructions, and tour actions must remain usable if the mascot fails. Reduced motion must keep a static pose. Artwork must stay clear of text and controls. |

### Dialogs, guidance, and feedback

| Component | Anatomy and variants | Behavior and layout |
| --- | --- | --- |
| Dialog or sheet | Accessible title, optional description, body, and actions. Use a centered dialog on desktop and a scrollable sheet where appropriate on phones. | Move focus inside, contain it while modal, and restore it to the opener or another logical element on close. Escape must close or skip cancellable dialogs. For destructive actions, focus should start on the safe action. Body content must scroll at zoom and with the keyboard open. |
| Language picker | Title, one radio option per language, and Continue. Show the language’s own name in its script. | Use native radio interaction or an equivalent radiogroup with arrow keys and selection announcements. Show the selected option independently of focus. At narrow widths, wrap to fewer columns and scroll the option list. Keep the previous language if applying the new choice fails. |
| Tour coachmark | Step label, heading, explanation, spotlight, Back, Next or Finish, and Skip. Narration and mascot are optional. | Move focus inside the tour and keep background controls out of the tab order. Disable Back on the first step. On phones, reveal the target’s tab before placing the coachmark. Use a scrollable body for long instructions. If a target is unavailable, the person must still be able to proceed or skip. |
| Toast | Brief status text with an optional action when recovery is possible. Variants include success, warning, and error. | Announce status politely without stealing focus. Place away from the bottom navigation and focused controls. An essential error must also appear by the affected content. Long text must wrap, and an actionable toast must stay available long enough to use. |
| Empty state | A short heading, an explanation, and a relevant action if one exists. Default variants include no family reports, no refill requests, and no chat history. | Tell the person what will appear here and how to continue. An empty state must show the surrounding navigation and heading. An error needs its own explanation and retry action. |
| Skeleton | Quiet blocks within the existing card or list. Match the expected content footprint. | Use only during a genuine wait. Keep decorative blocks out of the accessibility tree and mark the content region busy where useful. Preserve visible navigation and key actions. Use a static shape with no shimmer. On failure, replace it with a readable error and a retry path. |

## Accessibility

The UI must meet WCAG 2.2 AA. The checks below apply that standard to Dawai Saathi. The 44×44px target and fully visible focus rules are project requirements. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)

| Area | Acceptance criteria |
| --- | --- |
| Contrast and state | Measure rendered text against its actual background. Normal text must reach 4.5:1 and large text 3:1. Required control boundaries, icons, and state indicators must reach 3:1 against adjacent colours. A visible label or other cue must accompany colour-coded states. |
| Keyboard and focus | Complete navigation, language choice, dose reporting, chat, and contact setup with Tab, Shift+Tab, Enter, Space, Escape, and arrow keys where applicable. No focus trap outside a modal. Focus must be fully visible above or below sticky UI and inside dialog scroll areas. |
| Zoom and reflow | At 200% text size and at 320 CSS px wide, use each view and its dialogs without losing content or requiring horizontal page scroll. At 400% browser zoom on a 1280px viewport, verify the same reflow. |
| Touch and virtual keyboard | Measure every interactive hit area at 44×44px or larger. With a phone keyboard open, focus the last field in a sheet and reach its submit action by scrolling. Verify tap feedback in both motion modes. |
| Accessible name and announcements | Verify button names, link destinations, control state, dialog titles, field errors, dose status, and new chat messages with a screen reader. The page language must follow the selected locale. Urdu must render right-to-left while medicine names, times, and phone numbers remain readable. |
| Alternative input and motion | With audio muted, microphone permission denied, WebGL unavailable, and reduced motion enabled, complete the basic routine through captions and typed input or sample phrases. |

## Content and tone

- Use plain, warm, short sentences. Give the outcome and the next step in that order. Prefer familiar terms such as “Tap”, “Try again”, and “Add a mobile number”.
- Use the selected language for interface text and spoken replies. Prefer familiar everyday words and have a fluent speaker review medicine and safety copy before a pilot. Keep medicine names and strengths exactly as saved.
- Use Indian contact formats and services. Use local time for the schedule and labels people recognise. Tell people where links open so they can decide whether to proceed.
- Say “Reported taken” or “Reported skipped” when showing a self-report. Say “Preview” for simulated caregiver updates or refill activity. Use “Couldn’t save. Try again.” for a save failure.
- Repeat saved prescription details only. For symptoms, missed doses, and dose changes, show a brief human handoff. Read the [safety boundaries](safety.md) before changing this copy.

## Anti-patterns

The following must never ship:

- Gradients, including loading shimmer.
- Excessive padding that pushes the primary action away from its context.
- A phone keyboard that covers the focused input or makes submission unreachable.
- Tap targets smaller than 44×44 CSS px.
- Text below 14px, except 13px phone tab labels.
- Spinners. Use a skeleton or safe optimistic feedback.
- Duplicate submissions from repeat taps, key presses, or delayed responses.
- A blank first screen. Show a usable shell, clear next step, and meaningful empty or loading state.
- Raw exception messages, status codes, or provider responses shown as errors.
- A tap without immediate visible feedback.
- Preferences wiped by refresh, a failed save, an upgrade, or a demo reset. A demo reset must preserve saved preferences and contacts.

## QA checklist

- [ ] Compare token names and values with the stylesheet. Check contrast in default, hover, focus-visible, active, disabled, loading, and error states.
- [ ] Exercise the primary flow from reminder to a single dose report and caregiver preview. Repeat the confirmation and verify the stock and report count change only once.
- [ ] Use keyboard, mouse, and touch at 320px and 390px on phones and at the 820px and 821px navigation breakpoints. Visit every phone tab, follow desktop section navigation, and run the tour.
- [ ] Test 200% text size, 400% zoom at 1280px, long translated strings, and Urdu direction. Open the mobile keyboard on chat and the last contact field.
- [ ] Test muted audio, denied microphone, unavailable WebGL, and reduced motion. Check captions, the fallback mascot, and static press feedback.
- [ ] Simulate a first visit, an empty list, slow loading, and a failed save. Check help text, focus, and recovery. Refresh and reset demo data to confirm preferences and contacts persist.
- [ ] Inspect phone, WhatsApp, pharmacy, and emergency links without activating outbound actions. Verify destination labels and confirmation steps.
- [ ] Run the relevant browser scenarios from the [evaluation plan](evaluation.md). Check with a screen reader and record the device, viewport, locale, and result for manual verification.
