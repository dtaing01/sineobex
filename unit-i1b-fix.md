## Your unit: I1b-fix, the fix round of I1b's two reviews

I1b (the server's order and alert entities, the movement writer, the read rule, the review queue's accept, the phone's entities and local step `_v6`, and the test server's mirror; design 13.4, "Second part, I1b") was built in this worktree, from 6eeb9c4 to 1509c5f, and reviewed through two lenses at 1509c5f. The coordinator then rebased its twelve commits onto 2443ffa, I1a's second fix (the allergy check's third reading, format characters dropped, and the digest both sides compute; it touched none of I1b's files), so the branch is at {{BASE}}: the reviews' line numbers still hold. You are a new agent: the one that built I1b is gone, and its report is {{S}}/p6/reports/i1b.md. You fix what the coordinator chose from the reviews, as new commits on top of {{BASE}}, on the same branch.

Before any card, run on {{BASE}}, one file at a time: the API's `test/sync-orders.test.ts`, `sync-orders-read.test.ts`, `sync-patient-alerts.test.ts`, `inventory-movements.test.ts` and `allergy-check.test.ts`, and the phone's `test/sync/fake_parity_test.dart` and `test/orders/allergy_check_test.dart`. I1b's orders call the allergy check the rebase changed. A failure there comes first, in a commit of its own, fixed in I1b's code, never in I1a's (say so in the report).

Read first:
- the reviews, `{{S}}/p6/review-i1b/review-a.md` (the server) and `review-b.md` (the phone and its test server), and the probes they cite (`probes-a/`, `probes-b/`, `mut/`): each finding's probe is your first failing test, though yours go in the repository's test files;
- I1b's report and its brief (`{{S}}/p6/unit-i1b.md`);
- the design: 4.2 (stock movements), 5.1, 5.2 (every paragraph from "A count taken while orders are unsynced" to "Which outing a movement is on"), 5.3, 6.1, 6.2, 6.3, 7 and 13.4's I1 table.

Each card says what to change and what holds it. Every rule you add or change gets a test that fails without it, on an assertion, and a bite in your bites file. Where a card names a probe that already fails at 1509c5f, that probe's case is the test. A rule on the server that the test server mirrors changes in both, in the same commit, with the same case on each side (CLAUDE.md: the fake mirrors `services/api/src/sync/**` by hand).

### The cards: the server (review A)

**F1. The portal typechecks again (review A's A-3, a blocker).** I1b's contract adds `encounter_order` and `patient_alert` to `ChangeEntity`, and the portal's `SYNC_ENTITY` (`apps/portal/src/lib/labels.ts`) is a total record of it, so `pnpm -s typecheck` fails. Add both, in the nouns the phone's `sync_labels.dart` uses for them, lower-cased as the record's other entries are ("order", "patient alert"). Check every other total record or switch over `ChangeEntity` in `apps/portal/src` the same way (the review queue's labels among them) and say in your report what you found. The test: `pnpm -s typecheck`, and a portal unit test where one exists for these labels.

**F2. A held alert rejected while its patient's create is held tells its sender (A-1).** `review.ts` returns before writing `patient_alert_not_applied` when the alert's patient isn't on the chart (`if (!patient && item.entity === 'patient_alert') return;`), so the sender, whose phone let the alert go when it was held, never learns it wasn't applied (6.2). Write the notice with `patient_id` null, as the order's notice does. Phase 5's `flagChangeNotApplied` has the same gap: close it the same way, with its own case. Probe: `probes-a/rev-i1b-holds.test.ts` case 1. The contract's description of `patientId` (`services/api/src/sync/schemas.ts`, near line 402) says only an order's notice can name none: say a held change whose patient's create is itself held names none too, and regenerate. The phone files a notice by the record it holds, else under the patient it names: check what Needs attention shows for each of the three notices with no patient (which button, and whether its words still read right: the flag notice says "Open the patient to …") and say in your report what a later unit's words must cover; a change to that screen is not yours.

**F3. A second held change of a record, rejected, tells its sender again (A-2).** `orderOrAlertNotApplied` and `flagChangeNotApplied` skip the notice when any notice of the record exists, read or not. Skip only when an unread one does (`read_at is null`): a person who read the first notice and tried again is told again, and an order and its void rejected together still give one notice. Probe: `probes-a/rev-i1b-holds.test.ts` case 3. Cases for an order, an alert and a flag change.

**F4. A void's movement goes on its dispense's outing (A-4 and question 1).** Design 5.2 ("Which outing a movement is on") finds team stock's outing by "the outings the order's author is a member of whose window holds the order's time". The void's movement is found by the voider (`recordedBy: s.actor.authorId`, `order.ts` near line 456, which `writeMovement` uses for team stock's `on`) at the void's own time, so a void by someone else, or one sent on a later day, lands on another outing than the dispense it reverses, or on none, and both outings' record of what they used is wrong. For a bag the design's words find the outing at the movement's time, which has the same effect for a void sent on a later day. The rule from now on: a void's movement is on the outing its order's dispense movement is on (that row's `outing_id`, null when it has none), whoever voids it and whenever, for a bag and for team stock, a held void accepted later included. The void's `recorded_by` stays the voider. Its `count_absorbed`, if any, keeps today's rule (the server's act, found at its receipt). Tests: a void by another member at team stock; a void of a bag's order sent at a time whose window holds another outing; and A-4's case, two outings taking the bag whose windows both hold the order's time, the order naming the one `outingOf` would not pick, asserting the dispense's and the void's `outing_id`. Mirror it in the test server, with the same cases. Give the coordinator the words for 5.2.

**F5. The tests review A found missing (A-5 to A-9).** Each case named in the review, each with its bite from `{{S}}/p6/review-i1b/mut/` or `probes-a/mutations-run1/`:
- A-5: a `not_carried` mark, then a dispense dated before it, arriving after: the dispense and its `count_absorbed` both written, the balance unchanged;
- A-6: in the D146 describe, the other team's `bagMinimumsOn` set the opposite way, and this team's alert following its own settings;
- A-7: the probe's case in `sync-orders-read.test.ts`, a sender with a CHW credential sent back what the records read shows her;
- A-8: an order of an item at a non-Medical version whose head is Medical, flagged by the order's version; an item renamed since to a word an allergy of the patient matches, flagged by the head's name;
- A-9: `stock_movements.clock_verified` of the dispense and of the void, in the existing unverified-clock case.

### The cards: the phone and its test server (review B)

REVIEW-B-CARDS

### What the reviews raised that stays

- Review A's question 2 (a count between an order and its void) changes nothing in this round. Which rule is right depends on why the order was voided: for an order never given, the count already held the item and the void adds it again; for the commonest void, a line charted on the wrong patient (PL-35) and charted again on the right one, the count already lacked the item and the void and the new order cancel out, which absorbing the void by its order's time would break. The coordinator writes it as a decision row with today's rule as the default; build nothing for it, and leave `absorbs`'s arguments as they are.
- Review A's question 3 (a Program Admin's void of another member's order, in a team whose only reviewer is that admin, waits for good) and question 4 (a team whose reviewers all lack a Medical credential can't decide a treatment item's held order) are decision rows the coordinator writes at landing; build nothing for them.
- Question 5 is I2's (its brief holds it). Question 6 (an override reason is read by every reader of the order) stays as designed. Question 7 (`alertKind`) is the coordinator's wording.

### Rules for this round

- Each card's commit says which finding it closes. A card you find wrong, or one that can't be built as written, gets the nearest thing that keeps its intent, with your evidence in the report.
- Don't widen a card. A defect you find outside the cards goes in the report as a finding, with a probe.
- `pnpm contract:generate` after a change that reaches the contract; commit what it writes.
- No migration changes what is merged: I1b's migrations are not on the PR yet, so a change to one of I1b's own is allowed, but say so in the commit and the report.

### Files

Yours:
- I1b's files: `services/api/src/sync/entities/order.ts` and `alert.ts`, `services/api/src/sync/{apply,review,read-rules}.ts` as I1b changed them, `services/api/src/inventory/movements.ts`, and their tests in `services/api/test/`;
- `services/api/src/sync/review.ts`'s `flagChangeNotApplied` (F2, F3), with new cases in phase 5's `services/api/test/sync-flag-change.test.ts`;
- `apps/mobile/lib/sync/**` as I1b changed it, `apps/mobile/lib/features/sync/sync_labels.dart` and its test, and the test server and its tests (`apps/mobile/test/sync/**`);
- `apps/portal/src/lib/labels.ts` and the portal's other records over `ChangeEntity` (F1), with their unit tests;
- the generated contract, if it changes.

Not yours:
- I1a's files (`db/migrations/0027` to `0031`, the vector files, `services/api/src/{inventory,orders,alerts}/rules.ts` and the phone's `rules.dart`): a change one needs goes in your report;
- every screen and page but F1's labels;
- `apps/mobile/lib/design/**` and `apps/mobile/test/design/**` (the ring's);
- `db/seed/**`, `.github/**` and `tools/**`;
- the shared test helpers;
- every document. The design's stale lines go in your report, with their section and words, for the coordinator.

### Report

Follow the common report's shape. Add a table, one row per review finding and question, saying what closed it (commit, test, bite) or why it stays. Add the lines the coordinator must put in later units' cards (I2's writers of movements, I3's screens).
