## Your unit: I2, the inventory routes and reads (section 13.4, "I2 The inventory routes and reads"; design sections 4, 5.2, 5.3, 5.6, 6.3, 6.4, 7, 9 and 10.1)

You build the server's online inventory: the locations and their stock, restocks, receipts and counts, the outings, the field bundle the phone pulls, the stock alerts and Home's count of them, the supply log, the orders a visit read and a chart carry, and the orders to review. You also build the test server's mirror of the reads the phone takes, the Done when's story as vectors, and the demo team's stock. Your base is on the PR with CI green: I1a (migrations 0027 to 0031, every table this phase writes, the vectors, the three preset fields and the pure functions) and I1b (the two synced entities, `encounter_order` and `patient_alert`, their read rule, the one writer of stock movements, the phone's side and the test server's mirror of the sync rules, the contract). You call what they built and change none of it.

Beside you runs I0-words, on the portal's tables (`apps/portal/**` only). You touch no file of the portal, and it touches none of yours (13.1, wave 5: disjoint).

Read, in this order:
- The design: its top matter and Status; 4 (the tables you write and read, with what each guard refuses); 5.2 whole (stock); 5.3's table (which pure function lives where); 5.5 (the banners: which orders and alerts a chart carries); 5.6 whole (who is shown a stock alert); 6.1's and 6.2's read rules; 6.3 and 6.4 whole; 7 whole (every route, its key, its answer, its refusals and its audit event); 9 (the audit events and what each may name); 10.1 (the Done when's story); 10.2's rows for your cards; 11's rows your markers name (PL-27, PL-28, PL-29, PL-31, TM-37, TM-38, BM-86, BM-87, BM-97, BM-101, CO-19); 12; 13.1 to 13.3; and 13.4's I2 table.
- The recipes in `docs/plan/patterns/`: `api-route.md`, `permission-check.md`, `audit-event.md`, `fake-mirror.md`, `shared-vectors.md`, `contract.md`, `seed-data.md`.
- Models already on the branch:
  - an online write with an act's id made once per form, `id_taken` for an id another act holds, the team lock first: `POST /v1/patients/{patientId}/flags` (phase 5);
  - a read that logs `patient.viewed` in its transaction and is refused when it can't: the visit read, `services/api/src/encounters/read.ts`;
  - a count a list's own function gives, absent only for a list the caller may not open: `services/api/src/encounters/counts.ts` (D99);
  - the test server's reads and their pins: `apps/mobile/test/sync/fake_server.dart` and `fake_reads_test.dart` (phase 5's reads);
  - the API's own team filter on a connection that bypasses row-level security: `services/api/test/bypass-scope.ts`, and `sync.test.ts`'s bypass describe.
- I1a's reports: `{{S}}/p6/reports/i1a.md` and `{{S}}/p6/reports/i1a-fix.md` ("Signatures others call", "Lines for later units' cards"), and I1b's: `{{S}}/p6/reports/i1b.md` ("Signatures", what `movements.ts` takes of a count and a restock, and what it leaves to your routes) and its two reviews, `{{S}}/p6/review-i1b/review-a.md` and `review-b.md`. Where your base's design and those reports differ on what was built, the code at your base holds, then the reports.

### The cards, in the order of their Needs

1. **I2-done-when** (X): `packages/contract/test-vectors/inventory-done-when.json`, 10.1's story, written before any test that walks it:
   - the Done when in Build plan 98's words (the design's top matter quotes them);
   - its people, the seed's: a Program Admin; Logistics, who builds the outing and goes on it; a Healthcare Staff field user, who dispenses; a second Healthcare Staff member, the outing's lead. Each has signed in on a device of their own and registered a push token on it;
   - the bag, the item (Non-Medical), team stock's receipt, the outing;
   - each of the nine steps, with its expected answer in each place that walks it (the API, the phone on its test server, the phone against the real API, the screens, the portal).
   Nothing of yours walks it whole: the API's walk is I7-server's, after I3 builds the push routes and the drain; the phone's and the screens' are I7's and I4's; the portal's is I6's. Your route tests may read its people and numbers, and no test of yours asserts a push.
2. **I2-tests** (X): the test files 13.4 names, written before the routes they hold: `services/api/test/inventory-{locations,stock,restock,counts,outings,field-bundle,alerts}.test.ts`, `orders-{visit-read,review}.test.ts`, `chart-alerts.test.ts`, `me-counts-stock.test.ts`. Each, for its routes:
   - another team on the bypass scope (`bypassRowSecurity`): its bag, outing, movement, alert, order, patient alert and location are absent, refused or untouched, and the case fails with the team taken out of your SQL;
   - each logged read refused when its audit event can't be written;
   - each write whose audit insert is forced to fail writes nothing;
   - each writer seen to take the team lock first (as phase 5's flag route's test shows it);
   - each act's id made once per form: the same act sent again answers what its rows hold and writes nothing more; an id another act holds is 409 `id_taken`;
   - in `inventory-counts`: a count written once, its kind from the body, `already_set_up` and `not_set_up`;
   - in `inventory-outings`: an outing's members (one to three, the lead among them) and each refusal of 7.
   Write each case before its rule, see it fail for the right reason, then build the rule.
3. **I2-locations** (T): `services/api/src/routes/inventory.ts`, `services/api/src/inventory/locations.ts`, `services/api/src/app.ts`. `GET /v1/inventory/locations` and `PATCH /v1/inventory/locations/{id}` (the owner; `PLAN-OPEN (PL-29)`).
4. **I2-stock-log** (T): `services/api/src/inventory/reads.ts`. A location's stock (an item it no longer carries, with a balance other than 0, listed as not carried: 4.2) and the supply log, `GET /v1/inventory/movements`:
   - each movement's visit and order only where `orderShown` gives the reader that order;
   - a movement whose order is hidden from the reader shows its bag, item, quantity, reason and day only, and is listed after that day's other lines, by item, so neither its place in the list nor a page's cursor tells its time (`PLAN-OPEN (CO-19)`);
   - `inventory.log_viewed {patientIds, count}` when any visit was shown, naming every patient whose visit it showed (D33's shape).
5. **I2-restock** (T): `services/api/src/inventory/restock.ts`. `POST /v1/inventory/restocks` (from team stock or from outside: `PLAN-OPEN (TM-38)`) and `POST /v1/inventory/receipts`. A restock from team stock is two movements, `restock_out` and `restock_in`, one item and one quantity, sharing a `pair_id`, written in one transaction through `writeMovement`. The database does not hold the two rows to each other (I1a's verification's limits), so your test does: each line's out and in, of the same item and quantity, or nothing.
6. **I2-counts** (T): `services/api/src/inventory/counts.ts`. `POST /v1/inventory/counts`:
   - a set-up or a correction, by the body's `kind`: 409 `already_set_up` (a set-up of a location set up since the form opened) and `not_set_up` (a correction of a location never set up);
   - one row per line, under the team lock: the server reads the balance and writes `countDelta`'s quantity, a line that matches written as 0 (4.2). The database does not hold a count's quantity to the count less the balance before (I1a's verification's limits), so your test does, with a movement written between the form's read and its post;
   - the correction's key: `inventory.manage` and `team.manage_users` (`PLAN-OPEN (PL-31)`); Recount due (`PLAN-OPEN (BM-97)`);
   - `POST /v1/inventory/locations/{id}/items/{itemId}/not-carried`, as a correction: one `not_carried` movement.
7. **I2-outings** (T): `services/api/src/inventory/outings.ts`. `GET` and `POST /v1/inventory/outings` and `POST /v1/inventory/outings/{id}/end`, with every refusal of 7 (`PLAN-OPEN (PL-28)`, `(TM-37)`). Ending an outing makes its members' held pushes due: that part is I3's (I3-outbox edits this file after you); leave a comment where it goes and build nothing of the push.
8. **I2-field-bundle** (T): `services/api/src/inventory/field-bundle.ts`. `GET /v1/inventory/field-bundle`, 6.4's bundle: the team's outings whose service date is the server's UTC date or a day either side, each with its lead, members and bags; the bags the person owns; per bag the items it lists, each with `inStock`, no number (`PLAN-OPEN (BM-101)`).
9. **I2-alerts** (T): `services/api/src/inventory/alerts.ts`. `GET /v1/inventory/alerts?surface=portal|phone`, by `alertVisibleTo` (5.6; `PLAN-OPEN (PL-27)`, `(BM-86)`, `(BM-87)`), with `onRun`, the same whether or not anything is held.
10. **I2-home-count** (T): `services/api/src/encounters/counts.ts` and `services/api/src/routes/encounters.ts` (its summary): `HomeCounts.stockAlerts`, the length of the phone surface's own rows by the alerts list's own function, sent to every member.
11. **I2-visit-orders** (T): `services/api/src/encounters/read.ts` (`recordsMadeAt` gains orders by `orderShown`, each logged `patient.viewed` on its entity and id) and `services/api/src/patients/schemas.ts` (the visit read's `records` description names orders).
12. **I2-chart-alerts** (T): `services/api/src/patients/charts.ts` and `services/api/src/patients/schemas.ts`: the chart answer's `alerts` (record snapshots by `patientAlertShown`, active and ended) and `labOrders` (the group's lab orders of the last 7 days that `orderShown` gives the reader), each carried lab order logged `patient.viewed`.
13. **I2-review** (T): `services/api/src/routes/orders.ts`, `services/api/src/orders/reads.ts` (new), `services/api/src/app.ts`. `GET /v1/team/orders-to-review` by `orderShown`: IDs, flags, author, time, never a reason; `order.review_viewed (patientIds)`.
14. **I2-fake-reads** (X): `apps/mobile/test/sync/fake_server.dart` and `apps/mobile/test/sync/fake_reads_test.dart`. `GET /v1/inventory/field-bundle`; the chart's `alerts` by 6.2's read rule and its `labOrders` by `orderVisibleTo`; `GET /v1/inventory/alerts?surface=phone` by `alertVisibleTo`; each read the team's rows alone. The visit read, `recentVisits` and `/v1/me/counts` stay scripted (`scripted_api.dart`): say so in the fake's header, as 6.3 does.
15. **I2-permissions** (R): `services/api/test/permissions.test.ts`: a `ROUTES` row for each route of this unit; the count correction and Not carried refused for Logistics.
16. **I2-contract** (R): `pnpm contract:generate`, committed with the change that needs it, and the last commit regenerating on top of all the others; `packages/contract/test/spec.test.ts` (`QUERY_PATTERNS`: the outings' `date` and the supply log's `from` and `to`, on exactly those paths).
17. **I2-seed** (R): `db/seed/demo-inventory.ts` (new), `db/seed/seed.ts`, `db/test/demo-inventory.test.ts` (new): stock, an owner and an outing with its members for the demo team's bag, by the recipe `seed-data.md`. Each row as the API writes it: a movement per change with its audit event, balances the sum, alerts by `alertEffect`; a second run writes nothing; the PHI guard passes.

**Land together** (13.1, "Sync rules land with their mirror"): I2-field-bundle, I2-alerts, I2-chart-alerts and I2-fake-reads land in one push. The coordinator lands your unit whole, so commit them as you go and keep the fake's commit beside the reads it mirrors.

### What I1a and I1b left for your cards

Re-read I1b's report for each signature before you call it: the names below are as I1b's build left them when this brief was written, and its reviews may have changed one.

**Writing movements (I1b's `services/api/src/inventory/movements.ts`):**
- `writeMovement(tx, audit, input: MovementInput): Promise<MovementWritten>` is the one writer. It takes the team lock itself (re-entrant in your transaction), makes the location on its first movement (`ensureLocation(tx, teamId, bagId | null)`), finds the outing the movement is on, follows a late movement with the count that already held it, and opens and closes the line's alerts with their audit events. Your routes call it for every movement and write none themselves.
- `MovementInput` takes the signed `quantity`, the `reason` (`MOVEMENT_REASONS`, but `count_absorbed`, which the writer writes), `counted` for a count line, `note`, `actId` and `pairId`, `at` (null for an online act: the server's receipt), `recordedBy`, `clockVerified`, `deviceId` and `changeId` (null for an online act), and `namedOuting`.
- One row a statement, and a row before any row that names it: the writer keeps that, so call it once per movement, in order.
- A write to `stock_balances` outside the movement trigger is refused (42501). Read balances; never write them.
- A wrong write is refused as class 23 naming its constraint (I1a's report lists them). A valid route that meets one is a bug.

**Reading orders and alerts (I1b's `services/api/src/sync/read-rules.ts`, I1a's `orders/` and `alerts/`):**
- Who reads an order: `orderShown(tx, reader, order)` with `Reader` (`{userId, permissions, credential}`) from `scopeReader(scope)`. It reads the item's marks at the order's version and as the team holds them now, and the stricter counts (CO-19). Every read of yours that carries an order or names one asks it: the supply log, a visit read, a chart's lab orders, the orders to review.
- Who reads a patient alert: `patientAlertShown` (I1a's `services/api/src/alerts/banners.ts`).
- Who is shown a stock alert: `alertVisibleTo` and `outingUnderway` (I1a's `services/api/src/inventory/rules.ts`), with `OUTING_WINDOW_HOURS`. `countDelta`, `alertEffect`, `outingOf` and `absorbs` are there too.
- A stored preset body may lack this phase's fields: a missing `allergenTerms` is none, `sensitivity` is `none`, `recountDays` is no recount.

### Rules for this unit

- **Every route that writes calls `lockTeamWrites` as its first statement**, then writes and audits in one transaction (7; lifecycle 5; D32).
- **An act's id is made once per form** (D115): stored on the rows it makes (`stock_movements.act_id`, `bag_outings.id`); the same act sent again answers what those rows hold and writes nothing more; an id another act holds is 409 `id_taken`.
- **Every key is known before the route reads anything**, so each is checked by `require`, which logs a refusal in a transaction of its own (D98). Existing permission keys only (the PRD allows no new ones). Row-level security is the second line.
- **Every read that shows a patient's visit or chart writes its event in its transaction**, and one whose event can't be written is refused.
- **No patient ID or item name in a path, query or log line.** A query carries an ID, a listed value, a numeric cursor or, on exactly the paths 7 names, a date (`^\d{4}-\d{2}-\d{2}$`, in `QUERY_PATTERNS`). Each audit event names what 9 says it names and nothing more: a count's correction never its reason, the orders to review never a reason, a stock alert's event never its item or bag by name.
- **Every refusal is the standard 403 with the key it lacked, logged, or a code shown to a person at a desk who can fix it.** None reaches a phone's queue.
- **The team in your own SQL**, with its bypass case, for every read and write by id (the first wave's rule).
- **Reads the phone takes land with their mirror** in the test server, pinned to the API's answer (D52), and answer only the team's rows (phase 5's S3).
- **You should need no migration.** I1a's tables hold everything. If the code shows one is needed, write it as a new file with the next number, never an edit of a merged one, and say why in your report.
- **Every route rule bites**: its key, its refusal, its team filter, its audit event, its lock, its act id. Take it out, see its test fail on an assertion, put it back. Record each bite in your bites file.

### Files

**Yours:**
- On the API:
  - `services/api/src/routes/inventory.ts` and `routes/orders.ts` (new);
  - `services/api/src/inventory/{locations,reads,restock,counts,outings,field-bundle,alerts}.ts` (new);
  - `services/api/src/orders/reads.ts` (new);
  - `services/api/src/app.ts` (the two routers);
  - `services/api/src/encounters/{read,counts}.ts` and `services/api/src/routes/encounters.ts` (its summary only);
  - `services/api/src/patients/{charts,schemas}.ts`;
  - the test files of I2-tests, and `services/api/test/permissions.test.ts`.
- `packages/contract/test-vectors/inventory-done-when.json`, `packages/contract/test/spec.test.ts`, and the generated contract.
- `apps/mobile/test/sync/fake_server.dart` and `apps/mobile/test/sync/fake_reads_test.dart`.
- `db/seed/demo-inventory.ts`, `db/seed/seed.ts`, `db/test/demo-inventory.test.ts`.
- `docs/decisions-for-review.md`: Where cells only, naming the file that now holds a row's marker.

**Not yours:**
- I1a's and I1b's files: read them and call them. `services/api/src/inventory/{rules,movements}.ts`, `services/api/src/{orders/rules.ts,alerts/**,push/**}`, `services/api/src/sync/**`, `apps/mobile/lib/**`, `packages/presets/**`, `db/migrations/**`, the other vector files. A fault you find in one goes in your report, with a probe, for the coordinator.
- `apps/portal/**` (I0-words, beside you), `.github/**`, `tools/**`.
- The shared test helpers: `services/api/test/harness.ts`, `services/api/test/bypass-scope.ts`, `apps/mobile/test/helpers/app_harness.dart`, `apps/mobile/test/sync/scripted_api.dart`. Say in your report what you need from them.
- Every other document.

### Whole suites at the end, under the lock

- `pnpm -s --filter @sineobex/db test`, `pnpm -s --filter @sineobex/api test`, `pnpm -s --filter @sineobex/contract test`
- `(cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test)`: your fake's change runs under every phone test
- `flock {{LOCK}} env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/live-sync.sh`
- `pnpm -s typecheck` covers the portal, which reads the generated contract: a change of a schema it uses shows there. Report it; don't fix the portal.
