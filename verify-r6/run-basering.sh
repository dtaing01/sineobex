#!/bin/bash
# run-basering.sh <probe-file> <log-name> [extra flutter test args...]
# The base's ring file under the head's tests (head worktree), the probe copied into test/design; both restored after.
# Holds the run lock for the whole swap, so no head run meets the base's ring.
export PATH=/opt/flutter/bin:/opt/bin:$PATH
V=<scratch>/p6/verify-r6
W=/home/user/sineobex/.claude/worktrees/p6-w2-ver-r6
D=$W/apps/mobile
P=$1
L=$V/work/$2
shift 2
B=$(basename $P)
(
  flock 9
  git -C $W show c5095089b0e98b757041951a53f286b8a06fea53:apps/mobile/lib/design/widgets/focus_ring.dart > $D/lib/design/widgets/focus_ring.dart
  cp $P $D/test/design/$B
  (cd $D && nice -n 10 flutter test test/design/$B --reporter expanded "$@" > $L 2>&1; echo "EXIT $?" >> $L)
  rm -f $D/test/design/$B
  git -C $W checkout -- apps/mobile/lib/design/widgets/focus_ring.dart
  git -C $W status --short
) 9>$V/run.lock
tail -2 $L
