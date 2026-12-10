## Read this first: you continue a build that stopped

Another agent worked this before you and was stopped on Dec 10 at about 10:07 UTC by a usage limit. It had itself continued a first agent, stopped at 04:58 UTC by the same limit. Between them, cards 1 and 3 to 16 are committed (32 commits past the base), card 17 (I2-seed) is partly written and not committed, and the whole suites have not run. Its work is kept. You continue
from it; you do not start over.

- The worktree is /home/user/sineobex/.claude/worktrees/p6-i2, branch p6/i2, at `8e4ca07`, 32 commits past the base de23687037122a15557a2483e76f679dc7a95446; the backup branch claude/p6-wip-i2 is at `8e4ca07` too. Uncommitted, all of it card 17 (I2-seed); no test, lint or format has run on it:
  - `db/seed/demo-inventory.ts` (new, untracked, 281 lines): `seedDemoInventory`, with the fixed IDs and constants a test can name (`DEMO_SET_UP`, `DEMO_OUTING`, `DEMO_BAG_OWNER`): the demo bag's set-up count by Logistics, the resident as its owner, and one ended outing of three members. Where the demo staff are not members (the preview), the seed's author counts the bag and there is no owner and no outing. The earlier agent had just revised the outing's made time and the minimum the writer reads (`<scratch>/p6/i2/seed-edit.py`);
  - `db/seed/seed.ts` (+11 lines, unstaged): calls it after the flags, in the seed's one transaction, and logs what it wrote.
  `db/test/demo-inventory.test.ts` is not written. When it stopped, the earlier agent was reading `services/api/test/bypass-scope.ts`, `TeamScope` and the seed's `log` option, to hold the seeded rows to the API's own functions and reads in that test, as `db/test/demo-flags.test.ts` does (it imports from `../../services/api/src/`). The start-up check under "Where you work" (a clean tree at the base) does not apply to
  you where it says otherwise here. Never reset, stash, clean, check out over or otherwise discard
  anything in the worktree, and never rewrite the branch's commits.
- Done so far: 
  - `a73aafd`: card 1, I2-done-when;
  - `6a56395` and `8b5b265`: card 3, I2-locations, with the shared fixtures `services/api/test/inventory-fixtures.ts`;
  - `41dd9d6`: card 4, I2-stock-log;
  - `d676c8d`: card 5, I2-restock;
  - `385170d` and `dab4223`: card 6, I2-counts;
  - `7f39a9c`: the Dart client's generator, which the outings needed (a required query parameter without a null check);
  - `13e3a4f` and `8166532`: card 7, I2-outings;
  - `cdaeac4` and `281eb9b`: card 8, I2-field-bundle;
  - `60c7cb1`, `8d4bd67` and `9fb13bd`: card 9, I2-alerts;
  - `0925723`, `dd30112` and `714a7be`: card 10, I2-home-count;
  - `2f5f5b1` and `5d71ac9`: card 11, I2-visit-orders;
  - `057afc1` and `492155c`: card 12, I2-chart-alerts;
  - `c86a2ff` and `0a379c0`: card 13, I2-review;
  - `0b31543`: a contract fix found while writing card 14 (an outing's `endedBy` and a location's `owner` may be null);
  - `8861453`, `7ddeedb` and `fc85c69`: card 14, I2-fake-reads;
  - `7a3011d` and `548d44d`: card 15, I2-permissions;
  - `45b467a` and `8e4ca07`: card 16, I2-contract.
  Card 2, I2-tests, was written card by card, each route's test file with its route (the report's "I2-tests" says so); card 17's test completes it. Each commit carries the report's and the bites file's copies (`docs/plan/phase-6-orders-inventory-alerts/reports/i2.md` and `bites/i2.json`)
- The report so far is <scratch>/p6/reports/i2.md (the same as the copy `8e4ca07` carries). Keep writing that file: keep what it says of the earlier work and
  add to it. The bites so far are in <scratch>/p6/i2/bites.json, 326 bites of cards 3 to 16 (the copy `8e4ca07` carries is the same but for its last newline). The earlier agents made them with the `mk-*-bites.py` scripts beside it in <scratch>/p6/i2/ and ran them with `tools/bites.mjs` (`bites-*.log`); their other logs and commit messages are there too: add yours to the same file.
- What is left: in this order:
  1. Card 17, I2-seed. Read the uncommitted work against the card, the recipe `docs/plan/patterns/seed-data.md` and the design's sections the card names. One call is made for you. The draft writes no audit event, as `demo-presets.ts`, `demo-flags.ts` and `demo-encounters.ts` write none ("the seed is not anyone's act"); the card says "a movement per change with its audit event". Keep the three seeds' rule, since an audit event says a person did something and no one did. Name it as the card's departure, and put the design's I2-seed row ("with its audit event") in `staleDesignLines`. Then write `db/test/demo-inventory.test.ts`: each row as the API writes it, held to the API's own functions (balances the sum, alerts by `alertEffect`, and none opens); a second run writes nothing; and the preview's case, with no demo staff, as the draft's doc says. Run lint, format, the db tests and the PHI guard. Write its bites and run them with `tools/bites.mjs`; each must bite on an assertion. Commit card 17 with the report's and the bites file's copies, run the secret scan and push the backup.
  2. Card 2, I2-tests: mark it done in the report once card 17's test is in.
  3. The whole suites at the end, under the lock, as the brief gives them. They include `pnpm contract:generate` leaving no drift on top of every commit (card 16). Then commit the report's last copy and push the backup.

  What changed since the brief: I0-words-fix, the unit beside you (`apps/portal/**` only), was stopped by the same limit and is continued beside you. It takes the lock for portal end-to-end runs, for its bites (each one builds the portal and runs cases) and for one whole local CI run at its end. So a `flock` may wait an hour or more. Let it wait; never break the lock or run a suite that needs it outside it. IF-keep-fix has not started. When it does, it owns `apps/mobile/lib/**` and a few phone test files, never `fake_server.dart` or `fake_reads_test.dart`, which stay yours. The PR head is still the base: nothing has landed since your brief was written
- Uncommitted work is judged before it is kept: read the whole diff, keep what is right against the
  brief and the design, finish it, write its tests, see each fail without its rule, and commit it as
  its own commit before the next card.
- Your structured answer lists the standing fields under "Report": the report's path; `head`; every commit past de23687037122a15557a2483e76f679dc7a95446 (`commits`), the earlier agents' 32 included; cards 1 to 17 in `cards`, each with its status, tests, bites and any departure; `checks`; `staleDesignLines`; `needsOtherUnit`; and `openQuestions`.
- A usage limit can stop you too. Commit each card once its own tests pass, before the bites and
  the whole suites, push the backup, and keep the report current as you go.

---
