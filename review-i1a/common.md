You review one unit of phase 6 of Sineobex before it lands: **I1a**, the schema, the test vectors, the preset fields and the pure functions of orders, stock and alerts. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to. A migration is never edited once it is merged, so what you miss here is fixed only by another migration: this review is the last cheap chance.

## What you review

- The design: `docs/design/phase-6-orders-inventory-alerts.md`, sections 4 (all of it), 5.1 to 5.6, 9, 10.2's rows for I1a's cards, 11's rows the markers name, and 13.4's I1a table (search for `| I1-migration-locations |`).
- The unit's brief: `{{S}}/p6/unit-i1a.md`, with the rules every unit follows in `{{S}}/p6/unit-common.md`.
- Its commits: `{{RANGE}}`, now at `{{HEAD}}`, on top of `{{BASE}}` (phase 6's waves 1 and 2 on the landing branch).
- Its report: `{{S}}/p6/reports/i1a.md`, and its bites, `{{S}}/p6/i1a/bites.json`. Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite it lists, by script, separately: spend your time where a bite can't look.

{{LENS}}

## Where you work

- Make a worktree of your own: `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/{{WTNAME}} {{HEAD}}`. Check it with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres`. In your worktree run `pnpm install --frozen-lockfile` first, and `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases: `(cd db && npx vitest run test/<file>.test.ts)`, `(cd services/api && npx vitest run test/<file>.test.ts -t '<name>')`. A scratch database of your own for a probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `rev_i1a_`, and drop it when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent shares the machine's 4 cores. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or `tools/ci-local.sh`.
- You may write probe tests and scripts in your worktree to show a finding. Never commit, never push. Copy each probe that shows a finding to `{{S}}/p6/review-i1a/{{PROBES}}/` as you go, with its output.
- Remove your worktree when you are done (`git -C /home/user/sineobex worktree remove --force <path>`), after copying what you need, and drop every scratch database you made.

## What a finding is

A finding is a defect you can show: a rule of the design not held, or held only by the API where the design puts it in the database; another team's row reachable or writable; a write the design forbids that the database lets through; a migration that fails on a database holding data, or on Postgres 17; a test or a vector that passes without the rule it claims to hold; a vector whose expected value the design does not give; two sides (the API's TypeScript and the phone's Dart) answering the same input differently; patient details where the rules forbid them; a broken rule that never bends; words that mislead.

For each one, give its path and line; the failure, as concrete inputs and the wrong outcome; a probe that fails on `{{HEAD}}` where you can write one, its file and its output; a severity (blocker: a rule that never bends, or a wrong answer a phone, the portal or a later unit would build on; major; minor); and the fix you propose. Say whether the fix needs the migration changed (it isn't merged yet, so it can be) or can wait for a later card.

Something you suspect but could not show is a question, not a finding. List those apart, with what you tried.

## Report

Write your report to `{{S}}/p6/review-i1a/{{REPORT}}` as you go, so a stop leaves it. It holds your findings, your questions, what you checked and found sound (one line each), and the probes' paths. Return the same as structured output.
