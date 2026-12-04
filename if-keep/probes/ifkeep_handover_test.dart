// IF-keep, step 2: a control's own state handed to another control. Choose a PIN's two fields each
// make their own focus node; the refusal and its gap (two rows) go in above them, so the row that held
// "Type it again" is given "New PIN". Enter pressed in "Type it again" with PINs that differ: where
// is the focus, and is it the same focus node? Not committed: copied into test/design to run.
import 'package:flutter/foundation.dart' show debugPrint;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import '../auth/fakes.dart';
import '../features/encounters/encounter_kit.dart';
import '../sync/fake_server.dart';
import 'tab_kit.dart';

void main() {
  for (final run in [runs.first, runs[3], runs[4]]) {
    final name = runName(run);
    testWidgets('probe: Choose a PIN, Enter in Type it again, the PINs differ ($name)', (tester) async {
      final handle = tester.ensureSemantics();
      usePhoneSize(tester);
      final h = AppHarness(theme: run.theme, permissions: FakeSyncServer.healthcareStaff.toList())..wall = fixtureNow;
      await tester.pumpWidget(h.build());
      await tester.pumpAndSettle();
      await enter(tester, 'Email', 'clinician@example.com');
      await enter(tester, 'Password', validPassword);
      await tapText(tester, 'Continue');
      await enter(tester, '6-digit code', validCode);
      await tapText(tester, 'Sign in');
      if (run.narrow) tester.view.physicalSize = const Size(960, 1920);
      if (run.scale != 1) {
        tester.platformDispatcher.textScaleFactorTestValue = run.scale;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      }
      await tester.pumpAndSettle();
      await enter(tester, 'New PIN', '482913');
      await enter(tester, 'Type it again', '482914');
      await tester.showKeyboard(find.widgetWithText(TextField, 'Type it again'));
      await tester.pumpAndSettle();
      final node = FocusManager.instance.primaryFocus;
      final before = focused();
      final again = tester.widget<TextField>(find.widgetWithText(TextField, 'Type it again'));
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();
      final after = FocusManager.instance.primaryFocus;
      final newPin = tester.widget<TextField>(find.widgetWithText(TextField, 'New PIN'));
      debugPrint(
        'PROBE PIN fields ($name): focus before: $before; after: ${focused()}; same focus node: '
        '${identical(node, after)}; the node is now New PIN’s: ${identical(after, newPin.focusNode ?? _effective(tester, 'New PIN'))}; '
        'shown: ${find.text('The two PINs don’t match.').evaluate().length}; '
        'the field Type it again had: ${again.controller?.text.length} digits',
      );
      handle.dispose();
    });
  }
}

FocusNode? _effective(WidgetTester tester, String label) {
  final editable = find.descendant(of: find.widgetWithText(TextField, label), matching: find.byType(EditableText));
  return tester.widget<EditableText>(editable).focusNode;
}
