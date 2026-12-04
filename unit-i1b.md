## Your unit: I1b, the two synced entities, their read rule, the phone's side and the test server's mirror (section 13.4, "Second part, I1b"; design sections 5.1, 5.2, 5.4, 5.5, 6 and 9)

You are the only unit on sync. I1a is on your base: migrations 0027 to 0031 (every table this phase writes, and `patient_of_change`'s branches for both your entities), the vector files, the three preset fields and the pure functions. You call them; you change none of them. Your base is not on the PR yet: the coordinator lands wave 2's last focus ring round, then I1a with its documents, then your commits on top, so keep to your files and they will carry over unchanged. With I1a it is the phase's schema and contract unit: it lands alone, in one push with its mirror, with CI green, before any unit that needs it starts (13.1, wave 4, and "Sync rules land with their mirror"). Beside you may run IF-keep, a sweep that adds keys to the phone's screens (`apps/mobile/lib/features/**`, `apps/mobile/lib/design/widgets/**`) and edits `expectGuidelines` in `apps/mobile/test/helpers/app_harness.dart`. It leaves `sync_labels.dart`, its test and `entities_test.dart` to you, and you touch none of its files.

Read, in this order:
- I1a's reports (below) and "What I1a left for your cards" (this brief) say what I1a built, the names of its guards and the limit they leave to writers. The design's I1 Status row, its "As built" and 13.4's I1b rows gain the same when the coordinator lands I1a, which may come after your base; where your base's design and this brief differ on what I1a built, this brief and I1a's reports hold.
- 5.1 and 5.2 whole, 5.3's table (which function lives on which side), 5.4's "On the server", 5.5, 6 whole, 9, 10.2's rows for your cards, 11's rows your markers name (PL-30, BM-94, BM-96, CO-19, PL-35, CO-18, and BM-90 and D143 they lean on), 12, 13.2, and 13.4's I1b table, whose rows also carry what I1a's build and review left for your cards.
- The recipes `docs/plan/patterns/synced-entity.md`, `fake-mirror.md` and `audit-event.md`.
- Phase 5's flag change, end to end, as the model of an entity with a set-once mark that a Program Admin decides:
  - `services/api/src/sync/entities/patient-flag-change.ts`: its hold for review, `flag_change_not_applied`, its receipt hook, and the receipt clamp near line 110 that your `ordered_at` and `voided_at` follow;
  - `flagChangeShown` in `read-rules.ts`, and `review.ts`;
  - its mirror in `apps/mobile/test/sync/fake_server.dart` and `fake_parity_test.dart`.
- I1a's reports, read before you write code: `{{S}}/p6/reports/i1a.md` ("Signatures others call", "Needs another unit") and `{{S}}/p6/reports/i1a-fix.md` ("Signatures and shared files another unit could meet", "Lines for later units' cards"). They give each function you call, each constraint and guard name you may meet, and what each writer must do. Its independent verification, `{{S}}/p6/verify-i1a-fix/verify.md`, found I1a sound but for the allergy check's as-written reading (below); its limits name what the database leaves to writers.

### The cards, in the order of their Needs

1. **I1-wire** (X):
   - `services/api/src/sync/schemas.ts`: both entities in the lists; the notices' descriptions; `patientId` naming `order_not_applied` and `patient_alert_not_applied`.
   - `services/api/src/sync/entities/values.ts`: both create values, strict, exactly as 6.1 and 6.2 give them, with `voided` and `ended` in the `Retraction` shape.
   - `packages/contract/test-vectors/sync-values.json`: both entities, with astral and U+0085 cases as phase 5's.
2. **I1-movements** (X): `services/api/src/inventory/movements.ts` is the one writer of stock movements. I2's restock, receipt and count routes and I3's outbox call it later. It writes:
   - `ensureLocation`: the team's `team_stock` location, made on first use;
   - the movement, after the team lock;
   - its outing, by `outingOf` over the outings 5.2 says to find;
   - the absorbed late dispense or void (`absorbs`);
   - `alertEffect`, with the alert rows and their `inventory.alert_opened` and `.alert_closed` events (9: never the item or the bag, and no patient, order or visit).

   Test it in `services/api/test/inventory-movements.test.ts`, with the row's cases and another team's location on the bypass scope.
3. **I1-order-entity** (X):
   - `services/api/src/sync/entities/order.ts`, with `PLAN-OPEN (PL-30):` and `PLAN-OPEN (BM-94):` beside the code that holds each default.
   - `services/api/src/sync/entities/index.ts`, with its import cycle broken: `RULES` built when first asked for, or `patient.ts` not importing `charts.ts` at load. A test imports a patient handler before the registry.
   - `services/api/test/sync-orders.test.ts`, with every row of 6.1's table and the row's other cases. Among them:
     - a replay moves stock once;
     - two phones, in either order;
     - a void held behind its refused create, then both;
     - an order held behind its refused note;
     - a held order accepted, and one rejected;
     - a void by someone else, held;
     - the version an order names;
     - a flagged order stored with its flags in its row;
     - an override logged with no match left;
     - the audit insert forced to fail writes nothing (no order, movement or alert row).
4. **I1-alert-entity** (X):
   - `services/api/src/sync/entities/patient-alert.ts`, with `PLAN-OPEN (BM-96):`.
   - `index.ts`.
   - `services/api/test/sync-patient-alerts.test.ts`: an end held behind its create, a held alert or end rejected, a late create naming a merged patient. `CHART_TABLES`' `patient_alerts: 'group'` line is already in, from I1a.
5. **I1-read-rule** (X):
   - `services/api/src/sync/read-rules.ts`:
     - `readNeed`: `encounter_order` with `encounters.chart`;
     - `orderShown(tx, reader, order)`, through `orderVisibleTo`, with `fromNote` keyed on `note_id`. The item's marks are read at the order's version and as the team holds them now, and the stricter counts. A bundled line is also read by its bundle's strictest item. The void reason is left out, key and all, where it is not shown;
     - `patientAlertShown`;
     - markers `PLAN-OPEN (CO-19):`, `(PL-35):` and `(CO-18):`.
   - `services/api/src/sync/review.ts`:
     - `shownChange`, `asRead` and `leftOut`: a held order, void, alert or end is hidden from, or left out for, a reviewer the rule hides it from, as a hidden flag's change is (D145);
     - on a reject, `order_not_applied` and `patient_alert_not_applied`, each naming its patient (a visit with no patient names none).
   - `services/api/src/sync/apply.ts`: `fieldForAnswer` for a `voided` or `ended` answer.
   - `services/api/src/routes/sync.ts`: the records route's description only.
   - `services/api/test/sync-orders-read.test.ts`: the records read, the review queue and a value sent back, by reader, with the CHW and Billing/Data presets of 10.2's "who reads an order" row.
6. **I1-phone-entities** (X):
   - `apps/mobile/lib/sync/entities.dart`, for both entities:
     - parents, the note among them;
     - category `inventory` and `patients`;
     - `patientVia`;
     - `statusAfter` for `voided` and `ended`.
   - `apps/mobile/lib/sync/local_store.dart`: an order filed under its encounter and an alert under its patient; the notices.
   - `apps/mobile/lib/features/sync/sync_labels.dart`: `entityLabel`s, and `categoryLabel` "Encounter inventory".
   - `apps/mobile/test/patients/entities_test.dart`.
7. **I1-local-db** (X):
   - `apps/mobile/lib/sync/local_db.dart`: the next step is `_v6` (`schemaVersion` 6), because I0-held took `_v5`; it adds the `inventory_bundle` table.
   - `local_store.dart`: `clearServerData` deletes `inventory_bundle`; the `orderFlags` receipt hook (D143).
   - `apps/mobile/test/sync/local_db_test.dart`: a version 5 file opens with its work kept, `stuck`, `stuck_on` and `retry_at` among it.
   - `apps/mobile/test/sync/local_store_test.dart`: a sign-out that keeps work keeps an unsynced order, its visit and an unsynced alert; `inventory_bundle` holds no patient ID or name; nothing new goes to `kv` or `team_index` (D40).
8. **I1-fake-orders** (X): `apps/mobile/test/sync/fake_server.dart` and `fake_parity_test.dart`. Mirror everything 6.3 lists for orders:
   - the ledger, with the fake's own movement list and balances so a test can read −2;
   - the absorbed dispense, and stock alerts opened and closed by `alertEffect`'s vectors;
   - the refusals and their fixes;
   - the parents and the hold behind a held create;
   - the flags, with the same receipt details;
   - the re-check over the fake's allergies;
   - `voided` and its hold;
   - `order_not_applied` naming its patient;
   - the read rule;
   - another team's order missing;
   - each its own receipt instant, after every receipt before it.

   No stock detail in any receipt.
9. **I1-fake-alerts** (X): the fake and `fake_parity_test.dart`: patient alerts, `ended`, their read rule, `patient_alert_not_applied`, and another team's alert missing.
10. **I1-contract** (R): `pnpm contract:generate`, committed with the change that needs it; the last commit regenerates on top of all the others.

What 6.3 says the fake does not mirror (the visit read, `recentVisits`, `/v1/me/counts`, the inventory and push routes, the review queue, the team lock, the audit events, `queuePush` and the drain), its header says.

### What I1a left for your cards

Its guards read each row as stored, before insert, and see no later row of the same statement. Every writer therefore writes one row a statement, and a row before any row that names it.

**A wrong write is refused with these names (class 23):**
- `stock_movements_order_location`, `_order_quantity`, `_void_of_voided_order`, `_absorbs_order_movement`, `_absorbs_opposite`;
- `stock_alerts_outing_of_opener`;
- `stock_movements_sign_by_reason`, `_note_with_reason`, `_pair_with_reason`;
- `encounter_orders_bundle_with_version`, `_note_with_map`.

A valid order that meets one of them is a bug, never `server_constraint`.

**Writing movements:**
- Write the order before its `dispense`, and the void (`voided_at` set) before its `void` movement.
- A `dispense` is at its order's location, or at `team_stock` through `ensureLocation` when the order names none. It is of the order's item, by −quantity. A `void` is at the same place, by +quantity.
- A `count_absorbed` comes after the movement it names: a `dispense` or `void` of its own line (location and item), by that movement's opposite quantity.
- An alert's opener and closer are movements of its own line, and its `outing_id` is its opener's.
- The database holds neither a count's quantity to the count less the balance before, nor a restock's two rows to each other (the verification's limits). The writer works a count's quantity out under the team lock (D152), and writes a restock's out and in in one transaction, of one item and one quantity. Where `movements.ts` takes a count or a restock in this unit, a test holds each; where it leaves them to I2's routes, say so in your report.

**Storing an order:**
- An unknown `mapId` is stored null, and its `noteId` kept. The wire still holds `noteId` exactly when `mapId` is, and the line is still read as its note.
- An unknown `bundleId` is stored null, with its `bundleVersion`. The wire holds the two both or neither.
- The wire schema refuses an `allergyOverride.allergyIds` with an ID twice, and holds 1 to 30.
- Compare override IDs lower-cased, or have the wire schema refuse upper case: `allergyOutcome` compares exactly.
- Store an empty `labResult` as null: `orderProblem` reads `''` as none given, and 0029 refuses an empty `lab_result`.
- Clamp `ordered_at` and `voided_at` to the receipt as `patient-flag-change.ts` does, so the void's movement meets its own receipt check.

**What you call and what you leave alone:**
- Never `on conflict (id)`. The model entity has it; yours must not. A create whose id another team holds is a plain insert's class 23 rejection (`encounter_orders_pkey`), never a silent no-op that a replay check reads as stored.
- The allergy re-check calls `allergyMatches` with the server's active allergies of the encounter's patient group and the item's current `allergenTerms` (a body without them has none). It reads the text normalized and as written (`asWritten`). The verification found the as-written reading makes a symbol the normalization reads as letters (Ⅷ, ½) a space, so "Factor Ⅷ" is stopped by a "Factor Ⅸ" allergy, and asked about format characters inside a word (a soft hyphen). The coordinator changes that reading in `allergy-check.ts` and `allergy_check.dart` beside you. You call `allergyMatches` as it is and touch neither file, and no case of yours rests on how it reads a symbol, a format character or a vowel sign.
- `mayOrderItem` and `orderProblem` read the item at the order's version.
- A stored preset body may lack `allergenTerms`, `sensitivity` or `recountDays`: read each as its default (none, `none`, no recount).
- Movements are inserted only. A write to `stock_balances` outside the movement trigger is refused (42501).
- `patient_alerts.recorded_at` is not held to the receipt (4.4; I1a's review kept it so).

### Rules for this unit

- **Sync rules land with their mirror.** Each rule a phone can see goes into the fake in the same push, pinned to the API's answer in `fake_parity_test.dart` and named as the API's own (D52). A rule no phone can see needs none: say which in your report. `tools/live-sync.sh` runs the phone against the real API: run it at the end.
- **Every sync, audit and permission rule bites** on the API and on the fake: take it out, see its test fail on an assertion, put it back. Record each bite in your bites file.
- **The audit event is written in the change's transaction.** No event written in a sync change's transaction names `itemId` or `locationId`. A stock alert's event never names its item or bag, and a patient alert's names its kind only (9). One test scans the details of every event your cases write for the seeded item name, bag name, reasons, result, alert text and `sensitive`.
- **No refusal a worker can't fix, and no fault stops a queue.**
  - Each problem of 6.1 is settled by its fix through `fixRejected`, and the queue continues.
  - A body that does not parse, a version the team doesn't hold, or a rule that throws is stored `definition_error` (`byDefinition`).
  - A sender without the key is held for a Program Admin, never refused.
  - A held order or void moves stock only when accepted, dated by its own time and absorbed if a count came between.
- **Existing permission keys only**, checked in the API. Row-level security is the second line.
- **You should need no migration.** I1a's tables hold everything. If the code shows one is needed, write it as a new file with the next number, never as an edit of a merged one, and say why in your report.

### Files

**Yours:**
- On the API:
  - `services/api/src/sync/{schemas.ts,read-rules.ts,review.ts,apply.ts}`;
  - `services/api/src/sync/entities/{values.ts,index.ts}`;
  - `services/api/src/sync/entities/order.ts` and `patient-alert.ts` (new);
  - `services/api/src/inventory/movements.ts` (new);
  - `services/api/src/routes/sync.ts` (the records route's description only);
  - the four new test files named above, and the cases both entities join in `services/api/test/sync.test.ts`. Each entity joins the per-entity case over `RULES` once its describe's chart holds one of its records, and the tables a change writes join `THEIR_TABLES`.
- `packages/contract/test-vectors/sync-values.json`.
- On the phone:
  - `apps/mobile/lib/sync/{entities,local_store,local_db}.dart`;
  - `apps/mobile/lib/features/sync/sync_labels.dart` and `apps/mobile/test/features/sync_labels_test.dart`;
  - `apps/mobile/test/patients/entities_test.dart`;
  - `apps/mobile/test/sync/{fake_server,fake_parity_test,sync_scenarios_test,local_db_test,local_store_test}.dart`.
- The generated contract.
- `docs/decisions-for-review.md`: Where cells only.

**Not yours:**
- I1a's files: `services/api/src/{inventory/rules.ts,orders/**,alerts/**,push/**}`, `apps/mobile/lib/{inventory,orders,alerts,presets}/**`, `packages/presets/**`, `db/migrations/**`, `db/test/**` and I1a's vector files. Read them and call them. A fault you find in one goes in your report, with a probe, for the coordinator.
- Other units' and shared files:
  - `services/api/src/patients/**` (`charts.ts` is I2-chart-alerts' next);
  - `services/api/src/routes/**` but `sync.ts`'s description, and `services/api/src/app.ts`;
  - every screen and page (`apps/mobile/lib/features/**` but `sync_labels.dart`), and `apps/portal/**`;
  - `db/seed/**`, `.github/**` and `tools/**`;
  - the shared test helpers (`services/api/test/harness.ts`, `services/api/test/bypass-scope.ts`, `apps/mobile/test/helpers/app_harness.dart`): say in your report what you need from them;
  - every other document.

### Whole suites at the end, under the lock

- `pnpm -s --filter @sineobex/db test`, `pnpm -s --filter @sineobex/api test`, `pnpm -s --filter @sineobex/contract test`
- `(cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test)`
- `flock {{LOCK}} env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/live-sync.sh`
