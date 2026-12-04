// Verify R (w2fix-r): Tab order on the screens a person tabs through most. Run the same file at
// 477e289 and at the head and compare the ORDER lines. Not committed.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/encounters/encounter_models.dart' show VisitKind;
import 'package:sineobex_field/patients/consent_script.dart';
import 'package:sineobex_field/sync/entities.dart' show entityPatient;

import '../auth/fakes.dart';
import '../features/encounters/encounter_kit.dart';
import '../sync/fake_server.dart';

/// What has the focus: the control round it, the field's label, a key, and the words under it.
String describe(FocusNode? node) {
  if (node == null) return '(none)';
  final ctx = node.context;
  if (ctx is! Element) return 'noctx ${node.debugLabel}';
  String? key;
  String? field;
  String? control;
  var depth = 0;
  ctx.visitAncestorElements((e) {
    final w = e.widget;
    if (key == null && w.key is ValueKey<String>) key = (w.key! as ValueKey<String>).value;
    if (field == null && w is InputDecorator) {
      field = w.decoration.labelText ?? w.decoration.hintText ?? '?';
    }
    if (control == null &&
        (w is ButtonStyleButton ||
            w is IconButton ||
            w is ListTile ||
            w is RadioListTile ||
            w is CheckboxListTile ||
            w is SwitchListTile ||
            w is RawChip ||
            w is SegmentedButton ||
            w is NavigationDestination ||
            w is ExpansionTile ||
            w is InkWell)) {
      control = w.runtimeType.toString();
    }
    return ++depth < 24;
  });
  final words = <String>[];
  void collect(Element e) {
    final w = e.widget;
    if (w is RichText) words.add(w.text.toPlainText());
    if (w is Tooltip && w.message != null) words.add('tip:${w.message}');
    e.visitChildren(collect);
  }

  collect(ctx);
  var text = words.join(' / ').replaceAll('\n', ' ');
  if (text.length > 60) text = text.substring(0, 60);
  return '${control ?? ctx.widget.runtimeType}${field != null ? ' [field: $field]' : ''}'
      '${key != null ? ' {$key}' : ''} "$text"${node.skipTraversal ? ' SKIP' : ''}';
}

/// Presses Tab (Shift+Tab when [back]) up to [max] times, or until the focus is back where it began,
/// and prints each stop.
Future<List<String>> walk(WidgetTester tester, String screen, {int max = 60, bool back = false}) async {
  final seen = <String>[];
  FocusNode? first;
  for (var i = 0; i < max; i++) {
    if (back) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    if (back) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
    await tester.pumpAndSettle();
    final node = FocusManager.instance.primaryFocus;
    final line = describe(node);
    debugPrint('ORDER $screen${back ? ' back' : ''} $i: $line');
    seen.add(line);
    if (node == first) break;
    first ??= node;
  }
  return seen;
}

Future<void> findPeopleHere(WidgetTester tester, AppHarness h) async {
  seedP1(h.server);
  for (var i = 10; i < 40; i++) {
    h.server.seed(entityPatient, {
      'preferredName': 'Demo Person $i',
      'visualDescriptor': 'Demo: grey coat $i',
      'consent': {
        'id': '5eed0c00-0000-4000-8000-0000000002$i',
        'decision': 'given',
        'method': 'verbal',
        'scriptVersion': consentScriptVersion,
        'language': 'en',
      },
      'privacyNotice': {'id': '5eed0c00-0000-4000-8000-0000000003$i', 'decision': 'acknowledged'},
    }, id: '5eed0c00-0000-4000-8000-0000000001$i');
  }
  await syncAndRefresh(tester, h);
  await openPatientsTab(tester);
  await type(tester, 'search', 'Demo Person');
  await tester.pump(const Duration(seconds: 1));
  await settle(tester);
}

void main() {
  for (final run in runs) {
    final name = runName(run);
    testWidgets('order sign-in ($name)', (tester) async {
      usePhoneSize(tester);
      if (run.narrow) tester.view.physicalSize = const Size(960, 1920);
      if (run.scale != 1) {
        tester.platformDispatcher.textScaleFactorTestValue = run.scale;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      }
      final h = AppHarness(theme: run.theme, permissions: FakeSyncServer.healthcareStaff.toList())..wall = fixtureNow;
      await tester.pumpWidget(h.build());
      await tester.pumpAndSettle();
      await walk(tester, 'sign-in/$name', max: 20);
      await walk(tester, 'sign-in/$name', max: 20, back: true);
    });

    testWidgets('order patients results ($name)', (tester) async {
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      await findPeopleHere(tester, h);
      await walk(tester, 'patients/$name', max: 45);
      await walk(tester, 'patients/$name', max: 45, back: true);
    });

    testWidgets('order new patient ($name)', (tester) async {
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      seedP1(h.server);
      await syncAndRefresh(tester, h);
      h.server.offline = true;
      await openPatientsTab(tester);
      await tapOn(tester, find.widgetWithText(FilledButton, 'New patient'));
      await walk(tester, 'new-patient/$name', max: 80);
      await walk(tester, 'new-patient/$name', max: 80, back: true);
    });

    testWidgets('order edit patient ($name)', (tester) async {
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      seedP1(h.server);
      await syncAndRefresh(tester, h);
      await go(tester, '/patients/$p1Id');
      await tapOn(tester, find.widgetWithText(OutlinedButton, 'Edit'));
      await walk(tester, 'edit-patient/$name', max: 80);
      await walk(tester, 'edit-patient/$name', max: 80, back: true);
    });

    testWidgets('order encounter and notes ($name)', (tester) async {
      final h = await signInToChart(tester, run: run);
      final visit = startVisit(h);
      await chart(tester, h, visit, 'wound_care');
      await chart(tester, h, visit, 'sexual_reproductive');
      await openVisit(tester, visit);
      await walk(tester, 'encounter/$name', max: 40);
      await walk(tester, 'encounter/$name', max: 40, back: true);
    });

    testWidgets('order wound care note ($name)', (tester) async {
      final h = await signInToChart(tester, run: run);
      final visit = startVisit(h);
      final note = await chart(tester, h, visit, 'wound_care');
      await openNote(tester, note);
      await walk(tester, 'wound/$name', max: 120);
    });

    testWidgets('order sexual reproductive note ($name)', (tester) async {
      final h = await signInToChart(tester, run: run);
      final visit = startVisit(h);
      final note = await chart(tester, h, visit, 'sexual_reproductive');
      await openNote(tester, note);
      await walk(tester, 'srh/$name', max: 120);
    });

    testWidgets('order red flags note ($name)', (tester) async {
      final h = await signInToChart(tester, run: run);
      final visit = startVisit(h, kind: VisitKind.medical);
      final note = noteOfType(h, visit, 'red_flags_disposition')!.id;
      await tester.runAsync(() => h.encounters.repository.openNote(note));
      await openNote(tester, note);
      await walk(tester, 'redflags/$name', max: 60);
    });

    testWidgets('order unlock ($name)', (tester) async {
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      await tester.runAsync(h.session.lock);
      await settle(tester);
      await walk(tester, 'unlock/$name', max: 20);
      await walk(tester, 'unlock/$name', max: 20, back: true);
    });

    testWidgets('order start sheet ($name)', (tester) async {
      await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Start')));
      await settle(tester);
      await walk(tester, 'start-sheet/$name', max: 20);
      await walk(tester, 'start-sheet/$name', max: 20, back: true);
    });
  }
}
