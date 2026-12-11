# I0-words-fix: report

The fix round of I0-words' two reviews (review A: RA-1 to RA-10; review B: RB-1 to RB-4), as new
commits on `p6/i0-words-fix` from `2c6f95c7fc527c7a45166e4522db91c07214a26a` (the PR head as pushed,
`de23687`, with I0-words' eleven commits; `apps/portal` is `3fe7949`'s exactly).

Work folder: `<scratch>/p6/i0-words-fix/`
(the probes, their logs and outputs, the base copy, the stack scripts and the working bites file).

## Commits (past 2c6f95c, oldest first)

| SHA | Subject | Card |
|---|---|---|
| `8214085` | Word check: a stacked cell's own line; the spaced reflow check restores after a failure | C1 |
| `ccdb7bd` | Tables decide in the page: columns only where every word fits | C2 |
| `5524556` | Long words outside the tables break: top bar, allergy lines, pair page lines | C3 |
| `79342f2` | A list in a table's cell wraps as its cell does, whatever the page's rule | C2 |
| `d04c3e2` | Every table's two data sets: long ordinary words, and one long word | C2 |
| `4c4a7a5` | Data-set cases find their rows on a database that earlier runs filled | C2 |
| `15f3c5f` | The audit log's results on the tables' rule, When as the row header | C4 |
| `ef6ca54` | Tables: a case holds the 2 px a table's columns must have to spare | C2 |
| `fd6631e` | Tables' comments say the rule as built, and what a whole value costs | C5 |
| `1158b7e` | Tables: in columns no word breaks, so columns come from the very width they need | C2 (measuring's finding 1) |
| `f6329bc` | Tables: the room asks main for the table's widest, as a table in main did | C2 (finding 2) |
| `96ae1e1` | Tables: the window's width decides every table again | C2 (finding 3) |
| `f988f55` | Tables' width comments say what each page measured; four first guesses follow usual data | C5 |
| `ecfb445` | A script that runs the round's portal bites until tools/bites.mjs can | C6 |
| `05f6d21` | Bites: c2-anywhere names only the cases that fail without its rule | C6 |

Each commit carries this report's copy and the bites file as they then stood; the last commit adds
only the report's last copy.

## The findings reproduced at 2c6f95c, before any card

Every probe ran against a copy of 2c6f95c (`git archive`, built, in the work folder's `base/`) on my
own stack: the dev IdP on 8890, the API on 8887, the portal on 3192 and my own database `i0wf_e2e`
(`stack/api-up.sh`, `stack/portal-up.sh`), so no fixed port, no fixed database and no lock. The
reviews' probes were copied unchanged into `base/apps/portal/e2e-repro/`, with only their ports and
database pointed at that stack (`repro/`). Review B's `revbProbe` (a sweep with axe at every 8 px)
was replaced by a lighter one that records the sideways scroll and the unit's word check at 320,
448, 640, 800, 960, 1024, 1280 and 1440 px, plain and spaced, then runs the unit's own two checks.

| Finding | Probe | At 2c6f95c |
|---|---|---|
| RA-1 | review A's `zz-review-verify3.spec.ts` | Reproduced. At 320 px with text spacing: a patient's page with "Demo: medroxyprogesterone acetate" scrolls 16 px, Patients with an 18-letter name 6 px; each stacked cell set to `anywhere` on its own style: 0. |
| RA-2 | review A's `zz-review-verify.spec.ts` | Reproduced. The case's data fails `expectTableWords` at 960 px spaced under the surnames Mmwwmm, Iljilj and Ijlijl (Wmwmwm passes); with an 18-letter name, from 800 px spaced and at 320 px spaced. |
| RA-3 | review A's `zz-review-verify4.spec.ts` | Reproduced. At 640 px spaced: a duplicate pair scrolls 66 px, the queue 31 px (and splits words up to 736 px and at 960 to 976 px), Notes not complete 79 px, Team members 15 px; co-sign and attestation hold. |
| RA-4 | review A's `zz-review-verify.spec.ts`, "staff names with an 18-letter word" | Reproduced. A patient's page with long staff names: `expectTableWords` fails at 1280 px plain (the Flags history). |
| RA-5 | review A's `zz-review-verify4.spec.ts`, last part | Reproduced. A pasted word in the pair's note for field staff: the page scrolls 994 px at 320, 674 at 640, 274 at 1280, 114 at 1440. |
| RA-9 | review A's `zz-review-verify2.spec.ts` | Reproduced. Signed in as "Alex Venkatasubramanian (demo)", Team members scrolls 10 px at 320 px with text spacing; the top bar's name is past the viewport. |
| RB-1 | review B's `revb.spec.ts` (members, search, duplicates, queues, incomplete), lighter probe | Reproduced. At 320 px plain: Members with a member named by a long email address scrolls 285 px, search 239, the duplicates queue 188, co-sign 207, attestation 196, Notes not complete 167, a pair 159. The unit's `expectReflowWithSpacing` fails on each at 320 px. |
| RB-2 | review B's `revb.spec.ts` (duplicates, members, search) | Reproduced. The duplicates queue at 800 px scrolls 41 px and splits 45 words of Notes; Members splits "Community" at 640 to 1024 px and at 1280 px spaced; search scrolls from 800 to 1280 px (448 px at 960). |
| RB-3 | review B's `revb.spec.ts` (revb2 patient page, search, history) | Reproduced. The unit's `expectTableWords` fails on a patient's page at 800 px spaced ("anaphylactoid", "bronchospasm;"), search results at 800 px plain ("dropin.centre@example.org,"), a chart's history at 1280 px spaced (the email); `expectReflowWithSpacing` fails on the patient's page at 1440 px plain (the email in Why). |
| Review B's Limits (C1) | the same run | Reproduced. A patient's page at 448 px spaced: `tableWordsSplit` reports "outreach.coordinator@example.org" split although it does not fit its cell's own line. |

The figures differ from the reviews' by a few pixels where the data differs (review B's one-word
values carry each run's random family name).

## The reviews' probes at the head, finding by finding

The same probes, run unchanged against the head's code on my own stack (the portal on 3191 built
from the worktree at C5's second part, whose code the head keeps: later commits change comments and
documents only), with the head's helpers and records in place of the base's and a wait for the
tables' decision after each resize a probe makes itself (`tablesDecided`): `repro-head/run.sh`,
outputs in `repro-head/out-<spec>/`, logs in `repro-head/<spec>.log`, every spec exit 0
(`repro-head/summary.log`). Review B's are compared page by page with `repro-cmp.mjs`.

| Finding | At 2c6f95c | At the head |
|---|---|---|
| RA-1 | A patient's page with "Demo: medroxyprogesterone acetate" scrolls 16 px at 320 px spaced, Patients with an 18-letter name 6 px. | 0 px on all twelve of its pages and tables, plain and spaced, with no element past its parent. |
| RA-2 | Search results fail `expectTableWords` at 960 px spaced under Mmwwmm, Iljilj and Ijlijl; with an 18-letter name from 800 px spaced and at 320 px spaced. | Both checks pass under all four surnames and with the 18-letter name, at every width the probe sets; nothing scrolls. |
| RA-3 | At 640 px spaced: a pair scrolls 66 px, the queue 31 (and splits words up to 736 and at 960 to 976 px), Notes not complete 79, Team members 15. | 0 px each, no word split at any width from 640 to 1440 px spaced; both checks pass on all six pages. |
| RA-4 | A patient's page with long staff names fails `expectTableWords` at 1280 px plain (the Flags history). | Both checks pass at 1280 px plain and spaced and at 1440 px spaced, and on the queues, Notes not complete, Members, a member's history and Phones with the same names. |
| RA-5 | A pasted word in a pair's note for field staff: 994 px at 320, 674 at 640, 274 at 1280, 114 at 1440. | 0 px at each. |
| RA-9 | Signed in as "Alex Venkatasubramanian (demo)", Team members scrolls 10 px at 320 px spaced, the top bar's name past the viewport. | 0 px, plain and spaced; the search results and a patient's page also 0 (6 and 16 px at the base). |
| RB-1 | At 320 px plain: Members 285 px, search 239, the duplicates queue 188, co-sign 207, attestation 196, Notes not complete 167, a pair 159; `expectReflowWithSpacing` fails on each. | Nothing scrolls on any of them at any width from 320 to 1440 px, plain or spaced, and no word splits; both checks pass on each. |
| RB-2 | The duplicates queue at 800 px scrolls 41 px and splits 45 words; Members splits "Community" from 640 to 1024 px and at 1280 px spaced; search scrolls from 800 to 1280 px (448 at 960). | No scroll, no split, on all three. |
| RB-3 | `expectTableWords` fails on a patient's page at 800 px spaced, the search results at 800 px plain, a chart's history at 1280 px spaced; `expectReflowWithSpacing` on the patient's page at 1440 px plain. | Both checks pass on all three, at every width. |
| Review B's Limits (C1) | A patient's page at 448 px spaced: `tableWordsSplit` reports "outreach.coordinator@example.org" split although it does not fit its cell's own line. | No split reported at 448 px spaced, nor at any width; C1's case holds the check (`c1-stacked-line`). |

Review B's probe at the head also ran the three of its cases the base's run left out (an app
version of one long word on Phones, a patient's page with a one-word substance and long clinical
words, a chart's history with pasted words): nothing scrolls and no word splits on any, and both
checks pass. RA-6, RA-7 and RA-8 are not probes (C5 and C6); RA-10 is decided (the brief).

## Cards

| Card | Findings | Closed by: commits | Cases | Bites | Status |
|---|---|---|---|---|---|
| C1 | Review B's Limits | `8214085` | `admin.spec.ts`, "a stacked cell’s word that doesn’t fit the cell’s own line may break: the check measures the cell, not the table"; `a11y.spec.ts`, "the reflow check puts the viewport and the text spacing back when it fails" | `c1-stacked-line`, `c1-restore-on-failure`: bit | Done |
| C2 | RB-1, RB-2, RB-3, RA-1 to RA-4, RA-6 (RA-10 follows) | `ccdb7bd`, `79342f2`, `d04c3e2`, `4c4a7a5`, `ef6ca54`, `1158b7e`, `f6329bc`, `96ae1e1` | The 23 data-set cases (C2's table), the scripts-off case, `encounters.spec.ts` "Notes not complete draws columns from the width they need, and splits no word with little room to spare", `patients.spec.ts` "the results have the room a table in main had, on a wide window and after a narrow one", `admin.spec.ts` "the members list draws columns again on a wide window after a narrow one, with nothing wider beside it" | `c2-cell-inherit`, `c2-measure`, `c2-anywhere`, `c2-columns-normal`, `c2-room-asks`, `c2-room-most`, `c2-room-grid`, `c2-room-window`: bit; `c2-margin`, `c2-contain` retired with the reason | Done, with three departures (C2's section and the measuring's findings) |
| C3 | RA-5, RA-9, review B's Limits | `5524556` | `a11y.spec.ts`, "a signed-in name typed as one long word breaks in the top bar, at 320 px and with text spacing"; `patient-flags.spec.ts`, "a substance typed as one long word breaks in the header’s allergy line, at 320 px and with text spacing"; `duplicates.spec.ts`, "the pair page breaks only a word longer than its line: a one-word name and alias, an email for a name, pasted words" | `c3-who`, `c3-alert`, `c3-warn`, `c3-pair-note`, `c3-pair-charts`, `c3-pair-dismissed`: bit | Done |
| C4 | The audit log's entries (probe first): the page scrolled sideways at 320 and 640 px with any names, and up to 1280 px with long ones | `15f3c5f` | `admin.spec.ts`, "the audit log keeps its short words whole beside a long name, in columns and stacked" and "the audit log breaks only a word longer than its line: a name typed as an email" | `c4-audit`: bit | Done; the form's Person list at 320 px is a finding beyond the card |
| C5 | RA-6, RA-7, RB-4 | `fd6631e`, `f988f55` | Comments only; the four pages whose first guess changed passed their cases again (`c5b/`) | None (no rule) | Done |
| C6 | RA-8 | `ecfb445`, `05f6d21` (the bites file in every commit) | The script runs every bite at the head (C6's section) | The 17 that run: all bit, 16 at `ecfb445` and `c2-anywhere`, narrowed to its two cases that fail without its rule, at `05f6d21` | Done; `tools/bites.mjs`'s Playwright runner is the coordinator's |

### C1. The check measures what a person sees (review B's Limits)

- **Changed.** `e2e/helpers.ts`: `tableWordsSplit` takes a stacked cell's line from the cell's own
  content box (its width less its padding and borders), so a stacked row's 1 px borders no longer
  make a word that does not fit its cell count as split. A cell drawn in columns (`display:
  table-cell`) keeps the table's line, on purpose. `expectReflowWithSpacing` takes the text spacing
  off and puts the viewport back in a `finally`, as `expectTableWords` does.
- **Tests.**
  - `admin.spec.ts`, "a stacked cell’s word that doesn’t fit the cell’s own line may break: the
    check measures the cell, not the table": a member's history whose reason holds
    "outreach.coordinator@example.org" (the address review B saw at 448 px spaced), with text
    spacing, at the width where the address is just wider than its cell's line and within the
    table's line less a pixel (found from 448 px by measure, so other fonts find their own width).
    It checks the address breaks, fits the table's line, and that the check reports nothing. At
    2c6f95c it fails: `["outreach.coordinator@example.org"]`.
  - `a11y.spec.ts`, "the reflow check puts the viewport and the text spacing back when it fails":
    a line in main that fits at 320 px plain but not with spacing, so `expectReflowWithSpacing`
    fails at 320 px spaced inside `expect(…).rejects`; then the viewport is 1440 × 900 again and
    main's inline `letter-spacing` is gone. At 2c6f95c it fails: the viewport is left at 320 px.
  - Both run 10 times each (`--repeat-each=10`): 20 passed.
- **Bites.** `c1-stacked-line` (the table's line for every cell) fails the first case on its
  assertion (the address reported); `c1-restore-on-failure` (the restore after the checks, not in
  `finally`) fails the second on its viewport assertion.
- **Departures.** None.

### C2. A table draws columns only where its words fit, decided in the page

- **The component** (`apps/portal/src/components/StackedTable.tsx`, a client component in its own
  file): every rule table is drawn by `<StackedTable>`, a `<table>` in a box (`data-table-room`)
  whose narrowest asks main for nothing, so a word never widens main and the table's room is main's
  (C2's first build used `contain: inline-size`; the measuring's second finding, below, replaced it
  with a grid whose one column may shrink to nothing). No scroll region, no Tab stop, no role or
  landmark of its own; the caption still names the table.
- **How it decides.** In a layout effect when the table mounts (before the browser paints it), and
  then in the callback of one ResizeObserver for every table on the page, which watches each box
  and table, and the root, whose width is the window's (after layout, before paint; a change of the
  root's width decides every table: the measuring's third finding, below): from 640 px, the table
  is drawn in columns at its narrowest (`data-measure`: `width: min-content`, no word of a cell
  broken, each `WHOLE_VALUE` on one line), its width read with its margins and the room read in the
  same layout, and the attribute taken off (the box keeps its height meanwhile, so a reader
  scrolled to the page's end isn't moved); columns (`data-fit="columns"`) when that width fits the
  room, with no word breaking in them (C2's first build wanted 2 px to spare and let a word break:
  the measuring's first finding, below), else stacked (`data-fit="stacked"`, every cell
  `anywhere`). Below 640 px always stacked. A MutationObserver on the table decides again when its
  words change and its size doesn't. When a decision changes, every table is decided again, up to
  three passes (a scrollbar that comes or goes changes the others' room), the observer is
  disconnected and observes again from the next frame: delivered in the same frame, the changed
  sizes are the loop Chromium reports. `data-fit` is an attribute React doesn't render, so React's
  next render keeps the decision, and the server's HTML has none, so hydration has nothing to
  differ on.
- **`FREE_TEXT` taken out** (`ccdb7bd`), as the card asks when nothing needs it: with every word of
  every cell whole in what the page measures, no column needs to be told which words may break.
  `STACKED_TABLE`, `stackedTable()` and the pair's `FREE_FIELDS` went with it; the fixed widths are
  now each table's `firstGuess`.
- **Until it has measured** (the server's HTML, scripts off): every cell wraps anywhere and the
  table is stacked below its first guess (`firstGuess`, 640 px if none), as the base drew it.
- **Committed in parts**: the component, the eleven tables moved onto it, and the helpers' wait
  (`tablesDecided`) first, with every earlier case passing; then the two data sets per table.
- **The two data sets** (`e2e/helpers.ts`, `LONG`): (a) what a team ordinarily writes at its
  longest: "Venkatasubramanian" (18 letters) in every name a table shows, patients' and staff's
  (staff renamed by `withStaffNamed` while a case runs: "Alex Venkatasubramanian (demo)"); the
  19-letter "medroxyprogesterone" where a table shows a medicine; clinical words of 12 to 17
  letters (erythematous, lymphadenopathy, thrombocytopenia, bronchospasm, immunizations) and
  "dropin.centre@example.org" in free text; a note in words. (b) One long word wherever a person
  can type one: a one-word name of 41 letters ("Marigoldthistlewoodbriarcliffehaverstocke", with the
  run's surname run on where a row must be found), an alias of one, a staff member's display name
  typed as an email ("alex.outreach.desk.northside@example.org"), a pasted string of 150 characters
  in free text. Each case takes its page through `expectTableWords` (640, 800, 960, 1024 and
  1280 px, plain and spaced) and `expectReflowWithSpacing` with axe (the page's width, 320 px plain
  and spaced, 640 px spaced; axe in three themes at 320 px).

  | Table | Spec | (a) | (b) |
  |---|---|---|---|
  | Duplicates queue | `duplicates.spec.ts` | "the queue keeps its short words whole beside long names and a long note, in columns and stacked" | "the queue breaks only a word longer than its line: a one-word name, a pasted note" |
  | A pair | `duplicates.spec.ts` | "the pair keeps its short words whole beside long descriptions and places, in columns and stacked" | "the pair page breaks only a word longer than its line: a one-word name and alias, an email for a name, pasted words" |
  | A chart's history (`FieldHistory`) | `corrections.spec.ts` | "a chart’s history keeps its short words whole beside long old and new values, in columns and stacked" | "a chart’s history breaks only a word longer than its line: a one-word name, an email for a name, a pasted place" |
  | Allergies and Flags history (a patient's page) | `patient-flags.spec.ts` | "a patient’s page keeps its tables’ short words whole beside long reasons and reactions, in columns and stacked" | "a patient’s page breaks only a word longer than its line: a one-word substance, an email for a name, pasted words" |
  | Search results | `patients.spec.ts` | "the results keep their short words whole beside long names, descriptions and places, in columns and stacked" (with the review's fixed wide surname "Mmwwmm") | "the results break only a word longer than its line: a one-word name and alias, pasted words" |
  | Notes not complete | `encounters.spec.ts` | "Notes not complete keeps its short words whole beside a long name, in columns and stacked" | "Notes not complete breaks only a word longer than its line: a one-word name, an email for a name" |
  | Co-sign queue | `attestation.spec.ts` | "the co-sign queue keeps its short words whole beside a long name and the notes’ lines, in columns and stacked" | "the co-sign queue breaks only a word longer than its line: a one-word name, an email for a name" |
  | Attestation queue | `attestation.spec.ts` | "the attestation queue keeps its short words whole beside a long name and a note back after a correction, in columns and stacked" | "the attestation queue breaks only a word longer than its line: a one-word name, an email for a name" |
  | Team members and a member's history | `admin.spec.ts` | "the members list and a member’s history keep their short words whole beside long names and a long reason, in columns and stacked" | "the members list and a member’s history break only a word longer than its line: names typed as emails, a pasted reason" |
  | Phones | `phones.spec.ts` | "the phones keep their short words whole beside a long name, in columns and stacked" | "the phones break only a word longer than its line: a name typed as an email" |

  The two queues are one component (`SignatureQueue`) on two pages; the allergies and the Flags
  history share a page, so one pair of cases holds both. A table that shows no typed text (Notes not
  complete, the queues, Phones) has no free text in either set; a table that shows no name of a
  patient (a patient's page, Phones, Members) has none of a patient's.
- **Scripts off.** `admin.spec.ts`, "with scripts off, the members list scrolls nowhere at 320 and
  640 px beside a name typed as an email": signed in, then a second context with
  `javaScriptEnabled: false` and the first's cookies loads Team members at 320 and 640 px, plain and
  with text spacing (set through the page's elements' styles, as the helpers set it: a style
  element is refused by the page's CSP); no table has a `data-fit`, and nothing scrolls sideways.
  `textSpacing` takes `{ decided: false }` for it, as a page whose scripts are off decides nothing.
- **Ten times each, and in the duplicates spec's orders** (the card's repeat; `repeat/`, `repeat2/`).
  The first run of each added or changed case ten times in a row, on my database after the
  round's earlier runs (`repeat/summary.txt`): corrections 20 passed, patient-flags 20, encounters
  20, attestation 40, admin 30 (the members' two and the scripts-off case); three specs failed, for
  what earlier runs had left in the database, not for the tables:
  - duplicates, 12 failed of 30 from the fifth round on: the queue lists the oldest flagged pair
    first, 50 to a page, so a pair made now is past the first page once earlier runs have made 50
    (`expect(row).toContainText(pair.name)`: element not found). The queue's cases now follow
    "Next 50" to the page that lists their pair (`queueWith`).
  - patients, 1 failed of 20: a search by the run's family name also found an earlier run's chart
    by the same one-word name (strict mode: two links). The results' cases now find each chart's
    row by its link (`a[href="/patients/<id>"]`) and check its accessible name.
  - phones, 2 failed and 1 did not run of 20, each at the default 30 s: the page lists every phone
    the suite has registered, about 140 by then, and the words and reflow checks with axe in three
    themes took near 30 s. The phones' cases take the slow time (`test.slow()`).

  Then, on a fresh database (`i0wf_e2e`, made again as `tools/e2e-db.sh` makes its own;
  `repeat2/summary.txt`): the duplicates spec in its own order, 8 passed; the pair's two cases,
  then the queue's two after them, 2 and 2 passed; the four duplicates cases ten times, 40 passed;
  the results' two cases ten times, 20 passed; the phones' two ten times, 20 passed (12 s each).
  The audit log's two (C4) are under C4.
- **Found by the cases, fixed** (`SideBySide.module.css`): set (a) on Notes not complete failed at
  800 px with text spacing, "Open", "Open", "chart" split (`c2b/incomplete.log`). The component's
  part 1 (`ccdb7bd`) had widened the rule that makes a cell's lists wrap as their cell does from
  `.stacked :is(th, td) :is(ul, ol, li)` (specificity 0,1,2, base's) to `.stacked :is(th, td) *`
  (0,1,1), and the visits' `.plain > li { overflow-wrap: anywhere }` (`encounters.module.css`, as
  specific and loaded after) then won: in columns the list's words wrapped anywhere and were left
  out of the width the page measured, so the column was drawn narrower than "Open"
  (`c2c/zz-c2-wrap.spec.ts`, `c2c/wrap.log`: the `li` computed `anywhere` in a `break-word` cell).
  The rule is now `overflow-wrap: inherit !important`, as its comment says why: whatever a page's
  own rule says, a cell's descendants wrap as the cell does. Notes not complete and the two
  queues (`SignatureQueue`) hold `.plain` lists in a cell. Bite `c2-cell-inherit`.
- **The 2 px to spare** (RB-2: a column held at its narrowest is rounded down to the pixel; this
  paragraph is C2's first build, which the measuring's first finding below replaced).
  Measured first with the margin taken out (`if (needed <= width)`), every data-set case's pages
  swept so each table's room stood within its first pixel above its need (`bites-run/c2-margin/`,
  `margin.jsonl`): Notes not complete split "Older" (of "Older than a day") with 0.06 px to spare
  plain and 0.11 px spaced, and the duplicates queue "Possibly" with 0.48 px plain and 0.41 px
  spaced; no other table split there. None of the 23 data-set cases failed under that bite: none
  puts a table that close to its need. So a case of its own holds the margin:
  `encounters.spec.ts`, "Notes not complete stacks until its columns have 2 px to spare, where a
  column rounded down would split a word", through `expectRoomToSpare` (`e2e/helpers.ts`): the
  first table in main is given a box of its need (measured as the page measures it) plus 0.25 px,
  then plus 2.25 px, at the viewport's own width, plain and spaced, so no breakpoint of the page's
  comes into it; stacked in the first, columns in the second, with no word split in either. A
  first version that moved the viewport instead met the page's 640 px breakpoint on a fresh
  database (Notes' edge was 645 px there), so it set the box. Under the bite it fails on its
  assertion: "notes not complete in a room 0.25 px wider than the 596.72 px its columns need: table
  words split that fit a line", `["Older", "Older", "Older", "Older"]`. Ten times
  (`--repeat-each=10`): 10 passed.
- **Bites** (each built into a scratch worktree at `15f3c5f` and the 23 data-set cases run alone
  against it, `bites-run/<id>/summary.tsv`; C6's script runs the file's):
  - `c2-measure` (columns from 640 px whatever they need): 20 of 23 fail at 640 px, both sets,
    each on its assertion ("notes not complete at 640 px: table words split that fit a line",
    "/audit, a long name at 640 px scrolls sideways at 640 px"). The file names Notes not
    complete's two.
  - `c2-anywhere` (the stacked cells' `anywhere` taken out): 18 of 23 fail, set (a)'s at 320 px
    (RA-1; the queue, Notes not complete, both signature queues, Members, the audit log spaced),
    set (b)'s at 320 or 640 px (RB-1), and the scripts-off case at 320 px. The file named Notes
    not complete's two and the scripts-off case; at the head it names set (b)'s and the scripts-off
    case (C6).
  - `c2-margin` (columns when the need fits with nothing to spare): the case above.
  - `c2-contain` (the box's containment taken out): none can fail, and the file lists it retired
    with the reason. The card asks for a case where text spacing makes a table that fit stop
    fitting. There, a table drawn in columns widens a box without containment to exactly what its
    columns need, so the page reads a room not 2 px wider than the need, stacks the table before
    paint, and main shrinks back: the margin holds the case. Taken out together, `c2-contain` and
    `c2-margin` fail 17 of the 23 at 640 px (scrolls sideways, or a word split;
    `bites-run/c2-contain+c2-margin/`); either alone, none.
  - `c2-cell-inherit`, above.
- **Found by the cases, not built** (outside the tables, files not this unit's; probes in the work
  folder):
  - A patient's page: the Details list (`dl.px-facts`, `globals.css`) keeps a one-word name or
    alias whole: with the 41-letter name the page scrolls 67 px at 320 px (`c2b/zz-c2-culprits.spec.ts`,
    `c2b/culprits.log`: "text in DD … over 67"). Set (b)'s case on that page holds no one-word name
    for that reason (neither of its tables shows the patient's name).
  - A member's page: the Details list keeps the member's email whole: an address of 25 characters
    (`demo.1a2b3c4d@example.com`, as the C1 case invites) scrolls the page 2 to 6 px at 320 px with
    text spacing, by its letters' widths (`c2c/zz-c2-member.spec.ts`, `c2c/member.log`: "text in DD
    … over 6"). The members cases invite an address of 20 characters for that reason.

### C3. Long words outside the tables (RA-5, RA-9; review B's Limits)

- **Changed.** A line of typed text outside a table wraps anywhere, as X3's headings and `.px-list`
  do: a word longer than its line breaks, a word that fits stays whole.
  - `globals.css`, beside the rules they change, with a comment as X3's: `.px-who span` (the top
    bar's name and team), and `overflow-wrap: anywhere` in `.px-alert` (so "Severe allergy: …",
    `PatientHeader.tsx` lines 76 to 78, and every other alert box) and `.px-warn` ("Allergies: …",
    lines 80 to 86). `PatientHeader.tsx` itself is unchanged: its two lines take the global rules.
  - The pair page (`team/duplicates/[pairId]/page.tsx`): the note for field staff, the "Full
    charts:" line and the line naming who said the newer record was someone else take
    `BREAKS_ANYWHERE`, a new class of the pattern's module (`SideBySide.module.css` `.anywhere`,
    exported from `SideBySide.tsx` beside `WHOLE_VALUE`).
- **Tests.** Each failed at the build before C3 on its assertion (`c3/red.log`: the top bar case
  "Home, a long display name at 320 px … scrolls sideways … Received: 142"; the pair's "at 640 px
  scrolls sideways … Received: 674"; the header's "Severe allergy at 320 px … Received: 139"), and
  passes after, 10 times each (`--repeat-each=10`: 30 passed).
  - `a11y.spec.ts`, "a signed-in name typed as one long word breaks in the top bar, at 320 px and
    with text spacing": billing@example.com named `riley.chen.billing.desk.northside@example.org`
    while the case runs (`withStaffNamed`, below), signed in as them, Home through
    `expectReflowWithSpacing` with axe.
  - `patient-flags.spec.ts`, "a substance typed as one long word breaks in the header’s allergy
    line, at 320 px and with text spacing": "Demo: methylprednisolonehydrocortisonedexamethasone"
    (43 letters in one word), severe on one patient and mild on another, each page through
    `expectReflowWithSpacing` with axe.
  - `duplicates.spec.ts`: the pair's cases paste into the note again, in data set (b) (C2): "the
    pair page breaks only a word longer than its line: a one-word name and alias, an email for a
    name, pasted words" checks the note, the "Full charts:" link named with the 41-letter name and
    the "… saw this match when making the newer record" line naming the maker by an email (the
    newer record's create carries a `matchCheck` that dismissed the older one).
- **Shared.** `e2e/helpers.ts`: `withStaffNamed(names, check)` renames seeded staff by email while
  `check` runs and puts their names back after, as it fails or passes. No route renames a person,
  so it writes `sineobex.users.display_name` as the API's own role, through `psql` on
  `E2E_API_DATABASE_URL` (playwright.config.ts's), as `note-types.spec.ts` writes an offer. Its
  `import { execFileSync } from 'node:child_process'` is the one line of `helpers.ts` outside the
  brief's range (the file's imports). `LONG`, the words of C2's two data sets, sits beside it.
- **Bites** (C6's script runs them): `c3-who` (the top bar's rule out), `c3-alert` and `c3-warn`
  (each alert rule out), `c3-pair-note`, `c3-pair-charts` and `c3-pair-dismissed` (each line's class
  off).
- **Found beyond the card, not built** (findings, with probes):
  - The pair page's record choice, shown once Merge is chosen (`DecisionForm.tsx`, its labels in
    `.px-check`'s `1fr` column), holds each record's name: with a one-word name of 41 letters the
    page scrolls 165 px at 320 px, 251 px with text spacing (`c3/zz-c3-pair.spec.ts`,
    `c3/pair-mine2.log`). Neither file is this unit's: a question for whoever owns them.

### C4. The audit log (`AuditSearch.tsx`)

- **Probed first** (`c4/zz-c4-audit.spec.ts`; `c4/audit-probe.log`, `c4/audit-probe-o.log`), at
  this round's head before C4 (built from `79342f2`'s tree, the audit table as at 2c6f95c): the
  admin named as each set names staff, or by their seeded name, and everything they did in the team
  searched, 100 entries. A sign-in belongs to no team (`session.started` is written outside any
  team's scope), so the team's log never lists one: the person's searches and reads are the "few
  actions". The page scrolls sideways, the table as wide as its longest words (no word split: a
  plain table never splits one, it widens the page instead):

  | Width | Usual names ("Alex Rivera (demo)") | Set (a) | Set (b) |
  |---|---|---|---|
  | 320 px | 367 px, spaced 477 | 466, spaced 601 | 628, spaced 808 |
  | 640 px | 47, spaced 157 | 146, spaced 281 | 308, spaced 488 |
  | 960 px | 0, spaced 77 | 66, spaced 201 | 228, spaced 408 |
  | 1024 px | 0, spaced 13 | 2, spaced 137 | 164, spaced 344 |
  | 1280 px | 0 | 0 | 0, spaced 88 |

- **Changed.** The results table is drawn by `<StackedTable>`: When is its row header
  (`<th scope="row">`), Who, Action, Record and From each labelled (`data-label`). No first guess:
  the table comes only with a search's answer, which the page's script draws and decides before the
  browser first paints it; with scripts off the search is not answered (a finding below), so no
  server HTML ever holds the table. The comment above it says so, with what was measured.
- **After** (at C4's commit, `15f3c5f`, before the measuring's fixes; the head's widths are in
  C5's table) (`c4/after-zz-c4-audit.spec.ts.log`, `c4/after-zz-c4-audit-o.spec.ts.log`,
  `c4/after-zz-c4-sweep.spec.ts.log`): with each set, nothing scrolls sideways from 640 px, plain or
  spaced, and no word of the table splits at any width. The table draws columns from 696 px with
  the usual names (808 px spaced, stacked again from 960 to 1040 px, where the navigation takes a
  column), from 792 px with set (a) (stacked again from 960 to 1024 px; 928 px spaced, stacked again
  from 960 to 1160 px) and from 1200 px with set (b) (1376 px spaced). At 320 px the page still
  scrolls 112 px (194 px spaced), with any data: the Person list (below).
- **Tests** (`admin.spec.ts`): "the audit log keeps its short words whole beside a long name, in
  columns and stacked" (set a) and "the audit log breaks only a word longer than its line: a name
  typed as an email" (set b). The admin is renamed while the case runs (`withStaffNamed`, both
  seeded staff as the members cases name them); everything they did is searched twice, so the
  second search finds the first at least, waiting for its answer to be drawn; the first row's row
  header and its Who are checked; then `expectTableWords` (640 to 1280 px, plain and spaced) and,
  with the search form taken out of the page (the Person list's own finding, below),
  `expectReflowWithSpacing` with axe in three themes at 320 px. Ten times each on a fresh
  database, 20 passed (`repeat2/audit-x10.log`, 3.6 minutes).
- **Departures.** The cases take the search form out of the page before the checks at 320 px:
  with it, the Person list (not the table) widens the page, whatever the table does.

### C5. What the comments and the report say (RA-6, RA-7, RB-4)

- **Changed** (comments only; no rule, value or copy):
  - `SideBySide.module.css`: the header says the rule as C2 builds it (the page decides, before it
    paints and again when the room or the table changes size; what it measures and when; no width
    chosen by hand but the first guess); the cells' comment says why a stacked cell wraps anywhere
    (RB-1: `break-word` kept a long name in the width main is sized by) and why a cell's descendants
    inherit with `!important`; the `.whole` comment says what a value kept whole costs (RB-4).
  - `SideBySide.tsx`: `WHOLE_VALUE`'s comment says its cost (each one moves up the width from which
    the table draws columns). Its old doc, with `FREE_TEXT` and "so nothing scrolls sideways at
    320 px", went with C2's first part (`ccdb7bd`); `StackedTable`'s doc is the rule's now, and says
    what a page gives it and that no width is measured by hand any more but the first guess.
  - `FieldHistory.tsx` line 9 (RA-7): C5's first part (`fd6631e`) made the doc say what the table
    then did: it stacks wherever the columns' words don't fit, and below 1280 px until the page has
    measured, no longer "below 640 px". With its first guess now 640 px (below), the doc says below
    640 px again, which is now true.
  - Each page's comment on its width (RA-6) says its first guess and what was measured: with usual
    words (and the seeded data, where the seed holds the table), with set (a) and with set (b),
    plain and with text spacing (C5's second part, after the measuring's three fixes below, which
    change what a page measures; the table below). Each first guess was kept or changed by what the
    page decides with usual words: four changed, to the guess that differs least from that decision.
    A chart's history (`FieldHistory.tsx`) from 1280 to 640 px (with usual words its columns fit
    from 640 px, 688 px spaced); the allergies (`patients/[patientId]/page.tsx`) and Phones
    (`team/devices/page.tsx`) from 800 to 640 px (from 640 px plain, 656 and 680 px spaced); the
    search results (`SearchForm.tsx`) from 800 px to none, as the audit log's: they come only with
    a search's answer, which the page's script draws and decides before the browser first paints
    it, so their first guess was never painted. The Flags history keeps 1280 px: with usual words
    its columns fit from 1088 px plain (and from 848 to 952 px, before the navigation takes a
    column) and from 1240 px spaced; counted over the widths from 640 to 1440 px by 8, a first guess
    of 1280 px paints otherwise than the page then decides at 43 of them (38 plain, 5 spaced), 1024 px
    at 49, 800 px at 77 (`guess-best.mjs measu/widths.jsonl`). The other seven keep 640 px: with
    usual words every one draws columns from 640 px, plain and spaced. Members' and a member's
    history's comments are new; the member history's old one
    ("a reason may be one long word; the other columns keep theirs whole") described the free-text
    rule C2 removed.
  - `e2e/helpers.ts`, `expectTableWords`' doc: its widths named for what they are now (640 px, the
    narrowest that may draw columns; 800 and 1024 px, where a first guess draws them before the page
    has measured; 960 px; 1280 px), and `StackedTable` in place of `STACKED_TABLE`.
- **Each table's width: its first guess, and what was measured** (at 96ae1e1's build, on my own
  stack and a fresh database: `meas3/` holds the seeded data's sweep, `seedw/zz-seedw.spec.ts`, then
  every data-set case with the widths, keep and console hooks, set (a)'s cases before set (b)'s;
  `measu/` holds set (a)'s cases again on a fresh database with their long words made usual by
  `stack/own-e2e-w.sh`'s `USUAL_WORDS`: the 18-letter surname "Okafor", the 19-letter medicine
  "amoxicillin", the clinical words everyday ones; `widths-table.mjs` makes the table). Each cell:
  the widths from 640 to 1440 px, by 8, at which the page drew the table in columns, plain / with
  text spacing; "640+" is from 640 px to 1440 px; a gap from 960 px is where the navigation takes a
  column; "never" is stacked at every width to 1440 px; "–" is no such table in that data (the seed
  holds no allergy, flag, draft note, signature, phone or member's change).

  | Table | First guess (was) | Seeded data | Usual words | Set (a) | Set (b) |
  |---|---|---|---|---|---|
  | Duplicates queue | 640 | 640+ / 640+ | 640+ / 640+ | 640+ / 712+ | never / never |
  | A pair | 640 | 640+ / 640+ | 640+ / 640+ | 656+ / 768–952, 1008+ | never / never |
  | A chart's history | 640 (1280) | 640+ / 704+ | 640+ / 688+ | 824–952, 1064+ / 1224+ | never / never |
  | Allergies | 640 (800) | – | 640+ / 656+ | 776–952, 1016+ / 904–952, 1144+ | never / never |
  | Flags history | 1280 | – | 848–952, 1088+ / 1240+ | 1360+ / never | never / never |
  | Search results | none (800) | 640+ / 680+ | 640+ / 672+ | 832–952, 1072+ / 1208+ | never / never |
  | Notes not complete | 640 | – | 640+ / 640+ | 648+ / 752–952, 992+ | 1280+ / never |
  | Co-sign queue | 640 | – | 640+ / 640+ | 640+ / 640+ | 896–952, 1136+ / 1320+ |
  | Attestation queue | 640 | – | 640+ / 640+ | 640+ / 640+ | 904–952, 1144+ / 1328+ |
  | Team members | 640 | 640+ / 640+ | 640+ / 640+ | 640+ / 672+ | 776–952, 1016+ / 912–952, 1152+ |
  | A member's history | 640 | 640+ / 640+ | 640+ / 640+ | 664+ / 776–952, 1016+ | never / never |
  | Phones | 640 (800) | – | 640+ / 680+ | 704+ / 808–952, 1048+ | 896–952, 1136+ / 1296+ |
  | Audit log | none | 664+ / 768–952, 1008+ | 696+ / 800–952, 1040+ | 792–952, 1032+ / 928–952, 1168+ | 1208+ / 1392+ |

  Set (b)'s "never" is a word wider than any column main can give: a pasted string of 150
  characters, or a 41-letter name in a table that shows it twice. Every data-set case passed in
  these runs (23 in `meas3/cases/summary.txt`, set (a)'s 11 again in `measu/summary.txt`), and
  the four tables whose first guess changed passed their cases again on the rebuilt head
  (`c5b/`: 9 passed).
- **Corrections of I0-words' report** (`reports/i0-words.md`, not edited; for the coordinator to
  carry into the landing documents, review B's RB-4):
  - Open question 2 says a cell that keeps its words whole and holds a typed word wider than its
    table widens it "in columns", that "Stacked (below each table's width) it breaks, as
    everything does", and that a name of one 80-character word "would scroll the page sideways
    from 640 px". Both premises were wrong at I0-words' head: a stacked cell that is not free text
    wrapped with `break-word`, which keeps a word in the cell's narrowest width, so a long word
    widened main and the page from 320 px. Members scrolled 285 px at 320 px with a display name
    typed as an email address, Patients 239, the queues 188 to 207, Notes not complete 167, a pair
    159 (this report's reproductions, RB-1); with text spacing an 18-letter word did too (RA-1). With
    C2 the question is gone: stacked, every cell wraps anywhere, and a table draws columns only
    where every word fits. Don't copy the question's premise into 13.4, risk 14 or
    `accessibility.md`.
  - The card table's last row says Members is "unchanged". Its cells went from wrapping anywhere
    (the stacked table pattern's rule before I0-words, `de23687`) to `break-word` with the rest of
    the pattern, and it was RB-1's largest case. The row should read: Members, 640 px, no free text,
    its cells' rule changed (anywhere to break-word), and with a display name typed as an email it
    scrolled 285 px at 320 px.

### C6. Bites a landing can run (RA-8)

- **Changed.** `docs/plan/phase-6-orders-inventory-alerts/bites/i0-words-fix.json`: the round's
  bites in the shape of the others (the header of `tools/bites.mjs`), each test written
  `{"runner": "playwright", "file": "e2e/<spec>.ts", "name": "<the case's title>"}` from
  `apps/portal`: 19 entries, 17 that run and 2 retired with the reason (`c2-margin`, `c2-contain`;
  C2 and the measuring's first two findings say why). Every commit since C1's carries the file as
  it then stood.
- `docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix-bites.mjs`, beside this report,
  runs the file today. **Until `tools/bites.mjs` has a Playwright runner (the coordinator's), this
  script runs these bites.** It makes a worktree at the revision it is given, installs it, builds
  the portal once from the committed source for the bites whose rule is in `apps/portal/e2e/` (the
  check's helpers) and again for each other bite with its rule taken out; under the lock it runs
  `tools/e2e-db.sh` and then each case the bite names, each in a Playwright run of its own (`CI=1`,
  the desktop project, and the narrow one too when the title carries `@responsive`), so a failed
  case never leaves the next case of its spec unrun; it puts the rule back after each bite and
  checks the worktree is as committed, or stops. Its verdict is `tools/bites.mjs`'s: a case bit
  when it was found, ran and failed, and each of its errors is an expect's own failure
  (`expect(received)…`, `expect(locator)…`, `expect(page)…`, with a case's message before it or
  not); a case that passed, was not found, did not run, timed out or failed on anything else (a
  page closed, a server that did not start) is a FAIL. Logs and each run's JSON report go beside
  the worktree. From the repository root:

  ```sh
  CI_LOCK=<lock> ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres \
  PW_CHROMIUM_PATH=/opt/pw-browsers/chromium \
    node docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix-bites.mjs \
      docs/plan/phase-6-orders-inventory-alerts/bites/i0-words-fix.json <rev> [--work <dir>] [--keep] [id...]
  ```
- **Run at the head** (`ecfb445`, the script's own commit; `c6/run.out`, logs and each case's JSON
  report in `c6/wt-logs/`; 5 min 33 s, with 16 builds: one from the committed source and one for
  each of the 15 bites whose rule is in the source): 16 of the 17 bit, every failed case on its
  expect:

  | Bite | Taken out | Cases (each failed on) |
  |---|---|---|
  | `c1-stacked-line` | a stacked cell's line from its own box (the table's line for every cell) | C1's admin case: "a word wider than its cell’s line may break", the address reported |
  | `c1-restore-on-failure` | the restore in a `finally` | C1's a11y case: the viewport left at 320 px |
  | `c3-who` | `.px-who span`'s rule | the top bar case: Home scrolls sideways at 320 px |
  | `c3-alert`, `c3-warn` | `.px-alert`'s, `.px-warn`'s rule | the allergy line case: "Severe allergy", "Allergies" at 320 px scroll sideways |
  | `c3-pair-note`, `c3-pair-charts`, `c3-pair-dismissed` | `BREAKS_ANYWHERE` on the pair page's three lines | the pair page case: scrolls sideways at 640, 320 and 320 px |
  | `c2-cell-inherit` | `!important` on the cells' descendants | Notes not complete (a): "table words split that fit a line" at 640 px |
  | `c2-measure` | columns whatever they need | Notes not complete (a) and (b): scrolls sideways at 640 px |
  | `c2-anywhere` | the stacked cells' `anywhere` | Notes not complete (b) and the scripts-off case at 320 px bit; **Notes not complete (a) passed**: a FAIL (below) |
  | `c2-columns-normal` | `break-word` in columns again | Notes not complete's room case and the duplicates queue (a): a word split in a room of exactly the columns' need (596.72 px, 548.23 px) |
  | `c2-room-asks` | the room's containment back | the results' room case (1440 px: stacked where 732.63 px of columns fit 1102) and the members' window case |
  | `c2-room-most` | the room read as the table is drawn | the members' window case: stacked at 1440 px after 600 px |
  | `c2-room-grid` | a plain box | Notes not complete (a) and (b): scrolls sideways at 640 px |
  | `c2-room-window` | no decision on the window's width | the members' window case: stacked at 1440 px after 600 px |
  | `c4-audit` | the audit table as a plain table again | both audit cases: scrolls sideways at 640 px (spaced, and plain) |

  `c2-anywhere`'s set (a) case (Notes not complete with 18-letter names) failed at 320 px under
  this bite at `15f3c5f`, and at the head it passes with the rule out: its words fit their stacked
  lines at 320 px, so nothing scrolls without the rule; only a word longer than its line needs it.
  In between the room became a grid that asks main for the table's widest (`f6329bc`); which of its
  effects keeps the word in its line I did not measure. The bite is narrowed to its other two cases,
  which bit, with a `note` and `repointed` saying so (as the other bites files do), and run again
  at the commit that narrows it, `05f6d21` (`c6b/run.out`, logs in `c6b/wt-logs/`; 42 s, one
  build): **bit**, both cases on their expect (Notes not complete (b): "notes not complete, one
  long word at 320 px scrolls sideways at 320 px"; the scripts-off case: "/team/members, scripts
  off, at 320 px scrolls sideways"). So all 17 bites that run bite.

## Found by this round's measuring (C2's component, fixed in this round)

Measuring each table for C5 (every data-set case run spec by spec on my stack with three hooks:
each table's decision at every 8 px from 640 to 1440 px, plain and spaced, `meas/widths.jsonl`;
each table's room set 2 px above its need at the first width that draws columns, `meas/margin2.jsonl`;
the accessibility tree and the Tab order against the base's at 1280 and 320 px, `meas/keep.jsonl`)
found three faults in C2's component, each fixed in its own commit (below):

1. **2 px to spare does not hold a column's words.** The duplicates queue with set (a) and text
   spacing, its room 2.67 px wider than its columns need (659 px, need 656.33): columns, and
   "Possibly" split (`meas/margin2.jsonl`). A probe (`margin3/zz-dup-margin.spec.ts`,
   `margin3/out-a.jsonl`) set the queue's room at 0 to 30 px above its need and read each column:
   Chromium gives the "How alike" column a narrowest width (60.734 px of content plain, 77.047 px
   spaced) a little short of its own longest word ("Possibly", 60.891 and 77.219 px), and shares
   the room's excess among the columns by how much each could grow, so a column beside a long note
   gets almost none of it: "Possibly" split at 2, 2.25, 2.5, 2.75 and 3 px to spare, plain and
   spaced, and stayed whole from 3.5 px. No margin is safe for every table. With the cells'
   `overflow-wrap: normal` set after the page's decision (a word never breaks in columns), no word
   split and no cell's content went past its cell, at any spare from 0 px.

   **Fixed** ("Tables: in columns no word breaks, so columns come from the very width they need"):
   in columns, and while the page measures, a cell's `overflow-wrap` is `normal`
   (`SideBySide.module.css`), so no word breaks there; a word a fraction of a pixel too wide for its
   column runs into the cell's padding. The page draws columns from the very width they need
   (`StackedTable.tsx`, `needed <= most`): no margin. `expectRoomToSpare` (`e2e/helpers.ts`) sets the
   first table's room a quarter of a pixel short of its need (stacked) and then 0, 0.25, 1, 2, 2.5 and
   3 px over it (columns, no word split), plain and with text spacing. The encounters case is
   retitled "Notes not complete draws columns from the width they need, and splits no word with
   little room to spare", and the duplicates queue's set (a) case ("the queue keeps its short words
   whole beside long names and a long note, in columns and stacked") runs the check too, where the
   measuring found the split. Both pass, the first 3 times and the second twice in a row
   (`margin-fix/enc.log`, `margin-fix/dup.log`). Bite `c2-columns-normal` (`break-word` in columns
   again); `c2-margin` retired, with the reason.
2. **Main shrank to what is not the table.** `.px-main` is centred by auto margins in the shell's
   grid, so it is as wide as its content asks, up to its track; with `contain: inline-size` the
   table's box asks for nothing, so on a page whose other content is short, main shrank and the
   table stacked where the base drew columns (`mainw/mainw.mjs`, `mainw/mainw.out`, the seeded
   data, head against base): at 1440 px Team members' main is 656 px with the table stacked in
   558 (base: 1098, columns 1000), a chart's history 749 (base 1179), a pair 728 (base 1023), the
   co-sign queue 1003 (base 1184), the duplicates queue 1071 with the table stacked (base 1200,
   columns); Patients' results for "Jon" in 630 px at every width from 800 px
   (`mainw/search.mjs`, `mainw/search-jon.out`; base 702 to 1102). The keep comparison's tree
   differences at 1280 px (a chart's history, a patient's page, the results) were this.

   **Fixed** ("Tables: the room asks main for the table's widest, as a table in main did"): the
   table's box is a grid whose one column may shrink to nothing (`display: grid;
   grid-template-columns: minmax(0, 1fr)`, `SideBySide.module.css`). At its narrowest it asks main
   for nothing, so a long word still can't widen main or the shell's track (X3); at its widest it
   asks for what the table does, so main is as wide as it was with a plain table in it. The page
   reads the room while the table is drawn at its narrowest (`data-measure`, `StackedTable.tsx`),
   when the table asks main for no more than its columns need: the most main can give it. Read as
   the table is drawn, a stacked table that asks for less than its columns need would keep main
   narrow and itself stacked on a window wide enough for its columns. No extra layout: the room is
   read in the same one as the need. Patients' results for "Jon" are in 1102 px again at 1440 px,
   942 at 1280, 686 at 1024 and 702 at 800, as the base drew them (`mainw/search.mjs`). Case
   `patients.spec.ts`, "the results have the room a table in main had, on a wide window and after a
   narrow one", through `expectRoomAsInMain` (`e2e/helpers.ts`): the table draws columns exactly
   where their need fits the room at main's widest, and in columns the room is as wide as the
   table's widest (each cell on one line) asks; at 1440 px, then 640, 1024 and 1440 px. 3 passed
   in a row (`room-fix/new.log`). Bites `c2-room-asks` (C2's containment back), `c2-room-most` (the
   room read as the table is drawn) and `c2-room-grid` (a plain box); `c2-contain` retired with the
   reason.

3. **A wider window left a stacked table stacked.** The page decided when a table's box or the
   table changed size, and only then. Stacked, a table asks main for its lines only, and main is as
   wide as its content asks: where main holds little else, a wider window changes neither the box
   nor the table. Signed in as Logistics (who may see Team members but not invite anyone, so main
   holds the list and its heading), the list stayed stacked at 1440 px after 600 px, its columns
   needing 374 px of the 1102 main could give them, and at every width after until a reload
   (`roommost/logistics.mjs` against f6329bc). The measuring's sweeps met it too: they go from
   640 px up, and Team members' list with set (a) never drew columns (`meas2/widths.jsonl`), so
   the widths measured before this fix are not the pages'. Found while checking the bite
   `c2-room-most`, which the results' case did not hold (stacked, the results' lines are wider
   than their columns need): the case sought for it, a table whose stacked lines are narrower than
   its columns, failed with the rule in place.

   **Fixed** ("Tables: the window's width decides every table again"): the observer also watches
   the root (`document.documentElement`), whose width is the window's less a scrollbar, and a
   change of that width decides every table (`StackedTable.tsx`); a change of the root's height
   alone decides nothing. Case `admin.spec.ts`, "the members list draws columns again on a wide
   window after a narrow one, with nothing wider beside it": signed in as Logistics, at 1440 px,
   then 600, 1440, 640, 1024, 600 and 800 px, `expectRoomAsInMain` at each width from 640 px and
   stacked below it. 3 passed in a row (`window-fix/head.log`); at f6329bc it fails on its
   assertion, "the members list at 1440 px, after 600 px: columns needing 373.61 px, 819.27 at
   their widest, the room at most 1102.00", Expected "columns", Received "stacked"
   (`window-fix/prefix.log`). Bite `c2-room-window` (no decision on the window's width); the bites
   `c2-room-most` and `c2-room-asks` name this case too.

## What must keep working, at the head against 2c6f95c

- **Below 640 px, at 320 px, axe and the existing checks.** Every table stacks below 640 px as at
  2c6f95c, its row header first and every cell labelled: at 320 px the accessibility tree is the
  base's on every page compared (below). Nothing scrolls sideways at 320 px, plain or spaced: each
  data-set case's `expectReflowWithSpacing`, and the reviews' probes at the head (below). Axe passes
  in the three themes in those cases and in `a11y.spec.ts`. Every existing `expectReflow`,
  `expectReflowWithSpacing`, `expectAccessible` and `expectNothingStored` call is unchanged and
  passes in the whole suite (Checks, below).
- **The accessibility tree at 1280 and 320 px, with the cases' data** (`meas3/keep.jsonl`, at
  96ae1e1's build: each data-set case's pages loaded on the head and on 2c6f95c, their ARIA
  snapshots compared with the whitespace of the hidden header cells aside; 22 page-widths per data
  set): the same in 37 of 44. The 7 that differ are all at 1280 px, where the head stacks a table
  the base drew in columns: a patient's page with set (a), the Flags history, whose columns split
  words at the base (RA-4); and six pages with set (b)'s one long word, which fits no column main
  can give (the duplicates queue, a pair, a chart's history, a patient's page, the search results,
  a member's history). There each stacked cell's name begins with its column's label (its
  `data-label`, drawn before it: "How alike: Likely the same person"), and a pair's provenance
  list, shown when its table is stacked, comes before the table: the tree the base draws for the
  same table stacked, as both draw it at 320 px. C2 decides this on purpose; the comparison has no
  other difference.
- **The Tab order** (the same runs): the same stops in the same order on every page and width, 44 of
  44, and at the head every stop's ring inside the viewport (none outside in any of the 44). The
  base differs only in rings outside the viewport, 36 stops, all at 320 px with set (b), where its
  page scrolled sideways (RB-1). The focus a search moves to Patients' results is kept
  (`SearchForm.tsx`: the table's `ref` and `tabIndex={-1}`, on `<StackedTable>`), held by
  `patients.spec.ts`, "a misspelled street name finds the patient, from the keyboard, and nothing
  typed reaches an address, title or history" (`expect(results).toBeFocused()`).
- **No visible text changes**, and no data or route change: the branch changes no string a page
  shows (classes, components and comments only; C4 makes the audit log's When cell its row header,
  with the same words), and no file outside `apps/portal` but this round's report, script and bites
  file.
  The component keeps nothing anywhere: no storage, no address, no title.
- **Each page's console in the cases' runs** (`meas3/console.jsonl`: every data-set case, each
  page's console recorded by the hook): at the head 16 messages, each "Failed to load resource: the
  server responded with a status of 404" for the favicon on the sign-in page, and nothing else. The
  base's pages, loaded for the comparison above, logged the same 404 once per page they loaded
  fresh, 21 times (`meas3/keep.jsonl.base-console`). No page logs at the head what it didn't at the
  base.
- **The time a decision takes on the largest table**: the audit log with 100 entries
  (`dectime/zz-dectime.spec.ts`, `dectime/out.jsonl`, at 96ae1e1's build, whose component the head
  keeps), from 1440 to 640 px and back, plain and with text spacing. A decision called by hand
  takes 6.3 to 8.6 ms plain where it draws columns, 14.0 ms at 640 px (stacked), and 12.4 to
  18.6 ms with text spacing; the observer's callbacks on one resize take 3.8 to 23.1 ms plain and
  7.8 to 35.8 ms spaced, the longest when the decision changes and a second pass runs. The page
  decides on a change of size, zoom, text spacing, rows or words; never on scroll or input.
- **The presets' tables are unchanged**: no presets file differs from 2c6f95c, and
  `VersionHistory` and `UpdateOffer` keep `ScrollTable` (`apps/portal/src/components/presets/`).
- **The four shards** (the run of `tools/ci-local.sh` at `05f6d21` under Checks, below: each shard
  on a fresh database, as CI runs it; each time Playwright's own): 280 cases, every one passed.
  Shard 1, 70 cases in 5.7 min; shard 2, 76 in 8.8 min; shard 3, 66 in 4.5 min; shard 4, 68 in
  7.5 min. Before, at the base (I0-words' own run of `tools/ci-local.sh` at `d62ee88`, whose portal
  is the base's: `<scratch>/p6/i0-words/logs/ci-local.log`): 258 cases, 74 in 5.5 min, 59 in 5.2, 61 in 3.6 and
  64 in 5.8; on CI at `de23687` the shards took 5.5 to 7.5 min. The longest now, shard 2, is
  16.2 min inside CI's limit of 25 min a shard (`timeout-minutes: 25`); CI took up to 1.3 times the
  local times at `de23687` (4.2 to 6.3 min here), which would put shard 2 near 11.5 min there,
  13.5 min inside the limit. Playwright cuts the ordered list of cases into shards of about one
  count, so the 22 new cases (1.9 min in all: 14 in shard 1, 8 in shard 2) move every cut: shard 2 now runs from `encounters.spec.ts`
  through `note-types.spec.ts`, `patient-flags.spec.ts`, `patients.spec.ts` and most of
  `phones.spec.ts`, where at the base it began at `id-card.spec.ts`. The 258 cases both runs hold
  took 24.2 min against 19.8 min (22% more), every spec slower, those whose pages this round
  leaves alone too (the presets' pages by 18%). Little of that is this round's: on one build, on
  my own stack, four specs it leaves alone (`note-types`, `problems`, `id-card` and `presets`, 24
  cases) took 183.4 s with the head's helpers against 181.5 and 178.9 s with the base's, run in
  turn on fresh databases after a first run that warmed the portal (`helpcost/run.sh`,
  `helpcost/summary.txt`): the helpers' new waits for the tables' decision cost 1 to 2.5% there.
  The same 24 cases took 214.3 s in this run of `tools/ci-local.sh` and 170.7 s in the base's:
  the rest is the machine (the two runs were on different boots of it).

## Checks

At `05f6d21`, the last commit that changes more than this report's copy, from the worktree:

| Check | Exit | Result |
|---|---|---|
| `pnpm -s lint` | 0 | |
| `pnpm -s format:check` | 0 | |
| `pnpm -s typecheck` | 0 | |
| `pnpm -s --filter @sineobex/portal test` | 0 | 56 files: 603 passed, none skipped or failed |
| `node tools/phi-guard.mjs` | 0 | 1311 files clean |
| `node tools/card-check.mjs` | 0 | 3 cards clean |
| `node tools/decisions-check.mjs` | 0 | 375 markers clean |
| `git diff --check 2c6f95c7fc527c7a45166e4522db91c07214a26a..HEAD` | 0 | |
| `pnpm --filter @sineobex/portal build` | 0 | built with no `e2e-own` or `e2e-repro` in the tree (`checks.out`) |
| gitleaks on `2c6f95c..HEAD`, after each commit | 0 | 15 commits at `05f6d21`, no leaks; each commit pushed to `claude/p6-wip-i0-words-fix` |
| C6's script, every bite | 1 at `ecfb445`, 0 at `05f6d21` | 16 bit at `ecfb445`; `c2-anywhere` failed there on its set (a) case, was narrowed and bit at `05f6d21` (C6) |
| `flock <lock> env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres PORTAL_ENV=test PW_CHROMIUM_PATH=/opt/pw-browsers/chromium tools/ci-local.sh` | 0 | "All local CI checks passed.", 13:41 to 14:26 UTC (`ci-local.out`) |

The suites in that run of `tools/ci-local.sh` (passed / skipped / failed):

- The secret scan over the whole history (2221 commits): no leaks. The PHI guard, the cards and the
  decisions document as above; lint, format and types.
- The unit tests of the contract, tools, forms, presets and portal packages: exit 0 (pnpm prints
  nothing of a run over several packages under `-s`; the portal's alone, above, 603 / 0 / 0).
- Migrations, then the database tests, 497 / 0 / 0 (28 files), and the API's, 2156 / 0 / 0
  (70 files).
- The edge bundle under Deno (its smoke test passed) and the allergy readings under Deno; no
  contract drift, no forms drift.
- The phone: format, analyze, then 4792 / 29 / 0.
- The portal's build, then its end-to-end suite in CI's four shards, each on a fresh database:
  70, 76, 66 and 68 passed, none skipped, failed or flaky (280; times above).
- The phone against the real API (`tools/live-sync.sh`): 29 / 0 / 0, in five files.
- The website's types and build; actionlint and shellcheck.

## How C2's component decides, for a page's author

Draw the table with `<StackedTable>` (`apps/portal/src/components/StackedTable.tsx`) where you
would have written `<table className="px-table">`, with its `<caption>` and `<thead>` as before.
Give each body row a `<th scope="row">` first, what the row is, and every other cell a
`data-label` naming its column: stacked, the row header comes first and each cell is a line that
begins with its label.

The page then decides, before it paints and again whenever the window's width, the table's room or
the table changes (zoom, a reader's text spacing, fonts loading, rows or words coming and going):

1. Below 640 px the table is always stacked.
2. From 640 px it draws the table, for as long as it takes to read it and never painted, at its
   narrowest in columns: every word of every cell whole (free text too), each `WHOLE_VALUE` on one
   line. It reads that width and draws columns if it fits the room main gives the table. In
   columns no word breaks.
3. Otherwise the table is stacked: each cell a line of its own that breaks only a word longer than
   the line. Stacked or in columns, the table is never wider than its room, so it never scrolls
   the page sideways, whatever its words.

So you choose no width, but one:

- `firstGuess` (640, 800, 1024 or 1280; 640 if you give none) is how the server's HTML draws the
  table until the page's script has measured it, and how it stays with scripts off: stacked below
  that width, its cells breaking anywhere (so for that moment a short word may split in a squeezed
  column). Choose the width from which your table draws columns with the data a team usually has,
  so the first paint seldom changes, and say in a comment what you measured. A table that only the
  page's script draws (a search's answer, as the audit log's) needs none: it is decided before its
  first paint.
- `WHOLE_VALUE` (`SideBySide.tsx`) keeps a short value read as one, a time or a button, on one line
  in columns. Its whole width counts in what the table needs, so each one raises the width from
  which the table draws columns: use it only on a value short by nature.

Don't wrap the table in a scroll box or give it a width or a `min-width`. A line outside the table
that may hold one long word someone typed takes `BREAKS_ANYWHERE` (`SideBySide.tsx`). Test the page
with `expectTableWords` and `expectReflowWithSpacing` (`e2e/helpers.ts`) on data with the longest
words a team could type in each column (the two sets of `LONG`), and wait for the page's decision
with `tablesDecided` after any change of size you make yourself.

## Signatures and shared files another unit could meet

- `apps/portal/src/components/StackedTable.tsx` (new, a client component):
  `export function StackedTable({ firstGuess = 640, ref, className, children, ...props }:
  ComponentProps<'table'> & { firstGuess?: 640 | 800 | 1024 | 1280 })`. It renders
  `<div data-table-room><table className="px-table …" data-fit? data-measure?>`; a page passes its
  `<caption>`, `<thead>` and rows as children, and may pass `ref` and `tabIndex` (Patients' results
  do). I6's lists are drawn by it.
- `apps/portal/src/components/SideBySide.tsx`: `STACKED_TABLE`, `stackedTable(width)` and
  `FREE_TEXT` are gone (as is the pair's `FREE_FIELDS`); `WHOLE_VALUE` stays, and `BREAKS_ANYWHERE`
  is new (a line outside a table that may hold one long typed word). A page that imported one of
  the three gone names no longer builds: I6's pages, if written against I0-words' head, take
  `<StackedTable>`.
- `apps/portal/src/components/SideBySide.module.css`: the stacked table's rules now hang on
  `data-fit` and `data-measure`, and the table's box is `.room` (marked `data-table-room`), a
  one-column grid; `.free` is gone, `.anywhere` is new.
- `apps/portal/src/app/globals.css`: `.px-who span`, `.px-alert` and `.px-warn` wrap anywhere
  (C3); no other rule there changed.
- `apps/portal/e2e/helpers.ts` (the functions from `expectReflow` to `expectReflowWithSpacing`):
  `textSpacing(page, on, { decided = true } = {})` now waits for the tables' decision unless told
  the page's scripts are off; `tablesDecided(page)`, `LONG` (the two data sets),
  `withStaffNamed(names, check)`, `expectRoomToSpare(page, label)` and
  `expectRoomAsInMain(page, label)` are new; `tableWordsSplit()` measures a stacked cell's own line
  (C1); `expectReflowWithSpacing` restores in a `finally`. A spec that resizes the page itself
  waits with `tablesDecided` before reading a table.
- No route, schema, contract, data or permission changes; nothing under `services/`, `db/`,
  `packages/`, `apps/mobile/` or `tools/`.

## Lines C2 and C3 make stale (documents are not this unit's: for the landing)

The rule as built now, in one line, for each: *a table is drawn by `<StackedTable>`; the page draws
it in columns only where its narrowest width with every word whole fits main's room, from 640 px
(in columns no word breaks), and stacked everywhere else, each cell breaking only a word longer than its
line; no cell is marked free text; a first guess (640, 800, 1024 or 1280 px) is the width below
which the server's HTML stacks it until the page has measured; held by `expectTableWords` at 640,
800, 960, 1024 and 1280 px and `expectReflowWithSpacing` at 320 and 640 px, plain and with text
spacing.*

- **The design** (`docs/design/phase-6-orders-inventory-alerts.md`):
  - 2.3, the table's risk 14 row (line 299): "cells wrap at spaces, free text anywhere, the table
    stacked up to the width it needs … held by `tableWordsSplit` at 640, 800 and 1024 px". Now the
    rule above; free text is no longer a kind of cell.
  - 8, Screens (line 658): every I6 list "is a `STACKED_TABLE` on I0-words' rule … cells wrap at
    spaces, free text anywhere, the table stacked up to the width its columns need … `tableWordsSplit`
    at 640, 800 and 1024 px". `STACKED_TABLE`, `stackedTable()` and `FREE_TEXT` are gone: each list
    is a `<StackedTable>`, held at the five widths.
  - 13.3, Who owns each rule (line 870): "A table's words split only when wider than the table: the
    stacked table's remedy, held at 640, 800 and 1024 px". Now: in columns no word splits (columns
    are drawn only where every word fits); stacked, a word splits only when wider than its cell's
    line (C1's check); held at the five widths and at 320 px.
  - 13.4, I0-words' row (line 906): "(`SideBySide.module.css`, `SideBySide.tsx`: cells wrap at
    spaces, free text anywhere, a table stacked up to the width it needs) … (`expectTableWords`:
    `tableWordsSplit` at 640, 800 and 1024 px …)". The component is `StackedTable.tsx`; the pages
    are eleven tables on nine pages and the audit log (C4), not eight.
  - 13.4, I6's paragraph (line 1016, "each table on I0-words' rule"): still true, read with the rule
    above.
- **The plan** (`IMPLEMENTATION_PLAN.md`, risk 14, line 505): "The portal's stacked table pattern
  breaks a cell's words anywhere … The page never scrolls sideways. The Flags history's fix (… cells
  wrap at spaces, free text anywhere, the table stacked up to a wider width where it needs one) …
  held by the `tableWordsSplit` check … at 640, 800 and 1024 px". With I0-words' head the page did
  scroll sideways (RB-1); with this round the rule above holds it, and the risk can say so.
- **`docs/compliance/accessibility.md`**, "Table cells split short words" (lines 81 to 89): the same
  sentences as risk 14 ("The Flags history's fix (cells wrap at spaces, free text anywhere) … is the
  remedy"). It can say the remedy as built and what holds it.
- **`docs/plan/standing-rules.md`** holds no line on tables, so none is stale. Two lines it could
  take, for I6's pages: "A portal table is a `<StackedTable>`, row header first and every other
  cell labelled; no width but its first guess, which a comment explains" (C2) and "A line of typed
  text outside a table wraps anywhere (`BREAKS_ANYWHERE`, or a global rule beside the one it
  changes)" (C3).
- Not to copy anywhere: the premise of I0-words' open question 2 (C5's correction, below).

## Findings beyond the cards (not built: files not this unit's; probes in the work folder)

- **The audit log's Person list widens the page at 320 px** (`AuditSearch.tsx`'s form, drawn by
  `globals.css`'s `.px-form--inline` and `.px-field` rules). A `<select>` is as wide as its longest
  option, so once a member's display name is long the page scrolls sideways at 320 px whatever the
  table does: 112 px plain and 194 px with text spacing, with the members' set (b) name
  `quinn.<tag>.outreach.desk@example.org` in the list (the select 384 and 466 px wide). Hiding the
  Person list, or the whole form, takes it to 0; scripts off, the same 112 px; `min-width: 0` on
  each field does not shrink it (`c4/zz-c4-diag.spec.ts`, `c4/zz-c4-ablate.spec.ts`,
  `c4/zz-c4-off.spec.ts`; `c4/diag.log`, `c4/ablate.log`, `c4/off.log`). The C4 cases take the form
  out of the page before their checks at 320 px for that reason. A select limited to its field's
  width (`max-width: 100%`) is the likely fix, untried: a question for whoever owns the form rules.
  Today no other check reflows `/audit` at 320 px, and CI gives each shard a fresh database, so
  the names the members' cases leave reach no other check; a later one at 320 px on `/audit` after
  `admin.spec.ts` would meet them.
- **With scripts off, a server action answers 500.** The audit search posts to a server action;
  with scripts off the browser posts the form itself, and since every response carries
  `Referrer-Policy: no-referrer` (`apps/portal/src/proxy.ts` line 14) it sends `Origin: null`. Next
  refuses the action ("`x-forwarded-host` header with value `localhost:3191` does not match `origin`
  header with value `null`", "Invalid Server Actions request") and the page answers 500
  (`c4/zz-c4-off2.spec.ts`, `c4/off2.log`; the portal's log). Every form on a server action does
  the same with scripts off. So with scripts off no server HTML ever holds the audit table, and C4
  gives it no first guess. Whether the portal should work without scripts is a question for its
  owner; `no-referrer` is a deliberate privacy rule, and `strict-origin` would keep the path out of
  the header while sending the origin.

## What I could not do, and why

- `c2-contain` has no case that can fail: with the box's containment out, a table that fits widens
  the box without containment to exactly what its columns need, so the page stacks it before paint
  and main shrinks back. Its entry is retired with that reason; the grid room that replaced the
  containment has its own bites (`c2-room-asks`, `c2-room-grid`).
- `c2-margin` is retired: the 2 px margin it took out is gone (the measuring's first finding).
- The findings beyond the cards (above) are not built: their files are not this unit's.
- `tools/bites.mjs`'s Playwright runner is the coordinator's (C6); this round's script stands in.

## Open questions for the coordinator

1. The audit log's Person list widens the page at 320 px (112 px plain, 194 px spaced, with a long
   display name in it): `max-width: 100%` on a select in `.px-form--inline` (`globals.css`) is the
   likely fix, untried. Whose is it, and does it go in with I6, whose forms may meet the same?
2. With scripts off, every form on a server action answers 500 (`Origin: null` under
   `Referrer-Policy: no-referrer`, `apps/portal/src/proxy.ts`). Should the portal work without
   scripts? If so, `strict-origin` keeps the path out of the header and sends the origin.
3. The Details lists (`dl.px-facts`, `globals.css`) keep a one-word name, alias or email whole: a
   patient's page scrolls 67 px at 320 px with a 41-letter name, a member's page 2 to 6 px with a
   25-character email and text spacing. Give `.px-facts dd` the X3 rule (`overflow-wrap: anywhere`)
   as C3 did the top bar's?
4. The Flags history keeps its first guess of 1280 px, the widest: with usual words the page draws
   its columns from 1088 px (848 to 952 px before the navigation takes a column), so from 1088 to
   1279 px a page's first paint is stacked and turns to columns once measured. 1280 px differs from
   the page's decision at the fewest widths; 1024 px would paint columns that then stack at 1024
   to 1080 px. Keep it?
5. The design's As built for RA-10 (the Flags history drawn stacked from 1024 to 1279 px where the
   base drew columns): with C2 the page draws its columns wherever they fit, from 1088 px with usual
   words, and the first guess stacks it until measured (question 4).
