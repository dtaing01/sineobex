import json,sys
a=json.load(open(sys.argv[1])); f=json.load(open(sys.argv[2]))
print('cases', len(a), len(f))
off=0
for x,y in zip(a,f):
    assert x['name']==y['name']
    if 'error' in x or 'error' in y: print('ERR', x.get('error'), y.get('error')); off+=1; continue
    if x['pure']!=y['pure']: off+=1; print('PURE', x['name'][:60], x['pure'], y['pure'])
    if x['vector'] is not None and x['pure']!=x['vector']: off+=1; print('VEC', x['name'][:60], x['vector'], x['pure'])
    for p,q in zip(x['answers'],y['answers']):
        if (p['status'],p['reason'],sorted(p['flags']),p['sent'])!=(q['status'],q['reason'],sorted(q['flags']),q['sent']):
            off+=1; print('DIFF', x['name'][:60], p, q)
    e=x['expectedCount']>0
    for side,z in (('api',x),('fake',y)):
        want=[e,False,False,e]; got=['allergy_unchecked' in q['flags'] for q in z['answers']]
        if want!=got: off+=1; print('FLAG', side, z['name'][:60], want, got)
    print('  %d matched (pure)  %s' % (x['pure'], x['name'][:80]))
print('differences:', off)
