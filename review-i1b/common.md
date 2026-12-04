You review one unit of phase 6 of Sineobex before it lands: **I1b**, the two synced entities of orders and patient alerts, the writer of stock movements, their read rule, the phone's side and the phone's test server's mirror. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to. Sync is where a wrong line loses a write, moves stock twice or shows a patient's details to the wrong reader, and the phone's test server is the only check most phone tests have of the real API: a rule it mirrors wrongly passes every phone test. This review comes before the push.

## What you review

- The design: `docs/design/phase-6-orders-inventory-alerts.md`: its I1 Status row and "As built" paragraph (what I1a built), 5.1, 5.2, 5.4's "On the server", 5.5, 6 (all of it), 9, 10.2's rows for I1b's cards, 11's rows the markers name, and 13.4's I1b table (search for `| I1-wire |`).
- The unit's brief: `{{S}}/p6/unit-i1b.md`, with the rules every unit follows in `{{S}}/p6/unit-common.md`.
- Its commits: `{{RANGE}}`, now at `{{HEAD}}`, on top of `{{BASE}}` ({{BASE_DESC}}).
- Its report: `{{S}}/p6/reports/i1b.md`, and its bites, `{{S}}/p6/i1b/bites.json`. Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite it lists, by script, separately: spend your time where a bite can't look.

{{LENS}}

## Where you work

- Make a worktree of your own: `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/{{WTNAME}} {{HEAD}}`. Check it with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres`. In your worktree run `pnpm install --frozen-lockfile` first, and `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases: `(cd db && npx vitest run test/<file>.test.ts)`, `(cd services/api && npx vitest run test/<file>.test.ts -t '<name>')`. A scratch database of your own for a probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `rev_i1b_`, and drop it when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent shares the machine's 4 cores. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or `tools/ci-local.sh`.
- You may write probe tests and scripts in your worktree to show a finding. Never commit, never push. Copy each probe that shows a finding to `{{S}}/p6/review-i1b/{{PROBES}}/` as you go, with its output.
- Remove your worktree when you are done (`git -C /home/user/sineobex worktree remove --force <path>`), after copying what you need, and drop every scratch database you made.

## What a finding is

A finding is a defect you can show: a rule of the design not held; a write lost, or applied twice; stock moved twice, or not at all, or at the wrong place, time or outing; a change refused that the design accepts or holds, or a refusal with no fix; a queue a fault stops; another team's row reachable, writable or counted; a reader shown what the read rule hides (an order, a void reason, a sensitive alert), or a held change shown or counted for a reviewer the rule hides it from; an audit event missing, outside its change's transaction, or carrying an item, a bag, a reason, a result, an alert's text or whether it is sensitive; the phone's test server answering otherwise than the real API; the phone's store losing or leaking work; a test or a vector that passes without the rule it claims to hold; a broken rule that never bends; words that mislead.

For each one, give its path and line; the failure, as concrete inputs and the wrong outcome; a probe that fails on `{{HEAD}}` where you can write one, its file and its output; a severity (blocker: a rule that never bends, or a wrong answer a phone, the portal or a later unit would build on; major; minor); and the fix you propose. Say whether the fix belongs to I1b or to another unit's file (I1a's functions or tables, a shared helper): a fix in a merged migration is a new migration.

Something you suspect but could not show is a question, not a finding. List those apart, with what you tried.

## Report

Write your report to `{{S}}/p6/review-i1b/{{REPORT}}` as you go, so a stop leaves it. It holds your findings, your questions, what you checked and found sound (one line each), and the probes' paths. Return the same as structured output.
