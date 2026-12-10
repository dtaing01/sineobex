# I1b-fix3: a third small round on I1b (R1, closing I1b-fix2's verification F1)

Worktree `.claude/worktrees/p6-i1b-fix3`, branch `p6/i1b-fix3`, base
`f8acd698407a5948e9c94207586fd77b7e942641` (I1b-fix2's four commits, cherry-picked unchanged onto
the PR head 24ceb45). Work folder `<scratch>/p6/i1b-fix3/`; bites file
`<scratch>/p6/i1b-fix3/bites.json` (its copy:
`docs/plan/phase-6-orders-inventory-alerts/bites/i1b-fix3.json`). Backup branch
`claude/p6-wip-i1b-fix3`.

Status: done (Dec 10). This round was begun by an earlier agent, stopped on Dec 9 at 23:32 UTC by a
usage limit after building R1 on both sides with its tests, nothing committed. A second agent
continued it on Dec 10: it read the whole diff, judged it, committed it, ran the bites, F1's probe
and the brief's two tries, and the checks.

| Card | Commit | Test (the same name on each side) | Bites |
|---|---|---|---|
| R1 | 6711109 | "a hand-over of a change the chart already holds as sent is answered recorded and holds nothing": `services/api/test/sync.test.ts`, `apps/mobile/test/sync/fake_parity_test.dart`, and the phone case in `apps/mobile/test/sync/sync_scenarios_test.dart` | 10 of 10 bite on an assertion (`r1-api-*` 5, `r1-fake-*` 5); I1b-fix2's re-pointed `n1-api-already-applied` and `n1-fake-already-applied` bite |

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
  are copies made before those mutations.
- **This agent (Dec 10).** Read the whole diff against the card, D147 and D166 (below) and made
  three small changes to it; ran the card's cases, lint, format, types and the phone's analyzer on
  the tree; committed it as one commit with the contract's output, the re-pointed bites and the
  copies of this report and the bites file; scanned it and pushed the backup; ran the bites by
  script on the clean worktree; ran F1's probe at the head on both sides and the brief's two tries;
  then the checks and the API's and the phone's whole suites under the lock.

## Commits

Past the base `f8acd698407a5948e9c94207586fd77b7e942641`:

| SHA | Subject |
|---|---|
| 6711109f8b4195e531e7ab95a08c7388005a3b76 | Answer a hand-over of a change the chart holds as sent as recorded, and hold nothing |
| (the last) | Record I1b-fix3's bites, probes, checks and suites in its report |

The second commit carries only the last copies of this report and the bites file.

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

Run by script on the clean worktree at 6711109 (`node tools/bites.mjs`), each test failing on an
assertion, the worktree as committed after each:

| Bite | Takes out | Tests that bit |
|---|---|---|
| `r1-api-recorded` | the whole condition (`false &&` before it) | the API case |
| `r1-api-device` | `existing.deviceId === d.deviceId` | the API case |
| `r1-api-status` | `existing.status === 'accepted'` | the API case |
| `r1-api-same-change` | `sameChange(existing, change)` | the API case |
| `r1-api-hash` | `existing.valueHash === check.hash` | the API case |
| `r1-fake-recorded` | the whole condition | the parity case and the phone case |
| `r1-fake-device` | `existing.deviceId == deviceId` | the parity case |
| `r1-fake-status` | `existing.status == 'accepted'` | the parity case |
| `r1-fake-is-for` | `existing.isFor(c)` | the parity case |
| `r1-fake-hash` | `existing.hash == hash` | the parity case |

"10 bites run, 10 bite, 0 failed" (`c4-bites.log`). The `userId` condition has no bite of its own
on either side (the notes say why: a phone is one person's, `registerDevice` refusing another
owner, so the `deviceId` condition decides it). Then I1b-fix2's two
re-pointed bites from the committed file, `n1-api-already-applied` and `n1-fake-already-applied`:
both bite (`c4-bites-fix2.log`); and that file's whole run with `--changed-since` the base, which
also ran `h1-fake-alert-hidden` (its tests are in `fake_parity_test.dart`): 3 run, 3 bite, the
fourth left out as none of its files changed (`c4-bites-fix2-all.log`).

### F1's probe at the head

I1b-fix2's verification probe (`verify-i1b-fix2/probes/zz-ver-n1-kinds.test.ts` and its Dart twin),
adapted to the head as `probes/zz-f1-head.test.ts` and `probes/zz_f1_head_test.dart` in the work
folder, run from copies in each side's test folder and removed after. Each kind (an order, an
alert's end, a flag change, a visit's field, a Complete) is pushed and taken, its person removed,
and its phone hands it over once as sent and once under another value. Both sides agree on every
cell (`probes/f1-head-api.json`, `probes/f1-head-fake.json`; compared field by field, no
difference):

| Kind | As sent: answer, held, what a reject tells | Another value: answer, held, accepts, what the reject tells |
|---|---|---|
| order | `recorded` under the stored hash; nothing held, no event, not queued; no item to reject, so nothing is told | `quarantined` under the phone's hash; held, one `sync.quarantined`, queued; two accepts 409 `already_applied`; reject 200, `order_not_applied` naming its patient, as before |
| alert's end | the same | the same; `patient_alert_not_applied` naming its patient, as before |
| flag change | the same | the same; `flag_change_not_applied` naming its patient, as before |
| visit's field | the same | the same; no notice (none for a visit's field), as before |
| Complete | the same | the same; `signoff_not_applied` naming the note, as before |

In each, the chart is unchanged. Restored by an invite, the sender's notices list holds those
four, each for another value, and none for a change the chart holds as sent (F1's false notices are
gone). On the test server, `acceptHeld` of a change handed over as sent throws `_heldForDecision`'s
`StateError` ("already reached the chart"): there is no item, as the API has none.

### What stays: the brief's two tries

The probes are `probes/zz-f1-stays.test.ts` and `probes/zz_f1_stays_test.dart`, results in
`probes/f1-stays-api.json` and `probes/f1-stays-fake.json`. Neither try found a route by which a
change the chart holds as sent reaches the queue. Nothing was built.

1. **A push racing the hand-over (API only; the test server answers one request at a time).**
   Both take the change ID's lock before reading anything, and every stored entity's push takes
   the team's audit-chain lock right after it, as does every audited write (the removal's event, the
   hand-over's). So a removal can commit while a push holds a change's lock only if it was already
   waiting for the chain when the push asked; the probe forces that, and the other way round, with
   locks held from another session:
   - (a) The chain held; the removal waits on it at its event; the push signs in (the removal
     uncommitted), takes the order's lock and waits for the chain behind the removal; the visit's
     row held; the chain released: the removal commits (200), the push waits on the row with the
     order's lock held; the hand-over waits on that lock (`pg_locks`: the push's backend holds it,
     the hand-over's waits). Released: the push answers `accepted`, and the hand-over then reads its
     receipt and answers `recorded` under the stored hash; no item, no event, not queued, the order
     in the chart once.
   - (b) An activity log entry already taken is sent first in the push, its lock held, so the push
     signs in and waits before the order; the removal commits; the chain held; the hand-over holds
     the order (its item written, uncommitted) and waits for the chain; the entry's lock released:
     the push's entry is answered from its receipt (no chain lock) and the push then waits on the
     order's lock, which the hand-over holds. Released: the hand-over answers `quarantined`, and the
     push answers the order `rejected` `held_for_review` (pending) under the held hash; the chart
     does not hold it, so its place in the queue is right.

   In (a) the push signed in before the removal committed and applied its change after it: a
   route checks access once, when the request starts. That is not new, and R1 then answers its
   hand-over `recorded`.
2. **A hand-over whose answer is lost, then a re-invite and a push.** Three orders: one taken at
   push (its answer lost) and two never sent. Removed; the hand-over answers `recorded`,
   `quarantined`, `quarantined`, and that answer is lost too. Invited back, the phone pushes all
   three: the taken one is answered `accepted` from its receipt, under the stored hash; the other
   two `rejected` `held_for_review` (pending) under their held hashes, and the chart holds neither.
   A reviewer accepts one (the chart now holds it; its receipt is the sender's, phone and person,
   `accepted`, under its hash) and rejects the other. Pushed again: `accepted`, `accepted` (from the
   accept's receipt), and `held_for_review` (rejected). Removed again, the phone hands all three over
   again: `recorded`, `recorded` (R1 matches the receipt the accept wrote), and `quarantined` under
   its own hash for the rejected one, its item still `rejected`: nothing new held, nothing queued,
   no new event. The test server answers every step the same (its accepted item leaves its
   `quarantine` map, where the API keeps the row as `accepted`; neither lists it).

   An observation, not R1's and not new: the rejected change handed over again is answered
   `quarantined`, so the phone counts it handed over and wipes it, though no Program Admin holds it
   any more; its sender was told by the reject's notice, and the server keeps its value in the
   rejected item.

### Departures

None.

## Signatures and shared files

- `uploadQuarantine`'s answer (`POST /v1/devices/{deviceId}/quarantine`) is `recorded` for one more
  case: a change the chart already holds as the phone sent it. Its schema is unchanged but for the
  description. The phone already counts a `recorded` answer naming its own hash as handed over.
- The test server's hand-over answers the same. A phone test that hands over a change its push took,
  and then calls `acceptHeld` or `rejectHeld` on it, now meets `_heldForDecision`'s `StateError`
  ("already reached the chart"): there is nothing held to decide.
- No shared test helper changed. No migration changed.

## Stale design lines

For the coordinator (documents are not this unit's):

- `docs/design/phase-6-orders-inventory-alerts.md` 6.4, "As built (I1b, Dec 9)": "it applies an
  accept of a handed-over change the chart already holds, where the decide route answers 409
  `already_applied` and writes nothing (N-1, in I1b-fix2)". The test server refuses that accept as
  the route does since I1b-fix2 (a540f92), and since I1b-fix3 a change handed over as the phone sent
  it is answered `recorded` and never held; only another value under its ID (PL-36's fault) reaches
  the queue, where both answer its accept `already_applied` and its reject tells the sender the value
  they sent wasn't applied.
- `docs/decisions-for-review.md`, row PL-36: still true (a fault handed over is a held item whose
  accept answers "This change already reached the chart." though the chart holds another value). It
  could add that this is now the only way a change the chart holds reaches the queue, and that its
  reject tells the sender their value wasn't applied, which is true of it.

Not a document, and not this unit's file: `apps/mobile/lib/sync/sync_engine.dart:713`,
`uploadToQuarantine`'s comment "Held for a Program Admin, or (an activity log entry) recorded in the
audit chain." now leaves out a change the chart already holds as sent (the code needs no change).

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

**After it, at 6711109 (Dec 10, from 02:00 UTC):**

| Check | Result |
|---|---|
| `gitleaks git --redact --exit-code 1 --log-opts="f8acd69..HEAD" .` | exit 0: 1 commit, no leaks |
| Backup push to `claude/p6-wip-i1b-fix3` | exit 0, first try |
| Bites by script | see "Bites": 10 of 10, and I1b-fix2's 2 re-pointed (3 with `--changed-since`) |
| `pnpm -s lint`, `pnpm -s format:check`, `pnpm -s typecheck` | each exit 0 (`c7-lint.log`, `c7-format.log`, `c7-typecheck.log`) |
| `node tools/phi-guard.mjs` | exit 0: "PHI guard: 1303 files clean" |
| `node tools/card-check.mjs` | exit 0: "Task card check: 3 cards clean" |
| `node tools/decisions-check.mjs` | exit 0: "375 markers clean, 115 naming their row and 260 by rule" |
| `git diff --check f8acd69..HEAD` | exit 0, nothing |
| API whole suite under the lock (`pnpm -s --filter @sineobex/api test`) | exit 0: 70 files, 2156 tests passed, 79 s (02:11 to 02:13 UTC; `c7-api-suite.log`) |
| Phone under the lock (`tool/format_check.sh && flutter analyze --fatal-infos && flutter test`) | exit 0: 339 files formatted, 0 changed; "No issues found!"; 4711 passed, 29 skipped, "All tests passed!" in 10 min 19 s (02:13 to 02:24 UTC; `c7-phone-suite.log`) |

## What I could not do

Nothing the brief asked for is left undone. The verification's three limits go to the design's As
built, which is the coordinator's; H1's two questions (for I4 and the phone's owner) were left
unbuilt, as the brief says.

## Open questions

1. Items held before this lands, for a change the chart already holds as its phone sent it (each
   from a removal whose push's answer was lost), stay in their team's queue: their accept answers
   `already_applied`, and their reject tells the sender the change wasn't applied, which is F1's
   false notice. Nothing clears them. Default: nothing built, as the preview holds made-up patients
   only and none is known; a real deploy over held data would want a one-off check.
2. The brief's two tries found no route back into the queue (above), so they raise no question.

## Lines for later briefs

- The API's vitest shows no `console.log` of a passing test here: a probe writes its results to a
  JSON file named by an environment variable.
- To force an order between sync routes, hold a lock from `h.scratch.owner.begin(...)`: the team's
  audit chain (`hashtextextended('sineobex.audit:' || team, 0)`), a change ID's
  (`hashtextextended(changeId, 0)`) or a row `for update`; wait for `pg_stat_activity.wait_event_type
  = 'Lock'`, and read who holds a change ID's lock from `pg_locks` (`classid` the key's high 32 bits,
  `objid` the low, `objsubid` 1). Every stored entity's push takes the chain lock right after its
  change ID's, and so does every audited write.
- An activity log entry already taken, sent again in a push, is answered from its receipt with no
  chain lock: a way to stop a push before a later change without stopping the chain.
