You verify a fix round of Sineobex's phase 6 before it lands: **I1b-fix**.
Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview
holds made-up patients only. Read the repository's `CLAUDE.md` first: its rules that never bend are
what you hold the code to.

## What you verify

I1b built:

- the server's two synced entities, `encounter_order` and `patient_alert` (`services/api/src/sync/entities/order.ts`, `patient-alert.ts`);
- the movement writer, `services/api/src/inventory/movements.ts`;
- their read rule (`services/api/src/sync/read-rules.ts`);
- the review queue's accept and reject for them (`services/api/src/sync/review.ts`);
- the phone's entities and its local step `_v6`;
- the test server's mirror (`apps/mobile/test/sync/fake_server.dart`).

Two reviews read it: review A (the server) and review B (the phone and its test server), at 1509c5f: `<scratch>/p6/review-i1b/review-a.md` and `review-b.md`, their probes in `probes-a/`, `probes-b/` and `mut/` beside them, and review B's differential (`zz-review-b-diff.test.ts`, `diff_replay_b_test.dart` and `compare_b.py`, with working files in `b-work/`). A first fix round took both reviews' findings, 41699df to 2c30207 (its report `<scratch>/p6/reports/i1b-fix.md`). A verifier read it and found nothing wrong (`<scratch>/p6/verify-i1b-fix/verify.md`). The coordinator then cherry-picked I1b's 27 commits onto the PR head 936b75f, and I1b landed at 24ceb45. A second round, I1b-fix2, was built from e6b6005 to 450433a (its report `<scratch>/p6/reports/i1b-fix2.md`). It took two cards: H1, an end of a sensitive alert from a sender it is hidden from is held; and N-1, an accept of a handed-over change the chart already holds answers 409 `already_applied`. Its verifier found both sound, and found one defect that was there before them, F1 (`<scratch>/p6/verify-i1b-fix2/verify.md`, with its probes in `probes/` beside it). F1: a reject of a handed-over change the chart already holds tells its sender it wasn't applied. The coordinator cherry-picked I1b-fix2's four commits onto 24ceb45 unchanged, as f8acd69. This round is the third, I1b-fix3: where the text below says I1b-fix, read I1b-fix3. It builds one card, R1, for F1: a hand-over of a change the chart already holds as the phone sent it is answered `recorded`, and nothing is held. It leaves the reject as it is. Then one fix round ran, from f8acd698407a5948e9c94207586fd77b7e942641. Its brief,
`<scratch>/p6/i1b-fix3/brief.md`, is what you hold the code to. Its report is `<scratch>/p6/reports/i1b-fix3.md`. Its commits are
`{{RANGE}}`, now at `{{HEAD}}`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the
round lists, by script, separately. Spend your time where a bite can't look:

- a finding the fix doesn't close;
- a new defect the new parts bring;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses its intent.

## What to check

**Each finding closes.** At `{{HEAD}}`, in your worktree, every probe the reviews cite for a finding
the round took now passes, and every mutation a review ran now fails a test on an assertion. Then
put the base's files under the head's new tests (your second worktree at `f8acd698407a5948e9c94207586fd77b7e942641`, or
`git checkout f8acd698407a5948e9c94207586fd77b7e942641 -- <file>` in a scratch copy) and show that each new test fails without its
rule.

**The round's own checks.**

1. **R1, by a matrix on both sides.** Write a probe over:
   - kinds: an order, an order's void, an alert, an alert's end, a flag change, a Complete, a correction, a visit's field, and an activity log entry as the control;
   - the value handed over: the same as the receipt's, and another under its ID;
   - the receipt: accepted, refused at push (a validation refusal), and held at push (a permission hold);
   - whose the receipt is: this phone's; another phone's of the same person; another person's in the team; another team's.

   Show that the hand-over answers `recorded`, naming the stored hash, exactly when the receipt is this phone's own, accepted, the same change and the same hash. Show that it holds or refuses every other cell as the base does (`f8acd698407a5948e9c94207586fd77b7e942641`). For a change answered `recorded`, show that no quarantine item, audit event or room under the cap is taken, and that the review queue doesn't list it. Run the same matrix through the test server, and compare the two cell for cell.
2. **The phone.** Through the test server, a phone hands over a mix:
   - a change the chart holds as sent;
   - one with another value under its ID;
   - one never sent.

   Say which count as handed over, and whether the phone confirms its wipe. Say what the review queue then holds, and what each sender is told after a Program Admin accepts and rejects what is held. Say whether a phone test holds each; if none does, show it with a probe.
3. **F1 after R1.** Try to reach a pending held item whose change the chart holds as the phone sent it, by every route you can find. Try at least these:
   - a push in flight when its person is removed, racing the hand-over, on two connections (the hand-over and the push each take a lock per change ID);
   - a hand-over whose answer is lost, then the person invited back and the change pushed again;
   - the same change handed over twice;
   - a hand-over from a second phone of the same person.

   For each route, say whether it reaches such an item, with a probe. If one does, say what the reject tells the sender.
4. **N-1 and PL-36's fault after R1.** Another value under the ID is held. Its accept answers 409 `already_applied` twice, writing nothing. The reject decides it and tells its sender their value wasn't applied. Show this on both sides, for an order, an alert's end and a flag change.
5. **The contract.** Show that the regenerated files differ from the base's only in the hand-over answer's description.

**Tests changed outside the round's files.** Run `git diff f8acd698407a5948e9c94207586fd77b7e942641..{{HEAD}} --stat` and read every
changed test the brief's file list does not name. A change that hides another change of behaviour is
a finding.

**Everything else holds.** Run each of these, one file at a time: the API's `test/sync.test.ts`, `test/sync-signoffs.test.ts`, `test/sync-patients.test.ts`, `test/sync-patient-alerts.test.ts`, `test/sync-orders-read.test.ts` and `test/sync-flag-change.test.ts`; the phone's `test/sync/fake_parity_test.dart`, `test/sync/sync_scenarios_test.dart`, `test/sync/sync_controller_test.dart`, and every other test file under `apps/mobile/test` that hands over or calls `acceptHeld` or `rejectHeld`.

## Where you work

- Make two worktrees of your own:
  - `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-i1b-fix3-ver {{HEAD}}`;
  - the same at `f8acd698407a5948e9c94207586fd77b7e942641` as `p6-i1b-fix3-ver-base`.

  Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`.
  Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell sets the environment `CLAUDE.md` gives. In each worktree run
  `pnpm install --frozen-lockfile` first, and
  `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases. A scratch database of your own for a
  probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `ver_i1bfix3_`, and drop it
  when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent may share the
  machine. Never run a whole suite, `tools/live-sync.sh` or `tools/ci-local.sh`. An end-to-end spec
  runs only under the lock: `flock <scratch>/ci.lock …`.
- You may write probe tests and scripts in your worktrees to show a finding. Never commit, never
  push. Copy each probe that shows a finding to `<scratch>/p6/verify-i1b-fix3/probes/` as you go, with its output.
- Remove both worktrees when you are done (`git -C /home/user/sineobex worktree remove --force <path>`),
  after copying what you need, and drop every scratch database you made.

## What a finding is

A finding is a defect you can show:

- a review finding not closed;
- a rule of the design or the brief not held, in a case the round's tests leave out;
- the server and the test server answering one input differently;
- a test that passes without its rule;
- patient details where the rules forbid them;
- words that mislead.

For each, give:

- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe that fails on `{{HEAD}}`, its file and its output;
- a severity: blocker (a rule that never bends, or a wrong answer a later unit would build on),
  major or minor;
- the fix you propose, and whether it changes a migration.

An edge no writer of the design will reach, and that breaks no rule, is a **limit**, not a finding.
List limits apart, each with its probe. Something you suspect but could not show is a question, with
what you tried.

## Report

Write your report to `<scratch>/p6/verify-i1b-fix3/verify.md` as you go, so a stop leaves it. It holds:

- your findings;
- your limits;
- your questions;
- what you checked and found sound, one line each;
- the probes' paths.

If whoever started you asks for a structured answer, give: the report's path; `findings`, each with
an ID, a title, its severity, its path, the failure, its probe, the fix and whether it changes a
migration; `questions`, the limits among them, each starting "Limit:"; and `sound`.
