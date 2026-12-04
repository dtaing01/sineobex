// Tab's order (verification of w2fix-r, V-R2 and its question 5): Tab and Shift+Tab meet every stop
// of a page once a round, in an order that holds still however far the page is scrolled and whatever
// its lists have built: each scroll view's controls one unit in the page's reading order, the
// Patients tab's search box before its results, a page's last button after every control above it.
// A Tab between two stops in no list goes at once and builds no list, and every press is taken, in
// turn, however fast they come (verification of w2fix-r2, F2). Tab into a grid comes in among what it
// shows (F1), and a row taller than what its list shows shows its top, whichever way Tab came
// (question 1).
import 'dart:math' as math;

import 'package:flutter/gestures.dart' show PointerDeviceKind;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/tokens.dart';
import 'package:sineobex_field/encounters/encounter_api.dart' show SecondAct;
import 'package:sineobex_field/features/encounters/notes_to_finish_screen.dart' show notesToFinishLocation;
import 'package:sineobex_field/features/encounters/queue_screen.dart' show queueLocation;
import 'package:sineobex_field/features/patients/flag_sheet.dart' show changeFlagsAction;
import 'package:sineobex_field/features/patients/patient_row.dart';
import 'package:sineobex_field/features/presets/team_setup_screen.dart' show teamSetupLocation;
import 'package:sineobex_field/sync/entities.dart' show entityProblem;

import '../auth/fakes.dart' show validCode, validPassword;
import '../features/encounters/encounter_kit.dart';
import 'tab_kit.dart';

/// Presses Tab (Shift+Tab when [back]) as [tab] does, and finds that it threw nothing.
Future<void> press(WidgetTester tester, {bool back = false}) async {
  await tab(tester, back: back);
  expect(tester.takeException(), isNull, reason: '${back ? 'Shift+Tab' : 'Tab'} to ${focused()} threw');
}

/// Tab's round from the focused stop, as a screen tall enough for the whole page meets it: nothing
/// scrolled and no list with a child unbuilt, so nothing laid out past a list's edge. Each stop
/// once, then the stop it began on. The page is back at the phone's own size after.
Future<List<String>> roundOnTallScreen(WidgetTester tester) async {
  final phone = tester.view.physicalSize;
  tester.view.physicalSize = Size(phone.width, 30000 * tester.view.devicePixelRatio);
  await tester.pumpAndSettle();
  final start = FocusManager.instance.primaryFocus;
  final nodes = <FocusNode?>[];
  final stops = <String>[];
  while (nodes.length < 150 && (nodes.isEmpty || nodes.last != start)) {
    await press(tester);
    nodes.add(FocusManager.instance.primaryFocus);
    stops.add(focused());
  }
  expect(nodes.last, start, reason: 'Tab’s round on the whole page comes back where it began: $stops');
  expect(nodes.toSet(), hasLength(nodes.length), reason: 'and meets no stop twice: $stops');
  tester.view.physicalSize = phone;
  await tester.pumpAndSettle();
  return stops;
}

/// Tab's round and then Shift+Tab's at the phone's own size, from the focused stop: [round]'s stops
/// in its order (in reverse, back), each once, then the stop they began on.
Future<void> expectRounds(WidgetTester tester, List<String> round) async {
  final start = FocusManager.instance.primaryFocus;
  final forward = <String>[];
  for (var i = 0; i < round.length; i++) {
    await press(tester);
    forward.add(focused());
  }
  expect(forward, round, reason: 'Tab meets the page’s stops in its order');
  expect(FocusManager.instance.primaryFocus, start, reason: 'and comes back where it began');
  final back = <String>[];
  for (var i = 0; i < round.length; i++) {
    await press(tester, back: true);
    back.add(focused());
  }
  expect(back, [...round.reversed.skip(1), round.last], reason: 'Shift+Tab meets them in reverse');
  expect(FocusManager.instance.primaryFocus, start, reason: 'and comes back where it began');
}

/// From the focused stop, presses Tab until [words] are focused: each stop on the way, that one last.
Future<List<String>> stopsUntil(WidgetTester tester, String words) async {
  final stops = <String>[];
  while (stops.isEmpty || !stops.last.contains(words)) {
    if (stops.length == 150) fail('Tab never reached "$words": $stops');
    await tab(tester);
    stops.add(focused());
  }
  return stops;
}

/// From the focused stop, presses Tab until it comes back there: each stop on the way, that one last.
Future<List<String>> roundFrom(WidgetTester tester) async {
  final start = FocusManager.instance.primaryFocus;
  final stops = <String>[];
  do {
    if (stops.length == 150) fail('Tab never came back where it began: $stops');
    await tab(tester);
    stops.add(focused());
  } while (FocusManager.instance.primaryFocus != start);
  return stops;
}

/// Sends Tab (Shift+Tab when [back]) and draws no frame after it.
Future<void> sendTab(WidgetTester tester, {bool back = false}) async {
  if (back) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
  await tester.sendKeyEvent(LogicalKeyboardKey.tab);
  if (back) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
}

/// Sends a Tab for each of [backs] (Shift+Tab where true), with no frame between them, and lets the
/// page settle: each stop the focus came to, in turn.
Future<List<String>> inOneFrame(WidgetTester tester, List<bool> backs) async {
  final came = <String>[];
  var at = FocusManager.instance.primaryFocus;
  void moved() {
    if (FocusManager.instance.primaryFocus == at) return;
    at = FocusManager.instance.primaryFocus;
    came.add(focused());
  }

  FocusManager.instance.addListener(moved);
  try {
    for (final back in backs) {
      await sendTab(tester, back: back);
    }
    await tester.pumpAndSettle();
  } finally {
    FocusManager.instance.removeListener(moved);
  }
  return came;
}

/// The Patients tab's result rows built now.
int builtRows() => find.byType(PatientRow, skipOffstage: false).evaluate().length;

/// P1's chart at [run], with [problems] more open problems than the fixture's: twelve push its
/// timeline past what the chart's list lays out on a 390 × 844 phone at 100% text, as the fixture's own
/// chart lies at 320 px or 200% text (verification of w2fix-r5, F4 and its question 3).
Future<void> openChart(WidgetTester tester, Run run, {int problems = 0}) async {
  final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
  seedP1(h.server);
  for (var i = 0; i < problems; i++) {
    h.server.seed(entityProblem, {'patientId': p1Id, 'title': 'Demo: problem $i', 'status': 'new'});
  }
  await syncAndRefresh(tester, h);
  await go(tester, '/patients/$p1Id');
}

/// Whether [node]'s control lies in a row its list keeps alive past what it lays out (a focused one, or
/// the chart's timeline): built, but with no place on the page.
bool keptPast(FocusNode node) {
  RenderObject? child = node.context!.findRenderObject();
  for (var p = child?.parent; p != null; child = p, p = p.parent) {
    if (p is RenderSliverMultiBoxAdaptor) return !p.paintsChild(child! as RenderBox);
  }
  return false;
}

/// Turns a mouse wheel over the screen's list by [by] px, as a person scrolls with the keyboard still
/// in use.
Future<void> wheel(WidgetTester tester, double by) async {
  final mouse = TestPointer(1, PointerDeviceKind.mouse);
  await tester.sendEventToBinding(mouse.hover(tester.getCenter(find.byType(Scrollable).first)));
  await tester.sendEventToBinding(mouse.scroll(Offset(0, by)));
  await tester.pumpAndSettle();
}

void main() {
  group('every stop once a round, both ways, at every run (V-R2)', () {
    for (final run in runs) {
      final name = runName(run);

      testWidgets('the Patients tab’s results ($name)', (tester) async {
        final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        await findPeople(tester, h);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });

      testWidgets('New patient ($name)', (tester) async {
        await newPatient(tester, run);
        await tab(tester);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });

      testWidgets('edit patient ($name)', (tester) async {
        final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        seedP1(h.server);
        await syncAndRefresh(tester, h);
        await go(tester, '/patients/$p1Id');
        await tapOn(tester, find.widgetWithText(OutlinedButton, 'Edit'));
        await tab(tester);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });

      testWidgets('the encounter screen ($name)', (tester) async {
        final h = await signInToChart(tester, run: run);
        final visit = startVisit(h);
        await chart(tester, h, visit, 'wound_care');
        await chart(tester, h, visit, 'sexual_reproductive');
        await openVisit(tester, visit);
        await tab(tester);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });

      testWidgets('the sexual and reproductive health note ($name)', (tester) async {
        final h = await signInToChart(tester, run: run);
        final note = await chart(tester, h, startVisit(h), 'sexual_reproductive');
        await openNote(tester, note);
        await tab(tester);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });

      // The phone's own round first, as the chart opens: the tall screen lays every chip of the
      // timeline out, so a round taken after it at 100% text never met the chips its list kept alive
      // and never laid out, where every press threw at w2fix-r5 (verification of w2fix-r6, V6-1).
      testWidgets('the patient chart, its timeline past what its list lays out ($name)', (tester) async {
        await openChart(tester, run, problems: 12);
        await press(tester);
        final start = FocusManager.instance.primaryFocus;
        final phone = <String>[];
        do {
          await press(tester);
          phone.add(focused());
        } while (phone.length < 80 && FocusManager.instance.primaryFocus != start);
        final tall = await roundOnTallScreen(tester);
        expect(phone, tall, reason: 'the phone’s round as the chart opens is the whole page’s');
        await expectRounds(tester, tall);
      });

      testWidgets('the Red flags note ($name)', (tester) async {
        final h = await signInToChart(tester, run: run);
        final visit = startVisit(h);
        // The app adds it with a medical note.
        await chart(tester, h, visit, 'general_primary_care', {'reason.concern': 'Demo: cough'});
        final note = noteOfType(h, visit, 'red_flags_disposition')!.id;
        await tester.runAsync(() => h.encounters.repository.openNote(note));
        await openNote(tester, note);
        await tab(tester);
        await expectRounds(tester, await roundOnTallScreen(tester));
      });
    }
  });

  // Every other screen a person reaches by keyboard, and the sheets with their own scroll view of stops,
  // that neither the group above nor w2fix-r2's Tab-order walk opened: neither opened the chart, where
  // every press threw (verification of w2fix-r5, F4). At the runs where their lists lay out fewest
  // rows: Day, 200% text and 320 px.
  group('every stop once a round, both ways, on every other screen (F4)', () {
    Future<AppHarness> p1(WidgetTester tester, Run run) async {
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      seedP1(h.server);
      await syncAndRefresh(tester, h);
      return h;
    }

    Future<String> charted(WidgetTester tester, AppHarness h) async {
      final visit = startVisit(h);
      await chart(tester, h, visit, 'general_primary_care', {'reason.concern': 'Demo: cough'});
      return visit;
    }

    // The sign-in steps, each reached as [signIn] goes through them and then put at the run's size and
    // text, as [signIn] puts the screens after them.
    Future<AppHarness> signingIn(WidgetTester tester, Run run, {int teams = 1}) async {
      usePhoneSize(tester);
      final h = AppHarness(theme: run.theme, teams: teams);
      await tester.pumpWidget(h.build());
      await tester.pumpAndSettle();
      await enter(tester, 'Email', 'clinician@example.com');
      await enter(tester, 'Password', validPassword);
      return h;
    }

    Future<void> atRun(WidgetTester tester, Run run) async {
      if (run.narrow) tester.view.physicalSize = const Size(960, 1920);
      if (run.scale != 1) {
        tester.platformDispatcher.textScaleFactorTestValue = run.scale;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      }
      await tester.pumpAndSettle();
    }

    Future<void> codeStep(WidgetTester tester, Run run) async {
      await signingIn(tester, run);
      await tapText(tester, 'Continue');
      await atRun(tester, run);
    }

    Future<void> pinStep(WidgetTester tester, Run run, {int teams = 1}) async {
      await signingIn(tester, run, teams: teams);
      await tapText(tester, 'Continue');
      await enter(tester, '6-digit code', validCode);
      await tapText(tester, 'Sign in');
      await atRun(tester, run);
    }

    Future<void> visitAsRead(WidgetTester tester, Run run) async {
      final h = await signInToChart(tester, run: run);
      await openVisitScreen(tester, (await finishedVisit(tester, h)).visit);
    }

    final screens = <String, Future<void> Function(WidgetTester tester, Run run)>{
      'the code step of signing in': codeStep,
      'setting up the authenticator': (tester, run) async {
        final h = await signingIn(tester, run);
        h.auth.enrolled = false;
        await tapText(tester, 'Continue');
        await atRun(tester, run);
      },
      'choosing a PIN': pinStep,
      'the team picker': (tester, run) async {
        final h = await signingIn(tester, run, teams: 2);
        await tapText(tester, 'Continue');
        await enter(tester, '6-digit code', validCode);
        await tapText(tester, 'Sign in');
        await enter(tester, 'New PIN', '482913');
        await enter(tester, 'Type it again', '482913');
        await tapText(tester, 'Save PIN');
        await tester.runAsync(h.sync.ready);
        await atRun(tester, run);
      },
      // From the bar: Home's cards lie in a list, the first built again once Tab has scrolled past it.
      // Not at 200% text, where the list lets the visit tiles go once Tab has scrolled past them and
      // builds them again empty, until the server answers anew: Shift+Tab from Team setup passes over
      // them to the bar (home_tiles.dart, which this test can't change).
      'Home, from the bar': (tester, run) async {
        await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        await tabInto(tester, find.widgetWithText(NavigationDestination, 'Home'));
      },
      'Needs attention': (tester, run) async {
        await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        await go(tester, '/attention');
      },
      'Team setup': (tester, run) async {
        await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        await go(tester, teamSetupLocation);
      },
      'the ID card': (tester, run) async {
        await p1(tester, run);
        await go(tester, '/patients/$p1Id/card');
      },
      'Add problem': (tester, run) async {
        await p1(tester, run);
        await go(tester, '/patients/$p1Id/problems/new');
      },
      'a problem': (tester, run) async {
        final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        seedP1(h.server);
        final cough = h.server.seed(entityProblem, {'patientId': p1Id, 'title': 'Demo: cough', 'status': 'new'});
        await syncAndRefresh(tester, h);
        await go(tester, '/patients/$p1Id/problems/$cough');
      },
      'New encounter': (tester, run) async {
        await p1(tester, run);
        await go(tester, '/encounters/new');
      },
      'New encounter, for a patient': (tester, run) async {
        await p1(tester, run);
        await go(tester, '/patients/$p1Id/encounters/new');
      },
      'Add a note': (tester, run) async {
        final h = await signInToChart(tester, run: run);
        await go(tester, '/encounters/${startVisit(h)}/note-types');
      },
      'the summary': (tester, run) async {
        final h = await signInToChart(tester, run: run);
        await go(tester, '/encounters/${await charted(tester, h)}/summary');
      },
      'the handoff': (tester, run) async {
        final h = await signInToChart(tester, run: run);
        await go(tester, '/encounters/${await charted(tester, h)}/handoff');
      },
      'the visit as read': visitAsRead,
      'a finished note as read': (tester, run) async {
        final h = await signInToChart(tester, run: run);
        await go(tester, '/notes/${(await finishedVisit(tester, h)).general}');
      },
      'Notes to finish': (tester, run) async {
        final h = await signInToChart(tester, run: run);
        await charted(tester, h);
        await go(tester, notesToFinishLocation);
      },
      for (final act in SecondAct.values)
        'the ${act.name} queue': (tester, run) async {
          await signInToChart(tester, run: run);
          await go(tester, queueLocation(act));
        },
      for (final (key, title) in [
        ('general_primary_care', 'General / primary care'),
        ('harm_reduction', 'Harm reduction'),
        ('outreach', 'Outreach'),
        ('psychological', 'Behavioral health'),
        ('quick_encounter', 'Quick encounter'),
        ('social_needs', 'Social needs'),
      ])
        'the $title note': (tester, run) async {
          final h = await signInToChart(tester, run: run);
          await openNote(tester, await chart(tester, h, startVisit(h), key));
        },
      'the Change flags sheet': flagsSheet,
      'the allergy sheet': (tester, run) async {
        await p1(tester, run);
        await go(tester, '/patients/$p1Id');
        await tapOn(tester, find.text('Add allergy'));
      },
      'the referrals sheet': (tester, run) async {
        await signInToChart(tester, run: run);
        await go(tester, '/patients/$p1Id');
        await tapOn(tester, find.bySemanticsLabel('Add a referral'));
      },
      'the correction sheet': (tester, run) async {
        await visitAsRead(tester, run);
        await tapOn(tester, find.bySemanticsLabel('Correct Chief concern'));
      },
      'the addendum sheet': (tester, run) async {
        await visitAsRead(tester, run);
        await tapOn(tester, find.bySemanticsLabel('Add addendum to General / primary care'));
      },
    };

    for (final run in [runs.first, runs[3], runs[4]]) {
      for (final MapEntry(key: screen, value: open) in screens.entries) {
        if (screen.startsWith('Home') && run.scale != 1) continue;
        testWidgets('$screen (${runName(run)})', (tester) async {
          final handle = tester.ensureSemantics();
          await open(tester, run);
          await press(tester);
          await expectRounds(tester, await roundOnTallScreen(tester));
          handle.dispose();
        });
      }
    }
  });

  testWidgets(
    'New patient: after the wrap, Tab comes back to the consent radios, the names and Date of birth (V-R2 a)',
    (tester) async {
      await newPatient(tester, runs.first);
      await tab(tester);
      final first = FocusManager.instance.primaryFocus;
      await stopsUntil(tester, 'Create patient');
      await tab(tester);
      expect(FocusManager.instance.primaryFocus, first, reason: 'Tab from Create patient comes round to ${focused()}');
      final round = await stopsUntil(tester, 'Create patient');
      for (final stop in ['"Agrees"', '[field: Given name]', '[field: Family name]', '"Date of birth"']) {
        expect(round.where((s) => s.contains(stop)), hasLength(1), reason: '$stop in $round');
      }
    },
  );

  testWidgets('the Patients tab: Tab from Start comes round to the search box, then the results (V-R2 b)', (
    tester,
  ) async {
    final h = await signIn(tester);
    await findPeople(tester, h);
    await tabUntil(tester, '/ Start');
    await tab(tester);
    expect(focused(), contains('[field: Search by name'));
    final round = await stopsUntil(tester, '/ Start');
    final rows = [
      for (final s in round)
        if (s.contains('"Demo Person')) s,
    ];
    expect(rows, [for (var i = 10; i < 30; i++) contains('"Demo Person $i ')], reason: '$round');
  });

  // At 200% text and at 320 px as well as in Day: its list scrolls further, and each stop comes on
  // screen, ringed, whichever way the round goes (verification of w2fix-r2, question 2).
  for (final run in [runs.first, runs[3], runs[4]]) {
    testWidgets('the conditions chooser: Shift+Tab from the first condition comes round to Done and Cancel (V-R2 c), '
        'and each round, both ways, meets every condition and both buttons inside it, ringed (${runName(run)})', (
      tester,
    ) async {
      await flagsSheet(tester, run);
      await tabUntil(tester, 'Choose conditions', max: 20);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      final dialog = find.byType(AlertDialog);
      await tab(tester);
      expect(focused(), contains('Demo: Condition 0'));
      Future<List<String>> round({required bool back}) async {
        final key = back ? 'Shift+Tab' : 'Tab';
        final met = <String>[];
        for (var i = 1; i <= 10; i++) {
          await tab(tester, back: back);
          expect(focusWithin(dialog), isTrue, reason: '$key $i left the chooser for ${focused()}');
          expectRinged(tester, '$key $i');
          met.add(focused());
        }
        return met;
      }

      expect(await round(back: true), [
        contains('"Done"'),
        contains('"Cancel"'),
        for (var i = 7; i >= 0; i--) contains('Demo: Condition $i'),
      ]);
      expect(await round(back: false), [
        for (var i = 1; i <= 7; i++) contains('Demo: Condition $i'),
        contains('"Cancel"'),
        contains('"Done"'),
        contains('Demo: Condition 0'),
      ]);
    });
  }

  group('a Tab between two stops in no list goes at once; every press is taken, in turn (F2)', () {
    /// The Patients tab, "Demo Person" searched: 20 results, only some of them built.
    Future<void> results(WidgetTester tester) async {
      final h = await signIn(tester);
      await findPeople(tester, h);
      expect(builtRows(), lessThan(20), reason: 'the results are only partly built');
    }

    for (final back in [false, true]) {
      final (key, from) = back ? ('Shift+Tab', 'Start') : ('Tab', 'Home');
      testWidgets('$key from $from to Patients, in the bottom bar, builds no row and goes in the key’s own event', (
        tester,
      ) async {
        await results(tester);
        await tabUntil(tester, '/ $from', back: back);
        final before = builtRows();
        await sendTab(tester, back: back);
        expect(focused(), contains('/ Patients'), reason: 'the focus moved with no frame drawn');
        await tester.pump();
        expect(builtRows(), before, reason: 'and no row was built for it');
        await tester.pumpAndSettle();
        expectRinged(tester, 'Patients');
      });
    }

    testWidgets('two Tabs in one frame from Home: Patients, then Start', (tester) async {
      await results(tester);
      await tabUntil(tester, '/ Home');
      expect(await inOneFrame(tester, [false, false]), [contains('/ Patients'), contains('/ Start')]);
      expectRinged(tester, 'Start');
    });

    testWidgets('two Shift+Tabs in one frame from Start: Patients, then Home', (tester) async {
      await results(tester);
      await tabUntil(tester, '/ Start');
      expect(await inOneFrame(tester, [true, true]), [contains('/ Patients'), contains('/ Home')]);
      expectRinged(tester, 'Home');
    });

    testWidgets('a Tab then a Shift+Tab in one frame from Home: Patients, then back on Home', (tester) async {
      await results(tester);
      await tabUntil(tester, '/ Home');
      expect(await inOneFrame(tester, [false, true]), [contains('/ Patients'), contains('/ Home')]);
      expectRinged(tester, 'Home');
    });

    testWidgets('two Tabs in one frame from Start, the first round into the page: the search box, then Clear search', (
      tester,
    ) async {
      await results(tester);
      await tabUntil(tester, '/ Start');
      final came = await inOneFrame(tester, [false, false]);
      expect(came, [contains('[field: Search by name'), anything]);
      expect(focusWithin(find.byTooltip('Clear search')), isTrue, reason: 'then Clear search: $came');
      expect(drawnRing(tester), isNotNull, reason: 'Clear search is ringed');
    });

    /// From the search box to Clear search, the last stop of the pinned header: the next, Born, is the
    /// first of the results' list.
    Future<void> clearSearch(WidgetTester tester) async {
      await results(tester);
      await tab(tester);
      expect(focusWithin(find.byTooltip('Clear search')), isTrue, reason: focused());
    }

    testWidgets('two Tabs in one frame from Clear search, the first into the results’ list: Born, then the first row', (
      tester,
    ) async {
      await clearSearch(tester);
      expect(await inOneFrame(tester, [false, false]), [contains('/ Born /'), contains('"Demo Person 10 ')]);
      expectRinged(tester, 'the first row');
    });

    testWidgets('a Tab into the results’ list, a Tab and a Shift+Tab, in one frame: taken in the order sent', (
      tester,
    ) async {
      await clearSearch(tester);
      expect(await inOneFrame(tester, [false, false, true]), [
        contains('/ Born /'),
        contains('"Demo Person 10 '),
        contains('/ Born /'),
      ]);
      expectRinged(tester, 'Born');
    });

    testWidgets('a Tab into the results’ list then a Shift+Tab back out, in one frame: Born, then Clear search', (
      tester,
    ) async {
      await clearSearch(tester);
      final came = await inOneFrame(tester, [false, true]);
      expect(came, [contains('/ Born /'), anything]);
      expect(focusWithin(find.byTooltip('Clear search')), isTrue, reason: 'back on Clear search: $came');
      // Inside the search box's border, where expectRinged would take it for the field.
      expect(drawnRing(tester), isNotNull, reason: 'Clear search is ringed');
    });

    testWidgets(
      'New patient at 200% text, its list at the top with none of its stops built: Tab from the back button comes '
      'to the consent radios, not to Create patient below the list',
      (tester) async {
        await newPatient(tester, runs[3]);
        await tapOn(tester, find.text('Agrees'));
        await type(tester, 'preferredName', 'Demo Wren');
        // Day and month can't be told apart only when both are 12 or less: no confirmation to wait for.
        await type(tester, 'birth', '7/23/1946');
        await tester.pump(const Duration(milliseconds: 900));
        FocusManager.instance.primaryFocus?.unfocus();
        await settle(tester);
        final create = find.widgetWithText(FilledButton, 'Create patient');
        expect(tester.widget<FilledButton>(create).onPressed, isNotNull, reason: 'Create patient is a stop');
        tester.state<ScrollableState>(find.byType(Scrollable).first).position.jumpTo(0);
        await tester.pumpAndSettle();
        expect(find.text('Agrees', skipOffstage: false), findsNothing, reason: 'the list has built none of its stops');
        await tab(tester);
        expect(
          focusWithin(find.byType(BackButton)),
          isTrue,
          reason: 'Tab’s first stop is the back button: ${focused()}',
        );
        await tab(tester);
        expect(focused(), contains('"Agrees"'));
        expectRinged(tester, 'Agrees');
      },
    );
  });

  group('Tab into a grid enters it where it stands (F1)', () {
    /// Where [node]'s control is on screen.
    Rect at(FocusNode node) => node.rect;

    /// The year grid's buttons built now, by the year each shows: those it shows and those built past
    /// them.
    Map<int, FocusNode> builtYears() {
      final years = <int, FocusNode>{};
      final buttons = find.descendant(
        of: find.byType(YearPicker),
        matching: find.byType(InkWell, skipOffstage: false),
        skipOffstage: false,
      );
      for (final button in buttons.evaluate()) {
        Element? label;
        void collect(Element e) {
          if (e.widget is RichText) label ??= e;
          e.visitChildren(collect);
        }

        collect(button);
        final words = (label?.widget as RichText?)?.text.toPlainText();
        // The button's own node: the nearest round its label.
        if (int.tryParse(words ?? '') case final year?) years[year] = Focus.of(label!);
      }
      return years;
    }

    /// The years the grid shows now, wholly or in part.
    Set<int> shownYears(WidgetTester tester) {
      final view = tester.getRect(find.descendant(of: find.byType(YearPicker), matching: find.byType(Scrollable)));
      return {
        for (final MapEntry(key: year, value: node) in builtYears().entries)
          if (at(node).overlaps(view)) year,
      };
    }

    /// Add problem's calendar at [run], its years open from the month and year button, which has the
    /// focus.
    Future<void> openYears(WidgetTester tester, Run run) async {
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      seedP1(h.server);
      await syncAndRefresh(tester, h);
      h.server.offline = true;
      await go(tester, '/patients/$p1Id/problems/new');
      await tabUntil(tester, 'Choose on the calendar');
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      await tab(tester);
      expect(focused(), contains('2026'), reason: 'the month and year button');
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
    }

    int? yearFocused() => int.tryParse(RegExp(r'"(\d{4})"').firstMatch(focused())?.group(1) ?? '');

    for (final run in [runs.first, runs[3], runs[4]]) {
      testWidgets('the date picker’s years: Tab from the month and year button lands among those it opened on, '
          'and Shift+Tab from the first goes up the grid (${runName(run)})', (tester) async {
        await openYears(tester, run);
        final opened = shownYears(tester);
        final built = builtYears().keys.toSet();
        // Opened near the chosen year, 2026 (at 200% text Flutter's own grid opens some 40 years
        // before it), with years built above those it shows.
        expect(opened, isNot(contains(1926)), reason: 'the grid opens scrolled: $opened');
        expect(built.difference(opened), isNotEmpty, reason: 'years are built past those it shows: $built');
        await tab(tester);
        final first = yearFocused();
        expect(opened, contains(first), reason: 'Tab lands on ${focused()}; the grid opened on $opened');
        expect(first, opened.reduce(math.min), reason: 'the first year it shows');
        expectRinged(tester, 'the year Tab lands on');
        await tab(tester, back: true);
        expect(yearFocused(), first! - 1, reason: 'Shift+Tab goes on up the grid, a year at a time');
        expectRinged(tester, 'the year before it');
      });
    }

    testWidgets('the date picker’s years: Tab into them builds none and goes in the key’s own event', (tester) async {
      await openYears(tester, runs.first);
      expect(builtYears(), isNot(contains(1926)), reason: 'the grid’s first year isn’t built');
      await sendTab(tester);
      expect(yearFocused(), isNotNull, reason: 'the focus moved to a year with no frame drawn: ${focused()}');
      await tester.pump();
      expect(builtYears(), isNot(contains(1926)), reason: 'and the grid wasn’t built whole for it');
    });

    // A grid with cells built past what it shows, both ways: Shift+Tab from below comes in at the
    // last it shows, and a step inside the grid is Flutter's own, whatever it shows.
    testWidgets('a grid scrolled to its middle: Tab from above and Shift+Tab from below come in at the first and '
        'last cells it shows; inside it, each goes to the next cell', (tester) async {
      await routerPage(
        tester,
        Scaffold(
          body: Column(
            children: [
              OutlinedButton(onPressed: () {}, child: const Text('Demo: above')),
              Expanded(
                child: GridView.count(
                  crossAxisCount: 3,
                  children: [
                    for (var i = 0; i < 90; i++)
                      Center(
                        child: OutlinedButton(onPressed: () {}, child: Text('$i')),
                      ),
                  ],
                ),
              ),
              OutlinedButton(onPressed: () {}, child: const Text('Demo: below')),
            ],
          ),
        ),
      );
      final grid = tester.state<ScrollableState>(find.byType(Scrollable)).position;
      grid.jumpTo(grid.maxScrollExtent / 2);
      await tester.pumpAndSettle();
      final view = tester.getRect(find.byType(Scrollable));
      Map<int, FocusNode> cells() => {
        for (var i = 0; i < 90; i++)
          if (find.text('$i', skipOffstage: false).evaluate().singleOrNull case final cell?) i: Focus.of(cell),
      };
      int? cellFocused() => int.tryParse(RegExp(r'"(\d+)"').firstMatch(focused())?.group(1) ?? '');
      for (final (from, back) in [('Demo: above', false), ('Demo: below', true)]) {
        Focus.of(tester.element(find.text(from))).requestFocus();
        await tester.pumpAndSettle();
        final built = cells();
        final shown = [
          for (final MapEntry(key: i, value: node) in built.entries)
            if (at(node).overlaps(view)) i,
        ];
        final past = built.keys.where((i) => back ? i > shown.last : i < shown.first);
        expect(past, isNotEmpty, reason: 'cells are built past those the grid shows, on the side Tab comes in from');
        await tab(tester, back: back);
        final into = cellFocused();
        expect(into, back ? shown.last : shown.first, reason: 'from $from: ${focused()}; the grid shows $shown');
        expectRinged(tester, 'the cell from $from');
        // On the way it came, to the cell before it: built, not shown, scrolled on screen.
        await tab(tester, back: !back);
        expect(cellFocused(), back ? into! + 1 : into! - 1, reason: 'on from the cell $from came to');
        expectRinged(tester, 'the cell on from it');
      }
    });
  });

  group('a row taller than what its list shows below the pinned search box shows its top, both ways (question 1)', () {
    for (final run in [runs.first, runs[3], runs[4]]) {
      final tall = run == runs[3];
      testWidgets('the Patients tab’s results: Tab down to the twelfth row and Shift+Tab back up, each row '
          '${tall ? 'its top and name' : 'whole'} below the search box, ringed (${runName(run)})', (tester) async {
        final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        await findPeople(tester, h);
        await tabUntil(tester, 'Born');
        void shows(String what, int person) {
          expect(focused(), contains('Demo Person $person'), reason: what);
          if (tall) {
            expectTopRinged(tester, what, find.text('Demo Person $person'));
          } else {
            expectRinged(tester, what);
          }
        }

        for (var person = 10; person <= 21; person++) {
          await tab(tester);
          shows('Tab to Demo Person $person', person);
        }
        for (var person = 20; person >= 10; person--) {
          await tab(tester, back: true);
          shows('Shift+Tab to Demo Person $person', person);
        }
      });
    }

    // The checks above count what the list holds under the search box as not shown: a row there, its
    // top and its ring's top edge hidden, fails them (verification of w2fix-r2, question 1).
    testWidgets('a row the pinned search box covers the top of does not pass as shown', (tester) async {
      final h = await signIn(tester);
      await findPeople(tester, h);
      // A key first, for the ring; then the list scrolled by hand, and the focus put on a row by code,
      // which scrolls nothing.
      await tabUntil(tester, 'Born');
      final list = tester
          .state<ScrollableState>(
            find.descendant(of: find.byType(CustomScrollView), matching: find.byType(Scrollable)).first,
          )
          .position;
      // Far enough for the search box to be pinned at the list's top, then a row's top 20 px under it.
      list.jumpTo(list.pixels + 200);
      await tester.pumpAndSettle();
      final box = tester.getRect(
        find.descendant(of: find.byType(PinnedHeaderSliver), matching: find.byType(ColoredBox)).first,
      );
      final name = find.text('Demo Person 11', skipOffstage: false);
      final row = find.ancestor(of: name, matching: find.byType(PatientRow, skipOffstage: false));
      list.jumpTo(list.pixels + tester.getRect(row).top - box.bottom + 20);
      await tester.pumpAndSettle();
      Focus.of(tester.element(name)).requestFocus();
      await tester.pumpAndSettle();
      expect(
        tester.getRect(find.descendant(of: find.byType(PinnedHeaderSliver), matching: find.byType(ColoredBox)).first),
        box,
        reason: 'the box stays pinned',
      );
      expect(tester.getRect(row).top, closeTo(box.bottom - 20, 0.5), reason: 'the row’s top lies under the box');
      expect(drawnRing(tester), isNotNull, reason: 'the row is ringed where it shows');
      expect(() => expectRinged(tester, 'the row'), throwsA(isA<TestFailure>()));
    });
  });

  // The same checks count what a dialog's own scroll view cuts off as not shown, as they do a list's:
  // AlertDialog(scrollable: true) scrolls its content in one that is not a list of slivers, and a
  // check that looked only at lists passed a condition left under the chooser's title (verification
  // of w2fix-r3, K1). In Day the chooser can't scroll a condition that far.
  group('a stop a dialog’s own scroll view cuts off does not pass as shown (K1)', () {
    for (final run in [runs[3], runs[4]]) {
      testWidgets('a condition 20 px under the conditions chooser’s title, on the screen (${runName(run)})', (
        tester,
      ) async {
        await flagsSheet(tester, run);
        await tabUntil(tester, 'Choose conditions', max: 20);
        await tester.sendKeyEvent(LogicalKeyboardKey.enter);
        await tester.pumpAndSettle();
        final scroll = find.descendant(of: find.byType(AlertDialog), matching: find.byType(Scrollable)).first;
        final position = tester.state<ScrollableState>(scroll).position;
        final view = tester.getRect(scroll);
        final words = find.textContaining('Demo: Condition 3', findRichText: true, skipOffstage: false);
        final row = Focus.of(tester.element(words));
        // The chooser's list scrolled by hand, the condition's top 20 px above what it shows; then the
        // focus put on the condition by code, which scrolls nothing.
        position.jumpTo(position.pixels + row.rect.top - view.top + 20);
        await tester.pumpAndSettle();
        row.requestFocus();
        await tester.pumpAndSettle();
        expect(row.hasPrimaryFocus, isTrue);
        expect(row.rect.top, closeTo(view.top - 20, 0.5), reason: 'its top lies above what the chooser shows');
        final screen = Offset.zero & (tester.view.physicalSize / tester.view.devicePixelRatio);
        expect(screen.contains(row.rect.topLeft), isTrue, reason: 'but on the screen: only the dialog cuts it off');
        expect(drawnRing(tester), isNotNull, reason: 'the condition is ringed where it shows');
        expect(() => expectRinged(tester, 'the condition'), throwsA(isA<TestFailure>()));
      });
    }
  });

  // What a stop taller than what shows is measured against is the nearest scroll view down the
  // screen of any kind: a dialog's own (AlertDialog(scrollable: true)'s, not a list of slivers) as
  // well as a list, and never a list across the screen (verification of w2fix-r3, question 2; w2fix-r3's
  // question 4).
  group('a stop taller than what its scroll view shows shows its top, both ways (question 2)', () {
    testWidgets('a dialog’s own scroll view: Tab onto its tall stop from the button above, and Shift+Tab from the '
        'button below, each show its top', (tester) async {
      await routerPage(
        tester,
        Scaffold(
          body: Center(
            child: Builder(
              builder: (context) => OutlinedButton(
                onPressed: () => showDialog<void>(
                  context: context,
                  builder: (context) => AlertDialog(
                    scrollable: true,
                    title: const Text('Demo: a long dialog'),
                    content: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        OutlinedButton(onPressed: () {}, child: const Text('Demo: above')),
                        const SizedBox(height: 8),
                        OutlinedButton(
                          onPressed: () {},
                          child: const Column(
                            children: [Text('Demo: the tall stop’s first line'), SizedBox(height: 1200)],
                          ),
                        ),
                        const SizedBox(height: 8),
                        OutlinedButton(onPressed: () {}, child: const Text('Demo: below')),
                      ],
                    ),
                    actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('Demo: close'))],
                  ),
                ),
                child: const Text('Demo: open'),
              ),
            ),
          ),
        ),
      );
      await tabInto(tester, find.widgetWithText(OutlinedButton, 'Demo: open'));
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      final line = find.text('Demo: the tall stop’s first line');
      final tall = find.widgetWithText(OutlinedButton, 'Demo: the tall stop’s first line');
      await tabInto(tester, find.widgetWithText(OutlinedButton, 'Demo: above'), max: 10);
      await tab(tester);
      expect(focusWithin(tall), isTrue, reason: focused());
      expectTopRinged(tester, 'Tab onto it from the button above', line);
      await tab(tester);
      expect(focusWithin(find.widgetWithText(OutlinedButton, 'Demo: below')), isTrue, reason: focused());
      await tab(tester, back: true);
      expect(focusWithin(tall), isTrue, reason: focused());
      expectTopRinged(tester, 'Shift+Tab onto it from the button below', line);
    });

    // Measured against the scroll view across the screen, the card fits (it is narrower than that), so
    // it would be revealed whole and, coming from below, line up by its bottom. A list says its axis
    // itself; a SingleChildScrollView says it through the Scrollable round it.
    for (final kind in ['a list', 'a SingleChildScrollView']) {
      testWidgets('$kind across the screen: Shift+Tab onto a card taller than the list down the screen round it '
          'shows its top', (tester) async {
        final cards = [
          for (var i = 0; i < 2; i++)
            Padding(
              padding: const EdgeInsets.only(right: FieldSpace.s2),
              child: SizedBox(
                width: 150,
                child: OutlinedButton(
                  onPressed: () {},
                  child: Column(children: [Text('Demo: card $i'), const Spacer()]),
                ),
              ),
            ),
        ];
        await routerPage(
          tester,
          Scaffold(
            appBar: AppBar(title: const Text('Demo: cards')),
            body: ListView(
              children: [
                OutlinedButton(onPressed: () {}, child: const Text('Demo: above')),
                SizedBox(
                  height: 1200,
                  child: kind == 'a list'
                      ? ListView(
                          scrollDirection: Axis.horizontal,
                          padding: const EdgeInsets.all(FieldSpace.s2),
                          children: cards,
                        )
                      : SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          padding: const EdgeInsets.all(FieldSpace.s2),
                          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: cards),
                        ),
                ),
                OutlinedButton(onPressed: () {}, child: const Text('Demo: below')),
              ],
            ),
          ),
        );
        final list = tester.state<ScrollableState>(find.byType(Scrollable).first).position;
        list.jumpTo(list.maxScrollExtent);
        await tester.pumpAndSettle();
        Focus.of(tester.element(find.text('Demo: below'))).requestFocus();
        // A key, for the ring, that moves nothing.
        await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
        await tester.pumpAndSettle();
        await tab(tester, back: true);
        expect(focusWithin(find.widgetWithText(OutlinedButton, 'Demo: card 1')), isTrue, reason: focused());
        expectTopRinged(tester, 'Shift+Tab onto the card', find.text('Demo: card 1'));
      });
    }
  });

  group('a page’s last button, once a round, after every control above it (question 5)', () {
    for (final run in runs) {
      testWidgets('Create patient (${runName(run)})', (tester) async {
        await newPatient(tester, run);
        await tab(tester);
        final round = await roundFrom(tester);
        final at = [
          for (final (i, s) in round.indexed)
            if (s.contains('"Create patient"')) i,
        ];
        expect(at, [round.length - 2], reason: 'Create patient once, the last before the round comes back: $round');
      });

      testWidgets('Update and save (${runName(run)})', (tester) async {
        final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
        seedP1(h.server);
        await syncAndRefresh(tester, h);
        await go(tester, '/patients/$p1Id');
        await tapOn(tester, find.widgetWithText(OutlinedButton, 'Edit'));
        await tab(tester);
        final round = await roundFrom(tester);
        final at = [
          for (final (i, s) in round.indexed)
            if (s.contains('"Update and save"')) i,
        ];
        expect(at, [round.length - 2], reason: 'Update and save once, the last before the round comes back: $round');
      });
    }
  });

  // A control has a place on the page when its box is laid out and every render object above it paints
  // it now. The patient chart keeps its timeline alive past what its list lays out, and fills its chips
  // in there, never laid out: reading order measured them, and Tab and Shift+Tab threw on every press at
  // 320 px or 200% text, the focus held where it was (verification of w2fix-r5, F4), and so did the
  // arrows (its question 2). A control with no place is no stop until its list is built whole.
  group('a control with no place on the page is passed over until its list is built whole (F4)', () {
    final changeFlags = find.widgetWithText(OutlinedButton, changeFlagsAction);

    for (final run in [runs[3], runs[4]]) {
      testWidgets('the patient chart: Tab from Change flags goes on to Encounter and Shift+Tab comes back, and again '
          'once the wheel has scrolled the chart to its end and back (${runName(run)})', (tester) async {
        await openChart(tester, run);
        await press(tester);
        while (!focusWithin(changeFlags)) {
          await press(tester);
        }
        Future<void> onAndBack(String when) async {
          await press(tester);
          expect(focused(), contains('Encounter'), reason: when);
          expectRinged(tester, 'Encounter, $when');
          await press(tester, back: true);
          expect(focusWithin(changeFlags), isTrue, reason: '$when: ${focused()}');
          expectRinged(tester, 'Change flags, $when');
        }

        await onAndBack('as the chart opened');
        final node = FocusManager.instance.primaryFocus!;
        await wheel(tester, 20000);
        expect(keptPast(node), isTrue, reason: 'at the chart’s end, Change flags lies past what its list lays out');
        await wheel(tester, -20000);
        expect(tester.takeException(), isNull);
        expect(node.hasPrimaryFocus, isTrue, reason: focused());
        await onAndBack('scrolled to the end and back');
      });

      testWidgets('the patient chart: each arrow key from Change flags moves the focus to a control on the page, '
          'ringed (${runName(run)})', (tester) async {
        await openChart(tester, run);
        await press(tester);
        while (!focusWithin(changeFlags)) {
          await press(tester);
        }
        final node = FocusManager.instance.primaryFocus!;
        for (final arrow in [
          LogicalKeyboardKey.arrowDown,
          LogicalKeyboardKey.arrowUp,
          LogicalKeyboardKey.arrowLeft,
          LogicalKeyboardKey.arrowRight,
        ]) {
          node.requestFocus();
          await tester.pumpAndSettle();
          await tester.sendKeyEvent(arrow);
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull, reason: '${arrow.keyLabel} to ${focused()} threw');
          expectRinged(tester, arrow.keyLabel);
        }
      });
    }

    // The focus on a control the wheel has scrolled out of what its list lays out: Tab and Shift+Tab go
    // on from it in the page's order, which holds still however far the page is scrolled.
    for (final run in [runs.first, runs[4]]) {
      testWidgets('the patient chart: Tab and Shift+Tab from a timeline chip the wheel has scrolled past what the '
          'list lays out go on from it in the page’s order (${runName(run)})', (tester) async {
        await openChart(tester, run, problems: 12);
        await press(tester);
        final round = await roundOnTallScreen(tester);
        final at = round.indexWhere((s) => s.contains('"Clinical"'));
        expect(at, greaterThan(0), reason: '$round');
        while (!focused().contains('"Clinical"')) {
          await press(tester);
        }
        final clinical = FocusManager.instance.primaryFocus!;
        await wheel(tester, -20000);
        expect(clinical.hasPrimaryFocus, isTrue);
        expect(keptPast(clinical), isTrue, reason: 'at the chart’s top, the timeline lies past what its list lays out');
        await press(tester);
        expect(focused(), round[at + 1], reason: 'Tab goes on from Clinical');
        expectRinged(tester, 'Tab from Clinical scrolled away');
        await press(tester, back: true);
        expect(clinical.hasPrimaryFocus, isTrue, reason: focused());
        await wheel(tester, -20000);
        expect(keptPast(clinical), isTrue, reason: 'scrolled away again');
        await press(tester, back: true);
        expect(focused(), round[at - 1], reason: 'Shift+Tab goes back from Clinical');
        expectRinged(tester, 'Shift+Tab from Clinical scrolled away');
      });
    }
  });
}
