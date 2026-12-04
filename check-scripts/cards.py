import re, sys, collections
lines = open(sys.argv[1]).read().splitlines()
start = next(i for i,l in enumerate(lines) if l.startswith('### 13.4'))
cards = []
unit = None
for l in lines[start:]:
    m = re.match(r'^#### (I\d|IF)\b', l)
    if m: unit = m.group(1); continue
    m = re.match(r'^\| (I[0-9F]-[A-Za-z0-9-]+|IF-[a-z-]+) \| ([STRX]) \| (.*) \| (.*) \|$', l)
    if m: cards.append((unit, m.group(1), m.group(2), m.group(3), m.group(4)))
ids = {c[1] for c in cards}
lv = collections.Counter(c[2] for c in cards)
un = collections.Counter(c[0] for c in cards)
print(len(cards), dict(lv), dict(un))
units = {'I0','IF','I1','I1a','I1b','I2','I3','I4','I5','I6','I6a','I6b','I7'}
for u, cid, lvl, files, needs in cards:
    for n in [x.strip() for x in needs.split(',')]:
        if n in ('—', ''): continue
        if n not in ids and n not in units:
            print('UNKNOWN NEED', cid, '->', n)
# dup ids
c = collections.Counter(x[1] for x in cards)
print('dups', [k for k,v in c.items() if v>1])
