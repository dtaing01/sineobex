# Phase 6 revised design: check (DK findings)

Checked: `docs/design/phase-6-orders-inventory-alerts.md` at the head of `p6/design` (5349bf1), in a
detached scratch worktree (`scratchpad/p6/check-wt`), against the four review reports, the reviser's
log, the PRD saved today (`prd/main.md`, `prd/build-plan.md`: same sha256 as the Nov 26 exports),
`IMPLEMENTATION_PLAN.md`, phase 5's design, `docs/decisions-for-review.md` on the branch, and the
code at 1fe1632 (the revision changed only those three documents: `git diff --stat 1fe1632..HEAD`).
Scripts used are in `scratchpad/p6/check-scripts/` (rows.py, cards.py, alert_effect.py,
outing_window.py).

Status: complete. 24 findings: 0 blockers, 6 major (DK1 to DK6), 18 minor (DK7 to DK24). Each of the
four reports' 95 findings was found applied as the revision log says; the six majors are new problems,
three of them in rules the revision wrote (DK1, DK2, DK6) and three in how fixes meet each other
(DK3, DK4, DK5).

## Findings

### DK1 (major). alertEffect's crossing rule misses a raised minimum and can refuse an order
- **Design.** 5.3, `stock-rules.json`: "`negative` opens when `after < 0` and `before` was null or ≥ 0;
  closes when `before < 0` and `after ≥ 0`. `below_minimum` likewise against `minimum`". 5.2: "A minimum
  changed in the portal takes effect at the item's next movement". 4.2: "Partial unique index on
  (`team_id`, `location_id`, `item_id`, `kind`) where `closed_at is null`". Risk 18: "until the item's
  next movement closes or keeps it".
- **Evidence.** `check-scripts/alert_effect.py`, the rule as worded. (1) Set up at 5 with a minimum of
  2; the minimum raised to 10; two dispenses: no reminder (before 5 is already under 10), against PRD
  main 477 ("When a bag drops below a minimum, after an encounter or a recount, the team gets a restock
  reminder") and 5.2's own sentence. The same for minimums turned on or newly set. (2) Set up at 12,
  minimum 10; dispense 7 opens `below_minimum`; minimum lowered to 2; restock 5 (before 5 < 2 is false:
  not closed); dispense 9 (before 10 ≥ 2, after 1 < 2: open) inserts a second open row: 23505 on the
  partial unique index, which `applyInSavepoint` stores as `server_constraint`
  (`services/api/src/sync/apply.ts` 404-406; words "Edit it and send it again", `sync_labels.dart` 79).
  The order is refused for a fault no worker can fix (D154, D59).
- **Fix.** 5.3: "`alertEffect({openKinds: kind[], after: int, minimum: int or null})` → `{open, close}`:
  a kind opens when its line is under now (`after < 0`; `after < minimum`) and none of that kind is open;
  an open kind closes when its line no longer holds (`after ≥ 0`; `minimum` null or `after ≥ minimum`).
  The movement writer reads the item's open kinds at the location under the team lock." 10.2 gains: "a
  minimum raised above a balance opens at the next movement; one lowered under it closes at the next; no
  movement ever meets the one-open index". Risk 18 then holds as written.
- **Needs a person.** No.

### DK2 (major). "The latest if two do" puts an evening run's dispenses on tomorrow's outing
- **Design.** 5.2: "For a bag, the outing whose bags include the location and whose window holds the
  movement's time (from its service date's UTC midnight to 36 hours after, unless ended sooner:
  `outingOver`, TM-37), the latest if two do. For team stock, … the latest if two do." 5.6: a phone and a
  push go "to the lead of the alert's outing".
- **Evidence.** `check-scripts/outing_window.py`: a bag on Nov 27's outing and on Nov 28's (one route a
  day each, PRD main 474). An order at 20:00 in America/Detroit on Nov 27 is 01:00Z Nov 28, inside both
  windows, so "the latest" puts the movement and its `negative` alert on Nov 28's outing; the same from
  19:00 in Detroit, 18:00 in Chicago and 16:00 in Los Angeles. The run's own lead is then never alerted
  (PRD main 126; Build plan 98 "alerts all three roles"), and tomorrow's lead is. The pilot's days are
  Detroit's (`apps/portal/src/components/SideBySide.tsx` 13). No test in 10.2 sets an evening clock.
- **Fix.** 5.2: "…among the outings whose bags include the location and whose window holds the
  movement's time: the one the order names (`outingId`) when it is one of them, else the earliest by
  service date that is not ended. For team stock, the same among the author's outings." D158 and TM-37's
  row name the rule; 10.2 gains "an order at 20:00 America/Detroit on today's outing, its bag also on
  tomorrow's: the movement and its alert are today's, and today's lead is alerted" (`absorbs`-style vector
  in `stock-rules.json`).
- **Needs a person.** No (a fault; TM-37 keeps the window's question for the team).

### DK3 (major). The alert events put the item beside the patient in the chain
- **Design.** 9: "`inventory.alert_opened`, `.alert_closed` | `alertEffect` says so | `alertId`,
  `locationId`, `itemId`, `kind`, `balance`, `recipientCount`; no patient, order or visit", and "an event
  about a patient names neither the item nor the bag of an order"; D161.
- **Evidence.** 5.2 and 6.1 write a dispense's alert rows and their events in the order's sync
  transaction, after `order.created`, which carries the patient in its own column (`storeCreate`,
  `services/api/src/sync/records.ts` 729-764). `append_audit` (`db/migrations/0003`) numbers a team's
  events in one chain (`seq`), each with its actor, device and request id, and the audit search lists
  them with `seq` and time (`services/api/src/routes/audit-log.ts` 105-151). So the chain reads
  `order.created` (patient P) next to `inventory.alert_opened` (`itemId` = the Pregnancy test or the
  Injection kit), same actor, device and request: the item of P's order, for good (D41), to a
  `team.view_audit` reader without the sensitive keys, CO-14's case, whenever an order crosses a line.
- **Fix.** 9: "`inventory.alert_opened`, `.alert_closed`: `alertId`, `kind`, `balance`,
  `recipientCount`; never the item or the bag, for any alert: the alert's row holds them, read on the
  portal by `inventory.view`." I7-phi-pins: "no event written in a sync change's transaction names
  `itemId` or `locationId`".
- **Needs a person.** No: it applies D161 as written; CO-14's row already holds the question.

### DK4 (major). The supply log still names who gave a hidden item, and when
- **Design.** 7, `GET /v1/inventory/movements`: "→ the supply log: user, bag, item, quantity, reason, a
  count's note, time. A movement's `encounterId` (and its order) only where `orderVisibleTo` gives the
  caller that order; otherwise the line is shown without them". 10.2: "the supply log gives them no visit
  for those movements".
- **Evidence.** Every standard role holds `inventory.view` (`db/migrations/0002_identity_access.sql`
  87-97); Billing/Data also holds `patients.view`, `billing.view_codes` and `exports.billing`, so it reads
  each patient's visits with their time and author (the timeline, the visit read) and runs the billing
  export. A dispense's user and time are the visit's author and its minute (4.2 `effective_at`: the
  order's own time). One join names the patient given the Pregnancy test or a safer-use kit, which PRD
  main 121 keeps from Billing/Data and D155 hides on every other read. The Restock alerts page's "since
  when" and "who was out with it" are weaker (the sync's time, the outing's members).
- **Fix.** 7: "A movement whose order `orderVisibleTo` hides from the caller is shown with its bag, item,
  quantity, reason and day, without its user, its time of day and its visit." 10.2: "as Billing/Data, the
  pregnancy test's dispense shows its day only".
- **Needs a person.** Counsel, with Brooke and Mercy. Default: as above. Row: widen CO-19's question,
  "and what the supply log shows of a dispense whose order the reader may not read".

### DK5 (major). The Done when's story asserts what its Done when denies, and three sections disagree
- **Design.** 10.1 step 6: "Read alerts as each person, portal surface, during the outing | All four see
  it (`inventory.view`, BM-87)". Section 3, point 9: "Nobody on a run is shown a stock alert". 5.6: "So
  nobody on a run sees one, from any bag", beside "The portal: `shown` to `inventory.view`, at any time".
- **Evidence.** Build plan 98: "with nothing shown to the field user during the run"; PRD main 126: "The
  field user sees no alert during the run". Healthcare Staff hold `inventory.view` (0002 93-95), so the
  story's field user, and Logistics and the lead on the run, are asserted to see the alert during the
  run: the phase's acceptance test checks the opposite of its Done when on one surface, and 3 and 5.6's
  last line contradict 5.6's portal arm.
- **Fix.** Default: the portal arm holds too. 5.6: "**The portal**: `shown` to `inventory.view`, `held`
  while the reader is on an outing under way"; 10.1 step 6: "Portal, during the outing: the Program
  Admin sees it; the field user, the lead and Logistics see none"; step 8 adds "the lead and Logistics
  see it in the portal". Or, keeping BM-87, take the field user's portal read out of the story (a 10.2
  test of BM-87) and say "nobody on a run, on a phone or in a push" in 3 and 5.6.
- **Needs a person.** Brooke and Mercy: BM-87. Default to build: "yes: the portal holds it too from
  anyone on an outing under way"; BM-87's row changes its default.

### DK6 (major). "Remove this order" has no mechanism and would drop a rejected change
- **Design.** 6.1, Parents: "For `encounter_missing` Needs attention offers **Remove this order**, since
  an order belongs to its visit." 8.8: "**Remove this order** (for `encounter_missing`)".
- **Evidence.** The phone's store settles a refusal only by sending again (`fixRejected`,
  `apps/mobile/lib/sync/local_store.dart` 2205); phase 4's Remove this note re-sends the note on a listed
  version, and otherwise "stays in Needs attention until the store can withdraw a create the server never
  took" (`apps/mobile/lib/encounters/refusal_fixes.dart` 160-173; D121). Withdrawn, the order, the record
  of an item given, would be a rejected change dropped (CLAUDE.md: "A rejected change is never
  dropped"). Phase 4's fix for `encounter_missing` is Choose a visit (refusal_fixes.dart 9-15, 103).
- **Fix.** 6.1: "For `encounter_missing` Needs attention offers **Choose a visit**: the same record sent
  again through `fixRejected`, naming a visit of the same patient that the server holds, as D121 settles
  a note's. An order is never withdrawn: it records an item given." 8.8, I4-orders-store and
  I4-needs-attention follow.
- **Needs a person.** No (the words are BM-93's).

### DK7 (minor). The Done when line is not the Build plan's words
- **Design.** Top and 1: "dispensing 3 of an item a bag holds 1 of leaves it at −2 and alerts the
  Program Admin, Logistics and the route lead, with nothing shown to the field user during the run."
- **Evidence.** Build plan 98: "Done when: dispensing 3 of an item a bag holds 1 of leaves it at minus 2
  and alerts all three roles, with nothing shown to the field user during the run." Phase 5's design
  quotes Build plan 91 word for word; the plan's phase 6 row keeps "all three roles".
- **Fix.** "**Done when** (Build plan 98): dispensing 3 of an item a bag holds 1 of leaves it at minus 2
  and alerts all three roles, with nothing shown to the field user during the run. The three roles are
  Build plan 96's: the Program Admin, Logistics and the route lead." The story file quotes the same.
- **Needs a person.** No.

### DK8 (minor). Step 9's restock drives an empty team stock negative, and no one has a token
- **Design.** 10.1 step 9: "Logistics restocks 5 | Balance 3; the alert is closed by that movement; a
  drain sends nothing more". No step puts stock in team stock; 5.2: a restock is "−q at team stock"; "Team
  stock has no minimum, so its only alert is `negative`". Steps 6 and 8 assert pushes sent.
- **Evidence.** From an empty team stock the restock's `restock_out` makes it −5, which opens a
  `negative` alert there and queues pushes for the Program Admin and Logistics: "a drain sends nothing
  more" fails. The drain sends "only to an active device of an active member" (7), and no step registers a
  push token for the three alerted people.
- **Fix.** Step 1 adds "and receives 10 of the item into team stock (`POST /v1/inventory/receipts`)";
  step 9 adds "team stock 5"; the story's people each register a token on their device before step 4.
- **Needs a person.** No.

### DK9 (minor). The flags are set after the insert that the guard freezes
- **Design.** 4.3: "Only the void and its bookkeeping change after insert; `review_flags` is set once,
  when the order is stored." 6.1: "**After the insert**, in the change's transaction: `mayOrderItem`
  (5.1), the allergy re-check (5.4), the flags set once with their notice and audit event".
- **Evidence.** `storeCreate` runs `check`, `insert`, history, the audit event, then `after`
  (records.ts 729-764); an update of `review_flags` after the insert meets the guard, class 23, stored
  `server_constraint`: every flagged order refused if built as 6.1 reads.
- **Fix.** 6.1: "**Before the insert**: `mayOrderItem` and the allergy re-check, whose flags go into the
  row. **After the insert**: the flags' notice and audit event, then the `dispense` movement…".
- **Needs a person.** No.

### DK10 (minor). An override the server finds no match for is not logged
- **Design.** 5.4: "`clear`: stored. `overridden`: stored, audit `order.allergy_override`." 5.3:
  `allergyOutcome` "→ `clear`, `overridden` (every match is in `overrideIds`) or `unchecked`".
- **Evidence.** Build plan 97: "a logged override". An allergy marked entered in error on the server
  after the phone's copy leaves the server no match, so the person's override, made with a reason, writes
  no override event; with an extra server match the outcome is `unchecked` and again no override event.
  With no match, "every match is in overrideIds" holds vacuously, so the vectors must choose.
- **Fix.** 5.4: "An order that carries `allergyOverride` writes `order.allergy_override` (`allergyIds`,
  `reasonLength`) whatever the server's outcome; `unchecked` adds `order.flagged` beside it." A vector:
  no match with an override.
- **Needs a person.** No.

### DK11 (minor). `stockAlerts` breaks Home's own rule, and "the lead of an outing" never ends
- **Design.** 7: "left out for a caller who holds neither `inventory.manage` nor the lead of an outing,
  whose list is always empty"; the phone list's key: "`phone`: any member".
- **Evidence.** `services/api/src/encounters/counts.ts` 6-11: "a number for a list the caller may not
  open is absent". Every member may open the phone list. A member who led any outing, ever, keeps the
  number and the tile.
- **Fix.** 7: "`stockAlerts` is sent to every member, as the list is open to every member (counts.ts);
  Home draws the tile for a holder of `inventory.manage`, or when the number is above 0." 10.1 step 7
  then reads "0 for the field user, the lead and Logistics".
- **Needs a person.** No.

### DK12 (minor). Two notices are missing their patient, and a held alert tells nobody
- **Design.** 6.1: "a reject writes none, and its sender gets `order_not_applied`, a notice kind with no
  text naming the order (as D89's)". 6.2 holds a sender without the key and names no notice.
- **Evidence.** A held change is let go of by its phone (`apply.ts` `hold`); D89's notices name the
  note as well (D104, 0022) and `flag_change_not_applied` its patient (0024; `review.ts` 486-512), so a
  phone that let go can open the chart. Naming the order alone, it names a record no read gives. A held
  patient alert or end that is rejected tells its sender nothing (D137's reason).
- **Fix.** 6.1: "`order_not_applied` names the order and its visit's patient, as
  `flag_change_not_applied` does (a visit with no patient names none)". 6.2: "a held alert or end that is
  rejected leaves `patient_alert_not_applied`, naming the alert and its patient". 6.3 and 8.8 list both.
- **Needs a person.** No (words: BM-93).

### DK13 (minor). A dispense lists an item the bag never carried, and Not carried can open a reminder
- **Design.** 4.2: "`carried boolean not null default true`…; a `not_carried` row clears `carried`; a
  `restock_in`, `received`, `setup_count` or `recount` row sets it". 5.2: `not_carried` "−current sum,
  to 0".
- **Evidence.** A dispense of an item the bag does not list makes its first row, `carried` true by the
  default, so the bag lists it on every phone: the case DP5 asked for. Not carried of an item whose
  minimum is still in the bag's body takes it to 0 under the minimum and opens `below_minimum`, shown
  while `minimumHolds`.
- **Fix.** 4.2: "a row a `dispense`, `void` or `count_absorbed` makes starts with `carried` false".
  5.2: "a minimum counts only for an item the bag carries".
- **Needs a person.** No.

### DK14 (minor). A count's kind is guessed from the location, so a retry or a race becomes a correction
- **Design.** 7: "`POST /v1/inventory/counts` | `inventory.manage`; a count of a set-up location (a
  correction) also `team.manage_users` (PL-31)"; 5.3 `countDelta`: "0 means write nothing"; 4.2 `act_id`
  is on the movement rows.
- **Evidence.** Two people setting up one new bag: under the lock the second finds it set up, so
  Logistics is refused 403 and logged `access.denied` for an act it may do, and a Program Admin is
  refused `reason_invalid`. A set-up whose every line matches (an empty bag set up as empty) writes no
  movement, so nothing holds its `act_id`, and the form's retry (D115) is read as a correction too.
- **Fix.** 7: "The body names its kind (`setup` or `correction`); a set-up of a location set up since is
  409 `already_set_up`, shown at the desk; `stock_locations.set_up_act_id` keeps the set-up's id." The
  refusal joins I6-count's `refusals.ts`.
- **Needs a person.** No.

### DK15 (minor). "A DB test holds" a rule no migration holds
- **Design.** 4.1: "one to three per outing, the lead among them (PRD main 327; the API checks, a DB test
  holds it)"; I1-migration-locations' test lists it.
- **Evidence.** 4.1 designs no trigger or constraint for it; a database test can hold only what the
  database enforces.
- **Fix.** "…held by a deferred constraint trigger and its DB test", or "the API checks it and
  `inventory-outings.test.ts` holds it", and move the case out of I1-migration-locations.
- **Needs a person.** No.

### DK16 (minor). The phone and the portal draw "New test result" from different orders
- **Design.** 5.5: "a point-of-care result recorded in the last 7 days ('New test result'), from the
  orders the reader may see"; 8: the patient page shows "The same banners as the phone, computed by the
  server".
- **Evidence.** The phone holds orders of the chart's last three visits only (`RECENT_VISITS = 3`,
  `services/api/src/encounters/timeline.ts` 29-31) and its own; the portal's chart read carries no recent
  visits (timeline.ts 140-143), so the server reads all of them.
- **Fix.** 5.5: "The chart answer carries the lab orders of the last 7 days the reader may see, as
  record snapshots, and both sides draw from them."
- **Needs a person.** No.

### DK17 (minor). CO-19 belongs in "Decide early" by the document's own test
- **Design.** decisions-for-review.md, CO-19's "If changed later": "Much, once orders exist: what a
  reader saw can't be called back"; the reviser's open question 4 left it out.
- **Evidence.** "Decide early": rows whose late answer "cannot undo what was already sent".
- **Fix.** Add to "Decide early": "Which items' orders are sensitive, and who reads them (CO-19). The
  read rule is one function on the server, the phone and the test server; what a reader saw before
  can't be called back."
- **Needs a person.** No (the row stays counsel's).

### DK18 (minor). The tables copied are not the shape cited, and the device keys break 4's rule
- **Design.** 4.3: "`author_user_id`, `clock_verified`, `created_device_id`, `change_id`, … `received_at`,
  `updated_at` | | As `referrals`"; 4.2: "`recorded_by`, `clock_verified`, `device_id`, `change_id`,
  `received_at` | | As `patient_consents`"; 4: "Every foreign key to a team table is composite with
  `team_id`".
- **Evidence.** `referrals` has no `change_id` or `received_at` (0021 9-35); `patient_consents` no
  `received_at` (0009 231-235); both key `devices (id)` by one column, and `devices_team_id_key` comes
  only in 0030, after 0027 to 0029. `patient_flag_changes` (0024 15-55) has `change_id`, `approved_by`
  and `received_at`.
- **Fix.** 4.3 and 4.4: "As `patient_flag_changes` (0024), `approved_by` among them"; 4.2 lists
  `received_at` as its own; and either add `devices_team_id_key` in 0026 so every device key is
  composite, or say device keys stay one column, as 0009's and 0021's do.
- **Needs a person.** No.

### DK19 (minor). PRD main 954 puts a kit edit's reason in the audit log; the design does not, unsaid
- **Design.** 9: "`inventory.recounted` | A correction | each line's `{itemId, before, after}`; never the
  reason, which stays with its movement (PL-14)"; D162 cites "PRD main 954".
- **Evidence.** PRD main 954: "All three need a reason, and the audit log records the old value, new
  value and reason." PL-14 is phase 5's rule for preset writes. Section 12 records no departure.
- **Fix.** 12 gains: "Departure: a kit edit's reason (PRD main 954) is kept with its movement and shown
  in the supply log, which is append-only, not in the audit log: free text in the chain can't be redacted
  (D41, PL-14)." PL-31's row cites main 954.
- **Needs a person.** The project lead (PL-31). Default: as designed.

### DK20 (minor). Four files missing from their cards
- **Design.** 13.2: "`services/api/src/routes/sync.ts`: I3-drain only"; "`services/api/src/patients/
  schemas.ts`: I2-chart-alerts"; I7-close: "`IMPLEMENTATION_PLAN.md` (the D-table from D150, section 6's
  rows, the phase's row)"; I1-wire: "`api/sync/schemas.ts` (… the notice kinds `order_flagged`,
  `order_not_applied`)".
- **Evidence.** The records route's description says each kind's read key and what reads as missing
  (`routes/sync.ts` 40-49; DC2's fix named it). The visit read's `records` description names its kinds
  (`patients/schemas.ts` 538-541). BF-11's Where: "Plan section 7 (at phase 6's close)". `Notice.kind`
  is `z.string()` (`sync/schemas.ts` 379): there is no list; its descriptions name kinds.
- **Fix.** I1-read-rule adds `api/routes/sync.ts` (the records route's description), and 13.2 reads
  "I1-read-rule, then I3-drain"; I2-visit-orders adds `api/patients/schemas.ts` (`records`' words), and
  13.2 reads "I2-visit-orders, then I2-chart-alerts"; I7-close adds section 7 (BF-11's accounts, and
  "Phase 6's, from its review": CO-16, CO-19); I1-wire's parenthesis reads "the notices' descriptions".
- **Needs a person.** No.

### DK21 (minor). Three sentences contradict others
- **Design and evidence.** (a) 6.3: "Not mirrored… the inventory and push routes", while its list mirrors
  `GET /v1/inventory/field-bundle` and `GET /v1/inventory/alerts?surface=phone`. (b) 13.1: "IF may move to
  any wave before phase 11", while 8 says "The focus ring is IF's (plan risk 15), landed before these
  screens" and risk 15 "before the phase's screens". (c) 6.4 and D164: "`_v5`", while 13.2 says I0-held
  takes `_v5` if its count needs a column, and I1-local-db "the next step".
- **Fix.** (a) "the portal's inventory routes and the push routes". (b) "IF may move to any wave before
  I4", or drop the sentence. (c) 6.4 and D164: "the next additive step (`_v5`, or `_v6` if I0-held took
  `_v5`)".
- **Needs a person.** No.

### DK22 (minor). A bundle's line names its bundle to readers its sensitive lines are hidden from
- **Design.** 4.3: "`bundle_id`, `bundle_version`, `map_id` | … | Where a suggested line came from";
  5.1's `orderVisibleTo` reads a mapped line by its note, and a bundled line by its item only.
- **Evidence.** A team's own Injection bundle holding the Injection kit (sensitive) and an unmarked
  sharps container: the container's order, read by Billing/Data and the CHW preset, names `bundleId`, the
  Injection bundle, whose name every phone's presets hold. The platform's own sensitive bundles hold one
  kit each (`packages/presets/data/platform.json`), so only a team's bundle shows it.
- **Fix.** 5.1: "a line a bundle suggested is read by the strictest marks among that bundle's lines at its
  version, as a mapped line is read by its note."
- **Needs a person.** Counsel, with Brooke and Mercy (CO-19). Default: as above.

### DK23 (minor). A bag's owner cannot record restocking their own bag, and no reading says so
- **Design.** 5.2: "`restock_out` and `restock_in` | `inventory.manage`"; 4.1 `owner_user_id`; BM-101.
- **Evidence.** PRD main 960: "the person (or Logistics, for a teammate) enters which items were added
  and how many"; main 474: "a bag may have an owner for supplies a person carries themselves". Healthcare
  Staff hold `inventory.view` only (0002 93-95).
- **Fix.** 12 gains a reading, and 11 a row: "Who records a restock of a bag its owner carries? Default:
  `inventory.manage`, Logistics for a teammate (PRD main 960); an owner without it asks Logistics".
- **Needs a person.** Brooke and Mercy: a new row, BM-104, Where 5.2 and 7.

### DK24 (minor). Three wording gaps
- **Design and evidence.** (a) 8.3: "a recorded allergy to {substance} ({severity})": severity is
  optional and may be `unknown` (`values.ts` 162-174). (b) 9: "{n} supply items need a restock." and "{n}
  tasks due today" read wrongly at 1. (c) A correction's and Not carried's reason is shown in the supply
  log to every `inventory.view` holder; phase 5's reason box says "Don’t put patient names here."
  (`apps/portal/src/components/presets/ReasonBox.tsx`).
- **Fix.** (a) "…to {substance}." when no severity is known. (b) `pushMessage(key, count)` words 1 in the
  singular; its vectors pin 1. (c) 8: "the count's reason box says 'Don’t put patient names here.', as
  phase 5's".
- **Needs a person.** Brooke and Mercy (BM-93), for the words.

## Checked and sound

- The revision touched only the three documents: `git diff --stat 1fe1632..HEAD`.
- The findings table matches the reports: 95 rows, 27/25/22/21 by lens, 4 blockers, 49 major, 42
  minor, 13 "Applied in part" (DC2, DC14, DC21, DP1, DP5, DP8, DP21, DP22, DR1, DR6, DR14, DU9, DU20),
  each with a reason; each finding's text was found in the section its row names.
- Section 13.4: 95 cards, X 32, R 36, T 27; I0 4, IF 1, I1 27, I2 17, I3 8, I4 12, I5 6, I6 13, I7 7;
  no duplicate id; every Needs names a card or a unit (`check-scripts/cards.py`).
- Section 11's 35 rows each match a decisions row with the same item number ("Phase 6 design 11 #N"),
  in its decider's section, "Chosen, not yet built (phase 6)"; the intro's 196 (35, 103, 19, 39) matches
  a count of the rows (`check-scripts/rows.py`).
- `node tools/decisions-check.mjs`: exit 0, "354 markers clean, 94 naming their row and 260 by rule";
  `card-check`, `phi-guard`, `git diff --check` and gitleaks on 1fe1632..HEAD: exit 0.
- DC2, DR2, DU7: I1-read-rule owns `read-rules.ts`, `review.ts` (`shownChange`, `asRead`, `leftOut`)
  and `apply.ts` (`fieldForAnswer`), the one copy's three users (read-rules.ts 8-16; review.ts 216-304,
  764-864; apply.ts 172-197).
- DP1, DR1: the three levels follow phase 4's table (lifecycle 6.4: a sensitive type needs
  `patients.view_sensitive`, a treatment section also `chartMedical`); the six marked items exist with the
  categories 2.2 gives (platform.json).
- The rise-only mark reaches the installer through `changedFixedFields`, which the installer already
  calls (`packages/presets/src/install.ts` 19, `rules.ts` 201-215), so I1-preset-fields needs no
  installer edit; preset bodies are `z.unknown()` in the contract (`routes/presets-admin.ts` 47), so I1a
  changes no generated file.
- DC7, DR4: alerts imported as records with ids in `_chart`, as flag changes are
  (`chart_cache.dart` 59-63, 209-210); a recent visit's record snapshot can be imported at a void, as a
  referral's is (`encounters/referrals.dart` 210-236).
- DC8: orders join `recordsMadeAt`, each logged `patient.viewed` (`encounters/read.ts` 521-522, 599-631).
- DC3, DR14: `applyInSavepoint` catches `DefinitionError` and class 23 only (apply.ts 391-410);
  `definition_error`'s sentence exists (`sync_labels.dart` 94).
- DC20: `signedUnder`'s time rule and the addendum's `notBefore` are as 5.1 says (signed-under.ts
  64-105; note-addendum.ts 75-81).
- DC13: the once-per-form id and `id_taken` (`patients/flags.ts` 47-134); D98's own-transaction refusal
  (`auth/context.ts` 231-257); `requireAny` exists for the field bundle's either key.
- DC14: `Deps` (types.ts 9-18) is built in `bootstrap.ts` 64 and by hand in `harness.ts`, `sync.test.ts`
  2298 and `presets-store.test.ts` 79; `devices` has no `(team_id, id)` (0004 8-30).
- DR13: every upsert target the design names starts with `team_id` (`stock_balances`, `push_outbox`,
  `device_push_tokens`).
- DR5: sums commute, a count does not; `count_absorbed` nets a late dispense to nothing.
- DU1, DU2, DC5: I0 carries risks 11 to 14 and 16, IF risk 15, matching the plan's risks as revised; the
  eight pages of risk 14 exist; each wave's two units own disjoint files (waves 1, 2, 5, 6, 7, 8 checked
  against 13.2).
- I0-sweep's callers: every file that calls an entity's load by id is in its row
  (`grep` of `.load(` under `services/api/src`; corrections.ts and field-reviews.ts through `loadPatient`).
- Every phone, portal and tool path 2.1 and 13.4 name as existing exists at 1fe1632 (checked one by one).
- Code facts of 2.1: keys and roles (permissions.ts 12-37, 0002 87-97), `CAPABILITIES` (96-170),
  `readNeed`/`readsRecord`/`flagChangeShown`, `missingParent`/`missingProblem` (entities/index.ts 54-72),
  local schema v4 and `clearServerData` (local_db.dart 21, local_store.dart 2998-3036), the refreshers'
  order (app_providers.dart 141-173), Home's counts (counts.ts 6-67), `QUERY_PATTERNS`
  (spec.test.ts 66-144), the Quick encounter's Medication section, the platform data's counts.
- The PRD lines cited were each read (main 99, 104, 121, 125-127, 327, 330, 331, 362, 366, 379, 382,
  404, 409, 418, 424-450, 467-479, 497-501, 575, 579, 581, 590, 600, 601, 746, 772, 784, 836, 852, 879,
  930, 948-968; Build plan 93-98); copies identical to Nov 26 (sha256).
- The Done when story's people are the seed's (`db/seed/seed.ts` 25-60).

## Could not check

- No phase 6 code exists; no rule was run. The two timing faults (DK1, DK2) were worked by script over the
  design's own rules, not over code.
- Push delivery, the provider's accounts and counsel's answers (CO-16, CO-19).
- Anything on Postgres 17, and the 23505 of DK1 on a real database (reasoned from 4.2's index).
- Phase 7's design (its line 32 on Request supplies, and "The outing, absorbed"), which the reviser left
  for the coordinator.
- The portal job's time after I0-split, and local CI's time (fixed ports under the shared lock).
- The two widgets the PRD export replaces with placeholders.
- Whether I0-held needs a phone schema column (DK21 (c) depends on it).
