// IF-keep, step 2: a control's own state handed to another control. The chart's open problems are
// rows of one kind, in title order, each an InkWell with its own focus node. A sync brings a
// teammate's problem whose title sorts above the one the keyboard is on: where is the focus, is it
// the same focus node, and which problem does it open? Not committed: copied into test/design to run.
import 'package:flutter/foundation.dart' show debugPrint;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/entities.dart' show entityProblem;

import '../features/patients/patient_kit.dart';
import 'tab_kit.dart';

void main() {
  const blair = 'b0000000-0000-4000-8000-00000000000b';
  for (final run in [runs.first, runs[3], runs[4]]) {
    final name = runName(run);
    testWidgets('probe: the chart, a problem goes in above the focused one ($name)', (tester) async {
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      final handle = tester.ensureSemantics();
      seedP1(h.server);
      h.server.seed(entityProblem, {'patientId': p1Id, 'title': 'Demo: cough', 'status': 'ongoing'}, by: blair);
      await syncAndRefresh(tester, h);
      await go(tester, '/patients/$p1Id');
      final cough = find.bySemanticsLabel(RegExp('^Demo: cough'));
      await tabInto(tester, cough);
      final node = FocusManager.instance.primaryFocus;
      final before = focused();
      final id = tester.getSemantics(cough).id;
      // A problem added elsewhere on the phone (a note's diagnosis, another screen): the chart hears the
      // store change, as it hears a sync's.
      h.patients.problems.add(p1Id, title: 'Demo: abscess', status: 'ongoing');
      h.patients.changed();
      await settle(tester);
      debugPrint('PROBE   abscess text: ${find.text('Demo: abscess', skipOffstage: false).evaluate().length}');
      final after = FocusManager.instance.primaryFocus;
      final abscess = find.bySemanticsLabel(RegExp('^Demo: abscess'));
      debugPrint(
        'PROBE chart problems ($name): focus before: $before; after: ${focused()}; same focus node: '
        '${identical(node, after)}; focus on cough: ${focusWithin(find.ancestor(of: find.text('Demo: cough'), matching: find.byType(InkWell)))}; '
        'focus on abscess: ${focusWithin(find.ancestor(of: find.text('Demo: abscess'), matching: find.byType(InkWell)))}; '
        'TalkBack: cough was node $id, now ${cough.evaluate().isEmpty ? '-' : tester.getSemantics(cough).id}; '
        'abscess node ${abscess.evaluate().isEmpty ? '-' : tester.getSemantics(abscess).id}; '
        'the focused node\'s TalkBack label: ${after?.context == null ? '-' : _label(tester, after!.context!)}',
      );
      handle.dispose();
    });
  }
}

String _label(WidgetTester tester, BuildContext context) {
  String? label;
  (context as Element).visitAncestorElements((e) {
    final w = e.widget;
    if (w is Semantics && (w.properties.label?.isNotEmpty ?? false)) {
      label = w.properties.label;
      return false;
    }
    return true;
  });
  return label ?? '?';
}
