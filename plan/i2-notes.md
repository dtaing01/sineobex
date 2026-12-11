# What I2 left for the units after it (the coordinator's notes, Dec 11)

Drafted for I2's landing (`docs-i2.py`), before its verification. Check each line against the code
at the planning base (`0d8f4e5`) before a brief relies on it. Where a line names I2-fix's card F8, read
that card's entry in `reports/i2-fix.md`: F8 was built (`92d108b`, "Show a stock alert opened by an
order line the reader may not read by its day only").

- **I2** was built from `units/i2.md` as brought up to date at I1b's landing (Dec 9) and at the
  landing of I1b's last two fix rounds (Dec 10). Its fix round, I2-fix (cards F1 to F9, the fix
  round's own part at `i2-fix/fix-part.md` in the records), is built on `p6/i2` at `03e0639`; its
  whole suites, its report's last copy and its verification have not run (a usage limit stopped it).
- **I3** reads what I2 built: `outingsWhere(tx, teamId, {dates} | {ids})` in
  `services/api/src/inventory/outings.ts`, and the end's transaction, where a comment in `endOuting`
  marks the place the held pushes become due. I3 edits `outings.ts` there, and I1b's
  `services/api/src/inventory/movements.ts`, whose opening movement's transaction queues a push.
- **I4** reads the field bundle as I2 built it: `serverDate`, the owned bags but an archived one,
  and only the bags the outings or the owned list name (the design's 6.4).
- **I5** reads Home's `stockAlerts` (`HomeCounts`, optional in the contract though the API always
  sends it) and a chart's `alerts` and `labOrders` (`PatientChart`), which only
  `GET /v1/patients/{patientId}` and `POST /v1/patients/charts` send. After F8, an alert's `since`
  may be null, with its `day` and `hidden` (the design's 5.6).
- **I6a**: `apps/portal/src/lib/refusals.ts` needs words for 422 `count_out_of_range` (a line that
  would move a balance by more than 9999), which 13.4's I6-count row doesn't name. Team stock's `id`
  is null in the list until its first movement. After F8, an alert is shown by its day only where its
  reader may not read the order line that opened it: on the Inventory page, a location's page and
  Restock alerts. The demo team's stock is seeded (`db/seed/demo-inventory.ts`): Demo: Outreach
  backpack, set up on 23 October 2026 with five lines, none under its minimum, owned by the
  resident, and out on 24 October on Demo: River path loop, ended; the preview holds the set-up
  alone. Every table takes I0-words' rule (`docs/plan/standing-rules.md`, "The portal").
- **I6b**: the orders to review page reads `GET /v1/team/orders-to-review`: 50 a page by `afterId`
  and `nextAfterId`, each order with `overriddenAllergyIds` and `voided`, never a reason (the
  design's 7).
- **I7**: the inventory story (`packages/contract/test-vectors/inventory-done-when.json`) walks on
  one clock, as its note says, and lists an outing's members A–Z by display name, as the API answers
  (I2-fix, F6 and F7).

## Other units' work in flight or waiting (Dec 11)

- **I0-words** (portal tables): built, and its fix round built on `p6/i0-words-fix` at `75e67e0`
  (`reports/i0-words-fix.md`); its verification was stopped part-way by a usage limit. Its open
  questions 1 to 3 (the audit log's Person list widens the page at 320 px; a server action answers
  500 with scripts off; `.px-facts dd` keeps a long one-word value whole) are open.
- **IF-keep-fix** (a phone fix round, F1 to F5 of IF-keep's verification, with I1b-fix3's V3-1 as
  its card C5): not run. Its own part is `if-keep-fix/fix-part.md` in the records. It runs from the
  landed head before I4, and touches the phone's screens and their tests.
- **kit-pw**: `tools/bites.mjs` has no Playwright runner; a kit unit adds one before I6a lands.
  Until then a portal unit runs its portal bites by a script of its own, as I0-words' fix round did
  (its card C6; `i0-words-fix/landing-notes.md` in the records).
