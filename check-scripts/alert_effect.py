# alertEffect as design 5.3 words it: negative opens when after < 0 and before was null or >= 0;
# closes when before < 0 and after >= 0. below_minimum "likewise against minimum", never when null.
def alert_effect(before, after, minimum):
    opened, closed = [], []
    def line(kind, lim):
        if lim is None: return
        if after < lim and (before is None or before >= lim): opened.append(kind)
        if before is not None and before < lim and after >= lim: closed.append(kind)
    line('negative', 0); line('below_minimum', minimum)
    return opened, closed

open_rows = set()          # partial unique index: one open alert of a kind per (location, item)
balance = None
def move(q, minimum, label):
    global balance
    before = balance
    after = (balance or 0) + q
    o, c = alert_effect(before, after, minimum)
    for k in c: open_rows.discard(k)
    for k in o:
        if k in open_rows:
            print(f'{label}: before={before} after={after} min={minimum} -> INSERT open {k}: 23505 '
                  'unique violation (stored server_constraint, the order refused)')
            return
        open_rows.add(k)
    balance = after
    print(f'{label}: before={before} after={after} min={minimum} open={sorted(open_rows)}')

print('Case 1: minimum raised above the balance; the next encounter opens no reminder')
open_rows.clear(); balance = None
move(+5, 2, 'set-up count 5 (min 2)')
move(-1, 10, 'admin raises min to 10; dispense 1')
move(-1, 10, 'dispense 1 more')
print()
print('Case 2: minimum lowered under an open alert; it never closes; a later crossing collides')
open_rows.clear(); balance = None
move(+12, 10, 'set-up count 12 (min 10)')
move(-7, 10, 'dispense 7')
move(+5, 2, 'admin lowers min to 2; restock 5')
move(-9, 2, 'dispense 9')
