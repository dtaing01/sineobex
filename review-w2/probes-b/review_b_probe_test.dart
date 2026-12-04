// Review B's probes of IF-ring (phase 6, wave 2). Not committed: each test states the behaviour the
// design asks for, so a test that fails shows a finding at 477e289.
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/tokens.dart';
import 'package:sineobex_field/features/patients/patient_row.dart';
import 'package:sineobex_field/patients/consent_script.dart';
import 'package:sineobex_field/sync/entities.dart' show entityPatient;

import '../auth/fakes.dart';
import '../features/patients/patient_kit.dart';
import '../sync/fake_server.dart';
import 'focus_ring_test.dart' show colorAt, hex, pumpPage, ringPainter, shot, tabTo;

final day = runs.first;
final colors = FieldColors.of(day.theme);

/// patient_kit's signIn, with the app in a repaint boundary [colorAt] reads.
Future<AppHarness> signInShot(WidgetTester tester, {double scale = 1, bool narrow = false}) async {
  usePhoneSize(tester);
  final h = AppHarness(permissions: FakeSyncServer.healthcareStaff.toList())..wall = fixtureNow;
  await tester.pumpWidget(RepaintBoundary(key: shot, child: h.build()));
  await tester.pumpAndSettle();
  await enter(tester, 'Email', 'clinician@example.com');
  await enter(tester, 'Password', validPassword);
  await tapText(tester, 'Continue');
  await enter(tester, '6-digit code', validCode);
  await tapText(tester, 'Sign in');
  await enter(tester, 'New PIN', '482913');
  await enter(tester, 'Type it again', '482913');
  await tapText(tester, 'Save PIN');
  await tester.runAsync(h.sync.ready);
  if (narrow) tester.view.physicalSize = const Size(960, 1920);
  if (scale != 1) {
    tester.platformDispatcher.textScaleFactorTestValue = scale;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  }
  await tester.pumpAndSettle();
  return h;
}

/// The Patients tab with 30 found demo patients, as focus_ring_test's pinned-box case seeds them.
Future<AppHarness> patientsWithResults(WidgetTester tester, {double scale = 1, bool narrow = false}) async {
  final h = await signInShot(tester, scale: scale, narrow: narrow);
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
  return h;
}

Finder rowOf(String name) => find.ancestor(of: find.text(name), matching: find.byType(PatientRow));

Finder surfaceOf(Finder control) => find.descendant(of: control, matching: find.byType(Material)).first;

/// Presses Shift+Tab until [control], or something in it, has the focus.
Future<void> shiftTabTo(WidgetTester tester, Finder control) async {
  for (var i = 0; i < 40; i++) {
    final target = control.evaluate().singleOrNull;
    final focused = FocusManager.instance.primaryFocus?.context;
    var within = target != null && focused == target;
    if (target != null) focused?.visitAncestorElements((e) => !(within = within || e == target));
    if (within) return;
    await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
    await tester.pumpAndSettle();
  }
  fail('Shift+Tab never reached $control');
}

void main() {
  testWidgets('SB-1 a: Tab to a control below the fold: its ring is whole, not cut by the list’s end', (
    tester,
  ) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: ListView(
          padding: const EdgeInsets.all(FieldSpace.s4),
          children: [
            for (var i = 0; i < 30; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: FieldSpace.s2),
                child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
              ),
          ],
        ),
        bottomNavigationBar: const SizedBox(height: 80),
      ),
    );
    final row = find.widgetWithText(OutlinedButton, 'Demo: row 15');
    await tabTo(tester, row);
    final edge = tester.getRect(surfaceOf(row));
    final list = tester.getRect(find.byType(Viewport));
    debugPrint('A1: button $edge, list $list');
    // The left side is drawn...
    expect(hex(await colorAt(tester, Offset(edge.left - 3, edge.center.dy))), hex(colors.focusRing));
    // ...and the bottom side should be too.
    expect(
      hex(await colorAt(tester, Offset(edge.center.dx, edge.bottom + 3))),
      hex(colors.focusRing),
      reason: 'the ring’s bottom side, 3 px below a button Tab put at the list’s end (${list.bottom})',
    );
  });

  testWidgets('SB-1 b: Patients tab, Tab down the results: the row Tab scrolls to is ringed whole', (tester) async {
    await patientsWithResults(tester);
    final row = rowOf('Demo Person 20');
    await tabTo(tester, row);
    final edge = tester.getRect(surfaceOf(row));
    final list = tester.getRect(
      find.descendant(of: find.byType(CustomScrollView).first, matching: find.byType(Viewport)),
    );
    debugPrint('A2: row $edge, list $list');
    expect(hex(await colorAt(tester, Offset(edge.left - 3, edge.center.dy))), hex(colors.focusRing));
    expect(
      hex(await colorAt(tester, Offset(edge.center.dx, edge.bottom + 3))),
      hex(colors.focusRing),
      reason: 'the ring’s bottom side, 3 px below the row Tab put at the list’s end (${list.bottom})',
    );
  });

  testWidgets('SB-1 c: Shift+Tab back up a list: the control it scrolls to the top is ringed whole', (
    tester,
  ) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        appBar: AppBar(title: const Text('Demo: list')),
        body: ListView(
          padding: const EdgeInsets.all(FieldSpace.s4),
          children: [
            for (var i = 0; i < 30; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: FieldSpace.s2),
                child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
              ),
          ],
        ),
      ),
    );
    await tabTo(tester, find.widgetWithText(OutlinedButton, 'Demo: row 25'));
    final list = tester.getRect(find.byType(Viewport));
    Rect? edge;
    for (var i = 0; i < 20 && edge == null; i++) {
      await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      final box = FocusManager.instance.primaryFocus!.context!.findRenderObject()! as RenderBox;
      final r = MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);
      if ((r.top - list.top).abs() < 1) edge = r;
    }
    expect(edge, isNotNull, reason: 'Shift+Tab never put a control at the list’s top');
    debugPrint('A3: button $edge, list $list');
    expect(hex(await colorAt(tester, Offset(edge!.left - 3, edge.center.dy))), hex(colors.focusRing));
    expect(
      hex(await colorAt(tester, Offset(edge.center.dx, edge.top - 3))),
      hex(colors.focusRing),
      reason: 'the ring’s top side, 3 px above a button Shift+Tab put at the list’s top (${list.top})',
    );
  });

  testWidgets('SB-3: Patients tab, Shift+Tab from the search box round through the bottom bar: the row it stops on is shown', (
    tester,
  ) async {
    await patientsWithResults(tester);
    final list = tester.getRect(
      find.descendant(of: find.byType(CustomScrollView).first, matching: find.byType(Viewport)),
    );
    // From the search box (the list at its top), back round through the bottom bar into the list.
    await tabTo(tester, find.byKey(const ValueKey('phi.search')));
    Element? row;
    for (var i = 0; i < 8 && row == null; i++) {
      await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      final focused = FocusManager.instance.primaryFocus!.context! as Element;
      focused.visitAncestorElements((e) {
        if (e.widget is PatientRow) row = e;
        return row == null;
      });
    }
    expect(row, isNotNull, reason: 'Shift+Tab from Home never reached a row');
    final box = row!.findRenderObject()! as RenderBox;
    final r = MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);
    final words = <String>[];
    void collect(Element e) {
      if (e.widget case RichText(:final text)) words.add(text.toPlainText());
      e.visitChildren(collect);
    }

    collect(row!);
    final name = words.take(2).join(' / ');
    debugPrint('A4: Shift+Tab from Home stops on the row "$name" at $r; the list shows $list');
    expect(r.top, lessThan(list.bottom), reason: 'the focused row is below the list’s end: no ring shows anywhere');
  });

  testWidgets('sound B: a focused row Page Down puts under the pinned search box is not ringed over the box', (
    tester,
  ) async {
    await patientsWithResults(tester);
    final header = find.descendant(of: find.byType(PinnedHeaderSliver), matching: find.byType(ColoredBox)).first;
    // Tab down the results until Tab has scrolled the list (the focused row sits at its foot).
    final row = rowOf('Demo Person 20');
    await tabTo(tester, row);
    await tester.sendKeyEvent(LogicalKeyboardKey.pageDown);
    await tester.pumpAndSettle();
    final r = tester.getRect(surfaceOf(row));
    final h = tester.getRect(header);
    debugPrint('B: row $r, header $h, focus ${FocusManager.instance.primaryFocus}');
    expect(FocusManager.instance.highlightMode, FocusHighlightMode.traditional);
    // The row is (partly) under the pinned header now.
    expect(r.top, lessThan(h.bottom));
    expect(r.bottom, greaterThan(h.top));
    // Where the header covers the row, nothing of the ring shows over the header.
    final y = (r.top + 6).clamp(h.top + 2, h.bottom - 2);
    final x = r.left - 3;
    final atLeft = await colorAt(tester, Offset(x, y));
    debugPrint('B: at the ring’s left side inside the header ($x, $y): ${hex(atLeft)}');
    final topY = r.top - 3;
    if (topY > h.top && topY < h.bottom) {
      final atTop = await colorAt(tester, Offset(r.center.dx, topY));
      debugPrint('B: at the ring’s top side inside the header: ${hex(atTop)}');
      expect(hex(atTop), isNot(hex(colors.focusRing)), reason: 'the ring’s top side drawn across the search box');
    }
    expect(hex(atLeft), isNot(hex(colors.focusRing)), reason: 'the ring’s left side drawn over the pinned header');
  });

  testWidgets('sound C1: Back from a page: no ring over the page while it still covers the one below', (
    tester,
  ) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Center(
          child: Builder(
            builder: (context) => OutlinedButton(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (context) => Scaffold(
                    backgroundColor: colors.surfaceSunken,
                    body: Align(
                      alignment: AlignmentDirectional.topStart,
                      child: Padding(
                        padding: const EdgeInsets.all(FieldSpace.s4),
                        child: OutlinedButton(
                          onPressed: () => Navigator.of(context).pop(),
                          child: const Text('Demo: back'),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              child: const Text('Demo: open'),
            ),
          ),
        ),
      ),
    );
    final open = find.widgetWithText(OutlinedButton, 'Demo: open');
    await tabTo(tester, open);
    final at = tester.getRect(surfaceOf(open));
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    await tabTo(tester, find.widgetWithText(OutlinedButton, 'Demo: back'));
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 16));
    debugPrint('C1: focus after Back: ${FocusManager.instance.primaryFocus}');
    final covering = await colorAt(tester, Offset(at.left - 24, at.center.dy));
    final ring = await colorAt(tester, Offset(at.left - 3, at.center.dy));
    debugPrint('C1: beside the ring ${hex(covering)}, at the ring ${hex(ring)}');
    // The page being closed is still there (fading; Android's page below is faded out under it)...
    expect(find.text('Demo: back'), findsOneWidget);
    // ...and no ring of Demo: open shows over it.
    expect(hex(ring), isNot(hex(colors.focusRing)));
  });

  testWidgets('sound C3: iOS, Back from a page: no ring over the page while it still covers the one below', (
    tester,
  ) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Center(
          child: Builder(
            builder: (context) => OutlinedButton(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (context) => Scaffold(
                    backgroundColor: colors.surfaceSunken,
                    body: Align(
                      alignment: AlignmentDirectional.topStart,
                      child: Padding(
                        padding: const EdgeInsets.all(FieldSpace.s4),
                        child: OutlinedButton(
                          onPressed: () => Navigator.of(context).pop(),
                          child: const Text('Demo: back'),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              child: const Text('Demo: open'),
            ),
          ),
        ),
      ),
    );
    final open = find.widgetWithText(OutlinedButton, 'Demo: open');
    await tabTo(tester, open);
    final at = tester.getRect(surfaceOf(open));
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    await tabTo(tester, find.widgetWithText(OutlinedButton, 'Demo: back'));
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pump();
    for (var ms = 0; ms <= 400; ms += 100) {
      await tester.pump(const Duration(milliseconds: 100));
      final page = tester.getRect(find.ancestor(of: find.text('Demo: back'), matching: find.byType(Scaffold)));
      final ring = await colorAt(tester, Offset(at.left - 3, at.center.dy));
      debugPrint(
        'C3: ${ms + 100} ms after Back: the closing page at $page, covers the ring '
        '${page.contains(Offset(at.left - 3, at.center.dy))}, at the ring ${hex(ring)}',
      );
      if (page.contains(Offset(at.left - 3, at.center.dy))) {
        expect(hex(ring), isNot(hex(colors.focusRing)), reason: 'the ring drawn over the page being closed');
      }
    }
  }, variant: TargetPlatformVariant.only(TargetPlatform.iOS));

  testWidgets('SB-4: a dialog closed from the keyboard: no ring over it while it still shows', (tester) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Center(
          child: Builder(
            builder: (context) => OutlinedButton(
              onPressed: () => showDialog<void>(
                context: context,
                builder: (context) => AlertDialog(
                  content: const SizedBox(height: 160, child: Text('Demo: keep this change?')),
                  actions: [
                    FilledButton(onPressed: () => Navigator.pop(context), child: const Text('Demo: keep')),
                  ],
                ),
              ),
              child: const Text('Demo: open'),
            ),
          ),
        ),
      ),
    );
    final open = find.widgetWithText(OutlinedButton, 'Demo: open');
    await tabTo(tester, open);
    final at = tester.getRect(surfaceOf(open));
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    final dialog = find.byType(AlertDialog);
    final surface = tester.getRect(find.descendant(of: dialog, matching: find.byType(Material)).first);
    debugPrint('C2: opener $at, dialog $surface');
    await tabTo(tester, find.widgetWithText(FilledButton, 'Demo: keep'));
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 16));
    expect(dialog, findsOneWidget);
    final ring = await colorAt(tester, Offset(at.left - 3, at.center.dy));
    debugPrint('C2: focus ${FocusManager.instance.primaryFocus}, at the opener’s ring ${hex(ring)}');
    expect(surface.contains(Offset(at.left - 3, at.center.dy)), isTrue);
    expect(hex(ring), isNot(hex(colors.focusRing)), reason: 'the opener’s ring drawn over the closing dialog');
  });

  testWidgets('SB-4 b: a floating snack bar over the focused button: no ring drawn across the snack bar', (
    tester,
  ) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Align(
          alignment: Alignment.bottomCenter,
          child: Padding(
            padding: const EdgeInsets.all(FieldSpace.s4),
            child: Builder(
              builder: (context) => OutlinedButton(
                onPressed: () => ScaffoldMessenger.of(
                  context,
                ).showSnackBar(const SnackBar(content: Text('Demo: the change is saved on this phone'))),
                child: const Text('Demo: save'),
              ),
            ),
          ),
        ),
      ),
    );
    final save = find.widgetWithText(OutlinedButton, 'Demo: save');
    await tabTo(tester, save);
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    final button = tester.getRect(surfaceOf(save));
    final bar = tester.getRect(find.descendant(of: find.byType(SnackBar), matching: find.byType(Material)).first);
    final at = Offset(button.left - 3, button.center.dy);
    final ring = await colorAt(tester, at);
    debugPrint('SB-4 b: button $button, snack bar $bar, the ring’s left side ${bar.contains(at) ? 'in' : 'outside'} '
        'the snack bar: ${hex(ring)}');
    expect(bar.contains(at), isTrue);
    expect(hex(ring), isNot(hex(colors.focusRing)), reason: 'the ring drawn across the snack bar over the button');
  });

  testWidgets('sound DD: a dropdown field from the keyboard draws its own ring round its box', (tester) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Padding(
          padding: const EdgeInsets.all(FieldSpace.s4),
          child: DropdownButtonFormField<String>(
            decoration: const InputDecoration(labelText: 'Demo: language'),
            items: const [
              DropdownMenuItem(value: 'a', child: Text('Demo: first')),
              DropdownMenuItem(value: 'b', child: Text('Demo: second')),
            ],
            onChanged: (_) {},
          ),
        ),
      ),
    );
    await tabTo(tester, find.byType(DropdownButtonFormField<String>));
    final box = tester.getRect(find.byType(InputDecorator));
    final left = await colorAt(tester, Offset(box.left - 3, box.center.dy));
    final bottom = await colorAt(tester, Offset(box.center.dx, box.bottom + 3));
    debugPrint('DD: decorator $box, 3 px left ${hex(left)}, 3 px below ${hex(bottom)}');
    expect(hex(left), hex(colors.focusRing));
    expect(hex(bottom), hex(colors.focusRing));
  });

  testWidgets('SB-5: a segmented button’s segment is ringed round its own shape, seen on every side', (
    tester,
  ) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Padding(
          padding: const EdgeInsets.all(FieldSpace.s4),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SegmentedButton<int>(
                segments: const [
                  ButtonSegment(value: 0, label: Text('Demo: date of birth')),
                  ButtonSegment(value: 1, label: Text('Demo: age')),
                ],
                selected: const {0},
                showSelectedIcon: false,
                onSelectionChanged: (_) {},
                style: SegmentedButton.styleFrom(minimumSize: const Size(FieldTap.min, FieldTap.min)),
              ),
            ],
          ),
        ),
      ),
    );
    final age = find.widgetWithText(TextButton, 'Demo: age');
    final chosen = find.widgetWithText(TextButton, 'Demo: date of birth');
    final ageRect = tester.getRect(surfaceOf(age));
    final chosenRect = tester.getRect(surfaceOf(chosen));
    // What lies under the ring's left side before anything is focused: the chosen segment's fill.
    final leftSide = Offset(ageRect.left - 3, ageRect.center.dy);
    final under = await colorAt(tester, leftSide);
    await tabTo(tester, age);
    late RRect drawn;
    expect(
      ringPainter(tester),
      paints
        ..something((method, args) {
          if (method != #drawDRRect) return false;
          drawn = args[0] as RRect;
          return true;
        }),
    );
    debugPrint('E: age $ageRect, chosen $chosenRect, ring $drawn, under its left side ${hex(under)}');
    // Round the segmented button's rounded end, not a square past it...
    expect(drawn.trRadiusX, greaterThan(0), reason: 'the Age segment ends the stadium: its ring’s corners are square');
    // ...and 3:1 against what it lies on, on every side.
    expect(hex(under), isNot(hex(colors.focusRing)), reason: 'the ring’s left side lies on the chosen segment’s accent');
  });

  testWidgets('SB-2: New patient, no Tab stop is a box round a name field that typing can’t reach', (
    tester,
  ) async {
    final h = await signInShot(tester);
    seedP1(h.server);
    await syncAndRefresh(tester, h);
    h.server.offline = true;
    await openPatientsTab(tester);
    await tapOn(tester, find.widgetWithText(FilledButton, 'New patient'));
    final preferred = find.byKey(const ValueKey('phi.preferredName'));
    final given = find.byKey(const ValueKey('phi.legalGiven'));
    bool holds(Element focused, Finder field) {
      final target = field.evaluate().singleOrNull;
      if (target == null || target == focused) return false;
      var above = false;
      target.visitAncestorElements((e) => !(above = e == focused));
      return above;
    }

    final dead = <String>[];
    for (var i = 0; i < 24; i++) {
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pumpAndSettle();
      final focused = FocusManager.instance.primaryFocus!;
      final at = focused.context! as Element;
      final name = holds(at, preferred)
          ? 'What do they go by?'
          : holds(at, given)
          ? 'Given name'
          : null;
      if (name == null) continue;
      // A stop round the field, not in it: what does the person see, and where does typing go?
      final box = at.findRenderObject()! as RenderBox;
      final rect = MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);
      final field = tester.getRect(name == 'Given name' ? given : preferred);
      final ring = await colorAt(tester, Offset(rect.left - 3, rect.center.dy));
      final editable = tester.widget<EditableText>(
        find.descendant(of: name == 'Given name' ? given : preferred, matching: find.byType(EditableText)),
      );
      debugPrint(
        'D: Tab $i stops on ${at.widget.runtimeType} round "$name": its box $rect, the field $field, '
        'ring colour 3 px left of the box ${hex(ring)}, the field’s own focus ${editable.focusNode.hasFocus}, '
        'a text input open ${tester.testTextInput.hasAnyClients}',
      );
      dead.add(name);
    }
    expect(dead, isEmpty, reason: 'Tab stops round a name field that typing can’t reach');
  });
}
