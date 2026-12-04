// IF-keep, step 1: a press from the keyboard whose refusal line goes in above the button, and a
// sync's notice above Save & Close on the summary. Prints where the focus ends, and TalkBack's node
// for the button before and after (its id and label), in Day, at 200% text and at 320 px. Not
// committed: copied into test/design to run.
import 'package:flutter/foundation.dart' show debugPrint;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/encounters/encounter_models.dart' show VisitKind;

import '../auth/fakes.dart';
import '../features/encounters/encounter_kit.dart';
import '../sync/fake_server.dart';
import 'tab_kit.dart';

Finder buttonOf(String label, {Finder? within}) {
  final words = within == null
      ? find.text(label, skipOffstage: false)
      : find.descendant(of: within, matching: find.text(label, skipOffstage: false), skipOffstage: false);
  return find.ancestor(of: words, matching: find.bySubtype<ButtonStyleButton>(skipOffstage: false));
}

String labelOf(SemanticsNode? n) => n == null ? '(gone)' : '"${n.label}"';

SemanticsNode? nodeById(WidgetTester tester, int id) {
  SemanticsNode? found;
  bool visit(SemanticsNode n) {
    if (n.id == id) {
      found = n;
      return false;
    }
    n.visitChildren(visit);
    return found == null;
  }

  final root = tester.binding.rootPipelineOwner.semanticsOwner?.rootSemanticsNode ??
      RendererBinding.instance.renderViews.first.owner?.semanticsOwner?.rootSemanticsNode;
  if (root != null) visit(root);
  return found;
}

Future<void> press(WidgetTester tester, String name, Finder button, {required Future<void> Function() act}) async {
  final before = tester.getSemantics(button.first);
  final id = before.id;
  final label = before.label;
  final focusBefore = focused();
  await act();
  final on = focusWithin(button);
  String after;
  if (button.evaluate().isEmpty) {
    after = 'button not built';
  } else {
    final n = tester.getSemantics(button.first);
    after = 'node ${n.id} "${n.label}"';
  }
  final old = nodeById(tester, id);
  debugPrint(
    'PROBE $name: focus before: $focusBefore; after: ${focused()}; on the button: $on; '
    'TalkBack before: node $id "$label"; after: $after; node $id now: ${labelOf(old)}',
  );
}

Future<void> enterKey(WidgetTester tester) async {
  await tester.sendKeyEvent(LogicalKeyboardKey.enter);
  await settle(tester);
}

void main() {
  for (final run in [runs.first, runs[3], runs[4]]) {
    final name = runName(run);

    testWidgets('probe: Choose a PIN, Save PIN pressed from the keyboard, the PINs differ ($name)', (tester) async {
      final handle = tester.ensureSemantics();
      usePhoneSize(tester);
      final h = AppHarness(theme: run.theme, permissions: FakeSyncServer.healthcareStaff.toList())..wall = fixtureNow;
      await tester.pumpWidget(h.build());
      await tester.pumpAndSettle();
      await enter(tester, 'Email', 'clinician@example.com');
      await enter(tester, 'Password', validPassword);
      await tapText(tester, 'Continue');
      await enter(tester, '6-digit code', validCode);
      await tapText(tester, 'Sign in');
      await enter(tester, 'New PIN', '482913');
      await enter(tester, 'Type it again', '482914');
      if (run.narrow) tester.view.physicalSize = const Size(960, 1920);
      if (run.scale != 1) {
        tester.platformDispatcher.textScaleFactorTestValue = run.scale;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      }
      await tester.pumpAndSettle();
      final save = buttonOf('Save PIN');
      await tabInto(tester, save);
      await press(tester, 'Save PIN ($name)', save, act: () => enterKey(tester));
      handle.dispose();
    });

    testWidgets('probe: Add problem pressed from the keyboard with no status ($name)', (tester) async {
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      final handle = tester.ensureSemantics();
      seedP1(h.server);
      await syncAndRefresh(tester, h);
      await go(tester, '/patients/$p1Id');
      h.server.offline = true;
      await tapOn(tester, find.text('Add problem'));
      await type(tester, 'problemTitle', 'Demo: cough');
      final add = find.widgetWithText(FilledButton, 'Add problem', skipOffstage: false);
      await tabInto(tester, add);
      await press(tester, 'Add problem ($name)', add, act: () => enterKey(tester));
      handle.dispose();
    });

    testWidgets('probe: the addendum sheet, Add addendum pressed from the keyboard, nothing written ($name)', (
      tester,
    ) async {
      final h = await signInToChart(tester, run: run);
      final handle = tester.ensureSemantics();
      final v = await finishedVisit(tester, h);
      await openVisitScreen(tester, v.visit);
      await tapOn(tester, find.bySemanticsLabel('Add addendum to General / primary care'));
      final add = buttonOf('Add addendum', within: find.byType(BottomSheet, skipOffstage: false));
      await tabInto(tester, add);
      // A frame between the press and the refusal, as a phone draws one.
      await press(tester, 'Add addendum ($name)', add, act: () async {
        await tester.sendKeyEvent(LogicalKeyboardKey.enter);
        await tester.pump();
        await settle(tester);
      });
      handle.dispose();
    });

    testWidgets('probe: the summary, a sync brings in a teammate’s change while the keyboard is on Save & Close '
        '($name)', (tester) async {
      final h = await signInToChart(tester, run: run);
      final handle = tester.ensureSemantics();
      final visit = startVisit(h, kind: VisitKind.nonMedical);
      final social = await chart(tester, h, visit, 'social_needs', {
        'needs.needs': ['food'],
      });
      h.server.offline = false;
      await syncAndRefresh(tester, h);
      await go(tester, '/encounters/$visit/summary');
      await expectShown(tester, find.text('Current needs: Food'));
      final close = find.widgetWithText(OutlinedButton, 'Save & Close', skipOffstage: false);
      await tabInto(tester, close);
      await press(tester, 'Save & Close, a sync ($name)', close, act: () async {
        h.server.serverEdit(social, 'data.needs.needs', ['housing'], by: blair);
        await syncAndRefresh(tester, h);
        await settle(tester);
      });
      debugPrint(
        'PROBE   notice shown: ${find.text('This note changed. Read it again.', skipOffstage: false).evaluate().length}',
      );
      handle.dispose();
    });
  }
}
