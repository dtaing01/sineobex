import re, sys
wt = sys.argv[1]
design = open(f'{wt}/docs/design/phase-6-orders-inventory-alerts.md').read().splitlines()
dec = open(f'{wt}/docs/decisions-for-review.md').read().splitlines()
# section 11 rows
s11 = {}
in11 = False
for l in design:
    if l.startswith('## 11.'): in11 = True; continue
    if l.startswith('## 12.'): in11 = False
    if in11 and re.match(r'^\| \d+ \|', l):
        cells = [c.strip() for c in l.strip('|').split('|')]
        s11[cells[1]] = (int(cells[0]), cells[4], cells[2])
# decisions rows and their section
section = None
rows = {}
for l in dec:
    m = re.match(r'^## (.*)', l)
    if m: section = m.group(1)
    m = re.match(r'^\| ((?:PL|BM|CO|TM|BF)-\d+) \|', l)
    if m:
        cells = [c.strip() for c in l.strip('|').split('|')]
        rows[m.group(1)] = (section, cells)
for rid, (n, who, q) in sorted(s11.items(), key=lambda x: x[1][0]):
    if rid not in rows:
        print('MISSING', rid); continue
    sec, cells = rows[rid]
    where = cells[-2] if len(cells) >= 2 else ''
    m = re.search(r'Phase 6 design 11 #(\d+)', ' '.join(cells))
    num = int(m.group(1)) if m else None
    flag = '' if num == n else f'  <-- item number {num} vs {n}'
    status = cells[2][:45]
    print(f'{n:>2} {rid:7} who="{who}" | section="{sec}" | status="{status}"{flag}')
