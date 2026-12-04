## You continue a stopped run

A first run of this unit was stopped by a usage limit at about 13:22 UTC, in F12. Build on what it left; don't redo a card that is committed:
- Its commits, 8dcabe2 to 51ca359 on {{BRANCH}} (F1 to F11, one card or more each), are pushed to {{BACKUP}} at 51ca359. The worktree {{WT}} is clean at 51ca359. Start with `git -C {{WT}} status --short` (it must print nothing) and `git -C {{WT}} log --oneline -1` (it must be 51ca359). That replaces the start check under "Where you work", which names the round's base. Never reset the branch. The round's base, {{BASE}}, is still what your secret scan, `git diff --check`, report and structured result count from.
- Its report, {{S}}/p6/reports/{{UNIT}}.md, is written through F10. F11 is committed (51ca359: review.ts, its unit test, presets-pages.spec.ts) but has no section yet. Its runs are in {{S}}/p6/i1a-fix/f11-*.log.
- Its bites: {{S}}/p6/i1a-fix/bites.json (68 entries, F1 to F10) and bites-earlier.json (all 299, re-pointed). Each card's bites were run as it went: {{S}}/p6/i1a-fix/bites-run*/ and the logs beside them. Its helper scripts are there too (addbite.py, commit.sh): read one before you run it.
- The shared task list may still show its F12 task in progress: it is yours now.

What is left:
1. Read 51ca359 against card F11 and write F11's section of the report: what changed, its tests, its bites (add F11's to bites.json and run them), any departure.
2. F12 as the card says: every bite of this round in bites.json and biting at your last commit; the earlier bites in files this round changed, run; the whole suites at the end, under the lock.
3. The rest of the report: the table of review findings and questions, the checks with their exit codes, the suites' counts, the design lines made stale, the lines for later units' cards, and open questions.

A defect you find in a committed card is fixed in a new commit, with a test and a bite, and named in the report. Return the structured result for the whole round: every commit from {{BASE}} to your head, and every card, F1 to F12.

