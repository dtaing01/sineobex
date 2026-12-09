#!/usr/bin/env python3
"""I1b's bites file as it lands: the entries whose text I1b's fix round moved, re-pointed at the
same rule where it now lives, or retired where the fix round took the rule out on purpose. Reads
the build's file and writes the landing's; every other entry is copied as it is.

  python3 -I fix-bites.py <build's bites.json> <out.json>"""
import json, sys

src, out = sys.argv[1], sys.argv[2]
bites = json.load(open(src, encoding='utf-8'))

LANDING = "I1b's landing (e6b6005)"
changes = {
    'rv-notice-patient-team': {
        'old': "select id from sineobex.patients where id = ${named} and team_id = ${teamId}`;\n"
               "  return patient?.id ?? null;",
        'new': "select id from sineobex.patients where id = ${named}`;\n"
               "  return patient?.id ?? null;",
        'note': f"Re-pointed at {LANDING}: the fix round's F2 (df9f114) moved the notice's patient read "
                "into patientOnChart, which keeps the team filter. Was: the read inside "
                "orderOrAlertNotApplied.",
    },
    'fake-order-not-applied-patient': {
        'old': "    _notApplied(changeId, userId, kind, entity! as String, recordId, "
               "_patientOnChart(named, teamId));",
        'new': "    _notApplied(changeId, userId, kind, entity! as String, recordId, null);",
        'note': f"Re-pointed at {LANDING}: the fix round's F2 and F3 (df9f114) moved the notice into "
                "_notApplied, shared with the flag change's, so the order's and the alert's patient is "
                "now taken out where _orderOrAlertNotApplied passes it. Was: the _notify call.",
    },
}
retire = {
    'rv-notice-alert-none': f"Retired at {LANDING}: the rule it held, that a rejected held alert whose "
                            "patient the chart does not hold tells nobody, was review A's finding A-1, "
                            "and the fix round's F2 (df9f114) took it out. f2-api-alert-no-patient "
                            "(bites/i1b-fix.json) holds the rule that replaced it: the sender is told, "
                            "naming no patient.",
}

seen = set()
for b in bites:
    i = b['id']
    if i in changes:
        b.update(changes[i])
        seen.add(i)
    if i in retire:
        b['retired'] = retire[i]
        seen.add(i)
missing = (set(changes) | set(retire)) - seen
if missing:
    sys.exit(f'no entry named {sorted(missing)}')
json.dump(bites, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
open(out, 'a', encoding='utf-8').write('\n')
print(f'{len(bites)} entries, {len(changes)} re-pointed, {len(retire)} retired')
