#!/bin/bash
# run-probe.sh <probe-file> <log-name> [extra flutter test args...]
# Copies a probe into test/design of the w2fix-r4 worktree, runs it, saves the log, deletes the copy.
export PATH=/opt/flutter/bin:/opt/bin:$PATH
W=/home/user/sineobex/.claude/worktrees/p6-w2fix-r4
S=<scratch>/p6/w2fix-r4
P=$1
L=$S/logs/$2
shift 2
B=$(basename $P)
cp $P $W/apps/mobile/test/design/$B
(cd $W/apps/mobile && flutter test test/design/$B --reporter expanded "$@" > $L 2>&1; echo "EXIT $?" >> $L)
rm -f $W/apps/mobile/test/design/$B
tail -n 3 $L
