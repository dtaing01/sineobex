## Your unit: I1b-fix2, a second small round on I1b

I1b (the server's order and alert entities, the movement writer, the read rule, the review queue's
accept and reject for them, the phone's entities and its local step `_v6`, and the test server's
mirror; the design's 13.4, "Second part, I1b") was built in the worktree `p6-i1b` from 6eeb9c4 to 1509c5f
and reviewed through two lenses at 1509c5f. The coordinator rebased it onto 78e2d1b, I1a as it
landed, as 41699df. A first fix round took both reviews' findings, 41699df to 2c30207, and a
verifier read that round and found nothing wrong with it. The coordinator then cherry-picked I1b's
27 commits onto the PR branch's head as pushed (936b75f, which added the build kit's documents and
tools since I1a: `docs/plan/`, `tools/`). That is {{BASE}}, on {{BRANCH}}, and it is the code I1b
lands with; your round lands after it. The reviews' and the first round's line numbers hold there
in I1b's files. You are a new agent: I1b's builder and the first round's agent are gone, and their
reports are {{WORK}}/reports/i1b.md and {{WORK}}/reports/i1b-fix.md. You build two cards the
coordinator chose after the first round, as new commits on top of {{BASE}}:

- H1, a question I1b's builder left open (its report's open question 1);
- N-1, a defect the first round found outside its cards.

Read first:

- the first round's report, {{WORK}}/reports/i1b-fix.md. Read:
  - its entries for F2 and F3 (the not-applied notices), G1 (`_heldCreate`) and G6
    (`_heldForDecision`, `acceptHeld`, `rejectHeld`);
  - its section "Findings outside the cards" (N-1);
- the verification of that round, {{WORK}}/verify-i1b-fix/verify.md;
- N-1's probe, {{WORK}}/i1b-fix/probe_already_applied_test.dart, and its output,
  probe-already-applied.log beside it. It is run from `apps/mobile` with a copy in `test/sync/`,
  and the copy is taken out after; it is never committed;
- I1b's report, {{WORK}}/reports/i1b.md, its open questions;
- the design: 5.5 and 6.2 (patient alerts: who adds and ends one, and who reads one), 6.3 (the test
  server's mirror), and phase 5's rule for a flag change of a hidden flag as the plan's D136 and D137
  record it (`IMPLEMENTATION_PLAN.md`, the D-table).

Each card says what to change and what holds it. Every rule you add gets a test that fails without it,
on an assertion, and a bite in your bites file. A rule on the server that the test server mirrors
changes in both, in the same commit, with the same case on each side (`CLAUDE.md`: the test server
mirrors `services/api/src/sync/**` by hand).

### The cards

**H1. An end of an alert hidden from its sender is held for a reviewer who may read it (I1b's open
question 1).**

What is wrong: `patientAlertRules` (`services/api/src/sync/entities/patient-alert.ts`) has no
`mayChange`, so an end (`ended`) is applied whatever its sender may read. A member who charts but has
no sensitive projection can end a sensitive alert a colleague wrote, by its ID, though `alertShown`
hides that alert from them. A person reaches it: their role loses `patients.view_sensitive` while
their phone is offline, and the phone's copy of the chart still shows the alert with its End. A flag
change is held in that case (D136, D137: `patient-flag-change.ts` `mayChange`, `flagHidden`). From
now on, an alert's end is too.

- The API:
  - add `mayChange: (actor, rec) => alertShown({ userId: actor.authorId, permissions: actor.permissions }, storedAlert(rec))`,
    both from `read-rules.ts` (`patient-flag-change.ts` already imports from it, so the import
    cycle through `entities/index.ts` is one the code has);
  - `apply.ts`'s `set` answers a false one `rejected('permission')`, which a push holds for review;
  - an accept passes it, since an accept's actor carries the whole catalog;
  - the review queue already leaves out a held change a reviewer may not read (`review.ts`, its
    `leftOut`);
  - the alert's author always reads it (CO-18), so their own end still applies;
  - add one sentence to BM-96's marker in `patient-alert.ts`: an end from a sender the alert is
    hidden from is held for a reviewer who may read it, as a hidden flag's change is (D137).
- The test server: in its set path, beside the flag change's check (`fake_server.dart`, the
  `entityFlagChange` condition that reads `_flagHidden`), add
  `if (rules.entity == entityPatientAlert && !_alertShown(actor.userId, actor.permissions, named)) return _rejected('permission');`,
  with a comment naming `patient-alert.ts` `mayChange`. Check that an accept's actor passes it, as
  the API's does.
- Tests, one name on both sides (D52): "an end from a sender a sensitive alert is hidden from is
  held, and applied on a reviewer’s accept".
  - In `services/api/test/sync-patient-alerts.test.ts`, a member whose role charts but lacks
    `patients.view_sensitive` ends a sensitive alert a colleague wrote, by its ID:
    - the end is held (`permission`), nothing is ended and no `patient_alert.ended` is written;
    - the queue leaves it out for a reviewer who may not read the alert and lists it for a Program
      Admin who may;
    - the Program Admin's accept ends it and writes `patient_alert.ended` in the accept's
      transaction.
  - In the same case, the member's end of an alert not marked sensitive applies at once, and so does
    the author's own end of a sensitive alert after their role lost `patients.view_sensitive`.
  - In the test server's alert parity cases, the same case, as far as the test server mirrors it (it
    keeps no review queue to list: 6.3).
- Bites: `mayChange` taken out of `patientAlertRules` (made to answer true) fails the API case on an
  assertion; the test server's condition made never true fails the parity case.
- Words for the coordinator, in your report: the sentence for the design's 6.2 and for BM-96's
  Choice.

**N-1. An accept of a held change the chart already holds is refused on both sides, and a test
holds it (the first round's N-1; phase 2's rule, phase 3's helper).**

What is wrong: a change the chart holds can be held again. Its push was accepted, the answer never
reached the phone, the person was removed, and the phone hands the change over. The API holds it
(`services/api/src/sync/devices.ts`'s hand-over calls `apply.ts` `quarantine`, which reads no
receipt), and so does the test server (its hand-over `_hold`s when no held item has the ID). The
decide route refuses its accept: 409 `already_applied`, "This change already reached the chart.",
nothing written, the item left pending (`review.ts` `decideQuarantine`, under PL-36's marker). Two
things are wrong:

- no API test holds that answer: `already_applied` is in no file under `services/api/test`;
- the test server's `acceptHeld` applies the change instead:
  - with the same value it answers `accepted` and takes the item out of the queue;
  - with another value under the ID (PL-36's fault) it answers `accepted` with
    `details: {outcome: kept_both, …}`, a review the API never opens.

The changes:

- First, show on the API that a hand-over of a change the chart holds is held; the first round read
  it in the code, but no test shows it. If the API answers otherwise, its answer is the rule: the
  case below holds what it does, the test server follows it, and the report says so.
- The API case, in `services/api/test/sync.test.ts` beside its hand-over cases (for instance "removed
  while offline: the phone hands its unsynced work to quarantine, then confirms its wipe"), named
  "an accept of a handed-over change the chart already holds answers already_applied and writes
  nothing":
  - a change is pushed and accepted, its member removed, and the device hands the same change over;
  - the Program Admin's accept answers 409 `already_applied`;
  - the record and its version are unchanged, the accept writes no audit event, and the item is
    still pending;
  - the same holds for another value handed over under the change's ID (PL-36's fault).
- The test server: `acceptHeld` throws
  `ApiException(409, 'already_applied', 'This change already reached the chart.')` for a held
  change whose receipt is `accepted`, applying nothing and leaving it held. The check goes after
  its `already_decided` check, since the route reads the item's status first. Its doc comment names
  the route's check. `_heldForDecision`'s `StateError` for an applied change that is not held stays
  as it is.
- The parity case, with the API case's name, in `fake_parity_test.dart` near G6's two cases: the
  probe's two cases, as one case, now passing.
- Bites: the route's check made never true (`existing?.status === 'accepted'`) fails the API case
  on an assertion; the test server's check made never true fails the parity case.
- Say in your report what the route's reject does with such an item, and whether its sender is then
  told that a change the chart holds wasn't applied (an order's or an alert's notice, a flag
  change's). Change nothing there: it is a finding for the coordinator, with a probe if you can
  show it.

### What the reviews raised that stays

- F3's departure (a notice written since the change was held stops a new one, read or not): the
  coordinator records it as the rule, in the design's 6.1 and 6.2 and a D-row when the phase closes.
  Nothing to build.
- The words of the three not-applied notices with no patient, the flag change's "Open the patient
  to …" sentence included: I4-needs-attention's. Needs attention's screens are being keyed by
  another unit in another worktree.
- F4 in the test server (a movement's outing), A-7's parity twin and every other record's read
  snapshot: lines for I2, which owns the test server's reads.
- BM-91's two cases the verification named (Hangul conjoining jamo against syllables, superscript
  digits against plain ones): the coordinator's words for BM-91.
- I1b's open questions 2 to 4: decision rows the coordinator writes when I1b lands. Its question 5
  goes to I2's brief.

### Rules for this round

- Each card's commit says which finding it closes. A card you find wrong, or one that can't be built
  as written, gets the nearest thing that keeps its intent, with your evidence in the report.
- Don't widen a card. A defect you find outside the cards goes in the report as a finding, with a
  probe.
- Neither card changes a route or a schema: `pnpm contract:generate` must leave the tree as it is.
- No migration changes.

### Files

Yours:

- `services/api/src/sync/entities/patient-alert.ts` (H1's `mayChange` and BM-96's marker);
- `services/api/test/sync-patient-alerts.test.ts` (H1's case);
- `services/api/test/sync.test.ts` (N-1's case only);
- `apps/mobile/test/sync/fake_server.dart` (H1's condition in the set path, `acceptHeld`, and the
  header's lines on either, if it names them);
- `apps/mobile/test/sync/fake_parity_test.dart` (the two parity cases);
- the copies of your report and bites file under `docs/plan/phase-6-orders-inventory-alerts/`.

Not yours:

- every other file under `services/api/src/`. `review.ts` and `apply.ts` already hold both rules:
  read them, change neither;
- every screen and every other file under `apps/mobile/lib/`. IF-keep is keying the screens in
  another worktree;
- `apps/portal/**`;
- the shared test helpers (`services/api/test/harness.ts` and the phone's test helpers other than
  the two files above);
- every migration;
- every document. The design's stale lines and the words for BM-96 go in your report, for the
  coordinator.

### Report

Follow the standing report's shape. Add a table, one row per card, saying what closed it (commit,
test, bite). Add the lines the coordinator must put in later units' briefs, if any. Give the standing
fields when a structured answer is asked for.
