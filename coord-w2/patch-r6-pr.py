import sys
path = sys.argv[1]
t = open(path, encoding='utf-8').read()
def sub(old, new):
    global t
    n = t.count(old)
    if n != 1:
        sys.exit(f'{n} matches for {old[:90]!r}')
    t = t.replace(old, new)
sub(r'''"dialog cut off, and a refused button pushed off the screen. A fourth round fixed both⟦; its "
    "verification found …⟧. The rounds also found''',
    r'''"dialog cut off, and a refused button pushed off the screen. A fourth round fixed both; its "
    "verification found a refused button still left off the correction sheet at 115% and 120% text, a "
    "person's held drag and the note form's glide cut short, a growing section followed for one frame "
    "only, and the control a closing dialog gives the focus back to left out of sight. A fifth round "
    "fixed those; its verification found Tab throwing on every press on the patient chart wherever its "
    "timeline lay past what its list lays out (older than that round), and four smaller faults in "
    "keeping a control in sight. A sixth round fixed those with one rule for a control's place on the "
    "page, and took every screen a person reaches by keyboard into Tab's round test; its verification "
    "found no fault a person meets, and one test that passed without the rule at 100% text, fixed on "
    "landing. The ring's own Tab order took six rounds to hold, so whether to keep it or lean on "
    "Flutter's own is a decision for the project lead (PL-37). The rounds also found''')
sub('''"- **What needs a person:** 39 new rows in `docs/decisions-for-review.md`, each a default built for "''',
    '''"- **What needs a person:** 40 new rows in `docs/decisions-for-review.md`, each a default built for "''')
sub('''"which items' orders are sensitive (CO-19), and two the second wave's build found: who fixes a sync "
     "fault, and with what (PL-36), and whether a fault blocks Complete (BM-105).")''',
    '''"which items' orders are sensitive (CO-19), and three the second wave's build found: who fixes a "
     "sync fault, and with what (PL-36), whether a fault blocks Complete (BM-105), and whether to keep "
     "the focus ring's own Tab order (PL-37).")''')
open(path, 'w', encoding='utf-8').write(t)
print('patched', path, t.count('⟦'), 'drafts left')
