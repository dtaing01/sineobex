# I6b’s brief, drafted ahead

The unit’s own part of I6b’s brief (the portal’s pages, second part), drafted on Dec 11 for wave 7
against the planning base `0d8f4e5`. That base holds the PR branch’s head as pushed (`de23687`),
with wave 5 built and fixed but not landed: I2 with its fix round (`p6/i2` at `03e0639`) and
I0-words with its fix round (`p6/i0-words-fix` at `75e67e0`). I6b’s own base also holds wave 6: I3
(push) and I6a (the portal’s inventory pages, whose brief is `units/i6a.md` beside this one). This
brief names what I6a makes by the names I6a’s brief gives it. The brief is the standing part of
`docs/plan/templates/unit-brief.md`, filled, followed by everything below the line `<!-- unit -->`,
which `tools/fill-brief.mjs` sends. Before the unit starts, the coordinator re-reads it against what
has landed since (`git log --oneline 0d8f4e5..<base> -- <the design> <each file it names>`), I6a’s
report above all, for the names in `apps/portal/src/lib/inventory.ts`, and fills its placeholders
(`docs/plan/agent-units.md`, "A brief"). One thing in it depends on the base and is written for both
cases: whether `tools/bites.mjs` runs Playwright cases yet (the coordinator’s kit task).

**Where it departs from the design, and why.** None of these needs a person.
- Orders to review gets an entry in the navigation, "Orders to review", shown with
  `team.view_audit`. Section 8 gives the page and no way to reach it. Home shows no count of it:
  every read of the list writes `order.review_viewed` naming each patient on the page (7), so a
  count on Home would log a read nobody made. For the same reason the entry’s link is never
  prefetched, as the chart’s links are not, and nor, from this unit on, are the eight entries at
  the base whose pages log their read (card 1).
- The banners are drawn by the portal’s server from the alerts and lab orders the chart answer
  carries, with a copy of `chartBanners` in the portal held to the API’s vectors. 8’s "computed by
  the server from the alerts and lab orders the chart answer carries" is read so: the chart answer
  carries no banners (7; I2’s report, I2-chart-alerts), and the portal depends on
  `@sineobex/contract` alone, so it can’t import `services/api/src/alerts/banners.ts`. The copy is
  held to `packages/contract/test-vectors/chart-banners.json` as `apps/portal/src/lib/dob.ts` is
  held to `dob.json`, and the vectors’ `answeredBy` names it, in a commit of its own (card 2).
- A visit’s orders get a section of their own, "Given in this visit", after "Recorded at this
  visit", where 13.4’s I6-visit-orders row says "among its records". An order’s line (the item, how
  many, from which bag, a result, a lot) is none of the sentences `madeAtText` makes, which names an
  order "A record" at the base, and the phone gives orders the same heading on its visit screen
  (8.5; I4’s brief takes them out of `_snapshotRow`).
- The cards touch files 13.4’s rows don’t name: `layout.tsx` and `NavLink.tsx` (the entries),
  `lib/nav-prefetch.test.ts` (new), `lib/encounters.ts` (orders out of the records’ list),
  `lib/orders.ts` and `lib/banners.ts` (new),
  `ItemsView.tsx`, which holds the add form, and its test, `lib/presets.ts` (the three fields’
  types), and `DaysField.tsx` (a hint, and a field that may be left empty).
- Sensitivity on the add form starts at "Not sensitive", chosen. `ChoiceGroup.tsx` chooses nothing
  beforehand "where a default would make the choice for the person". Here the lowest level is the
  one choice a person can still change later, by raising it, while a higher one chosen by mistake is
  kept for good (CO-19; `RISING_FIELDS` in `packages/presets/src/rules.ts`), so starting at it takes
  no choice away.
- Section 8’s "`STACKED_TABLE` on I0-words’ rule" and "`tableWordsSplit` at 640, 800 and 1024 px"
  are stale, as I6a’s brief says: the rule is `<StackedTable>`, checked by `expectTableWords`.

**What it reads outside the repository.** I6a’s report: a copy is in the repository once I6a lands
(`docs/plan/phase-6-orders-inventory-alerts/reports/i6a.md`), and the records folder holds it from
the day I6a stops (`{{WORK}}/reports/i6a.md`). I0-words’ landing notes,
`{{WORK}}/i0-words-fix/landing-notes.md`: their first item weighs explicit table roles for a stacked
table, which Orders to review is. The other reports it reads are in the repository, under
`docs/plan/phase-6-orders-inventory-alerts/reports/`.

---

<!-- unit -->

## Your unit: I6b, the portal’s pages, part two (section 13.4; design sections 5.4, 5.5, 7 to 10)

13.4 builds 8’s portal pages in two parts ("I6 The portal (8's pages), in two parts"); this is the
second, cards I6-review to I6-e2e-chart. You build Orders to review, the list of orders the server
flagged or that were given past an allergy stop; the strip of banners on a patient’s page; a visit’s
orders on its page; the two new parts of phase 5’s item form, "Allergy words" and "Sensitivity"; the
recount setting on phase 5’s Bag minimums page; and their end-to-end test. The API holds every rule:
who reads an order or an alert, which orders are listed, a void’s reason and who is shown it, which
fields an edit may change. The pages show what it answers, in plain words, and send what a person
chose.

Your base has I2 and I0-words with their fix rounds, and wave 6: I3 (push) and I6a (the portal’s
inventory pages). I2 made the reads you draw: the visit read’s orders among its `records`, the chart
answer’s `alerts` and `labOrders`, and `GET /v1/team/orders-to-review` (I2’s report,
I2-visit-orders, I2-chart-alerts and I2-review). I1a made the three preset fields (`allergenTerms`,
`sensitivity`, `recountDays` in `packages/presets/src/schemas.ts`), the update review’s words for
them (`FIELD_LABELS`, `SENSITIVITIES` and `LEFT_OUT` in
`apps/portal/src/components/presets/review.ts`), and `chartBanners` with its vectors. I6a made
`apps/portal/src/lib/inventory.ts` (new), with its call for the team’s presets, and the navigation’s
"Inventory" entry.

Beside you runs I4, the phone’s orders: `apps/mobile/**` and rows of `docs/decisions-for-review.md`.
You touch nothing outside `apps/portal/**` but two Where cells of that document (cards 1 and 2) and
one list of the banner vectors (card 2). I4 adds its own file to BM-93’s Where cell too: the
coordinator joins the two cells when it lands you both. After you, in wave 8, I5 builds the phone’s
banners and takes your words where they differ from its own ("Where I6b’s `…/Banners.tsx` words a
kind otherwise, take its words", its brief), and I7-server walks the Done when on the API; I7 (wave
9) reads your report.

**Level X cards that are yours:** none. All five are R: pages, their words and their tests, on reads
that hold the rules.

Read, in this order:
- The design: its top matter and Status; 5.4 (the allergy hard stop, and the server’s re-check that
  flags an order); 5.5 whole (the banners, and who reads a patient alert); 6.1 (`encounter_order`:
  its flags and its void); 7’s rows of the visit read, the chart answer and orders to review; 8’s
  portal table and the paragraph below it, and its row 8.5 (the phone’s Given in this visit); 9 (the
  events your reads make the API write: none is yours to write); 10.2’s rows "Permissions, and who
  reads an order", "Sensitive alerts", "One "New test result" for both sides", "No patient detail in
  a push, a URL, a title, storage or the audit log" and "Accessibility"; 11’s rows BM-93, BM-95,
  BM-108 and CO-19; 13.1 to 13.3; and 13.4’s I6 table.
- The recipe `docs/plan/patterns/portal-page.md`. Its line ranges are from an old commit, and its
  Chromium path is stale: run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, as `CLAUDE.md`
  does.
- I0-words’ fix round’s report, `docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix.md`:
  "How C2’s component decides, for a page’s author" and "Open questions for the coordinator". Once
  I0-words lands, the standing rules (`docs/plan/standing-rules.md`) hold its table rule; where they
  and the report differ, the standing rules hold. Read the standing rule "A stored preset body may
  lack a field added since it was stored" before card 4.
- I2’s report and its fix round’s, `docs/plan/phase-6-orders-inventory-alerts/reports/i2.md` and
  `docs/plan/phase-6-orders-inventory-alerts/reports/i2-fix.md`, and I6a’s,
  `docs/plan/phase-6-orders-inventory-alerts/reports/i6a.md` (`{{WORK}}/reports/i6a.md` until its
  copy lands). Where your base and a report differ, the code at your base holds, then the latest
  report.
- Models already on the branch:
  - a list the API logs on every read, paged by an ID in the address, with no `can()` before its own
    read: `apps/portal/src/app/(app)/team/problem-reversals/page.tsx` (`UUID.test(one('after'))`,
    "Opening this page is logged.", "Nothing more after the previous page.");
  - the patient page and what it reads: `apps/portal/src/app/(app)/patients/[patientId]/page.tsx`
    (`loadChart` from `apps/portal/src/app/(app)/patients/chart.ts`, `<PatientHeader>`, the "This
    chart" tabs, and the comment above them on why no link to a patient page is prefetched);
  - a visit’s records: `apps/portal/src/app/(app)/encounters/[encounterId]/page.tsx` and
    `madeAtRows` in `apps/portal/src/lib/encounters.ts` (a struck record with "Entered in error",
    "On another chart now"), with their cases in `apps/portal/src/lib/encounters.test.ts`, "the
    records made at a visit";
  - a portal file held to the API’s vectors: `apps/portal/src/lib/dob.ts` and
    `apps/portal/src/lib/dob.test.ts`; the API’s reader of the banner vectors,
    `services/api/test/chart-banners.test.ts` (`answeredBy`, `IMPLEMENTATION`); and `bannersOf` in
    `services/api/test/chart-alerts.test.ts`, which turns the chart answer’s records into
    `chartBanners`’ input;
  - a server component tested by its markup: `apps/portal/src/components/PatientHeader.test.ts`
    (`renderToStaticMarkup`); an icon from `lucide-react`:
    `apps/portal/src/components/DemoBanner.tsx`;
  - the item form and its actions: `ItemFields.tsx`, `ItemsView.tsx` (`AddItem`) and
    `[id]/ItemView.tsx` (`EditItem`) in `apps/portal/src/app/(app)/team/presets/items/`; `CONTEXT`,
    `typedFields`, `addItemAction` and `saveItemAction` in
    `apps/portal/src/app/actions/presets-items.ts`, with its test; the form’s parts in
    `apps/portal/src/components/presets/` (`TextList.tsx`, `ChoiceGroup.tsx`, `FixedFact.tsx`,
    `ReasonBox.tsx`);
  - the team’s settings: `Reminders` and `Template` in
    `apps/portal/src/app/(app)/team/presets/bag-minimums/BagMinimumsView.tsx`; `saveSettings` and
    `SETTINGS` in `apps/portal/src/app/actions/presets-bags.ts`; `wholeNumber` and `readTexts` in
    `apps/portal/src/lib/presets.ts`; and
    `apps/portal/src/app/(app)/team/presets/condition-supplies/DaysField.tsx`;
  - an end-to-end spec that sends a phone’s records and reads the audit log: `phoneOf`, `newPatient`
    and `PhoneChange` in `apps/portal/e2e/phone-records.ts`; an allergy sent as a change in
    `apps/portal/e2e/patient-flags.spec.ts` (`entity: 'patient_allergy'`); a set after a create with
    `baseVersion: 1` in `apps/portal/e2e/duplicates.spec.ts`; `audited` in
    `apps/portal/e2e/encounters.spec.ts`; `settingsBack` in `apps/portal/e2e/presets-pages.spec.ts`;
    and I6a’s `apps/portal/e2e/inventory.spec.ts` for an order from a bag a case made.

### The cards, in the order of their Needs

1. **I6-review** (R): `apps/portal/src/app/(app)/team/orders-review/page.tsx` (new),
   `apps/portal/src/lib/orders.ts` (new), `apps/portal/src/lib/orders.test.ts` (new),
   `apps/portal/src/lib/inventory.ts` (`ordersToReview`), `apps/portal/src/app/(app)/layout.tsx`,
   `apps/portal/src/components/NavLink.tsx`, `apps/portal/src/lib/nav-prefetch.test.ts` (new),
   `docs/decisions-for-review.md` (BM-93’s Where cell).
   - `ordersToReview(afterId?: string)` joins I6a’s calls in `lib/inventory.ts`, built as they are:
     `unwrap((await api()).GET('/v1/team/orders-to-review', …))`, typed `Schemas['OrdersToReview']`,
     with `afterId` in the query only when it is given.
   - `lib/orders.ts` holds the words of an order and the rows of this page and of card 3, and
     nothing that reads the API: it has no `server-only`, as `lib/encounters.ts` has none. Build
     each row here with a pure function, so its rules are tested here: the words, the struck name,
     and the link only for a reader who may open it.
   - Mark the words once, in `lib/orders.ts`: a `PLAN-OPEN (BM-93):` comment with the row’s
     question, saying it covers the words of Orders to review and of a visit’s orders, and the
     banners’ in `Banners.tsx` (card 2), the item form’s new parts in `ItemFields.tsx` and the
     recount setting’s in `BagMinimumsView.tsx` (card 4): section 8’s where it gives them, these
     defaults where it doesn’t. In the same commit add the file’s path, in backticks, to BM-93’s
     Where cell after the one I6a put there (`apps/portal/src/lib/inventory.ts`; Phase 6 design 11
     #19, 8), the form I2’s commits gave BM-97’s cell. `tools/decisions-check.mjs` fails a row whose
     markers sit in a file its Where doesn’t name. Make no other edit of that document but card 2’s.
   - The flags’ words, a default each (BM-93), said to a reviewer, in the order of `REVIEW_FLAGS` in
     `services/api/src/orders/rules.ts`: `allergy_unchecked` "Matched an allergy the phone didn’t
     check" (the phone didn’t hold that allergy, or the item’s allergy words have changed since,
     5.4); `needs_medical_credential` "Given without a credential that charts Medical";
     `needs_ordering_credential` "Given without a credential that orders medications"; then, for an
     order whose `overriddenAllergyIds` is not null, "Given past an allergy stop"; and for a flag
     the portal doesn’t know, one a later API adds, "Flagged for review". Test each in
     `orders.test.ts`, with an order that has two flags and an override.
   - The page (`team.view_audit`; title and heading "Orders to review"). Its lede: "Orders the
     server flagged when they reached it, and orders given past an allergy stop, newest first.
     Opening this page is logged." It reads the list before anything else, with no `can()` before
     it, as Problem reversals does: a reader without the key who types the address is refused by the
     API, which logs it, and `unwrap` sends them to `/home?denied=1`.
   - One `<StackedTable>`, captioned, in the API’s order. Each row’s header is the item’s name, from
     the team’s presets through I6a’s call in `lib/inventory.ts` (archived items are listed there
     too; an item it doesn’t name reads "An item"). A voided order’s name is struck through
     (`<del>`) with "Removed from the visit" after it, as the visit page strikes a record entered in
     error. Then: Given (`formatDateTime(orderedAt)`, `apps/portal/src/lib/labels.ts`); By
     (`author.displayName`); Why it’s listed (the flags’ words, each on a line of its own); and
     "Open the visit", to `/encounters/<encounterId>` with `prefetch={false}` and, in words only a
     screen reader reads, the item and the time. Offer the link only with `patients.view`
     (`can(team, 'patients.view')`, `apps/portal/src/lib/me.ts`), the key the visit read asks: the
     list shows an order to its author without it (`orderVisibleTo` in
     `services/api/src/orders/rules.ts`). The answer names no patient, and the page names none.
   - Paging: `?after=<uuid>`; anything else in the address reads as the first page. "Older orders"
     links to `?after=<nextAfterId>` when the answer gives one, and a page with `after` links
     "Newest orders" back to the first. Empty, the first page says "No order has been flagged or
     given past an allergy stop." and a later one "Nothing more after the previous page."
   - The navigation (`layout.tsx`): "Orders to review", to `/team/orders-review`, shown with
     `team.view_audit`, after "Problem reversals" and before I6a’s "Inventory". Give `NavLink` an
     optional `prefetch?: boolean`, passed to its `Link`, and the navigation’s entries the same
     field; this entry sets it false. `NavLink.tsx` is used by `layout.tsx` alone.
   - Eight entries at the base lead to a page whose read writes an event as it loads, and none has
     the flag: Reviews (`field_review.viewed`, and `patient.viewed` for each patient it lists),
     Co-sign queue (`cosign_queue.viewed`), Attestation queue (`attestation_queue.viewed`), Notes
     not complete (`incomplete_notes.viewed`), Duplicates (`duplicates.viewed`), Merges
     (`merges.viewed`), Problem reversals (`problem.reversals_viewed`, and `patient.viewed`) and
     Quarantine (`quarantine.viewed`). Give each `prefetch: false` too, in a commit of its own that
     says why: yours has the flag for their reason, the file is yours, and the rules below ask it.
     No other entry’s page writes an event when it loads.
   - Hold the flags with a source check, `apps/portal/src/lib/nav-prefetch.test.ts` (new), on the
     model of `apps/portal/src/lib/patient-links.test.ts`: it reads `layout.tsx` and fails unless
     the entry of each of the nine addresses is there and holds `prefetch: false`, and reads
     `NavLink.tsx` and fails unless its `Link` is given the `prefetch` it is passed. The default
     prefetch may fetch nothing of these pages, which read the session, so card 5’s Home case may
     pass without the flags; this check bites either way.
   - The list leaves out each order its reader may not read (`ordersToReview` in
     `services/api/src/orders/reads.ts`, BM-108), so a reader may see fewer orders than the team
     flagged, and a treatment item’s flagged order may be seen by no one. The page says nothing of
     it; say it in your report as a limit that stays.

2. **I6-patient-banners** (R): `apps/portal/src/lib/banners.ts` (new),
   `apps/portal/src/lib/banners.test.ts` (new),
   `apps/portal/src/app/(app)/patients/[patientId]/Banners.tsx` (new),
   `apps/portal/src/app/(app)/patients/[patientId]/Banners.module.css` (new),
   `apps/portal/src/app/(app)/patients/[patientId]/Banners.test.ts` (new),
   `apps/portal/src/app/(app)/patients/[patientId]/page.tsx`,
   `packages/contract/test-vectors/chart-banners.json` (`answeredBy.chartBanners` and the note),
   `docs/decisions-for-review.md` (BM-95’s Where cell).
   - First, in a commit of its own, add the portal’s copy, `apps/portal/src/lib/banners.ts` (new),
     to `answeredBy.chartBanners` in the vectors (not to `patientAlertShown`), and to the note’s
     sentence that names the files and their readers. That sentence says the files "must give every
     answer", which the portal’s copy does for one function only, so it becomes: "`answeredBy`
     names the files that must give every answer of a function, services/api/src/alerts/banners.ts
     (read by services/api/test/chart-banners.test.ts) and apps/mobile/lib/alerts/banners.dart (read
     by apps/mobile/test/alerts/banners_test.dart) for both, and apps/portal/src/lib/banners.ts
     (read by apps/portal/src/lib/banners.test.ts) for chartBanners alone." Both readers on the
     branch check that `answeredBy`’s keys are the cases’ and that the functions naming their own
     file are the ones they answer, so a third file in one list changes neither. See it:
     `pnpm -s --filter @sineobex/api exec vitest run test/chart-banners.test.ts`, and in
     `apps/mobile` `flutter test test/alerts/banners_test.dart`. The file is I1a’s, under
     `packages/`: say why in the commit message, and list the commit in your report as a change
     outside `apps/portal`.
   - `lib/banners.ts` is a copy of `chartBanners` in `services/api/src/alerts/banners.ts`, with its
     types (`BannerKey`, `BannerTone`, `ChartBanner`), its tones, `NEW_RESULT_HOURS` and the way it
     reads an instant (`msOf`: to the millisecond, a `RangeError` for one it can’t read). It leaves
     out `patientAlertShown`: the chart answer leaves out every alert its reader may not see (5.5).
     It is pure, with no `server-only`, and its header comment says it is a copy held to the
     vectors, and names the other two.
   - `banners.test.ts` reads the vectors as `dob.test.ts` reads `dob.json`
     (`readFileSync(new URL('../../../../packages/contract/test-vectors/chart-banners.json', import.meta.url))`),
     checks that `answeredBy` lists this file for `chartBanners` and for nothing else, as
     `chart-banners.test.ts` checks its own, and runs every `chartBanners` case.
   - The page builds the input from the chart answer as `bannersOf` does: each of `chart.alerts`
     `{id, kind: attributes.kind, status, recordedAt: attributes.recordedAt}`, each of
     `chart.labOrders` `{orderedAt: attributes.orderedAt, voided: fields.voided.value !== null}`,
     each list empty when the answer leaves it out (both are optional in the contract), and `now`
     the portal server’s time. A lab order the reader may not read is not in the answer, so it makes
     no banner for them (10.2, "One "New test result" for both sides").
   - `Banners.tsx`, a server component, draws the strip right after `<PatientHeader>` and before the
     "This chart" tabs. 5.5’s "The banner about being unable to consent (phase 3) stays where it is"
     is the phone’s ("Consent not recorded yet. Ask at the next visit.",
     `apps/mobile/lib/features/patients/patient_screen.dart`): the portal has none, and its Consent
     section, with "Unable to consent yet", stays as it is. With no banner the strip draws nothing.
     With some, a list (`<ul aria-label="Alerts and results">`), a banner an item, in
     `chartBanners`’ order: an icon from `lucide-react`, hidden from screen readers (`ShieldAlert`
     for safety, `Stethoscope` for clinical, `FlaskConical` for New test result, `Info` for other),
     a title in bold, and the detail. The words are the ones I5’s brief gives the phone, so both say
     the same: the titles "Safety alert", "Clinical alert", "New test result" and "Alert"; an
     alert’s detail its own text (its record’s `attributes.text`, found by `alertId`), and for one
     marked sensitive also "Only for staff who see sensitive details."; New test result’s "A test
     result was recorded in the last 7 days.", never naming the result. No live region: the strip is
     part of the page as it loads.
   - `PLAN-OPEN (BM-95):` goes above the kinds’ words in `Banners.tsx`, with the row’s question. In
     the same commit change BM-95’s Where cell, "Phase 6 design 11 #27, 5.5; not built, so no marker
     yet", to the file’s path in backticks, then "; Phase 6 design 11 #27, 5.5". I5 adds its file to
     the cell after you.
   - `Banners.module.css` gives each tone its colours from the tokens each theme sets
     (`apps/portal/src/styles/tokens.css`, which `apps/portal/src/app/globals.css` imports and
     copies for the system’s dark preference): danger `--critical` on `--critical-soft`, warning
     `--warning` on `--warning-soft`, info `--info` on `--info-soft`, and neutral `--line-strong` on
     `--surface-sunken`. A border, not a colour alone, sets a banner apart from the page, so High
     contrast shows it. A long word in an alert’s text breaks anywhere (`BREAKS_ANYWHERE`,
     `apps/portal/src/components/SideBySide.tsx`): a banner’s words wrap, never truncate, and the
     strip scrolls with the page and never covers it (5.5).
   - `Banners.test.ts` draws the strip with `renderToStaticMarkup`, as `PatientHeader.test.ts` does:
     nothing for no banners; the four kinds in their order with their titles and details; the
     sensitive line; no result in New test result’s words.
   - The strip shows on the patient page only: 13.4’s row names that page, and the visit read
     carries no alerts.

3. **I6-visit-orders** (R): `apps/portal/src/app/(app)/encounters/[encounterId]/page.tsx`,
   `apps/portal/src/lib/encounters.ts` and `apps/portal/src/lib/encounters.test.ts` (orders out of
   `madeAtRows`), `lib/orders.ts` and `lib/orders.test.ts` (`orderRows`).
   - `madeAtRows` leaves out every `encounter_order` record, with a case in "the records made at a
     visit": an order among a visit’s records is not listed as "A record".
   - `orderRows(records, onAnotherChart, presets)` in `lib/orders.ts` makes the rows of a visit’s
     orders in the order the visit read gives them (by `orderedAt`: I2’s report, I2-visit-orders).
     `presets` is the team’s presets as I6a’s call answers them; the page reads them only when the
     visit has an order.
   - A row, each part a default (BM-93):
     - "{item}, {quantity} {unit}", the unit as the phone writes it beside a number (`plural` in
       `apps/mobile/lib/features/sync/sync_labels.dart`, with "each" as it is: "1 kit", "3 tablets",
       "2 each"); the item’s name and unit from its preset, "An item" for one the presets don’t
       name;
     - "From {bag}" for an order from a bag (its `locationId` is the bag preset’s ID, so its name is
       in the presets, archived or not), "From team stock" when `locationId` is null (the order’s
       checks in `services/api/src/sync/entities/order.ts` take any other as a bag);
     - "Result: {labResult}", with a number result’s unit after it ("Result: 110 mg/dL", from the
       item’s `result`);
     - "Lot {lot}" and "Expires {expiry}" where they are set (`formatDay` in
       `apps/portal/src/app/(app)/patients/format.ts`);
     - the flags’ words of card 1, and for an override "Given past an allergy stop: {reason}": the
       visit read gives the override’s reason to whoever may read the order (7);
     - a voided order struck through, with "Removed: {reason}" when the answer carries the reason
       and "Removed" when it doesn’t (`fields.voided.value` is `{}` for a reader the reason isn’t
       shown to: the `voidReasonShown` that `orderVisibleTo` in `services/api/src/orders/rules.ts`
       answers gives it to the order’s author and to a reader with `team.manage_users`, the Program
       Admin among the standard roles, as `services/api/src/sync/read-rules.ts` asks);
     - "On another chart now" for an order the visit read lists in `recordsOnAnotherChart`, as the
       records above say it, with no chart link: an order names no patient of its own.
   - The page draws them under "Given in this visit", a section of its own (`aria-labelledby`) after
     "Recorded at this visit", in the same plain list style (`styles.plain`); a visit with no order
     the reader may read has no such section. A typed part (an item’s or a bag’s name, a lot, a
     result, a reason) may hold one long word: `BREAKS_ANYWHERE`.
   - Test `orderRows` in `orders.test.ts`: each part; a void with and without its reason; an order
     from team stock; an item the presets don’t name; the unit for 1, for more, and "each".

4. **I6-preset-fields** (R): in `apps/portal/src/app/(app)/team/presets/items/`, `ItemFields.tsx`,
   `ItemsView.tsx` and `ItemsView.test.ts`, `[id]/ItemView.tsx` and `[id]/ItemView.test.ts`, and
   `items.ts`; `apps/portal/src/app/actions/presets-items.ts` and
   `apps/portal/src/app/actions/presets-items.test.ts`; `apps/portal/src/lib/presets.ts` (the
   types); `apps/portal/src/app/(app)/team/presets/bag-minimums/BagMinimumsView.tsx` and
   `BagMinimumsView.test.ts` beside it; `apps/portal/src/app/actions/presets-bags.ts` and
   `apps/portal/src/app/actions/presets-bags.test.ts`; `DaysField.tsx`.
   - The types: `ItemBody` gains `allergenTerms?: string[]` and
     `sensitivity?: 'none' | 'sensitive' | 'treatment'`, and `SettingsBody` gains
     `recountDays?: number | null`, each optional as the API’s schema has it. A body stored before
     phase 6 holds none of them and reads as the defaults (the standing rule above).
   - **Allergy words**, on the add and the edit form, after "Capture lot and expiry": a `TextList`
     with `name` `allergenTerms`, legend "Allergy words", hint "Words that should stop an order, for
     example penicillin. Up to 20, each 2 to 60 characters." (8 gives the first sentence), entry
     "Allergy word", add label "Add an allergy word" and `max` 20. It starts with the item’s words
     on the edit form and with no box on the add form, since an empty box sends a word the API
     refuses.
   - **Sensitivity**, after them: a `ChoiceGroup` with `name` `sensitivity`, legend "Sensitivity"
     and hint "Who may see that someone was given this item. It can be raised later, never
     lowered.", its options in the words of `SENSITIVITIES` from `review.ts`, imported, so the form
     and the update review say the same. The add form offers the three, "Not sensitive" chosen. The
     edit form offers the item’s level and those above it, its level chosen (a body with none reads
     as "Not sensitive"). At "Treatment record", the highest, it shows a `FixedFact` with the hint
     "It can’t be lowered." instead, and the form sends no `sensitivity`. A comment there names
     CO-19 and `RISING_FIELDS`: a lower level is refused (`fixed_field`), so the form never offers
     one, and the words `refusals.ts` has for `fixed_field` stay as they are.
   - The actions: both read the words with `readTexts(form, 'allergenTerms')` and the level from
     `sensitivity`, and send them as typed, so the API judges them (D114) and its answer about a box
     is said beside the box. `CONTEXT` gains the labels `allergenTerms` "Allergy words",
     `allergenTerms.*` "Allergy word" and `sensitivity` "Sensitivity", and the sentences
     `allergenTerms` "Give up to 20 words." and `allergenTerms.*` "Enter 2 to 60 characters.". The
     add leaves out an empty list and "Not sensitive". The edit sends the stored body with the
     form’s fields over it; it sends each new field only when the stored body holds it or the form’s
     value is not the default, so a name changed on an item stored before phase 6 writes no
     `allergenTerms: []` and no `sensitivity: 'none'` into it.
   - `itemSummary` (`items.ts`) says the new parts: "Sensitive" or "Treatment record" after
     "Medical" or "Non-Medical", and "1 allergy word" or "{n} allergy words" after the lot; nothing
     for the defaults. Its case in `ItemsView.test.ts`, "says what each item is in one line", keeps
     its line and gains one for an item with both.
   - Test the actions in `presets-items.test.ts` (each new label and sentence, the add’s left-out
     defaults, the name-only edit of a body without the fields), and the forms in
     `ItemsView.test.ts` and `ItemView.test.ts` (the levels an edit form offers at each level, the
     fixed fact at "Treatment record", "Not sensitive" chosen on the add form, no box of allergy
     words on it).
   - **The recount setting**, in "Your team’s settings" on Bag minimums: an h3 "Recounts" right
     after Restock reminders, a sentence of the setting as it stands, and an `ActionForm` (`id`
     "bag-recount", label "Recounts") holding the settings’ ID and `BaseVersion` as `Reminders`
     does, a `DaysField` named `recountDays`, labelled "Ask for a recount every"
     (`FIELD_LABELS.settings.recountDays`), with the hint "From 7 to 365 days. Leave it empty to ask
     for none.", a `ReasonBox` and **Save**. Off: "Recounts are off: no bag or team stock is ever
     due a recount." On: "A bag or team stock not counted in {n} days shows Recount due on the
     Inventory pages and on Home. Nothing is blocked, and phones aren’t told." (5.2: "Nothing
     blocks, and nothing reaches a phone").
   - `DaysField` gains an optional `hint`, read with the field as `TextList`’s is, and an optional
     `optional`, which drops `required` and `aria-required`. `ConditionSuppliesView.tsx` passes
     neither and stays as it is.
   - `saveRecountAction` (`presets-bags.ts`) goes through `saveSettings`. An empty field is `null`,
     sent only when the stored body holds `recountDays`; with neither, the body is unchanged and the
     API’s `no_change` says "You haven’t changed anything.". A number goes through `wholeNumber`, so
     anything else reaches the API as typed and is refused at the field. `SETTINGS` gains the label
     `recountDays` "Ask for a recount every" and the sentence "Enter a whole number of days from 7
     to 365, or leave it empty.". Its messages name no phone, since nothing of the setting reaches
     one: "Saved: Ask for a recount every {n} days." and "Saved: recounts are off.". Test them in
     `presets-bags.test.ts`, and the block’s two sentences and its form in
     `BagMinimumsView.test.ts`.

5. **I6-e2e-chart** (R): `apps/portal/e2e/orders.spec.ts` (new), `apps/portal/e2e/a11y.spec.ts`.
   - The spec makes all its data and reads none another spec makes (standing rules, "Each end-to-end
     spec stands alone"). Make it in a `beforeAll`, through the API and the phones (`phoneOf`), each
     change accepted, each order `minutesAgo: 0`, each value the entity’s in
     `services/api/src/sync/entities/values.ts` (`OrderCreate`, the alert’s and the allergy’s).
     Every bag, item and role the spec makes takes a name no run has used: a preset’s name is its
     kind’s once (`name_taken`, `services/api/src/presets/store.ts`), so put this run’s
     `newSurname()` (`apps/portal/e2e/phone-records.ts`) in each bag’s and item’s name; the role
     takes a name no other spec gives one, since `customRole` reuses a role it finds by name. Tag
     no case `@responsive`: the narrow project would run the `beforeAll` again, and the checks at
     320 px set the width themselves (`expectReflow`, `expectReflowWithSpacing`), as
     `apps/portal/e2e/phones.spec.ts`, which tags none, relies on. The `beforeAll` makes:
     - a bag of the spec’s own (`POST /v1/admin/presets/bag`, as I6a’s spec makes its bags), from
       which every order comes, with no outing. No order comes from team stock (`locationId` null):
       I6a’s Done when case expects team stock not set up, and an order from it would give team
       stock its ID. Say so in a comment.
     - a Non-Medical item of the team’s own (`POST /v1/admin/presets/item`, `medical: false`, in the
       team’s Supplies category, behaviour `supply`, found by its name in `GET /v1/presets`) with
       the allergy word "Zorblat", a made-up word, and nothing else that could match;
     - the clinician’s phone (`clinician@example.com`: Healthcare Staff, credential attending): a
       patient (`newPatient`), a visit, an allergy of substance "Zorblat" (5.4: equal words match),
       and three alerts (`entity: 'patient_alert'`, "Demo:" text): safety, clinical marked
       sensitive, and other. Then three orders: the Zorblat item with no override (flagged
       `allergy_unchecked`); the Zorblat item with an override naming the allergy (listed for the
       override alone); and a Glucose test with the result "110" (a New test result, no flag). Then
       it voids the overridden order (`op: 'set'`, `field: 'voided'`, a "Demo:" reason,
       `baseVersion: 1`).
     - Logistics’ phone (`logistics@example.com`: credential none, which neither charts Medical nor
       orders medications): a visit for the same patient, then orders of Acetaminophen and a
       Naloxone kit, each flagged twice (Medical, and a medication). The Naloxone kit is sensitive:
       check its `sensitivity` in `GET /v1/presets` rather than trust its version.
   - **Orders to review**: the Program Admin sees the four orders the spec made that are flagged or
     overridden, each with its words, the voided one struck. Find them by their visits’ addresses,
     never by place or count: other specs’ orders may be listed. Logistics, Healthcare Staff and
     Billing/Data have no entry, and `/team/orders-review` sends them to `/home?denied=1`. A role of
     the spec’s own with `team.view_audit` and `patients.view` alone, named "Orders review (demo)"
     (`customRole` and `setRole` from `apps/portal/e2e/helpers.ts`), given to the resident
     (`resident@example.com`, who made none of the spec’s orders) and put back to
     `healthcare_staff` in a `finally`, as `apps/portal/e2e/presets-pages.spec.ts` does, sees the
     two Zorblat orders and neither of Logistics’: an order of a Medical item needs a key that reads
     Medical (10.2, "Permissions, and who reads an order").
   - **Home**: note the time, sign the Program Admin in, open Home and wait for the network to go
     quiet. Then search the audit log (`POST /v1/team/audit/search`) by the Program Admin’s user
     and `from` that time, with no patient, on the model of `auditOf` in
     `apps/portal/e2e/presets.spec.ts` (write your own): it holds none of the nine events of card
     1’s logged entries, `order.review_viewed` among them. A search by patient, as `audited` in
     `encounters.spec.ts` makes, would miss a read that names none of the spec’s patients. Take the
     nine entries’ flags out and run the case: if it still passes, Next prefetches no page of the
     navigation today, and card 1’s source check is what holds the flags. Say which in your report.
   - **The banners**, on the patient page: the Program Admin, the clinician (the sensitive alert’s
     author) and Logistics see four, in the order safety, clinical, New test result, other, with
     their words; Billing/Data (`billing@example.com`: `patients.view` and `billing.view_codes`,
     which read Medical items, and not `patients.view_sensitive`) sees safety, New test result and
     other; the Community health worker (`chw@example.com`, no key that reads Medical) sees safety
     and other (10.2, "Sensitive alerts" and "One "New test result" for both sides"). Once the
     clinician’s phone ends the safety alert (`op: 'set'`, `field: 'ended'`, a "Demo:" reason,
     `baseVersion: 1`), its banner is gone.
   - **A visit’s orders**: on the clinician’s visit, the Program Admin sees the three orders under
     "Given in this visit", with "From {the spec’s bag}", "Result: 110 mg/dL", the flag’s words, the
     override’s reason and "Removed: {reason}"; the clinician sees the void’s reason too; the
     resident (`resident@example.com`, Healthcare Staff, not the author) sees "Removed" with no
     reason after it; no order shows as "A record". On Logistics’ visit, Billing/Data sees
     Acetaminophen and not the Naloxone kit; the Community health worker sees neither.
   - **The item form**: add an item on the page with two allergy words and "Sensitive", and see its
     body through `GET /v1/admin/presets/item` and its line on the Items page; a word of one letter
     is refused beside its box. Its edit form offers "Sensitive" and "Treatment record" only; raised
     to "Treatment record", it shows the fixed fact. An item made through the API with neither
     field, renamed on its page, still holds neither.
   - **The recount setting**: off as the team starts; saved at 30, its sentence and message; 6
     refused at the field; emptied, "Saved: recounts are off."; emptied again, "You haven’t changed
     anything.". Put the settings back in a `finally`, as `settingsBack` does (write your own: a
     spec stands alone).
   - **Long words**, in two cases, one for each of `LONG`’s sets (`apps/portal/e2e/helpers.ts`), as
     `longPhones` in `apps/portal/e2e/phones.spec.ts` checks each set in its own case. Each case
     makes data no other case reads: through the clinician’s phone, a patient (`newPatient`, with
     an ordinary name: a long one meets I0-words’ open question 3 on the patient page, which is not
     yours), an allergy of substance "Zorblat", a visit and a safety alert; through the API, a bag
     and a Non-Medical item in Supplies with the allergy word "Zorblat"; then one order of it from
     the bag, with an override naming the allergy, so Orders to review lists it. Each value is
     within its field’s limit (a preset’s name 80 characters, an alert’s text 200, a reason 300):
     - set (a): the alert’s text `LONG.clinical`; the item named `LONG.medicine`, a space and this
       run’s `newSurname()`; the bag an ordinary name with this run’s surname; the override’s
       reason `LONG.clinical`; the clinician named `LONG.staff('Jordan')`;
     - set (b): the alert’s text and the override’s reason "Demo: " and `LONG.pasted`; the item and
       the bag each `LONG.oneWord` run into this run’s surname, one word
       (`${LONG.oneWord}${newSurname().toLowerCase()}`, as `draftNote` in `encounters.spec.ts`
       makes its set (b) name); the clinician named `LONG.staffEmail('Jordan')`.

     With the clinician so named (`withStaffNamed`), run `expectTableWords` on Orders to review,
     then `expectReflowWithSpacing(page, label, { axe: true })` on Orders to review, the case’s
     patient page and its visit page, after `tablesDecided` whenever you change the size yourself.
     If a case nears the default 30 s, mark it `test.slow()`, as `longPhones` does.
   - **Each page**: its title names the screen ("Orders to review", "Patient", "Visit"); each
     address holds only IDs; `expectAccessible` in the three themes and `expectNothingStored` after
     each form.
   - `a11y.spec.ts`: add `/team/orders-review` to "pages behind sign-in redirect to the sign-in
     page", and a sweep beside I6a’s: the Program Admin’s Orders to review, by its link in the
     navigation, `expectAccessible`, `expectReflow` and `expectNothingStored`, with no CSP violation
     (`watchCsp`). Assert no number or row: `a11y.spec.ts` shares its shard with specs whose orders
     may be listed.
   - After adding the spec, check that the shards’ counts sum to the whole
     (`pnpm --filter @sineobex/portal exec playwright test --list`, and the same with `--shard=i/4`
     for each i).

### What earlier units left for your cards

Re-read each at your base; the names below are as they stand at `0d8f4e5`, but I6a’s, which are its
brief’s.

- I2’s reads:
  - `listOrdersToReview` (`GET /v1/team/orders-to-review`, `team.view_audit`, query `afterId`):
    `{orders, nextAfterId}`, 50 a page (`ORDERS_TO_REVIEW_PAGE`), newest first by the order’s own
    time; an order
    `{id, encounterId, patientId, itemId, flags, overriddenAllergyIds, voided, author: {userId, displayName}, orderedAt}`,
    never a reason. Every read writes `order.review_viewed` with each patient the page names, and is
    refused when that event can’t be written (10.2, "A read that can't be logged is refused").
  - `getEncounter` (`GET /v1/encounters/{encounterId}`, `patients.view`): its `records` hold the
    visit’s orders the reader may read, `entity` `encounter_order`, by `orderedAt`; their
    `attributes` hold `itemId`, `itemVersion`, `quantity`, `locationId`, `outingId`, `source`,
    `labResult`, `lot`, `expiry`, `allergyOverride` (`{allergyIds, reason}` or null), `flags` and
    `orderedAt`; `status` is `active` or `voided`, and `fields.voided.value` is null, `{reason}`, or
    `{}` for a reader the reason isn’t shown to. `recordsOnAnotherChart` lists records on a chart
    other than the visit’s.
  - `getPatient` (`GET /v1/patients/{patientId}`, `PatientChart`): `alerts`, each alert the reader
    may see, active or ended, oldest first (`attributes` `kind`, `text`, `sensitive`, `recordedAt`;
    `status` `active` or `ended`); `labOrders`, the lab orders of the last 7 days the reader may
    read, voided ones too (`alertsAndLabOrders` in `services/api/src/patients/charts.ts`). Both are
    optional in the contract and always sent by this read.
- I1a’s: `chartBanners` and `patientAlertShown` (`services/api/src/alerts/banners.ts`) with
  `packages/contract/test-vectors/chart-banners.json` (15 `chartBanners` cases); the fields
  `allergenTerms` (up to 20 words of 2 to 60 characters), `sensitivity` (`ITEM_SENSITIVITIES`) and
  `recountDays` (7 to 365, or null) in `packages/presets/src/schemas.ts`; `RISING_FIELDS` and
  `changedFixedFields` in `packages/presets/src/rules.ts`; `FIELD_LABELS`, `SENSITIVITIES`,
  `LEFT_OUT` and `describeField` in `review.ts`. The order’s flags come from `mayOrderItem` and
  `allergyOutcome` (`services/api/src/orders/rules.ts`, `services/api/src/orders/allergy-check.ts`):
  the item’s name and allergy words now against the patient’s allergies, and the orderer’s
  credential (`CAPABILITIES` in `services/api/src/auth/permissions.ts`). A flagged order is never
  refused.
- I6a’s (its report has the names as built): `lib/inventory.ts`, `server-only`, with its call for
  the team’s presets (`GET /v1/presets`, every preset with its `state`, open to any member, not
  logged); the navigation’s "Inventory" after "Problem reversals";
  `apps/portal/e2e/inventory.spec.ts` (new) and how its cases make a bag.
- The seeded members (`db/seed/seed.ts`) and their roles (`db/migrations/0002_identity_access.sql`):
  `admin@example.com`, Program Admin, credential attending, the one standard role with
  `team.view_audit`; `clinician@example.com`, Healthcare Staff, attending; `resident@example.com`,
  Healthcare Staff, resident; `logistics@example.com`, Logistics, credential none;
  `billing@example.com`, Billing/Data; `chw@example.com`, the Community health worker preset
  (`patients.view` and no key that reads Medical: `mayViewProblems` in
  `services/api/src/auth/permissions.ts`).
- The platform items (`packages/presets/data/platform.json`), all Medical: Glucose test (Labs, a
  number in mg/dL), Acetaminophen (OTC, a medication) and Naloxone kit (OTC, a medication, sensitive
  from its version 2).

### Rules for this unit

- **A table is a `<StackedTable>`, on I0-words’ rule.** No width, no `min-width`, no scroll box.
  Choose its `firstGuess` by measuring it with the data a team usually has, and say in a comment
  what you measured. `WHOLE_VALUE` only on a value short by nature.
- **I0-words’ open questions are the coordinator’s: report what your pages meet, and fix none.**
  Question 2 of its report: with scripts off, the item form and the recount setting answer as every
  server-action form of the portal does. Question 3, `.px-facts dd` keeping a long word whole: the
  long-words cases give their patient an ordinary name, so they don’t meet it on the patient page;
  say if one of your parts does. Question 1, a select at 320 px: none of your new parts is a
  select. The landing notes’ explicit table roles for a stacked table
  (`{{WORK}}/i0-words-fix/landing-notes.md`, their first item) are the coordinator’s too
  (`StackedTable.tsx`): add no role, and report whether Chromium’s accessibility tree reads Orders
  to review, stacked, as a table.
- **The API decides; the page shows.** No permission is checked by the page alone, and none is added
  (the PRD allows no new key). A page checks `can()` before a link it offers, and before nothing
  else: Orders to review makes its own read first, unchecked, so the API refuses a typed address
  and logs it (card 1), where I6a’s pages check their key first, as the Patients page does; both
  end at `/home?denied=1`. Nothing of what a reader isn’t shown is worked out by the page: a hidden
  order or alert, a void’s reason and the lab orders are the API’s answer.
- **No patient detail in an address, a title, storage or a log line.** Addresses hold IDs; titles
  name the screen; a link to a visit or a chart carries `prefetch={false}`, and so does the entry of
  a page whose read is logged.
- **A stored preset body keeps what it leaves out.** A form writes a field’s default only where the
  stored body holds the field (the standing rule).
- **Words are plain and curly-quoted** (’), each from section 8 or this brief’s defaults (BM-93),
  the banners’ the same as the phone’s.
- **Every rule gets a test, and the rule’s test bites.** Take the rule out, see its test fail on an
  assertion, put it back, and record it. The portal’s unit tests run in `apps/portal`: a vitest
  bite’s test is
  `{"runner": "vitest", "cwd": "apps/portal", "file": "src/lib/orders.test.ts", "name": "<the case’s title>"}`.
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
- `apps/portal/src/app/(app)/team/orders-review/page.tsx` (new)
- `apps/portal/src/lib/orders.ts` (new), `apps/portal/src/lib/orders.test.ts` (new),
  `apps/portal/src/lib/banners.ts` (new), `apps/portal/src/lib/banners.test.ts` (new),
  `apps/portal/src/lib/nav-prefetch.test.ts` (new)
- `apps/portal/src/app/(app)/patients/[patientId]/Banners.tsx` (new), with `Banners.module.css` and
  `Banners.test.ts` beside it (new)
- `apps/portal/e2e/orders.spec.ts` (new)
- In earlier files, the edits your cards name: `apps/portal/src/lib/inventory.ts` (one call);
  `apps/portal/src/app/(app)/layout.tsx` and `apps/portal/src/components/NavLink.tsx` (the entry,
  and the flag of the eight logged entries);
  `apps/portal/src/app/(app)/patients/[patientId]/page.tsx` (the strip);
  `apps/portal/src/app/(app)/encounters/[encounterId]/page.tsx` (the section);
  `apps/portal/src/lib/encounters.ts` and `apps/portal/src/lib/encounters.test.ts` (orders out of
  the records); in `apps/portal/src/app/(app)/team/presets/items/`, `ItemFields.tsx`,
  `ItemsView.tsx`, `ItemsView.test.ts`, `items.ts`, `[id]/ItemView.tsx` and `[id]/ItemView.test.ts`;
  `apps/portal/src/app/actions/presets-items.ts` and its test; `apps/portal/src/lib/presets.ts` (the
  types); `BagMinimumsView.tsx` and `BagMinimumsView.test.ts`;
  `apps/portal/src/app/actions/presets-bags.ts` and its test; `DaysField.tsx`;
  `apps/portal/e2e/a11y.spec.ts` (your address and sweep)
- `packages/contract/test-vectors/chart-banners.json`: `answeredBy.chartBanners` and the note’s
  sentence only
- `docs/decisions-for-review.md`: BM-93’s and BM-95’s Where cells only

**Not yours:**
- `services/**`, `db/**`, the rest of `packages/**`, and `apps/mobile/**`, which is I4’s beside you.
  A fault you find in the API goes in your report with a probe; a page never works around it.
- The shared helpers, which the coordinator owns: `apps/portal/e2e/helpers.ts` and
  `apps/portal/e2e/phone-records.ts` (write what your spec needs in the spec),
  `apps/portal/src/components/StackedTable.tsx`, `SideBySide.tsx` and `SideBySide.module.css`,
  `apps/portal/src/app/globals.css`, `apps/portal/src/lib/api.ts`, `apps/portal/src/proxy.ts`,
  `apps/portal/playwright.config.ts`.
- I6a’s files but the one call in `lib/inventory.ts`: its pages under `(app)/inventory/`,
  `apps/portal/src/app/actions/inventory.ts`, `apps/portal/e2e/inventory.spec.ts`, and the inventory
  section of `apps/portal/src/lib/refusals.ts`.
- Phase 5’s other components and pages: `apps/portal/src/components/ActionForm.tsx`,
  `apps/portal/src/components/presets/**` (their parts are used as they are),
  `ConditionSuppliesView.tsx`, and the rest of `apps/portal/src/app/(app)/team/**` and
  `apps/portal/src/app/(app)/patients/**`.
- `.github/**`, `tools/**`, and every other document.

### Whole suites at the end, under the lock

- `pnpm -s --filter @sineobex/portal test`
- After card 2’s first commit, the two other readers of the banner vectors:
  `pnpm -s --filter @sineobex/api exec vitest run test/chart-banners.test.ts`, and
  `cd apps/mobile && flutter test test/alerts/banners_test.dart`.
- The portal’s end-to-end tests, one spec at a time as you go and all four shards at the end, each
  on a fresh database, as `tools/ci-local.sh` runs them:
  `flock {{LOCK}} sh -c 'ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/e2e-db.sh && PORTAL_ENV=test pnpm -s --filter @sineobex/portal build && cd apps/portal && CI=1 PW_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm -s test:a11y e2e/orders.spec.ts'`,
  then the same with `--shard=<i>/4` in place of the spec, for each shard, a fresh database each.
  Rebuild after every change: the tests run the built portal.
- `node tools/decisions-check.mjs` after cards 1 and 2.

### Report

Beyond the standing report:
- the exports of `lib/orders.ts` and `lib/banners.ts`, the words of `Banners.tsx` (I5 takes them),
  and the addresses Orders to review takes;
- the departures above, with what you found building them, and the commit to the vectors outside
  `apps/portal`;
- whether the Home case failed with the entries’ flags taken out, so whether Next prefetches a page
  of the navigation, and the commit that gave the eight entries their flags;
- what you found of I0-words’ open questions on your pages, and whether Chromium’s accessibility
  tree reads Orders to review, stacked, as a table;
- the design lines your cards make stale: 13.4’s I6-visit-orders row ("among its records"), 13.4’s
  I6b rows (the files they don’t name), 8’s `STACKED_TABLE` and `tableWordsSplit` widths, 8’s
  "computed by the server", and BM-95’s Where cell, which said "not built" while I1a’s two copies of
  `chartBanners` stood;
- the limits that stay: the orders each reader can’t see are left out of Orders to review (BM-108);
  the unit’s plural is the phone’s rule ("box" would read "boxs"); the banners’ time is the portal
  server’s clock, the lab orders’ window the API’s;
- the bites, at least: the entry by its key; each logged entry’s `prefetch`, by the source check;
  the flags’ words and their order; the override’s line; a voided row struck; "Open the visit" only
  with `patients.view`; a bad `after` read as the first page; the vectors’ `answeredBy` check; the
  banners’ order, the sensitive line, and no result named; orders out of `madeAtRows`; a void’s
  reason shown and not; the add form’s left-out defaults; the edit’s new fields sent only when held
  or changed; the levels offered upward only; `recountDays` emptied to null only when held; who
  sees which order, banner and void reason, end to end; and Home writing none of the nine events,
  if that case bites.
