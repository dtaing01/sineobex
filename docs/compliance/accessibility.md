# Accessibility

**Target:** WCAG 2.2 AA on iOS, Android and the portal, plus a 7:1 High contrast theme. **Legal floor:** WCAG 2.1 AA under the ADA Title II rule (April 26, 2027 for entities serving 50,000+ people) and the HHS Section 504 rule (May 11, 2027 for recipients with 15+ employees). When a contract says "ADA compliant", this is what it means (plan, module 15).

## What CI checks on every pull request

| Surface | Check | Where |
|---|---|---|
| Portal | axe-core with WCAG 2.0/2.1/2.2 A and AA tags plus best practices, on every page, in Day, Night run and High contrast, at 1440 px and 390 px; also with the system's dark and increased-contrast settings | `apps/portal/e2e/a11y.spec.ts` |
| Portal | First Tab reaches the skip link, which moves focus to the main content | same |
| Portal | No CSP violations (a broken CSP can silently break assistive scripts) | same |
| Phone | Text and control colour pairs meet 4.5:1 in Day and Night run and 7:1 in High contrast | `apps/mobile/test/design/contrast_test.dart` |
| Phone | One focus ring, drawn at the root round whatever the keyboard focuses, at 3:1 or more on every fill a ringed control has in the three themes. Tab and Shift+Tab bring each stop on screen with room for its ring, below a pinned header; a round of a page, a sheet or a dialog meets every stop once, in reading order with each scroll view's stops together, and comes back inside it; a page with nothing to focus is passed over; and a control the keyboard is on is kept in sight when a line goes in above it, also as a dialog, a sheet or a page above it closes. Tab's round is walked both ways on every screen a person reaches by keyboard and every sheet with a scroll view of stops, in Day, at 200% text and on a 320 px wide phone, and on the Patients tab, New patient, Edit details, the encounter screen, two notes and the patient chart in Night run and High contrast too; six popups are not walked (phase 6's design 2.3, "As built") | `apps/mobile/test/design/` (`focus_ring_test`, `contrast_test`, `tab_round_test`, `tab_order_test`) |
| Phone | Tap targets at least 48 px, labelled controls, and text contrast on rendered screens (Flutter's guideline matchers) | `apps/mobile/test/design/demo_banner_test.dart` and every new screen test |
| Phone | The Demo data only banner is announced by screen readers, not only drawn | same |
| Phone | Each patient screen (Patients tab, New patient and Edit details, profile, ID card, problem, Add problem, field review, Needs attention) runs its main scenario in Day, Night run and High contrast with the guideline matchers, at 200% text with no overflow, and on a 320 px wide phone | `apps/mobile/test/features/patients/` |
| Phone | Rows and chips that act as buttons carry a tap action for Switch Access and Voice Access; results and saved dates are announced once per search or change, never per keystroke. Since phase 5 a row is one node that also takes focus, so where focus is moved to a row (the Patients tab's, the patient picker's, the timeline's) a screen reader is told which row has it | same, and `apps/mobile/test/features/encounters/profile_timeline_test.dart` |
| Phone | Every widget of a note form, the form itself and the read view of a finished note pass the guideline matchers in Day, Night run and High contrast, at 200% text and on a 320 px wide phone, with no overflow and nothing that scrolls sideways. The smoke test draws every bundled note type whole (every section and collapsed part opened; as it opens, answered and read-only) in those runs and at 200% text on a 320 px wide phone in Day and Night run, as are a date's typed boxes, the time dial and the question Remove asks; an entry's title and Remove fit at 300% text. The one exception is the day cells of the date calendar, a second way in beside the typed date (Known gaps) | `apps/mobile/test/features/forms/` |
| Phone | The words of what can't be changed, every answer of a read-only form and a disabled tick, are measured directly at 4.5:1 (7:1 in High contrast), since Flutter's contrast matcher skips a node that is not enabled | `apps/mobile/test/features/forms/forms_test_helpers.dart` |
| Phone | Each phase 4 screen (Start and New encounter with Use my location, the encounter screen and Note types, a note's frame, the summary, the visit with its correction and addendum sheets, the EMS handoff, Home's tiles, Notes to finish, the two queues, the profile's timeline, the Referrals sheet, and Needs attention's cards for a note) runs its main scenario in Day, Night run and High contrast with the guideline matchers, at 200% text with no overflow, and on a 320 px wide phone, offline and then synced. A screen reader hears each in order, asserted by a simulated traversal: a note's title before its state and recap, each handoff line under its note's heading, a heading apart from the sentence under it; every control acts by its own tap action, for Switch Access and Voice Access. What a press did is said once: on the chart after Complete or Save & Close, inside the Referrals sheet as a live region, and under the row a refusal is about; a second identical refusal is said again. Show earlier visits says what came ("1 earlier visit shown.", "No earlier visits.") and moves focus to the first visit it brought, else to the Timeline heading, as the portal does; with a type filter on it counts only the visits the filter shows ("Earlier visits were found. The filter hides them."), and the heading takes focus only when sent there, never a Tab stop. Focus never goes nowhere: after a press of Add referral or Change the date it stays on the button, refused or not, and after Remove it goes to the control in the removed one's place. A queue's tile says its count once, and once the phone freezes Needs attention says how many changes are still on it in words that stand on their own. A visit, the summary, a queue and Notes to finish say "Loading the visit" or "Loading the list" while they wait, the visit's server read for up to six seconds. Every question's buttons scroll with its words, so each is reached at 200% text on a 320 px phone, phase 3's reason dialog included. At large text on a short screen a note's Save & Close and Continue end its list, a refusal staying in a bar no taller than a third of the screen. The handoff is in full ink, 7:1 or more in every theme; Use my location's focus follows to Remove and back, and each refusal is said once | `apps/mobile/test/features/encounters/` |
| Phone | Each phase 5 screen (Team setup; the profile's flag pills and flags row; the Change flags sheet with its choosers and its Entered in error dialog; intake's risk level; the Patients tab's pills, filters and flag list; "Status check due" on both problem lists; and Needs attention's flag cards) runs its main scenario in Day, Night run and High contrast with the guideline matchers, at 200% text with no overflow, and on a 320 px wide phone, offline, and for roles without `patients.edit` or without sight of sensitive flags. A flag is never told by colour alone: its pill reads "Red · High". Each chosen filter is a chip of its own whose words wrap and which clears alone, its words measured against their box in the app's own font at 200% text on a 320 px phone, since a cut chip passes every guideline matcher; a filter chosen or cleared keeps focus on the control in its place, Show more on its last page moves it to the first row it added, and a chip's clear button draws the theme's focus colour as its words do. What a search or the flag list found is said once in a live region, and when it found no one under a filter, that the flags are why and how to search everyone; "Flags saved." is said in a live region at each press, and "Marked entered in error." beside Save, where it is heard however far down the history the mark was made. The filters and their list go when the team index does, and the tab shows its empty state again | `apps/mobile/test/features/patients/`, `apps/mobile/test/features/presets/`, `apps/mobile/test/presets/done_when_screens_test.dart` |
| Phone | Every box a note form types in is private (no suggestions, autocorrect or learned words), its selection menu holds only cut, copy, paste and select all, and a copy is said under it as a live region ("Copied. It clears in 60 seconds.", exact on iOS; on Android, from Android 10, the clip clears once the app is back in front if the minute ended in the background, and never if Android ended the app first: lifecycle 10.2); a date is typed in three such boxes (or picked on the calendar), every date the phone takes, a referral's and a problem's onset date included, and a time picked on the dial. A refused date, a refused pick, a number's range, a text's limit and what one-tap Normal did are said once, never per keystroke; a field's label is heard before its help; a section's header is a heading; a chip's state comes from its selected flag, and a picked choose-one chip says that a tap clears it | `apps/mobile/test/features/forms/` |
| Portal | Each patient page (search, profile, ID card panel, corrections, history, reviews, duplicates queue and pair, merges, problem reversals) passes axe in the three themes and reflows at 320 px; keyboard-only decisions; error summaries take focus | `apps/portal/e2e/{patients,corrections,id-card,duplicates,problems}.spec.ts` |
| Portal | Each phase 4 page (a visit page in every state it comes back with, the patient page's timeline, the co-sign and attestation queues, Notes not complete) passes axe in the three themes and reflows at 320 px, long typed text in a note's recap, its addenda and a referral included. A refusal, a dropped connection and a failed Show earlier visits take focus each time they come, and a second identical one is said again; the notice a whole load brings back after Co-sign, Attest, Assign or `/reauth` is a status region that takes focus as the page opens; a button stays off, reading Working…, while the next page loads; Assign comes back at its note's form after `/reauth`; link names tell two rows of one note type apart. The one state not drawn end to end, Assign with nobody to offer, is held by a server-render test (`AssignForm.test.ts`), so axe and the 320 px check don't run on it | `apps/portal/e2e/{encounters,attestation,a11y}.spec.ts` |
| Portal | Each phase 5 page (the presets hub, categories, items, bundles, flags, condition supplies, bag minimums, note types and the note type editor, field supplies, and on the patient page the flag pills, the Flags panel and the search's flag filters) passes axe in the three themes and reflows at 320 px. A heading or a list item breaks a word longer than its line, and only such a word, so a preset named as medications are ("Demo: Medroxyprogesterone 150 mg") never pushes its page sideways, at 320 px or with WCAG 1.4.12 text spacing; a history and an update's review keep their words whole, their lists included, and scroll in their own group (phase 5's second verification, VR5). A form keeps focus on its button while it sends and says its done message at each answer; a refusal's summary takes focus; the Flags panel's refusal of a change that changes nothing says what the page knew when it opened, with Reload the page reached by keyboard from the alert; Hide and Show again name what a press does | `apps/portal/e2e/{presets,presets-pages,note-types,patient-flags,a11y}.spec.ts` |
| Portal | Four pages outside phase 5 (Phones, Team members, a member's page and the owner console), which scrolled sideways at 320 px until phase 5's verification found them, pass axe in the three themes at 320 px and reflow at 320 px, with text spacing there and at 640 px, with no table word split that would fit its line | `apps/portal/e2e/{phones,admin,a11y}.spec.ts` (`expectReflowWithSpacing`, `apps/portal/e2e/helpers.ts`) |

## Known gaps

- **The one exception: the day cells of the date calendar**, a note's and, since the phase 4
  review, a referral's (Add referral and Needs attention's Change the date, finding PX-3) and a
  problem's onset date (Add problem, finding C-3) (`docs/design/phase-4/forms.md` 8.2). The calendar is Material's, seven day columns to a row,
  and seven columns of 48 px need 336 px, more than a 320 px wide phone has: its cells are 47.7 px
  wide on a 390 px phone and 37.7 px on a 320 px one (WCAG 2.2's minimum is 24 px). They fail
  Android's 48 px check in every run and iOS's 44 px at 320 px. The way that meets every rule is
  the typed date beside the calendar: three private boxes, month, day and year, which pass every
  guideline in every run (three themes, 200% text, 320 px, and 200% text at 320 px), and the
  calendar stays as a second way. `apps/mobile/test/features/forms/date_field_test.dart` opens the
  calendar in every run with the guidelines on, holds its labels and contrast, and records which
  runs its cells can't meet, so a change to Material that fixes them shows;
  `apps/mobile/test/features/encounters/referrals_sheet_test.dart` does the same in the app, where
  the demo banner leaves the dialog less height and iOS's 44 px fails at 200% text too (cells 34.6
  px tall). Every date the phone takes is typed this way, phase 3's Add problem's onset date
  included since the review's second pass, and none of their calendars offers its own typing
  mode, whose box the keyboard would learn from.
- **A native select narrower than its chosen option's words cuts them at 320 px** (phase 5's
  verification). On the Team members pages a credential's or a custom role's select takes its
  column's width, as the page reflows; at 320 px, and sooner with text spacing, an option longer
  than that is cut in the closed select, as a native select draws it. Its picker shows every option
  whole, and a screen reader reads the value whole. Measured on the invite form at 320 px with text
  spacing, "No clinical credential" needs 202 px in a 162 px box, and the longest credential is cut
  at 320 px without spacing too (the second verification, VR7). The other way, the select at its
  own width, is the page scrolling sideways, which was the failure fixed. A later phase may replace
  these selects with radio groups.
- **The focus ring's limits** (phase 6's design 2.3, "As built"). Since phase 6's second wave the
  phone's focus look is one ring at 3:1 or more, where it measured 1.16:1 to 1.63:1 (phase 5's
  verification, VX4). A chosen chip's ring would be accent on its accent fill if a screen put a
  chip where the ring goes inside (none does); a snack bar with an action would need a ring colour
  of its own; a Tab into or out of a list builds the whole list for a frame first, which a list of
  hundreds of rows would make felt; a scroll view under a screen's own scroll behaviour, or one
  that turns its overscroll indicator off, is not sorted as one unit in Tab's order (none is
  today); Tab into the date picker's year grid lands on the first year it shows, not the chosen
  one (typing the date is the quicker way); and focusing the Patients tab's search box scrolls the
  results to the top. In a few cases no screen reaches today, the control the keyboard is on can be
  left out of sight (phase 6's design 2.3, "As built"). No one has yet checked the ring and Tab's
  round on a phone with a keyboard
  and TalkBack, which phase 11's pass does (`IMPLEMENTATION_PLAN.md`, risk 15).
- **A control's focus when a line goes in above it.** Most phone screens are built as a
  `ListView(children: ...)`, which matches its children by place: when a line saying why a press
  was refused, or a notice a sync brings, goes in above a control, the control is built anew and
  the keyboard's focus, and TalkBack's, go elsewhere (WCAG 2.4.3). The summary's Complete and the
  correction sheet's buttons were keyed first. Since phase 6's IF-keep (Dec 10), every list row a
  line or a row can go in above is keyed by its role or its record but one, the Referrals sheet's
  Add referral form, so the control keeps both focuses, and every screen's test fails a Tab stop
  in an unkeyed list row, but in that form's file, which the check leaves out until its fix
  round. Left for that round: at 200% text a control pushed past what its list lays out keeps
  the focus out of sight, with no ring and no TalkBack node, until the next Tab; the form still
  loses the focus, and the Details being typed, when a referral goes in above it; and after a
  person's own move of a problem's status, the focus goes to Back (the design's 2.3, "As built
  (IF-keep)").
- **Table cells split short words.** The portal's stacked table pattern breaks a cell's words
  anywhere, as do other tables' cells in columns, so a long value in one column can split short
  words in the others. Phase 5's second verification measured it on seven pages (VR6): the
  duplicates queue and a duplicate pair at 640 to 1024 px, the attestation and co-sign queues at
  640 px with text spacing, Patients and a patient's page up to 1280 px with text spacing, and a
  patient's history; and Notes not complete splits at 640 px with text spacing. The page never
  scrolls sideways. The Flags history's fix (cells wrap at spaces, free text anywhere), which the
  Phones page and a member's history took in phase 5, is the remedy, in phase 6's first unit
  (`IMPLEMENTATION_PLAN.md`, risk 14).

## What automated checks cannot prove

Automated tools find roughly a third of WCAG failures. Before each release and in phase 11:

- VoiceOver (iOS) and TalkBack (Android) walk-throughs of every workflow.
- Keyboard-only walk-through of every portal workflow.
- Text at 200% on the phone and browser zoom at 200% on the portal, with no loss of content.
- An outside audit before the pilot, and an accessibility conformance report (VPAT 2.5, WCAG edition) as a sales document.
