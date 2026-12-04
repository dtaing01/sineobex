#!/usr/bin/env bash
# Prepares the e2e database and runs one portal spec (or all), from the I1a worktree.
set -uo pipefail
export PATH=/opt/flutter/bin:/opt/bin:$PATH PORTAL_ENV=test PW_CHROMIUM_PATH=/opt/pw-browsers/chromium
cd /home/user/sineobex/.claude/worktrees/p6-i1a
ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/e2e-db.sh >/dev/null || { echo "e2e-db failed"; exit 2; }
cd apps/portal && CI=1 pnpm -s test:a11y "$@"
