import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show LogicalKeyboardKey;
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/tokens.dart' show FieldTheme;
import 'package:sineobex_field/encounters/encounter_repository.dart' hide Expanded;
import 'package:sineobex_field/features/forms/text_field.dart' show typingPause;
import 'package:sineobex_field/sync/entities.dart' show entityCorrection;

import '../../design/tab_kit.dart' show expectRinged, expectWhole, focusWithin, focused, tab, tabInto;
import 'encounter_kit.dart';

/// The correction sheet (lifecycle 3.6, 9.7; card L5-correction-sheet): the answer's labels and its
/// value now, the field's own input starting from it, a reason, the patient's request with its two
/// choices, another answer added, and the answers a change makes needed asked for with it; every
/// rule the domain layer's, offline. Three themes, 200% text, 320 wide.
void main() {
  Finder inSheet(Finder f) => find.descendant(of: find.byType(BottomSheet), matching: f);
  final concernBox = inSheet(find.byKey(const ValueKey('phi.form.concern')));
  final reasonBox = find.byKey(const ValueKey('phi.correctionReason'));

  /// The corrections waiting in the outbox, as sent.
  List<Map<String, Object?>> corrections(AppHarness h) => [
    for (final e in h.sync.store!.outbox())
      if (e.entity == entityCorrection && e.op == 'create') e.value! as Map<String, Object?>,
  ];

  Future<void> typeIn(WidgetTester tester, Finder box, String text) async {
    await revealInSheet(tester, box);
    await tester.enterText(box, text);
    await tester.pump(typingPause);
    // Done on the keyboard: a focused box keeps its caret on screen, which pulls the sheet back.
    FocusManager.instance.primaryFocus?.unfocus();
    await settle(tester);
  }

  for (final run in runs) {
    testWidgets('an answer, its value now, its own input, a reason: saved offline (${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      final v = await finishedVisit(tester, h);
      await openVisitScreen(tester, v.visit);
      await tapOn(tester, find.bySemanticsLabel('Correct Chief concern'));
      final heading = inSheet(find.text('Correct this note'));
      expect(tester.getSemantics(heading), isSemantics(isHeader: true));
      await revealInSheet(tester, inSheet(find.text('Now: Demo: cough')));
      // The answer's heading, its value now and its input, each read once, in that order.
      expect(readingOrder(tester), containsAllInOrder(['[H] Chief concern', 'Now: Demo: cough', '[F] Chief concern']));
      // The field's own input, starting from what the note says.
      await revealInSheet(tester, concernBox);
      expect(tester.widget<TextField>(concernBox).controller!.text, 'Demo: cough');
      await revealInSheet(tester, find.text('0 of 500 characters'));
      await revealInSheet(tester, find.text('The patient asked for this change'));
      await expectScreenOk(tester);

      // Nothing changed yet: said here, nothing sent.
      await tapInSheet(tester, find.widgetWithText(FilledButton, 'Save the correction'));
      await revealInSheet(tester, find.text('Change an answer first.'));
      // No reason: the domain layer's words.
      await typeIn(tester, concernBox, 'Demo: cough and a fever');
      await tapInSheet(tester, find.widgetWithText(FilledButton, 'Save the correction'));
      await revealInSheet(tester, find.text('Give a reason of 3 to 500 characters.'));
      expect(corrections(h), isEmpty);

      await typeIn(tester, reasonBox, 'Demo: the fever was missed');
      await tapInSheet(tester, find.widgetWithText(FilledButton, 'Save the correction'));
      expect(find.byType(BottomSheet), findsNothing);
      expect(find.text('Correction saved'), findsOneWidget);
      final sent = corrections(h).single;
      expect(sent['noteId'], v.general);
      expect(sent['reason'], 'Demo: the fever was missed');
      expect([sent['requestedByPatient'], sent['declined']], [false, false]);
      expect((sent['changes']! as List<Object?>).single, containsPair('newValue', 'Demo: cough and a fever'));
      // Below the note, waiting to send: the server writes the new value and keeps the old.
      await expectShown(tester, find.textContaining(RegExp(r'^Corrected by Jordan Lee \(demo\), .*: Chief concern$')));
      await expectShown(tester, find.text('Reason: Demo: the fever was missed'));
      handle.dispose();
    });
  }

  testWidgets('a freeze while the sheet is open takes the answer off the screen (phase 3’s V1)', (tester) async {
    const frozen = 'Your access to this team ended. Saved records are being sent to a Program Admin.';
    final h = await signInToChart(tester);
    final v = await finishedVisit(tester, h);
    await openVisitScreen(tester, v.visit);
    await tapOn(tester, find.bySemanticsLabel('Correct Chief concern'));
    await revealInSheet(tester, inSheet(find.text('Now: Demo: cough')));
    h.sync.store!.freeze(frozen);
    h.encounters.changed();
    await settle(tester);
    expect(inSheet(find.text(frozen)), findsOneWidget);
    expect(find.text('Now: Demo: cough', skipOffstage: false), findsNothing);
    expect(find.byKey(const ValueKey('phi.form.concern'), skipOffstage: false), findsNothing);
  });

  testWidgets('Correct acts by its own tap action, and its read logs only what the screen hadn’t shown', (
    tester,
  ) async {
    final handle = tester.ensureSemantics();
    final h = await signInToChart(tester);
    final v = await finishedVisit(tester, h);
    await openVisitScreen(tester, v.visit);
    final store = h.sync.store!;
    final before = auditEvents(store).length;
    final correct = find.bySemanticsLabel('Correct Chief concern');
    await reveal(tester, correct);
    expect(tester.getSemantics(correct), isSemantics(isButton: true, hasTapAction: true));
    await semanticTap(tester, 'Correct Chief concern');
    await revealInSheet(tester, inSheet(find.text('Now: Demo: cough')));
    // The note and its sign-off were shown already: reading it for the sheet logs nothing again.
    expect(auditEvents(store).skip(before), isEmpty);
    handle.dispose();
  });

  testWidgets('the patient asked: Make the change or Record that it was declined', (tester) async {
    final h = await signInToChart(tester);
    final v = await finishedVisit(tester, h);
    await openVisitScreen(tester, v.visit);
    await tapOn(tester, find.bySemanticsLabel('Correct Chief concern'));
    expect(find.widgetWithText(FilledButton, 'Make the change'), findsNothing);
    await tapInSheet(tester, find.text('The patient asked for this change'));
    await revealInSheet(tester, find.widgetWithText(FilledButton, 'Make the change'));
    await revealInSheet(tester, find.widgetWithText(OutlinedButton, 'Record that it was declined'));
    expect(find.widgetWithText(FilledButton, 'Save the correction'), findsNothing);
    await typeIn(tester, concernBox, 'Demo: no cough');
    await typeIn(tester, reasonBox, 'Demo: the visit notes say otherwise');
    await tapInSheet(tester, find.widgetWithText(OutlinedButton, 'Record that it was declined'));
    expect(find.text('Declined request recorded'), findsOneWidget);
    final sent = corrections(h).single;
    expect([sent['requestedByPatient'], sent['declined']], [true, true]);
    await expectShown(
      tester,
      find.textContaining(RegExp(r'^The patient asked to change Chief concern\. Declined by Jordan Lee \(demo\), ')),
    );
  });

  testWidgets('another answer added, and one removed again', (tester) async {
    final h = await signInToChart(tester);
    final v = await finishedVisit(tester, h);
    await openVisitScreen(tester, v.visit);
    await tapOn(tester, find.bySemanticsLabel('Correct Follow up'));
    await tapInSheet(tester, find.widgetWithText(OutlinedButton, 'Correct another answer'));
    await revealInSheet(tester, find.text('Which answer?'));
    await tapInSheet(tester, find.widgetWithText(OutlinedButton, 'Does the patient require emergency evaluation?'));
    await revealInSheet(tester, find.text('Now: NO'));
    await tapInSheet(
      tester,
      find.bySemanticsLabel('Remove Does the patient require emergency evaluation? from this correction'),
    );
    expect(find.text('Now: NO'), findsNothing);
    expect(find.bySemanticsLabel(RegExp('^Remove ')), findsNothing);
    expect(corrections(h), isEmpty);

    // Added again and removed by its own tap action, as Switch Access and Voice Access reach it, with
    // a screen reader on: focus goes to Correct another answer, not nowhere (review finding PX-5).
    final handle = tester.ensureSemantics();
    tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(
      accessibleNavigation: true,
    );
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    await tapInSheet(tester, find.widgetWithText(OutlinedButton, 'Correct another answer'));
    await tapInSheet(tester, find.widgetWithText(OutlinedButton, 'Does the patient require emergency evaluation?'));
    await revealInSheet(tester, find.text('Now: NO'));
    await semanticTap(tester, 'Remove Does the patient require emergency evaluation? from this correction');
    expect(find.text('Now: NO'), findsNothing);
    expect(FocusManager.instance.primaryFocus?.debugLabel, 'correct another answer');
    expect(corrections(h), isEmpty);
    handle.dispose();
  });

  testWidgets('an answer removed while Which answer? is open closes the list, and focus goes to Correct another '
      'answer (review finding VX-5)', (tester) async {
    final handle = tester.ensureSemantics();
    final h = await signInToChart(tester);
    final r = h.encounters.repository;
    final visit = startVisit(h);
    await chart(tester, h, visit, 'general_primary_care', {
      'reason.concern': 'Demo: cough',
      'reason.reasons': ['new_concern'],
      'hpi.narrative': 'Demo: three days',
    });
    final flags = noteOfType(h, visit, 'red_flags_disposition')!.id;
    await tester.runAsync(() => r.openNote(flags));
    r
      ..saveAnswer(flags, 'red_flags.emergency', 'no')
      ..saveAnswer(flags, 'follow_up.when', 'next_street_clinic');
    r.saveSummary(visit, 'Demo: viral');
    r.complete((await tester.runAsync<CompletePlan?>(() => r.openComplete(visit)))!);
    await openVisitScreen(tester, visit);
    tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(
      accessibleNavigation: true,
    );
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    await tapOn(tester, find.bySemanticsLabel('Correct Chief concern'));
    await tapInSheet(tester, find.widgetWithText(OutlinedButton, 'Correct another answer'));
    await revealInSheet(tester, find.text('Which answer?'));
    final options = [
      for (final e
          in find
              .descendant(of: find.byType(BottomSheet), matching: find.byType(OutlinedButton), skipOffstage: false)
              .evaluate())
        ((e.widget as OutlinedButton).child as Text?)?.data,
    ].whereType<String>();
    final pick = options.first;
    await tapInSheet(tester, find.widgetWithText(OutlinedButton, pick));
    await tapInSheet(tester, find.widgetWithText(OutlinedButton, 'Correct another answer'));
    await revealInSheet(tester, find.text('Which answer?'));
    await semanticTap(tester, 'Remove $pick from this correction');
    expect(tester.takeException(), isNull);
    expect(find.text('Which answer?'), findsNothing);
    expect(FocusManager.instance.primaryFocus?.debugLabel, 'correct another answer');
    handle.dispose();
  });

  testWidgets('a change that makes another answer needed asks for it, and both go together', (tester) async {
    final h = await signInToChart(tester);
    final v = await finishedVisit(tester, h);
    await openVisitScreen(tester, v.visit);
    await tapOn(tester, find.bySemanticsLabel('Correct Follow up'));
    await tapInSheet(tester, inSheet(find.text('Specific date')));
    await typeIn(tester, reasonBox, 'Demo: a date was set');
    await tapInSheet(tester, find.widgetWithText(FilledButton, 'Save the correction'));
    // The domain layer's words, and the answer it needs, asked for under its own heading.
    await revealInSheet(tester, find.text('This change would leave the note missing something it needs.'));
    await revealInSheet(tester, find.text('Needed with this change'));
    expect(corrections(h), isEmpty);
    // December 1 is after the harness's today (October 22) and, since December 2026, before the
    // phone's own clock: the sheet holds a date's range to the screen's clock.
    final month = inSheet(find.byKey(const ValueKey('phi.form.date.month')));
    await typeIn(tester, month, '12');
    await typeIn(tester, inSheet(find.byKey(const ValueKey('phi.form.date.day'))), '1');
    await typeIn(tester, inSheet(find.byKey(const ValueKey('phi.form.date.year'))), '${fixtureNow.year}');
    await tapInSheet(tester, find.widgetWithText(FilledButton, 'Save the correction'));
    expect(find.text('Correction saved'), findsOneWidget);
    final changes = [
      for (final c in (corrections(h).single['changes']! as List<Object?>).cast<Map<String, Object?>>())
        (c['field'], c['newValue']),
    ];
    expect(
      changes,
      unorderedEquals([('data.follow_up.when', 'specific_date'), ('data.follow_up.date', '${fixtureNow.year}-12-01')]),
    );
  });

  // What an answer's box holds reaches the sheet as the box loses focus; no other focus is taken
  // (verification of w2fix-r2, question 3).
  group('saving takes the focus only from a box being typed in', () {
    final save = find.widgetWithText(FilledButton, 'Save the correction');

    Future<AppHarness> openSheet(WidgetTester tester) async {
      final h = await signInToChart(tester);
      final v = await finishedVisit(tester, h);
      await openVisitScreen(tester, v.visit);
      await tapOn(tester, find.bySemanticsLabel('Correct Chief concern'));
      return h;
    }

    testWidgets('Save pressed while the answer’s box is still being typed in: what it holds is the change', (
      tester,
    ) async {
      final h = await openSheet(tester);
      await typeIn(tester, reasonBox, 'Demo: the fever was missed');
      await revealInSheet(tester, concernBox);
      await tester.enterText(concernBox, 'Demo: cough and a fever');
      await tester.pump();
      await tapInSheet(tester, save);
      expect(find.text('Correction saved'), findsOneWidget);
      expect(
        (corrections(h).single['changes']! as List<Object?>).single,
        containsPair('newValue', 'Demo: cough and a fever'),
      );
    });

    testWidgets('Save pressed with nothing in the sheet focused, by touch: it says why, and Tab goes into the sheet', (
      tester,
    ) async {
      await openSheet(tester);
      final route = FocusScope.of(tester.element(inSheet(find.text('Correct this note'))));
      expect(FocusManager.instance.primaryFocus, route, reason: 'nothing in the sheet is focused');
      await tapInSheet(tester, save);
      await settle(tester);
      await revealInSheet(tester, find.text('Change an answer first.'));
      expect(FocusManager.instance.primaryFocus, route, reason: focused());
      await tab(tester);
      expect(focusWithin(find.byType(BottomSheet)), isTrue, reason: focused());
      expectRinged(tester, 'Tab in the sheet');
    });

    for (final (type, label, asked) in [
      (FilledButton, 'Save the correction', false),
      (FilledButton, 'Make the change', true),
      (OutlinedButton, 'Record that it was declined', true),
    ]) {
      testWidgets('$label pressed from the keyboard: it says why, and the focus stays on it, ringed', (tester) async {
        await openSheet(tester);
        if (asked) await tapInSheet(tester, find.text('The patient asked for this change'));
        final pressed = find.widgetWithText(type, label);
        await tabInto(tester, pressed);
        await tester.sendKeyEvent(LogicalKeyboardKey.enter);
        await settle(tester);
        expect(focusWithin(pressed), isTrue, reason: focused());
        expectRinged(tester, label);
        await revealInSheet(tester, find.text('Change an answer first.'));
      });
    }
  });

  // The line saying why goes in above the button pressed. Where the sheet already fills the screen (at
  // 200% text and at 320 px) it pushes the button down the sheet's list, there off the screen: the ring
  // brings it back in sight, the line above it (verification of w2fix-r3, R1).
  group('a button pressed from the keyboard and refused stays in sight, ringed, below the line saying why', () {
    for (final (type, label, asked, run) in [
      (FilledButton, 'Save the correction', false, runs.first),
      (FilledButton, 'Save the correction', false, runs[3]),
      (FilledButton, 'Save the correction', false, runs[4]),
      (FilledButton, 'Make the change', true, runs[3]),
      (OutlinedButton, 'Record that it was declined', true, runs[3]),
    ]) {
      testWidgets('$label (${runName(run)})', (tester) async {
        final h = await signInToChart(tester, run: run);
        final v = await finishedVisit(tester, h);
        await openVisitScreen(tester, v.visit);
        await tapOn(tester, find.bySemanticsLabel('Correct Chief concern'));
        if (asked) await tapInSheet(tester, find.text('The patient asked for this change'));
        // Found wherever it lies, in sight or not: expectRinged says where.
        final pressed = find.widgetWithText(type, label, skipOffstage: false);
        await tabInto(tester, pressed);
        await tester.sendKeyEvent(LogicalKeyboardKey.enter);
        await settle(tester);
        expect(focusWithin(pressed), isTrue, reason: focused());
        expectRinged(tester, '$label, refused');
        expectWhole(tester, 'the line saying why', find.text('Change an answer first.'));
      });
    }

    Future<void> refused(WidgetTester tester, Type type, String label, {required bool asked, required Run run}) async {
      final h = await signInToChart(tester, run: run);
      final v = await finishedVisit(tester, h);
      await openVisitScreen(tester, v.visit);
      await tapOn(tester, find.bySemanticsLabel('Correct Chief concern'));
      if (asked) await tapInSheet(tester, find.text('The patient asked for this change'));
      final pressed = find.widgetWithText(type, label, skipOffstage: false);
      await tabInto(tester, pressed);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      expect(focusWithin(pressed), isTrue, reason: focused());
      expectRinged(tester, '$label, refused');
      expectWhole(tester, 'the line saying why', find.text('Change an answer first.'));
    }

    String sized(Run run) => '${(run.scale * 100).round()}% text${run.narrow ? ', 320 wide' : ''}';

    // Between those sizes the sheet is just short of its full height: the line grows it to full height,
    // moving its list up the screen, and pushes the button down inside it in the same frame (verification
    // of w2fix-r4, V4-1).
    for (final (type, label, asked, scale) in [
      (FilledButton, 'Save the correction', false, 1.15),
      (FilledButton, 'Save the correction', false, 1.2),
      (OutlinedButton, 'Record that it was declined', true, 1.1),
      (OutlinedButton, 'Record that it was declined', true, 1.15),
      (FilledButton, 'Make the change', true, 1.15),
    ]) {
      final run = (theme: FieldTheme.day, scale: scale, narrow: false);
      testWidgets('$label (${sized(run)})', (tester) => refused(tester, type, label, asked: asked, run: run));
    }

    // Every text size from 100% to 200%, and at 320 px from 85% to 130%, in 5% steps.
    for (final run in <Run>[
      for (var p = 100; p <= 200; p += 5) (theme: FieldTheme.day, scale: p / 100, narrow: false),
      for (var p = 85; p <= 130; p += 5) (theme: FieldTheme.day, scale: p / 100, narrow: true),
    ]) {
      testWidgets(
        'Save the correction at ${sized(run)}',
        (tester) => refused(tester, FilledButton, 'Save the correction', asked: false, run: run),
      );
    }
  });

  // Turned to landscape, the sheet's list no longer lays out the button, which it keeps for its focus:
  // the button has no place on the page, so the line saying why going in above it is nothing the ring
  // reads offsets for, which Flutter no longer has for it (verification of w2fix-r5, F1). The turn
  // itself is not undone (the ring's limit).
  testWidgets('Record that it was declined pressed from the keyboard and refused once the phone has turned: '
      'nothing fails', (tester) async {
    final h = await signInToChart(tester, run: runs.first);
    final v = await finishedVisit(tester, h);
    await openVisitScreen(tester, v.visit);
    await tapOn(tester, find.bySemanticsLabel('Correct Chief concern'));
    await tapInSheet(tester, find.text('The patient asked for this change'));
    final pressed = find.widgetWithText(OutlinedButton, 'Record that it was declined', skipOffstage: false);
    await tabInto(tester, pressed);
    tester.view.physicalSize = const Size(844, 390) * tester.view.devicePixelRatio;
    await settle(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await settle(tester);
    expect(tester.takeException(), isNull);
    expect(focusWithin(pressed), isTrue, reason: focused());
    expect(find.text('Change an answer first.', skipOffstage: false), findsOneWidget);
  });
}
