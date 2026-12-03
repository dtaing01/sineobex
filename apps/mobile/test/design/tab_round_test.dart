// Tab's round of a page (verification of w2fix-r, V-R1): Tab from a page's last stop comes round to
// its first, on screen and ringed, through the ring's own policy.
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

    testWidgets('New patient: Tab from Create patient comes round to a stop on screen', (tester) async {
      await newPatient(tester, runs.first);
      await tabUntil(tester, 'Ask later');
      await tabUntil(tester, 'Create patient');
      await tab(tester);
      expectRinged(tester, 'Tab from Create patient');
    });

    testWidgets('a note: Shift+Tab from its first stop comes round to a stop on screen', (tester) async {
      final h = await signInToChart(tester, run: runs.first);
      final note = await chart(tester, h, startVisit(h), 'sexual_reproductive');
      await openNote(tester, note);
      await tab(tester);
      await tab(tester, back: true);
      expectRinged(tester, 'Shift+Tab from the first stop');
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
}
