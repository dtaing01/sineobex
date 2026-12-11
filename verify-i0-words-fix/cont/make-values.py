import json
S = '<scratch>'
V = f'{S}/p6/verify-i0-words-fix'
W = '/home/user/sineobex/.claude/worktrees/p6-i0-words-fix-ver'
v = {
 'ROLE': 'a verification',
 'STOPPED': ('on Dec 10 at about 15:25 UTC by a usage limit, part-way: after the portal\'s unit tests, '
             'the check that no test changed outside the round\'s files and seven of the round\'s bites, '
             'with probes for most of the checks written and few of them run, and before any finding was '
             'written'),
 'STATE': (f'Your records folder is {V}; `verify.md` there is your notes so far. Your worktrees: `{W}` at '
           'the head `75e67e0`, holding your probes\' untracked copies (`apps/portal/e2e-ver/` and '
           f'`apps/portal/playwright.ver.config.ts`; never commit them), `{W}-base` at the base `2c6f95c`, '
           f'and `{V}/bites/wt` at the head, for the bites. A restart of the machine since then stopped your '
           'stack: the dev IdP on 8990, the API on 8987, the head\'s portal on 3291 and the base\'s on 3292, '
           f'over the database `ver_i0wordsfix_e2e`. `{V}/stack/` holds the scripts that start them '
           '(`api-up.sh`, `portal-up.sh`) and stop them (`down.sh`), and the ones that run your specs '
           '(`ver-e2e.sh`, `ver-e2e2.sh`, `names.sh`). Start the stack again before any probe runs, and check '
           'each port answers first.'),
 'DONE': ('\n'
          '  - the portal\'s unit tests at the head: 56 files, 603 tests pass (`out/portal-unit.log`);\n'
          '  - no test changed outside the round\'s files (`verify.md`, "Checked and sound");\n'
          '  - the round\'s bites through its own script: `c1-stacked-line`, `c1-restore-on-failure`, '
          '`c3-who`, `c3-alert`, `c3-warn`, `c3-pair-note` and `c3-pair-charts` each bit on an assertion; '
          '`c3-pair-dismissed` has no result, since the stop cut its run (`bites/run.log`, '
          '`bites/wt-logs/c3-pair-dismissed.log`);\n'
          f'  - probes written in `{V}/src/`, each a `zz-ver-*.spec.ts` on `zz-ver-lib.ts`: `zz-ver-data` '
          '(both reviews\' data on your stack; `out/data.log`, `out/pages.json`), `zz-ver-sweep` (check 1; '
          'its long run finished, 8 MB in `out/sweep-long.jsonl`, which `src/analyse-sweep.py` reads, not '
          'yet analysed), `zz-ver-stable` (check 2), `zz-ver-noscript` (check 3), `zz-ver-names` (check 5), '
          '`zz-ver-a11y` and `zz-ver-cold`; `probes/cases.txt`, `probes/patch/` and `probes/rb/` hold work '
          'toward checks 7 and 8. Only the sweep\'s run is known to have finished: judge each probe and its '
          'output before you trust it'),
 'REPORT': (f'`{V}/verify.md`: keep its header and what it checked; its Findings, Limits and Questions are '
            'empty so far'),
 'BITES': ('the round\'s bites file, `docs/plan/phase-6-orders-inventory-alerts/bites/i0-words-fix.json` at '
           'the head (19 entries, 2 of them retired), run by the round\'s own script, '
           '`docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix-bites.mjs`, since '
           f'`tools/bites.mjs` has no Playwright runner; your runs\' log is `{V}/bites/run.log`. You add no '
           'bites: you run the round\'s'),
 'NEXT': ('in this order:\n'
          '  1. Start the stack again.\n'
          '  2. Run `c3-pair-dismissed` again, then every bite of the 17 that run and has no result yet, '
          'one at a time through the round\'s script (the machine has four CPUs; nothing else runs beside '
          'you but what the lock guards).\n'
          '  3. Checks 1 to 8 of the brief\'s own part, in its order. Each probe above is a start: read it, '
          'finish it, run it and judge what it shows.\n'
          '  4. Write the findings, the limits, the questions and what was checked and found sound in '
          '`verify.md` as you go, each finding with its probe under `probes/`; set its Status line last.\n'
          '  5. Stop the stack (`stack/down.sh`) and take your probes\' untracked copies out of the head\'s '
          'worktree.\n\n'
          '  Since the brief was written: the round\'s head is still `75e67e0`; I2\'s fix round, on '
          '`services/api/`, `db/` and the phone, is not running beside you; the coordinator is writing '
          'planning documents in other worktrees, which take neither the lock nor your ports'),
 'FIELDS': ('the fields the brief asks for, with every finding, limit and question, and every check, the '
            'earlier agent\'s included'),
}
json.dump(v, open(f'{V}/cont/values.json', 'w'), indent=1, ensure_ascii=False)
