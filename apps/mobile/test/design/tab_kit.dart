// What the Tab round tests share: what has the focus, whether it shows with its ring, and the pages
// they walk.
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:sineobex_field/design/theme.dart';
import 'package:sineobex_field/design/widgets/focus_ring.dart';
import 'package:sineobex_field/features/patients/flag_sheet.dart' show changeFlagsAction;
import 'package:sineobex_field/patients/consent_script.dart';
import 'package:sineobex_field/sync/entities.dart' show entityPatient;

import '../features/encounters/encounter_kit.dart';

/// The focused control, as a person tells it from the next: its kind, a field's label, and its
/// words.
String describe(FocusNode? node) {
  final context = node?.context;
  if (node == null || context is! Element) return '(none)';
  String? field;
  String? control;
  var depth = 0;
  context.visitAncestorElements((e) {
    final w = e.widget;
    if (field == null && w is InputDecorator) field = w.decoration.labelText ?? w.decoration.hintText ?? '?';
    if (control == null &&
        (w is ButtonStyleButton ||
            w is IconButton ||
            w is ListTile ||
            w is RadioListTile ||
            w is CheckboxListTile ||
            w is RawChip ||
            w is SegmentedButton ||
            w is NavigationDestination ||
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

  collect(context);
  var text = words.join(' / ').replaceAll('\n', ' ');
  if (text.length > 60) text = text.substring(0, 60);
  return '${control ?? context.widget.runtimeType}${field != null ? ' [field: $field]' : ''} "$text"';
}

String focused() => describe(FocusManager.instance.primaryFocus);

/// Presses Tab (Shift+Tab when [back]) and lets the page settle.
Future<void> tab(WidgetTester tester, {bool back = false}) async {
  if (back) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
  await tester.sendKeyEvent(LogicalKeyboardKey.tab);
  if (back) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
  await tester.pumpAndSettle();
}

/// Presses Tab (Shift+Tab when [back]) until what has the focus shows [words].
Future<void> tabUntil(WidgetTester tester, String words, {int max = 150, bool back = false}) async {
  for (var i = 0; i < max; i++) {
    if (focused().contains(words)) return;
    await tab(tester, back: back);
  }
  fail('Tab never reached "$words"');
}

/// Presses Tab until the focus is inside a widget [target] finds.
Future<void> tabInto(WidgetTester tester, Finder target, {int max = 150}) async {
  for (var i = 0; i < max; i++) {
    if (focusWithin(target)) return;
    await tab(tester);
  }
  fail('Tab never reached $target');
}

/// Presses Tab (Shift+Tab when [back]) round the page from where the focus is, until it comes back
/// to the first stop it reached, or [max] times: each stop, the first again at the end if it came
/// back.
Future<List<String>> walk(WidgetTester tester, {bool back = false, int max = 150}) async {
  final stops = <String>[];
  FocusNode? first;
  for (var i = 0; i < max; i++) {
    await tab(tester, back: back);
    final node = FocusManager.instance.primaryFocus;
    stops.add(describe(node));
    if (node == first) break;
    first ??= node;
  }
  return stops;
}

Rect _global(RenderBox box) => MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);

/// What of [box] can show: the screen, less what every scroll view round it scrolls out of view (a
/// list's, or a dialog's own, `AlertDialog(scrollable: true)`'s), and less what a list holds under a
/// header pinned at its top (the Patients tab's search box) unless [box] is in that header.
Rect _visibleAround(WidgetTester tester, RenderObject box) {
  var visible = Offset.zero & (tester.view.physicalSize / tester.view.devicePixelRatio);
  var child = box;
  for (var at = box.parent; at != null; child = at, at = at.parent) {
    if (at is! RenderAbstractViewport) continue;
    visible = visible.intersect(_global(at as RenderBox));
    // Only a list of slivers pins a header.
    if (at is! RenderViewportBase || at.axis != Axis.vertical) continue;
    for (var sliver = at.firstChild; sliver != null && sliver != child; sliver = at.childAfter(sliver)) {
      final geometry = sliver.geometry;
      if (geometry == null || geometry.maxScrollObstructionExtent <= 0) continue;
      final header = MatrixUtils.transformRect(
        sliver.getTransformTo(null),
        Offset.zero & Size(sliver.constraints.crossAxisExtent, geometry.paintExtent),
      );
      if (header.bottom > visible.top) {
        visible = Rect.fromLTRB(visible.left, math.min(header.bottom, visible.bottom), visible.right, visible.bottom);
      }
    }
  }
  return visible;
}

/// The ring the root draws round the focused control, on screen, or null for none.
RRect? drawnRing(WidgetTester tester) {
  final canvas = TestRecordingCanvas();
  tester.renderObject(find.byKey(FocusRing.ringKey)).paint(TestRecordingPaintingContext(canvas), Offset.zero);
  for (final call in canvas.invocations) {
    if (call.invocation.memberName == #drawDRRect) return call.invocation.positionalArguments.first as RRect;
  }
  return null;
}

bool _holds(Rect outer, Rect inner) =>
    inner.left >= outer.left - 0.5 &&
    inner.top >= outer.top - 0.5 &&
    inner.right <= outer.right + 0.5 &&
    inner.bottom <= outer.bottom + 0.5;

/// The focused control shows whole, and so does its ring: the root's round any control, or a text
/// field's own border.
void expectRinged(WidgetTester tester, String what) {
  final node = FocusManager.instance.primaryFocus!;
  final context = node.context! as Element;
  Element? decorator;
  context.visitAncestorElements((e) {
    if (e.widget is InputDecorator) decorator = e;
    return decorator == null && e.widget is! Scrollable;
  });
  final box = (decorator ?? context).renderObject! as RenderBox;
  final rect = _global(box);
  final visible = _visibleAround(tester, box);
  expect(_holds(visible, rect), isTrue, reason: '$what: ${focused()} at $rect, only $visible of it can show');
  final ring = drawnRing(tester);
  if (decorator case final field?) {
    expect(ring, isNull, reason: '$what: a text field draws its own ring');
    expect((field.widget as InputDecorator).isFocused, isTrue, reason: '$what: ${focused()} shows its focus');
  } else {
    expect(ring, isNotNull, reason: '$what: ${focused()} is ringed');
    expect(_holds(visible, ring!.outerRect), isTrue, reason: '$what: its ring at ${ring.outerRect} shows whole');
  }
}

/// [words] show whole: within what of them can show (the screen, less what every scroll view round
/// them cuts off and a pinned header covers), as a line said above a button shows with it.
void expectWhole(WidgetTester tester, String what, Finder words) {
  final box = tester.renderObject<RenderBox>(words);
  final rect = _global(box);
  final visible = _visibleAround(tester, box);
  expect(_holds(visible, rect), isTrue, reason: '$what: at $rect, only $visible of it can show');
}

/// The focused control, taller than what its list shows (a Patients row at 200% text), shows its
/// top part: its top at the top of what shows, below a pinned header, with the ring's top edge, and
/// [words], its first line.
void expectTopRinged(WidgetTester tester, String what, Finder words) {
  final box = (FocusManager.instance.primaryFocus!.context! as Element).renderObject! as RenderBox;
  final rect = _global(box);
  final visible = _visibleAround(tester, box);
  expect(
    rect.height,
    greaterThan(visible.height),
    reason: '$what: ${focused()} is taller than the $visible that shows',
  );
  final ring = drawnRing(tester);
  expect(ring, isNotNull, reason: '$what: ${focused()} is ringed');
  expect(
    ring!.outerRect.top,
    closeTo(visible.top, 0.5),
    reason: '$what: ${focused()} at $rect, its ring’s top edge at the top of the $visible that shows',
  );
  expect(rect.top, greaterThan(visible.top), reason: '$what: its top shows');
  final line = tester.getRect(words);
  expect(_holds(visible, line), isTrue, reason: '$what: its words at $line show within $visible');
}

/// Whether the focus is inside a widget [finder] finds.
bool focusWithin(Finder finder) {
  final targets = finder.evaluate().toSet();
  final context = FocusManager.instance.primaryFocus?.context;
  if (context == null || targets.isEmpty) return false;
  var within = targets.contains(context);
  context.visitAncestorElements((e) => !(within = within || targets.contains(e)));
  return within;
}

/// [page], a page of its own on the root navigator of a router, as a top-level screen of the app is
/// (the scope round it is above the ring).
Future<void> routerPage(WidgetTester tester, Widget page) async {
  usePhoneSize(tester);
  final router = GoRouter(
    routes: [GoRoute(path: '/', builder: (_, _) => page)],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    MaterialApp.router(
      theme: buildFieldTheme(runs.first.theme),
      routerConfig: router,
      builder: (context, child) => FocusRing(child: child!),
    ),
  );
  await tester.pumpAndSettle();
}

/// The Patients tab, its search for "Demo Person" run: 30 demo patients found, a long list.
Future<void> findPeople(WidgetTester tester, AppHarness h) async {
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

/// New patient, from the Patients tab, at [run].
Future<void> newPatient(WidgetTester tester, Run run) async {
  final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
  seedP1(h.server);
  await syncAndRefresh(tester, h);
  h.server.offline = true;
  await openPatientsTab(tester);
  await tapOn(tester, find.widgetWithText(FilledButton, 'New patient'));
}

/// P1's chart with two risk levels and eight conditions on the team's list, and its Change flags
/// sheet open, at [run].
Future<void> flagsSheet(WidgetTester tester, Run run) async {
  final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
  seedP1(h.server);
  Map<String, Object?> flag(String name, String tier, String color, int rank) => {
    'name': name,
    'tier': tier,
    'criteria': '',
    'color': color,
    'rank': rank,
    'sensitive': false,
  };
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
