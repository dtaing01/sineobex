# Review A: is the sweep complete, and do its tests hold it? (RA-n)

Worktree: /home/user/sineobex/.claude/worktrees/p6-w1-rev-a, detached at 01410f8, clean at start.

Status: done. Three findings (RA-1 blocker, RA-2 minor, RA-3 minor), four questions. The worktree
was restored with git checkout at the end and is clean at 01410f8; the probes are a patch (below).

Method for the scan: a TypeScript compiler walk over services/api/src (and the packages' SQL the API
calls: packages/presets/src/install.ts, packages/forms/src/install.ts and revision.ts) listed every
postgres.js tagged template, fragment and unsafe string: 465 templates. 58 name no team in their
own text; each was read with its callers. Then every SQL function the API's SQL calls was read in
db/migrations (current_team_id, patient_of_change, patient_candidates, patient_candidates_by_birth,
name_codes, normalize_name, note_is_empty, known_permissions, as_uuid, append_audit,
verify_audit_chain, device_for_signature, change_owner). Scratch tools:
<scratch>/p6/review-w1/rev-a/scan.cjs,
.../rev-a/classify.cjs; lists .../rev-a/templates.jsonl, .../rev-a/noteam.txt.

## Findings

### RA-1 (blocker): the review queue's patient of a held change reads another team's rows by ID

- Path: services/api/src/sync/review.ts:122 (listQuarantine's page query, whose patient goes into
  every `quarantine.item_viewed` event) and :519 (patientOfItem) call
  `sineobex.patient_of_change(q.entity, q.record_id, q.value)`. Of patientOfItem's callers, :710
  (a held sign-off's `quarantine.accept_refused`, `noteId ?? item.recordId`) is reached the same
  way; :680 runs only after correctionNotApplied found the team's note, and :501 checks the patient
  against the team before any notice, so those two are safe. Its latest body,
  db/migrations/0024_patient_flag_changes.sql:144-211, is a security-invoker function that reads
  patient_aliases, patient_allergies, patient_consents, problems, patient_id_links, referrals,
  patient_flag_changes, problem_notes, encounter_notes, encounters and quarantine_items by ID with
  no team condition. The queue row itself is team-named; the record or the value it names is not.
- The unit's report never names patient_of_change: neither among the reads it fixed nor among
  "Reads and writes by id that still name no team". Its review-queue cases check only that the
  value is hidden (HIDDEN), never the patient the queue logs.
- Failure: on the bypass connection, a change of Lakeside's held in Lakeside's queue that names a
  Northgate record (a set of Northgate's allergy by its record ID; a problem note create whose
  value names Northgate's problem; a sign-off create whose value names Northgate's note) is listed
  to Lakeside's admin, and the `quarantine.item_viewed` event written on Lakeside's audit chain
  names Northgate's patient. With row-level security on, the same three are logged with no patient.
  The rule broken is "Row-level security is the second line, not the first": here it is the only
  line, and what it guards is which patient another team's record belongs to, written into this
  team's audit chain under that patient's ID (an event a hash chain keeps for good).
- Probe: services/api/test/sync.test.ts, in the describe "the API’s own team filter, on a
  connection that bypasses row-level security", case "probe RA-1: the queue logs a held change
  naming another team’s record with no patient of theirs" (patch:
  <scratch>/p6/review-w1/rev-a/probes/probes.patch).
  It lists the queue twice: once on the app's own connection (row-level security on: passes,
  three nulls) and once on the bypass (fails). Output on 01410f8:

  ```
  AssertionError: expected [ 'their patient', …(2) ] to deeply equal [ null, null, null ]
  -   null,  -   null,  -   null,
  +   "their patient",  +   "their patient",  +   "their patient",
   ❯ test/sync.test.ts:2764:35   expect(await viewed(admin)).toEqual([null, null, null]);
  ```
- Fix: name the team in the function's every lookup. A new migration (0009/0020/0024 are merged)
  replacing patient_of_change so each select adds `and x.team_id = sineobex.current_team_id()`
  (the transaction sets app.team_id on every connection, the bypass included, as
  patient_candidates already relies on), or a `p_team uuid` argument the API passes
  (`scope.team.teamId`, and `teamId` in patientOfItem). Keep the probe as the regression case,
  over every entity branch (alias, allergy, consent, problem, id link, referral, flag change,
  problem note through a problem and through a held problem create, encounter, note, sign-off,
  correction, addendum, and the held-create fallback of 0024), and bite it.

### RA-2 (minor): a set's `follows` and `conflictOf` read their receipt by change ID alone, and the report's excuse does not hold for them

- Path: services/api/src/sync/apply.ts:740 (followsCurrent: `findReceipt(tx, c.follows)`) and
  :710 (answersConflictOn: `findReceipt(tx, c.conflictOf)`); findReceipt at apply.ts:135 reads
  sync_changes `where change_id = ${changeId}` with no team. Both check the receipt's user, record
  ID, field and version (or redirect), never its team, phone or entity.
- The unit's report excuses findReceipt as "the change being applied, the caller's own ... each
  caller checks its user and phone, or changeOwners first; a phone is one team's". That holds for
  push.ts:149, devices.ts:327 and review.ts:621, where the ID is the change itself. It does not hold
  here: the ID is another change the phone names, and only its user is checked. A person on two
  teams has receipts on both.
- Failure: Taylor (lakeside-staff) is on both teams. Their team (Northgate) holds an accepted
  receipt of Taylor's, change K, naming our patient's ID, field preferredName, server version 1.
  Taylor's Lakeside phone pushes a stale set of our patient's preferredName (baseVersion 0, so it
  never saw the chart's value) with `follows: K`. With row-level security on, K is no receipt of
  ours: the set is kept both and the chart keeps "Demo Ash". On the bypass, K is read, the set is
  taken as one that saw the current value, and it is written over the chart's value ("Demo Ash
  Lake"): exactly the silent overwrite followsCurrent exists to prevent. Reaching it on the real
  path takes a receipt on the other team whose record ID equals one of ours, which a phone makes
  only by reusing a record ID across entities, so the probe writes K directly, as `held` writes a
  queue row.
- Probe: services/api/test/sync.test.ts, same describe, "probe RA-2: a set following a change
  another team holds is not taken as one that saw our value" (patch: .../rev-a/probes/probes.patch,
  which holds all three probes). The app's own connection passes; the bypass fails on 01410f8:

  ```
  AssertionError: expected [ 'accepted', 'Demo Ash Lake' ] to deeply equal [ 'accepted', 'Demo Ash' ]
   ❯ test/sync.test.ts:2806:34   expect(await stale(staff)).toEqual(['accepted', 'Demo Ash']);
  ```
- Fix: give findReceipt the team (`findReceipt(tx, teamId, changeId)` with
  `and team_id = ${teamId}`) at apply.ts:710 and :740 (`actor.teamId`), or a separate team-named
  read for these two; push.ts:149 and devices.ts:327 keep their read across teams on purpose (a
  change ID is the key across teams, and a reused one must be refused, not crash on the key), so
  say so at the function. Correct the report's excuse. Keep the probe as the regression case and
  add the conflictOf twin (a merged patient's survivor, `conflictOf` naming their receipt with
  `details.redirectedTo` our survivor).

### RA-3 (minor): the addendum case claims "whatever another team holds under its ID" but holds one of withoutRejectedSignoff's three team conditions

- Path: services/api/src/sync/records.ts:636-645 (withoutRejectedSignoff); the case
  services/api/test/sync.test.ts:3052 ("a create’s record IDs › an addendum naming a sign-off our
  reviewer rejected names none, whatever another team holds under its ID").
- The function asks three things, each with `team_id = ${teamId}`: the sign-off is not on our
  chart (line 637, the sweep's fix, 75009b1), our reviewer rejected its held create (640), and none
  of ours is still pending (644). The case puts their sign-off row under the ID, so it holds line
  637 alone. Taken out by hand, 640's team and 644's team each leave the case passing
  (bites/logs/B7-signoff-rejected-held.log, B8-signoff-pending-held.log: "Tests 1 passed").
  No other case runs these reads on the bypass connection, so nothing holds them.
- Failure each line would let through, on the bypass: (640 without its team) their reviewer's
  rejection of a held sign-off create under ID X makes our addendum naming X, a sign-off we never
  had, accepted as naming none, where it should be refused as a stale reference; (644 without its
  team) their pending held create under X makes our addendum naming a sign-off our reviewer
  rejected refused as a stale reference, where it should be accepted.
- Probe: "probe RA-3: another team’s held sign-off under an addendum’s sign-off ID decides nothing
  of ours", in the same describe's "a create’s record IDs" (in .../rev-a/probes/probes.patch).
  It passes on 01410f8 (the lines are right; the gap is in the tests) and fails with either line
  taken out:

  ```
  640 out: expected [ [ 'accepted', false, undefined ] ] to deeply equal [ [ 'rejected', …(2) ] ]
  644 out: expected [ [ 'rejected', …(2) ] ] to deeply equal [ [ 'accepted', false, undefined ] ]
  ```
- Fix: add the probe's two answers to the case (or keep the probe as its own case) and add both
  lines to the bite table.

## Questions

- Q1. patient_of_change also answers a held change's patient from its value (`p_value ->>
  'patientId'`) and, for a patient change, from the record ID itself, unchecked against the team.
  With row-level security on, a held change of ours whose value names another team's patient (or a
  held set of their patient's ID) is logged on our chain naming that patient. No row of theirs is
  read (the phone sent the ID), so it is outside the bypass lens and a fix to RA-1 that adds the
  team to each lookup leaves it as it is. Should the queue's event name only a patient the team
  holds?
- Q2. theirRows() digests 15 tables. patient_flag_changes, patient_consents, problem_notes,
  note_addenda, referrals, quarantine_items and sync_changes are not among them, so the "nothing
  written" check of the flag-ID, card-ID and create-ID cases does not cover the table each case is
  about. Each case's main answer bites, so this is not shown as a defect; adding those tables
  would make the digest hold what the cases' names claim.
- Q3. answersConflictOn (apply.ts:710) has RA-2's shape (a receipt by `conflictOf` alone, checked
  for its user, record, field and redirect). Not probed on its own: it needs a merged patient and
  a redirected conflict receipt on the other team.
- Q4. RA-2's severity: by the strict reading of "Row-level security is the second line, not the
  first" it is the same class as RA-1; it is rated minor here because the only receipts it can
  reach are the same person's, under a record ID equal to one of ours, and the effect is that
  person's own stale edit being applied. The coordinator may weigh it higher.

## Checked and sound

Part 1, the scan (each line: what, where, why it needs no team of its own or names it):

- Every entity load (14 entities, the note's two branches) names the team, and every caller of
  `RULES[x].load`, loadEncounter, loadPatient and loadProblem passes the scope's, the actor's, or
  a team-named row's team (visit, record): checked at each call site.
- Entity writes (`update ... where id = ${rec.id}`) follow a team-named load of the same row in the
  same transaction.
- Joins from a loaded row (note to visit; sign-off, addendum, correction to note; problem note to
  problem; alias, allergy, consent to patient) follow composite (team_id, x) keys.
- push.ts: the phone lookup names the team (the sweep's); processOne's findReceipt is the change
  itself, checked for its user and phone; the held item is read after changeOwners.
- devices.ts: registerDevice's lookup names the team, its update by the row's ID follows it;
  requestWipe names the team; deviceStatus, confirmWiped, heldFor and recordAudit act on the signed
  phone's own rows (device_for_signature, by design); listDevices names the team.
- review.ts: listQuarantine's page, cursor and people filter, decideQuarantine's lookups and lock,
  heldFlagOf, listNotices, markNoticeRead, the not-applied notices' note and patient checks, and
  shownChange, medicalVisit and noteChangeShown's loads all name the team (patient_of_change: RA-1).
- apply.ts: heldCreate names the team; heldDetails and settle's seed read the change itself after
  changeOwners; resultFromReceipt and onRecord load with the sender's team. findReceipt at
  push.ts:149, devices.ts:327 and review.ts:621 reads the change itself; a change ID is the key
  across teams, and reading across them is what refuses a reused one (apply.ts:710/740: RA-2).
- records.ts: receivedAtOf reads the change itself; createReceivedAt reads by entity and record ID,
  one row per ID across teams by the table's key, and an accepted create always has its row;
  withoutRejectedSignoff names the team in all three reads (RA-3 is about its tests);
  signoffOfOther reads a sign-off missingParent found in the team.
- entities/index.ts missingParent dispatches to the team-named loads.
- patients/: charts, candidates (patient_candidates and patient_candidates_by_birth name
  current_team_id()), search, history, projection, team-index, match, corrections; duplicates
  (loadPair and the lists by current_team_id()); merges (current_team_id() or the team throughout;
  mergeViews' decisions joined by single-column keys from team-named rows); flags (the id check,
  markFlagChangeInError's load); field-reviews (decision lookup and cursor; reviewViews by
  single-column key from team-named rows; the locked re-read gated by the team-named lookup);
  problems-admin (loadProblem and cursor; problemViews' absorbed entries along the composite
  merged_into key, history by problem ID, notes along the composite key); id-links (the handshake
  with the issuer's team from both callers, canonicalOf, linkState, issueIdLink; nothing reads by
  token).
- encounters/: assign, cosign, handoff, queues, read, timeline, attest, incomplete, counts name the
  team or read after a team-named load.
- auth/context.ts teamScope reads the role by the membership's role_id, a row it found by team.
- services/memberships.ts: loadMember, getMember, loadRole name the team; removeMember's count
  across teams is of the person's own memberships, by design.
- SQL functions the API calls: patient_candidates and patient_candidates_by_birth name
  current_team_id(); append_audit refuses another team's chain; verify_audit_chain is given the
  team; device_for_signature and change_owner read across teams by design (a phone's own key, a
  change ID's owner); name_codes, normalize_name, note_is_empty, known_permissions, as_uuid read no
  table.
- Triggers that write other rows (name keys, index versions, a note's visit status) act through
  the written row's own team or along its composite key.

Part 2, the cases:

- All 33 cases (14 by it.each, 19 more) run their handler on bypass-scope.ts's connection:
  bypass.db, bypass scopes, pushOnBypass, or a bypass scope's tx.
- Each names a row Northgate holds (chart, theirReview, theirRequest, theirs.phone,
  theirPhoneOfOurs, their notice); it.each also loads it under Northgate to show it is there.
- Each refusal case is built so that without its rule the answer differs, not only the 404: a
  reviewer without the review's key (403), the phone's own person and key (registration and push),
  their review and request older than ours (the cursors), a flag the team lacks (422 after the id
  check). 10 of the 10 hand-bites on the cases failed for the rule's reason (table above); the
  two that did not are RA-3.

Part 3, routes beyond sync:

- Every route with an ID in its path (49 paths in services/api/src/routes) maps to a handler above
  that names the team: members, roles, devices (team wipe; a signed phone's own status, wiped and
  quarantine), presets and note types by kind/ID/key, flags and flag marks, merges and their undo,
  duplicates, field reviews, problem merge/reverse/decline, notices, the queue's decision, ID cards,
  encounters and notes. The six route files with SQL of their own (audit-log, me, owner,
  presets-admin, presets, roles) were read line by line; owner.ts names the team the platform owner
  asks for, by design.

## Hand-bites (part 2)

Runner: <scratch>/p6/review-w1/rev-a/bite.py
(replaces one exact text, runs one case with `-t`, restores with git checkout, checks the tree).
Specs: .../rev-a/bites/spec.json, spec-ra3.json; logs .../rev-a/bites/logs/. Chosen where a case
could pass by accident: a refusal another check also gives (flag 422, device_exists, 404s), a
cursor whose page could be empty for another reason, a rule with several conditions.

| Line taken out | Case | Outcome |
|---|---|---|
| flags.ts:74 id check's team | a flag’s change id … | fails: `expected [ 409, 'id_taken' ] to deeply equal [ 422, 'unknown_flag' ]` |
| review.ts:1031 markNoticeRead's team (alone, list kept) | a person on two teams … | fails: `expected 'went through' to deeply equal [ 404, 'not_found' ]` |
| devices.ts:98 registerDevice lookup's team | registering a phone … | fails: `expected 'went through' to deeply equal [ 409, 'device_exists' ]` |
| field-reviews.ts:188 cursor's team | field reviews › a cursor … | fails: `expected [ [ { …(10) } ], null ] to deeply equal [ [], null ]` |
| problems-admin.ts:207 cursor's team | problem reversals › a cursor … | fails: `expected [ …(2) ] to deeply equal [ [], null ]` |
| records.ts:637 sign-off on the chart | a create’s record IDs › an addendum … | fails: `expected [ [ 'rejected', …(2) ] ] to deeply equal [ [ 'accepted', false, undefined ] ]` |
| records.ts:640 rejected held create's team | same | **passes** (RA-3) |
| records.ts:644 pending held create's team | same | **passes** (RA-3) |
| field-reviews.ts:225 decision lookup's team | field reviews › a decision … | fails: `expected [ 403, 'forbidden' ] to deeply equal [ 404, 'not_found' ]` |
| problems-admin.ts:76 loadProblem's team | problem reversals › a decision … | fails: `expected 'went through' to deeply equal [ 404, 'not_found' ]` |
| devices.ts:454 requestWipe lookup's team | a remote wipe … | fails: `expected 'went through' to deeply equal [ 404, 'not_found' ]` |
| push.ts:52 phone lookup's team | a push names a phone … | fails: `expected 'went through' to deeply equal [ 409, 'device_not_registered' ]` |
| records.ts:640 / :644 / :637 | probe RA-3 | fails / fails / passes (637 is the unit's case's line) |

After every bite the file was restored with git checkout and the tree differed from 01410f8 only
in the probes' test file; at the end that file was restored too (below).

## Probes

- All three probes, one patch to services/api/test/sync.test.ts (checked: applies cleanly to
  01410f8):
  <scratch>/p6/review-w1/rev-a/probes/probes.patch
  Run: `git apply <patch>`, then
  `(cd services/api && npx vitest run test/sync.test.ts -t 'probe RA-')`. On 01410f8: RA-1 and
  RA-2 fail, RA-3 passes (it fails with records.ts:640 or :644's team taken out). Log:
  <scratch>/p6/review-w1/rev-a/probes/probes-on-01410f8.log
- The file with the probes in place:
  <scratch>/p6/review-w1/rev-a/probes/sync.test.ts.with-probes
  (RA-1 at line 2728, RA-2 at 2771, RA-3 at 3162). Earlier partial patches: ra-1.patch,
  ra-1-ra-2.patch in the same folder.
