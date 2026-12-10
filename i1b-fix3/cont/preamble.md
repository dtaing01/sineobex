## Read this first: you continue a fix round that stopped

Another agent worked this before you and was stopped on Dec 9 at 23:32 UTC by a usage limit, after 233 steps. Its one card, R1, was built and tested on both sides, but nothing was committed, and nothing after the card (the bites by script, F1’s probe at the head, the tries under “What stays”, the whole suites, the report) was begun. Its work is kept. You continue
from it; you do not start over.

- The worktree is /home/user/sineobex/.claude/worktrees/p6-i1b-fix3, branch p6/i1b-fix3, at its base f8acd698407a5948e9c94207586fd77b7e942641: no commit past it, and the backup branch claude/p6-wip-i1b-fix3 was never pushed. Uncommitted, file by file:
  - `services/api/src/sync/devices.ts`: R1 in `uploadQuarantine`. Before holding a change other than an activity log entry it reads the receipt, and answers `recorded` under the receipt’s hash when the receipt is this phone’s own (its `userId` and `deviceId`), accepted, `sameChange` and the same hash; a comment says why;
  - `services/api/src/sync/schemas.ts`: the hand-over answer’s description names the new case;
  - `packages/contract/openapi.json`, `packages/contract/src/generated/api.ts` and `apps/mobile/lib/api/generated/api.dart`: `pnpm contract:generate`’s output for that description (<scratch>/p6/i1b-fix3/contract-generate.log);
  - `apps/mobile/test/sync/fake_server.dart`: the same rule in the test server’s hand-over, beside the activity log entry’s check, and new doc comments on `_heldForDecision` and `acceptHeld`. The file header’s lines were not checked;
  - `services/api/test/sync.test.ts`: R1’s case, “a hand-over of a change the chart already holds as sent is answered recorded and holds nothing” (an order, an alert’s end, a flag change and a Complete answered `recorded`; another value, a push refused and a push in conflict, each with its answer lost, held as before), and N-1’s case renamed “a change handed over under another value than the chart holds: an accept answers already_applied and writes nothing, and an order’s reject tells its sender it wasn’t applied”;
  - `apps/mobile/test/sync/fake_parity_test.dart`: the same two cases on the test server’s side;
  - `apps/mobile/test/sync/sync_scenarios_test.dart`: the phone case, under the same name, through the test server;
  - `docs/plan/phase-6-orders-inventory-alerts/bites/i1b-fix2.json`: N-1’s two bites re-pointed at the renamed case, each with a note.

  What ran, with its log in <scratch>/p6/i1b-fix3: R1’s API case failed before the rule (r1-api-before.log, “expected 409 to be 200”) and passes with it (r1-api-after.log, then r1-api-conflict.log once the conflicted change was added); the parity case (r1-parity.log, r1-parity-conflict.log), the phone case (r1-phone.log) and N-1’s renamed cases (n1-api.log, n1-parity.log) pass; targeted runs pass (targeted-api.log, targeted-phone.log). Lint, format and typecheck (lint.log, format.log, typecheck.log) ran at 23:23-23:24 and `flutter analyze` (analyze2.log) at 23:30, all clean, but the two test files changed after the first three. Hand mutations of an uncommitted tree (mut-*.log, before the conflicted-change edits): each of R1’s conditions fails its case on an assertion, on both sides, except the API’s `userId` condition (mut-user.log passes: a phone is one person’s, so the `deviceId` condition covers it). <scratch>/p6/i1b-fix3/devices.ts.keep and fake_server.dart.keep are copies made before those mutations; the worktree’s files match them but for a comment the agent rewrote after. No bite has been run by `tools/bites.mjs`. The start-up check under "Where you work" (a clean tree at the base) does not apply to
  you where it says otherwise here. Never reset, stash, clean, check out over or otherwise discard
  anything in the worktree, and never rewrite the branch's commits.
- Done so far: nothing is committed. R1 is built on both sides and its cases pass; N-1’s cases are renamed and their bites re-pointed. These are not yet done: the commit, the bites by script, F1’s probe at the head, the tries under “What stays”, the checks, the whole suites and the report.
- The report so far is <scratch>/p6/reports/i1b-fix3.md. It does not exist yet: write it from this preamble, the logs named above and your own work. Keep writing that file: keep what it says of the earlier work and
  add to it. The bites so far are in <scratch>/p6/i1b-fix3/bites.json: ten bites, r1-api-recorded, r1-api-device, r1-api-status, r1-api-same-change, r1-api-hash, r1-fake-recorded, r1-fake-device, r1-fake-status, r1-fake-is-for and r1-fake-hash. None has run by script. The earlier agent’s logs and probes are in <scratch>/p6/i1b-fix3/: add yours to the same file.
- What is left: in this order:
  1. Read the whole diff and judge it against the card below, D147 and D166. Check the test server’s header lines, which the card names and the diff leaves as they were. Check that the API case asserts everything the card lists: the answer `recorded` with the stored hash; no quarantine item and no `sync.quarantined` event; and `GET /v1/team/quarantine` not listing the change.
  2. Run the targeted cases on both sides again, and lint, format, typecheck and `flutter analyze`, on the tree as it stands.
  3. Commit R1 as one commit that says it closes F1, with the contract’s output, the re-pointed `i1b-fix2.json` and the copies of your report and bites file. Run the secret scan, then push the backup.
  4. On the clean worktree, run your bites with `tools/bites.mjs`. Then run the two re-pointed bites from the committed `i1b-fix2.json`: n1-api-already-applied and n1-fake-already-applied. Each must fail on an assertion.
  5. F1’s probe at your head, on both sides (the card’s “F1’s probe at your head”).
  6. The two tries under “What stays”: a push racing the hand-over; and a hand-over whose answer is lost, then a re-invite and a push. Report what you find, with a probe, and build nothing.
  7. The checks under “Checks before your final report”. Then the API’s and the phone’s whole suites, once each, under the lock.
  8. The report, its last copy committed, and the backup pushed.

  What changed since the brief: nothing in this worktree, and its base is the same. The landing of IF-keep waits on this round. Another unit (I0-words, portal files only) runs beside you. It takes the lock for its end-to-end specs and for one local CI run of about 50 minutes, so a `flock` may wait a long time. Let it wait; never break the lock or run a whole suite outside it
- Uncommitted work is judged before it is kept: read the whole diff, keep what is right against the
  brief and the design, finish it, write its tests, see each fail without its rule, and commit it as
  its own commit before the next card.
- Your structured answer lists the standing fields under “Report”: the report’s path; `head`; every commit past f8acd698407a5948e9c94207586fd77b7e942641 (`commits`); R1 in `cards`, with its status, tests, bites and any departure; `checks`; `staleDesignLines`; `needsOtherUnit`; and `openQuestions`. Put F1’s probe at the head and the results of the “What stays” tries in the report, and name them in `openQuestions` when they find something.
- A usage limit can stop you too. Commit each card once its tests pass, push the backup, and keep
  the report current as you go.

---
