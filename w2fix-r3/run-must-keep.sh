#!/bin/sh
# The verification's probes for what must keep working, at the head and with apps/mobile/lib at the
# base (the kit and the tests stay the head's, so a difference is the code's). Copies are removed and
# lib restored after, whatever happens.
export PATH=/opt/flutter/bin:/opt/bin:$PATH
S=<scratch>/p6
L=$S/w2fix-r3/must-keep
W=/home/user/sineobex/.claude/worktrees/p6-w2fix-r3
D=$W/apps/mobile/test/design
COPIES="verify_r2_cost_test.dart verify_r2_empty_test.dart verify_r2_next_test.dart verify_r2_patients_test.dart verify_r_order_test.dart verify_r_onscreen_test.dart verify_r_onscreen_big_test.dart verify_r_findings_test.dart verify_r_groups_test.dart verify_r_sheet_test.dart verify_r_risk_test.dart"
RUN="verify_r2_cost_test.dart verify_r2_empty_test.dart verify_r2_next_test.dart verify_r2_patients_test.dart verify_r_onscreen_test.dart verify_r_onscreen_big_test.dart verify_r_findings_test.dart verify_r_groups_test.dart verify_r_sheet_test.dart verify_r_risk_test.dart"
cleanup() {
  for f in $COPIES; do rm -f $D/$f; done
  git -C $W checkout HEAD -- apps/mobile/lib
}
trap cleanup EXIT INT TERM
for f in verify_r2_cost_test.dart verify_r2_empty_test.dart verify_r2_next_test.dart verify_r2_patients_test.dart; do cp $S/verify-r2/probes/$f $D/; done
for f in verify_r_order_test.dart verify_r_onscreen_test.dart verify_r_onscreen_big_test.dart verify_r_findings_test.dart verify_r_groups_test.dart verify_r_sheet_test.dart verify_r_risk_test.dart; do cp $S/w2fix-r2/probes/$f $D/; done
for at in head base; do
  if [ $at = base ]; then git -C $W checkout 2fb0fd0 -- apps/mobile/lib; fi
  for f in $RUN; do
    (cd $W/apps/mobile && flutter test test/design/$f --reporter expanded > $L/${f%_test.dart}-$at.log 2>&1)
    echo "$at $f exit $?"
  done
done
