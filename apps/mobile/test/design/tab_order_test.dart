// Tab's order (verification of w2fix-r, V-R2 and its question 5): Tab and Shift+Tab meet every stop
// of a page once a round, in an order that holds still however far the page is scrolled and whatever
// its lists have built: each scroll view's controls one unit in the page's reading order, the
// Patients tab's search box before its results, a page's last button after every control above it.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import '../features/encounters/encounter_kit.dart';
import 'tab_kit.dart';

/// Tab's round from the focused stop, as a screen tall enough for the whole page meets it: nothing
/// scrolled and no list with a child unbuilt, so nothing laid out past a list's edge. Each stop
/// once, then the stop it began on. The page is back at the phone's own size after.
Future<List<String>> roundOnTallScreen(WidgetTester tester) async {
  final phone = tester.view.physicalSize;
  tester.view.physicalSize = Size(phone.width, 30000 * tester.view.devicePixelRatio);
  await tester.pumpAndSettle();
  final start = FocusManager.instance.primaryFocus;
  final nodes = <FocusNode?>[];
  final stops = <String>[];
  while (nodes.length < 150 && (nodes.isEmpty || nodes.last != start)) {
    await tab(tester);
    nodes.add(FocusManager.instance.primaryFocus);
    stops.add(focused());
  }
  expect(nodes.last, start, reason: 'Tab’s round on the whole page comes back where it began: $stops');
  expect(nodes.toSet(), hasLength(nodes.length), reason: 'and meets no stop twice: $stops');
  tester.view.physicalSize = phone;
  await tester.pumpAndSettle();
  return stops;
}

/// Tab's round and then Shift+Tab's at the phone's own size, from the focused stop: [round]'s stops
/// in its order (in reverse, back), each once, then the stop they began on.
Future<void> expectRounds(WidgetTester tester, List<String> round) async {
  final start = FocusManager.instance.primaryFocus;
  final forward = <String>[];
  for (var i = 0; i < round.length; i++) {
    await tab(tester);
    forward.add(focused());
  }
  expect(forward, round, reason: 'Tab meets the page’s stops in its order');
  expect(FocusManager.instance.primaryFocus, start, reason: 'and comes back where it began');
  final back = <String>[];
  for (var i = 0; i < round.length; i++) {
    await tab(tester, back: true);
    back.add(focused());
  }
  expect(back, [...round.reversed.skip(1), round.last], reason: 'Shift+Tab meets them in reverse');
  expect(FocusManager.instance.primaryFocus, start, reason: 'and comes back where it began');
}

/// From the focused stop, presses Tab until [words] are focused: each stop on the way, that one last.
Future<List<String>> stopsUntil(WidgetTester tester, String words) async {
  final stops = <String>[];
  while (stops.isEmpty || !stops.last.contains(words)) {
    if (stops.length == 150) fail('Tab never reached "$words": $stops');
    await tab(tester);
    stops.add(focused());
  }
  return stops;
}

/// From the focused stop, presses Tab until it comes back there: each stop on the way, that one last.
Future<List<String>> roundFrom(WidgetTester tester) async {
  final start = FocusManager.instance.primaryFocus;
  final stops = <String>[];
  do {
    if (stops.length == 150) fail('Tab never came back where it began: $stops');
    await tab(tester);
    stops.add(focused());
  } while (FocusManager.instance.primaryFocus != start);
  return stops;
}

void main() {
  group('every stop once a round, both ways, at every run (V-R2)', () {
    for (final run in runs) {
      final name = runName(run);

      testWidgets('the Patients tab’s results ($name)', (tester) async {
        final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        await findPeople(tester, h);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });

      testWidgets('New patient ($name)', (tester) async {
        await newPatient(tester, run);
        await tab(tester);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });

      testWidgets('edit patient ($name)', (tester) async {
        final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        seedP1(h.server);
        await syncAndRefresh(tester, h);
        await go(tester, '/patients/$p1Id');
        await tapOn(tester, find.widgetWithText(OutlinedButton, 'Edit'));
        await tab(tester);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });

      testWidgets('the encounter screen ($name)', (tester) async {
        final h = await signInToChart(tester, run: run);
        final visit = startVisit(h);
        await chart(tester, h, visit, 'wound_care');
        await chart(tester, h, visit, 'sexual_reproductive');
        await openVisit(tester, visit);
        await tab(tester);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });

      testWidgets('the sexual and reproductive health note ($name)', (tester) async {
        final h = await signInToChart(tester, run: run);
        final note = await chart(tester, h, startVisit(h), 'sexual_reproductive');
        await openNote(tester, note);
        await tab(tester);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });

      testWidgets('the Red flags note ($name)', (tester) async {
        final h = await signInToChart(tester, run: run);
        final visit = startVisit(h);
        // The app adds it with a medical note.
        await chart(tester, h, visit, 'general_primary_care', {'reason.concern': 'Demo: cough'});
        final note = noteOfType(h, visit, 'red_flags_disposition')!.id;
        await tester.runAsync(() => h.encounters.repository.openNote(note));
        await openNote(tester, note);
        await tab(tester);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });
    }
  });

  testWidgets(
    'New patient: after the wrap, Tab comes back to the consent radios, the names and Date of birth (V-R2 a)',
    (tester) async {
      await newPatient(tester, runs.first);
      await tab(tester);
      final first = FocusManager.instance.primaryFocus;
      await stopsUntil(tester, 'Create patient');
      await tab(tester);
      expect(FocusManager.instance.primaryFocus, first, reason: 'Tab from Create patient comes round to ${focused()}');
      final round = await stopsUntil(tester, 'Create patient');
      for (final stop in ['"Agrees"', '[field: Given name]', '[field: Family name]', '"Date of birth"']) {
        expect(round.where((s) => s.contains(stop)), hasLength(1), reason: '$stop in $round');
      }
    },
  );

  testWidgets('the Patients tab: Tab from Start comes round to the search box, then the results (V-R2 b)', (
    tester,
  ) async {
    final h = await signIn(tester);
    await findPeople(tester, h);
    await tabUntil(tester, '/ Start');
    await tab(tester);
    expect(focused(), contains('[field: Search by name'));
    final round = await stopsUntil(tester, '/ Start');
    final rows = [
      for (final s in round)
        if (s.contains('"Demo Person')) s,
    ];
    expect(rows, [for (var i = 10; i < 30; i++) contains('"Demo Person $i ')], reason: '$round');
  });

  testWidgets('the conditions chooser: Shift+Tab from the first condition comes round to Done and Cancel (V-R2 c)', (
    tester,
  ) async {
    await flagsSheet(tester, runs.first);
    await tabUntil(tester, 'Choose conditions', max: 20);
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    final dialog = find.byType(AlertDialog);
    await tab(tester);
    expect(focused(), contains('Demo: Condition 0'));
    final back = <String>[];
    for (var i = 0; i < 10; i++) {
      await tab(tester, back: true);
      expect(focusWithin(dialog), isTrue, reason: 'Shift+Tab left the chooser for ${focused()}');
      back.add(focused());
    }
    expect(back, [
      contains('"Done"'),
      contains('"Cancel"'),
      for (var i = 7; i >= 0; i--) contains('Demo: Condition $i'),
    ]);
  });

  group('a page’s last button, once a round, after every control above it (question 5)', () {
    for (final run in runs) {
      testWidgets('Create patient (${runName(run)})', (tester) async {
        await newPatient(tester, run);
        await tab(tester);
        final round = await roundFrom(tester);
        final at = [
          for (final (i, s) in round.indexed)
            if (s.contains('"Create patient"')) i,
        ];
        expect(at, [round.length - 2], reason: 'Create patient once, the last before the round comes back: $round');
      });

      testWidgets('Update and save (${runName(run)})', (tester) async {
        final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        seedP1(h.server);
        await syncAndRefresh(tester, h);
        await go(tester, '/patients/$p1Id');
        await tapOn(tester, find.widgetWithText(OutlinedButton, 'Edit'));
        await tab(tester);
        final round = await roundFrom(tester);
        final at = [
          for (final (i, s) in round.indexed)
            if (s.contains('"Update and save"')) i,
        ];
        expect(at, [round.length - 2], reason: 'Update and save once, the last before the round comes back: $round');
      });
    }
  });
}
