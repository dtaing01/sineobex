#!/bin/bash
# The API's and the phone's whole suites, once each, under the shared lock.
export PATH=/opt/flutter/bin:/opt/bin:$PATH
export TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres
W=<scratch>/p6/i1b-fix3
L=<scratch>/ci.lock
WT=/home/user/sineobex/.claude/worktrees/p6-i1b-fix3
echo "waiting for the lock $(date -u +%H:%M:%S)" > $W/c7-suites.status
flock $L bash -c "echo \"api start \$(date -u +%H:%M:%S)\" >> $W/c7-suites.status; cd $WT && pnpm -s --filter @sineobex/api test > $W/c7-api-suite.log 2>&1; echo \"api exit \$? \$(date -u +%H:%M:%S)\" >> $W/c7-suites.status"
flock $L bash -c "echo \"phone start \$(date -u +%H:%M:%S)\" >> $W/c7-suites.status; cd $WT/apps/mobile && { tool/format_check.sh && flutter analyze --fatal-infos && flutter test; } > $W/c7-phone-suite.log 2>&1; echo \"phone exit \$? \$(date -u +%H:%M:%S)\" >> $W/c7-suites.status"
echo "done $(date -u +%H:%M:%S)" >> $W/c7-suites.status
