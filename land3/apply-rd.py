#!/usr/bin/env python3
"""Applies the landing documents review's RD-1 to RD-15 to the three docs scripts. Each edit of a
script must match exactly once. Run once; the scripts' copies before it are in pre-rd/."""
import sys

S = sys.argv[1]
IFK = f'{S}/p6/docs-ifkeep.py'
F23 = f'{S}/p6/docs-i1b-fix23.py'
CE = f'{S}/p6/land3/docs-commit-early.py'


def edit(path, pairs):
    text = open(path, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:90]!r}')
        text = text.replace(old, new)
    open(path, 'w', encoding='utf-8').write(text)


# --- docs-ifkeep.py --------------------------------------------------------------------------------

edit(IFK, [
    # RD-1: the 200% skips.
    ('''    "built names; seven routes' cases and Sign in's Continue check only the focus at 200%. (2) The "
''',
     '''    "built names. At 200% text six routes' cases check only that the focus stayed on the control, and "
    "Edit details' Keep street name the focus and TalkBack's node, skipping the ring there (its row "
    "grows round its button); Sign in's Continue has no 200% run. (2) The "
'''),
    # RD-2: where the busy question goes; Needs attention's Wrap; the limits IF-keep-fix leaves.
    ('''    "before a refusal comes back; the tests' fakes answer at once, so none has shown it.\\n\\n")
''',
     '''    "before a refusal comes back; the tests' fakes answer at once, so none has shown it, and "
    "IF-keep-fix takes that too (its card C4). Needs attention's card actions, a `Wrap` of buttons in "
    "`needs_attention_screen.dart`, carry no keys: no way was found for one to go in above another, "
    "and I4-needs-attention keys them if it adds one that can. Left unkeyed, as limits: "
    "`group_field.dart`'s `FieldsInRow` wraps each field of a row group in an unkeyed `SizedBox`, safe "
    "only while no row group has a conditional field (none of the five shipped has one, and the "
    "portal doesn't author `showWhen`); `grid_field.dart` switches between a Column and a Row at a "
    "width and remakes its cells; and two for-loops judged low risk, `intake_screen.dart`'s things to "
    "fix (changed only at Save) and `problem_field.dart`'s matches (changed as the box above them is "
    "typed in, or once when the code list loads).\\n\\n")
'''),
    # RD-11: 13.1's wave 3 row.
    ('''     "the one row of `forms_test_helpers.dart`'s `pumpField`."),
])
''',
     '''     "the one row of `forms_test_helpers.dart`'s `pumpField`."),
    ("it lands in a push of its own too.",
     f"it landed with I1b's second and third fix rounds, in one push ({DATE}), sharing no file with "
     "them."),
])
'''),
    # RD-9: risk 15 names what the fix round takes; RD-10: the card count.
    ('''     "a line or a row goes in above it in a list, and every screen's test checks that its row is "
     "keyed."),
])
''',
     '''     "a line or a row goes in above it in a list, and every screen's test checks that its row is "
     "keyed, but for what its fix round, IF-keep-fix, takes: the Referrals sheet's Add referral form, "
     "left unkeyed and out of the check, and a control pushed out of sight at 200% text (phase 6's "
     "design 2.3, \\"As built (IF-keep)\\")."),
    ("Its card list is 95 cards (T 27, R 36, X 32, no S) in nine waves",
     "Its card list is 96 cards (T 27, R 37, X 32, no S; wave 2's ring rounds added IF-keep) in nine "
     "waves"),
])
'''),
    # RD-14: the accessibility page names the one unkeyed row and the check's exemption.
    ('''     f"correction sheet's buttons were keyed first. Since phase 6's IF-keep ({DATE}), every list row a\\n"
     "  line or a row can go in above is keyed by its role or its record, so the control keeps both\\n"
     "  focuses, and every screen's test fails a Tab stop in an unkeyed list row. Left for its fix\\n"
     "  round: at 200% text a control pushed past what its list lays out keeps the focus out of sight,\\n"
     "  with no ring and no TalkBack node, until the next Tab; the Referrals sheet's Add referral form\\n"
     "  still loses the focus, and the Details being typed, when a referral goes in above it; and after\\n"
     "  a person's own move of a problem's status, the focus goes to Back (the design's 2.3, \\"As built\\n"
     "  (IF-keep)\\").\\n"),
])
''',
     '''     f"correction sheet's buttons were keyed first. Since phase 6's IF-keep ({DATE}), every list row a\\n"
     "  line or a row can go in above is keyed by its role or its record but one, the Referrals sheet's\\n"
     "  Add referral form, so the control keeps both focuses, and every screen's test fails a Tab stop\\n"
     "  in an unkeyed list row, but in that form's file, which the check leaves out until its fix\\n"
     "  round. Left for that round: at 200% text a control pushed past what its list lays out keeps\\n"
     "  the focus out of sight, with no ring and no TalkBack node, until the next Tab; the form still\\n"
     "  loses the focus, and the Details being typed, when a referral goes in above it; and after a\\n"
     "  person's own move of a problem's status, the focus goes to Back (the design's 2.3, \\"As built\\n"
     "  (IF-keep)\\").\\n"),
])
# RD-15: the standing rule's last sentence, now that the check is built.
apply('docs/plan/standing-rules.md', [(
    "  `apps/mobile/lib/features/forms/date_field.dart` (`commitTyping`) and the keyed controls' tests;\\n"
    "  phase 6's IF-keep is to make `expectGuidelines` check them.\\n",
    "  `apps/mobile/lib/features/forms/date_field.dart` (`commitTyping`) and the keyed controls' tests;\\n"
    "  since phase 6's IF-keep, `expectGuidelines` checks them (`expectRowsKeyed` in\\n"
    "  `apps/mobile/test/helpers/app_harness.dart`), failing a Tab stop in an unkeyed list row and a\\n"
    "  builder list with no index callback (`findItemIndexCallback`, as Needs attention's has).\\n")])
'''),
    # RD-8: the handoff's records and reports paragraphs.
    ('''HANDOFF = 'docs/plan/phase-6-orders-inventory-alerts/README.md'
in_row(HANDOFF, 'IF-keep',
''',
     '''HANDOFF = 'docs/plan/phase-6-orders-inventory-alerts/README.md'
apply(HANDOFF, [
    ("  the probes that show a finding, and the reports and bites files of the units built before I2.\\n"
     "  They are on the phase's work branch, `claude/p6-wip-work`, from Dec 4 (`docs/plan/agent-units.md`,\\n"
     "  \\"Surviving a stop\\"), the earlier ones as far as the coordinator's scratch directory still held\\n"
     "  them. A worktree of that branch is the records folder, each brief's `{{WORK}}`. What later work\\n"
     "  needs from them goes into the design's As built paragraphs when their unit lands.\\n",
     "  the probes that show a finding, and the reports and bites files of the units built before I1b's\\n"
     "  second fix round. They are on the phase's work branch, `claude/p6-wip-work`, from Dec 4\\n"
     "  (`docs/plan/agent-units.md`, \\"Surviving a stop\\"), the earlier ones as far as the coordinator's\\n"
     "  scratch directory still held them. A worktree of that branch is the records folder, each\\n"
     "  brief's `{{WORK}}`. What later work needs from them goes into the design's As built paragraphs\\n"
     "  when their unit lands.\\n"),
    ("- **Reports and bites.** From I2 on, a builder's commits carry copies of its report and bites file,\\n"
     "  as `reports/<unit>.md` and `bites/<unit>.json` here, so they travel with its backup branch and\\n"
     "  land with the unit. Each landed unit's bites file is in `bites/`, indexed in its `README.md`. A\\n",
     "- **Reports and bites.** From I1b's second fix round on, a builder's commits carry copies of its\\n"
     "  report and bites file, as `reports/<unit>.md` and `bites/<unit>.json` here, so they travel with\\n"
     "  its backup branch and land with the unit; IF-keep's, built before, were added by the coordinator\\n"
     "  at its landing. Each landed unit's bites file is in `bites/`, indexed in its `README.md`. A\\n"),
])
in_row(HANDOFF, 'IF-keep',
'''),
    # RD-12: where IF-keep's bites ran before the landing.
    ('''    "and the check in every screen's guidelines (`expectRowsKeyed`) | 45 | At `035df99` (Dec 9), its "
    "code head before the landing: all 45 bit, in 47 test runs, by the unit's own runner, whose "
    f"verdict rules are `tools/bites.mjs`'s. At `{E['RUN']}` ({DATE}), the landing's code head: "
    "all 45 bit |"))
''',
     '''    "and the check in every screen's guidelines (`expectRowsKeyed`) | 45 | Before the landing (Dec 9), "
    "all 45 bit, in 47 test runs, by the unit's own runner, whose verdict rules are "
    "`tools/bites.mjs`'s: 42 at `e627b1d` and the three `k-read-*` at `dae2182`, whose code its head, "
    f"`035df99`, keeps (it adds only a test). At `{E['RUN']}` ({DATE}), the landing's code head: all "
    "45 bit |"))
'''),
])

# --- docs-i1b-fix23.py -----------------------------------------------------------------------------

edit(F23, [
    # RD-3: F1 told only the kinds with a not-applied notice.
    ('''    "change the chart already held told its sender it wasn't applied, for every kind and on both "
    "sides, and an order's notice would invite a second order of the same thing. The third round "
''',
     '''    "change the chart already held told its sender it wasn't applied, on both sides, for every kind "
    "with a not-applied notice (an order, an alert's end, a flag change and a Complete, probed; a "
    "correction, by the code; a visit's field has none), and an order's notice would invite a second "
    "order of the same thing. The third round "
'''),
    # RD-4: the two sides answer alike; their decisions differ where the limits say.
    ('''    "otherwise than before (`recorded`, with no item, no event and nothing in the queue), and the two "
    "sides agree on every case. No route it tried brings a change the chart holds as sent into the "
''',
     '''    "otherwise than before (`recorded`, with no item, no event and nothing in the queue), and the two "
    "sides answer every hand-over alike (their decisions differ only where the limits below say). No "
    "route it tried brings a change the chart holds as sent into the "
'''),
    # RD-5: the rest of L2, and L3.
    ('''    "person or team holds a receipt under the ID, which no phone reaches, they answer otherwise than "
    "the route, as before the round. The verification's one finding is the phone's (V3-1): after a "
''',
     '''    "person or team holds a receipt under the ID, or this phone's own accepted receipt is for another "
    "record (a void's or an alert's end's), which no phone reaches, they answer otherwise than the "
    "route, as before the round. The races were run on the API alone, since the test server answers "
    "one request at a time, and the verification didn't run the phone's test against the real API "
    "(`live_api_test.dart`, through `tools/live-sync.sh`), which the landing's CI runs; its one held "
    "change is a permission hold at a push, not a hand-over. The verification's one finding is the "
    "phone's (V3-1): after a "
'''),
    # RD-6: I2 starts from this landing's head.
    ('''line_of(HANDOFF, "  reader new to the kit, is on the work branch''',
     '''in_row(HANDOFF, 'I2', "Brief drafted; not started. Starts once I1b has landed with CI green",
       "Brief drafted; not started. Starts from this landing's head: I1b's second and third fix "
       "rounds, with IF-keep")
line_of(HANDOFF, "  reader new to the kit, is on the work branch'''),
    # RD-7: the bites index's intro says which files came with their builders.
    ('''BITES_INDEX = 'docs/plan/phase-6-orders-inventory-alerts/bites/README.md'
line_of(BITES_INDEX''',
     '''BITES_INDEX = 'docs/plan/phase-6-orders-inventory-alerts/bites/README.md'
apply(BITES_INDEX, [(
    "From I2 on, a builder's commits carry its own file here, `<unit>.json`, and a fix round's carry\\n"
    "`<unit>-fix.json` (`docs/plan/templates/unit-brief.md`, \\"Commits and backups\\"), so the file lands\\n"
    "with its unit and a stop never loses it. The files below were committed by the coordinator, each\\n"
    "at its unit's landing.\\n",
    "From I1b's second fix round on, a builder's commits carry its own file here, named for its unit or\\n"
    "round (`<unit>.json`, `i1b-fix2.json`) (`docs/plan/templates/unit-brief.md`, \\"Commits and\\n"
    "backups\\"), so the file lands with its unit and a stop never loses it. `i1b-fix2.json` and\\n"
    "`i1b-fix3.json` came that way; the coordinator committed the others, each at its unit's landing.\\n")])
line_of(BITES_INDEX'''),
])

# --- docs-commit-early.py --------------------------------------------------------------------------

edit(CE, [("stopped after 150 and 233 steps", "stopped after 152 and 233 steps")])  # RD-13

print('apply-rd: every edit matched once')
