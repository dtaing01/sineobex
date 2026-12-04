#!/bin/bash
# run-probe.sh <worktree-name> <probe-file> <log-name> [extra flutter test args...]
# Copies a probe into test/design of the worktree, runs it under nice, saves the log, deletes the copy.
export PATH=/opt/flutter/bin:/opt/bin:$PATH
W=/home/user/sineobex/.claude/worktrees/$1
P=$2
L=<scratch>/p6/verify-r3/work/$3
shift 3
B=$(basename $P)
cp $P $W/apps/mobile/test/design/$B
(cd $W/apps/mobile && nice -n 10 flutter test test/design/$B --reporter expanded "$@" > $L 2>&1; echo "EXIT $?" >> $L)
rm -f $W/apps/mobile/test/design/$B
tail -3 $L
