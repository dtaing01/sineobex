// Verify R (w2fix-r): is every Tab and Shift+Tab stop on screen, round a whole cycle, the wrap at a
// page's ends included? Run at 477e289 and at the head. Not committed.
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import '../features/encounters/encounter_kit.dart';
import 'verify_r_order_test.dart' show describe, findPeopleHere;

Rect globalOf(RenderBox box) => MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);

/// How much of the focused control shows: the share of its box inside every list round it and the
/// screen.
(double, Rect) shown(WidgetTester tester) {
  final node = FocusManager.instance.primaryFocus!;
  final box = node.context!.findRenderObject()! as RenderBox;
  final rect = globalOf(box);
  final size = tester.view.physicalSize / tester.view.devicePixelRatio;
  var visible = Offset.zero & size;
  RenderObject? at = box;
  while (at != null) {
    final viewport = RenderAbstractViewport.maybeOf(at);
    if (viewport == null) break;
    visible = visible.intersect(globalOf(viewport as RenderBox));
    at = (viewport as RenderObject).parent;
  }
  final cut = rect.intersect(visible);
  final area = rect.width * rect.height;
  final share = (cut.width <= 0 || cut.height <= 0 || area == 0) ? 0.0 : (cut.width * cut.height) / area;
  return (share, rect);
}

String r(Rect x) =>
    '${x.left.toStringAsFixed(0)},${x.top.toStringAsFixed(1)}-${x.right.toStringAsFixed(0)},${x.bottom.toStringAsFixed(1)}';

Future<void> cycle(WidgetTester tester, String screen, {bool back = false, int max = 140}) async {
  FocusNode? first;
  var previous = describe(FocusManager.instance.primaryFocus);
  var off = 0;
  for (var i = 0; i < max; i++) {
    if (back) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    if (back) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
    await tester.pumpAndSettle();
    final node = FocusManager.instance.primaryFocus;
    final d = describe(node);
    final (share, rect) = shown(tester);
    if (share < 0.99) {
      off++;
      debugPrint(
        'ONSCREEN $screen${back ? ' back' : ''} $i: ${(share * 100).toStringAsFixed(0)}% shown at ${r(rect)}: '
        '${d.substring(0, math.min(d.length, 70))}  (from: ${previous.substring(0, math.min(previous.length, 50))})',
      );
    }
    previous = d;
    if (node == first) break;
    first ??= node;
  }
  debugPrint('ONSCREEN $screen${back ? ' back' : ''} done: $off stops not wholly shown');
}

void main() {
  for (final run in [runs[3], runs[4]]) {
  testWidgets('onscreen patients results ${runName(run)}', (tester) async {
    final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
    await findPeopleHere(tester, h);
    await cycle(tester, 'patients ${runName(run)}');
    await cycle(tester, 'patients ${runName(run)}', back: true);
  });

  testWidgets('onscreen new patient ${runName(run)}', (tester) async {
    final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
    seedP1(h.server);
    await syncAndRefresh(tester, h);
    h.server.offline = true;
    await openPatientsTab(tester);
    await tapOn(tester, find.widgetWithText(FilledButton, 'New patient'));
    await cycle(tester, 'new-patient ${runName(run)}');
    await cycle(tester, 'new-patient ${runName(run)}', back: true);
  });

  testWidgets('onscreen edit patient ${runName(run)}', (tester) async {
    final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
    seedP1(h.server);
    await syncAndRefresh(tester, h);
    await go(tester, '/patients/$p1Id');
    await tapOn(tester, find.widgetWithText(OutlinedButton, 'Edit'));
    await cycle(tester, 'edit-patient ${runName(run)}');
    await cycle(tester, 'edit-patient ${runName(run)}', back: true);
  });

  testWidgets('onscreen encounter ${runName(run)}', (tester) async {
    final h = await signInToChart(tester, run: run);
    final visit = startVisit(h);
    await chart(tester, h, visit, 'wound_care');
    await chart(tester, h, visit, 'sexual_reproductive');
    await openVisit(tester, visit);
    await cycle(tester, 'encounter ${runName(run)}');
    await cycle(tester, 'encounter ${runName(run)}', back: true);
  });

  testWidgets('onscreen wound care note ${runName(run)}', (tester) async {
    final h = await signInToChart(tester, run: run);
    final visit = startVisit(h);
    final note = await chart(tester, h, visit, 'wound_care');
    await openNote(tester, note);
    await cycle(tester, 'wound ${runName(run)}');
    await cycle(tester, 'wound ${runName(run)}', back: true);
  });

  testWidgets('onscreen srh note ${runName(run)}', (tester) async {
    final h = await signInToChart(tester, run: run);
    final visit = startVisit(h);
    final note = await chart(tester, h, visit, 'sexual_reproductive');
    await openNote(tester, note);
    await cycle(tester, 'srh ${runName(run)}');
    await cycle(tester, 'srh ${runName(run)}', back: true);
  });
  }
}
