# Review B: the right team everywhere, the split, the date fix (findings RB-n)

Worktree /home/user/sineobex/.claude/worktrees/p6-w1-rev-b, detached at 01410f8 (clean at start).
Probes and scripts: <scratch>/p6/review-w1/rb/

Status: done. Two findings (RB-1 and RB-2, both minor), four questions; parts 1 and 4 sound.

## Findings

### RB-1 (minor): the gate's tests hold its text, not that it can't be talked out of failing

- Path: tools/test/workflow.mjs (standsFor), tools/test/e2e-shards.test.mjs and
  tools/test/setup-checks.test.mjs, which use it; the gate is .github/workflows/ci.yml 368-381.
- Failure: standsFor accepts the gate when its job has the line `if: ${{ always() }}`, an env bound
  to `needs.<id>.result` and the line `test "$VAR" = success`. It never looks for
  `continue-on-error` or a step-level `if:`. Three one-line edits each make portal-result pass with a
  failed or timed-out shard, and every tools test still passes:
  - M1: `continue-on-error: true` on the "Every shard passed" step (the step fails, the job
    succeeds, the required check is green);
  - M2: `if: ${{ needs.portal.result == 'success' }}` on that step (on a failure the step is
    skipped, the job succeeds);
  - M3: `continue-on-error: true` on the portal job, or `${{ matrix.<x> }}` there, GitHub's own
    example for letting a matrix leg fail (job-level continue-on-error keeps a failed job from
    failing the run, and dependants read the job as passed; this rests on GitHub's documented
    behaviour, not a fresh read: docs.github.com is outside this session's network).
  Probe: rb/gate-mutations.sh applies each to ci.yml in this worktree, runs actionlint and
  `(cd tools && npx vitest run test/setup-checks.test.mjs test/e2e-shards.test.mjs)`, and restores
  the file. Output for each: actionlint ok; "Test Files 2 passed (2)", "Tests 15 passed (15)".
  ci.yml as landed has none of the three, so the gate is right today; the tests that claim to hold
  it would let any of them in. A gate that passes when a shard failed is the defect the brief
  names.
- Fix: in standsFor, also require that the gate job has no `continue-on-error` line and that the
  step holding the `test "$VAR" = success` line has neither `if:` nor `continue-on-error`; in
  e2e-shards.test.mjs, assert that the portal job has no `continue-on-error`. Each mutation above
  then fails a test (one case per mutation, as the probe does).

### RB-2 (minor, from before this wave): the desk's card issue under another team's card ID answers 500

- Path: services/api/src/patients/id-links.ts 371-400 (issueIdLink), through app.ts 129-147.
  It is the unit's open question 1 (part 2 below).
- Failure: team B holds a card with link ID X. A team A member with patients.edit POSTs
  `/v1/patients/{A's patient}/id-link` with `{ linkId: X, replacesLinkId: null, reason: 'first_card' }`.
  The earlier-card lookup names team A and finds nothing, the handshake inserts, the insert meets
  patient_id_links_pkey, and the 23505 reaches app.onError: `500 {"error":{"code":"internal",...}}`.
  The same ID held by the caller's own team is a 409 link_id_taken (id-links.ts 388). Row-level
  security on, through the real route. Nothing is written (the transaction rolls back), the log
  holds only the error's class and request ID, nothing about team B is told, and a phone's push of
  the same card is a rejection (server_constraint), so no queue stops. The portal makes a new
  randomUUID() per render, so only a hand-made request with an ID seen elsewhere meets it.
- Probe: services/api/test/rb-probe-idlink.test.ts in this worktree (copy in rb/). On 01410f8:
  `probe answer: 500 {"error":{"code":"internal","message":"Something went wrong. Your data is
  safe; try again."}}`, then `AssertionError: expected 500 to be 409`.
- Fix: in issueIdLink, turn a unique violation on patient_id_links_pkey from the handshake's insert
  into `conflict('link_id_taken', ...)`, the answer the team's own earlier card gets. sync.test.ts
  2979 then expects that 409 instead of the raw 23505. A small card of its own, not this wave's.

## Questions

1. **The date fix leaves `today` optional.** FieldHost, NoteForm, showCorrectionSheet and DateField
   take `DateTime? today`, and null falls back to the phone's own clock (date_field.dart 163). Every
   caller passes it today (part 4), but a new caller that leaves it out compiles and brings the
   clock bomb back. One line has no test: correction_sheet.dart 361, a grid cell's correction.
   Taking its `today` out leaves the whole correction sheet test file green (rb/date-bites.sh, B7).
   No definition today puts a date in a grid's cell, and a team can add only text, choice and
   number fields (packages/forms/src/edit-add.ts 225-292), so the line can't be reached now.
   Should `today` be required? NoteForm and showCorrectionSheet have one caller each in lib and
   none in tests. FieldHost has 33 test constructions, most in field_host_test.dart. A required
   `today` on FieldHost is the only way the compiler holds line 361. The other way is a correction
   sheet case on a test definition with a ranged date in a grid's cell.
2. **RB-1's third mutation (job-level continue-on-error) rests on GitHub's documented behaviour.**
   That is: a dependant reads a job allowed to fail as passed. It was not seen in a live run, and
   docs.github.com is outside this session's network. RB-1 stands on M1 and M2 alone, which follow
   from how a step's continue-on-error and `if` work.
3. **The entity registry's import cycle (part 2, item 2).** It is a latent hazard, not a defect
   today. Break it in a later card (build RULES lazily in rulesFor, or stop patient.ts importing
   charts.ts at load) before a worker or script enters at a patient handler?
4. **A repeating entry's `entryAt` uses the phone's own clock.** NoteForm.clock defaults to
   DateTime.now, and the note screen doesn't pass the app's wall clock. todayOf reads
   wallClockProvider. done_when_flow_test.dart 248 asserts the phone's own clock on purpose. In the
   app both are DateTime.now, so nothing differs. Every fixture entryAt is on or before
   2026-11-19, so the order of entries in tests can't flip as the real clock moves. Is the phone's
   own clock the intended source, or should the note screen pass `ref.read(wallClockProvider)` as
   it now passes todayOf?

## 1. The right team, call site by call site (cefaa34..1f3102f, services/api/src)

How the team reaches row-level security: TeamScope.tx sets app.team_id to scope.team.teamId
(lowercased); deviceTx to the signed phone's team; OwnerScope runs platform scope (no team, every
row visible). No owner or platform route reaches a swept function (routes/owner.ts calls
memberships.ts, presets/store.ts and its own SQL only; memberships.ts touches no device, notice or
load). So on the normal connection each added `team_id = X` is a no-op exactly when X is the RLS
team. Every changed call site passes the RLS team:

| Call site | Team passed | Which team that is |
|---|---|---|
| apply.ts resultFromReceipt `current` | sender.teamId | push actor = caller's scope (push.ts builds actor.teamId = scope.team.teamId) |
| apply.ts onRecord (applyChange's sentBack, decide's held conflict) | actor.teamId | change's = caller's scope (push), reviewer's scope (decideQuarantine actor.teamId = scope.team.teamId), phone's (devices.ts recordAudit, deviceTx on d.teamId) |
| apply.ts set | actor.teamId | as above |
| entities/index.ts missingParent | its teamId = actor.teamId | as above |
| records.ts withoutRejectedSignoff | ctx.actor.teamId (apply.ts 647) | as above |
| read-rules.ts readsRecord (problem_note's problem) | record.teamId | a record loaded under the caller's team (callers: fetchRecords, fieldForAnswer) |
| review.ts shownChange, medicalVisit, noteChangeShown | scope.team.teamId | the reviewer's (= the item's: listQuarantine names it) |
| review.ts fetchRecords (6 loads) | scope.team.teamId | caller's |
| review.ts listNotices, markNoticeRead | scope.team.teamId | caller's; every user_notices insert (13 sites) writes the record's own team, so no notice is lost |
| devices.ts registerDevice, requestWipe; push.ts phone | scope.team.teamId | caller's; the phone keeps one device ID per team (sync_engine.dart device.deviceId(teamId)), so a two-team person's phone is two rows |
| entities: note/addendum/correction/signoff/allergy creates, patient consent check, id-link create | actor.teamId | change's |
| patient.ts and problem.ts redirect | rec.teamId | a record set loaded under actor.teamId; merges stay in a team (composite keys (team_id, merged_into), (team_id, canonical_id)) |
| encounters/{assign,cosign,handoff,queues,read,timeline} | scope.team.teamId, then visit.teamId / note.teamId | caller's, then a record loaded under it (each also compares the team in code) |
| patients/{corrections,field-reviews,flags,id-links,problems-admin} | scope.team.teamId | caller's |

Flows checked, none reaching a team other than the RLS team: a person on two teams (notices, the
phone's per-team device IDs, push), a phone whose person moved (device_not_registered with RLS on
before and after), a hand-over (devices.ts uploadQuarantine/recordAudit in deviceTx; decideQuarantine
in the reviewer's scope), a merge (redirects on rec.teamId; merges.ts and charts.ts canonicalOf use
current_team_id()), a duplicate pair (no swept site), the ID card handshake (HandshakeInput.teamId =
actor's or scope's), owner and platform routes (no swept site), the review queue and a value sent
back (reviewer scope; resultFromReceipt on the push actor), a held change whose record merged
(set → redirect on rec.teamId), the records read for a merged group (scope team, all rows one team).
No suspect left, so no RLS-on probe was written for part 1.

## 2. The unit's open questions

1. **The desk's ID card issue under a link ID another team holds: a 500.** A defect, but not this
   wave's, and minor (RB-2; probe rb-probe-idlink.test.ts). With row-level security on, the answer was the same before the sweep (the
   earlier-card lookup and the handshake's `taken` were already blind to the other team's row, so
   the insert met patient_id_links_pkey and the 23505 reached app.onError as a 500). The bypass case
   pins the same (sync.test.ts 2979). Nothing is written (the transaction rolls back), nothing
   about the other team is told that the caller did not already hold, and the portal makes the ID
   with randomUUID() per render (patients/[patientId]/page.tsx 335), so only a hand-made request
   from a person who saw that ID on another of their teams meets it. Worth a small card: map 23505
   on patient_id_links_pkey in issueIdLink to 409 link_id_taken, as the team's own earlier card is.
2. **The entity registry's import order.** Not a defect today; a latent hazard, minor. Checked:
   - entered at app.ts under tsx (real ESM): every rule present
     (rb/reg-app.mts); entered at sync/entities/patient.ts or patients/corrections.ts: `ReferenceError:
     Cannot access 'patientRules' before initialization` at load (rb/reg-patient.mts,
     rb/reg-corrections.mts). Under vitest's module runner the same order reads RULES.patient as
     undefined instead of throwing, and then rulesFor('patient') is undefined, so
     `takesTeamLock` answers false and `?.load` answers "no record" without a word.
   - the production bundle (esbuild, entered at entry/bootstrap.ts as entry/node.ts and edge.ts
     are): every rule present (rb/bundle-entry.ts, rb/bundle-out.mjs).
   - every API test file's static import order, replayed under tsx (rb/order.mjs, results in
     rb/order-results.txt; type-only imports skipped): all 60 reach the registry before a patient
     handler, so no test runs with RULES.patient undefined today. sync.test.ts reaches the patient
     handlers by dynamic import after the app loads, as the unit says.
   A later entry point (a worker, a script) or a test that imports a patient handler first would
   crash, or in vitest pass on a registry missing the patient. Break the cycle in a later card
   (RULES built lazily in rulesFor, or patient.ts not importing charts.ts at load).
3. **decideFieldReview's locked re-read by id.** Not a defect (nit). The re-read (field-reviews.ts
   235) is of the primary key the team-named lookup just found (a review never changes team), it
   also checks `needs` against that lookup, and the patient load under it names the team
   (loadPatient(tx, scope.team.teamId, ...), 244), so another team's review could never be decided
   even if the re-read returned it. Naming the team there costs nothing and quiets the scan.

## 3. I0-split

- Gate (.github/workflows/ci.yml 368-381): sound. `if: ${{ always() }}` runs it whatever the
  shards did, even on cancellation; `needs.portal.result` of a matrix job is the shards' combined
  result (success only when every leg succeeded; a failed or timed-out leg makes it failure, a
  cancelled one cancelled; the whole job skipped makes it skipped), and `test "$RESULT" = success`
  fails on all three. No leg can be skipped alone: a job's `if` cannot read `matrix`. docs.github.com
  is outside this session's network, so this rests on GitHub's documented needs/always semantics as
  known, not a fresh read.
- `strategy.job-total` in a job's name and a step's env: allowed. actionlint 1.7.12, which encodes
  GitHub's context-availability table, accepts both and refuses `strategy` in a job's `if`
  (rb/actionlint/.github/workflows/probe.yml: "context "strategy" is not allowed here").
- Actions pinned: every `uses:` in .github/workflows is a 40-hex SHA; all 14 checkouts keep
  `persist-credentials: false`; upload-artifact's name is per shard, so two failing shards don't
  collide on one artifact name.
- Tools' tests: `pnpm -s --filter @sineobex/tools test` 9 files, 176 passed. They hold the matrix
  count, the shard argument, the per-runner database, local CI's count and fresh database, the
  describes' mode, and the gate's always()/needs/test line; but not that the gate's check step or the
  shard job is free of `continue-on-error` or a step `if` (RB-1).
- tools/ci-local.sh: sound. `wait "$PID" || STATUS=$?` keeps set -e from stopping before both logs
  are shown, and either suite's failure exits 1 after both are printed. The EXIT trap is the
  script's only trap; the backgrounded commands are exec'd programs (no shell code of the parent's
  runs in them, and async subshells reset traps anyway); live-sync.sh, e2e-db.sh and smoke-edge.sh run
  as child processes. Each shard runs after tools/e2e-db.sh drops and makes sineobex_e2e, and with
  CI=1 Playwright starts fresh servers for it (reuseExistingServer false). A failing shard stops the
  loop under set -e. shellcheck and actionlint pass.
- presets-pages.spec.ts's grouping: sound. Playwright 1.64.1's createTestGroups
  (node_modules/.pnpm/playwright@1.64.1/.../lib/runner/index.js 2379) keys a test in a parallel file
  by its outermost serial/default suite, so each describe is one group, run in order by one worker;
  filterForShard (2462) gives each group to one shard. The file has no beforeAll/afterAll at any
  level and no module-level mutable state, so nothing reruns per group or carries between
  describes. `npx playwright test --list` (CI=1): 250 tests whole; shards 68, 61, 59, 62 = 250; no
  test in two shards or none (rb/list-*.txt, rb/all.sorted, rb/shards.sorted); the 32
  describe×project groups (22 desktop, 10 narrow) each in one shard; apps/portal's diff from cefaa34
  adds only configure lines and comments, so no test was dropped or changed.

## 4. The date fix (01410f8)

- Every range check reads the screen's today. A date's range is checked only in DateField, by
  readTypedDate (date_field.dart 76-101), by dateBounds, and by the picker's first, last and
  current dates (296-308). All of them read `_today` (163). No other code in lib checks a range
  (grep for `range ==`).
- Every DateField is given the screen's today:
  - FieldHost's DateDef branch (field_host.dart 199);
  - the referral sheet (referrals_sheet.dart 409, todayOf; 521, from askReferralDate's caller);
  - Add a problem's start date (add_problem_screen.dart 229, todayOf at 133).
- Every FieldHost is given it:
  - a group's fields (field_host.dart 241);
  - a grid's cells and a `cell:` host, drawn by `_answer` in the same FieldHost, so they read its
    `today`;
  - NoteForm's default branch (note_form.dart 519). Every section, a repeating section's entries
    (fields → field), a group's fields and a grid's cells all end there; the group and grid
    branches call field() again;
  - the correction sheet (correction_sheet.dart 361 and 362).
- The screens pass todayOf:
  - NoteForm's one construction (note_screen.dart 509, with 523);
  - showCorrectionSheet's one call (visit_screen.dart 401).
- The other paths named in the brief:
  - The problem field's question (problem_field.dart) holds no date.
  - The intake screen and the Patients tab's Born filter use BirthField, whose `today` is required.
    They pass todayOf (intake_screen.dart 931, 1352; patients_screen.dart 901).
  - field_review_sheet.dart 40 falls back to `DateTime.now()`, but its one caller passes todayOf
    (patient_screen.dart 309), and it holds no DateField.
  - TimeField's dial (time_field.dart 50) and id_links.dart 422 read the clock but check no date
    range.
- Tests: `flutter test` on field_host_test.dart, note_screen_test.dart and
  correction_sheet_test.dart passed 76 of 76. The bites, run by rb/date-bites.sh (output in
  rb/date-bites.txt), take one `today` out at a time and run the case meant to hold it.
  - These fail, as the commit says:
    - B1 field_host 199 and B2 field_host 241: field_host's group case;
    - B3 note_form 519 and B4 note_screen 523: the note screen's case;
    - B5 correction_sheet 362 and B6 visit_screen 401: the correction sheet's case.
  - B7, correction_sheet 361 (a grid cell's correction), does not fail: question 1.
  - The new cases type a date after the harness's today and before the real clock. The field
    host's case uses June 1, 2000 against today January 1, 2000. The note screen's and the
    correction sheet's cases type December 1 of the fixture year. So they bite for good from
    December 2, 2026 on, and the date stays inside the picker's ten-year reach.
  - A nit in the two cases' comments (note_screen_test.dart 86, correction_sheet_test.dart 223).
    They say the harness's today is October 20, but signIn sets the wall clock to fixtureNow
    (patient_kit.dart 53), so the screen's today there is October 22, 2026. The cases hold either
    way.
- Real-clock dates in apps/mobile/test:
  - Every DateField in date_field_test is given a fixed today, October 20, 2026.
  - The referral and needs-attention cases type their dates against todayOf.
  - Only three tests read DateTime.now(). done_when_flow_test.dart 248 checks an entry's entryAt
    against the real clock on purpose (question 4). live_patients_test.dart 178 reads the typed
    birth "7/3/46" as 1946 until July 3, 2046 (dob.dart 177). live_api_test.dart 220 sends to the
    real server, whose clock is the real one.
  - No test types or picks a date into a past- or future-ranged field relative to the real clock.

## Sound (one line each)

- Part 1: every changed call site in cefaa34..1f3102f passes the team row-level security is set to (caller's, change's = caller's, loaded record's, phone's in deviceTx); none differs in any flow checked.
- Owner and platform routes reach no swept function; UserScope routes (me.ts) import none.
- A phone's push of a card ID another team holds is a rejection (server_constraint), so no queue stops (sync.test.ts 2948).
- decideFieldReview's locked re-read by id: nit; the team-named lookup and the team-named patient load hold it.
- The portal-result gate as landed: always(), the matrix's combined needs result, and `test = success` fail on failure, cancellation and skip.
- strategy.job-total in a job's name and a step's env is allowed (actionlint's context table).
- Every action is pinned to a SHA; every checkout has persist-credentials false; artifact names are per shard.
- Tools tests: 9 files, 176 passed.
- tools/ci-local.sh: both suites' logs shown and either failure exits 1; one EXIT trap; a fresh sineobex_e2e per shard; shellcheck and actionlint clean.
- presets-pages.spec.ts: each describe is one group in one shard; 250 tests whole equal shards 68+61+59+62, none dropped or doubled.
- Date fix: every date range check and every DateField, FieldHost and NoteForm path gets the screen's today; the three test files pass 76/76; six of seven bites bite.
- No phone test types or picks a ranged date against the real clock.

## Probes

All under <scratch>/p6/review-w1/rb/:
- gate-mutations.sh (RB-1).
- rb-probe-idlink.test.ts (RB-2). It runs from services/api/test/ in the worktree, where a copy is
  left untracked.
- date-bites.sh and date-bites.txt (part 4).
- reg-app.mts, reg-patient.mts, reg-corrections.mts, bundle-entry.ts and bundle-out.mjs, order.mjs,
  order/ and order-results.txt (part 2, item 2).
- actionlint/.github/workflows/probe.yml (strategy contexts).
- list-all.txt, list-shard-1..4.txt, all.sorted, shards.sorted and pp-groups.txt (the shard lists).
