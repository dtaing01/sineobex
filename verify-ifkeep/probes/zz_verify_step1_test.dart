// Verification of IF-keep, step 1: a press from the keyboard (or a sync) puts a line in above the
// control the keyboard is on. Prints, per screen and size, where the focus is before and after,
// whether it is on the control, whether it shows ringed, and TalkBack's node for the control before
// and after (its id and label). Run at the unit's base and head; copied into test/design to run.
import 'package:flutter/foundation.dart' show debugPrint;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/encounters/encounter_models.dart' show VisitKind;
import 'package:sineobex_field/sync/entities.dart' show entityProblem;

import '../auth/fakes.dart';
import '../features/encounters/encounter_kit.dart';
import '../sync/fake_server.dart';
import 'tab_kit.dart';

Finder buttonOf(String label) => find.ancestor(
  of: find.text(label, skipOffstage: false),
  matching: find.bySubtype<ButtonStyleButton>(skipOffstage: false),
);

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

String ringed(WidgetTester tester, String what) {
  try {
    if (FocusManager.instance.primaryFocus == null) return 'no focus';
    expectRinged(tester, what);
    return 'ringed';
  } on TestFailure catch (e) {
    return 'NOT ringed (${e.message?.split('\n').where((l) => l.trim().isNotEmpty).take(3).join(' | ')})';
  } catch (e) {
    return 'NOT ringed ($e)';
  }
}

Future<void> press(WidgetTester tester, String name, Finder button, {required Future<void> Function() act}) async {
  final before = tester.getSemantics(button.first);
  final id = before.id;
  final label = before.label;
  final node = FocusManager.instance.primaryFocus;
  final focusBefore = focused();
  await act();
  final on = focusWithin(button);
  String after;
  if (button.evaluate().isEmpty) {
    after = 'button not built';
  } else {
    try {
      final n = tester.getSemantics(button.first);
      after = 'node ${n.id} "${n.label}"';
    } catch (e) {
      after = 'no node ($e)';
    }
  }
  final old = nodeById(tester, id);
  debugPrint(
    'PROBE $name: focus before: $focusBefore; after: ${focused()}; same node: '
    '${identical(node, FocusManager.instance.primaryFocus)}; on the control: $on; ${ringed(tester, name)}; '
    'TalkBack before: node $id "$label"; after: $after; node $id now: ${old == null ? '(gone)' : '"${old.label}"'}',
  );
}

Future<void> enterKey(WidgetTester tester) async {
  await tester.sendKeyEvent(LogicalKeyboardKey.enter);
  await settle(tester);
}

Future<void> sizeTo(WidgetTester tester, Run run) async {
  if (run.narrow) tester.view.physicalSize = const Size(960, 1920);
  if (run.scale != 1) {
    tester.platformDispatcher.textScaleFactorTestValue = run.scale;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  }
  await tester.pumpAndSettle();
}

Future<AppHarness> toPin(WidgetTester tester, Run run) async {
  usePhoneSize(tester);
  final h = AppHarness(theme: run.theme, permissions: FakeSyncServer.healthcareStaff.toList())..wall = fixtureNow;
  await tester.pumpWidget(h.build());
  await tester.pumpAndSettle();
  await enter(tester, 'Email', 'clinician@example.com');
  await enter(tester, 'Password', validPassword);
  await tapText(tester, 'Continue');
  await enter(tester, '6-digit code', validCode);
  await tapText(tester, 'Sign in');
  return h;
}

void main() {
  for (final run in [runs.first, runs[3], runs[4]]) {
    final name = runName(run);

    testWidgets('v1 Choose a PIN: Save PIN, the PINs differ ($name)', (tester) async {
      final handle = tester.ensureSemantics();
      await toPin(tester, run);
      await enter(tester, 'New PIN', '482913');
      await enter(tester, 'Type it again', '482914');
      await sizeTo(tester, run);
      final save = buttonOf('Save PIN');
      await tabInto(tester, save);
      await press(tester, 'PIN Save PIN ($name)', save, act: () => enterKey(tester));
      handle.dispose();
    });

    testWidgets('v1 Sign in: Continue, nothing typed ($name)', (tester) async {
      final handle = tester.ensureSemantics();
      usePhoneSize(tester);
      await tester.pumpWidget(AppHarness(theme: run.theme).build());
      await sizeTo(tester, run);
      final go = buttonOf('Continue');
      await tabInto(tester, go);
      await press(tester, 'SIGNIN Continue ($name)', go, act: () => enterKey(tester));
      handle.dispose();
    });

    testWidgets('v1 Unlock: Unlock, no PIN typed ($name)', (tester) async {
      final handle = tester.ensureSemantics();
      await toPin(tester, run);
      await enter(tester, 'New PIN', '482913');
      await enter(tester, 'Type it again', '482913');
      await tapText(tester, 'Save PIN');
      await tapText(tester, 'Lock now');
      expect(find.text('Welcome back, Jordan'), findsOneWidget);
      await sizeTo(tester, run);
      final unlock = buttonOf('Unlock');
      await tabInto(tester, unlock);
      await press(tester, 'UNLOCK Unlock ($name)', unlock, act: () => enterKey(tester));
      debugPrint('PROBE   UNLOCK line shown: ${find.text('Enter your PIN.').evaluate().length}');
      handle.dispose();
    });

    testWidgets('v1 Add problem: Add with no status ($name)', (tester) async {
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
      await press(tester, 'ADDPROBLEM Add problem ($name)', add, act: () => enterKey(tester));
      handle.dispose();
    });

    for (final which in ['Save & Close', 'Add referral']) {
      testWidgets('v1 Summary: a sync brings a teammate’s change, keyboard on $which ($name)', (tester) async {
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
        final control = buttonOf(which);
        await tabInto(tester, control);
        await press(tester, 'SUMMARY $which, a sync ($name)', control, act: () async {
          h.server.serverEdit(social, 'data.needs.needs', ['housing'], by: blair);
          await syncAndRefresh(tester, h);
          await settle(tester);
        });
        debugPrint(
          'PROBE   SUMMARY notice shown: '
          '${find.text('This note changed. Read it again.', skipOffstage: false).evaluate().length}',
        );
        handle.dispose();
      });
    }
  }

  testWidgets('v1 Problem: the person’s own Move to Ongoing, from the keyboard', (tester) async {
    final handle = tester.ensureSemantics();
    final h = await signIn(tester);
    seedP1(h.server);
    h.server.seed(entityProblem, {'patientId': p1Id, 'title': 'Demo: cough', 'status': 'new'});
    await syncAndRefresh(tester, h);
    await go(tester, '/patients/$p1Id');
    await tapOn(tester, find.bySemanticsLabel(RegExp(r'^Demo: cough, New')));
    final ongoing = find.bySemanticsLabel('Move to Ongoing');
    await tabInto(tester, ongoing);
    final id = tester.getSemantics(ongoing).id;
    final before = focused();
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await settle(tester);
    final old = nodeById(tester, id);
    debugPrint(
      'PROBE OWNMOVE before: $before; after: ${focused()}; in the app bar: ${focusWithin(find.byType(AppBar))}; '
      'on Move to Resolved: ${focusWithin(find.bySemanticsLabel('Move to Resolved'))}; ${ringed(tester, 'own move')}; '
      'node $id now: ${old == null ? '(gone)' : '"${old.label}"'}; '
      'current: ${find.bySemanticsLabel('Ongoing, current status').evaluate().length}',
    );
    // A second Enter: where it goes.
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await settle(tester);
    debugPrint(
      'PROBE OWNMOVE second Enter: focus ${focused()}; problem screen still shown: '
      '${find.bySemanticsLabel(RegExp('Ongoing, current status')).evaluate().length}; '
      'dialog: ${find.byType(AlertDialog).evaluate().length}',
    );
    handle.dispose();
  });
}
