// Verify R: the scope chain from the Patients page's last control and from New patient's, and whether
// each scope's context sits under the ring. Not committed.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/widgets/focus_ring.dart' show FocusRing;

import '../features/encounters/encounter_kit.dart';
import 'verify_r_order_test.dart' show describe, findPeopleHere;

void chain(String at) {
  final node = FocusManager.instance.primaryFocus!;
  debugPrint('SCOPES at $at: ${describe(node)}');
  for (FocusScopeNode? sc = node.nearestScope; sc != null; sc = sc.enclosingScope) {
    final ctx = sc.context;
    final underRing = ctx != null && ctx.findAncestorWidgetOfExactType<FocusRing>() != null;
    debugPrint('SCOPES   ${sc.debugLabel} edge ${sc.traversalEdgeBehavior} under ring $underRing');
  }
}

Future<void> tabTo(WidgetTester tester, String words) async {
  for (var i = 0; i < 150; i++) {
    if (describe(FocusManager.instance.primaryFocus).contains(words)) return;
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pumpAndSettle();
  }
  fail('never reached $words');
}

void main() {
  testWidgets('scopes', (tester) async {
    final h = await signIn(tester, theme: runs.first.theme, scale: runs.first.scale, narrow: runs.first.narrow);
    await findPeopleHere(tester, h);
    await tabTo(tester, 'New patient"');
    chain('Patients page, New patient');
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pumpAndSettle();
    chain('after Tab');
    await tabTo(tester, '/ Start');
    chain('bar, Start');
  });
}
