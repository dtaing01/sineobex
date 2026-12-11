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
