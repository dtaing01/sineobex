# Verify S: w2fix-s (wave 2's sync fixes), at 9aaecd932364fc4b11f18d651d2bcbd73603f19c

Worktree: /home/user/sineobex/.claude/worktrees/p6-w2-ver-s (detached at 9aaecd9; clean at start; only
review A's probes added, untracked, never committed).
Probes that show a finding: <scratch>/p6/verify-w2/probes-s/ (empty: no finding).
Probe outputs: <scratch>/p6/verify-w2/work-s/
(probe-a-handover.out, probe-a-reuse.out, probe_a_test.out).

Status: done.

## Findings

None. Every card S1 to S8 meets its brief on the paths I traced, review A's probes no longer show
their defects, and I found no new defect on a touched path. What I suspect but could not show is
under Questions.

## Review A's probes against 9aaecd9

- `services/api/test/probe-a-handover.test.ts`: 2 of 2 pass (was 2 failing).
  - Case 1 (held item under another value) passes through S2: the answer names the stored hash.
  - Case 2 (audit entry) passes through S1, not S3: its planted receipt is another entry's (another
    record ID), so `recordAudit` refuses it on `sameChange`. S3's stored-hash path (same record,
    another value) is held by the unit's own API twin and by `sync_scenarios_test.dart:1521`, which
    plants the same entry with another value.
- `services/api/test/probe-a-reuse.test.ts`: 1 of 1 passes (S1).
- `apps/mobile/test/sync/probe_a_test.dart`:
  - Case 1 passes.
  - Case 2 fails at its own setup, for the opposite reason: it plants another entry's receipt under
    the ID, which the test server now refuses as `change_id_reused` (S1), so no sync fault forms and
    its `expect(..., [stuck.changeId], reason: 'a sync fault')` (line 86) fails.
  - A variant without that precondition (added to the same untracked file, case "verify-s: another
    entry's receipt under the ID is refused, kept, and not handed over") passes: the change is a
    rejection with `change_id_reused`, no sync fault, the hand-over does not count it, the phone keeps
    it, and the chain keeps only its own entry.

## Questions

1. **S4, dependants of a create the server refuses for its hash.** A stuck change holds nothing back
   (`local_store.dart` `_classify`, 1838-1883), so a later change on a `hashRefused` create's record
   goes during the create's own backoff and meets the server's missing-record refusal. Its card then
   says "It stays on this phone until it is fixed" / "Open the record to fix it", though nothing on the
   phone fixes it. This is the same outcome as before S4 (both went in one batch, create first, and
   the dependant met the same refusal), so S4 doesn't make it worse, and the `_classify` comment says
   so. Review A's Question 2 (not in this round) covers only an `otherHash` create's dependants, which
   apply against the server's copy. Should its note name this kind too, or should a `hashRefused`
   create hold its dependants as a rejected create does?
2. **The lens lists "a dropped connection part-way" among the hand-overs that must give the locked
   words.** On that path the phone keeps the change and does not wipe, but the words are "Saved
   records are being sent to a Program Admin", which `_askAccess` sets at its start
   (`sync_controller.dart:674`) and keeps when the upload throws (679-683). I read that as the truth: the next
   answered upload hands the change over and wipes without an administrator, so "stays locked until an
   administrator erases it" would be false. One side effect: after a permanent refusal has shown the
   locked words, a later tick whose upload drops turns them back into "being sent" until the next
   answered upload. Same as for an unreadable change before this round. Confirm the intent.
3. **The locked words count changes as "records"** (`sync_controller.dart:691-696`): two faults on one
   visit read "2 records couldn't be sent to a Program Admin". The brief asked for the existing words,
   which already counted unreadable changes this way. For the plain-language pass?
4. **Wait with only faults left never ends.** Each press sends the faults early again. The words now
   say they won't sync until fixed on the server, so the person can choose Sign out anyway. This is
   the unit's own open question.
5. **The admin's accept of a fault handed over as a new held item.** In the kept case (an `otherHash`
   fault whose server copy is an accepted receipt), the hand-over adds a held item with the phone's
   value and the phone counts it, as the brief wants. An admin's accept of that item then answers
   `already_applied`, "This change already reached the chart." (`review.ts:621-623`, `findReceipt`
   without `sameChange` or a hash check), though the chart holds another value under the ID. The
   value is kept in the queue but can't be applied. This is pre-existing and needs plan risk 16's
   premise (a defect elsewhere). Should review.ts say what is true here?
6. **The API's `hash_mismatch` message** (`apply.ts:50`, "The value arrived damaged. The app will send
   it again.") is no longer shown by this phone, which words a `hashRefused` fault with
   `syncFaultLabel`. Under S4's reading (one value read differently, for good) the message isn't true,
   but nothing shows it. Align it, or leave it?

## Checked and sound

- S1, API: push.ts answers from a receipt only when it is the sender's and `sameChange` holds (151-157), and from a held item only on `sameChange` (167-171); otherwise `reused`.
- S1, `sameChange` (`apply.ts:190-194`) compares entity, record ID (incoming lowercased; the uuid columns store lowercase), op, and field null-safe; the API test holds an uppercase retry (`sync.test.ts:387`).
- S1, hand-over: `heldFor` (`devices.ts:319-324`) takes this phone's held item in its team only on `sameChange`; `recordAudit` (344-352) answers `recorded` only for this phone's accepted receipt on `sameChange`; otherwise refused.
- S1, honest retries: only `storeReceipt` (`apply.ts:507`) and `quarantine()` (812) write the four, from the parsed change. The upsert and review.ts's update touch status only; merges and migrations only read them. A merge redirect is kept in `details`, not `record_id`. An admin's accept rebuilds the change from the item's own four.
- S1, phone: the outbox is written by one plain INSERT (`local_store.dart:677`), and no UPDATE touches entity, record_id, op, field, value, hash or change_id, so a retry sends the four it first sent, for every op and entity, audit entries and held creates included.
- S1, test server: `_sameChange` (`fake_server.dart:4919`) mirrors the API at the receipt answer (878-881), the held answer (885), the audit hand-over (4516-4520) and the held hand-over (4547). Its `_reused` words equal the API's.
- S1, words: the API, test server and `problemLabel('change_id_reused')` say the same; the card adds "It stays on this phone, with what depends on it."; its buttons only move the person (Open the note, Open the chart) or make a new change (Make a new card for an ID card, Leave it for a correction); none sends the same ID again.
- S2: `uploadQuarantine` answers the held item's stored `value_hash` when it adds nothing (`devices.ts:290-303`); the test server answers the hash of the value it holds (4560); the phone counts only kept answers naming its own hash (`sync_engine.dart:717`).
- S3: `recordAudit` answers `existing.valueHash`; the test server answers `existing.hash` (4520).
- S2/S3, controller: `_covers` (`sync_controller.dart:407-408`) needs every hand-over ID held and nothing unreadable. Otherwise `_askAccess` keeps the team and gives the locked words, counting unreadable changes plus hand-over IDs not held (686-698): another hash, a refusal (precheck, someone else's or another change's held ID), unreadable, no answer. `_sweepDropped` wipes only when covered.
- S2, scenario 11 rewritten (`sync_scenarios_test.dart:1488-1519`) plants the same four with another value; the kept case (1475-1486) hands a fault over when the server can hold the phone's value; the controller case (`sync_controller_test.dart:774`) checks no wipe and the locked words.
- S4, engine: `_stuckOn` (`sync_engine.dart:574-581`) takes `hash_mismatch` first as `hashRefused`; `answeredStuck` keeps the count and kind in the row, with its own backoff `_backoff(stuck + 1)`.
- S4, engine backoff: stuck answers don't raise it (`_succeed` when nothing is unanswered); no answer, `unknown`, accepted with no hash and a conflict without the server's value stay unanswered and raise it; every other answer calls `stuckEnded` first.
- S4, what replaces `_namesOtherHash`'s clause has tests that hold it (by reading; the coordinator re-runs the bites): `sync_scenarios_test.dart:1431-1447` sends a refusal that also says held under another hash and expects `hashRefused`, so dropping or reordering the branch fails it, and the three-refusals case (1389-1429) expects a fault, not a rejection.
- S4, the live API's damaged-hash case (`live_api_test.dart:467-481`) still holds: the change stays unconfirmed, not rejected, and out of `needsAttention`.
- S4, `_v5` changed in place: `stuck` (NOT NULL DEFAULT 0), `stuck_on` (CHECK in the two names, NULL), `retry_at`. A v4 file upgrades with its rows kept and reads 0, null, null (`local_db_test.dart:234-253`), and an unknown kind is refused (277). No database file is committed that the change could break.
- S4, rename fallout: what's left of the old names is the enum value `StuckAnswer.otherHash`, a test transport's set (`sync_controller_test.dart:48`) and a negative column check (`local_db_test.dart:262`), all meant.
- S4, hand-over: a `hashRefused` change is refused by the hand-over's precheck, kept, and counted in the locked words.
- S5: only Home's Sync now (`home_screen.dart:62`) and the sign-out Wait (`sign_out_dialog.dart:84`) pass `early`. Saves (visit, summary and note screens), the store's open (controller 517), resolved conflicts (608 and the Needs attention choices), fixes and the timer (580, force: false) don't.
- S5, Needs attention has no Sync now (its line 130 is a problem conflict's choice).
- S5, batches: `_pushAll` passes `early` to batch 0 only (245), and the report push passes `early: false` (263); the controller test counts each push's changes.
- S6: the fold case reaches `state = 'pending'` through a conflict the person resolves on the stuck change's field (a path a person takes). The stuck row is superseded, leaves `syncFaults()` and the snapshot, the field ends at the choice, and the row goes with the choice's receipt.
- S7: the four cards with a heading (conflict 359-363, problem 448, rejection 634, fault 788) give it `Semantics(container: true, header: true)`; the brief's fifth line (~325) is the conflict card's value box, which has no heading.
- S7, tests: `tester.getSemantics` checks per card (`needs_attention_test.dart:102, 300`; `needs_attention_patients_test.dart:56, 231`; `needs_attention_fault_test.dart:187`) find a separate node whose label is the heading alone, and the sentence's node not a header.
- S8, fault card: Open the chart only with a `patientId`, on the rejection card's route (`/patients/<id>`). The made line reads `correctedTime ?? deviceTime` through `shortDate` and `timeOfDay`, local, in the app's format. The heading comes from `_headingOf`, with no patient name or value.
- S8, sign-out dialog: with a fault, the body drops "finish syncing the next time you sign in here" and adds "N change(s) won't sync until it's/they're fixed on the server. Tell a Program Admin." The "rest" sentence appears only when other work remains, and the attention line leaves faults out. Without a fault, the words are unchanged.
- Rules that never bend: every path that confirms or counts a change compares the answer with the change's own hash. A `reused` refusal is kept with its dependants held and the queue going on. Log out anyway keeps stuck rows (`unsyncedIn` counts every row but superseded). Only a wipe order or a covered hand-over erases.
