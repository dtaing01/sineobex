# I6a’s brief, drafted ahead

The unit’s own part of I6a’s brief (the portal’s inventory pages), drafted on Dec 11 for wave 6
against the planning base `0d8f4e5`. That base holds the PR branch’s head as pushed (`de23687`),
with wave 5 built and fixed but not landed: I2 with its fix round (`p6/i2` at `03e0639`) and
I0-words with its fix round (`p6/i0-words-fix` at `75e67e0`). The brief is the standing part of
`docs/plan/templates/unit-brief.md`, filled, followed by everything below the line `<!-- unit -->`,
which `tools/fill-brief.mjs` sends. Before the unit starts, the coordinator re-reads it against what
has landed since (`git log --oneline 0d8f4e5..<base> -- <the design> <each file it names>`) and
fills its placeholders (`docs/plan/agent-units.md`, "A brief"). One thing in it depends on the base
and is written for both cases: whether `tools/bites.mjs` runs Playwright cases yet (the
coordinator’s kit task, due before I6a lands).

**Where it departs from the design, and why.** None of these needs a person.
- Restock and Receive post to a route handler, not a server action. 13.4’s I6-restock row names
  `actions/inventory.ts (restock, receive)`; section 8’s last paragraph says an act whose page must
  not re-render is a route handler with its ID made once per form (D115), and a restock is one. A
  server action re-renders the page it is called from, so its form is drawn again with a new ID (the
  comment on `POST` in `apps/portal/src/app/(app)/patients/[patientId]/flags/route.ts`): a restock
  sent again under a new ID moves stock twice, and the lines typed into it would be lost with the
  answer. The brief follows 8 and D115, as the Flags panel does.
- Count, Not carried, Change owner, New run and End stay server actions, as 13.4 says: sent again
  under a new ID, each is refused or moves nothing, but for one case card 6 names.
- Section 8’s "`STACKED_TABLE` on I0-words’ rule" and "`tableWordsSplit` at 640, 800 and 1024 px"
  are stale: I0-words’ fix round replaced the class with `<StackedTable>` and the check with
  `expectTableWords`, which measures 640, 800, 960, 1024 and 1280 px, plain and with text spacing.
  13.4’s line for every page’s test already names the new ones.
- Home’s count of stock alerts is the length of the portal’s list
  (`GET /v1/inventory/alerts?surface=portal`), not `stockAlerts` of `GET /v1/me/counts`, which is
  the phone’s (its description says so): the two differ for a holder of `inventory.view` without
  `inventory.manage`.
- 8’s Inventory row shows a count below zero as a number with the word "short"; the list’s answer
  carries no balances, so "short" shows on a location’s page and on Restock alerts, and the
  Inventory list shows each location’s open alerts.

**What it reads outside the repository.** I0-words’ landing notes,
`{{WORK}}/i0-words-fix/landing-notes.md`, in the records folder (`{{WORK}}`, a worktree of the work
branch): their first item weighs explicit table roles for a stacked table, a follow-up for I6’s
tables, and their last asks what a table’s decision costs on a large table, which the Supply log is
(card 8). The reports it reads are in the repository, copied under
`docs/plan/phase-6-orders-inventory-alerts/reports/`.

---

<!-- unit -->

## Your unit: I6a, the portal’s inventory pages (section 13.4; design sections 5.2, 5.6, 7 to 10)

13.4 builds 8’s portal pages in two parts ("I6 The portal (8's pages), in two parts"); this is the
first, cards I6-inventory to I6-e2e-inventory. You build the portal’s inventory pages on I2’s
routes: Inventory; a location’s page, team stock’s or a bag’s, with its Restock, Receive, Count, Not
carried and Change owner forms; the Supply log; Bags out today, with New run and End; Restock
alerts, with their count on Home; and the end-to-end test of the Done when’s portal steps. The API
holds every rule: who may read and act, what a reader is shown of an alert or a log line, when an
alert is held, and every refusal. The pages show what it answers, in plain words, offer an act only
to a role the API lets do it, and send what a person chose.

Your base has I2 and I0-words with their fix rounds. I2 made the routes
(`services/api/src/routes/inventory.ts`; the reads and acts in `services/api/src/inventory/`), the
demo team’s stock (`db/seed/demo-inventory.ts`: "Demo: Outreach backpack", set up, with an owner,
and a past outing, ended; team stock holds nothing) and the Done when’s story
(`packages/contract/test-vectors/inventory-done-when.json`). I0-words made the rule every portal
table follows: `<StackedTable>` (`apps/portal/src/components/StackedTable.tsx`), and the checks
`expectTableWords`, `expectReflowWithSpacing` and `tablesDecided` in `apps/portal/e2e/helpers.ts`.

Beside you runs I3, push: `services/api/**` and the phone’s push files. You touch nothing outside
`apps/portal/**` but one Where cell of `docs/decisions-for-review.md` (card 1), and I3 touches
nothing of the portal (13.1, wave 6). I3 regenerates the contract: if it lands first, rebase and see
`pnpm -s typecheck` pass. After you, I6b (wave 7) builds the rest of 8’s portal rows; its I6-review
adds its read to your `apps/portal/src/lib/inventory.ts` (new) (13.2).

**Level X cards that are yours:** none. All eight are R: pages, their words and their tests, on
routes that hold the rules.

Read, in this order:
- The design: its top matter and Status; 5.2 (the movements, and "Recount due"); 5.6 whole (who is
  shown a stock alert, and when); 7’s rows of the inventory routes; 8’s portal table and the
  paragraph below it; 9 (the events your acts make the API write: none is yours to write); 10.1 (the
  story; the portal walks steps 1, 2, 6 and 9); 10.2’s rows "An item the bag does not list", "A
  count, once", "An outing’s members", "No stock detail reaches anyone on a run", "No patient detail
  in a push, a URL, a title, storage or the audit log", "Permissions, and who reads an order" and
  "Accessibility"; 11’s rows BM-87, BM-93, BM-97, PL-29, PL-31 and TM-38; 13.1 to 13.3; and 13.4’s
  I6 table.
- The recipe `docs/plan/patterns/portal-page.md`. Its line ranges are from an old commit, and its
  Chromium path is stale: run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, as `CLAUDE.md`
  does.
- I0-words’ fix round’s report, `docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix.md`:
  "How C2’s component decides, for a page’s author" (the rule your tables follow), "Signatures and
  shared files another unit could meet" and "Open questions for the coordinator" (card 8 says which
  of them your pages meet). Once I0-words lands, the standing rules (`docs/plan/standing-rules.md`)
  hold its table rule too; where they and the report differ, the standing rules hold.
- I2’s report and its fix round’s, `docs/plan/phase-6-orders-inventory-alerts/reports/i2.md` and
  `docs/plan/phase-6-orders-inventory-alerts/reports/i2-fix.md`: each route’s answer, its refusals
  with their codes and words, and the seed. Where your base and those reports differ, the code at
  your base holds, then the latest report.
- Models already on the branch:
  - a page that reads the API and turns a 404 into Not found:
    `apps/portal/src/app/(app)/encounters/[encounterId]/page.tsx` (`UUID.test`, then `notFound()` on
    a `PortalApiError` of 404);
  - server actions and their test: `decideReview` in `apps/portal/src/app/actions/reviews.ts` (a bad
    ID, the refusal, then `redirect` outside the `try`), `ActionState` and `formValues` in
    `apps/portal/src/lib/forms.ts`, and `apps/portal/src/app/actions/presets-bags.test.ts` (it mocks
    `@/lib/api`, `next/cache` and `next/headers`, and its `run` catches the redirect);
  - an act by route handler, with its ID made once by the page and kept by the form for its life,
    and its words for a dropped connection:
    `apps/portal/src/app/(app)/patients/[patientId]/flags/route.ts` with its `route.test.ts`,
    `changeFlag`, `flagChangeRequest` and `flagAnswer` in `apps/portal/src/lib/flags.ts`, and
    `FlagsPanel.tsx` beside the patient page (`post`, `DROPPED`, `leave`);
  - a form’s pieces: `ActionForm`, `SubmitButton`, `TextField`, `SelectField` and `ChoiceField` in
    `apps/portal/src/components/ActionForm.tsx`, and `ReasonBox` in
    `apps/portal/src/components/presets/ReasonBox.tsx` (inside an `ActionForm` only: it reads the
    form’s state);
  - refusals in the portal’s words, a section per area, with their test: the flag section of
    `apps/portal/src/lib/refusals.ts` (`FLAG_CHANGE_REFUSALS`, `flagRefusalSentence`, `flagRefusal`)
    and `apps/portal/src/lib/refusals.test.ts`;
  - a search box that filters in the browser:
    `apps/portal/src/app/(app)/team/presets/items/ItemList.tsx` (`role="search"`, the hint "Type
    part of a name. What you type stays on this page.", a status line of what it found, `searched`);
  - a day field: From and To in `apps/portal/src/components/AuditSearch.tsx` (`type="date"`);
  - a table on I0-words’ rule with long-word cases: the Phones page,
    `apps/portal/src/app/(app)/team/devices/page.tsx`, and `longPhones` in
    `apps/portal/e2e/phones.spec.ts`;
  - a double press and a dropped connection in an end-to-end case: the case in
    `apps/portal/e2e/patient-flags.spec.ts` titled "Save makes one change, pressed twice or pressed
    again after its answer was lost; changed after a lost answer, it says why nothing was saved"
    (`page.route`, `abort('connectionreset')`);
  - a phone’s records sent from an end-to-end test: `phoneOf`, `newPatient` and `PhoneChange` in
    `apps/portal/e2e/phone-records.ts`; a visit is one more change (`entity: 'encounter'`), as the
    case in `apps/portal/e2e/encounters.spec.ts` that starts "@responsive long typed text wraps at
    320 px" sends one, and an order another (`entity: 'encounter_order'`).

### The cards, in the order of their Needs

1. **I6-inventory** (R): `apps/portal/src/app/(app)/inventory/page.tsx` (new),
   `apps/portal/src/app/(app)/layout.tsx`, `apps/portal/src/lib/inventory.ts` (new),
   `apps/portal/src/lib/inventory.test.ts` (new), `docs/decisions-for-review.md` (BM-93’s Where
   cell).
   - `lib/inventory.ts` starts `import 'server-only'`, as `apps/portal/src/lib/flags.ts` does. It
     holds the pages’ calls to the API, each `unwrap((await api()).GET(…))` or `POST`, typed by the
     contract’s `Schemas`: the locations, a location’s stock, the supply log, the outings of a day,
     the portal’s stock alerts, the team’s presets for the forms (`GET /v1/presets`, `pullPresets`,
     open to any member: the items, and each bag’s `minimums`; the bodies’ types are `ItemBody` and
     `BagBody` in `apps/portal/src/lib/presets.ts`), and the members and roles for New run. It also
     holds the words the pages share: a balance, an alert’s kind, a movement’s reason, a location’s
     count state, and Home’s sentences. A client component beside a page gets its words from the
     page as props, and holds only its own form’s, as `FlagsPanel.tsx` holds `DROPPED`.
   - Mark the words once, in `lib/inventory.ts`: a `PLAN-OPEN (BM-93):` comment with the row’s
     question, saying it covers the inventory pages’ words, the forms’ beside them and the inventory
     section’s sentences in `refusals.ts` (card 2): section 8’s where it gives them, these defaults
     where it doesn’t. In the same commit change BM-93’s Where cell in
     `docs/decisions-for-review.md`, "Phase 6 design 11 #19, 8; not built, so no marker yet", to the
     file’s path from the repository root in backticks, then "; Phase 6 design 11 #19, 8", in the
     form I2’s commits gave BM-97’s cell (`services/api/src/inventory/locations.ts`,
     `services/api/src/inventory/counts.ts`; Phase 6 design 11 #24, 5.2).
     `tools/decisions-check.mjs` fails a row whose markers sit in a file its Where doesn’t name, and
     one with a marker whose Where still says "no marker". A later unit adds its own files to the
     same cell. Make no other edit of that document.
   - The words, a default each (BM-93): a balance under 0 is its number with a minus sign (U+2212)
     and "short", "−2 short" (8 shows a negative count as a number with the word "short"); the kinds
     read "Below zero" (`negative`) and "Below its minimum" (`below_minimum`); a location’s count
     state reads "Not set up yet", "Set up" or "Recount due"; a line the location doesn’t carry
     reads "Not carried" (PRD main 959). A movement’s reason: `dispense` "Given in a visit", `void`
     "Removed from a visit", `count_absorbed` "Already counted" (a count already held what a late
     order moved, 5.2), `restock_out` "Sent to a bag", `restock_in` "Restocked", `received`
     "Received", `setup_count` "Set-up count", `recount` "Corrected count", `not_carried` "Not
     carried". Test each in `inventory.test.ts`, "Recount due" among them: no end-to-end case can
     make a location due, since a count is dated by the server’s clock and the shortest window is 7
     days. Say so in your report.
   - The Inventory page (`inventory.view`; title "Inventory") draws `listInventoryLocations` in one
     `<StackedTable>`, captioned, team stock first and then the bags A–Z, as the API orders them.
     Each row’s header is the location, "Team stock" or the bag’s name with "(archived)" after an
     archived one, a link to its page; then its owner (none: "None"; team stock: "The team"), the
     items it carries (`itemCount`), its open alerts (`openAlerts`, which the API makes 0 for a
     reader on a run) and its count state. Below the table, links for those who may use them: Supply
     log and Restock alerts (`inventory.view`), Bags out today (`routes.view`), and "Add bag" to
     `/team/presets/bag-minimums#add-bag` (`team.manage_presets`; 8: "Add bag" links to phase 5’s
     Bag minimums page, whose "Add a bag" heading has that ID in `BagMinimumsView.tsx`). The
     Supply log’s link carries `prefetch={false}`: its read writes `inventory.log_viewed` when a
     page shows a visit, and the portal turns prefetch off on every link to a page whose read is
     logged, as the Reviews page’s own paging links show
     (`apps/portal/src/app/(app)/team/reviews/page.tsx`). No other inventory read writes an event.
   - Addresses: `/inventory`; `/inventory/team-stock` for team stock, always, since its ID is null
     until its first movement; `/inventory/<id>` for a bag, the list’s `id`, which is the bag
     preset’s ID even before the bag holds anything (a bag’s location ID is its preset’s,
     `namedLocation` in `services/api/src/inventory/locations.ts`); `/inventory/log`,
     `/inventory/outings` and `/inventory/alerts`. A query carries only IDs, listed words and dates
     (8).
   - The navigation (`layout.tsx`): "Inventory", to `/inventory`, shown with `inventory.view`, after
     "Problem reversals". A role with `routes.view` and without `inventory.view` could not reach
     Bags out today from it; the demo team’s Community health worker is one (`db/seed/seed.ts`).
     Give such a role an entry of its own, "Bags out today", to `/inventory/outings`, shown only
     then: each reader sees one of the two at most. `a11y.spec.ts`’s navigation test counts only the
     patient screens (`patientScreens`), so it doesn’t change.
   - Every page checks `can(team, key)` (`currentUser` and `can` in `apps/portal/src/lib/me.ts`)
     before a read it may not make. A reader without the page’s own key is sent to `/home?denied=1`
     by the page, before any read, as `apps/portal/src/app/(app)/patients/page.tsx` does
     (`if (!can(team, 'patients.view')) redirect('/home?denied=1')`); a read a page makes only for
     one of its forms (the members, for Change owner and New run) is made only for a reader that
     form is offered to. `unwrap` would end at `/home?denied=1` too, but only after the API had
     written an `access.denied` event, which a reader following an old link should not cause. The
     preset pages do let the API refuse a typed address and log it
     (`apps/portal/e2e/presets.spec.ts`, step 5); these pages follow the Patients page. Card 8’s
     Community health worker case holds it.

2. **I6-location** (R): `apps/portal/src/app/(app)/inventory/[locationId]/page.tsx` (new),
   `apps/portal/src/app/(app)/inventory/[locationId]/StockList.tsx` (new),
   `apps/portal/src/app/actions/inventory.ts` (new) and
   `apps/portal/src/app/actions/inventory.test.ts` (new) (Change owner),
   `apps/portal/src/lib/refusals.ts` and `apps/portal/src/lib/refusals.test.ts` (`owner_not_member`,
   `team_stock_fixed`).
   - The page (`inventory.view`). Its heading is "Team stock" or the bag’s name; its title is "Team
     stock" or "Bag", never the bag’s name, which a team types and a title carries into the
     browser’s history. `team-stock` reads the list’s team stock row and, once its ID is set, its
     stock by that ID; before then it holds nothing, and the page says so: "Team stock holds nothing
     yet. Receive supplies or set it up to start its count." A UUID reads `getLocationStock`; a 404,
     or anything else in the address, is `notFound()`.
   - Its facts at the top (`dl.px-facts`): the owner, for a bag; the count state; "Archived", for an
     archived bag. Then `StockList.tsx`, a client component that holds a search box over the items
     by name (PRD main 473; 8) and the table, as `ItemList.tsx` holds its box and its list: it
     filters in the browser, so what is typed never reaches the address or storage, and its status
     line says how many of the items it found. The table is one `<StackedTable>` of the items A–Z:
     the item as the row’s header (its name, and its unit); its balance, with "Not carried" beside
     it on a line `carried` is false for (8, 10.2 "An item the bag does not list"); its minimum,
     where it has one; its open alerts as the API gives them, each its kind and since when
     (`formatDateTime` in `apps/portal/src/lib/labels.ts`), or its UTC day for a hidden one
     (`hidden`, `since` null; card 5 says how a day is drawn). A bag nothing has moved at answers no
     items: "Nothing has been counted into this bag yet. Set it up to list what it carries."
   - Its acts, each offered only to a role the API lets do it (7): Restock (a bag,
     `inventory.manage`; not for an archived bag, which the API refuses `bag_archived`) and Receive
     (team stock, `inventory.manage`), card 3; Count, card 4: "Set up" while the location isn’t set
     up (`inventory.manage`), "Correct the count" once it is (`inventory.manage` and
     `team.manage_users`, PL-31), and Not carried on a line (the same two keys); Change owner,
     below.
   - Each form opens on the same page by its address, `?form=restock`, `?form=receive`,
     `?form=count` or `?form=not-carried&item=<itemId>`, with a link back that closes it. An act
     done comes back with `?saved=restock`, `receipt`, `count`, `not-carried` or `owner`, and the
     page says what was saved ("Restock saved.", "Receipt saved.", "Count saved.", "Saved: it’s no
     longer carried here.", "Owner saved.") in a status line that takes the focus on its first
     render, as the Flags panel’s notice does.
   - **Change owner** (PL-29): `setBagOwner` needs `team.manage_presets`, and the choice needs the
     team’s members, which `GET /v1/team/members` gives to `team.manage_users` or `routes.manage`.
     Offer it on a bag to a role holding `team.manage_presets` and one of those two; to a role with
     `team.manage_presets` and neither of them (and `inventory.view`, without which the page is
     refused), show the owner with no form, and report the limit (no standard role is one). The
     form, an `ActionForm` (`id` "owner"), is a select of the active members A–Z by display name,
     the owner chosen, and "No owner", with **Save owner**. Its action, `ownerAction` in
     `actions/inventory.ts`, sends `{id, ownerUserId}`.
   - Every action in `actions/inventory.ts` takes its act’s ID from a hidden field `id` the page
     fills with `randomUUID()` (`node:crypto`), one per form (the vectors’ note: "Each act’s id is
     made once by its form"). A refused act wrote nothing, so sending its ID again, or a new one a
     re-render draws, is harmless. It refuses an ID that is not a UUID as a page left open too long
     ("Reload the page and try again."), turns a `PortalApiError` into the inventory section’s
     words, and redirects with `?saved=` outside its `try`, as `decideReview` does. It calls the
     API through `unwrap`, as every portal action does, so a 403 never reaches it as an error:
     `refusalRedirect` in `apps/portal/src/lib/refusals.ts` sends `forbidden` to `/home?denied=1`
     first, as it sends an ended session to sign in.
     `actions/inventory.test.ts` holds each action’s body, each refusal’s words and field, and its
     redirect.
   - `refusals.ts` gains an inventory section, built as the flag section is: for each act, a record
     of each code’s sentence; a sentence for a 422 the record lacks and one for anything else; and a
     function that says which field a refusal is about. It never passes the API’s message through.
     Start each sentence from the API’s words (I2’s report lists them), which are plain already, and
     change them where the page knows more, as `already_set_up`’s (card 4), `id_taken`’s (card 3)
     and `bag_taken`’s (card 6). The codes, each card adding its own: `owner_not_member`,
     `team_stock_fixed`, `bag_archived`, `item_unknown`, `id_taken`, `reason_invalid`,
     `already_set_up`, `not_set_up`, `count_out_of_range`, `bag_taken`, `team_size`,
     `lead_not_member`, `member_not_field`, `already_ended`, and `not_found` in words for each act;
     `forbidden` only for Restock and Receive, whose route handler says a 403 in words as
     `flagAnswer` does (card 3), since an action never sees one. Test each code’s words in
     `refusals.test.ts`.

3. **I6-restock** (R): `apps/portal/src/app/(app)/inventory/[locationId]/RestockForm.tsx` (new)
   and `apps/portal/src/app/(app)/inventory/[locationId]/RestockForm.test.ts` (new),
   `apps/portal/src/app/(app)/inventory/[locationId]/restock/route.ts` (new) and
   `apps/portal/src/app/(app)/inventory/[locationId]/restock/route.test.ts` (new),
   `apps/portal/src/app/(app)/inventory/inventory.module.css` (new), `lib/inventory.ts` (the act and
   its answer), `lib/refusals.ts` (`bag_archived`, `item_unknown`, `id_taken`).
   - The route handler takes `POST` at the location’s address plus `/restock`, built as the flags
     route is: `sameOrigin` (`apps/portal/src/lib/same-origin.ts`) or 403 "Reload the page and try
     again."; `team-stock` sends `receiveStock`, a UUID sends `restockBag` with that ID as `bagId`,
     anything else is 404; the body, `{id, source, lines: [{itemId, quantity}]}` (a receipt has no
     `source`), is checked before it is sent (a UUID ID, 1 to 200 lines, each item once, each
     quantity a whole number from 1 to 9999), else 422 "Something about this request was wrong.
     Reload the page."; it answers `{ok: true}`, `{ok: false, error, field?}` or
     `{ok: false, redirect}`, never cached (`Cache-Control: no-store`), with the API’s status, as
     the flags route answers with `flagAnswer`: a session ended is a redirect, a 403 is said in
     words. Its act and its answer live in `lib/inventory.ts`, as `changeFlag` and `flagAnswer` live
     in `lib/flags.ts`, and `route.test.ts` holds each of those cases, with the flags route’s
     `route.test.ts` as its model.
   - `RestockForm.tsx`, a client component, is both Restock (a bag) and Receive (team stock). The
     page gives it the form’s ID, made once with `randomUUID()`, which it keeps for its life
     (`useState`); its lines, and the items it can add.
   - Its lines: the location’s items A–Z, each a typed quantity in its unit, labelled with the
     item’s name and unit. A line left empty is not sent; a form with no quantity says "Type a
     quantity for at least one item." before anything is sent. "Add an item" adds a line for an
     active item the location doesn’t list (8: "an item the bag does not carry can be added"), from
     the team’s presets, after the others, and moves the focus to its quantity. An archived item
     takes no quantity: the API refuses it (`item_unknown`).
   - Opened from Restock alerts (`?form=restock&from=alerts`, or `?form=receive&from=alerts`), each
     line with an open alert is pre-filled with its shortfall, its minimum (0 where it has none)
     less its balance, at least 1, and those lines come first, A–Z among themselves (PRD main 957).
     Restock alerts’ links carry only those words: the page works out the shortfall from the stock
     it reads. The rows never move while quantities change, and the list keeps its scroll position
     (PRD main 957): nothing re-sorts after the form opens.
   - Restock’s source is a pair of radio buttons, "From team stock" (chosen) and "From outside"
     (TM-38: donations handed over in the field). A receipt has none.
   - **Save restock** (or **Save receipt**) stays in view while the lines scroll, in a bar pinned to
     the bottom of the window (PRD main 950), its CSS in `inventory.module.css`. A bar pinned over
     the page must not hide the field that has the focus (WCAG 2.4.11): give the page a bottom
     scroll padding of the bar’s height, and test it with the last line focused at 320 px and at
     200% zoom.
   - It posts as `FlagsPanel.tsx`’s `post` does: `fetch` with `redirect: 'manual'` and
     `cache: 'no-store'`, a busy state that ignores a second press, and an answer that is not the
     route’s own JSON read as a dropped connection, which says: "The connection dropped, so we can’t
     tell whether the restock was saved. Press Save restock again: if it was, it isn’t saved twice."
     (a receipt: "receipt" and **Save receipt**). Sent again, the same ID gets the first answer,
     since the API keeps the act by its ID. Changed after a dropped answer and sent again with the
     same ID, it is refused `id_taken`: say that the first was saved and this wasn’t, as the flag
     section’s `id_taken` does: "This form already saved a restock, so this one wasn’t saved. Open
     the page again to see the stock as it is now." (a receipt: "a receipt"). Done, it loads the
     page afresh at `?saved=restock` or `?saved=receipt` (`window.location.assign`), so the stock is
     read again.
   - The form element carries `method="post"`: with scripts off, a form with no method sends its
     fields in the address. It does not save without scripts, as no fetch-posted form of the portal
     does (card 8, I0-words’ open question 2).
   - Its tests. What the form decides in the browser is exported from `RestockForm.tsx` and tested
     in `RestockForm.test.ts`, as `FlagsPanel.tsx` exports `flagAnswerOf` and `checkFlagForm` for
     `FlagsPanel.test.ts`: its reading of the route’s answer (any other JSON, or none, is a dropped
     connection) and its check before sending. The lines’ order and their pre-filled quantities
     are the page’s, worked out on the server from the stock it reads by a function in
     `lib/inventory.ts` that `inventory.test.ts` tests, so the form only keeps the order it is
     given.

4. **I6-count** (R): `apps/portal/src/app/(app)/inventory/[locationId]/CountForm.tsx` (new),
   `actions/inventory.ts` (`countAction`, `notCarriedAction`), `lib/refusals.ts` (`reason_invalid`,
   `already_set_up`, `not_set_up`, `count_out_of_range`).
   - The count is a set-up while the location isn’t set up and a correction once it is: the page
     decides it from the location’s `setUp` and says which in the form’s heading, "Set up this bag",
     "Set up team stock" or "Correct this count" (8: "by the page it opens from"). The form is an
     `ActionForm` (`id` "count"), with the act’s ID in its hidden field; `countAction` sends
     `recordCount` with `locationId` null for team stock.
   - Its lines, each a typed count in the item’s unit: a bag’s set-up lists the items of the bag’s
     minimums (its preset’s `minimums`, from the team’s presets) and any item it holds; team stock’s
     set-up lists every active item; a correction lists what the location lists now. "Add an item"
     adds any item of the team’s, archived ones included (a count takes any item preset; a restock
     only an active one). An empty line is not sent; 0 is a count of none. A line’s typed count
     comes back with a refused form, as `ActionForm`’s `values` do for its fields.
   - A correction asks "Why are you correcting this count?" in `ReasonBox` (8), which says "Don’t
     put patient names here."; a set-up asks none (the API refuses a set-up with a reason). The
     reason is kept with the movement and never written to the audit log (PL-31). `reason_invalid`
     is said at the reason box, in the words of `REASON_PROBLEM` in `refusals.ts`.
   - Refused `already_set_up`: "Someone set up this bag while you were counting. Open it again to
     see its count." (8), and for team stock "Someone set up team stock while you were counting.
     Open it again to see its count."
   - Not carried, on one line (`?form=not-carried&item=<itemId>`; 8): an `ActionForm` (`id`
     "not-carried") naming the item, with `ReasonBox` labelled "Why isn’t it carried any more?", and
     **Mark not carried**. `notCarriedAction` sends `markNotCarried`. Offer it on every line the
     stock lists, a carried line at 0 among them: `stockAt` in
     `services/api/src/inventory/reads.ts` lists only lines with a balance row (carried, or not at
     0), and the API answers 404 only for an item the location never held. On a line already not
     carried (an order of an item the bag doesn’t list), it takes what is held or owed to 0, and the
     line leaves the list. A balance beyond 9,999 either way is refused `count_out_of_range`.
   - Sent again under a new ID, a set-up is refused `already_set_up`, a correction writes rows of 0,
     and Not carried a row of 0: none moves stock twice.

5. **I6-log** (R): `apps/portal/src/app/(app)/inventory/log/page.tsx` (new).
   - The Supply log (`inventory.view`; title "Supply log") draws `listMovements` in one
     `<StackedTable>`, in the API’s order (newest first): the time (`formatDateTime(at)`), the
     location, the item and its unit, the quantity, signed, with what a count counted ("+2, counted
     5"), the reason in words, the user, the note (a correction’s or a Not carried’s reason), and
     the visit (PRD main 475; 8).
   - A visit’s link only where the line gives `encounterId` (the API gives it only to a reader who
     may read the order), to `/encounters/<id>` with `prefetch={false}`: a visit page logs a read,
     and a prefetch would log one nobody made (`apps/portal/src/lib/patient-links.test.ts` already
     fails a link to a visit without it). A line `hidden` is true for shows only its day, location,
     item, quantity and reason, where the API put it, after that day’s other lines (8). Its `id` is
     null, so key the table’s rows by their place in the answer, not by `id`.
   - Its filters are a `GET` form: location (team stock once it has an ID, and the bags), item (the
     team’s items, archived ones included), reason, From and To (`type="date"`). Each is an ID, a
     listed word or a day, so the address may hold them. From and To are whole UTC days, as the API
     counts them; say so beside them in plain words. "Older lines" links to the same filters with
     `to` set to the answer’s `nextTo`, with `prefetch={false}` (card 1); with no `nextTo`, there is
     no link.
   - Days: a `day` the API sends is a UTC date. Draw it with `timeZone: 'UTC'`:
     `new Date('2026-12-11')` drawn in the team’s zone reads Dec 10.

6. **I6-outings** (R): `apps/portal/src/app/(app)/inventory/outings/page.tsx` (new),
   `actions/inventory.ts` (`outingAction`, `endOutingAction`), `lib/refusals.ts` (`bag_taken`,
   `bag_archived`, `team_size`, `lead_not_member`, `member_not_field`, `already_ended`, and
   `id_taken` for an outing).
   - The page calls an outing a run, as the API’s refusals do ("Someone ended this run already.")
     and Restock alerts does ("once your run is over").
   - Bags out today (`routes.view`; title "Bags out today") shows the runs of one day,
     `?date=YYYY-MM-DD`, with a `GET` form to choose another (`type="date"`). Its default is the
     team’s date, `teamToday()` in `apps/portal/src/lib/dob.ts`, as the phone’s Bags today lists the
     outings of the phone’s local date (8.1, 6.4); the API takes `serviceDate` as the outing’s own
     day. One `<StackedTable>`: the run’s name (or "Run on {date}"), its lead, its members A–Z, its
     bags, and its end: ended, when and by whom; or under way, with **End**. None that day: "No runs
     on {date}."
   - **End** (`endOutingAction`, an `ActionForm` per run with the act’s ID; its `id` is `end-` and
     the run’s ID, since `ActionForm`’s `id` prefixes its fields’ ids and must be unique on the
     page): offered with `routes.manage`, and with `routes.view` to the run’s own lead, the run
     whose `lead.userId` is `me.user.id` from `currentUser()` (7). Its button’s name says which run
     it ends. Sent again by its sender, the API answers it as ended; refused `already_ended`:
     "Someone ended this run already. Open the page again to see it." Done: `?date=` its day and
     `?saved=ended`, "Run ended."
   - **New run** (`routes.manage`; `outingAction`, an `ActionForm` with the act’s ID): the day
     (`type="date"`, the page’s day by default), a name (optional, up to 80 characters), one to
     three people who go out (checkboxes), its lead among them (a select), and its bags (checkboxes,
     the active bags A–Z, none allowed). The people are the active members (`listMembers`) whose
     role’s permissions include `routes.view` (`listRoles`), since the API refuses anyone else
     (`member_not_field`). The form sends the bags in its own order, A–Z. Done: `?date=` the run’s
     day and `?saved=run`, "Run saved."
   - The refusals name what the person chose: `bag_taken` and `bag_archived` carry `details.bagIds`,
     and `member_not_field` `details.userIds`; the page knows their names, so say them ("A bag you
     chose is already out that day: {names}. Choose another bag or day."). `team_size` and
     `lead_not_member` are said at their fields.
   - Sent again under a new ID, a run with a bag is refused `bag_taken`; one with no bag is made
     twice. The day’s runs are listed above the form, so the person sees the first one when the page
     comes back: say so in your report as a limit that stays.

7. **I6-alerts** (R): `apps/portal/src/app/(app)/inventory/alerts/page.tsx` (new),
   `apps/portal/src/app/(app)/home/page.tsx`.
   - Restock alerts (`inventory.view`; title "Restock alerts") draws `listStockAlerts` with
     `surface=portal` in one `<StackedTable>`, in the API’s order: the location, the item, the kind
     in words, the balance (`balance`, with "short" below 0), since when (or its day, hidden), and
     who was out with the bag (`outing`: its name, lead and members; none: "No run"). Each row links
     to its location’s page and, with `inventory.manage`, to `?form=restock&from=alerts` (a bag) or
     `?form=receive&from=alerts` (team stock).
   - On a run (`onRun`), the API answers no alerts, and the page says "Stock alerts show here once
     your run is over." (8; BM-87), whether or not one waits: the sentence tells nothing either way.
     With none and no run: "No supply items need a restock."
   - Home (`apps/portal/src/app/(app)/home/page.tsx`): a card for `inventory.view`, "Restock
     alerts", linking to the page, beside the others in `px-cards`. Its number is the length of the
     portal’s list, the count the page shows; never `counts.stockAlerts`, which is the phone’s list.
     Its words are the push’s (9): "1 supply item needs a restock." and "{n} supply items need a
     restock."; at none, "No supply items need a restock.", since Home’s cards say what isn’t
     waiting in a sentence (`waitingText` in `apps/portal/src/lib/worklists.ts`), where the phone’s
     tile says "None waiting" (8.7); on a run, the page’s sentence. Below them, from the locations’
     `recountDue` (5.2: "Recount due" on the Inventory page, the location’s page and the portal’s
     Home count): "1 recount is due." or "{n} recounts are due.", only above 0.
   - Home reads `/v1/me/counts` for every reader; it makes these two reads, the alerts and the
     locations, only for a holder of `inventory.view`, since a refused read would send Home to
     `/home?denied=1`, itself.

8. **I6-e2e-inventory** (R): `apps/portal/e2e/inventory.spec.ts` (new),
   `apps/portal/e2e/a11y.spec.ts`.
   - **The Done when’s portal steps** come first in `inventory.spec.ts`: one case in steps
     (`test.step`), `test.slow()`, read from `inventory-done-when.json` (its people, bag, item and
     outing by the names it gives). Step 1 expects team stock not set up, which holds on the fresh
     database each shard starts from: no case before it, in this spec or any other, sets team stock
     up. Say so in a comment above the case.
     1. As the Program Admin: the bag added on the Bag minimums page, its name and reason from the
        vectors; set up through its page with 1 of the item; 10 received into team stock through
        team stock’s page. The Inventory page shows the bag "Set up" and team stock "Not set up
        yet"; the bag’s page shows the item at 1, carried.
     2. As Logistics: the run made on Bags out today, its day typed as the story’s "today", the
        server’s UTC date (the vectors’ note), not the page’s default, which on a Detroit evening is
        the day before; the vectors’ members and lead, and the bag. The page lists it on that day.
     3. Steps 3 to 5 as the field user’s phone does them: `phoneOf` the field user’s email sends a
        new patient, a visit for them, and an order of 3 of the item from the bag on the run, each
        with `minutesAgo: 0`, after step 1’s count. The order’s value is `OrderCreate` in
        `services/api/src/sync/entities/values.ts`, which requires every field: `encounterId` the
        visit’s; `itemId` and `itemVersion` from `GET /v1/presets`; `locationId` the bag’s ID and
        `outingId` the run’s (read through `apiCall`); `quantity: 3`, `source: 'manual'`, and the
        rest null, as the vectors’ `order` gives them (it leaves out the visit and the version,
        which a test fills). An order dated before the set-up count would be counted into it
        (`count_absorbed`, 5.2), and the bag would stay at 1. Each change is accepted.
     4. Step 6: the Program Admin’s Restock alerts lists the bag’s alert, "Below zero" at "−2
        short", with the run’s name; Logistics’ says "Stock alerts show here once your run is over."
        with no row, Logistics’ Home card says the same, and the bag’s page shows Logistics no open
        alert. Find the story’s row by its bag’s name, not by counting rows: another case of the
        shard may have opened alerts.
     5. Step 8 on the page, as the lead: **End**, which their `routes.view` allows on their own run.
     6. Step 9 as Logistics: Restock from the alert’s link, its line pre-filled with 2 (the
        shortfall) and on top, changed to 5, from team stock. The Program Admin’s Restock alerts no
        longer lists the bag; its page shows the item at 3.

     If the case fails before step 8, end the run in a `finally` through the API, so the shard’s
     later cases don’t find three people on a run.
   - **Names, and no `@responsive`.** Tag no case `@responsive`, as `phones.spec.ts` tags none: the
     narrow project (`apps/portal/playwright.config.ts`) runs a tagged case a second time on the
     same database, where the Done when’s bag name is taken (409 `name_taken`: a preset’s name is
     its kind’s once, `services/api/src/presets/store.ts`) and team stock is set up already. A case
     checks 320 px by setting the size itself, as the checks below do. Every other bag and item a
     case makes takes a name new to the run, with `newSurname()` from
     `apps/portal/e2e/phone-records.ts` in it, since the shard’s other specs make presets too; a
     long word keeps its length, as `draftNote` in `encounters.spec.ts` names its patient
     (`${LONG.oneWord}${newSurname().toLowerCase()}`). `customRole` reuses a role it finds by name,
     so give yours a name no other spec uses.
   - **Each page** at its states and words, each case making its own bags through the API
     (`apiCall`; `POST /v1/admin/presets/bag`, then the counts and receipts I2’s routes take) where
     the page under test isn’t the one that makes them: Inventory with a bag owned and one archived;
     team stock set up through its page, in a case after the Done when’s; a location with a line not
     carried below 0 (10.2 "An item the bag does not list": an order of 2 of an item the bag doesn’t
     list, sent by the phone, shows "Not carried" at "−2 short"); the Supply log with its filters
     and "Older lines"; a hidden line: the clinician’s phone orders a naloxone kit from a bag of the
     case’s own, and Billing/Data (`billing@example.com`) sees that dispense by its day, location,
     item, quantity and reason only, with no user, time or visit, where the Program Admin sees all
     of it (10.2 "Permissions, and who reads an order"; `orderLinesRead` in
     `services/api/src/inventory/alerts.ts`); Bags out today with and without runs; Restock alerts
     empty. Each title is the screen’s name, each address holds only IDs, listed words and dates,
     and `expectNothingStored` passes after each form.
   - **Who sees what**: the Community health worker (`chw@example.com`, `routes.view` without
     `inventory.view`) has "Bags out today" and no "Inventory" in the navigation, and `/inventory`
     sends them to `/home?denied=1` with no new `access.denied` event for them (count them before
     and after, as `auditOf` in `apps/portal/e2e/presets.spec.ts` reads them: write your own in the
     spec); Logistics sees Restock and Set up but not Correct the count or Not carried (PL-31); a
     member who isn’t the lead and lacks `routes.manage` sees no End; Change owner as card 2 offers
     it, with `customRole` and `setRole` from `helpers.ts` for a role holding `inventory.view` and
     `team.manage_presets` and neither `team.manage_users` nor `routes.manage`, and the changed
     role put back in a `finally`.
   - **The forms**: each refusal said at its field or in the summary, which takes the focus, then
     `expectAccessible(…, { inPlace: true })`; Restock pressed twice, and pressed again after its
     answer was dropped, moves stock once; changed after a dropped answer, it says nothing more was
     saved; the pinned Save keeps the last focused line in view at 320 px. Drop an answer as the
     flags case does: `page.route` sends the first post on with `await r.fetch()`, then calls
     `r.abort('connectionreset')`, so the API saves it and only its answer is lost. A post aborted
     before it is sent saves nothing, and the `id_taken` case after a change could not happen.
   - **Long words**: the pages with the longest words a team could type in each column, both of
     `LONG`’s sets (`helpers.ts`): set (a), an item named `LONG.medicine` and this run’s surname,
     and a correction’s note of `LONG.clinical`; set (b), a bag named `LONG.oneWord` run into this
     run’s surname, and a note of `LONG.pasted`;
     `withStaffNamed` for the owner, lead and members. Then `expectTableWords` and
     `expectReflowWithSpacing(page, label, { axe: true })`, after `tablesDecided` whenever you
     change the size yourself. `longPhones` in `phones.spec.ts` is the model.
   - `a11y.spec.ts`: add `/inventory`, `/inventory/team-stock`, `/inventory/log`,
     `/inventory/outings` and `/inventory/alerts` to "pages behind sign-in redirect to the sign-in
     page", and a sweep beside `PHASE_4_SCREENS`’s: the Program Admin’s Inventory, the seeded bag’s
     page (its link on Inventory, "Demo: Outreach backpack"), team stock’s page, the Supply log,
     Bags out today and Restock alerts, each `expectAccessible`, `expectReflow` and
     `expectNothingStored`, with no CSP violation (`watchCsp`). The seeded data is enough for it.
     Assert no number: `a11y.spec.ts` shares its shard with other specs, whose cases may have
     moved team stock or opened alerts before it runs.
   - I0-words’ open questions your pages meet (its report): question 1, a select in a form at 320 px
     (New run’s, the log’s filters, Change owner’s): see whether each widens the page with a long
     display name, and report what you find, since the likely fix is in
     `apps/portal/src/app/globals.css`, which is not yours; question 2, forms with scripts off: your
     server actions’ forms answer as every other one does, and your fetch-posted form saves nothing
     without scripts; question 3, `.px-facts dd` keeping a long word whole: a location’s facts (the
     owner’s name) meet it. The landing notes’ explicit table roles for a stacked table are the
     coordinator’s (`StackedTable.tsx`): report whether Chromium’s accessibility tree reads your
     stacked tables as tables, and nothing more.
   - The spec stands alone (standing rules, "Each end-to-end spec stands alone"): it makes every
     bag, count, run and order it reads. After adding it, check that the shards’ counts sum to the
     whole (`pnpm --filter @sineobex/portal exec playwright test --list`, and the same with
     `--shard=i/4` for each i).

### What earlier units left for your cards

Re-read each at your base; the names below are as they stand at `0d8f4e5`.

- I2’s routes (operation IDs), in `services/api/src/routes/inventory.ts`, each with its key (7):
  - `listInventoryLocations` (`inventory.view`): `{locations}`, team stock first, then every bag
    preset A–Z, archived ones included; each
    `{id, kind, bagId, name, state, owner, setUp, recountDue, itemCount, openAlerts}`.
  - `setBagOwner` (`PATCH /v1/inventory/locations/{id}`, `team.manage_presets`):
    `{id, ownerUserId}`; 404, 409 `team_stock_fixed`, 422 `owner_not_member`. The owner it has
    already writes nothing.
  - `getLocationStock` (`inventory.view`): `{location, items}`, each line
    `{itemId, name, unit, state, balance, carried, minimum, alerts}`, an alert
    `{id, kind, since, day, hidden}`. A bag nothing moved at answers no items. Its `id` takes a
    bag’s preset ID before the bag has a location row.
  - `listMovements` (`inventory.view`): query `locationId`, `itemId`, `reason`, `from`, `to` (UTC
    days); `{lines, nextTo}`, whole days newest first, at least one day a page and no more once
    about 100 lines are in it (`LOG_PAGE_LINES`); a line
    `{id, day, at, reason, quantity, counted, note, location, item, user, encounterId, orderId, hidden}`.
    It writes `inventory.log_viewed` when a page shows a visit: the API’s write, not yours.
  - `restockBag` (`inventory.manage`): `{id, bagId, source: 'team_stock' | 'outside', lines}`; 404,
    409 `bag_archived`, 409 `id_taken`, 422 `item_unknown` (an item not active). `receiveStock`
    (`inventory.manage`): `{id, lines}`. Both answer `{balances}`, and the same act sent again
    answers the balances it moved.
  - `recordCount` (`inventory.manage`, and `team.manage_users` for a correction):
    `{id, locationId (null for team stock), kind: 'setup' | 'correction', reason?, lines: [{itemId, counted 0..99999}]}`;
    409 `already_set_up`, 409 `not_set_up`, 422 `reason_invalid`, `item_unknown`,
    `count_out_of_range`.
  - `markNotCarried` (`POST /v1/inventory/locations/{id}/items/{itemId}/not-carried`, the same keys
    as a correction): `{id, reason}`; 404 for an item the location never held.
  - `listOutings` (`routes.view`, `?date=`): `{outings}`, each
    `{id, serviceDate, name, lead, members, bags, endedAt, endedBy}`. `createOuting`
    (`routes.manage`, 201): `{id, serviceDate, leadUserId, memberIds, name?, bagIds}`; the refusals
    of card 6 and 409 `id_taken`. `endOuting` (`routes.manage`, or `routes.view` for its own lead):
    `{id}`; 409 `already_ended`.
  - `listStockAlerts` (`surface=portal` needs `inventory.view`): `{onRun, alerts}`, newest first, an
    alert `{id, kind, since, day, hidden, location, item, balance, outing}`. A line below its
    minimum and below 0 has both kinds open. Reading it writes no event.
- Phase 5’s: `GET /v1/presets` (`pullPresets`), each preset
  `{id, kind, state, version, originKey, body}`; `GET /v1/team/members` and `GET /v1/team/roles`,
  open to `team.manage_users` or `routes.manage`; the Bag minimums page’s "Add a bag" form
  (`addBagAction`, `apps/portal/src/app/actions/presets-bags.ts`).
- The standard roles (`db/migrations/0002_identity_access.sql`): Logistics holds `inventory.view`,
  `inventory.manage`, `routes.view` and `routes.manage`, and not `team.manage_users` or
  `team.manage_presets`; Healthcare Staff `inventory.view` and `routes.view`; Billing/Data
  `inventory.view` and not `routes.view`; the Program Admin every key. The demo team’s Community
  health worker (`db/seed/seed.ts`) holds `routes.view` and no inventory key.
- I0-words: `StackedTable` (`firstGuess` 640, 800, 1024 or 1280; 640 by default) takes your caption,
  head and rows as children; each body row starts with a `<th scope="row">`, every other cell
  carries `data-label`. `WHOLE_VALUE` (a short value: a time, a button) and `BREAKS_ANYWHERE` (a
  line outside a table that may hold one long typed word) are in
  `apps/portal/src/components/SideBySide.tsx`.

### Rules for this unit

- **A table is a `<StackedTable>`, on I0-words’ rule.** No width, no `min-width`, no scroll box.
  Choose each table’s `firstGuess` by measuring it with the data a team usually has, and say in a
  comment what you measured. `WHOLE_VALUE` only on a value short by nature.
- **The API decides; the page asks first.** No permission is checked by the page alone, and none is
  added (the PRD allows no new key). A page checks `can()` before a read it may not make, and offers
  an act only to a role the API lets do it. Nothing of what a reader isn’t shown is worked out by
  the page: a hidden line, an alert held on a run and a visit’s link are the API’s answer.
- **No patient detail in an address, a title, storage or a log line.** Addresses hold IDs, listed
  words and dates; titles name the screen; a link to a visit carries `prefetch={false}`. A reason is
  typed in a `ReasonBox`, which warns against names.
- **Every act is sent once.** Each form’s ID is made once by the page. Restock and Receive go
  through the route handler and keep their ID for the form’s life; every other act is a server
  action, safe to send again under a new ID but for the run without bags (card 6).
- **Words are plain and curly-quoted** (’), each from section 8 or this brief’s defaults (BM-93).
- **Every rule gets a test, and the rule’s test bites.** Take the rule out, see its test fail on an
  assertion, put it back, and record it. The portal’s unit tests run in `apps/portal`: a vitest
  bite’s test is
  `{"runner": "vitest", "cwd": "apps/portal", "file": "src/lib/inventory.test.ts", "name": "<the case’s title>"}`.
  For the end-to-end cases, find out first what your base has:
  `grep -q playwright tools/bites-rules.mjs` from {{WT}}.
  - If it finds the runner (the coordinator’s kit task landed): one bites file,
    `{{WORK}}/{{UNIT}}/bites.json`, holds both kinds, each end-to-end test in the form that runner’s
    comment in `tools/bites-rules.mjs` gives, and `node tools/bites.mjs` runs them all.
  - If not: the vitest bites go in `{{WORK}}/{{UNIT}}/bites.json` as the standing part says, and the
    end-to-end bites in `{{WORK}}/{{UNIT}}/bites-e2e.json`, each test
    `{"runner": "playwright", "file": "e2e/<spec>.ts", "name": "<the case’s title>"}`, run by
    I0-words’ fix round’s script:
    `CI_LOCK={{LOCK}} ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix-bites.mjs {{WORK}}/{{UNIT}}/bites-e2e.json <your last commit>`,
    from {{WT}}. The script takes the lock itself, for each bite: never run it under `flock`, which
    would wait on itself. Exit 0 means every bite bit, 1 that one didn’t, 2 that none ran. Each
    commit carries a copy of that file too, after the standing part’s two:

    ```sh
    if [ -f {{WORK}}/{{UNIT}}/bites-e2e.json ]; then
      cp {{WORK}}/{{UNIT}}/bites-e2e.json {{WT}}/{{PLAN_DIR}}/bites/{{UNIT}}-e2e.json
      (cd {{WT}} && pnpm -s exec prettier --write {{PLAN_DIR}}/bites/{{UNIT}}-e2e.json) && git -C {{WT}} add {{PLAN_DIR}}/bites/{{UNIT}}-e2e.json
    fi
    ```

### Files

**Yours:**
- `apps/portal/src/app/(app)/inventory/page.tsx` (new),
  `apps/portal/src/app/(app)/inventory/inventory.module.css` (new)
- `apps/portal/src/app/(app)/inventory/[locationId]/page.tsx` (new), with `StockList.tsx`,
  `RestockForm.tsx`, `RestockForm.test.ts` and `CountForm.tsx` beside it (new), and
  `apps/portal/src/app/(app)/inventory/[locationId]/restock/route.ts` (new) with its
  `route.test.ts` (new)
- `apps/portal/src/app/(app)/inventory/log/page.tsx` (new),
  `apps/portal/src/app/(app)/inventory/outings/page.tsx` (new),
  `apps/portal/src/app/(app)/inventory/alerts/page.tsx` (new), and a component beside a page where
  its form needs one (new)
- `apps/portal/src/app/actions/inventory.ts` (new),
  `apps/portal/src/app/actions/inventory.test.ts` (new)
- `apps/portal/src/lib/inventory.ts` (new), `apps/portal/src/lib/inventory.test.ts` (new)
- In earlier files, the edits your cards name: `apps/portal/src/app/(app)/layout.tsx` (the
  navigation), `apps/portal/src/app/(app)/home/page.tsx` (the card),
  `apps/portal/src/lib/refusals.ts` and `apps/portal/src/lib/refusals.test.ts` (the inventory
  section), `apps/portal/e2e/a11y.spec.ts` (your addresses and sweep)
- `apps/portal/e2e/inventory.spec.ts` (new)
- `docs/decisions-for-review.md`: BM-93’s Where cell only

**Not yours:**
- `services/**`, `db/**`, `packages/**`, `apps/mobile/**`: I3’s beside you, and the earlier units’.
  A fault you find in the API goes in your report with a probe; a page never works around it.
- The shared helpers, which the coordinator owns: `apps/portal/e2e/helpers.ts` and
  `apps/portal/e2e/phone-records.ts` (write what your spec needs in the spec),
  `apps/portal/src/components/StackedTable.tsx`, `SideBySide.tsx` and `SideBySide.module.css`,
  `apps/portal/src/app/globals.css`, `apps/portal/src/lib/api.ts`, `apps/portal/src/proxy.ts`,
  `apps/portal/playwright.config.ts`.
- Phase 5’s components and pages: `apps/portal/src/components/ActionForm.tsx`,
  `apps/portal/src/components/presets/**`, `apps/portal/src/app/(app)/team/**` (the Bag minimums
  page and its recount setting are I6b’s), `apps/portal/src/app/(app)/patients/**`.
- `.github/**`, `tools/**`, and every other document.

### Whole suites at the end, under the lock

- `pnpm -s --filter @sineobex/portal test`
- The portal’s end-to-end tests, one spec at a time as you go and all four shards at the end, each
  on a fresh database, as `tools/ci-local.sh` runs them:
  `flock {{LOCK}} sh -c 'ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/e2e-db.sh && PORTAL_ENV=test pnpm -s --filter @sineobex/portal build && cd apps/portal && CI=1 PW_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm -s test:a11y e2e/inventory.spec.ts'`,
  then the same with `--shard=<i>/4` in place of the spec, for each shard, a fresh database each.
  Rebuild after every change: the tests run the built portal.
- `pnpm -s typecheck` covers the contract I3 may regenerate beside you: report a break on its side;
  don’t change the contract.

### Report

Beyond the standing report:
- `lib/inventory.ts`’s exports and the inventory section of `refusals.ts`, which I6b builds on, and
  the addresses and `?saved=` words each page takes;
- the departures above, with what you found building them: Restock and Receive by route handler; the
  Home card’s list;
- the design lines your cards make stale: 13.4’s I6-restock row ("`actions/inventory.ts` (restock,
  receive)"), 8’s `STACKED_TABLE` and `tableWordsSplit` widths, and 8’s Inventory row (no balances
  in the list’s answer);
- the limits that stay: a run with no bags made twice after a dropped answer; Change owner hidden
  from a role with `team.manage_presets` alone; "Recount due" untested end to end; Home and Restock
  alerts counting alerts, so a line below its minimum and below 0 counts twice, as the phone’s tile
  and the push do;
- what you found of I0-words’ open questions 1 to 3 on your pages, whether Chromium reads your
  stacked tables as tables, and whether the Supply log’s largest page lags while the window is
  resized (the landing notes’ last item);
- the bites, at least: the navigation’s two entries by their keys; a page’s own check of its key
  before any read (no new `access.denied`); each act offered only to the keys the API asks; the
  restock’s ID kept for the form’s life (the dropped connection) and `id_taken`’s words after a
  change; its rows’ order kept and the pre-filled rows on top; the pinned bar’s scroll padding;
  Home’s count from the portal’s list, and its reads only with `inventory.view`; the run’s sentence;
  a hidden log line’s day only; a UTC day drawn as UTC; each refusal’s words; the route handler’s
  origin check and its answer.
