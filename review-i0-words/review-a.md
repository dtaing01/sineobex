# Review A of I0-words (phase 6), at 3fe794909daf05bd5140e2d91fccf8fb59cb81c9

Base `24ceb45cbab21e0c798d23e22efd40b65ce74e16`, head `3fe794909daf05bd5140e2d91fccf8fb59cb81c9`
(11 commits, 23 files). Worktrees (all removed at the end): the head
(`.claude/worktrees/p6-i0-words-rev-a`), the base (`…-rev-a-base`) and a scratch copy of the head
for the bites and the fix check (`…-rev-a-bite`). Every browser run was under the shared lock, on a
fresh `sineobex_e2e` (`tools/e2e-db.sh`), desktop project; no scratch database was made.

Probes, their scripts and every output are in
`<scratch>/p6/review-i0-words/probes-a/`
(`e2e/` the probe specs and their data, `zz-review.config.ts` the config that serves the head's
portal on 3101 and the base's on 3102 against one API and one database, `scripts/` the runners,
`run/` the outputs). Below, `run/…` and `e2e/…` are under `probes-a/`.

The longer values the lens asks for are a name with one 18-letter word (a patient's: "Oluwaseyifunmi
Venkatasubramanian", "Oz Venkatasubramanian", "Fern Venkatasubramanian"; a staff member's display
name, which the API reads live: "Casey Christodoulopoulos (demo)", "Jordan Balasubramanian (demo)",
"Robin Featherstonehaugh (demo)", "Alex Venkatasubramanian (demo)") and a 19-letter medicine as an
allergy ("Demo: medroxyprogesterone acetate"; "hydrochlorothiazide" is another such name). All are
within their fields' limits; each is a common name.

## Widths measured (lens 5)

The narrowest width from which `expectTableWords`' measure passes at every wider width up to 1440 px,
with text spacing, swept every 8 px from 600 px on the head as drawn (`e2e/zz-review-measure.spec.ts`,
`run/measure1/measure.jsonl`; the 640 px numbers from `run/verify4/verify4.jsonl`).

| Table | Stacks below | The case's data | A longer value of mine | Finding |
|---|---|---|---|---|
| Patients' search results | 800 | 800, but 960 fails for some surnames (7 of 24 runs of the case) | 1104 (scrolls 74 px at 960) | RA-2 |
| A patient's allergies | 800 | 800 | 976 (splits at 960–968) | RA-6 |
| The Flags history | 1280 | 1280 | past 1440 (splits at 1280 plain; scrolls 156 px at 1280) | RA-4 |
| A chart's history | 1280 | 1280 | 1280 (200-character paste, long staff names) | holds |
| A duplicate pair | 640 | 640 | 712 (scrolls 66 px at 640) | RA-3 |
| The duplicates queue | 640 | 640 alone; fails at 640 once the pair case's note is in the queue | 984 (scrolls 31 px at 640) | RA-3 |
| The co-sign queue | 640 | 640 | 640 | holds |
| The attestation queue | 640 | 640 | 640 | holds |
| Notes not complete | 640 | 640 | 720 (scrolls 79 px at 640) | RA-3 |
| Team members | 640 | 640 | 672 (scrolls 15 px at 640) | RA-3 |
| A member's history | 640 | 640 | 640 | holds |
| Phones | 800 | 800 | 1016 (scrolls 55 px at 960; the base the same) | RA-6 |

## Findings

### RA-1 (blocker): stacked, a cell keeps a long word in its min-content, so at 320 px with text spacing the page scrolls sideways (phase 5's X3, back in tables)

- **Where.** `apps/portal/src/components/SideBySide.module.css:9-12`: `.stacked th, .stacked td {
  overflow-wrap: break-word; }`, which the four stacked blocks (lines 40-182) leave in place.
- **Failure.** On 3fe7949, at 320 px with WCAG 1.4.12 text spacing: a patient's page whose allergy
  is "Demo: medroxyprogesterone acetate" scrolls sideways by 16 px; Patients' search results with a
  patient named "Oluwaseyifunmi Venkatasubramanian …" by 6 px. On the base: 0 for both. The unit's
  own `expectReflowWithSpacing` fails on the head: "at 320 px, with text spacing scrolls sideways at
  320 px … Received: 16" (and 6). `break-word`, unlike `anywhere`, does not leave a word out of the
  cell's min-content, and main (a flex column) and the shell's grid track (`.px-layout`, `1fr`) are
  sized by min-content: the very failure `globals.css` records for headings (review finding X3,
  "`anywhere`, unlike `break-word`, also leaves that word out of the heading's min-content width,
  which main and the shell's grid track are sized by"), and the commitment in
  `docs/compliance/accessibility.md` (line 25) that a medication's name "never pushes its page
  sideways, at 320 px or with WCAG 1.4.12 text spacing". The brief's "What must keep working": "at
  320 px nothing scrolls sideways, plain and with text spacing", and "A word wider than its table
  still breaks … so a long ID or a pasted reason never widens the page". Any stacked cell that is not
  free text does the same with a word of about 18 letters or more at 320 px with spacing; the
  unit's cases put their long words in free-text cells only, so none of them sees it.
- **Probe.** `e2e/zz-review-verify3.spec.ts` (`run/verify3/verify3.jsonl`: head and base, plain and
  spaced, and with each cell set to `anywhere` on its own style: 0 on both pages);
  `e2e/zz-review-verify.spec.ts` (`run/verify1/verify.jsonl`: the unit's `expectReflowWithSpacing`
  on the head).
- **Fix.** In each stacked block, the stacked cells wrap anywhere (`run/fixcheck/fix.diff`):
  `.stacked th, .stacked td { overflow-wrap: anywhere; }` in the 640 px block and the same for
  `.to800`, `.to1024` and `.to1280` in theirs. Stacked, a cell is a whole line, so `anywhere` breaks
  only a word longer than that line, as X3's headings do, and a word that fits stays whole; in
  columns nothing changes. Checked in the page only (verify3 sets each cell's `overflow-wrap:
  anywhere` on its own style: both pages scroll 0). The built fix with the unit's eight cases, the
  R3 case and Phones' first case is scripted (`scripts/fixcheck-a.sh`, which applies `fix.diff` in a
  scratch worktree, builds, and runs `e2e/zz-review-fixcheck.spec.ts` at 320 and 640 px with
  `tableWordsSplit`, then each case) but did not run: a full local CI run held the shared lock. A
  case: a patient's page with a 19-letter medicine's allergy, and Patients with an 18-letter name,
  through `expectReflowWithSpacing`. Owner: I0-words (`SideBySide.module.css`,
  `patient-flags.spec.ts`, `patients.spec.ts`).

### RA-2 (blocker): Patients' search results, stacked below 800 px, have too little room at 960 px: the committed case fails 7 runs in 24, and a long name scrolls the page sideways

- **Where.** `apps/portal/src/app/(app)/patients/SearchForm.tsx:39-42` (`stackedTable(800)`, "words
  split up to 696 px"); the case `apps/portal/e2e/patients.spec.ts:245`.
- **Failure.** (a) The committed case, run 24 times on 3fe7949 (`--repeat-each=24`, desktop, this
  machine, where `tools/ci-local.sh` runs before every push): 7 failed, every one "search results
  at 960 px, with text spacing: table words split that fit a line" (`["overpass", "evenings"]`,
  Usually found). Its family name is `newSurname()`, six random letters, and the table's columns
  share out what is left by each column's widest line: with the case's own data and the surname
  "Mmwwmm" or "Ijlijl" (both are what `newSurname()` can return) `expectTableWords` fails at 960 px
  spaced every time; with "Wmwmwm" or "Iljilj" it passes. At 960 px the navigation's column leaves
  main as narrow as a 720 px window does; the builder measured 704 px with one surname, 16 px to
  spare. (b) With a patient named "Oluwaseyifunmi Venkatasubramanian <family>": at 960 px with text
  spacing the page scrolls sideways by 74 px (1024 px: 10 px; the base: 0 at every width), and
  short words split at 800–856 and 960–1096 px; it passes from 1104 px.
- **Probe.** `run/head/flaky-search.log` (the committed case, 24 runs); `e2e/zz-review-verify.spec.ts`,
  "Patients: the new case's data, under surnames newSurname() can draw" and "longer patient values"
  (`run/verify1/verify.jsonl`); the sweep `e2e/zz-review-measure.spec.ts`
  (`run/measure1/measure.jsonl`, "search (long name)").
- **Fix.** Stack the search results below 1280 px, the narrowest width that passes with a long
  name (1104 px measured; 1024 px still scrolls), or give the table fewer columns (a design call:
  Patients drawn as cards up to 1279 px); and make the case hold a long name and a surname that
  cannot pass by luck (a fixed wide one). Owner: I0-words (`SearchForm.tsx`, `patients.spec.ts`).

### RA-3 (major): tables stacked below 640 px scroll the page sideways at 640 px with text spacing when names hold one 18-letter word, and the queue's case passes only because it runs before the pair's

- **Where.** `STACKED_TABLE` on `apps/portal/src/components/SideBySide.tsx:287` (a duplicate pair),
  `apps/portal/src/app/(app)/team/duplicates/page.tsx:130`, `(app)/team/incomplete-notes/page.tsx:58`,
  `(app)/team/members/page.tsx:39`; the case `apps/portal/e2e/duplicates.spec.ts:383`.
- **Failure.** (a) The signed-in admin keeps a short name; a patient's name and the resident's,
  clinician's and CHW's display names hold one 18-letter word. At 640 px with text spacing (1280 px
  at 200% zoom) on 3fe7949: a duplicate pair scrolls sideways by 66 px (until 712 px), the
  duplicates queue by 31 px (until 672 px; its words split until 744 px and at 960–976 px), Notes
  not complete by 79 px (until 720 px), Team members by 15 px (until 656 px). On the base: 0 on all
  four (they split words instead, the old problem). In columns each name word now takes its full
  width, so two or three name columns with a long word outgrow main. The unit's
  `expectReflowWithSpacing`, which these pages' specs call, fails on the head ("a duplicate pair at
  640 px, with text spacing scrolls sideways at 640 px … Received: 66"; the others on their split
  words). The co-sign and attestation queues hold. (b) The queue's own case, with the unit's own
  data: run with `--repeat-each=10` beside the pair's case, it passes on its first run and fails on
  each of the other nine, "/team/duplicates at 640 px, with text spacing: table words split that fit
  a line" `["whether"]`, once per pair in the queue. The word is the pair case's note for field
  staff ("Demo: ask about the made-up shelter card and the dog, and whether the made-up clinic has
  seen him"): Notes is free text, so its column is squeezed to the room the name columns leave, and
  a seven-letter word of a realistic note splits. In CI the queue's case runs before the pair's
  (`fullyParallel: false`, one worker, no retries), so it passes by order.
- **Probe.** `e2e/zz-review-verify4.spec.ts` (`run/verify4/verify4.jsonl`: per page, head and
  base, the scroll at 640 px spaced, every width from 640 to 1280 px that scrolls or splits, and the
  unit's two checks); `run/head/repeat-duplicates.log` (the two duplicates cases, 10 times each).
- **Fix.** Measure each table with a long word in every name column (a patient's and a staff
  member's) and a realistic note, as the pattern's own doc comment asks ("long values in every
  column"), and stack them wider: a duplicate pair, Notes not complete and Team members below
  800 px, the duplicates queue below 1024 px (it passes from 984 px); the cases' data with such names
  and the queue's case with a note in words. Owner: I0-words.

### RA-4 (major): the Flags history, in columns from 1280 px, splits words and scrolls the page sideways when a staff member's name holds one long word; no width class reaches past 1280 px

- **Where.** `apps/portal/src/app/(app)/patients/[patientId]/FlagsPanel.tsx:338`
  (`stackedTable(1280)`); `SideBySide.tsx`'s widths stop at 1280 px.
- **Failure.** The case's data (a 500-character reason set by the resident, a flag marked entered in
  error by the admin) with the resident and the admin named "Casey Christodoulopoulos (demo)" and
  "Alex Venkatasubramanian (demo)": at 1280 px plain the history splits "blanket,", "Entered",
  "because:" (`expectTableWords`: "at 1280 px: table words split that fit a line"); with text
  spacing the page scrolls sideways by 156 px at 1280 px and the reason's words split up to 1440 px.
  The base does the same from 1024 px up (it is the Flags history's own phase 5 rule), so this is
  not new, but 1280 px was chosen as the width from which this table has room, and it has not.
- **Probe.** `e2e/zz-review-verify.spec.ts`, "staff names with an 18-letter word"
  (`run/verify1/verify.jsonl`, "a patient's page, long staff names", head and base);
  `run/measure1/measure.jsonl` ("patient (case, long staff names)").
- **Fix.** Draw the Flags history stacked at every width (a stacking class with no width, or cards),
  or let its columns need less (who and when in one cell); add a long staff name to the case. Owner:
  I0-words (`FlagsPanel.tsx`, `SideBySide.tsx`/`.module.css`, `patient-flags.spec.ts`).

### RA-5 (major, not new): a pasted word in a pair's note for field staff scrolls the page sideways at every width, by 994 px at 320 px

- **Where.** `apps/portal/src/app/(app)/team/duplicates/[pairId]/page.tsx:76`, `<p>Note for field
  staff: {pair.note}</p>`, which wraps at spaces only.
- **Failure.** A pair decided Not sure with the field note "Demo: check " and 150 x's: the page
  scrolls sideways by 994 px at 320 px, 674 at 640, 274 at 1280, 114 at 1440; the base the same. The
  builder found it (its open question 1) and took the pasted word out of the pair's case. The file
  is the unit's, and "a pasted reason never widens the page" is the brief's.
- **Probe.** `e2e/zz-review-verify4.spec.ts`, last part (`run/verify4/verify4.jsonl`, "a duplicate
  pair, a pasted word in the note for field staff").
- **Fix.** That paragraph wraps anywhere (as `.px-h1`'s X3 rule, or `patients.module.css`'s
  `.link`), and the pair's case pastes into the note again. Owner: I0-words, or a follow-up the
  coordinator names.

### RA-6 (minor): two tables stacked below 800 px have less room at 960 px than at 800 px

- **Where.** `apps/portal/src/app/(app)/patients/[patientId]/page.tsx:238-241` (allergies,
  `stackedTable(800)`), `apps/portal/src/app/(app)/team/devices/page.tsx:80` (Phones),
  `apps/portal/src/components/SideBySide.tsx:20-25` (the doc comment).
- **Failure.** Allergies with "Demo: medroxyprogesterone acetate": at 960 px with text spacing the
  reaction's "swelling" and "breathing" split (`expectTableWords` fails "at 960 px, with text
  spacing"); it passes from 976 px. The case's medicine, "sulfamethoxazole", has 16 letters. Phones
  with the CHW named "Robin Featherstonehaugh (demo)": the page scrolls sideways by 55 px at 960 px
  with spacing (15 px at 1000 px), the same on the base (the moved table, kept as card 2 asks).
- **Probe.** `run/verify1/verify.jsonl` ("a patient's page, a 19-letter medicine"; "Phones, long
  staff names"), `run/measure1/measure.jsonl`.
- **Fix.** Allergies below 1024 px; Phones below 1024 px (a change card 2 did not ask for: the
  coordinator's call). The doc comment could say outright that "from which it passes" means at every
  wider width, 960 px included, so a table that needs more than 720 px is stacked below 1024 or
  1280 px even when it passes at 800 px. Owner: I0-words.

### RA-7 (minor): FieldHistory's doc comment says the table stacks below 640 px; it stacks below 1280 px

- **Where.** `apps/portal/src/components/FieldHistory.tsx:9-10` ("below 640 px each row stacks,
  naming its columns"); line 24 and `stackedTable(1280)` at line 28 say 1280.
- **Failure.** The next reader of the component is told the wrong width.
- **Fix.** "Below 1280 px each row stacks …", or no width there. Owner: I0-words.

### RA-8 (minor): no bites file, and the report does not say why

- **Where.** Neither `/tmp/…/p6/i0-words/bites.json` nor
  `docs/plan/phase-6-orders-inventory-alerts/bites/i0-words.json` exists; the brief asks for both
  ("Bites file"), and the bites README says a builder's commits carry it.
- **Failure.** `tools/bites.mjs` runs vitest and flutter only, so card 5's bite (the old wrapping
  back on the pattern's cells) cannot be re-run at a later landing; the report keeps it only as a
  scratch script (`bite-run.sh`, inline styles on cells), and names no departure.
- **Fix.** Say so in the report's Departures, and keep the bite as a script a landing can run (this
  review's `scripts/bite-all-a.sh` puts `anywhere` back in the source and runs the eight cases), or
  give `tools/bites.mjs` a Playwright runner. Owner: I0-words (report); the coordinator (kit).

### RA-9 (minor, not new, outside the unit): a staff member's name with one long word scrolls every page sideways at 320 px with text spacing (the top bar)

- **Where.** `apps/portal/src/app/(app)/layout.tsx:57-60` (`.px-who span`: the signed-in person's
  display name and the team's name).
- **Failure.** Signed in as "Alex Venkatasubramanian (demo)": every page scrolls sideways by 10 px at
  320 px with text spacing, on the head and the base alike.
- **Probe.** `e2e/zz-review-verify2.spec.ts` (`run/verify2/verify2.jsonl`, "Team members, the
  signed-in admin's name …").
- **Fix.** The top bar's name wraps anywhere. Owner: not I0-words (`layout.tsx`, `globals.css`): a
  follow-up for the coordinator.

### RA-10 (minor): the Flags history differs from the base at 1024 to 1279 px, a departure from card 2's "keep exactly"

- **Where.** `apps/portal/src/app/(app)/patients/[patientId]/FlagsPanel.tsx:338`
  (`stackedTable(1280)`; the base stacked it below 1024 px).
- **Failure.** Card 2: the Flags history keeps "exactly what they do now, through the one rule". On
  the head it is stacked from 1024 to 1279 px where the base drew columns; every other computed
  wrapping property, whole value and label is the base's at 320, 640, 800, 1024 and 1280 px, plain
  and spaced. The builder declared the departure with its measure, and it holds: the base at 1024
  px with text spacing and the 500-character reason scrolls sideways by 167 px, and the head's
  history held in columns from 640 px splits the reason's words up to 1088 px plain and scrolls up
  to 1184 px with spacing.
- **Probe.** `e2e/zz-review-compare.spec.ts` (`run/compare1/`, the patient page's normalised cell
  styles); `run/verify1/verify.jsonl` (base, "a patient's page, a 19-letter medicine", 1024 px
  spaced: 167); `run/measure1/measure.jsonl` ("patient (case)", columns).
- **Fix.** None in the code: the coordinator accepts the departure and records it in the design's
  as-built notes (RA-4 says 1280 px is still not enough). Owner: the coordinator.

## Limits

- Limit: RA-1's fix was checked in the page only. The built fix (`scripts/fixcheck-a.sh`: `fix.diff`
  in a scratch worktree, a build, the fix-check probe and eleven cases) did not run: a full local CI
  run took the shared lock at 04:04 UTC, and I stopped my queued run rather than hold the lock after it.
- Limit: every browser run was this machine's Chromium, desktop project. GitHub's runners may draw
  glyphs at other widths, so RA-2's rate (7 runs in 24) is this machine's, where `tools/ci-local.sh`
  runs before every push. The `narrow` project was not run.
- Limit: lens 4's second part covers the five tables with a width class. The six tables stacked
  below 640 px take that width from `.stacked` itself, so there is no class to take out, and their
  stacking was not taken out.
- Limit: a one-word name wider than its table (the builder's open question 2) and a team's long note
  type title in the co-sign, attestation and Notes not complete tables were not probed. RA-1's
  mechanism reaches any stacked cell that is not free text, and RA-3's any name-like column.
- Limit: the longer values were patients' names, staff members' display names, a medicine and
  notes. Dates, bands, listed values and buttons come from fixed lists and were left as the cases
  make them.
- Limit: I ran no axe or theme checks of my own; the unit's cases call axe through
  `expectReflowWithSpacing` with `{ axe: true }`.

## Questions

- RA-5: is the pair page's note paragraph I0-words' to fix in its fix round (the file and the
  brief's "a pasted reason never widens the page" are the unit's), or a follow-up?
- RA-6: may I0-words move the Phones table to 1024 px, against card 2's "keep exactly", since the
  base scrolls the same way at 960 px with a long CHW name?
- RA-2: stacking Patients' search results up to 1279 px draws them as cards on most laptops. Is
  that acceptable, or should the table lose a column instead (a design call)?
- Suspected, not shown: the five widths of `expectTableWords` could miss a table that splits only
  between them. Tried: an 8 px sweep from 600 to 1440 px on every table with the cases' data and my
  longer values. Each of the 13 failing ranges it found includes 640, 800, 960 or 1280 px, so the
  check catches them all.
- Suspected, not shown: a team's own note type title, typed by an admin and not free text, would act
  in the co-sign, attestation and Notes not complete tables as a long name does in RA-3. Not tried.

## Sound

- Lens 1: `grep -rn "<table" apps/portal/src` at 3fe7949 finds 11 tables on the one rule
  (`STACKED_TABLE` or `stackedTable()`): a duplicate pair, the duplicates queue, the co-sign and
  attestation queues (one component), Notes not complete, Team members, a member's history, Phones,
  Patients, a patient's allergies, the Flags history, a chart's history. The other three
  (`AuditSearch.tsx`, the presets' `VersionHistory.tsx` and `UpdateOffer.tsx`) are outside the unit,
  under VR5's own rule. No table keeps a wrapping rule of its own: `.stack`, `table.history` (Flags,
  members), `.phones`, `.why` and `devices.module.css` are gone.
- Lens 2: the Phones page and a member's history are the base's exactly: each cell's computed
  overflow-wrap, white-space and word-break, whether the table stacks, and every stacked label, at
  320, 640, 800, 1024 and 1280 px, plain and with text spacing.
- Lens 2: the Flags history is the base's in every cell property and label at 320 to 960 px and at
  1280 px. Stacked, only the table element's and the hidden header cells' display differ, and it
  draws as the pattern's cards with labels in weight 700, where it had rules under rows and weight
  600: the look of the brief's "a border against a card", which goes with "the patient screens'
  `.stack` goes". 1024 to 1279 px is RA-10.
- Lens 3: at 1280 and 320 px the accessible tree (ARIA snapshot) of all eleven pages is identical on
  the base and the head. Main's visible text is identical but for whitespace from the hidden header
  cells. Titles are generic and identical ("Patients · Sineobex", "Patient · Sineobex", "History ·
  Sineobex" …). Addresses are identical, and localStorage and sessionStorage are empty on both.
- Lens 4: with `overflow-wrap: anywhere` back on `.stacked th, .stacked td` in the source (built),
  each of the eight new cases fails on its assertion (`helpers.ts:263`, `tableWordsSplit`), at the
  first width where its words split: the co-sign and attestation queues, the duplicates queue, the
  pair and Notes not complete at 640 px; a patient's page and Patients at 800 px; a chart's history
  at 1280 px.
- Lens 4: each width class taken out in turn (built) fails its table's cases on their assertions.
  Patients (800) fails at 640 px spaced and the allergies (800) at 640 px spaced. The Flags history
  (1280) fails at 640 px plain, and the R3 case at `patient-flags.spec.ts:837`. A chart's history
  (1280) fails at 640 px plain. Phones (800) fails in `phones.spec.ts`'s first case at 640 px
  spaced, scrolling 41 px.
- Repeats: each other new case run 10 times in a row passes every time: the co-sign and attestation
  queues (20 runs), a chart's history, Notes not complete and a patient's page. Patients and the
  duplicates queue are RA-2 and RA-3.
- `expectTableWords` puts the viewport and the text spacing back in a `finally`, as the brief asks.
  Its five widths catch all 13 failing ranges of the 8 px sweep. The builder added 960 px, and that
  width catches RA-2 and RA-6.
- With longer values, a chart's history (a 200-character paste, long staff names), the co-sign and
  attestation queues (an 18-letter resident's name) and a member's history pass at 320 px and at
  every width from 600 to 1440 px, plain and with text spacing.
- The PHI guard passes on the head with the probes in place (1300 files clean). Every value the
  probes made is invented, with descriptors starting "Demo:".
