// Verification of IF-keep: the Referrals sheet's form (left unkeyed), a busy refusal, a route closing
// at 200% text, and a Column changing at both ends round the focused control in a real bottom sheet.
// Copied into test/design to run at the unit's base and head.
import 'package:flutter/foundation.dart' show debugPrint;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/theme.dart';
import 'package:sineobex_field/design/widgets/focus_ring.dart';
import 'package:sineobex_field/design/widgets/form_bits.dart' show ErrorMessage, NoticeMessage;
import 'package:sineobex_field/features/patients/patient_widgets.dart' show WideButton;
import 'package:sineobex_field/sync/entities.dart' show entityProblem, entityReferral;

import '../auth/fakes.dart';
import '../features/encounters/encounter_kit.dart';
import 'tab_kit.dart';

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

Finder inSheet(Finder f) => find.descendant(of: find.byType(BottomSheet), matching: f);

void main() {
  const r1 = 'f0000000-0000-4000-8000-0000000000c1';
  const r3 = 'f0000000-0000-4000-8000-0000000000c3';
  final add = inSheet(find.widgetWithText(FilledButton, 'Add referral'));
  final details = find.byKey(const ValueKey('phi.referralDetails'));

  Future<FocusNode?> focusAdd(WidgetTester tester) async {
    await revealInSheet(tester, add);
    Focus.of(tester.element(find.descendant(of: add, matching: find.text('Add referral')))).requestFocus();
    await tester.pump();
    return FocusManager.instance.primaryFocus;
  }

  int referrals(AppHarness h) =>
      h.sync.store!.outbox().where((e) => e.entity == entityReferral && e.op == 'create').length;

  testWidgets('REF a second referral added from the keyboard: where the focus is', (tester) async {
    final handle = tester.ensureSemantics();
    final h = await signInToChart(tester);
    await go(tester, '/patients/$p1Id');
    await tapOn(tester, find.bySemanticsLabel('Add a referral'));
    for (final (i, words) in ['Demo: shelter intake', 'Demo: dental clinic', 'Demo: eye clinic'].indexed) {
      await revealInSheet(tester, details);
      await tester.enterText(details, words);
      await tester.pump();
      final before = await focusAdd(tester);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      debugPrint(
        'PROBE REF add ${i + 1}: referrals ${referrals(h)}; same focus node: '
        '${identical(FocusManager.instance.primaryFocus, before)}; on Add referral: ${focusWithin(add)}; '
        'focus: ${focused()}; ${FocusManager.instance.primaryFocus == null ? '' : ringed(tester, 'add ${i + 1}')}',
      );
    }
    handle.dispose();
  });

  testWidgets('REF details typed, a referral a sync brings goes in above the form', (tester) async {
    final handle = tester.ensureSemantics();
    final h = await signInToChart(tester);
    Map<String, Object?> listed(List<String> ids) => {
      'timeline': {
        'encounters': <Object?>[],
        'referrals': [
          for (final id in ids)
            referralSnapshot(id, p1Id, referredOn: '2026-10-1${ids.indexOf(id)}', details: 'Demo: clinic ${id.substring(34)}'),
        ],
      },
    };
    await cacheChart(tester, h, p1Id, listed([r1]));
    await go(tester, '/patients/$p1Id');
    await tapOn(tester, find.bySemanticsLabel('Add a referral'));
    await revealInSheet(tester, details);
    await tester.showKeyboard(details);
    await tester.enterText(details, 'Demo: typed before the sync');
    await tester.pump();
    final node = FocusManager.instance.primaryFocus;
    debugPrint('PROBE REF2 before: focus ${focused()}; details hold: "${tester.widget<EditableText>(find.descendant(of: details, matching: find.byType(EditableText), skipOffstage: false).first).controller.text}"');
    await cacheChart(tester, h, p1Id, listed([r3, r1]));
    h.encounters.changed();
    await settle(tester);
    final fields = find.descendant(of: find.byKey(const ValueKey('phi.referralDetails'), skipOffstage: false), matching: find.byType(EditableText), skipOffstage: false);
    debugPrint(
      'PROBE REF2 after: lines ${inSheet(find.textContaining('Demo: clinic', skipOffstage: false)).evaluate().length}; '
      'same focus node: ${identical(FocusManager.instance.primaryFocus, node)}; focus: ${focused()}; '
      'details hold: "${fields.evaluate().isEmpty ? '(no field)' : tester.widget<EditableText>(fields.first).controller.text}"',
    );
    handle.dispose();
  });

  testWidgets('BUSY Unlock with a wrong PIN, from the keyboard', (tester) async {
    final handle = tester.ensureSemantics();
    usePhoneSize(tester);
    final h = AppHarness();
    await tester.pumpWidget(h.build());
    await tester.pumpAndSettle();
    await enter(tester, 'Email', 'clinician@example.com');
    await enter(tester, 'Password', validPassword);
    await tapText(tester, 'Continue');
    await enter(tester, '6-digit code', validCode);
    await tapText(tester, 'Sign in');
    await enter(tester, 'New PIN', '482913');
    await enter(tester, 'Type it again', '482913');
    await tapText(tester, 'Save PIN');
    await tapText(tester, 'Lock now');
    await enter(tester, 'PIN', '000001');
    final unlock = find.widgetWithText(FilledButton, 'Unlock');
    await tabInto(tester, unlock);
    final node = FocusManager.instance.primaryFocus;
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await settle(tester);
    debugPrint(
      'PROBE BUSY unlock: refusal shown ${find.textContaining('Wrong PIN').evaluate().length}; same node: '
      '${identical(FocusManager.instance.primaryFocus, node)}; on Unlock: ${focusWithin(unlock)}; focus: ${focused()}',
    );
    handle.dispose();
  });

  for (final run in [runs.first, runs[3]]) {
    testWidgets('ROUTE Still has this? refused, from the keyboard (${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      seedP1(h.server);
      final cough = h.server.seed(entityProblem, {'patientId': p1Id, 'title': 'Demo: cough', 'status': 'ongoing'});
      h.server.serverEdit(cough, 'status', {'status': 'resolved', 'encounterId': null}, by: 'seed-user');
      await syncAndRefresh(tester, h);
      await go(tester, '/patients/$p1Id');
      await tapOn(tester, find.text('Resolved (1)'));
      await tapOn(tester, find.bySemanticsLabel(RegExp('^Demo: cough')));
      final control = find.bySemanticsLabel('Still has this?');
      await tabInto(tester, control);
      final node = FocusManager.instance.primaryFocus;
      final before = tester.getSemantics(control).id;
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      h.serverAhead = const Duration(hours: 2);
      await tester.runAsync(() => h.sync.checkClock(fresh: true));
      await settle(tester);
      final answer = find.widgetWithText(OutlinedButton, 'It came back (a new episode)');
      await tabInto(tester, answer);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      String node2;
      try {
        node2 = '${tester.getSemantics(control).id}';
      } catch (e) {
        node2 = '(none)';
      }
      debugPrint(
        'PROBE ROUTE Still has this? (${runName(run)}): same node: ${identical(FocusManager.instance.primaryFocus, node)}; '
        'on it: ${focusWithin(control)}; ${ringed(tester, 'Still has this?')}; TalkBack before $before after $node2',
      );
      handle.dispose();
    });
  }

  for (final keyed in [false, true]) {
    testWidgets('COLUMN a real bottom sheet, a line in above and another below the focused button at once '
        '(${keyed ? 'keyed' : 'unkeyed'})', (tester) async {
      usePhoneSize(tester);
      var above = false;
      var below = false;
      late StateSetter set;
      await tester.pumpWidget(
        MaterialApp(
          theme: buildFieldTheme(runs.first.theme),
          builder: (context, child) => FocusRing(child: child!),
          home: Scaffold(
            body: Builder(
              builder: (context) => Center(
                child: ElevatedButton(
                  onPressed: () => showModalBottomSheet<void>(
                    context: context,
                    builder: (_) => StatefulBuilder(
                      builder: (context, setState) {
                        set = setState;
                        return SafeArea(
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                const Text('Demo sheet'),
                                if (above) const NoticeMessage('Demo: a line said above'),
                                WideButton(
                                  key: keyed ? const ValueKey('demo.middle') : null,
                                  label: 'Demo middle',
                                  onPressed: () {},
                                ),
                                if (below) const ErrorMessage('Demo: a line said below'),
                                WideButton(label: 'Demo last', onPressed: () {}),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                  child: const Text('Open'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();
      final middle = find.ancestor(of: find.text('Demo middle'), matching: find.bySubtype<ButtonStyleButton>());
      await tabInto(tester, middle);
      final node = FocusManager.instance.primaryFocus;
      set(() {
        above = true;
        below = true;
      });
      await tester.pumpAndSettle();
      debugPrint(
        'PROBE COLUMN (${keyed ? 'keyed' : 'unkeyed'}): same node: ${identical(FocusManager.instance.primaryFocus, node)}; '
        'on middle: ${focusWithin(middle)}; focus: ${focused()}',
      );
    });
  }
}
