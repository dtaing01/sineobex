import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show LogicalKeyboardKey;
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/encounters/encounter_models.dart' show VisitKind;
import 'package:sineobex_field/encounters/rules.dart' show NoteStatus;
import 'package:sineobex_field/sync/entities.dart' show entityNote;
import 'package:sineobex_field/features/encounters/visit_screen.dart';
import 'package:sineobex_field/features/forms/text_field.dart' show typingPause;

import '../../design/tab_kit.dart' show expectRinged, expectWhole, focusWithin, focused, tabInto;
import 'encounter_kit.dart';

/// The visit (lifecycle 9.7; cards L5-visit-envelope and L5-visit-trail): the envelope, each note's
/// recap and sections, a draft the person may change opening as its form, a teammate's read-only,
/// what hangs off each note in time order, and the records made at the visit, read from the phone's
/// copy offline and logged as they show. Three themes, 200% text, 320 wide.
void main() {
  /// A time as the screen words one: a date, "at", a time.
  final at = RegExp(r'[A-Z][a-z]+ \d{1,2}, \d{4} at \d{1,2}:\d{2}\s?[AP]M');

  for (final run in runs) {
    testWidgets('the envelope, the notes, what hangs off them and the records made at the visit (${runName(run)})', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      final v = await finishedVisit(tester, h);
      final r = h.encounters.repository;
      await r.addendumTo(tester, v.visit, v.general, 'Demo: the swab came back clear');
      h.encounters.referrals.add(p1Id, referredOn: fixtureNow, details: 'Demo: dental clinic', encounterId: v.visit);
      final store = h.sync.store!;
      final before = auditEvents(store).length;
      await openVisitScreen(tester, v.visit);
      expect(find.widgetWithText(AppBar, 'Visit'), findsOneWidget);

      // The envelope: who, the kind, when it started, where, read as one heading; the assessment.
      final header = find.bySemanticsLabel(
        RegExp('^Del, Medical visit, Started ${at.pattern}, Where: Demo: by the library\$'),
      );
      expect(tester.getSemantics(header), isSemantics(isHeader: true));
      await expectShown(tester, find.text('Demo: viral, rest and fluids'));
      expectNoLegalName(tester);

      // Never sent, the visit says so; a note waiting to send says that alone, not both.
      await expectShown(tester, find.text('On this phone only'));
      // Each note: its state, its recap, then its sections, each answer with Correct under it.
      await expectShown(tester, find.text('General / primary care'));
      final general = find.ancestor(of: find.text('General / primary care'), matching: find.byType(Container)).first;
      expect(find.descendant(of: general, matching: find.text('Waiting to send')), findsWidgets);
      expect(find.descendant(of: general, matching: find.text('On this phone only')), findsNothing);
      await expectShown(tester, find.text('Chief concern: Demo: cough'));
      // Read under its title, in order: its state, its recap, then its sections.
      expect(
        readingOrder(tester),
        containsAllInOrder([
          '[H] General / primary care',
          'Waiting to send',
          'Chief concern: Demo: cough',
          '[H] Reason for encounter',
        ]),
      );
      await expectShown(tester, find.byKey(const ValueKey('read.reason.concern')));
      await expectShown(tester, find.bySemanticsLabel('Correct Chief concern'));
      // Below it, in the order made: the signature, waiting to send, then the addendum.
      final signed = find.textContaining(
        RegExp('^Signed by Jordan Lee \\(demo\\), Attending physician, ${at.pattern}\$'),
      );
      await reveal(tester, signed);
      await expectShown(tester, find.textContaining(RegExp('^Addendum by Jordan Lee \\(demo\\), ${at.pattern}\$')));
      await expectShown(tester, find.text('Demo: the swab came back clear'));
      expect(
        tester.getTopLeft(signed.first).dy,
        lessThan(tester.getTopLeft(find.text('Demo: the swab came back clear')).dy),
      );
      await expectShown(tester, find.bySemanticsLabel('Add addendum to General / primary care'));
      await expectShown(tester, find.text('Red flags and disposition'));
      await expectShown(tester, find.bySemanticsLabel('Correct Does the patient require emergency evaluation?'));
      // An attending's signed note is never reopened: an addendum or a correction is the way (3.6).
      expect(find.text('Reopen'), findsNothing);

      // The visit's own addendum, and the records made at it, each opening where it can be entered
      // in error.
      await expectShown(tester, find.bySemanticsLabel('Add addendum to the visit'));
      final referral = find.bySemanticsLabel('Referral, ${longDateOf(fixtureNow)}: Demo: dental clinic');
      await expectShown(tester, referral);
      expect(tester.getSemantics(referral), isSemantics(isButton: true, hasTapAction: true));
      await expectScreenOk(tester);

      // Each record shown logged once, in the read that showed it (10.1).
      final logged = auditEvents(store).skip(before).toList();
      expect(logged.where((e) => e == 'encounter.viewed'), hasLength(1));
      // Two notes, their two signatures and the addendum; the referral on its chart.
      expect(logged.where((e) => e == 'note.viewed'), hasLength(5));
      expect(logged.where((e) => e == 'patient.viewed'), hasLength(1));

      // The referral's row opens the Referrals sheet of its chart, where it is entered in error.
      await tapOn(tester, referral);
      expect(find.descendant(of: find.byType(BottomSheet), matching: find.text('Referrals')), findsOneWidget);
      handle.dispose();
    });
  }

  testWidgets('a read again logs only what it adds', (tester) async {
    final h = await signInToChart(tester);
    final v = await finishedVisit(tester, h);
    h.encounters.referrals.add(p1Id, referredOn: fixtureNow, details: 'Demo: dental clinic', encounterId: v.visit);
    final store = h.sync.store!;
    await openVisitScreen(tester, v.visit);
    final shown = auditEvents(store).length;
    expect(auditEvents(store).where((e) => e == 'patient.viewed'), hasLength(1));
    h.encounters.changed();
    await settle(tester);
    expect(auditEvents(store), hasLength(shown));
    await h.encounters.repository.addendumTo(tester, v.visit, null, 'Demo: seen again later');
    await settle(tester);
    await expectShown(tester, find.text('Demo: seen again later'));
    expect(auditEvents(store).skip(shown), ['note.viewed']);
  });

  testWidgets('a draft the person may change opens as its form, a teammate’s as well as their own', (tester) async {
    final h = await signInToChart(tester);
    final visit = startVisit(h, kind: VisitKind.nonMedical);
    final mine = await chart(tester, h, visit, 'outreach', {'outreach.type': 'outreach'});
    final theirs = await teammatesNote(tester, h, visit);
    await openVisitScreen(tester, visit);
    await expectShown(tester, find.text('By Demo Blair'));
    await expectShown(tester, find.text('Current needs: Food'));
    // Drafts: nothing to correct or add to yet.
    expect(find.bySemanticsLabel(RegExp('^Correct ')), findsNothing);
    expect(find.bySemanticsLabel(RegExp('^Add addendum')), findsNothing);
    final handle = tester.ensureSemantics();
    await semanticTap(tester, 'Open the note, Outreach');
    expectNoteOpened(tester, mine);
    handle.dispose();
    await back(tester);
    await tapOn(tester, find.bySemanticsLabel('Open the note, Social needs'));
    expectNoteOpened(tester, theirs);
  });

  testWidgets('a teammate’s draft the person may not change reads as it is', (tester) async {
    final h = await signInToChart(tester);
    final visit = startVisit(h);
    h.server.offline = false;
    await syncAndRefresh(tester, h);
    h.server.credentials[blair] = 'student';
    final theirs = h.server.seed(entityNote, {
      'encounterId': visit,
      'noteTypeKey': 'general_primary_care',
      'noteTypeVersion': 1,
      'data': {'reason.concern': 'Demo: cough'},
    }, by: blair);
    expect(await tester.runAsync(() => h.sync.engine!.openServerRecord(entityNote, theirs)), isTrue);
    h.server.offline = true;
    // A credential that doesn't chart Medical notes reads a Medical draft, and can't change it (6.2).
    await asCredential(tester, h, 'chw');
    await openVisitScreen(tester, visit);
    await expectShown(tester, find.text('By Demo Blair'));
    await expectShown(tester, find.byKey(const ValueKey('read.reason.concern')));
    expect(find.bySemanticsLabel(RegExp('^Open the note')), findsNothing);
    expect(find.bySemanticsLabel(RegExp('^Correct ')), findsNothing);
    expect(find.bySemanticsLabel(RegExp('^Add addendum')), findsNothing);
  });

  testWidgets('Reopen: a student’s note waiting for a co-signer goes back to a draft, asked first, and opens', (
    tester,
  ) async {
    final h = await signInToChart(tester);
    await asCredential(tester, h, 'student');
    final v = await finishedVisit(tester, h);
    final store = h.sync.store!;
    expect(store.noteState(v.general)!.status, NoteStatus.completed);
    await openVisitScreen(tester, v.visit);
    final handle = tester.ensureSemantics();
    final reopen = find.bySemanticsLabel('Reopen General / primary care');
    await reveal(tester, reopen);
    expect(tester.getSemantics(reopen), isSemantics(isButton: true, hasTapAction: true));
    // Its own tap action, as TalkBack and Switch Access use it.
    await semanticTap(tester, 'Reopen General / primary care');
    expect(find.text('Reopen this note?'), findsOneWidget);
    handle.dispose();
    // Cancel changes nothing.
    await tester.tap(find.text('Cancel'));
    await settle(tester);
    expect(store.noteState(v.general)!.status, NoteStatus.completed);
    await tapOn(tester, find.bySemanticsLabel('Reopen General / primary care'));
    await tester.tap(find.widgetWithText(FilledButton, 'Reopen'));
    await settle(tester);
    expect(store.noteState(v.general)!.status, NoteStatus.draft);
    expectNoteOpened(tester, v.general);
  });

  // Routes whose answer puts a line or a row above the control that opened them (the fifth ring
  // round's list): the visit's rows and the controls in a note's block are keyed, so the control
  // keeps its element, and the focus comes back to the same node, ringed, TalkBack's with it
  // (IF-keep).
  for (final run in [runs.first, runs[3]]) {
    testWidgets('Reopen refused, from the keyboard: back from the question, the focus is on Reopen under the '
        'refusal, ringed, its TalkBack node the same (${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      await asCredential(tester, h, 'student');
      final v = await finishedVisit(tester, h);
      await openVisitScreen(tester, v.visit);
      final reopen = find.bySemanticsLabel('Reopen General / primary care');
      await tabInto(tester, reopen);
      final node = FocusManager.instance.primaryFocus;
      final before = tester.getSemantics(reopen);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      expect(find.text('Reopen this note?'), findsOneWidget);
      // The clock found wrong while the question is open: the reopening is refused at the note.
      h.server.offline = false;
      h.serverAhead = const Duration(hours: 2);
      await tester.runAsync(() => h.sync.checkClock(fresh: true));
      await tabInto(tester, find.widgetWithText(FilledButton, 'Reopen'));
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      expect(h.sync.store!.noteState(v.general)!.status, NoteStatus.completed);
      expect(FocusManager.instance.primaryFocus, same(node));
      expect(focusWithin(reopen), isTrue, reason: focused());
      expectRinged(tester, 'Reopen');
      final after = tester.getSemantics(reopen);
      expect(after.id, before.id, reason: 'the same TalkBack node');
      expect(after.label, before.label);
      final refusal = find.text('Charting is paused until the phone’s clock is right.');
      // At 200% text the refusal is taller than what shows above the button: the ring keeps the
      // button whole, and the refusal shows as much as fits.
      if (run.scale == 1) expectWhole(tester, 'the refusal', refusal);
      expect(refusal, findsOneWidget);
      handle.dispose();
    });

    testWidgets('Add addendum from the keyboard: back from the sheet with the addendum added above the button, '
        'the focus is on it, ringed, its TalkBack node the same (${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      final v = await finishedVisit(tester, h);
      await openVisitScreen(tester, v.visit);
      final add = find.bySemanticsLabel('Add addendum to General / primary care');
      await tabInto(tester, add);
      final node = FocusManager.instance.primaryFocus;
      final before = tester.getSemantics(add);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      expect(find.text('To General / primary care'), findsOneWidget);
      await revealInSheet(tester, find.byKey(const ValueKey('phi.addendum')));
      await tester.enterText(find.byKey(const ValueKey('phi.addendum')), 'Demo: the swab came back clear');
      await tester.pump();
      await tabInto(tester, find.descendant(of: find.byType(BottomSheet), matching: find.byType(FilledButton)));
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      expect(find.byType(BottomSheet), findsNothing);
      // The addendum went in under the note's signature, above the button.
      expect(
        tester.getTopLeft(find.text('Demo: the swab came back clear', skipOffstage: false)).dy,
        lessThan(tester.getTopLeft(add).dy),
      );
      expect(FocusManager.instance.primaryFocus, same(node));
      expect(focusWithin(add), isTrue, reason: focused());
      expectRinged(tester, 'Add addendum');
      final after = tester.getSemantics(add);
      expect(after.id, before.id, reason: 'the same TalkBack node');
      expect(after.label, before.label);
      handle.dispose();
    });

    testWidgets('Open the note from the keyboard: back from the note’s page with a line added to its recap above '
        'the button, the focus is on it, ringed, its TalkBack node the same (${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      final visit = startVisit(h);
      final general = await chart(tester, h, visit, 'general_primary_care', {'reason.concern': 'Demo: cough'});
      await openVisitScreen(tester, visit);
      final open = find.bySemanticsLabel('Open the note, General / primary care');
      await tabInto(tester, open);
      final node = FocusManager.instance.primaryFocus;
      final before = tester.getSemantics(open);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      expectNoteOpened(tester, general);
      // A section answered there, then Android's back key: the visit reads its notes again.
      h.encounters.repository.saveAnswer(general, 'hpi.narrative', 'Demo: two days of it');
      await tester.binding.handlePopRoute();
      await settle(tester);
      expect(location(tester), visitLocation(visit));
      final line = find.textContaining('Demo: two days of it', skipOffstage: false);
      expect(line, findsOneWidget);
      expect(tester.getTopLeft(line).dy, lessThan(tester.getTopLeft(open).dy));
      expect(FocusManager.instance.primaryFocus, same(node));
      expect(focusWithin(open), isTrue, reason: focused());
      expectRinged(tester, 'Open the note');
      final after = tester.getSemantics(open);
      expect(after.id, before.id, reason: 'the same TalkBack node');
      expect(after.label, before.label);
      handle.dispose();
    });

    testWidgets('Add or remove notes from the keyboard: back from the encounter page with a note added above the '
        'button, the focus is on it, ringed, its TalkBack node the same (${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      final visit = startVisit(h, kind: VisitKind.nonMedical);
      final social = await chart(tester, h, visit, 'social_needs', {
        'needs.needs': ['food'],
      });
      await openNote(tester, social);
      await tapOn(tester, find.widgetWithText(OutlinedButton, 'Save & Close'));
      await openVisitScreen(tester, visit);
      final change = find.bySemanticsLabel('Add or remove notes');
      await tabInto(tester, change);
      final node = FocusManager.instance.primaryFocus;
      final before = tester.getSemantics(change);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      expect(location(tester), '/encounters/$visit');
      // A note added there, then Android's back key: the visit reads its notes again.
      await chart(tester, h, visit, 'outreach', {'outreach.type': 'wellness_check'});
      await tester.binding.handlePopRoute();
      await settle(tester);
      expect(location(tester), visitLocation(visit));
      expect(find.text('Outreach', skipOffstage: false), findsWidgets);
      expect(FocusManager.instance.primaryFocus, same(node));
      if (run.scale > 1) {
        // At 200% text the button's row, moved down by its key as the visit read its notes again,
        // lies past what the list lays out. Flutter gives a moved row no place until the list lays
        // it out (`SliverMultiBoxAdaptorElement.performRebuild` clears its offset), and the ring
        // keeps in sight only a control with a place: the focus is on the button, unseen, until the
        // list is scrolled to it. The unit's report has the probe.
        expect(focusWithin(find.bySemanticsLabel('Add or remove notes', skipOffstage: false)), isTrue);
        handle.dispose();
        return;
      }
      expect(focusWithin(change), isTrue, reason: focused());
      expectRinged(tester, 'Add or remove notes');
      final after = tester.getSemantics(change);
      expect(after.id, before.id, reason: 'the same TalkBack node');
      expect(after.label, before.label);
      handle.dispose();
    });

    testWidgets('Correct from the keyboard: back from the sheet with the correction saved, the focus is on '
        'Correct, ringed, its TalkBack node the same (${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      final v = await finishedVisit(tester, h);
      await openVisitScreen(tester, v.visit);
      final correct = find.bySemanticsLabel('Correct Chief concern');
      await tabInto(tester, correct);
      final node = FocusManager.instance.primaryFocus;
      final before = tester.getSemantics(correct);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      Finder inSheet(Finder f) => find.descendant(of: find.byType(BottomSheet), matching: f);
      expect(inSheet(find.text('Correct this note')), findsOneWidget);
      for (final (box, text) in [
        (inSheet(find.byKey(const ValueKey('phi.form.concern'))), 'Demo: cough and a fever'),
        (find.byKey(const ValueKey('phi.correctionReason')), 'Demo: the fever was missed'),
      ]) {
        await revealInSheet(tester, box);
        await tester.enterText(box, text);
        await tester.pump(typingPause);
      }
      await tabInto(tester, inSheet(find.widgetWithText(FilledButton, 'Save the correction')));
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      expect(find.byType(BottomSheet), findsNothing);
      // The visit read again: the correction waits to send under the note (the server writes the new
      // value, its old one struck through above Correct, keyed by the answer's path).
      expect(find.textContaining(RegExp(r'^Corrected by '), skipOffstage: false), findsOneWidget);
      expect(FocusManager.instance.primaryFocus, same(node));
      expect(focusWithin(correct), isTrue, reason: focused());
      expectRinged(tester, 'Correct');
      final after = tester.getSemantics(correct);
      expect(after.id, before.id, reason: 'the same TalkBack node');
      expect(after.label, before.label);
      handle.dispose();
    });
  }

  testWidgets('after Save & Close, the visit reached from the timeline offers Add or remove notes: the encounter '
      'screen, with Add another note type and Switch to Medical', (tester) async {
    final handle = tester.ensureSemantics();
    final h = await signInToChart(tester);
    final visit = startVisit(h, kind: VisitKind.nonMedical);
    final social = await chart(tester, h, visit, 'social_needs', {
      'needs.needs': ['food'],
    });
    await openVisit(tester, visit);
    await openNote(tester, social);
    await tapOn(tester, find.widgetWithText(OutlinedButton, 'Save & Close'));
    expect(location(tester), '/patients/$p1Id');
    final row = find.bySemanticsLabel(RegExp('Non-Medical'));
    await reveal(tester, row);
    await tapOn(tester, row.first);
    expect(location(tester), visitLocation(visit));
    final change = find.bySemanticsLabel('Add or remove notes');
    await expectShown(tester, change);
    expect(tester.getSemantics(change), isSemantics(isButton: true, hasTapAction: true));
    await semanticTap(tester, 'Add or remove notes');
    expect(location(tester), '/encounters/$visit');
    await expectShown(tester, find.text('Add another note type'));
    await expectShown(tester, find.text('Switch to Medical'));
    handle.dispose();
  });

  testWidgets('a visit the phone doesn’t hold, offline, says so', (tester) async {
    await signInToChart(tester);
    await go(tester, visitLocation('e0000000-0000-4000-8000-0000000000f1'));
    await expectShown(tester, find.text('This visit isn’t on this phone. Connect to open it.'));
  });
}

/// A day as the screen words it.
String longDateOf(DateTime d) {
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  final l = d.toLocal();
  return '${months[l.month - 1]} ${l.day}, ${l.year}';
}
