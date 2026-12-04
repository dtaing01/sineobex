// Review B's survey of the ring on the control kinds focus_ring_test.dart doesn't cover. Not
// committed: each stop's ring is checked whole (each side's band in the ring's colour) and at 3:1
// against what lies just outside and just inside it.
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/tokens.dart';

import '../features/patients/patient_kit.dart';
import 'focus_ring_test.dart' show colorAt, hex, pumpPage, ringPainter;

double _lum(Color c) {
  double ch(double v) => v <= 0.04045 ? v / 12.92 : math.pow((v + 0.055) / 1.055, 2.4).toDouble();
  return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
}

double contrast(Color a, Color b) {
  final x = _lum(a), y = _lum(b);
  return (math.max(x, y) + 0.05) / (math.min(x, y) + 0.05);
}

/// The ring the root drew in the last frame: its outer and inner edges and colour, or null.
(RRect, RRect, Color)? drawnRing(WidgetTester tester) {
  (RRect, RRect, Color)? got;
  final pattern = paints
    ..something((method, args) {
      if (method != #drawDRRect) return false;
      got = (args[0] as RRect, args[1] as RRect, (args[2] as Paint).color);
      return true;
    });
  return (pattern as Matcher).matches(ringPainter(tester), <dynamic, dynamic>{}) ? got : null;
}

/// What the focused node is, in words.
String stopName() {
  final e = FocusManager.instance.primaryFocus?.context;
  if (e == null) return 'none';
  final words = <String>[];
  void collect(Element x) {
    if (x.widget case RichText(:final text)) words.add(text.toPlainText());
    x.visitChildren(collect);
  }

  collect(e as Element);
  String? kind;
  e.visitAncestorElements((a) {
    final t = a.widget.runtimeType.toString();
    if (const [
      'IconButton',
      'DropdownButtonFormField<String>',
      'ExpansionTile',
      'FilterChip',
      'PopupMenuButton<String>',
      'PopupMenuItem<String>',
      'ListTile',
      'OutlinedButton',
      'BackButton',
      'TextButton',
      'TextField',
      'NavigationDestination',
    ].contains(t)) {
      kind = t;
      return false;
    }
    return true;
  });
  return '${kind ?? e.widget.runtimeType} "${words.take(2).join(' / ')}"';
}

/// Checks the ring round the focused control: each side's band in the ring's colour, and 3:1 or
/// more against what lies just beyond it or just within it. Returns the problems found, in words.
Future<List<String>> checkRing(WidgetTester tester, String where) async {
  final ring = drawnRing(tester);
  final name = stopName();
  if (ring == null) {
    debugPrint('$where: $name: no ring drawn by the root');
    return [];
  }
  final (outer, inner, color) = ring;
  final problems = <String>[];
  // For each side: a point on its band, one just beyond it and one just within it. An inside ring is
  // drawn over the control's own surface, so what lies within it is what its pixels changed from
  // (WCAG 2.4.13's measure); what lies beyond it is outside the control (a menu's edge, a scrim).
  final sides = <String, (Offset, Offset, Offset)>{
    'left': (
      Offset((outer.left + inner.left) / 2, outer.center.dy),
      Offset(outer.left - 1, outer.center.dy),
      Offset(inner.left + 1, outer.center.dy),
    ),
    'right': (
      Offset((outer.right + inner.right) / 2 - 0.01, outer.center.dy),
      Offset(outer.right + 0.5, outer.center.dy),
      Offset(inner.right - 1.5, outer.center.dy),
    ),
    'top': (
      Offset(outer.center.dx, (outer.top + inner.top) / 2),
      Offset(outer.center.dx, outer.top - 1),
      Offset(outer.center.dx, inner.top + 1),
    ),
    'bottom': (
      Offset(outer.center.dx, (outer.bottom + inner.bottom) / 2 - 0.01),
      Offset(outer.center.dx, outer.bottom + 0.5),
      Offset(outer.center.dx, inner.bottom - 1.5),
    ),
  };
  final line = StringBuffer('$where: $name: ring ${outer.outerRect} r=${outer.tlRadiusX.toStringAsFixed(1)} '
      'in ${hex(color)};');
  final screen = tester.view.physicalSize / tester.view.devicePixelRatio;
  bool on(Offset o) => o.dx >= 0 && o.dy >= 0 && o.dx < screen.width && o.dy < screen.height;
  for (final MapEntry(key: side, value: (band, beyond, within)) in sides.entries) {
    if (!on(band)) {
      line.write(' $side off the screen');
      problems.add('$where: $name: the ring’s $side side is off the screen');
      continue;
    }
    final at = await colorAt(tester, band);
    final out = on(beyond) ? await colorAt(tester, beyond) : color;
    final kOut = on(beyond) ? contrast(color, out) : double.infinity;
    final inn = await colorAt(tester, within);
    final kIn = contrast(color, inn);
    line.write(
      ' $side ${hex(at) == hex(color) ? 'shown' : 'NOT SHOWN (${hex(at)})'} '
      '${kOut.toStringAsFixed(2)}:1 beyond, ${kIn.toStringAsFixed(2)}:1 within;',
    );
    if (hex(at) != hex(color)) problems.add('$where: $name: the ring’s $side side is not shown (${hex(at)})');
    if (math.max(kOut, kIn) < 3) {
      problems.add(
        '$where: $name: the ring’s $side side at ${kOut.toStringAsFixed(2)}:1 on ${hex(out)} beyond and '
        '${kIn.toStringAsFixed(2)}:1 on ${hex(inn)} within',
      );
    }
  }
  debugPrint(line.toString());
  return problems;
}

class Kinds extends StatefulWidget {
  const Kinds({super.key});

  @override
  State<Kinds> createState() => _KindsState();
}

class _KindsState extends State<Kinds> {
  String? _language;
  final _chips = {'Demo: chosen'};

  @override
  Widget build(BuildContext context) {
    const gap = SizedBox(height: FieldSpace.s3);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Demo: kinds'),
        actions: [IconButton(tooltip: 'Demo: more', onPressed: () {}, icon: const Icon(Icons.more_vert))],
      ),
      body: ListView(
        padding: const EdgeInsets.all(FieldSpace.s4),
        children: [
          DropdownButtonFormField<String>(
            initialValue: _language,
            decoration: const InputDecoration(labelText: 'Demo: language'),
            items: const [
              DropdownMenuItem(value: 'a', child: Text('Demo: first')),
              DropdownMenuItem(value: 'b', child: Text('Demo: second')),
            ],
            onChanged: (v) => setState(() => _language = v),
          ),
          gap,
          const ExpansionTile(
            title: Text('Demo: section'),
            children: [ListTile(title: Text('Demo: inside the section'))],
          ),
          gap,
          Wrap(
            spacing: FieldSpace.s2,
            runSpacing: FieldSpace.s2,
            children: [
              for (final c in ['Demo: chosen', 'Demo: other'])
                FilterChip(
                  label: Text(c),
                  selected: _chips.contains(c),
                  onSelected: (on) => setState(() => on ? _chips.add(c) : _chips.remove(c)),
                ),
            ],
          ),
          gap,
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: PopupMenuButton<String>(
              tooltip: 'Demo: menu',
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'a', child: Text('Demo: first item')),
                PopupMenuItem(value: 'b', child: Text('Demo: last item')),
              ],
            ),
          ),
          gap,
          Builder(
            builder: (context) => OutlinedButton(
              onPressed: () => showModalBottomSheet<void>(
                context: context,
                builder: (context) => Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ListTile(title: const Text('Demo: sheet first'), onTap: () {}),
                    ListTile(title: const Text('Demo: sheet last'), onTap: () {}),
                  ],
                ),
              ),
              child: const Text('Demo: open a sheet'),
            ),
          ),
        ],
      ),
    );
  }
}

void main() {
  for (final run in runs.take(3)) {
    testWidgets('survey: every Tab stop of the uncovered kinds, ${runName(run)}', (tester) async {
      await pumpPage(tester, run, const Kinds());
      final problems = <String>[];
      final seen = <String>{};
      for (var i = 0; i < 12; i++) {
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.pumpAndSettle();
        final name = stopName();
        if (!seen.add(name)) break;
        problems.addAll(await checkRing(tester, 'Tab $i'));
      }
      // The section open: its header again, and the row inside.
      await tester.tap(find.text('Demo: section'));
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pumpAndSettle();
      problems.addAll(await checkRing(tester, 'section open, Tab'));
      // The menu: open it from the keyboard, then each item.
      await tester.tap(find.byTooltip('Demo: menu'));
      await tester.pumpAndSettle();
      for (var i = 0; i < 3; i++) {
        await tester.sendKeyEvent(LogicalKeyboardKey.arrowDown);
        await tester.pumpAndSettle();
        problems.addAll(await checkRing(tester, 'menu, Down $i'));
      }
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      // The sheet: each row.
      await tester.tap(find.text('Demo: open a sheet'));
      await tester.pumpAndSettle();
      for (var i = 0; i < 3; i++) {
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.pumpAndSettle();
        problems.addAll(await checkRing(tester, 'sheet, Tab $i'));
      }
      expect(problems, isEmpty);
    });
  }
}
