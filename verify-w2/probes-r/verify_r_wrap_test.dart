// Verify R (w2fix-r): where Tab goes from the bottom bar on the Patients tab, once the results are
// scrolled to their end. Run at 477e289 and at the head. Not committed.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import '../features/encounters/encounter_kit.dart';
import 'verify_r_order_test.dart' show describe, findPeopleHere;

String where(WidgetTester tester) {
  final node = FocusManager.instance.primaryFocus;
  final list = tester.state<ScrollableState>(find.byType(Scrollable).first).position.pixels;
  final r = node?.rect;
  return 'scroll ${list.toStringAsFixed(1)} rect ${r == null ? '-' : '${r.left.toStringAsFixed(0)},${r.top.toStringAsFixed(1)}-${r.right.toStringAsFixed(0)},${r.bottom.toStringAsFixed(1)}'}';
}

void main() {
  for (final run in runs) {
    final name = runName(run);
    testWidgets('wrap patients ($name)', (tester) async {
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      await findPeopleHere(tester, h);
      var i = 0;
      for (; i < 120; i++) {
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.pumpAndSettle();
        if (describe(FocusManager.instance.primaryFocus).contains('/ Start')) break;
      }
      debugPrint('WRAP $name reached Start after ${i + 1} Tabs: ${where(tester)}');
      var search = false;
      for (var j = 0; j < 40; j++) {
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.pumpAndSettle();
        final d = describe(FocusManager.instance.primaryFocus);
        debugPrint('WRAP $name +$j: $d ${where(tester)}');
        if (d.contains('field: Search by name')) {
          search = true;
          break;
        }
        if (d.contains('/ Start')) break;
      }
      debugPrint('WRAP $name search box reached by Tab from Start: $search');
    });
  }
}
