# I0-words-fix: report

The fix round of I0-words' two reviews (review A: RA-1 to RA-10; review B: RB-1 to RB-4), as new
commits on `p6/i0-words-fix` from `2c6f95c7fc527c7a45166e4522db91c07214a26a` (the PR head as pushed,
`de23687`, with I0-words' eleven commits; `apps/portal` is `3fe7949`'s exactly).

Work folder: `<work>/i0-words-fix/`
(the probes, their logs and outputs, the base copy, the stack scripts and the working bites file).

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

## Cards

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

### C2. A table draws columns only where its words fit, decided in the page (in progress)

- **The component** (`apps/portal/src/components/StackedTable.tsx`, a client component in its own
  file): every rule table is drawn by `<StackedTable>`, a `<table>` in a box (`data-table-room`)
  with `contain: inline-size`, so the table's room is main's and never its own. No scroll region,
  no Tab stop, no role or landmark of its own; the caption still names the table.
- **How it decides.** One ResizeObserver for every table on the page watches each box and table. In
  its callback (after layout, before paint), from 640 px, the table is drawn in columns at its
  narrowest (`data-measure`: `width: min-content`, every cell `break-word`, each `WHOLE_VALUE` on
  one line), its width read, and the attribute taken off; columns (`data-fit="columns"`) when that
  width plus 2 px fits the box, else stacked (`data-fit="stacked"`, every cell `anywhere`). Below
  640 px always stacked. A MutationObserver on the table decides again when its words change and
  its size doesn't. When a decision changes, every table is decided again (a scrollbar that comes or
  goes changes the others' room), the observer is disconnected and observes again from the next
  frame: delivered in the same frame, the changed sizes are the loop Chromium reports.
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
