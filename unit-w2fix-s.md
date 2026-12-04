## Your unit: w2fix-s (level X): wave 2's sync findings

This is a fix round, not a design unit. Wave 2 (I0-held, the phone's per-change backoff and sync faults, plan risk 16; and IF-ring, the focus ring, plan risk 15) is merged on the landing branch and has not reached the PR yet. Two independent reviews read it. You fix the sync findings. Another agent, w2fix-r, fixes the focus ring findings at the same time.

Of the design, read only the ranges named here, not 13.1 to 13.3.

### Read first

- Review A's report, in full: {{S}}/p6/review-w2/review-a.md. Its probes are in {{S}}/p6/review-w2/probes-a/: `probe-a-handover.test.ts`, `probe-a-reuse.test.ts` (API, `services/api/test/`), `probe_a_test.dart` (phone, `apps/mobile/test/sync/`), and their `.out` files.
- Review B, its SB-6, its "I0-held's open questions that touch what the person sees" and its Questions 5 to 9: {{S}}/p6/review-w2/review-b.md lines 156-180 and 207-281. Its probe for SB-6 is `review_b_fault_probe_test.dart` in {{S}}/p6/review-w2/probes-b/ (it goes in `apps/mobile/test/features/encounters/`).
- I0-held's report: {{S}}/p6/reports/i0-held.md.
- The design (docs/design/phase-6-orders-inventory-alerts.md): 2.3's risk 16 (search `| 16 |`), 11's row 35 (TM-39), and 13.4's `| I0-held |`. The plan (IMPLEMENTATION_PLAN.md): risk 16 (search `| 16 |`) and D147 in the D-table.

Treat the reviews' claims as claims to check. Reproduce each finding with its probe before you fix it, and turn the probe into a regression test.

### Your files

- You own:
  - `services/api/src/sync/**` and the API's sync, device and hand-over tests under `services/api/test/`;
  - `apps/mobile/test/sync/fake_server.dart`;
  - `apps/mobile/lib/sync/**`;
  - `apps/mobile/lib/features/sync/**` (the Needs attention screen, its labels, the sign-out dialog);
  - `apps/mobile/test/sync/**`;
  - `apps/mobile/test/features/sync_labels_test.dart`;
  - `apps/mobile/test/features/encounters/needs_attention_fault_test.dart` and `needs_attention_test.dart`;
  - `apps/mobile/test/features/patients/needs_attention_patients_test.dart`;
  - the sign-out dialog's tests (`apps/mobile/test/security/dialog_gates_test.dart` and any others that read its words).
- Never touch these; w2fix-r owns them:
  - `apps/mobile/lib/design/**`;
  - `apps/mobile/lib/app.dart`;
  - `apps/mobile/lib/features/patients/**`;
  - `apps/mobile/lib/features/encounters/encounter_screen.dart`;
  - `apps/mobile/test/design/**`.

  If a fix needs one of them, stop that card and say so in your report.

### The cards, in this order

**S1 (SA-3): a stored receipt or held item answers a change only when it is that change.**
- The fault: push.ts (~149-153 and the held path ~163-174) answers from `findReceipt` and the held item by change ID and owner alone. The hash covers only the value, so a change to another record or field with an equal value under a used ID is answered "accepted" with the phone's own hash. The phone confirms it and deletes it, though the server never applied it.
- The fix: answer from a receipt or a held item only when its entity, record ID, op and field all equal the incoming change's (field compared null-safe; `sineobex.sync_changes` and `quarantine_items` both store all four). Otherwise answer the existing `reused(change.changeId)` refusal.
- The hand-over (devices.ts) needs the same match:
  - `heldFor` takes this phone's held item only when the four match; otherwise it gives the existing refusal;
  - `recordAudit` answers `recorded` only for this phone's accepted receipt whose four match; otherwise it answers `refused`.
- Mirror all of it in the fake (receipt answer ~874-884, hand-over ~4500-4532).
- The words: the server's message for `change_id_reused` says "The app will make a new one." The phone doesn't. It keeps a refused change as a refusal in Needs attention, with its dependants held.
  - Keep that behaviour: no automatic new ID. The premise needs a defect elsewhere, and giving a change and its dependants a new ID at level X costs more risk than it saves.
  - Make the words true on both sides: a `problemLabel` entry in sync_labels.dart for `change_id_reused`, saying what happened and what to do (tell a Program Admin), and the API's message to match.
  - Check what the card shows today for this refusal (its heading, sentence and buttons), and that no button promises a fix that can't work.
- Tests:
  - the API twin of `probe-a-reuse.test.ts`;
  - hand-over cases for a held item and an audit receipt of another record;
  - a phone scenario that plants another record's receipt with an equal value: the change is not confirmed and stays as a refusal with its words.
- Bites: one for each compared column at least on the API (entity, record, op, field), and one on the fake.

**S2 (SA-1, blocker): the hand-over names the hash the server holds.**
- The fault: `uploadQuarantine` (devices.ts ~286-292) answers `{status: 'quarantined', hash: check.hash}` when `quarantine()` adds nothing because this phone's item is already held under the ID. `check.hash` is the hash of what the phone sent now. The phone counts the change handed over, `_covers` passes, and the removal's wipe deletes the only copy.
- The fix:
  - Answer with the held item's stored `value_hash`. `heldFor` returns it, after S1's match.
  - The fake mirrors this: it answers the hash of the value it holds.
  - On the phone, the existing `r.hash == e.valueHash` check (sync_engine.dart ~704-709) then keeps the change.
  - `_askAccess` (sync_controller.dart ~677-692) counts only `unreadableCount()`, so the person would read "being sent" for ever. Make it give the existing "couldn't be sent … stays locked on this phone until an administrator erases it" words for every change the hand-over didn't take: another hash, a refusal, unreadable. Then the person reads the truth, and the team stays locked as it does for an unreadable change.
- Tests:
  - the API twin of the probe's case 1;
  - scenario case 11 ("a sync fault is handed over at a removal", `sync_scenarios_test.dart` ~1320) rewritten so the test server holds another value under the ID, as `probe_a_test.dart` case 1 plants it. Check that the change is not counted, the controller does not wipe, and the words are the locked ones;
  - a kept case where the server holds the phone's own value, so a fault is still handed over when it can be.
- Bites: on the API and the fake.

**S3 (SA-2, blocker): an activity log entry is recorded under the hash the server holds.**
- The fault: `recordAudit` (devices.ts ~325-330) answers `recorded` with the phone's hash for this phone's accepted receipt, whatever value hash the receipt holds.
- The fix: answer with `existing.valueHash`. The fake answers the hash of the entry it holds under the ID. The same locked words as S2 apply.
- Tests: API and phone twins of the probes' case 2.
- Bites: on the API and the fake.

**S4 (Review A Q1, Review B's question 1): a value the server keeps reading as damaged is a per-change fault too.**
- The fault:
  - A `hash_mismatch` answer is "unanswered" today. That raises the engine's one backoff, which holds every later change for up to 10 minutes a push, with nothing on screen.
  - With TLS, damage in transit is not the realistic cause. The realistic cause is one value that Dart's and TypeScript's canonical JSON write differently, and that repeats at every push, for good. It is the harm plan risk 16 removed for another hash.
- The fix: treat it as another hash is treated:
  - its own backoff on the same schedule;
  - counted in the outbox row;
  - a sync fault in Needs attention after `LocalStore.syncFaultAfter` pushes in a row;
  - its own words: plain, saying the server can't read this change the way this phone wrote it, to tell a Program Admin, and that it stays on this phone and keeps trying.
- `_v5` has not reached the PR, so change it in place rather than adding a `_v6`:
  - the row needs which kind of answer it last got (a new column);
  - the names should say what they count. `other_hash` would now count both kinds, so rename the column, the `OutboxEntry` field, the store's methods and `SyncDone`'s count to say the change is stuck, or similar.
- Keep `_namesOtherHash`'s D147 logic for accepted and held answers as it is.
- Keep `unknown`, no answer, an accepted answer with no hash, and a conflict without the server's value on the engine's backoff. They come from a server and phone out of step, not from one change. Say so in the report.
- Tests:
  - scenario cases in the group "a change whose answers keep naming another hash" (rename the group if its name stops being true): three damaged answers make a fault with its words; the other changes go at the next tick; a good answer ends it;
  - the local DB test for the changed `_v5`: a v4 file upgrades and the new column reads its default;
  - the fault card's words for each kind.
- The `r.reason != RejectReason.hashMismatch` clause in `_namesOtherHash` has no test that bites today: the coordinator took it out and every test passed. Whatever replaces it, its test must bite.

**S5 (Review A Question 1): only a person's own "try now" sends a stuck change early.**
- The fault: `syncNow()` defaults to `force: true`, and `syncOnce` passes `early: force`. So every save, opening the store, resolving a conflict and the sign-out dialog's Wait all send a stuck change before its own backoff ends. Three saves in a minute make a fault, and a large value goes again at every save on a weak signal.
- The fix: only the Sync now buttons (Home and Needs attention) and the sign-out dialog's Wait send early. Every other forced run respects a change's own backoff.
- Tests: a save during a stuck change's backoff sends the new change and not the stuck one; Sync now sends both; Wait sends both.
- Bite it.

**S6 (SA-4): a sync fault is a pending row.**
- The fault: no test holds the `state = 'pending'` filter in `syncFaults()`.
- The fix: a scenario with a fault on a field set, then a fold on that field (a later set refused and fixed, or a conflict resolved, whichever path the store folds through). Check that:
  - the fault leaves `syncFaults()` and the controller snapshot's attention;
  - the field ends at the person's choice;
  - the stuck row goes once the fold's receipt confirms it.
- It must bite: take `state = 'pending'` out of `syncFaults()` and see the test fail.

**S7 (SB-6): a card's heading is a header node of its own.**
- The fault: `_SyncFaultCard` (needs_attention_screen.dart ~758-768) and four older cards (~325, ~345, ~428, ~613) wrap the card in `Semantics(container: true)` and the heading in `Semantics(header: true)` without `container: true`. So the whole card merges into one header node, and a screen reader reads every sentence as the heading.
- The fix: give the heading its own node (`Semantics(container: true, header: true, …)`, or `explicitChildNodes: true` on the card) in all five cards.
- Tests, in `needs_attention_fault_test.dart` and for the rejection card in `needs_attention_test.dart`: the heading's node differs from the sentence's node, and only the heading's node is a header. Replace the existing `isSemantics(isHeader: true)` check that passes only because of the merge.
- Bite it.

**S8 (Review B Question 5, Review A Question 4): words that tell the person what is true.**
- The fault card gives nothing to tell a Program Admin.
  - Add "Open the chart" when the change has a patient, as the rejection card does (it moves the person; it doesn't fix anything).
  - Say when the change was made, in the app's existing date and time format.
  - Show nothing about the patient beyond what the rejection card shows today.
- The sign-out dialog:
  - It says the unsynced work will "finish syncing the next time you sign in here" (sign_out_dialog.dart ~100-102), and it counts a fault as an item that "needs attention before it can sync" (~113).
  - With a fault, say in plain words that it won't sync until a Program Admin fixes the server's copy. Without one, the words stay as they are.
- Tests for both.

### Not in this round

The coordinator documents these; don't build them:
- an addendum to a note whose create is a fault (Review A Question 2);
- a clock set back inside a backoff (Question 3);
- a server throw outside its savepoint (Review A's Q1, first bullet);
- faults kept out of Complete (keep as built);
- Home's offline waiting line, the held line's wording and the visit's words during a fault (Review B Questions 6 to 8).

### Checks and suites

- All the common checks.
- The API's whole suite: `flock {{LOCK}} pnpm -s --filter @sineobex/api test`.
- The phone's whole suite: `flock {{LOCK}} sh -c 'cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test'`.
- The phone against the real API: `flock {{LOCK}} env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/live-sync.sh`.
- No contract change is expected: the answers keep their shapes. If one changes, run `pnpm contract:generate` and commit what it writes.
