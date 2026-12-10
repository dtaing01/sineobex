# Compares the API matrix with the test server's, cell by cell (at one commit), on what both keep:
# the push's answer, the receipt, the hand-over's answer, the items, the pending count, the receipts
# count, the queue and each decision (status and code, notices written, the item's state after).
import json, sys
api = {c['label']: c for c in json.load(open(sys.argv[1]))}
fake = {c['label']: c for c in json.load(open(sys.argv[2]))}
assert api.keys() == fake.keys()
def dec(d, api=True):
    if not isinstance(d, list): return d
    # The API's steps carry the audit event count the test server doesn't keep.
    return [[s[0], s[1], s[2], s[4], s[5]] if api else list(s) for s in d]
keys = ['push', 'receiptRow', 'handOver', 'recordedNamesStoredHash', 'items', 'pendingDelta', 'receiptsDelta', 'queued']
diffs = {}
for label in api:
    a, f = api[label], fake[label]
    d = [k for k in keys if a.get(k) != f.get(k)]
    if dec(a.get('decisions')) != dec(f.get('decisions'), False): d.append('decisions')
    if (a.get('notices') or []) != (f.get('notices') or []): d.append('notices')
    if d: diffs[label] = d
print('cells', len(api), 'differing', len(diffs))
for label, d in diffs.items():
    print(' ', label, d)
    for k in d:
        if k == 'decisions': print('     api ', dec(api[label].get(k))); print('     fake', dec(fake[label].get(k), False))
        else: print('     api ', api[label].get(k)); print('     fake', fake[label].get(k))
