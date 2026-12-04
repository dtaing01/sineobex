// Verify R (w2fix-r), R2: the Focus wrappers round "What do they go by?" and the legal names, now
// neither a stop nor focusable, still hear their fields lose focus when it leaves by Tab, by
// Shift+Tab or by a pointer. Not committed.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show LogicalKeyboardKey;
import 'package:flutter_test/flutter_test.dart';

import '../features/patients/patient_kit.dart';
import 'verify_r_order_test.dart' show describe;

void main() {
  Future<AppHarness> intake(WidgetTester tester) async {
    final h = await signIn(tester);
    seedP1(h.server);
    await syncAndRefresh(tester, h);
    h.server.offline = true;
    await openPatientsTab(tester);
    await tapOn(tester, find.widgetWithText(FilledButton, 'New patient'));
    await tapOn(tester, find.text('Agrees'));
    return h;
  }

  Future<void> tab(WidgetTester tester, {bool back = false}) async {
    if (back) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    if (back) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
    await settle(tester);
  }

  String now() => describe(FocusManager.instance.primaryFocus);

  testWidgets('R2 control: Smitty typed, focus stays in the field, no check yet', (tester) async {
    await intake(tester);
    await type(tester, 'preferredName', 'Smitty');
    await tester.pump(const Duration(seconds: 2));
    await settle(tester);
    debugPrint('R2 control focus: ${now()}');
    expect(find.text('1 possible match'), findsNothing);
  });

  for (final how in ['Tab', 'Shift+Tab', 'pointer']) {
    testWidgets('R2 check on blur by $how', (tester) async {
      await intake(tester);
      await type(tester, 'preferredName', 'Smitty');
      debugPrint('R2 check $how before: ${now()}');
      switch (how) {
        case 'Tab':
          await tab(tester);
        case 'Shift+Tab':
          await tab(tester, back: true);
        default:
          await tapOn(tester, find.byKey(const ValueKey('phi.legalGiven')));
      }
      debugPrint('R2 check $how after: ${now()}');
      await tester.pump(const Duration(seconds: 1));
      await settle(tester);
      expect(find.text('1 possible match'), findsOneWidget);
    });

    testWidgets('R2 given fills preferred by $how', (tester) async {
      await intake(tester);
      if (how == 'Shift+Tab') {
        await type(tester, 'legalFamily', 'Quill');
        await type(tester, 'legalGiven', 'Delmar');
      } else {
        await type(tester, 'legalGiven', 'Delmar');
        await type(tester, 'legalFamily', 'Quill');
      }
      debugPrint('R2 fill $how before: ${now()}');
      final preferred = (await fieldNamed(tester, 'preferredName')).controller!;
      expect(preferred.text, isEmpty);
      switch (how) {
        case 'Tab':
          await tab(tester);
        case 'Shift+Tab':
          await tab(tester, back: true);
          // Shift+Tab from the given name may land on the family name first: both are inside.
          if (describe(FocusManager.instance.primaryFocus).contains('Family')) await tab(tester, back: true);
        default:
          await tapOn(tester, find.byKey(const ValueKey('phi.birth')));
      }
      debugPrint('R2 fill $how after: ${now()}');
      expect(preferred.text, 'Delmar');
    });
  }
}
