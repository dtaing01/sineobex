# Review B probe: compares the API's trace with the test server's replay, field by field.
import json, re, sys, collections
from datetime import datetime

api = json.load(open(sys.argv[1]))
fake = json.load(open(sys.argv[2]))
TOL = float(sys.argv[3]) if len(sys.argv) > 3 else 3.0
ISO = re.compile(r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)?$')
IGNORE = {'message', 'id', 'stack'}

def ts(s):
    s = s.replace('Z', '+00:00')
    if '.' in s:
        head, rest = s.split('.', 1)
        frac = re.match(r'\d+', rest).group(0)
        tz = rest[len(frac):]
        s = head + '.' + (frac + '000000')[:6] + tz
    if not re.search(r'[+-]\d\d:\d\d$', s):
        s += '+00:00'
    return datetime.fromisoformat(s).timestamp()

diffs = collections.Counter()
examples = collections.defaultdict(list)

def walk(a, b, path, ctx):
    if isinstance(a, str) and isinstance(b, str) and ISO.match(a) and ISO.match(b):
        d = abs(ts(a) - ts(b))
        if d > TOL:
            note(path, a, b, ctx)
        elif d > 0.0005:
            diffs['(time within tolerance)'] += 1
        return
    if isinstance(a, dict) and isinstance(b, dict):
        for k in set(a) | set(b):
            if k in IGNORE:
                continue
            if k not in a or k not in b:
                note(path + '.' + k + ('(api only)' if k in a else '(fake only)'), a.get(k), b.get(k), ctx)
                continue
            walk(a[k], b[k], path + '.' + k, ctx)
        return
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            note(path + '[len]', len(a), len(b), ctx)
        for i, (x, y) in enumerate(zip(a, b)):
            walk(x, y, path + '[]', ctx)
        return
    if a != b:
        note(path, a, b, ctx)

def note(path, a, b, ctx):
    diffs[path] += 1
    if len(examples[path]) < 4:
        examples[path].append((ctx, json.dumps(a, ensure_ascii=True)[:300], json.dumps(b, ensure_ascii=True)[:300]))

def recs(body):
    if not isinstance(body, dict) or 'records' not in body:
        return body
    out = {'r:' + r['id']: r for r in body['records']}
    for m in body.get('missing', []):
        out['r:' + m['id']] = 'missing'
    return out

def notices(body):
    if not isinstance(body, list):
        return body
    return sorted([{k: v for k, v in n.items() if k not in ('id', 'createdAt', 'readAt')} for n in body], key=lambda n: json.dumps(n, sort_keys=True))

for i, (s, f) in enumerate(zip(api['steps'], fake['steps'])):
    op = s['op']
    if op in ('count', 'credential', 'perms'):
        continue
    if op == 'decide':
        if f.get('status') == 'skipped':
            continue
        if f.get('status') != 200:
            note('decide.status', s['response']['status'], f, i)
        continue
    r = s['response']
    a_status, a_body = r['status'], r['body']
    f_status, f_body = f['status'], f.get('body')
    if a_status != f_status:
        note(op + '.status', a_status, f_status, (i, s.get('path'), json.dumps(a_body)[:200], json.dumps(f_body)[:200]))
        continue
    if a_status != 200:
        ae = (a_body or {}).get('error', {})
        fe = (f_body or {}).get('error', {})
        if ae.get('code') != fe.get('code'):
            note(op + '.error.code', ae.get('code'), fe.get('code'), i)
        continue
    if op == 'push':
        ar, fr = a_body['results'], f_body['results']
        for j, (x, y) in enumerate(zip(ar, fr)):
            c = {x['changeId']: x for x in s['changes']}.get(x.get('changeId'), s['changes'][j])
            ctx = (i, c['entity'], c['op'], c.get('field'))
            walk(x, y, 'push.result', ctx)
        if len(ar) != len(fr):
            note('push.results[len]', len(ar), len(fr), i)
    elif s['path'] == '/v1/sync/records':
        walk(recs(a_body), recs(f_body), 'records[' + s['body']['records'][0]['entity'] + ']', (i, s['user'][:8]))
    elif s['path'] == '/v1/team/notices':
        walk(notices(a_body), notices(f_body), 'notices', (i, s['user'][:8]))

def ledger_key(m):
    return json.dumps({k: m[k] for k in sorted(m) if k not in ('effectiveAt',)}, sort_keys=True)

al, fl = api['ledger'], fake['ledger']
am = collections.Counter(ledger_key(m) for m in al['movements'])
fm = collections.Counter(ledger_key(m) for m in fl['movements'])
for k in (am - fm):
    note('ledger.movement(api only)', k, None, 'ledger')
for k in (fm - am):
    note('ledger.movement(fake only)', None, k, 'ledger')
# Effective times, matched by (order, reason) or (line, reason, counted).
def tkey(m):
    return (m['teamId'], m['locationId'], m['itemId'], m['reason'], m['orderId'], m['counted'], m['quantity'])
at = collections.defaultdict(list)
for m in al['movements']:
    at[tkey(m)].append(m['effectiveAt'])
for m in fl['movements']:
    xs = at.get(tkey(m))
    if xs:
        a = xs.pop(0)
        if abs(ts(a) - ts(m['effectiveAt'])) > TOL:
            note('ledger.effectiveAt', a, m['effectiveAt'], tkey(m))
ab = {(b['teamId'], b['locationId'], b['itemId']): (b['quantity'], b['carried']) for b in al['balances']}
fb = {(b['teamId'], b['locationId'], b['itemId']): (b['quantity'], b['carried']) for b in fl['balances']}
for k in set(ab) | set(fb):
    if ab.get(k) != fb.get(k):
        note('ledger.balance', ab.get(k), fb.get(k), k)
aa = collections.Counter(json.dumps(a, sort_keys=True) for a in al['alerts'])
fa = collections.Counter(json.dumps(a, sort_keys=True) for a in fl['alerts'])
for k in (aa - fa):
    note('ledger.alert(api only)', k, None, 'ledger')
for k in (fa - aa):
    note('ledger.alert(fake only)', None, k, 'ledger')

print('steps', len(api['steps']), 'replayed', len(fake['steps']))
for k, v in sorted(diffs.items(), key=lambda kv: -kv[1]):
    print(f'{v:5d}  {k}')
    for e in examples.get(k, []):
        print('        ', e)
