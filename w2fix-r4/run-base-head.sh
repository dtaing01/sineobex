#!/bin/bash
# Runs the walk and the two semantics probes with apps/mobile/lib's ring file at 58147c9 (base) and at
# the head, the head's test kit in both; then compares them. The ring file is restored after each base run.
export PATH=/opt/flutter/bin:/opt/bin:$PATH
W=/home/user/sineobex/.claude/worktrees/p6-w2fix-r4
S=<scratch>/p6/w2fix-r4
RING=apps/mobile/lib/design/widgets/focus_ring.dart
set -u
for pair in "order:<scratch>/p6/w2fix-r2/probes/verify_r_order_test.dart" "sem2:<scratch>/p6/w2fix-r2/probes/verify_r_semantics_test.dart" "sem3:<scratch>/p6/verify-r3/work/verify_r3_semantics_test.dart"; do
  name=${pair%%:*}; probe=${pair#*:}
  git -C $W diff --quiet -- $RING || { echo "ring file not clean"; exit 1; }
  git -C $W show 58147c908094e45977db54db600cef5640d8173e:$RING > $W/$RING
  bash $S/run-probe.sh $probe $name-base.log
  git -C $W checkout -- $RING
  git -C $W diff --quiet -- $RING || { echo "restore failed"; exit 1; }
  bash $S/run-probe.sh $probe $name-head.log
done
git -C $W status --short
python3 <scratch>/p6/w2fix-r2/tools/walkdiff.py $S/logs/order-base.log $S/logs/order-head.log > $S/logs/order-diff.txt
grep -h '^SEM ' $S/logs/sem2-base.log > $S/logs/sem2-base.txt; grep -h '^SEM ' $S/logs/sem2-head.log > $S/logs/sem2-head.txt
grep -h '^SEM ' $S/logs/sem3-base.log > $S/logs/sem3-base.txt; grep -h '^SEM ' $S/logs/sem3-head.log > $S/logs/sem3-head.txt
echo "order: $(grep -c '^SAME' $S/logs/order-diff.txt) SAME, $(grep -vc '^SAME' $S/logs/order-diff.txt) other"
for n in sem2 sem3; do echo "$n: base $(wc -l < $S/logs/$n-base.txt) head $(wc -l < $S/logs/$n-head.txt) lines; diff lines $(diff $S/logs/$n-base.txt $S/logs/$n-head.txt | grep -c '^[<>]')"; done
echo DONE
