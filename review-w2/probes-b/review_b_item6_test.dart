// Review B's probes of item 6: the Patients tab's pinned search box at 320 px and 200% text, pinned
// and unpinned, with the long (offline) status line; and Shift+Tab up the results under it. Not
// committed.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/theme.dart';
import 'package:sineobex_field/design/tokens.dart';
import 'package:sineobex_field/features/patients/patient_row.dart';
import 'package:sineobex_field/patients/consent_script.dart';
import 'package:sineobex_field/sync/entities.dart' show entityPatient;

import '../features/patients/patient_kit.dart';
import 'focus_ring_test.dart' show colorAt, hex;
import 'review_b_probe_test.dart' show signInShot;

final colors = FieldColors.of(runs.first.theme);

Future<AppHarness> offlineResults(WidgetTester tester, {double scale = 1, bool narrow = false}) async {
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
  h.server.offline = true;
  await type(tester, 'search', 'Demo Person');
  await tester.pump(const Duration(seconds: 1));
  await settle(tester);
  return h;
}

Rect listRect(WidgetTester tester) =>
    tester.getRect(find.descendant(of: find.byType(CustomScrollView).first, matching: find.byType(Viewport)));

Finder get header =>
    find.descendant(of: find.byType(PinnedHeaderSliver), matching: find.byType(ColoredBox)).first;

final search = find.byKey(const ValueKey('phi.search'));

Rect edgeOf(WidgetTester tester) {
  final box = InputDecorator.containerOf(
    tester.element(find.descendant(of: search, matching: find.byType(EditableText))),
  )!;
  return MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);
}

void main() {
  for (final (narrow, scale) in const [(true, 2.0), (true, 1.0), (false, 2.0)]) {
    final name = '${narrow ? '320 wide' : '390 wide'}, ${scale == 2 ? '200%' : '100%'} text';
    testWidgets('item 6 a: the search box’s ring and label, unpinned and pinned, with the offline status line ($name)', (
      tester,
    ) async {
      await offlineResults(tester, scale: scale, narrow: narrow);
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      final problems = <String>[];
      const reach = FieldRing.offset + FieldRing.width;
      final statusText = find.textContaining('Offline · searching the list on this phone');
      expect(statusText, findsOneWidget);

      // Unpinned: the list at its top, the status line above the box.
      final status = tester.getRect(statusText);
      debugPrint('6a $name: status words "${tester.widget<Text>(statusText).data}"');
      for (final (what, f) in [
        ('demo banner', find.textContaining('Demo data only')),
        ('app bar', find.byType(AppBar)),
        ('New patient', find.text('New patient')),
        ('navigation bar', find.byType(NavigationBar)),
      ]) {
        debugPrint('6a $name: $what ${f.evaluate().isEmpty ? 'none' : tester.getRect(f.first)}');
      }
      var edge = edgeOf(tester);
      var label = tester.getRect(find.descendant(of: search, matching: find.textContaining('Search by name')));
      var head = tester.getRect(header);
      final list = listRect(tester);
      debugPrint(
        '6a $name, unpinned: list $list, status $status, header $head, box $edge, label $label, '
        'ring top ${edge.top - reach}',
      );
      if (label.top < status.bottom) problems.add('unpinned: the label overlaps the status line');
      if (edge.top - reach < status.bottom) problems.add('unpinned: the ring overlaps the status line');
      if (edge.top - reach < list.top) problems.add('unpinned: the ring’s top is above the list’s top');
      if (edge.bottom + reach > list.bottom) {
        problems.add(
          'unpinned: the focused box and its ring end at ${(edge.bottom + reach).toStringAsFixed(1)}, '
          'past the list’s end at ${list.bottom}',
        );
      }
      if (edge.bottom > list.bottom) {
        // The ring's left side, just above the list's end and past it.
        final above = await colorAt(tester, Offset(edge.left - 3, list.bottom - 3));
        final past = await colorAt(tester, Offset(edge.left - 3, (list.bottom + edge.bottom) / 2));
        final bar = find.ancestor(of: find.text('New patient'), matching: find.byType(ButtonStyleButton));
        debugPrint(
          '6a $name, unpinned: ring left side 3 px above the list’s end ${hex(above)}, past it ${hex(past)}; '
          'the New patient button ${bar.evaluate().isEmpty ? 'none' : tester.getRect(bar.first)}',
        );
      }
      final leftAt = await colorAt(tester, Offset(edge.left - 3, edge.center.dy));
      // Sampled left of the New patient button, whose fill is the ring's colour.
      final bottomAt = await colorAt(tester, Offset(edge.left + 16, edge.bottom + 3));
      debugPrint('6a $name, unpinned: ring left ${hex(leftAt)}, ring bottom ${hex(bottomAt)}');
      if (hex(leftAt) != hex(colors.focusRing)) problems.add('unpinned: ring left side not shown');
      if (hex(bottomAt) != hex(colors.focusRing)) problems.add('unpinned: ring bottom side not shown');

      // Pinned: the results scrolled under it, then a key.
      await tester.drag(find.byType(CustomScrollView).first, const Offset(0, -500));
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect(FocusManager.instance.highlightMode, FocusHighlightMode.traditional);
      edge = edgeOf(tester);
      label = tester.getRect(find.descendant(of: search, matching: find.textContaining('Search by name')));
      head = tester.getRect(header);
      final pinnedList = listRect(tester);
      debugPrint(
        '6a $name, pinned: list $pinnedList, header $head, box $edge, label $label, ring top ${edge.top - reach}, '
        'ring bottom ${edge.bottom + reach}',
      );
      if ((head.top - pinnedList.top).abs() > 0.5) problems.add('pinned: the header is not at the list’s top');
      if (edge.top - reach < pinnedList.top) problems.add('pinned: the ring’s top is cut by the list’s top');
      if (label.top < pinnedList.top) problems.add('pinned: the label is cut by the list’s top');
      if (edge.bottom + reach > head.bottom) problems.add('pinned: the ring’s bottom is below the header');
      final pLeft = await colorAt(tester, Offset(edge.left - 3, edge.center.dy));
      final pBottom = await colorAt(tester, Offset(edge.left + 16, edge.bottom + 3));
      debugPrint('6a $name, pinned: ring left ${hex(pLeft)}, ring bottom ${hex(pBottom)}');
      if (hex(pLeft) != hex(colors.focusRing)) problems.add('pinned: ring left side not shown');
      if (hex(pBottom) != hex(colors.focusRing)) problems.add('pinned: ring bottom side not shown');
      expect(problems, isEmpty);
    });
  }

  testWidgets('item 6 b: Shift+Tab up the results under the pinned box: each row it stops on is shown below the box', (
    tester,
  ) async {
    await offlineResults(tester);
    await tester.drag(find.byType(CustomScrollView).first, const Offset(0, -900));
    await tester.pumpAndSettle();
    // A key, then Tab from the search box down into the results.
    await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
    await tester.pumpAndSettle();
    final problems = <String>[];
    Rect? rowRect() {
      final e = FocusManager.instance.primaryFocus?.context;
      if (e == null) return null;
      Rect? r;
      if (e.widget is PatientRow) r = tester.getRect(find.byWidget(e.widget));
      e.visitAncestorElements((a) {
        if (a.widget is PatientRow) {
          final box = a.renderObject! as RenderBox;
          r = MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);
          return false;
        }
        return true;
      });
      return r;
    }

    String words() {
      final e = FocusManager.instance.primaryFocus?.context;
      final w = <String>[];
      void collect(Element x) {
        if (x.widget case RichText(:final text)) w.add(text.toPlainText());
        x.visitChildren(collect);
      }

      if (e != null) collect(e as Element);
      return w.take(2).join(' / ');
    }

    for (var i = 0; i < 4; i++) {
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pumpAndSettle();
      debugPrint('6b Tab $i: "${words()}" at ${rowRect()}, header ${tester.getRect(header)}');
    }
    for (var i = 0; i < 6; i++) {
      await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      final r = rowRect();
      final head = tester.getRect(header);
      debugPrint('6b Shift+Tab $i: "${words()}" at $r, header $head');
      if (r != null && r.top < head.bottom - 0.5) {
        final hidden = (head.bottom - r.top).clamp(0, r.height);
        final ringTop = await colorAt(tester, Offset(r.center.dx, head.bottom + 1));
        problems.add(
          'Shift+Tab $i stops on "${words()}" with ${hidden.toStringAsFixed(1)} of its ${r.height.toStringAsFixed(1)} px '
          'under the pinned box (just below the box: ${hex(ringTop)})',
        );
      }
    }
    expect(problems, isEmpty);
  });
}
