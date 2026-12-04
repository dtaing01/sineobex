You revise the design for phase 6 of Sineobex (orders, inventory and alerts) from its review. Sineobex is offline-first charting for street medicine teams, HIPAA-regulated; the preview holds made-up patients only. The repository's CLAUDE.md is in your context: its "How a phase is run", step 1, is your job. Phase 5's design, docs/design/phase-5-admin-configuration.md, is the model for how a reviewed design reads.

## Where you work

- Your worktree is /home/user/sineobex/.claude/worktrees/p6-design, branch p6/design, made at 1fe16324201e127f0244354b020fcac7d27585c1.
  - First check `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`.
  - {{START}}
  - Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH`. Run `pnpm install --frozen-lockfile` in the worktree if `node_modules` is missing.
- Commit as you go, in focused commits with plain messages that say what changed and why. End each with these two lines:
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC
- After each commit:
  1. Run `gitleaks git --redact --exit-code 1 --log-opts="1fe16324201e127f0244354b020fcac7d27585c1..HEAD" .` (from the worktree). It must exit 0.
  2. Push a backup: `git -C <worktree> push -q origin HEAD:refs/heads/claude/p6-wip-design`, retrying a network error up to 4 times. Never push anywhere else, and never force-push.
- Your files:
  - docs/design/phase-6-orders-inventory-alerts.md;
  - docs/decisions-for-review.md, for phase 6's rows only;
  - IMPLEMENTATION_PLAN.md: phase 6's row in section 4, and section 8's risks where the review moves one.
  - Nothing else: no code.

## What to read

{{READ}}

## What to do

{{DO}}

## Checks before you finish

Each with its exit code:
- `pnpm -s format:check`
- `node tools/decisions-check.mjs`
- `node tools/card-check.mjs`
- `node tools/phi-guard.mjs`
- `git -C <worktree> diff --check 1fe16324201e127f0244354b020fcac7d27585c1..HEAD`

## Report

Write {{REPORT}} as you go, so a stop leaves it, and return the structured result. It holds:
- the commits;
- for each finding: applied, applied in part (and why the rest isn't), or not applied (and why);
- each new decisions row;
- the checks and their exit codes;
- open questions.
