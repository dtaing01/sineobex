# Review A of wave 2: I0-held (lens SA: can I0-held lose a change, confirm one wrongly, or send one where the server needs order?)

Worktree: /home/user/sineobex/.claude/worktrees/p6-w2-rev-a, detached at 477e289. Clean at the start; at the end only my three untracked probe files (`apps/mobile/test/sync/probe_a_test.dart`, `services/api/test/probe-a-handover.test.ts`, `services/api/test/probe-a-reuse.test.ts`), each copied to probes-a. Nothing committed or pushed.

Probes: <scratch>/p6/review-w2/probes-a/
- `probe-a-handover.test.ts` + `probe-a-handover.out` (API, SA-1 and SA-2: 2 failed)
- `probe_a_test.dart` + `probe_a_handover_phone.out` (phone, SA-1 and SA-2: 2 failed)
- `probe-a-reuse.test.ts` + `probe-a-reuse.out` (API, SA-3: 1 failed)
- Hand bites: script `…/review-w2/work-a/bite.py`, logs `…/review-w2/work-a/bites/H*.log`

Summary: three findings on the paths that let go of a change (two blockers at a removal's hand-over, one major on the receipt check), one minor test gap, and I0-held's own engine, store and controller changes otherwise sound under the lens. The blockers and SA-3 are not in I0-held's diff: they are server answers (and their mirror in the test server) that defeat the phone's hash check under plan risk 16's premise, the premise I0-held exists to survive; I0-held's case 11 and its fault words claim the opposite of what happens.

## Findings

### SA-1 (blocker): a held sync fault is "handed over" at a removal on the hash the phone sent, and the removal's wipe deletes the only copy of its value

- Paths:
  - `services/api/src/sync/devices.ts:286-292` (`uploadQuarantine`): when `quarantine()` adds nothing because a quarantine item already sits under the change ID, and `heldFor` (304-309: change ID, device and person; never the value hash) finds it is this phone's, the answer is `{status: 'quarantined', hash: check.hash}`, the hash of what the phone sent now, not of what the server holds.
  - `apps/mobile/test/sync/fake_server.dart:4519-4532`: the test server mirrors it.
  - `apps/mobile/lib/sync/sync_engine.dart:704-709` (`uploadToQuarantine`): counts it handed over (`kept && r!.hash == e.valueHash`); the echo defeats the phone's only check.
  - `apps/mobile/lib/sync/sync_controller.dart:402-403` (`_covers`), then `_askAccess` 677-692 and `_sweepDropped` 383: every hand-over ID counted, so `_wipeTeam` deletes the outbox.
- Failure: push.ts's held path (163-174) answers `held.valueHash`, so a change the server holds for review under another value from this phone is a sync fault (I0-held's premise). The person is removed. The phone hands the fault over; the server keeps its other value and answers "quarantined" naming the phone's hash; the phone counts it, `_covers` passes, the wipe deletes it. The phone's value exists nowhere: it left the phone without a receipt for it (never-bend rule; D147). The fault card had told the person "It stays on this phone and keeps trying to sync" (`sync_labels.dart` `syncFaultKeptLine`).
- Probes (fail on 477e289):
  - API, `probe-a-handover.test.ts` case 1: a CHW's encounter create `{kind:'non_medical'}` is held; the member is removed; the same change and record ID is handed over as `{kind:'medical'}`. `quarantine_items` still holds only the first hash `88cf504f…`, and the answer is `{status:'quarantined', hash:'00a6caf0…'}` (the new value's).
  - Phone, `probe_a_test.dart` case 1: the test server holds another value under the create's ID, held for this phone; three pushes make it a fault; at the removal `uploadToQuarantine()` returns its ID (`Actual: Set:['6449556a-…']`), so `_covers` would wipe.
- Why the unit's tests miss it: scenario case 11 ("a sync fault is handed over at a removal", `sync_scenarios_test.dart:1320`) makes the fault with `_OtherHash`, which rewrites push answers only. The test server stored the phone's own value, so its hand-over stores the phone's value too and the answer is true. The case never puts risk 16's premise (another value stored under the ID) in front of the hand-over. (Bite H6 shows the case does hold "the hand-over carries it".)
- Trigger and history: narrow (needs the premise, held for this phone); the `heldFor` branch predates I0-held (6d736d0a). But I0-held turns this case into a visible fault promised to stay, and its case 11 claims the hand-over is safe.
- Fix: `devices.ts`: when `quarantine()` adds nothing, have `heldFor` return the held item's `value_hash` and answer `{status: 'quarantined', hash: <stored value_hash>}`; the phone's existing check then keeps the change. Mirror it in `fake_server.dart` (`'hash': valueHash(quarantine[id]!['value'])` when `other != null`). The phone then stays frozen with the change kept, as for a change the server can't read; make `_askAccess` (678-685) give the "couldn't be sent … stays locked on this phone until an administrator erases it" words for changes the server answered under another hash too (today it counts only `unreadableCount()`, so the person would read "being sent" for ever). Tests: an API twin of the probe; case 11 rewritten to plant another held value under the ID (as the probe does), asserting the change isn't counted and the controller doesn't wipe.

### SA-2 (blocker): an activity log sync fault is "recorded" at a removal on the hash the phone sent, and is wiped while the chain holds another entry

- Paths: `services/api/src/sync/devices.ts:325-330` (`recordAudit`): for an ID whose accepted receipt is this phone's, it answers `{status: 'recorded', hash}` with the phone's hash, whatever value hash the receipt holds; `fake_server.dart:4500-4516` mirrors it (an entry already in `audit` under the ID is kept, and the answer names the phone's hash); `sync_engine.dart:704-709` counts it.
- Failure: an offline read's entry whose ID the server holds under another value is a sync fault (the push answers from the receipt, `resultFromReceipt`, apply.ts 260). At a removal the hand-over answers "recorded" under the phone's hash; the phone counts it and the wipe deletes it. That read is logged nowhere.
- Probes (fail on 477e289):
  - API, `probe-a-handover.test.ts` case 2: `note.viewed` pushed and accepted; member removed; the same ID handed over as `patient.viewed`. `audit_events` holds only `note.viewed` under the ID, and the answer is `recorded` naming the phone's hash (`fd613d9c…`).
  - Phone, `probe_a_test.dart` case 2: a receipt and a chain entry of another value under the ID; three pushes make it a fault; `uploadToQuarantine()` returns its ID (`Actual: Set:['1386701b-…']`).
- Fix: `recordAudit` answers `{...recorded, hash: existing.valueHash}` for this phone's accepted receipt; the fake answers the hash of the entry it holds under the ID. The same freeze words as SA-1. API and phone regression tests as the probes.

### SA-3 (major, latent): a receipt for another record answers a change carrying the same value, and the phone confirms and deletes a change the server never applied (the unit's open question 5)

- Paths: `services/api/src/sync/push.ts:149-153` answers from `findReceipt` by change ID and owner alone, and the held path (163-174) the same; `apply.ts:260` `resultFromReceipt` returns the receipt's `value_hash`; the hash covers the value only, not entity, record, field or op. `fake_server.dart:874-884` mirrors it. The phone confirms on `r.hash == e.valueHash` (`sync_engine.dart:504`, held 527).
- Failure: under risk 16's premise (the server holds another change under a change ID), a change to another record or field with an equal value (short values repeat: `true`, `'medical'`, a cleared field) is answered "accepted" with the phone's own hash. The phone confirms and deletes it; the server never applied it. Silent: no fault, nothing shown.
- Probe (fails on 477e289): `probe-a-reuse.test.ts`: two visits A and B; a summary set on A accepted; the same value set on B under A's set's change ID is answered `accepted` naming the phone's hash, while B's `summary` stays null (A's holds the value: positive control).
- Severity: major, not blocker: it needs the premise and an equal value, and it is pre-existing (D147's check), not I0-held's. The unit's question 5 calls it "correct by D147"; it isn't, since the receipt confirms another change.
- Fix: server-side, answer from a receipt or a held item only when its entity, record ID, field and op are the incoming change's; otherwise answer the existing `change_id_reused` refusal (push.ts `reused`), which the phone keeps and the person fixes by re-sending under a new ID. Mirror it in the test server. Regression tests: the probe, and a phone scenario planting another record's receipt with an equal value.

### SA-4 (minor): no test holds that a sync fault is a pending row: `syncFaults()`'s `state = 'pending'` can go and every test passes

- Path: `apps/mobile/lib/sync/local_store.dart:1880-1883`.
- Failure: bite H1 (the filter taken out) passes the whole I0-held group (+12), the controller case and `needs_attention_fault_test.dart` (+5). The filter is what makes a fault leave Needs attention when a fold supersedes it (the unit's open question 4); without it the superseded row would keep showing as a fault until the covering change is confirmed. CLAUDE.md: every sync rule gets a test that bites.
- Probe: `work-a/bites/H1.log` (all pass with the rule removed).
- Fix: a scenario with a fault on a field set, then a fold on that field (a later set refused and fixed, or a conflict resolved): the fault leaves `syncFaults()`, the field ends at the person's choice, and the stuck row is deleted once the fold's receipt confirms it.

## Hand bites (item 8)

Restored after each with `git checkout -- apps/mobile/lib`; `git status --short` afterwards showed only my untracked probe files.

| Bite | Change | Tests run | Result |
|---|---|---|---|
| H1 | `syncFaults()` without `state = 'pending'` | group "a change whose answers keep naming another hash" (12), controller case, `needs_attention_fault_test.dart` | survived: +12, +1, +5 (SA-4) |
| H2 | `answeredUnderOtherHash` without `AND state = 'pending'` | the group | survived: +12. No effect on its own (a superseded row is neither sent nor listed), so not a finding |
| H3 | `_backoff(e.otherHash + 1)` → `_backoff(1)` | the group | bitten: case 1, `Expected: 40 s..80 s, Actual: 0:00:03.591` |
| H4 | the `continue` after `otherHash++` taken out | the group | bitten: all 12, e.g. `Expected: [1, 0, 0, 1] Actual: [1, 0, 1, 1]` |
| H5 | faults joined into `needsAttention()`'s SQL only | case 9, controller case | survived, but only because the Dart filter after the SQL drops pending rows: a bad bite, redone as H5b |
| H5b | H5 plus pending rows through the Dart filter | case 9, controller case | bitten: case 9 `Expected: empty`; controller: the snapshot's attention lists it twice |
| H6 | `handOver()` leaves out rows with `otherHash > 0` | case 11 | bitten: `Expected: length 2, Actual: Set:['e017…']` |

## The unit's open questions (lens item 10)

- Q1 (other answers that repeat for good keep the engine's backoff): not I0-held's defect. Pre-existing.
  - A change that makes the server throw outside its savepoint stops every later change for good (push.ts breaks at it, and it goes first in every batch), with nothing shown. Major if it ever happens, though it takes a server bug. Follow-up: a fault after TM-39's three pushes for the head change, so a person can tell someone.
  - `hash_mismatch` is per-change and deterministic. Today it slows every later change to one batch per engine backoff (up to 10 min), with nothing shown. I'd treat it like an other-hash answer: its own backoff, and a sync fault after three pushes.
- Q3 (a change made before a stuck fixed create waits for the fault): not a defect. Keep it as built, since the server needs the create first; bite b5 holds it, and a removal hands both over. Minor: show the person what waits behind the fault.
- Q4 (a fold supersedes a stuck change and its fault goes): not a defect. The fold sends the person's latest choice for the field, which a receipt then confirms; the stuck value is intent they replaced, as for any pending change. Minor: the card goes without a word, and no test holds it (SA-4).
- Q5 (identical values hash the same): a latent defect, not "correct by D147" (SA-3, major). Fix server-side by matching the receipt's entity, record, field and op.

## Questions (suspicions I couldn't show as defects)

1. Every forced run sends a stuck change early: `syncNow()` defaults to `force: true`. That covers saving a visit, note or summary, opening the store (`sync_controller.dart:512`), resolving a conflict (603) and the sign-out dialog's Wait, as well as the Sync now button. So its own backoff holds only between such events, and TM-39's three pushes in a row can come from three saves in a minute. Nothing is lost. Was "Sync now sends it at once" meant for the button only? If so, pass `early` from the button (Home, Needs attention) alone.
2. Changes after a stuck create or set are applied against what the server holds under its ID (another patient, kind or place). Not a regression: before I0-held they went in the same push. Sign-off, cosign and attest are safe, since the content hash covers the patient and summary (`content-hash.ts:24-43`; `rules.ts` 45, 137 and 160). An addendum carries no content hash, though, and attaches to the server's copy of a note whose create is a fault. Should an addendum wait for its note's create while that create is a fault?
3. A phone clock set back inside a change's backoff (but after its last push) stretches that wait by the set-back, up to about double per jump. A set-back past the last push sends at once (case 8). Acceptable?
4. Words: the sign-out dialog says the unsynced work will "finish syncing the next time you sign in here" (`sign_out_dialog.dart:100-102`). It also says "1 item needs attention before it can sync" (113), and both count a fault, which won't finish until the server is fixed. This is borderline, since the fault card says to tell a Program Admin. Maybe add "or when a Program Admin fixes the server's copy".

## Checked and sound

- Item 1: `_namesOtherHash` (`sync_engine.dart:569-573`) matches what `toResult` can send. Accepted and held answers carry `hash`; `hash_mismatch` carries neither `quarantined` nor `hash` (apply.ts 91, 109-117), so that clause is only defensive.
- Item 1: every other answer, traced through `_syncOnce` (494-552), ends the row (`otherHashEnded`) before it is handled. Accepted and held answers confirm only on the phone's own hash. A conflict without the server's value, an unknown status, an answer with no hash and no answer at all are unanswered (engine backoff).
- Item 1: no other-hash answer comes without a stored copy on the server (push.ts 149-174: a receipt or a held item).
- Item 2: nothing waits with it on the server. push.ts takes changes one at a time in seq order, with no batch-level rule. A stuck change writes nothing, so later changes meet the state they would without it. Dependants of a stuck create are answered by `missingParent`/`heldCreate` as before (cases 5 and 6).
- Item 2: the only change held back is one made before a stuck fixed create (`createdLater`, case 7, bite b5), which is the order the server needs.
- Item 3: no phone path rewrites a sent row's value or hash, or reuses a change ID. Nothing in the store `UPDATE`s `value_json`, `value_hash` or `change_id`, and `_append` takes a fresh v4 ID.
- Item 4: Complete leaving faults out (case 9, controller case, bite H5b) is safe. Sign-off, cosign and attest refuse `content_changed` when the server's patient or summary differs. Blocking Complete would block the visit for good, since nothing on the phone fixes a fault.
- Item 5: `early` goes only on the first batch of a forced run (`_pushAll` 242), never on the report push (260); `syncOnce` passes `early: force`.
- Item 5: the tick syncs only when `sendable(limit: 1)` is non-empty, and that leaves out a change in its own backoff.
- Item 5: the engine backoff isn't raised by other-hash answers. The refreshers and D142 are unchanged, and `SyncClosed` is still handled.
- Item 5: the per-change backoff lives in the outbox, so a lock, a new engine or a restart keeps it, and each team's outbox is its own.
- Item 5: the backoff exponent is capped (`min(failures - 1, 16)`, sync_engine.dart:167), so a fault held for days stays within 5 s to 10 min.
- Item 6: `retry_at` and `last_attempt_at` are UTC epoch milliseconds (`_nowMs`, local_store.dart:521), so a time zone change does nothing.
- Item 6: a clock set back past the last push, or moved forward, sends the change at once (case 8 and the clock guard). A wrong clock at the first sync is corrected the same way.
- Item 7: `_v5` is additive (`ADD COLUMN … NOT NULL DEFAULT 0`, `ADD COLUMN retry_at INTEGER`), and a v4 file's rows read `[0, null]`.
- Item 7: every `OutboxEntry.fromRow` reads `SELECT *`. The one `INSERT INTO outbox` (local_store.dart:656) names its columns and takes the defaults.
- Item 7, the outbox row's life: Log out anyway (`clearServerData`) keeps the outbox, and a hand-over carries a fault (case 11, bite H6). A remote wipe and the tenth wrong PIN delete it by design. `_deleteSettled` deletes only superseded rows.
- Item 8: the per-change schedule (bite H3), the `continue` after an other-hash answer (bite H4), faults kept out of `needsAttention()` (bite H5b) and the hand-over carrying a fault (bite H6) are each held by a test that bites.
- Item 9: the test server's push answers match the API's for receipts and held items (`fake_server.dart:874-884` against push.ts 149-174), including another owner getting `change_id_reused`. Its hand-over mirrors devices.ts, SA-1 and SA-2 included.
