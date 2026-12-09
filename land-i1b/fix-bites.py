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
    'fake-alert-read-hidden': {
        'old': "        return _alertShown(userId, perms, r) ? _rowSnapshot(r, 'ended') : null;",
        'new': "        return _rowSnapshot(r, 'ended');",
        'note': f"Re-pointed at {LANDING}: the fix round's G3 (0019815) reads an alert through _rowSnapshot, "
                "in one line with its read rule. Was: the rule's own line before the snapshot.",
    },
    'fake-alert-read-version': {
        'old': "    'version': 1 + (r.fields[field]?.version ?? 0),\n    'createdAt'",
        'new': "    'version': 1,\n    'createdAt'",
        'note': f"Re-pointed at {LANDING}: the fix round's G3 (0019815) moved an alert's version into "
                "_rowSnapshot, which an order's read shares (g3-fake-row-version takes the line out; this "
                "one holds the alert's case to version 1).",
    },
    'fake-alert-read-created': {
        'old': "    'version': 1 + (r.fields[field]?.version ?? 0),\n"
               "    'createdAt': _isoMs(r.storedAt ?? r.createdAt),",
        'new': "    'version': 1 + (r.fields[field]?.version ?? 0),\n"
               "    'createdAt': _isoMs(r.createdAt),",
        'note': f"Re-pointed at {LANDING}: the fix round's G3 (0019815) moved an alert's createdAt into "
                "_rowSnapshot, which an order's read shares.",
    },
}
# Tests the fix round's G5 (591c0c6) renamed to their API twins' names: the same cases.
renamed = {
    'fake-alert-team': (0, "phase 6: patient alerts (design 6.2) the records read fetches none of another "
                           "team’s records"),
    'fake-exists-team': (0, "finds nothing of another team’s by its ID: their patient, their alert, or an "
                            "alert under their alert’s ID"),
    'fake-set-team': (0, "finds nothing of another team’s by its ID: their patient, their alert, or an "
                         "alert under their alert’s ID"),
}
retire = {
    'fake-alert-no-patient': f"Retired at {LANDING}: the rule it held, the test server's early return "
                             "that told nobody of a rejected held alert whose patient the chart does not "
                             "hold, was review A's finding A-1, and the fix round's F2 (df9f114) took it "
                             "out. f2-fake-alert-no-patient (bites/i1b-fix.json) holds the rule that "
                             "replaced it.",
    'rv-notice-alert-none': f"Retired at {LANDING}: the rule it held, that a rejected held alert whose "
                            "patient the chart does not hold tells nobody, was review A's finding A-1, "
                            "and the fix round's F2 (df9f114) took it out. f2-api-alert-no-patient "
                            "(bites/i1b-fix.json) holds the rule that replaced it: the sender is told, "
                            "naming no patient.",
}

seen = set()
for b in bites:
    i = b['id']
    if i in renamed:
        k, name = renamed[i]
        b['tests'][k]['name'] = name
        b['note'] = (f"Test re-pointed at {LANDING}: the fix round's G5 (591c0c6) named the parity "
                     "case as its API twin.")
        seen.add(i)
    if i in changes:
        b.update(changes[i])
        seen.add(i)
    if i in retire:
        b['retired'] = retire[i]
        seen.add(i)
missing = (set(changes) | set(retire) | set(renamed)) - seen
if missing:
    sys.exit(f'no entry named {sorted(missing)}')
json.dump(bites, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
open(out, 'a', encoding='utf-8').write('\n')
print(f'{len(bites)} entries, {len(changes)} re-pointed, {len(renamed)} with a renamed test, '
      f'{len(retire)} retired')
