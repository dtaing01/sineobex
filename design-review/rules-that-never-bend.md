# Phase 6 draft design: review against the rules that never bend (DR-n)

Reviewed: `docs/design/phase-6-orders-inventory-alerts.md` (draft of Nov 14, 481 lines) at 1fe1632, in a
scratch worktree. Lens: sync safety, audit, PHI, permissions, offline, accessibility (CLAUDE.md "Rules that
never bend"; D5, D146, D40, D87, D98, D99, D136 to D149; phase 4's lifecycle rules). PRD lines are
`main.md:N` (main tab) and Build plan N. "The design" is the draft; "phase 5" is
`docs/design/phase-5-admin-configuration.md`; "lifecycle" is `docs/design/phase-4/lifecycle.md`.

Status: complete. 22 findings: 1 blocker, 12 major, 9 minor. Each was checked against the code at 1fe1632 or the PRD; DR13 by a probe in a scratch database (`<scratch>/p6/review-rules-probe/`).

## Findings

### DR1 (blocker). An order of a sensitive item is read as any order: a pregnancy test's result reaches Billing/Data, a safer-use kit the CHW preset

- **Design.** 5.3, `orderVisibleTo`: "the author always; a line a mapping suggested ... only when its note is
  readable, whatever its item; otherwise a Non-Medical item with `patients.view`; a Medical item as a Medical
  note is read (lifecycle 6.4): `patients.view` with `encounters.chart` or `billing.view_codes`". 11: "Who
  reads an order, and is a test result (a pregnancy test) a sensitive detail? | A Medical item's order is read
  as a Medical note is; there is no sensitive mark on an item, so a result is not hidden from a clinical
  reader | Counsel; Brooke and Mercy". 7: the visit read gains `orders` "with item ID and version, quantity,
  result, lot, flags and void"; it "rides in `recentVisits` too".
- **Evidence.**
  - PRD `main.md:121`: "Sensitive details, including pregnancy, are visible to Healthcare staff, Logistics and
    Program Admins ... Billing and Data does not see them." `main.md:104`: Labs record "which test was done
    and its result", naming the pregnancy test. So the PRD answers the question for its own example; it is
    not open.
  - The platform ships it: `packages/presets/data/platform.json`, `item.pregnancy_test`, category
    `order_category.labs`, `medical: true`, `result: {"type":"choice","options":["Positive","Negative"]}`;
    and Non-Medical `item.safe_smoking_kit`, `item.safer_crack_use_kit`, `item.injection_kit` (Supplies).
  - Billing/Data holds `patients.view`, `billing.view_codes`, `inventory.view`
    (`db/migrations/0002_identity_access.sql:96-97`), so `orderVisibleTo` gives it the pregnancy test's
    order and result; the CHW preset holds `patients.view` (`services/api/src/auth/permissions.ts:84-90`), so
    it gets every Non-Medical line, a safer crack use kit among them.
  - The note the same visit holds is hidden from both: `sexual_reproductive` and `harm_reduction` are
    `"sensitivity": "sensitive"` (`packages/forms/definitions/note-types/*/v1.json:7`), read only with
    `patients.view_sensitive` (lifecycle 6.4, table row 2), and the MOUD part only with a `chartMedical`
    credential too (row 3), which Logistics usually lacks; an Rx line given in that visit is still a Medical
    item that Logistics (`encounters.chart`) reads.
  - Phase 5 left this to phase 6 on purpose: BM-77, "What is given in a sensitive note is entered by hand, or
    through a bundle in phase 6"; `sensitive_path` exists because "a supply line read by inventory and billing
    roles would tell them what was found" (phase 5 4.4; D138). A bundle's or a hand-entered line has no
    `note_id`, so `orderVisibleTo` reads it by its item only.
- **Fix.** Put in 5.3, `orderVisibleTo`: "An item marked sensitive (`item.sensitive`, a new optional field of
  phase 5's item body, default false, fixed after creation as a flag's `sensitive` is, D132) is read only with
  the sensitive projection (`projectionFor(...).sensitive`: `patients.view_sensitive` with the problem list's
  keys, as a sensitive flag is, PL-23), or by its author; this comes before every other arm. The platform's
  Pregnancy test, Sexual health kit and the three safer-use kits ship with it on." Apply the same rule
  wherever an order is read (DR2, DR3), and add a sensitive switch beside "Allergy words" on phase 5's item
  form. Keep the 11 row for counsel and Brooke and Mercy, with the new default: "An item can be marked
  sensitive; its orders, results and supply-log lines are read as a sensitive note is. The platform marks the
  pregnancy test, the sexual health kit and the safer-use kits."
- **Needs a person.** Counsel, with Brooke and Mercy (which items are sensitive; whether a whole Labs category
  should be). Default to build: the above. Row: a new CO row in `docs/decisions-for-review.md` beside CO-1
  and BM-77 ("Which items' orders are sensitive details, and who reads them?"), Where: `orders/rules.ts`,
  `orders/rules.dart`, `packages/presets/src/schemas.ts`, `platform.json`.

### DR2 (major). The new read rules go in the wrong file, and the review queue and the records read would show every held order and sensitive alert

- **Design.** 6.1: "Sync read: `encounters.chart`, then `orderVisibleTo`; an order the reader may not see is
  absent." 6.2: "sync read needs `patients.view`, and a sensitive alert also `patients.view_sensitive` unless
  the reader wrote it." 13, card I1-read-rules: "`api/routes/sync.ts` (the read rule of each entity, 6.1 and
  6.2)". 6: "a sender without the key is held for a Program Admin, never refused". Nothing names the review
  queue.
- **Evidence.**
  - The one copy is `services/api/src/sync/read-rules.ts` (`readNeed`, `readsRecord`; its header: "the sync
    read refuses a request by it (routes/sync.ts requireRead), the review queue hides a held change by it
    (review.ts shownChange), and a value sent back to a phone holds nothing by it (apply.ts fieldForAnswer)").
    `routes/sync.ts:4` only imports `readNeed`.
  - `services/api/src/sync/review.ts:263-303`, `shownChange`: after `readsEntity`, an entity with no case
    falls to `default: return shown;` (`:301`), so a held order's value (item, quantity, result, override reason) and a
    held sensitive alert's text go to any reviewer with `patients.view`.
  - `review.ts:804-863`, `fetchRecords`' `asRead`: `default: return record;` (`:861`), so `/v1/sync/records` returns
    any order or sensitive alert to whoever passes `readNeed` (for `patient_alert`, `patients.view`).
  - D87: "The review queue shows a held change's value only to a reviewer who may read it, by the sync read's
    rules"; D99: one copy of each read rule; D145 and CO-15: a held change of a hidden thing may need to be
    left out, not listed without its value.
  - A held change lets the phone go of it (`apply.ts:549`, `hold`: "tells the phone it may let go of it"), so a held order has no movement until
    an accept, and the design does not say what an accept or a reject does to stock or who is told (phase 5
    6.2 tells a held flag change's sender with `flag_change_not_applied`).
- **Fix.** Replace I1-read-rules' files with `api/sync/read-rules.ts` (`readNeed`: `encounter_order` needs
  `encounters.chart`; `readsRecord` gains `encounter_order` through `orderVisibleTo` and `patient_alert`
  through one `patientAlertShown`) and `api/sync/review.ts` (`shownChange` and `asRead` gain both cases;
  `leftOut` gains a held sensitive alert and a held sensitive item's order, or they are listed without their
  value, as CO-15 decides). Add to 6.1: "A held order writes no movement. An accept applies it as a push
  would, its movement and `alertEffect` in the accept's transaction, dated by the order's own time; a reject
  writes none, and its sender gets `order_not_applied` (a notice kind with no text, as D89's). Its void, held
  behind it, follows it." Add the same to the fake's list in 6.3 (the notice's shape). In 7, the same rule for
  the last read of an order: "`GET /v1/team/orders-to-review` lists only the orders `orderVisibleTo` gives the
  caller", since a row's flags alone (`allergy_unchecked`) tell that a medication met the patient's allergy.
- **Needs a person.** Only for the left-out choice: counsel's CO-15 (extend its row to sensitive alerts and
  sensitive items' orders). Default: left out, as D145 leaves a hidden flag's change out.

### DR3 (major). The supply log reads an order by a rule of its own, and its audit event names no patient

- **Design.** 7: "`GET /v1/inventory/movements` | `inventory.view` | filters ..., keyset pages → the supply
  log. `encounterId` only for a caller with `patients.view` | | `inventory.log_viewed` when encounter IDs were
  returned". 9: "The supply log is `stock_movements` itself".
- **Evidence.**
  - `inventory.view` is held by all four standard roles (`0002_identity_access.sql:88-97`); Billing/Data and
    Healthcare Staff hold `patients.view` too. A `dispense` row with its `encounterId` tells "this visit was
    given this item" to a reader `orderVisibleTo` refuses the order to: a custom role with `inventory.view` and
    `patients.view` but neither `encounters.chart` nor `billing.view_codes` (a Medical item), anyone without
    the sensitive projection (DR1's items), anyone a mapped line's note is hidden from. That is a fourth read
    of an order beside the visit read, `recentVisits` and the sync read, with its own rule (D99).
  - A patient's access report finds an event by `patient_id` or `details.patientIds` only
    (`services/api/src/routes/audit-log.ts:126-129`). An event that names encounter IDs puts nothing in it.
- **Fix.** In 7: "A movement's `encounterId` (and its order) is returned only where `orderVisibleTo` gives
  the caller that order; otherwise the line is shown without them. When any is returned the route writes
  `inventory.log_viewed {patientIds, count}` in its transaction, naming every patient whose visit it showed
  (D33's shape, as `order.review_viewed`)." Add a test: the supply log, as Billing/Data, lists the pregnancy
  test's line with no encounter.
- **Needs a person.** No (DR1's row covers which items are sensitive).

### DR4 (major). Patient alerts are put in the chart's `_chart` field, so a teammate's alert cannot be ended offline, and the author's own sensitive alert vanishes after it syncs

- **Design.** 6.4: "Patient alerts | The chart answer's `alerts`, in the patient record's `_chart` field (D44;
  `chart_cache.dart` gains the key), plus the phone's own unsynced alerts". 5.5: "ending one with a reason
  ... work[s] offline". 7: the chart answer's `alerts`: "a sensitive one is absent without
  `patients.view_sensitive`", where 5.5 and 6.2 say "unless the reader holds `patients.view_sensitive` or
  wrote it".
- **Evidence.**
  - `apps/mobile/lib/patients/chart_cache.dart:16-21`: "A chart's records go into the store's `records` and
    `fields` ..., so an offline edit carries real field versions. What a chart says beyond its records ...
    rides in the patient record as the server-only field". `_chart` is version 0 and never set by the phone
    (`:23-25`). `:209` imports aliases, allergies, problems and flag changes as records; D139 has flag changes
    arrive as records "so it can be marked entered in error offline". `patient_alert` is a synced record with
    a settable `ended` (6.2): a set needs the record and its field version in the store.
  - Three statements of the sensitive rule (5.5, 6.2, 7) differ on the author; the chart answer is what fills
    the phone, so an author without `patients.view_sensitive` loses their own alert at the next refresh once
    its local copy is confirmed and purged (D99).
- **Fix.** In 6.4: "Patient alerts | The chart answer's `alerts`, record snapshots imported with
  `importServerRecord` as flag changes are, their ids kept in `_chart` as `alertIds` | `records`, filed under
  the patient | With the chart; one made here, never before its own hash-confirmed receipt". In 7: "active and
  ended alerts, as record snapshots, by `patientAlertShown` (read-rules.ts): a sensitive one only to a reader
  with the sensitive projection or its author". One function, used by the chart, the sync read, the records
  read, the review queue (DR2) and `chartBanners`' `canSeeSensitive` input; I5-chart-cache keeps `alertIds`,
  not alerts.
- **Needs a person.** No.

### DR5 (major). A count taken while a phone still holds unsynced dispenses counts them twice when they arrive

- **Design.** 3.10: "Counting is online only. A recount is the one stock change that is not a sum. The
  server works out its difference under the team lock". 5.2: `setup_count` and `recount`: "counted − current
  sum". 3.1: "Every stock change is one immutable row with a signed quantity. Two phones offline cannot
  conflict".
- **Evidence.** Sums commute; a count does not. A bag back from a run at 16:00 is counted in the portal at
  17:00 (5 in hand), while a phone that dispensed 1 from it at 15:00 syncs at 18:00. The count wrote
  `5 − sum` without that −1, then the −1 lands: the balance reads 4 for a bag holding 5, and can open a false
  `below_minimum` or `negative` alert. The orders' times are trusted (clock pause, D35: "Clock pause: follows
  encounters", 6.1), so the server can tell. The PRD makes counts routine: "Each bag is counted once when it's
  set up", "Admins can require a periodic recount" (`main.md:474-475`). The tests in 10 hold only the
  two-phones case.
- **Fix.** Add to 5.2: "A count records when it was taken (`counted_at`, the server's time). A `dispense` or
  `void` that arrives after a count of its item at its location, dated before that count, is stored as sent
  and followed in the same transaction by a `count_absorbed` movement of the opposite quantity, which names it
  (`absorbs_movement_id`): the count already held it. `alertEffect` runs on the net change." Add the reason to
  4.2's list, a vector in `stock-rules.json`, a test (count, then a late dispense dated before it: balance
  unchanged, the log shows both), and the same rule in the fake's ledger (6.3).
- **Needs a person.** No.

### DR6 (major). A Program Admin or Logistics on the run is pushed the stock alert at once, and an order with no outing opens an alert every manager's phone shows mid-run

- **Design.** 3.8: "The phone shows no counts and no stock warnings ... That is how 'no alert during the run'
  holds for everyone, the lead included". 11: "Is an admin on the run pushed at once? | Only the lead's push is
  held; others with `inventory.manage` get it at once | Brooke and Mercy". 4.3 and 6.1: `outingId` "Stored
  null when the server does not know it"; 5.3: phone surface `(hasInventoryManage or isLead) and (not
  hasOuting or outingOver)`; 6.4: "A phone with no field bundle ... `pickLocation` returns team stock".
- **Evidence.**
  - PRD `main.md:126`: "The field user sees no alert during the run". Logistics runs routes in Field mode
    (`main.md:956`: "Field mode: their own route, kit check, charting, the same as Healthcare Staff";
    `main.md:968`), and holds `inventory.manage` (`0002_identity_access.sql:90-92`); a Program Admin holds
    every key. Either, dispensing on the run, gets "Supplies to review" on the lock screen, while their Home
    tile (`stockAlerts`, the phone surface) says 0 for the same alert: the push and the list disagree.
  - The server knows which outing a bag is on (`bag_outing_bags`, unique `(location_id, service_date)`, 4.1),
    yet takes the outing only from the phone. An order sent with `outingId` null (no field bundle, a stale
    one, or team stock) opens an alert with no outing, which `alertVisibleTo` shows at once on the phone of
    every `inventory.manage` holder, the one on the run included.
  - Recipients are fixed when the outbox row is written (7, `queuePush`), while who may see an alert "is
    worked out when it is read" (3.7): a role lowered before the drain still gets the push.
  - "Today" has no time zone. 6.4's field bundle holds "Today's and tomorrow's outings", and a team has no
    zone (`sineobex.teams`, `0002_identity_access.sql`, has none; phase 4's handoff takes the phone's zone as
    a query value, D99). Worked out on the server's UTC date, an evening run in California (after 16:00, past
    UTC midnight) gets a bundle without its own outing: "No bags set for today", orders from team stock, and
    alerts with no outing, the case above.
- **Fix.** In 4.2 and 6.1: "A movement's outing, and so its alert's, is the outing that holds its bag and whose
  window holds the order's time (from its service date's UTC midnight to 36 hours after, `outingOver`'s
  window; the latest if two do), whatever the phone sent; for team stock, the order's `outingId` when the team
  holds it." In 6.4: "The field bundle holds the outings of the server's UTC date and the day either side; the
  phone shows those of its own local date." In 7: "`queuePush` holds every recipient's push of an alert opened on an outing until
  `outingOver` (`not_before`), the push being the phone surface; the portal shows it at once to
  `inventory.view`. `drainPush` asks `alertVisibleTo` again for each row before it sends, and drops a row it
  no longer allows." Change the 11 row's default to "Every push of an alert opened on an outing waits for the
  run to end; the portal shows it at once", and test it (10, step 6: no outbox row is due before the run ends).
- **Needs a person.** Brooke and Mercy (the 11 row "Is an admin on the run pushed at once?"). Default to
  build: held for everyone, as above. Row: a BM row in `docs/decisions-for-review.md` when the phase closes,
  Where `api/push/outbox.ts`, `api/inventory/rules.ts`.

### DR7 (major). Phase 5's leftovers for phase 6's first unit are not in it, and nothing new names its team in its own SQL

- **Design.** 4: "each with the team policy block of `0009_patients.sql` 484-488". 13: I1 is "schema, rules
  and sync". The draft never names D146, row-level security beyond the policy block, or plan risks 11 to 16
  (it was written on Nov 14; they were added when phase 5 closed today).
- **Evidence.**
  - D146: "Every read and write of the review queue and the devices list names its team in its own SQL;
    row-level security stays the second line. ... phase 6's first unit": "the synced entities' loads by id,
    since phase 2; the sync records read (`fetchRecords` never compares a record's team); flags.ts's id check;
    `requestWipe`". Plan risk 13 repeats it, with the harness in
    `services/api/test/sync.test.ts:2259` ("on a connection that bypasses row-level security").
  - The interface the new entities copy has no team: `EntityRules.load(tx, id, lock)`
    (`services/api/src/sync/records.ts:833`); `entities/allergy.ts:136-142` reads
    `where id = ${id}` alone. `fetchRecords` loads `RULES[ref.entity].load(tx, ref.id, false)`
    (`review.ts:772`). Two new entities and fifteen new routes would be built the same way.
  - Plan risk 16 (a held answer naming another hash holds back every later push, D147) is a queue that stops
    in all but name; its remedy is also phase 6's first unit. Risks 14 and 15 are accessibility (DR12); 11 and
    12 are CI.
- **Fix.** Add a unit I0 before I1, alone, CI green: "Plan risks 11 to 16: D146's sweep (each entity's load
  takes the team, `fetchRecords` compares it, flags.ts's id check, `requestWipe`), tested on the bypass
  harness; risk 16's remedy (past a threshold the change shows in Needs attention as a sync fault, still
  unconfirmed, and the backoff is kept to that change alone), with its phone test; risk 14's table rule on the
  pages it lists; the CI split of risks 11 and 12." Add to 4 and 7: "Every new query names `team_id` in its
  own SQL, the `stock_balances` and `stock_alerts` writes and reads, `ensureLocation`, the supply log, the
  field bundle, the outbox drain and every load by id among them; row-level security is the second line
  (D5, D146). Each route's test runs once on the bypass harness."
- **Needs a person.** No.

### DR8 (major). Audit details name sensitive things the chain can never redact

- **Design.** 9: "`patient_alert.created`, `.ended` | ... | `kind`, `sensitive` (never the text)";
  "`order.created`, `order.voided` | ... | `changeId`, `itemId`, `quantity`, `locationId`, `source`; patient ID
  in the event's own column"; `order.allergy_override` and `order.flagged` carry `itemId` too.
- **Evidence.**
  - CO-14 (`docs/decisions-for-review.md:210`), phase 5's answer for flags: "a flag change's two events carry
    its tier ..., never its flag, for any flag; a refusal over a hidden flag is logged ... naming no flag and
    no sensitivity", because "A custom role that holds team.view_audit without patients.view_sensitive can
    still tell which of a patient's flag changes are of a sensitive flag". D41: "the chain is permanent and
    can't be redacted"; D136: "a flag change's audit event names the flag only when it is not sensitive".
  - `sensitive: true` on `patient_alert.created` tells such a reader the patient has a sensitive alert (the
    PRD's examples are TB and HIV status, `main.md:498`); `itemId` on `order.created` names
    `item.pregnancy_test` or a safer-use kit beside the patient (DR1). The alert's own sync read hides it,
    so the event names it by its absence too, CO-14's case exactly.
- **Fix.** In 9: "`patient_alert.created`, `.ended`: `kind` only (never the text, never whether it is
  sensitive). `order.*`: the order's ID, `changeId`, `quantity`, `locationId`, `source` and the flags, never the
  item, for any item; the item is in the order's row, read by `orderVisibleTo`." Extend the I7-phi-pins scan
  to these keys.
- **Needs a person.** Counsel (CO-14's row: add patient alerts and orders to its question). Default: as
  above.

### DR9 (major). Which version of the item the server judges an order by is unsaid, and the head would refuse a result the phone recorded correctly

- **Design.** 5.3: "`orderProblem(value, item)` → null or `result_invalid`: ... an option the item does not
  have"; 6.1: "`orderProblem` returns `result_invalid` | Refused `validation` ... The fix: **Enter the result
  again**"; "The item ... is archived or at an older version ... `accepted` (phase 5 6.4)"; 5.4: "The same two
  functions over the server's allergies". None names the version read.
- **Evidence.**
  - Phase 5 4.4: an item's `unit` and `result.type` are fixed, so the options and the category can change
    ("`categoryId` may change", "an item may move between a supply and a medication category"). Phase 5 6.4:
    "An order or a dispense line (phase 6) | `item_id`, `item_version`; for a lab, the result | Accepted".
  - Judged by the head, an order whose option an admin has since renamed is refused, and the phone, offline
    with its old presets, can only offer the old options again: a refusal the worker cannot fix (D59), which
    also holds back the dispense's movement. Judged by the head, `mayOrderItem` would also flag a supply that
    became a medication after the phone's copy, for a choice the person could not see.
- **Fix.** In 5.3 and 6.1: "`orderProblem` and `mayOrderItem` read the item, and its category's behaviour, at
  the version the order names (`item_version`), as phase 5 6.4 accepts it; a version the team does not hold
  is `preset_error`. The allergy re-check reads the item's current `allergenTerms` (a term added since the
  phone's copy is what the re-check is for), and only ever flags." Add vectors for an option removed since the
  order's version (accepted) and a term added since (flagged).
- **Needs a person.** No.

### DR10 (major). An order that names a note does not wait for that note

- **Design.** 6.1: "`noteId` (with `mapId` exactly, a note of the same visit) ... Parent: the encounter
  (missing: held as `encounter_missing`, as today)". 6.1's table has no row for a `noteId` the server does not
  hold.
- **Evidence.** Parents are what each entity declares, on both sides: the phone holds a change behind the
  records `parents` names (`apps/mobile/lib/sync/entities.dart:907`, an addendum's `(entityNote,
  v['noteId'])`; `:933`, a correction's note and sign-off), and the server refuses a missing parent as
  `stale_reference` (`services/api/src/sync/apply.ts:642-643`) or holds it behind the sender's own held create (`:534-545`,
  `heldCreate`). A mapped line is made from a note's answers, so its note's create goes first; when that create
  is refused (`unknown_note_type`, `medical_note_needs_patient`) or held, the order goes on alone and meets a
  note the server does not have: an answer no table row gives, or a foreign key fault stored as
  `server_constraint`, neither with a fix, and the line's read rule (`fromNote`) has no note to read by.
- **Fix.** In 6.1: "Parents: the encounter, and the note when `noteId` is set (missing: `stale_reference`
  `encounter_note_missing`, or held behind the sender's own held create, as today); the phone holds the order
  behind them." Add the row to the table, the case to 6.3's mirror list and a test: a refused note create
  holds its mapped order, and the order goes once the note is fixed.
- **Needs a person.** No.

### DR11 (major). The phone's hard stop could read the team index's allergies and miss one recorded on this phone minutes earlier

- **Design.** 3.6: "The phone runs it on the allergies it holds (chart or team index)". 10: "The hard stop
  fires from team-index allergies with no chart downloaded". 5.4: "Allergies marked entered in error never
  match."
- **Evidence.** The phone has two readings of a patient's allergies. A search row reads the index entry's
  own list, with nothing of this phone's (`apps/mobile/lib/patients/team_index.dart:239-240`,
  `listOf('allergies')`). The profile reads the store's allergy records of the patient's group, those the
  chart or the opened index entry lists plus this phone's own (`origin == 'local'`), with their Entered in error
  marks (`apps/mobile/lib/patients/patient_repository.dart:540-557`). An allergy recorded at this visit offline
  ("allergic to penicillin"), then an amoxicillin order, is in the second and not the first; one marked entered
  in error here is the reverse. The server would only flag it later (`allergy_unchecked`), after the drug was
  given. PRD `main.md:497`: the hard stop "Blocks the action until acknowledged with a reason".
- **Fix.** In 5.4, "On the phone": "`allergyMatches` reads the patient's `AllergyView` list, the one the
  profile's badge is drawn from: the group's allergy records the chart or the index entry lists, plus this
  phone's own, confirmed or not, less any marked entered in error, here or on the server. Opening a patient from
  the index imports its allergies as records first (`importIndexEntry`), so an off-route patient is checked the
  same way." Add a widget test: an allergy added offline in the visit stops the next order of a matching item.
- **Needs a person.** No.

### DR12 (major). Every way out of the hard stop other than "Record and give" must order nothing, and the design names only two

- **Design.** 8.3: "Full screen, not dismissible by tapping outside | Title 'Allergy warning'. ... Buttons
  'Choose something else' and 'Give anyway'. 'Give anyway' opens 'Why is it safe to give?' (3 characters at
  least), then 'Record and give'". 10: "widget test: no order is created until a reason is recorded".
- **Evidence.**
  - D125: every modal route that shows a chart detail "closes as its Cancel would" when the store freezes
    (auto-lock, five minutes idle, `main.md:600`), held by `apps/mobile/test/security/dialog_gates_test.dart`.
    The stop names the patient's allergy, so it closes on a freeze; the system back gesture, Escape on a
    keyboard and a screen reader's dismiss gesture close a route too. A flow that reads anything but an
    explicit give as "not stopped" (a route popped with no result) orders the drug with no reason.
  - The stop is the one blocking safety interaction in the phase (`main.md:493-497`); the design says nothing of
    where focus goes, what a screen reader hears first, or which button is the default, and the
    accessibility record's standard for every new phone screen is "Day, Night run and High contrast with the
    guideline matchers, at 200% text with no overflow, and on a 320 px wide phone"
    (`docs/compliance/accessibility.md`, "What CI checks").
- **Fix.** In 8.3: "Only 'Record and give', with a reason of 3 characters or more, places the order. Every
  other way out, 'Choose something else', the back gesture, Escape, a screen reader's dismiss, the store
  freezing and the app going to the background, places nothing and returns to the list, the bundle's other
  lines unordered too. The stop is a full-screen route under the screen's freeze gate, and the reason sheet a
  gated `askReason` (D125). On open, focus goes to the title, announced with the allergy and the item; 'Choose
  something else' comes first in reading order and is the default; no button is preselected for Give." In 10:
  "The hard stop: each way out above, in a widget test, creates no order; the stop and its reason sheet run in
  the three themes at 200% text and at 320 px with the guideline matchers."
- **Needs a person.** No (the words stay Brooke and Mercy's, 11).

### DR13 (major). The push outbox's one-column unique key makes a person on two teams stop a phone's queue

- **Design.** 4.5: "`push_outbox` | `user_id`, `message_key` text, `count` integer, `not_before`, ...,
  `dedupe_key` text unique". 7: "`queuePush` (one outbox row per recipient, same transaction as the alert,
  `dedupe_key` = user + message + hour, so a burst is one push with a count)". 4: every table carries `team_id`
  and the team policy.
- **Evidence.** One login holds several teams (plan phase 1, "memberships (one login, several teams)"). Two
  teams' alerts for one manager in the same hour give the same key. Probed in a scratch database with the
  design's shape (a team policy `using` and `with check`, a non-owner role as the API is, D5;
  `<scratch>/p6/review-rules-probe/outbox-rls.sql` and `<scratch>/p6/review-rules-probe/outbox-rls-app.sql`), the second team's write:
  - `on conflict (dedupe_key) do update` raises `ERROR: 42501: new row violates row-level security policy
    (USING expression)`. `applyInSavepoint` turns only `DefinitionError` and class 23 into a stored rejection
    and rethrows the rest (`services/api/src/sync/apply.ts:391-410`), so the order's change aborts its push at
    every retry, and the phone sends it first each time (D42): the queue stops for good.
  - a plain insert raises `23505`, stored as `server_constraint`: the order is rolled back and refused with no
    fix.
  - `on conflict do nothing` drops the second team's push without a word.
- **Fix.** In 4.5: "`dedupe_key` text, unique with `team_id` (`unique (team_id, dedupe_key)`); the key is
  team + user + message + hour." In 7: "`queuePush`'s conflict target is `(team_id, dedupe_key)`." Add a DB
  test: one user, two teams, one hour, two rows. Check every other new unique key the same way (each new
  unique index leads with `team_id`).
- **Needs a person.** No.

### DR14 (minor). `preset_error` catches a throw in TypeScript, not a SQL cast, which still stops the push

- **Design.** 6: "a throw while reading a preset body or running a check is caught and stored as `validation`,
  `preset_error`, so no fault here stops a queue."
- **Evidence.** `apply.ts:391-410` catches `DefinitionError` and class 23 only; a cast of a body in SQL (class
  22, `invalid_text_representation`) aborts the push. Phase 5 reads bodies without casts for that reason:
  "Sensitive is read without a cast: a cast of a body no writer leaves would fail with class 22, which stops a
  push at every retry" (`services/api/src/sync/read-rules.ts:66-71`). The movement code reads a bag's
  `minimums` and an item's `result` from jsonb.
- **Fix.** In 6: "Bodies are read as jsonb with no SQL cast and parsed with the presets package's schemas in
  TypeScript; a parse failure or a throw in a rule raises `DefinitionError` (or an error `applyInSavepoint`
  catches beside it), stored as `preset_error`." Add `preset_error` to 8.8's sentences, with the card's words
  ("This order can't be sent from this phone. Tell a Program Admin.") and no fix button, as D121's type listed
  at no version.
- **Needs a person.** No.

### DR15 (minor). "Program Admin" is read a third way, and the count's second key is refused after a read

- **Design.** 5.2: "`recount` (a correction) | `inventory.manage` and `team.manage_presets` (Program Admin, not
  Logistics: PRD main 961)". 7: "`POST /v1/inventory/counts` | `inventory.manage`; a count of a set-up location
  also `team.manage_presets`". 11: alerts' "Program Admin and Logistics" are "Everyone holding
  `inventory.manage`".
- **Evidence.** PL-19 (`docs/decisions-for-review.md:90`): "Who counts as a Program Admin ...? a holder of
  `team.manage_users`, as phase 4's assign reads it ... phase 3's ID link notice (TM-35) and phase 4's assign
  read it the same way"; Home's team counts use it too (`services/api/src/encounters/counts.ts:55`).
  `inventory.manage`'s own words are "Restock bags, move stock and record recounts"
  (`services/api/src/auth/permissions.ts:30`), and PRD `main.md:966` leaves Logistics' corrections open. The
  second key is decided after the location is read; a 403 thrown in that transaction rolls its
  `access.denied` back, which is why `require` logs in a transaction of its own
  (`services/api/src/auth/context.ts:231-235`).
- **Fix.** In 5.2 and 7: "A correction needs `inventory.manage` and `team.manage_users`, PL-19's Program Admin"
  (or keep `team.manage_presets` and say why, in a row). "The route reads the location's set-up state, and
  when the second key is missing ends that transaction and logs `access.denied {permission, route}` in its own,
  as `require` does."
- **Needs a person.** The project lead. Default: PL-19's reading. Row: a PL row beside PL-19, "Who may
  correct a count, with no new keys?", with PRD `main.md:966`'s question for Logistics.

### DR16 (minor). A void's reason, often written about another patient, goes to every reader of the order

- **Design.** 6.1: "One settable field: `voided` (`{reason}`, class `set_once`, the `Retraction` shape of
  `values.ts`)". 8.5: "'Remove' asks 'Why remove it?'".
- **Evidence.** The commonest void is a line charted on the wrong patient. PL-18 (`decisions-for-review.md:89`)
  settled that case for flags: "its reasons are shown only to its author and Program Admins: a reason written
  about one patient is kept from the readers of another's chart" (`read-rules.ts:108-135`,
  `flagChangeShown`). The draft leaves a void's reason in the order, read by `orderVisibleTo`.
- **Fix.** In 5.3, `orderVisibleTo`: "a voided order's reason only to its author and PL-19's Program Admin;
  others read it voided, with no reason (the key left out, as `flagChangeShown` leaves it)". Add a vector.
- **Needs a person.** The project lead (PL-18's row: extend it to voided orders). Default: as above.

### DR17 (minor). The override reason is kept out of the audit log, as it must be, but no read shows it either

- **Design.** 5.4: "'Give anyway' needs a reason and stores `allergyOverride {allergyIds, reason}` on the
  order"; 9: `order.allergy_override` carries "`reasonLength` (never the reason)"; 7: the visit read's orders
  carry "item ID and version, quantity, result, lot, flags and void"; `orders-to-review`: "IDs, flags, author,
  time".
- **Evidence.** Build plan 97: "Allergy hard stop with an alternative and a logged override". With the reason
  in none of the reads the portal uses, the reviewer of an override (11: "the author and `team.view_audit` are
  told") cannot read why it was given.
- **Fix.** In 7: "The visit read's orders carry `allergyOverride` (the allergy IDs and the reason) to each
  reader `orderVisibleTo` gives the order; `orders-to-review` and the audit log never carry the reason."
- **Needs a person.** No.

### DR18 (minor). What can change after an order is stored is said two ways

- **Design.** 4.3: "Only the void columns and `review_flags` change after insert." 5.4: `unchecked` is "stored
  with the flag `allergy_unchecked`". 8.5: "An allergy to this was recorded after it was given."
- **Evidence.** Every flag of 5.4 and 6.1 is set when the order is stored; nothing names a later change to
  `review_flags`, how it would reach the phone (a server-only change bumps no field version the sync read
  sends), or who is told. 8.5's sentence describes the one case the flags do not catch (an allergy that
  reaches the server after the order).
- **Fix.** In 4.3: "`review_flags` is set once, when the order is stored; only the void columns change after."
  In 8.5: "An allergy to this was on the chart when it was given, but not on this phone. Tell the clinician in
  charge." (words for Brooke and Mercy, 11).
- **Needs a person.** Brooke and Mercy, for the words only.

### DR19 (minor). Push tokens outlive the person who registered them

- **Design.** 4.5: "`device_push_tokens` | `device_id` (primary key ...), `user_id`, ... Deleted when the device
  is wiped or the user removed". 7: `PUT` and `DELETE /v1/devices/{deviceId}/push-token`, audit
  `push.token_registered`.
- **Evidence.** "Each user and team gets its own device ID" (`apps/mobile/lib/sync/device_identity.dart:13-18`;
  the server's row, `services/api/src/sync/devices.ts:77-84`), and nothing ends a row at sign-out. A phone passed
  to the next person registers the same provider token under that person's row while the first person's row
  keeps it, so the first person's pushes reach a phone someone else now carries; a sign-out or Log out anyway is
  neither a wipe nor a removal. D33: audit details carry "never ... tokens".
- **Fix.** In 4.5 and 7: "A token is unique within the team (`unique (team_id, token)`): registering it
  deletes the team's other rows that hold it. The phone deletes its token at every sign-out, Log out anyway
  included, and at a team switch. The drain sends only to an active device of an active member.
  `push.token_registered` names the device and the platform, never the token."
- **Needs a person.** No.

### DR20 (minor). The phone test server's list leaves out holds, team checks and the new notices

- **Design.** 6.3 lists what the fake mirrors: the schemas, the three problems, the three flags, the allergy
  re-check, the ledger, alerts, `voided`, "the read rule of each entity", `orders` in the visit read, the field
  bundle, "no stock detail in any receipt".
- **Evidence.** D52 pins each mirrored rule to the API. Phase 5 6.3 added, after its reviews, that the fake
  "keeps every read to the team, as the API's own team filter and row-level security do" (review findings S3,
  VS5). The draft's own rules the fake would also meet on the phone: a missing key held for review, the
  encounter and (DR10) the note as parents, `preset_error` (DR14), `change_not_applied` for a void by someone
  else (6.1), `order_flagged`, the held order's notice (DR2), `stockAlerts` in `/v1/me/counts` (7), the chart
  answer's `alerts` with its sensitive rule and the author (DR4), and `patient_alert` create and `ended`.
- **Fix.** Add each to 6.3's list and to the `fake_parity_test.dart` cards (I1-fake-orders, I1-fake-alerts,
  I4-fake-reads), with the team checks of phase 5's 6.3.
- **Needs a person.** No.

### DR21 (minor). The accessibility bar is set lower than the project's, and two known gaps meet the new pages

- **Design.** 8: "Every screen is tested in Day, Night run and High contrast, at narrow width, and offline."
  10: "Each new screen in three themes at narrow width (phone golden and semantics tests; Playwright and
  axe)". 8.6: banners "one line each, icon and text, never colour alone".
- **Evidence.** The record's standard for every phone screen since phase 3 is the guideline matchers "at 200%
  text with no overflow, and on a 320 px wide phone", and for every portal page since phase 5 axe in the three
  themes, reflow at 320 px, text spacing, and no table word split (`docs/compliance/accessibility.md`, "What CI
  checks"; `apps/portal/e2e/helpers.ts:190-254`, `expectReflow`, `textSpacing`, `tableWordsSplit`,
  `expectReflowWithSpacing`). The new portal pages are tables (Inventory, a bag, the supply log, restock
  alerts, orders to review), the case of plan risk 14. The phone's focus look fails 3:1 (risk 15), and the hard
  stop is reached by focus (DR12). A banner strip "one line each" at 200% text either wraps or truncates the
  alert's words.
- **Fix.** In 8 and 10: "Each new phone screen runs its main scenario in the three themes with the guideline
  matchers, at 200% text and on a 320 px wide phone, and offline; each portal page passes axe in the three
  themes, reflows at 320 px, and passes `expectReflowWithSpacing` and `tableWordsSplit` at 640, 800 and 1024 px
  (risk 14's rule). Every new sheet and dialog that shows a chart detail is gated (D125). A banner's words wrap,
  never truncate; the strip scrolls with the chart and never covers it." Name risk 15 as open for the hard stop.
- **Needs a person.** No.

### DR22 (minor). Dispensing and the bags it deducts from are gated by different keys

- **Design.** 11: "Who may dispense? | `encounters.chart`". 7: "`GET /v1/inventory/field-bundle` |
  `inventory.view`". 6.4: the bundle comes "after each sync (an `AfterSyncRefresher`)", and without it
  "`pickLocation` returns team stock".
- **Evidence.** A custom role may hold `encounters.chart` without `inventory.view` (PRD `main.md:202`: "Any
  combination of the existing permissions"). Its phone gets no field bundle, so every order it places deducts
  from team stock while the bag in hand never moves, and the bag's alerts never open. Asked after every sync,
  the refused request is logged as `access.denied` each time (`context.ts:231-235`, D98), filling that
  person's audit trail with refusals of a request the phone made on its own.
- **Fix.** In 7: "`GET /v1/inventory/field-bundle` | `encounters.chart` or `inventory.view` (it names bags and
  whether each item is in one, no number)". In 6.4: "The refresher runs only for a role that may read it."
- **Needs a person.** No.

## Checked and found sound

Sync safety
- A count is a sum of immutable signed rows with no floor, so two phones offline cannot conflict and −2 is
  arithmetic: 3.1, 4.2 (append-only trigger, quantity −9999 to 9999, "No check that a sum stays above 0"),
  10's two-phones test ("sync in either order: balance −1, one open alert"); PRD `main.md:126`.
- The order and its deduction are one synced record, and a replay moves stock once: 3.2; 4.2's unique
  (`order_id`, `reason`); 6.1 "The same change again | The stored receipt".
- Data leaves the phone only after a hash-confirmed receipt: 6.4 "Own orders ... after a hash-confirmed receipt
  (D23)"; 10 step 4 and "kill the app before sync"; the generic receipt path stores and replays the hash
  (`apply.ts`, `storeReceipt`; D147).
- No judgment rule refuses; each refusal has its fix and the queue continues: 3.3, 6.1, 10 ("Each problem of
  6.1 is settled by its store call and the queue continues"); D59; lifecycle 4.1 (apart from DR9, DR13, DR14).
- What is created once: orders (create, then `voided` set once), movements (append-only), stock alerts (only
  `closed_*`), patient alerts (`ended` set once), outings (`ended_*` once): 4.1 to 4.4, 6.1, 6.2 (apart from DR18).
- Every change takes the team lock, and every online writer takes it first: 6, 7; `locks.ts:13-19`; D32, D51.
- Nothing new is on the team index, so nothing moves its counter: 6.4 adds `inventory_bundle` and chart data
  only; the index's shape is unchanged (`IndexEntry`, `services/api/src/patients/schemas.ts:767-800`).
- The test server grows a ledger and its parity tests in the first unit, not later: 6.3, 12 risk 8 (apart from
  DR20's gaps).

Audit
- Every action's event is in its change's transaction, and a forced audit failure leaves no order, movement or
  alert row: 9, 10; `records.ts` `storeCreate` writes the audit inside the change.
- Events carry IDs, counts and codes, never an override reason, an alert's text or a result: 9 (D33), with
  `reasonLength` for the override (apart from DR8's `sensitive` and `itemId`).
- The online refusals are the standard logged 403 or an unlogged code a person at a desk can fix, none reaching a
  phone's queue: 7; D98; `context.ts:231-257` (apart from DR15's conditional key).
- Home's new number names no patient and logs nothing: 7, 9; `encounters/counts.ts:6-12` (D99).
- Reading the orders to review names its patients: 7, `order.review_viewed (patientIds)`; the audit search finds
  `details.patientIds` (`audit-log.ts:128`).

PHI
- Push text is a fixed list, the payload is `{title, body}`, and the outbox has no column that could hold a name,
  an item or free text, pinned by a schema test: 3.12, 4.5, 9, 10; PRD `main.md:601`, `:746`.
- An override reason, an alert's text and a lab result stay in their rows, out of audit details, logs, URLs,
  page titles, notices and pushes: 9; and no new path, query or log line carries a patient ID or an item name: 7.
- A stock movement's reason is a code (`dispense`, `void`, `restock_out`, ...), so no free text reaches the
  supply log that Billing/Data reads: 4.2. If PRD `main.md:954`'s reason for a count is added, PL-14's rule
  applies: kept with the movement, never in the audit log.
- Notices are a kind and a record ID, with no text: 9; `0004_sync.sql:160-170`; lifecycle 4.10.
- D40: nothing new enters the team index or `kv`; the field bundle names bags and items, no patient; the chosen
  outing lives in memory: 6.4; D29, D46.
- A sensitive alert is absent, never blanked, for a reader without the key: 5.5, 6.2, 10 (DR4 makes it one rule).

Permissions
- No new keys: 3.13; every check in 7 and 11 names a key of `permissions.ts:12-37` (D37).
- The three alerted roles: Program Admin and Logistics exist only as standard roles
  (`0002_identity_access.sql:88-95`) and a check may only use keys, so 11 maps them to `inventory.manage`, which
  both hold, with a row for the project lead; the route lead does not exist before phase 7, so the outing's lead
  stands in (4.1, 12 risk 2).
- Restock and receive by `inventory.manage` (PRD `main.md:960-961`: Logistics records restocks); the supply log
  by `inventory.view` (PRD `main.md:201`: Billing/Data sees supply logs; DR3's rule on top); outings by
  `routes.view` and `routes.manage`; a bag's owner by `team.manage_presets`, the key that adds a bag in phase 5.
- Medical follows the item and the credential, and the server never judges the visit's kind: 3.4, 5.1; D56.
- New tables carry the team policy block, `using` and `with check`: 4; `0009_patients.sql:482-488` (D5; DR7
  adds the first line).

Offline
- The hard stop runs on the allergies the phone holds, off-route patients included, and the server checks
  again and only ever flags: 3.6, 5.4, 10; PRD `main.md:272`; the index holds active allergies with their IDs
  (`services/api/src/patients/team-index.ts:90-96`), so an override can name them (DR11 fixes the input).
- Old allergies on the phone: the server's re-check stores and flags (`allergy_unchecked`), tells the author, and
  never refuses: 5.4, 6.1.
- A record against an older or archived preset is accepted: 6.1, phase 5 6.4 (DR9 names the version read).
- Banners are computed from data the phone holds and never block; they work offline: 3.11, 5.5; PRD
  `main.md:498`, `:501` (DR4 fixes where alerts are kept).
- A phone with no field bundle still orders (team stock): 6.4 (DR6 and DR22 on what that costs).
- Orders pause with the clock (medication times), patient alerts do not: 6.1, 6.2; D35.

Accessibility
- Banners use an icon and text, never colour alone, and never block: 8.6, 5.5.
- The hard stop is not dismissed by a tap outside: 8.3 (DR12 adds the other ways out).
- Every new screen is to be tested in the three themes and offline, phone and portal: 8, 10 (DR21 raises the
  bar to the record's).

## Could not check

- Push delivery and lock-screen previews on real iOS and Android phones: no provider accounts exist (plan
  section 7); the design tests up to the sender only (12 risk 9).
- A screen reader on a device (TalkBack, VoiceOver) over the hard stop, the stepper and the banner strip: phase
  11's work; DR12 states what the widget tests can hold.
- Whether 42 CFR Part 2 applies to the team (counsel, CO-1), which decides how far DR1's sensitive items reach
  (an MOUD medication's order).
- Whether `drainPush`, run after a sync request commits, completes on the preview's Edge Function runtime once
  the answer is sent: needs the deployed runtime.
- The outbox probe (DR13) ran on Postgres 16 only; CI also runs 17. The 42501 answer to an `on conflict do update`
  over a row the policy hides is long-standing behaviour, not checked on 17 here.
- Whether the PRD's "alerted" for the Program Admin and Logistics means a push, the portal's list or both: a
  reading for the PRD-fidelity lens; DR6 holds either way.
- Outside this lens, noted only: the draft's migration numbers are stale (`db/migrations/` ends at
  `0025_note_type_origin.sql`, so 0025 is taken), and its section 2 says "Migrations stop at `0016`".
