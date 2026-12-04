# I1a report (phase 6, wave 3): tables, vectors, preset fields, pure functions

Worktree `/home/user/sineobex/.claude/worktrees/p6-i1a`, branch `p6/i1a`, base
`58147c908094e45977db54db600cef5640d8173e`, head `0b6023563aa1224b7974f8c2d8fde3c85798eaf3`.
Backup `claude/p6-wip-i1a`, pushed at the head. Bites:
`<scratch>/p6/i1a/bites.json`
(299), run by `run-bites.mjs` beside it (`node run-bites.mjs <worktree> [id...]`: on the committed
files, it takes each rule out, requires every test it names to fail on an assertion, never a load
error, puts the rule back and checks the file is as committed).

All 17 cards of I1a are done. One check is red, as foreseen: the API suite's two `CHART_TABLES`
tests in `services/api/test/patients-charts.test.ts` fail once 0030 adds `patient_alerts`, until
I1-alert-entity adds `patient_alerts: 'group'` to `services/api/src/patients/charts.ts`, a file
this unit may not touch (see Checks).

## Commits

| SHA | Subject |
|---|---|
| 781159206a271dee787bf1b1db4747e4bdb1a379 | Add stock locations and outings (migration 0027) |
| 0afb6a5c92f3d07bd10310b20c3836e152a6372c | Add the stock ledger, balances and alerts (migration 0028) |
| 3e22c2812f41d83bce7ae507203dc70e5b70241e | Build the stock tests' times from fixed values |
| 03c34bdf1b1239c3a1249f6347ec7658313ea3a5 | Add encounter orders (migration 0029) |
| 8e912c384f5262105fc8ca58317d5ff776f8f18f | Add patient alerts (migration 0030) |
| b2efabfbf18278ea345503f14b72dfd20ea4a0ea | Add push tokens and the push outbox (migration 0031) |
| 6102913fa8936619e59d5f70ee3c2abba9fd3ddd | Add the stock rules, written once each side, with their shared vectors |
| ada097aeaa5e66e79c1e6c15ebd0944208cfa111 | Add an item's allergy words and sensitivity and the recount window to preset bodies |
| cd145c3f5097b45fc9eb7c1be78431f56145286a | Pin that a sensitivity left out reads as none against a body at none |
| 31c98450a3074a10e9fb683c7499e26a4c7fcdd9 | Add the order rules, written once each side, with their shared vectors |
| 6759084f5f86466cee6a2367c896c743c35d6e71 | Add the allergy check, written once each side, with its shared vectors |
| 17c610ebf8338bad9fa515cee1022b0946dafae0 | Add a chart's banners and who reads a patient alert, written once each side |
| ab7ac045f784783bc10318c386aead315f7a9e24 | Add the fixed list of push sentences with its shared vectors |
| 0b6023563aa1224b7974f8c2d8fde3c85798eaf3 | Mark the platform's six sensitive items at their next version |

## Cards

### I1-migration-locations (X): done (7811592)

- `db/migrations/0027_stock_locations_outings.sql`: `devices_team_id_key` first; `stock_locations`
  (one team stock a team, a partial unique index; a bag's ID is its preset's; composite key to
  `team_presets`), `bag_outings` (the end set once, both or neither; the guard
  `guard_outing_end`: `bag_outings_ended_once`, `_keeps_<col>`, `_only_the_end`),
  `bag_outing_members` and `bag_outing_bags` (written once: `forbid_mutation` and the revokes; a bag
  on one outing a day; a bag row's day is its outing's, through a composite key to
  `bag_outings (team_id, id, service_date)`); the team policy on all four; `revoke delete`.
- `db/test/stock-locations.test.ts`: 33 tests.
- Bites (18, all on an assertion): `bites.json` ids `0027-*`.
- Readings beyond the design's table (not departures; each held by a test): team stock has no
  owner (`stock_locations_owner_of_a_bag`); an outing's bag is a bag, never team stock (its key
  points at `stock_locations (team_id, bag_id)`, unique already); an outing's bags take places from
  0, one bag a place (`bag_outing_bags_position`); members and bags are written once (the design
  says the outing's creation is "the only write of its members", and no route edits them).
- The device key's own bite is a pin only (`unique (id, team_id)`): taking the key out stops 0028 to
  0031 from applying, a load error, so each later table's composite device key carries its own
  bite.

### I1-migration-movements (X): done (0afb6a5, 3e22c28)

- `db/migrations/0028_stock_movements.sql`: `stock_movements` (append-only: `forbid_mutation` and
  `revoke update, delete`; the reason list; signed quantity within ±9999; 0 only for a count or
  `not_carried`; an order for a dispense or a void and only then, once each
  (`stock_movements_one_per_order`); an absorbed movement for `count_absorbed` and only then, once
  (`stock_movements_absorbed_once`); counted for the three counts and only then, never negative,
  0 for `not_carried`; a note for `recount` and `not_carried`; one line an act
  (`stock_movements_one_per_act`); never dated after its receipt; composite keys to the location,
  the item, the outing, the device and the absorbed movement); `stock_balances` (kept by the insert
  trigger `apply_stock_movement`: the sum, and `carried`, which a dispense, a void or an absorbed
  movement leaves as it was or starts false, `not_carried` clears, and a restock, a receipt or a
  count sets); `stock_alerts` (two kinds, one open a kind a line, closed once with its movement; the
  guard `guard_alert_close`); the team policy on all three; `revoke delete` on balances and alerts.
- `db/test/stock-movements.test.ts`: 29 tests, among them a 240-step seeded random walk checking
  every balance and `carried` against a model, and a sum check (`drift`) after it.
- Bites (40, all on an assertion): `bites.json` ids `0028-*`.
- Readings beyond the design's table (each held by a test): `stock_movements_absorbed_once`;
  `counted >= 0`; `not_carried` counts 0; ids default to `gen_random_uuid()` on movements and
  alerts (server-made rows); `clock_verified` not null with no default (as `patient_consents`);
  indexes `stock_movements_line (team_id, location_id, item_id, effective_at)` and
  `stock_movements_log (team_id, effective_at, id)`.
- **Departure (evidence and intent):** the design (4.2) says "a DB test checks that every balance
  equals its sum after random movements, so a direct write is caught". The random-walk sum check is
  there, and a write-time guard is added too: `guard_stock_balance` (trigger
  `stock_balances_by_movements`) refuses any insert, update or delete on `stock_balances` not made
  by the movement trigger (`pg_trigger_depth() < 2`), from the app role or the owner, with 42501.
  A direct write is then refused when it is made rather than found later. The sync and act writers
  never write a balance themselves (they insert movements), so nothing the design describes is
  stopped. Stale: 4.2 (line 361) "so a direct write is caught", 12's row (line 677) "a direct write
  to a balance caught by the sum check" and the card (line 889) "a direct write to a balance caught"
  (it is refused).
- 3e22c28: the outing tests' end time, the ledger's phone-ahead case and an update meant to touch
  nothing read the clock; each now takes a fixed value (the brief's "no real clock in a test").

### I1-migration-orders (X): done (03c34bd)

- `db/migrations/0029_encounter_orders.sql`: `encounter_orders` as 4.3's table, the shape of 0024:
  quantity 1 to 999; `item_version` and `bundle_version` from 1; the source list; a note exactly
  with a map; result 1 to 120 and lot 1 to 40 trimmed; override ids 1 to 30 with a reason of 3 to
  300, both or neither; `review_flags` a subset of the three, not null, default empty; the void's
  three parts all or none, its reason 3 to 300; never dated after its receipt; composite keys to
  the visit, the item, the bag, the bundle, the map, the outing, the phone and the note; the touch
  trigger; the guard `guard_order_void` (trigger `encounter_orders_one_void`):
  `encounter_orders_voided_once`, `encounter_orders_keeps_<column>`, `encounter_orders_only_the_void`,
  `encounter_orders_void_version`, `encounter_orders_void_bookkeeping` (field `voided` at 1 beside
  the others, its meta beside the rest, the meta's `by` the voider), all class 23; the team policy;
  `revoke delete`. Then the movement's key to its order (`stock_movements_team_id_order_id_fkey`),
  and `patient_of_change` replaced with 0026's body plus the `encounter_order` and `patient_alert`
  branches, every new read naming `v_team`.
- `db/test/encounter-orders.test.ts`: 25 tests. `db/test/stock-movements.test.ts`: `orderFor(team)`
  now inserts a real order. `db/test/patient-of-change-team.test.ts`: the last case adds four order
  probes a chart (the order row with a void's value; a create naming the visit; a create naming a
  held visit; a void of a held create) and two crossed ones (their order's ID with our visit in
  the value, ours expected; an order create they hold naming our visit, null expected), which the
  team conditions of the two new reads each decide.
- Bites (42, all on an assertion): `bites.json` ids `0029-*`, the four `0029-poc-*` on the probe
  test.
- Readings beyond the design's table (each held by a test): `location_id`'s key is to the bag's
  preset (`team_presets`), not `stock_locations`, since a bag's location row may not exist until its
  first movement; the note's key is `(team_id, encounter_id, note_id)` to 0018's
  `encounter_notes_team_id_encounter_id_id_key`, so a mapped line's note is one of its own visit
  (the sync rule's `note_other_visit`, held in the table too); override ids 1 to 30 (the wire's
  bound); `created_at`; `voided_by` and `approved_by` keys to users; the visit index
  `encounter_orders_encounter (team_id, encounter_id, ordered_at, id)`.
- For the sync rule (I1-order-entity): 6.1 stores an unknown `mapId` as null;
  `encounter_orders_note_with_map` then needs its `noteId` stored null with it, or the insert is
  refused as class 23.

### I1-migration-alerts (X): done (8e912c3)

- `db/migrations/0030_patient_alerts.sql`: `patient_alerts` as 4.4: kind in safety, clinical,
  other; text 1 to 200 trimmed; `sensitive` not null with **no default** (a writer that leaves it
  out is refused rather than showing the alert to every reader); status active or ended; the end's
  reason (3 to 300), who and when with the ended status, all three or none
  (`patient_alerts_end_with_status`); `recorded_at` not null (as an allergy's; no check against the
  receipt, which 4.4 does not ask for); composite keys to the patient and the phone; the touch
  trigger; the guard `guard_patient_alert_end` (trigger `patient_alerts_one_end`):
  `patient_alerts_ended_once`, `_keeps_<column>`, `_only_the_end`, `_end_version`,
  `_end_bookkeeping` (field `ended`); the team policy; `revoke delete`; index
  `patient_alerts_patient (team_id, patient_id, status)`. No team index trigger (D40; pinned).
- `db/test/patient-alerts.test.ts`: 21 tests. The probe test's last case adds two alert probes a
  chart (the alert with an end's value; a held create's end), their team conditions decided by
  their alerts asked in our team.
- Bites (27, all on an assertion): `bites.json` ids `0030-*`, four of them on 0029's
  `patient_of_change` alert branch and the shared held-create read.
- **Needs I1-alert-entity (I1b):** see Checks.

### I1-migration-push (X): done (b2efabf)

- `db/migrations/0031_push.sql`: `device_push_tokens` (primary key `(team_id, device_id)`; the
  phone a composite key through `devices_team_id_key`; `user_id` to users; platform android or ios;
  token 1 to 4096 characters with no white space; `device_push_tokens_team_id_token_key unique
  (team_id, token)`; `updated_at` with the touch trigger; `created_at`; index
  `device_push_tokens_user (team_id, user_id)` for a removal) and `push_outbox` (`id` defaulting to
  `gen_random_uuid()`; `message_key` in the three keys of 9; `count` from 1, default 1;
  `not_before` default now; `dedupe_key` matching `^[A-Za-z0-9_:.+-]{1,200}$`;
  `push_outbox_team_id_dedupe_key_key unique (team_id, dedupe_key)`; `sent_at`, `dropped_at`, never
  both; `attempts` from 0; `last_error` a code `^[a-z][a-z0-9_]{0,59}$`; `created_at`; partial
  index `push_outbox_due (team_id, not_before) where sent_at is null and dropped_at is null`). The
  team policy on both. The app role keeps every right on both (a sign-out, wipe or removal deletes
  tokens; the drain updates rows).
- `db/test/push.test.ts`: 16 tests (both column pins; one person on two teams in one hour is two
  rows; a token one phone's within its team, the same token on another team taken; the takeover
  upsert; keys; codes; policies; indexes).
- Bites (16, all on an assertion): `bites.json` ids `0031-*`.
- Readings beyond 4.5 (each held by a test): `created_at` on both tables; `count >= 1`;
  `attempts >= 0`; sent or dropped, not both; the code checks on `dedupe_key` and `last_error`
  (4.5's "no column that could hold ... free text", held in the table); the two indexes.

### I1-tests (X): done (6102913, ada097a, cd145c3, 31c9845, 6759084, 17c610e, ab7ac04)

- The vector files of 5.3, each `note`, `answeredBy` (each function, and the files that must
  answer it) and `cases`, under `packages/contract/test-vectors/`:
  - `stock-rules.json`: alertEffect 25 (a minimum raised above a balance opens at the next
    movement though it added stock; one lowered under an open alert closes at the next though it
    took stock; minimums off; an item no longer carried; a count back to the minimum; hand-written
    walks), countDelta 7, absorbs 7, outingOver 8, outingUnderway 8, outingOf 10 (the 20:00
    America/Detroit order on today's outing whose bag is also on tomorrow's, named and not named; an
    order given during a run that ended before it synced), alertVisibleTo 15 (both surfaces, on and
    off an outing under way), pickLocation 6.
  - `order-rules.json`: mayOrderItem 8, itemOffered 12, orderProblem 22, orderVisibleTo 17.
  - `allergy-check.json`: allergyMatches 18, allergyOutcome 8 (an override with no match is clear).
  - `chart-banners.json`: chartBanners 13, patientAlertShown 6.
  - `push-messages.json`: pushMessage 10 (each sentence at 1 and at 2, and the refusals).
  - `preset-bodies.json`: 9 valid cases (allergy words, each sensitivity, the recount window at
    both bounds, null, `3.0e1`) and 18 invalid ones (each bound, wrong types, null words, null and
    `Sensitive` and `true` as a sensitivity, 0, false, 6, 366, a fraction and text as a window).
  - `preset-rules.json`: changedFixedFields 26 to 39 cases (raises; lowerings; bodies written
    before the field; a unit change and a lowering together; allergy words and the recount window
    fix nothing).
- Readers, which hold no answers: `services/api/test/{inventory-rules,order-rules,allergy-check,
  chart-banners,push-messages}.test.ts`; `apps/mobile/test/inventory/rules_test.dart`,
  `apps/mobile/test/orders/{rules,allergy_check}_test.dart`, `apps/mobile/test/alerts/banners_test.dart`.
  Each checks it answers exactly the functions `answeredBy` gives its implementation, then every
  case. The stock reader also checks that each hand-written walk's steps chain, and walks one line
  2,000 seeded steps (no kind opened twice; the open kinds always those whose line is under). The
  preset cases are read by phase 5's readers (`packages/presets/test/schemas.test.ts`,
  `rules.test.ts`, `apps/mobile/test/presets/models_test.dart`).
- Seen failing first: the five server readers against stubs that threw "not built" (182 failures,
  `readers-first.log` in the scratch directory); the preset cases against the old schemas and rules
  (`preset-fields-first.log`). The phone's readers were written once the server's side passed; each
  phone rule's bite shows its reader failing on an assertion.
- Departures:
  - `answeredBy` is not in the design: a function that moves side fails a reader rather than going
    unread.
  - The lowering cases are `changedFixedFields` cases in `preset-rules.json`, not body cases in
    `preset-bodies.json` as the card says: a lowering is a rule between two bodies, and a body at
    any level is a valid body. Stale: card I1-tests (13.4, line 893) "with a lowering of
    `sensitivity` refused".
  - One allergy case beyond the design, "words with another between them are no run"
    ("Adhesive-free foam tape" against an "adhesive tape" allergy), pins that a run is contiguous.

### I1-preset-fields (T): done (ada097a, cd145c3)

- `packages/presets/src/schemas.ts`: `ITEM_SENSITIVITIES` (`none`, `sensitive`, `treatment`),
  `ItemSensitivity`; an item's `allergenTerms` (0 to 20 texts of 2 to 60) and `sensitivity`, the
  settings' `recountDays` (null, or 7 to 365; 0 refused), each `.optional()`.
- `packages/presets/src/rules.ts`: `RISING_FIELDS` (`item.sensitivity`, its levels from the
  lowest); `changedFixedFields` reports a lowering after the fixed fields. A level left out reads as
  `none`; a level it does not know reads below `none`, so a body holding one is a lowering, never a
  raise. `PLAN-OPEN (CO-19)`.
- `apps/mobile/lib/presets/models.dart`: `ItemSensitivity`; `ItemBody.allergenTerms` and
  `.sensitivity` read their defaults when left out and are written back only when the body held
  them; `SettingsBody.recountDays` and `holdsRecountDays` the same way; `presetsReader` gains the
  sensitivity codes; `presetsReaderRevision` stays 1.
- `apps/mobile/test/presets/models_test.dart`: the pin of `preset-bodies.json` moved to
  `5e9e9d67f1372797e230b2119d75a6470d8b13b9214ef87b76b54071faa7ed02` after looking; a test of the
  fields left out and given. `packages/presets/test/rules.test.ts`: "fixes the fields of 4.4, lets
  an item's sensitivity only rise (phase 6 design 4.3), and no others".
- cd145c3 pins that a sensitivity left out reads as none against a body at none: without it nothing
  held that reading, and reading it as below none would make every such platform update an offer.
- Bites: 26 (`preset-*` 15 on `schemas.ts` and `rules.ts`; `phone-terms-*`, `phone-sensitivity-*`,
  `phone-recount-*`, `phone-reader-sensitivity` 11 on `models.dart`).
- **Departure (evidence and intent): optional, with no default filled in.** The design asks for
  the fields "optional with a default in both parsers". A body without one reads as its default
  wherever it is read (`rules.ts`; the phone's getters), but the server's schema fills nothing in.
  Evidence: the installer stores the platform's bodies as written; every body stored before this
  phase lacks the fields; bodies are compared as stored (`store.ts`'s `sameBody` and
  `changedFields`). With zod defaults the API stored a parsed body holding them, so a save that
  changed nothing was no longer refused `no_change`, its audit named `allergenTerms` and
  `sensitivity` as changed, and the portal's update review listed both as changes
  (`presets-pages.spec.ts`'s review of an update on offer counts six rows and would find eight).
  Stale: 4.3 (line 389) "each with a default in both parsers (PL-21's rule)"; 13.3 (line 843)
  "optional with a default in both parsers"; card I1-preset-fields (line 894) "(the three fields,
  optional with their defaults)"; and the presets row of 2 (line 275) "joins a body optional, with a
  default (PL-21)".
- Readings: `RISING_FIELDS` is a constant of its own beside `FIXED_FIELDS`, which stays a list of
  the names a kind fixes (stale in its name only: 4.3, line 391, "`FIXED_FIELDS` gains a list of
  fields that may only rise"). Duplicate allergy words are kept (a valid case holds "latex" twice);
  the check reads them as one. The reader string's new codes make each phone pull its copy whole
  once after updating; the revision stays 1, since an older phone ignores the new keys and refused
  no body for them.

### I1-platform-marks (R): done (0b60235)

- `packages/presets/data/platform.json`: the Pregnancy test, Sexual health kit, Safe smoking kit,
  Safer crack use kit, Injection kit and Naloxone kit at version 2, each its version 1 body with
  `"sensitivity": "sensitive"` (94 to 100 entries). Version 1 stays as released. The Menstrual care
  kit is not marked (4.3 names six). No item carries `allergenTerms` (BM-103).
- `packages/presets/test/platform-data.test.ts`, "as phase 6 design 4.3 marks it": the six at their
  next version with nothing else of theirs changed; through `planTeamPresets` over a team holding
  every first version, an untouched copy takes the mark in place (`update`) and an edited one is
  offered it (`offer`, D133); no item has allergy words. `PLAN-OPEN (CO-19)` and `(BM-103)` join its
  marker block.
- `docs/decisions-for-review.md`: the Where cells of CO-19 and BM-103 name that test and the data.
  Their Default cells still say "Chosen, not yet built (phase 6)": only Where was this unit's to
  change.
- Outside the file list: `services/api/test/presets-routes.test.ts`'s "takes an update as a new
  preset" released its own next version of the Pregnancy test and expected it to be version 2; it
  now reads the version its release gave (3, past the platform's own 2), the one change the data
  asks of it.
- Bites: 4 (`platform-*`).
- Not run here: the portal end-to-end tests (not among this unit's checks). The comment in
  `apps/portal/e2e/presets-pages.spec.ts` "the platform ships version 1 of every entry, so no team
  is ever offered one in this database" is now wrong, and its Pregnancy test case would meet a
  version 2 on offer with an unlabelled "sensitivity" review row. The case counts no rows.

### I1-stock-rules-ts (T): done (6102913)

- `services/api/src/inventory/rules.ts`: `alertEffect`, `countDelta`, `absorbs`, `outingOver`,
  `outingUnderway`, `outingOf`, `alertVisibleTo`; `STOCK_ALERT_KINDS`, `OUTING_WINDOW_HOURS`,
  `Instant`. A text that is not an instant or a service date is refused with a RangeError, never
  guessed at.
- Bites: 18 (`stock-ts-*` 15; `stock-vector-*` 3, which change a vector and see the readers fail).

### I1-stock-rules-dart (T): done (6102913)

- `apps/mobile/lib/inventory/rules.dart`: `outingOver`, `outingUnderway`, `alertVisibleTo`, and the
  phone's own `pickLocation`; the rest are the server's alone, as 5.3's table says.
- Bites: 8 (`stock-dart-*`).

### I1-order-rules-ts (T): done (31c9845)

- `services/api/src/orders/rules.ts`: `mayOrderItem`, `orderProblem`, `orderVisibleTo`;
  `REVIEW_FLAGS` (as 0029's check), `CredentialFlag`, `OrderedItem`.
- Bites: 14 (`order-*`).

### I1-order-rules-dart (T): done (31c9845)

- `apps/mobile/lib/orders/rules.dart`: the same three and the phone's own `itemOffered`.
- Bites: 18 (`phone-order-*`, `phone-offer-*`, `phone-visible-*`, `phone-void-*`).
- Departures:
  - A CHW is offered an OTC item hidden, not disabled. 5.1's first rule hides a Medical item from a
    credential that charts no Medical note, and an OTC item is Medical (a medication category). The
    sentence "a student or a CHW is offered OTC items disabled (BM-63)" (5.1, line 419) holds for a
    credential that charts Medical but may not order, not for one that charts no Medical note.
    Stale: that sentence.
  - The phone's `orderProblem(String? value, LabResult? result)` takes the item's result, which is
    all it reads, where the server's takes `Pick<ItemBody, 'result'>`.

### I1-allergy-ts (T): done (6759084)

- `services/api/src/orders/allergy-check.ts`: `allergyMatches`, `allergyOutcome`,
  `AllergyOnRecord`, `AllergyOutcome`.
- Bites: 16 (`allergy-*`). The rule that a side normalizing to nothing matches nothing is held by
  two guards, either alone enough, so its bite takes out the normalization itself (both sides then
  compare raw text).
- Readings, pinned by vectors so the two sides cannot drift: a plural is another word; a latex
  allergy stops "latex-free" gloves; a side in a script the normalization does not read matches
  nothing, even raw-equal; words must be whole, in order and next to each other.

### I1-allergy-dart (T): done (6759084)

- `apps/mobile/lib/orders/allergy_check.dart`: the same two. It takes allergies as the phone holds
  them, `({String id, String substance, bool active})` (`AllergyView`'s fields), so the order
  screen passes the profile badge's list unchanged; the reader turns the wire's `status` into
  `active`.
- Bites: 16 (`phone-allergy-*`).

### I1-banners-ts (T): done (17c610e)

- `services/api/src/alerts/banners.ts`: `chartBanners`, `patientAlertShown`,
  `PATIENT_ALERT_KINDS`, `NEW_RESULT_HOURS`.
- Bites: 15 (`banner-*` 11, `alert-shown-*` 4).
- Departure: `chartBanners` takes the instant `now`, not `today`: "the last 7 days" is 168 hours
  back from now, which a date cannot say without a time zone teams do not have yet (TM-37). The
  vectors pin both edges (6 days 23 hours is new, 7 days is not) and a result dated after now by a
  phone whose clock ran ahead. Stale: 5.3's table (line 479) "`chartBanners({alerts, labOrders,
  today})`".
- Reading: `patientAlertShown` lives here, as 5.3's table and the card say. 5.5 (line 495) "one copy
  in `read-rules.ts`" and 6.2 (line 547) "in `read-rules.ts`" are stale about where the copy is:
  `read-rules.ts` (I1-read-rule) imports this one and asks it.

### I1-banners-dart (T): done (17c610e)

- `apps/mobile/lib/alerts/banners.dart`: the same two. `BannerTone` is its own enum with the wire's
  names (`danger`, `warning`, `info`, `neutral`); the screen that draws the strip maps `danger` to
  its critical colours.
- Bites: 14 (`phone-banner-*` 10, `phone-alert-shown-*` 4).
- Note: the server compares instants in milliseconds, the phone in microseconds, so two alerts of a
  kind recorded less than a millisecond apart could sort differently on the two. No vector holds
  such a pair.

### I1-push-text (T): done (ab7ac04)

- `services/api/src/push/messages.ts`: `pushMessage(key, count)`, `PUSH_MESSAGE_KEYS`
  (`stock_alert`, `note_incomplete`, `tasks_due`, as 0031's check), `PushMessage`. A key off the
  list, or a count that is not a whole number of at least 1, throws a RangeError naming which.
- Bites: 7 (`push-*`).
- Reading: section 9 gives `note_incomplete` only at 1 (phase 4 reserved it); its plural, "{n}
  notes are waiting to be finished.", is worded here (open question 2).

## Signatures others call

TypeScript (server):

- `services/api/src/inventory/rules.ts`: `alertEffect({openKinds, after, minimum: number | null})
  → {open, close}` (kinds in `STOCK_ALERT_KINDS` order); `countDelta({counted, current}) → number`;
  `absorbs({movementAt: Instant, countsAt: Instant[]}) → boolean`;
  `outingOver({serviceDate, endedAt: Instant | null, at})`, `outingUnderway(same) → boolean`;
  `outingOf({at, named: string | null, outings: {id, serviceDate, endedAt}[]}) → string | null`;
  `alertVisibleTo({surface: 'portal' | 'phone', hasInventoryView, hasInventoryManage,
  leadsAlertOuting, onOutingUnderway, kind, minimumHolds}) → 'shown' | 'held' | 'hidden'`.
  `Instant = string | Date`; `OUTING_WINDOW_HOURS = 36`.
- `services/api/src/orders/rules.ts`: `mayOrderItem({itemMedical, behaviour, chartMedical,
  orderMedications}) → CredentialFlag[]`; `orderProblem(value: string | null, item: Pick<ItemBody,
  'result'>) → 'result_invalid' | 'result_missing' | null`; `orderVisibleTo({isAuthor,
  isProgramAdmin, canViewPatients, readsMedical, viewSensitive, chartsMedical, itemMedical,
  sensitivity, fromNote: {readable} | null, voided}) → {visible, voidReasonShown}`; `REVIEW_FLAGS`.
- `services/api/src/orders/allergy-check.ts`: `allergyMatches({itemName, allergenTerms, allergies:
  {id, substance, status: 'active' | 'entered_in_error'}[]}) → string[]` (sorted IDs);
  `allergyOutcome({matches, overrideIds}) → 'clear' | 'overridden' | 'unchecked'`.
- `services/api/src/alerts/banners.ts`: `chartBanners({alerts: {id, kind, status: 'active' |
  'ended', recordedAt}[], labOrders: {orderedAt, voided}[], now}) → {key, tone, alertId?}[]`;
  `patientAlertShown({isAuthor, sensitiveProjection, sensitive}) → boolean`; `NEW_RESULT_HOURS`.
- `services/api/src/push/messages.ts`: `pushMessage(key: PushMessageKey, count: number) → {title,
  body}`; `PUSH_MESSAGE_KEYS`.
- `@sineobex/presets`: `ITEM_SENSITIVITIES`, `ItemSensitivity`; `ItemBody` gains `allergenTerms?`
  and `sensitivity?`, the settings body `recountDays?: number | null`, each absent in a body written
  before them; `RISING_FIELDS`; `changedFixedFields(kind, before, after)` now ends with the rising
  fields `after` lowers.

Dart (phone):

- `apps/mobile/lib/inventory/rules.dart`: `outingOver({serviceDate, endedAt, at})`,
  `outingUnderway(same)`, `alertVisibleTo({surface, hasInventoryView, hasInventoryManage,
  leadsAlertOuting, onOutingUnderway, kind, minimumHolds}) → AlertShown`, `pickLocation({itemId,
  bags: List<CarriedBag>, teamStockId}) → String`; `StockAlertKind` (`.code`), `AlertSurface`,
  `CarriedBag = ({String id, List<({String itemId, bool inStock})> items})`, `outingWindowHours`.
- `apps/mobile/lib/orders/rules.dart`: `mayOrderItem(...) → List<ReviewFlag>`,
  `itemOffered({visitKind, hasPatient, itemMedical, behaviour, chartMedical, orderMedications}) →
  ItemOffer` (`listed`, `disabled`, `hidden`), `orderProblem(String? value, LabResult? result) →
  OrderProblem?`, `orderVisibleTo(...) → ({bool visible, bool voidReasonShown})` with `fromNote:
  ({bool readable})?`; `ReviewFlag` and `OrderProblem` carry `.code`.
- `apps/mobile/lib/orders/allergy_check.dart`: `allergyMatches({itemName, allergenTerms, allergies:
  Iterable<({String id, String substance, bool active})>}) → List<String>`, `allergyOutcome({matches,
  overrideIds}) → AllergyOutcome`.
- `apps/mobile/lib/alerts/banners.dart`: `chartBanners({alerts: Iterable<BannerAlert>, labOrders:
  Iterable<({DateTime orderedAt, bool voided})>, now}) → List<ChartBanner>`, `ChartBanner =
  ({BannerKey key, String? alertId})`, `BannerKey` (`.code`, `.tone`), `BannerTone`,
  `patientAlertShown({isAuthor, sensitiveProjection, sensitive})`.
- `apps/mobile/lib/presets/models.dart`: `ItemSensitivity`; `ItemBody.allergenTerms` (`[]` when left
  out), `ItemBody.sensitivity` (`none` when left out); `SettingsBody.recountDays` (`int?`),
  `SettingsBody.holdsRecountDays`.

Tables: `stock_locations`, `bag_outings`, `bag_outing_members`, `bag_outing_bags` (0027);
`stock_movements`, `stock_balances`, `stock_alerts` (0028); `encounter_orders` (0029);
`patient_alerts` (0030); `device_push_tokens`, `push_outbox` (0031), with the constraints above.
Every key between them holds the team.

## Shared files, and files outside the list

- `packages/contract/test-vectors/preset-bodies.json` and `preset-rules.json`: cases added, none
  changed or taken out.
- `db/test/patient-of-change-team.test.ts`: the last case's probes. `db/test/stock-movements.test.ts`:
  `orderFor(team)` inserts a real order since 0029.
- `packages/presets/test/rules.test.ts`: the fixed fields test names the rising one.
- `services/api/test/presets-routes.test.ts` (outside the list): one case, for I1-platform-marks.
- `docs/decisions-for-review.md`: the Where cells of CO-19 and BM-103 only.
- Nothing under `services/api/src/sync/**`, `routes/**`, `app.ts`, `services/api/src/patients/`,
  `apps/mobile/lib/sync/**`, the screens, `apps/portal/**`, `db/seed/**`, `.github/**`, `tools/**`
  or the shared test helpers.
- The generated contract: `pnpm contract:generate` at the head changes nothing (exit 0).

## Checks (at 0b60235)

| Check | Exit | Result |
|---|---|---|
| `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck` | 0, 0, 0 | clean |
| `node tools/phi-guard.mjs` | 0 | 1264 files clean |
| `node tools/card-check.mjs` | 0 | 3 cards clean |
| `node tools/decisions-check.mjs` | 0 | 358 markers clean, 98 naming their row and 260 by rule |
| `git diff --check 58147c9..HEAD` | 0 | clean |
| `gitleaks git --redact --exit-code 1 --log-opts="58147c908094e45977db54db600cef5640d8173e..HEAD" .` | 0 | after every commit, and again at the end: 14 commits, no leaks |
| `pnpm contract:generate` | 0 | no change |
| db suite (lock) | 0 | 28 files, 489 tests |
| API suite (lock) | 1 | 65 files, 1932 tests: 1930 pass, 2 fail (below) |
| presets suite (lock) | 0 | 9 files, 739 tests |
| contract suite (lock) | 0 | 3 files, 23 tests |
| phone (lock): `tool/format_check.sh && flutter analyze --fatal-infos && flutter test` | 0 | 339 files formatted (0 changed); no issues; 4332 tests pass, 29 skipped |

The worktree was clean after the suites (`git status --short` empty).

The API suite's two failures, both in `services/api/test/patients-charts.test.ts`, "CHART_TABLES":
"lists every table with a patient_id column" (`expected [ 'patient_alerts' ] to deeply equal []`)
and "fails for a new child table until it is registered" (`expected [ 'patient_alerts',
'test_child_rows' ] to deeply equal [ 'test_child_rows' ]`). The test asks that every table with a
`patient_id` column be registered in `CHART_TABLES`, and 0030 adds one. Design 4.4 gives the line
(`patient_alerts: 'group'`) to I1-alert-entity, whose file `services/api/src/patients/charts.ts` is
not this unit's. A probe added that one line (`patient_alerts: 'group',`) in the worktree, ran
`services/api/test/patients-charts.test.ts` (28 of 28 pass, exit 0) and took the line out again
(`git diff --quiet` exit 0; nothing committed). So the line is all the API suite needs.

## Bites

All 299 bites of `bites.json` were run again on the head (`bites-final.log` in the scratch
directory): "299 bites, 0 failed", exit 0, each failing its tests on an assertion, and the worktree
clean after. 143 on the migrations (0027 18, 0028 40, 0029 42, 0030 27, 0031 16), 26 on the stock
rules, 26 on the preset fields, 32 on the order rules, 32 on the allergy check, 29 on the banners
and alert reader, 7 on the push sentences, 4 on the platform marks. Each was first run when its
rule landed.

## Stale design lines (docs/design/phase-6-orders-inventory-alerts.md)

- Line 275 (2, the presets row): "A later phase's field joins a body optional, with a default
  (PL-21)": optional, read as its default where it is read, never filled in.
- Line 389 (4.3): "Three optional fields join phase 5's bodies, each with a default in both
  parsers (PL-21's rule)": the same.
- Line 391 (4.3): "`FIXED_FIELDS` gains a list of fields that may only rise": it is `RISING_FIELDS`,
  beside `FIXED_FIELDS`.
- Line 361 (4.2): "so a direct write is caught"; line 677 (12): "a direct write to a balance caught
  by the sum check"; line 889 (card I1-migration-movements): "a direct write to a balance caught": a
  direct write is refused by `guard_stock_balance` when it is made; the sum check is there too.
- Line 419 (5.1): "a student or a CHW is offered OTC items disabled (BM-63)": a CHW, who charts no
  Medical note, is offered them hidden.
- Line 479 (5.3): "`chartBanners({alerts, labOrders, today})`": it takes `now`.
- Line 495 (5.5): "`patientAlertShown`, one copy in `read-rules.ts`", and line 547 (6.2): "The read
  rule is `patientAlertShown` (5.5), in `read-rules.ts`": the copy is in `alerts/banners.ts`, as the
  5.3 table and card I1-banners-ts say; `read-rules.ts` asks it.
- Line 843 (13.3): "optional with a default in both parsers": as line 389.
- Line 893 (card I1-tests): "with a lowering of `sensitivity` refused" in `preset-bodies.json`: the
  lowering cases are `changedFixedFields` cases in `preset-rules.json`.
- Line 894 (card I1-preset-fields): "(the three fields, optional with their defaults)": as line 389.

## What could not be done

- The API suite cannot be green from this unit alone: `CHART_TABLES` is I1-alert-entity's (above).
- The portal end-to-end tests and `tools/live-sync.sh` were not run: neither is among this unit's
  checks, and no sync rule changed. The portal's update review is touched by the new platform
  versions (I1-platform-marks).

## Needs another unit

- **I1-alert-entity:** `patient_alerts: 'group'` in `CHART_TABLES` (`services/api/src/patients/charts.ts`);
  until then the API suite fails the two tests above.
- **I1-order-entity:** an unknown `mapId` stored as null must store `noteId` null with it
  (`encounter_orders_note_with_map`); the allergy re-check calls `allergyMatches` with the server's
  active allergies and the item's current `allergenTerms` (left out: none); `mayOrderItem` and
  `orderProblem` read the item at the order's version.
- **I1-read-rule:** asks `orderVisibleTo` (`orders/rules.ts`) and `patientAlertShown`
  (`alerts/banners.ts`); a stored item body may lack `sensitivity`, which reads as `none`.
- **I1-movements and I2's stock writers:** insert movements only; a write to `stock_balances`
  outside the movement trigger is refused (42501).
- **I3-outbox, I3-drain, I3-tokens:** `dedupe_key` must be code characters (letters, digits,
  `_ : . + -`), up to 200: `<userId>:<messageKey>:<hour>` with an hour such as `2025-01-06T09` fits;
  a space does not. `last_error` must be a lower-case code. The conflict target is
  `(team_id, dedupe_key)`; a token's upsert's is `(team_id, device_id)`. The drain says each push
  through `pushMessage`, keyed by `PUSH_MESSAGE_KEYS`.
- **I6-preset-fields (portal):** `review.ts`'s `FIELD_LABELS` for `sensitivity` and `allergenTerms`,
  a left-out field shown as its default; the item form must not send a default the stored body
  leaves out (`saveItemAction` spreads the stored body, so it keeps what was stored); sensitivity
  offered only upward; the end-to-end review's row counts change once the labels are in; the stale
  comment in `apps/portal/e2e/presets-pages.spec.ts` above.
- **Whoever reads a stored preset body (I2, I4, I6):** a body may lack the three fields; read each
  as its default (`none`, no words, no recount).
- **The order screen (I4):** pass the profile badge's `AllergyView`s as `(id, substance, active)`
  records; any `allergyOutcome` but clear is the hard stop; `pickLocation` for the line's bag.
- **The banner strip (I4, I6b):** map `BannerTone.danger` to the critical chip colours.
- **The coordinator:** whether CO-19's and BM-103's Default cells now say built.

## Open questions

1. `patient_alerts.recorded_at` takes the phone's time unchecked (4.4 asks for no check against the
   receipt, unlike an order's `ordered_at`); should it be held to the receipt as orders are?
2. `note_incomplete`'s plural is worded here ("2 notes are waiting to be finished."); section 9 gives
   only the singular.
3. The order in which `CHART_TABLES` lands: with I1a, or I1a's API suite is red until I1b.
4. Should allergy text the normalization cannot read (a non-Latin script) match when raw-equal?
   Today it matches nothing; the vectors pin that.
5. Is a CHW to be offered OTC items hidden (as built) or disabled (5.1's sentence)?
6. Plurals and "latex-free": the words-only match misses the first and stops the second; both are
   pinned. A clinician may want stems or exclusions.
7. Should `presetsReader` move with the sensitivity codes (as built, one whole pull) or stay?
8. Should duplicate allergy words be refused rather than kept?
9. Should the server compare preset bodies with absent fields read as their defaults (`store.ts`)
   once the portal sends them, so a body that only fills in a default is no change?
10. Should CO-19's and BM-103's Default cells now say built (the coordinator's cell)?
