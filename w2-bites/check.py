import runpy, os
m = runpy.run_path('run.py', run_name='check')
bites = m['HELD'] + m['ring_bites']() + m['EXTRA']
bad = 0
for b in bites:
    t = open(os.path.join(m['MOBILE'], b[1]), encoding='utf-8').read()
    n = t.count(b[2])
    if n != 1:
        bad += 1
        print('BAD', b[0], n)
print(len(bites), 'bites,', bad, 'bad')
