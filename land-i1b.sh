#!/usr/bin/env bash
# I1b's landing, its mechanical steps (docs/plan/templates/landing.md, steps 3 and 4):
#   land-i1b.sh merge <unit head>   the landing worktree at the PR head as pushed, I1b's commits on it
#   land-i1b.sh bites               I1b's and its fix round's bites at the landed code head
#   land-i1b.sh earlier             every earlier bites file, --changed-since the PR head as pushed
# Each step writes what it found under p6/land-i1b/ and stops at the first thing out of place.
set -uo pipefail
S=<scratch>
C=/home/user/sineobex
L=$S/land-i1b
B=$S/bite-wt
O=$S/p6/land-i1b
BITES=docs/plan/phase-6-orders-inventory-alerts/bites
export PATH=/opt/flutter/bin:/opt/bin:$PATH TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres
mkdir -p $O

case "${1:-}" in
merge)
  UNIT=${2:?unit head}
  git -C $C fetch -q origin claude/modest-feynman-1bz6ws || exit 1
  PUSHED=$(git -C $C rev-parse FETCH_HEAD)
  [ "$PUSHED" = "$(git -C $C rev-parse HEAD)" ] || { echo "the PR checkout is not at the pushed head"; exit 1; }
  # I1b sits on I1a's landed head; the push since then (the kit) changed documents and tools only.
  git -C $C merge-base --is-ancestor 78e2d1b "$UNIT" || { echo "$UNIT is not on 78e2d1b"; exit 1; }
  if git -C $C diff --name-only 78e2d1b "$PUSHED" | grep -v -E '^(docs/|tools/|AGENTS\.md|CLAUDE\.md|README\.md)'; then
    echo "the push since I1a's landing changed more than documents and tools: read it first"; exit 1
  fi
  [ -e $L ] && { echo "$L exists"; exit 1; }
  git -C $C worktree add -q -b p6/land-i1b $L "$PUSHED" || exit 1
  git -C $L cherry-pick 78e2d1b.."$UNIT" > $O/pick.log 2>&1 || { echo "cherry-pick stopped: $O/pick.log"; exit 1; }
  LANDED=$(git -C $L rev-parse HEAD)
  # The landed tree is the unit's with the kit's push on top: each path either as the unit holds it,
  # or as the push holds it, or (the decisions document) both sides' changes merged.
  for f in $(git -C $C diff --name-only "$UNIT" "$LANDED"); do
    if [ "$(git -C $C rev-parse "$LANDED:$f" 2>/dev/null)" != "$(git -C $C rev-parse "$PUSHED:$f" 2>/dev/null)" ] &&
       [ "$f" != docs/decisions-for-review.md ]; then
      echo "$f differs from both the unit and the pushed head"; exit 1
    fi
  done
  { echo "PUSHED=$PUSHED"; echo "UNIT=$(git -C $C rev-parse "$UNIT")"; echo "LANDED=$LANDED";
    echo "NCOMMITS=$(git -C $L rev-list --count "$PUSHED"..HEAD)"; echo "NFIX=$(git -C $C rev-list --count 41699df.."$UNIT")"; } > $O/heads.env
  cat $O/heads.env
  ;;
bites|earlier)
  . $O/heads.env || exit 1
  pg_isready -h localhost -q || { echo "postgres down"; exit 3; }
  [ -z "$(git -C $B status --short)" ] || { echo "bite worktree not clean"; exit 1; }
  git -C $B checkout -q --detach "$LANDED" && [ "$(git -C $B rev-parse HEAD)" = "$LANDED" ] || { echo "bite worktree not at $LANDED"; exit 1; }
  (cd $B && pnpm install --frozen-lockfile > /dev/null 2>&1 && (cd apps/mobile && flutter pub get --enforce-lockfile > /dev/null 2>&1)) || { echo "install failed"; exit 1; }
  if [ "$1" = bites ]; then
    for f in i1b i1b-fix; do
      src=$S/p6/$f/bites.json
      date -u +%FT%TZ > $O/$f.started
      (cd $C && nice -n 15 node tools/bites.mjs "$src" $B > $O/$f.out 2>&1); echo "exit $?" >> $O/$f.out
      date -u +%FT%TZ > $O/$f.finished
      tail -3 $O/$f.out
    done
  else
    for f in i0-held-and-if-ring i1a kit; do
      (cd $C && nice -n 15 node tools/bites.mjs $L/$BITES/$f.json $B --changed-since "$PUSHED" > $O/earlier-$f.out 2>&1); echo "exit $?" >> $O/earlier-$f.out
      tail -3 $O/earlier-$f.out
    done
  fi
  [ -z "$(git -C $B status --short)" ] || { echo "bite worktree left changed"; exit 1; }
  ;;
*) echo "usage: land-i1b.sh merge <unit head> | bites | earlier" >&2; exit 2 ;;
esac
