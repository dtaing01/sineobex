# I0-sweep: the API's own team filter (plan risk 13; D5, D146)

Worktree /home/user/sineobex/.claude/worktrees/p6-i0-sweep, branch p6/i0-sweep, from
cefaa341dd2f9cccff57bfff5f34540347a20bfb. Every commit is on the backup branch
origin/claude/p6-wip-i0-sweep (head 1f3102f), each pushed after a clean gitleaks scan of
cefaa34..HEAD (one exception, noted under "What I could not do").

The first run (Nov 27) stopped after 14cd72b, leaving the team threaded through every load's
callers (28 files, uncommitted, untested) but not one load's SQL changed. This run kept that
threading (each call site checked: the caller's team, or the team of a record already loaded under
it), added the team to every load's SQL, swept the rest of services/api/src for reads and writes by
id that left the team to row-level security, and wrote one bypass case per path with its bites.

## Commits

| SHA | Subject |
|---|---|
| 14cd72b | Move the bypass scope into a shared test helper (first run) |
| cfba3d8 | Name the team in every synced entity's load |
| ed05450 | Hold the patient load through a push's set, not an identity correction |
| eb95ee1 | Check a flag change's id against the team's own changes |
| b50d9a4 | Find a phone to wipe among the team's own |
| f95e9ec | Find a push's and a registration's phone among the team's own |
| 100b2e2 | Read and mark a person's notices on the team they are signed in to |
| 0c64458 | Find a field review, and its queue's cursor, among the team's own |
| ca05573 | Find a problem to reverse, decline or merge among the team's own |
| 5660522 | Issue and read ID cards on the issuer's own team |
| a4ab6d0 | Check a create's record IDs against the team's own rows |
| 75009b1 | Ask whether a rejected sign-off is on the team's own chart |
| 1f3102f | Hold the review queue's problem and visit loads on the bypass connection |

## The card: I0-sweep

### What changed

- **The loads** (cfba3d8). `EntityRules.load(tx, teamId, id, lock)` (services/api/src/sync/records.ts)
  takes the team; each of the 14 entities' loads names it in its SQL (`where [x.]team_id = ${teamId}
  and [x.]id = ${id}`): alias, allergy, consent, encounter (`loadEncounter`, its lock now a fragment
  as the other loads have it), id-link, note-addendum, note-correction, note-signoff, note (both
  branches), patient-flag-change, patient (`loadPatient`), problem-note, problem (`loadProblem`),
  referral. A join from the loaded row follows a composite foreign key ((team_id, x) references
  (team_id, id), migrations 0009 to 0024), so it names no team of its own. Every caller passes the
  team: entities/index.ts `missingParent` (its comment now says the reads name the team),
  apply.ts (`set`, `resultFromReceipt`'s `current`, `onRecord`), read-rules.ts `readsRecord`
  (the record's own team), review.ts (`shownChange`, `medicalVisit` now takes the scope,
  `noteChangeShown`, and every load of `fetchRecords`), encounters/{assign,cosign,handoff,queues,
  read,timeline}.ts, patients/{corrections,field-reviews,flags}.ts, and the entities that load
  one another (allergy, note, note-addendum, note-correction, note-signoff, patient and problem
  redirects).
- **flags.ts's id check** (eb95ee1): `setPatientFlag`'s read of the change an id names.
- **requestWipe** (b50d9a4): its lookup.
- **Found by the sweep:**
  - push.ts `push`'s phone lookup, and devices.ts `registerDevice`'s re-registration lookup
    (f95e9ec): a person on two teams could push into one through the phone registered on the other,
    or register that phone here as a retry.
  - review.ts `listNotices` and `markNoticeRead` (100b2e2): a person on two teams was sent the
    other team's notices, which name its notes and patients.
  - field-reviews.ts `decideFieldReview`'s first lookup and `listFieldReviews`'s cursor (0c64458).
  - problems-admin.ts's own `loadProblem` (reverse, decline, merge) and `listReversals`'s cursor
    (ca05573): a Program Admin could decline another team's reversal request.
  - id-links.ts (5660522): `HandshakeInput` gains `teamId` (the issuer's: set by the sync entity
    and the online route), and `idLinkHandshake` reads the patient and checks the link ID within it
    (it used to take its team from the patient row it found by id); the routes' `canonicalOf` takes
    the team; `issueIdLink`'s earlier card names it.
  - patient.ts's consent-ID check and note-correction.ts's record-ID check (a4ab6d0).
  - records.ts `withoutRejectedSignoff`'s "is the sign-off on the chart" subquery (75009b1).

### Tests

All in services/api/test/sync.test.ts, describe "the API’s own team filter, on a connection that
bypasses row-level security" (inside "phase 2 sync: …"), on bypass-scope.ts's connection, with two
teams: Lakeside (ours) and Northgate (theirs), theirs holding one record of every synced entity
(made through sync where a phone makes it). `theirRows()` is a digest of their rows in 15 tables;
`ourEvents(since)` our chain's events. Patient handlers are imported once the app is loaded (see
the open question on the registry's import order).

| Case | Path |
|---|---|
| loads another team’s %s as no record of the team’s, locked or not (×14, it.each over RULES) | every entity's load |
| a push changes nothing of another team’s chart: a set of their records, and a sign-off of their note, are stale references | apply.ts `set` (encounter, patient), `missingParent`'s dispatch (note) |
| the records read fetches none of another team’s records: each is missing, and nothing is logged | `fetchRecords` |
| the review queue reads a held change naming another team’s note as one naming no note: listed, its value hidden | `noteChangeShown` |
| the review queue reads a held change naming another team’s problem or visit as one naming none, for a reviewer who may not see what either could hold | `shownChange`'s problem load, `medicalVisit` |
| a flag’s change id is checked against the team’s own changes: one another team holds is no change of ours | flags.ts id check (422 unknown_flag, as with row-level security on) |
| a remote wipe finds no phone of another team: 404, their phone still active, nothing logged | `requestWipe` |
| a push names a phone of the team: one its person registered on another team is refused, and nothing is written | push.ts phone lookup |
| registering a phone another team holds is refused, even by its own person with its own key | `registerDevice` |
| a person on two teams lists and marks read only the team’s own notices | `listNotices`, `markNoticeRead` |
| field reviews › a decision finds no review of another team: 404, never refused by that review’s keys, nothing logged | `decideFieldReview` lookup |
| field reviews › a cursor naming another team’s review reads as one the team never had: an empty page | `listFieldReviews` cursor |
| problem reversals › a decision on a reversal finds no problem of another team: 404, their request still open, nothing logged | problems-admin `loadProblem` |
| problem reversals › a cursor naming another team’s request reads as one the team never had: an empty page | `listReversals` cursor |
| ID cards › the cards of a patient of another team are not read: 404, nothing logged | id-links `canonicalOf` |
| ID cards › the handshake issues a card on the issuer’s team alone: another team’s patient is missing | handshake's patient lookup |
| ID cards › a card ID another team holds is no card of ours: the key refuses it, as row-level security has it | handshake's `taken`, `issueIdLink`'s earlier card |
| a create’s record IDs › a patient’s consent IDs another team holds are met by the key, as row-level security has it | patient consent-ID check |
| a create’s record IDs › a correction’s ID another team holds is met by the key, which rolls back our note’s change | correction record-ID check |
| a create’s record IDs › an addendum naming a sign-off our reviewer rejected names none, whatever another team holds under its ID | `withoutRejectedSignoff` |

services/api/test/id-links.test.ts: its `handshake` helper gives the input the team it runs in
(`issue` returns `Omit<HandshakeInput, 'teamId'>`); one comment updated. No case changed.

### Bites

Script: <scratch>/p6/i0-sweep/tools/bite.py
(takes the line out, runs the case with `-t`, counts it only when vitest fails on an
AssertionError, restores with git checkout, checks `git diff --quiet`). Specs bites-*.json and logs
in <scratch>/p6/i0-sweep/bites/.
48 bites run, 46 bite; the 2 that did not are explained below the table. "Given the record's own
team" means the call site's team argument replaced by the team of the row the id names, as a call
site that forgot the caller's team would load it.

| Line taken out | Case | Failure |
|---|---|---|
| each entity's load: its `team_id = ${teamId} and` (15: the note's locked and unlocked branches apart) | loads another team’s <entity> | `expected { entity: '<entity>', … } to be null` (all 15) |
| encounter load's team | a push changes nothing … | the set accepted: `expected [ …(2) ] to deeply equal [ [ 'rejected', …(2) ], …(1) ]` |
| patient load's team (ed05450) | a push changes nothing … | `expected [ [ 'rejected', …(2) ], …(2) ] to deeply equal …` |
| note load's team (unlocked) | a push changes nothing … | the sign-off's parent found, its locked load null: the push stops, `expected [ [ 'rejected', …(2) ] ] to deeply equal …` |
| apply.ts `set` given the record's own team | a push changes nothing … | the set accepted |
| `missingParent`'s dispatch given the record's own team | a push changes nothing … | as the note load's |
| referral load's team; encounter load's team | the records read fetches none … | `expected [ { entity: 'referral', …(8) } ] to deeply equal []`, and the encounter's |
| `fetchRecords` given the record's own team | the records read fetches none … | the referral fetched |
| note load's team; `noteChangeShown` given the note's own team | the review queue … note | `expected { …(16) } to match object { field: null, value: null, …(1) }` |
| problem load's team; encounter load's team; `shownChange` and `medicalVisit` given the record's own team | the review queue … problem or visit | the value shown (4 of 4) |
| flags.ts id check's team | a flag’s change id … | `expected [ 409, 'id_taken' ] to deeply equal [ 422, 'unknown_flag' ]` |
| `requestWipe` lookup's team | a remote wipe … | `expected 'went through' to deeply equal [ 404, 'not_found' ]` |
| push.ts phone lookup's team | a push names a phone of the team … | `expected 'went through' to deeply equal [ 409, 'device_not_registered' ]` |
| `registerDevice` lookup's team | registering a phone … | `expected 'went through' to deeply equal [ 409, 'device_exists' ]` |
| `listNotices`'s team; `markNoticeRead`'s team | a person on two teams … | `expected [ Array(1) ] to deeply equal []`; `expected 'went through' …` |
| `decideFieldReview` lookup's team | field reviews › a decision … | `expected [ 403, 'forbidden' ] to deeply equal [ 404, 'not_found' ]` |
| `listFieldReviews` cursor's team | field reviews › a cursor … | `expected [ [ { …(10) } ], null ] to deeply equal [ [], null ]` |
| problems-admin `loadProblem`'s team | problem reversals › a decision … | `expected 'went through' to deeply equal [ 404, 'not_found' ]` |
| `listReversals` cursor's team | problem reversals › a cursor … | `expected [ …(2) ] to deeply equal [ [], null ]` |
| id-links `canonicalOf`'s team | ID cards › the cards … | `expected 'went through' …` |
| handshake's patient lookup's team | ID cards › the handshake … | `expected PostgresError: insert or update on table … to deeply equal { status: 'rejected', …(2) }` |
| handshake's `taken` team | ID cards › a card ID … | the push answered record_exists, not server_constraint |
| `issueIdLink`'s earlier card's team | ID cards › a card ID … | `expected [ 409, 'link_id_taken' ] to match object { code: '23505', …(1) }` |
| consent-ID check's team; correction-ID check's team | a create’s record IDs › … | record_exists answered, not server_constraint (both; run again after 75009b1, still bite) |
| `withoutRejectedSignoff`'s team | a create’s record IDs › an addendum … | `expected [ [ 'rejected', …(2) ] ] to deeply equal [ [ 'accepted', false, undefined ] ]` |

Did not bite (cfba3d8's identity correction case, dropped in ed05450): `correctIdentity` ends with
`loadChart`, whose `canonicalOf` names the team (`current_team_id()`), so another team's patient
was refused there with 404 and the correction rolled back; the case held no line of its own, with
the patient load's team taken out, or with `correctIdentity` given the patient's own team. The
patient load is held by the push's set instead (ed05450, bites).

### Departures from the design, with why

- 13.4 says `fetchRecords` "compares each record's team". Built as: every load it makes names the
  scope's team, so another team's record is missing as one the team lacks. A second comparison in
  `fetchRecords` could not fail any case with the load's team in place, and the load's could not
  with it: neither line would hold a test of its own. The bites show the call site given the
  record's own team fails the case.
- 13.4 lists patients/corrections.ts among the callers with a case. Its loads name the team, but it
  has no case: its final chart read already names the team (above).
- The encounters/ callers (assign, cosign, handoff, queues, read, timeline), `resultFromReceipt`,
  `onRecord` and read-rules.ts pass the team, but none was row-level security's alone: each compares
  the team in code after its load, or loads ids from a query that names the team, or a record's
  same-team parent along a composite key. No bypass case can fail with their argument changed, so
  none is added.
- The sweep found more than 2.3's four places (listed above). Each is fixed in its own commit with
  its case; files beyond 13.4's row: sync/push.ts, patients/id-links.ts, sync/entities/id-link.ts,
  api-test/id-links.test.ts.
- An ID another team holds (a flag change's, a card's, a consent's, a correction's) is now met by
  the insert's key, as with row-level security on, instead of being read: the answers are those
  production gives today (422 or 409 for a flag, server_constraint for a phone's create, an
  integrity error for the desk's card issue).
- No migration was needed.

## Reads and writes by id that still name no team, and why each needs none

From `node tools/scan2.mjs services/api/src` on the final tree
(<scratch>/p6/i0-sweep/scan-final.txt;
statement by statement, so a subquery counts on its own; a join's `a.team_id = b.team_id` is no
team):

- A write by the id of a row this transaction loaded under the team: every entity's `write`
  (alias, allergy, encounter, note, flag change, patient, problem, referral), note-correction's and
  note-signoff's note updates, cosign.ts and attest.ts's note updates, problems-admin's four
  updates, field-reviews' decision update, merges.ts's undo update, roles.ts's updates and
  membership count (after `loadCustomRole`), memberships.ts's updates (after `loadMember` or its
  team-named `existing`), push.ts's phone updates and registerDevice's (after their lookups),
  requestWipe's update.
- A read by ids from rows already read under the team, or along a composite key from one:
  field-reviews' alternates and its alternate by id and review, its locked re-read of the review
  the first lookup found (a review never changes team), problems-admin's history, notes, absorbed
  and originals, note-correction's co-signers and attesters (by the loaded note),
  `signoffOfOther` and problem-note.ts's problem (parents `missingParent` checked under the team),
  duplicates.ts's and merges.ts's cursors (correlated to the outer row's team), merges.ts's
  sync_changes subquery (correlated to a team history row).
- The change being applied, the caller's own: `findReceipt` (each caller checks its user and phone,
  or `changeOwners` first; a phone is one team's), `heldDetails`, both `receivedAtOf`, push.ts's
  held item (after `changeOwners`), settle's seed (the change itself), `createReceivedAt` (an
  accepted create of the team's record).
- A signed phone's own rows (deviceStatus, uploadQuarantine, confirmWiped): the team is the
  phone's, from `device_for_signature`.
- Not team rows, or across teams by design: users, acknowledgements, a person's own memberships
  (me.ts, the last-membership count of a removal), the owner's teams list, `change_owner()`.

## No phone can see this change

With row-level security on, every answer is the same: each read now names the team the
transaction's policy already limits it to. So apps/mobile/test/sync/fake_server.dart needs no change
(none made), and the whole API suite and live-sync pass unchanged (counts below).

## Performance

Scratch database p6sweep_perf (migrated, then 4 teams: 6000 patients, 6000 visits, 6000 notes, 600
problems, 600 referrals; dropped afterwards). `explain (analyze, buffers)`, in
<scratch>/p6/i0-sweep/perf-explain.log:

- Every load with the team is an Index Scan on the table's unique (team_id, id) key
  (encounters_team_id_key, encounter_notes_team_id_key, patients_team_id_id_key,
  problems_team_id_id_key, referrals_team_id_key), both columns in the Index Cond, 3 buffers, one
  row: the same as the primary key's scan without the team. The push's locked encounter load is
  LockRows over that scan; the records read's note load joins on as before.
- As the API runs it (the app role, row-level security on, app.team_id set) the plan is the same,
  the policy a Filter on the one row.
- pgbench, prepared, one client, 20000 loads each, round trip included: encounter 0.043 and 0.047
  ms with the team against 0.042 and 0.043 without; patient 0.055 and 0.042 against 0.033 and
  0.035. A dynamic-SQL loop measured a few microseconds more a load. Nothing measurable against a
  push's or a read's transaction.

## Shared files and signatures the other unit, or later ones, meet

- `EntityRules.load(tx, teamId, id, lock)`; `loadEncounter`, `loadPatient`, `loadProblem(tx, teamId,
  id, lock)`. I1b's two entities implement the load with the team in its SQL, and join the
  per-entity case automatically (it.each over RULES), which then needs one record of each new
  entity in the describe's `chart` (its beforeAll).
- `HandshakeInput.teamId` (patients/id-links.ts).
- `medicalVisit(tx, scope, encounterId)` (review.ts, internal).
- services/api/test/bypass-scope.ts: `bypassRowSecurity(h)` → `{ db, scope(teamId, email,
  { permissions? }), end() }`.
- services/api/test/sync.test.ts's new describe and its helpers (`theirRows`, `ourEvents`,
  `refusal`, `held`, `shownTo`); services/api/test/id-links.test.ts.
- Nothing of I0-split's (.github/, tools/, apps/portal/, CLAUDE.md, docs/setup.md) is touched.

## Checks

| Check | Exit |
|---|---|
| pnpm -s lint && pnpm -s format:check && pnpm -s typecheck | 0, 0, 0 |
| node tools/phi-guard.mjs | 0 (1220 files clean) |
| node tools/card-check.mjs | 0 (3 cards clean) |
| node tools/decisions-check.mjs | 0 (354 markers clean) |
| git diff --check cefaa34..HEAD | 0 |
| gitleaks on cefaa34..HEAD, after each commit | 0 |

Suites, whole, under the lock (ci.lock), at 1f3102f:

| Suite | Exit | Passed | Skipped | Failed |
|---|---|---|---|---|
| pnpm -s --filter @sineobex/db test | 0 | 361 (22 files) | 0 | 0 |
| pnpm -s --filter @sineobex/api test | 0 | 1729 (60 files) | 0 | 0 |
| tools/live-sync.sh (ADMIN_URL set) | 0 | 29 (5 live phone files: 12, 9, 6, 1, 1) | 0 | 0 |

Logs: <scratch>/p6/i0-sweep/suite-db.log,
suite-api.log and suite-live-sync.log beside it. The phone's own suite was not run: no file under
apps/mobile changed, and live-sync ran the phone's live tests against this API.

## Design lines this makes stale (for the coordinator)

- Status table, row I0: I0-sweep landed (when merged), with this report's summary.
- 2.3, risk 13's row: "Every synced entity's load by id, `fetchRecords`, flags.ts's id check and
  `requestWipe` name their team …, tested on phase 5's harness, whose database bypasses row-level
  security (`services/api/test/sync.test.ts` 2259)": the harness is now
  services/api/test/bypass-scope.ts, the cases sync.test.ts's "the API’s own team filter, on a
  connection that bypasses row-level security", and the sweep covered more places (the list
  above).
- 13.4, row I0-sweep: "`api/sync/review.ts` (`fetchRecords` compares each record's team)": its
  loads name the team (departure above); "`api/patients/{corrections,field-reviews,problems-admin}.ts`":
  corrections.ts has no case (second line), problems-admin.ts's load is its own; files to add:
  `api/sync/push.ts`, `api/patients/id-links.ts`, `api/sync/entities/id-link.ts`,
  `api-test/id-links.test.ts`; "each fails with its line taken out" holds for each case (the
  encounters/ callers have none, as above).
- 13.2: services/api/src/sync/push.ts and services/api/src/patients/id-links.ts are I0-sweep's too.
- D151's and D146's wording, and IMPLEMENTATION_PLAN.md section 8 risk 13 ("missing in four
  places"): the sweep found fifteen more reads by id in nine files (the "Found by the sweep"
  list).

## What I could not do

- ca05573 was pushed before its secret scan ran (the shell lacked the tools' PATH); the scan ran
  right after on cefaa34..HEAD and was clean (exit 0). Every later commit went through
  tools/land.sh, which pushes only after a clean scan.
- Nothing else in the unit's scope is left undone.

## Open questions for the coordinator

1. The desk's ID card issue under a link ID another team holds ends in an integrity error (500), as
   it does today with row-level security on (the 2^-122 case the code names). A 409
   `link_id_taken` would need the handshake to catch the primary key's conflict, as it catches the
   token's. Worth a card?
2. The entity registry depends on import order: a module graph entered at a patient handler (a
   test that imports one first) loads `RULES` before the patient's rules
   (sync/entities/patient.ts → patients/charts.ts → … → entities/index.ts), and `RULES.patient` is
   undefined. The app is unaffected today; the bypass cases import the patient handlers once the
   harness has loaded the app. Break the cycle in a later card?
3. `decideFieldReview`'s locked re-read of the review is still by id: gated by the team-named lookup
   before it, which no case could tell apart. Name the team there too, for the scan's sake?
