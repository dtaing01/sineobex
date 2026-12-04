#!/bin/bash
# run-probe.sh <head|base> <probe-file> <log-name> [extra flutter test args...]
# Copies a probe into test/design of my worktree, runs it under nice, saves the log, deletes the copy.
export PATH=/opt/flutter/bin:/opt/bin:$PATH
case $1 in head) W=/home/user/sineobex/.claude/worktrees/p6-w2-ver-r6;; base) W=/home/user/sineobex/.claude/worktrees/p6-w2-ver-r6-base;; *) echo bad; exit 2;; esac
P=$2
L=<scratch>/p6/verify-r6/work/$3
shift 3
B=$(basename $P)
cp $P $W/apps/mobile/test/design/$B
(cd $W/apps/mobile && flock <scratch>/p6/verify-r6/run.lock nice -n 10 flutter test test/design/$B --reporter expanded "$@" > $L 2>&1; echo "EXIT $?" >> $L)
rm -f $W/apps/mobile/test/design/$B
tail -2 $L
