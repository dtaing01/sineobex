#!/usr/bin/env bash
# The ring's and the sign-out's bites on the merged head, one set after another, in the bite worktree.
set -uo pipefail
S=<scratch>
HEAD_SHA=$1
W=$S/bite-wt
O=$S/p6/coord-w2/run
mkdir -p $O
export PATH=/opt/flutter/bin:/opt/bin:$PATH
git -C $W status --short | grep -q . && { echo "bite worktree not clean"; exit 1; }
git -C $W checkout -q --detach "$HEAD_SHA" || { echo "checkout failed"; exit 1; }
echo "head $(git -C $W rev-parse HEAD)"
(cd $W && pnpm install --frozen-lockfile > $O/install.log 2>&1); echo "install $?"
(cd $W/apps/mobile && flutter pub get --enforce-lockfile > $O/pub.log 2>&1); echo "pub $?"
run() { nice -n 15 python3 -I $S/p6/run-bites.py "$2" $W $O/$1 > $O/$1.out 2>&1; echo "$1 $?"; }
run r2 $S/p6/w2fix-r2/bites.json
run r1 $S/p6/w2fix-r2/bites-w2fix-r-reanchored.json
run ering $S/p6/coord-w2/bites-e-ring.json
run they $S/p6/coord-w2/bites.json
run sync $S/p6/coord-w2/bites-sync-touch.json
git -C $W status --short
echo finished
