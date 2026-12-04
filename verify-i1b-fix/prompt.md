You verify a fix round of Sineobex's phase 6 before it lands: **I1b-fix**. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to.

## What you verify

I1b built this phase's two synced entities, `encounter_order` and `patient_alert`. It also built:
- the movement writer, `services/api/src/inventory/movements.ts`;
- their read rule;
- the review queue's accept and reject for them;
- the phone's entities and its local step `_v6`;
- the test server's mirror.

Two reviews read it at 1509c5f:
- `{{S}}/p6/review-i1b/review-a.md`, the server, with probes in `probes-a/` and a mutation runner in `mut/`;
- `{{S}}/p6/review-i1b/review-b.md`, the phone and its test server, with probes in `probes-b/`. Its differential against the real API is `zz-review-b-diff.test.ts`, `diff_replay_b_test.dart` and `compare_b.py`, with working files in `b-work/`.

The coordinator then rebased I1b onto 78e2d1b, I1a as it landed (with its second fix: the allergy check's third reading and its digest; and wave 2's last ring rounds), at `{{BASE}}`. The new base added only comments to I1b's files. Then one fix unit ran. Its brief, `{{S}}/p6/unit-i1b-fix.md`, is what you hold the code to. Its report is `{{S}}/p6/reports/i1b-fix.md`. Its commits are `{{RANGE}}`, now at `{{HEAD}}`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the unit lists, by script, separately. Spend your time where a bite can't look:
- a finding the fix doesn't close;
- a new defect the new parts bring;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses its intent.

## What to check

1. **Each finding closes.** At `{{HEAD}}`, in your worktree:
   - review A's `probes-a/rev-i1b-holds.test.ts`: cases 1 and 3 now pass, and case 2 still does;
   - `probes-a/rev-i1b-credential.test.ts` passes;
   - review A's mutation runner (`mut/run.py` over `mut/mutations.json`): each of its twelve mutations, re-pointed where the fix moved its text, now fails a test on an assertion. The eight it names A-4 to A-9 did not before;
   - review B's probes for its findings (`probes-b/cross_team_parent_probe_test.dart`, `order_read_snapshot_probe_test.dart`, and any the brief's review B cards name);
   - `pnpm -s typecheck` (A-3).

   Then put the base's files under the head's new tests (a second worktree at `{{BASE}}`, or `git checkout {{BASE}} -- <file>` in a scratch copy) and show that each new test fails without its rule.
2. **The ledger, again (F4).** Review A's ledger model (`probes-a/rev-i1b-ledger.test.ts`) is an independent model of design 5.2.
   - Change its model of a void's outing to the brief's F4 rule: a void's movement is on its dispense's outing, whoever voids it and whenever; its `count_absorbed` is still found at its receipt.
   - Run its sequences again at `{{HEAD}}`. Every balance, movement, outing and alert must agree.
   - Add sequences where someone other than the author voids at team stock, and where a void is sent on a later service date than its order, from a bag two outings take.
   - Check that a held void accepted later, and a void held behind its order's held create, take the dispense's outing too.
3. **The notices (F2, F3).** For an order, an alert and a flag change, check:
   - a held change whose patient's create is itself held, rejected: one notice to its sender, naming no patient, and nothing more once the patient is accepted;
   - a second held change of the same record, rejected after the first notice was read: a second notice;
   - an order and its void (a flag change's create and its mark) rejected together: one notice;
   - the contract's description of `patientId` says when a notice names none, and the generated files match it.

   Then read what the phone does with a notice naming no patient (`ServerNotices.sync`, Needs attention). With a probe on the phone's test server, send each of the three with no patient. Needs attention must show each with no crash and no button that goes nowhere. Words a later unit must add are a question, not a finding.
4. **The test server's mirror.** Re-run review B's differential at `{{HEAD}}` with its three seeds (160, s11, s23): `zz-review-b-diff.test.ts` with its seed, then `diff_replay_b_test.dart` and `compare_b.py`. There must be no difference but those review B's report accepts. Then run a seed of your own that holds:
   - voids by other members at team stock;
   - voids on a later day;
   - rejected held changes as F2 and F3 describe.
5. **The allergy check under I1b's orders.** I1b's orders call the check the rebase changed. On the inputs the new reading changed, the server, the test server and the phone's own check must give an order the same allergy flag. Those inputs are format characters, symbols and numbers read as spaces, and vowel signs: the vectors in `packages/contract/test-vectors/allergy-check.json` and BM-91's cases.
6. **The portal (F1).** Every total record or switch over `ChangeEntity` in `apps/portal/src` holds both new entities, with the phone's nouns. The review queue shows a held order and a held alert with those nouns: check it through its unit test, or its spec under the lock.
7. **Tests changed outside the unit's files.** Run `git diff {{BASE}}..{{HEAD}} --stat` and read every changed test the brief's file list does not name. A change that hides another change of behaviour is a finding.
8. **Everything else holds.** Run each of these, one file at a time:
   - the API: `sync-orders`, `sync-orders-read`, `sync-patient-alerts`, `inventory-movements`, `sync-flag-change`, `sync`, `allergy-check`, and the review queue's test files;
   - the phone: `test/sync/fake_parity_test.dart`, `test/patients/entities_test.dart`, `test/features/sync_labels_test.dart`, the local database's migration test, and the sync engine tests that name orders or alerts;
   - the portal's unit tests.

## Where you work

- Make two worktrees of your own:
  - `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-i1b-ver {{HEAD}}`;
  - the same at `{{BASE}}` as `p6-i1b-ver-base`.

  Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres`. In each worktree run `pnpm install --frozen-lockfile` first, and `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases. A scratch database of your own for a probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `ver_i1b_`, and drop it when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent shares the machine's 4 cores. Never run a whole suite, `tools/live-sync.sh` or `tools/ci-local.sh`. An end-to-end spec runs only under the lock: `flock {{S}}/ci.lock …`.
- You may write probe tests and scripts in your worktrees to show a finding. Never commit, never push. Copy each probe that shows a finding to `{{S}}/p6/verify-i1b-fix/probes/` as you go, with its output.
- Remove both worktrees when you are done (`git -C /home/user/sineobex worktree remove --force <path>`), after copying what you need, and drop every scratch database you made.

## What a finding is

A finding is a defect you can show:
- a review finding not closed;
- a movement on another outing, or another balance, than design 5.2 and the brief give;
- a sender not told of a held change that was not applied, or told twice of one;
- the server and the test server answering one input differently;
- a test that passes without its rule;
- patient details where the rules forbid them;
- words that mislead.

For each, give:
- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe that fails on `{{HEAD}}`, its file and its output;
- a severity: blocker (a rule that never bends, or a wrong answer a later unit would build on), major or minor;
- the fix you propose, and whether it changes a migration.

An edge no writer of the design will reach, and that breaks no rule, is a **limit**, not a finding. List limits apart, each with its probe. Something you suspect but could not show is a question, with what you tried.

## Report

Write your report to `{{S}}/p6/verify-i1b-fix/verify.md` as you go, so a stop leaves it. It holds:
- your findings;
- your limits;
- your questions;
- what you checked and found sound, one line each;
- the probes' paths.

Return the same as structured output, the limits among the questions, each starting "Limit:".
