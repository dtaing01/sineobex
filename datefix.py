"""The note form's and the correction sheet's date fields hold a date's range to the screen's
clock (todayOf), as every other date on the phone does, not the phone's real clock."""
import sys
M = '<scratch>/land-p0/apps/mobile/'

def edit(rel, pairs):
    p = M + rel
    s = open(p, encoding='utf-8').read()
    for old, new in pairs:
        n = s.count(old)
        assert n == 1, (rel, old[:60], n)
        s = s.replace(old, new)
    open(p, 'w', encoding='utf-8').write(s)

edit('lib/features/forms/field_host.dart', [
    ("    this.cell,\n  });", "    this.cell,\n    this.today,\n  });"),
    ("  final String? cell;\n",
     "  final String? cell;\n\n"
     "  /// Today by the screen's clock, which a date's range (`past`, `future`) is held to; null reads the\n"
     "  /// phone's own. Passed on to the fields of a group.\n"
     "  final DateTime? today;\n"),
    ("      final DateDef f => DateField(\n        key: key,\n        field: f,\n        value: value is String ? value : null,\n        onChanged: change,\n        enabled: enabled,\n      ),",
     "      final DateDef f => DateField(\n        key: key,\n        field: f,\n        value: value is String ? value : null,\n        onChanged: change,\n        enabled: enabled,\n        today: today,\n      ),"),
    ("            FieldHost(field: c, path: '$p.${c.id}', answers: answers, enabled: enabled, actions: actions),",
     "            FieldHost(field: c, path: '$p.${c.id}', answers: answers, enabled: enabled, actions: actions, today: today),"),
])
edit('lib/features/forms/note_form.dart', [
    ("    this.clock = DateTime.now,\n  });", "    this.clock = DateTime.now,\n    this.today,\n  });"),
    ("  /// The time an entry is added, its `entryAt`.\n  final DateTime Function() clock;\n",
     "  /// The time an entry is added, its `entryAt`.\n  final DateTime Function() clock;\n\n"
     "  /// Today by the screen's clock, which a date's range is held to; null reads the phone's own.\n"
     "  final DateTime? today;\n"),
    ("          // A grid's cell itself, not a field of a group in it.\n          cell: node.parent?.cell == node ? path : null,\n        );",
     "          // A grid's cell itself, not a field of a group in it.\n          cell: node.parent?.cell == node ? path : null,\n          today: widget.today,\n        );"),
])
edit('lib/features/encounters/note_screen.dart', [
    ("import '../patients/patient_widgets.dart' show FrozenNotice, WideButton, showDone;",
     "import '../patients/patient_widgets.dart' show FrozenNotice, WideButton, showDone, todayOf;"),
    ("                openSection: _reopen ?? widget.openSection,\n              ),",
     "                openSection: _reopen ?? widget.openSection,\n                today: todayOf(ref),\n              ),"),
])
edit('lib/features/encounters/correction_sheet.dart', [
    ("/// when the sheet was closed without one.\nFuture<String?> showCorrectionSheet(\n  BuildContext context,\n  EncounterServices services, {\n  required NoteView note,\n  required String path,\n}) =>",
     "/// when the sheet was closed without one. [today] is the screen's, which a date's range is held to.\nFuture<String?> showCorrectionSheet(\n  BuildContext context,\n  EncounterServices services, {\n  required NoteView note,\n  required String path,\n  DateTime? today,\n}) =>"),
    ("      child: _Correction(services: services, note: note, path: path),",
     "      child: _Correction(services: services, note: note, path: path, today: today),"),
    ("  const _Correction({required this.services, required this.note, required this.path});\n  final EncounterServices services;\n  final NoteView note;\n  final String path;\n",
     "  const _Correction({required this.services, required this.note, required this.path, this.today});\n  final EncounterServices services;\n  final NoteView note;\n  final String path;\n  final DateTime? today;\n"),
    ("        ? FieldHost(field: field, path: path, answers: answers, cell: own)\n        : FieldHost(field: field, path: own, answers: answers);",
     "        ? FieldHost(field: field, path: path, answers: answers, cell: own, today: widget.today)\n        : FieldHost(field: field, path: own, answers: answers, today: widget.today);"),
])
edit('lib/features/encounters/visit_screen.dart', [
    ("import '../patients/patient_widgets.dart' show SectionHeading, WideButton, confirm, showDone;",
     "import '../patients/patient_widgets.dart' show SectionHeading, WideButton, confirm, showDone, todayOf;"),
    ("    final id = await showCorrectionSheet(context, services, note: held, path: item.path);",
     "    final id = await showCorrectionSheet(context, services, note: held, path: item.path, today: todayOf(ref));"),
])
edit('test/features/encounters/correction_sheet_test.dart', [
    ("    expect(corrections(h), isEmpty);\n    final month = inSheet(find.byKey(const ValueKey('phi.form.date.month')));",
     "    expect(corrections(h), isEmpty);\n"
     "    // December 1 is after the harness's today (October 20) and, since December 2026, before the\n"
     "    // phone's own clock: the sheet holds a date's range to the screen's clock.\n"
     "    final month = inSheet(find.byKey(const ValueKey('phi.form.date.month')));"),
])
edit('test/features/forms/field_host_test.dart', [
    ("    testWidgets('inside a group gets the screen’s handler too', (tester) async {",
     "    testWidgets('inside a group gets the screen’s handler too', (tester) async {"),
])
# The unit test: before the last closing brace of main.
p = M + 'test/features/forms/field_host_test.dart'
s = open(p, encoding='utf-8').read()
assert s.endswith('  });\n}\n'), repr(s[-20:])
test = '''
  testWidgets('a date’s range is held to the screen’s today, in a group’s fields too', (tester) async {
    final next = fieldOf({
      'id': 'next',
      'kind': 'group',
      'layout': 'stack',
      'label': 'Demo: next',
      'fields': [
        {'id': 'follow_up', 'kind': 'date', 'range': 'future', 'label': 'Follow-up date'},
      ],
    });
    // June 1, 2000 is after the screen's today and long before the phone's own clock.
    Future<TestAnswers> typed(DateTime? today) async {
      final answers = TestAnswers();
      await tester.pumpWidget(const SizedBox.shrink());
      await pumpField(tester, FieldHost(field: next, path: 'demo.next', answers: answers, today: today));
      for (final (part, text) in [('month', '6'), ('day', '1'), ('year', '2000')]) {
        final box = find.byKey(ValueKey('phi.form.follow_up.$part'));
        await tester.ensureVisible(box);
        await tester.enterText(box, text);
        await tester.pump();
      }
      await tester.pump(typingPause);
      return answers;
    }

    expect((await typed(DateTime(2000, 1, 1))).changes, [('demo.next.follow_up', '2000-06-01')]);
    expect((await typed(null)).changes, isEmpty);
    expect(find.text('The date can’t be before today.'), findsOneWidget);
  });
'''
s = s[:-2] + test + '}\n'
open(p, 'w', encoding='utf-8').write(s)
print('ok')
