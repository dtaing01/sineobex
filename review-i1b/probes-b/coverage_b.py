# Review B probe: what the trace exercised (answers by kind, notices, reads, ledger).
import json, sys, collections
api = json.load(open(sys.argv[1])); fake = json.load(open(sys.argv[2]))
c = collections.Counter(); n = collections.Counter(); reads = collections.Counter(); dec = collections.Counter()
for s, f in zip(api['steps'], fake['steps']):
    if s['op'] == 'push' and s['response']['status'] == 200:
        byId = {x["changeId"]: x for x in s["changes"]}
        for r in s["response"]["body"]["results"]:
            ch = byId[r["changeId"]]
            key = (ch['entity'], ch['op'], r['status'], r.get('reason'), (r.get('details') or {}).get('problem') or ','.join((r.get('details') or {}).get('flags', [])) or ('q' if r.get('quarantined') else ''))
            c[key] += 1
    if s['op'] == 'decide':
        dec[(s['decision'], s['response']['status'], (f or {}).get('status'))] += 1
    if s['op'] == 'http' and s['path'] == '/v1/team/notices' and s['response']['status'] == 200:
        for x in s['response']['body']:
            n[x['kind']] += 1
    if s['op'] == 'http' and s['path'] == '/v1/sync/records' and s['response']['status'] == 200:
        b = s['response']['body']
        ent = s['body']['records'][0]['entity']
        reads[(ent, 'shown')] += len(b['records']); reads[(ent, 'missing')] += len(b['missing'])
        for r in b['records']:
            if ent == 'encounter_order':
                v = r['fields']['voided']['value']
                reads[(ent, 'voided', 'reason' if v and v.get('reason') else ('{}' if v == {} else 'none'))] += 1
                reads[(ent, 'flags', len(r['attributes'].get('flags') or []))] += 1
            else:
                reads[(ent, 'sensitive', r['attributes']['sensitive'], r['status'])] += 1
for k, v in sorted(c.items(), key=str): print(v, k)
print('decisions', dict(dec)); print('notices', dict(n))
for k, v in sorted(reads.items(), key=str): print(v, k)
L = api['ledger']; print('movements', collections.Counter(m['reason'] for m in L['movements']), 'alerts', collections.Counter((a['kind'], a['open']) for a in L['alerts']))
