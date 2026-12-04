# Review of the wave 1 review's fixes: the API and the tools (01410f8..6fef283)

Worktree /home/user/sineobex/.claude/worktrees/p6-w1-rev-b, detached at 6fef283.
Probes: <scratch>/p6/review-w1-fix/api-probes/

Status: done. No finding; four questions (end of the report).

## 1. RA-2 (d7a7e4f): every read of sync_changes by change ID

Verdict: sound. Each read is the right kind, and no read by an ID the phone sends reaches another team's row.

The reads of `sineobex.sync_changes` in services/api/src at 6fef283:

| Where | What it reads | Kind | Holds |
|---|---|---|---|
| apply.ts 140 findReceipt, called at push.ts 149, devices.ts 327, review.ts 621 | `where change_id = $id`, any team | The sender's own change | Yes. push.ts refuses it as `change_id_reused` unless its person and phone are the sender's; the phone is checked to be the team's first (push.ts 51), and a receipt carries the phone that sent it, so a matching phone means the same team. devices.ts and review.ts refuse it unless `changeOwners` (all teams) names only the sender. Kept across teams on purpose: a reused ID must be refused, not met by the primary key. |
| apply.ts 153 teamReceipt, called by answersConflictOn (728, `conflictOf`) and followsCurrent (758, `follows`) | `where team_id = $team and change_id = $id` | A receipt another change names | Yes, the fix. |
| apply.ts 457 settle, base row `s.change_id = c.changeId` | the change being applied | The sender's own | Yes. Its receipt was stored in this transaction (storeReceipt), after `changeOwners` refused an ID anyone else holds. |
| apply.ts 457 settle, `or` branch and recursive step (`supersedes`, `conflict_of`) | `s.team_id = actor.teamId and s.user_id = actor.authorId` | Receipts another change names | Yes, named in the team and the person. |
| apply.ts 471 settle's update, 490 storeReceipt's upsert | rows found above; the sender's own ID | Writes | Yes, for the same reasons; the upsert never meets another team's row because `changeOwners` refused that ID first. |
| devices.ts 206 handedOver | joined through `dv.team_id = d.teamId` | By the team's phones | Yes. |
| devices.ts 418 listDevices | `s.device_id = d.id` with `d.team_id` the scope's | By the team's phones | Yes. |
| patients/duplicates.ts 291 pairSide | `c.team_id = p.team_id and c.record_id = p.id` | By record, in the team | Yes. |
| patients/merges.ts 699 and 833 (undo) | `c.change_id = h.change_id`, h a field_history row of the team | By a link in our own row, not an ID the phone sends | Yes in practice: `h.change_id` is the change that wrote our row, stored in our team. No team on `c`, so it rests on the change ID being unique across teams (it is the primary key). |

The other reads by a change ID the phone sends are of quarantine_items (push.ts 164, apply.ts 609 heldDetails, records.ts 597, note-signoff.ts 375, devices.ts 307 heldFor). Each runs after `changeOwners` (all teams) has refused an ID someone else holds, or names the phone (heldFor), so each reaches only the sender's own row.

`followsCurrent` and `answersConflictOn` read the receipt in `actor.teamId`. Every caller of applyChange runs its transaction in that same team: push.ts and review.ts through `TeamScope.tx` with `actor.teamId = scope.team.teamId`, devices.ts through `deviceTx` with `d.teamId`. None runs in platform scope.

Bites (script api-probes/bites/bite.sh; logs and diffs beside it). Each mutation fails its case on the bypass expectation and passes the app connection's line above it:

- ra2-follows-call: followsCurrent back to `findReceipt(tx, c.follows)`. "a set following a change the other team holds" fails at sync.test.ts:2843 (`expected [ 'accepted', undefined, …(1) ] to deeply equal [ 'accepted', 'kept_both', 'Demo Ash' ]`).
- ra2-conflict-call: answersConflictOn back to `findReceipt(tx, c.conflictOf)`. "an answer to a conflict the other team holds" fails at 2879 (`expected [ 'accepted', 'resolved' ] to deeply equal [ 'conflict', 'ongoing' ]`).
- ra2-teamreceipt-sql: `team_id = ${teamId} and` taken out of teamReceipt. Both cases fail, at 2843 and 2879.

The commit's claim "Taking the team out of either call, or out of teamReceipt, fails its case" holds.

One remark, not a finding: followsCurrent and answersConflictOn never compare the receipt's entity with the change's. The new follows case relies on that (its receipt is a `patient_alias` under our patient's ID). Inside one team the receipt is the same person's own earlier change, which their phone names only for the same record and field, so this is noted, not raised.

## 2. The phone's test server, and whether the app connection answers any push differently

Verdict: the commit's claim holds. On the app's connection (row-level security on), no push in the probe is answered differently before and after d7a7e4f. The test server can't show the difference either.

Why it must hold: the policy on sync_changes is `team_id = current_team_id() or is_platform_scope()` (0004_sync.sql 191). Every applyChange runs in a transaction whose team is `actor.teamId` (section 1). So on that connection `findReceipt(tx, id)` already returned exactly what `teamReceipt(tx, actor.teamId, id)` returns: the team's row or none.

Probe (shown, not argued): api-probes/probe-ra2-rls.test.ts, run by api-probes/ra2-rls-run.sh. It sends ten pushes through the real route `/v1/sync/push` (the app's connection, row-level security on), and the same ten on the bypass connection as a control:

- follows naming our own accepted receipt at the current version (F1), theirs with the same person (F2), none (F3), our receipt of another person (F4), our own kept-both receipt (F5), our own at an older version (F6);
- conflictOf naming our own redirected conflict receipt (C1), theirs with the same person (C2), none (C3), ours of another person (C4).

For each it records the answer (IDs replaced by labels) and the chart after. It ran with apply.ts at 6fef283 and with apply.ts from 01410f8, then the runs were diffed (ra2-rls-before.jsonl, ra2-rls-after.jsonl):

```
--- app connection, before vs after:
identical (10 cases)
--- bypass connection, before vs after:
2c2  F2 bypass: before accepted, serverVersion 2, chart "Demo Ash Lake"; after kept_both, chart "Demo Ash"
8c8  C2 bypass: before accepted, survivor "resolved"; after conflict, survivor "ongoing"
```

The control shows the probe can tell the versions apart: on the bypass it finds exactly RA-2's two cases and nothing else. On the app connection all ten answers and charts are the same. The bite logs in section 1 show the same for the two committed cases: with the old calls back, their app-connection lines (2842, 2878) still pass.

The test server (apps/mobile/test/sync/fake_server.dart): `_followsCurrent` (1591) and `_answersConflictOn` (1578) look the receipt up in `receipts`, one map for every team, as the API's old code did. With row-level security the API reads only the team's. So the fake is the old rule word for word. No fake test can reach the difference: the case needs a receipt on the other team under one of our record IDs, and the fake keeps every entity's records in one map (`records`, line 152), where a create under a taken ID is refused `record_exists`. A real phone cannot make that receipt either: it names `follows` and `conflictOf` only for its own earlier change to the same record. So the fake answers every reachable push the way the API does, and "the test server needs none" holds. Question Q1 asks whether the fake should still carry the rule as written.

## 3. RA-3 (ef147c0): the addendum case's three team conditions, and THEIR_TABLES

Verdict: sound. Each of withoutRejectedSignoff's three team conditions is held by a case. The digest covers every table of theirs a bypass case writes, and every one it could write but two derived tables.

Bites of services/api/src/sync/records.ts withoutRejectedSignoff (api-probes/bites/ra3-*.log and .diff):

| Taken out | Case run | Result |
|---|---|---|
| 637 `team_id` on note_signoffs | the new case | passes (it holds no sign-off row; not its job) |
| 637 | "an addendum naming a sign-off our reviewer rejected names none" (the older case) | fails: `expected [ [ 'rejected', …(2) ] ] to deeply equal [ [ 'accepted', false, undefined ] ]` |
| 640 `team_id` on the rejected held create | the new case | fails on its first answer: `expected [ [ 'accepted', false, undefined ] ] to deeply equal [ [ 'rejected', …(2) ] ]` |
| 644 `team_id` on the pending held create | the new case | fails on its second answer: `expected [ [ 'rejected', …(2) ] ] to deeply equal [ [ 'accepted', false, undefined ] ]` |

So the two cases together hold all three. The commit's claim "Each read's team taken out fails it" is about the two queue reads (640, 644), and holds. The new case's name ("decides nothing of ours") is what it shows: their rejection alone does not drop our addendum's sign-off, and their pending create does not keep a sign-off ours rejected.

The new case is the only push case in the describe that takes no before/after digest of their rows. Probe api-probes/ra3-case-digest.mjs adds one (after its own inserts of their held items), with every team table in it: the case still passes (ra3-case-digest.log, "Tests 1 passed"). withoutRejectedSignoff only reads, so this is a nit at most.

The bypass describe at 6fef283: `-t 'the API’s own team filter'` passes, 37 cases (api-probes/bypass-describe-6fef283.log).

THEIR_TABLES now names 22 tables. The schema has 38 base tables with a `team_id` column. Probe api-probes/digest-all-tables.mjs makes theirRows() digest all 38, read from information_schema at run time (the list it used: digest-all-tables.list). The whole describe still passes, 37 of 37 (digest-all-tables.log). So no case writes a row of theirs in any of the 16 tables the list leaves out.

The 16 left out, and why none could be written by these cases:

- patient_name_keys and team_index_versions are written only by triggers on patients, patient_aliases, patient_allergies, field_reviews and patient_id_links (0009, 0012), with the written row's team. A row of theirs moves only when a row of theirs in a listed table does, and the digest catches that first.
- duplicate_pairs and duplicate_decisions are written by rematchPatient and the duplicate routes. rematchPatient takes its team from `current_team_id()` (duplicates.ts 95), which is ours on both connections.
- note_assignments, note_attestations, patient_merges, note_types, note_type_versions, the four team_preset tables, roles, team_memberships and membership_changes are written only by routes no bypass case calls (assign, attest, merges, presets, roles, members).
- audit_chain_heads has no team column (it is keyed by chain); a write on their chain also writes audit_events of theirs, which is listed.


## 4. RB-2 (61bb586): the desk's card under another team's card ID

Verdict: sound. The name is right, the catch runs after the savepoint has rolled back, nothing of the request stays written, and the 409 tells the desk nothing new. The new case bites. The test server answers the phone's push of the same collision differently from the API; that difference is older than this commit and words only (question Q2).

### The constraint's name

Migration 0012 declares `id uuid primary key` inside `create table sineobex.patient_id_links`, with no name. Postgres names such a key `<table>_pkey`. No later migration renames, drops or re-adds it (grep of db/migrations for `patient_id_links`, `rename constraint`, `add primary key`, `drop constraint`).

Probe api-probes/probe-rb2.test.ts reads pg_constraint on a scratch database the harness migrates. On Postgres 16.15 the primary key is `patient_id_links_pkey`, and the only other unique indexes are `patient_id_links_token_hash` and `patient_id_links_one_active` (rb2-probe.jsonl, lines 1 to 3).

This machine has only Postgres 16. For 17: the pushed head cefaa34 passed "Migrations and API tests (Postgres 17)" (check runs read with `gh api`), and db/test/team-presets.test.ts there asserts the error's `constraint: 'team_preset_state_pkey'`, a key declared the same way (`team_id uuid primary key`, 0023). 61bb586 is not pushed yet, so CI has not run this table's name on 17. The card case will: with a wrong name it fails (bite below), so a different name on 17 would turn that job red, not pass quietly.

### Where the catch runs, and what is left written

idLinkHandshake does the retire and the insert inside `tx.savepoint(...)`. postgres.js rolls back to the savepoint before it rethrows, so the transaction is usable when the error reaches `.catch` in issueIdLink. The catch only throws `conflict('link_id_taken')`, which leaves `scope.tx`, so the whole transaction rolls back. Nothing before the savepoint writes: the handshake's earlier statements are selects and `for update` locks.

Refusals of this route are not audited. TeamScope.tx (auth/context.ts 265) writes no event for an error. Only a missing permission is, as `access.denied`, by teamScope before the transaction. The team's own `link_id_taken` (id-links.ts 401), `link_changed` and `patient_merged` are not audited either. So the new 409 is treated as the route's other refusals are.

The probe's hardest case: our patient has an active card A, and the desk issues a new card under their ID L naming A, so the savepoint retires A before the insert fails. Over HTTP the answer is 409 `link_id_taken` with no details. Our team's card rows, audit event count, notice count and team_index_versions row are the same after as before. So are theirs (rb2-probe.jsonl lines 4 to 6). A first card under L on a chart with none gets the same 409 and changes nothing (line 7).

### The phone's push of the same collision

The push path is not changed by 61bb586. At 6fef283 the probe pushes two cards from our phone: one under their ID L, one under our own ID A on another chart (rb2-probe.jsonl line 9).

- Under L: rejected, validation, `{problem: 'server_constraint', constraint: 'patient_id_links_pkey', sqlstate: '23505'}`, stored as that receipt (line 10).
- Under A: rejected, validation, `{problem: 'record_exists'}`.

So the commit's claim "a phone's push of the same card keeps its answer (a rejection, server_constraint)" holds. The desk and the push answer in their own ways, as before: a 409 on the desk, a stored rejection on the push.

The test server does not match the API here. Probe api-probes/probe_rb2_fake_test.dart seeds another team's card under L and pushes our card under L, then under our own A. The test server answers `record_exists` both times (rb2-fake-probe.log). Its card rows carry no team (class FakeIdLink, fake_server.dart 4821), and `_idLinkHandshake` refuses any ID in `idLinks` as `record_exists` (line 1428). The phone shows "A record with this ID is already on the server." where the API's answer shows "This entry has a problem the app can't explain…". Neither problem drives anything on the phone but its words (sync_labels.dart 78 to 81). The collision needs a 2^-122 chance, or a member of both teams copying a card ID across. This is older than 61bb586 and the commit changes nothing the test server mirrors, so it is question Q2, not a finding.

### What "taken" tells the desk

Nothing new. The probe's three desk answers are identical (status and body): their ID replacing our card, their ID as a first card, and our own ID on another chart (rb2-probe.jsonl lines 4, 7, 8). So the desk cannot tell "theirs" from "ours". Before the fix, the same request answered 500 where a free ID answered 200, so "this ID is taken somewhere" was already visible. A card ID is not the card: the card's URL carries the token (`/c#<token>`), never the link ID, so knowing the ID opens nothing. Finding someone else's card ID means guessing a random 122-bit UUID. The phone's push already told theirs from ours (server_constraint against record_exists); this commit does not change that.

### Bites (api-probes/bites/rb2-*.log and .diff)

| Mutation | Case run | Result |
|---|---|---|
| `.catch(...)` removed from issueIdLink | 'a card ID another team holds is no card of ours' | fails on the app connection's expectation: `expected PostgresError: duplicate key value violat… to deeply equal [ 409, 'link_id_taken' ]` |
| `'patient_id_links_pkey'` changed to `'patient_id_links_id_key'` | the same case | fails the same way |

The first bite reproduces the commit's "before the change it got the raw unique violation". The second shows the case checks the name, so CI's Postgres 17 job will check it there too.

## 5. RB-1 (825304b): can the shard gate still pass a failed shard?

Verdict: sound for the edits a person would make by accident. Every one-line edit tried that lets a failed or cancelled shard through fails the tools' tests. The edits it misses need two coordinated changes, a deliberate constant, or a change to the shard job's own test step (which hides a failure from any job, gated or not).

### The real ci.yml

At 6fef283, standsFor over every job of ci.yml gives `portal-result -> [portal]` and nothing else (api-probes/rb1-baseline-standsfor.log). mobile-android needs mobile but stands for nothing, so both stay on the required list. tools/test/setup-checks.test.mjs and tools/test/e2e-shards.test.mjs pass, 17 of 17 (api-probes/rb1-baseline-tools-tests.log). actionlint 1.7.12 accepts the file.

### Mutations

Script api-probes/rb1-mutations.mjs applies one edit at a time to the worktree's ci.yml, runs actionlint, asks standsFor what the gate stands for, runs the two test files, and restores the file. actionlint accepts every mutated file. Results: api-probes/rb1-mutations.jsonl and .log. "Effect" is what the edit does on GitHub, judged from the runner's rules: the default `run` shell is `bash -e`, so a failed `test` ends the step; an `if:` is read as an expression with or without `${{ }}`; a skipped required check counts as passed.

Edits that let a failed shard through, and are caught (tests fail, standsFor gives `[]`):

| Id | Edit |
|---|---|
| R1, R2, R3 | the reviewer's three: `continue-on-error` on the checking step; a step `if:` on the shards' success; `continue-on-error` on the shard job |
| M1 | `test "$RESULT" = success \|\| true` |
| M9 | the gate's `if: ${{ !cancelled() }}` (a cancelled run skips the gate, and a skipped check passes) |
| M10 | a step `if: needs.portal.result == 'success'` without `${{ }}` |
| M12 | `test "$RESULT" = success \|\| test "$RESULT" = skipped` |
| M16 | `continue-on-error: ${{ matrix.shard == 4 }}` on the shard job |
| M21 | `continue-on-error: true` as the step's last key, after `run:` |

Edits that change nothing on GitHub, and pass: `set +e` with nothing after the test (M2), a line after the test under the default shell (M5), the variable renamed in both places (M6), a second, stricter test line (M14), `needs: [portal]` (M15), the binding moved to the job's `env` (M17).

Edits that change nothing on GitHub, or make the gate stricter, but fail the tests (they fail closed): the variable renamed in `env` only, so the gate always fails (M7); the gate's `if: always()` without `${{ }}` (M8); a step `if: always()` (M11); `==` for `=` (M20). Each costs one test update, and lets nothing through.

Edits that let a failed shard through, and pass the tests:

| Id | Edit | Could it be an accident? |
|---|---|---|
| M3 | `set +e` before the test, and any line after it | Two edits to a two-line script, the first of which turns off the shell's own stop. Unlikely. |
| M4 | `shell: bash {0}` on the step, and any line after the test | The same, through the step's shell. Unlikely. |
| M18 | the job's env binds the result, the step's env sets `RESULT: success` | A constant written over the result. Deliberate, not an accident. |
| M19 | `continue-on-error: true` on the shard job's Playwright step | Plausible. But the shard job then reports success with its tests failed, and the same edit on any directly required job (the database job's test step, say) passes as quietly. It is not a gap in the gate's test: no test guards any job's own steps. Question Q3. |

M13, a line before the test that exits 0 when the shards were skipped, changes nothing today: the portal job has no `needs` and no `if`, so it is never skipped. It would matter only after a deliberate change that lets the shards skip.

So the claim "the reviewer's three mutations of ci.yml, applied one at a time, now each fail the tools' tests" holds (R1 to R3), and so do the one-line variants of them a person might write.

## 6. 6fef283: the harness's clock in the two date cases' comments

Verdict: correct. Both comments now say the harness's today is October 22, and it is.

Why: both cases start with `signInToChart` (encounter_kit.dart), which calls `signIn` (patient_kit.dart 44). `signIn` builds the harness and sets `..wall = fixtureNow` (line 53). `fixtureNow` is done-when.json's `"today"`, 2026-10-22, at 15:00 UTC (line 28). The harness overrides `wallClockProvider` with `() => wall` (app_harness.dart 145). The screens' today is `todayOf` (patient_widgets.dart 17), the date of that clock; the visit screen passes it to the correction sheet (visit_screen.dart 401). The harness's own default, October 20 (app_harness.dart 129), holds only for a test that builds the harness without `signIn`. Neither case moves `wall` (no assignment in either file).

Probe (api-probes/c6-harness-today.log): the note screen case typed October 21 and then October 22 in place of December 1, expecting each to be saved. A follow-up date "can't be before today" (date_field.dart 96).

- October 21: not saved (`Expected: '2026-10-21'`, `Actual: <null>`).
- October 22: saved.

So the screen's today is October 22. Under October 20, the old comment's day, October 21 would have been saved. The file was restored after each run.

Both cases pass at 6fef283, run on 2026-12-02 (api-probes/c6-date-cases-6fef283.log). The referral cases under `signInToChart` show "Date referred: October 22, 2026" too (referrals_sheet_test.dart 80, note_screen_actions_test.dart 141).

A remark, not a finding: "since December 2026" is loose by a day. A check against the phone's own clock lets today through, so the cases tell the two clocks apart from December 2, 2026, not December 1.

## Questions

- Q1. The test server's `_followsCurrent` and `_answersConflictOn` still look a named receipt up across every team, as the API did before d7a7e4f. No fake case can reach the difference (section 2). Should the fake carry the rule as written anyway, so a later change to its records cannot open the gap?
- Q2. A phone's card under another team's card ID: the API answers `server_constraint` (naming `patient_id_links_pkey`), the test server answers `record_exists`, and the phone shows different words for each (section 4). Should the fake's card rows carry a team, or should the API answer `record_exists` for both? The collision is a 2^-122 chance, or a member of both teams copying an ID across.
- Q3. ci.yml has no `continue-on-error` anywhere today. A tools test that refuses it in any job would catch R1, R3, M16, M21 and the one gap standsFor cannot see, M19 (the shard job's own test step), which hides a failure from any job, gated or not. Wanted?
- Q4. followsCurrent and answersConflictOn compare the named receipt's person, record ID and field, but not its entity (section 1). Within one team that needs two entities sharing a record ID. Worth comparing the entity too?

## Summary

No finding. Each of the six items holds:

1. RA-2: every read of sync_changes by change ID is the right kind. The two named-receipt reads now name the team, and three bites each fail a case.
2. On the app's connection, all ten probe pushes are answered the same before and after d7a7e4f. Only the bypass connection differs, in the two cross-team cases.
3. RA-3: each of the three team conditions is held by a case (three bites). The digest misses no write: with every one of the 38 team tables in it, the describe still passes, 37 of 37.
4. RB-2: the key is `patient_id_links_pkey` on Postgres 16, declared the way a key CI already checks on 17 is. The 409 leaves nothing written, even after the savepoint's retire. It is not audited, like the route's other refusals, and it tells the desk nothing new. The case bites twice.
5. RB-1: every accidental one-line edit that lets a failed shard through fails the tools' tests, and the real ci.yml has no false "stands for".
6. 6fef283: the harness's today under `signIn` is October 22, shown by typing October 21 and October 22.

The worktree is clean (`git status --short` prints nothing), and every probe lives in api-probes/.

Status: done.
