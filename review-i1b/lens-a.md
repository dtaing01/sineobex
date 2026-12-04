## Your lens: the server (review A)

Another reviewer reads the phone's side and the phone's test server. You read the API's: the two entities, the movement writer, the read rule, the review queue's cases, the audit events and the wire schema.

1. **Each rule against the code.** Make a table in your report with each row of 6.1's table, each rule of 6.2, and each line of 13.4's I1b rows (with what I1a left for them). For each, give where the code holds it and the test that holds it. A rule with no test is a finding, and so is a test that passes for a reason other than its rule.
2. **The ledger by model.** Write a model of 5.2's words, not of the code: each order, void, held change, accept, reject and count gives which movements, at which place, time and outing, and which alerts open and close. At `{{HEAD}}`, drive many random sequences through the real sync route (the API's own test harness, in a probe test of your own):
   - two phones and three people;
   - orders, voids by the author and by someone else, replays of the same change;
   - a create refused and then fixed, a role lowered before a push, held changes accepted and rejected;
   - counts written between them through `movements.ts`'s writer, as I2's routes will call it.

   After each step, compare every balance, movement, alert row and receipt with the model. No valid write may meet a guard (`server_constraint` is never an answer to a valid order), and no replay may move stock twice. Then run two pushes at once on two connections against the same bag and item: nothing lost, and never a second open alert.
3. **The read rule, by reader.** Take the presets (a Program Admin, Healthcare Staff, a CHW, Billing/Data) and custom roles that split the keys, and cross them with:
   - each item mark (none, Medical, `sensitive`, `treatment`), at the order's version and raised since;
   - each source (manual; mapped from a note the reader may or may not read; a bundle line whose bundle holds a sensitive item);
   - voided or not.

   Compare the sync read, the review queue (its items, its count and its people filter) and a value sent back with 5.1's words, CO-19 and PL-35. Likewise for patient alerts, sensitive or not, by author and by others (5.5, CO-18). An order or alert a reader may not see is absent, never blanked; a void reason is left out, key and all.
4. **Holds and notices.** A held order, void, alert and end:
   - moves nothing until accepted;
   - the accept writes the movement dated by the change's own time, absorbed if a count came between;
   - a reject leaves `order_not_applied` or `patient_alert_not_applied` naming the patient and no text;
   - a void held behind its refused create, and an order behind its refused or held note, go once the fix lands.
5. **Audit and patient details.**
   - Every event the entities and the writer emit is in its change's transaction: force the audit insert to fail and see no order, movement or alert row.
   - Scan every event's details for the seeded item name, bag name, reasons, result, alert text and `sensitive`. No event of a sync change names `itemId` or `locationId`, and a stock alert's event names no item or bag.
   - `order.allergy_override` is written whatever the server's re-check finds, with `reasonLength` and never the reason.
6. **The team in the SQL.** On the connection that bypasses row-level security, with two teams' data, every new load, read and write by id names its team: another team's order, alert, location or outing is never loaded, read, changed, counted or written beside. Both entities are in `sync.test.ts`'s per-entity case, and their tables in `THEIR_TABLES`.
7. **What no bite looks at.** The coordinator re-runs the builder's bites by script. You look for rules none of them takes out: take each one out in your worktree and run its test. It must fail on an assertion.
