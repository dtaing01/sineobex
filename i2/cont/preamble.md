## Read this first: you continue a build that stopped

Another agent worked this before you and was stopped on Dec 10 at about 04:58 UTC by a usage limit, after 297 steps: cards 1, 3, 4 and 5 are committed, card 6 (I2-counts) is written and its tests pass but it is not committed, and cards 7 to 17 are not started. Its work is kept. You continue
from it; you do not start over.

- The worktree is /home/user/sineobex/.claude/worktrees/p6-i2, branch p6/i2, at `d676c8d`, five commits past the base de23687037122a15557a2483e76f679dc7a95446; the backup branch claude/p6-wip-i2 is at `d676c8d` too. Uncommitted, file by file, all of it card 6 (I2-counts, `POST /v1/inventory/counts` and Not carried):
  - `services/api/src/inventory/counts.ts` (new, staged, 294 lines): `recordCount` and `markNotCarried`;
  - `services/api/test/inventory-counts.test.ts` (new, staged, 597 lines): its 14 cases passed at 04:55 UTC (`<scratch>/p6/i2/t-counts.log`);
  - `services/api/src/routes/inventory.ts` (+63 lines, unstaged): the two routes;
  - `docs/decisions-for-review.md` (2 lines, unstaged): card 6's Where cells. `node tools/decisions-check.mjs` was clean on this tree (`<scratch>/p6/i2/dc.log`).
  Lint and format have not run on these files, and card 6 has no bites yet: the earlier agent was reading the bites file's format and `whileLocked` (`services/api/test/presets-fixtures.ts`) to write them when it stopped. The start-up check under "Where you work" (a clean tree at the base) does not apply to
  you where it says otherwise here. Never reset, stash, clean, check out over or otherwise discard
  anything in the worktree, and never rewrite the branch's commits.
- Done so far: 
  - `a73aafd`: card 1, I2-done-when (`packages/contract/test-vectors/inventory-done-when.json`), and the report's start;
  - `6a56395`, with `8b5b265` (prettier's formatting of its files): card 3, I2-locations, with the shared fixtures `services/api/test/inventory-fixtures.ts`, and the parts of `alerts.ts` (the alerts each reader is shown, by `alertVisibleTo`) and `outings.ts` (`onRunNow`) that a location's page needed. Cards 7 and 9 build on those files; read them before you write either card;
  - `41dd9d6`: card 4, I2-stock-log (`reads.ts`, `inventory-stock.test.ts`);
  - `d676c8d`: card 5, I2-restock (`restock.ts`, `inventory-restock.test.ts`).
  Card 2, I2-tests, is written card by card, each route's test file with its route (the report says so under "I2-tests"): it is done for cards 3 to 6 and goes on with each card. Each commit carries the report's and the bites file's copies (`docs/plan/phase-6-orders-inventory-alerts/reports/i2.md` and `bites/i2.json`)
- The report so far is <scratch>/p6/reports/i2.md (the same as the copy `d676c8d` carries). Keep writing that file: keep what it says of the earlier work and
  add to it. The bites so far are in <scratch>/p6/i2/bites.json, 51 bites of cards 3 to 5 (the copy `d676c8d` carries is the same but for its last newline). The earlier agent made them with the scripts beside it in <scratch>/p6/i2/ (`mk-stock-bites.py`, `mk-restock-bites.py`, `add-bites.py`, `check-bites.py`) and ran them with `tools/bites.mjs` (`bites-*.log`); its other logs and commit messages are there too: add yours to the same file.
- What is left: in this order:
  1. Card 6: read the whole uncommitted diff and judge it against the card, the design's sections the card names and "What I1a and I1b left for your cards". Run lint and format on it, write its bites and run them with `tools/bites.mjs` (each must bite on an assertion), then commit card 6 with the report's and the bites file's copies, run the secret scan and push the backup.
  2. Cards 7 to 17, in the brief's order, each committed once its own tests pass and its bites bite, the backup pushed after each.
  3. The whole suites at the end, under the lock, as the brief gives them, then the report's last copy committed and the backup pushed.

  What changed since the brief: the unit beside you is now I0-words-fix (I0-words' fix round, `apps/portal/**` only) instead of I0-words. It takes the lock for the portal's end-to-end specs and for one whole local CI run at its end, so a `flock` may wait up to an hour. Let it wait; never break the lock or run a suite that needs it outside it. A third unit, IF-keep-fix, may start later on the phone (`apps/mobile/lib/**` and a few test files); it never touches `fake_server.dart` or `fake_reads_test.dart`, which stay yours. The PR head is still the base de23687037122a15557a2483e76f679dc7a95446: nothing has landed since your brief was written
- Uncommitted work is judged before it is kept: read the whole diff, keep what is right against the
  brief and the design, finish it, write its tests, see each fail without its rule, and commit it as
  its own commit before the next card.
- Your structured answer lists the standing fields under "Report": the report's path; `head`; every commit past de23687037122a15557a2483e76f679dc7a95446 (`commits`), the earlier agent's five included; cards 1 to 17 in `cards`, each with its status, tests, bites and any departure; `checks`; `staleDesignLines`; `needsOtherUnit`; and `openQuestions`.
- A usage limit can stop you too. Commit each card once its own tests pass, before the bites and
  the whole suites, push the backup, and keep the report current as you go.

---
