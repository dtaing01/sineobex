# I1b review B (the phone and its test server), at 1509c5f (base 6eeb9c4)

Worktree: /home/user/sineobex/.claude/worktrees/p6-i1b-rev-b (detached at 1509c5f; removed Dec 4 02:41Z, every probe saved below first). No scratch database of this review is left (the differential's were the API harness's own, dropped by it; the live probe used sineobex_e2e under the lock, as live-sync does).
Probes and outputs: <scratch>/p6/review-i1b/probes-b/

Status: complete (Dec 4 02:40Z). Differential (item 1: 3 seeds, plus the `await` and `reject` scenarios), the phone's store (item 2), the schema step (item 3), the live probe against the real API (item 4, under the lock, 02:32Z) and names and bites (item 5) done. The earlier reviewer, stopped by a usage limit, wrote B-1, B-2 and the differential; the second wrote B-3 to B-7 and items 2 to 5. Seven findings, all in the test server or its parity cases (one major, B-3); no question open. Nothing of the phone's own code (registry, store, schema step, labels) is wrong.

## Findings

### B-1 (minor, I1b): the test server takes an order naming another team's visit or note
- Where: apps/mobile/test/sync/fake_server.dart:1188-1192 (`_exists` through `_inTeam`, 3607-3610:
  a visit and a note keep no team, so another team's is found), reached from the order's parents at
  1216-1218 and `_orderChecks`. Header 146 and 165-166 ("another team's record and parent are
  [missing] for every entity ([_set], [_exists])") say otherwise.
- Failure: a team-B member pushes an order naming team A's visit: the API answers `rejected
  stale_reference {problem: encounter_missing}` (apply.ts reads parents in the sender's team); the
  test server answers `accepted`, stores the order in team B with team A's visit, and writes its
  dispense (and later its void, its stock alert) in team B's ledger. Naming team A's note at a team-B
  visit: API `stale_reference encounter_note_missing`, test server `validation note_other_visit`.
  Where the visit is found, the test server goes on to answer `unknown_bag`, `unknown_item` or
  `result_invalid` where the API answers `stale_reference`. A void of such an order: API
  `stale_reference record_missing`, test server holds it for `permission` (the order exists there).
- Probe: probes-b/cross_team_parent_probe_test.dart (2 cases, both fail on 1509c5f:
  cross_team_parent_probe.out). Differential: compare-160.out (steps 39, 76, 84, 85, 119, 130, 177),
  compare-s11.out, compare-s23.out: every substantive difference in about 1,300 changes is this one
  and its knock-on (ledger lines, balances, alerts, the void's hold).
- Fix: keep a team on visits and notes in the test server as it does on orders and alerts
  (`record.teamId = actor team` at their create and seed), so `_inTeam` reads it, with a parity case
  named as the API's (an order naming another team's visit, and another team's note); or, at least,
  check the visit's and the note's team in the order's parent check, and correct the header's
  sentence to say which parents are team-checked.

### B-2 (minor, I1b): the test server reads an order at version 1, made "now"
- Where: apps/mobile/test/sync/fake_server.dart:5090-5098 (`_readSnapshot`: `'version': 1`,
  `'createdAt': now`, `'updatedAt': now`), used for orders by `_orderShown` (4601-4612); alerts and
  flag changes override version and createdAt (4825-4826, 4920-4921), orders do not.
- Failure: an order taken, then voided by its author, read through `POST /v1/sync/records`: the API
  sends `version: 2` (order.ts load sends the row version; records.ts bookkeeping adds one at the
  void) and `createdAt` = its receipt (`r.receivedAt`), `updatedAt` = the row's; the test server sends
  `version: 1` and both times as the moment of the read. An alert's `updatedAt` too is the read's
  moment on the test server. No phone code reads a record's own version or times today (it reads
  field versions), so nothing on the phone goes wrong yet; a phone test that asserts on them passes
  against an answer the API never gives.
- Probe: probes-b/order_read_snapshot_probe_test.dart (fails on 1509c5f: expected 2, actual 1;
  order_read_snapshot_probe.out); the live probe (item 4, live-probe.out) reads both voided orders at
  `version=2` through the real API, by their author, a resident and a Program Admin; compare-*-tight.out (`records[encounter_order].version`, 6 to 39
  orders a seed; `createdAt`/`updatedAt` of every order, `updatedAt` of every alert).
- Fix: in `_orderShown`, send `'version': 1 + (order.fields['voided']?.version ?? 0)` and
  `'createdAt': _isoMs(order.storedAt ?? order.createdAt)`, as the alert's snapshot does; and an
  `updatedAt` from the last write for both, or name the times in the header's not-mirrored list.

### B-3 (major, I1b's file; the function is phase 3's): the test server holds a change behind its sender's create that a reviewer already rejected, or one held in another team, or one named in capitals
- Where: apps/mobile/test/sync/fake_server.dart:1086-1102 (`_heldCreate`, from a4195fb, Nov 4), called at
  1022 (a push) and 622 (an accept's `waiting`). It matches any create of the sender's still in
  `quarantine`/`held`, so (a) one a reviewer rejected (`rejectHeld` keeps it there, adding it to
  `rejectedHeld`), (b) one held in another team (`heldInTeam` is not read), and (c) compares
  `q.value['recordId'] == need.id` as sent, so an ID in capitals on either side misses. The API's
  `heldCreate` (services/api/src/sync/apply.ts:669-685) reads `quarantine_items` with
  `team_id = actor.teamId and user_id = ... and status = 'pending'` and `record_id = ${need.id}`, a uuid
  column where case does not matter. `_asStored`'s comment (1040-1043) says MR-3 made IDs in capitals
  name the same record "for every entity"; this check was missed.
- Failure (a), reachable from a phone: Kim's Medical note is held (no credential), a Program Admin
  rejects it, then Kim's phone sends an order made from that note. The API answers `rejected
  stale_reference {problem: encounter_note_missing}`, which the phone keeps and shows for a fix; the
  test server answers `rejected awaiting_review, quarantined: true` with a hash, so the phone lets go of
  the order and it waits forever behind a decided create. The same for a void of an order a reviewer
  rejected (API `stale_reference record_missing`), an alert naming a patient a reviewer rejected (API
  `patient_missing`), an end of a rejected alert, and (older) a visit naming a rejected patient. Their
  retries answer the same way. Differential DIFF_MODE=reject (probes-b/zz-review-b-diff.test.ts, the
  `reject` branch; trace-reject.json.gz, fake-reject.json.gz, compare-reject.out): 10 answers of 10
  differ (5 changes, each sent twice), everything else (notices, reads, ledger) agrees.
- Failure (b), hand-built only: Kim in two teams; her note held in team A; Kim in team B sends an order at
  a team-B visit naming that note: API `stale_reference`, test server `awaiting_review` (held in team B
  behind team A's create). A phone keeps each team's work in its own file, so none of its changes names
  another team's record.
- Failure (c), hand-built only (the earlier reviewer's DIFF_MODE=await, compare-await.out steps 16, 17,
  33, 34): an order naming its sender's held note, or an alert or a visit naming a held patient, by an ID
  in capitals: API `awaiting_review` (held with it), test server `stale_reference`; the knock-ons in that
  trace (step 33's later order and step 35's void accepted by the API and refused by the test server,
  the ledger's two movements, the notice at step 44, and the two decisions that crashed, below) follow
  from it. No writer the design names sends capitals: the phone's IDs come from `Uuid().v4()`
  (local_store.dart:694; uuid 4.6.0 writes `toRadixString(16)`, lowercase); every ID it reads back from
  the API comes from a uuid column (lowercase); the portal pushes no sync change (only its e2e helpers
  act as a phone).
- Probes: probes-b/held_after_reject_probe_test.dart (4 cases: order after its note's rejection, alert
  after its patient's, visit after its patient's (pre-existing), order naming a note held in another
  team; all 4 fail on 1509c5f: held_after_reject_probe.out) and held_create_case_probe_test.dart (the
  earlier reviewer's, 3 cases in capitals; all fail: held_create_case_probe.out).
- No API case pins (a) for a push either: grep finds none, and dropping `status = 'pending'` from
  apply.ts's `heldCreate` fails one case in sync-orders.test.ts (the accept of an order held behind a
  rejected note: 940) and none in sync-patient-alerts.test.ts.
- Fix (in `_heldCreate`, four lines; probes-b/held_create_fix.patch): pass the sender's team (the actor's
  at 1022, `heldInTeam[changeId]` at 622), skip `rejectedHeld`, read `heldInTeam`, and compare both IDs
  lowercased. With it all 7 probe cases pass and fake_parity_test (235), store_encounters_test (84),
  flags_test (71), fake_reads_test (55), patient_scenarios_test (28) and
  needs_attention_patients_test (28) still pass. Add a parity case and an API case of the same name: "a
  change naming its sender's own create a reviewer rejected is refused stale_reference, not held" (an
  order after its note, a void after its order, an alert after its patient, an end after its alert).

### B-4 (minor, pre-existing: phase 3's decision helpers, in I1b's file): the test server's decision helpers answer otherwise than the decide route for an item that is not pending
- Where: apps/mobile/test/sync/fake_server.dart:603-605 (`acceptHeld`) and 665-666 (`rejectHeld`), against
  services/api/src/sync/review.ts:755-759 and 807-809 (404 for an item it does not hold, 409
  `already_decided` for one decided, 409 `already_applied` for one applied).
- Failure: deciding a change the test server never held (a wrong ID, or one the test server answered
  otherwise, as in B-3 (c)) throws `Null check operator used on a null value`; a second accept throws the
  same; an accept after a reject applies the change (`{status: accepted}`), where the API answers 409
  `already_decided` and writes nothing. The first two fail loudly, so no test can pass through them; the
  third is silent. No test relies on it today: with `acceptHeld` refusing a rejected item, all six files
  that call the helpers still pass. The phone never decides (the portal does), so only tests meet it.
- Probe: probes-b/decide_helpers_probe_test.dart (the third case fails on 1509c5f: decide_helpers_probe.out).
- Fix: in `acceptHeld`, answer a rejected item as the route does (`already_decided`, nothing applied) and
  throw a `StateError` naming an unknown or applied ID in both helpers, so a test that decides the wrong
  change says why.

### B-5 (minor, I1b): the test server's header leaves out four of the things 6.3 says it does not mirror
- Where: apps/mobile/test/sync/fake_server.dart:148-154 (the orders paragraph's "Not mirrored") and 166-169
  (the alerts paragraph's). Design 6.3's last paragraph, and the unit's brief (line 90), name what the header
  must say the fake does not mirror: the visit read, `recentVisits`, `/v1/me/counts`, the portal's inventory
  routes and the push routes, the review queue, the team lock, the audit events, `queuePush` and the drain.
- Failure: the header names the visit read, the review queue, the team lock, the audit events, `queuePush` and
  the drain, and never `recentVisits`, `/v1/me/counts`, the inventory routes or the push routes (grep finds
  none of them in the file). A test writer reading the header to learn what the fake answers is not told
  that those four are scripted or absent; the fake answers each with its catch-all 404 `no route` (830).
- Fix: add the four to the orders paragraph's "Not mirrored" sentence, as 6.3 words them (I1b's file).

### B-6 (minor, I1b): five of the unit's 44 parity cases have no API case of the same name (D52)
- Where: apps/mobile/test/sync/fake_parity_test.dart. Each case of this unit names the API case it pins
  (6.3: "named as the API's own"; the header: "each rule with its case in fake_parity_test.dart named as the
  API's own"). probes-b/names.py (output names.out) matched the 44 added cases against every `it(`/`test(`/
  `it.each` name in the 77 files under services/api/test and packages/db/test (a `%s` or `$who` template read
  as one name); 38 match, the stock-rules.json case reads the same vectors as inventory-rules.test.ts, and five
  match none:
  - 7822 "receives each order of a push at its own instant, its dispense with it": no API case names or pins
    a receipt instant per change (grep "instant", "own receipt" in services/api/test: none). The API holds
    the rule by construction (services/api/src/sync/push.ts:133-144, `processOne`: one transaction a change, so `now()` and every
    `received_at` default differ by change), and the live probe saw it (two orders of one push, two receipt
    instants, each dispense at its order's, each void at its own); only no test holds it;
  - 7863 "another team's member finds none of the team's orders" and 8453 "... none of the team's alerts":
    the API's case is sync.test.ts:2917 "the records read fetches none of another team's records: each is
    missing, and nothing is logged";
  - 8419 "finds nothing of another team's by its ID: their patient or their alert, and leaves theirs as it
    was": the API's is sync-patient-alerts.test.ts:523 "...: their patient, their alert, or an alert under
    their alert's ID" (the third the fake answers otherwise, which its header says);
  - 8475 "reads a rejected alert's patient in the team only: naming another team's, it tells no one": the
    API's is sync-orders-read.test.ts:806 "reads a held void's order, and a rejected alert's patient, in the
    team only".
- Failure: a reader following a parity case to the API case it mirrors finds none, and a renamed or deleted
  API case leaves its mirror unnoticed; for the receipt instant there is no API case at all, so nothing pins
  the API to the rule the fake holds.
- Fix: rename the four to their API twins' names (or split the API's where the fake mirrors only part), and
  add an API case for the receipt instant (two orders of one push: each order's `received_at` and its
  dispense's, the second after the first) or say in the header that it is the fake's own rule.

### B-7 (minor, I1b): nine of the test server's I1b rules no parity case bites
- Where: apps/mobile/test/sync/fake_server.dart, rules the unit added that are not in bites.json. Each was
  taken out of the worktree's copy (b-work/mut_b.py; probes-b/mutations-b.txt, 54 mutations, logs in
  mut-b-logs.tar.gz) and all 235 cases of fake_parity_test.dart still passed:
  1. 1409: an order's clock mark stored as sent (`'clockVerified': c['clockVerified'] == true`); taken out
     (always true), a phone reads an order made on an unchecked clock as checked.
  2. 5107: an order not voided is read with `voided` at version 0 (`entityOrder => const ['voided']`), as
     order.ts load sends `values.voided = null`; taken out, the read sends no `voided` field.
  3. 4489: an empty lab result stored as none, as order.ts:300 writes it (`v.labResult === '' ? null : ...`);
     the phone's schema takes `''` (`_trimmed(0, 120)`); the live probe's two orders, sent with `''`, read
     back `labResult=null` through the real API.
  4. 4649: a rejected order's patient through its visit's held create: a visit and its order sent by a member
     whose role was lowered offline are both held; the order rejected, its `order_not_applied` names the
     visit's patient; taken out, it names none.
  5. 4645: a rejected void's patient through its order's held create (the void rejected before its held
     order); taken out, the notice names none.
  6. 4309: a void dated before a count of its line is absorbed (`reason == 'void'`), as the API's
     inventory-movements.test.ts:567 holds ("absorbs a late void by a count line of 0 ..."); taken out, the
     line is the count plus the void.
  7. 4316: the `count_absorbed` row dated by its receipt, the server's own act; taken out, by the void's time.
  8. 4520: a void's movement carries the change's clock mark; taken out, always checked.
  9. 4214: a count carries again a line a dispense made; taken out, the line stays not carried, so its bag's
     minimum never counts.
  Rules 1 to 5 reach a phone (its read of an order, its notice); 6 to 9 are the fake's ledger, which tests read
  and which I2's field bundle will send.
- Probe: probes-b/unbitten_rules_probe_test.dart (5 cases, all pass on 1509c5f: unbitten_rules_probe.out;
  with each of the nine rules taken out, its case fails on an assertion: mutations-b.txt, column "probe").
- The server holds rules 4 and 5 in 0029's patient_of_change, pinned by db/test/patient-of-change-team.test.ts
  (orderProbesOf, 200-214: an order on a held visit, and a void of a held order); rule 6 by
  inventory-movements.test.ts:567. No API case was found for 1, 2, 3, 7, 8 and 9 by name (the differential
  agreed on 1 to 3 for the orders it sent).
- Fix: add the five cases to fake_parity_test.dart, each named as an API case (the absorbed void as
  inventory-movements.test.ts:567; for the clock mark, the empty lab result, the unvoided read and the two
  notices' patients, an API case of the same name in sync-orders.test.ts or sync-orders-read.test.ts, new
  where none holds the rule through the API), and their entries in bites.json.

## Questions

## Sound

- Differential (probes-b/zz-review-b-diff.test.ts on a scratch database through the real API, replayed
  by probes-b/diff_replay_b_test.dart, compared by compare_b.py; 3 seeds, 160 + 300 + 300 pushes, about
  1,300 order, void, alert and end changes, 277 review decisions sent of which 135 applied on both,
  every order and alert read by 12 readers):
  every answer's status, reason, details (flags in their order, refusal problems), hash,
  serverVersion, quarantine mark and the order of the answers agree, but for B-1; validation problems
  name the same paths (astral characters, U+0085, empty and 201-character text, uppercase IDs and an
  override naming one allergy twice in two cases, a bundle without its version); every record each
  reader reads agrees field by field (attributes, flags, the void's reason or `{}`, sensitive alerts,
  missing), but for B-2; every notice (`order_flagged`, `order_not_applied`,
  `patient_alert_not_applied`) agrees; the ledger (each movement, `count_absorbed`, balances, stock
  alerts) agrees but for B-1's knock-on.
- The phone's store on the test server (item 2; probes-b/store_orders_probe_test.dart, 10 cases, all pass on
  1509c5f: store_orders_probe.out):
  - an order, an alert and its end made offline wait, then each leaves the phone only on a receipt
    naming its own hash (`server.receipts[id].hash` = the outbox's), one dispense of −2;
  - `statusAfter`: a voided order reads `voided` and an ended alert `ended`, on the phone before the push
    and on both after;
  - an order made at a visit with no patient is filed under the patient the visit is given later
    (`_fileUnder`), and an alert under its patient;
  - an order from a refused note waits on the phone (`heldCount` 1, nothing sent), and the note's fix
    sends both; an order from a held note goes with it and is held `awaiting_review` (the phone lets go
    of both, nothing moves);
  - a void behind a refused create (`unknown_bag`) waits on the phone; the create's fix sends both: one
    dispense, one void, the order `voided`;
  - a flagged order's receipt keeps its flags (`receipt_kept`, kind `orderFlags`) and `orderFlags` reads
    them; a read of the record brings the server's flags (D143);
  - a removal's hand-over takes exactly the waiting changes (an order, its void, a sensitive alert and its
    end, with the visit): `uploadToQuarantine()` = the outbox's IDs = the test server's quarantine, hashes
    equal, nothing moved;
  - one phone, two teams: each change waits in its own team's file (different paths) and reaches its own
    team;
  - `clearServerData` (what Log out anyway runs) and a restart keep every unsynced order, void, alert and
    end, with their hashes; they sync afterwards. The store's own cases (local_store_test.dart) hold
    `inventory_bundle` going in the clear's one transaction, and nothing of an order or alert in `kv` or
    `team_index`.
- The order's registry entry matches 6.1 (parents the visit and the note, `patientVia` its visit,
  category `inventory`, worded "Encounter inventory", `voided` set-once, clock pause as visits) and the
  alert's 6.2 (parent its patient, category `patients`, no clock pause, `ended` set-once); labels "Order"
  and "Patient alert".
- The phone's notices for this unit (`order_flagged`, `order_not_applied`, `patient_alert_not_applied`) need no new
  phone code: a notice's `kind` is a string the model keeps as it comes, and ServerNotices
  (apps/mobile/lib/patients/patient_providers.dart:334, 388-396) files one under the patient of the record it
  names when the phone holds it (an order's through its visit, `patientVia`; an alert's its own), else under the
  patient the notice names; the differential compared every such notice (item 1).
- The schema step (item 3; probes-b/schema_step_probe_test.dart, 2 cases, pass: schema_step_probe.out): a
  real version 4 file and a real version 5 file, each made by its own commit's `LocalDatabase.open`
  (probes-b/old/local_db_v4.dart is 753cae7^'s, local_db_v5.dart is 6eeb9c4's: encrypted with the phone's
  key), holding a visit, a note and an edit as this app's store writes them (and in the v5 file a change
  backing off: `stuck` 1, `stuck_on` `otherHash`, `retry_at` due), open in this app as version 6 with
  every outbox column of every row kept (a v4 file's new columns at their defaults), `kv` unchanged,
  `team_index` empty and an empty `inventory_bundle` (`id`, `body_json`, `downloaded_at`: no column for a
  patient); the kept work then syncs on receipts naming its own hashes. The v1 to v5 steps are unchanged
  by I1b (git diff: `_v6`, the version and one `migrate` line only).
- Against the real API (item 4; probes-b/live_orders_probe_test.dart run by zz-live-probe.sh, a copy of
  tools/live-sync.sh running only it, under the lock, on the seeded sineobex_e2e: live-probe.out, exit 0). A
  phone signed in as the demo clinician made, offline, a visit, an order of 2 Demo: Rain poncho from the Demo:
  Outreach backpack (`labResult: ''`) and its void, an order of 1 kept, a safety alert and its end, and a marked
  clinical alert; then a second push voided the kept order:
  - the phone read `voided` and `ended` before the push; the first push confirmed all 7 changes and the second
    its 1, and the outbox emptied only on them (the engine lets a change go only on a receipt naming its hash);
  - read back through `POST /v1/sync/records` by the author, the demo resident and the demo Program Admin: each
    order `voided` at version 2 with its void at field version 1, the void's reason to the author and the
    Program Admin and `{}` to the resident; `labResult` null, `flags` [], `clockVerified` true, `orderedAt` not
    after `createdAt`; the ended alert `ended` at version 2 with its reason to all three; the marked alert
    `active` at version 1 with `ended` null at field version 0, shown to its author and to the two readers
    with the sensitive projection; none missing. Opening each from the server put it on the phone `voided` or
    `ended`. These are the answers the test server gives but for B-2's version;
  - the ledger: dispense −2, void +2, dispense −1, void +1, each at the bag, naming its order, device and
    change, clock checked, `effective_at` not after `received_at`; the line ends at 0, not carried; two
    `negative` stock alerts, each opened by a dispense and closed by its void; the two orders of the first push
    have two receipt instants, each dispense its order's and each void its own (B-6's first case);
  - the audit: `order.created`, `order.voided`, `patient_alert.created`, `patient_alert.ended`,
    `inventory.alert_opened` and `inventory.alert_closed`, and a `patient.viewed` for each record read (15:
    12 by the three readers, 3 by the phone's opens); their details hold keys and numbers only (flags, source,
    changeId, quantity, clockVerified, kind, field, version, alertKind, alertId, balance), no reason and no
    alert text.
- The test server answers every validation problem with code `invalid` where the API names Zod's
  (`custom`, `too_small`); this is the test server's rule for every entity since phase 2, and no phone
  code reads a problem's code: not I1b's.
- Names and bites (item 5): of the 54 mutations of the fake's I1b rules outside bites.json, 34 fail a parity case
  on an assertion (mutations-b.txt). Nine more are B-7. The other eleven change nothing any push can reach:
  `readsMedical`, the item's Medical mark and the marks' Medical "or" (every reader who passes the order read's
  `encounters.chart` and `patients.view` has `mayViewProblems`, so `orderVisibleTo`'s Medical tests never
  decide); the held order's value branch (its own held create names the same visit); the team checks of
  `_patientOfHeldOrder`, `_patientOfHeldAlert` and `_latestHeldCreate` and the latest-first order (one sender's
  held create per record, in one team, short of a hand-built two-team push); the void's clamp to its receipt
  (the movement writer clamps again); the millisecond floors (`_isoMs` stores milliseconds, and a comparison
  differs only inside one); a bag minimum's ID case and a bag the team does not hold (a stored order names a
  bag the team holds; preset IDs are lowercase).
- The rebase to ddde502 (I1a's second fix: the allergy check's third reading and its vectors, CI's workflow,
  tools/ci-local.sh) touches none of the files this lens reads; nothing above changes with it.

## Probes

- probes-b/zz-review-b-diff.test.ts, diff_replay_b_test.dart, compare_b.py, coverage_b.py; outputs
  compare-160.out, compare-s11.out, compare-s23.out (3 s time tolerance), compare-*-tight.out (50 ms),
  coverage-160.out; trace-160.json.gz and fake-160.json.gz.
- probes-b/cross_team_parent_probe_test.dart (B-1), order_read_snapshot_probe_test.dart (B-2).
- B-3: probes-b/held_after_reject_probe_test.dart (+ .out), held_create_case_probe_test.dart (+ .out, the earlier
  reviewer's), held_create_fix.patch; zz-review-b-diff.test.ts's `reject` branch with trace-reject.json.gz,
  fake-reject.json.gz, compare-reject.out; the `await` run: trace-await.json.gz, fake-await.json.gz,
  compare-await.out.
- B-4: probes-b/decide_helpers_probe_test.dart (+ .out).
- Item 2: probes-b/store_orders_probe_test.dart (+ .out). Item 3: probes-b/schema_step_probe_test.dart (+ .out),
  old/local_db_v4.dart, old/local_db_v5.dart.
- B-7 and item 5: probes-b/unbitten_rules_probe_test.dart (+ .out), mutations-b.txt, mut_b.py, muts1.json,
  mut-b-logs.tar.gz. B-6: probes-b/names.py (+ names.out).
- Item 4: probes-b/live_orders_probe_test.dart (the phone's side, in apps/mobile/zz_review_live/ of the worktree),
  zz-live-probe.sh (tools/live-sync.sh running only that file, then reading the ledger and the audit in
  sineobex_e2e), live-probe.out (run under the lock 02:32:19Z, exit 0).
