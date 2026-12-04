## Read this first: you continue a round that stopped

An agent worked this round before you and was stopped by a usage limit (Dec 3, about 17:55Z) after three of its cards. Its work is kept. You continue from it; you do not start over.

- Your branch is past the base. The start-up check under "Where you work" (the tree at the base) does not apply to you: the tree must be clean, and its head 39a1535. Never reset, stash, clean or check out over anything in the worktree, and never rewrite the branch's commits.
- Branch p6/w2fix-r6 holds three commits past {{BASE}}: 62822c2 (card 1: F4, F1 and question 1, one helper for a control's place), efbc3f5 (card 2: question 2, the arrow keys) and 39a1535 (card 3: every screen's round).
- The report so far is {{S}}/p6/reports/w2fix-r6.md. Keep writing that file. Add to it, and keep what it says of the first three cards. The bites so far are in {{S}}/p6/w2fix-r6/bites.json (8): add yours to the same file. The earlier agent's logs, probes and tools are in {{S}}/p6/w2fix-r6/.
- The bite runner: the report's section "The bite runner reads no widget test failure as an assertion" is right. Run every bite, yours and the 112 earlier ones, with `node {{S}}/p6/w2fix-r6/tools/run-bites3.mjs <bites.json> {{WT}} [id...]` in place of run-bites2.mjs. Never edit run-bites2.mjs: the coordinator ports the change into it.
- What is left, in the brief's order: F3 (a run of bring-backs ends), F5 (a parked place's away route follows), F2 (the pinned header's words and its limit case), the r-guard bite on an assertion, then "What must keep working" (the walks, the semantics probes, the verify-r5 and verify-r4 probes, the 112 earlier bites in {{S}}/p6/w2fix-r6/bites-earlier.json), the checks and the phone's whole suite once, under the lock, and the report.
- The Home tiles at 200% text (the report's "Found, outside my files") stay out of your files. Leave that case out as card 3 did.
- Start with `git -C {{WT}} log --oneline {{BASE}}..HEAD` and `git -C {{WT}} status --short`, then the report, then your brief below from F3 on.
- Your structured answer lists every commit past the base, the earlier agent's too, and every card's status, the first three included (take them from the report).
- A usage limit can stop you too. Commit each card once its tests pass, and keep the report current as you go.

