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
