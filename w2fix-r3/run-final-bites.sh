#!/bin/sh
# After the whole suite: the earlier ring bites (not the six that change sync files), then T1 to T4's
# own bites again at the head (T2 to T4 changed focus_ring.dart after T1's and T2's ran).
L=<scratch>/p6/w2fix-r3
python3 $L/tools/bite.py $L/bites-earlier.json $(cat $L/earlier-ring-ids.txt) > $L/bites-earlier.log 2>&1
echo "earlier exit $?" >> $L/bites-earlier.log
python3 $L/tools/bite.py $L/bites.json t1-scope-at-end t1-on-to-bar t1-pass-over t1-wrap-nowhere \
  t2-no-list-at-once t2-unbuilt-stops t2-unseen-past-scope t2-keep-press t2-take-after-wait t2-in-order \
  t2-after-focus-moved t3-grid-left-alone t3-into-grid t3-inside-grid t3-grid-shown t3-grid-order \
  t4-top-part t4-kit-pinned > $L/bites-head-t1-t4.log 2>&1
echo "own exit $?" >> $L/bites-head-t1-t4.log
