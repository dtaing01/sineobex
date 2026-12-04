## Read this first: you continue a build that stopped

An agent built this unit before you and was stopped by a usage limit (Dec 3, about 17:55Z) after four of its ten cards. Its work is kept. You continue from it; you do not start over.

- Your worktree is past the base and its tree is not clean. The start-up check under "Where you work" (a clean tree at the base) does not apply to you. Never reset, stash, clean, check out over or otherwise discard anything in the worktree, and never rewrite the branch's commits.
- Branch p6/i1b holds five commits past {{BASE}}: 0704b81 (I1-wire), 254531e (I1-movements), 71bb1c1 (the stock alert's events), f5183aa (I1-order-entity), 409e1b9 (I1-alert-entity).
- Uncommitted: `services/api/src/sync/apply.ts`, `read-rules.ts` and `review.ts`, about 490 lines added. It is card 5, I1-read-rule, unfinished, and nobody has run a test on it. Read the whole diff before you change anything (`git -C {{WT}} diff`) and judge it against card 5 and the design's sections 5.1 and 5.5: keep what is right, finish it, write its tests (`services/api/test/sync-orders-read.test.ts` is named in the card and does not exist yet), see each fail without its rule, bite them, and commit card 5 as its own commit before you start card 6.
- The report so far is {{S}}/p6/reports/i1b.md. Keep writing that file. Add to it, and keep what it says of the first four cards, their bites and the faults it found outside your files. The bites so far are in {{S}}/p6/i1b/bites.json: add yours to the same file. The earlier agent's logs and probes are in {{S}}/p6/i1b/.
- Start with `git -C {{WT}} log --oneline {{BASE}}..HEAD`, `git -C {{WT}} status --short` and `git -C {{WT}} diff --stat`, then the report, then your brief below from card 5 on. Cards 6 to 10 and the whole suites follow as the brief says.
- Your structured answer lists every commit past the base, the earlier agent's too, and every card's status, the first four included (take them from the report).
- A usage limit can stop you too. Commit each card once its tests pass, and keep the report current as you go.

