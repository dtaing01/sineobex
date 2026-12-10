# Compares the API matrix at head and at base, cell by cell, and checks R1's condition at head.
import json, sys
head = {c['label']: c for c in json.load(open(sys.argv[1]))}
base = {c['label']: c for c in json.load(open(sys.argv[2]))}
assert head.keys() == base.keys(), 'cells differ'
keys = ['push', 'receiptRow', 'handOver', 'items', 'events', 'pendingDelta', 'receiptsDelta', 'queued', 'decisions', 'notices']
diff = []
for label in head:
    h, b = head[label], base[label]
    d = [k for k in keys if h.get(k) != b.get(k)]
    if d: diff.append((label, d))
print('cells:', len(head))
print('cells differing head vs base:', len(diff))
for label, d in diff:
    print(' ', label, d)
    for k in d: print('    head', k, head[label].get(k)); print('    base', k, base[label].get(k))
# R1 at head: recorded exactly when this phone, accepted, same change, same hash (non-audit).
bad = []
for label, c in head.items():
    kind, whose, receipt, variant = label.split('/')
    want = whose == 'this' and receipt == 'accepted' and variant == 'same'
    got = c['handOver'][1] == 'recorded'
    if kind == 'audit':
        continue
    if want != got: bad.append(label)
    if got and not (c['recordedNamesStoredHash'] and c['items'] == [] and c['events'] == [] and c['pendingDelta'] == 0 and c['receiptsDelta'] == 0 and c['queued'] is False):
        bad.append(label + ' (recorded but wrote or listed something)')
print('R1 condition breaches at head (non-audit):', bad)
