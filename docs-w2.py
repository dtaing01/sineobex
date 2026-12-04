#!/usr/bin/env python3
"""Wave 2's documents: the design's Status, D151, D164, a new D166, 2.3 (risks 15 and 16 and three
As built paragraphs), 6.4, 8, 11 (TM-39 and three new rows), 13.1 (IF-keep beside I1a in wave 3), 13.2,
13.3 and 13.4 (IF-keep's card); the plan's phase 6 row and risks 15 and 16; the decisions document's
TM-39, three new rows (PL-36, PL-37, BM-105) and their markers in the phone's code, the ring's and the
review queue's accept; and the accessibility compliance document's ring row and gaps. Every replacement must match
exactly once.

  DATE=<"Dec 3"> BITES=<count> VERIFY=<sentence> python3 -I docs-w2.py <landing worktree>

VERIFY is the verification's sentence (what it found, what was fixed); BITES the count of the wave's
bites (its fixes and its main rules) that failed on an assertion when re-run on the landed head."""
import os, sys

root = sys.argv[1]
DATE = os.environ['DATE']
BITES = os.environ['BITES']
VERIFY = os.environ['VERIFY']

# Text that waits on the fourth ring round's report is drafted between the two brackets; nothing is
# written while one is left.
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')


def apply(path, pairs):
    p = os.path.join(root, path)
    text = open(p, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:80]!r}')
        text = text.replace(old, new)
    open(p, 'w', encoding='utf-8').write(text)


DESIGN = 'docs/design/phase-6-orders-inventory-alerts.md'

held_built = (
    f"**As built (I0-held, {DATE}).** A stuck change is counted in its own outbox row, not in the "
    "engine, which an unlock or a killed app would start again: the phone's schema step `_v5` adds "
    "`stuck`, `stuck_on` (`otherHash` or `hashRefused`) and `retry_at`, and a version 4 file keeps "
    "every row, none stuck. The engine knows two kinds of stuck answer (`_stuckOn`): a refusal of the "
    "hash the change sent (`hash_mismatch`, checked first), and an accepted or held answer naming a hash "
    "that isn't the change's own (D147). Either kind sets the change's own retry, 5 seconds doubling to "
    "10 minutes with up to half taken off at random, and never counts as unanswered, so the engine's one "
    "backoff doesn't rise and every other change goes at the next tick; any other answer ends the count, "
    "and no answer leaves it as it is. A change waiting out its retry is left out of each batch "
    "(`_classify`), unless the phone's clock is now before its last push, when its retry time can't be "
    "trusted and it goes. Only the person's own try sends it early, in the run's first batch only: "
    "Home's Sync now and the sign-out dialog's Wait (`syncNow(early: true)`). A save, an unlock, "
    "Complete, a fix, a resolved conflict, the store's open and the timer leave it to its retry. After "
    "three pushes in a row (`LocalStore.syncFaultAfter`, row TM-39) it is a sync fault (`syncFaults()`, "
    "pending rows only). The faults join the controller snapshot's `attention`, which Home's tile, the "
    "sign-out dialog and the Needs attention screen read, and stay out of `needsAttention()`, which "
    "Complete's hard stop and a visit's checks read: nothing on the phone ends a fault, so it would hold "
    "the visit open for good (row BM-105). The fault's card names the change as a rejection's card does "
    "and says what happened by its kind (\"The server’s copy of this change doesn’t match what this "
    "phone sent.\" or \"The server can’t read this change the way this phone wrote it.\"), then whom to "
    "tell (\"Tell a Program Admin.\"; row PL-36, since a Program Admin has no tool for it yet), that it "
    "stays on the phone and keeps trying, and when the change was made, from the change's own time. It "
    "offers Open the chart when the change has a patient, and shows nothing of the patient. With a "
    "fault, the sign-out dialog says it \"won’t sync until it’s fixed on the server\", and its count of "
    "what needs attention holds only rejections and conflicts. Nothing new waits on a stuck change: every "
    "check a later change meets on the server reads the database, not the batch, so the later change is "
    "answered by what the server holds. One existing rule holds a change back with it: a change made "
    "before its record's fixed create waits until that create is confirmed (`createdLater`), for as "
    "long as the fault lasts. Four answers stay on the engine's one backoff, since each comes from a "
    "server and a phone out of step and touches every change alike: a status this app doesn't know, no "
    "answer for a change, an accepted answer naming no hash, and a conflict without the server's value. "
    "Known limits, none changed: a "
    "change built on a stuck create (a note's addendum, a set on its visit) goes at the next tick and is "
    "answered by what the server holds under the create's ID, so it lands on the server's copy where "
    "that copy differs, and is refused as `stale_reference` or `record_missing` where the server refused "
    "the create's hash, showing as a rejection beside the fault whose card asks for a fix nothing on the "
    "phone can make; a fold (a resolved conflict or a fix on "
    "the same field or record) supersedes a stuck change, which then leaves the faults and is deleted "
    "once the change that covers it is confirmed; a push that makes the server throw outside its "
    "savepoint is still no answer for every change after it; with only faults left, the sign-out "
    "dialog's Wait waits for good, so the person has to choose Sign out anyway, which keeps them; and "
    "once a removal hands a fault over to the review queue, the queue's accept answers that the change "
    "already reached the chart, though the chart holds another value under its ID (`review.ts`; row "
    "PL-36), and the held item keeps the phone's value until someone decides it."
)

ring_built = (
    f"**As built (IF-ring, {DATE}).** One ring for the whole app is drawn at the root (`FocusRing`, "
    "`lib/design/widgets/focus_ring.dart`, in `app.dart`'s builder inside the idle lock, whose cover "
    "hides it), round whatever holds the focus, above every page, dialog and sheet, never hit and never "
    "in the semantics tree. It shows only in Flutter's traditional highlight mode, a key pressed since "
    "the last touch, as the web's `:focus-visible` does. It is the design system's ring, 2 px wide and "
    "2 px out (`apps/website/src/styles/sineobex-field.css`), round the control's own shape and cut by "
    "every clip the control is painted in. Where an outside ring would be cut off (a row filling a card "
    "that clips it, a tab of the bottom navigation, a control at a list's very start or end, a segment "
    "of a segmented button, whose outline it works out as the button does), it is drawn inside the "
    "control's edge with the corners of what cuts it, in on-accent where the control is filled in the "
    "accent. A text field and a dropdown field ring themselves through their focused border "
    "(`FieldFocusedBorder` in `theme.dart`), which leaves the floating label's gap, and the root skips "
    "them. A node Tab never stops at, such as a heading focus is sent to, draws no ring, and neither "
    "does a page's or a dialog's own scope. The ring follows its control in the same frame through a "
    "scroll, a new screen size or inset and an animation, and a frame later through any other move; it "
    "stops looking after two misses in a row, so it never asks for frames without end. The ring's colour "
    "is the accent (`tokens.dart` unchanged), at 3:1 or more on every fill a ringed control has in the "
    "three themes, the soft tones and each button's own focus overlay among them (`contrast_test.dart`; "
    "lowest 3.66:1, Day, on surface-sunken under the focus highlight). The Patients tab's pinned search "
    "header gained the room its field's ring and floating label need. On New patient, the boxes round "
    "the name fields stopped being Tab stops; the same-person sheet's heading takes the focus with no "
    "ring, and Tab never stops on it; after Remove this note, the focus is on the Add another note type "
    "button itself, ringed, and Enter presses it.\n\n"
    f"**As built (Tab's round, {DATE}).** Where Tab goes is the ring's too. A traversal group at the "
    "root takes the app's own policy (`_Traversal`), and the root binds the Next, Previous and "
    "Directional focus intents to actions that run through it wherever the focus is; a group with an "
    "order of its own, such as a radio group, still sorts its own members. The order is a page's reading "
    "order, with each scroll view's controls sorted as one unit, placed by the scroll view's own box: "
    "the app's scroll behaviour (`_ScrollStops`) puts a traversal group with the root's policy round "
    "every scroll view, Flutter's own included, so where a list stands no longer decides the order. A "
    "text field's own scroll view, a dropdown's menu, a menu and a tab bar turn their overscroll "
    "indicator off and get no group. A page may give an order of its own (`FocusTraversalOrder`), as "
    "the Patients tab does to put its pinned search box before the results laid out under it. A list "
    "builds its children as they come near the screen, so a Tab that would go into or out of a list, "
    "or come round, first has every list in reach with children it hasn't built built whole for one "
    "frame, and is taken after it; so is a Tab past a list none of whose stops is built yet (New "
    "patient's form at 200% text, scrolled to its top). Only a control with a place on the page is a "
    "stop: its box laid out, and every render object above it, up to the screen's own, laid out and "
    "painting it now. A control a list keeps alive past what it lays out (the patient chart keeps its "
    "timeline alive and fills its chips in there), one hidden (`Offstage`) and one faded out are passed "
    "over, and the control a step starts from stays first in its own group whatever its place; a Tab "
    "from a control with no place, and an arrow key where a control has none, first waits a frame for "
    "every list in reach to be built whole, as a Tab into a list does. Any other Tab goes in the key's "
    "own event, and a press, of Tab or an arrow key, that comes while a move waits is kept and taken "
    "after it, in turn, from where the last one left the focus. A grid is never built whole: Tab into one (the date picker's year grid) goes to "
    "the first cell it shows (Shift+Tab to the last), and its arrows move within it. At a "
    "top-level page's end, and at the end of any sheet or dialog on any navigator, Tab comes round "
    "inside it, to its own first stop (Shift+Tab to its last): a route of the router's root navigator "
    "has the View's scope round it, above the ring, where Flutter's own policy would pick the stop "
    "among every route's controls and scroll its own way. A page on the tab shell's navigator goes on to "
    "the bottom bar, and a page with nothing to focus (the Patients tab for a role without patient "
    "records) is passed over, so Tab never rests on it; a top-level page, a sheet or a dialog with "
    "nothing to focus keeps the focus where it is, and Tab does nothing there. Every Tab stop is "
    "scrolled on screen with room for its ring, in either direction, with a pinned header's overlap "
    "left out (`RenderObject.showOnScreen`, the control's box grown by the ring's 4 px), and a stop "
    "taller than what its scroll view shows (a list, or a dialog's own) below any pinned header shows its top part, with its first "
    "line and its ring's top edge, whichever way the key went (Flutter's own scroll would line it up by "
    "its bottom going back up, its name under the Patients tab's search box at 200% text). Only Tab, "
    "Shift+Tab and a field's Next key do any of this: a touch, autofocus and focus moved by code never "
    "scroll or come round. While the keyboard is in use, a focused control is kept in sight when what "
    "lies above it grows or shrinks (a line saying why a press was refused, a notice a sync brings; "
    "`_RenderRing._keep`): when its place in its list's content moves while it keeps the focus, its "
    "size, its list and the list's width, and the list is still, the ring brings it back with its "
    "ring's room at the start of the next frame, after the app's own scrolls of that frame, and follows "
    "a change that goes on over several frames as long as it pushes the same way. It never does so "
    "while the list scrolls (a person's drag, held or not, a fling, a scroll bar's thumb, a wheel, the "
    "app's own glide), for a change of focus, for a control that grew, when the phone turns, or for a "
    "control with no place on the page. A control a pinned header holds is measured by the header's "
    "place in the list's content, so it is brought back too. A run of bring-backs, each pushed the same "
    "way, ends a second after it began, so a control the app pushes again after every bring-back is "
    "chased for a second at most. The control the focus comes back to as a dialog, a sheet or a page "
    "above it closes is compared with where it was when the focus left, so lines that went in meanwhile "
    "are seen too; when another route replaces the one above, it waits for that one to close; a touch, "
    "which puts the keyboard down, forgets it. Saving what is being typed before a button acts takes the focus only from a "
    "text field (`commitTyping`, beside `commitTypedDate` in `date_field.dart`), so the focus stays on "
    "the button a keyboard pressed (VX-1) and never leaves the page; the summary's Complete and the "
    "correction sheet's three buttons are keyed, so the line put in above them when a press is refused "
    "doesn't build them anew and take their focus. TalkBack's order is unchanged.\n\n"
    "Known limits: a chosen chip's inside ring would be accent on its accent fill, an `Ink` "
    "decoration the ring doesn't read (no screen puts a chip where its ring goes inside); a snack bar "
    "with an action would need a ring colour of its own; the ring is drawn over a dialog still closing "
    "and over a floating snack bar, since it shows where the focus is (review B's SB-4, kept); focusing "
    "the Patients tab's search box scrolls the results back to the top (PhiField's 96 px scroll "
    "padding; review B, question 4); a control that jumps with no scroll, new size or animation is "
    "ringed a frame late; the segmented buttons' `minimumSize` does nothing (their 48 px comes from the "
    "tap target padding); the whole-list build costs a frame and every row of every partly built list "
    "in reach, at each Tab into or out of a list, past one with no stop built or from a control with no "
    "place, and at an arrow key where a control has none, which a list of "
    "hundreds of rows would make felt (one longer than 1,000,000 px is left to itself, and one with no "
    "child built at all is passed over); Tab into the date picker's year grid lands on the "
    "first year it shows, not the chosen one, and at 200% text Flutter opens the grid away from the "
    "chosen year (typing the date is the quicker way); a scroll view under a screen's own "
    "`ScrollConfiguration`, or one that turns its overscroll indicator off, gets no group (none does "
    "today); the risk level dialog opens with the focus on itself, so the first arrow moves it to a "
    "radio by position and the next one chooses (every level is still a key away); the keep-in-sight "
    "rule looks at the control's nearest scroll view only, so in a list inside another one, with no "
    "scroll of its own, a line above can push the control off the screen; a line taller than a list's "
    "cache room, put in above a control near the list's foot, pushes the control past what the list "
    "lays out, where it has no place: it keeps the focus, out of sight and unringed, until the next Tab "
    "builds its list and goes on from it (Flutter's own reveal has the same limit: the list knows the "
    "control's offset only once it lays it out); when the phone turns, the list keeps its offset and the "
    "focused control can lie out of sight until the next Tab, since content laid out afresh at a new "
    "width is no line put in above it; a row taken out, or a list or a page replaced, in the moment "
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
    "their words, both ways, at Day, 200% text and 320 px, every stop ringed whole); at 320 px and 200% "
    "text, \"Flags saved.\" lies 335 px above Change flags, where the focus comes back after the flags "
    "sheet, and the chart's list shows 258.5 px, so the line is cut by 20 px (TalkBack says it: a live "
    "region); and no one has "
    "checked the ring and Tab's round on a phone with a keyboard and TalkBack (review B, question 1). "
    "The rounds also found that a `ListView(children: ...)` matches its children by place, so "
    "a line or a row that goes in above a control builds the control anew and its focus, and "
    "TalkBack's, goes elsewhere; the summary's and the correction sheet's buttons are keyed, and the "
    "other screens are IF-keep's, in wave 3 (13.4)."
)

review_built = (
    f"**As built (the wave's review, {DATE}).** Two independent reviewers read the merged wave, one "
    "asking whether I0-held could lose a change, confirm one wrongly or send one where the server needs "
    "order, the other what the person sees and does with the ring and the fault's screens. They found "
    "ten problems. The two blockers were at a removal's hand-over (SA-1, SA-2): a sync fault the server held for "
    "review under another value, and an activity log entry the chain held under another value, were "
    "each answered on the hash the phone sent, so the phone counted each handed over and the removal's "
    "wipe deleted the only copy of its value. The hand-over now answers with the hash the server holds "
    "(`heldFor` and `recordAudit` in `sync/devices.ts`, and the test server), and the phone keeps on it, "
    "locked, every change the hand-over didn't take, says how many, and leaves the team's data in place "
    "(`_askAccess`). A receipt for another record carrying the same value had confirmed a change the "
    "server never applied (SA-3): a receipt or a held change now answers only its own change, the same entity, "
    "record, operation and field, and any other change under its ID is refused as `change_id_reused`, "
    "on the API (`sameChange` in `sync/apply.ts`) and the test server (D166). The other findings: a test "
    "now holds the fault list's pending filter (SA-4); Tab and Shift+Tab bring a control on screen with "
    "room for its ring, and Shift+Tab into the Patients results no longer stops on a row out of sight "
    "(SB-1, SB-3); New patient's boxes round its name fields left Tab's order (SB-2); a segmented "
    "button's segments are ringed inside its outline (SB-5); and each Needs attention card's heading is "
    "a header node of its own, where it had held every sentence of its card (SB-6). The ring drawn over "
    "a closing dialog or a floating snack bar (SB-4) is kept: it shows where the focus is. The same "
    "round settled questions the reviews raised: a refusal of the hash a change sent became the second "
    "kind of stuck answer, where it had raised the one backoff for every change; a save stopped sending "
    "a stuck change early; the fault's card gained when its change was made and Open the chart; the "
    "sign-out dialog now says what a fault means for signing out, and \"they\" where several items need "
    "attention; and four ring rules no test held, and the ring's contrast on every fill, got tests. An "
    "independent verification of the fix round found the sync side sound, and two faults in Tab's round "
    "of a page: at a page's end the wrap left the page for the View's scope, where Flutter's own policy "
    "picked a stop, often off screen and with no ring (V-R1); and rounds closed early or met a stop "
    "twice, because reading order sorted controls laid out past a list's edge among the controls outside "
    "it (V-R2), so after the wrap Tab never came back to the top of New patient or to the Patients tab's "
    "search box. A second ring round built Tab's round above; its own verification closed V-R1 and V-R2 "
    "on every screen its walks cover and found a keyboard trap on a tab page with nothing to focus (the "
    "earlier code had it too), a whole-list build on every Tab outside a list with a second press lost "
    "in its frame, and the date picker's year grid entered a century from the chosen year. A third "
    "round fixed those, a tall row's name hidden under the pinned search box going back up the results "
    "at 200% text, and three saves that moved the focus off the page; its verification found the test "
    "kit passing a stop a dialog's scroll view cut off, and a button whose refused press put a line in "
    "above it that pushed it, with the focus, off the screen. A fourth round fixed both and showed a "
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
    "to what Flutter's own can't do is the project lead's (row PL-37). "
    f"{BITES} bites, re-run by script on the landed head, take out each fix and the wave's main rules "
    f"one at a time, and each makes a test fail on an assertion. {VERIFY}"
)

apply(DESIGN, [
    ("Its first wave, I0-sweep and I0-split, landed on Dec 2 after an independent review (Status).",
     f"Its first wave, I0-sweep and I0-split, landed on Dec 2, and its second, I0-held and IF-ring, on "
     f"{DATE}, each after an independent review (Status)."),
    ("## Status (Dec 2): wave 1 landed (I0-sweep, I0-split); the other units not started",
     f"## Status ({DATE}): waves 1 and 2 landed (I0-sweep, I0-split; I0-held, IF-ring); the other units "
     "not started"),
    ("Left: **I0-held** (wave 2) and **I0-words** (wave 5) | Nothing:",
     f"**I0-held** landed in wave 2 ({DATE}) with IF-ring, after an independent review through two "
     "lenses (whether it could lose a change, confirm one wrongly or send one out of order; what the "
     "person sees and does) and a fix round: a change whose answers keep naming another hash, or keep "
     "refusing the hash it sent, backs off on its own while the others go at the next tick, and after "
     "three pushes in a row shows in Needs attention as a sync fault, still unconfirmed and never let go "
     "of; a receipt or a held change answers only its own change, and a removal's hand-over names the "
     "hash the server holds (D166; 2.3, \"As built\"). Left: **I0-words** (wave 5) | Nothing:"),
    ("a held answer that keeps naming another hash shown as a sync fault, with its own backoff "
     "(I0-held: risk 16)",
     "a change whose answers keep naming another hash, or refusing the one it sent, shown as a sync "
     "fault, with its own backoff (I0-held: risk 16)"),
    ("| IF The focus ring | Not started | Nothing (wave 2) | A focus ring at 3:1 in the three themes for "
     "the whole phone app (risk 15) |",
     f"| IF The focus ring | In part. **IF-ring** landed in wave 2 ({DATE}) with I0-held, after the same "
     "review and fix round and five more rounds on Tab's order, each verified independently: one "
     "ring, drawn at the root round whatever the keyboard focuses, at 3:1 or more on every fill a ringed "
     "control has in the three themes; each Tab stop scrolled on screen with room for its ring, in "
     "either direction; a round of each page, sheet or dialog that meets every stop once and comes back "
     "inside it; and a focused control kept in sight when what lies above it changes, also as a dialog, "
     "a sheet or a page above it closes (2.3, \"As "
     "built\"). Left: **IF-keep** (wave 3), which the rounds found: a control keeps its focus, and "
     "TalkBack's, when a line or a row goes in above it | IF-keep: IF-ring (wave 3, beside I1a) | A "
     "focus ring at 3:1 in the three themes for the whole phone app (risk 15); every screen keeping a "
     "control's focus when a line or a row goes in above it |"),
    ("a change whose answer keeps naming another hash shows as a sync fault with its own backoff;",
     "a change whose answers keep naming another hash, or keep refusing the hash it sent, backs off on "
     "its own and after three pushes in a row shows as a sync fault, still unconfirmed and never let go "
     "of;"),
    ("lives in the phone's next additive schema step (`_v5`, or `_v6` if I0-held took `_v5`)",
     "lives in the phone's next additive schema step (`_v6`: I0-held took `_v5`)"),
    ("(review findings DP2, DP6, DP7, DP10, DC6, DC9) |\n",
     "(review findings DP2, DP6, DP7, DP10, DC6, DC9) |\n"
     "| D166 | A receipt or a held change under a change's ID answers only that change: the same entity, "
     "record, operation and field (the record ID compared lowercased, the field null-safe), on the API "
     "and the test server; any other change under the ID is refused as `change_id_reused`. A removal's "
     "hand-over answers with the hash the server holds, and the phone keeps on it, locked, every change "
     "the hand-over didn't take (2.3, \"As built\") | D147 holds only when the hash compared is the one "
     "the server stored for this change: a receipt for another record carrying the same value confirmed "
     "a change the server never applied, and a hand-over answered on the hash the phone sent let a "
     "removal wipe the only copy of a value the server holds otherwise (wave 2's review A: SA-1, SA-2, "
     "SA-3) |\n"),
    ("a shorter local CI, a held answer that keeps naming another hash, table cells",
     "a shorter local CI, a change whose answers keep naming another hash or refusing the one it sent, "
     "table cells"),
    ("| 16 | A change whose answer keeps naming another hash shows in Needs attention as a sync fault past "
     "a threshold (TM-39), still unconfirmed and never let go of, and the backoff is kept to that change "
     "alone | I0-held |",
     "| 16 | A change whose answers keep naming another hash, or keep refusing the hash it sent, shows "
     "in Needs attention as a sync fault past a threshold (TM-39), still unconfirmed and never let go "
     "of, and the backoff is kept to that change alone. Built, with the wave's fixes (below) | I0-held |"),
    ("| 15 | A focus ring at 3:1 in the three themes for the whole phone app, before this phase's screens "
     "| IF-ring |",
     "| 15 | A focus ring at 3:1 in the three themes for the whole phone app, before this phase's "
     "screens. Built, drawn at the root for every control, with Tab's round of a page (below) | "
     "IF-ring |"),
    ("it is not built (plan risk 12).\n\n## 3. The design in one page",
     "it is not built (plan risk 12).\n\n" + held_built + "\n\n" + ring_built + "\n\n" + review_built
     + "\n\n## 3. The design in one page"),
    ("the next additive step (`_v5`, `schemaVersion` 5, or `_v6` if I0-held took `_v5`: 13.2)",
     "the next additive step (`_v6`, `schemaVersion` 6: I0-held took `_v5`, 13.2)"),
    ("The focus ring is IF's (plan risk 15), landed before these screens.",
     "The focus ring is IF's (plan risk 15), landed before these screens: a control the keyboard "
     "reaches is ringed, and scrolled on screen with room for its ring, with nothing of its own. A "
     "screen keeps the theme's focused border on a text field, gives a heading that focus is sent to "
     "`skipTraversal: true`, and gives a `Focus` that only listens round a field `canRequestFocus: "
     "false, skipTraversal: true`; a field in a pinned header needs room there for its label and its "
     "ring. Tab's order is the root's: a screen sets no traversal policy, `FocusTraversalGroup` or "
     "`ScrollConfiguration` of its own (a scroll view gets its group from the app's scroll behaviour), "
     "and gives an order it needs with `FocusTraversalOrder`, as the Patients tab does for its pinned "
     "search box. Saving what is being typed before an action reads it goes through `commitTyping`, "
     "never `primaryFocus?.unfocus()`, which sends the focus above the page when no box has it and takes "
     "it off the button a keyboard pressed. In a `ListView(children: ...)`, a control a line or a row "
     "can go in above (a refusal, a notice) has a key, so it isn't built anew and its focus stays on it "
     "(IF-keep) (2.3, \"As built\"). Each new screen joins Tab's round test of every screen a person "
     "reaches by keyboard (`tab_order_test.dart`, \"every stop once a round, both ways, on every other "
     "screen\"), at Day, 200% text and 320 px."),
    ("| 35 | TM-39 | When does a change whose answer keeps naming another hash show in Needs attention "
     "(plan risk 16)? | After three pushes in a row; it stays unconfirmed and is never let go of, and the "
     "backoff is its own, so other changes go at the next tick (2.3) | The team |",
     "| 35 | TM-39 | When does a change whose answers keep naming another hash, or keep refusing the "
     "hash it sent, show in Needs attention (plan risk 16)? | After three pushes in a row; it stays "
     "unconfirmed and is never let go of, and the backoff is its own, so other changes go at the next "
     "tick, but for a change made before its record's fixed create, which waits for that create (2.3, "
     "\"As built\") | The team |"),
    ("asks Logistics; no rule lets a bag's owner write to it (5.2, 7, 12) | Brooke and Mercy |\n",
     "asks Logistics; no rule lets a bag's owner write to it (5.2, 7, 12) | Brooke and Mercy |\n"
     "| 37 | BM-105 | Should a sync fault on a visit or a note of it block Complete? | No: nothing on "
     "the phone ends a fault, so it is left out of what Complete reads, and the visit is completed and "
     "signed beside it (2.3, \"As built\"; found in the build) | Brooke and Mercy |\n"
     "| 38 | PL-36 | Who fixes a sync fault, and with what? | Its card says to tell a Program Admin, and "
     "no tool shows a Program Admin a phone's faults or corrects the server's copy: the change stays on "
     "the phone, unconfirmed, and keeps trying (2.3, \"As built\"; found in the build) | Project lead |\n"
     "| 39 | PL-37 | Should the phone keep its own Tab order and keep-in-sight rule, or lean on "
     "Flutter's? | Keep it, with its limits written down; review it once the screens of phases 6 to 10 "
     "exist (2.3, \"As built\"; found in the build, after six fix rounds) | Project lead |\n"),
    ("- `apps/mobile/lib/sync/local_db.dart`: I0-held (if its count needs a column, it takes `_v5`), then "
     "I1-local-db (the next step).",
     "- `apps/mobile/lib/sync/local_db.dart`: I0-held (took `_v5`: the outbox's `stuck`, `stuck_on` and "
     "`retry_at`), then I1-local-db (`_v6`)."),
    ("- `apps/mobile/lib/design/tokens.dart`, `theme.dart`: IF only.",
     "- `apps/mobile/lib/design/tokens.dart`, `theme.dart`, `widgets/focus_ring.dart`: IF only, landed. "
     "The units that own `app.dart`'s routes next keep its builder's `FocusRing` round every page.\n"
     "- The phone's screens under `apps/mobile/lib/features/` and their tests: IF-keep (a key on each "
     "control a line or a row can go in above, and cases where one does), then the cards of I4 and I5 "
     "that edit them (I4-hook, I4-needs-attention, I5-banner-strip). "
     "`apps/mobile/lib/features/encounters/summary_screen.dart`: IF-ring (landed: `_flushTyping`, "
     "Complete's key), IF-keep, then I4-hook. `apps/mobile/test/helpers/app_harness.dart` "
     "(`expectGuidelines`, which `expectScreenOk` and the forms', dialogs' and flows' tests call): IF-keep "
     "(a Tab stop in a list's child has a key), as the coordinator's edit in the card's commit."),
    ("| 3 | **I1a**, alone | The tables, the vectors, the preset fields and the pure functions every later "
     "unit reads |",
     "| 3 | **I1a** with **IF-keep** | I1a: the tables, the vectors, the preset fields and the pure "
     "functions every later unit reads; it lands alone, in a push of its own. IF-keep: every screen "
     "keeps a control's focus when a line or a row goes in above it, before this phase's screens are "
     "built on the same lists (found in wave 2's ring rounds); it lands in a push of its own too. "
     "Disjoint: `db/`, `packages/` and the phone's presets and pure functions against the phone's "
     "screens and their tests |"),
    ("| — |\n\n#### I1 Schema, rules and sync",
     "| — |\n"
     "| IF-keep | R | Every `ListView(children: ...)` in `phone/features/` where a line or a row can go "
     "in above a control (a refusal, a notice, a row a sync brings): that control keyed, so it is not "
     "built anew and its focus, and TalkBack's, stay on it; a list built from records keys each row by "
     "its record and finds a moved row by its key, or the report says why its rows can't move above a "
     "focused one. `phone-test/helpers/app_harness.dart` (`expectGuidelines`, and so every screen's "
     "accessibility check, fails a Tab stop in a list's child that has no key: the next edit may add a "
     "line above it). Cases on the screens whose refusal "
     "lines go in above their buttons, pressed from the keyboard and by TalkBack's node, in the five "
     "runs, and on the summary when a sync's notice goes in above Save & Close | IF-ring |\n\n"
     "#### I1 Schema, rules and sync"),
    ("**Count: 95 cards: T 27, R 36, X 32, and no S.** By unit: I0 4, IF 1,",
     "**Count: 96 cards: T 27, R 37, X 32, and no S.** By unit: I0 4, IF 2,"),
    ("I5 6, I6 13 (I6a 8, I6b 5), I7 7. The draft's first list",
     "I5 6, I6 13 (I6a 8, I6b 5), I7 7. Wave 2's ring rounds added IF-keep. The draft's first list"),
    ("| A change whose answers keep naming another hash: a sync fault in Needs attention past the "
     "threshold, still unconfirmed, its backoff its own | 2.3 | I0-held |",
     "| A change whose answers keep naming another hash, or keep refusing the one it sent: a sync fault "
     "in Needs attention past the threshold, still unconfirmed, its backoff its own, sent early only by "
     "the person's own try; a receipt or a held change answers only its own change | 2.3; D166 | I0-held, "
     "with the wave's fixes (`sync_scenarios_test.dart`, `sync_controller_test.dart`, "
     "`needs_attention_fault_test.dart`, the API's `sync.test.ts`) |"),
    ("| The phone's focus ring at 3:1 in the three themes | 2.3 | IF-ring |",
     "| The phone's focus ring at 3:1 in the three themes, on every fill a ringed control has; each Tab "
     "stop on screen with room for its ring; a round of each page, sheet or dialog meets every stop "
     "once and comes back inside it | 2.3 | IF-ring, with the wave's fixes (`focus_ring_test.dart`, "
     "`contrast_test.dart`, `tab_round_test.dart`, `tab_order_test.dart`) |"),
    ("`phone-test/features/sync_labels_test.dart` (three themes, 200% text, 320 px). Risk 16 | — |",
     "`phone-test/features/sync_labels_test.dart` (three themes, 200% text, 320 px). Risk 16. As built "
     f"({DATE}): also `phone/sync/local_db.dart` (`_v5`: the outbox's `stuck`, `stuck_on` and "
     "`retry_at`) and `phone-test/sync/local_db_test.dart`; `phone/sync/sync_controller.dart` (the "
     "snapshot's `attention` and `faults`, `syncNow`'s `early`, and a removal that keeps locked what its "
     "hand-over didn't take); `phone/features/home/home_screen.dart` and "
     "`phone/features/sync/sign_out_dialog.dart` (only Sync now and Wait send a stuck change early; the "
     "dialog's words with a fault); the screen's tests in "
     "`phone-test/features/encounters/needs_attention_fault_test.dart`; and the review's fixes on the API "
     "(`api/sync/apply.ts`, `push.ts`, `devices.ts`, `api-test/sync.test.ts`) and the test server "
     "(`fake_server.dart`, `fake_parity_test.dart`). The scenarios' group is \"a stuck change: its "
     "answers keep naming another hash, or refusing the one it sent\" (2.3, \"As built\") | — |"),
    ("`phone-test/design/focus_ring_test.dart` (a focused button, field, chip, switch and list row draw "
     "it) | — |",
     "`phone-test/design/focus_ring_test.dart` (a focused button, field, chip, switch and list row draw "
     f"it). As built ({DATE}): the ring is drawn by `phone/design/widgets/focus_ring.dart` (new: every "
     "control's ring, at the root; each Tab stop revealed with room for it; a segmented button's "
     "outline), and `phone/design/theme.dart` draws only a text field's (`FieldRing`, "
     "`FieldFocusedBorder`, the focused error border); also `phone/app.dart` (the builder), "
     "`phone/features/patients/patients_screen.dart` (the pinned search header's room, and its place "
     "first in Tab's order), `intake_screen.dart`, `same_person_sheet.dart` and "
     "`phone/features/encounters/encounter_screen.dart` (Tab stops: no bare wrapper, no heading, the Add "
     "button itself) with their screens' tests; Tab's round in `phone-test/design/tab_round_test.dart` "
     "and `tab_order_test.dart`, with their kit `tab_kit.dart`; `phone/features/forms/date_field.dart` "
     "(`commitTyping`, beside `commitTypedDate`), and under `phone/features/encounters/` the three "
     "screens that call it, `note_screen.dart`, `summary_screen.dart` (Complete's key) and "
     "`correction_sheet.dart` (its three buttons' keys), with cases in their tests; `tokens.dart` is "
     "unchanged (2.3, \"As built\") | — |"),
    ("`phone/sync/local_db.dart` (the next step: `inventory_bundle`), ",
     "`phone/sync/local_db.dart` (the next step, `_v6`: `inventory_bundle`), "),
    ("`phone-test/sync/local_db_test.dart` (a version 4 file keeps its work)",
     "`phone-test/sync/local_db_test.dart` (a version 5 file keeps its work, its outbox's `stuck`, "
     "`stuck_on` and `retry_at` included)"),
])

PLAN = 'IMPLEMENTATION_PLAN.md'
apply(PLAN, [
    ("and I0-split, the end-to-end job in four shards (risks 11 and 12). Design in",
     f"and I0-split, the end-to-end job in four shards (risks 11 and 12). Its second wave landed on "
     f"{DATE}: I0-held, a stuck change shown as a sync fault with a backoff of its own (risk 16), and "
     "IF-ring, the phone's focus ring (risk 15); their review found ten problems, nine fixed in a fix "
     "round and one kept on purpose, and independent verifications of the ring's fixes found faults in "
     "Tab's round of a page, fixed in five more rounds, which also found a pattern on most screens "
     "that loses a control's focus when a line goes in above it: IF-keep sweeps it in wave 3, beside "
     "I1a. Design in"),
    ("CO-16 to CO-19 and TM-37 to TM-39 of `docs/decisions-for-review.md`; its decisions, D150 to D165, "
     "join the D-table when it closes",
     "CO-16 to CO-19 and TM-37 to TM-39 of `docs/decisions-for-review.md`, and three its build found, "
     "PL-36, PL-37 and BM-105; its decisions, D150 to D166, join the D-table when it closes"),
    ("15. **The phone's focus look is faint.** It measures 1.16:1 to 1.63:1 against the surface in the "
     "three themes (phase 5's verification, VX4), where WCAG 1.4.11 asks 3:1 of a focus indicator that is "
     "the only sign of focus. A focus ring for the whole app is its own unit, before phase 11's "
     "accessibility pass: phase 6's unit IF (IF-ring), in its second wave, before the phase's screens.",
     "15. **The phone's focus look was faint.** It measured 1.16:1 to 1.63:1 against the surface in the "
     "three themes (phase 5's verification, VX4), where WCAG 1.4.11 asks 3:1 of a focus indicator that "
     f"is the only sign of focus. Since phase 6's second wave (IF-ring, {DATE}), one ring drawn at the "
     "root marks whatever the keyboard focuses, at 3:1 or more on every fill a ringed control has in the "
     "three themes (lowest 3.66:1), each Tab stop is scrolled on screen with room for its ring, and a "
     "round of a page, a sheet or a dialog meets every stop once and comes back inside it; a new control "
     "needs nothing of its own. Left for phase 11's accessibility pass: a check on a phone with a "
     "keyboard and TalkBack, and the limits in phase 6's design 2.3, \"As built\" (a chosen chip's "
     "inside ring; the frame and the rows a Tab into or out of a long list builds). Whether to keep the "
     "ring's own Tab order and keep-in-sight rule, which took six fix rounds to hold, or narrow it to "
     "what Flutter's own can't do is row PL-37 of `docs/decisions-for-review.md`."),
    ("16. **A held answer that keeps naming another hash holds back every later push.** A change the "
     "server holds under another value, a server fault, is never confirmed: its stored receipt never "
     "names the hash the phone sent (D147). As the oldest change waiting it leads every batch, so no "
     "push is fully answered, the backoff climbs to 10 minutes and never resets, and every later change "
     "waits it out where it would go at the next 20-second tick. Nothing says why (phase 5's second "
     "verification, VR3; its design's 12.1, risk 18). Phase 6's first unit adds the remedy (I0-held, in "
     "the phase's second wave; the threshold is three pushes in a row, row TM-39 of "
     "`docs/decisions-for-review.md`): past a threshold the change shows in Needs attention as a sync "
     "fault that names the next step, still unconfirmed and never let go of, and the backoff is kept to "
     "that change alone, so the others go at the next tick.",
     "16. **A held answer that kept naming another hash held back every later push.** A change the "
     "server holds under another value, a server fault, is never confirmed: its stored receipt never "
     "names the hash the phone sent (D147). As the oldest change waiting it led every batch, so no push "
     "was fully answered, the backoff climbed to 10 minutes and never reset, and every later change "
     "waited it out where it would have gone at the next 20-second tick, with nothing to say why (phase "
     f"5's second verification, VR3; its design's 12.1, risk 18). Since phase 6's second wave (I0-held, "
     f"{DATE}), such a change, or one whose hash the server keeps refusing, backs off on its own and the "
     "others go at the next tick; after three pushes in a row (row TM-39 of "
     "`docs/decisions-for-review.md`) it shows in Needs attention as a sync fault that says what "
     "happened and whom to tell, still unconfirmed and never let go of, and only the person's own try "
     "sends it early. Still open: a change made before its record's fixed create waits for that create "
     "for as long as the fault lasts; no tool yet shows a Program Admin a phone's faults or corrects the "
     "server's copy (row PL-36); and a visit is completed and signed beside one (row BM-105)."),
])

DECISIONS = 'docs/decisions-for-review.md'
apply(DECISIONS, [
    ("It holds 197 decisions: 35 for the project lead, 104 for Brooke and Mercy, 19 for counsel and 39",
     "It holds 200 decisions: 37 for the project lead, 105 for Brooke and Mercy, 19 for counsel and 39"),
    ("and end with phase 6's orders, stock and alerts (BM-85 to BM-104).",
     "and end with phase 6's orders, stock and alerts (BM-85 to BM-104, and BM-105 from its build)."),
    ("| TM-39 | When does a change whose answer keeps naming another hash show in Needs attention (plan "
     "risk 16)? | Chosen, not yet built (phase 6): after three pushes in a row; it stays unconfirmed and "
     "is never let go of, and its backoff is its own, so other changes go at the next tick |",
     "| TM-39 | When does a change whose answers keep naming another hash, or keep refusing the hash it "
     "sent, show in Needs attention (plan risk 16)? | Chosen (phase 6): after three pushes in a row; it "
     "stays unconfirmed and is never let go of, and its backoff is its own, so other changes go at the "
     "next tick, but for a change made before its record's fixed create, which waits for that create |"),
    ("| Little: one rule in the read rule's one copy | Phase 6 design 11 #14, 5.1; not built, so no "
     "marker yet | 6 |\n",
     "| Little: one rule in the read rule's one copy | Phase 6 design 11 #14, 5.1; not built, so no "
     "marker yet | 6 |\n"
     "| PL-36 | Who fixes a sync fault, and with what? A fault is a change the server keeps answering "
     "under a hash the phone never sent, or keeps refusing for its hash, which takes a server bug or a "
     "change ID used twice | Chosen (phase 6, found in its build): the fault's card says what happened "
     "and \"Tell a Program Admin.\", but no tool shows a Program Admin a phone's faults or corrects the "
     "server's copy; the change stays on the phone, unconfirmed, keeps trying at its own backoff, and is "
     "kept by Log out anyway. Once a removal hands a fault over, it is a held item in the review queue, "
     "whose accept answers \"This change already reached the chart.\" though the chart holds another "
     "value under its ID | Have the phone report each fault's change ID and kind (no value) with its "
     "next push, list them on the portal's devices page for a Program Admin, have the review queue's "
     "accept say when the chart holds another value under the change's ID, and give whoever runs the "
     "server a way to read and correct the server's copy | Some: a report in the push, a read on the "
     "devices page, the accept's answer and an engineer's tool; the card and its words change little | "
     "`apps/mobile/lib/features/sync/sync_labels.dart`, `services/api/src/sync/review.ts`; Phase 6 design "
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
     "either way | `apps/mobile/lib/design/widgets/focus_ring.dart`; Phase 6 design 11 #39, 2.3 | 6 |\n"),
    ("| Little: the restock route's key check, and the portal's button | Phase 6 design 11 #36, 5.2, 7, "
     "risk 20; not built, so no marker yet | 6 |\n",
     "| Little: the restock route's key check, and the portal's button | Phase 6 design 11 #36, 5.2, 7, "
     "risk 20; not built, so no marker yet | 6 |\n"
     "| BM-105 | Should a sync fault on a visit or a note of it block Complete? | Chosen (phase 6, found "
     "in its build): no. Nothing on the phone ends a fault, so it is left out of what Complete and a "
     "visit's checks read: the visit is completed and signed while one of its changes is held on the "
     "server under another value, or refused for its hash, and the fault stays in Needs attention | Keep "
     "it: blocking would hold the visit open for good. Read a visit signed beside a fault once PL-36's "
     "tool shows faults | Little: the fault list joined into what Complete reads | "
     "`apps/mobile/lib/sync/local_store.dart`; Phase 6 design 11 #37, 2.3 | 6 |\n"),
    ("  checks each against what was built and names the files its markers are in.",
     "  checks each against what was built and names the files its markers are in; PL-36, PL-37 and\n"
     "  BM-105 came from its build (its second wave)."),
])

apply('docs/compliance/accessibility.md', [
    ("| Phone | Text and control colour pairs meet 4.5:1 in Day and Night run and 7:1 in High contrast | "
     "`apps/mobile/test/design/contrast_test.dart` |\n",
     "| Phone | Text and control colour pairs meet 4.5:1 in Day and Night run and 7:1 in High contrast | "
     "`apps/mobile/test/design/contrast_test.dart` |\n"
     "| Phone | One focus ring, drawn at the root round whatever the keyboard focuses, at 3:1 or more on "
     "every fill a ringed control has in the three themes. Tab and Shift+Tab bring each stop on screen "
     "with room for its ring, below a pinned header; a round of a page, a sheet or a dialog meets every "
     "stop once, in reading order with each scroll view's stops together, and comes back inside it; a "
     "page with nothing to focus is passed over; and a control the keyboard is on is kept in sight when "
     "a line goes in above it, also as a dialog, a sheet or a page above it closes. Tab's round is "
     "walked both ways on every screen a person reaches by keyboard and every sheet with a scroll view "
     "of stops, in Day, at 200% text and on a 320 px wide phone, and on the Patients tab, New patient, "
     "Edit details, the encounter screen, two notes and the patient chart in Night run and High "
     "contrast too; six popups are not walked (phase 6's design 2.3, \"As built\") | `apps/mobile/test/design/` (`focus_ring_test`, "
     "`contrast_test`, `tab_round_test`, `tab_order_test`) |\n"),
    ("- **The phone's focus look is faint.** It measures 1.16:1 to 1.63:1 against the surface in the\n"
     "  three themes (phase 5's verification, VX4), where WCAG 1.4.11 asks 3:1 of a focus indicator that\n"
     "  is the only sign of focus. A focus ring for the whole app is its own unit, before phase 11's\n"
     "  accessibility pass (`IMPLEMENTATION_PLAN.md`, risk 15).\n",
     "- **The focus ring's limits** (phase 6's design 2.3, \"As built\"). Since phase 6's second wave the\n"
     "  phone's focus look is one ring at 3:1 or more, where it measured 1.16:1 to 1.63:1 (phase 5's\n"
     "  verification, VX4). A chosen chip's ring would be accent on its accent fill if a screen put a\n"
     "  chip where the ring goes inside (none does); a snack bar with an action would need a ring colour\n"
     "  of its own; a Tab into or out of a list builds the whole list for a frame first, which a list of\n"
     "  hundreds of rows would make felt; a scroll view under a screen's own scroll behaviour, or one\n"
     "  that turns its overscroll indicator off, is not sorted as one unit in Tab's order (none is\n"
     "  today); Tab into the date picker's year grid lands on the first year it shows, not the chosen\n"
     "  one (typing the date is the quicker way); and focusing the Patients tab's search box scrolls the\n"
     "  results to the top. In a few cases no screen reaches today, the control the keyboard is on can be\n"
     "  left out of sight (phase 6's design 2.3, \"As built\"). No one has yet checked the ring and Tab's\n"
     "  round on a phone with a keyboard\n"
     "  and TalkBack, which phase 11's pass does (`IMPLEMENTATION_PLAN.md`, risk 15).\n"
     "- **A control's focus when a line goes in above it.** Most phone screens are built as a\n"
     "  `ListView(children: ...)`, which matches its children by place: when a line saying why a press\n"
     "  was refused, or a notice a sync brings, goes in above a control, the control is built anew and\n"
     "  the keyboard's focus, and TalkBack's, go elsewhere (WCAG 2.4.3). The summary's Complete and the\n"
     "  correction sheet's buttons are keyed; phase 6's IF-keep sweeps every other screen, with a check\n"
     "  in every screen's test, before this phase's screens are built (its design, 13.4).\n"),
])

# The three new rows' markers, beside the code that holds each default (the idiom of flags.dart and
# intake_screen.dart: the doc comment, then the marker, then the declaration).
apply('apps/mobile/lib/sync/local_store.dart', [
    ("  List<OutboxEntry> syncFaults() => _db\n",
     "  // PLAN-OPEN (BM-105): should a sync fault on a visit or a note of it block Complete? No: nothing on the phone\n"
     "  // ends a fault, so it would hold the visit open for good; the visit is completed and signed beside it.\n"
     "  List<OutboxEntry> syncFaults() => _db\n"),
])
apply('apps/mobile/lib/features/sync/sync_labels.dart', [
    ("String syncFaultLabel(StuckAnswer? on) => switch (on) {\n",
     "// PLAN-OPEN (PL-36): who fixes a sync fault, and with what? These words send the person to a Program Admin, but no\n"
     "// tool shows a Program Admin a phone's faults or corrects the server's copy; the change stays here and keeps trying.\n"
     "String syncFaultLabel(StuckAnswer? on) => switch (on) {\n"),
])
apply('apps/mobile/lib/design/widgets/focus_ring.dart', [
    ("/// finding VX-3).\nclass FocusRing extends StatefulWidget {\n",
     "/// finding VX-3).\n"
     "// PLAN-OPEN (PL-37): should the phone keep its own Tab order and keep-in-sight rule, or lean on Flutter's? It took\n"
     "// six fix rounds to hold; kept for the MVP with its limits written down (phase 6 design 2.3), its tests the check.\n"
     "class FocusRing extends StatefulWidget {\n"),
])
apply('services/api/src/sync/review.ts', [
    ("      const existing = await findReceipt(tx, item.changeId);\n"
     "      if (existing?.status === 'accepted') {\n",
     "      const existing = await findReceipt(tx, item.changeId);\n"
     "      // PLAN-OPEN (PL-36): who fixes a sync fault, and with what? A fault a removal handed over is held\n"
     "      // under the ID of a change the chart holds with another value, and this answer says only that it\n"
     "      // reached the chart; the item keeps the phone's value until someone decides it.\n"
     "      if (existing?.status === 'accepted') {\n"),
])
print('ok')
