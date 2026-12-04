#!/bin/bash
# run-files.sh <head|base> <log-prefix> <test files...>: runs each file in turn under nice, one log each.
export PATH=/opt/flutter/bin:/opt/bin:$PATH
case $1 in head) W=/home/user/sineobex/.claude/worktrees/p6-w2-ver-r6;; base) W=/home/user/sineobex/.claude/worktrees/p6-w2-ver-r6-base;; *) echo bad; exit 2;; esac
P=$2
shift 2
L=<scratch>/p6/verify-r6/work
for f in "$@"; do
  n=$(basename $f .dart)
  (cd $W/apps/mobile && nice -n 10 flutter test $f --reporter expanded > $L/$P-$n.log 2>&1; echo "EXIT $?" >> $L/$P-$n.log)
  echo "$n: $(grep -E '^[0-9:]+ \+[0-9]+' $L/$P-$n.log | tail -1 | cut -c1-200)"
done
