// Verify R (w2fix-r): the root traversal actions leave each group's own keys as they were: a radio
// group in a dialog, a dropdown's menu, a text field's arrows, a sheet's Tab. Run at 477e289 and at
// the head and compare the GROUP lines. Not committed.
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import '../features/encounters/encounter_kit.dart';
import 'verify_r_findings_test.dart' show focusedNow, newPatient, tab, tabUntil;
import 'verify_r_onscreen_test.dart' show shown;

String inside() {
  final ctx = FocusManager.instance.primaryFocus?.context;
  if (ctx == null) return '(none)';
  var where = 'page';
  ctx.visitAncestorElements((e) {
    if (e.widget is Dialog || e.widget is SimpleDialog || e.widget is AlertDialog) {
      where = 'dialog';
      return false;
    }
    if (e.widget is BottomSheet) {
      where = 'sheet';
      return false;
    }
    return true;
  });
  return where;
}

void say(WidgetTester tester, String what) {
  final d = focusedNow();
  final (share, _) = shown(tester);
  debugPrint('GROUP $what: ${inside()} ${d.substring(0, math.min(d.length, 60))} (${(share * 100).toStringAsFixed(0)}% shown)');
}

Future<void> key(WidgetTester tester, LogicalKeyboardKey k) async {
  await tester.sendKeyEvent(k);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('groups risk dialog', (tester) async {
    await newPatient(tester);
    await tabUntil(tester, 'Choose a risk level');
    await key(tester, LogicalKeyboardKey.enter);
    say(tester, 'dialog open');
    for (var i = 0; i < 6; i++) {
      await tab(tester);
      say(tester, 'dialog Tab $i');
    }
    for (var i = 0; i < 4; i++) {
      await tab(tester, back: true);
      say(tester, 'dialog Shift+Tab $i');
    }
    // To the chosen radio (None), then the arrow down: the next level, chosen, and the dialog closes.
    for (var i = 0; i < 6 && !focusedNow().contains('No risk level') && !focusedNow().contains('None'); i++) {
      await tab(tester);
    }
    say(tester, 'on the chosen radio');
    await key(tester, LogicalKeyboardKey.arrowDown);
    debugPrint('GROUP after arrow down: dialog open ${find.byType(SimpleDialog).evaluate().isNotEmpty}');
    say(tester, 'after arrow down');
  });

  testWidgets('groups language dropdown', (tester) async {
    await newPatient(tester);
    await tabUntil(tester, 'Not recorded / English');
    await key(tester, LogicalKeyboardKey.enter);
    say(tester, 'menu open');
    await key(tester, LogicalKeyboardKey.arrowDown);
    say(tester, 'menu arrow down 1');
    await key(tester, LogicalKeyboardKey.arrowDown);
    say(tester, 'menu arrow down 2');
    await key(tester, LogicalKeyboardKey.arrowUp);
    say(tester, 'menu arrow up');
    await key(tester, LogicalKeyboardKey.tab);
    say(tester, 'menu Tab');
    await key(tester, LogicalKeyboardKey.enter);
    say(tester, 'after Enter');
    final field = find.byWidgetPredicate((w) => w is DropdownButtonFormField);
    final shown = find.descendant(of: field, matching: find.byType(Text)).evaluate().map((e) => (e.widget as Text).data);
    debugPrint('GROUP dropdown shows: ${shown.take(3).toList()}');
  });

  testWidgets('groups text field arrows', (tester) async {
    await newPatient(tester);
    await tabUntil(tester, 'field: What do they go by?');
    await tester.enterText(find.byWidgetPredicate((w) => w is EditableText && w.focusNode.hasPrimaryFocus), 'Demo Kit');
    await tester.pumpAndSettle();
    for (final (name, k) in [
      ('left', LogicalKeyboardKey.arrowLeft),
      ('left', LogicalKeyboardKey.arrowLeft),
      ('up', LogicalKeyboardKey.arrowUp),
      ('down', LogicalKeyboardKey.arrowDown),
      ('right', LogicalKeyboardKey.arrowRight),
    ]) {
      await key(tester, k);
      final editable = find.byWidgetPredicate((w) => w is EditableText && w.focusNode.hasPrimaryFocus);
      final sel = editable.evaluate().isEmpty ? null : (editable.evaluate().first.widget as EditableText).controller.selection;
      say(tester, 'field arrow $name, caret ${sel?.baseOffset}');
    }
  });

  testWidgets('groups born sheet', (tester) async {
    await signIn(tester, theme: runs.first.theme, scale: runs.first.scale, narrow: runs.first.narrow);
    await openPatientsTab(tester);
    await tabUntil(tester, 'Born');
    await key(tester, LogicalKeyboardKey.enter);
    say(tester, 'sheet open');
    for (var i = 0; i < 12; i++) {
      await tab(tester);
      say(tester, 'sheet Tab $i');
    }
    for (var i = 0; i < 12; i++) {
      await tab(tester, back: true);
      say(tester, 'sheet Shift+Tab $i');
    }
  });
}
