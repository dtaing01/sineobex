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
