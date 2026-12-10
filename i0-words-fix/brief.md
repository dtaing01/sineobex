You build one unit of phase 6 of Sineobex from its reviewed design, `docs/design/phase-6-orders-inventory-alerts.md`. Sineobex
is offline-first charting for street medicine teams, HIPAA-regulated; the preview holds made-up
patients only. Read the repository's `CLAUDE.md` first and follow it: its rules that never bend are
what your work is held to. The phase is built in units from the design's card list
(`docs/plan/agent-units.md`). You write the code yourself from your unit's cards; no card is written
in full. Another agent may build another unit at the same time, in its own worktree, on files you
must not touch (your unit's part names them).

## Where you work

- Your worktree: /home/user/sineobex/.claude/worktrees/p6-i0-words-fix, branch p6/i0-words-fix, at 2c6f95c7fc527c7a45166e4522db91c07214a26a (the PR branch's head as pushed (`de23687`) with I0-words' 11 commits cherry-picked on top, unchanged). Never write in /home/user/sineobex
  (the PR checkout) or in any other worktree.
- Start with `git -C /home/user/sineobex/.claude/worktrees/p6-i0-words-fix status --short` and `git -C /home/user/sineobex/.claude/worktrees/p6-i0-words-fix log --oneline -1`, and go by what
  they show:
  - at 2c6f95c7fc527c7a45166e4522db91c07214a26a, nothing changed: begin;
  - past 2c6f95c7fc527c7a45166e4522db91c07214a26a (`git -C /home/user/sineobex/.claude/worktrees/p6-i0-words-fix merge-base --is-ancestor 2c6f95c7fc527c7a45166e4522db91c07214a26a HEAD` exits 0), or anything
    changed: an earlier agent's work is here. Stop and report it; the coordinator continues that
    work (`docs/plan/templates/continuation.md`);
  - elsewhere, nothing changed (a tool made the worktree from `main`):
    `git -C /home/user/sineobex/.claude/worktrees/p6-i0-words-fix reset --hard 2c6f95c7fc527c7a45166e4522db91c07214a26a`, then begin.

  Never reset, stash or clean a worktree that holds work. Never `cd` outside a subshell: use
  `git -C`, `(cd /home/user/sineobex/.claude/worktrees/p6-i0-words-fix/… && …)` or absolute paths.
- Every shell sets the environment `CLAUDE.md` gives (`PATH`, `TEST_ADMIN_DATABASE_URL`).
- If `node_modules` is missing in the worktree, run `pnpm install --frozen-lockfile` there. If
  `.dart_tool` is missing in `apps/mobile`, run `(cd apps/mobile && flutter pub get --enforce-lockfile)`.
- Check every exit code explicitly (append `; echo exit $?`): `pnpm -s` and pipes hide failures.
- The shared lock is `<scratch>/ci.lock`. Run the portal's end-to-end tests, `tools/live-sync.sh` and
  `tools/ci-local.sh` only as `flock <scratch>/ci.lock <command>`: they use fixed ports and databases.
- Another agent may share the machine. Run targeted tests while you work, under `nice -n 10`. Run
  each whole suite (the API's, the phone's) once, at the end, under the lock too
  (`flock <scratch>/ci.lock …`), so two whole runs never share the processors.
- Probes, logs and the working copy of your bites file go in <scratch>/p6/i0-words-fix/, and your report's
  in <scratch>/p6/reports/. None of them goes in the repository, except the copies of the report and
  bites file you commit (below) and the probes that become tests. Make both folders first:
  `mkdir -p <scratch>/p6/i0-words-fix <scratch>/p6/reports`.

## What to read

- The design, `docs/design/phase-6-orders-inventory-alerts.md`: its top matter and Status; its section on units (the order, the files
  more than one unit edits, who owns each rule); your unit's rows in its card list; and every
  section your cards cite. It is long: read the ranges you need.
- `docs/plan/standing-rules.md`, whole, before your first card. Every rule there holds for you.
- `IMPLEMENTATION_PLAN.md` section 8, the risks your unit settles, and the decisions they cite (grep
  the D-table; a phase not yet closed keeps its own decisions in its design).
- What your unit's part names. A report or a probe it names outside the repository is in <scratch>/p6;
  the design's Status and As built paragraphs hold what each says that later work needs.

## How

- Write each rule's test first, see it fail for the right reason, then build the rule. Every rule
  gets a regression test. For sync, audit and permission rules, check that the test bites: take the
  rule out, see the test fail on an assertion (not a load error), put it back, and check the file
  matches your commit (`git diff --quiet`). Record each bite in your bites file (below).
- Departing from the design needs evidence. If the code shows the design is wrong or can't be built
  as written, build the nearest thing that keeps its intent, say why in your report and in the
  commit, and name the design line it makes stale. Change nothing else.
- A question for a person becomes a default with a `PLAN-OPEN (<row>):` marker naming its row in
  `docs/decisions-for-review.md`. Name the row exactly; `node tools/decisions-check.mjs` must pass.
  Change a row's Where only to name the file that now holds its marker. A question the design did
  not list: build the nearest default that keeps the design's intent, say so in a plain comment, and
  put it in your report; the coordinator adds its row and its marker.
- Match the code around you: its comment density, naming and idiom. Comments say why. User-facing
  copy uses plain language and curly apostrophes and quotes, as the existing copy does. No model
  names anywhere. Demo data only: invented names; descriptors and reasons start "Demo:".
- Generated files only through their generators:
  - after a route or schema change, `pnpm contract:generate`, then commit
    `packages/contract/openapi.json`, `packages/contract/src/generated/**` and
    `apps/mobile/lib/api/generated/**` with the change;
  - never `dart format` `apps/mobile/lib/api/generated`;
  - phone formatting is `(cd apps/mobile && tool/format_check.sh)`.
- Any change under `services/api/src/sync/**` that a phone can see comes with the same change to
  `apps/mobile/test/sync/fake_server.dart`, in the same commit (plan risk 7). A change no phone can
  see (a second line of defence) needs none: say so in the report.
- A file your unit needs changed but does not own (a shared test helper such as
  `services/api/test/harness.ts`, or another unit's file): nobody answers a question mid-build, so
  don't stop to ask. Make the smallest change your cards need, in your worktree, in a commit of its
  own whose message names the file's owner and why; list it in your report. Its owner (the
  coordinator, for a shared helper) reviews it when the unit lands.
- Code on the level X paths (`docs/plan/README.md`, "Card levels") is yours to write only when
  your unit's part names its card on its line "Level X cards that are yours"; it always gets a
  second review by an agent that did not write it, after the unit's own reviews.

## Commits and backups

- Commit each card as soon as its own tests pass (the cases it adds and the test files it
  changes), with its test, in a focused commit. The bites, the whole suites and the other long
  checks come after it; what they find gets a commit of its own on top. A card kept back until
  everything has run is lost whole when a usage limit stops you: two of phase 6's builders were
  stopped after 152 and 233 steps with nothing committed. Use a plain message saying what changed
  and why, ending after a blank line with:

  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC

- Usage limits stop agents mid-task, and a machine can be lost with them: what is committed and
  pushed survives, and nothing else does. So each commit carries copies of your report and your
  bites file, made just before it (your folders in <scratch>/p6 need not survive):

  ```sh
  mkdir -p /home/user/sineobex/.claude/worktrees/p6-i0-words-fix/docs/plan/phase-6-orders-inventory-alerts/reports /home/user/sineobex/.claude/worktrees/p6-i0-words-fix/docs/plan/phase-6-orders-inventory-alerts/bites
  sed -e 's#<scratch>/p6#<work>#g' -e 's#<scratch>/ci.lock#<lock>#g' <scratch>/p6/reports/i0-words-fix.md > /home/user/sineobex/.claude/worktrees/p6-i0-words-fix/docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix.md
  git -C /home/user/sineobex/.claude/worktrees/p6-i0-words-fix add docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix.md
  if [ -f <scratch>/p6/i0-words-fix/bites.json ]; then
    cp <scratch>/p6/i0-words-fix/bites.json /home/user/sineobex/.claude/worktrees/p6-i0-words-fix/docs/plan/phase-6-orders-inventory-alerts/bites/i0-words-fix.json
    (cd /home/user/sineobex/.claude/worktrees/p6-i0-words-fix && pnpm -s exec prettier --write docs/plan/phase-6-orders-inventory-alerts/bites/i0-words-fix.json) && git -C /home/user/sineobex/.claude/worktrees/p6-i0-words-fix add docs/plan/phase-6-orders-inventory-alerts/bites/i0-words-fix.json
  fi
  ```

  After each commit:
  1. Run the secret scan, from /home/user/sineobex/.claude/worktrees/p6-i0-words-fix:
     `gitleaks git --redact --exit-code 1 --log-opts="2c6f95c7fc527c7a45166e4522db91c07214a26a..HEAD" .` It must exit 0. Reword a
     made-up value it flags (a low-entropy one, such as `t_000000000001`).
  2. Push a backup: `git -C /home/user/sineobex/.claude/worktrees/p6-i0-words-fix push -q origin HEAD:refs/heads/claude/p6-wip-i0-words-fix`, retrying a network
     error up to 4 times with backoff. Never push anywhere else. Never force-push.

## Checks before your final report, each with its exit code

- `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck`
- `node tools/phi-guard.mjs`
- `node tools/card-check.mjs`
- `node tools/decisions-check.mjs`
- `git diff --check 2c6f95c7fc527c7a45166e4522db91c07214a26a..HEAD`
- The suites your unit's part names, whole, under the lock.

## Bites file

The coordinator re-runs every bite by script on the merged head
(`node tools/bites.mjs <bites.json> <worktree> [id...]`). Keep <scratch>/p6/i0-words-fix/bites.json current
as you go: a JSON list, one item per bite:

```json
{
  "id": "s1-receipt-record",
  "file": "<path from the repository root>",
  "old": "<exact text, found once in the file at your last commit>",
  "new": "<what replaces it: the rule taken out>",
  "tests": [
    { "runner": "flutter", "file": "<path from apps/mobile>", "name": "<--plain-name, optional>" },
    {
      "runner": "vitest",
      "file": "<path from its package>",
      "name": "<-t pattern, optional>",
      "cwd": "<its package from the repository root, only when it isn't services/api>"
    }
  ]
}
```

A vitest test runs in `services/api` unless its `cwd` names another package (`db`,
`packages/presets`, `packages/contract`); a flutter test runs in `apps/mobile`. A bite that no
longer applies keeps its entry with a `retired` field saying why, and is listed, not run. Each bite
must fail its tests on an assertion, never a compile or load error: take a rule out by changing a
condition or a value, not by deleting a name something else uses. Run your own after the card's
commit, since the script runs only on a clean worktree, and from the working copy, outside it:
`node tools/bites.mjs <scratch>/p6/i0-words-fix/bites.json /home/user/sineobex/.claude/worktrees/p6-i0-words-fix <id>`. Its copy on your branch,
`docs/plan/phase-6-orders-inventory-alerts/bites/i0-words-fix.json`, lands with the unit (the coordinator re-points a rule's text
that the landing moved), and later units' landings run it again.

## Report

Write <scratch>/p6/reports/i0-words-fix.md as you go, and let each commit carry its copy (above), so a stop
leaves it wherever it happens. Write it a section at a time: a tool rule can refuse a helper
agent's write of a whole report file. If a write of it is refused, carry on, and put each section
you couldn't write in your structured answer; the coordinator copies them into the report when the
unit lands, as it did for phase 6's IF-keep. Name a file in the repository by its path from the
repository's root. It holds:

- the commits (SHA, subject);
- for each card: what changed (files, functions), its tests (file and case name), its bites (what
  was taken out, the failure), and any departure from the design, with why;
- every signature or shared file another unit could meet;
- the checks with their exit codes, and the suites' counts (passed, skipped, failed);
- each design line your work makes stale, by section and the words (the coordinator updates the
  design's Status and those lines when the unit lands);
- what you could not do, and why;
- open questions for the coordinator.

If whoever started you asks for a structured answer, give: the report's path; `head`, the full SHA
of your last commit; `commits` (SHA and subject, every commit past 2c6f95c7fc527c7a45166e4522db91c07214a26a); `cards`, each with its
ID, its status (`done`, `partial` or `not_done`), a summary, its tests, its bite and any departure;
`checks`; `staleDesignLines`; `needsOtherUnit`; and `openQuestions`.

## Your unit: I0-words-fix, the fix round of I0-words' two reviews

I0-words put the portal's tables on one rule that keeps short words whole (the design's 13.4
I0-words row; plan risk 14). In columns a cell wraps at spaces only (`overflow-wrap: break-word`),
so a column is at least as wide as its longest word; a cell of typed text (`FREE_TEXT`) still wraps
anywhere; a short value (`WHOLE_VALUE`) stays on one line; and a table stacks row by row below
640 px, or below 800, 1024 or 1280 px (`stackedTable(width)`) where its columns need the room, each
width chosen by hand with `expectTableWords` against its case's data. It was built in the worktree
`p6-i0-words` from `24ceb45` to `3fe7949`, 11 commits. The coordinator cherry-picked them unchanged
onto the PR head as pushed (`de23687`, with I1b's fix rounds and IF-keep); 2c6f95c7fc527c7a45166e4522db91c07214a26a is that, and
this worktree starts there. Its `apps/portal` is `3fe7949`'s exactly.

Two reviews read it independently: review A (the rule, the widths, and longer values) and review B
(every page at every width, theme and zoom, beside the base's build on the same data). They found
that the rule holds only for the values its cases were measured with. With values a team will
have, it brings back both of the failures it was built to remove: pages that scroll sideways, at
320 px too, and words split mid-word. You are a new agent: I0-words' builder is gone. You build the
coordinator's cards below as new commits on top of 2c6f95c7fc527c7a45166e4522db91c07214a26a.

Read first:

- review A, `<scratch>/p6/review-i0-words/review-a.md`, and its probes in
  `<scratch>/p6/review-i0-words/probes-a/`: `e2e/` the probe specs and `zz-review-lib.ts`, `scripts/`
  the runners, `run/` every output, and `zz-review.config.ts`, which serves two portals (the head's
  and the base's) against one API and one database. Read its table "Widths measured", RA-1 to
  RA-10, its Limits and its Questions;
- review B, `<scratch>/p6/review-i0-words/review-b.md`, and its probes in
  `<scratch>/p6/review-i0-words/probes-b/`: "How the pages were probed" says how to run them again
  (`revb/revb.spec.ts` makes the data, `revb/zz-revb-probe.ts` measures, `static/` reproduces a
  page offline from the compiled CSS, `relax.mjs` and `colwidths.mjs` measure one cell or column).
  Read RB-1 to RB-4, its Limits (each one is a card below or a line of one) and "Checked and sound";
- I0-words' report, `docs/plan/phase-6-orders-inventory-alerts/reports/i0-words.md`: how each
  width was measured (m1 to m3), its departures and its open questions 1 to 3. Its brief is
  `docs/plan/phase-6-orders-inventory-alerts/units/i0-words.md`;
- the rule: `apps/portal/src/components/SideBySide.tsx` (lines 10 to 41) and
  `apps/portal/src/components/SideBySide.module.css`; `apps/portal/e2e/helpers.ts`, from
  `expectReflow` to `expectReflowWithSpacing`; and in `apps/portal/src/app/globals.css` the comments
  on `.px-h1` (phase 5's X3: why `anywhere`, unlike `break-word`, keeps a long word out of the
  narrowest width that main and the shell's grid track are sized by) and on `.px-list`;
- phase 5's other answer for tables, `apps/portal/src/components/presets/ScrollTable.tsx` and its
  `.scroll` rule in `apps/portal/src/components/presets/presets.module.css`: it keeps words whole
  inside a scroll region with a Tab stop of its own. C2 below takes its `contain: inline-size` and
  not its scrolling;
- `docs/compliance/accessibility.md` on VR5 and VR6, and its line on a medication's name, which
  "never pushes its page sideways, at 320 px or with WCAG 1.4.12 text spacing".

Before any card, reproduce at 2c6f95c7fc527c7a45166e4522db91c07214a26a the findings your cards close, each with its review's probe:
RA-1, RA-2, RA-3, RA-4, RA-5, RA-9, and RB-1 to RB-3. A probe runs from a copy (in `apps/portal/e2e/`,
or beside its own config as the reviews ran them) that is taken out after: never commit it. A
finding's probe is your first failing test, though your tests go in the repository's specs.

### The cards

Build C1 first, then C2: the other cards build on both. Then C3 to C6 in order.

**C1. The check measures what a person sees (review B's Limits).**

What is wrong:

- `tableWordsSplit` (`apps/portal/e2e/helpers.ts`) takes a stacked cell's line to be the table's
  width less the cell's padding. That leaves out the stacked row's borders, so a word within 2 px of
  the line is reported split although it does not fit (review B saw it at 448 px with text spacing:
  an email 325 px wide, the line taken as 326 px, the cell holding 324 px). Once C2 breaks such a
  word, as it must, the check would fail on it.
- `expectReflowWithSpacing` says it puts the viewport and the spacing back after, and doesn't when
  a check in it fails (`zz-restore.spec.ts`).

The rule from now on: in columns, a word that fits a line of its table may not split; stacked, a
word that fits its cell's own line may not split, measured from the cell's content box. Columns
keep the table's line on purpose (a word wider than its column but narrower than the table means
the table should have stacked): don't change that. `expectReflowWithSpacing` puts the viewport and
the spacing back in a `finally`, as `expectTableWords` does.

What holds it: a case that draws a stacked cell holding a word between the cell's line and the
table's (an email address at the width where review B saw it), which fails with the old line and
passes with the new; and one where `expectReflowWithSpacing` fails on purpose inside
`expect(…).rejects` or a `try`, then reads the viewport and an element's inline style back.

**C2. A table draws columns only where its words fit, decided in the page (RB-1, RB-2, RB-3,
RA-1 to RA-4, RA-6; RA-10 follows).**

What is wrong: no width chosen by hand holds the values a team will type.

- A word of about 18 letters in a cell that is not free text keeps its whole width in the cell's
  narrowest width: a surname like "Venkatasubramanian", a staff member's display name like "Casey
  Christodoulopoulos (demo)", a medicine like "Medroxyprogesterone". Stacked, at 320 px with text
  spacing, it scrolls the page sideways, by 16 px on a patient's page and 6 px on Patients (RA-1,
  RB-1). The reason is that `break-word`, unlike `anywhere`, leaves the word in the cell's
  narrowest width, and main and the shell's grid track are sized by it (`1fr` is
  `minmax(auto, 1fr)`; the X3 comment). In columns, at the widths just above a table's class, two
  or three such names outgrow main: a pair scrolls 66 px and Notes not complete 79 px at 640 px
  with spacing, and Patients 74 px at 960 px (RA-2, RA-3, RA-6). The Flags history splits words at
  1280 px plain and scrolls 156 px with spacing, past every width there is (RA-4).
- A value of one long word in such a cell widens the page at nearly every width: a one-word
  preferred name, an alias such as `@demo_x_the_gardener_of_eastside`, or a display name typed as
  an email address (the invite form takes Name and Email apart, and nothing stops an admin typing
  the address in both). Members scrolls 296 px at 320 px, and with text spacing at every width from
  320 to 1304 px. Patients, both queues, Notes not complete and a pair do the same (RB-1). Phones'
  40-character app version scrolls its page too; the base does the same (review B's Limits).
- Squeezed by such a value, free text splits its every word ("underneath", "transformer",
  "substation"; RB-2). With the table held at its narrowest, Chromium rounds a column down to the
  pixel and splits its widest short word by a fraction ("Community" at 85.000 px against 85.172 px;
  "Bartholomew").
- Free text splits ordinary clinical words and email addresses at the widths `expectTableWords`
  checks: "anaphylactoid", "bronchospasm;", "methamphetamine", "rhabdomyolysis",
  `dropin.centre@example.org` (RB-3). The unit's own check fails on three pages with those values.
- The cases pass by luck. Patients' case fails 7 runs in 24 at 960 px with spacing, by which random
  surname `newSurname()` draws (RA-2). The duplicates queue's case fails whenever it runs after the
  pair's case, whose note is then in the queue (RA-3).

Whether a table's columns fit depends on what it holds. So the page decides it, as it draws the
table. This is the coordinator's design call (the design's 13.4 row and its 2.3 change with it when
the round lands):

1. **The table's room never comes from the table.** Each table on the rule is drawn by one client
   component (`'use client'`, in a file of its own under `apps/portal/src/components/`, so that
   `SideBySide.tsx` stays importable from server components). The component puts the table in a
   wrapper whose inline size is the room main gives it, which nothing in the table can widen
   (`contain: inline-size`, as `ScrollTable` has). There is no scroll region and no Tab stop: the
   rule stacks instead of scrolling. The table's caption still names it, and the wrapper adds no
   role or landmark.
2. **Columns only where every word fits.** From 640 px, the component measures the table's
   narrowest width in columns, with every word of every cell whole (free text too) and each
   `WHOLE_VALUE` on one line. The table draws columns when that width fits the wrapper with at least
   2 px to spare, so that no column is held at its narrowest, where the rounding splits a word. It
   stacks otherwise. In columns every cell wraps at spaces only (`break-word`). Once the table is
   measured, the measure decides at every width from 640 px, whatever the table's first guess
   (item 5).
3. **Stacked, every cell wraps anywhere.** A stacked cell is a whole line, so `anywhere` breaks
   only a word wider than the line, as X3's headings do, and a word that fits stays whole (review
   A's `run/fixcheck/fix.diff`; review B's `static/fixcheck.mjs`). Below 640 px every table stacks,
   as now.
4. **The page decides before it paints.** A `ResizeObserver` on the wrapper and on the table makes
   the decision in its callback, before the frame is painted. It decides again whenever either
   changes size: the window, zoom, a reader's text spacing, fonts loading, and rows that come and go
   (Patients' results and the audit log's change in place). The decision is stable:
   - measuring never loops ("ResizeObserver loop" in the console is a failure);
   - React's next render keeps it (an attribute React doesn't render, or the component's state);
   - hydration logs no warning;
   - a table with no width (hidden) is decided once it gets one;
   - a table of several hundred rows (the audit log's results) keeps up while the window is
     dragged narrower and wider. Measure the time a decision takes there.
5. **Until it has measured** (the server's HTML, until scripts run), a table is drawn as the base
   drew it: every cell wraps anywhere, stacked below 640 px or below its `stackedTable` width.
   Nothing scrolls sideways then either, though a short word may split for that moment. Each
   table's `stackedTable` width stays as its first guess. Keep each width as I0-words measured it,
   unless your measure shows the first paint changing for the cases' ordinary data. Then say so,
   with the new width. If nothing needs `FREE_TEXT` any more, take it out, and say so.

What holds it:

- The helpers wait for the decision. After `textSpacing` and after each viewport change in
  `expectReflow`, `expectTableWords` and `expectReflowWithSpacing`, they wait until every table on
  the rule in main has been measured (an attribute the component sets) and two animation frames have
  passed. The checks themselves (`tableWordsSplit` as C1 leaves it, and the widths) don't change.
- For each of the eleven tables (the co-sign and attestation queues are one, `SignatureQueue`, on two
  pages; a patient's allergies are one), its case makes two sets of data:
  - ordinary data with long words: an 18-letter word in every name column, a patient's and a staff
    member's; a 19-letter medicine where a medicine is shown; clinical words of 12 to 17 letters and
    an email address in the free text; and a note in words where there is a note;
  - one long word where a person can type one: a one-word preferred name of 40 characters or more,
    an alias, a display name typed as an email address, and a pasted word of 150 characters in free
    text.

  Each set goes through `expectTableWords`, and through `expectReflowWithSpacing` with axe. Take the
  values from the reviews (review A's names; review B's `revb.spec.ts`, both rounds), invented, with
  descriptors starting "Demo:".
- The cases no longer pass by luck. Patients' case uses a surname that can't pass by chance (a fixed
  wide one, as review A's "Mmwwmm"), and its family name stays unique. The duplicates spec passes
  in its own order and with the queue's case after the pair's. Run each case you add or change 10
  times in a row (`--repeat-each=10`).
- One case with scripts off (a Playwright context with `javaScriptEnabled: false`), on a page whose
  table the server draws (Team members), at 320 and 640 px with the long display name: nothing
  scrolls sideways (item 5).
- Bites, each failing on an assertion:
  - the measure taken out (columns from 640 px whatever they need) fails cases of both sets;
  - `anywhere` taken out of the stacked cells fails the 320 px cases (RA-1, RB-1);
  - the wrapper's containment taken out fails a case where text spacing makes a table that fit stop
    fitting. Find one, or say why there is none;
  - the 2 px margin: a case if one can hold it; if none can, say so.

**C3. Long words outside the tables (RA-5, RA-9; review B's Limits).** Each of these wraps at spaces
only, so one long word widens its page:

- the pair page's note for field staff, `<p>Note for field staff: {pair.note}</p>` in
  `apps/portal/src/app/(app)/team/duplicates/[pairId]/page.tsx` (line 76). A pasted word scrolls the
  page at every width, by 994 px at 320 px (RA-5);
- the same page's "Full charts:" line, whose links name each record ("Record A, <name>"): a
  one-word name scrolls the base 151 px at 320 px (review B);
- the top bar's name, `.px-who span` in `apps/portal/src/app/(app)/layout.tsx` (lines 57 to 60):
  signed in as "Alex Venkatasubramanian (demo)", every page scrolls sideways by 10 px at 320 px
  with text spacing (RA-9);
- a patient header's allergy lines, "Severe allergy: <substance>" (`p.px-alert`) and "Allergies:
  …" (`p.px-warn`) in `apps/portal/src/components/PatientHeader.tsx` (lines 76 to 82): a substance of
  one long word widens the page at 320 px, by 207 px on the base (review B).

The rule from now on: a line of typed text outside a table wraps anywhere, as X3's headings and
`.px-list` do. The top bar's and the alerts' rules are in `globals.css`, beside the rules they
change, with a comment as X3's. The pair page's two lines take a class of the pattern's CSS module
or the page's own. The pair's case pastes into the note again (I0-words took the paste out: its
open question 1). A case signs in as a member with the long name and checks a page at 320 px with
text spacing. A patient's page with a one-word substance of 40 characters or more checks the same.

**C4. The audit log's entries (probe first).** `apps/portal/src/components/AuditSearch.tsx` draws a
plain `px-table` (When, Who, Action in `code`, Record, From), outside the rule. No test draws it with
entries at 320 px (`apps/portal/e2e/admin.spec.ts` runs axe on `/audit` only). Probe it first:
search the log after a few actions, by a staff member with a long display name, at 320 px plain and
with spacing and at the five widths. If it scrolls sideways or splits a word that fits, put it on the
rule (C2's component; When as its row header, each other cell labelled), with a case in
`admin.spec.ts`. If it holds, say so, with the probe.

**C5. What the comments and the report say (RA-6, RA-7, RB-4).** For the next person who adds a
table (I6's pages will):

- `SideBySide.tsx`'s doc comment and `SideBySide.module.css`'s header say the rule as C2 builds it:
  the component, what it measures and when, what a page gives it (a first-guess width, a
  `WHOLE_VALUE`), and that no width is measured by hand any more except the first guess. They stop
  saying "nothing scrolls sideways at 320 px" of a rule that let it, and they say what a value kept
  whole costs (RB-4).
- `apps/portal/src/components/FieldHistory.tsx` (line 9) says the table stacks below 640 px; it
  stacks below 1280 px (RA-7).
- Each page's comment on its width says what the width is now and what was measured (RA-6).
- Your report corrects I0-words' report where review B says it is wrong: its open question 2 ("from
  640 px"; stacked "it breaks, as everything does") and its card table, which calls Members
  "unchanged" (RB-4). The coordinator carries the correction into the documents; don't edit
  `reports/i0-words.md`.

**C6. Bites a landing can run (RA-8).** `tools/bites.mjs` runs vitest and flutter only, so I0-words
kept its bites as a scratch script and no bites file. Write your bites file in the shape of the
others (`docs/plan/phase-6-orders-inventory-alerts/bites/`, the header of `tools/bites.mjs`), each
test written as `{"runner": "playwright", "file": "e2e/<spec>.ts", "name": "<the case's title>"}`
from `apps/portal`. Beside your report, write a script that runs them today. For each bite it takes
the rule out in a scratch worktree at your head, builds the portal, runs `tools/e2e-db.sh` and the
named cases under the lock, checks that each failed on an assertion, and puts the rule back. Run it
over every bite. The coordinator gives `tools/bites.mjs` a Playwright runner; that is not yours.
Say in the report that until then the script runs them.

### Decided, and not yours to build

- RA-10, the Flags history drawn stacked from 1024 to 1279 px where the base drew columns: with C2
  the table draws columns wherever they fit, as the base did there. The coordinator records what is
  left in the design's As built.
- RA-6's question (may Phones move to 1024 px?) and RA-2's (Patients as cards up to 1279 px, or a
  column fewer?): with C2 the measure decides, and no column goes.
- RB-2's and RB-3's other options (a cap on a value's width, names treated as free text, a longest
  word the rule keeps whole) are not taken: C2 keeps every word whole wherever it fits, and stacks
  where it doesn't.
- The presets' `VersionHistory` and `UpdateOffer` keep `ScrollTable` (VR5's own rule).
- A display name that is an email address stays allowed: C2 draws any value. The invite form isn't
  changed.

### Rules for this round

- Each card's commit says which finding it closes. If you find a card wrong, or it can't be built as
  written, build the nearest thing that keeps its intent, and put your evidence in the report. C2
  above all: if a decision measured in the page can't be made stable in Chromium (a loop, a flicker
  a person sees, a check that can't wait for it), stop and report what you measured before you build
  another rule.
- Don't widen a card. A defect you find outside the cards goes in the report as a finding, with a
  probe.
- What must keep working, at your head against 2c6f95c7fc527c7a45166e4522db91c07214a26a:
  - below 640 px every table stacks as now, its row header first and every cell labelled; at
    320 px nothing scrolls sideways, plain and with text spacing; axe passes in the three themes;
    every existing `expectReflow`, `expectReflowWithSpacing`, `expectAccessible` and
    `expectNothingStored` call passes unchanged;
  - the accessibility tree of the tables' pages at 1280 and 320 px, with the cases' data, is
    2c6f95c7fc527c7a45166e4522db91c07214a26a's (review A's lens 3 compares ARIA snapshots), whitespace from the hidden header cells
    aside;
  - the Tab order through every table, and the ring of each stop drawn inside the viewport (review
    B's keyboard walk); and the focus a search moves to Patients' results table (its `ref` and
    `tabIndex={-1}` in `SearchForm.tsx`);
  - no visible text changes but the cards' own, and no data or route changes. Nothing of a
    patient's goes into a title, an address or browser storage;
  - no page logs an error or a warning to the console that it didn't log at 2c6f95c7fc527c7a45166e4522db91c07214a26a: record each
    page's console in the cases' runs;
  - the presets' tables are unchanged;
  - the portal's end-to-end suite fits CI's four shards: give each shard's time before and after.

### Files

Yours:

- `apps/portal/src/components/SideBySide.tsx`, `SideBySide.module.css`, `FieldHistory.tsx`,
  `AuditSearch.tsx` (C4) and `PatientHeader.tsx` (C3), and C2's component in a new file beside them;
- the pages and components the eleven tables are in, and their CSS modules:
  - `apps/portal/src/app/(app)/team/duplicates/page.tsx`;
  - `apps/portal/src/app/(app)/team/duplicates/[pairId]/page.tsx`;
  - `apps/portal/src/app/(app)/team/cosign/SignatureQueue.tsx`;
  - `apps/portal/src/app/(app)/team/incomplete-notes/page.tsx`;
  - `apps/portal/src/app/(app)/team/members/page.tsx` and `members.module.css`;
  - `apps/portal/src/app/(app)/team/members/[membershipId]/page.tsx`;
  - `apps/portal/src/app/(app)/team/devices/page.tsx`;
  - `apps/portal/src/app/(app)/patients/SearchForm.tsx` and `patients.module.css`;
  - `apps/portal/src/app/(app)/patients/[patientId]/page.tsx` (its allergies), `FlagsPanel.tsx` and
    `FlagsPanel.module.css`;
  - `apps/portal/src/app/(app)/patients/[patientId]/history/page.tsx` (the chart history's page);
- `apps/portal/src/app/(app)/layout.tsx`, and in `apps/portal/src/app/globals.css` only the rules
  for `.px-who`, `.px-alert` and `.px-warn` (C3);
- in `apps/portal/e2e/helpers.ts`, the functions from `expectReflow` to `expectReflowWithSpacing`;
  `a11y.spec.ts`; and the specs of those pages: `duplicates.spec.ts`, `attestation.spec.ts`,
  `corrections.spec.ts`, `encounters.spec.ts`, `patients.spec.ts`, `patient-flags.spec.ts`,
  `phones.spec.ts` and `admin.spec.ts`;
- the copies of your report and bites file under `docs/plan/phase-6-orders-inventory-alerts/`.

Not yours: `services/**`, `db/**`, `apps/mobile/**` and `packages/**` (I2 builds beside you, on the
API; it touches nothing of the portal); `tools/**` and `.github/**`; the presets' pages and
components; every other portal file; and every document. A rule that needs another file goes in
your report as a question.

### Checks as you go, and whole suites at the end

- `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck`,
  `pnpm -s --filter @sineobex/portal test` and `node tools/phi-guard.mjs`.
- The portal built (`pnpm --filter @sineobex/portal build`). Then one spec at a time, under the
  lock: `flock <scratch>/ci.lock env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres
  tools/e2e-db.sh`, then the spec with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, in the desktop
  project, and in the `narrow` project for a spec with `@responsive` cases. Or run a stack of your
  own on free ports with a database of your own, as review B did (`probes-b/stack.sh`): that needs
  no lock.
- At the end, once: `flock <scratch>/ci.lock env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres
  PORTAL_ENV=test PW_CHROMIUM_PATH=/opt/pw-browsers/chromium tools/ci-local.sh`. It must end with
  "All local CI checks passed".

### Report

Follow the standing report's shape, with a table of one row per card: what closed it (commit, case,
bite), or why it stays open. Add:

- how C2's component decides, in a few lines a page's author can follow;
- each table's first-guess width, and what its cases measured;
- each page's console in the cases' runs, and the time a decision takes on the largest table;
- the reviews' probes run at your head, finding by finding, with what each shows now;
- the lines that C2 and C3 make stale in the design, the plan, `docs/compliance/accessibility.md`
  and `docs/plan/standing-rules.md`, and C5's corrections of I0-words' report. The coordinator writes
  them.

Give the standing fields when a structured answer is asked for. If the harness refuses your write of
the whole report, put the report's sections in your structured answer instead: the coordinator
writes them to the file.
