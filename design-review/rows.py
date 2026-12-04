import sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()

PL = """| PL-27 | Who counts as "Program Admin" and "Logistics" when a stock alert is sent, with custom roles and no new keys? | Chosen, not yet built (phase 6): everyone holding `inventory.manage`, plus the lead of the alert's outing: it follows the person who can restock | Keep it: the standard Program Admin and Logistics roles both hold `inventory.manage`, and a custom role that restocks is alerted too | Little: one rule, `alertVisibleTo`, and its vectors | Phase 6 design 11 #1, 5.6; not built, so no marker yet | 6 |
| PL-28 | What is "the route" before phase 7 builds routes? | Chosen, not yet built (phase 6): an outing: a day, a lead, one to three members and the bags taken, made and ended in the portal; phase 7 attaches its route to it | Keep it: it gives the Done when a real route lead, and a real "on the run", without building routes | Some: phase 7 absorbs the outing into its routes, as its design plans | Phase 6 design 11 #2, 4.1, risk 2; not built, so no marker yet | 6 |
| PL-29 | Who may give a bag an owner? | Chosen, not yet built (phase 6): `team.manage_presets`, the key that adds a bag in phase 5 ("Admins can add bags", PRD main 474) | Keep it | Little: one key on one route | Phase 6 design 11 #8, 7; not built, so no marker yet | 6 |
| PL-30 | What happens to a Medical item ordered under a credential lowered while the phone was offline? | Chosen, not yet built (phase 6): stored and flagged for review, never held, because the item has left the bag. The credential is the one `signedUnder` finds for the order's time, so a time it does not believe reads the credential now. Phase 4 holds a note change in the same case | Keep it: an order held would leave the count and the chart wrong until someone acted | Little: the flag becomes a hold in the order's rule | Phase 6 design 11 #11, 5.1; not built, so no marker yet | 6 |
| PL-31 | Who may correct a count, or take an item off a bag's list, with no new keys? (with Brooke and Mercy) | Chosen, not yet built (phase 6): `inventory.manage` and `team.manage_users`, PL-19's Program Admin, with a reason kept with the movement and never audited. Logistics records restocks, receipts and set-up counts and corrects nothing (PRD main 961); PRD main 966 asks whether Logistics, running the storeroom day to day, should | Keep it until a team asks for Logistics to correct; then let `inventory.manage` alone correct team stock | Little: one key check on two routes, and the portal's buttons | Phase 6 design 11 #23, 5.2, 7; not built, so no marker yet | 6 |
| PL-32 | Which push provider sends the phones' notifications? (with counsel) | Chosen, not yet built (phase 6): Firebase Cloud Messaging for both platforms, fixed sentences only; the sender sends nothing until its accounts exist (BF-11) and counsel answers CO-16 | Keep it: one provider for both platforms, and a payload with no field that could hold a name | Little: the sender is one interface; another provider is another sender | Phase 6 design 11 #32, 7; phase 12 design 11.1 #17; not built, so no marker yet | 6 |
| PL-33 | Is a scheduled job built so that the 24-hour incomplete-note alert and tasks due are pushed (PRD main 99, 746)? | Chosen, not yet built (phase 6): not in this phase: both are worked out when read and show in the app; their sentences are in the fixed list, unsent | Build it with phase 12's hourly housekeeping, once push sends anything at all | Some: a job that works out who is due and queues the pushes, which no phase designs | Phase 6 design 11 #34, 9, risk 14; phase 12 design 11.1 #20; not built, so no marker yet | 6 |
| PL-34 | Which phase builds "Request supplies" beside a route's bag check result (PRD main 366)? | Chosen, not yet built (phase 6): phase 7, with the run it belongs to | Keep it in phase 7, and correct phase 7's design, which lists it as phase 6's | Little: a phone action that sends items and counts, naming no patient, to the Restock alerts page | Phase 6 design 11 #31, 1; not built, so no marker yet | 6 |
| PL-35 | Who reads why an order was removed? | Chosen, not yet built (phase 6): its author and a Program Admin (PL-19), as a flag change's reasons (PL-18); everyone else reads it removed, with no reason | Keep it: the commonest removal is a line charted on the wrong patient, and its reason can name another patient | Little: one rule in the read rule's one copy | Phase 6 design 11 #14, 5.1; not built, so no marker yet | 6 |
"""

BM = """| BM-85 | Does a field user see how many of an item a bag holds? | Chosen, not yet built (phase 6): no numbers on the phone: an item is "in the bag" or not, and the Orders screen lists what the bags carry | Keep it: a count shown on the phone would turn negative and act as the alert the PRD keeps from the field (main 126) | Little: the field bundle would carry numbers | Phase 6 design 11 #6, 8.2, risk 4; not built, so no marker yet | 6 |
| BM-86 | Is someone on the run pushed a stock alert at once? | Chosen, not yet built (phase 6): no: every member of an outing under way, its lead included, gets the push and Home's tile once their outing is over, whatever their role; everyone else at once | Keep it: a Program Admin or Logistics member on the run is a field user (PRD main 956), and "the field user sees no alert during the run" (main 126) | Little: one rule, `alertVisibleTo`, and its vectors | Phase 6 design 11 #4, 5.6; not built, so no marker yet | 6 |
| BM-87 | Does "nothing shown to the field user during the run" cover the portal? | Chosen, not yet built (phase 6): no: the phone and the push. The portal shows the team's alerts to `inventory.view` at any time, a field user who opens it mid-run included | Keep it: the portal is the desk's list, and the people who restock need it while the run is out | Little: the portal surface of the same rule | Phase 6 design 11 #5, 5.6, risk 3; not built, so no marker yet | 6 |
| BM-88 | Who may dispense? | Chosen, not yet built (phase 6): whoever charts (`encounters.chart`); check-ins (phase 9) decide for CHWs | Keep it | Little: the order entity's key | Phase 6 design 11 #9, 5.1; not built, so no marker yet | 6 |
| BM-89 | What makes an order Medical: the visit, a note or the item? | Chosen, not yet built (phase 6): the item's `medical` switch and the orderer's credential (`chartMedical`; `orderMedications` for a medication). The phone also asks for a Medical visit with a patient; the server never judges the visit's kind. No Medical note need exist in the visit | Keep it: it is phase 4's rule for notes (D56) | Little | Phase 6 design 11 #10, 5.1; not built, so no marker yet | 6 |
| BM-90 | Is an order part of what a signature covers? (with counsel) | Chosen, not yet built (phase 6): no: an order is outside every note's content hash (D57) and can be added or removed after signing; the visit shows when | Keep it: an order is a fact about what was given, which a signed note cannot change | Much, once signatures exist: every signed note's hash would need its orders | Phase 6 design 11 #12, 5.1; not built, so no marker yet | 6 |
| BM-91 | What does the allergy hard stop match on, and which orders does it check? | Chosen, not yet built (phase 6): every order, whatever its category (PRD main 450): the item's name and its allergy words against every active allergy, all categories, by whole words; no drug-class dictionary | Keep it, and give the platform's medication items their allergy words (BM-103) | Little: one pure function and its vectors | Phase 6 design 11 #16, 5.4; not built, so no marker yet | 6 |
| BM-92 | What is the "alternative" of Build plan 97's hard stop? | Chosen, not yet built (phase 6): Choose something else: the same category's list, with the items that match the patient's allergies marked "Allergy"; the app suggests no drug | Keep it: suggesting a drug is a clinical decision | Little: the stop's screen | Phase 6 design 11 #18, 5.4; not built, so no marker yet | 6 |
| BM-93 | The words of the hard stop, the order screens and Needs attention; how long a reason may be; whether a lot may be left empty | Chosen, not yet built (phase 6): the design's words (its section 8); reasons of 3 to 300 characters, free text; a lot and an expiry are asked for and may be left empty | Read the screens' words, and say where a lot must be recorded | Little: words and one check | Phase 6 design 11 #19, 8; not built, so no marker yet | 6 |
| BM-94 | Who may remove (void) an order? | Chosen, not yet built (phase 6): its author; a removal by anyone else is held for a Program Admin, who accepts or rejects it | Keep it | Little | Phase 6 design 11 #15, 6.1; not built, so no marker yet | 6 |
| BM-95 | Which kinds of banner a patient alert can be, and how long a test result counts as new | Chosen, not yet built (phase 6): `safety`, `clinical` and `other`, shown in that order around the test results; a point-of-care result is "New test result" for 7 days | Keep it until the teams name another kind | Little: a list and a constant | Phase 6 design 11 #27, 5.5; not built, so no marker yet | 6 |
| BM-96 | Who adds and ends a patient alert? | Chosen, not yet built (phase 6): whoever charts (`encounters.chart`), online or offline, ending one with a reason | Keep it | Little | Phase 6 design 11 #28, 5.5; not built, so no marker yet | 6 |
| BM-97 | Do teams require periodic recounts, and how often? | Chosen, not yet built (phase 6): a team setting, off; when on (7 to 365 days), a bag or team stock not counted within it shows "Recount due" in the portal, and nothing blocks | Turn it on with a window the team can keep, such as 30 days | Little: a setting and a read | Phase 6 design 11 #24, 5.2; not built, so no marker yet | 6 |
| BM-98 | Does team stock warn when it runs low (PRD main 473)? | Chosen, not yet built (phase 6): not in the MVP: team stock alerts only when it goes negative; bags warn through their minimums | Keep it until a team wants a minimum on team stock | Some: a team stock minimum in the settings, and its reminder | Phase 6 design 11 #25, 5.2, risk 13; not built, so no marker yet | 6 |
| BM-99 | Is the supply screen shown at Complete when its suggestions are untouched? | Chosen, not yet built (phase 6): yes, once; Confirm supplies and Nothing given both go on to Complete, and it never stops Complete | Keep it: "the user confirms or adjusts before signing" (PRD main 471), and inventory is recorded as a side effect of charting (main 467) | Little: one step in the summary's Complete | Phase 6 design 11 #21, 5.1, risk 11; not built, so no marker yet | 6 |
| BM-100 | How does the Quick encounter's Medication answer become an order? | Chosen, not yet built (phase 6): a line on the supply screen, "Which medication was given?", opens the Orders screen on the OTC or Rx chip, and the order goes through the allergy check as any single item; no mapping, since the section names no item | Keep it; a later version of the Quick encounter could ask which item | Little: the supply screen's line | Phase 6 design 11 #22, 5.1; not built, so no marker yet | 6 |
| BM-101 | Is a bag with an owner carried by its owner? | Chosen, not yet built (phase 6): yes, on any day no outing takes it: Bags today offers it ticked, and the app looks in it after the outing's bags | Keep it: an owner's bag holds "supplies a person carries themselves" (PRD main 474) | Little | Phase 6 design 11 #7, 6.4, 8.1; not built, so no marker yet | 6 |
| BM-102 | Are team kits managed on a Logistics phone in Assignment mode (PRD main 956)? | Chosen, not yet built (phase 6): not built: bags and team stock are managed in the portal | Keep it for the MVP | Some: phone screens for restocks and counts, online | Phase 6 design 11 #30, 1; not built, so no marker yet | 6 |
| BM-103 | Which allergy words each platform item carries | Chosen, not yet built (phase 6): none: the platform's items match by their names, and a team adds words on the item form; which drug classes a word stands for is a clinical choice the platform does not invent (D140) | Give the words for each platform medication item before the pilot's first order (tetracycline for Doxycycline 100 mg, for one) | Little: platform data, taken in place by an untouched copy and offered to an edited one | Phase 6 design 11 #17, 4.3, risk 7; not built, so no marker yet | 6 |
"""

CO = """| CO-16 | May a push notification with a fixed sentence and a count go through a provider with no BAA? | Chosen, not yet built (phase 6): push is built with fixed sentences and a count only; production sends nothing until counsel answers (phase 12 design 11.1 #17); Home and the portal show every alert either way | Answer before the first real patient: the sentences name no patient, but the provider learns that a device got one | Little: the sender is a setting | Phase 6 design 11 #33, 7, 9; not built, so no marker yet | 6 |
| CO-17 | What happens to an order the server finds unsafe after the fact, such as one given against an allergy the phone did not hold? (with Brooke and Mercy) | Chosen, not yet built (phase 6): stored and flagged, never refused, since the item was given; its author is told by a notice with no text, and it is listed for `team.view_audit` | Keep it, and say who acts on the list | Little | Phase 6 design 11 #20, 5.4, 7; not built, so no marker yet | 6 |
| CO-18 | Is TB or HIV status in a patient alert a sensitive detail? | Chosen, not yet built (phase 6): the alert's author marks it; a marked alert is read only with the sensitive projection (PL-23) or by its author, and its audit events never say it is marked | Keep the author's mark, and say which alerts must be marked | Little | Phase 6 design 11 #29, 5.5; not built, so no marker yet | 6 |
| CO-19 | Which items' orders are sensitive details, and who reads them? (with Brooke and Mercy) | Chosen, not yet built (phase 6): by the item's sensitivity. A `sensitive` item's orders are read as a sensitive note is (`patients.view_sensitive` with the problem list's keys), a `treatment` item's also with a credential that charts Medical, as a treatment record (CO-1). A mark may be raised, never lowered. The platform marks the Pregnancy test, the Sexual health kit, the three safer-use kits and the Naloxone kit sensitive, and not the Menstrual care kit, which PRD main 447 lists among the Non-Medical bundles. A held change of one is left out of the review queue for a reviewer who may not read it, as a hidden flag's is (D145) | Answer it with CO-1: whether a team's buprenorphine or methadone orders are treatment records under 42 CFR Part 2, and whether the Menstrual care kit should be marked | Much, once orders exist: what a reader saw can't be called back, and a lowered mark is refused | Phase 6 design 11 #13, 4.3, 5.1, 6.1, risk 15; not built, so no marker yet | 6 |
"""

TM = """| TM-37 | When does a run start and end, for its members' stock alerts? | Chosen, not yet built (phase 6): from its service date's UTC midnight until it is ended, or 36 hours after that midnight. Teams have no time zone, so in US zones a member of tomorrow's outing is held from the evening before | Keep it until teams carry a time zone; then use the team's own midnight | Little: one pure function and its vectors | Phase 6 design 11 #3, 5.2, 5.6; not built, so no marker yet | 6 |
| TM-38 | Do restocks ever come from outside team stock (PRD main 967)? | Chosen, not yet built (phase 6): allowed, with the source "outside": the bag gains the items and team stock loses none | Keep it: donations are handed over in the field | Little | Phase 6 design 11 #26, 5.2; not built, so no marker yet | 6 |
| TM-39 | When does a change whose answer keeps naming another hash show in Needs attention (plan risk 16)? | Chosen, not yet built (phase 6): after three pushes in a row; it stays unconfirmed and is never let go of, and its backoff is its own, so other changes go at the next tick | Keep it | Little: a constant | Phase 6 design 11 #35, 2.3; not built, so no marker yet | 6 |
"""

BF = """| BF-11 | The push provider's accounts: a Firebase project and an APNs key from the Apple Developer account, and who owns them (PL-32) | The project lead; Firebase, Apple | Plan section 7 (at phase 6's close); phase 6 design 7 and 11; phase 12 design 11.1 #17 |
"""

def after_row(s, rid, block):
    lines = s.split('\n')
    idx = [i for i, l in enumerate(lines) if l.startswith(f'| {rid} |')]
    assert len(idx) == 1, (rid, idx)
    i = idx[0]
    return '\n'.join(lines[:i+1] + block.rstrip('\n').split('\n') + lines[i+1:])

s = after_row(s, 'PL-26', PL)
s = after_row(s, 'BM-84', BM)
s = after_row(s, 'CO-15', CO)
s = after_row(s, 'TM-36', TM)
s = after_row(s, 'BF-10', BF)

def rep(old, new):
    global s
    assert s.count(old) == 1, old
    s = s.replace(old, new)

rep("""as its phase closes. Phase 5's were listed from its reviewed design ahead of its build, so that
each marker the build wrote could name its row; since the phase closed they say what it built, and
their Where cells name the code that holds them. Read "Decide early" first, then your own section,
and answer by row id: a row nobody answers keeps its default.
It holds 161 decisions: 26 for the project lead, 84 for Brooke and Mercy, 15 for counsel and 36
for the team;""",
"""as its phase closes. Phase 5's were listed from its reviewed design ahead of its build, so that
each marker the build wrote could name its row; since the phase closed they say what it built, and
their Where cells name the code that holds them. Phase 6's are listed the same way, from its
reviewed design (Nov 27), ahead of its build: each reads "Chosen, not yet built (phase 6)" until
the phase closes. Read "Decide early" first, then your own section, and answer by row id: a row
nobody answers keeps its default.
It holds 196 decisions: 35 for the project lead, 103 for Brooke and Mercy, 19 for counsel and 39
for the team;""")

rep("""EMS, to the patient record and then the forms, field by field, and end with phase 5's presets and
flags (BM-63 to BM-84).""",
"""EMS, to the patient record and then the forms, field by field, then phase 5's presets and flags
(BM-63 to BM-84), and end with phase 6's orders, stock and alerts (BM-85 to BM-103).""")

rep("""BM-1, BM-13, BM-25 and BM-79; CO-4, CO-6, CO-11, CO-12 and CO-13.""",
"""BM-1, BM-13, BM-25 and BM-79; CO-4, CO-6, CO-11, CO-12, CO-13, CO-16 and CO-19.""")

rep("""  its close (Nov 26) checked each against what was built and named the files its markers are in;
  CO-14 and CO-15 came from its reviews.""",
"""  its close (Nov 26) checked each against what was built and named the files its markers are in;
  CO-14 and CO-15 came from its reviews. Phase 6's rows come from its reviewed design, ahead of its
  build (PL-27 to PL-35, BM-85 to BM-103, CO-16 to CO-19, TM-37 to TM-39, and BF-11), so its close
  checks each against what was built and names the files its markers are in.""")

open(p, 'w', encoding='utf-8').write(s)
print("ok")
