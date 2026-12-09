#!/usr/bin/env bash
# The landing's bites, detached so no tool's time limit stops one mid-bite.
S=<scratch>
O=$S/p6/land-i1b
rm -f $O/bites-all.done
bash $S/p6/land-i1b.sh bites > $O/bites-step.log 2>&1; echo "bites step exit $?" >> $O/bites-step.log
bash $S/p6/land-i1b.sh earlier > $O/earlier-step.log 2>&1; echo "earlier step exit $?" >> $O/earlier-step.log
date -u +%FT%TZ > $O/bites-all.done
