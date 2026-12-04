## 7. API routes that only work online
All follow `docs/plan/patterns/api-route.md`. **Every route that writes calls `lockTeamWrites` as its first statement**, as every online writer does (lifecycle 5), then writes and audits in one transaction. Every refusal is the standard 403 with the key it lacked, logged, or a code shown to a person at a desk who can fix it; none reaches a phone's queue. Each write carries a client `requestId`; the same one again returns the first answer. No path, query or log line carries a patient ID or an item name.

| Route | Key | Request → answer | Refusals | Audit event |
|---|---|---|---|---|
| `GET /v1/inventory/locations` | `inventory.view` | → team stock and every bag preset, A–Z, with name, owner, set-up state, item counts and open alerts | | none (no patient data) |
| `PATCH /v1/inventory/locations/{id}` | `team.manage_presets` | `{ownerUserId or null}` → the location. A bag is added, renamed and removed by phase 5's preset routes, not here | `owner_not_member`, `team_stock_fixed` | `inventory.bag_owner_set` |
| `GET /v1/inventory/locations/{id}/stock` | `inventory.view` | → items with balance and minimum | | none |
| `POST /v1/inventory/restocks` | `inventory.manage` | `{bagId, source: team_stock or outside, lines: [{itemId, quantity}]}` → new balances | `bag_archived`, `item_unknown` | `inventory.restocked` (bag, line count, total) |
| `POST /v1/inventory/receipts` | `inventory.manage` | `{lines}` into team stock → balances | `item_unknown` | `inventory.received` |
| `POST /v1/inventory/counts` | `inventory.manage`; a count of a set-up location also `team.manage_presets` | `{locationId, lines: [{itemId, counted}]}` → balances; under the team lock the server reads the balances and uses `countDelta` | `item_unknown` | `inventory.set_up` or `inventory.recounted` (lines, how many changed) |
| `GET /v1/inventory/movements` | `inventory.view` | filters (location, item, reason, dates), keyset pages → the supply log. `encounterId` only for a caller with `patients.view` | | `inventory.log_viewed` when encounter IDs were returned |
| `GET /v1/inventory/outings?date=`, `POST /v1/inventory/outings` | `routes.view`; `routes.manage` | `{serviceDate, leadUserId, name, bagIds}` → the outing | `bag_taken` (already out that day), `bag_archived`, `lead_not_member` | `inventory.outing_created` |
| `POST /v1/inventory/outings/{id}/end` | `routes.manage`, or its lead with `routes.view` | → ended; held pushes for it are released | `already_ended` | `inventory.outing_ended` |
| `GET /v1/inventory/field-bundle` | `inventory.view` | → section 6.4's bundle, with a version | | none |
| `GET /v1/inventory/alerts?surface=` | `inventory.view`, or a lead with `routes.view` | → open alerts that `alertVisibleTo` allows this caller | | none |
| `GET /v1/me/counts` (phase 4's, lifecycle 5.6) gains `stockAlerts` | as today | the number of alerts `alertVisibleTo` allows this caller on the phone. Names no patient, so it logs none | as today | none |
| `GET /v1/encounters/{encounterId}` (phase 4's visit read, lifecycle 5.1) gains `orders` | as today (`patients.view`) | each order `orderVisibleTo` allows, with item ID and version, quantity, result, lot, flags and void. An order the reader may not see is absent. It rides in `recentVisits` too | as today | phase 4's `encounter.viewed` gains the order IDs shown |
| `GET /v1/patients/{patientId}` (the chart answer) gains `alerts` | as today | active and ended alerts; a sensitive one is absent without `patients.view_sensitive` | as today | as today |
| `GET /v1/team/orders-to-review` | `team.view_audit` | → orders with a review flag or an override: IDs, flags, author, time | | `order.review_viewed` (`patientIds`) |
| `PUT` and `DELETE /v1/devices/{deviceId}/push-token` | the signed-in user's own device | `{platform, token}` → 204 | `not_your_device` | `push.token_registered`, `.token_removed` |

**Push: built now.** The two tables; the token routes; `PushSender` (`send(token, platform, {title, body})`) added to `Deps` with a sender that does nothing and a recording one for tests; `queuePush` (one outbox row per recipient, same transaction as the alert, `dedupe_key` = user + message + hour, so a burst is one push with a count); `drainPush`, called after a sync request commits and never failing it; on the phone a `PushTokenSource` interface with an empty implementation. **Waits for accounts** (`IMPLEMENTATION_PLAN.md` section 7: Apple, Google, and a push provider project): the real sender, the phone plugin and its permission prompt, a scheduled drain.

## 8. Screens
The PRD gives wording only for the list (main 125), the kit stepper "− 2 kits +" (main 442) and "2 tasks due today" (main 746). All other wording below is a default for Brooke and Mercy (section 11). Every screen is tested in Day, Night run and High contrast, at narrow width, and offline.

| Phone screen | Shows | States and wording |
|---|---|---|
| 8.1 Bags today | The day's outings, each with its bags | "Which bags are you carrying today?"; none: "No bags set for today. Supplies will come from team stock."; not downloaded: the same sentence |
| 8.2 Orders (a tab on phase 4's note types screen, lifecycle 9.4; also "+ Order" on the profile, lifecycle 9.1, which opens the person's open visit or phase 4's Start) | Category chips (OTC, Rx, Labs, others); a scrollable list of the items the chosen bags list, with a search bar; "All items" for the rest of the active items; bundles | No numbers, no stock colour. What is listed follows `itemOffered` (5.1): Medical items and bundles only in a Medical visit with a patient, for a credential that charts Medical. No ordering credential: medication rows are disabled with "Needs an ordering credential". One tap on an item orders 1 |
| 8.3 Allergy hard stop | Full screen, not dismissible by tapping outside | Title "Allergy warning". Body "This patient has a recorded allergy to {substance} ({severity}). {item} may cause a reaction." Buttons "Choose something else" and "Give anyway". "Give anyway" opens "Why is it safe to give?" (3 characters at least), then "Record and give" |
| 8.4 Supply screen (opened from phase 4's summary screen, lifecycle 9.6, by a "Supplies" row above Complete; never a condition of Complete) | Suggested lines from the person's own notes: checkbox, item, unit, stepper, bag chip (tap to change) | Core lines checked, optional unchecked. Buttons "Confirm supplies" and "Nothing given". After confirm: "Saved", whatever the bag holds |
| 8.5 Given in this visit (on the Orders tab, and under the notes in phase 4's read view of a visit, lifecycle 9.7) | Order rows the reader may see; lab rows with "Result"; rows of an item with `captureLot` with "Lot" and "Expiry" | "Remove" asks "Why remove it?". A flagged row: "An allergy to this was recorded after it was given. Tell the clinician in charge." or "This needed a credential you didn’t hold. Your Program Admin will review it." |
| 8.6 Banners on the chart | `chartBanners`, one line each, icon and text, never colour alone | "Add an alert" (kind, text, "Only for staff who see sensitive details"); "End alert" with a reason |
| 8.7 Home: a **Supplies to restock** tile beside phase 4's tiles (lifecycle 9.9) | For a lead or `inventory.manage`, only what `alertVisibleTo` allows on the phone; the number is `stockAlerts` of `GET /v1/me/counts` | "{n} supply items need a restock"; opens a list of bag and item, no counts of patients |
| 8.8 Needs attention (lifecycle 9.13) | `sync_labels.dart` gains one sentence and one button for each problem of 6.1, and the sentence of the `order_flagged` notice | A held change shows "Sent for review", as phase 4's do |

| Portal page | Key | Shows |
|---|---|---|
| Inventory | `inventory.view` | Team stock and bags, A–Z, a search box (PRD main 473); negative counts shown as numbers with the word "short". "Add bag" links to phase 5's Bag minimums page |
| A bag | `inventory.view` | Items, balance, minimum, open alerts, owner; "Restock" and "Count" for those who may; "Change owner" with `team.manage_presets` |
| Restock, Receive, Count forms | section 7's keys | A stepper or typed number per line; an item the bag does not carry can be added; the Save button stays pinned (PRD main 950, 960) |
| Supply log | `inventory.view` | User, bag, item, quantity, reason, time (PRD main 475); filters |
| Bags out today | `routes.view`; create with `routes.manage` | Outings by day, lead, bags; "End" |
| Restock alerts, and a count on Home | `inventory.view` | Open alerts: bag, item, balance, since when, who was out with it |
| Orders to review | `team.view_audit` | Flagged and overridden orders, with a link to the chart |
| Patient page; phase 4's visit page (lifecycle 9.11) | `patients.view` | The same banners as the phone, computed by the server; the visit's orders from the visit read |
| Phase 5's item form (`/team/presets/items/[id]`) | `team.manage_presets` | One more box: "Allergy words", with "Words that should stop an order, for example penicillin." |

## 9. Audit events and the PHI rules that apply
Every event is written in the transaction of the change it records (`ctx.audit`, or the route's transaction). Details carry IDs, counts, codes and flags only.

| Event | Written when | Details |
|---|---|---|
| `order.created`, `order.voided` | The sync change applies | `changeId`, `itemId`, `quantity`, `locationId`, `source`; patient ID in the event's own column |
| `order.allergy_override` | An order with a matching override is stored | `allergyIds`, `itemId`, `reasonLength` (never the reason) |
| `order.flagged` | The server sets a review flag | `flags`, `itemId` |
| `inventory.alert_opened`, `.alert_closed` | `alertEffect` says so | `alertId`, `locationId`, `itemId`, `kind`, `balance`, `recipientCount` |
| `patient_alert.created`, `.ended` | The sync change applies | `kind`, `sensitive` (never the text) |
| Section 7's events | As listed | As listed |

- The supply log is `stock_movements` itself: append-only, so it needs no second copy in the audit chain.
- An override reason, an alert's text and a lab result are patient details. They live in their rows, reach only readers of the chart, and never enter audit details, logs, URLs, page titles, notices or pushes. The `order_flagged` notice is a kind and a record ID, with no text (lifecycle 4.10).
- A stock alert names a bag and an item, never a patient or an encounter. Home's number comes from `GET /v1/me/counts`, which names no patient, so opening Home logs none.
- Push sentences, the whole list: `stock_alert`: "Supplies to review" / "{n} supply items need a restock."; `note_incomplete`: "Notes" / "A note is waiting to be finished." (reserved by phase 4, lifecycle 3.9; nothing queues it in this phase, because that alert is worked out when read and no scheduled job exists); `tasks_due`: "Tasks" / "{n} tasks due today" (PRD main 746). Nothing else can be sent.

## 10. Tests
The Done when, as steps. It runs three times: against the API (`services/api/test/inventory-done-when.test.ts`), on the phone against the fake (`apps/mobile/test/orders/done_when_test.dart`), and on the phone against the real API (the live job).

| # | Step | Asserted |
|---|---|---|
| 1 | A Program Admin adds a bag (phase 5's route) and sets it up with 1 of a Non-Medical supply item (portal route) | Balance 1; one `setup_count` movement; no alert |
| 2 | Logistics creates today's outing: that bag, a Healthcare Staff lead | The field bundle lists the item as in stock, with no number |
| 3 | The lead's phone goes offline, opens a visit and orders 3 | The order is in the local store with its encounter; the screen says "Saved"; no dialog, banner, snack bar or badge mentions stock (widget test) |
| 4 | The phone syncs | Receipt `accepted`, hash matches, no details; the order leaves the outbox |
| 5 | Read the server | Balance −2; one `dispense` movement of −3; one open `negative` alert; `inventory.alert_opened` in the same transaction |
| 6 | Read alerts as each person, portal surface | The Program Admin and Logistics see it. Outbox rows exist for all three; the lead's has `not_before` after the outing |
| 7 | Read alerts and `/v1/me/counts` as the lead, phone surface, during the outing | Empty, and `stockAlerts` is 0. The recording sender has sent nothing to the lead |
| 8 | End the outing; drain | The lead sees the alert on the phone; all three pushes sent, each body equal to `pushMessage`'s text |
| 9 | Logistics restocks 5 | Balance 3; the alert is closed by that movement |

| Rule | Test that holds it (revert the rule, see it fail) |
|---|---|
| A count is a sum; two phones cannot conflict | Two phones each order 1 of a bag's last item offline, sync in either order: balance −1, one open alert (`sync-orders.test.ts`, `sync_scenarios_test.dart`) |
| `stock_balances` equals the sum of movements; movements cannot be changed | DB test over random movements; update and delete refused |
| A replayed order moves stock once | Send the change twice: one movement |
| An order is never lost | Order offline, kill the app before sync, reopen, sync: stored once, receipt hash matches |
| A judgment rule never refuses; the visit's kind is never judged | Vectors for `mayOrderItem` and `itemOffered`; each flag case is `accepted` with the flag, on the API and the fake; a Medical item ordered before a teammate's switch to Medical syncs is accepted with no flag; a credential lowered after the order gives no flag |
| No refusal a worker cannot fix; no fault stops a queue | Each problem of 6.1 is settled by its store call and the queue continues; a preset body that throws is a stored `preset_error`, and the next change applies |
| The hard stop | `allergy-check.json` (PCN against "penicillin" terms, entered in error, short words, word runs); widget test: no order is created until a reason is recorded; server test: allergy added by a second phone gives `allergy_unchecked` |
| The off-route patient | The hard stop fires from team-index allergies with no chart downloaded |
| Audit in the same transaction; the team lock first | Force the audit insert to fail: no order, no movement, no alert row. Each writing route is seen to take the lock before its first read |
| No stock detail reaches a field user | Receipts carry no stock keys (API and fake parity); `alertVisibleTo` vectors |
| No patient detail in a push or audit | `push_outbox` column pin; a scan of every new event's details for the seeded name, item text, reason and alert text; `/v1/me/counts` writes no audit row |
| Permissions, and who reads an order | One refusal test per route and key; the count correction refused for Logistics; `orderVisibleTo` vectors; a Medical item's order, and a Non-Medical line a mapping suggested from a Medical-only note, are absent from the visit read, `recentVisits` and the sync read for the CHW preset |
| Sensitive alerts | Absent for a role without `patients.view_sensitive`, in the chart answer, the sync read and `chartBanners` vectors |
| Accessibility | Each new screen in three themes at narrow width (phone golden and semantics tests; Playwright and axe) |

## 11. Defaults chosen (PLAN-OPEN) and questions for people
| Question | Default | Who decides |
|---|---|---|
| Who counts as "Program Admin" and "Logistics" for an alert, with custom roles and no new keys? | Everyone holding `inventory.manage`, plus the outing's lead. It follows the person who can restock | Project lead |
| What is "the route" before routes exist? | An outing: a day, a lead, bags. Phase 7 attaches its route | Project lead |
| When is a run over, for the lead's alert? | When the outing is ended, or 36 hours after the service date's UTC midnight | The team |
| Does a field user see how many a bag holds? | No numbers on the phone; "in the bag" or not | Brooke and Mercy |
| Is an admin on the run pushed at once? | Only the lead's push is held; others with `inventory.manage` get it at once | Brooke and Mercy |
| Who may give a bag an owner? | `team.manage_presets`, the key that adds a bag in phase 5 ("Admins can add bags", PRD main 474) | Project lead |
| Who may dispense? | `encounters.chart`; check-ins (phase 9) decide for CHWs | Brooke and Mercy |
| What makes an order Medical: the visit, a note or the item? | The item's `medical` switch and the orderer's credential (`chartMedical`; `orderMedications` for a medication). The phone also asks for a Medical visit with a patient; the server does not judge the kind. No Medical note need exist in the visit | Brooke and Mercy |
| A Medical item ordered under a credential lowered while the phone was offline | Stored and flagged, because the item has left the bag. Phase 4 holds a note change for a Program Admin in the same case (lifecycle 4.2); an order held would leave the count and the chart wrong until someone acted | Project lead |
| Is an order part of what a signature covers? | No. It is outside the content hash (D57) and can be added or removed after signing; the visit shows when | Brooke and Mercy; counsel |
| Who reads an order, and is a test result (a pregnancy test) a sensitive detail? | A Medical item's order is read as a Medical note is; there is no sensitive mark on an item, so a result is not hidden from a clinical reader | Counsel; Brooke and Mercy |
| What does the hard stop match on? | The item's name and admin-set `allergenTerms` against every active allergy, all categories; no drug-class dictionary | Brooke and Mercy |
| What is the "alternative" of Build plan 97? | The button "Choose something else"; the app suggests no drug | Brooke and Mercy |
| Hard stop and screen wording; override reason length | Section 8; 3 to 300 characters, free text | Brooke and Mercy |
| An order the server finds unsafe after the fact | Stored and flagged, never refused; the author and `team.view_audit` are told | Counsel, then Brooke and Mercy |
| Who may void an order? | Its author only | Brooke and Mercy |
| Banner kinds; how long a test result is "new" | `safety`, `clinical`, `other`; 7 days | Brooke and Mercy |
| Is TB or HIV status in a banner a sensitive detail? | The author marks it; marked ones need `patients.view_sensitive` | Counsel |
| Restocks from outside team stock (open in PRD main 967) | Allowed, as `source: outside` | The team |
| Push provider | Firebase Cloud Messaging for both platforms, generic text only | Project lead, counsel (no BAA covers it) |

Questions with no default, which need a person: (1) accounts for the push provider, Apple and Google, and who owns them; (2) whether counsel accepts any push at all through a provider without a BAA, given fixed text; (3) whether required periodic recounts and desktop medication distribution tracking (PRD main 450, 475) are in the MVP, and in which phase; (4) which fields of the Quick encounter's Medication section the platform's default mapping reads (phase 5's question 2 covers the other note types).

## 12. Risks, and where the design departs from the PRD or reads it a particular way
1. **Phases 4 and 5 are designed, not built.** Section 2's second table is their designs as they read on Nov 14. This phase adds one field to phase 5's item body and one key each to three of phase 4's answers (the visit read, the chart answer, `/v1/me/counts`); if either build changes those, the cards that touch them are checked again.
2. **The outing overlaps phase 7.** If phase 7 models routes differently, `bag_outings` becomes a view over routes. It is two small tables, chosen so that the Done when's "route lead" is real now.
3. **Reading: "no alert during the run" means no stock signal on any phone** while the outing runs, the lead's included (PRD main 126). The PRD names the lead among those alerted; this design alerts the lead after the run.
4. **Departure: the phone shows no counts.** The PRD's "in-bag items" (main 125) is read as "items the bag lists". A shown count would turn negative and act as an alert.
5. **Departure: an unsafe order is stored, not blocked, by the server.** The hard stop blocks on the phone (PRD main 497). The server cannot block what has been handed over; it flags it.
6. **Reading: "needs a Medical encounter and an ordering credential" (PRD main 447) is enforced as phase 4 enforces Medical.** The phone offers a Medical item only in a Medical visit; the server checks the credential and never the kind (D56). "No orders" in Non-Medical work (PRD main 379) is read as no Medical items; supplies still deduct.
7. **Text matching misses.** "PCN" matches only if an admin lists it as a term. A miss shows no stop. The allergy badge stays on screen while ordering, and phase 5's platform items should ship terms for common drugs.
8. **The fake grows a stock ledger** (plan risk 7). Its parity tests are part of unit I1, not later.
9. **Push is unproven until accounts exist.** Everything up to the sender is tested; delivery is not.

## 13. Units and a first card list
Units: I1 schema, rules and sync; I2 inventory routes; I3 push; I4 phone orders; I5 phone banners and alerts; I6 portal; I7 the Done when and the close. The names share nothing with phase 4's units (F, E, L) or phase 5's (P). A card's ID is its unit and a short name. Each unit with T cards has one `tests` card (level X) that writes those cards' test files and vectors first. I1 lands first, alone, with CI green. Then I2 and I3 side by side, then I4 and I5, then I6, then I7. Levels follow `docs/plan/README.md`: an always-X path is X, a screen, a widget or a page is R, and S is kept for a card whose every mistake a machine check catches. A contract card regenerates the contract after its unit's routes or schemas. Files an earlier phase also edits, its cards first: `api/app.ts`, `api/routes/sync.ts`, `api/routes/encounters.ts`, `api/encounters/{read,counts}.ts`, `api/patients/{charts,projection,schemas}.ts`, `api-test/permissions.test.ts`, `db/seed/seed.ts`, `presets/src/schemas.ts`, `phone/presets/models.dart`, `phone/sync/{entities,local_store,local_db}.dart`, the fake, `chart_cache.dart`, `home_screen.dart`, `patient_screen.dart`, `sync_labels.dart`, phase 4's note types, summary and visit screens, phase 5's item page, the generated contract. Short paths: `api/` is `services/api/src/`, `api-test/` is `services/api/test/`, `phone/` is `apps/mobile/lib/`, `phone-test/` is `apps/mobile/test/`, `presets/` is `packages/presets/`, `vectors/` is `packages/contract/test-vectors/`, `portal/` is `apps/portal/src/app/(app)/`, `fake` is `phone-test/sync/fake_server.dart`.

| Card | Level | Files | Needs |
|---|---|---|---|
| I1-migration-locations | X | `db/migrations/<n>_stock_locations_outings.sql`, `db/test/stock-locations.test.ts` | phase 5's P0-migration |
| I1-migration-movements | X | `<n>_stock_movements.sql` (append-only trigger, balances trigger, alerts), `db/test/stock-movements.test.ts` | I1-migration-locations |
| I1-migration-orders | X | `<n>_encounter_orders.sql` (with `patient_of_change`), `db/test/encounter-orders.test.ts` | I1-migration-movements; phase 4's L0; phase 5's P5-migration |
| I1-migration-alerts | X | `<n>_patient_alerts.sql`, `db/test/patient-alerts.test.ts` | I1-migration-orders |
| I1-migration-push | X | `<n>_push.sql`, `db/test/push.test.ts` (the column pin) | — |
| I1-tests | X | The five vector files of 5.3 with their TypeScript and Dart readers; new `allergenTerms` cases in phase 5's `vectors/preset-bodies.json` | phase 5's P0-tests |
| I1-item-terms | T | `presets/src/schemas.ts`, `phone/presets/models.dart` (`allergenTerms`, optional, default none) | I1-tests; phase 5's P0-schemas-catalog, P2-models |
| I1-stock-rules-ts | T | `api/inventory/rules.ts` | I1-tests |
| I1-stock-rules-dart | T | `phone/inventory/rules.dart` | I1-tests |
| I1-order-rules-ts | T | `api/orders/rules.ts` | I1-tests |
| I1-order-rules-dart | T | `phone/orders/rules.dart` | I1-tests |
| I1-allergy-ts | T | `api/orders/allergy-check.ts` | I1-tests |
| I1-allergy-dart | T | `phone/orders/allergy_check.dart` | I1-tests |
| I1-banners-ts | T | `api/alerts/banners.ts` | I1-tests |
| I1-banners-dart | T | `phone/alerts/banners.dart` | I1-tests |
| I1-push-text | T | `api/push/messages.ts` | I1-tests |
| I1-wire | X | `api/sync/schemas.ts`, `api/sync/entities/values.ts`, `vectors/sync-values.json` (both entities) | I1-migration-orders, I1-migration-alerts |
| I1-movements | X | `api/inventory/movements.ts` (`ensureLocation`, the movement, `alertEffect`, alert rows, audit), `api-test/inventory-movements.test.ts` | I1-migration-movements, I1-stock-rules-ts |
| I1-order-entity | X | `api/sync/entities/order.ts`, `api/sync/entities/index.ts`, `api-test/sync-orders.test.ts` | I1-order-rules-ts, I1-allergy-ts, I1-wire, I1-movements; phase 4's L1 (`loadSigner`) |
| I1-alert-entity | X | `api/sync/entities/patient-alert.ts`, `api/sync/entities/index.ts`, `api/patients/charts.ts` (`CHART_TABLES`) | I1-wire |
| I1-read-rules | X | `api/routes/sync.ts` (the read rule of each entity, 6.1 and 6.2) | I1-order-entity, I1-alert-entity |
| I1-phone-entities | X | `phone/sync/entities.dart`, `phone/sync/local_store.dart` | I1-wire |
| I1-local-db | X | `phone/sync/local_db.dart` (the `inventory_bundle` table) | — |
| I1-fake-orders | X | `fake`, `fake_parity_test.dart` (orders, the ledger, stock alerts) | I1-read-rules, I1-phone-entities |
| I1-fake-alerts | X | `fake`, `fake_parity_test.dart` (patient alerts and their read rule) | I1-fake-orders |
| I1-labels | R | `phone/features/sync/sync_labels.dart` (the three problems, the notice) | I1-phone-entities |
| I1-contract | S | The generated contract | I1-wire |
| I2-tests | X | `api-test/inventory-{locations,stock,restock,counts,outings,field-bundle,alerts}.test.ts`, `orders-{visit-read,review}.test.ts`, `chart-alerts.test.ts`, `me-counts-stock.test.ts` | I1 |
| I2-locations | T | `api/routes/inventory.ts`, `api/inventory/locations.ts`, `api/app.ts` (list, owner) | I2-tests |
| I2-stock-log | T | `api/routes/inventory.ts`, `api/inventory/reads.ts` (a location's stock, the supply log) | I2-locations |
| I2-restock | T | `api/routes/inventory.ts`, `api/inventory/restock.ts` (restock, receive) | I2-locations |
| I2-counts | T | `api/routes/inventory.ts`, `api/inventory/counts.ts` (set-up, correction) | I2-restock |
| I2-outings | T | `api/routes/inventory.ts`, `api/inventory/outings.ts` (list, create, end) | I2-locations |
| I2-field-bundle | T | `api/routes/inventory.ts`, `api/inventory/field-bundle.ts` | I2-outings |
| I2-alerts | T | `api/routes/inventory.ts`, `api/inventory/alerts.ts` | I2-outings |
| I2-home-count | T | `api/encounters/counts.ts`, `api/routes/encounters.ts` (`stockAlerts`) | I2-alerts; phase 4's L2 |
| I2-visit-orders | T | `api/encounters/read.ts`, `api/routes/encounters.ts` (`orders`, through `orderVisibleTo`) | I2-tests; phase 4's L2 |
| I2-chart-alerts | T | `api/patients/projection.ts`, `api/patients/schemas.ts` (`alerts`, with the sensitive filter) | I2-tests; phase 5's P5-chart-read |
| I2-review | T | `api/routes/orders.ts`, `api/orders/reads.ts`, `api/app.ts` (orders to review) | I2-tests |
| I2-permissions | R | `api-test/permissions.test.ts` (a row for each route of I2 and I3) | the route cards of I2; I3-tokens |
| I2-contract | S | The generated contract | I2-permissions |
| I2-seed | S | `db/seed/demo-inventory.ts`, `db/seed/seed.ts` (stock, an owner and an outing for phase 5's demo bags; recipe `seed-data.md`; the PHI guard checks it) | I2-outings |
| I3-tests | X | `api-test/push-{tokens,sender}.test.ts`, `phone-test/push/push_tokens_test.dart` | I1-migration-push |
| I3-tokens | T | `api/routes/push.ts`, `api/push/tokens.ts`, `api/app.ts` | I3-tests |
| I3-sender | T | `api/types.ts`, `api/push/sender.ts`, `api-test/harness.ts` (`PushSender` in `Deps`, the empty and the recording sender) | I3-tests |
| I3-outbox | X | `api/push/outbox.ts` (`queuePush`), one call each in `api/inventory/movements.ts` and `outings.ts`, `api-test/push-outbox.test.ts` | I1-movements, I2-outings |
| I3-drain | X | `api/push/drain.ts`, `api/routes/sync.ts`, `api-test/push-drain.test.ts` | I3-sender, I3-outbox |
| I3-phone | T | `phone/push/push_tokens.dart`, `phone/app_providers.dart` (`PushTokenSource`, empty, registered after sign-in) | I3-tokens, I2-contract |
| I4-tests | X | `phone-test/inventory/inventory_repository_test.dart`, `phone-test/orders/{order_repository,order_flow,offline_orders}_test.dart` (offline, and kill the app before sync) | I2-contract |
| I4-fake-reads | X | `fake`, `fake_reads_test.dart` (the field bundle, `orders` in the visit read) | I2-contract, I1-fake-alerts |
| I4-bundle-store | T | `phone/inventory/inventory_repository.dart`, `inventory_refresher.dart`, `phone/patients/patient_providers.dart` | I4-tests, I4-fake-reads, I1-local-db |
| I4-orders-store | T | `phone/orders/order_repository.dart` (`placeOrders`, `voidOrder`, the three fixes of 6.1) | I4-tests |
| I4-flow | T | `phone/orders/order_flow.dart` (offer, check, stop, override; a bundle stops before any line) | I4-orders-store; phase 5's P2-supplies |
| I4-bags-screen | R | `phone/features/orders/bags_today_screen.dart` | I4-bundle-store |
| I4-orders-tab | R | `phone/features/orders/orders_tab.dart` | I4-flow, I4-bags-screen |
| I4-allergy-stop | R | `phone/features/orders/allergy_stop_screen.dart` | I4-flow |
| I4-supply-screen | R | `phone/features/orders/supply_screen.dart` | I4-allergy-stop |
| I4-given-list | R | `phone/features/orders/given_list.dart`, phase 4's visit read view | I4-orders-store; phase 4's L5 |
| I4-hook | R | Phase 4's note types screen and summary screen, `phone/features/patients/patient_screen.dart` ("+ Order") | I4-orders-tab, I4-supply-screen |
| I4-a11y | R | Three-theme and narrow-width tests for the screens of I4 | I4-hook, I4-given-list |
| I5-tests | X | `phone-test/alerts/{alert_repository,stock_alerts}_test.dart` | I2-contract |
| I5-alert-store | T | `phone/alerts/alert_repository.dart` (add, end, read from `_chart`), `phone/alerts/stock_alerts.dart` | I5-tests, I1-phone-entities |
| I5-chart-cache | R | `phone/patients/chart_cache.dart`, its test (keeps `alerts`) | I2-contract |
| I5-banner-strip | R | `phone/features/alerts/banner_strip.dart`, `phone/features/patients/patient_screen.dart` | I5-alert-store, I5-chart-cache, I1-banners-dart |
| I5-alert-sheets | R | `phone/features/alerts/alert_sheets.dart` | I5-alert-store |
| I5-home | R | `phone/features/alerts/stock_alerts_screen.dart`, `phone/features/home/home_screen.dart` | I5-alert-store, I1-stock-rules-dart |
| I5-a11y | R | Three-theme, narrow-width and offline tests for the screens of I5 | I5-home, I5-banner-strip, I5-alert-sheets |
| I6-inventory | R | `portal/inventory/page.tsx`, `(app)/layout.tsx` (the nav entry) | I2-contract |
| I6-bag | R | `portal/inventory/[locationId]/page.tsx`, its `actions.ts` (owner) | I6-inventory |
| I6-restock | R | `portal/inventory/[locationId]/RestockForm.tsx`, `actions.ts` (restock, receive) | I6-bag |
| I6-count | R | `portal/inventory/[locationId]/CountForm.tsx`, `actions.ts` | I6-restock |
| I6-log | R | `portal/inventory/log/page.tsx` | I6-inventory |
| I6-outings | R | `portal/inventory/outings/page.tsx`, its `actions.ts` | I6-inventory |
| I6-alerts | R | `portal/inventory/alerts/page.tsx`, `portal/home/page.tsx` (the count) | I6-inventory |
| I6-review | R | `portal/team/orders-review/page.tsx` | I2-contract |
| I6-patient-banners | R | `portal/patients/[patientId]/page.tsx`, `Banners.tsx` | I2-contract |
| I6-visit-orders | R | Phase 4's visit page under `portal/encounters/` | I2-contract; phase 4's L6 |
| I6-item-terms | R | Phase 5's `portal/team/presets/items/[id]/page.tsx` ("Allergy words") | I1-item-terms; phase 5's P3-item-edit |
| I6-e2e | R | `apps/portal/e2e/inventory.spec.ts`, `a11y.spec.ts` (Playwright and axe, three themes) | the page cards of I6 |
| I7-server | X | `api-test/inventory-done-when.test.ts` | I2, I3 |
| I7-phone | X | `phone-test/orders/done_when_test.dart` (against the fake) | I4 |
| I7-live | X | `phone-test/orders/live_orders_test.dart`, `tools/live-sync.sh` | I7-phone |
| I7-phi-pins | X | `api-test/inventory-phi.test.ts` (the outbox column list, the details scan, no audit row from Home's count) | I3 |
| I7-docs | R | `docs/compliance/`, `IMPLEMENTATION_PLAN.md` (the D-table, section 6 rows), the PR description | all |

**Count: 84 cards. S 3, T 28, R 27, X 26.** By unit: I1 27, I2 15, I3 6, I4 12, I5 7, I6 12, I7 5. No card changes more than three source files.
