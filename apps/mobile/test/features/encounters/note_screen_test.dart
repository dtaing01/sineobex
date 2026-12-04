import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show LogicalKeyboardKey;
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/tokens.dart' show FieldTheme;
import 'package:sineobex_field/encounters/encounter_models.dart' show VisitKind;
import 'package:sineobex_field/encounters/encounter_repository.dart' show CompletePlan, EncounterCompletion;
import 'package:sineobex_field/features/encounters/note_screen.dart';
import 'package:sineobex_field/features/encounters/summary_screen.dart';
import 'package:sineobex_field/features/forms/note_read_view.dart';
import 'package:sineobex_field/patients/problems.dart' show Problems;
import 'package:sineobex_field/sync/local_store.dart' show entityNote;

import '../../design/tab_kit.dart' show expectRinged, focusWithin, focused, tab, tabInto;
import 'encounter_kit.dart';

/// The note screen (lifecycle 9.5; card L5-note-screen): the frame around a note's form. The header
/// names the patient by their preferred name with the allergy badge; every answer is saved as it is
/// entered; Save & Close leaves for the chart and asks for a sync, Continue goes to the summary; a
/// finished note opens read-only; a conflict shows both values and its choice syncs; an answer the
/// server would hold from the person is refused and drawn again from what is stored (D92); Expand
/// and Add to the problem list as the domain layer offers them. Three themes, 200% text and 320
/// wide; offline first.
void main() {
  /// The chip of [label] in the form, as a screen reader finds it.
  Finder chip(String label) => find.bySemanticsLabel(label).last;

  /// The section [id]'s header, tapped to open it.
  Future<void> openSection(WidgetTester tester, String id) => tapOn(tester, find.byKey(ValueKey('form.section.$id')));

  /// Lets a typing pause pass, so what was typed is saved.
  Future<void> pause(WidgetTester tester) async {
    await tester.pump(const Duration(seconds: 2));
    await settle(tester);
  }

  for (final run in runs) {
    testWidgets('the note’s frame: who, the allergy badge, the form, saved as entered (${runName(run)})', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      final visit = startVisit(h);
      final general = await chart(tester, h, visit, 'general_primary_care', {
        'reason.reasons': ['new_concern'],
      });
      final store = h.sync.store!;
      final before = auditEvents(store).length;
      await openNote(tester, general);
      // A fixed title, and the header read as one heading: the patient's preferred name and the type.
      expect(find.widgetWithText(AppBar, 'Note'), findsOneWidget);
      final header = find.bySemanticsLabel('Del, General / primary care');
      expect(tester.getSemantics(header), isSemantics(isHeader: true));
      await expectShown(tester, find.bySemanticsLabel('Allergy: penicillin, severe'));
      await expectShown(tester, find.text('Allergy: penicillin (severe)'));
      expectNoLegalName(tester);
      await expectShown(tester, find.text('Draft'));
      // The form, the first section open; the answer as the store holds it.
      expect(chip('New concern'), findsOneWidget);
      expect(tester.getSemantics(chip('New concern')), isSemantics(isSelected: true, isButton: true));

      // Typed: saved once typing pauses, and shown as waiting to send.
      await tester.enterText(find.byKey(const ValueKey('phi.form.concern')), 'Demo: cough for a week');
      await pause(tester);
      expect(answersOf(h, general)['reason.concern'], 'Demo: cough for a week');
      expect(find.text('Waiting to send'), findsWidgets);
      await expectShown(tester, find.widgetWithText(OutlinedButton, 'Save & Close'));
      await expectShown(tester, find.widgetWithText(FilledButton, 'Continue'));
      // In a bar under the form; at large text at the end of the list, so the form keeps the screen.
      expect(
        find.descendant(of: find.byType(ListView), matching: find.widgetWithText(FilledButton, 'Continue')),
        run.scale == 1 ? findsNothing : findsOneWidget,
      );
      await expectScreenOk(tester);
      // The read is logged once; a save reads again and logs nothing new.
      expect(auditEvents(store).skip(before), ['note.viewed']);
      handle.dispose();
    });
  }

  testWidgets('a date is held to the screen’s today, not the phone’s own clock', (tester) async {
    final h = await signInToChart(tester);
    final visit = startVisit(h);
    await chart(tester, h, visit, 'general_primary_care', {'reason.concern': 'Demo: cough'});
    final flags = noteOfType(h, visit, 'red_flags_disposition')!.id;
    await tester.runAsync(() => h.encounters.repository.openNote(flags));
    h.encounters.repository.saveAnswer(flags, 'follow_up.when', 'specific_date');
    await openNote(tester, flags);
    await openSection(tester, 'follow_up');
    // December 1 is after the harness's today (October 22) and, since December 2026, before the
    // phone's own clock.
    for (final (part, text) in [('month', '12'), ('day', '1'), ('year', '${fixtureNow.year}')]) {
      final box = find.byKey(ValueKey('phi.form.date.$part'));
      await reveal(tester, box);
      await tester.enterText(box, text);
      await tester.pump();
    }
    await tester.pump(const Duration(seconds: 2));
    await settle(tester);
    expect(answersOf(h, flags)['follow_up.date'], '${fixtureNow.year}-12-01');
  });

  testWidgets('Save & Close while typing keeps what was typed, opens the chart and syncs', (tester) async {
    final h = await signInToChart(tester);
    final visit = startVisit(h);
    final general = await chart(tester, h, visit, 'general_primary_care');
    await openNote(tester, general);
    // Typed, and Save & Close pressed before typing pauses: the box saves as it leaves.
    await tester.enterText(find.byKey(const ValueKey('phi.form.concern')), 'Demo: cough');
    await tester.pump();
    expect(answersOf(h, general)['reason.concern'], isNull);
    h.server.offline = false;
    await tapOn(tester, find.widgetWithText(OutlinedButton, 'Save & Close'));
    await settle(tester);
    expect(location(tester), '/patients/$p1Id');
    expect(find.byType(NoteScreen), findsNothing);
    expect(answersOf(h, general)['reason.concern'], 'Demo: cough');
    // Asked for a sync: the draft reached the server, and stays on the phone (3.2).
    expect(h.server.records[general]!.fields['data.reason.concern']?.value, 'Demo: cough');
    expect(h.sync.store!.record(general), isNotNull);
  });

  testWidgets('Save & Close lands on the chart under the visit, and Home for a visit with no patient', (tester) async {
    final h = await signInToChart(tester);
    await go(tester, '/patients/$p1Id');
    final visit = startVisit(h, kind: VisitKind.nonMedical);
    final social = await chart(tester, h, visit, 'social_needs');
    await go(tester, '/encounters/$visit');
    await openNote(tester, social);
    await tapOn(tester, find.widgetWithText(OutlinedButton, 'Save & Close'));
    expect(location(tester), '/patients/$p1Id');
    // The chart that was under the visit, not a second one: back goes Home.
    await tester.pageBack();
    await settle(tester);
    expect(location(tester), '/');

    // Started from the Patients tab: Home all the same.
    await openPatientsTab(tester);
    expect(location(tester), '/patients');
    final none = startVisit(h, kind: VisitKind.nonMedical, noPatient: true);
    final theirs = await chart(tester, h, none, 'social_needs');
    await openNote(tester, theirs);
    expect(find.bySemanticsLabel('No patient, Social needs'), findsOneWidget);
    expect(find.textContaining('Allerg'), findsNothing);
    await tapOn(tester, find.widgetWithText(OutlinedButton, 'Save & Close'));
    expect(location(tester), '/');
  });

  testWidgets('Continue goes to the visit’s summary', (tester) async {
    final h = await signInToChart(tester);
    final visit = startVisit(h, kind: VisitKind.nonMedical);
    final social = await chart(tester, h, visit, 'social_needs');
    await openNote(tester, social);
    await tapOn(tester, find.widgetWithText(FilledButton, 'Continue'));
    expect(location(tester), '/encounters/$visit/summary');
    expect(find.byType(SummaryScreen), findsOneWidget);
  });

  testWidgets('a finished note opens read-only, as its read view', (tester) async {
    final handle = tester.ensureSemantics();
    final h = await signInToChart(tester);
    final visit = startVisit(h, kind: VisitKind.nonMedical);
    final social = await chart(tester, h, visit, 'social_needs', {
      'needs.needs': ['food'],
    });
    final r = h.encounters.repository;
    final plan = (await tester.runAsync(() => r.openComplete(visit)))!;
    r.complete(plan);
    await openNote(tester, social);
    expect(find.byType(NoteReadView), findsOneWidget);
    await expectShown(tester, find.text('Waiting to send'));
    expect(find.bySemanticsLabel(RegExp('^Current needs')), findsOneWidget);
    // Nothing to change: no form, no box, no Save & Close.
    expect(find.byType(TextField), findsNothing);
    expect(find.text('Save & Close'), findsNothing);
    await expectScreenOk(tester);
    handle.dispose();
  });

  testWidgets('a conflict shows both values; the choice is made in the store and synced', (tester) async {
    final h = await signInToChart(tester);
    final visit = startVisit(h, kind: VisitKind.nonMedical);
    final social = await chart(tester, h, visit, 'social_needs', {'needs.housing': 'shelter'});
    h.server.offline = false;
    await syncAndRefresh(tester, h);
    h.server.serverEdit(social, 'data.needs.housing', 'transitional', by: blair);
    h.encounters.repository.saveAnswer(social, 'needs.housing', 'permanent');
    await syncAndRefresh(tester, h);
    await openNote(tester, social);
    await openSection(tester, 'needs');
    await expectShown(tester, find.text('This field already had a different value. Choose which one to keep.'));
    expect(find.text('Permanent'), findsWidgets);
    expect(find.text('Transitional'), findsWidgets);
    await tapOn(tester, find.widgetWithText(FilledButton, 'Use my value'));
    await settle(tester);
    expect(find.text('This field already had a different value. Choose which one to keep.'), findsNothing);
    // Synced after the choice, as Needs attention does.
    expect(h.server.records[social]!.fields['data.needs.housing']?.value, 'permanent');
  });

  for (final run in runs) {
    testWidgets('an answer the server would hold from a non-author is drawn read-only before a tap (D92) '
        '(${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      final visit = startVisit(h);
      // Blair's General draft; this person may not see sensitive exams, so the exam picker could hold
      // a code they were never sent.
      h.server.offline = false;
      await syncAndRefresh(tester, h);
      final theirs = h.server.seed(entityNote, {
        'encounterId': visit,
        'noteTypeKey': 'general_primary_care',
        'noteTypeVersion': 1,
        'data': {
          'reason.concern': 'Demo: knee pain',
          'exam.systems': ['skin'],
        },
      }, by: blair);
      expect(await tester.runAsync(() => h.sync.engine!.openServerRecord(entityNote, theirs)), isTrue);
      h.server.offline = true;
      await openNote(tester, theirs);
      expect(find.text('By Demo Blair'), findsOneWidget);
      await openSection(tester, 'exam');
      // Read-only as drawn: the answer, no chips to tap, so nothing is refused or drawn again.
      await reveal(tester, find.text('Skin').first);
      expect(find.bySemanticsLabel('Pulmonary'), findsNothing);
      expect(find.text('You can’t change this answer.'), findsNothing);
      await expectScreenOk(tester);
      // A field they may change is saved as ever.
      await openSection(tester, 'reason');
      await tapOn(tester, chip('Follow-up'));
      expect(answersOf(h, theirs)['reason.reasons'], ['follow_up']);
      expect(answersOf(h, theirs)['exam.systems'], ['skin']);
      handle.dispose();
    });
  }

  testWidgets('at large text a refusal stays in sight under the form while the buttons end the list', (tester) async {
    final handle = tester.ensureSemantics();
    final h = await signInToChart(tester, run: (theme: FieldTheme.day, scale: 2.0, narrow: true));
    final visit = startVisit(h, kind: VisitKind.nonMedical);
    final mine = await chart(tester, h, visit, 'social_needs', {
      'needs.needs': ['food'],
    });
    await openNote(tester, mine);
    await openSection(tester, 'needs');
    // Completed behind the open form (as from the summary on another screen), unheard: the next
    // answer is refused, as the store's lock refuses it.
    final r = h.encounters.repository;
    final heard = r.onChanged;
    r.onChanged = null;
    r.complete((await tester.runAsync<CompletePlan?>(() => r.openComplete(visit)))!);
    r.onChanged = heard;
    await tapOn(tester, chip('Clothing'));
    final refused = find.text('This note is already finished.');
    // In sight under the form wherever it is scrolled to, not at the list's end with the buttons,
    // and never more than a third of the screen: the form keeps the rest.
    final form = find.byType(ListView);
    Future<void> inSight() async {
      expect(find.descendant(of: form, matching: refused), findsNothing);
      final bottom = tester.getRect(find.byType(NoteScreen)).bottom;
      expect(tester.getRect(refused).top, lessThan(bottom));
      expect(tester.getRect(refused).top, greaterThan(tester.getRect(form).bottom - 1));
      expect(tester.getSize(form).height, greaterThan(tester.getSize(find.byType(NoteScreen)).height / 3));
    }

    await inSight();
    await expectShown(tester, find.descendant(of: form, matching: find.widgetWithText(FilledButton, 'Continue')));
    await inSight();
    await expectScreenOk(tester);
    handle.dispose();
  });

  testWidgets('Expand carries a quick part into its full note, which opens', (tester) async {
    final h = await signInToChart(tester);
    final visit = startVisit(h);
    final quick = await chart(tester, h, visit, 'quick_encounter', {
      'visit.parts': ['general'],
      'general.concern': 'Demo: sore throat',
    });
    await openNote(tester, quick);
    await openSection(tester, 'general');
    await expectShown(tester, find.bySemanticsLabel('Expand into General / primary care, from General'));
    await tapOn(tester, find.text('Expand into General / primary care'));
    await settle(tester);
    final general = noteOfType(h, visit, 'general_primary_care')!;
    expectNoteOpened(tester, general.id);
    expect(answersOf(h, general.id)['reason.concern'], 'Demo: sore throat');
  });

  testWidgets('Add to the problem list under a picked diagnosis', (tester) async {
    final h = await signInToChart(tester);
    final visit = startVisit(h);
    final general = await chart(tester, h, visit, 'general_primary_care', {
      'problems.e1234567.entryAt': '2026-10-20T15:00:00.000Z',
      'problems.e1234567.diagnosis.code': 'J02.9',
      'problems.e1234567.diagnosis.label': 'Acute pharyngitis, unspecified',
      'problems.e1234567.status': 'new',
    });
    await openNote(tester, general);
    await openSection(tester, 'problems');
    await tapOn(tester, find.bySemanticsLabel(RegExp('^Add to the problem list')));
    await settle(tester);
    expect(find.text('Added to the problem list'), findsOneWidget);
    final problems = Problems(h.sync.store!, permissions: h.encounters.user.permissions.toList()).problemsOf(p1Id)!;
    expect([for (final p in problems) (p.code?.code, p.status, p.encounterId)], [('J02.9', 'new', visit)]);
    await expectShown(tester, find.text('On the problem list'));
  });

  testWidgets('charting paused for the clock: the form can’t be changed, and says why', (tester) async {
    final h = await signInToChart(tester);
    final visit = startVisit(h, kind: VisitKind.nonMedical);
    final social = await chart(tester, h, visit, 'social_needs');
    h.server.offline = false;
    h.serverAhead = const Duration(hours: 2);
    await tester.runAsync(() => h.sync.checkClock(fresh: true));
    await openNote(tester, social);
    await expectShown(tester, find.text('Charting is paused until the phone’s clock is right.'));
    // Read-only: its answers as words, no chip to tap.
    expect(find.bySemanticsLabel('Food'), findsNothing);
    expect(find.bySemanticsLabel('Current needs'), findsOneWidget);
  });

  testWidgets('a frozen store shows nothing of the note', (tester) async {
    final h = await signInToChart(tester);
    final visit = startVisit(h, kind: VisitKind.nonMedical);
    final social = await chart(tester, h, visit, 'social_needs', {
      'needs.needs': ['food'],
    });
    await openNote(tester, social);
    h.sync.store!.freeze('Your access to this team ended. Its records are being handed over.');
    h.encounters.changed();
    await settle(tester);
    expect(find.text('Your access to this team ended. Its records are being handed over.'), findsOneWidget);
    expect(find.text('Del'), findsNothing);
    expect(find.text('Food'), findsNothing);
  });

  // A dialog is not under the note screen's gate: it closes as its Cancel would (phase 3's V1).
  group('what the note’s form asks goes when the store freezes for a hand-over (V1)', () {
    const frozen = 'Your access to this team ended. Saved records are being sent to a Program Admin.';

    /// A General / primary care note of P1 with a diagnosis in its first problem, open there.
    Future<({AppHarness h, String note})> assessed(WidgetTester tester) async {
      final h = await signInToChart(tester);
      final visit = startVisit(h);
      final note = await chart(tester, h, visit, 'general_primary_care', {
        'problems.e1234567.entryAt': '2026-10-20T15:00:00.000Z',
        'problems.e1234567.diagnosis.code': 'J02.9',
        'problems.e1234567.diagnosis.label': 'Acute pharyngitis, unspecified',
        'problems.e1234567.status': 'new',
      });
      return (h: h, note: note);
    }

    for (final (how, tell) in <(String, Future<void> Function(WidgetTester, AppHarness))>[
      // A sync that finds no signal.
      ('the controller says so', (tester, h) => tester.runAsync(() => h.sync.syncNow())),
      ('a visit’s change ends before the controller says so', (tester, h) async => h.encounters.changed()),
    ]) {
      /// The open dialog shows [named]; the store freezes and [tell] says so. The dialog closes as
      /// its Cancel would, with what it named, nothing is written or logged, and the screen says why.
      Future<void> freezeUnder(WidgetTester tester, AppHarness h, Finder named) async {
        expect(find.descendant(of: find.byType(Dialog), matching: named), findsOneWidget);
        final store = h.sync.store!;
        final before = store.outbox().length;

        store.freeze(frozen);
        await tell(tester, h);
        await settle(tester);
        expect(tester.takeException(), isNull);
        expect(find.byType(Dialog), findsNothing);
        expect(find.descendant(of: find.byType(Navigator), matching: named), findsNothing);
        expect(find.text(frozen), findsOneWidget);
        expect(find.text('Del'), findsNothing);
        expect(store.outbox(), hasLength(before));
      }

      testWidgets('an entry’s Remove: the question goes, naming the entry: $how', (tester) async {
        final (:h, :note) = await assessed(tester);
        await openNote(tester, note);
        await openSection(tester, 'problems');
        await tapOn(tester, find.bySemanticsLabel('Remove Problem 1'));
        await freezeUnder(tester, h, find.text('Remove Problem 1?'));
        expect(answersOf(h, note).keys.where((path) => path.endsWith('entryRemoved')), isEmpty);
      });

      testWidgets('Add to the problem list: the question goes, naming the Resolved problem: $how', (tester) async {
        final (:h, :note) = await assessed(tester);
        final problems = Problems(h.sync.store!, permissions: h.encounters.user.permissions.toList());
        final earlier = problems.add(
          p1Id,
          title: 'Demo: sore throat',
          code: (system: 'icd10cm', code: 'J02.9', display: 'Acute pharyngitis, unspecified'),
          status: 'new',
        );
        problems.move(earlier, 'resolved');
        await openNote(tester, note);
        await openSection(tester, 'problems');
        await tapOn(tester, find.bySemanticsLabel(RegExp('^Add to the problem list')));
        await freezeUnder(tester, h, find.text('“Demo: sore throat” is on the list as Resolved.'));
        expect([for (final p in problems.problemsOf(p1Id)!) p.id], [earlier]);
      });
    }
  });

  testWidgets('a note the phone doesn’t hold says so', (tester) async {
    await signInToChart(tester);
    await openNote(tester, '0f000000-0000-4000-8000-000000000001');
    expect(find.text('This note isn’t on this phone. Connect to open it.'), findsOneWidget);
  });

  // What a box being typed in holds is saved as the box loses focus ("Save & Close while typing",
  // above); no other focus is taken (verification of w2fix-r2, question 3).
  group('saving what is typed takes the focus only from a box', () {
    Future<void> socialNote(WidgetTester tester) async {
      final h = await signInToChart(tester);
      final visit = startVisit(h, kind: VisitKind.nonMedical);
      await openNote(tester, await chart(tester, h, visit, 'social_needs'));
    }

    final continueButton = find.widgetWithText(FilledButton, 'Continue');

    testWidgets('Continue pressed with nothing on the note focused, by touch: the summary opens, and Tab goes '
        'into it', (tester) async {
      await socialNote(tester);
      final route = FocusScope.of(tester.element(find.byType(NoteScreen)));
      expect(FocusManager.instance.primaryFocus, route, reason: 'nothing on the note is focused');
      await tapOn(tester, continueButton);
      expect(find.byType(SummaryScreen), findsOneWidget);
      await tab(tester);
      expect(focusWithin(find.byType(SummaryScreen)), isTrue, reason: focused());
      expectRinged(tester, 'Tab on the summary');
    });

    testWidgets('Continue pressed from the keyboard keeps the focus: back from the summary, it is on Continue, '
        'ringed', (tester) async {
      await socialNote(tester);
      await tabInto(tester, continueButton);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      expect(find.byType(SummaryScreen), findsOneWidget);
      // Back from the keyboard too: the summary's back button.
      await tabInto(tester, find.byType(BackButton));
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      expect(find.byType(SummaryScreen), findsNothing);
      expect(focusWithin(continueButton), isTrue, reason: focused());
      expectRinged(tester, 'Continue');
    });
  });

  // The form glides a section's header into view as it opens (note_form.dart's `_reveal`). The section
  // above closing pushes the header out of sight first; the ring leaves the app's glide to bring it
  // back (verification of w2fix-r4, V4-3).
  testWidgets('at 200% text, History of present illness opened from the keyboard glides into view, ringed', (
    tester,
  ) async {
    final h = await signInToChart(tester, run: runs[3]);
    final visit = startVisit(h);
    await openNote(tester, await chart(tester, h, visit, 'general_primary_care'));
    final header = find.byKey(const ValueKey('form.section.hpi'));
    await tabInto(tester, header);
    final position = Scrollable.of(tester.element(header)).position;
    final offsets = [position.pixels];
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    for (var frame = 0; frame < 16; frame++) {
      await tester.pump(const Duration(milliseconds: 16));
      offsets.add(position.pixels);
    }
    await settle(tester);
    expect(offsets.last, lessThan(offsets.first), reason: 'the list goes back up to the header: $offsets');
    for (var i = 1; i < offsets.length; i++) {
      expect(offsets[i] - offsets[i - 1], inInclusiveRange(-200, 0), reason: 'a glide, one way, frame $i: $offsets');
    }
    expect(focusWithin(header), isTrue, reason: focused());
    expectRinged(tester, 'History of present illness');
  });
}
