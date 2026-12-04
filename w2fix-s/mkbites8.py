#!/usr/bin/env python3
"""S8's bites, appended to bites.json: the fault card's made line and Open the chart, and the sign-out
dialog's words with and without a fault."""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
F = 'test/features/encounters/needs_attention_fault_test.dart'
card = 'apps/mobile/lib/features/sync/needs_attention_screen.dart'
dialog = 'apps/mobile/lib/features/sync/sign_out_dialog.dart'
snap = 'apps/mobile/lib/sync/sync_controller.dart'
other = 'a sync fault says what happened and whom to tell, and Home counts it (day)'
refused = 'a sync fault the server refuses for its hash says so, and whom to tell (day)'
none = 'a sync fault with no patient says when it was made, with no button'
alone = 'signing out with a sync fault says it won’t sync until it’s fixed on the server (day)'
mixed = 'signing out with a sync fault, a refusal and other work counts each as it is'
kept = 'signing out with a refusal and no sync fault keeps the words as they were'
def t(name): return {'runner': 'flutter', 'file': F, 'name': name}
new = [
    {'id': 's8-made', 'file': card,
     'old': "          // What the person can tell a Program Admin, in the app's date and time.\n"
            "          Text(\n"
            "            'This change was made on ${shortDate(made, today)} at ${timeOfDay(context, made)}.',\n"
            "            style: text.bodyLarge,\n"
            "          ),\n"
            "          const SizedBox(height: FieldSpace.s1),\n",
     'new': '',
     'tests': [t(other), t(refused), t(none)]},
    {'id': 's8-chart', 'file': card,
     'old': "                onOpenChart: e.patientId != null && services != null\n"
            "                    ? () => unawaited(context.push('/patients/${e.patientId}'))\n"
            "                    : null,\n",
     'new': "                onOpenChart: null,\n",
     'tests': [t(other), t(refused)]},
    # The check that the card shows nothing of P1 catches a name put on it.
    {'id': 's8-nothing-of-p1', 'file': card,
     'old': "          Text(syncFaultKeptLine, style: text.bodyMedium),\n",
     'new': "          Text(syncFaultKeptLine, style: text.bodyMedium),\n          const Text('Del'),\n",
     'tests': [t(other), t(refused)]},
    {'id': 's8-chart-patient', 'file': card,
     'old': "onOpenChart: e.patientId != null && services != null",
     'new': "onOpenChart: services != null",
     'tests': [t(none)]},
    {'id': 's8-chart-route', 'file': card,
     'old': "? () => unawaited(context.push('/patients/${e.patientId}'))\n                    : null,\n              )",
     'new': "? () => unawaited(context.push('/patients/${e.recordId}'))\n                    : null,\n              )",
     'tests': [t(other)]},
    {'id': 's8-body', 'file': dialog,
     'old': "              faults == 0\n                  ? 'Signing out",
     'new': "              faults >= 0\n                  ? 'Signing out",
     'tests': [t(alone), t(mixed)]},
    {'id': 's8-body-kept', 'file': dialog,
     'old': "              faults == 0\n                  ? 'Signing out",
     'new': "              faults < 0\n                  ? 'Signing out",
     'tests': [t(kept)]},
    {'id': 's8-fault-line', 'file': dialog,
     'old': "            if (faults > 0) ...[",
     'new': "            if (faults < 0) ...[",
     'tests': [t(alone), t(mixed)]},
    {'id': 's8-rest', 'file': dialog,
     'old': "${rest > 0 ? ' The rest finish syncing the next time you sign in here.' : ''}",
     'new': "",
     'tests': [t(mixed)]},
    {'id': 's8-apart', 'file': dialog,
     'old': "final attention = snapshot.attention.length - faults;",
     'new': "final attention = snapshot.attention.length;",
     'tests': [t(alone), t(mixed)]},
    {'id': 's8-faults', 'file': snap,
     'old': "int get faults => attention.where((e) => e.state == ChangeState.pending).length;",
     'new': "int get faults => attention.length;",
     'tests': [t(kept), t(mixed)]},
]
path = os.path.join(HERE, 'bites.json')
bites = [b for b in json.load(open(path)) if not b['id'].startswith('s8-')]
bites += new
json.dump(bites, open(path, 'w'), indent=1, ensure_ascii=False)
print(len(bites))
