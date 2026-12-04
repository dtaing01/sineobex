## Your unit: I0-held, a change whose answers keep naming another hash (card I0-held, level X; plan risk 16; row TM-39; D147)

Read your card's row in the design's 13.4 ("I0-held"), 2.3's row for risk 16, 11's row 35 (TM-39), the plan's risk 16, and phase 5's design (`docs/design/phase-5-admin-configuration.md`) 12.1's risk 18 and its findings VS4 and VR3. Your card is level X: the phone's `lib/sync/` decides whether clinical records are lost, and the coordinator gives it a second review.

### The problem

A change whose answer names a hash the phone never sent is never confirmed (D147): `SyncEngine.syncOnce` (`apps/mobile/lib/sync/sync_engine.dart`) counts an accepted or held answer whose `hash` isn't the change's `valueHash` as unanswered, and the change waits for its stored receipt, which confirms it at a later push. That is right for a lost answer. But a server that holds another value under the change's ID gives that answer at every push, for good: a server fault. Then:
- the change, the oldest waiting, leads every batch, and every batch ends with something unanswered, so `_fail` raises the engine's one backoff (5 s doubling to 10 minutes) and it never resets;
- every later change waits out that backoff where it would have gone at the controller's next 20-second tick (phase 5's second verification measured a new change waiting 180 s);
- nothing says why: Needs attention is empty, and Home says one change is waiting.

The tests' transport `_OtherHash` (`apps/mobile/test/sync/sync_scenarios_test.dart`) names another hash in one push's answers; its two cases show a change waiting for its stored receipt. Yours keep naming it.

### What to build (2.3, 13.4)

- **The backoff kept to that change.** An answer naming another hash backs off that change alone, on the same schedule (5 s doubling to 10 minutes, with its jitter), and no longer the engine's backoff for every change. The batch's other changes, and every change that doesn't wait on it, go at the controller's next tick. Decide from `LocalStore._classify` (`apps/mobile/lib/sync/local_store.dart`) which changes must wait with it (a later change to its record's field; a change to a record whose create it is, if the server's order needs it) and test each. Every other unanswered case (no answer, `unknown`, a conflict with no server value, a `hash_mismatch` refusal) keeps today's engine backoff. If you find that one of them, `hash_mismatch` say, repeats for good as another hash does, put it in the report as an open question; don't widen the unit to it.
- **Counted, and past the threshold, a sync fault.** Count, for each change, its pushes in a row whose answer named another hash. Any other answer for it ends the row. After three (`PLAN-OPEN (TM-39):` at the constant, naming row TM-39), the change shows in Needs attention as a sync fault: a sentence saying what happened and the next step, in plain words, as the refusals' words are (`apps/mobile/lib/features/sync/sync_labels.dart`, `needs_attention_screen.dart`). The person can't fix it, so the next step is whom to tell; check the words beside `definition_error`'s.
- **Still unconfirmed and never let go of.** The change stays in the outbox, keeps going at its own backoff, and is confirmed by its stored receipt if the server ever names the hash the phone sent; the fault then goes. It is handed over at a removal and kept by Log out anyway, as every unconfirmed change is. Nothing in this unit deletes a change.
- **Where the count lives.** Decide whether it lives in the outbox row (it then survives the app's restart and a new engine after a lock) or in the engine, and say why. A column takes the phone's next schema step, `_v5` in `apps/mobile/lib/sync/local_db.dart` (13.2; D164 then moves the field bundle to `_v6`), with `local_db_test.dart`'s migration case for it.
- **What the person sees.** Home's waiting count and the Needs attention count agree with the fault; the devices page still sees the change as waiting (the push's report of what the phone holds, `_pushAll`'s last push).
- **The server and its test server are unchanged**: this is the phone's handling of an answer. Say so in the report. `tools/live-sync.sh` must pass unchanged.

### Tests (write them first)

- `sync_scenarios_test.dart`, on a transport that keeps naming another hash (from `_OtherHash`, for N pushes or until told to stop): the threshold (after two pushes no fault, after three a fault); a later change goes at the next tick while the stuck one waits out its own backoff, measured on the phone's clock; the stuck change kept, unconfirmed, and confirmed by its stored receipt once the server names the right hash, the fault gone; a change that must wait with it waits; the existing other-hash cases still pass.
- `sync_controller_test.dart`: the controller's tick sends the others while the stuck change backs off.
- `apps/mobile/test/features/sync_labels_test.dart` and Needs attention's test (`apps/mobile/test/features/encounters/needs_attention_test.dart`, or a new one beside it): the fault's sentence and next step, in Day, Night run and High contrast, at 200% text and at 320 px, offline.
- Bite each rule: the per-change backoff (put the engine backoff back: the later change waits), the threshold (2 and 4), the fault's state (take it out: Needs attention empty), the row's end on another answer.

### Files

Yours:
- `apps/mobile/lib/sync/sync_engine.dart`, `local_store.dart`, `local_db.dart` (a `_v5` step if you need a column), `sync_controller.dart` (only if its tick needs it);
- `apps/mobile/lib/features/sync/sync_labels.dart`, `needs_attention_screen.dart`, and Home's waiting line if it must change (say which file);
- `apps/mobile/test/sync/**` except `fake_server.dart`, `fake_parity_test.dart` and `fake_reads_test.dart` (no change expected there; if you find one is needed, stop and say why);
- `apps/mobile/test/features/sync_labels_test.dart`, `apps/mobile/test/features/encounters/needs_attention_test.dart` (or a new test file beside it);
- `docs/decisions-for-review.md`: row TM-39's Where cell only, to name the file that now holds its marker.

Not yours (the other unit, IF-ring, owns them; never edit):
- `apps/mobile/lib/design/**`, `apps/mobile/test/design/**`, `apps/mobile/lib/app.dart`.

Also not yours: `services/**`, `apps/portal/**`, `packages/**`, `db/**`, `.github/**`, `tools/**`, `apps/mobile/test/helpers/app_harness.dart` (a shared helper: if you need a change there, say what and why in the report, and work around it in your own test file), and every other document.

### Whole suites at the end, under the lock

- `(cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test)`
- `flock {{LOCK}} env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/live-sync.sh`
