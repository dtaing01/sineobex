#!/usr/bin/env bash
# I1a's 379 bites (381 listed, 2 retired) at its landing head, in the coordinator's bite worktree.
set -uo pipefail
S=<scratch>
O=$S/p6/coord-w3
W=$S/bite-wt
H=13071ede4802050615009290714a8ab4b49ea71d
export PATH=/opt/flutter/bin:/opt/bin:$PATH
pg_isready -h localhost -q || { echo "postgres down"; exit 3; }
git -C $W status --short | grep -q . && { echo "bite worktree not clean"; exit 1; }
git -C $W checkout -q --detach $H || exit 1
[ "$(git -C $W rev-parse HEAD)" = $H ] || { echo "bite worktree not at $H"; exit 1; }
date -u +%FT%TZ > $O/bites-started
(cd $S/p6 && nice -n 15 node run-bites2.mjs $O/i1a-bites.json $W > $O/bites-run.out 2>&1); echo "exit $?" >> $O/bites-run.out
date -u +%FT%TZ > $O/bites-finished
git -C $W status --short
tail -3 $O/bites-run.out
