# I0-words: one rule for the portal's tables (plan risk 14)

Unit I0-words of phase 6 (`docs/design/phase-6-orders-inventory-alerts.md`, 13.4 "I0-words"; 2.3 row
14; section 8's paragraph on every list being a `STACKED_TABLE`). Branch `p6/i0-words`, worktree
`/home/user/sineobex/.claude/worktrees/p6-i0-words`, base `24ceb45cbab21e0c798d23e22efd40b65ce74e16`
(the PR branch's head as pushed, with I1b landed). Backup branch `claude/p6-wip-i0-words`.

## Where this stands

Done, cards 1 to 5, as of the last commit below. A first agent wrote cards 1 and 2 (the rule and
the moves), card 4 (`expectTableWords`) and most of card 5's cases, and was stopped on Dec 9 at
23:31 UTC by a usage limit after 152 steps, with nothing committed and nothing run. A second agent
(this report's writer from here on) took the work over on Dec 10 at 01:50 UTC: it judged the
uncommitted work, ran it, measured, and committed card by card.

- Cards 1 and 2 (the rule and the moves): `3ceee3d`, once the three moved tables' specs passed
  unchanged ("Checks so far").
- Card 4 (`expectTableWords`, with 960 px: Departures) and a fourth stacking width, 1280 px:
  `336987d`.
- Card 3, measured in three runs ("Measuring card 3"), each table's choice in "Card 3, table by
  table", and each page committed with its case (card 5): `0abdd45` (the moved tables' reasons),
  `0a6b950` (Patients), `a02685d` (a patient's page), `e9df0cb` (a chart's history), `78b20ea`
  (duplicates), `625cd9e` and `d62ee88` (the co-sign and attestation queues), `201d220` (Notes not
  complete).
- Card 5's old-rule runs: every new case fails with `overflow-wrap: anywhere` back on the cells
  ("Card 5: each new case with the old rule").
- The whole local CI ran once on the last code commit ("Checks so far").

## Commits

Listed in each copy as of the commit before it; the last copy lists them all.

- `3ceee3d1538d46a9bcab5cc0328e0e12bae14c1a` Keep a table's short words whole: one rule for the portal's stacked tables
- `336987d602521d9973fc63874d900eeb80d350cb` Check a stacked table's words where its columns have least room; stack up to 1280 px
- `0abdd45d7eeaf545686290a6a8fb59073bdb3e77` Say at the Phones and a member's history tables why they are drawn as they are
- `0a6b950c4c3d2f71e53d4dda4e0312727f9d165a` Patients: stack the search results below 800 px; a case with long places and descriptions
- `a02685d0b31d210fd03d56b81274d37dabbad2f3` A patient's page: the Flags history stacked below 1280 px, the allergies below 800 px
- `e9df0cbb3f63419849eb3c4a3a8587205ef4549e` A chart's history: stack below 1280 px; a case with long old and new values
- `78b20ea6766c626688005afecd03de6f105808f8` Duplicates: only a pair's typed fields wrap anywhere; cases for the queue and a pair
- `625cd9e040a5f4941af0e0ca684d422b29a8f616` Co-sign and attestation queues: cases with a long name beside the notes' lines
- `201d2209af5f3e6667207bb5fc30ebdce20f26fb` Notes not complete: a case with a long name
- `d62ee884dc4b2440a594791f82c08a275fe69d28` Co-sign and attestation queues: a name with one long word, so the cases fail with the old rule

## The earlier agent's work, as found (Dec 10, 01:50 UTC)

Uncommitted, file by file; none of it had run in a browser, and only prettier had run on the specs:

- `apps/portal/src/components/SideBySide.module.css` (+104 lines) and `SideBySide.tsx` (+29): the
  rule (card 1), the classes it exports and its doc comment.
- The moves (card 2): `apps/portal/src/app/(app)/patients/patients.module.css` (its `.stack` taken
  out), `apps/portal/src/app/(app)/patients/[patientId]/FlagsPanel.module.css` (its history remedy
  taken out) and `FlagsPanel.tsx`, `apps/portal/src/app/(app)/team/devices/devices.module.css`
  (deleted, the deletion staged) and `team/devices/page.tsx`,
  `apps/portal/src/app/(app)/team/members/members.module.css` (its `.history` taken out) and
  `team/members/[membershipId]/page.tsx`, `patients/SearchForm.tsx`, `patients/[patientId]/page.tsx`,
  `apps/portal/src/components/FieldHistory.tsx` and `team/duplicates/page.tsx`.
- Not yet touched from the unit's list: `team/cosign/SignatureQueue.tsx`,
  `team/incomplete-notes/page.tsx`, `team/members/page.tsx`, `team/duplicates/[pairId]/page.tsx`,
  `team/attestation/page.tsx`, `team/cosign/page.tsx`, `patients/[patientId]/history/page.tsx` and
  `patients/page.tsx`.
- `apps/portal/e2e/helpers.ts`: `expectTableWords` at 640, 800, 960, 1024 and 1280 px (960 is not in
  the brief: see Departures).
- New cases (card 5), written but never run: `duplicates.spec.ts` (the queue and a pair, with a
  `longPair()` helper), `attestation.spec.ts` (two queue cases), `patients.spec.ts`,
  `patient-flags.spec.ts`, `encounters.spec.ts` (Notes not complete) and `corrections.spec.ts` (a
  patient's history). Its last typecheck pointed `tsc` at `e2e`, which has no tsconfig of its own, and
  failed; the specs' types had not been checked.
- Probes in `<work>/i0-words/probes/` (`css-static.mjs`, `css-static2.mjs`, `css-static3.mjs`):
  static Chromium layouts of the wrapping rules. `<work>/i0-words/run-spec.sh` runs specs from a
  worktree under the lock.

## Judging the uncommitted work (Dec 10)

Read whole against cards 1 to 5 and "What must keep working". Kept, with what follows from the runs
below. What the static probes show, re-run on Dec 10:

- A cell that wraps at spaces (`break-word`) keeps its longest word as its column's narrowest width,
  so in columns a short word is never split; a cell that wraps anywhere gives that width up, which
  is why one long value could squeeze every other column (`css-static.mjs`: anywhere everywhere
  gives the short columns 82 and 57 px, break-word 100 and 103 px).
- A word longer than its table in a `break-word` cell widens the table in columns (a 300-character
  word: 2410 px), but not when the table is stacked (600 px). So a cell of typed text that may be
  one long word must be `FREE_TEXT`; `max-width` on a cell does not cap it (`css-static3.mjs`: 658 px
  in a 400 px table).
- A table drawn as a block wraps its caption in an anonymous table box as narrow as its longest
  word (52 px); with the caption a block too it runs the table's width (600 px). Hence
  `.stacked > caption` in each stacked block.

The types: the portal's `tsconfig.json` includes `**/*.ts`, so `pnpm -s typecheck` from the root
checks `e2e` (16 files listed by `tsc --listFilesOnly`).

## Measuring card 3

The probe (`<work>/i0-words/probes/measure.ts`, run by `<work>/i0-words/measure-run.sh` under the
lock) takes each new case as written, with `expectTableWords` swapped for a sweep: from 600 to
1440 px in steps of 8 px (and 640, 800, 960, 1024, 1280), plain and with text spacing, it records
every word that `tableWordsSplit` would report (with its table, its column, its width and the
line's), whether the page scrolls sideways, and each table's column widths at the five checked
widths. From the second run it sweeps twice: as the page draws its tables, and with each table's
stacking width class taken off, so that every table is in columns from 640 px; the second sweep is
the one that chooses a table's width. The probe and its copies of the specs never go in the
repository (`zz-probe-*`, removed on exit).

### First run (m1, Dec 10 02:01 UTC), with the earlier agent's data

Desktop project, under the lock, 8 cases (`<work>/i0-words/logs/m1.jsonl`; summary by
`<work>/i0-words/tools/summarize.mjs`). What it showed:

- The co-sign and attestation queues and Notes not complete: no word split and no sideways scroll
  at any width from 600 to 1440 px, plain or with text spacing, at 640 px's default.
- The duplicates queue: no short word split anywhere. Only the case's pasted word (95 characters)
  split, from 896 px plain and 1328 px with spacing, where it fits a line of the table: the data
  was not testing what it meant to (below).
- Patients (search results), in columns from 640 px: with text spacing, Usually found (free text)
  split "overpass", "evenings", "library" and "porch," from 640 to 696 px; nothing above.
- A chart's history, in columns from 640 px: plain, "otherwise" split at 640 px; with text spacing,
  the old and new values (free text) split "otherwise", "backpack", "recorded", "Thistlewood" and
  others up to 1000 px, among them at 960 to 1000 px, where the navigation's column leaves main
  narrower than at 800 px.
- A patient's page, the Flags history in columns from 640 px (its 1024 px class taken off): its
  columns' narrowest widths come to 701 px plain and 842 px with spacing (the time, kept whole, is
  187 and 239 px; the Entered in error button, whole, 183 and 221 px; the Why column, free text,
  49 and 51 px), so the page scrolled sideways up to 1032 px plain and 1176 px with spacing, and
  the Why column split "because:", "patient", "Entered", "outside" and others up to 1240 px with
  spacing: phase 5's VR6 split, still there with the Flags history's own remedy (stacked below
  1024 px). Stacked below 1024 px is not enough for that table.
- A duplicate pair: the page scrolled sideways from 600 to 1104 px plain (1296 px with spacing), by
  the width of the pasted word in the field note, which the pair page shows in a paragraph outside
  its table (see Open questions). The case's data moved the pasted word out of that note.
- Every case's pasted word (90 x's) fit a line of its table at 1440 px, so the free text cell's
  `anywhere` split it there and `expectReflowWithSpacing`'s own check at the page's width (1440 px)
  failed five cases. A pasted word must be wider than every line it is checked against (about
  1128 px at 1440 px) to show what "A word wider than its table still breaks" means: the cases now
  paste 150 to 160 characters (1289 px and more), within each field's limit.

### Second run (m2, Dec 10 02:23 UTC), the data corrected

The pasted words lengthened (150 x's in a reaction, a chart's place and a pair's place; 160 after
"Demo:" in a description and a place in the search results), each wider than any line it is
checked against; the pair's case keeps the pasted word out of its note for field staff (the queue's
case still pastes it, in a table cell). Provisional widths: Patients 800 px, a chart's history
1024 px, the Flags history 1280 px (a fourth width: see Departures). 8 cases, 6 passed and 2
failed, as below (`<work>/i0-words/logs/m2.jsonl`, `m2.log`):

- The co-sign and attestation queues, the duplicates queue (with the pasted note in its Notes) and
  Notes not complete: nothing at any width, plain or with text spacing. They stay stacked below
  640 px.
- Patients: as drawn (800 px), nothing. In columns from 640 px, Usually found still split
  "overpass" and "evenings" from 640 to 696 px with spacing: the narrowest width from which it
  passes is 704 px, rounded up to 800 px.
- A chart's history: in columns from 640 px, with spacing, the old value's words split from 640 to
  1024 px ("otherwise" up to 1024 px, "backpack" to 1008 px, "recorded" to 992 px), beside the
  new value's pasted word; as drawn at 1024 px, "otherwise" still split at 1024 px itself. The
  narrowest width from which it passes is 1032 px, rounded up to 1280 px.
- A patient's page: the Flags history as drawn (1280 px), nothing; in columns from 640 px, as m1
  (the page scrolled sideways up to 1176 px and the reason split up to 1240 px with spacing): it
  needs 1280 px. The allergies, stacked below 640 px, were wider than their panel from 640 to
  664 px with spacing (the page scrolled sideways by up to 25 px), and the reaction (free text)
  split "swelling", "trouble", "breathing" and "written" up to 696 px: the narrowest width from
  which they pass is 704 px, rounded up to 800 px.
- A duplicate pair, stacked below 640 px, every value free text: with spacing, Record B split the
  names "Thistlewood" (640 to 648 px) and "Bartholomew" (640 to 680 px). The rule's own doc says
  names keep their words whole: only the pair's typed fields (a description, a place, a living
  situation) are free text now, every other row wraps at spaces.

### Third run (m3, Dec 10 02:26 UTC), the widths chosen

The widths and free-text cells below, as built (a chart's history stacked below 1280 px, the pair's
free text by row). 8 cases, 8 passed in 52.9 s, exit 0 (`<work>/i0-words/logs/m3.jsonl`, `m3.log`):

- As drawn, every case: no word split and no sideways scroll at any width from 600 to 1440 px,
  plain or with text spacing: the co-sign and attestation queues, a chart's history, the duplicates
  queue, a duplicate pair, Notes not complete, a patient's page (the Flags history and the
  allergies) and the search results.
- In columns from 640 px (each table's width class taken off), as m2: the search results split
  "overpass" and "evenings" from 640 to 696 px with spacing; a chart's history split the old and
  new values' words up to 1024 px with spacing ("otherwise" at 672 to 1024 px, "backpack" at 640
  to 1008 px, "recorded" at 712 to 992 px, the surname "Xnwveq" at 680 to 704 px) and up to 664 px
  plain; the Flags history made the page scroll sideways up to 1176 px with spacing (1032 px plain)
  and split the reason's words up to 1240 px (1080 px plain). With both of the patient page's
  classes taken off, the Flags history widens the panel, so the allergies' own measure is m2's,
  where the Flags history was stacked.

## Card 3, table by table

Each table's width is the narrowest from which its case passes in columns with text spacing,
rounded up to 640, 800, 1024 or 1280 px; each page says why where the table is drawn.

| Table (file) | Stacked below | Free text (wraps anywhere) | Whole values | Measured |
|---|---|---|---|---|
| Search results (`patients/SearchForm.tsx`) | 800 px (was 640) | a description under the name, Usually found | none | splits to 696 px with spacing (m2, m3) |
| Flags history (`patients/[patientId]/FlagsPanel.tsx`) | 1280 px (was 1024, its own remedy) | Why | the time; Entered in error | sideways scroll to 1176 px, splits to 1240 px with spacing (m1 to m3) |
| Allergies (`patients/[patientId]/page.tsx`) | 800 px (was 640) | Reaction | none | sideways scroll to 664 px, splits to 696 px with spacing (m2) |
| A chart's history (`components/FieldHistory.tsx`, on `patients/[patientId]/history`) | 1280 px (was 640) | Old value, New value | none | splits to 1024 px with spacing, past 960 px (m2, m3) |
| A duplicate pair (`components/SideBySide.tsx`) | 640 px | a description, a place, a living situation (by row) | none | nothing in columns once names are not free text (m3); with every value free text, names split to 680 px (m2) |
| Duplicates queue (`team/duplicates/page.tsx`) | 640 px | Notes | none | nothing (m1 to m3) |
| Co-sign and attestation queues (`team/cosign/SignatureQueue.tsx`) | 640 px | none | none | nothing (m1 to m3) |
| Notes not complete (`team/incomplete-notes/page.tsx`) | 640 px | none | none | nothing (m1 to m3) |
| Phones (`team/devices/page.tsx`, moved) | 800 px, as before | none | none | its own measure, carried from `devices.module.css` |
| A member's history (`team/members/[membershipId]/page.tsx`, moved) | 640 px | Reason | none | review R3's case, unchanged |
| Members (`team/members/page.tsx`) | 640 px | none | none | unchanged |

## Card 5: each new case with the old rule

`<work>/i0-words/bite-run.sh` copies a spec to `zz-bite-<spec>` (removed on exit) and, before each
call of `expectTableWords`, puts `overflow-wrap: anywhere` back on every table cell of main (on
these pages all the pattern's cells) with `!important`, then runs the new cases, desktop, under the
lock, on the build of the committed tree. The source is not touched. The stacking widths stay as
built: only the wrapping is the old rule's.

- bite1 (Dec 10, 02:43 UTC): not a bite. The old rule went in as a style element, which the
  portal's CSP refuses (`page.addStyleTag`: "violates the following Content Security Policy
  directive 'style-src'"), so all 7 that ran failed on that, before any check. The script now sets
  each cell's own style through the CSS object model, as `textSpacing` does.
- bite2 (02:44 UTC), the six cases of `patients`, `patient-flags`, `duplicates`, `encounters` and
  `corrections`: **6 failed**, each on `tableWordsSplit` at the first width its table is drawn in
  columns (`<work>/i0-words/logs/bite2.log`):
  - a chart's history, at 1280 px: 27 words split ("Usually", "Registered", "Allergies",
    "Preferred", "language", "situation", "(demo)" and others);
  - the duplicates queue, at 640 px: 12 ("Likely", "same", "person", "Nickname", "Possibly",
    "differently,");
  - a duplicate pair, at 640 px: 36 ("Photo", "Both", "blank", "Differs", "Legal", "Usually",
    "found", "Living", "situation", "Preferred", "language", "Recent", "encounters" and others);
  - Notes not complete, at 640 px: "Outreach";
  - a patient's page, at 800 px: 10 ("Severity", "Recorded", "sulfamethoxazole", "trimethoprim",
    "Medicine", "Severe", "2026");
  - the search results, at 800 px: names, "Last", "seen", "matched", "Junebug", "Gardener",
    "November" and others.
- bite3 and bite4 (02:45 UTC), the co-sign and attestation queues, each alone (the spec runs in
  serial mode, so a failure skips the cases after it): **both passed**: their data did not show
  the old rule's split. A name of four words gives its column a large share of the width, which
  kept every word whole even with `anywhere`; VR6 saw a name split beside the notes' lines. The
  cases' name is now the visit's name and one long word (`Lark <surname> Marigoldthistlewood`), so
  the notes' lines take the width under the old rule.
- bite5 and bite6 (02:47 UTC), the same two cases with that name: **both failed**, at 640 px,
  "Marigoldthistlewood" split (`<work>/i0-words/logs/bite5.log`, `bite6.log`). With the rule, the
  whole spec passes, desktop and narrow: 27 passed in 1.8 min (`whole2.log`).

## Checks so far

| Check | When | Exit |
|---|---|---|
| `pnpm -s typecheck` (root; the portal's includes `e2e`) | Dec 10, on the earlier agent's tree | 0 |
| `pnpm -s lint` | same | 0 |
| `pnpm -s format:check` | same | 0 |
| `pnpm -s --filter @sineobex/portal test` | same: 56 files, 603 tests passed | 0 |
| The moved tables' specs, unchanged, under the lock: `patient-flags.spec.ts`, `phones.spec.ts`, `admin.spec.ts`, desktop and narrow projects, the new cases left out (`--grep-invert "short words whole"`, a phrase only they carry) | Dec 10, 01:55 to 01:59 UTC: 32 passed in 3.3 min, among them R3's "the Flags history splits no word with a reason of 500 characters, at 1280 and 640 px and on a phone" (`<work>/i0-words/logs/moved1.log`) | 0 |
| The eight pages' specs and `a11y.spec.ts`, whole, desktop and narrow projects, under the lock: `patients`, `patient-flags`, `duplicates`, `attestation`, `encounters`, `corrections`, `phones`, `admin`, `a11y` | Dec 10, 02:30 to 02:42 UTC, on the tree committed next (cards 3 to 5): 140 passed in 11.1 min, the 8 new cases among them (`<work>/i0-words/logs/whole1.log`) | 0 |
| On the committed tree (`201d220`): `pnpm -s lint`, `pnpm -s format:check`, `pnpm -s typecheck`, `node tools/phi-guard.mjs` (1300 files clean), `node tools/card-check.mjs` (3 cards clean), `node tools/decisions-check.mjs` (375 markers clean), `git diff --check 24ceb45..HEAD` | Dec 10, 02:43 UTC | each 0 |
| `pnpm -s --filter @sineobex/portal test` | Dec 10, 02:44 UTC: 56 files, 603 tests passed | 0 |
| `attestation.spec.ts` whole, desktop and narrow, under the lock, after the queue cases' name changed | Dec 10, 02:47 to 02:49 UTC: 27 passed in 1.8 min (`<work>/i0-words/logs/whole2.log`) | 0 |
| The e2e shards: `playwright test --list` and `--shard=i/4` | Dec 10, 02:50 UTC: 258 tests in all, shards 74 + 59 + 61 + 64 = 258 | 0 |
| **The whole local CI**, under the lock: `flock <lock> env ADMIN_URL=... PORTAL_ENV=test PW_CHROMIUM_PATH=/opt/pw-browsers/chromium tools/ci-local.sh`, on `d62ee88` (the last code commit; only this report's copy changed after it) | Dec 10, 02:50 to 03:27 UTC: "All local CI checks passed." Secret scan, PHI guard, cards, decisions, lint, format, types; DB 497 and API 2153 tests; the Deno bundle and allergy readings; contract and forms drift; the phone's suite (+4707); the portal's end-to-end shards 74, 59, 61 and 64 passed; the live sync and presets tests (`<work>/i0-words/logs/ci-local.log`) | 0 |

## Departures

- `expectTableWords` also checks 960 px, which the brief does not name (640, 800, 1024, 1280). At
  960 px the navigation takes a 240 px column, so main's content is about 671 px, narrower than at
  800 px (about 752 px): a table stacked below 800 px has least room in columns there.
- A fourth stacking width, 1280 px (`stackedTable(1280)`, the `.to1280` block): the brief and the
  design name 800 and 1024 px. Two tables need it by the brief's own measure: a chart's history
  splits up to 1024 px with text spacing (so stacked below 1024 px, it still split at 1024 px
  itself), and the Flags history up to 1240 px.
- The Flags history no longer keeps what it did (card 2 says it should): stacked below 1024 px since
  phase 5's review R3, it is stacked below 1280 px from commit `a02685d`. Card 2's commit
  (`3ceee3d`) kept 1024 px and R3's case passed with it; card 3's case (a 500-character reason
  beside an entry in error, whose button and time stay whole) split the reason's words up to
  1240 px and scrolled the page sideways up to 1176 px with text spacing. R3's case passes as
  built (whole1).
- The duplicates spec's pair case does not paste a word into its note for field staff, as the
  earlier agent wrote it: the pair page shows that note in a paragraph outside its table, which a
  pasted word widens (Open questions). The queue's case pastes it, in its Notes cell.

## Open questions

- The pair page's note for field staff (`(app)/team/duplicates/[pairId]/page.tsx`, line 76:
  `<p>Note for field staff: {pair.note}</p>`) wraps at spaces only, so a pasted word wider than
  main makes the page scroll sideways at every width up to that word's: m1 measured 600 to 1104 px
  plain and to 1296 px with text spacing for a 95-character word, and at 320 px it would fail WCAG
  1.4.10 the same way. It was so before this unit and is outside the table rule, so it is left as
  it is. A fix is one class (`overflow-wrap: anywhere` on that paragraph) and the pair case
  pasting its note again. Who takes it?
- A cell that keeps its words whole and holds a typed word wider than its table widens the table
  in columns: names (80 characters at most: about 690 px as one word, 850 px with text spacing),
  an allergy's substance, a problem's title. Stacked (below each table's width) it breaks, as
  everything does. Only typed text that may be one long word is `FREE_TEXT`, as the brief has it;
  a name of one 80-character word would scroll the page sideways from 640 px until main is wider
  than it. Should names and substances wrap anywhere past a line's width some other way, or is
  that left as is?
- The design and the plan still name 640, 800 and 1024 px (Stale lines below) and the Flags
  history's 1024 px; the coordinator's landing documents should say 640, 800, 960, 1024 and
  1280 px, and the Flags history stacked below 1280 px.

## Stale lines in the design and the plan

- `docs/design/phase-6-orders-inventory-alerts.md` line 267: names
  `apps/portal/src/app/(app)/team/devices/devices.module.css` as the home of "the Phones page's
  rule that wraps cells at spaces" (deleted: the rule is `SideBySide.module.css`'s) and
  `apps/portal/e2e/helpers.ts` 184-283 (the file had 274 lines at the base; with `expectTableWords`, those helpers are lines 184 to 299).
- Same file, line 299 (2.3 row 14), line 652 (section 8), line 864 (the Done when row) and line
  900 (13.4, I0-words: "`expectTableWords`: `tableWordsSplit` at 640, 800 and 1024 px"): the widths
  are 640, 800, 960, 1024 and 1280 px, and a table may stay stacked up to 1280 px.
- `IMPLEMENTATION_PLAN.md` line 505 (risk 14): "held by the `tableWordsSplit` check ... at 640, 800
  and 1024 px"; and its remedy is now one rule of the stacked table (`SideBySide.module.css`,
  `stackedTable`, `FREE_TEXT`, `WHOLE_VALUE`), no longer the Flags history's own.
- `docs/compliance/accessibility.md` lines 75 to 83: the remedy is "in phase 6's first unit"; it is
  built (I0-words), with the tables' widths above.
