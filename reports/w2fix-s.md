# w2fix-s report (wave 2's sync findings)

Worktree: /home/user/sineobex/.claude/worktrees/p6-w2fix-s, branch p6/w2fix-s, base 477e289a75f3f3b160c5dc68825c9334931e0b88.
Backup branch: claude/p6-wip-w2fix-s.
Bites: <scratch>/p6/w2fix-s/bites.json
Bite runner: <scratch>/p6/w2fix-s/run-bites.py (logs in bites/)

## Status
S1 to S8 done. In progress: the final checks.

## Commits
- 1508bea Answer a change from a receipt or held change only when it is that change (S1)
- 4d64f3d Check the reused-ID card's words before scrolling to the line it keeps (S1's card test, so its bite fails on an assertion)
- ea724ab Name the hash the server holds in a hand-over's answers, and lock what it didn't take (S2, S3)
  (its backup push ran before the secret scan, which wasn't on PATH in that shell; the scan then ran
  on 477e289..ea724ab: no leaks. Every later backup goes through a scan-then-push script.)
- f20f7b5 Count a change the server keeps refusing for its hash as stuck, with words of its own (S4)
- 257df3d Check the hash-refused card's words before scrolling to them (S4's card test, so its bite
  fails on an assertion)
- 175fb93 Send a stuck change early only on the person's own try: Sync now and Wait (S5)
- 019b8af Test that a sync fault folded into a resolved conflict leaves Needs attention (S6)
- a19dd21 Give each Needs attention card's heading a header node of its own (S7)
- 721be97 Say when a sync fault's change was made, offer its chart, and word signing out with one
  truly (S8)

## Cards

### S1 (SA-3): a receipt or held change answers only its own change — done
What changed:
- API: `sameChange(stored, c)` in services/api/src/sync/apply.ts (entity, record ID lowercased, op,
  field null-safe; `ChangeTarget` type). The receipt and held-item reads carry entity/record_id/op/field.
  push.ts answers a receipt or a held item only when `sameChange`, else `reused()` (change_id_reused,
  words now say whom to tell). devices.ts: `heldFor` matches the four; `recordAudit` answers
  `recorded` only for its own entry. push's held read and `heldFor` now also name the team.
- Fake (apps/mobile/test/sync/fake_server.dart): `_Receipt.op`, `_Receipt.isFor`, top-level
  `_sameChange`, the same checks on a receipt, a held change, and both hand-over paths; it now stores a
  receipt for an activity log entry recorded at a hand-over (as applyChange does on the API).
- Phone: `problemLabel('change_id_reused')`; the rejection card's kept line for it promises no fix
  ("It stays on this phone, with what depends on it.").
Tests: API sync.test.ts — 'a receipt answers only its own change…', 'a change held for review answers
only itself…', 'a hand-over under an ID this phone’s held change has, for another record, is refused,
not wiped', 'an activity log entry under an ID this phone’s entry has, for another record, is refused at
a hand-over'. Phone — scenario 'a change under an ID the server holds for another record is refused, not
confirmed, and says so', 'a hand-over under an ID the server holds for another record is not counted
handed over'; fake_parity 'a receipt or a held change answers only its own change…'; sync_labels; the
fault card test's per-run 'a change under an ID the server holds for another says whom to tell, and
promises no fix'. The fault card's `faulted()` now plants a same-four receipt (an earlier set of the
same field), since another record's receipt is now refused.
Bites (15, all bite on an assertion, tree clean after each): s1-api-entity, s1-api-record,
s1-api-op, s1-api-field, s1-api-lowercase, s1-api-push-receipt, s1-api-push-held, s1-api-heldFor,
s1-api-recordAudit, s1-fake-receipt, s1-fake-held, s1-fake-handover, s1-fake-handover-audit,
s1-label, s1-card-line. s1-card-line first failed on a scroll's StateError, not an assertion; the
test now checks the card's words before scrolling (4d64f3d) and the bite fails on `findsNothing`.
Notes:
- The team filters added to push's held read and to `heldFor` can't be bitten by a bypass case:
  `changeOwners` (security-definer `change_owner()`) refuses another team's ID before push's held
  read, and `heldFor` is reached only through a signed device request whose device fixes the team.
- `findReceipt` stays cross-team on purpose (its caller checks the owner).

### S2 (SA-1) and S3 (SA-2): a hand-over's answers name the hash the server holds — done
What changed:
- API devices.ts: `heldFor` returns the stored `value_hash` of this phone's own held change (null when
  it isn't), and a hand-over sent again answers `quarantined` with it; a fresh hand-over still answers
  the hash it just stored. `recordAudit` answers `recorded` with the receipt's `valueHash` when the
  entry is already on the chain, and with the hash it stores otherwise.
- Fake: the hand-over answers `quarantined` with the hash of the value it holds, and `recorded` with
  the receipt's hash.
- Phone sync_controller `_askAccess`: after a hand-over that went through, every change it didn't take
  (unreadable, refused, held under another value) is counted into the existing words "… couldn’t be
  sent to a Program Admin. It stays / They stay locked on this phone until an administrator erases
  it / them."; the team stays (no wipe). With no device key (`held == null`) nothing changes.
  The engine's `r.hash == e.valueHash` check was already there.
Tests: API sync.test.ts 'a hand-over of a change held under another value names the hash the server
holds' (twin of review A's probe case 1: held at push for a community health worker, then removed),
'an activity log entry the chain holds under another value is answered with the hash the server holds'
(probe case 2's twin, with `recordId: first.recordId` so the four match). Phone scenarios (group 'a
change whose answers keep naming another hash'): case 11 rewritten as 'a sync fault the server holds
for review under another value isn’t counted handed over at a removal' (plants server.quarantine /
server.held with the same four, as the probe did), the kept case 'a sync fault the server holds under
the phone’s own value is handed over at a removal' (the old case 11), and 'an activity log sync fault
the chain holds under another value isn’t counted handed over at a removal' (the server takes the entry
under its own value with the answer's hash spoiled, then the phone's row is given another value by SQL,
as the existing "a hash the server computes differently" case does: a same-four receipt with another
hash). Controller: 'a removal keeps on the phone, locked, every change the hand-over didn’t take, and
says how many' (one held under another value, one under someone else's held ID, one taken: no wipe,
"2 records … They stay locked …", all three still in the outbox).
Bites (6, all bite, tree clean): s2-api-handover-hash, s3-api-recorded-hash, s2-fake-handover-hash,
s3-fake-recorded-hash, s2-phone-locked-words (puts back the old `containsAll` guard),
s2-phone-count (leaves the untaken changes out of the count).

### S4 (review A Q1, review B question 1): a refusal of the hash a change sent is a per-change fault too — done
What changed:
- Engine (apps/mobile/lib/sync/sync_engine.dart): `_stuckOn(e, r)` returns the kind of stuck answer, or
  null. A `rejected`/`hash_mismatch` answer is `StuckAnswer.hashRefused` whatever else it carries (it is
  checked first); an accepted or held answer naming a hash that isn't the change's own is
  `StuckAnswer.otherHash` (D147's rule, as it was). Either kind: `answeredStuck` with the change's own
  backoff `_backoff(e.stuck + 1)` (the same schedule), counted in `SyncDone.stuck`, never `unanswered`,
  so the engine's one backoff doesn't rise and the rest go at the next tick. Any other answer ends the
  row (`stuckEnded`). The rejected case lost its old hashMismatch branch.
- `_v5` (apps/mobile/lib/sync/local_db.dart), changed in place since it hasn't reached the PR:
  `other_hash` -> `stuck INTEGER NOT NULL DEFAULT 0`, new `stuck_on TEXT CHECK (stuck_on IN
  ('otherHash', 'hashRefused'))` (NULL when not stuck), `retry_at` as before.
- Store (local_store.dart): `enum StuckAnswer { otherHash, hashRefused }`; `OutboxEntry.stuck`,
  `OutboxEntry.stuckOn`; `answeredStuck(e, on, backoff:)`, `stuckEnded(e)` (renamed from
  `answeredUnderOtherHash` / `otherHashEnded`); `syncFaults()` reads `stuck >= syncFaultAfter`; the
  PLAN-OPEN (TM-39) marker's question now names both kinds. `SyncDone.otherHash` -> `SyncDone.stuck`.
- Words (sync_labels.dart): `syncFaultLabel(StuckAnswer?)`: hashRefused -> "The server can’t read this
  change the way this phone wrote it. Tell a Program Admin."; otherHash (and null) keep "The server’s
  copy of this change doesn’t match what this phone sent. Tell a Program Admin." The kept line stays
  "It stays on this phone and keeps trying to sync." The fault card reads the row's kind.
Tests: scenarios (group renamed 'a stuck change: its answers keep naming another hash, or refusing the
one it sent') 'three refusals of the hash it sent make it a sync fault; later changes go at the next
tick; an answer that confirms it ends it' (the hash spoiled in the row by SQL, as the existing "a hash
the server computes differently" case does; 1 sent, 0 unanswered, 1 stuck, no engine backoff, its own
retry 2.5-5 s; after three a fault of kind hashRefused, nothing in needsAttention, nothing stored on the
server; a later change goes alone at the next tick; the right hash confirms it and the fault goes) and
'a refusal of the hash it sent is that kind of answer whatever else it carries, and the kind follows the
last answer in a row'. Two older cases that ended a row with a hash_mismatch answer now end it with an
accepted answer naming no hash (which is still the engine's backoff), and the restart case checks the
three columns go back to 0, NULL, NULL. local_db_test: a v4 file upgrades and `stuck`, `stuck_on`,
`retry_at` read 0, NULL, NULL (also through `OutboxEntry.fromRow`); a new file has the three columns and
no `other_hash`; 'the kind of answer is one this app knows, or none' (each kind round-trips; 'damaged'
is refused by the CHECK). sync_labels_test maps every kind and null. Fault card: per-run 'a sync fault
the server refuses for its hash says so, and whom to tell' (Day, Night run, High contrast, 200% text,
320 wide; offline).
Bites (9, all bite on an assertion, tree clean): s4-hash-refused-branch (the refusal returns null),
s4-order (the refusal checked after the other-hash test: this replaces the old
`r.reason != RejectReason.hashMismatch` clause, which had no test that bit; now
'a refusal ... whatever else it carries' fails), s4-kind-stored, s4-label, s4-label-words, s4-ended
(stuckEnded leaves `stuck_on`), s4-engine-backoff (a stuck answer counted unanswered),
s4-migration-default (a default kind on upgrade), s4-check (no CHECK). s4-label first failed on a
scroll's StateError; the card test now checks the other kind's words are absent before scrolling
(257df3d).
Kept on the engine's backoff, on purpose: a status this app doesn't know, no answer for a change, an
accepted answer naming no hash and a conflict without the server's value. Each comes from a server and
a phone out of step (an older or newer server, a push cut short), not from one change's value, so it
affects every change alike and the one backoff is the right brake; the existing case 'a status this app
doesn’t know, a conflict without the server’s value and an answer naming no hash are ...' holds it.

### S5 (review A question 1): only a person's own try sends a stuck change early — done
What changed:
- Engine: `syncAll({force, early, maxBatches})`, `syncOnce({force, early})`: `early` is apart from
  `force` now (it was `early: force`). `force` ignores the engine's backoff; `early` also sends, in
  the first batch only, a change waiting out its own backoff.
- Controller: `syncNow({bool force = true, bool early = false})` passes both. Every call that passes
  nothing (each save, the store's open, a resolved conflict, Needs attention's fixes) keeps forcing past
  the engine's backoff but leaves a stuck change to its own; the timer's tick (`force: false`) as before.
- Only Home's Sync now (`home_screen.dart`, `SyncStatusCard`'s `onSyncNow`) and the sign-out dialog's
  Wait (`sign_out_dialog.dart` `_wait`) pass `early: true`.
- Departure: the brief names "the Sync now buttons (Home and Needs attention)". Needs attention has no
  Sync now button (the only one is `SyncStatusCard`, sync_cards.dart:106, shown on Home); its other
  `syncNow()` calls are the sync after a fix (a conflict choice, Choose a flag, Attach, Remove this
  note ...), which are saves. Nothing was added there.
- One line outside my file list: `apps/mobile/lib/features/home/home_screen.dart:61` (Home's Sync now
  passes `early: true`, with a one-line comment). It isn't in w2fix-r's list either.
Tests:
- Engine scenario 'a forced run that isn’t the person’s own try sends what came after it, and leaves it
  to its own backoff' (a later change alone; the stuck one's count unchanged). The 'Sync now sends it at
  once, in its first batch only ...' case and two receipt cases ('an accepted / a held answer naming
  another hash confirms nothing ...') now ask with `early: true`, as Sync now does.
- Controller 'a save, an unlock and a resolved conflict leave a stuck change to its own backoff; the
  person’s own try sends it' (a save's push carries the save alone, then the report; the open after an
  unlock sends no change; a conflict choice goes alone; `syncNow(early: true)` sends it).
- Widgets (needs_attention_fault_test.dart): 'a save leaves a sync fault to its own backoff, and Sync
  now sends it at once' (a real save: the visit's assessment typed and Save & Close on the summary
  screen; the server has it, the fault stays at 3 pushes; Home's Sync now makes it 4) and 'Wait as the
  person signs out sends a sync fault at once' (3 -> 4; the dialog stays). The file's `faulted()` and
  `refusedHash()` now make their pushes in a row with a local `tryNow` (`syncNow(early: true)`), since
  the harness clock stands still and a save's sync no longer sends the fault; `syncAndRefresh` in
  patient_kit.dart (not mine) is unchanged.
Bites (5, all bite on an assertion, tree clean): s5-default (syncNow's default early true), s5-engine
(`early: force` again), s5-controller-pass (syncNow doesn't pass early), s5-home (Home's button without
early), s5-wait (Wait without early).

### S6 (SA-4): a test holds syncFaults()'s pending filter — done
What changed: a test only (apps/mobile/test/sync/sync_controller_test.dart), no code.
Test: controller 'a sync fault folded into a conflict the person resolves on its field leaves Needs
attention, and goes with the choice’s receipt'. A visit created and synced; its summary set and made a
fault (3 pushes answered under another hash); a teammate's edit and the person's own later set make a
conflict on the same field, so the snapshot's attention is [conflict, fault]; offline, the person keeps
theirs: the fold supersedes the stuck row, `syncFaults()` and the attention are empty at once, and the
phone's field holds the choice; back online, one sync confirms the choice, the stuck row goes with its
receipt, and server and phone both hold the person's value.
Bite (1, bites on an assertion, tree clean): s6-pending (`state = 'pending'` out of `syncFaults()`:
the superseded row stays a fault, `Expected: empty`).

### S7 (SB-6): each Needs attention card's heading is a header node of its own — done
What changed (apps/mobile/lib/features/sync/needs_attention_screen.dart): the headings of the
conflict, problem conflict, rejection and sync fault cards are `Semantics(container: true, header:
true, ...)`. Without `container`, the header flag merged into the card's own container node, which held
every sentence on the card, so a screen reader read the whole card as its heading. The conflict card's
side panels have no heading and are unchanged; the sheets' headings (Choose a visit, Choose a flag)
are ListView children, whose items are semantic boundaries already, so they were never merged.
Tests: `expectOwnHeading(tester, heading, line)` in the three Needs attention test files: the heading's
node is a header labelled with the heading alone, on another node than a sentence of the same card,
which is not a header. It replaces the five `isSemantics(isHeader: true)` checks that passed only
because of the merge: 'Sign-off' (needs_attention_test), the two conflict cards 'Housing status, in
Social needs' and 'Current needs, in Social needs', 'Demo: burn' (problem conflict) and 'Flag change'
(rejection; needs_attention_patients_test), and the fault card's 'Summary' (needs_attention_fault_test,
per run).
Bites (4, all bite on an assertion, tree clean): s7-conflict, s7-problem, s7-rejection, s7-fault (each
takes its card's `container: true` out of the heading).

### S8 (review B question 5, review A question 4): words that tell the person what is true — done
What changed:
- Fault card (needs_attention_screen.dart `_SyncFaultCard`): a line saying when the change was made,
  in the app's date and time, from `correctedTime ?? deviceTime` as the problem conflict card does:
  "This change was made on Oct 22 at 3:00 PM." (`shortDate`, `timeOfDay`; `today` from `todayOf(ref)`).
  "Open the chart" (an OutlinedButton pushing `/patients/<patientId>`) when the change has a patient and
  the team's patient services are open, as the rejection card's own button needs them; it moves the
  person and fixes nothing. No other button, and nothing of the patient on the card: no name,
  descriptor or place (the heading is still the field or record kind). The class doc says so.
- `SyncSnapshot.faults` (sync_controller.dart): the sync faults in `attention` (its pending rows).
- Sign-out dialog (sign_out_dialog.dart): with a fault, the first paragraph drops "and finish syncing
  the next time you sign in here" ("Signing out won’t delete them. They stay encrypted on this phone.
  Nobody else who signs in on this phone can see them."), and a second says "1 change won’t sync until
  it’s fixed on the server. Tell a Program Admin.", adding "The rest finish syncing the next time you
  sign in here." when anything else is unsynced (plural: "2 changes won’t sync until they’re fixed
  ..."). "N items need attention before it can sync." counts only rejections and conflicts. Without a
  fault every word is as it was.
Departure (wording): the card asked for "won't sync until a Program Admin fixes the server's copy". A
fault the server refuses for its hash (S4's kind) has no copy on the server: the server refused the
change. So the dialog says "until it’s fixed on the server. Tell a Program Admin.", true of both kinds
and the same instruction as the fault card's. The commit says so.
Reading, not a departure: the rejection card offers Open the chart only for a patient-side record (a
visit's or note's refusal has its own ways to its record, and says "Open the record to fix it"). The
fault card offers it for any change with a patient, a visit's field included, as the card's "when the
change has a patient" says: a fault has no other way to its record.
Tests (needs_attention_fault_test.dart; the card is built whole once its heading shows, so each check of
the new parts runs before any scroll and a missing part fails on an assertion):
- per run (Day, Night run, High contrast, 200% text, 320 wide) 'a sync fault the server refuses for its
  hash says so, and whom to tell' and 'a sync fault says what happened and whom to tell, and Home counts
  it': the made line (built in the test from the row's time with the same `shortDate`/`timeOfDay`, so it
  doesn't depend on the machine's time zone), one OutlinedButton, 'Open the chart', no FilledButton,
  nothing of P1 on screen in text or semantics (`expectNothingOfP1`: legal name, preferred name as a word,
  descriptor, usual area), the guidelines; the second then taps Open the chart and lands on
  `/patients/<P1>`. Both used to assert no OutlinedButton.
- 'a sync fault with no patient says when it was made, with no button' (a non-medical visit for nobody;
  `faulted(noPatient: true)`).
- per run 'signing out with a sync fault says it won’t sync until it’s fixed on the server': the
  fault-only words, nothing says "finish syncing", nothing says "attention", the guidelines.
- 'signing out with a sync fault, a refusal and other work counts each as it is': the fault, a
  change_id_reused refusal (`reusedId()` after `faulted()`; it now takes the outbox's last change, so a
  fault may wait before it) and a visit made offline: "... Tell a Program Admin. The rest finish syncing
  the next time you sign in here." and "1 item needs attention before it can sync." (it said 2).
- 'signing out with a refusal and no sync fault keeps the words as they were': the old first paragraph
  word for word, "1 item needs attention ...", nothing about the server.
Bites (10, all bite on an assertion, tree clean): s8-made (no made line), s8-chart (no button),
s8-chart-patient (a button without a patient), s8-chart-route (the visit's ID in the route; a first
try that pushed the tab route `/patients` broke the navigator before the check, so it was replaced),
s8-body (the old paragraph with a fault), s8-body-kept (the fault paragraph without one), s8-fault-line
(no fault line), s8-rest (no "The rest ..."), s8-apart (the fault counted as needing attention),
s8-faults (`SyncSnapshot.faults` counting every item).

## Signatures and shared files the other unit could meet
- `sameChange` and `ChangeTarget` exported from services/api/src/sync/apply.ts.
- `problemLabel('change_id_reused')` in apps/mobile/lib/features/sync/sync_labels.dart.
- needs_attention_screen.dart: the rejection card's kept line for change_id_reused.
- sync_controller.dart `_askAccess`: the removal's locked words now count every change not taken.
- local_store.dart: `StuckAnswer`, `OutboxEntry.stuck` / `stuckOn` (were `otherHash`),
  `answeredStuck` / `stuckEnded` (were `answeredUnderOtherHash` / `otherHashEnded`); outbox columns
  `stuck`, `stuck_on`, `retry_at` (`other_hash` is gone from `_v5`). `SyncDone.stuck` (was `otherHash`).
- sync_labels.dart: `syncFaultLabel(StuckAnswer?)` is a function now (was a const).
- `SyncController.syncNow({bool force = true, bool early = false})`; `SyncEngine.syncAll({force, early,
  maxBatches})`, `syncOnce({force, early})`: a test that forced a run to resend a stuck change at once
  now passes `early: true`.
- `SyncSnapshot.faults` (int getter): the pending rows of `attention`.
- needs_attention_screen.dart: the four card headings are `Semantics(container: true, header: true)`;
  `_SyncFaultCard` takes `today` and `onOpenChart`. A test that asserted a heading with
  `isSemantics(isHeader: true)` on a card's merged node no longer finds the sentences there.
- Sign-out dialog words change only when a fault is in the snapshot.

## Checks
(at the end)

## Departures (each with its evidence above and in its commit)
- S5: the brief's "Sync now buttons (Home and Needs attention)": Needs attention has none, so only
  Home's and the sign-out dialog's Wait pass `early`; Home's line is outside my file list (and outside
  w2fix-r's).
- S8: the dialog says "won’t sync until it’s fixed on the server. Tell a Program Admin." where the
  card asked for "until a Program Admin fixes the server’s copy": a hash-refused fault has no copy on
  the server.
- S8 (a reading): Open the chart for any fault whose change has a patient, a visit's field included;
  the rejection card limits its own to patient-side records, which have no other way to their record.
- S7: the conflict card's side panels (no heading) and the sheets' headings (ListView items, already
  their own nodes) are unchanged.
- S4: four answers kept on the engine's one backoff on purpose (see S4).

## Stale design lines (for the coordinator; I changed no document)
- docs/design/phase-6-orders-inventory-alerts.md:12 (I0's row), :40 (D151), :202 (the scope list),
  :292 (risk 16's row), :749 (#35, TM-39) and :839 (the test map) name only "a (held) answer that keeps
  naming another hash". Since S4 a refusal of the hash the change sent is the other kind of stuck
  answer: three pushes in a row of either kind make a sync fault, and its card words it by the last
  answer's kind. Since S5 only the person's own try (Home's Sync now, Wait as they sign out) sends a
  stuck change before its own backoff ends; every other run, saves included, leaves it to that backoff.
- Same file :875 (I0-held's card): "`phone-test/sync/sync_scenarios_test.dart` (on `_OtherHash`: ...)":
  the group is now 'a stuck change: its answers keep naming another hash, or refusing the one it sent';
  the store's columns are `stuck`, `stuck_on`, `retry_at` (no `other_hash`); "the fault's sentence and
  its next step" is now a sentence per kind, when the change was made, and Open the chart (S8).
- docs/decisions-for-review.md:298 (TM-39): its question names only another hash (the marker's own
  question in local_store.dart now names both), and "Chosen, not yet built (phase 6)" is built now.
- IMPLEMENTATION_PLAN.md:507 (risk 16) describes only a held answer naming another hash; add the refused
  hash (S4) and the person's own try (S5).
- IMPLEMENTATION_PLAN.md:225 (D147) stays true; S1 adds that a receipt or a held change answers only
  its own change (entity, record, operation, field), and any other under its ID is refused as
  `change_id_reused` (a D row, or a line on D147, at the landing).

## Open questions
- With only sync faults left, the sign-out dialog's Wait waits for good (`unsynced.total` never reaches
  0; review B question 9 called it not a defect). The dialog now says a fault won't sync until it's
  fixed on the server, so the person knows to choose Sign out anyway, which keeps the data. Should Wait
  end by itself once only faults are left? Not changed.
- "2 items need attention before it can sync." (sign-out dialog) reads wrong in the plural ("it"). S8
  keeps the words without a fault, so it is unchanged; a one-word fix ("they") if wanted.
- A create the server refuses for its hash stores nothing there, and the changes that build on it
  (sent in the same or a later batch) are refused as `stale_reference` / `record_missing`, as they were
  before S4 when both went in one batch. They show as rejections with that problem, with the stuck
  create beside them as a fault. The phone doesn't hold them behind the stuck create (a held change
  would need the create's receipt, which never comes); whether it should is a design question for the
  next round (the brief keeps "an addendum to a note whose create is a fault" out of this one).
- Server `settle()` (apply.ts) follows `supersedes` within team and user: a fix that supersedes a
  change ID another change reused could mark that change's open rejection resolved. Not reachable
  from a phone that makes IDs itself; noted, not changed.
