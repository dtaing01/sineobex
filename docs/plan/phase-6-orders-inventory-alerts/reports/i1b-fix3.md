# I1b-fix3: a third small round on I1b (R1, closing I1b-fix2's verification F1)

Worktree `.claude/worktrees/p6-i1b-fix3`, branch `p6/i1b-fix3`, base
`f8acd698407a5948e9c94207586fd77b7e942641` (I1b-fix2's four commits, cherry-picked unchanged onto
the PR head 24ceb45). Work folder `<work>/i1b-fix3/`; bites file
`<work>/i1b-fix3/bites.json` (its copy:
`docs/plan/phase-6-orders-inventory-alerts/bites/i1b-fix3.json`).

Status: in progress (Dec 10). This round was begun by an earlier agent, stopped on Dec 9 at 23:32
UTC by a usage limit after building R1 on both sides with its tests, nothing committed. A second
agent continues it: it read the whole diff, judged it, and finishes it here.

## How the round ran

- **The earlier agent (Dec 9, stopped at 23:32 UTC).** Built R1 in `devices.ts` and the test
  server, the answer's description and the contract's output, R1's case on both sides and the phone
  case, renamed N-1's cases and re-pointed I1b-fix2's two bites. Its logs are in the work folder:
  R1's API case failed before the rule on "expected 409 to be 200" (`r1-api-before.log`) and passed
  with it (`r1-api-after.log`, `r1-api-conflict.log` once the change in conflict was added); the
  parity case (`r1-parity.log`, `r1-parity-conflict.log`), the phone case (`r1-phone.log`) and N-1's
  renamed cases (`n1-api.log`, `n1-parity.log`) passed. Hand mutations of the uncommitted tree
  (`mut-*.log`, before the change in conflict was added) failed R1's case on an assertion for each
  condition on both sides, but the API's `userId` condition (`mut-user.log` passes: a phone is one
  person's, so the `deviceId` condition covers it). `devices.ts.keep` and `fake_server.dart.keep`
  are copies made before those mutations. No bite ran by script.
- **This agent (Dec 10).** Read the whole diff against the card, D147 and D166 (below), made three
  small changes to it, and went on from step 2 of the continuation.

## Commits

(Filled in as they land.)

## Card R1

R1. A hand-over of a change the chart already holds as the phone sent it is answered `recorded`,
and nothing is held (I1b-fix2's verification, F1).

### What changed

- `services/api/src/sync/devices.ts`, `uploadQuarantine`: before a change other than an activity log
  entry is held, its receipt is read (`findReceipt`). When the receipt is this phone's own (its
  `userId` and `deviceId`), `accepted`, the same change (`sameChange`) and under the hash of the value
  handed over, the answer is `{ changeId, status: 'recorded', hash }` with the receipt's hash, and
  nothing is held: no quarantine item, no room taken under the cap, no audit event (as `recordAudit`
  writes none for an entry already taken). Anything else is held as before: another value under the
  ID (PL-36's fault), a push refused or in conflict whose answer was lost, and another phone's or
  person's receipt under the ID. A comment says why.
- `services/api/src/sync/schemas.ts`: the hand-over answer's `status` description now reads
  "quarantined: held for a Program Admin; recorded: an activity log entry, now in the audit chain,
  or a change the chart already holds as the phone sent it". `pnpm contract:generate` rewrote that
  description in `packages/contract/openapi.json`, `packages/contract/src/generated/api.ts` and
  `apps/mobile/lib/api/generated/api.dart`, and nothing else.
- `apps/mobile/test/sync/fake_server.dart`: the same rule in the test server's hand-over (the device
  route's `quarantine` case), after the activity log entry's branch (`existing.isFor(c)`,
  `existing.hash == hash`), with a comment naming `devices.ts`. `_heldForDecision`'s and
  `acceptHeld`'s doc comments now say that a change the chart holds as sent is held no more, and
  that only another value under its ID reaches `acceptHeld`'s `already_applied`. The file's header
  names no hand-over rule and says nowhere that a change the chart holds as sent is held again, so
  it is unchanged.

### Tests

The same name on each side (D52): "a hand-over of a change the chart already holds as sent is
answered recorded and holds nothing".

- `services/api/test/sync.test.ts`, describe "handing work over after removal". Nell (an attending)
  pushes, each taken: an order, an alert and its end, a flag change and a Complete, twice. She is
  removed. The cap is filled to leave room for exactly what should be held. Her phone hands over
  the first set as sent and the second under another value each, with a note create refused at push
  and a note set in conflict at push, both answers lost. Then:
  - the first set is answered `recorded`, each under its hash; each receipt is still the push's,
    `accepted`, under that hash (the stored hash);
  - the second set, the refused and the conflicted change are `quarantined`, each naming the
    phone's hash;
  - only those are quarantine items, and the only events are their `sync.quarantined`; the
    hand-over answers 200, so the recorded ones took no room under the cap;
  - the review queue (`GET /v1/team/quarantine`) lists only those;
  - Nell's second phone handing over one of the first set under its ID, another removed person's
    phone doing the same, and Nell's phone handing over another record under one of their IDs, are
    each held as before.
- `apps/mobile/test/sync/fake_parity_test.dart`: the same case through the test server, as far as it
  mirrors each kind (no cap, no audit event, no review queue: it keeps none of them).
- `apps/mobile/test/sync/sync_scenarios_test.dart`, group "rejections, quarantine and wipe": a
  phone's push of a visit and its order is taken but its answer is lost; its person is removed; it
  charts another visit; the sync finds access lost; the hand-over counts all of it handed over, the
  order with it (`uploadToQuarantine` returns every change of the outbox); the test server holds
  for review only the other visit's changes; the phone confirms its wipe.

### N-1's cases

I1b-fix2's "an accept of a handed-over change the chart already holds answers already_applied and
writes nothing" held a change handed over under its own value and one under another. After R1 the
first is answered `recorded` and never reaches the queue, so each side's case keeps only another
value under the ID, now a patient field and an order: each accept answers 409 `already_applied`
and writes nothing; the reject then decides it, and tells the order's sender `order_not_applied`,
naming the order and its patient, which is true of the value they sent (PL-36's). The name changed
to say what the cases hold: "a change handed over under another value than the chart holds: an
accept answers already_applied and writes nothing, and an order’s reject tells its sender it
wasn’t applied". Its two bites in the committed
`docs/plan/phase-6-orders-inventory-alerts/bites/i1b-fix2.json`, `n1-api-already-applied` and
`n1-fake-already-applied`, now name it, each with a note saying why.

### Judged on Dec 10

The whole uncommitted diff was read against the card, D147 and D166:

- R1's condition is the card's four conditions, in the order the receipt's own reader asks them
  (owner first, as `findReceipt`'s comment requires); the answer names the receipt's hash (D166);
  the phone counts it handed over only when that is its own hash (D147, `sync_engine.dart`
  `uploadToQuarantine`, unchanged). `findReceipt` reads across teams by design; the device's ID is
  unique across teams and one person's (`registerDevice`), so another team's receipt under the ID
  fails the owner check and is held as before, with or without row-level security.
- The test server's rule is the same four conditions, placed where the API asks them (before the
  check of someone else's held change), and its comment names `devices.ts`.
- What I changed: the phrase "under that value", in `acceptHeld`'s doc comment and in N-1's
  comment on both sides, was ambiguous (it could be read as the other value), and now reads "under
  the value it was taken with"; and each side's R1 case now reads the receipts and checks that each
  `recorded` answer names the hash the push stored, the receipt left `accepted`, which the card asks
  for ("with the stored hash") and the case had held only through the phone's hash.

### Bites

(Run by script after the card's commit; see "Checks".)

### Departures

None.

## Signatures and shared files

- `uploadQuarantine`'s answer (`POST /v1/devices/{deviceId}/quarantine`) is `recorded` for one more
  case: a change the chart already holds as the phone sent it. Its schema is unchanged but for the
  description. The phone already counts a `recorded` answer naming its own hash as handed over.
- The test server's hand-over answers the same. A phone test that hands over a change its push took,
  and then calls `acceptHeld` or `rejectHeld` on it, now meets `_heldForDecision`'s `StateError`
  ("already reached the chart"): there is nothing held to decide.
- No shared test helper changed.

## Stale design lines

(Filled in at the end.)

## Checks

Logs are in the work folder.

**Before the card's commit (Dec 10, 01:56 to 02:00 UTC), on the tree as judged:**

| Check | Result |
|---|---|
| R1's and N-1's API cases (`vitest run test/sync.test.ts -t ...`) | exit 0: 2 passed (`c2-targeted-api.log`) |
| R1's parity case | exit 0 (`c2-r1-parity.log`) |
| N-1's parity case | exit 0 (`c2-n1-parity.log`) |
| R1's phone case (`sync_scenarios_test.dart`) | exit 0 (`c2-r1-phone.log`) |
| `pnpm -s lint`, `pnpm -s format:check`, `pnpm -s typecheck` | each exit 0 (`c2-lint.log`, `c2-format.log`, `c2-typecheck.log`) |
| `tool/format_check.sh`, `flutter analyze --fatal-infos` | each exit 0: 339 files, 0 changed; "No issues found!" (`c2-dart-format.log`, `c2-analyze.log`) |
| `pnpm contract:generate` | exit 0, and the tree is unchanged after it (`c2-contract-generate.log`) |

## Open questions

(Filled in at the end.)
