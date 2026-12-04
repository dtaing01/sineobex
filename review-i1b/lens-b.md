## Your lens: the phone and its test server (review B)

Another reviewer reads the API's side. You read the phone's:
- the entities' registry and schemas (`apps/mobile/lib/sync/entities.dart`);
- the store (`local_store.dart`) and its next schema step (`local_db.dart`, `_v6`);
- the labels;
- above all, the test server's mirror (`apps/mobile/test/sync/fake_server.dart`, `fake_parity_test.dart`). Most phone tests trust it, so a rule it mirrors wrongly passes every one of them.

1. **The test server against the real API, by differential.** Phase 5's mirror review did this; its probes are in `{{S}}/p5/p5a-review-mirror-out/probes/` (`zz-review-diff.test.ts` builds the world and traces the API, `diff_replay_test.dart` replays it on the fake, `compare.py` compares), and its report is `{{S}}/p5/reports/p5a-review-mirror.md`. Do the same for this unit's entities.
   - Build one world through the real API on a scratch database: two teams, the presets and custom roles, items with each mark, bags, notes with mappings and bundles, allergies.
   - Push hundreds of generated changes:
     - orders with each refusal and each fix;
     - each flag, the allergy re-check among them;
     - holds by a lowered role;
     - voids by the author and by others;
     - replays;
     - alerts and their ends, sensitive or not.
   - Values must include astral characters, U+0085, ids in capitals, an empty `labResult`, override IDs in upper case and twice, and a `bundleId` without its version.
   - Replay the same pushes on the fake and compare every answer, notice, record read by each reader, and balance. Explain each difference, or call it a finding. The fake's header says what it does not mirror (6.3); check that list against the design.
2. **The phone's store.** Probe it on the fake:
   - orders and alerts made offline;
   - an order held behind a held or refused note, and a void behind a refused create;
   - `statusAfter` for `voided` and `ended`;
   - an order filed under its encounter, and an alert under its patient;
   - a freeze, where the hand-over takes exactly the waiting changes;
   - a team switch on one phone, where each change waits in its own team's file;
   - a sign-out that keeps work (Log out anyway never deletes unsynced work);
   - `clearServerData` taking `inventory_bundle` and nothing made here.

   Data leaves the phone only after a hash-confirmed receipt. The `orderFlags` receipt hook keeps a receipt's flags until the record from the server brings them (D143).
3. **The schema step.** Open a real version 5 file with work in it (`stuck`, `stuck_on`, `retry_at` set) and a version 4 file: both open with their work kept. `inventory_bundle` holds no patient ID or name, and nothing new is written to `kv` or `team_index` (D40).
4. **Against the real API.** The one exception to "never `tools/live-sync.sh`" is a copy of it that runs only your probe, under the lock, as phase 5's `zz-live-probe.sh` does. From a phone, place an order and its void and an alert and its end, then read them back through the real API.
5. **Names and bites.**
   - Each case of `fake_parity_test.dart` for this unit has an API case of the same name.
   - Take each mirrored rule out of the fake in your worktree: its parity test fails on an assertion.
   - A mirrored rule no test bites, or a rule a phone can see that the fake doesn't mirror, is a finding.
