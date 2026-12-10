#!/usr/bin/env bash
# The landing of I1b's second and third fix rounds and IF-keep, its mechanical steps
# (docs/plan/templates/landing.md, steps 3 and 4):
#   land3.sh merge <fix3 head>   fix3's commits, then IF-keep's 28, onto the landing worktree, which
#                                holds the PR head as pushed and I1b-fix2's four commits (f8acd69)
#   land3.sh repoint             the earlier ring bites file with IF-keep's two re-pointed bites, in
#                                scratch, for the earlier run (the docs commit writes the same file)
#   land3.sh bites               the two rounds' bites and IF-keep's, in full, at the code head
#   land3.sh earlier             every earlier bites file, --changed-since the PR head as pushed
# Each step writes what it found under p6/land3/ and stops at the first thing out of place.
set -uo pipefail
S=<scratch>
C=/home/user/sineobex
L=$S/land-i1b-fix2
B=$S/bite-wt
O=$S/p6/land3
BITES=docs/plan/phase-6-orders-inventory-alerts/bites
FIX2=f8acd698407a5948e9c94207586fd77b7e942641
IFK_BASE=e4b9c56c6d7cf6c3027dcad124001d6f0446a370
IFK_HEAD=035df99f694b26b4906b3da4252a97a60f9cf0c0
export PATH=/opt/flutter/bin:/opt/bin:$PATH TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres
mkdir -p $O

case "${1:-}" in
merge)
  UNIT3=$(git -C $C rev-parse "${2:?fix3 head}^{commit}") || exit 1
  git -C $C fetch -q origin claude/modest-feynman-1bz6ws || exit 1
  PUSHED=$(git -C $C rev-parse FETCH_HEAD)
  [ "$PUSHED" = "$(git -C $C rev-parse HEAD)" ] || { echo "the PR checkout is not at the pushed head"; exit 1; }
  [ "$(git -C $L rev-parse HEAD)" = "$FIX2" ] || { echo "$L is not at $FIX2"; exit 1; }
  [ -z "$(git -C $L status --short)" ] || { echo "$L not clean"; exit 1; }
  [ "$(git -C $L rev-list --count "$PUSHED"..HEAD)" = 4 ] || { echo "$L does not hold four commits on $PUSHED"; exit 1; }
  git -C $C merge-base --is-ancestor $FIX2 "$UNIT3" || { echo "$UNIT3 is not on $FIX2"; exit 1; }
  git -C $L cherry-pick $FIX2.."$UNIT3" > $O/pick-fix3.log 2>&1 || { echo "fix3's cherry-pick stopped: $O/pick-fix3.log"; exit 1; }
  LANDED=$(git -C $L rev-parse HEAD)
  # fix3 was built on f8acd69 itself, so the picks give its tree exactly.
  [ "$(git -C $L rev-parse HEAD^{tree})" = "$(git -C $C rev-parse "$UNIT3^{tree}")" ] || { echo "LANDED's tree is not fix3's"; exit 1; }
  git -C $L cherry-pick $IFK_BASE..$IFK_HEAD > $O/pick-ifkeep.log 2>&1 || { echo "IF-keep's cherry-pick stopped: $O/pick-ifkeep.log"; exit 1; }
  RUN=$(git -C $L rev-parse HEAD)
  # IF-keep's files as IF-keep left them; every other file as LANDED holds it.
  git -C $C diff --name-only $IFK_BASE $IFK_HEAD | sort > $O/ifkeep-files.txt
  git -C $C diff --name-only "$LANDED" "$RUN" | sort > $O/run-files.txt
  cmp -s $O/ifkeep-files.txt $O/run-files.txt || { echo "the picks changed other files than IF-keep's: diff $O/ifkeep-files.txt $O/run-files.txt"; exit 1; }
  while read -r f; do
    [ "$(git -C $C rev-parse "$RUN:$f" 2>/dev/null)" = "$(git -C $C rev-parse "$IFK_HEAD:$f" 2>/dev/null)" ] || { echo "$f differs from IF-keep's"; exit 1; }
  done < $O/ifkeep-files.txt
  { echo "PUSHED=$PUSHED"; echo "UNIT2=$(git -C $C rev-parse 450433a)"; echo "UNIT3=$UNIT3"; echo "LANDED=$LANDED"; echo "RUN=$RUN";
    echo "NCOMMITS=$(git -C $L rev-list --count "$PUSHED".."$LANDED")"; echo "N3=$(git -C $L rev-list --count $FIX2.."$LANDED")";
    echo "NIFK=$(git -C $L rev-list --count "$LANDED".."$RUN")"; } > $O/heads.env
  cat $O/heads.env
  ;;
repoint)
  python3 -I - $L/$BITES/i0-held-and-if-ring.json $S/p6/if-keep/bites-earlier-reanchored.json $O/i0-held-and-if-ring.repointed.json <<'EOF'
import json, sys
src, re_, out = sys.argv[1:4]
earlier = json.load(open(src, encoding='utf-8'))
for r in json.load(open(re_, encoding='utf-8')):
    hits = [b for b in earlier if b['id'] == r['id']]
    assert len(hits) == 1, r['id']
    b = hits[0]
    assert b['file'] == r['file'] and b['tests'] == r['tests'], r['id']
    b['old'], b['new'] = r['old'], r['new']
open(out, 'w', encoding='utf-8').write(json.dumps(earlier, indent=2, ensure_ascii=False) + '\n')
print(len(earlier), 'bites;', 're-pointed written to', out)
EOF
  ;;
bites|earlier)
  . $O/heads.env || exit 1
  pg_isready -h localhost -q || { echo "postgres down"; exit 3; }
  [ -z "$(git -C $B status --short)" ] || { echo "bite worktree not clean"; exit 1; }
  git -C $B checkout -q --detach "$RUN" && [ "$(git -C $B rev-parse HEAD)" = "$RUN" ] || { echo "bite worktree not at $RUN"; exit 1; }
  (cd $B && pnpm install --frozen-lockfile > /dev/null 2>&1 && (cd apps/mobile && flutter pub get --enforce-lockfile > /dev/null 2>&1)) || { echo "install failed"; exit 1; }
  if [ "$1" = bites ]; then
    for f in i1b-fix2 i1b-fix3 if-keep; do
      case $f in
        if-keep) src=$S/p6/if-keep/bites.json ;;
        *) src=$L/$BITES/$f.json ;;
      esac
      [ -f "$src" ] || { echo "no bites file $src"; exit 1; }
      date -u +%FT%TZ > $O/$f.started
      (cd $C && nice -n 15 node tools/bites.mjs "$src" $B > $O/$f.out 2>&1); echo "exit $?" >> $O/$f.out
      date -u +%FT%TZ > $O/$f.finished
      tail -n 3 $O/$f.out
    done
  else
    [ -f $O/i0-held-and-if-ring.repointed.json ] || { echo "run repoint first"; exit 1; }
    for f in i0-held-and-if-ring i1a i1b i1b-fix kit; do
      case $f in
        i0-held-and-if-ring) src=$O/i0-held-and-if-ring.repointed.json ;;
        *) src=$L/$BITES/$f.json ;;
      esac
      (cd $C && nice -n 15 node tools/bites.mjs "$src" $B --changed-since "$PUSHED" > $O/earlier-$f.out 2>&1); echo "exit $?" >> $O/earlier-$f.out
      tail -n 3 $O/earlier-$f.out
    done
  fi
  ;;
*)
  echo "usage: land3.sh merge <fix3 head> | repoint | bites | earlier"; exit 2
  ;;
esac
