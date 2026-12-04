# I0-held report

Unit: I0-held, a change whose answers keep naming another hash (card I0-held, level X; plan risk 16; row TM-39; D147).
Worktree: /home/user/sineobex/.claude/worktrees/p6-i0-held, branch p6/i0-held, base a32fb61b6dc55ce28a2791e982f8467adee9ce35.
Backup branch: claude/p6-wip-i0-held, at 329506e (pushed after each commit; gitleaks exit 0 before each push).

## Status
Done. All four commits are on p6/i0-held and the backup branch. The final runs are recorded under "Checks".

## Commits
| SHA | Subject |
|---|---|
| 753cae7 | Give each outbox change its own count and retry time (local schema v5) |
| d371f8c | Back off a change answered under another hash on its own |
| 01806a3 | Show a change answered under another hash three times as a sync fault |
| 329506e | Test that the other unconfirmed answers keep the engine's backoff |

Each commit ends with the session's two attribution lines. The worktree is clean at 329506e.

## Card I0-held

### What changed
- `apps/mobile/lib/sync/local_db.dart` (753cae7):
  - `schemaVersion` is 5.
  - `_v5` adds `outbox.other_hash INTEGER NOT NULL DEFAULT 0` and `outbox.retry_at INTEGER` (epoch ms on the phone's clock).
  - The step is additive: a version 4 file keeps every row, none counted.
- `apps/mobile/lib/sync/local_store.dart` (d371f8c, 01806a3):
  - `OutboxEntry` gains `lastAttemptAt`, `otherHash` and `retryAt`. All three are optional named parameters, so existing constructors are unaffected.
  - `sendable({int limit = 100, bool early = false})`. `_classify({bool early = false})` leaves out a change that is waiting out its own backoff, unless `early`. Such a change counts as neither sendable nor held.
  - `_backingOff(e, now)` holds a change until its `retryAt`. If the phone's clock is before `lastAttemptAt` (set back past its last push), that time can't be trusted and the change goes.
  - `answeredUnderOtherHash(OutboxEntry e, {required Duration backoff})` adds 1 to `other_hash` and sets `retry_at = now + backoff`, on pending rows only.
  - `otherHashEnded(OutboxEntry e)` sets them back to 0 and NULL.
  - `static const syncFaultAfter = 3`, under `// PLAN-OPEN (TM-39): …`.
  - `syncFaults()` returns `state = 'pending' AND other_hash >= syncFaultAfter`, in `seq` order.
  - The faults are deliberately not in `needsAttention()`. See "Decision: a fault outside `needsAttention()`".
- `apps/mobile/lib/sync/sync_engine.dart` (d371f8c):
  - `SyncDone.otherHash` counts such answers in a run.
  - `_backoff([int? failures])` gives a change's own count the engine's schedule: 5 s doubling to 10 minutes, with up to half taken off at random.
  - `syncOnce({bool force = false})` now calls `_once(force:, early: force)`.
  - `_pushAll` sends a backing-off change only in a forced run's first batch: `early: force && i == 0`. Later batches and the report push never send it again.
  - Before the switch on a result: when `_namesOtherHash(e, r)` holds, it calls `answeredUnderOtherHash(e, backoff: _backoff(e.otherHash + 1))`. That answer doesn't count as unanswered, so it doesn't raise the engine's backoff.
    - `_namesOtherHash` holds for an accepted answer, or a held one (quarantined, not `hash_mismatch`), whose hash is non-null and isn't the change's own.
  - Any other answer for the change calls `otherHashEnded(e)` when the row has a count or a retry time.
  - No answer for it (missing from the results, offline, a 5xx) leaves the row as it is.
  - Unchanged: no answer, `unknown`, a conflict with no server value, a `hash_mismatch` refusal, and an accepted or held answer naming no hash still count as unanswered and raise the engine's backoff. Scenarios 2 and 12 hold this. Case 12 is the fourth commit, 329506e, which changes tests only.
- `apps/mobile/lib/sync/sync_controller.dart` (01806a3):
  - The snapshot's `attention` is `[...store.needsAttention(), ...store.syncFaults()]`, with a doc on the field.
  - Home's Needs attention tile, the sign-out dialog and the Needs attention screen read that list, so all three count the fault.
- `apps/mobile/lib/features/sync/sync_labels.dart` (01806a3):
  - `syncFaultLabel` = "The server’s copy of this change doesn’t match what this phone sent. Tell a Program Admin." It says what happened, then whom to tell, as `definition_error`'s sentence does.
  - `syncFaultKeptLine` = "It stays on this phone and keeps trying to sync."
- `apps/mobile/lib/features/sync/needs_attention_screen.dart` (01806a3):
  - A new branch `else if (e.state == ChangeState.pending) _SyncFaultCard(...)` comes before `_RejectionCard`.
  - `_SyncFaultCard` is a `Semantics(container: true)` column: the change's heading (a header, titleLarge), the fault sentence (titleMedium) and the kept line (bodyMedium). It has no button, since nothing on the phone fixes it.
  - `_headingOf(e, encounters)` is shared with `_RejectionCard`. It gives a note's answer as its form names it, or else the field or record words.
- `docs/decisions-for-review.md` (01806a3): only TM-39's Where cell changed. It now names `apps/mobile/lib/sync/local_store.dart`, which holds the marker.

### Decision: where the count lives
The count lives in the outbox row (`_v5`), not in the engine.
- The controller makes a new `SyncEngine` at each unlock, and the app can be killed at any time. A count in the engine would restart at each, so a phone locked between visits would never reach the threshold.
- `_classify` and `sendable` (in the store) must also read the retry time, so that the change is left out of a batch while the others go.

### Decision: what waits with it (from `LocalStore._classify`)
Nothing new waits on its backoff.
- The server already holds its ID, as a receipt or a held change. Sending it again is answered from what the server stored and writes nothing (`push.ts`, `findReceipt`/`resultFromReceipt`).
- Every check a later change meets on the server reads the database, not the batch:
  - the change a set follows (`followsCurrent`/`teamReceipt`);
  - a record a change names (`missingParent`);
  - a held create (`heldCreate`).
- Today's code already confirmed a later change ahead of it in one batch.

Each candidate has a case showing that it goes at the next tick and that the server holds it correctly:
- **A later edit of its field.** The server takes it as following the stuck one, and the phone and the server end with the later value. Once the stored receipt names the right hash, the stuck set is confirmed and the field keeps the later value at the server's version.
- **The changes to a record whose create is stuck:** a set and a note create.
- **The changes to a record whose held create is stuck.** They are held with it on the server (`awaiting_review`).

One thing does wait with it, by an existing `_classify` rule left as it is (`createdLater`): a change made before its record's (or a parent's) fixed create waits until that create is confirmed.
- A batch goes in order.
- The phone can't tell that the server holds this create while the server names another value.
- Case: a note made before its encounter's fixed create waits while the fix is stuck. It goes once the fix's stored receipt confirms the fix.

### Decision: Sync now
A forced run sends a change that is in its own backoff, in the run's first batch only. Forced runs are Sync now, unlock, Save & Close, Complete and a fix.

Without that limit, `_pushAll` would send it again in each later batch of the run (up to 50; see bite b7) or in the report push.

### Decision: a fault outside `needsAttention()`
`store.needsAttention()` is read by:
- Complete's hard stop 2 (`complete.dart` 466: a change waiting in Needs attention to the visit or a note of it blocks Complete);
- `encounter_repository.dart` (424, 799: refused sign-offs and a note's conflicts);
- the store's own fixes (1309, 1322, 1342, 1387).

A sync fault is nothing the person can fix. In that list it would block Complete on its visit for good.

So `syncFaults()` is joined only into the controller snapshot's `attention`, which Home, the sign-out dialog and the Needs attention screen read. Open question 2 asks whether this is right.

### Tests
- `apps/mobile/test/sync/local_db_test.dart`:
  - The version 4 test expects `LocalDatabase.schemaVersion`.
  - A new group, "a change’s own backoff (v5)":
    - A version 4 file opens with its changes kept, none counted (`[0, null]`).
    - A new file has both columns: `('INTEGER', notnull 1, default '0')` and `('INTEGER', 0, null)`.
- `apps/mobile/test/sync/sync_scenarios_test.dart` has a group of 12 cases, "a change whose answers keep naming another hash". It runs on `_OtherHash`, which now has `keep` and `mismatched` sets and an `answers` map that gives any result for a change ID (329506e). The numbers below are this report's; case 12 sits after case 2 in the file.
  1. **It backs off alone on the engine's schedule.**
     - The waits are 5 s and then 80 s, each less up to half.
     - The engine's backoff is not raised.
     - A later change goes at the next tick.
     - Ticks before its retry time send nothing, and the first tick after sends it (phone clock).
  2. **Its count is kept in the outbox across a restart.**
     - No answer (offline, or the server stopping before it) leaves the count.
     - A `hash_mismatch` refusal ends the count and raises the engine's backoff.
     - A new row starts from 1.
  3. **Sync now sends it at once, in its first batch only.** The report push after never carries it. The case has a batch and a fifth of other changes.
  4. **A later edit of its field goes at the next tick.** The server and the phone end with that edit.
  5. **The changes to a record whose create it is go at the next tick.**
  6. **The changes to a record whose held create it is go at the next tick,** held with it.
  7. **A note made before its encounter's fixed create waits with it.** It goes once the stored receipt confirms the fix.
  8. **A phone clock set back past its last push doesn't hold it back.**
  9. **It is a sync fault after three pushes in a row, not after two, and any other answer ends it.**
  10. **A sync fault is never let go of.**
      - It is kept by Log out anyway (`clearServerData`) and by a restart.
      - It waits on the devices page (`unsynced.counts == {categoryOf(entityEncounter): 1}`).
      - Its stored receipt confirms it, and the fault then goes.
  11. **It is handed over at a removal:** `uploadToQuarantine` carries it.
  12. **A status this app doesn't know, a conflict without the server's value, and an accepted or held answer naming no hash are unanswered, whatever hash they name** (329506e). Four answers are given:
      - `deferred`, with another hash;
      - `conflict`, with another hash and no server value;
      - `accepted`, with no hash;
      - a held `awaiting_review`, with no hash.
      - Each ends the row: the count goes back to 0 and the retry time to null.
      - Each counts as unanswered, not as another hash, and raises the engine's backoff.
  - The existing cases pass unchanged:
    - "an accepted answer naming another hash confirms nothing…";
    - "a held answer naming another hash confirms nothing…";
    - "a hash the server computes differently never confirms anything";
    - "backoff grows to a ten minute ceiling…".
- `apps/mobile/test/sync/sync_controller_test.dart`, "a change whose answers keep naming another hash backs off alone: the next tick sends what came after it":
  - It runs on `_OtherHash(inner, ids)`.
  - The count reaches 5 through ticks.
  - The later change goes alone, then the report.
  - `nextAttempt` is null, and the next tick sends nothing.
  - The snapshot's `attention` is `[stuck]` and `unsynced.total == 1`, while `needsAttention()` is empty.
- `apps/mobile/test/features/sync_labels_test.dart`, "a sync fault says what happened and whom to tell, and that the change stays": both sentences, and `definition_error`'s ending, which the fault's matches.
- `apps/mobile/test/features/encounters/needs_attention_fault_test.dart` (new) runs 5 times: day, night, contrast, day at 200% text, and day at 320 wide.
  - Offline, a visit's create is answered three pushes in a row with another visit's receipt, planted in the fake's `receipts` map.
  - Home shows "1 change saved on this phone. It syncs when you’re back in signal." and "1 item". `expectScreenOk` passes.
  - Needs attention (`/attention`) shows:
    - the heading "An encounter", as a header;
    - the fault sentence;
    - the kept line;
    - no FilledButton or OutlinedButton.
  - `expectScreenOk` passes again.

### Bites
Each was restored afterwards.
- For b1 to b12, `git diff --quiet` exited 0 after each.
- b13 to b15 ran while case 12 was still uncommitted. After them, `git diff --quiet -- apps/mobile/lib` exited 0.

They were scripted by `<scratch>/p6/i0-held/bite.py`. Logs are in `…/p6/i0-held/bites/`.

| # | Taken out / changed | Test that failed | Failure |
|---|---|---|---|
| b1 | The engine's backoff put back: `if (unanswered > 0 \|\| otherHash > 0) return _fail(done)` | Controller "…backs off alone…" | `Expected: [1, 0] Actual: []` "the later change alone, then the report" (956:5). The later change waits. |
| b1 | Same | Scenarios 1; 4, 5, 6 and 8 | Scenarios 1: `Expected: null Actual: DateTime…`, "the engine’s own backoff … isn’t raised" (1014:7). Scenarios 4, 5, 6 and 8: `Expected: SyncDone Actual: SyncWaiting` at the later change's tick. |
| b2 | The row's end on another answer: the `otherHashEnded` call removed | Scenarios 2 | `Expected: [0, null] Actual: [2, DateTime…]` (1082:9) |
| b3 | Sync now early in every batch (`early: force`) | Scenarios 3 | `Expected: [121, 120, 1] Actual: [122, 120, 2]` (1103:7) |
| b3b | The report push carries it (`early: true`) | Scenarios 3 | "once in the run": `Expected: length 1 Actual: [id, id]` (1106:7) |
| b4 | The clock guard (`lastAttemptAt`) taken out | Scenarios 8 | `Expected: SyncDone Actual: null` (1234:7) |
| b5 | A stuck create releases what was made before it (`createdAt` skips `otherHash > 0`) | Scenarios 7 | `heldCount` `Expected: 1 Actual: 0` (1217:7) |
| b6 | The held half of `_namesOtherHash` taken out | Scenarios 6 | `Expected: 5 Actual: 0` (997:7, the count) |
| b7 | No backoff of its own (`_classify` ignores `retryAt`) | Scenarios 1–8 and the controller | Scenarios 1: `Expected: [1, 0, 0, 1] Actual: [50, 0, 0, 50]` (1013:7): one sync sent it in all 50 batches. The others fail at the count (997:7, 952:5). |
| b8 | The threshold at 2 (`syncFaultAfter = 2`) | Scenarios 9 | `Expected: empty Actual: [Instance of 'OutboxEntry']`, "two pushes in a row" (1249:7) |
| b9 | The threshold at 4 (`syncFaultAfter = 4`) | Scenarios 9 and 10; widget (day) | Scenarios 9: `Expected: ['a0cb…'] Actual: []` "three" (1251:7). Scenarios 10: `Expected: [['b07e…', 3]] Actual: []` (1275:7). Widget: Home's "1 item" isn't shown (`expectShown` at 51:7) |
| b10 | The fault left out of the snapshot (`attention: store.needsAttention()`) | Controller; widget (night) | Controller: `Expected: ['7fc6…'] Actual: []` (954:5, the snapshot's attention). Widget: Home's "1 item" isn't shown (51:7) |
| b11 | The fault state taken out (`syncFaults()` reads `WHERE 0 AND …`) | Scenarios 9 and 10; widget (contrast) | Scenarios 9: `Expected: ['1507…'] Actual: []` (1251:7). Scenarios 10: `Expected: [['9345…', 3]] Actual: []` (1275:7). Widget: "1 item" isn't shown (51:7) |
| b12 | The fault card taken out (falls to `_RejectionCard`) | Widget (day, 320 wide) | The heading is shown, then the fault sentence isn't shown (`expectShown` at 59:7) |
| b13 | `_namesOtherHash` reads the hash alone (`return r.hash != null && r.hash != e.valueHash;`) | Scenarios 12 | `Expected: [1, 0] Actual: [0, 1]` for `{status: deferred, …, hash: 000…}` (1115:11) |
| b14 | `_namesOtherHash` lets a missing hash through (`r.hash != null` dropped) | Scenarios 12 | `Expected: [1, 0] Actual: [0, 1]` for `{status: accepted, serverVersion: 1}` (1115:11) |
| b15 | The row's end on another answer (the `otherHashEnded` call removed), on these answers | Scenarios 12 | `Expected: [0, null] Actual: [2, DateTime…]` for `deferred` (1116:11) |

The line numbers of `sync_scenarios_test.dart` differ by commit:
- b1 to b12 are at 01806a3. At 329506e, the group's lines before case 12 sit 6 lines further down (`_OtherHash` grew), and those after it 28 lines further down. For example, 1014 is now 1020, and 1103 is now 1131.
- b13 to b15 ran on case 12 before the formatter joined its header. They are given at 329506e.

Every bite the brief names fails on an `expect` assertion in the scenario or controller tests:
- the engine's backoff put back (b1);
- the threshold at 2 (b8) and at 4 (b9);
- the fault state taken out (b11);
- the row's end on another answer (b2).

The widget test's failures go through the patient kit's `expectShown`. Its `reveal` throws `StateError: No element` when a text is nowhere on the screen after scrolling both ways. That is the kit's way of saying "not shown", and here it fails at the text the rule puts there.

## Signatures and shared files another unit could meet
- `LocalDatabase.schemaVersion == 5` and `_v5` (the outbox's `other_hash` and `retry_at`).
  - I1-local-db's field bundle takes the next step, `_v6` with `schemaVersion` 6.
  - Its migration test starts from a version 5 file. The existing version 4 test expects `LocalDatabase.schemaVersion`, so it follows.
- `OutboxEntry({…, DateTime? lastAttemptAt, int otherHash = 0, DateTime? retryAt})`.
- `LocalStore.sendable({int limit = 100, bool early = false})`.
- `LocalStore.syncFaultAfter` (3) and `LocalStore.syncFaults()`.
- `LocalStore.answeredUnderOtherHash(OutboxEntry e, {required Duration backoff})`.
- `LocalStore.otherHashEnded(OutboxEntry e)`.
- `SyncDone({…, int otherHash = 0})` and `SyncDone.otherHash`.
- `SyncEngine.syncOnce({bool force = false})` keeps its signature. When forced, it now also sends a change in its own backoff.
- `SyncSnapshot.attention` now holds sync faults after `needsAttention()`. Home's tile, the sign-out dialog ("1 item needs attention before it can sync.") and the Needs attention screen count them.
- `needs_attention_screen.dart` (I4-needs-attention edits it next):
  - the branch `else if (e.state == ChangeState.pending) _SyncFaultCard(...)` before `_RejectionCard`;
  - `_headingOf(e, encounters)`.
  - A pending entry in `snapshot.attention` is always a sync fault.
- `sync_labels.dart`: `syncFaultLabel` and `syncFaultKeptLine`. I1-phone-entities and I4-needs-attention edit this file next.
- `sync_controller.dart`: one line, in `_snapshot`. I3-phone edits this file later (a team switch), on other lines.
- The test-only `_OtherHash` transports are private to `sync_scenarios_test.dart` and `sync_controller_test.dart`.
- `fake_server.dart`'s public `receipts` map is read and written by the new widget test (to plant another change's receipt). The fake itself is unchanged.

## Server and test server
These are unchanged:
- `services/**`;
- `apps/mobile/test/sync/fake_server.dart`;
- `fake_parity_test.dart`;
- `fake_reads_test.dart`;
- `apps/mobile/test/helpers/app_harness.dart`;
- `apps/mobile/lib/design/**`;
- `apps/mobile/lib/app.dart`.

The rule is the phone's alone: how it schedules and shows a change the server answers under another hash.

## Checks
All at 329506e. Logs are in `<scratch>/p6/i0-held/`.

| Check | Exit | Result |
|---|---|---|
| `pnpm -s lint` | 0 | (no output) |
| `pnpm -s format:check` | 0 | "All matched files use Prettier code style!" |
| `pnpm -s typecheck` | 0 | (no output) |
| `node tools/phi-guard.mjs` | 0 | "PHI guard: 1226 files clean" |
| `node tools/card-check.mjs` | 0 | "Task card check: 3 cards clean" |
| `node tools/decisions-check.mjs` | 0 | "355 markers clean, 95 naming their row and 260 by rule" |
| `git diff --check a32fb61b..HEAD` | 0 | |
| `gitleaks git --redact --exit-code 1 --log-opts="a32fb61b..HEAD" .` | 0 | 4 commits scanned, no leaks |
| Under the lock: `(cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test)` | 0 | "Formatted 326 files (0 changed)"; "No issues found!"; `13:15 +3999 ~29: All tests passed!` (`phone-suite.log`) |
| Under the lock: `flock …/ci.lock env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/live-sync.sh`, unchanged | 0 | All 29 passed: `live_api_test` +12, `live_patients_test` +9, `live_domain_test` +6, `live_encounters_test` +1, `live_presets_test` +1 (`live-sync.log`) |

Targeted runs while working, all passing:
- `test/sync/sync_scenarios_test.dart` at 329506e: +62.
- `test/sync` as a whole, on the tree committed as 01806a3: +509 ~12.
- On the same tree, the feature tests (`sync_flow`, `sync_labels`, `needs_attention`, `needs_attention_fault`, `needs_attention_patients`): +106.

A first whole-suite run at 01806a3 was stopped at +1650 (no failure so far) to add 329506e first. That way the whole suite ran once, at the end.

## Departures from the design, with evidence
1. **`sync_controller.dart` changed beyond its tick.**
   - The tick needed nothing: it syncs when `sendable(limit: 1)` is non-empty, and the store now leaves out a change in its own backoff.
   - The snapshot's `attention` needed the faults for Home and the sign-out dialog to count them ("Home's counts agree with the fault").
   - Keeping the faults out of `needsAttention()` keeps Complete's hard stop from blocking on something nobody on the phone can fix.
2. **`local_db.dart` and `local_db_test.dart` changed** for the count's column (`_v5`), as 13.2 allowed. The card line omits them.
3. **The screen's three-theme test lives in a new file**, `test/features/encounters/needs_attention_fault_test.dart`, beside `needs_attention_test.dart`, as the brief allowed.
   - It needs the encounter kit's signed-in app.
   - `sync_labels_test.dart` holds the words only.
4. **The widget test makes the fault by planting another change's receipt under the create's ID** in the fake's public `receipts` map. The fake stays unchanged.
   - It uses a second visit at another place, so its value and hash differ: two creates with identical values hash the same.
5. **Home's waiting line is unchanged.**
   - It already counts the fault as waiting (`unsynced.total`).
   - Its Needs attention tile counts `snapshot.attention`.
6. **A change made before a stuck fixed create waits with it** (the existing `createdLater` rule). The design says the others go at the next tick. This case is the exception, kept on purpose and tested (scenario 7).

## Stale design lines
- `docs/design/phase-6-orders-inventory-alerts.md`:
  - Line 12 (Status, I0): "Left: **I0-held** (wave 2) and **I0-words** (wave 5)". I0-held is built.
  - Line 53 (D164): "lives in the phone's next additive schema step (`_v5`, or `_v6` if I0-held took `_v5`)". I0-held took `_v5`, so the field bundle is `_v6`.
  - Line 566 (6.4): "the next additive step (`_v5`, `schemaVersion` 5, or `_v6` if I0-held took `_v5`: 13.2)". It is now `_v6`, `schemaVersion` 6.
  - Line 818 (13.2): "I0-held (if its count needs a column, it takes `_v5`)". It did.
  - Line 875 (card I0-held): the file list is incomplete.
    - It omits `local_db.dart` (`_v5`), `local_db_test.dart` and `sync_controller.dart` (the snapshot's attention list).
    - The three themes, 200% text and 320 px are tested in `test/features/encounters/needs_attention_fault_test.dart`, not in `sync_labels_test.dart`.
  - Line 916 (card I1-local-db): "`phone-test/sync/local_db_test.dart` (a version 4 file keeps its work)". That is now a version 5 file. Version 4 to 5 is held by I0-held's test.
  - Line 292 (2.3, risk 16) and line 749 (11 #35): "so other changes go at the next tick" leaves out the `createdLater` exception (departure 6).
- `IMPLEMENTATION_PLAN.md` line 507 (risk 16): "Phase 6's first unit adds the remedy (I0-held, in the phase's second wave…)". It is now built.
- `docs/decisions-for-review.md` TM-39's default cell: "Chosen, not yet built (phase 6)". It is now built, with its marker in `local_store.dart`. I changed only the Where cell, as the brief allows.

## What I couldn't do
- **A whole Needs attention test in `needs_attention_test.dart`.** That file is phase 3's patients kit. The fault needs a visit, so the test is in the new file beside it.
- **The server side of a fault.** A server that holds another value under a change's ID can't be made through the API, so every case plants the answer:
  - `_OtherHash` in the scenario and controller tests;
  - another change's receipt in the widget test.
  - `tools/live-sync.sh` runs unchanged and has no such case.

## Open questions
1. **Other answers that repeat for good keep the engine's backoff.** Each holds every later change for up to 10 minutes, and nothing shows the person. As the brief asks, they are left as they are.
   - **`hash_mismatch`:** the API refuses with `store: false` (`apply.ts` 90–91) when its canonical JSON of a value differs from the phone's. A difference in canonical form (a number's digits, a character's normalisation) would repeat at every push.
   - **No answer:** a change that makes the server throw outside its savepoint stops the push at it every time (`push.ts` 104–113: `break`, "the phone sends this change and everything after it again"). Every later change in the batch is unanswered too. A constraint the change breaks inside its savepoint is a stored rejection, so this would take a server bug.
   - **`unknown`:** a status this app version doesn't know repeats until the app is updated.
   - **A conflict with no server value, or an accepted or held answer naming no hash:** today's API always sends both (`toResult`), so this would also take a server bug.
   - Should any of these also become a sync fault after three pushes in a row? For `hash_mismatch` especially, a canonical-form bug looks the same to the person as risk 16.
2. **Should a sync fault on a visit or a note of it block Complete (hard stop 2)?**
   - Built: no. It is kept out of `needsAttention()`, since nothing on the phone fixes it, and it would block the visit for good.
   - The sign-off then goes beside a create the server holds under another value.
3. **A change made before a stuck fixed create waits for as long as the fault lasts** (`createdLater`). Should it go once the fault shows (three pushes)? It would go out of order. The server would then answer by what it holds under the create's ID.
4. **The fold paths can supersede a stuck change, and then the fault goes.** These paths were left as they are:
   - `_foldField` (`local_store.dart` 2250) runs when the person resolves a conflict on the same field (2239) or fixes a refused set on it (2287, 2520).
   - The two folds in `fixRejected` for a refused create (2346, 2414) cover the record's waiting edits.
   - Each turns every pending, refused or conflicting entry before it on that field or record into `superseded`, and a stuck change is pending.
   - What happens then:
     - The stuck change leaves `syncFaults()`, which reads only pending rows, so Needs attention stops showing it.
     - Once the covering change is confirmed, `_deleteSettled` deletes it.
     - The field ends at the person's latest choice, which is what the fold means for any pending change.
   - A later plain edit of the field is not folded: it is appended under its own ID, and scenario 4 holds that.
   - Should a fold leave a stuck change pending, so that its fault stays until its own receipt confirms it? No case of this unit reaches these paths with a stuck change.
5. **Identical values hash the same.** A reused change ID whose value equals the one the server holds is confirmed by that receipt, which is correct by D147. The widget test had to use a different place for that reason.
