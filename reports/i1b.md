# I1b report (phase 6, wave 4)

Worktree `/home/user/sineobex/.claude/worktrees/p6-i1b`, branch `p6/i1b`, base `6eeb9c4` (I1a's head).
Backup: `claude/p6-wip-i1b`.

## Commits
- 0704b81 Add the order and patient alert sync values and their vectors
- 254531e Add the one writer of stock movements
- 71bb1c1 Name the alert and the balance in a stock alert's events
- f5183aa Take an encounter's orders through sync, moving stock in the change
- 409e1b9 Take a patient's alerts through sync, ended once by anyone who charts
- 0512466 Read orders and patient alerts by their rule in every sync read
- 1febf60 Register orders and patient alerts on the phone
- 6ba2f38 Hold the field bundle in its own table and keep an order's flags from its receipt
- 070ccfc Check that a rejected void tells its sender, as a rejected order does
- ada9936 Mirror an encounter's orders in the phone's test server
- 58d14eb Mirror a patient's alerts in the phone's test server
- 1509c5f Name PL-30 in the test server without a decision marker

## Cards

### I1-wire (done)
- `services/api/src/sync/schemas.ts`: `ORDER_ENTITIES`, `PATIENT_ALERT_ENTITIES` in `ChangeEntity` and
  `RecordEntity`; `SyncResult.details` names an order's `flags`; `Notice.patientId` names
  `order_not_applied` and `patient_alert_not_applied`.
- `services/api/src/sync/entities/values.ts`: `OrderCreate`, `PatientAlertCreate`, `OVERRIDE_MAX_ALLERGIES`;
  `valueParents` for both (an order: its visit, then its note).
- `packages/contract/test-vectors/sync-values.json`: 22 valid and 45 invalid cases, astral and U+0085 ones
  among them.
- `services/api/test/contract-vectors.test.ts`: the coverage case lists both entities (one line; the
  vectors' reader).
- Departures (refinements that keep 6.1's intent; the wire refuses what 0029 refuses whatever the team
  holds, so a valid order never meets a constraint):
  - `bundleId` and `bundleVersion` both or neither (`bundle_with_version`), as `noteId` with `mapId`;
  - an override's `allergyIds` once each, compared lower-cased (`allergy_twice`);
  - `labResult` takes `''` (none given, as `orderProblem` reads it) and the store writes null;
    `lot` takes 1 to 40 (the phone sends null for none).

### I1-movements (done)
- New `services/api/src/inventory/movements.ts`: `writeMovement(tx, audit, MovementInput) → MovementWritten`
  (the one writer), `ensureLocation(tx, teamId, bagId | null)`, `MOVEMENT_REASONS`. Under the team lock
  (first statement), in the caller's transaction: location on first use (a bag only of the team's own;
  anything else throws, the caller checks `unknown_bag` first); the movement dated by its own time held to
  its receipt (`receivedAt` null = now); its outing by bag, or by recorder for team stock (`outingOf` over
  the three service dates that can hold it); a `dispense`/`void` dated before the line's last count
  followed by `count_absorbed` (its opposite, dated by the receipt, on the outing found at the receipt);
  then `alertEffect` once on the balance after both rows, closing and opening `stock_alerts` with
  `inventory.alert_closed` / `.alert_opened` events whose details are `{alertId, kind, balance}`, no patient
  and nothing of the line (71bb1c1; I3 adds `recipientCount`). Minimum:
  null for team stock, a line not carried, or `bagMinimumsOn` off; read from the bag's current version.
  A preset body that does not parse throws `DefinitionError` (a push stores `definition_error`).
- Test `services/api/test/inventory-movements.test.ts` (15 cases): location made once (bag, team stock);
  team lock first (`whileLocked`: waited, no relation held); dating held to the receipt; an item never
  held (not carried, only `negative`, whatever the minimum); the reminder with minimums on, off (closes),
  on again (a second row); a minimum raised (opens at the next movement, a recount line of 0), still under
  (no second open), lowered (closes at the next, `closed_by` is that movement); team stock negative and
  back; the events' exact shape; a late dispense absorbed (balance unchanged, `count_absorbed` row's
  quantity, names it, dated by the receipt), a later one not; a late void absorbed by a recount of 0 and
  the pair opening the reminder a raised minimum calls for, its opener the absorbing row; outings by bag,
  an evening order (20:00 Detroit) on today's run when the bag is on tomorrow's too, the named outing
  choosing among those found, team stock by recorder and none for someone on no run, a late order of an
  ended run kept on it and one after the end on none; bypass scope: another team's bag refused (no
  location made) and someone out on another team's run gives team stock on no run.
- Bites (`run-bites2.mjs`, all on an assertion): `mv-absorbs` (absorbs negated: 2/2 fail);
  `mv-member-outing-team` (member outing query without its team); `mv-location-select-team`,
  `mv-location-insert-team` (ensureLocation's two team filters); `mv-alert-event-names-item` (itemId in
  the opened event's details); `mv-lock-first` (lock after ensureLocation: relations held);
  `mv-minimums-off` (bagMinimumsOn ignored); `mv-not-carried-minimum` (minimum counted for a line not
  carried). `git diff --quiet` after each.
- Counts and restocks: the writer takes every reason but `count_absorbed`, and the test holds
  `setup_count`, `recount` (0 among them), `restock_in` and `received`. A count's per-line delta
  (`countDelta`), its `already_set_up` 409, a restock's two rows with their `pair_id` and an item no
  longer carried are I2's routes', which call `writeMovement` once a line.
- Not here: `queuePush` (I3-outbox adds its call after the alert insert).
- Departure: the absorbing row is dated by the change's receipt (the design leaves its time open); an
  alert's `opened_at` / `closed_at` are the transaction's time.

### I1-order-entity (done, f5183aa)
- New `services/api/src/sync/entities/order.ts`: `orderRules` (`encounter_order`, prefix `order`, key
  `encounters.chart`, `takesTeamLock: () => true`, `mayChange` the author or an admin's accept
  (`PLAN-OPEN (BM-94)`), `PLAN-OPEN (PL-30)` at the credential). Helpers, each naming its team in its SQL:
  `itemOf` (the body at the order's version and at the head, parsed; none held: null; a version not held or
  a body that does not parse: DefinitionError), `behaviourOf` (the category's head; none: DefinitionError),
  `holds`, `receiptOf` (the hold time of a held change, else now), `visitReceivedAt` (signedUnder's
  notBefore), `groupAllergies` (every record of the patient's merged group).
  - Create, in order: unknown_item, unknown_bag, `orderProblem` (result_invalid / result_missing),
    note_other_visit; a bundle (at its version), field map or outing the team does not hold stored null;
    `signedUnder` for the order's time, `mayOrderItem` at the order's item version; the allergy re-check over
    the group with the head's name and `allergenTerms` (`unchecked` adds `allergy_unchecked`); the flags in
    `REVIEW_FLAGS` order, written with the row. `ordered_at` = min(own time, receipt), `received_at` = the
    receipt. Then (`storeCreate`) `order.created {changeId, clockVerified, quantity, source, flags}`, and in
    `after`: notice `order_flagged` + `order.flagged {changeId, flags}` when flagged; `order.allergy_override
    {changeId, allergyIds, reasonLength}` for any override, whatever the outcome; the `dispense` (-quantity)
    through `writeMovement`. Answer details `{flags}` only when flagged, nothing of stock. IDs lower-cased.
  - `voided` (set_once, `Retraction`): `write` sets the reason, `voided_by` and `voided_at`; `order.voided`
    with writeValue's details and `{quantity, source, flags}`; `afterWrite` writes the `void` (+quantity) at the
    order's bag, item and outing, dated by `voided_at`, received at the void's receipt.
  - `load`: the row joined to its visit (team named) for the patient; `internal` carries the bag, item,
    quantity and outing the void moves.
- `services/api/src/sync/entities/index.ts`: every RULES entry is a getter, so an entity imported before the
  registry (patient.ts reaches it through patients/charts.ts) no longer leaves its entry undefined; the
  order is registered.
- Tests: new `services/api/test/sync-orders.test.ts` (25 cases): a valid order's row, dispense and event in
  one transaction (xmin), no details; credential flags (student, none: needs_ordering / needs_medical; a lab
  test not a medication) with row, answer, notice and event; the allergy re-check (unchecked, overridden with
  IDs in capitals, an override naming another allergy, clear and logged, the merged group both ways); an
  allergy entered in error passed over; a word added to the item since the phone's version flags it;
  archived item (older version), bundle, map and bag, a finished visit, unknown bundle / map / outing and a
  bundle version not held stored null, a map that is no map keeps its note; every refusal (12 values) writes
  nothing and the same record chosen again settles it (`resolved_by_change`); stale references; an order
  held behind its held visit (accept order first 409, visit, then order: approver, own time, hold time);
  an order held behind a held note that is rejected (accept 409 cannot_apply, reject, nothing written);
  definition_error for a version not held, an unparsed item body, a category not held and an unparsed
  category, the queue going on; the wire's answer; a role lowered offline held, accepted (movement then) and
  rejected (none); the author's void (row, `void` movement, event details, one transaction) and a second
  void kept in history; someone else's void held then accepted; a replay answered from the receipt, stock
  moved once, one notice; two phones in either order (same balance, one `below_minimum`); a void behind its
  refused create sent with the fix; a void held behind a held order (409, then both); a void dated never
  before its order nor after its receipt; a held order absorbed by a count taken while it waited; PL-30
  (believed time: the credential then; unverified or before the visit: now); IDs in capitals; the team lock
  first (`whileLocked`: waited, no relation held); an event that cannot be written (`order.created`,
  `.flagged`, `.allergy_override`, `inventory.alert_opened`, `order.voided`, `inventory.alert_closed`, by a
  trigger) writes nothing and leaves the change unanswered, then taken when sent again; bypass scope: another
  team's item (unknown_item), bag (unknown_bag), category (definition_error), bundle, map and outing (stored
  null), visit (encounter_missing), their stock untouched; a scan of every event and log line for item and
  bag IDs and names, reasons, results, lot, `sensitive` and `treatment`.
- New `services/api/test/sync-registry.test.ts`: imports the patient entity, then the registry; every entry
  names its entity.
- `services/api/test/sync.test.ts`: their chart holds an order (team stock); `encounter_orders`,
  `stock_locations`, `stock_movements`, `stock_balances` and `stock_alerts` join `THEIR_TABLES`; a void of their
  order joins the push that changes nothing of theirs (`record_missing`). The per-entity `it.each` covers the
  order.
- `docs/decisions-for-review.md`: PL-30 and BM-94's Where cells name `services/api/src/sync/entities/order.ts`.
- Bites (`run-bites2.mjs`, 22, all on an assertion, `git diff --quiet` after): `ord-maychange-author`;
  team filters `ord-item-team`, `ord-holds-team`, `ord-holds-version-team`, `ord-category-team`,
  `ord-outing-team`, `ord-load-team` (sync.test.ts' it.each); `ord-flags-in-row`; `ord-override-logged`
  (only when flagged), `ord-override-no-reason`, `ord-created-no-item`, `ord-voided-no-bag`;
  `ord-void-not-before-order`; `ord-receipt-held`; `ord-credential-at-time`, `ord-not-before-visit` (PL-30);
  `ord-allergy-words-now`, `ord-allergy-group`; `ord-team-lock`; `ord-unknown-bag`, `ord-note-other-visit`;
  `ord-registry-lazy`.
- Not bitten, and why: the team filters in `groupAllergies` (a patient ID is one team's, so no other team's
  allergy can come through the join), `visitReceivedAt` and `receiptOf` (another team's quarantine row would
  need a record or change ID the push gives that team only), and `write`/`afterWrite` (reached only after
  `load`, which names the team).
- Departures:
  - A void is dated `greatest(ordered_at, least(own time, receipt))`: never before its order, so a phone
    clock behind the one that placed it never gives stock back before it left and a count between the two
    cannot absorb a void before its dispense. The design gives the void's time only as "the void's own time".
  - An order's ID already used by another team's order meets the primary key (23505) and is stored
    `server_constraint`, as an ID taken across teams is for every entity; the team-named check answers
    `record_exists` only within the team.
  - The read rule is still `readNeed`'s default (`patients.view`) until I1-read-rule.
- Faults seen outside my files (not changed): `records.ts`' `receivedAtOf` and `createReceivedAt` and
  `apply.ts`' `heldDetails` read `quarantine_items` by change or record ID without the team (order.ts uses its
  own team-named reads instead); `patient-flag-change.ts`' write is `where id = …` without the team;
  `note-addendum.ts` uses `on conflict (id)`.
- Typecheck: `RULES` lacks `patient_alert` (TS2741) until I1-alert-entity, as it lacked both entities since
  I1-wire added them to `RecordEntity`.

### I1-alert-entity (done, 409e1b9)
- New `services/api/src/sync/entities/patient-alert.ts`: `patientAlertRules` (`patient_alert`, prefix
  `patient_alert`, `permission: () => 'encounters.chart'` for both ops with `PLAN-OPEN (BM-96)`,
  `takesTeamLock: () => true`, no `mayChange`, no `valueProblem`: nothing refuses but the wire). Create through
  `storeCreate`: a team-named check for a taken ID (no `on conflict`), the row with `recorded_at` = the change's
  own corrected time (as an allergy's, D35), `clock_verified`, `approved_by`, `received_at` = the team-named
  receipt (`receiptOf`, now exported from order.ts), no history (its one field is the end). `ended`
  (`set_once`, `Retraction`): `write` sets status, reason, `ended_by`, `ended_at` = the end's own time and the
  bookkeeping 0030's guard asks for, team named. `load` names the team; the snapshot's attributes are
  `patientId, kind, text, sensitive, recordedAt, clockVerified`, `values.ended` `{reason}` or null,
  `createdAt` the receipt. Events `patient_alert.created` and `.ended` carry `{alertKind}` beside the usual
  keys, never the text, end reason or the mark (`PLAN-OPEN (CO-18)` above `alertDetails`).
- `services/api/src/sync/entities/index.ts`: the `patient_alert` getter. The API typecheck is green again, and
  `contract-vectors.test.ts` passes all 250 (its 20 alert cases failed until now).
- Tests: new `services/api/test/sync-patient-alerts.test.ts` (11 cases): taken at its own time with the row,
  no history, the event `{changeId, clockVerified, alertKind}` in the row's transaction, a retry answered from
  the receipt; a sensitive alert logged the same; a late create on a merged-away record stored and logged as
  sent (D27), `clockVerified: false` kept; ended by someone other than its author (row, history `set`, event
  `{changeId, field, kind: 'set', version, alertKind}`, one transaction), a second end kept in history; a
  missing patient `patient_missing`; an alert behind its held patient create and its end behind the held alert
  (`awaiting_review` both), each accept 409 until what it waits on is accepted, then the alert with the
  approver and the hold time and the end with the approver in history; a member without `encounters.chart`
  held for an alert and an end, the alert accepted (event `onBehalfOf`, `quarantineItem`), the end rejected
  (nothing written); IDs in capitals; the team lock for a create and an end (`whileLocked`); an event that
  cannot be written leaves the change unanswered and writes nothing, for the create and the end; bypass scope:
  their patient `patient_missing`, an end of their alert `record_missing`, an alert under their alert's ID
  `server_constraint`, their rows untouched; a scan of events and log lines for the texts, reasons and
  `sensitive`.
- `services/api/test/sync.test.ts`: their chart gains an alert (`patient_alerts` joins `THEIR_TABLES`; the
  per-entity `it.each` covers it); the push that changes nothing of theirs gains an end of their alert; a new
  case in "a create's record IDs" sends an order and an alert under their order's and alert's IDs: both
  `server_constraint`, no stock moved.
- `docs/decisions-for-review.md`: BM-96's and CO-18's Where cells name `patient-alert.ts`.
- Bites (10, all on an assertion, `git diff --quiet` after): `alrt-load-team` (sync.test.ts' it.each and the
  bypass case), `alrt-exists-team`, `ord-exists-team` (the order's taken-ID check, unbitten in I1-order-entity),
  `alrt-permission`, `alrt-team-lock`, `alrt-created-kind-only`, `alrt-ended-no-reason`, `alrt-received-held`,
  `alrt-recorded-at`, `alrt-ended-at`. Not bitten: `write`'s team filter (reached only after the team-named
  load) and `set_once` against `draft` (indistinguishable for a phone's second end, whose base version is
  behind the first: both keep it in history; 0030's guard holds a second end for every writer).
- Departures:
  - The events name the kind as `alertKind`, not `kind` (design 9's table): the end's event already carries
    `kind`, the history kind (`set`) every write event names, and the create's uses the same key.
  - An end from a sender the alert is hidden from (a sensitive alert they did not write) is applied, as 6.2
    has no rule that holds it; flags hold such a change (D136). Asked below.
- Stale design lines: 13.4's I1-alert-entity row names `api/patients/charts.ts` (`CHART_TABLES`), taken at
  the schema unit (0deb9ea); design 9's `patient_alert.created`, `.ended` row says `kind` (built `alertKind`).

### I1-read-rule (done, 0512466)
- `services/api/src/sync/read-rules.ts` (one copy, D99): `readNeed` gives `encounter_order`
  `encounters.chart` (a patient alert keeps the default `patients.view`). `Reader` (`scopeReader`,
  `senderReader`) carries what the rules ask of a reader (user, permissions, credential).
  `orderMarks(tx, teamId, {itemId, itemVersion, bundleId, bundleVersion, noteId})`: the stricter of the item's
  marks at the order's version and at the head; a bundle at its version adds the head marks of every item it
  lists; a bundle the team does not hold reads as none (as the order stores it); an item, or a listed item,
  the team does not hold, or a body that does not parse, throws `DefinitionError`. `orderRead` asks I1a's
  `orderVisibleTo` (author first; then `patients.view`, `readsMedical` for a Medical item, `view_sensitive`
  and `readsMedical` for a sensitive one, a credential that charts Medical for a treatment one, and the note a
  mapped line fired on, read as the note rule reads it). An order whose marks cannot be told is shown to its
  author only. `orderShown` sends a voided order's reason only to its author and holders of
  `team.manage_users`; anyone else reads `voided: {}`. `alertShown`: a sensitive alert to its author and to
  roles whose portal projection shows sensitive things (I1a's `patientAlertShown`). `PLAN-OPEN (CO-19)` and
  `(PL-35)` above `orderRead`, `PLAN-OPEN (CO-18)` above `alertShown`. Every SQL names the team.
- `services/api/src/sync/review.ts`: `leftOut` leaves out of the queue a held order or void whose order the
  reviewer may not read and whose sensitivity is not none, and a held alert or end whose alert is sensitive and
  hidden (D145, as a hidden flag's change); `shownChange` shows hidden (no field, no value) an order or void
  the reviewer may not read otherwise (a mapped line whose note they may not read; an order not in the team), a
  void whose reason is not theirs, and an alert or end they may not see; the people filter names no one whose
  only held work is left out (a `lateral` over the same rule); deciding a left-out change, or accepting a hidden
  one, is refused `change_hidden` (403). `orderOrAlertNotApplied`: a rejected order tells its sender `order_not_applied`
  naming its visit's patient (none for a visit with none); a rejected alert tells `patient_alert_not_applied`
  naming its patient only when that patient is on the team's chart. An accept that cannot apply leaves the
  change held (`cannot_apply`) and tells no one, as every entity's does.
- `services/api/src/sync/apply.ts`: `fieldForAnswer` sends a void or an end kept in history back through
  `orderShown` / `alertShown` for the sender: a void's reason withheld (`{}`) from a sender not its author or
  a Program Admin, nothing for an order or alert hidden from them.
- `services/api/src/routes/sync.ts`: the records route's description says what each read hides; the contract
  is regenerated with it (`pnpm contract:generate`; the `ChangeEntity` and `RecordEntity` enums gain both
  entities, added to the schemas by I1-wire).
- `docs/decisions-for-review.md`: the Where cells of PL-35, CO-18 and CO-19 name `read-rules.ts`.
- Tests: new `services/api/test/sync-orders-read.test.ts` (23 cases): the records read for nine readers (the
  author with a broken item body, an attending, a CHW credential, the admin with none, custom roles with and
  without `patients.view`) over plain, Medical, sensitive, treatment, bundled, mapped, raised, lowered and
  broken orders, `patient.viewed` naming exactly the orders shown; the CHW and Billing/Data presets refused the
  order read (403); a voided order's reason to its author, the admin and a holder of `team.manage_users` only;
  a void kept in history sent back with its reason, withheld, or nothing, and `patient.viewed` only when
  something is sent; alerts: open, marked and a reader's own marked one for six readers, an end kept in history
  sent back only to a sender who may read the alert; the review queue: shown whole, hidden and left out (13
  held changes, `item_viewed` naming the listed ones only, no void reason in it), the people filter (a person
  whose only held work is left out is not named, and filtering on them lists nothing), deciding left-out and
  accepting hidden refused with nothing changed, a reviewer the rules show them to deciding them (a reviewer
  with `view_sensitive` and a Medical credential accepts a treatment order; the admin, without a credential,
  does not see it but accepts the void and the end), notices after rejections (`order_not_applied` with the
  patient or none, `patient_alert_not_applied` with the patient, read through `GET /v1/team/notices`); bypass
  scope: `orderMarks` reads item, bundle and listed items in the team only; a held void of another team's order
  is hidden, and rejecting an alert naming another team's patient writes no notice and is decided.
- `services/api/test/sync-orders.test.ts`: a line mapped from a note never on the chart is hidden from every
  reviewer, so its accept is refused `change_hidden` (403) where the test expected 409, and it is rejected.
- Bites (32, all on an assertion, `git diff --quiet` after): `rd-need-order`, `rd-marks-head`,
  `rd-marks-ordered`, `rd-bundle`, `rd-note`, `rd-view-sensitive`, `rd-charts-medical`, `rd-can-view`,
  `rd-reads-medical`, `rd-program-admin`, `rd-void-reason`, `rd-author-first`, `rd-marks-unread`,
  `rd-alert-author`, `rd-alert-projection`, `rd-marks-item-team`, `rd-marks-bundle-team`,
  `rd-marks-heads-team`, `rd-asread-order`, `rd-asread-alert`, `rv-left-out-order`, `rv-left-out-alert`,
  `rv-shown-order`, `rv-shown-void`, `rv-shown-alert`, `rv-held-create-team`, `rv-notice-call`,
  `rv-notice-patient-team`, `rv-notice-alert-none`, `rv-people`, `ap-field-order`, `ap-field-alert`. The three
  `orderMarks` team bites and `rv-notice-patient-team` first failed on a thrown error (a missing team filter
  reads another team's bundle into a `DefinitionError`, and a notice naming another team's patient breaks the
  notice's key); the tests now take the outcome as a value, so each bites on an assertion.
- Departures:
  - A rejected alert's notice names its patient only when the patient is on the team's chart, as a flag
    change's does; otherwise there is no notice (design 6.2 says only that it names the patient).
  - A Program Admin whose credential is `none` cannot read a `treatment` order (the rule as designed), so a
    held one is left out of their queue; only a reviewer with `patients.view_sensitive` and a credential that
    charts Medical sees and decides it. Asked below.
  - The contract is regenerated in this card, since its route description changed (CLAUDE.md: with the
    change); I1-contract regenerates again on top.

### I1-phone-entities (done, 1febf60)
- `apps/mobile/lib/sync/entities.dart`: `entityOrder` (`encounter_order`) and `entityPatientAlert`
  (`patient_alert`); `orderSources`, `orderMaxQuantity` (999), `overrideMaxAllergies` (30), `patientAlertKinds`.
  `_orderCreate` is the server's `OrderCreate` key for key (15 keys, the vectors' paths): a bundle's version
  comes with its bundle and a mapped order's note with its map (the refinement adds its issue at `bundleVersion`
  and `noteId`, and runs only when every key parsed, as Zod 4's does: a wrong type, a value outside an enum or a
  non-integer stops it, a length, format, bound or unknown key does not); `allergyOverride` names 1 to 30
  allergies, each once whatever its case, and a reason (the sync reason, 3 to 300). `_patientAlertCreate`:
  patient, kind, text (1 to 200), `sensitive`. Registry: an order is `inventory`, patient side, pauses with the
  clock, its parents its visit and the note a mapping fired on, its patient its visit's (`patientVia`), `voided`
  set once with a reason, `statusAfter` `voided`; an alert is `patients`, patient side, does not pause with the
  clock (dated as an allergy is), its parent its patient, `ended` set once with a reason, `statusAfter` `ended`;
  both need `encounters.chart` for the create and the field (`PLAN-OPEN (BM-96)` on the alert's).
- `apps/mobile/lib/sync/local_store.dart`: `_fileUnder` files an order under its visit's patient once the visit
  has one, as it does a sign-off, an addendum and a correction (6.4); the notice kinds `order_flagged`,
  `order_not_applied` and `patient_alert_not_applied` named, as the server sends them (filed by
  `ServerNotices.sync` as every notice is: by the held record, else the notice's patient).
- `apps/mobile/lib/features/sync/sync_labels.dart`: `inventory` reads "Encounter inventory" (PRD main 575's
  words); the entity labels "Order" and "Patient alert".
- `docs/decisions-for-review.md`: BM-96's Where names the phone's registry, where its marker now is too.
- Tests: `apps/mobile/test/patients/entities_test.dart`: the registry's counts, clock pauses, keys, categories and
  field classes gain both; a new group (12 cases): the vectors cover both entities, valid and invalid, the
  refinements among them; both are the server's entities with one set-once field; an order's parents (its visit,
  and the note only when mapped) and its patient through the visit; an alert's one parent, kept as made; an
  order fails at exactly the paths the API names, refinements included, and an alert likewise; in the store: an
  order waits under its visit's patient in the "Encounter inventory" category, one at a visit with no patient
  goes under the patient the visit is given, a void of an order a visit read brought waits under the visit's
  patient, an alert waits under its patient in `patients` whatever the clock while an order waits for it, neither
  is queued with a value the API refuses, and the three notice kinds are the server's. 286 pass with
  `sync_labels_test.dart`.
- Bites (18, all on an assertion, `git diff --quiet` after): `ph-order-note-parent`, `ph-order-pause`,
  `ph-alert-pause`, `ph-order-category`, `ph-order-patient-via`, `ph-alert-patient`, `ph-status-voided`,
  `ph-status-ended`, `ph-file-under-order`, `ph-bundle-refine`, `ph-map-refine`, `ph-allergy-twice`,
  `ph-allergy-lower`, `ph-order-permission`, `ph-alert-permission`, `ph-label-category`, `ph-label-order`,
  `ph-label-alert`.
- Departures: the notices get their kinds' names only; their sentences and buttons are I4-needs-attention's
  (design 13.4's row 963), so `sync_labels_test.dart` is not changed here.

### I1-local-db (done, 6ba2f38)
- `apps/mobile/lib/sync/local_db.dart`: `schemaVersion` 6; `_v6` makes `inventory_bundle` (`id INTEGER PRIMARY KEY
  CHECK (id = 1)`, `body_json TEXT NOT NULL`, `downloaded_at INTEGER NOT NULL`, epoch ms on the phone's clock):
  the bundle whole in one row, which each pull replaces; no patient column; its bookkeeping in the row, none in
  `kv` (6.4: nothing of this phase in `kv`). The step's doc says an order's flags need no step (`receipt_kept`).
- `apps/mobile/lib/sync/local_store.dart`: `clearServerData` deletes `inventory_bundle` in its one transaction
  (doc says so, and that an unsynced order, its visit and an unsynced alert stay). The `orderFlags` receipt hook
  is a built-in of `confirm` (as `_settleSignoff` is): an order create's receipt `details.flags`, when it names
  any, is kept in `receipt_kept` under `keptOrderFlags` (`'orderFlags'`, a JSON list of codes), going with the
  order by the cascade. New public reader `List<String> LocalStore.orderFlags(String orderId)`: the server
  record's `attributes.flags` once a read brings it, else the receipt's kept flags, else none (for
  I4-given-list's flagged row, 8.5). `receiptKept`'s doc reads "IDs, times and codes only".
- Tests: `apps/mobile/test/sync/local_db_test.dart`, group "the field bundle (v6)" (4): a version 4 and a version 5
  file each open with their outbox (a v5 change's backoff kept), records, kept rows, presets and kv, and no
  bundle, the store reading them; a new file has the table's three columns and none for a patient; one row,
  replaced, a second refused. `apps/mobile/test/sync/local_store_test.dart`, group "orders, patient alerts and the
  field bundle on a phone" (5): a sign-out that keeps work keeps an unsynced order, its visit and an unsynced
  alert, takes the bundle, and takes another patient's server copy of an alert; the bundle goes in
  `clearServerData`'s one transaction (a failing delete leaves the bundle and the index); an order's receipt
  keeps its flags, the server's record then preferred, the kept row going with the order; a receipt naming no
  flags (none, or an empty list) keeps nothing; nothing of an order, its void, an alert or its end goes into
  `kv` or the team index, and `receipt_kept` holds only the order's codes. 51 pass in the two files.
- Bites (7, all on an assertion, `git diff --quiet` after): `ldb-v6-step`, `ldb-v6-one-row`, `ls-clear-bundle`,
  `ls-flags-hook`, `ls-flags-server-first`, `ls-flags-none-kept`, `ls-flags-not-kv`.
- Departures:
  - The step is `_v6`, schema version 6 (I0-held took `_v5`, as 6.4 and D164 allow), so the design row's "a
    version 4 file keeps its work" is tested for a version 4 and a version 5 file.
  - `LocalStore.orderFlags` is an addition: the design names the hook, not its reader; one reader keeps the
    kind's name and the server-first rule in the store for I4-given-list.
  - The hook is a built-in of `confirm`, not an `onConfirmed` registration, as the design row puts it in
    `local_store.dart`.

### I1-fake-orders (done, ada9936)
- `apps/mobile/test/sync/fake_server.dart` (header paragraph "Phase 6's orders"): an order create runs
  `_orderChecks` in the API's order (order.ts applyCreate): its visit and note as parents (held behind a held
  one), `unknown_item`, a version or body it cannot read (`definition_error`), `unknown_bag`, the result
  (`orderProblem`), `note_other_visit`; a bundle kept only at a version the team holds, a field map kept only when
  the team holds it; `signedUnder` with the visit's receipt as `notBefore` (PL-30); the category's behaviour
  (`definition_error` when it is missing); `mayOrderItem`; the allergy re-check over the merged group's allergies
  (entered in error passed over, the head's name and `allergenTerms`, override IDs lowercased); the flags in
  `ReviewFlag.values` order. Stored with the team, `orderedAt` = its time held to its receipt, to the ms; the
  author's `order_flagged` notice; `details: {flags}` only when it has any; the dispense through `_writeMovement`
  at its receipt instant.
- The ledger: `movements` (`FakeMovement`), `balanceOf` (quantity and carried, as 0028's balances), `countLine`
  (a count as I2's route will write it), `stockAlerts` (`FakeStockAlert`), `alertEffect` and `absorbs` (pure,
  pinned to stock-rules.json), `_followBalance` with `_currentMinimum` (team settings' `bagMinimumsOn`, bag
  minimums matched case-insensitively, none for team stock or an item not carried).
- A void: `_set` holds anyone's but the author's (`permission`) unless a Program Admin's accept applies it;
  `_voidMoves` gives the quantity back, dated `greatest(orderedAt, least(time, receipt))`; status `voided`.
  Reads: `_readsEntity` (encounters.chart), `_orderRead`/`_orderShown` (orderMarks over the item at its version
  and now and a bundle version's listed items, the note's readability, `orderVisibleTo`, an unreadable item
  hidden from all but the author, the void reason only to the author and `team.manage_users`), `_fieldForAnswer`
  through `_orderShown`, `_patientOf` through the visit. `rejectHeld` calls `_orderOrAlertNotApplied`:
  `order_not_applied` to the sender, naming the patient as 0029's `patient_of_change` does
  (`_patientOfHeldOrder`), none for a visit with no patient, once per sender and order.
- `services/api/test/sync-orders.test.ts`: one case added, "dates an order by its own time, never after its
  receipt, and its dispense with it" (no API case sent an order dated ahead of the server).
- Tests: `apps/mobile/test/sync/fake_parity_test.dart`, group "phase 6: orders (design 6.1)" (35, every case
  named after the API case it mirrors in `sync-orders.test.ts`, `sync-orders-read.test.ts` or
  `inventory-movements.test.ts`, plus the fake's own "receives each order of a push at its own instant" and a
  stock-rules.json vector case for `alertEffect` and `absorbs`), with the nested group "who reads one (design
  5.1, D99)". The whole `test/sync/` directory passes (566); `sync-orders.test.ts` 26 pass.
- Bites (36, all on an assertion, `git diff --quiet` after): `fake-void-author`, `fake-absorbs-never`,
  `fake-absorbs-tie`, `fake-absorbs-call`, `fake-flags-order`, `fake-void-hidden-reason`,
  `fake-order-not-applied`, `fake-order-not-applied-patient`, `fake-alert-under`, `fake-ordered-at`,
  `fake-void-time-floor`, `fake-allergy-group`, `fake-allergy-eie`, `fake-head-terms`, `fake-unknown-item`,
  `fake-unknown-bag`, `fake-order-problem`, `fake-note-other-visit`, `fake-bundle-kept`, `fake-map-kept`,
  `fake-signed-under`, `fake-category-definition`, `fake-read-marks-head`, `fake-read-bundle-items`,
  `fake-read-from-note`, `fake-read-definition`, `fake-read-admin`, `fake-dispense-sign`, `fake-void-moves`,
  `fake-flags-notice`, `fake-flags-details`, `fake-current-minimum-off`, `fake-balance-carried`,
  `fake-carried-first`, `fake-receipt-dispense`, and `api-ordered-at-cap` on the API.
- Departures:
  - Outings are not mirrored: an order's `outingId` is stored as none. I2's field bundle owns outings (needs I2
    to add them to the fake with I2-fake-reads).
  - A count is made by `countLine`, a test hook, until I2's count route; its rows are what 0028 writes.
  - The void's ceiling at its receipt is kept in `_voidMoves` as the API writes it, though `_writeMovement`
    already holds every time to its receipt, so no bite can tell it apart.

### I1-fake-alerts (done, 58d14eb)
- `apps/mobile/test/sync/fake_server.dart` (header paragraph "Phase 6's patient alerts"): an alert's create
  through the phone's registry, its patient its one parent (held behind a held create, as any parent is; a late
  create naming a merged patient stored as sent); stored with the team, the author, `recordedAt` the change's own
  time (the corrected one when it has one, as an allergy's, D35), to the ms, and `clockVerified`; `ended` set once
  with a reason by anyone who charts (`_write` sets the status `ended`), a second end kept in history
  (`kept_both`). The read rule `_alertShown` is the phone's own `patientAlertShown` (`alerts/banners.dart`, the
  copy read-rules.ts's `alertShown` asks) with the sensitive projection as projection.ts builds it
  (`mayViewProblems` and `patients.view_sensitive`) and the mark read as the API reads its column; it answers the
  records read (a hidden alert absent, never blanked) and a value sent back (`_fieldForAnswer`). The read gives the
  row's version (1, and 1 more for the end) and `createdAt` when the server first received it (a held alert's hold
  time). `rejectHeld` → `_orderOrAlertNotApplied` tells the sender `patient_alert_not_applied`, naming the patient
  as 0029's `patient_of_change` does (`_patientOfHeldAlert`: the stored alert's in the team; else, for an end, whose
  value names none, the latest held create's; else the value's), and only when that patient is on the team's
  chart; once per sender and record, so an alert rejected after its end tells no more.
- Another team's record, for every entity: `_exists` (a parent) and `_set` (the record a set names) now find
  another team's missing, as the API's loads by id name their team (D146; I0-sweep). The fake had no such check
  for any entity; no other test of `test/sync/` changed with it (583 pass).
- `_uuidIn` and `_latestHeldCreate` are factored out of `_patientOfHeldOrder`, which the alert's patient shares.
- API tests added in `services/api/test/sync-orders-read.test.ts`, each with its fake twin, for what no API case
  pinned:
  - the reader "a member with the sensitive key who reads no problems" (`patients.view` and
    `patients.view_sensitive`): open alerts only. Neither side had a case for the projection's `mayViewProblems`
    half, so `alertShown` asking `patients.view_sensitive` alone passed every test.
  - "reads an alert at its row’s version, made when the server received it, with its end": the read's version,
    status, `createdAt` and its `ended` field before and after an end.
  - "tells the sender of a rejected end, naming its alert’s patient, stored or held, and no one for an end of no
    alert": no API case rejected an end. It also pins that a member without the key is held `permission` for the
    end of their own held alert, not `awaiting_review`.
- Tests: `apps/mobile/test/sync/fake_parity_test.dart`, group "phase 6: patient alerts (design 6.2)" (21 cases,
  each named after its API case in `sync-patient-alerts.test.ts` or `sync-orders-read.test.ts`), and the orders
  group's "tells the sender of a rejected order or alert, naming its patient, and none for a visit with no
  patient" carries the two alerts the API's case rejects. `test/sync/` passes whole; `sync-orders-read.test.ts`
  26 pass.
- Bites: (23, each failing on an assertion, `git diff --quiet` after): `fake-alert-shown-mark`,
  `fake-alert-shown-author`, `fake-alert-projection`, `fake-alert-answer-hidden`, `fake-alert-read-hidden`,
  `fake-alert-read-version`, `fake-alert-read-created`, `fake-alert-snapshot-fields`, `fake-alert-recorded-at`,
  `fake-alert-team`, `fake-alert-ended-status`, `fake-set-team`, `fake-exists-team`, `fake-alert-not-applied-kind`,
  `fake-alert-no-patient`, `fake-alert-patient-stored`, `fake-alert-patient-held-create`; on the API
  `api-alert-projection` (read-rules.ts), `api-alert-held-create` (0029's `patient_of_change`, I1a's file, mutated
  only for the run), `api-alert-version` and `api-alert-created-at` (patient-alert.ts); and card 8's
  `fake-order-not-applied` and `fake-order-not-applied-patient` again, the second re-pointed at the `_notify` line
  orders and alerts now share.
- Departures:
  - Not mirrored: the team lock, the audit events (`patient_alert.created`, `patient_alert.ended`), the chart's
    alerts (the chart answer, I2), and the review queue's listing of held alerts and ends. An alert under another
    team's alert's ID is answered `record_exists` by the fake where the API's key refuses it
    (`server_constraint`); the fake's case "finds nothing of another team’s by its ID" mirrors the API case's
    other two parts and says so.
  - `_patientOfHeldAlert`'s team condition on the stored alert has no bite: an end of another team's alert is
    refused `record_missing` before it could be held, so nothing reaches it. It is kept to read as
    `patient_of_change` reads.

### I1-contract (done, no commit)
- `pnpm contract:generate` on 58d14eb changed nothing: `packages/contract/openapi.json`,
  `packages/contract/src/generated/api.ts` and `apps/mobile/lib/api/generated/api.dart` are as I1-read-rule
  (0512466) regenerated them with the records route's description, and no route or schema changed since.

### After the cards: 1509c5f
- `tools/decisions-check.mjs` failed on the `PLAN-OPEN (PL-30)` marker card 8 put in `fake_server.dart` (PL-30's
  Where cell names `order.ts`, not the test server). The test server follows order.ts's default and builds none
  of its own, so the comment now names the row as the test server's other comments do ("(PL-30)"), and the
  check passes (368 markers clean).

## Checks (on 1509c5f)
Every whole suite under the shared lock, on 1509c5f, each with its exit code:
- `pnpm -s lint` 0; `pnpm -s format:check` 0; **`pnpm -s typecheck` 1**: `apps/portal` only,
  `src/lib/labels.ts(80,7): TS2739` (`SYNC_ENTITY` lacks `encounter_order` and `patient_alert`; see "Needs
  another unit"). Every other package's typecheck passes.
- `node tools/phi-guard.mjs` 0 (1272 files clean); `node tools/card-check.mjs` 0 (3 cards clean);
  `node tools/decisions-check.mjs` 0 (368 markers clean, after 1509c5f; 1 on 58d14eb);
  `git diff --check 6eeb9c4..HEAD` 0.
- `pnpm -s --filter @sineobex/db test` 0 (28 files, 497 tests); `pnpm -s --filter @sineobex/api test` 0 (70
  files, 2120 tests); `pnpm -s --filter @sineobex/contract test` 0 (3 files, 23 tests).
- `(cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test)` 0 (format: 339 files,
  0 changed; analyze: no issues; 4474 pass, 29 skipped).
- `flock <lock> env ADMIN_URL=… tools/live-sync.sh` 0 (five files: 12, 9, 6, 1 and 1 pass).
- `gitleaks git --redact --exit-code 1 --log-opts="6eeb9c4..HEAD" .` 0 after each commit (12 commits, no leaks);
  each pushed to `claude/p6-wip-i1b`.
- `pnpm contract:generate` on 58d14eb: no change.

## Open questions
1. An end from a sender the alert is hidden from is applied (I1-alert-entity): someone who charts without the
   sensitive projection may end a sensitive alert they did not write, by its ID, though they cannot read it.
   Design 6.2 has no rule that holds it; a flag change on a hidden flag is held (D136). Should such an end be
   held for a reviewer who can read the alert? Built: applied, on the API and in the test server alike.
2. A Program Admin whose credential is `none` cannot read a `treatment` item's order (design 5.1 as built), so a
   held one is left out of their review queue; only a reviewer with `patients.view_sensitive` and a credential
   that charts Medical sees and decides it. A team with no such reviewer cannot clear it. Should the queue show
   a Program Admin every held order, hidden as a void's reason is, so they can at least reject it?
3. Who owns the portal's sync labels for the two new entities? No unit of 13.4 names
   `apps/portal/src/lib/labels.ts`, and the typecheck fails until it names them (below).

## Needs another unit
- **The portal's `SYNC_ENTITY` (blocks the landing).** `pnpm -s typecheck` fails in `apps/portal` since 0512466:
  `src/lib/labels.ts(80,7): TS2739 ... missing the following properties ...: encounter_order, patient_alert`,
  because the contract's `ChangeEntity` now lists both. `apps/portal/**` is not this unit's, so it is not
  changed here. The two lines it needs (`encounter_order: 'order'`, `patient_alert: 'patient alert'`, the
  phone's "Order" and "Patient alert" as nouns) are in
  `<scratch>/p6/i1b/portal-labels.patch`
  (`git apply --check` passes on HEAD). For the coordinator at landing, or I6a.
- I2-fake-reads: the test server keeps no outings (an order's `outingId` is stored as none) and makes counts with
  its `countLine` hook; with I2's field bundle and count route, both belong in the test server.
- I2-chart-alerts: the chart answer's alerts are not in the test server.
- I4-needs-attention: the sentences and buttons of `order_flagged`, `order_not_applied` and
  `patient_alert_not_applied` (design 13.4's row); the phone knows the kinds only.

## Stale design lines
- Design 6.2: "a held alert or end that is rejected leaves its sender `patient_alert_not_applied`, naming the
  alert and its patient": built, only when that patient is on the team's chart, as a flag change's notice;
  otherwise there is no notice, on the API and in the test server.
- Design 9's table, `patient_alert.created`, `.ended`: "`kind`": built `alertKind` (the end's event already
  carries `kind`, the history kind).
- Design 13.4, I1-alert-entity's row: names `api/patients/charts.ts` (`CHART_TABLES`), which the schema unit
  took (I1a).
- Design 13.4, I1-local-db's row: "a version 4 file keeps its work": the step is `_v6` (I0-held took `_v5`), so a
  version 4 and a version 5 file are tested; D164 and 6.4's "(`_v5` ... or `_v6` if I0-held took `_v5`)" can name
  `_v6`.
- `docs/decisions-for-review.md`, the Choice cells of PL-30, PL-35, BM-94, BM-96 and CO-18 ("Chosen, not yet
  built (phase 6)"): built in this unit (order.ts, read-rules.ts, patient-alert.ts); CO-19's order half too. Only
  the Where cells are this unit's to change.
