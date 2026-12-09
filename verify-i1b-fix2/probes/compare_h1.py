# Compares the API's and the test server's H1 matrices (zz-ver-h1-matrix.test.ts and
# zz_ver_h1_matrix_test.dart), cell by cell, on what both can say.
import json, sys
api = {c['label']: c for c in json.load(open(sys.argv[1]))['cells']}
fake = {c['label']: c for c in json.load(open(sys.argv[2]))['cells']}
def norm_answer(a):
    if not a: return None
    return {k: a.get(k) for k in ('status', 'reason', 'quarantined')} | {
        'server': a.get('server'),
        'outcome': (a.get('details') or {}).get('outcome') if a.get('details') else None,
    }
diffs = 0
for label in sorted(set(api) | set(fake)):
    a, f = api.get(label), fake.get(label)
    if a is None or f is None:
        print('MISSING', label, a is None, f is None); diffs += 1; continue
    for key in ('expectedOnPush', 'heldBy', 'decision'):
        if a.get(key) != f.get(key):
            print('DIFF', label, key, a.get(key), f.get(key)); diffs += 1
    for key in ('pushAnswer', 'retryAnswer'):
        if norm_answer(a.get(key)) != norm_answer(f.get(key)):
            print('DIFF', label, key, norm_answer(a.get(key)), norm_answer(f.get(key))); diffs += 1
    ar, fr = a['row'], f['row']
    for k in ('status', 'endedBy', 'reasonIsEnd', 'version'):
        if ar.get(k) != fr.get(k):
            print('DIFF', label, 'row.' + k, ar.get(k), fr.get(k)); diffs += 1
    if a['history'] != f['history']:
        print('DIFF', label, 'history', a['history'], f['history']); diffs += 1
    if a['notices'] != f['notices']:
        print('DIFF', label, 'notices', a['notices'], f['notices']); diffs += 1
    if a.get('itemReason') != f.get('itemReason'):
        print('DIFF', label, 'itemReason', a.get('itemReason'), f.get('itemReason')); diffs += 1
    ah = [(r.get('status'), r.get('hash') is not None) for r in (a.get('handOver') or [])]
    fh = [(r.get('status'), r.get('hash') is not None) for r in (f.get('handOver') or [])]
    if ah != fh:
        print('DIFF', label, 'handOver', ah, fh); diffs += 1
print(f'{len(api)} cells compared, {diffs} differences')
