# Verification of the database review's finding F-1 (wave 1 fixes, 0026)

Verifier worktree: /home/user/sineobex/.claude/worktrees/p6-w1-rev-a, detached at 6fef283 (clean at the end:
`git status --short` prints nothing). Postgres 16.15.
My probes and their output: <scratch>/p6/review-w1-fix/db-verify-probes/

Status: done.

## F-1: not refuted. Severity: minor (the numbering sub-point alone is a nit)

### What I reran

1. Baseline at 6fef283: `db/test/patient-of-change-team.test.ts` 3/3 and the reviewer's extra case
   (copied as `zz-verify-f1-latest.test.ts`) 4/4 (`head-baseline.txt`).
2. The probe body. `0027_probe_revert.sql` is byte for byte 0024:144-211 (`body-0024-fresh.sql`, diff empty).
   0026 with its fifteen `team_id = v_team and` terms and the `v_team` declaration removed equals 0024's
   body up to line wrapping. So "a later migration copied from 0024" is exactly 0026 minus its team rule.
3. Full revert as a later migration (0024's body as an untracked 0027), each file on its own:
   - DB (`revert-0027-db.txt`): patient-of-change-team 3/3, note-attestations 26/26, patients 20/20,
     referrals 20/20, patient-flag-changes 42/42 all pass. Only the reviewer's extra case fails (and the
     no-team case after it, because the extra case migrated the shared database first).
     These five are the only DB files that name the function; no SQL object calls it (`git grep` over
     db/migrations, db/src, db/seed, services/api/src finds only its four definitions and review.ts:122, :519).
   - API (`revert-0027-api.txt`, `revert-0027-api-routes.txt`): sync.test.ts 1 failed / 90 passed (the new
     case, at line 2777, the bypass expectation); sync-patients 34/34, sync-flag-change 26/26,
     sync-signoffs 29/29, patients-flags-sensitive 19/19, sync-answers-sent-back 16/16,
     sync-corrections 36/36, sync-encounters 55/55 all pass. Only sync.test.ts uses the bypass helper
     (`services/api/test/bypass-scope.ts`); every other file runs on the app's connection, where the
     policies make every answer the same.
   So the claim "no database test fails, and only one API case does" holds across every test that reaches
   the function, not only the files the reviewer ran.
4. Partial loss, done the realistic way (`partial-0027.sh`, `partial/summary.txt`): for each of the fifteen
   conditions, a later 0027 holding 0026's body with that one condition dropped, then the whole
   sync.test.ts (91 cases). Lines 33 (allergy row) and 57 (problem through a problem note's value) fail the
   one case; the other thirteen pass all 91. This matches the reviewer's per-condition bites, which were
   done by editing 0026 in place; here they are done as a later migration, which is the scenario the
   finding is about.
5. The proposed fix (1): the reviewer's extra case fails for each of the fifteen single losses as a later
   migration (`partial/fix1-summary.txt`; every failure is the expected assertion on the probe lists, not
   a migration error, checked in `partial/fix1-<line>.json`). So the fix does what it says for the
   existing fifteen conditions.

### Attempts to refute, and why they fail

- "The test does bite": it does, on 0026. The finding does not say otherwise. The test copies only files
  `< '0026'` and then 0026 (lines 228-256), so a later file is never applied to it.
- "A check elsewhere already stops it": the sync.test.ts case does stop a wholesale copy of 0024's (or
  0009's) body: CI turns red, and the assertion's comment names patient_of_change and 0026, so the red
  build is less confusing than the review's weight paragraph says. It does not stop 13 of the 15 single
  losses. The second review is a process check, and the pattern card tells it to look for a missing branch
  (docs/plan/patterns/synced-entity.md:56-57), not for a team condition.
- "The convention is that each migration's test covers that migration alone": the two earlier
  replacements (0020, 0024) each also have a "the patient of a held change" block on a fully migrated
  database (`note-attestations.test.ts:430`, `patient-flag-changes.test.ts:821`), so their behaviour is held
  against every later body. 0026's team rule is the only part of the function with no DB test on the full
  set. Those older blocks run as the app role under the policies, which is why none of them sees the team rule.
- "The input can't arrive": a later replacement is planned, not hypothetical. Phase 6's I1-migration-orders
  (design :381, :884) replaces the function, and phases 7, 8, 9 and 10 each plan another hand replacement
  (phase-7 :80, phase-8 :75, phase-9 :114, phase-10 :101). Whether one drops a condition is uncertain.
- "The two versions answer the same": under the policies they do (sineobex_app has no BYPASSRLS), so no
  production answer changes with a lost condition. That caps the severity; it does not refute the gap,
  because the project's rule (D146, CLAUDE.md "Row-level security is the second line, not the first") and
  91154ad's own claim are stated on the connection no policy binds.

### Documents (verified, with corrections)

- Phase 6 design :252 says "`patient_of_change` was last replaced in 0024" and cites 0024 144-211. This row
  is in "2.1 What the code has at `1fe1632`", where it was true; it is a dated snapshot, not an
  instruction. Still, it is the ground truth a builder of I1-migration-orders reads, and at 6fef283 it
  names a body without the team rule. :381 says "as 0024 did for its entity", which describes the approach
  and does not name a body to copy. The finding's "points the next replacement at 0024's body" is fair
  for :252 and a stretch for :381.
- Pattern card :32 cites 0009 430-476 as the example to copy (dated "Line ranges are from commit
  `ead5a05`"). It was already stale before 0026; 0026 makes stale mean "no team rule".
- Not in the finding: phase 8's ground truth (:49) also cites 0009 line 430, and phase 10 :101 lists the
  replacements without 0026 (though it rightly says "the body of its newest version").
- 91154ad touched no document (`git diff --stat 01410f8 6fef283` lists no docs/ path). CLAUDE.md asks
  for code and documents that disagree to be fixed together. The coordinator's wave 1 documents step
  (as-built notes) is the natural place.
- Numbering (:189, :317, :394; also :313): the words are stale, but the design makes the numbers
  conditional ("0026 to 0030 if nothing lands between", :5 and :313), the cards use `<n>`
  (:882-886), and `loadMigrations` refuses two files with one version (`db/src/migrate.ts:39`,
  "Two migrations share version"). A builder who used 0026 would fail on the first run, not silently.
  This part is a nit.

### Severity

Minor. No defect at 6fef283, and a lost condition changes no answer while the policies bind the
API's role. But the rule is one CLAUDE.md says never bends. The only test that holds the live body to it
catches 2 of its 15 conditions. Five planned hand replacements will each copy the function, and the
documents a builder reads name bodies without the rule. The fix is one test case plus document lines.
Fix notes: (1) put the extra case last in the file or in its own describe, since it migrates the
shared database (in the probe it ran before the no-team case, which then failed too). (2) In the
document fix, also say a new branch carries its own team condition; fix (1) checks only the existing
fifteen. Add phase 8 :49 to the list.
