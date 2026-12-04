// Verify R (w2fix-r): Tab and Shift+Tab inside a scrolling bottom sheet (Change flags) and its
// chooser dialog, in Day, at 200% text and 320 px wide: is every stop shown inside the sheet's list
// and the screen, and does the focus stay in the sheet? Not committed.
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/features/patients/flag_sheet.dart';

import '../features/patients/patient_kit.dart';
import 'verify_r_onscreen_test.dart' show shown, r;
import 'verify_r_order_test.dart' show describe;

void main() {
  Map<String, Object?> flag(String name, String tier, String color, int rank) => {
    'name': name,
    'tier': tier,
    'criteria': '',
    'color': color,
    'rank': rank,
    'sensitive': false,
  };

  bool inside(Type t) {
    var found = false;
    FocusManager.instance.primaryFocus?.context?.visitAncestorElements((e) => !(found = e.widget.runtimeType == t));
    return found;
  }

  Future<void> round(WidgetTester tester, String where, Type container, {bool back = false}) async {
    FocusNode? first;
    for (var i = 0; i < 40; i++) {
      if (back) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      if (back) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      final node = FocusManager.instance.primaryFocus;
      final d = describe(node);
      final (share, rect) = shown(tester);
      final mine = inside(container);
      debugPrint(
        'SHEET $where${back ? ' back' : ''} $i: ${(share * 100).toStringAsFixed(0)}% at ${r(rect)}'
        '${mine ? '' : ' OUTSIDE $container'}: ${d.substring(0, math.min(d.length, 70))}',
      );
      if (node == first) break;
      first ??= node;
    }
  }

  for (final run in [runs[0], runs[3], runs[4]]) {
    testWidgets('sheet: Change flags (${runName(run)})', (tester) async {
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      seedP1(h.server);
      final team = h.patients.teamId;
      h.server.addPreset(team, 'flag', flag('Demo: High', 'primary', 'red', 10));
      h.server.addPreset(team, 'flag', flag('Demo: Medium', 'primary', 'yellow', 20));
      for (var i = 0; i < 8; i++) {
        h.server.addPreset(team, 'flag', flag('Demo: Condition $i', 'secondary', 'blue', 10 + i));
      }
      await syncAndRefresh(tester, h);
      await go(tester, '/patients/$p1Id');
      h.server.offline = true;
      await tapOn(tester, find.widgetWithText(OutlinedButton, changeFlagsAction));
      expect(find.descendant(of: find.byType(BottomSheet), matching: find.text(changeFlagsTitle)), findsOneWidget);
      await round(tester, 'flags/${runName(run)}', BottomSheet);
      await round(tester, 'flags/${runName(run)}', BottomSheet, back: true);
      // Its conditions chooser, a dialog over the sheet.
      final choose = find.descendant(of: find.byType(BottomSheet), matching: find.text('Choose conditions'));
      await tester.ensureVisible(choose);
      await tester.pumpAndSettle();
      await tester.tap(choose);
      await settle(tester);
      expect(find.byType(Dialog), findsOneWidget);
      await round(tester, 'conditions/${runName(run)}', Dialog);
      await round(tester, 'conditions/${runName(run)}', Dialog, back: true);
    });
  }
}
