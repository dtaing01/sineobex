# I7-server’s brief, drafted ahead

The unit’s own part of I7-server’s brief (the Done when’s walk on the API), drafted on Dec 11 for
wave 8 against the planning base `0d8f4e5`. That base holds the PR branch’s head as pushed
(`de23687`), with wave 5 built and fixed but not landed: I2 with its fix round (`p6/i2` at
`03e0639`) and I0-words with its fix round (`p6/i0-words-fix` at `75e67e0`). I7-server’s own base
also holds wave 6, I3 (push, whose brief is beside this one) and I6a, and wave 7, I4 and I6b. Of
these it calls only what I3 makes, by the names I3’s brief gives it. The brief is the standing part
of `docs/plan/templates/unit-brief.md`, filled, followed by everything below the line
`<!-- unit -->`, which `tools/fill-brief.mjs` sends. Before the unit starts, the coordinator
re-reads it against what has landed since
(`git log --oneline 0d8f4e5..<base> -- <the design> <each file it names>`), I3’s report above all,
and fills its placeholders (`docs/plan/agent-units.md`, "A brief"). Two things in it depend on what
I3 built and are written for either case: the name of the list the recording sender keeps on
`h.push`, and whether `services/api/test/push-fixtures.ts` (I3 makes it) has a helper that registers
a phone’s push token.

**Where it departs from the story, and why.** Neither needs a person.
- **The clock.** The story’s note says the API test "sets its harness clock to the database's
  (select now()) before step 1 and dates the phone's change by it, and step 1's count is dated
  before step 4's order". Set once, before step 1, the clock dates the order before the count: the
  count is dated by the database when its request runs, after the clock was read. `writeMovement`
  (`services/api/src/inventory/movements.ts`) then finds a count dated after the dispense and writes
  a `count_absorbed` of +3 after it (`absorbs` in `services/api/src/inventory/rules.ts`; 10.2’s "A
  count already held what an order took"). The bag stays at 1, no alert opens, and steps 4, 5, 6, 8
  and 9 fail. Review B of I2 found the fault (B-2) and passed its walk with the clock set twice,
  before step 1 and again before the dispense; the note took only the first. I2’s fix round’s report
  (F7) repeats the note’s words for this brief, and so does I7’s brief, drafted beside this one. The
  walk sets the clock from `select now()` first in `beforeAll` and again at the start of every step,
  and dates step 3’s changes by it. The builder rewrites the clause to say so, in a commit naming
  I2-done-when, the story’s owner (card 1). I7’s brief gives this unit’s clock, under "What earlier
  units left for your cards", as `select now()` before step 1: before that brief is used, the
  coordinator changes the line to say before the first request and again at every step, so that I7
  reads the note, this unit’s report and its own brief alike.
- **The sentence on phones.** The note says "Nothing a step answers on a phone or in a push names
  the item, the bag, a balance or the patient; nothing any step writes to the audit log names them
  either (design 9)." By design, step 2’s field bundle names the bag and the outing (8.1, Bags
  today), step 8’s phone list names the bag and the item (8.7; `StockAlert` in
  `services/api/src/inventory/alerts.ts`), and an alert’s events carry its balance (9). What 10.2
  holds is narrower ("No stock detail reaches anyone on a run", "No patient detail in a push, a URL,
  a title, storage or the audit log"), and the walk asserts that. The builder rewrites the sentence
  in the same commit as the clock’s, to the words card 1 gives.

**What it reads outside the repository.** In the records folder (`{{WORK}}`): review B of I2,
`{{WORK}}/review-i2/review-b.md` (B-2, the clock); its walk of the story,
`{{WORK}}/review-i2/probes-b/rev-b-story.probe.test.ts`; and that walk’s output with the clock set
twice, `{{WORK}}/i2-fix/story-walk.aligned.out`, every check `ok` and its last line `BAD 0`. The
walk models each step’s reads by SQL. It stood in for step 4’s push with the `dispensed` fixture,
since I2’s base had no drain, so this unit is the first to send step 4 as a phone does. I3’s report,
`{{WORK}}/reports/i3.md`, and its copy in the repository once I3 lands: "Signatures others call"
(`h.push`, the token route, `queuePush`, `outingEnded`, `drainPush`). Where a report and the code at
the base differ, the code holds.

---

<!-- unit -->

## Your unit: I7-server, the Done when on the API (section 13.4; design 5.6, 9, 10.1 and 10.2)

You write one API test, `services/api/test/inventory-done-when.test.ts` (new): the phase 6 Done
when’s story, `packages/contract/test-vectors/inventory-done-when.json`, walked through the API from
step 1 to step 9, with the recording sender standing in for the phones’ push provider. The Done
when, in Build plan 98’s words: "Dispensing 3 of an item a bag holds 1 of leaves it at minus 2 and
alerts all three roles, with nothing shown to the field user during the run." Five places walk the
story (10.1). Yours is the one that reads the server whole: every step, the ledger, the alerts, the
audit chain, the push outbox and what was pushed.

Your base has I2 and I3 with their fix rounds, and the units of waves 6 and 7. I2 made the inventory
routes (`services/api/src/routes/inventory.ts`; the reads and acts in
`services/api/src/inventory/`), Home’s `stockAlerts` (`services/api/src/encounters/counts.ts`) and
the story (card I2-done-when). I1b made the order entity (`services/api/src/sync/entities/order.ts`)
and the one writer of stock movements, where an alert opens (`writeMovement` and `followBalance` in
`services/api/src/inventory/movements.ts`). I3 made push: the token route, the outbox an alert
queues into when it opens, the drain a sync request runs, and the recording sender the harness gives
your test as `h.push` (I3’s cards 2 to 5).

Beside you runs I5, the phone’s banners and stock alerts, in `apps/mobile/` (13.1, wave 8). You
share no file. After you, I7 (wave 9) walks the story on the phone, its test server, its screens and
live against the API, and reads your report for how you read the story and set the clock, so the
five places read it alike.

**Level X cards that are yours:** none. I7-server is R: one test, on code that holds the rules.

Read, in this order:
- The story, whole, its note first. Each step names who acts (`by`), its requests with the `status`
  each answers, and in `expect` what each place checks, by key (`api`, `live`, `portal`,
  `testServer`, `screens`). Yours is `expect.api`.
- The design: its top matter and Status; 5.6 whole (who is told of a stock alert, when, and the
  push); 7’s rows of the inventory routes, `GET /v1/inventory/alerts?surface=`, `GET /v1/me/counts`
  and push; 9 (the events and what their details may hold); 10.1 (the story and its five places);
  10.2’s rows "A count already held what an order took", "An outing's members", "A movement's
  outing", "Audit in the same transaction; the team lock first", "No stock detail reaches anyone on
  a run", "No patient detail in a push, a URL, a title, storage or the audit log" and "Push tokens
  go with their person"; 11’s rows PL-27, TM-37, BM-86, BM-87, CO-19 and PL-33; 13.1 (waves 8 and
  9); and 13.4’s I7 table.
- I2’s report and its fix round’s, `docs/plan/phase-6-orders-inventory-alerts/reports/i2.md` and
  `docs/plan/phase-6-orders-inventory-alerts/reports/i2-fix.md`: each route’s answer; F6 (an answer
  lists an outing’s members A–Z by display name); F7 (the clock, which this brief departs from).
  I3’s report, `docs/plan/phase-6-orders-inventory-alerts/reports/i3.md` (I3 makes it): `h.push`,
  the token route, `queuePush`, `outingEnded` and `drainPush` as built, and how its drain test
  drives the drain. Where your base and the reports differ, the code at your base holds, then the
  latest report.
- Models already on the branch:
  - a Done when read from its story, inline and typed, one case a step:
    `services/api/test/encounters-done-when.test.ts` (phase 4: `step(n)`, a token minted per request
    in `as`, `expectHashConfirmed`, the transaction check by `xmin` near its line 450, the log scan
    in `afterAll`) and `services/api/test/presets-done-when.test.ts` (phase 5: the team made through
    the owner’s routes with the story’s people, `userIdOf`, the audit and log scans);
  - the clock set from the database: the case "an alert opened by a dispense the reader may not read
    is shown by its day only" in `services/api/test/inventory-alerts.test.ts`
    (`select now() as now`, then `h.clock.set`);
  - an order sent from a phone, and its receipt: `taken` in `services/api/test/sync-orders.test.ts`,
    with its orders sent as `entity: 'encounter_order'` changes;
  - the drain driven by a sync push with no changes: `services/api/test/push-drain.test.ts` (I3
    makes it), which walks steps 4, 6, 8 and 9 on the recording sender.

### The cards, in the order of their Needs

1. **I7-server** (R): `services/api/test/inventory-done-when.test.ts` (new), and the story’s note in
   `packages/contract/test-vectors/inventory-done-when.json`. Commit the test as each part passes:
   the reader, the set-up and steps 1 and 2; steps 3 to 5; steps 6 to 9 with the scans.

   **The note, in a commit of its own, before the commit of steps 3 to 5.** Steps 1 and 2 pass on
   either clock, so their commit may come first; step 4’s push and step 5’s balance are the first
   checks that pass only with the clock set at every step. Show the clock’s fault before you change
   the note, as the standing part asks of a departure: walk steps 1 to 5 with the clock set once,
   before step 1 (a local change you run, never committed), see step 4’s push and step 5’s balance
   fail, and put the failure in your report. Then change two passages of the note and nothing else
   in the file. The clock’s clause, from "so the API test sets its harness clock" to "as it is in
   the field", becomes:

   ```text
   so the API test sets its harness clock to the database's (select now()) before its first request and again at the start of every step, and dates the phone's changes by it at step 3, after step 1's count, as in the field
   ```

   The sentence from "Nothing a step answers on a phone" to "(design 9)." becomes:

   ```text
   A push carries only pushMessage's words, and a receipt no stock detail; no one on the run is shown or pushed the alert while the outing is under way; the field bundle names the bags and the outing, with each bag's items by ID and whether in stock, never a number, and the phone's stock alerts, once shown, name a bag and an item with no balance; nothing a step answers on a phone or in a push names the patient, and no audit event holds the words of the item, the bag, the outing or the patient (design 9; an alert's events carry its kind and balance).
   ```

   The commit’s message names I2-done-when as the story’s owner (13.4) and says why: review B’s fix
   (B-2) set the clock twice and the note kept one; 8.1 and 8.7 name the bag and the item on the
   phone. Keep the note one string, as the file has it; the walk’s first run parses the file.

   **Reading the story.** Inline, at the top of the file, as phases 4 and 5 read theirs:
   `readFileSync` of
   `new URL('../../../packages/contract/test-vectors/inventory-done-when.json', import.meta.url)`,
   typed by interfaces of what the file reads (a person, a step, a step’s `api`), and `step(n)`,
   which returns `story.steps[n - 1]` and checks its `n`. No module of its own: I7-phi-pins
   (`services/api/test/inventory-phi.test.ts`, I7 makes it) reads no step, so a module would have
   one caller. One function, `resolve`, turns the story’s references into IDs wherever a request’s
   body or an expect holds them:
   - `{"platform": originKey}`: the team’s copy of that platform preset, by `originKey` in the field
     user’s `GET /v1/presets`;
   - `{"bag": "bag"}`: the bag step 1 adds (its location’s ID is the preset’s);
   - `{"outing": "outing"}`: the outing step 2 makes;
   - `{"person": key}`, and a person’s bare key where an expect names one (`"lead": "lead"`,
     `"members": [...]`): that person’s user ID;
   - `{"teamStock": true}`, and `"teamStock"` where an expect names a place (`"at": "teamStock"`):
     the team’s stock location, `select id from sineobex.stock_locations` where the team’s `kind` is
     `team_stock`, read after step 1; `"at": "bag"` is the bag’s location;
   - `"today"`: the UTC date of the harness clock, taken once, at step 2, with `dayOf` in
     `services/api/test/inventory-fixtures.ts`. A walk that crosses UTC midnight stays in the
     outing’s window, 36 hours from its date’s midnight (TM-37).

   Each inventory act’s body (the count, the receipt, the outing, its end and the restock) gains an
   `id`, `randomUUID()`, made once for that act (D115; design 7): the story leaves it out, since it
   is new to every run. An expect is compared after `resolve`, with what was read, never with a
   value written in the test.

   **The team and its people** (`beforeAll`).
   - `createHarness({log: spy.log})`, then the clock: `select now()` on `h.scratch.owner`, then
     `h.clock.set`, before any token is minted. A token’s sign-in time is the harness clock when it
     is minted, and a route that asks a recent sign-in (the member invite `addMember` sends, among
     them) refuses one more than 15 minutes older than the API’s clock (`RECENT_AUTH_MINUTES` in
     `services/api/src/auth/context.ts`). A token minted at the harness’s first time, 2026-10-20, is
     refused once the clock reads the database’s date.
   - The team as the owner’s console makes one, so it holds the platform presets, the story’s item
     among them: `h.seedOwner`, `POST /v1/owner/teams` with a made-up name starting "Demo", then
     `POST /v1/owner/teams/{teamId}/program-admins` with the story’s Program Admin (`email`,
     `displayName`, `credential` and `credentialFields` from `CREDENTIAL_FIELDS` in
     `services/api/test/sync-fixtures.ts`), then `h.acknowledge` with their user ID, read by email
     from `sineobex.users` as phase 5’s `userIdOf` does. The other three by `addMember`
     (`sync-fixtures.ts`), with the Program Admin’s token and each one’s role and credential from
     the story. Exactly the story’s four: `setupTeam` adds members and note types of its own, and
     the walk counts who is told.
   - The team’s copy of the item, from the field user’s `GET /v1/presets`, against the story’s
     `item`: its name, unit, `medical`, its category’s `originKey`, and a sensitivity of none, which
     a body gives by leaving the key out. A platform item changed under the story fails here, with
     its own message, and not three steps later.
   - The patient: `createPatient` (`services/api/test/patient-fixtures.ts`) with the story’s
     `patient`, its ID and fields, authored by the Program Admin, as phase 4’s walk makes its
     patient: a direct insert that writes no event. No step makes the patient.
   - The mark, `auditMark(h)`, after the team, the people and the patient. Their set-up events name
     permission keys (`patients.view_sensitive` among them), which the scan for "sensitive" must not
     read. Everything after the mark is the walk’s, the phones and their tokens included.
   - Each person’s phone: a `FakePhone` (`sync-fixtures.ts`) registered by its person with
     `POST /v1/devices` and the story’s `device.platform` (write the call in your file: `register`
     sends `android` for every phone), then its token, `PUT /v1/devices/{deviceId}/push-token` with
     `{platform, token}`, the story’s `device.platform` and `device.pushToken`, answered 204. Send
     it through `h.request`, or the helper in `services/api/test/push-fixtures.ts` (I3 makes it) if
     it has one: `call` parses a body, which a 204 has not. The note puts all four before step 1.

   **Requests and reads.** One local helper, `as(who, method, path, json?)`, mints the person’s
   token with `h.tokenFor` at each call, sends through `h.request` with the team, and answers
   `{status, body}`, an empty body read as null. Each request’s `status` is asserted first, its step
   and path in the message. Phase 4’s `as` is the model; `send` in `inventory-fixtures.ts` takes no
   `PUT`. Read through the routes what a person is answered: the field bundle, the alerts on each
   surface, Home’s counts. Read by SQL on `h.scratch.owner` what only the server holds:
   `stock_balances`, `stock_movements`, `stock_alerts`, `push_outbox`, `sync_changes`,
   `audit_events` and `xmin`. The story’s `api` expects hold both kinds, and the portal’s walk
   (`apps/portal/e2e/inventory.spec.ts`, I6a makes it) reads the routes. A step’s movements are
   those whose IDs were not there at its start; its events, those after its mark. Compare lists
   sorted in code by their keys, never in the order rows come back: the two movements of one act
   carry one time.

   **The steps.** One case each, `it('step <n>: …')`, in order, sharing the walk’s state. Each
   starts with the clock (`select now()`, `h.clock.set`) and a mark. A case’s title and the message
   of an assertion you write name the step and the key (`step 5 balances`), never a word of the
   story: both go to CI’s logs.
   - **Step 1** (the Program Admin): the bag, `POST /v1/admin/presets/bag` with `{body, reason}`
     from the story’s `bag` (201; its answer’s `id` is the bag); the count and the receipt as the
     requests give them (200 each). Then `balances`, the bag’s and team stock’s; `movements`, each
     with its place, reason, quantity, `counted` and outing; `openAlerts`, the team’s alerts not
     closed; and `audit`, each action’s count after the mark (`expectAudit` in
     `patient-fixtures.ts`).
   - **Step 2** (Logistics): the outing as the request gives it (201; its answer’s `id` is the
     outing). `audit`, then `fieldBundle` as its `as`, the field user,
     `GET /v1/inventory/field-bundle`: its outings, each with its name, service date, lead, members
     in the answer’s order and bags. An answer names a person `{userId, displayName}` and a bag
     `{bagId, name, state}` (`Outing` in `services/api/src/inventory/outings.ts`): compare their
     `userId` and `bagId` with what `resolve` gives, never the whole object. `bagItems`’ key
     `"bag"` resolves as `"at": "bag"` does, to the bag’s ID: its value is the items of the
     answer’s `bags` entry with that `bagId`, each as `{itemId, inStock}`. `holdsNoNumber`: no
     value anywhere in the answer is a number (it holds none: its dates are strings), and each
     item holds exactly those two keys, so a balance or a minimum added to a bag, an item or an
     outing fails here.
   - **Step 3** (the field user, offline): two changes made on the field user’s phone and kept in
     the test; nothing is sent. Date both by the clock, `deviceTime: h.clock.now.toISOString()`:
     `FakePhone.change` otherwise dates a change `2026-10-20T14:50:00.000Z`, before every count. The
     visit: `entity: 'encounter'`, `op: 'create'`, value `{kind, patientId, locationText}` from the
     story’s `encounter` and `patient`. The order: `entity: 'encounter_order'`, `op: 'create'`,
     value the story’s `order` resolved, without `by` (the phone’s person makes it, and
     `OrderCreate` in `services/api/src/sync/entities/values.ts` is strict), with `encounterId`, the
     visit’s `recordId`, and `itemVersion`, the item’s `version` in the field user’s
     `GET /v1/presets`. The story leaves both to the phone. The step has no `api` expect.
   - **Step 4** (the field user): one push of both, `push` in `sync-fixtures.ts`, its clock the
     harness’s. `receipt`: the visit accepted, and the order’s receipt exactly as `taken` builds it,
     `{changeId, status: 'accepted', serverVersion: 1, hash}`, with no `details` (the story’s
     `details: null`) and so no stock key (10.2); `hashMatches`: each receipt’s `hash` its change’s
     `valueHash`, and `sync_changes` holding both, accepted, with that hash (`expectHashConfirmed`
     in phase 4’s walk). `pushes`: the drain ran inside that request, after its changes (I3’s
     `drainPush`), so `h.push` holds what it sent. Count each person’s records by their token, and
     check each record’s `platform` is their device’s.
   - **Step 5** (the Program Admin, reading the server): `balances`; `movements`, the step 4 push’s
     (one `dispense` of −3 at the bag, on the outing); `alerts`, each with its place, kind, whether
     open, and outing; `audit`, counted from step 4’s mark, since the push wrote it. Beyond the
     story’s keys:
     - no `count_absorbed` movement: the clock held (above);
     - `inTheOrdersTransaction`: the `xmin` of the `stock_alerts` row, the order’s `sync_changes`
       row, its `encounter_orders` row, the dispense’s `stock_movements` row and the
       `inventory.alert_opened` event are one, as phase 4’s walk checks a sign-off’s;
     - `recipientCount` in that event’s details is `story.alerted.length` (I3’s card 4).
   - **Step 6** (each person): `GET /v1/inventory/alerts?surface=portal` as each of the four:
     `portalAlerts`, the length of `alerts`, and `onRun`, the answer’s `onRun`. `why` is prose the
     test reads nothing from. `pushes` names each person’s state in words; read each as their
     `push_outbox` row (`message_key` `stock_alert`):
     - "sent at step 4's drain": one row, `sent_at` set, and `h.push` as step 4 left it;
     - "waiting for the outing": one row, neither sent nor dropped, its `not_before` the outing’s
       window end, today’s UTC midnight plus `OUTING_WINDOW_HOURS`
       (`services/api/src/inventory/rules.ts`);
     - "none: no inventory.manage and not the lead": no row.
   - **Step 7** (the field user, the lead, Logistics): as each,
     `GET /v1/inventory/alerts?surface=phone` (`phoneAlerts`) and `GET /v1/me/counts`
     (`stockAlerts`). `countsAuditRows`: no audit event after the step’s mark (design 7: neither
     read writes one; 10.2: "`/v1/me/counts` writes no audit row"). `pushesSoFar`: no record in
     `h.push` for any of the three.
   - **Step 8** (the lead): `POST /v1/inventory/outings/{id}/end` with `{id}`, the end’s own act ID
     (200). The drain runs in the next sync: the lead’s phone pushes with no changes, as I3’s drain
     test does. `audit`; `phoneAlerts`, `portalAlerts` and `stockAlerts` as each person the story
     names, the phone’s rows holding no `balance` and no `outing` key (7’s alerts row); `pushes`,
     each person’s records in all, from step 4 on, and every record’s title and body the message the
     story’s `body` names. Read that name, `pushMessage('stock_alert', 1).body`, with a pattern
     (`/^pushMessage\('(\w+)', (\d+)\)\.body$/`) and call `pushMessage`
     (`services/api/src/push/messages.ts`) with what it names: the test writes neither the count nor
     the words. Every outbox row of the walk is now sent, none dropped.
   - **Step 9** (Logistics): the restock as the request gives it (200). `balances`; `movements`, the
     two rows of the act sharing one `pair_id`, each the other’s `pairedWith`; `alerts`, the alert
     closed, `closedByThisRestock` meaning its `closed_by_movement_id` is the `restock_in` row’s;
     `openAlerts` 0, so none opened at team stock; `audit`. Then Logistics’ phone pushes with no
     changes, and `pushesAfterDrain`, "none more": `h.push` holds as many records as after step 8.

   **The scans.**
   - A last case, after step 9: `expectAuditClean` (`patient-fixtures.ts`) from the mark, for the
     story’s `neverInAuditDetails` and, read from the story too, the patient’s `usualArea`, the
     encounter’s `locationText` (the patient’s details, which phase 4’s walk scans for) and the
     bag’s `reason` (10.2’s scan names "reason"). A word found in an event is a finding, with the
     event, never a reason to narrow the scan.
   - In `afterAll`, the log scan, `spy.expectClean`, for the story’s `neverLogged` and the patient’s
     `visualDescriptor`, the outing’s `name` and the patient’s `usualArea`, as phases 4 and 5 scan
     theirs.

   **The bites.** Each runs the whole file,
   `{"runner": "vitest", "file": "test/inventory-done-when.test.ts"}` with no `name`: the steps
   share state, and `-t` would skip the steps before. Check that each fails on an assertion at the
   step named, and record the step in the bites file’s `id` or your report:
   - `under`’s negative kind in `services/api/src/inventory/rules.ts` (`after < 0` made
     `after < -10`): no alert opens, so the Program Admin is not pushed at step 4;
   - the hold in `alertVisibleTo` (`rules.ts`, `i.onOutingUnderway ? 'held' : 'shown'` made
     `'shown'`): the three on the run are shown the alert on the portal at step 6 (their pushes
     still wait, since the drain’s second look holds a person on a run: I3’s card 5);
   - the phone surface’s rule in `alertVisibleTo` (`i.hasInventoryManage || i.leadsAlertOuting` made
     `true`): step 5’s `recipientCount`, and the field user at step 8;
   - `alertsListed`’s filter in `services/api/src/inventory/alerts.ts` (`r.shown === 'shown'` made
     `r.shown !== 'hidden'`): the held alert is listed at step 6 and counted at step 7;
   - Home’s surface in `services/api/src/encounters/counts.ts` (`'phone'` made `'portal'`): the
     field user’s `stockAlerts` at step 8;
   - the field bundle’s `quantity > 0` in `services/api/src/inventory/field-bundle.ts` (made
     `quantity > 1`): step 2’s `inStock`;
   - the lead among `queuePush`’s recipients (`services/api/src/push/outbox.ts`, I3 makes it; its
     `leadsAlertOuting` given `false`): step 5’s `recipientCount` and the lead at step 8;
   - the drain’s call in `services/api/src/routes/sync.ts` (skipped, `if (false)`): the Program
     Admin at step 4;
   - `outingEnded`’s call in `endOuting` (`services/api/src/inventory/outings.ts`, skipped): the
     lead and Logistics at step 8;
   - the close `alertEffect` gives (`rules.ts`, its `close` made empty): the alert at step 9.

   The transaction check has no one-line bite: say so in your report.

### What earlier units left for your cards

Re-read each signature in its file at your base before you call it; the names below are as the code
at the planning base and I3’s brief give them.
- I2, at your base: `POST /v1/inventory/counts`, `POST /v1/inventory/receipts` and
  `POST /v1/inventory/restocks` (200, the balances); `POST /v1/inventory/outings` (201, the outing,
  its `lead` and `members` each a person with an ID, the members A–Z); and
  `POST /v1/inventory/outings/{id}/end`, which its lead may call with `routes.view` (200, the
  outing; `ended_at` is the API’s clock). Each act’s body takes `id`, its act ID (`ActId`). Also
  `GET /v1/inventory/field-bundle` (`{serverDate, outings, ownBagIds, bags}`, a bag’s items
  `{itemId, inStock}`), `GET /v1/inventory/alerts?surface=portal|phone` (`{onRun, alerts}`;
  `balance` and `outing` on the portal only) and `GET /v1/me/counts` (`stockAlerts`, the phone
  list’s length). `OUTING_WINDOW_HOURS` is exported by `services/api/src/inventory/rules.ts`, and
  `dayOf` by `services/api/test/inventory-fixtures.ts`.
- I1b, at your base: an order’s receipt carries `details` only for its flags, and never anything of
  stock (the receipt’s description in `services/api/src/sync/schemas.ts`).
- Phase 5, at your base: `POST /v1/admin/presets/{kind}` takes `{body, reason}` and answers 201
  `{id, version, revision}`; `GET /v1/presets` answers each preset with its `id`, `kind`, `state`,
  `version`, `originKey` and `body`.
- Phases 3 and 4, at your base: `FakePhone`, `push`, `results`, `addMember` and `CREDENTIAL_FIELDS`
  in `sync-fixtures.ts`; `createPatient`, `auditMark`, `expectAudit`, `expectAuditClean` and
  `logSpy` in `patient-fixtures.ts`; the owner’s routes, which phase 5’s walk calls.
- I3, made after the planning base (re-read them in its report):
  - `PUT /v1/devices/{deviceId}/push-token` (`registerPushToken`) takes `{platform, token}`, answers
    204 and writes `push.token_registered` with the phone and the platform. The phone must be its
    caller’s, and active.
  - `h.push`, the recording sender, keeps each `{token, platform, title, body}` it was handed, in
    order, for the harness’s life.
  - `queuePush`, in `services/api/src/push/outbox.ts` (I3 makes it), writes one `push_outbox` row
    for each person an opening alert is shown or held from on the phone surface, in the opening
    movement’s transaction. Its `not_before` is the opening for a person shown and the outing’s
    window end for one held. It returns how many rows it wrote, the event’s `recipientCount`. A
    row’s own `count` is another number: the alerts queued for that person in the hour, 1 here,
    which the drain sets to the number its push says.
  - `outingEnded`, called in `endOuting`, moves the outing’s members’ waiting rows to its
    `ended_at`.
  - `drainPush`, in `services/api/src/push/drain.ts` (I3 makes it), runs inside every
    `POST /v1/sync/push`, after its changes, whoever sends it. It sends the team’s due rows, those
    whose `not_before` either clock has passed, after a second look as the person:
    `pushMessage('stock_alert', n)` to each token on their active phones, then `sent_at`.

### Rules for this unit

- **The story is the expectation.** Every expected value comes from the story through `resolve`: the
  test writes no number, name, count or person the story holds (`recipientCount` is
  `story.alerted.length`; a push’s words are the call the story names). The note’s two passages
  (card 1) are the one change to the story you start with.
- **One clock, the database’s.** Set first in `beforeAll`, before any token, and at the start of
  every step; never moved with `advance`, and never set from the machine’s clock, which the story
  does not name. Nothing waits on time: the drain runs inside the sync request, and `h.push` is read
  when `push` returns. This keeps the standing rule "No real clock in a test"
  (`docs/plan/standing-rules.md`, "Time"): the walk types no date, and every date it sends or
  compares is built from `h.clock` (`h.clock.now`, `dayOf`), so it passes on any day. The clock is
  set from the database’s because the API dates a desk act by the database’s (`writeMovement`), as
  the case in `inventory-alerts.test.ts` sets it.
- **A difference is a finding.** A step that fails on another unit’s code: never change the
  expectation and never skip the case. Make the smallest fix in that file, in a commit of its own
  naming the unit whose file it is, with a test of that unit’s kind that fails without it (the
  standing part’s "How"), and list it first in your report. A fix under `services/api/src/sync/**`
  that a phone can see comes with the test server’s same change,
  `apps/mobile/test/sync/fake_server.dart`, in the same commit: the one file outside `services/**`
  and the story you may touch, and only for that; say so in your report, since I5 works in
  `apps/mobile/` beside you. A step the story gets wrong by the design: the smallest change to the
  story, in a commit of its own naming I2-done-when, with I6a’s spec run over it (below), since it
  reads the same file.

### Files

**Yours:**
- `services/api/test/inventory-done-when.test.ts` (new)
- `packages/contract/test-vectors/inventory-done-when.json`: the note’s two passages (card 1), and a
  fault the walk finds, each in a commit of its own naming I2-done-when

**Not yours:**
- `services/api/src/**`: I1b’s, I2’s, I3’s and earlier units’. A fault you find follows "A
  difference is a finding".
- The shared test helpers: `services/api/test/harness.ts`, `sync-fixtures.ts`, `patient-fixtures.ts`
  and `presets-fixtures.ts` (the coordinator’s), `services/api/test/inventory-fixtures.ts` (I2’s)
  and `services/api/test/push-fixtures.ts` (I3 makes it). Write what your file needs in your file; a
  change one needs follows the standing part’s "How".
- The other tests: `services/api/test/push-drain.test.ts` and `push-outbox.test.ts` (I3 makes them),
  the inventory and sync tests, and `services/api/test/inventory-phi.test.ts` (I7 makes it).
- `apps/**` (I5 beside you, in `apps/mobile/`; the test server only as "A difference is a finding"
  says), `db/**`, `packages/**` but the story, `tools/**`, `.github/**`, and every document but the
  copies of your report and bites file.

### Whole suites at the end, under the lock

- `pnpm -s --filter @sineobex/api test`: each file makes its own scratch database, so it needs no
  lock. Note the walk’s own time, from
  `(cd services/api && pnpm -s vitest run test/inventory-done-when.test.ts)`.
- After a change to the story beyond the note, I6a’s spec, which reads the same file, on a fresh
  database:
  `flock {{LOCK}} sh -c 'ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/e2e-db.sh && PORTAL_ENV=test pnpm -s --filter @sineobex/portal build && cd apps/portal && CI=1 PW_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm -s test:a11y e2e/inventory.spec.ts'`
- After a fix in the test server: `(cd apps/mobile && flutter test test/sync)`, and
  `flock {{LOCK}} env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/live-sync.sh`.

### Report

Beyond the standing report:
- how you read the story (inline; `resolve`’s references) and set the clock (when, and the failure
  you saw with the note’s one setting), which I7 reads for the phone’s three places;
- the story’s faults you met, each with its step, the change and its commit: the note’s two passages
  at least;
- whose sync drains at steps 4, 8 and 9, and how you read `h.push` (its list’s name; records counted
  by token);
- the checks beyond the story’s `api` keys, and why: the item at set-up, no `count_absorbed` at step
  5, the transaction check, `recipientCount`, the outbox rows at steps 6 and 8, the phone rows’ keys
  at step 8;
- what each step leaves to the other places, by the story’s keys: step 3’s local store and outbox
  and step 4’s outbox (the test server and live), step 8’s words on the screens, the portal’s pages
  at steps 1, 2, 6 and 9, and the live run’s `bagsToday`;
- each bite, the step it failed at and the assertion, and the transaction check without one;
- the walk’s own time, since every later landing runs it.
