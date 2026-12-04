#!/usr/bin/env bash
# Wave 2's bites on the landing head, one set after another, in the bite worktree.
set -uo pipefail
S=<scratch>
HEAD_SHA=$1
W=$S/bite-wt
O=$S/p6/w2-bites3
export PATH=/opt/flutter/bin:/opt/bin:$PATH
git -C $W checkout -q --detach "$HEAD_SHA" || { echo "checkout failed"; exit 1; }
echo "head $(git -C $W rev-parse HEAD)"
(cd $W && pnpm install --frozen-lockfile > $O/install.log 2>&1); echo "install $?"
(cd $W/apps/mobile && flutter pub get --enforce-lockfile > $O/pub.log 2>&1); echo "pub $?"
python3 -I $S/p6/run-bites.py $O/bites-s-landed.json $W $O/s > $O/s.out 2>&1; echo "s $?"
python3 -I $S/p6/run-bites.py $S/p6/w2fix-r/bites.json $W $O/r > $O/r.out 2>&1; echo "r $?"
python3 -I $S/p6/run-bites.py $O/bites.json $W $O/e > $O/e.out 2>&1; echo "e $?"
git -C $W status --short
echo finished
