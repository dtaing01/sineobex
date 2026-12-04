You verify the fixes to phase 6's second wave of Sineobex before it lands. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to.

## What you verify

Wave 2 is two units on the phone:
- I0-held: a change whose answers keep naming another hash backs off alone and becomes a sync fault (plan risk 16, TM-39, D147).
- IF-ring: the focus ring (plan risk 15).

They were merged on the landing branch `p6/land` at `477e289`, on top of the PR head `a32fb61`. Two independent reviews read them:
- review A, the sync lens: {{S}}/p6/review-w2/review-a.md, probes in `probes-a/`;
- review B, the screens and the ring: {{S}}/p6/review-w2/review-b.md, probes in `probes-b/`.

The coordinator triaged their findings and sent two fix units, each with a brief:
- **w2fix-s** (level X), the sync findings. Brief: {{S}}/p6/unit-w2fix-s.md. Report: {{S}}/p6/reports/w2fix-s.md. Commits: `{{S_RANGE}}`.
- **w2fix-r** (level R), the ring findings. Brief: {{S}}/p6/unit-w2fix-r.md. Report: {{S}}/p6/reports/w2fix-r.md. Commits: `{{R_RANGE}}`.

Both are now on `p6/land` at `{{HEAD}}`. Each brief ends with "Not in this round": those items were left out on purpose and are not findings, unless a fix made one worse.

Treat the reports' claims as claims to check, not facts. The coordinator re-runs every bite the units list, by script, separately. Spend your time where a bite can't look:
- a finding the fix doesn't close (run the review's own probe against `{{HEAD}}`);
- a new defect the fix brings, above all on a path the fix touched that its tests don't reach;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses the brief's intent.

## Where you work

- Your worktree is given below, detached at `{{HEAD}}`. Check first with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH`. For the phone, run `(cd <worktree>/apps/mobile && flutter pub get --enforce-lockfile)` first. If you need the API, run `pnpm install --frozen-lockfile` in your worktree, `export TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres`, then `(cd services/api && npx vitest run test/<file>.test.ts -t '<name>')`: each API test file makes its own scratch database.
- Run single test files, or single cases (`flutter test test/<file>.dart --plain-name '<name>'`), one at a time, under `nice -n 10`. The machine's 4 cores are shared with another verifier and the coordinator's bite runs. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or `tools/ci-local.sh` (they use fixed ports another run may hold).
- You may write probe tests in your worktree to show a finding. Never commit, never push. Copy each probe that shows a finding to `{{S}}/p6/verify-w2/probes-{{LENS}}/` as you go.

## What a finding is

A finding is a defect you can show:
- a review finding the fix was meant to close and didn't;
- a change lost, confirmed without its hash, sent out of an order the server needs, sent early where the brief says it waits, or stuck where the design says it goes;
- a rule that never bends broken (CLAUDE.md);
- the test server no longer mirroring the API on a rule the fix changed;
- a screen that fails its accessibility checks in Day, Night run or High contrast, at 200% text or at 320 px, or offline; a focus ring that is wrong, missing, cut off, misplaced or costs frames it shouldn't; a Tab order that changed;
- a test that passes without the rule it claims to hold;
- words that mislead the person.

For each one, give:
- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe test that fails on `{{HEAD}}` where you can write one: its file, and its output;
- a severity: blocker (a rule that never bends, or a wrong outcome a person would meet), major, or minor;
- the fix you propose.

Something you suspect but could not show is a question, not a finding. List those apart, with what you tried.

## Report

Write your report to `{{S}}/p6/verify-w2/verify-{{LENS}}.md` as you go, so a stop leaves it. It holds your findings, your questions, what you checked and found sound (one line each), and the probes' paths. Return the same as structured output.

