// Verify R (w2fix-r), findings V-R1 and V-R2: Tab's wrap at a page's ends. Goes in
// apps/mobile/test/design/ with verify_r_order_test.dart and verify_r_onscreen_test.dart (helpers).
// Run one case at a time: flutter test test/design/verify_r_findings_test.dart --plain-name 'V-R1 a'
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:sineobex_field/features/patients/flag_sheet.dart' show changeFlagsAction;

import '../features/encounters/encounter_kit.dart';
import 'verify_r_onscreen_test.dart' show r, shown;
import 'verify_r_order_test.dart' show describe, findPeopleHere;

String focusedNow() => describe(FocusManager.instance.primaryFocus);

Future<void> tab(WidgetTester tester, {bool back = false}) async {
  if (back) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
  await tester.sendKeyEvent(LogicalKeyboardKey.tab);
  if (back) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
  await tester.pumpAndSettle();
}

Future<void> tabUntil(WidgetTester tester, String words, {int max = 150}) async {
  for (var i = 0; i < max; i++) {
    if (focusedNow().contains(words)) return;
    await tab(tester);
  }
  fail('Tab never reached "$words"');
}

void expectShown(WidgetTester tester, String what) {
  final (share, rect) = shown(tester);
  final d = focusedNow();
  debugPrint('$what: stops on ${d.substring(0, math.min(d.length, 70))} at ${r(rect)}, '
      '${(share * 100).toStringAsFixed(0)}% of it on screen');
  expect(share, greaterThan(0.99), reason: '$what: the focused control is off screen, so no ring shows');
}

Future<void> newPatient(WidgetTester tester) async {
  final h = await signIn(tester, theme: runs.first.theme, scale: runs.first.scale, narrow: runs.first.narrow);
  seedP1(h.server);
  await syncAndRefresh(tester, h);
  h.server.offline = true;
  await openPatientsTab(tester);
  await tapOn(tester, find.widgetWithText(FilledButton, 'New patient'));
}

/// Del's chart with two risk levels and eight conditions (all names made up), and its Change flags
/// sheet open, at [run].
Future<void> flagsSheet(WidgetTester tester, Run run) async {
  final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
  seedP1(h.server);
  Map<String, Object?> flag(String name, String tier, String color, int rank) =>
      {'name': name, 'tier': tier, 'criteria': '', 'color': color, 'rank': rank, 'sensitive': false};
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
}

void main() {
  testWidgets('V-R1 a: Patients results, Tab from the bottom bar: the row it stops on is on screen', (tester) async {
    final h = await signIn(tester, theme: runs.first.theme, scale: runs.first.scale, narrow: runs.first.narrow);
    await findPeopleHere(tester, h);
    await tabUntil(tester, '/ Start');
    await tab(tester);
    expectShown(tester, 'V-R1 a: Tab from Start');
  });

  testWidgets('V-R1 b: New patient, Tab from Create patient at the form’s end: the control it stops on is on screen', (
    tester,
  ) async {
    await newPatient(tester);
    await tabUntil(tester, 'Ask later');
    await tabUntil(tester, 'Create patient');
    await tab(tester);
    expectShown(tester, 'V-R1 b: Tab from Create patient');
  });

  testWidgets('V-R1 c: a note, Shift+Tab from its first stop: the control it stops on is on screen', (tester) async {
    final h = await signInToChart(tester, run: runs.first);
    final visit = startVisit(h);
    final note = await chart(tester, h, visit, 'sexual_reproductive');
    await openNote(tester, note);
    await tab(tester);
    final first = focusedNow();
    await tab(tester, back: true);
    expectShown(tester, 'V-R1 c: Shift+Tab from the first stop ($first)');
  });

  testWidgets('V-R2 a: New patient, Tab round the whole form comes back to its first stop', (tester) async {
    await newPatient(tester);
    await tab(tester);
    final first = FocusManager.instance.primaryFocus;
    final firstWords = focusedNow();
    final seen = <String>[];
    var back = false;
    for (var i = 0; i < 150 && !back; i++) {
      await tab(tester);
      seen.add(focusedNow());
      back = FocusManager.instance.primaryFocus == first;
    }
    debugPrint('V-R2 a: first stop $firstWords; after 150 Tabs back there: $back; the last 25 stops:');
    for (final s in seen.skip(math.max(0, seen.length - 25))) {
      debugPrint('  ${s.substring(0, math.min(s.length, 70))}');
    }
    expect(back, isTrue, reason: 'Tab loops through the lower part of the form and never returns to its top');
  });

  testWidgets('V-R2 b: Patients results, Tab from the bottom bar reaches the search box again', (tester) async {
    final h = await signIn(tester, theme: runs.first.theme, scale: runs.first.scale, narrow: runs.first.narrow);
    await findPeopleHere(tester, h);
    await tabUntil(tester, '/ Start');
    var reached = false;
    final seen = <String>[];
    for (var i = 0; i < 40 && !reached; i++) {
      await tab(tester);
      seen.add(focusedNow());
      reached = focusedNow().contains('field: Search by name');
    }
    debugPrint('V-R2 b: search box reached by Tab from Start within 40 Tabs: $reached; the first 12 stops:');
    for (final s in seen.take(12)) {
      debugPrint('  ${s.substring(0, math.min(s.length, 70))}');
    }
    expect(reached, isTrue, reason: 'Tab from the bottom bar loops through the last rows and never reaches the search box');
  });

  testWidgets('V-R1 d: the Change flags sheet at 200% text, Tab from its last stop: the stop it wraps to is shown', (
    tester,
  ) async {
    await flagsSheet(tester, runs[3]);
    await tabUntil(tester, 'Reason', max: 10);
    await tab(tester);
    expectShown(tester, 'V-R1 d: Tab from Reason');
  });

  testWidgets('V-R2 c: the conditions chooser, Shift+Tab from its first stop reaches Done and Cancel', (tester) async {
    await flagsSheet(tester, runs.first);
    await tabUntil(tester, 'Choose conditions', max: 10);
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await settle(tester);
    expect(find.byType(Dialog), findsOneWidget);
    await tab(tester);
    final stops = <String>[];
    for (var i = 0; i < 20; i++) {
      await tab(tester, back: true);
      stops.add(focusedNow());
    }
    debugPrint('V-R2 c: Shift+Tab stops: ${stops.map((s) => s.substring(0, math.min(s.length, 40))).join(' | ')}');
    expect(stops.where((s) => s.contains('"Done"')), isNotEmpty, reason: 'Shift+Tab never reaches Done');
    expect(stops.where((s) => s.contains('"Cancel"')), isNotEmpty, reason: 'Shift+Tab never reaches Cancel');
  });
}
