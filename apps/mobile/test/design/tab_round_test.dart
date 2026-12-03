// Tab's round of a page (verification of w2fix-r, V-R1; its question 2): Tab from a page's last stop
// comes round to its first (Shift+Tab from its first to its last), on screen and ringed, through the
// ring's own policy; a sheet or a dialog keeps the focus wherever its navigator is.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../features/encounters/encounter_kit.dart';
import 'tab_kit.dart';

void main() {
  group('the wrap at a page’s ends (V-R1)', () {
    testWidgets('the Patients tab: Tab from Start, the bar’s last stop, comes round to the page’s first, on screen', (
      tester,
    ) async {
      final h = await signIn(tester);
      await findPeople(tester, h);
      await tabUntil(tester, '/ Start');
      await tab(tester);
      expect(focusWithin(find.byType(NavigationBar)), isFalse, reason: focused());
      expectRinged(tester, 'Tab from Start');
    });

    testWidgets('New patient: Tab from Create patient comes round to its first stop, on screen', (tester) async {
      await newPatient(tester, runs.first);
      await tab(tester);
      final first = FocusManager.instance.primaryFocus;
      await tabUntil(tester, 'Create patient');
      await tab(tester);
      expect(FocusManager.instance.primaryFocus, first, reason: focused());
      expectRinged(tester, 'Tab from Create patient');
    });

    testWidgets('a note: Shift+Tab from its first stop comes round to its last, on screen', (tester) async {
      final h = await signInToChart(tester, run: runs.first);
      final note = await chart(tester, h, startVisit(h), 'sexual_reproductive');
      await openNote(tester, note);
      await tab(tester);
      final first = FocusManager.instance.primaryFocus;
      await tab(tester, back: true);
      expectRinged(tester, 'Shift+Tab from the first stop');
      // The stop Tab goes on from to the first is the last.
      await tab(tester);
      expect(FocusManager.instance.primaryFocus, first, reason: focused());
    });

    testWidgets('the Change flags sheet at 200% text: Tab from Reason comes round to its first stop, on screen', (
      tester,
    ) async {
      await flagsSheet(tester, runs[3]);
      await tab(tester);
      final first = focused();
      await tabUntil(tester, 'Reason', max: 20);
      await tab(tester);
      expect(focused(), first);
      expect(focusWithin(find.byType(BottomSheet)), isTrue);
      expectRinged(tester, 'Tab from Reason');
    });

    testWidgets('the Patients tab: Tab from New patient, the page’s last control, goes on to the bottom bar', (
      tester,
    ) async {
      final h = await signIn(tester);
      await findPeople(tester, h);
      await tabUntil(tester, 'New patient"');
      await tab(tester);
      expect(focused(), contains('/ Home'));
      expectRinged(tester, 'Tab from New patient');
      await tab(tester, back: true);
      expect(focused(), contains('New patient"'));
    });
  });

  group('a sheet keeps the focus (question 2)', () {
    testWidgets('the Born sheet on the shell’s navigator: Tab and Shift+Tab come round inside it, never to the bar', (
      tester,
    ) async {
      final h = await signIn(tester);
      seedP1(h.server);
      await syncAndRefresh(tester, h);
      h.server.offline = true;
      await openPatientsTab(tester);
      await tapOn(tester, find.widgetWithText(ActionChip, 'Born'));
      // A year read back, so the sheet holds more than its field.
      await tester.enterText(find.byKey(const ValueKey('phi.born')), '03/07/1946');
      await tester.pump(const Duration(milliseconds: 900));
      await settle(tester);
      final sheet = find.byType(BottomSheet);
      final stops = <String>[];
      for (var i = 0; i < 8; i++) {
        await tab(tester);
        expect(focusWithin(sheet), isTrue, reason: 'Tab ${i + 1} left the sheet for ${focused()}');
        if (stops.isNotEmpty && focused() == stops.first) break;
        stops.add(focused());
      }
      expect(stops.length, greaterThan(1), reason: 'the sheet has more than one stop: $stops');
      expect(focused(), stops.first, reason: 'Tab from the sheet’s last stop comes round to its first');
      await tab(tester, back: true);
      expect(focused(), stops.last, reason: 'Shift+Tab from its first stop comes round to its last');
      for (var i = 0; i < stops.length; i++) {
        await tab(tester, back: true);
        expect(focusWithin(sheet), isTrue, reason: 'Shift+Tab left the sheet for ${focused()}');
      }
    });
  });
}
