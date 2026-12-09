## Your unit: I1b-fix3, a third small round on I1b

I1b (the server's order and alert entities, the movement writer, the read rule, the review queue's
accept and reject for them, the phone's entities and its local step `_v6`, and the test server's
mirror; the design's 13.4, "Second part, I1b") and its first fix round are on the PR branch, landed
at 24ceb45. A second round, I1b-fix2, was built in the worktree `p6-i1b-fix2` from e6b6005 to 450433a.
It took two cards:

- H1: an end of a sensitive alert from a sender it is hidden from is held for a reviewer who may read
  it;
- N-1: an accept of a handed-over change the chart already holds answers 409 `already_applied`, on
  both sides.

A verifier found both sound, and found one defect that was there before them, F1. The coordinator
cherry-picked I1b-fix2's four commits onto 24ceb45 unchanged. That is {{BASE}}, and this worktree
starts there. Your round lands with I1b-fix2's, after it. You are a new agent: the earlier rounds'
agents are gone. You build one card the coordinator chose for F1, as new commits on top of
{{BASE}}.

Read first:

- the verification of I1b-fix2, {{WORK}}/verify-i1b-fix2/verify.md, its F1 above all;
- F1's probes:
  - `{{WORK}}/verify-i1b-fix2/probes/zz-ver-n1-kinds.test.ts` and `zz_ver_n1_kinds_test.dart`, with
    their logs and JSON beside them;
  - each runs from a copy in the test folder (the API's `services/api/test/`, the phone's
    `apps/mobile/test/sync/`), and the copy is taken out after; it is never committed;
- I1b-fix2's report, {{WORK}}/reports/i1b-fix2.md: N-1's entry and its open question 1;
- the code:
  - the hand-over: `services/api/src/sync/devices.ts` `uploadQuarantine`, and `recordAudit`, which
    already answers an activity log entry the chain holds as `recorded`;
  - `apply.ts` `findReceipt`, `sameChange` and `quarantine`;
  - `review.ts` `decideQuarantine`: the accept's check under PL-36's marker, and the reject;
  - the test server's hand-over (`fake_server.dart`, the device route's `quarantine` case), its
    `acceptHeld` and `rejectHeld`;
  - the phone's hand-over in `apps/mobile/lib/sync/sync_engine.dart`. An answer `quarantined` or
    `recorded` that names the phone's own hash counts the change handed over (D147);
- D147 in `IMPLEMENTATION_PLAN.md`'s D-table, and D166 in the design's "Decisions to copy into the
  plan's D-table when the phase closes".

Every rule you add gets a test that fails without it, on an assertion, and a bite in your bites file.
A rule on the server that the test server mirrors changes in both, in the same commit, with the same
case on each side (`CLAUDE.md`: the test server mirrors `services/api/src/sync/**` by hand).

### The card

**R1. A hand-over of a change the chart already holds as the phone sent it is answered `recorded`,
and nothing is held (I1b-fix2's verification, F1).**

What is wrong, step by step:

1. A change is pushed and accepted, but the answer never reaches the phone.
2. Its person is removed, and the phone hands the change over.
3. The hand-over holds it for review (`access_removed`) without reading its receipt.
4. A Program Admin can't accept it: the accept answers 409 `already_applied` (N-1). So the only way
   to clear it is a reject.
5. The reject tells its sender the change wasn't applied, while the chart holds it. F1 shows this for
   every kind and on both sides: an order's, an alert's, a flag change's and a Complete's not-applied
   notice.

Two harms follow. The queue records as rejected a change that is on the chart. The order's notice
invites a second order of the same thing.

The item should never be held. The server already holds the change, and the phone only needs to be
told so. An activity log entry handed over is answered this way already: `recordAudit` answers this
phone's own entry, taken, and this very one, as `recorded`, with the hash the chain holds.

The changes:

- **The API.** In `uploadQuarantine`, read the receipt of each change other than an activity log
  entry before holding it.
  - Answer `{ changeId, status: 'recorded', hash }`, with the receipt's hash, when all of these hold:
    - the receipt is this phone's own change (its `userId` and `deviceId`);
    - it is accepted;
    - it is the same change (`sameChange`);
    - its hash is the hash of the value handed over.
  - For such a change, hold nothing, take no room under the cap, and write no audit event. This
    matches `recordAudit`, which writes none for an entry already taken.
  - Hold anything else as today:
    - another value under the ID (PL-36's fault): held, and its accept answers `already_applied`
      (N-1);
    - a change whose push was refused or conflicted and whose answer was lost: held, for a Program
      Admin to decide on the value as it stands;
    - another phone's or another person's receipt under the ID: answered as today.
  - Say why in a comment. The server holds the change as sent, so nothing is left to review. A held
    item no one could accept would be cleared by a reject that tells its sender the change wasn't
    applied (F1).
- **The answer's description.** It is in `services/api/src/sync/schemas.ts` ("recorded: an activity
  log entry, now in the audit chain"). Make it name the new case too. Then run
  `pnpm contract:generate` and commit what it changes with the card. Change no other route or
  schema.
- **The test server's hand-over.** Make the same change, beside its activity log entry's check
  (`existing.isFor(c)`; compare `existing.hash` with the value's hash), with a comment naming
  `devices.ts`. Correct `_heldForDecision`'s and `acceptHeld`'s doc comments and the header's lines
  where they say a change the chart holds as sent is held again by a hand-over.
- **Tests.** Give each case one name on both sides (D52): "a hand-over of a change the chart already
  holds as sent is answered recorded and holds nothing".
  - In `services/api/test/sync.test.ts`, beside its hand-over cases, take an order, an alert's end, a
    flag change and a Complete: the kinds F1's probe takes, whose setups you may reuse. Push each and
    have it accepted, remove its person, and hand the same change over. Then:
    - the answer is `recorded`, with the stored hash;
    - no quarantine item and no `sync.quarantined` event is written, so nothing counts against the
      cap;
    - the review queue (`GET /v1/team/quarantine`) doesn't list it.
  - In the same case, hand over each kind with another value under its ID: it is held as before
    (`quarantined`, naming the phone's hash).
  - Add the test server's parity case, with the same name, as far as the test server mirrors each
    kind.
  - Add one phone case where the phone's hand-over cases are (`apps/mobile/test/sync/`), through the
    test server.
    - A phone's push of an order is accepted, but the answer is lost. Its person is removed.
    - The phone hands the order over with its other unsynced work.
    - The order counts as handed over, and the phone confirms its wipe.
    - The test server holds for review only the other work.
- **N-1's cases.** These are I1b-fix2's, "an accept of a handed-over change the chart already holds
  answers already_applied and writes nothing", on both sides. Their same-value half no longer
  reaches the queue.
  - Keep the half for another value under the ID, where the accept still answers 409
    `already_applied`.
  - Add what the reject then tells the sender: its not-applied notice, which is true of the value it
    sent (PL-36's).
  - Rename the cases if the name no longer says what they hold. Then re-point I1b-fix2's two bites
    at the new name, each with a `note` saying why. They are `n1-api-already-applied` and
    `n1-fake-already-applied`, in the committed copy
    `docs/plan/phase-6-orders-inventory-alerts/bites/i1b-fix2.json`.
- **Bites.**
  - R1's condition made never true fails the API case on an assertion.
  - The test server's condition made never true fails the parity case and the phone case. The
    phone's own code doesn't change.
- **F1's probe at your head.** Run it again on both sides, and put in your report what each kind's
  reject now tells its sender:
  - with the same value, there is no item to reject;
  - with another value, the notice is written as before.

### What stays

- The reject and the accept in `review.ts` stay as they are. You may find another route, after R1,
  by which a change the chart holds as sent reaches the queue. Two to try are a push racing the
  hand-over, and a hand-over whose answer is lost followed by a re-invite and a push. If you find
  one, report it as a finding with a probe, and build nothing for it.
- I1b-fix2's verification raised two questions on H1 for I4 and the phone's owner. The first is
  that the phone shows an end held for review as ended, and still shows it ended after a reject.
  The second is what the notice should say. Build nothing for either.
- That verification's three limits go to the design's As built.

### Rules for this round

- The card's commit says which finding it closes. If you find the card wrong, or it can't be built
  as written, build the nearest thing that keeps its intent, and put your evidence in the report.
- Don't widen the card. A defect you find outside it goes in the report as a finding, with a probe.
- The hand-over's answer changes for one case, and one schema description changes. Commit
  `pnpm contract:generate`'s output with the card, and nothing else under the contract.
- No migration changes.

### Files

Yours:

- `services/api/src/sync/devices.ts` (R1 only);
- `services/api/src/sync/schemas.ts` (the hand-over answer's description only), and the files
  `pnpm contract:generate` writes;
- `services/api/test/sync.test.ts` (R1's case and N-1's);
- `apps/mobile/test/sync/fake_server.dart` (the hand-over, and the doc comments and header lines
  that describe it);
- `apps/mobile/test/sync/fake_parity_test.dart` (R1's case and N-1's);
- the phone case's file under `apps/mobile/test/sync/` (that case only);
- the copies of your report and bites file under `docs/plan/phase-6-orders-inventory-alerts/`, and
  the two re-pointed entries of `bites/i1b-fix2.json` there.

Not yours:

- every other file under `services/api/src/`. `review.ts` and `apply.ts` are read only;
- `apps/mobile/lib/**`, apart from the generated files `pnpm contract:generate` writes.
  `sync_engine.dart` already counts a `recorded` answer as handed over: read it and change nothing.
  IF-keep is keying the screens in another worktree;
- `apps/portal/**`;
- the shared test helpers:
  - the API's `services/api/test/harness.ts` and `sync-fixtures.ts`. A setup you need that they lack
    goes in your test file;
  - the phone's test helpers, other than the files above;
- every migration;
- every document. The design's stale lines go in your report, for the coordinator.

### Report

Follow the standing report's shape. Add a table with one row for the card, saying what closed it
(commit, test, bite). Add F1's probe at your head. Add the lines the coordinator must put in later
units' briefs, if any. Give the standing fields when a structured answer is asked for.
