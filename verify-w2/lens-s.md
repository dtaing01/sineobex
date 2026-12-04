## Your lens: S, the sync fixes (w2fix-s)

Your worktree: {{WT}}.

Read w2fix-s's brief and report first, then review A in full and review B's SB-6 and Question 5 (review-b.md lines 156-180 and 207-281). The phone's `lib/sync/` decides whether clinical records are lost, and the server's `services/api/src/sync/` decides what the phone may let go of: a wrong answer there makes a phone delete a change the server never stored. Check each card against its brief.

1. **S1: a receipt or held item answers only its own change.**
   - push.ts's receipt answer and its held path, and devices.ts's `heldFor` and `recordAudit`: entity, record, op and field must all match, field compared null-safe.
   - The regression to look for first: **an honest retry**, the same change sent again after its answer was lost, must still be answered from its receipt or held item, for every op (create, set, append) and every entity, the activity log's entries and a held create among them. A retry refused as reused would stick a change for good. Check how each side writes entity, record ID, op and field (case, a UUID's spelling, `null` against an empty string, an append's field) and that the comparison reads them the same way.
   - The test server: the same four, at its receipt answer and its hand-over. `fake_parity_test.dart` or another case should hold one of them.
   - The words for `change_id_reused`, on the card and in the API's message: no button or sentence may promise what can't happen.
2. **S2 and S3: the hand-over names the hash the server holds.**
   - Run review A's probes `probe-a-handover.test.ts` (API) and `probe_a_test.dart` (phone) against `{{HEAD}}`. Their failing cases should now pass, or fail for the opposite reason: say which.
   - `_askAccess` and `_covers` (sync_controller.dart): for every way the hand-over can leave a change behind (another hash, a refusal, an unreadable change, no answer at all, a dropped connection part-way), the phone must keep the change, not wipe the team, and give the locked words.
   - Scenario case 11 (rewritten) and the kept case where the server holds the phone's own value.
3. **S4: `hash_mismatch` is a per-change fault.**
   - `_v5` was changed in place, before it reached the PR. Check a version 4 file still upgrades with every row kept, and that the new column's default reads right on old rows.
   - The count, its own backoff, the fault after three pushes, its words, and that any other answer ends it.
   - The engine's backoff must not rise for it, and must still rise for no answer, `unknown`, an accepted answer with no hash and a conflict without the server's value.
   - `_namesOtherHash`: the clause that kept `hash_mismatch` out has a test that bites.
   - Rename fallout: search the whole phone app and its tests for the old names (`otherHash`, `other_hash`, `answeredUnderOtherHash`, `otherHashEnded`) and check what's left is meant.
4. **S5: only the person's own "try now" sends a stuck change early.**
   - Find every caller of `syncNow`, `syncOnce`, `syncAll` and the controller's sync methods. Only Home's Sync now (the brief also named one on Needs attention; the unit found none there, so check that) and the sign-out dialog's Wait may send a change before its own backoff ends.
   - Unlock, Save & Close, Complete, a fix, resolving a conflict, opening the store and the timer must not.
   - Even an early send goes in the run's first batch only, never in a later batch or the report push.
5. **S6: the pending filter.** The new fold case: does it reach `syncFaults()`'s `state = 'pending'` through a path a person can take?
6. **S7: header nodes.** In all five cards, the heading is a header node of its own and the sentences aren't part of it. Check with the semantics tree (`tester.getSemantics`), not only with `find.bySemanticsLabel`.
7. **S8: the fault card and the sign-out dialog.**
   - "Open the chart" goes where the rejection card's does, and only when the change has a patient.
   - The time the change was made: in the app's existing format, read from the change's own time (not the wall clock), and nothing about the patient beyond what the rejection card shows.
   - The sign-out dialog's words with a fault and without one; a dialog that keeps the old words when a fault is present is a finding.
8. **The rules that never bend, on every path these commits touched:**
   - data leaves a phone only after a hash-confirmed receipt;
   - a rejected change is never dropped, and its dependants are held;
   - a rejection never stops the queue;
   - Log out anyway never deletes unsynced data.

Not yours: the focus ring and w2fix-r's files (the other verifier has them).
