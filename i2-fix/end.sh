#!/bin/bash
# The end of I2's fix round that a usage limit stopped: the brief's checks and the phone suite, at the round's head.
export PATH=/opt/flutter/bin:/opt/bin:$PATH
W=/home/user/sineobex/.claude/worktrees/p6-i2
L=<scratch>/p6/i2-fix/end
echo "head $(git -C $W rev-parse HEAD) $(date -u +%FT%TZ)" > $L/summary.txt
(cd $W && pnpm -s lint > $L/lint.log 2>&1); echo "lint $?" >> $L/summary.txt
(cd $W && pnpm -s format:check > $L/format.log 2>&1); echo "format $?" >> $L/summary.txt
(cd $W && pnpm -s typecheck > $L/typecheck.log 2>&1); echo "typecheck $?" >> $L/summary.txt
(cd $W && node tools/phi-guard.mjs > $L/phi.log 2>&1); echo "phi-guard $?" >> $L/summary.txt
(cd $W && node tools/card-check.mjs > $L/card.log 2>&1); echo "card-check $?" >> $L/summary.txt
(cd $W && node tools/decisions-check.mjs > $L/decisions.log 2>&1); echo "decisions-check $?" >> $L/summary.txt
(cd $W && git diff --check aae74c8c8599b5fb53e4c950f18344d4b7511d50..HEAD > $L/diff-check.log 2>&1); echo "diff-check $?" >> $L/summary.txt
(cd $W/apps/mobile && nice -n 10 flutter test > $L/phone-test.log 2>&1); echo "phone-test $?" >> $L/summary.txt
echo "done $(date -u +%FT%TZ)" >> $L/summary.txt
