# Compares the N-1 per-kind probe's API and test server summaries, cell by cell, on what both record.
import json, sys
api = {c['label']: c for c in json.load(open(sys.argv[1]))['cells']}
fake = {c['label']: c for c in json.load(open(sys.argv[2]))['cells']}
keys = ['handOver', 'itemReason', 'accepts', 'reject', 'itemAfter', 'acceptAfterReject', 'chartUnchanged', 'notices']
diffs = 0
for label in sorted(set(api) | set(fake)):
    a, f = api.get(label), fake.get(label)
    if a is None or f is None:
        print('MISSING', label, 'api' if a is None else 'fake'); diffs += 1; continue
    for k in keys:
        if a.get(k) != f.get(k):
            print('DIFF', label, k, 'api=', json.dumps(a.get(k)), 'fake=', json.dumps(f.get(k))); diffs += 1
print(f'{len(api)} cells compared, {diffs} differences')
