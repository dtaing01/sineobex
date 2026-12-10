#!/usr/bin/env bash
# After local CI on the landing's docs commit: check the log, recount the contract's tests in the CI
# worktree and write the counts the PR description names (p6/counts-land3.json). Pushes nothing.
set -uo pipefail
S=<scratch>
HEAD=de23687037122a15557a2483e76f679dc7a95446
LOG=$S/p6/land-i1b/ci-local-de23687.log
CI=$S/ci-wt
O=$S/p6/counts-land3
export PATH=/opt/flutter/bin:/opt/bin:$PATH
mkdir -p $O

grep -q 'All local CI checks passed' $LOG || { echo "the log holds no pass"; exit 1; }
tail -3 $LOG | grep -qx 'ci-local exit 0' || { echo "the log does not end in exit 0"; tail -3 $LOG; exit 1; }
[ "$(git -C $CI rev-parse HEAD)" = "$HEAD" ] || { echo "the CI worktree is not at $HEAD"; exit 1; }
[ -z "$(git -C $CI status --porcelain)" ] || { echo "the CI worktree changed"; git -C $CI status --short | head; exit 1; }

(cd $CI/packages/contract && pnpm -s exec vitest run --reporter=json --outputFile=$O/contract.json > /dev/null 2> $O/contract.err)
echo "contract vitest exit $?"
python3 -I - "$LOG" "$HEAD" "$O/contract.json" "$S/p6/counts-i1b.json" "$S/p6/ci-counts.py" > $S/p6/counts-land3.json <<'EOF'
import json, subprocess, sys
log, head, contract, before, counts = sys.argv[1:6]
c = json.load(open(contract, encoding='utf-8'))
assert c['numFailedTests'] == 0 and c['numTotalTests'] == c['numPassedTests'], c['numTotalTests']
out = json.loads(subprocess.run([sys.executable, '-I', counts, log, head, '--unit-changed-ok'],
                                capture_output=True, text=True, check=True).stdout)
b = json.load(open(before, encoding='utf-8'))
for k in ('forms', 'presets', 'portal', 'tools'):
    out[k] = b[k]
out['contract'] = f"{c['numTotalTests']:,}"
print(json.dumps(out))
EOF
echo "counts exit $?"
cat $S/p6/counts-land3.json
