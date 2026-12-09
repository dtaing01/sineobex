#!/usr/bin/env bash
# Local CI on one commit, in the CI worktree, its log beside the landing's records.
set -uo pipefail
export PATH=/opt/flutter/bin:/opt/bin:$PATH ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres PORTAL_ENV=test PW_CHROMIUM_PATH=/opt/pw-browsers/chromium
S=<scratch>
SHA=${1:?commit}
LOG=$S/p6/land-i1b/ci-local-${SHA:0:7}.log
cd $S/ci-wt || exit 1
[ -z "$(git status --short)" ] || { echo "ci-wt not clean"; exit 1; }
git checkout -q --detach "$SHA" && [ "$(git rev-parse HEAD)" = "$(git rev-parse "$SHA^{commit}")" ] || { echo "checkout failed"; exit 1; }
pg_isready -h localhost -q || { echo "postgres down"; exit 3; }
pnpm install --frozen-lockfile > /dev/null 2>&1 && (cd apps/mobile && flutter pub get --enforce-lockfile > /dev/null 2>&1) || { echo "install failed"; exit 1; }
LOCK_BASE=origin/claude/modest-feynman-1bz6ws tools/ci-local.sh > "$LOG" 2>&1; echo "ci-local exit $?" >> "$LOG"
tail -3 "$LOG"
