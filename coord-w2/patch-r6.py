import sys
path = sys.argv[1]
t = open(path, encoding='utf-8').read()
def sub(old, new):
    global t
    n = t.count(old)
    if n != 1:
        sys.exit(f'{n} matches for {old[:90]!r}')
    t = t.replace(old, new)

sub("11 (TM-39 and two new rows)", "11 (TM-39 and three new rows)")
sub("TM-39, two new rows (PL-36, BM-105) and their markers in the phone's code and the review queue's\naccept;",
    "TM-39, three new rows (PL-36, PL-37, BM-105) and their markers in the phone's code, the ring's and the\nreview queue's accept;")

# Tab's round: r6's place rule; a press of any key kept while a move waits.
sub(r'''    "patient's form at 200% text, scrolled to its top). Any other Tab goes in the key's own event, and "
    "a press that comes while a move waits is kept and taken after it, in turn, from where the last one "
    "left the focus.''',
r'''    "patient's form at 200% text, scrolled to its top). Only a control with a place on the page is a "
    "stop: its box laid out, and every render object above it, up to the screen's own, laid out and "
    "painting it now. A control a list keeps alive past what it lays out (the patient chart keeps its "
    "timeline alive and fills its chips in there), one hidden (`Offstage`) and one faded out are passed "
    "over, and the control a step starts from stays first in its own group whatever its place; a Tab "
    "from a control with no place, and an arrow key where a control has none, first waits a frame for "
    "every list in reach to be built whole, as a Tab into a list does. Any other Tab goes in the key's "
    "own event, and a press, of Tab or an arrow key, that comes while a move waits is kept and taken "
    "after it, in turn, from where the last one left the focus.''')

# Keep in sight: no place; a pinned header's control; the one-second run; a replaced route.
sub(r'''    "app's own glide), for a change of focus, for a control that grew, when the phone turns, or for a "
    "control a pinned header holds. The control the focus comes back to as a dialog, a sheet or a page "
    "above it closes is compared with where it was when the focus left, so lines that went in meanwhile "
    "are seen too; a touch, which puts the keyboard down, forgets it.''',
r'''    "app's own glide), for a change of focus, for a control that grew, when the phone turns, or for a "
    "control with no place on the page. A control a pinned header holds is measured by the header's "
    "place in the list's content, so it is brought back too. A run of bring-backs, each pushed the same "
    "way, ends a second after it began, so a control the app pushes again after every bring-back is "
    "chased for a second at most. The control the focus comes back to as a dialog, a sheet or a page "
    "above it closes is compared with where it was when the focus left, so lines that went in meanwhile "
    "are seen too; when another route replaces the one above, it waits for that one to close; a touch, "
    "which puts the keyboard down, forgets it.''')

# Known limits.
sub(r'''    "in reach, at each Tab into or out of a list or past one with no stop built, which a list of "
    "hundreds of rows would make felt (one longer than 1,000,000 px is left to itself, and one with no "
    "child built at all is passed over); an arrow key pressed in the frame a Tab waits for its list "
    "moves the focus first, and that Tab is dropped; Tab into the date picker's year grid lands on the "''',
r'''    "in reach, at each Tab into or out of a list, past one with no stop built or from a control with no "
    "place, and at an arrow key where a control has none, which a list of "
    "hundreds of rows would make felt (one longer than 1,000,000 px is left to itself, and one with no "
    "child built at all is passed over); Tab into the date picker's year grid lands on the "''')
sub(r'''    "lays out, and the ring scrolls a little from where it was last laid out without bringing it back "
    "(Flutter's own reveal has the same limit); when the phone turns,''',
r'''    "lays out, where it has no place: it keeps the focus, out of sight and unringed, until the next Tab "
    "builds its list and goes on from it (Flutter's own reveal has the same limit: the list knows the "
    "control's offset only once it lays it out); when the phone turns,''')
sub(r'''    "width is no line put in above it ⟦verify-r5's limits⟧; and no one has "''',
r'''    "width is no line put in above it; a row taken out, or a list or a page replaced, in the moment "
    "between the ring's look and the next frame still gets the scroll the look asked for (only a page "
    "replaced shows it, jumping as it slides out; no screen does this); a pinned header that grows "
    "pushes the rows under it out of sight unseen (the Patients tab's holds only its search box, which "
    "never grows), and a control a pinned header holds in a list running up the screen, or in a sliver "
    "growing backwards, is left alone (no screen has one); a header pushed past what its list lays out, "
    "as a long note section's can be, is brought in by the screen's own scroll, not the ring; growth "
    "above the control that lasts more than a second is followed for its first second only (the longest "
    "the app has, an expanding section, takes 200 ms); Right and Left from a control a wheel has "
    "scrolled past what its list lays out do nothing (Tab, Shift+Tab, Up and Down go on from it); an "
    "arrow key beside a control that has no place even with its list built whole (a grid cell kept past "
    "what its grid lays out, a control hidden or faded out) moves in Tab's order, and from a page's last "
    "stop to its first, where Flutter's own move would stay put (the app has no grid, `Offstage` or "
    "faded control of its own); a control that code puts the focus on under an open dialog, as lines go "
    "in above it in the same frame, is left out of sight when the dialog closes (the app's own moves of "
    "the focus scroll to their control, or go to a text field); Tab's round test doesn't walk six "
    "popups, the patient picker, the Preferred language menu, the time picker, the note action menu, "
    "the Referrals sheet and Needs attention's visit chooser (the verification walked the first two by "
    "their words, both ways, at Day, 200% text and 320 px, every stop ringed whole); and no one has "''')

# The rounds after the fourth.
sub(r'''    "above it that pushed it, with the focus, off the screen. A fourth round fixed both ⟦and showed a "
    "tall stop by its top in every scroll view; its verification found …⟧. "''',
r'''    "above it that pushed it, with the focus, off the screen. A fourth round fixed both and showed a "
    "tall stop by its top in every scroll view; its verification found the correction sheet's Save the "
    "correction still left off the screen at 115% and 120% text, where the sheet grew in the frame the "
    "refusal's line went in (V4-1), the bring-back ending a person's drag held still and cutting short "
    "the note form's own glide to a section (V4-2, V4-3), only a change's first frame followed (V4-4), "
    "and the control the focus came back to as a dialog above it closed left out of sight (question 1). "
    "A fifth round fixed those: a control's place in its list's content tells a line above it from the "
    "list moving, the bring-back waits for the next frame's start and never runs while its list "
    "scrolls, a change is followed over several frames while it pushes one way, and a route closing "
    "above brings its control back. Its verification found Tab and Shift+Tab throwing on every press "
    "on the patient chart, the focus held where it was, wherever the chart's timeline lay past what its "
    "list lays out (at 320 px or 200% text, and at 100% with a longer chart: F4); the ring's look "
    "throwing on a control its list kept but no longer laid out (F1); a control a pinned header holds "
    "no longer brought back (F2); a control pushed again after every bring-back chased every frame for "
    "good (F3); and a control whose dialog was replaced by another brought back while the second was "
    "still open (F5). A sixth round fixed those with one rule for a control's place on the page, which "
    "Tab's order, the arrow keys and the keep-in-sight rule all read, and took every screen a person "
    "reaches by keyboard into Tab's round test. Its verification found no fault a person meets: the "
    "round test's chart case passed at 100% text without the rule, since it laid the whole chart out "
    "first, and now takes the phone's own round first (V6-1); and it named the limits above. Whether to "
    "keep the ring's own Tab order and keep-in-sight rule, which took six rounds to hold, or narrow it "
    "to what Flutter's own can't do is the project lead's (row PL-37). "''')

sub('''"review and fix round and four more rounds on Tab's order, each verified independently: one "''',
    '''"review and fix round and five more rounds on Tab's order, each verified independently: one "''')
sub('''"Tab's round of a page, fixed in four more rounds, which also found a pattern on most screens "''',
    '''"Tab's round of a page, fixed in five more rounds, which also found a pattern on most screens "''')
sub(r'''"CO-16 to CO-19 and TM-37 to TM-39 of `docs/decisions-for-review.md`, and two its build found, "
     "PL-36 and BM-105; its decisions,''',
    r'''"CO-16 to CO-19 and TM-37 to TM-39 of `docs/decisions-for-review.md`, and three its build found, "
     "PL-36, PL-37 and BM-105; its decisions,''')
sub(r'''"inside ring; the frame and the rows a Tab into or out of a long list builds)."),''',
    r'''"inside ring; the frame and the rows a Tab into or out of a long list builds). Whether to keep the "
     "ring's own Tab order and keep-in-sight rule, which took six fix rounds to hold, or narrow it to "
     "what Flutter's own can't do is row PL-37 of `docs/decisions-for-review.md`."),''')
sub(r'''"(IF-keep) (2.3, \"As built\")."),''',
    r'''"(IF-keep) (2.3, \"As built\"). Each new screen joins Tab's round test of every screen a person "
     "reaches by keyboard (`tab_order_test.dart`, \"every stop once a round, both ways, on every other "
     "screen\"), at Day, 200% text and 320 px."),''')
sub(r'''"the phone, unconfirmed, and keeps trying (2.3, \"As built\"; found in the build) | Project lead |\n"),''',
    r'''"the phone, unconfirmed, and keeps trying (2.3, \"As built\"; found in the build) | Project lead |\n"
     "| 39 | PL-37 | Should the phone keep its own Tab order and keep-in-sight rule, or lean on "
     "Flutter's? | Keep it, with its limits written down; review it once the screens of phases 6 to 10 "
     "exist (2.3, \"As built\"; found in the build, after six fix rounds) | Project lead |\n"),''')
sub('''"It holds 199 decisions: 36 for the project lead, 105 for Brooke and Mercy, 19 for counsel and 39"),''',
    '''"It holds 200 decisions: 37 for the project lead, 105 for Brooke and Mercy, 19 for counsel and 39"),''')
sub(r'''"`apps/mobile/lib/features/sync/sync_labels.dart`, `services/api/src/sync/review.ts`; Phase 6 design "
     "11 #38, 2.3 | 6 |\n"),''',
    r'''"`apps/mobile/lib/features/sync/sync_labels.dart`, `services/api/src/sync/review.ts`; Phase 6 design "
     "11 #38, 2.3 | 6 |\n"
     "| PL-37 | Should the phone keep its own Tab order and keep-in-sight rule, or lean on Flutter's? The "
     "focus ring decides where Tab, Shift+Tab and the arrow keys go, builds a lazy list whole before a "
     "Tab into or out of it, and brings back the control the keyboard is on when a line goes in above "
     "it. It took six fix rounds to hold, each verification finding a fault the last didn't reach (rows "
     "a list builds lazily, rows kept alive but never laid out, the arrow keys, runs of bring-backs) | "
     "Chosen (phase 6, found in its build): keep it, with its limits written down (phase 6 design 2.3, "
     "\"As built\"); the ring's own tests and every screen's Tab round, walked both ways, hold it | Keep "
     "it for the MVP and review it once the screens of phases 6 to 10 exist, when its real load is "
     "known: then harden it, or narrow it to what Flutter's own traversal and `Scrollable.ensureVisible` "
     "can't do, so less of it is the app's to maintain | Some: narrowing it rewrites the traversal and "
     "keep-in-sight parts of one file; the ring's tests and every screen's round stay as the check "
     "either way | `apps/mobile/lib/design/widgets/focus_ring.dart`; Phase 6 design 11 #39, 2.3 | 6 |\n"),''')
sub(r'''"  checks each against what was built and names the files its markers are in; PL-36 and BM-105 came\n"
     "  from its build (its second wave)."),''',
    r'''"  checks each against what was built and names the files its markers are in; PL-36, PL-37 and\n"
     "  BM-105 came from its build (its second wave)."),''')
sub(r'''"a line goes in above it, also as a dialog, a sheet or a page above it closes. The rounds are walked both ways on the Patients tab, "
     "New patient, Edit details, the encounter screen and two notes, in Day, Night run and High "
     "contrast, at 200% text and on a 320 px wide phone | ''',
    r'''"a line goes in above it, also as a dialog, a sheet or a page above it closes. Tab's round is "
     "walked both ways on every screen a person reaches by keyboard and every sheet with a scroll view "
     "of stops, in Day, at 200% text and on a 320 px wide phone, and on the Patients tab, New patient, "
     "Edit details, the encounter screen, two notes and the patient chart in Night run and High "
     "contrast too; six popups are not walked (phase 6's design 2.3, \"As built\") | ''')
sub(r'''"  results to the top. No one has yet checked the ring and Tab's round on a phone with a keyboard\n"''',
    r'''"  results to the top. In a few cases no screen reaches today, the control the keyboard is on can be\n"
     "  left out of sight (phase 6's design 2.3, \"As built\"). No one has yet checked the ring and Tab's\n"
     "  round on a phone with a keyboard\n"''')
sub(r'''# The two new rows' markers,''', r'''# The three new rows' markers,''')
sub(r'''apply('services/api/src/sync/review.ts', [''',
    r'''apply('apps/mobile/lib/design/widgets/focus_ring.dart', [
    ("/// finding VX-3).\nclass FocusRing extends StatefulWidget {\n",
     "/// finding VX-3).\n"
     "// PLAN-OPEN (PL-37): should the phone keep its own Tab order and keep-in-sight rule, or lean on Flutter's? It took\n"
     "// six fix rounds to hold; kept for the MVP with its limits written down (phase 6 design 2.3), its tests the check.\n"
     "class FocusRing extends StatefulWidget {\n"),
])
apply('services/api/src/sync/review.ts', [''')
open(path, 'w', encoding='utf-8').write(t)
print('patched', path, t.count('⟦'), 'drafts left')
