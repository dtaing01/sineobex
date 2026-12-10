# Review of the combined landing's documents (I1b-fix2, I1b-fix3, IF-keep, the method change)

Checkout: `docs-dry-wt` (detached at 33a97b4); diff `p6/land3/review-docs/landing-docs.diff` (427
lines) plus the two new files `reports/if-keep.md` and `bites/if-keep.json`. Read-only: nothing in
the checkout was changed.

Status: done (Dec 10). Fifteen findings: six wrong, six stale, two missing, one unclear.

## Findings


### RD-1 (wrong): the 200% skips are miscounted, and Sign in's Continue has no 200% run

- File: `docs/design/phase-6-orders-inventory-alerts.md:318` (2.3, "As built (IF-keep)", finding (1)).
- Quote: "This is the limit IF-ring's As built names; seven routes' cases and Sign in's Continue check only the focus at 200%."
- Problem: Sign in's Continue checks nothing at 200%: its case runs only Day and the fifth run. Of the
  seven route cases that skip the ring at 200%, Edit details' Keep street name checks the focus and
  TalkBack's node, and skips only the ring, for another cause: its row grows round its button, and no
  line goes in above it. Only six check the focus alone.
- Evidence: `apps/mobile/test/features/app_flow_test.dart:169-173` ("Not at 200% text", `for (final
  run in [runs.first, runs[4]])`); `apps/mobile/test/features/patients/intake_screen_edit_test.dart:86-93`
  (same focus node, same TalkBack node, then `if (run.scale == 1) expectRinged`); the IF-keep
  verification's F2 (`verify-ifkeep/verify.md:51-64`: "The unit's own case leaves 200% out").
- Fix: replace with "This is the limit IF-ring's As built names. At 200% text six routes' cases
  check only that the focus stayed on the control, and Edit details' Keep street name the focus and
  TalkBack's node, skipping the ring there (its row grows round its button); Sign in's Continue has
  no 200% run."

### RD-2 (missing): IF-keep's As built doesn't route the busy question, nor record the limits IF-keep-fix leaves to it

- File: `docs/design/phase-6-orders-inventory-alerts.md:318` (2.3, "As built (IF-keep)", last sentence).
- Quote: "The verification also asks whether a button drawn busy keeps its focus on a phone, where a frame can show it busy before a refusal comes back; the tests' fakes answer at once, so none has shown it."
- Problem: the sentence says nothing of where the question goes: IF-keep-fix takes it as its card C4,
  and no document says so. The verification's other question, Needs attention's unkeyed `Wrap` of
  card actions (for I4), is in the handoff's I4 bullet only. And IF-keep-fix's brief leaves three
  things "as limits for the design's As built" that no part of the design records:
  `group_field.dart`'s `FieldsInRow`, `grid_field.dart`'s cells (the report's open question 7) and
  the two for-loops left unkeyed as low risk (open question 8). A grep of the design for
  `FieldsInRow`, `grid_field` and `for-loop` finds nothing.
- Evidence: the IF-keep-fix brief (`p6/if-keep-fix/fix-part.md:169-184`, card C4; `:245-257`,
  "are limits for the design's As built"); `verify-ifkeep/verify.md:119-137` (its questions);
  `docs/plan/phase-6-orders-inventory-alerts/reports/if-keep.md:364-365` (open questions 7 and 8).
- Fix: replace with "The verification also asks whether a button drawn busy keeps its focus on a
  phone, where a frame can show it busy before a refusal comes back; the tests' fakes answer at
  once, so none has shown it, and IF-keep-fix takes that too (its card C4). Needs attention's card
  actions, a `Wrap` of buttons in `needs_attention_screen.dart`, carry no keys: no way was found for
  one to go in above another, and I4-needs-attention keys them if it adds one that can. Left
  unkeyed, as limits: `group_field.dart`'s `FieldsInRow` wraps each field of a row group in an
  unkeyed `SizedBox`, safe only while no row group has a conditional field (none of the five
  shipped has one, and the portal doesn't author `showWhen`); `grid_field.dart` switches between a
  Column and a Row at a width and remakes its cells; and two for-loops judged low risk,
  `intake_screen.dart`'s things to fix (changed only at Save) and `problem_field.dart`'s matches
  (changed as the box above them is typed in, or once when the code list loads)."

### RD-3 (wrong): F1 told "for every kind"; a visit's field gets no notice

- File: `docs/design/phase-6-orders-inventory-alerts.md:599` (6.4, "As built (I1b-fix2)").
- Quote: "F1: a reject of a handed-over change the chart already held told its sender it wasn't applied, for every kind and on both sides, and an order's notice would invite a second order of the same thing."
- Problem: the verification's own table gives a visit's field "No notice", and the correction's
  notice was read from the code, not probed. "For every kind" overstates F1.
- Evidence: `verify-i1b-fix2/verify.md:33-40` (the table: "Correction | `correction_not_applied`, by
  reading the code; not probed"; "Visit field | No notice").
- Fix: replace with "F1: a reject of a handed-over change the chart already held told its sender it
  wasn't applied, on both sides, for every kind with a not-applied notice (an order, an alert's
  end, a flag change and a Complete, probed; a correction, by the code; a visit's field has none),
  and an order's notice would invite a second order of the same thing."

### RD-4 (unclear): "the two sides agree on every case", while their decisions differ

- File: `docs/design/phase-6-orders-inventory-alerts.md:601` (6.4, "As built (I1b-fix3)").
- Quote: "and the two sides agree on every case."
- Problem: the verification found the API and the test server alike on every hand-over cell, but
  different in decisions on 98 cells and more (its L2), as the same paragraph's last limit says. "Every
  case" reads as every cell, decisions included, and contradicts that limit.
- Evidence: `verify-i1b-fix3/verify.md:81-84` ("agree on every hand-over cell ... their differences
  are all in decisions, see Limits"); `:52-57` (L2).
- Fix: replace with "and the two sides answer every hand-over alike (their decisions differ only
  where the limits below say)."

### RD-5 (missing): I1b-fix3's limits leave out part of L2, and L3

- File: `docs/design/phase-6-orders-inventory-alerts.md:601` (6.4, "As built (I1b-fix3)", last limit).
- Quote: "where another phone, person or team holds a receipt under the ID, which no phone reaches, they answer otherwise than the route, as before the round."
- Problem: L2 also covers the cells where this phone's own accepted receipt is for another record
  (a void's and an alert's end's). L3 is not recorded at all: the race the paragraph lists under "No
  route it tried" was run on the API alone, since the test server answers one request at a time,
  and the phone's test against the real API wasn't run.
- Evidence: `verify-i1b-fix3/verify.md:52-57` (L2: "and for `this/accepted/otherRecord` of a void and
  an alert's end"); `:58-61` (L3).
- Fix: replace with "where another phone, person or team holds a receipt under the ID, or this
  phone's own accepted receipt is for another record (a void's or an alert's end's), which no phone
  reaches, they answer otherwise than the route, as before the round. The races were run on the API
  alone, since the test server answers one request at a time, and the phone's test against the real
  API (`live_api_test.dart`, through `tools/live-sync.sh`) was not run; its one held change is a
  permission hold at a push, not a hand-over."

### RD-6 (stale): the handoff's I2 row still waits only for I1b, which landed Dec 9

- File: `docs/plan/phase-6-orders-inventory-alerts/README.md:55` (the I2 row's State).
- Quote: "Brief drafted; not started. Starts once I1b has landed with CI green"
- Problem: I1b landed on Dec 9. The landing removed the line that said I1b-fix2 lands before I2
  starts, so the row now reads as though I2 could have started on Dec 9, while it waits for this
  landing: its brief now reads the second and third rounds' reports.
- Evidence: `landing-docs.diff`, the README hunk at `@@ -76`: removed "I1b-fix2 lands before I2
  starts"; `docs/plan/phase-6-orders-inventory-alerts/units/i2.md:13-17, 41`.
- Fix: replace with "Brief drafted; not started. Starts once this landing (I1b's second and third
  fix rounds, with IF-keep) is on the PR branch with CI green".

### RD-7 (stale): the bites index says its files were all committed by the coordinator, and builders' only from I2 on

- File: `docs/plan/phase-6-orders-inventory-alerts/bites/README.md:14-17`.
- Quote: "From I2 on, a builder's commits carry its own file here, `<unit>.json`, and a fix round's carry `<unit>-fix.json` (`docs/plan/templates/unit-brief.md`, "Commits and backups"), so the file lands with its unit and a stop never loses it. The files below were committed by the coordinator, each at its unit's landing."
- Problem: `i1b-fix2.json` and `i1b-fix3.json`, now rows of the table below, were committed by their
  builders, in `a540f92` and `6c34c7f`, before I2. Only the others (`if-keep.json` among them) were
  committed by the coordinator.
- Evidence: `git log --diff-filter=A 24ceb45..33a97b4 -- docs/plan/phase-6-orders-inventory-alerts/`
  gives `a540f92` (adds `bites/i1b-fix2.json`, `reports/i1b-fix2.md`) and `6c34c7f` (adds
  `bites/i1b-fix3.json`, `reports/i1b-fix3.md`); `if-keep.json` is untracked, for the landing commit.
- Fix: replace with "From I1b's second fix round on, a builder's commits carry its own file here,
  named for its unit or round (`<unit>.json`, `i1b-fix2.json`) (`docs/plan/templates/unit-brief.md`,
  "Commits and backups"), so the file lands with its unit and a stop never loses it. `i1b-fix2.json`
  and `i1b-fix3.json` came that way; the coordinator committed the others, each at its unit's
  landing."

### RD-8 (stale): the handoff puts builders' copies "From I2 on"

- File: `docs/plan/phase-6-orders-inventory-alerts/README.md:32-34` ("Reports and bites"); also `:27`.
- Quote: "From I2 on, a builder's commits carry copies of its report and bites file, as `reports/<unit>.md` and `bites/<unit>.json` here, so they travel with its backup branch and land with the unit."
- Problem: I1b-fix2's and I1b-fix3's builders already did so (`a540f92`, `6c34c7f`), and IF-keep's
  report and bites file land here too, added by the coordinator. Line 27's "the reports and bites
  files of the units built before I2" keeps the same old boundary.
- Evidence: as RD-7; `reports/if-keep.md` and `bites/if-keep.json` are new in this landing.
- Fix: replace with "From I1b's second fix round on, a builder's commits carry copies of its report
  and bites file, as `reports/<unit>.md` and `bites/<unit>.json` here, so they travel with its
  backup branch and land with the unit; IF-keep's, built before, were added by the coordinator at
  its landing." On line 27, "the units built before I2" becomes "the units built before I1b's second
  fix round".

### RD-9 (wrong): risk 15 reads as closed; the Referrals form and the 200% case are not

- File: `IMPLEMENTATION_PLAN.md:506` (risk 15).
- Quote: "Since IF-keep (Dec 10), a control keeps its focus when a line or a row goes in above it in a list, and every screen's test checks that its row is keyed."
- Problem: the Referrals sheet's Add referral form is left unkeyed and still loses its focus and the
  Details being typed; the check leaves out every list in its file (the Add referral sheet's too);
  and at 200% text a kept control can end out of sight, with no ring and no TalkBack node. The phase
  6 row of the same plan says the verification left these to a fix round; the risk says nothing of
  them.
- Evidence: `apps/mobile/test/helpers/app_harness.dart:228-240` (`_leftUnkeyed`); the design's 2.3,
  "As built (IF-keep)", (1) to (3) (line 318); `IMPLEMENTATION_PLAN.md:265`.
- Fix: replace with "Since IF-keep (Dec 10), a control keeps its focus when a line or a row goes in
  above it in a list, and every screen's test checks that its row is keyed, but for what its fix
  round, IF-keep-fix, takes: the Referrals sheet's Add referral form, left unkeyed and out of the
  check, and a control pushed out of sight at 200% text (phase 6's design 2.3, "As built
  (IF-keep)")."

### RD-10 (stale): the plan still counts 95 cards; the design counts 96 since IF-keep

- File: `IMPLEMENTATION_PLAN.md:265` (phase 6's row).
- Quote: "Its card list is 95 cards (T 27, R 36, X 32, no S) in nine waves"
- Problem: the design counts 96 (R 37): wave 2's ring rounds added IF-keep, the card this landing
  lands. The same row now reports IF-keep landed.
- Evidence: `docs/design/phase-6-orders-inventory-alerts.md:1045` ("Count: 96 cards: T 27, R 37, X
  32, and no S. ... Wave 2's ring rounds added IF-keep.").
- Fix: replace with "Its card list is 96 cards (T 27, R 37, X 32, no S; wave 2's ring rounds added
  IF-keep) in nine waves".

### RD-11 (stale): the wave table says IF-keep lands in a push of its own

- File: `docs/design/phase-6-orders-inventory-alerts.md:818` (13.1, wave 3's row).
- Quote: "it lands in a push of its own too."
- Problem: IF-keep lands with I1b's second and third fix rounds, in one push, as the Status table,
  the plan's row and the handoff now say.
- Evidence: the design's Status IF row (line 18: "IF-keep landed with I1b's last two fix rounds (Dec
  10)"); `docs/plan/phase-6-orders-inventory-alerts/README.md:53`. The two rounds' files and
  IF-keep's share none (`git diff --name-only 24ceb45 deddce8` against `deddce8 33a97b4`).
- Fix: replace with "it landed with I1b's second and third fix rounds, in one push (Dec 10), sharing
  no file with them."

### RD-12 (wrong): IF-keep's bites didn't run at `035df99`

- File: `docs/plan/phase-6-orders-inventory-alerts/bites/README.md:28` (the `if-keep.json` row).
- Quote: "At `035df99` (Dec 9), its code head before the landing: all 45 bit, in 47 test runs, by the unit's own runner, whose verdict rules are `tools/bites.mjs`'s."
- Problem: none ran at `035df99`. 42 ran at `e627b1d`, and the three `k-read-*` at `dae2182`, whose
  code the head keeps (`035df99` only adds a test).
- Evidence: `docs/plan/phase-6-orders-inventory-alerts/reports/if-keep.md:332-335`.
- Fix: replace with "Before the landing (Dec 9), all 45 bit, in 47 test runs, by the unit's own
  runner, whose verdict rules are `tools/bites.mjs`'s: 42 at `e627b1d` and the three `k-read-*` at
  `dae2182`, whose code its head, `035df99`, keeps (it adds only a test)."

### RD-13 (wrong): the stopped builders' step counts

- File: `docs/plan/templates/unit-brief.md:117-118` ("Commits and backups").
- Quote: "two of phase 6's builders were stopped after 150 and 233 steps with nothing committed."
- Problem: I0-words' builder was stopped after 152 steps, not 150 (I1b-fix3's after 233; both with
  nothing committed).
- Evidence: the continuation prefaces, `p6/i0-words/cont/preamble.md:3` ("stopped on Dec 9 at 23:31
  UTC by a usage limit, after 152 steps ... Nothing was committed") and
  `p6/i1b-fix3/cont/preamble.md:3` ("after 233 steps ... nothing was committed").
- Fix: replace with "two of phase 6's builders were stopped after 152 and 233 steps with nothing
  committed."

### RD-14 (wrong): the accessibility page says every such row is keyed and checked, with no exemption

- File: `docs/compliance/accessibility.md:72-74`.
- Quote: "Since phase 6's IF-keep (Dec 10), every list row a line or a row can go in above is keyed by its role or its record, so the control keeps both focuses, and every screen's test fails a Tab stop in an unkeyed list row."
- Problem: the Referrals sheet's Add referral form is such a row, left unkeyed, and the check leaves
  out every list in its file, the Add referral sheet's included (the verification's F4). The page's
  "Left for its fix round" names the form's lost focus but not the exemption, which the plan's row
  and the design list as the fourth finding.
- Evidence: `apps/mobile/test/helpers/app_harness.dart:228-240`; the design's 2.3, "As built
  (IF-keep)", (2) and (3); `IMPLEMENTATION_PLAN.md:265` ("the check's exemption").
- Fix: replace with "Since phase 6's IF-keep (Dec 10), every list row a line or a row can go in
  above is keyed by its role or its record but one, the Referrals sheet's Add referral form, so the
  control keeps both focuses, and every screen's test fails a Tab stop in an unkeyed list row, but
  in that form's file, which the check leaves out until its fix round."

### RD-15 (stale): a standing rule still says IF-keep is to make the check

- File: `docs/plan/standing-rules.md:154` ("Keep the focus on the control a person pressed"). The
  landing doesn't change this file; it makes the line stale.
- Quote: "phase 6's IF-keep is to make `expectGuidelines` check them."
- Problem: IF-keep landed: `expectGuidelines` ends with `expectRowsKeyed`, and a builder list finds a
  moved row by its key. Every later unit reads this file as its rules.
- Evidence: `apps/mobile/test/helpers/app_harness.dart` (`expectGuidelines` ends with
  `expectRowsKeyed()`); `apps/mobile/lib/features/sync/needs_attention_screen.dart:210`
  (`findItemIndexCallback`).
- Fix: replace with "since phase 6's IF-keep, `expectGuidelines` checks them (`expectRowsKeyed` in
  `apps/mobile/test/helpers/app_harness.dart`), failing a Tab stop in an unkeyed list row and a
  builder list with no index callback (`findItemIndexCallback`, as Needs attention's has)."

## What held

- `git diff --check` in the checkout exits 0; the two new files have no trailing space or CR.
- `node tools/decisions-check.mjs`: 375 markers clean (115 naming their row, 260 by rule), exit 0.
- `node tools/phi-guard.mjs`: 1304 files clean, exit 0. It reads tracked files only, so its rules
  (`scanFixture`, `scanSource`) were run on the two untracked files: no findings; `if-keep.json` parses.
- No scratch path (`/tmp/claude-0`, `/home/user`) in any changed or new file (the one hit,
  `tools/test/fill-brief.test.mjs:142`, is an existing fixture); no model names; no patient details.
- H1 as written matches the code: `mayChange` in `patient-alert.ts` by `alertShown`
  (`banners.ts`: not sensitive, the author, or the sensitive projection), its BM-96 marker, and the
  test server's set path alike.
- N-1 as written matches the code: the test server's `acceptHeld` answers 409 `already_applied` and
  writes nothing when the receipt is accepted, as `review.ts`'s decide route does (829-833, PL-36's
  marker); a decision after an accept fails a test there by design (B-4).
- R1 as written matches `uploadQuarantine` in `devices.ts`: this phone's own receipt, accepted, the
  same change and the same hash, answered `recorded` with the stored hash, no item, event or cap;
  the test server's hand-over alike; the phone counts it handed over with its own hash (D147).
- D136, D137, D145, D147, D160 and D166 say what each citation needs; the D160 and D166 additions
  match the code.
- Counts match the reports and git: 36 H1 cells; N-1 over an order, an alert's end, a flag change
  and a visit's field; 217 cells with 8 changed; 6 commits (4 and 2) ending `deddce8`; IF-keep's 28
  ending `33a97b4`; 32 files under `lib/features`, 59 in all (+2502 -93).
- IF-keep's code claims hold: `addendum.add`, `summary.saveAndClose`, Needs attention's
  `findItemIndexCallback`, `expectRowsKeyed`'s rules (no shared key, a builder list's index callback,
  a nested list keyed at its outer row, Flutter's own lists left out), the one `_leftUnkeyed`
  exemption, Home's keep-alive, `pumpField.child`.
- Bites: 4, 10, 45 and 192 entries, as the index says; at `33a97b4` I1b-fix2's 4, I1b-fix3's 10
  and IF-keep's 45 all bit (the run outputs); the two re-pointed wave 2 entries keep their tests and
  say why (`repointed`).
- I1b-fix2's stale lines are all dealt with (5.5, 6.2, 6.3, 11 #28, the BM-96 row and marker,
  PL-36), and I1b-fix3's (6.4's I1b paragraph, PL-36; `sync_engine.dart:713`'s comment is code, in
  C5).
- IF-keep's report's stale design lines are all dealt with: the Status heading, IF-ring's limits
  with the caret's throw in "As built (IF-keep)", section 8's rule, 13.2's helper line, 13.4's
  IF-keep row, I5-home's row.
- Routing is stated: V3-1 to IF-keep-fix's C5 (design, handoff); IF-keep's F2 to F5 to IF-keep-fix
  (design Status and As built, plan, handoff); I1b-fix2's two phone questions and its open question
  3 to I4 (design, handoff); IF-keep's question 1 to I4 (handoff).
- Every changed table row keeps its table's column count (the design's Status, D-rows, section 11
  and 13.4; the handoff; the bites index; the decisions rows).
- The method change reads the same in `agent-units.md`, `continuation.md` and `unit-brief.md`;
  `review.md` and `verify.md` add the same tool-rule sentence; the unit brief's report paragraph
  matches what the coordinator did for IF-keep's report.
- `access-policy.md`'s alert-end sentence matches BM-96, D137, 6.2 and the code; I2's brief reads
  the two rounds' reports, as the handoff's I2 bullet says.
