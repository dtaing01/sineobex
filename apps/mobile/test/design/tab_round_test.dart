// Tab's round of a page (verification of w2fix-r, V-R1; its question 2): Tab from a page's last stop
// comes round to its first (Shift+Tab from its first to its last), on screen and ringed, through the
// ring's own policy; a sheet or a dialog keeps the focus wherever its navigator is; a page with
// nothing to focus never holds it (verification of w2fix-r2, F3).
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:sineobex_field/design/theme.dart';
import 'package:sineobex_field/design/tokens.dart';
import 'package:sineobex_field/design/widgets/focus_ring.dart';
import 'package:sineobex_field/features/encounters/encounter_labels.dart' show noPatientRecords;

import '../features/encounters/encounter_kit.dart';
import 'tab_kit.dart';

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

/// A top-level page with no app bar: 30 buttons down a list with room round them, so the page's
/// first and last stops are its list's ends.
Future<void> listPage(WidgetTester tester) => routerPage(
  tester,
  Scaffold(
    body: ListView(
      padding: const EdgeInsets.all(FieldSpace.s4),
      children: [
        for (var i = 0; i < 30; i++)
          Padding(
            padding: const EdgeInsets.only(top: FieldSpace.s2),
            child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
          ),
      ],
    ),
  ),
);

/// Presses Tab (Shift+Tab when [back]) and says whether the app took the key.
Future<bool> tabTaken(WidgetTester tester, {bool back = false}) async {
  if (back) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
  final taken = await tester.sendKeyEvent(LogicalKeyboardKey.tab);
  if (back) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
  await tester.pumpAndSettle();
  return taken;
}

/// Presses Tab (Shift+Tab when [back]) seven times from where the focus is. Each press moves the
/// focus on, to a tab of the bottom bar, ringed: the tabs it meets, in order.
Future<List<String>> roundTheBar(WidgetTester tester, {bool back = false}) async {
  final met = <String>[];
  var at = FocusManager.instance.primaryFocus;
  for (var i = 1; i <= 7; i++) {
    await tab(tester, back: back);
    final now = FocusManager.instance.primaryFocus;
    expect(now, isNot(at), reason: 'press $i left the focus where it was, on ${focused()}');
    expect(focusWithin(find.byType(NavigationBar)), isTrue, reason: 'press $i rests on ${focused()}');
    expectRinged(tester, 'press $i');
    met.add(['Home', 'Patients', 'Start'].firstWhere((t) => focused().contains('/ $t'), orElse: focused));
    at = now;
  }
  return met;
}

void main() {
  group('the wrap at a page’s ends (V-R1)', () {
    testWidgets('the Patients tab: Tab from Start, the bar’s last stop, comes round to the page’s first, on screen', (
      tester,
    ) async {
      final h = await signIn(tester);
      await findPeople(tester, h);
      await tabUntil(tester, '/ Start');
      await tab(tester);
      expect(focusWithin(find.byType(NavigationBar)), isFalse, reason: focused());
      expectRinged(tester, 'Tab from Start');
    });

    testWidgets('New patient: Tab from Create patient comes round to its first stop, on screen', (tester) async {
      await newPatient(tester, runs.first);
      await tab(tester);
      final first = FocusManager.instance.primaryFocus;
      await tabUntil(tester, 'Create patient');
      await tab(tester);
      expect(FocusManager.instance.primaryFocus, first, reason: focused());
      expectRinged(tester, 'Tab from Create patient');
    });

    testWidgets('a note: Shift+Tab from its first stop comes round to its last, on screen', (tester) async {
      final h = await signInToChart(tester, run: runs.first);
      final note = await chart(tester, h, startVisit(h), 'sexual_reproductive');
      await openNote(tester, note);
      await tab(tester);
      final first = FocusManager.instance.primaryFocus;
      await tab(tester, back: true);
      expectRinged(tester, 'Shift+Tab from the first stop');
      // The stop Tab goes on from to the first is the last.
      await tab(tester);
      expect(FocusManager.instance.primaryFocus, first, reason: focused());
    });

    testWidgets('the Change flags sheet at 200% text: Tab from Reason comes round to its first stop, on screen', (
      tester,
    ) async {
      await flagsSheet(tester, runs[3]);
      await tab(tester);
      final first = focused();
      await tabUntil(tester, 'Reason', max: 20);
      await tab(tester);
      expect(focused(), first);
      expect(focusWithin(find.byType(BottomSheet)), isTrue);
      expectRinged(tester, 'Tab from Reason');
    });

    // Flutter's own wrap, from the scope above the ring, went to a page's first (last) stop without
    // scrolling to it. Where that stop is always on screen (an app bar's, a button below a list) the
    // app's pages hide it; a page whose first and last stops are its list's ends shows it.
    testWidgets('a page with no app bar: Tab from its last row comes round to its first, scrolled on screen', (
      tester,
    ) async {
      await listPage(tester);
      await tabUntil(tester, 'Demo: row 29');
      await tab(tester);
      expect(focused(), contains('"Demo: row 0"'));
      expectRinged(tester, 'Tab from the last row');
    });

    testWidgets('a page with no app bar: Shift+Tab from its first row comes round to its last, built and on screen', (
      tester,
    ) async {
      await listPage(tester);
      await tab(tester);
      expect(focused(), contains('"Demo: row 0"'));
      await tab(tester, back: true);
      expect(focused(), contains('"Demo: row 29"'));
      expectRinged(tester, 'Shift+Tab from the first row');
    });

    testWidgets('the Patients tab: Tab from New patient, the page’s last control, goes on to the bottom bar', (
      tester,
    ) async {
      final h = await signIn(tester);
      await findPeople(tester, h);
      await tabUntil(tester, 'New patient"');
      await tab(tester);
      expect(focused(), contains('/ Home'));
      expectRinged(tester, 'Tab from New patient');
      await tab(tester, back: true);
      expect(focused(), contains('New patient"'));
    });
  });

  // A role without patient records sees the Patients tab as a notice only: the page has nothing to
  // focus, so its stops are the bottom bar's. The wrap went to the page's own scope, and Tab and
  // Shift+Tab never moved again from there, with no ring and nothing shown focused (F3).
  group('a page with nothing to focus never holds Tab (F3)', () {
    Future<void> noticeOnly(WidgetTester tester) async {
      await signIn(tester, permissions: ['encounters.chart']);
      await openPatientsTab(tester);
      expect(find.text(noPatientRecords), findsOneWidget);
    }

    testWidgets('the Patients tab as a notice, opened by touch: Tab moves round the bottom bar at every press', (
      tester,
    ) async {
      await noticeOnly(tester);
      // Opened by touch, the tab leaves the focus on the page's own scope.
      expect(FocusManager.instance.primaryFocus, isA<FocusScopeNode>());
      expect(await roundTheBar(tester), ['Home', 'Patients', 'Start', 'Home', 'Patients', 'Start', 'Home']);
    });

    testWidgets('the Patients tab as a notice, opened by touch: Shift+Tab moves round the bottom bar at every press', (
      tester,
    ) async {
      await noticeOnly(tester);
      expect(FocusManager.instance.primaryFocus, isA<FocusScopeNode>());
      expect(await roundTheBar(tester, back: true), [
        'Start',
        'Patients',
        'Home',
        'Start',
        'Patients',
        'Home',
        'Start',
      ]);
    });

    testWidgets('the Patients tab as a notice: Tab from Home moves round the bottom bar at every press', (
      tester,
    ) async {
      await noticeOnly(tester);
      Focus.of(tester.element(find.descendant(of: find.byType(NavigationBar), matching: find.text('Home'))))
          .requestFocus();
      await tester.pumpAndSettle();
      expect(await roundTheBar(tester), ['Patients', 'Start', 'Home', 'Patients', 'Start', 'Home', 'Patients']);
    });

    testWidgets('the Patients tab as a notice: Shift+Tab from Start moves round the bottom bar at every press', (
      tester,
    ) async {
      await noticeOnly(tester);
      Focus.of(tester.element(find.descendant(of: find.byType(NavigationBar), matching: find.text('Start'))))
          .requestFocus();
      await tester.pumpAndSettle();
      expect(await roundTheBar(tester, back: true), [
        'Patients',
        'Home',
        'Start',
        'Patients',
        'Home',
        'Start',
        'Patients',
      ]);
    });

    // There is nowhere else to go: the key is left to the system, as Flutter leaves it at the end.
    testWidgets('a top-level page with nothing to focus: Tab and Shift+Tab leave the focus where it is, untaken', (
      tester,
    ) async {
      await routerPage(tester, const Scaffold(body: Center(child: Text('Demo: nothing to press'))));
      final at = FocusManager.instance.primaryFocus;
      expect(at, isA<FocusScopeNode>());
      for (final back in [false, true]) {
        expect(await tabTaken(tester, back: back), isFalse);
        expect(FocusManager.instance.primaryFocus, at);
      }
    });

    // A page that holds a page of its own with nothing in it, as the tab shell would with no bar: the
    // wrap passes over the inner page and finds nothing else.
    testWidgets(
      'a top-level page holding only a page with nothing to focus: Tab and Shift+Tab leave the focus where it is',
      (tester) async {
        await routerPage(
          tester,
          Scaffold(
            body: Navigator(
              onGenerateRoute: (_) =>
                  MaterialPageRoute<void>(builder: (_) => const Center(child: Text('Demo: nothing to press'))),
            ),
          ),
        );
        final inner = FocusManager.instance.primaryFocus;
        expect(inner, isA<FocusScopeNode>());
        expect(inner?.enclosingScope?.enclosingScope, isNot(FocusManager.instance.rootScope));
        for (final back in [false, true]) {
          expect(await tabTaken(tester, back: back), isFalse);
          expect(tester.takeException(), isNull);
          expect(FocusManager.instance.primaryFocus, inner);
        }
      },
    );

    // Where Tab goes past a page with nothing to focus, or on from one, can't be seen before the
    // lists are built (verification of w2fix-r2, F2): the list below, scrolled down, holds its first
    // row unbuilt.
    testWidgets(
      'a page with nothing to focus above a long list scrolled down: Tab past it, or on from it, comes to the '
      'list’s first row, on screen',
      (tester) async {
        await routerPage(
          tester,
          Scaffold(
            body: Column(
              children: [
                OutlinedButton(onPressed: () {}, child: const Text('Demo: above')),
                SizedBox(
                  height: 48,
                  child: Navigator(
                    onGenerateRoute: (_) =>
                        MaterialPageRoute<void>(builder: (_) => const Text('Demo: nothing to press')),
                  ),
                ),
                Expanded(
                  child: ListView(
                    children: [
                      for (var i = 0; i < 30; i++)
                        Padding(
                          padding: const EdgeInsets.all(FieldSpace.s2),
                          child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
        final inner = FocusManager.instance.primaryFocus;
        expect(inner, isA<FocusScopeNode>(), reason: 'the inner page’s scope has the focus as it opens');
        final list = tester.state<ScrollableState>(find.byType(Scrollable)).position;
        for (final from in ['the button above', 'the inner page']) {
          list.jumpTo(list.maxScrollExtent / 2);
          if (from == 'the button above') {
            Focus.of(tester.element(find.text('Demo: above'))).requestFocus();
          } else {
            inner!.requestFocus();
          }
          await tester.pumpAndSettle();
          expect(find.text('Demo: row 0', skipOffstage: false), findsNothing, reason: 'the first row isn’t built');
          await tab(tester);
          expect(focused(), contains('Demo: row 0'), reason: 'Tab from $from');
          expectRinged(tester, 'the first row, from $from');
        }
      },
    );

    testWidgets('a dialog with nothing to focus: Tab and Shift+Tab keep the focus in it, untaken', (tester) async {
      await routerPage(
        tester,
        Scaffold(
          body: Center(
            child: Builder(
              builder: (context) => OutlinedButton(
                onPressed: () => showDialog<void>(
                  context: context,
                  builder: (_) => const AlertDialog(content: Text('Demo: nothing to press')),
                ),
                child: const Text('Demo: open'),
              ),
            ),
          ),
        ),
      );
      final page = FocusManager.instance.primaryFocus;
      await tester.tap(find.text('Demo: open'));
      await tester.pumpAndSettle();
      // The dialog's own scope.
      final at = FocusManager.instance.primaryFocus;
      expect(at, isA<FocusScopeNode>());
      expect(at, isNot(page));
      for (final back in [false, true]) {
        expect(await tabTaken(tester, back: back), isFalse);
        expect(FocusManager.instance.primaryFocus, at);
      }
    });
  });

  group('a sheet keeps the focus (question 2)', () {
    testWidgets('the Born sheet on the shell’s navigator: Tab and Shift+Tab come round inside it, never to the bar', (
      tester,
    ) async {
      final h = await signIn(tester);
      seedP1(h.server);
      await syncAndRefresh(tester, h);
      h.server.offline = true;
      await openPatientsTab(tester);
      await tapOn(tester, find.widgetWithText(ActionChip, 'Born'));
      // A year read back, so the sheet holds more than its field.
      await tester.enterText(find.byKey(const ValueKey('phi.born')), '03/07/1946');
      await tester.pump(const Duration(milliseconds: 900));
      await settle(tester);
      final sheet = find.byType(BottomSheet);
      final stops = <String>[];
      for (var i = 0; i < 8; i++) {
        await tab(tester);
        expect(focusWithin(sheet), isTrue, reason: 'Tab ${i + 1} left the sheet for ${focused()}');
        if (stops.isNotEmpty && focused() == stops.first) break;
        stops.add(focused());
      }
      expect(stops.length, greaterThan(1), reason: 'the sheet has more than one stop: $stops');
      expect(focused(), stops.first, reason: 'Tab from the sheet’s last stop comes round to its first');
      await tab(tester, back: true);
      expect(focused(), stops.last, reason: 'Shift+Tab from its first stop comes round to its last');
      for (var i = 0; i < stops.length; i++) {
        await tab(tester, back: true);
        expect(focusWithin(sheet), isTrue, reason: 'Shift+Tab left the sheet for ${focused()}');
      }
    });
  });
}
