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

Two reviews read it: review A (the server) and review B (the phone and its test server), at 1509c5f: `<scratch>/p6/review-i1b/review-a.md` and `review-b.md`, their probes in `probes-a/`, `probes-b/` and `mut/` beside them, and review B's differential (`zz-review-b-diff.test.ts`, `diff_replay_b_test.dart` and `compare_b.py`, with working files in `b-work/`). A first fix round took both reviews' findings, 41699df to 2c30207 (its report `<scratch>/p6/reports/i1b-fix.md`), and a verifier read it and found nothing wrong (`<scratch>/p6/verify-i1b-fix/verify.md`, with its probes and differential runs beside it). The coordinator then cherry-picked I1b's 27 commits onto the PR head 936b75f, which had added only the build kit's documents and tools. This round is the second, I1b-fix2: where the text below says I1b-fix, read I1b-fix2. It builds two cards: H1, a question I1b's builder left open (an end of a sensitive alert from a sender it is hidden from is held for a reviewer who may read it), and N-1, a defect the first round found outside its cards (an accept of a held change the chart already holds answers 409 `already_applied` on both sides). Then one fix round ran, from e6b600529f0191f13d6af6c492d40576d3433538. Its brief,
`<scratch>/p6/i1b-fix2/brief.md`, is what you hold the code to. Its report is `<scratch>/p6/reports/i1b-fix2.md`. Its commits are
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
put the base's files under the head's new tests (your second worktree at `e6b600529f0191f13d6af6c492d40576d3433538`, or
`git checkout e6b600529f0191f13d6af6c492d40576d3433538 -- <file>` in a scratch copy) and show that each new test fails without its
rule.

**The round's own checks.**

1. **H1, by a matrix of your own.** Write a probe in the style of `services/api/test/sync-patient-alerts.test.ts` over every sender, alert and path:
   - senders: the alert's author with and without `patients.view_sensitive`; another member who charts, with and without it; a member who does not chart;
   - alerts: one marked sensitive and one not;
   - paths: the end pushed; the same end held and accepted by a Program Admin; held and rejected.

   Show that the end applies exactly when the sender charts and `alertShown` lets them read the alert, and is held otherwise. An accept applies it, with `patient_alert.ended` in the accept's transaction. A reject leaves its sender `patient_alert_not_applied` as the first round's F2 has it. The review queue lists the held end for each reviewer exactly as `alertShown` lets that reviewer read the alert, with and without the projection. Nothing of the alert reaches anyone it is hidden from: not the queue, not a notice, not the audit log. Then run the same matrix through the test server, as a parity probe, and compare the two.
2. **H1 on the phone.** An end held for review: what the sender's phone shows after the push (the alert on the chart, any card in Needs attention), after a reject (the notice's card), and when the end is tried again after the reject. Say whether a phone test holds each; if none does, show it with a probe.
3. **N-1 on both sides.** Hand over a change the chart already holds, for an order, an alert's end, a flag change and a visit's field, once with the same value and once with another. On the API and on the test server, the accept answers 409 `already_applied`: nothing is written, nothing is audited, and the item is still pending. A second accept answers the same, and a reject then decides it. Say what that reject tells the sender for each kind, given that the chart holds the change (an order's, an alert's and a flag change's not-applied notice). If it misleads, show it with a probe.
4. **The differential again.** Run review B's differential (its harness is named in its report; the first verification's runs are in `<scratch>/p6/verify-i1b-fix/diff/`) with its seeds and with one of your own. Your seed's sequence ends sensitive alerts from senders without the projection and has their ends accepted and rejected. The two sides must agree everywhere the first verification found them to, which is all but the accepted `problems[].code` wording.

**Tests changed outside the round's files.** Run `git diff e6b600529f0191f13d6af6c492d40576d3433538..{{HEAD}} --stat` and read every
changed test the brief's file list does not name. A change that hides another change of behaviour is
a finding.

**Everything else holds.** Run each of these, one file at a time: the API's `test/sync-patient-alerts.test.ts`, `test/sync.test.ts`, `test/sync-orders-read.test.ts`, `test/sync-flag-change.test.ts` and `test/patients-flags-sensitive.test.ts`; the phone's `test/sync/fake_parity_test.dart` and every test file under `apps/mobile/test` that calls `acceptHeld` or `rejectHeld`.

## Where you work

- Make two worktrees of your own:
  - `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-i1b-fix2-ver {{HEAD}}`;
  - the same at `e6b600529f0191f13d6af6c492d40576d3433538` as `p6-i1b-fix2-ver-base`.

  Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`.
  Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell sets the environment `CLAUDE.md` gives. In each worktree run
  `pnpm install --frozen-lockfile` first, and
  `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases. A scratch database of your own for a
  probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `ver_i1bfix2_`, and drop it
  when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent may share the
  machine. Never run a whole suite, `tools/live-sync.sh` or `tools/ci-local.sh`. An end-to-end spec
  runs only under the lock: `flock <scratch>/ci.lock …`.
- You may write probe tests and scripts in your worktrees to show a finding. Never commit, never
  push. Copy each probe that shows a finding to `<scratch>/p6/verify-i1b-fix2/probes/` as you go, with its output.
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

Write your report to `<scratch>/p6/verify-i1b-fix2/verify.md` as you go, so a stop leaves it. It holds:

- your findings;
- your limits;
- your questions;
- what you checked and found sound, one line each;
- the probes' paths.

If whoever started you asks for a structured answer, give: the report's path; `findings`, each with
an ID, a title, its severity, its path, the failure, its probe, the fix and whether it changes a
migration; `questions`, the limits among them, each starting "Limit:"; and `sound`.
