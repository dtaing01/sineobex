## Read this first: you continue a fix round that stopped

Another agent worked this before you and was stopped on Dec 10 at about 10:08 UTC by a usage limit. By then C1 to C4 were committed, with the cases and the 2 px margin that C2's first bites asked for. It stopped while it was measuring each table's widths for C5's page comments, with C5's other comments written but not committed and C6's script written but not committed. Its work is kept. You continue
from it; you do not start over.

- The worktree is /home/user/sineobex/.claude/worktrees/p6-i0-words-fix, branch p6/i0-words-fix, at `ef6ca54`, eight commits past the base 2c6f95c7fc527c7a45166e4522db91c07214a26a; the backup branch claude/p6-wip-i0-words-fix is at `ef6ca54` too. Uncommitted:
  - C5's comments, comments only (no rule, value or copy), not yet through format: the header and the cells' comments of `apps/portal/src/components/SideBySide.module.css`, `WHOLE_VALUE`'s doc in `SideBySide.tsx`, `StackedTable.tsx`'s doc, `FieldHistory.tsx`'s doc (line 9, RA-7) and `expectTableWords`' doc in `apps/portal/e2e/helpers.ts`;
  - `docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix-bites.mjs` (new, untracked, 228 lines): C6's script. It ran six bites from 09:36 to 09:53 UTC (`<scratch>/p6/i0-words-fix/bites-run/progress.txt`; below);
  - `apps/portal/e2e-own/` and `apps/portal/playwright.own.config.ts` (untracked): the earlier agent's copies for running specs on its own stack. `<scratch>/p6/i0-words-fix/stack/own-e2e.sh` and `own-e2e-w.sh` make `e2e-own` afresh for each run and take it out after; the stop left them. They are not the unit's: never commit them. The start-up check under "Where you work" (a clean tree at the base) does not apply to
  you where it says otherwise here. Never reset, stash, clean, check out over or otherwise discard
  anything in the worktree, and never rewrite the branch's commits.
- Done so far: 
  - `8214085`: C1 (the word check reads a stacked cell's own line; the spaced reflow check restores in a `finally`);
  - `ccdb7bd`: C2's component, `apps/portal/src/components/StackedTable.tsx`, with the eleven tables on it;
  - `5524556`: C3 (long words outside the tables: the top bar, the allergy lines, the pair page's lines);
  - `79342f2`: C2, a list in a table's cell wraps as its cell does;
  - `d04c3e2` and `4c4a7a5`: C2's cases, every table's two data sets, finding their rows on a database that earlier runs filled;
  - `15f3c5f`: C4 (the audit log's results on the tables' rule, When as the row header);
  - `ef6ca54`: C2, a case that holds the 2 px a table's columns must have to spare, after the `c2-margin` bite left every case passing.
  The report holds C1 to C5's sections, "How C2's component decides", "Lines C2 and C3 make stale" and "Findings beyond the cards"
- The report so far is <scratch>/p6/reports/i0-words-fix.md (the copy `ef6ca54` carries is the same, but for the work folder's path, written `<work>` there). Its C5 section still holds a stand-in, `WIDTH_COMMENTS`, where each page's width comment goes. Keep writing that file: keep what it says of the earlier work and
  add to it. The bites so far are in <scratch>/p6/i0-words-fix/bites.json, 14 bites (the same as the copy `ef6ca54` carries): `c1-*`, `c3-*`, `c2-*` and `c4-audit`. The work folder <scratch>/p6/i0-words-fix/ holds the earlier agent's probes (`c2`, `c2b`, `c2c`, `c3`, `c4`, `repro`, `repro-head`), its runs (`repeat`, `repeat2`, `meas`, `bites-run`), its stack scripts (`stack/`) and the base's copy (`base/`): add yours to the same file.
- What is left: in this order:
  1. Finish C5 and commit it. The measurement the page comments need was running when the agent stopped: `<scratch>/p6/i0-words-fix/meas/` (each spec's tables at every width from 640 to 1440 px by 8, plain and spaced, with the seeded data and the two data sets, in `widths.jsonl`; `firstguess.mjs` and `guess-best.mjs` beside it read that log). Every spec finished but `admin.spec.ts`: its members case ran past its 30 s limit on the measuring copy (`meas/admin.spec.ts.log`). Without the measuring it takes 10 to 11 s (`repeat/admin.spec.ts.log`), so give the measuring run a longer limit and finish it. From it, keep or change each table's first guess by what it shows for the data a team usually has. Write each page's comment on its width: what the width is now and what was measured (RA-6). Fill the report's stand-in. Read the uncommitted comments against the code as it now is, run format, and commit C5.
  2. C6. Commit the script with the bites file, and run every bite through it at your head. The C1 and C3 bites and `c2-cell-inherit` have not run through it yet: `bites-run/progress.txt` lists the C2 and C4 ones only. At 09:45 and 09:50, `c2-margin` and `c2-contain` each left every named case passing (23 passed). `ef6ca54` added a case for the margin, so run `c2-margin` again. `c2-contain` bit only together with the margin's bite. Either a case holds the containment alone, or the report and the bites file say why no case can, and what holds it instead. Every bite must bite on an assertion.
  3. The report's other parts the brief asks for: each table's first-guess width and what its cases measured; each page's console in the cases' runs, and the time a decision takes on the largest table; the reviews' probes run at your head, finding by finding (`repro-head` was set up for that); and the table of one row per card.
  4. The checks, and the whole suites at the end, as the brief gives them. The new cases take shard 1 of CI's portal job from 74 tests at the base to 89. On CI at `de23687` the four shards took 5.5 to 7.5 minutes each, against a 25-minute limit per shard. Time shard 1 (`CI=1 pnpm exec playwright test --shard=1/4`, under the lock or on your own stack), and say in the report what it took and how far from the limit it is. Then commit the report's last copy and push the backup.

  What changed since the brief: I2, the unit beside you (`services/api/`, `db/`, `packages/contract/`, `apps/mobile/test/sync/`), was stopped by the same limit and is continued beside you. It takes the lock for its whole suites at its end, so a `flock` may wait. Let it wait; never break the lock. Nothing has landed on the PR since your brief: its head is still `de23687`
- Uncommitted work is judged before it is kept: read the whole diff, keep what is right against the
  brief and the design, finish it, write its tests, see each fail without its rule, and commit it as
  its own commit before the next card.
- Your structured answer lists the standing fields under "Report" and this round's own: the report's path; `head`; every commit past 2c6f95c7fc527c7a45166e4522db91c07214a26a (`commits`), the earlier agent's eight included; C1 to C6 in `cards`, each with its status, tests, bites and any departure; `checks`; `howItDecides`; `widths`; `biteScript`; `staleDesignLines`; `needsOtherUnit`; and `openQuestions`.
- A usage limit can stop you too. Commit each card once its own tests pass, before the bites and
  the whole suites, push the backup, and keep the report current as you go.

---
