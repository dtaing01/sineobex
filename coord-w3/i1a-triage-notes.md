# I1a: the coordinator's first notes on its build report (before the reviews)

Read S/p6/reports/i1a.md at 0b60235 (14 commits on 58147c9). All 17 cards done; 299 bites pass.

## Must settle before I1a lands

1. **The API suite is red without one line.** `services/api/test/patients-charts.test.ts`'s two
   CHART_TABLES cases fail once 0030 adds `patient_alerts`.
   - The registry (`services/api/src/patients/charts.ts`, CHART_TABLES) is a classification only:
     nothing iterates it; the schema test makes each patient_id table be classified.
   - The table lands in I1a, so its registration does too. The coordinator adds
     `patient_alerts: 'group'` with a comment at landing, taking the line from I1-alert-entity (I1b).
   - Update the design: the I1-alert-entity card and 4.4's "Where", in the docs commit.
2. **The portal's update review after the platform marks.** Six items are at version 2 with
   `sensitivity`. The unit did not run the portal e2e.
   - `presets-pages.spec.ts`'s comment ("the platform ships version 1 of every entry") is now false.
   - Its Pregnancy test case meets a version 2 on offer, with an unlabelled "sensitivity" row.
   - Local CI runs the e2e: see what fails.
   - Weigh adding FIELD_LABELS for `sensitivity` and `allergenTerms` (`review.ts`) at landing (from
     I6-preset-fields) against leaving a raw key in the preview until wave 7.
3. **CO-19's and BM-103's Default cells.** They still say "Chosen, not yet built (phase 6)". The
   data and the rule are built: update the cells at landing (decisions-check).

## Departures to accept, with their stale design lines (docs commit)

- `guard_stock_balance` refuses a direct balance write. That is stricter than the sum check: accept.
  Stale lines: 4.2 l.361, 12 l.677, card l.889.
- Preset fields are optional with no default filled in: evidence-based (no_change, the audit, the
  review's row count). Accept. Stale lines: l.275, l.389, l.843, l.894; l.391 (RISING_FIELDS).
- `chartBanners` takes `now`, not `today` (TM-37): accept. Stale line: l.479.
- `patientAlertShown` lives in `alerts/banners.ts`: accept. Stale lines: l.495, l.547.
- Vectors carry `answeredBy`: accept.
- The lowering cases are in `preset-rules.json`: accept. Stale line: l.893.
- A CHW is offered OTC items hidden, not disabled (5.1 l.419 vs its first rule; BM-63): accepted.
  `services/api/src/auth/permissions.ts` gives `chw` `chartMedical: false` and `student`
  `chartMedical: true`. 5.1's first rule lists a Medical item only to `chartMedical`, and its own
  next sentence offers a CHW Non-Medical items only. Fix l.419: a student is offered OTC items
  disabled; a CHW, who charts no Medical note, is offered none.

## Open questions to triage with the reviews

1. `patient_alerts.recorded_at` is unchecked against the receipt: design 4.4 asks for no check.
   Leave it, unless a review shows harm.
2. The `note_incomplete` plural wording: fine as copy.
3. Settled by item 1 above.
4. Non-Latin allergy text matches nothing, even raw-equal. A missed match is a missed hard stop:
   **safety**. Lean towards raw-equal text (after case folding) matching. See review B.
5. CHW hidden or disabled: settled above (hidden; the design's sentence is wrong).
6. Plurals and "latex-free": a clinical call, and BM-91 covers it ("by whole words; no drug-class
   dictionary"). BM-91 now has a build, but its default carries **no `PLAN-OPEN (BM-91)` marker** in
   `services/api/src/orders/allergy-check.ts` or `apps/mobile/lib/orders/allergy_check.dart`.
   - Fix round: add the markers.
   - Landing: BM-91's Default cell gains the consequences a clinician must see (a plural is another
     word; "latex-free" stops a latex allergy; text the normalization can't read), and its Where
     names the two files and the vectors.

Q4 in detail: `normalizeName` (D43, patients/normalize.ts) maps ASCII and the MAP's Latin letters,
and turns everything else to spaces. An allergy written "пенициллин" normalizes to null and matches
nothing, even against an item word written the same. A missed match is a missed hard stop; a false
match only asks for an override with a reason.
- Today the risk is low: platform items are English, and BM-103 gives no words.
- But a team that writes words in its patients' language meets it silently.
- The likely fix: a side that normalizes to nothing is compared by its case-folded, space-collapsed
  raw text, by the same whole-word runs. Do it in both readers, with vectors.
- Wait for review B (text edges are its lens) before choosing.
7. `presetsReader` moving: fine.
8. Duplicate allergy words: fine.
9. Server body comparison with defaults: I6's.
10. Settled by item 3 above.

## The reviews' triage (Dec 3, 11:40Z): fix round wphsr6qti (wf_19999858-3b0), brief p6/unit-i1a-fix.md

Sent to the fix round (cards F1 to F12): RB-1 (blocker), RB-8 (the as-written reading; settles Q4 above:
matching as written, case aside per code point, marks dropped, beside the normalized reading), RB-2,
RB-3, RB-5, B's questions 2 and 5, A1 (major), A2, A3, A4, A6, A5 (comment only), A's questions 1, 3
and 4, the BM-91 markers (Q6 above), CHART_TABLES (item 1 above), the portal's labels and e2e (item 2).

Left for the coordinator's docs commit at landing:
- RB-4 (CHW offered OTC hidden): lines 419 and 276, as in the departures above.
- RB-6: section 9 gives "{n} notes are waiting to be finished."
- RB-7: the readings in 5.5 and 5.3, as the vector notes word them (order within a kind, the tie, 168
  hours not new, a result after now new, a voided result no banner; what a number is).
- A's question 6: 4.2's sentence and 0028's comment name `not_carried` among the rows that start a
  balance uncarried (the comment is the fix round's file: check it said so; else the docs line only).
- A5: the design's "caught by the sum check" lines stay; the report's "refused" proposal withdrawn.
- 4.3: `note_id` "set whenever `map_id` is, and kept when an unknown `mapId` is stored null";
  6.1: an unknown `bundleId` is stored null with its version; an unknown `mapId` keeps its note.
- 4.5: `dedupe_key`'s shape and `last_error`'s list.
- 4.2/5.2: the ties F7 holds (absorbed opposite, a dispense at its order's place and quantity, a void
  only of a voided order, an alert's opener and closer at its line and its outing the opener's).
- 5.4 and risk 7: both readings; BM-91's Default gains what the check can't see; its Where (the unit's).
- CO-19's and BM-103's Default cells "built" (item 3 above).
- 5.3's row l.479 `today` → `now` (B's question 7).

Lines for later units' cards (13.4), at landing:
- I1-order-entity (I1b): keep `noteId` when `mapId` is unknown; null `bundleVersion` with an unknown
  `bundleId`; the wire schema refuses a repeated allergy ID and holds `bundleId`/`bundleVersion` both or
  neither; clamp `ordered_at` and `voided_at` to the receipt as `patient-flag-change.ts:110` does
  (A's question 2), so the void's movement meets its receipt check; never `on conflict (id)` (A's
  question 8: a create whose id another team holds is a plain-insert class 23 rejection); compare
  override IDs lower-cased, or have the wire schema refuse upper case (B's question 1).
- I1-read-rule: `fromNote` keyed on `note_id`; `viewSensitive` may be the key (F1 made the function
  ask `readsMedical` beside it).
- I2: write what F7's guard holds; an alert's outing is its opener's; a location gets a guard if any
  route but the owner's update changes one (A's question 5); never `on conflict (id)`.
- I3: `queuePush` writes `<userId>:<messageKey>:<YYYY-MM-DDTHH UTC>`; the drain writes only listed
  `last_error` codes; a new code is a new migration.

Stays as designed, to the As built as limits or readings:
- `patient_alerts.recorded_at` unchecked (A's question 7, B's question 6): a phone whose clock ran
  ahead orders its alert first within its kind until the clock passes it.
- The short-side rule counts the normalized side's characters, spaces included (B's question 4).
- Primary keys on `id` alone, as 0024's (A's question 8).

## Landing rehearsal (Dec 3, ~15:20Z)

- Fix round resumed after the usage limit: wcfkaoyop (wf_7d43b3ca-646), preface S/p6/resume/i1a-fix-preface.md. F1 to F11 were
  committed at 51ca359 (pushed to claude/p6-wip-i1a); F11's report section, F12 and the report's tail were left.
- docs-i1a.py drafted (S/p6/docs-i1a.py; env W2_DATE, DATE, BITES, VERIFY). It also fixes 0028's balance-trigger comment
  (A's question 6: a row an item no longer carried makes starts not carried): commit that file on its own.
- Rehearsed at c509508 + docs-w2.py (brackets dropped) + cherry-pick 58147c9..51ca359: all 25 picks clean (no hand merge of
  decisions-for-review.md needed), every docs-i1a.py match found once, decisions-check (363 markers) and phi-guard clean,
  `git diff --check` clean. Three drafted passages left: the I1 Status row's findings, the As built's "They found …", the
  plan row's. Re-run the rehearsal if the fix round adds commits that touch the design's or decisions' lines.

## The PR description for I1a (Dec 3, ~15:45Z)

- `p6/prw3/pr-body-w3.py` is drafted: run it on the description GitHub holds after wave 2's push, with
  BEFORE = `p6/counts-w2.json` and COUNTS = I1a's head's counts. Chain dry run (wave 2's script on
  `body-now.md`, then this one): 55,980 characters.
- Every claim in I1a's block was checked against `51ca359` and the two reviews: the five migrations'
  tables, the constraint names F7 added and what each refuses, the outbox's columns, the three item
  fields, the six platform items marked sensitive, which vector files each side's tests read (push
  sentences: the API alone), review A's walk (1,658 movements), RB-1, RB-8 (Japanese, the review's
  example; the normalization keeps ASCII and the Latin fold table only) and A1.
- One drafted passage left: "Of the other eleven, seven are fixed (A2, A3, A4, A6, RB-2, RB-3, RB-5) …
  Four were words (A5's comment; RB-4, RB-6, RB-7 in the design)". Settle it against the fix report's
  findings table.
- At landing, check whether I1a added rows to `docs/decisions-for-review.md`: the line "What needs a
  person: 39 new rows" counts phase 6's rows.
- The same script condenses phase 5's per-unit test notes (12,216 characters) into one paragraph, every
  claim checked against the notes it replaces, and corrects the headline: "every confirmed finding is
  fixed by a test" was never true of phase 5 (P0 settled four points in its documents, CO-14 is
  counsel's), so it now says each fix comes with a test that fails without it.
- Wave 2's script now ends the description as the session's attribution asks (robot line, blank line,
  session link); it ended with the session link and a "Generated by" rule before.
- Room left after I1a: about 9.5 KB. The next lever, when the description nears 60 KB: phase 5's "Where
  it is" (lines 93 to 118 of wave 2's description, about 8.7 KB). A draft is in `p6/prw3/p5-where.md`
  (written Dec 3, 07:37); check every claim before using it.
