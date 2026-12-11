#!/bin/bash
# I2-fix's bites at its head 03e0639: the 11 of I2's bites F3 and F8 moved (re-pointed), then the
# round's own 17 together. One bite run at a time; nothing else runs suites meanwhile.
export PATH=/opt/flutter/bin:/opt/bin:$PATH
export TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres
S=<scratch>
B=$S/bite-wt; O=$S/p6/i2-fix/head-bites
pg_isready -q -h localhost || pg_ctlcluster 16 main start
git -C $B checkout -q --detach 03e0639a24cd59a0233b7b3c52660ae13b2cb50e || exit 2
echo "bite-wt at $(git -C $B rev-parse HEAD) $(date -u +%FT%TZ)" > $O/summary.txt
node $B/tools/bites.mjs $S/p6/i2-fix/i2-repointed.json $B > $O/repointed.log 2>&1
echo "repointed exit $? $(date -u +%FT%TZ)" >> $O/summary.txt
node $B/tools/bites.mjs $B/docs/plan/phase-6-orders-inventory-alerts/bites/i2-fix.json $B > $O/round.log 2>&1
echo "round exit $? $(date -u +%FT%TZ)" >> $O/summary.txt
git -C $B status --porcelain | wc -l | sed 's/^/dirty-lines /' >> $O/summary.txt
echo done >> $O/summary.txt
