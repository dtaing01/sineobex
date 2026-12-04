#!/usr/bin/env python3
"""Three-way merge of docs/decisions-for-review.md by table row and cell, for a cherry-pick that
conflicts in it. usage: merge-decisions.py <worktree>  (during a stopped cherry-pick)

Rows are keyed by their ID cell (`| PL-35 |`). For each row and cell: a cell only one side changed
from the base takes that side's text; a cell both changed alike is kept; a cell both changed apart
stops the merge. A row only one side added is kept, after the row it follows there. Any line outside
the tables that the picked commit changed stops the merge. Writes the file and stages it."""
import re, subprocess, sys

wt = sys.argv[1]
PATH = 'docs/decisions-for-review.md'
git = lambda *a: subprocess.run(['git', '-C', wt, *a], capture_output=True, text=True, check=True).stdout
base = git('show', f'CHERRY_PICK_HEAD~1:{PATH}').split('\n')
ours = git('show', f'HEAD:{PATH}').split('\n')
theirs = git('show', f'CHERRY_PICK_HEAD:{PATH}').split('\n')
ROW = re.compile(r'^\| ([A-Z]{2,3}-\d+) \|')
rid = lambda line: (m := ROW.match(line)) and m.group(1)
rows = lambda lines: {rid(l): l for l in lines if rid(l)}
B, O, T = rows(base), rows(ours), rows(theirs)

other_b = [l for l in base if not rid(l)]
other_t = [l for l in theirs if not rid(l)]
if other_b != other_t:
    sys.exit('the picked commit changed a line outside the tables: merge by hand')

def merge_row(key):
    b, o, t = B.get(key), O.get(key), T.get(key)
    if t is None or t == b: return o
    if o is None or o == b: return t
    if o == t: return o
    bc, oc, tc = b.split(' | '), o.split(' | '), t.split(' | ')
    if not (len(bc) == len(oc) == len(tc)):
        sys.exit(f'{key}: the sides differ in their number of cells: merge by hand')
    out = []
    for i, (x, y, z) in enumerate(zip(bc, oc, tc)):
        if y == z or z == x: out.append(y)
        elif y == x: out.append(z)
        else: sys.exit(f'{key}: cell {i} changed on both sides:\n  HEAD: {y}\n  pick: {z}')
    return ' | '.join(out)

merged = []
for line in ours:
    key = rid(line)
    merged.append(merge_row(key) if key else line)
# Rows the picked commit added, placed after the row they follow in it.
for i, line in enumerate(theirs):
    key = rid(line)
    if key and key not in O and key not in B:
        prev = next((rid(l) for l in reversed(theirs[:i]) if rid(l)), None)
        at = next((j for j, l in enumerate(merged) if rid(l) == prev), None)
        if at is None: sys.exit(f'{key}: cannot place the added row: merge by hand')
        merged.insert(at + 1, line)
gone = [k for k in B if k not in T and k in O]
if gone: sys.exit(f'the picked commit removed rows {gone}: merge by hand')
open(f'{wt}/{PATH}', 'w', encoding='utf-8').write('\n'.join(merged))
git('add', PATH)
changed = [k for k in O if merge_row(k) != O[k]]
print(f'merged: {len(changed)} row(s) of HEAD changed by the pick: {", ".join(changed)}')
