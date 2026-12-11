## Read this first: you continue a verification that stopped

Another agent worked this before you and was stopped on Dec 10 at about 15:25 UTC by a usage limit, part-way: after the portal's unit tests, the check that no test changed outside the round's files and seven of the round's bites, with probes for most of the checks written and few of them run, and before any finding was written. Its work is kept. You continue
from it; you do not start over.

- Your records folder is <scratch>/p6/verify-i0-words-fix; `verify.md` there is your notes so far. Your worktrees: `/home/user/sineobex/.claude/worktrees/p6-i0-words-fix-ver` at the head `75e67e0`, holding your probes' untracked copies (`apps/portal/e2e-ver/` and `apps/portal/playwright.ver.config.ts`; never commit them), `/home/user/sineobex/.claude/worktrees/p6-i0-words-fix-ver-base` at the base `2c6f95c`, and `<scratch>/p6/verify-i0-words-fix/bites/wt` at the head, for the bites. A restart of the machine since then stopped your stack: the dev IdP on 8990, the API on 8987, the head's portal on 3291 and the base's on 3292, over the database `ver_i0wordsfix_e2e`. `<scratch>/p6/verify-i0-words-fix/stack/` holds the scripts that start them (`api-up.sh`, `portal-up.sh`) and stop them (`down.sh`), and the ones that run your specs (`ver-e2e.sh`, `ver-e2e2.sh`, `names.sh`). Start the stack again before any probe runs, and check each port answers first. The start-up check under "Where you work" (a clean tree at the base) does not apply to
  you where it says otherwise here. Never reset, stash, clean, check out over or otherwise discard
  anything in the worktree, and never rewrite the branch's commits.
- Done so far: 
  - the portal's unit tests at the head: 56 files, 603 tests pass (`out/portal-unit.log`);
  - no test changed outside the round's files (`verify.md`, "Checked and sound");
  - the round's bites through its own script: `c1-stacked-line`, `c1-restore-on-failure`, `c3-who`, `c3-alert`, `c3-warn`, `c3-pair-note` and `c3-pair-charts` each bit on an assertion; `c3-pair-dismissed` has no result, since the stop cut its run (`bites/run.log`, `bites/wt-logs/c3-pair-dismissed.log`);
  - probes written in `<scratch>/p6/verify-i0-words-fix/src/`, each a `zz-ver-*.spec.ts` on `zz-ver-lib.ts`: `zz-ver-data` (both reviews' data on your stack; `out/data.log`, `out/pages.json`), `zz-ver-sweep` (check 1; its long run finished, 8 MB in `out/sweep-long.jsonl`, which `src/analyse-sweep.py` reads, not yet analysed), `zz-ver-stable` (check 2), `zz-ver-noscript` (check 3), `zz-ver-names` (check 5), `zz-ver-a11y` and `zz-ver-cold`; `probes/cases.txt`, `probes/patch/` and `probes/rb/` hold work toward checks 7 and 8. Only the sweep's run is known to have finished: judge each probe and its output before you trust it
- The report so far is `<scratch>/p6/verify-i0-words-fix/verify.md`: keep its header and what it checked; its Findings, Limits and Questions are empty so far. Keep writing that file: keep what it says of the earlier work and
  add to it. The bites so far are in the round's bites file, `docs/plan/phase-6-orders-inventory-alerts/bites/i0-words-fix.json` at the head (19 entries, 2 of them retired), run by the round's own script, `docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix-bites.mjs`, since `tools/bites.mjs` has no Playwright runner; your runs' log is `<scratch>/p6/verify-i0-words-fix/bites/run.log`. You add no bites: you run the round's: add yours to the same file.
- What is left: in this order:
  1. Start the stack again.
  2. Run `c3-pair-dismissed` again, then every bite of the 17 that run and has no result yet, one at a time through the round's script (the machine has four CPUs; nothing else runs beside you but what the lock guards).
  3. Checks 1 to 8 of the brief's own part, in its order. Each probe above is a start: read it, finish it, run it and judge what it shows.
  4. Write the findings, the limits, the questions and what was checked and found sound in `verify.md` as you go, each finding with its probe under `probes/`; set its Status line last.
  5. Stop the stack (`stack/down.sh`) and take your probes' untracked copies out of the head's worktree.

  Since the brief was written: the round's head is still `75e67e0`; I2's fix round, on `services/api/`, `db/` and the phone, is not running beside you; the coordinator is writing planning documents in other worktrees, which take neither the lock nor your ports
- Uncommitted work is judged before it is kept: read the whole diff, keep what is right against the
  brief and the design, finish it, write its tests, see each fail without its rule, and commit it as
  its own commit before the next card.
- Your structured answer lists the fields the brief asks for, with every finding, limit and question, and every check, the earlier agent's included.
- A usage limit can stop you too. Commit each card once its own tests pass, before the bites and
  the whole suites, push the backup, and keep the report current as you go.

---

You verify a fix round of Sineobex's phase 6 before it lands: **I0-words-fix**.
Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview
holds made-up patients only. Read the repository's `CLAUDE.md` first: its rules that never bend are
what you hold the code to.

## What you verify

I0-words built:

- one rule for the portal's tables, in `apps/portal/src/components/SideBySide.tsx` and `SideBySide.module.css`: `STACKED_TABLE`, `stackedTable(800 | 1024 | 1280)`, `FREE_TEXT` and `WHOLE_VALUE`. In columns a cell wraps at spaces only, free text anywhere, and a short value stays on one line; a table stacks below 640 px, or below a width chosen by hand for its columns;
- eleven tables put on it: the duplicates queue and a pair, the co-sign and attestation queues (one component), Notes not complete, Team members and a member's history, Phones, Patients' results, and on a patient's page the allergies, the chart history (`FieldHistory`) and the Flags history;
- the checks `tableWordsSplit` and `expectTableWords`, and the spaced runs of `expectReflowWithSpacing`, in `apps/portal/e2e/helpers.ts`, with a case for each table with long names.

Two reviews read it: review A, `<scratch>/p6/review-i0-words/review-a.md`, with its probes in `probes-a/` beside it; and review B, `<scratch>/p6/review-i0-words/review-b.md`, with its probes in `probes-b/`. Both read I0-words at `3fe7949`, against its base `24ceb45`. The coordinator cherry-picked I0-words' 11 commits unchanged onto the PR head as pushed (`de23687`: I1b's second and third fix rounds and IF-keep, which touched no portal file), as `2c6f95c`, whose `apps/portal` is `3fe7949`'s. The round, I0-words-fix, takes both reviews' findings as six cards. Its C2 replaces the widths I0-words chose by hand with a decision each table makes in the page: columns where every word fits, stacked where they don't, a stacked cell breaking only a word wider than its line. Then one fix round ran, from 2c6f95c7fc527c7a45166e4522db91c07214a26a. Its brief,
`<scratch>/p6/i0-words-fix/brief.md`, is what you hold the code to. Its report is `<scratch>/p6/reports/i0-words-fix.md`. Its commits are
`2c6f95c7fc527c7a45166e4522db91c07214a26a..75e67e050a176f42a0a344c8c69f9b7c0deacbcd`, now at `75e67e050a176f42a0a344c8c69f9b7c0deacbcd`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the
round lists, by script, separately. Spend your time where a bite can't look:

- a finding the fix doesn't close;
- a new defect the new parts bring;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses its intent.

## What to check

**Each finding closes.** At `75e67e050a176f42a0a344c8c69f9b7c0deacbcd`, in your worktree, every probe the reviews cite for a finding
the round took now passes, and every mutation a review ran now fails a test on an assertion. Then
put the base's files under the head's new tests (your second worktree at `2c6f95c7fc527c7a45166e4522db91c07214a26a`, or
`git checkout 2c6f95c7fc527c7a45166e4522db91c07214a26a -- <file>` in a scratch copy) and show that each new test fails without its
rule.

**The round's own checks.**

Run the portal pages on a stack of your own, as review B did: dev IdP, API and portal on free ports
with a database of your own named `ver_i0wordsfix_e2e` (`<scratch>/p6/review-i0-words/probes-b/stack.sh`).
That needs no lock. Run the base's portal beside the head's, on the same API and data, as review A's
`zz-review.config.ts` and review B's `stack-base` did, so each page is measured with the same rows on
both builds. Only the repository's own stack, on its fixed ports, runs under the lock.

1. **Every page, every width, both reviews' data (C2, C3).** Make the data of both reviews on your
   stack: review A's long names (`<scratch>/p6/review-i0-words/probes-a/e2e/zz-review-lib.ts`) and
   review B's two rounds (`<scratch>/p6/review-i0-words/probes-b/revb/revb.spec.ts`, "revb" and "revb2").
   Then, on each page with a table on the rule (the co-sign and attestation queues share one, on
   two pages), on the audit log's search results, and on a patient's page with a one-word allergy
   and the pair's page with its note:
   - sweep 320 to 1440 px in 8 px steps, plain and with WCAG 1.4.12 text spacing, at
     deviceScaleFactor 1; and every 32 px at deviceScaleFactor 1.5 and 2, where columns round to
     other fractions of a pixel;
   - at 320, 640 and 1280 px, with the root font size doubled by an injected style, as a person's
     browser setting for text size does.

   At each, after the page has decided (every table on the rule measured, and two animation frames),
   record: the sideways scroll; each word that fits its line but is split, by the round's
   `tableWordsSplit` and by review B's `wider()` (`<scratch>/p6/review-i0-words/probes-b/revb/zz-revb-probe.ts`);
   and which tables stack. A scroll, or a split word that fits, is a finding. A table that stacks at
   a width where its columns would have fit by 2 px or more is a finding too: the rule says columns
   wherever they fit.
2. **The decision is stable (C2, items 4 and 5).**
   - Drag the window 1 px at a time from 1440 to 320 px and back, on Members, Patients' results and
     the audit log with several hundred entries. Count each table's decisions and their changes. A
     table may change only where its fit point is crossed, once each way. Record the time each
     decision takes on the audit log.
   - At a fixed width where a table fits only without text spacing: add the spacing, take it off,
     and add it again. The table must stack and come back each time.
   - Change rows in place: a new search on Patients and on the audit log, from no results to many
     and back, and a longer name brought in by the search. The decision must follow each time.
   - Load each page cold with the CPU slowed six times (CDP `Emulation.setCPUThrottlingRate`) and
     the page's scripts held back by about 2 s (`page.route`), at 320, 800 and 1280 px. Record what
     the first paint draws, when the page decides, and the layout shift that follows
     (`PerformanceObserver`, `layout-shift`), beside the base's. A shift with the cases' ordinary
     data, where the base had none, is a finding.
   - Read every page's console in all of the above. Then run the portal under `next dev`, with its
     hydration checks, over those pages at 320 and 1280 px. A "ResizeObserver loop" message, a
     hydration warning or any error that the base doesn't log is a finding.
3. **With scripts off (C2, item 5).** In a context with `javaScriptEnabled: false` (signed in
   through another context, its storage state carried over), load every page whose table the server
   draws at 320 and 640 px, with both reviews' longest values. Nothing may scroll sideways. Say
   which words split for that moment.
4. **Nothing a person uses moved.** At 320, 1280 and one width where a table stacks above 640 px:
   - take each table's accessibility tree (review A's lens 3, review B's `axdiff.mjs`) on the head
     and on the base, with the same data, whether the table draws columns or stacks. It must be the
     base's, whitespace from the hidden header cells aside. The table's wrapper adds no role, no name
     and no Tab stop;
   - walk Tab through each page. The order must be the base's, and each stop's ring must be drawn
     inside the viewport;
   - run axe in Day, Night run and High contrast.
5. **The words outside tables (C3) and the audit log (C4).** Sign in as a member whose display name
   is review A's long name and as one whose name is an email address. Then check at 320 px, plain
   and with spacing:
   - the top bar on every page;
   - a patient header with a one-word substance of 40 characters as a severe allergy and as an
     allergy;
   - the pair's note with a pasted word of 150 characters;
   - the pair's "Full charts:" line with a one-word name.

   If the round left the audit log as it was, run its probe again at the five widths with a long
   display name and say whether its reason holds.
6. **What the comments say (C5).** Read `SideBySide.tsx`'s doc comment, `SideBySide.module.css`'s
   header, `FieldHistory.tsx` and each page's comment on its width, against what the code does at
   the head. A comment that says what the code doesn't do is a finding (minor).
7. **The cases don't pass by luck (C2, C6).** Run each case the round added or changed 10 times
   (`--repeat-each=10`), on your stack. Run `duplicates.spec.ts` in its own order, then with the
   queue's case after the pair's case (`--grep` for each, in that order, in one run). Then run the
   round's bite script once over every bite and check each bite failed on an assertion, not on a
   timeout or a missing element. Add bites of your own where the round has none:
   - the wait for the decision taken out of the helpers. A case that still passes is a finding: it
     doesn't wait for what it checks;
   - the 2 px margin set to 0;
   - stacked cells back to `break-word`.
8. **The reviews' probes at the head.** Run review A's probe specs (`<scratch>/p6/review-i0-words/probes-a/e2e/`)
   and review B's (`<scratch>/p6/review-i0-words/probes-b/revb/`, with `relax.mjs` and `colwidths.mjs`
   on the cells they name), against the head. Say, finding by finding, what each shows now. A probe
   the round's rule makes wrong (one that expects a table to stack at a fixed width) is not a
   finding: say what it expected, and what the head does.

**Tests changed outside the round's files.** Run `git diff 2c6f95c7fc527c7a45166e4522db91c07214a26a..75e67e050a176f42a0a344c8c69f9b7c0deacbcd --stat` and read every
changed test the brief's file list does not name. A change that hides another change of behaviour is
a finding.

**Everything else holds.** Run each of these, one file at a time: the portal's unit tests (`pnpm -s --filter @sineobex/portal test`); then, with the head's portal built (`pnpm --filter @sineobex/portal build`) and `tools/e2e-db.sh` run first, each of the portal's end-to-end specs on the repository's stack, under the lock, in the desktop project and, for a spec with `@responsive` cases, the `narrow` project: `a11y.spec.ts`, `admin.spec.ts`, `attestation.spec.ts`, `corrections.spec.ts`, `duplicates.spec.ts`, `encounters.spec.ts`, `id-card.spec.ts`, `note-types.spec.ts`, `patient-flags.spec.ts`, `patients.spec.ts`, `phones.spec.ts`, `presets.spec.ts`, `presets-pages.spec.ts` and `problems.spec.ts`.

## Where you work

- Make two worktrees of your own:
  - `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-i0-words-fix-ver 75e67e050a176f42a0a344c8c69f9b7c0deacbcd`;
  - the same at `2c6f95c7fc527c7a45166e4522db91c07214a26a` as `p6-i0-words-fix-ver-base`.

  Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`.
  Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell sets the environment `CLAUDE.md` gives. In each worktree run
  `pnpm install --frozen-lockfile` first, and
  `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases. A scratch database of your own for a
  probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `ver_i0wordsfix_`, and drop it
  when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent may share the
  machine. Never run a whole suite, `tools/live-sync.sh` or `tools/ci-local.sh`. An end-to-end spec
  runs only under the lock: `flock <scratch>/ci.lock …`.
- You may write probe tests and scripts in your worktrees to show a finding. Never commit, never
  push. Copy each probe that shows a finding to `<scratch>/p6/verify-i0-words-fix/probes/` as you go, with its output.
- Remove both worktrees when you are done (`git -C /home/user/sineobex worktree remove --force <path>`),
  after copying what you need, and drop every scratch database you made.

## What a finding is

A finding is a defect you can show:

- a review finding not closed;
- a rule of the design or the brief not held, in a case the round's tests leave out;
- the server and the test server answering one input differently;
- a test that passes without its rule;
- patient details where the rules forbid them;
- words that mislead.

For each, give:

- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe that fails on `75e67e050a176f42a0a344c8c69f9b7c0deacbcd`, its file and its output;
- a severity: blocker (a rule that never bends, or a wrong answer a later unit would build on),
  major or minor;
- the fix you propose, and whether it changes a migration.

An edge no writer of the design will reach, and that breaks no rule, is a **limit**, not a finding.
List limits apart, each with its probe. Something you suspect but could not show is a question, with
what you tried.

## Report

Write your report to `<scratch>/p6/verify-i0-words-fix/verify.md` as you go, so a stop leaves it. It holds:

- your findings;
- your limits;
- your questions;
- what you checked and found sound, one line each;
- the probes' paths.

If whoever started you asks for a structured answer, give: the report's path; `findings`, each with
an ID, a title, its severity, its path, the failure, its probe, the fix and whether it changes a
migration; `questions`, the limits among them, each starting "Limit:"; and `sound`. A tool rule
can refuse a helper agent's write of a whole report file: if a write of yours is refused, carry
on, and let the structured answer hold all the report would.
