You review phase 6's first wave of Sineobex before it lands. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to.

## What landed on the landing branch, and what you review

The landing branch `p6/land` is at `01410f8`, on top of the PR head `cefaa34` (phase 5 closed, phase 6 designed). The phase 6 design is `docs/design/phase-6-orders-inventory-alerts.md`. Read its section 2.3, "How this phase is built", and 13.4's rows I0-sweep and I0-split (search for `| I0-sweep |`).

- **I0-sweep**, 13 commits, `cefaa34..1f3102f`, all under `services/api/`. The API names the team in its own SQL wherever row-level security had been the only line (D5, D146; plan risk 13 in `IMPLEMENTATION_PLAN.md` section 8). `EntityRules.load(tx, teamId, id, lock)` takes the team, and so does every entity's load. The unit's scan found 15 more reads or writes by id in nine files. Its tests run the handlers on a connection that bypasses row-level security, with two teams: `services/api/test/bypass-scope.ts`, and the describe in `services/api/test/sync.test.ts` named "the API’s own team filter, on a connection that bypasses row-level security".
  - The unit's own report, with its list of every read or write by id it left without a team and why: `<scratch>/p6/reports/i0-sweep.md`. Treat its claims as claims to check, not facts.
- **I0-split**, two commits, `a613cd9` and `0d6ef33`.
  - The portal's end-to-end job runs in four shards in `.github/workflows/ci.yml`. A gate job, `portal-result`, keeps the old check name.
  - `tools/ci-local.sh` runs the database and API suites side by side, and the shards one after another.
  - presets-pages.spec.ts's describes each became a shard group of their own.
  - New tests are in `tools/test/` (`workflow.mjs`, `e2e-shards.test.mjs`, `ci-local.test.mjs`, `setup-checks.test.mjs`).
  - Its report: `<scratch>/p6/reports/i0-split.md`.
- **The coordinator's fix**, `01410f8`. The note form's and the correction sheet's date fields used to hold a typed date's range to the phone's real clock. They now use the screen's clock (`todayOf`), passed through `FieldHost` and `NoteForm`.

## Where you work

- Your worktree is given below, detached at `01410f8`. Check first with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH`. Run `pnpm install --frozen-lockfile` in your worktree first. For the phone, also run `(cd apps/mobile && flutter pub get --enforce-lockfile)`.
- API test files make their own scratch databases: `export TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres`, then `(cd services/api && npx vitest run test/<file>.test.ts -t '<name>')`. Never run the portal's end-to-end tests, `tools/live-sync.sh` or `tools/ci-local.sh`: they use fixed ports another run may hold. Never run a whole suite: another job shares the machine's 4 cores. Run single files or single cases.
- You may write probe tests in your worktree to show a finding. Never commit, never push.

## What a finding is

A finding is a defect you can show:
- a path the API reads or writes by id where another team's row can be reached on the bypass connection;
- a team passed wrongly, so that a legitimate request is refused or reads nothing;
- a test that passes without the rule it claims to hold;
- a CI gate that passes when a shard failed or never ran;
- a test that the split drops or runs twice;
- a broken rule that never bends.

For each one, give:
- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe test that fails on `01410f8` where you can write one: its file, and its output;
- a severity: blocker (a rule that never bends, or a wrong answer a phone or the portal would see), major, or minor;
- the fix you propose.

Something you suspect but could not show is a question, not a finding. List those apart.

## Report

Write your report to the path given below as you go, so a stop leaves it. It holds your findings, your questions, what you checked and found sound (one line each), and the probes' paths. Return the same as structured output.
