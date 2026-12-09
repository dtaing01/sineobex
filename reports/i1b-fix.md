# I1b-fix report (phase 6, the fix round of I1b's two reviews)

Worktree `/home/user/sineobex/.claude/worktrees/p6-i1b`, branch `p6/i1b`, base `41699dfbea529de7f3fa2e09ab5f0b5780aa9edc`
(I1b's twelve commits rebased onto I1a's landed head 78e2d1b). Backup: `claude/p6-wip-i1b-rebased`.
Bites: `<scratch>/p6/i1b-fix/bites.json`.

Status: done. The twelve cards are built (F1 to F5, G1 to G7), each closing its finding with tests
that fail without its rule; every bite of the bites file bites at the head; the whole suites pass
under the lock. One defect found outside the cards (N-1) is reported with its probe, not fixed.

## Before any card: the rebase

On 41699df, one file at a time, every file the brief names passes, so no fix to I1b's code for the rebase was needed:
- API: `test/sync-orders.test.ts` 26/26, `sync-orders-read.test.ts` 26/26, `sync-patient-alerts.test.ts` 11/11,
  `inventory-movements.test.ts` 15/15, `allergy-check.test.ts` 56/56 (each exit 0).
- Phone: `test/sync/fake_parity_test.dart` 235 pass, `test/orders/allergy_check_test.dart` 5 pass (each exit 0).

## Commits

- `c05213a` Name an order and a patient alert on the portal, so it typechecks again (F1, A-3)
- `534eda7` Hold a change behind its sender's own create only while that create waits, in its team (G1, B-3)
- `df9f114` Tell every rejected held change's sender, and again after a read (F2, A-1; F3, A-2; the first part of G5)
- `4eadaeb` Put an order's void on the outing its dispense is on (F4, A-4 and question 1)
- `5fbfd31` Hold the outing a late void's count_absorbed is found on (F4, the rest of A-4)
- `d829ca8` Hold the five ledger and order rules no test held (F5, A-5 to A-9)
- `e7ba404` Keep a team on a visit and a note in the test server (G2, B-1)
- `4e9c8f8` Read a visit's and a note's team only as their create stamps it (G2: drops an unbitten extra rule of `e7ba404`)
- `0019815` Read an order and an alert at their row's version and times in the test server (G3, B-2)
- `dd49f62` Date a record's row by its create's write alone in the test server (G3: makes the create's stamp bite)
- `d153686` Hold the nine test server rules no parity case bit, with the API's twins (G4, B-7)
- `591c0c6` Name four parity cases as their API twins, and pin each order's receipt instant in the API (G5's rest, B-6)
- `d860754` Decide a held change in the test server as the decide route does (G6, B-4)
- `a9bc996` Say in the test server's header the reads and routes it does not serve (G7, B-5)
- `2c30207` Reflow the movement writer's doc comment that F4's edit left with a short line (F4; comment only)

## Cards

### F1 (A-3): the portal names an order and a patient alert — done

- `apps/portal/src/lib/labels.ts`: `SYNC_ENTITY` (a total record over `ChangeEntity`) gains `encounter_order: 'order'`
  and `patient_alert: 'patient alert'`, the phone's words (`sync_labels.dart`: Order, Patient alert). It is the only total
  record or switch over `ChangeEntity` in `apps/portal/src`: the review queue page reads nouns through
  `syncEntityNoun`/`syncEntityLabel`; `encounters.ts`'s `madeAtText` switch is over a visit's made-at kinds with a
  default ("A record"), not over `ChangeEntity`.
- Test: new `apps/portal/src/lib/labels.test.ts` reads `ChangeEntity`'s enum from the generated contract at run time
  and asks every entity to be named in words (so the next entity a phone can send fails here as the typecheck does), and
  names the two new ones ("New order", "Patient alert: …" as the queue builds them).
- Bites: `f1-portal-order-noun`, `f1-portal-alert-noun` (each puts the code back as the noun): both bite.
- Checks at the commit: root lint 0, format:check 0, typecheck 0 (the portal's typecheck was the red one).

### G1 (B-3): a change waits behind its sender's own create only while that create waits, in its team — done

- `apps/mobile/test/sync/fake_server.dart` `_heldCreate(userId, c, rules, teamId)`: skips a create a reviewer rejected
  (`rejectedHeld`), reads the change's team (`actor.teamId` at a push, `heldInTeam[changeId]` at an accept, as the
  review's patch had it), and compares both record IDs lowercased (a quarantine item's `record_id` is a uuid column).
  Its doc comment says so, naming apply.ts heldCreate.
- API twins (the API already held the rule; each new case passes on it and fails when the rule is taken out):
  - "a change naming its sender’s own create a reviewer rejected is refused stale_reference, not held" in
    `sync-orders.test.ts` (a note and an order held for permission; while they wait, an order naming the note in capitals
    and a void of the order in capitals wait with them; both rejected; then an order naming the note is refused
    `encounter_note_missing` and a void of the order `record_missing`, nothing held, nothing written, no movement),
    `sync-patient-alerts.test.ts` (a patient and an alert; an alert naming the patient and an end of the alert, in
    capitals, wait; both rejected; then `patient_missing` and `record_missing`), and `sync.test.ts`'s "permission and
    quarantine" (a patient; a visit naming it in capitals waits; rejected; then `patient_missing`), the only case added
    to phase 3's file.
  - "a change naming its sender’s own create held in another team is refused stale_reference, not held" in
    `sync-orders.test.ts`'s "on a connection that bypasses row-level security": Kim, a member of both teams with no
    credential, has a Medical note held at the gate in the other team; her mapped order here naming it is refused
    `encounter_note_missing`, nothing held. It is the case that holds heldCreate's `team_id = ${actor.teamId}`.
- Parity: the review's seven probe cases are these four cases under the same names (the three rejected cases carry the
  three capitals cases as their waiting part; the other-team case is the fourth probe): top level (the visit), the
  orders group (the order and the other-team case), the patient alerts group. Before the fix all four failed on an
  assertion (the three on the capitals part: refused where the API holds; the other-team one held where the API
  refuses); after it they pass, and `test/sync/` passes whole (590).
- Bites (run by script, all bite on an assertion): `g1-api-pending-order`, `g1-api-pending-alert`,
  `g1-api-pending-visit` (apply.ts heldCreate without `status = 'pending'`, one per entity's file), `g1-api-team`
  (without `team_id = ${actor.teamId}`: the bypass case), `g1-fake-rejected`, `g1-fake-team`, `g1-fake-case` (each of
  the fake's three conditions).
- Departure: the brief named "the seven probe cases as parity cases"; they are four cases, since each capitals probe is
  the waiting half of its entity's rejected case on both sides (the API's capitals cases are about stored IDs and left
  as they are). The visit's capitals probe's natural twin would have been `sync-patients.test.ts`'s capitals case, a file
  not mine; it sits in the `sync.test.ts` case instead.

### F2 (A-1): a held change rejected while its patient is off the chart tells its sender — done (`df9f114`)

- `services/api/src/sync/review.ts`: `orderOrAlertNotApplied` and phase 5's `flagChangeNotApplied` both write their notice
  through a new `notApplied(tx, teamId, item, kind, patientId)`, naming the patient `patientOnChart` finds (the queue's
  `patientOfItem`, when the team's chart holds them), else none. The early return for an alert (`if (!patient && item.entity
  === 'patient_alert') return;`) and the flag change's (`if (!patient) return null`) are gone: a held alert or end, or a
  held flag change, rejected while its patient's own create waits or after it was rejected, or naming another team's
  patient, now tells its sender with `patient_id` null, as an order at a visit with no patient already did. A flag
  change's refused accept still tells nobody when no patient is on the chart: `flagChangeNotApplied` writes, returns null,
  and the caller's `throw refused` rolls the notice back (`if (!patientId) throw refused;`), so the reject that follows tells.
- `services/api/src/sync/schemas.ts`: `Notice.patientId`'s description says a patient the team's chart does not hold is
  named as none though the notice is still sent (an order at a visit with no patient, a patient whose own create was held
  and rejected or still waits, a void or an end of a record the server never had); the contract regenerated
  (`packages/contract/openapi.json`, `src/generated/api.ts`, `apps/mobile/lib/api/generated/api.dart`).
- `apps/mobile/lib/sync/local_store.dart`: the three notice kinds' doc comments say the same (comments only).
- Test server (`fake_server.dart`): `_flagChangeNotApplied(userId, c, {refusedAccept})` and `_orderOrAlertNotApplied`
  name `_patientOnChart(named, teamId)` or none, through `_notApplied` (F3); a refused accept (`acceptHeld`'s refusal
  path passes `refusedAccept: true`) tells only of a patient on the chart, as the API's rollback does.
- Tests (each new or changed API case has a parity case of the same name):
  - `sync-patient-alerts.test.ts` "a held alert rejected while its patient’s create still waits tells its sender, naming no
    patient, and the patient accepted after adds nothing" (review A's probe case 1);
  - `sync-orders-read.test.ts` "tells the sender of a rejected end, naming its alert’s patient, stored or held, and no
    patient for an end of no alert" (was "... and no one for an end of no alert"); and the bypass case "reads a held void’s
    order, and a rejected alert’s patient, in the team only" (the other team's patient is named as none);
  - `sync-flag-change.test.ts` (phase 5's gap): "a held patient create and its held risk level, both rejected, in either
    order: both rejects succeed, and the risk level’s sender is told, naming no patient" (was "... and nobody is told"),
    "a held change naming another team’s patient, rejected, tells its sender, naming no patient", and "a held risk level
    whose patient’s create was rejected: its accept is refused and tells nobody, and its reject tells its sender, naming no
    patient".
- Bites (run by script, `bites-f2f3.log`, each bites on an assertion): `f2-api-alert-no-patient` (the alert's early return
  put back: 3 cases fail), `f2-api-flag-no-patient` (the flag change's: 3 fail), `f2-api-flag-refused-accept` (the refused
  accept no longer rolled back: 1 fails), `f2-fake-alert-no-patient`, `f2-fake-flag-no-patient`,
  `f2-fake-flag-refused-accept` (the test server's three).
- What Needs attention shows for the three notices with no patient (read at `df9f114`; the screen is not mine):
  `ServerNotices.sync` (`apps/mobile/lib/patients/patient_providers.dart` 305-345, the filing at 334) files a server notice under the patient
  of the record the phone holds (`_patientOf`: an order's is its visit's, by `patientVia`; an alert's and a flag change's
  their own), else under the one the notice names (`_named`). The card's button (`_opener`,
  `needs_attention_screen.dart` 229-239) exists only when that gives a patient. So:
  - `order_not_applied` and `patient_alert_not_applied` with no patient, on a phone that no longer holds the record (the
    person's other phone, or after a sign-out erased it): no Open button, only **Got it**; the words are `noticeLabel`'s
    catch-all, "Something changed after it synced.", since `sync_labels.dart` has no sentence for either kind yet (I4's
    8.8 row: "the sentences of the `order_flagged`, `order_not_applied` and `patient_alert_not_applied` notices, the last
    two opening the chart they name"). With a patient (named, or the record held), **Open the chart** and the same
    catch-all words.
  - `flag_change_not_applied` with no patient and the record not held: no Open button, only **Got it**, under words that
    say "Open the patient to set it again." (or "... to clear it again.", "... to mark it again.", "... to check their
    flags."): they ask for a button the card no longer offers. On the sending phone, which usually still holds the flag
    change's record, the card is filed under that record's patient and offers **Open patient**, which for a patient whose
    own create was rejected opens a chart the server never took.
  - What a later unit's words must cover (I4-needs-attention for the order's and the alert's, and the coordinator's
    choice for phase 5's flag words, since `sync_labels.dart`'s flag sentences are phase 5's): a not-applied notice with no
    patient to open says what was not applied without sending the person to a chart, e.g. "An order you gave wasn’t
    applied. Tell a Program Admin if it should be." and "A patient alert you added wasn’t applied.", and the flag's "Open
    the patient to …" only when the card offers **Open patient**; and an Open button only when the phone can open that
    chart. Not built here: the brief keeps every screen but F1's labels out of this round.

### F3 (A-2): a later held change of a record, rejected, tells its sender again — done, with a departure (`df9f114`)

- `review.ts` `notApplied`: the notice is skipped only when its sender holds one of the same kind and record that is
  unread, or one written since this change was held, read or not (`n.read_at is null or n.created_at >= (select
  q.received_at from sineobex.quarantine_items q where q.id = ${item.id} and q.team_id = ${teamId})`; both times on the
  database's clock: `received_at` is `clock_timestamp()` at the hold, `created_at` the notice transaction's `now()`).
  Every not-applied notice of these three kinds goes through it.
- Test server: `_notApplied(changeId, userId, kind, entity, recordId, patientId)` skips on an unread notice, or one
  written since the change was held, told by the notices list's length at the hold (`_noticesAtHold`, set in `_hold`)
  rather than by a clock tests stop.
- Departure from the card (which said: skip only when an unread one exists). The unread test alone would tell twice for a
  flag change refused at its accept, read, then rejected: phase 5's case "refused at its accept: told once, logged on the
  patient, and the reject after it tells nobody again" holds once per change, as sign-offs do (D104's notices). The
  since-held clause keeps that case at one notice, read or not, and keeps an order and its void, held together and
  rejected one after the other with the first notice read between, at one notice; a change held after the sender read the
  last notice is told of again, which is what A-2 asks. Evidence: the extended phase 5 case now reads the notice between
  the refused accept and the reject, and still expects one; without the clause it fails (bite `f3-api-since-held`).
- Tests (API and parity, the same names): `sync-orders-read.test.ts` "tells the sender of a void or an end held after they
  read the notice of the same record, and nothing more while one is unread or of a change held before it" (review A's probe
  case 3: an order and an alert, Ty's void and Kai's end each rejected twice unread, then once after a read; and Kai's order
  and void held together); `sync-flag-change.test.ts` "a change held after its sender read the notice of the same record is
  told of again; nothing more while one is unread" (a flag change's mark), and "refused at its accept: told once, logged on
  the patient, and the reject after it tells nobody again, read or not" (renamed, the read added).
- Bites (by script, each on an assertion): `f3-api-told-again` (a read notice stops the next again: 2 cases fail),
  `f3-api-since-held` (the since-held clause made never true: 2 fail), `f3-fake-told-again`, `f3-fake-since-held`.
- G5's first part, in the same commit: review B's 8475 ("reads a rejected alert’s patient in the team only: naming another
  team’s, it tells no one") now carries its API twin's name, `sync-orders-read.test.ts`'s "reads a held void’s order, and
  a rejected alert’s patient, in the team only", with a comment saying it holds the alert's half (the void's is the review
  queue's, which the test server does not keep). The brief said this commit renamed 8419; it renamed 8475, and 8419 is
  left to G5's rest (below).

### F4 (A-4, question 1): a void is on its dispense's outing — done (`4eadaeb`, `5fbfd31`)

- `services/api/src/inventory/movements.ts` `writeMovement`: a void's outing is `dispenseOuting(tx, teamId, orderId)`,
  the `outing_id` of its order's dispense row (none when the dispense is on none), whoever voids it and whenever, a held
  void accepted later included; every other movement still finds its outing by `outingFor`. The void stays recorded by
  the voider; its `count_absorbed`, when one follows, keeps today's rule: dated by the void's receipt and found on an
  outing at that time, by the bag or, at team stock, by the voider's outings, the order's named outing choosing among
  them. `MovementInput.namedOuting`'s doc, the writer's doc and `order.ts`'s `afterWrite` comment say so.
- The new read names its team (`where team_id = ${teamId} and order_id = ... and reason = 'dispense'`). No bypass case
  can tell it from one without the team: an order's ID is `encounter_orders`' primary key (0029), so no other team holds
  a dispense under it, and 0028 keeps one dispense per (team, order). Said here instead of a case.
- Tests (`sync-orders.test.ts`, describe "the outing an order’s movements are on", every time built from the harness's
  clock): "puts a dispense on the outing its order names when two take its bag at its time, and its void with it" (A-4's
  case: two runs take the bag, both windows hold 30 hours past today's midnight, the order names tomorrow's, which
  `outingOf` would not pick; the dispense, the void and the order's row are on it, and an unnamed order beside it on
  today's); "puts a void sent when another outing’s window holds its time on its dispense’s outing" (the void at 40
  hours, which only tomorrow's window holds); "puts a void by another member, held and accepted, on its dispense’s
  outing at team stock, recorded by the voider" (question 1: Lou alone on today's run, Kim's held void accepted);
  "finds a late void’s count_absorbed at its receipt, on the outing its order names when two hold that time" (a held
  void absorbed by a count after its time, its hold time set inside both windows as `sync-signoffs.test.ts` sets one).
  The two void cases failed before the rule on their assertions (the void on tomorrow's run, and on none).
- Bites (by script, `bites-f4.log`: 3 run, 3 bite, each on an assertion): `f4-api-void-dispense-outing` (the void found
  as before: 2 cases fail), `f4-api-dispense-named-outing` (A-4's dispense line `namedOuting: null`: 2 fail),
  `f4-api-void-named-outing` (A-4's void line `namedOuting: null`: the count_absorbed case fails). Before F4 the void
  line was the void's own outing; after it, it reaches only the count_absorbed, hence the fourth case.
- Departure: the test server mirrors none of it. It holds no outings until the field bundle brings them (its header,
  6.3), so its every movement is on none, a void on its dispense's none; no phone reads a movement's outing (nothing of
  stock is in any answer, 6.1), so no phone can see the change and no parity case can be built. Its header now says
  what it mirrors when outings come (a dispense on the one `outingOf` picks, its void on the dispense's, a
  `count_absorbed` found at its receipt, an alert on its opener's, each with its API case's twin), and the line for I2's
  card below asks for it.
- Words for 5.2 (the coordinator's; "Which outing a movement is on", after "An order given during a run and synced after
  the run ended is still on it."): "A void is on the outing its order's dispense is on, whoever voids it and whenever, a
  held void a Program Admin accepts later included, so an outing's record of what it used holds both or neither. A
  `count_absorbed` row is the server's own act: it is dated by the receipt of the movement it follows and found on an
  outing at that time, by the bag, or for team stock by the outings of whoever sent that movement, the order's
  `outingId` choosing among them." The stale line is 5.2's "For team stock, the outings the order's author is a member
  of whose window holds the order's time", which says nothing of a void (the code found a void's by the voider, which
  question 1 asked about).

### F5 (A-5 to A-9): the tests review A found missing — done (`d829ca8`)

Tests only; each rule was already built. Each case failed on its assertion under review A's mutation of
its rule (`mut/mutations.json`, each `old` still found once at 41699df), run by script (`bites-f5.log`:
7 run, 7 bite).
- A-5, `inventory-movements.test.ts` "follows a dispense dated before a not carried mark with the count
  that already held it": a count of 3, the line marked not carried (−3, counted 0, a note), then a dispense
  dated before the mark arriving after it: the dispense at its own time and its `count_absorbed` (+1) at its
  receipt, the line left at 0, not carried, nothing open. Bite `f5-not-carried-absorbs`.
- A-6, the D146 describe, "reads a bag’s minimum by its own team’s settings, another team’s set the other
  way, with row-level security out of the way": on the bypass connection, a bag with a minimum of 5 and a
  count of 2 opens its reminder while the other team's settings (written after this team's) count none;
  then the other team turns its minimums on and this team turns its own off (this team's written last),
  and the next movement closes the reminder. A read that took whichever team's settings row came first
  takes the other team's in one of the two steps whichever order the database returns them in; at
  41699df's schema it was the second step that failed (bite `f5-minimum-team`, "expected { opened: [],
  closed: ['below_minimum'] }"). The case restores this team's minimums in its `finally`.
- A-7, `sync-orders-read.test.ts` "sends a CHW credential nothing of a treatment item’s voided order when
  its held void is taken into history": review A's probe, as the probe wrote it (without its
  `console.log`), in the "a voided order" describe. Bite `f5-sender-credential`.
- A-8, `sync-orders.test.ts` "flags by the item’s Medical mark at the order’s version, not as the team
  holds it now" (an item marked Medical at version 2: Kim, credential none, ordering it at version 1 is not
  flagged, at version 2 is flagged `needs_medical_credential`), and "checks allergies by the item’s name as
  the team holds it now: renamed since to a word an allergy matches, the order is flagged" (an item renamed
  from "pain tablets" to "ibuprofen tablets" after the phone's copy; the patient allergic to Ibuprofen; the
  order at version 1 with no override is flagged `allergy_unchecked`). Both names are in the file's PHI
  scan. Bites `f5-flags-ordered-medical`, `f5-allergy-head-name`.
- A-9, the PL-30 case: each order is voided by its author, the believed one's void sent with an unverified
  clock and the unverified one's with a verified clock, and each movement's `clock_verified` is asserted:
  the dispense its order's change's, the void its own. Bites `f5-dispense-clock` (review A's) and
  `f5-void-clock` (the void's line, `clockVerified: s.change.clockVerified` → `true`).
- The commit says no phone sees any of it. That is true of A-5, A-6, A-8 and A-9 (stock, flags in the row,
  movement columns: nothing of stock is in an answer, and the flags' answer is phase 6's existing case), but
  not of A-7: the value sent back is a phone's answer. The test server reads the sender's own credential
  there (`_orderRead`: `capabilities[credentialOf(userId)]`), and no parity case holds it: a line for G4's
  kind of work below ("Lines for later units' cards").

### G2 (B-1): the test server keeps a team on a visit and a note — done (`e7ba404`, `4e9c8f8`)

- `apps/mobile/test/sync/fake_server.dart` `_create`: a visit and a note keep the team they were made in,
  `(actor.teamId ?? homeTeam)`, as an order and an alert do; a seed's is the team it names, else the test's own once a
  request has named one (a seed before any request keeps none, as `_inTeam` says). `_inTeam` reads it, so `_exists`
  (every parent), `_set` (the record a set changes) and `_fetch` (the records read) find another team's visit or note
  as none. `e7ba404` also read a visit or a note that keeps no team as the test's own (as a seeded patient is); no test
  held that, and orders and alerts have no such rule, so `4e9c8f8` drops it.
- Every answer that moves, and the API's answer for each (the API reads every parent in the team, `missingParent`,
  before the entity's own checks, and loads a set's record in the team, `set`, before anything else; each entity's
  load names its team, which sync.test.ts's "loads another team’s %s as no record of the team’s, locked or not"
  holds):
  - a create naming their visit: a note, an allergy, a problem, a problem's note, an addendum, a referral, an order (was
    taken, or `encounter_other_patient` for the four that check the visit's patient), and a problem's status set
    naming their visit (was taken): now `stale_reference encounter_missing`, as the API;
  - a create naming their note: a sign-off and a correction (were taken), an order at our visit (was
    `validation note_other_visit`), an addendum at our visit (was already `encounter_note_missing`, through the
    addendum's own note-of-its-visit check): now `stale_reference encounter_note_missing` from the parent check, as
    the API;
  - a set of their visit's summary or their note's answer (was taken): now `stale_reference record_missing`, as the
    API;
  - the records read of their visit or note (was sent): now missing, nothing logged, as the API.
  No other phone test's answer moved: the 48 phone test files that use the test server (1,318 tests) pass with the
  change. Not moved, and why: a held order's patient (`_patientOfHeldOrder`) reads the order's visit without its team
  where 0029 reads it in the team, but the patient it finds then goes through `_patientOnChart`, which checks the
  patient's team, and a visit's patient is always its own team's, so no notice can differ; left as it is, with no rule
  added that no test could hold.
- Parity cases, each named as the API's (each failed before the fix on its assertion: their visit's set and sign-off
  taken, their visit and note read, the order taken and `note_other_visit`):
  - orders group: "finds nothing of another team’s by its ID: their item, bag, category, bundle, map, outing, visit or
    note", the twin of `sync-orders.test.ts`'s bypass case, whose name and changes now include their note (an order at
    our visit with our map naming their note: `encounter_note_missing`); the API case passes as it was (the rule was
    the API's already). The probe's two cases are its last two changes, with nothing written for either.
  - a new top-level group, "another team’s chart", the twins of `sync.test.ts`'s cases in "the API’s own team filter":
    "loads another team’s encounter as no record of the team’s, locked or not" and "… encounter_note …" (every kind of
    change naming their visit or their note as a parent, and a set of either; nothing written, theirs as it was), "a
    push changes nothing of another team’s chart: a set of their records, a void of their order, an end of their alert
    and a sign-off of their note are stale references", and "the records read fetches none of another team’s records:
    each is missing, and nothing is logged" (their patient, visit, note, order and alert).
- Header: the orders paragraph now says another team's visit or note, as an order's parents, is missing; the alerts
  paragraph says which records keep their team here (a patient, a visit, a note, a flag change, an order and an alert)
  and lists as not mirrored the team of a problem and of what hangs off a note (a sign-off, an addendum, a correction),
  which keep none, so another team's is found where the API finds none. `_exists`, `_inTeam` and `_fetch` say the same.
- Bites (by script, `bites-g2.log`: 5 run, 5 bite, each on an assertion): `g2-fake-visit-note-team` (no team stamped:
  the group and the orders twin fail), `g2-fake-note-team` and `g2-fake-visit-team` (one of the two stamped: the other's
  cases fail), `g2-api-note-load-team` (the note's unlocked load without its team: the API case fails) and
  `g2-api-visit-parent-team` (`missingParent`'s visit read without its team: the API case fails).
- No change under `services/api/src/sync/**`.

### G3 (B-2): the test server reads an order and an alert at their row's version and times — done (`0019815`, `dd49f62`)

- What the API sends (order.ts and patient-alert.ts `load`, records.ts `snapshot`): `version` the row's (bookkeeping
  adds one at each field write, so one more after the void or the end), `createdAt` its `received_at` (the receipt; a
  held one's hold time) and `updatedAt` its `updated_at`, which the insert dates at its transaction's `now()` (the
  create's, or the accept's of a held one) and `touch_updated_at` moves at each update (the void's or the end's
  transaction). The test server sent version 1 and the read's moment for both times on an order, and the read's moment
  as an alert's `updatedAt`.
- Fix, sending what the API sends rather than naming it not mirrored: `FakeRecord.writtenAt`, when the server last
  wrote the row (set at `_create` with `madeAt`, the create's or the accept's receipt, and at each `_write`, at the
  receipt of the change that writes, `_receiptNow`); one helper, `_rowSnapshot(record, field)`, gives the version
  (`1 +` the field's version), `createdAt` (`storedAt`, the receipt or hold time) and `updatedAt` (`writtenAt`), and
  `_orderShown` and the alert's case of `_asRead` read through it (so a value sent back, through `_fieldForAnswer`, is
  unchanged). `dd49f62` drops the fallback of `updatedAt` to the receipt, which every create's stamp made dead and left
  the stamp unbitten (a created row's receipt and its write are one instant unless it was held).
- Receipts: `_write` now takes the change's receipt instant for every field write (before, only changes that read it
  took one), as every stored change has its own transaction in the API; the 49 phone test files that use the test
  server (1,363 tests) pass with it, so no test leaned on the old allocation.
- Cases, each named as its API twin, each failing on the old test server on its assertion (the read's moment as both
  times):
  - new, `sync-orders-read.test.ts` ("a voided order") and the orders group's "who reads one": "reads an order at its
    row’s version, made when the server received it, with its void": version 1 then 2, `createdAt` the receipt both
    times, `updatedAt` the receipt, then the void's, which the API test reads as the void movement's `received_at` (one
    transaction) and the twin as the void movement's `receivedAt`; the twin reads a minute after each write, so no time
    it checks is the read's own.
  - the alert case "reads an alert at its row’s version, made when the server received it, with its end" now checks
    `updatedAt` on both sides: the receipt, then the end's (the API test reads the row's `updated_at`; the twin
    receives the end a minute on and checks that instant).
  - review B's probe (`probes-b/order_read_snapshot_probe_test.dart`) passes on the new test server.
- Header: the orders paragraph says each order is read at its row's version, made at its receipt and updated at its
  last write (`_rowSnapshot`, B-2), where most records here read at version 1, made and updated at the read's moment;
  the alerts paragraph says an alert is read as an order is.
- Bites (by script, `bites-g3.log`: 11 run, 11 bite, each on an assertion): `g3-api-order-version`,
  `g3-api-order-created`, `g3-api-order-updated` (order.ts load) and `g3-api-alert-updated` (patient-alert.ts load);
  `g3-fake-row-version`, `g3-fake-row-created`, `g3-fake-row-updated` (the helper's three lines),
  `g3-fake-written-at-write`, `g3-fake-written-at-create` (the two stamps), `g3-fake-order-snapshot` and
  `g3-fake-alert-snapshot` (each read back on `_readSnapshot`).
- No change under `services/api/src/sync/**`. Left as it was, and reported below (lines for later): every other
  record's read snapshot on the test server (a visit, a problem, a referral, a flag change's `updatedAt`, and so on)
  still sends version 1 or the read's moment where the API sends the row's; no phone code reads a record's own version
  or times today.

### G4 (B-7): the nine test server rules no parity case bit — done (`d153686`)

- Each of the nine now fails a parity case named as the API case that holds the same rule, and where no API case held
  it, a new API case of the same name holds it there. Tests only: no change under `services/api/src/sync/**`, so the
  test server mirrors nothing new. The probe's five cases (`probes-b/unbitten_rules_probe_test.dart`) are in
  `fake_parity_test.dart` as these cases, in the parity file's own helpers:
  1. an order's clock mark stored as sent, and 3. an empty result of an item that takes none stored as none: new on
     both sides, "stores an order’s clock mark as sent, and an empty result of an item that takes none as none"
     (`sync-orders.test.ts`, after the void dating case; no API case held either: the only clock checks sent `true`,
     and the only empty result was a glucose test's, refused).
  2. an order not voided read with its void at version 0: G3's "reads an order at its row’s version, made when the
     server received it, with its void" holds it on both sides already.
  4. a rejected order's patient read through its visit's held create, and 5. a rejected void's through its order's
     held create (0029's `patient_of_change`): new on both sides, "names the patient of a rejected order on a held
     visit, and of a rejected void of a held order, through the held creates" (`sync-orders-read.test.ts`, the review
     queue's cases; Kai and the parity's Dana on the CHW preset, so the visit, the order on it, an order and its void
     are held together; each rejected while what it names waits, both told naming the patient; the order rejected
     after its void tells nothing more). The database case that held 0029's branches
     (`db/test/patient-of-change-team.test.ts`, I1a's) checks the function alone; no API case had a notice of either.
  6. a void dated before a count absorbed: twin of `inventory-movements.test.ts`'s "absorbs a late void by a count
     line of 0, and the pair opens only what a changed minimum calls for" (a count of 6, an order of 1, a count that
     matches the balance as a row of 0, the bag's minimum raised to 9, the void dated before the count: absorbed,
     the line 5 and carried, the reminder opened by the pair's last row). The test server's count is a set-up count
     (`countLine`), where the API case writes a recount; both are counts the absorb rule reads.
  7. `count_absorbed` dated by its receipt: twin of the same file's "follows a dispense dated before a count with the
     count that already held it" (the absorbed row's date the order's receipt; a dispense after the count not
     absorbed).
  8. a void's movement carrying its own change's clock mark (and a dispense its order's): the API's PL-30 case already
     held both (F5's A-9); its twin now sends the same two voids and checks the same marks. The parity's `voiding`
     helper takes `more`, as `order` does.
  9. a count carrying again a line a dispense made: twin of `db/test/stock-movements.test.ts`'s "lists an item again
     at a restock, a receipt or a count, and stops at an item no longer carried" (0028's trigger), each of its eleven
     rows written straight into the test server's ledger as the database case writes them, past the writer, and the
     line read after each.
- Bites (by script, `bites-g4.log`: 15 run, 15 bite, each on an assertion): the nine rules on the test server
  (`g4-fake-order-clock`, `g4-fake-unvoided-field`, `g4-fake-lab-result-empty`, `g4-fake-held-visit-patient`,
  `g4-fake-held-order-visit`, `g4-fake-void-absorbed`, `g4-fake-absorbed-date`, `g4-fake-void-clock`,
  `g4-fake-count-carries`) and the dispense's half of rule 8 (`g4-fake-dispense-clock`); on the API, each rule a new
  API case holds (`g4-api-order-clock`, `g4-api-lab-result-empty` in order.ts; `g4-api-held-visit-patient`,
  `g4-api-held-order-visit`, 0029's two held-create reads, taken out of I1a's migration only for the bite, never
  edited) and rule 2's read (`g4-api-unvoided-field`).
- Checks: the parity orders group (45 cases) and the two API files (65 cases) pass; analyze, prettier, eslint and the
  API's typecheck exit 0.

### G5 (B-6): every parity case of the unit named as its API twin — done (`df9f114` for 8475, `591c0c6` for the rest)

- Review B's five, by the line numbers it gave:
  - 7863 and 8453 (another team's member reads the team's order, the team's alert): each takes `sync.test.ts`'s name, "the
    records read fetches none of another team’s records: each is missing, and nothing is logged", in its entity's group
    (orders, patient alerts), and now checks that nothing is logged (`server.serverAudit` unchanged), as the API case does
    over every entity's records read. The comment over each says the API case is the one over every kind of record.
  - 8419: takes `sync-patient-alerts.test.ts`'s name, "finds nothing of another team’s by its ID: their patient, their
    alert, or an alert under their alert’s ID", with a comment saying it holds two of the three (their patient, their
    alert): the API refuses an alert under their alert's ID by the key (`server_constraint`), which the test server
    answers `record_exists`, not mirrored (its header already says so).
  - 8475: renamed in `df9f114` (F3's entry).
  - 7822 "receives each order of a push at its own instant, its dispense with it": new API case of the same name in
    `sync-orders.test.ts` (two orders of one push: the second received after the first, each dispense at its order's
    receipt), comparing the instants in the database to the microsecond, since two receipts can fall in one millisecond
    and a `Date` holds milliseconds. The parity case's comment now names it. No change to the API: it holds the rule by
    `push.ts` `processOne`'s one transaction a change.
- Bites (by script, `bites-g5.log`: 3 run, 3 bite, each on an assertion):
  - `g5-api-receipt-instant`: a stand-in, as its note says. The rule is the one transaction a change, which no one-line
    change takes out; the bite dates every receipt of an hour alike in `receiptOf` (`date_trunc('hour', now())`), as one
    step for the whole push would, so both orders share a receipt.
  - `g5-fake-receipt-instant`: the test server's next receipt not moved on 1 ms past the last on a still clock (VS6's
    rule): the orders case fails.
  - `g5-fake-missing-unlogged`: the test server logs a read of a record it leaves missing: both renamed cases fail on
    the new check.
- Checks: the three renamed parity cases and the receipt case pass, and so does the API case; analyze, prettier, eslint and
  the API's typecheck exit 0.
- The commit's title counts four: the three renamed here and 7822, which now has an API case of its name.

### G6 (B-4): the test server's decision helpers answer as the decide route does — done (`d860754`)

- `fake_server.dart`: `acceptHeld` and `rejectHeld` find their change through `_heldForDecision`, which fails the
  test with a `StateError` naming the change when the test server holds none under its ID for review: "the test server
  holds no change <id> for review", or, when its receipt is accepted (an accept takes a change out of `quarantine`),
  "<id> already reached the chart". Before, both failed on a null check. A change a reviewer rejected is decided:
  `acceptHeld` throws `ApiException(409, 'already_decided', 'This record was already reviewed.')`, the route's words
  (review.ts `decideQuarantine`), and applies nothing; it applied the change before (the probe's third case).
- `rejectHeld` of a rejected change answers the same 409 and tells nobody again: the card covers both helpers, and the
  route answers a second decision so either way. Of the six files that call the helpers, one case rejected a change
  twice (I1b's "tells the sender of a rejected order or alert, naming its patient, and none for a visit with no
  patient", to show the second reject tells nothing more); it now expects the 409, and the notice count still 1. The
  other five files (flags_test, patient_scenarios_test, needs_attention_patients_test, store_encounters_test,
  fake_reads_test) never decide a change twice or one not held: all six pass, 523 cases (`g6-callers.log`).
- Tests (`fake_parity_test.dart`, after phase 3's "a held change is answered without details"): "a held change
  rejected is decided: accepted or rejected again, it answers already_decided and applies nothing" (the probe's third
  case: the record never on the chart, the change still held and rejected, its receipt not accepted, no notice); and
  "deciding a change the test server never held, or one already on the chart, fails naming it" (the probe's first two).
  Both are the test server's own, as their comment says: the decide route has no parity twin here, and
  `sync.test.ts` holds the route's 409 for a second decision ("a change the person may no longer make goes to
  quarantine; an admin accepts it onto the chart", a reject after an accept). No API case decides a change after a
  reject; the route answers both by one check (`item.status !== 'pending'`).
- Test helpers only: no rule a phone can see changes, and the API is unchanged, so nothing else to mirror.
- Bites (by script, `bites-g6.log`: 4 run, 4 bite, each on an assertion): `g6-fake-accept-rejected` (the accept's
  rejected check taken out: the change is applied), `g6-fake-reject-rejected` (the second reject runs again: both cases
  fail), `g6-fake-unheld-named` (the null check put back), `g6-fake-applied-named` (an applied change named as never
  held).

### G7 (B-5): the test server's header says what it does not serve — done (`a9bc996`)

- The orders paragraph's "Not mirrored" sentence adds, in 6.3's words, `recentVisits` and `/v1/me/counts` (with the
  visit read: "which the fake does not serve and tests script (`scripted_api.dart`), as phase 4's do, the API's own
  tests and the live job holding them"), and "the portal's inventory routes and the push routes (a device's push
  token), which the fake answers with its catch-all 404". The push routes are 7's `PUT`/`DELETE
  /v1/devices/{deviceId}/push-token`; "(a device's push token)" is added so a reader does not take them for the sync
  push, which the test server serves.
- Reflowed: the short line G3 left in the orders paragraph ("(`order.created`, `order.flagged`,") and the one it left
  in the alerts paragraph ("an order is ([_rowSnapshot]); a held alert or"), and a line of the orders paragraph over 120
  columns. Comments only; no test, as the card says.

## Findings table

One row per review finding and question. Each bite named here bit on an assertion when it was run
by script at its card's commit (`bites-<card>.log` in the round's folder), and all 67 bit again,
each on an assertion, in one run of the whole bites file at the round's head (`bites-final.log`).

| Finding | Card | What closed it (commit, tests, bites), or why it stays |
|---|---|---|
| A-1 (minor): a held alert rejected while its patient's create is held tells its sender nothing | F2 | `df9f114`. `review.ts` `notApplied` writes the notice naming the patient `patientOnChart` finds, else none; phase 5's flag change the same, its refused accept still rolled back. Tests (API, each with a parity case of its name): `sync-patient-alerts.test.ts` "a held alert rejected while its patient’s create still waits tells its sender, naming no patient, and the patient accepted after adds nothing"; `sync-orders-read.test.ts` "tells the sender of a rejected end, naming its alert’s patient, stored or held, and no patient for an end of no alert" and "reads a held void’s order, and a rejected alert’s patient, in the team only"; `sync-flag-change.test.ts`'s three. Bites `f2-api-alert-no-patient`, `f2-api-flag-no-patient`, `f2-api-flag-refused-accept`, `f2-fake-alert-no-patient`, `f2-fake-flag-no-patient`, `f2-fake-flag-refused-accept`. What Needs attention shows: F2's entry |
| A-2 (minor): a second held change of a record, rejected, tells nothing | F3 | `df9f114`, with a departure (a notice written since this change was held stops it too, read or not; evidence in F3's entry). Tests: `sync-orders-read.test.ts` "tells the sender of a void or an end held after they read the notice of the same record, and nothing more while one is unread or of a change held before it"; `sync-flag-change.test.ts` "a change held after its sender read the notice of the same record is told of again; nothing more while one is unread" and "refused at its accept: told once, logged on the patient, and the reject after it tells nobody again, read or not"; parity twins. Bites `f3-api-told-again`, `f3-api-since-held`, `f3-fake-told-again`, `f3-fake-since-held` |
| A-3 (blocker): the portal does not typecheck | F1 | `c05213a`. `labels.ts` `SYNC_ENTITY` names both; the new `labels.test.ts` asks every `ChangeEntity` to be named. `pnpm -s typecheck` 0. Bites `f1-portal-order-noun`, `f1-portal-alert-noun` |
| A-4 (minor): no test holds the outing an order names | F4 | `4eadaeb`, `5fbfd31`. The void on its dispense's outing (`movements.ts` `dispenseOuting`), and the four cases of `sync-orders.test.ts`'s "the outing an order’s movements are on". Bites `f4-api-void-dispense-outing`, `f4-api-dispense-named-outing`, `f4-api-void-named-outing`. The test server holds no outings yet: nothing to mirror (a line for I2 below) |
| A-5 (minor): a not carried mark absorbing an earlier-dated dispense | F5 | `d829ca8`. `inventory-movements.test.ts` "follows a dispense dated before a not carried mark with the count that already held it". Bite `f5-not-carried-absorbs` |
| A-6 (minor): a bag's minimum read from its own team's settings | F5 | `d829ca8`. The D146 describe's "reads a bag’s minimum by its own team’s settings, another team’s set the other way, with row-level security out of the way". Bite `f5-minimum-team` |
| A-7 (minor): the value sent back reads the sender's own credential | F5 | `d829ca8`. `sync-orders-read.test.ts` "sends a CHW credential nothing of a treatment item’s voided order when its held void is taken into history". Bite `f5-sender-credential`. The test server's half has no parity case: stays, a line below |
| A-8 (minor): which version of the item the flags and the allergy check read | F5 | `d829ca8`. `sync-orders.test.ts` "flags by the item’s Medical mark at the order’s version, not as the team holds it now" and "checks allergies by the item’s name as the team holds it now: renamed since to a word an allergy matches, the order is flagged". Bites `f5-flags-ordered-medical`, `f5-allergy-head-name` |
| A-9 (minor): a movement's `clock_verified` | F5 | `d829ca8`. The PL-30 case asserts each movement's mark. Bites `f5-dispense-clock`, `f5-void-clock` |
| Q1: a void at team stock found by the voider | F4 | `4eadaeb`: on its dispense's outing, whoever voids it. "puts a void by another member, held and accepted, on its dispense’s outing at team stock, recorded by the voider". Bite `f4-api-void-dispense-outing`. Words for 5.2 in F4's entry |
| Q2: a count between an order and its void | none | Stays, as the brief says: a decision row the coordinator writes, today's rule its default. Nothing built; `absorbs`'s arguments as they were |
| Q3: a Program Admin's void of another's order where they are the only reviewer | none | Stays: a decision row the coordinator writes at landing. Nothing built |
| Q4: no reviewer with a Medical credential for a treatment item's held order | none | Stays: a decision row the coordinator writes at landing. Nothing built |
| Q5: a count's quantity read under the team lock | none | Stays: I2's (its brief holds it); repeated in the lines for I2 below |
| Q6: an override reason read by every reader of the order | none | Stays as designed |
| Q7: `alertKind` for design 9's `kind` | none | Stays: the coordinator's wording (a stale design line below) |
| B-1 (minor): the test server takes an order naming another team's visit or note | G2 | `e7ba404`, `4e9c8f8`. A visit and a note keep their team. Parity group "another team’s chart" (the twins of `sync.test.ts`'s cases in "the API’s own team filter") and the orders group's "finds nothing of another team’s by its ID: their item, bag, category, bundle, map, outing, visit or note" (its API case gained their note). Bites `g2-fake-visit-note-team`, `g2-fake-note-team`, `g2-fake-visit-team`, `g2-api-note-load-team`, `g2-api-visit-parent-team` |
| B-2 (minor): the test server reads an order at version 1, made "now" | G3 | `0019815`, `dd49f62`. `_rowSnapshot` and `FakeRecord.writtenAt`. "reads an order at its row’s version, made when the server received it, with its void" (new on both sides) and the alert's case with `updatedAt`. Bites `g3-api-order-version`, `g3-api-order-created`, `g3-api-order-updated`, `g3-api-alert-updated`, `g3-fake-row-version`, `g3-fake-row-created`, `g3-fake-row-updated`, `g3-fake-written-at-write`, `g3-fake-written-at-create`, `g3-fake-order-snapshot`, `g3-fake-alert-snapshot` |
| B-3 (major): a change held behind its sender's rejected create, another team's, or one named in other capitals | G1 | `534eda7`. Review B's patch in `_heldCreate`, four cases on both sides. Bites `g1-api-pending-order`, `g1-api-pending-alert`, `g1-api-pending-visit`, `g1-api-team`, `g1-fake-rejected`, `g1-fake-team`, `g1-fake-case` |
| B-4 (minor): the decision helpers answer otherwise than the decide route | G6 | `d860754`. `already_decided` for a rejected change, a `StateError` naming an unknown or applied ID. Two parity cases. Bites `g6-fake-accept-rejected`, `g6-fake-reject-rejected`, `g6-fake-unheld-named`, `g6-fake-applied-named`. The route's 409 `already_applied` for a pending item stays unmirrored: N-1 below |
| B-5 (minor): the header leaves out four things 6.3 names | G7 | `a9bc996`. Header only; no test, as the card says |
| B-6 (minor): five parity cases not named as an API case | G5 | `df9f114` (8475), `591c0c6` (7863, 8453, 8419; 7822 with its new API case). Bites `g5-api-receipt-instant` (a stand-in, as its entry says), `g5-fake-receipt-instant`, `g5-fake-missing-unlogged` |
| B-7 (minor): nine test server rules no case bit | G4 | `d153686`. A parity case for each, named as its API twin, and two new API cases. Bites the ten `g4-fake-*`, and `g4-api-order-clock`, `g4-api-lab-result-empty`, `g4-api-unvoided-field`, `g4-api-held-visit-patient`, `g4-api-held-order-visit` |
| Review B's questions | none | It asked none |
| N-1 (found here; minor, pre-existing): the test server's `acceptHeld` applies a handed-over change whose ID the chart already holds | none | Stays: outside the cards. Probe below |

### Findings outside the cards

**N-1 (minor; phase 2's route, phase 3's helper).** A change the chart already holds can be held
again: its push was accepted but the answer never reached the phone, the person is removed, and the
phone hands the change over. The API holds it (`devices.ts`'s hand-over calls `apply.ts`
`quarantine`, which reads no receipt), and so does the test server (its hand-over `_hold`s when no
held item has the ID). The decide route then refuses an accept, 409 `already_applied`, nothing
written (`review.ts` `decideQuarantine`, under PL-36's marker); the test server's `acceptHeld`
applies it. G6's card named the route's three answers but asked only for `already_decided` and the
two `StateError`s, so this stays. No API test holds the route's answer either (`already_applied`
is in no file under `services/api/test`; the rule came with phase 2, `f917d9d`). Probe:
`<scratch>/p6/i1b-fix/probe_already_applied_test.dart`
(run from `apps/mobile` with a copy in `test/sync/`, the copy taken out after; never committed),
its output in `probe-already-applied.log` (exit 1: both cases fail on their assertion, as a probe
of a defect should). Alex's change, pushed and accepted, is handed over signed after his removal;
the test server answers `quarantined` and holds it while its receipt stays `accepted`. Then:
- the same value (the answer lost): `acceptHeld` answers `{status: accepted, serverVersion: 2}` and
  takes the item out of the queue, where the route answers 409 and leaves it pending;
- another value under its ID (PL-36's fault): `acceptHeld` answers `accepted` with
  `details: {outcome: kept_both, reviewId: …}`, so the test server opens a review of two values
  the API never opens, and takes the item out of the queue.
The chart's value stays as the push left it in both. No phone code decides a held change (the
review queue is the portal's), so no phone sees this; a phone test that accepts such a change
learns an answer the API never gives.

## Signatures and shared files the other unit could meet

No public signature changed. What changed in files others use:

- `services/api/src/inventory/movements.ts` (I2's writers of movements, I3's edit): `writeMovement`
  as it was; a `void` movement's outing is now its order's dispense's, found by the module's own
  `dispenseOuting(tx, teamId, orderId)` (its team named), whatever `namedOuting` says, which for a
  void only finds its `count_absorbed`'s. Every other reason finds its outing by `outingFor` as
  before. A void carries its `orderId` (its one writer is `order.ts`).
- `services/api/src/sync/review.ts`: `flagChangeNotApplied` and `orderOrAlertNotApplied` keep their
  signatures; both write through the module's own `notApplied(tx, teamId, item, kind, patientId)`
  and `patientOnChart(tx, teamId, itemId)`. The three not-applied notices now go out with
  `patient_id` null when the team's chart does not hold the patient, and again for a change held
  after the sender read the last one.
- `services/api/src/sync/schemas.ts`: `Notice.patientId`'s description only, and the regenerated
  `packages/contract/openapi.json`, `packages/contract/src/generated/api.ts` and
  `apps/mobile/lib/api/generated/api.dart` (that description, nothing else). A unit that regenerates
  the contract over it gets the same text; a conflict in those files is settled by regenerating.
- `apps/portal/src/lib/labels.ts` (I0-words' and I6's pages read it): `SYNC_ENTITY` gains
  `encounter_order` and `patient_alert`. The new `labels.test.ts` fails for any `ChangeEntity` not
  named there.
- `apps/mobile/lib/sync/local_store.dart`: the three not-applied notice kinds' doc comments only.
- `apps/mobile/test/sync/fake_server.dart` (every phone test that uses the test server, IF-keep's
  screen tests among them if they decide held changes or build another team's chart):
  - `acceptHeld` and `rejectHeld` throw a `StateError` naming a change the test server never held or
    has applied, and `ApiException(409, 'already_decided', 'This record was already reviewed.')` for
    a change a reviewer rejected: `acceptHeld` used to apply it, and a second `rejectHeld` returned
    quietly. Of the six files that call them, one case rejected a change twice and was changed
    (G6's entry); the whole suite passes.
  - A visit and a note keep the team they were made in (a seed's, the one it names or the test's
    own): another team's is missing to a parent check, a set and the records read.
  - `FakeRecord.writtenAt` (new, public): when the server last wrote the row. An order's and an
    alert's read carry the row's version, `createdAt` (the receipt) and `updatedAt` (the last write).
  - Every field write takes its change's own receipt instant (`_receiptNow`).
  - The three not-applied notices as the API sends them (above). `_heldCreate` takes the change's
    team and skips a rejected create; record IDs compared lowercased.
- Test files beyond I1b's own: `services/api/test/sync-flag-change.test.ts` (phase 5's: cases added,
  renamed and extended) and `services/api/test/sync.test.ts` (phase 3's: one case in "permission and
  quarantine").

## Checks

At the round's head `2c30207` unless it says otherwise; `2c30207` changes one doc comment of
`movements.ts` after `a9bc996`. Logs in the round's folder (`final-*.log`, `final2-*.log`).

| Check | Exit | Result |
|---|---|---|
| `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck` | 0, 0, 0 | Prettier: "All matched files use Prettier code style!" (also 0, 0, 0 at `a9bc996`) |
| `node tools/phi-guard.mjs` | 0 | "PHI guard: 1274 files clean" |
| `node tools/card-check.mjs` | 0 | "Task card check: 3 cards clean" |
| `node tools/decisions-check.mjs` | 0 | "372 markers clean, 112 naming their row and 260 by rule" |
| `git diff --check 41699df..HEAD` | 0 | nothing |
| `pnpm contract:generate` (at `a9bc996`) | 0 | no file changed: the contract is current |
| `gitleaks git --redact --exit-code 1 --log-opts="41699df..HEAD" .` | 0 | 15 commits scanned, no leaks (also after each commit, before each backup push) |
| Backup `claude/p6-wip-i1b-rebased` | pushed | at `2c30207` (`git ls-remote`) |
| DB suite, whole, under the lock (at `a9bc996`) | 0 | 28 files, 497 passed, 0 skipped, 0 failed |
| API suite, whole, under the lock (at `a9bc996`) | 0 | 70 files, 2153 passed, 0 skipped, 0 failed (75 s) |
| Portal unit tests, whole (`pnpm -s --filter @sineobex/portal test`) | 0 | 56 files, 603 passed, 0 failed |
| Phone, whole, under the lock: `tool/format_check.sh`, `flutter analyze --fatal-infos`, `flutter test` | 0, 0, 0 | 339 files formatted, 0 changed; "No issues found!"; 4707 passed, 29 skipped, 0 failed (12 min 19 s) |
| `tools/live-sync.sh` under the lock (not asked by the brief; run since F2 and F3 change the notices the API sends a phone) | 0 | five files: 12, 9, 6, 1 and 1 passed, as at I1b |
| Bites, the whole bites file by script (`tools/bites.mjs`, `bites-final.log`) | 0 | "67 bites run, 67 bite, 0 failed; 0 retired"; every test that failed failed on an assertion; the checkout left as committed |
| Probe N-1 (not a check: a defect's probe) | 1 | both cases fail on their assertion, as reported |

## Stale design lines

In `docs/design/phase-6-orders-inventory-alerts.md`, as it is at `41699df`:

- 5.2, "Which outing a movement is on": "For team stock, the outings the order's author is a member
  of whose window holds the order's time." A void is on its dispense's outing, for a bag and for
  team stock, whoever voids it and whenever (A-4, question 1); the words to add are in F4's entry.
- 6.1, "A held order or void": "its sender gets `order_not_applied`, a notice with no text naming the
  order and its visit's patient, as `flag_change_not_applied` names its patient
  (`services/api/src/sync/review.ts` 486-512) ... a visit with no patient names none." Now a patient
  the team's chart does not hold (a visit with none, a patient whose own create was held and
  rejected or still waits) is named as none and the sender still told (A-1); told once while a
  notice of the record is unread or one was written since the change was held, and again for a
  change held after the sender read the last (A-2). The cited lines are stale too:
  `flagChangeNotApplied` is at 648 now, `orderOrAlertNotApplied` at 668, `notApplied` at 691.
- 6.2: "a held alert or end that is rejected leaves its sender `patient_alert_not_applied`, naming
  the alert and its patient, with no text": the patient when the team's chart holds them, else none
  (A-1).
- 6.3, line 568: "`order_not_applied` for a held order or void that is rejected and
  `patient_alert_not_applied` for a held alert or end, each naming its patient;" add "or none when
  the team's chart does not hold them, and told again for a change held after the last was read".
  Its last bullet's "another team's order, alert or bag is missing" can add "visit or note" (B-1).
- DK12, line 184: "Applied: both notices name the patient, as `flag_change_not_applied` does": both
  name the patient the team's chart holds, else none, and `flag_change_not_applied` now names none
  too where it used to tell nobody (A-1).
- The Done when table, line 703: "a reject writes none and leaves `order_not_applied` naming the
  patient; a held alert's reject leaves `patient_alert_not_applied`": "naming the patient, or none
  when the team's chart does not hold them".
- 9, line 656: `patient_alert.created`, `.ended` with details `kind`; the code writes `alertKind`
  (Q7).

## Lines for later units' cards

The brief asked for I2's writers of movements and I3's screens. The design's I3 is push, which
edits `movements.ts` (13.1, wave 6); the screens are I4's and I5's. Lines for each:

- **I2 (writers of movements; I2-fake-reads owns the test server):**
  - Every movement goes through `writeMovement`, one row a statement. A void's outing is its
    dispense's (`dispenseOuting`), not `outingFor`'s: a writer of a void sets `orderId`. A count's
    quantity is read under the team lock `writeMovement` takes, not before (review A's Q5).
  - When the test server holds outings (the field bundle's), mirror 5.2 in its movements: a dispense
    on the outing `outingOf` finds (the order's named one among them), its void on the dispense's
    outing, a `count_absorbed` found at its receipt (by the bag, or at team stock by the sender's
    outings, the order's outing choosing), an alert on its opener's. Each with a parity case named
    as its API twin in `sync-orders.test.ts`: "puts a dispense on the outing its order names when
    two take its bag at its time, and its void with it", "puts a void sent when another outing’s
    window holds its time on its dispense’s outing", "puts a void by another member, held and
    accepted, on its dispense’s outing at team stock, recorded by the voider", "finds a late void’s
    count_absorbed at its receipt, on the outing its order names when two hold that time". The test
    server's header already says so.
  - A read the test server gains sends what the API sends (the row's version and times, as
    `_rowSnapshot` does for an order and an alert since B-2), or says in the header what it leaves
    out; another team's rows are missing, visits and notes included (B-1).
  - A-7's twin: a parity case for "sends a CHW credential nothing of a treatment item’s voided order
    when its held void is taken into history". `_orderRead` reads the sender's own credential
    (`capabilities[credentialOf(userId)]`) and no parity case holds it.
- **I3 (push; edits `movements.ts`):** keep `writeMovement`'s void branch and `dispenseOuting` (F4;
  bite `f4-api-void-dispense-outing`).
- **I4 (the phone's orders; I4-needs-attention):** the sentences of `order_not_applied` and
  `patient_alert_not_applied` must read right with no patient: a card the phone files under no
  patient offers only **Got it** (`needs_attention_screen.dart` `_opener`), so its words say what
  was not applied without sending the person to a chart, e.g. "An order you gave wasn’t applied.
  Tell a Program Admin if it should be." and "A patient alert you added wasn’t applied."; **Open the
  chart** only when the phone can open that chart. A second notice of one record can come after the
  first was read (A-2): `ServerNotices.sync` links a fetched notice only to a local one not yet
  linked, so it is a second card, as A-2 asks; a test can pin it.
- **The coordinator (phase 5's words):** `flag_change_not_applied` with no patient and no record on
  the phone shows "Open the patient to set it again." (or clear, mark, check) under **Got it**
  alone: the words should ask for **Open patient** only when the card offers it (F2's entry).
- **I5 (banners, stock alerts):** nothing of this round reaches its screens; an alert's read carries
  `updatedAt` at its end now, which no phone code reads.

## What I could not do

- Mirror F4 in the test server: it holds no outings until the field bundle brings them (I2), so
  every movement there is on none and no phone reads a movement's outing; there is no case to build.
  Its header says what it mirrors when outings come, and I2's line asks for it.
- A-7's parity twin, every other record's read snapshot on the test server (a visit, a problem, a
  referral, a flag change's `updatedAt`: still version 1 or the read's moment), and N-1: outside the
  cards (F5 is the API's tests, G3 orders and alerts, G6 a rejected item and the two errors). Lines
  above.
- The words Needs attention shows for a notice with no patient: the screen is not mine (F2).
- The design's stale lines: documents are not mine (above).

## Open questions

1. F3's departure: a not-applied notice is skipped while one of the record is unread, or when one
   was written since this change was held, read or not, so phase 5's "refused at its accept: told
   once" stays once. Is that the rule to record (6.1, 6.2, and a D-row), or should a refused accept's
   notice, once read, let the reject tell again?
2. N-1: should the test server's `acceptHeld` answer 409 `already_applied` for a held change whose ID
   the chart holds, with an API case for the route's answer (none today), and in whose card?
3. Words for the three not-applied notices with no patient: I4-needs-attention's for an order and an
   alert; phase 5's flag words are yours to place.
4. The brief's "I3's screens": I read it as the later units' screens (I4, I5) and gave I3 the line its
   edit of `movements.ts` needs. Say if another unit was meant.
