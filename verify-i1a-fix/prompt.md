You verify a fix round of Sineobex's phase 6 before it lands: **I1a-fix**. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to. The migrations this round changes are not merged yet. Once they are, a defect in them is fixed only by another migration, so this check is the last cheap one.

## What you verify

I1a built the schema of orders, stock, patient alerts and push (migrations 0027 to 0031), the test vectors, the pure functions on both sides (the API's TypeScript, the phone's Dart) and three preset fields, at `{{BASE}}`. Two reviews read it:
- `{{S}}/p6/review-i1a/review-a.md`, the schema, with probes in `probes-a/`;
- `{{S}}/p6/review-i1a/review-b.md`, the vectors and functions, with probes in `probes-b/`.

The coordinator sent one fix unit with twelve cards. Its brief, `{{S}}/p6/unit-i1a-fix.md`, is what you hold the code to. Its report is `{{S}}/p6/reports/i1a-fix.md`. Its commits are `{{RANGE}}`, now at `{{HEAD}}`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the unit lists, by script, separately. Spend your time where a bite can't look:
- a finding the fix doesn't close;
- a new defect the new parts bring;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses its intent.

## What to check

1. **Each finding closes.** Run the reviews' probes at `{{HEAD}}` in your worktree:
   - review A's `probes-a/probe-a-review.test.ts`, whose seven cases now pass, each forbidden write refused with its own constraint;
   - review B's `probes-b/f1-sensitive-order-reader.test.ts`, `rb2-rb3-time.test.ts` and its Dart twin, `design-gaps.mjs` (RB-5) and `design-readings.mjs` (RB-8);
   - the differential in `probes-b/diff/` (`gen.mjs`, the two runners, `compare.mjs`), which must show no server/phone difference.

   Then put the base's files under the head's new tests (a second worktree at `{{BASE}}`, or `git checkout {{BASE}} -- <file>` in a scratch copy) and show that each new test fails without its rule.
2. **The as-written reading of the allergy check (F2).** Try to break it, comparing the TypeScript side with the Dart side on each input. Use the unit's differential script, and inputs of your own:
   - right-to-left marks and other format characters (category Cf);
   - zero-width joiners and emoji sequences;
   - digits of other scripts;
   - title-case letters;
   - U+0130 and U+0131;
   - final sigma inside a word;
   - astral letters and lone surrogates;
   - a 3-code-point side in an astral script.
   Then:
   - Look for a false stop the change brings to Latin text the normalized reading kept apart. There should be none: show it either way.
   - Look for a match the normalized reading had that the change loses.
   - Check that the `PLAN-OPEN (BM-91)` markers say what the check can't see, and that `node tools/decisions-check.mjs` passes.
3. **The ties of a movement and an alert (F7, F6).** Write, as the app's role with a team set, every sequence the design's writers will write, and see each taken:
   - an order and its dispense, from a bag and from team stock;
   - a void and its movement;
   - a late order after a count, absorbed, and a late void after a recount, absorbed;
   - a restock pair;
   - a receipt;
   - a set-up count and a correction, including a line of 0;
   - Not carried;
   - an alert opened by a movement on an outing, and closed by a later one;
   - a held order accepted later.

   Then write each wrong row of review A's C1 to C11 (`probes-a/candidates.sql`) and see each refused, class 23, with its own constraint. Check the guard on Postgres 16 behaves as the brief says. Look for anything version-specific, since CI also runs 17.
4. **The push outbox (F5).** Check the shape `queuePush` (I3) will write: `<user id>:<message key>:<UTC hour>`, as the design's 5.6 and 7 give it. It is taken, and review A's three values and another person's or another key's are refused. Check every `last_error` code outside the list is refused, and the list's are taken.
5. **The read rule (F1) and the vectors (F3, F4).**
   - Run `orderVisibleTo` over all 2,304 combinations of its inputs on both sides against the design's 5.1, worked by hand, as review B's differential did.
   - The instants: check that a phone `DateTime` with microseconds and the server's `Date` give one answer.
   - Run every refused service date on both sides.
   - Check every new vector's expected value against the design and the brief.
6. **The note outlives an unknown map (F8), and the bundle's version goes with its bundle (F6).** Check that no case of I1a's or of this round depends on the old shape.
7. **The chart registry (F10) and the portal (F11).**
   - The API's `patients-charts.test.ts` passes.
   - The portal's update review of a platform item at version 2 shows "Sensitivity" with design 8's words, and no raw key or code. Check it through the portal's unit test for `review.ts`.
   - `presets-pages.spec.ts` passes. Run it only under the lock: `flock {{S}}/ci.lock …`, as CLAUDE.md says.
8. **Tests changed outside the unit's files.** Run `git diff {{BASE}}..{{HEAD}} --stat` and read every changed test the brief's file list does not name. A change that hides another change of behaviour is a finding.
9. **Everything else holds.** Run the database test files of 0027 to 0031 and `patient-of-change-team.test.ts`, the five vector readers on each side, and the presets package's tests, one file at a time.

## Where you work

- Make two worktrees of your own:
  - `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-i1a-ver {{HEAD}}`;
  - the same at `{{BASE}}` as `p6-i1a-ver-base`.

  Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres`. In each worktree run `pnpm install --frozen-lockfile` first, and `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases. A scratch database of your own for a probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `ver_i1a_`, and drop it when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent shares the machine's 4 cores. Never run a whole suite, `tools/live-sync.sh` or `tools/ci-local.sh`. The one end-to-end spec of check 7 runs under the lock.
- You may write probe tests and scripts in your worktrees to show a finding. Never commit, never push. Copy each probe that shows a finding to `{{S}}/p6/verify-i1a-fix/probes/` as you go, with its output.
- Remove both worktrees when you are done (`git -C /home/user/sineobex worktree remove --force <path>`), after copying what you need, and drop every scratch database you made.

## What a finding is

A finding is a defect you can show:
- a review finding not closed;
- a write the design's writers will make that the new checks refuse;
- a write the design forbids that the database lets through;
- the two sides answering one input differently;
- a vector whose expected value the design and the brief don't give;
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

Write your report to `{{S}}/p6/verify-i1a-fix/verify.md` as you go, so a stop leaves it. It holds:
- your findings;
- your limits;
- your questions;
- what you checked and found sound, one line each;
- the probes' paths.

Return the same as structured output, the limits among the questions, each starting "Limit:".
