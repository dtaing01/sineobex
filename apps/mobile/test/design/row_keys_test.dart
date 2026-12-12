// A control keeps its focus when a line or a row goes in above it (card IF-keep). A list matches its
// unkeyed rows by place, so a line that goes in above a row gives the row's place to another widget:
// the focus a keyboard left on its control goes elsewhere, its TalkBack node with it, or stays where
// it was on another record's row. A keyed row moves down with its control. `expectGuidelines` holds
// the rule on every screen it checks (`expectRowsKeyed`); these cases hold the check itself.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/theme.dart';
import 'package:sineobex_field/design/tokens.dart';
import 'package:sineobex_field/design/widgets/focus_ring.dart';

import '../helpers/app_harness.dart';

/// [home] under the app's ring, as every screen is: its group round each scroll view is the app's.
Widget app(Widget home) => MaterialApp(
  theme: buildFieldTheme(FieldTheme.day),
  builder: (context, child) => FocusRing(child: child!),
  home: home,
);

Future<void> page(WidgetTester tester, Widget body) async {
  await tester.pumpWidget(app(Scaffold(body: body)));
  await tester.pumpAndSettle();
}

/// What [expectRowsKeyed] says of the screen now: null when it passes.
String? rowsCheck() {
  try {
    expectRowsKeyed();
    return null;
  } on TestFailure catch (e) {
    return e.message;
  }
}

/// The focus node of the button whose words are [label].
FocusNode buttonNode(WidgetTester tester, String label) => Focus.of(tester.element(find.text(label)));

/// A list with a line that goes in above its button when [_LineAbove.show] is pressed from outside.
class _LineAbove extends StatefulWidget {
  const _LineAbove({required this.keyed, this.records = false});
  final bool keyed;

  /// Rows of one kind, one per record, the line a record that sorts first.
  final bool records;

  @override
  State<_LineAbove> createState() => _LineAboveState();
}

class _LineAboveState extends State<_LineAbove> {
  bool shown = false;

  void show() => setState(() => shown = true);

  Widget _row(String record) => Padding(
    key: widget.keyed ? ValueKey('record.$record') : null,
    padding: const EdgeInsets.only(top: 8),
    child: OutlinedButton(onPressed: () {}, child: Text('Demo: open $record')),
  );

  @override
  Widget build(BuildContext context) => ListView(
    children: [
      const Text('Demo: a heading'),
      if (widget.records) ...[
        if (shown) _row('abscess'),
        _row('cough'),
        _row('wound'),
      ] else ...[
        if (shown) ...[const Text('Demo: a refusal said above the button'), const SizedBox(height: 8)],
        OutlinedButton(
          key: widget.keyed ? const ValueKey('demo.save') : null,
          onPressed: () {},
          child: const Text('Demo: save'),
        ),
      ],
    ],
  );
}

void main() {
  group('the check', () {
    testWidgets('a Tab stop in an unkeyed row of a children list fails, naming the stop and the list', (tester) async {
      await page(
        tester,
        ListView(
          children: [
            const Text('Demo: a heading'),
            OutlinedButton(onPressed: () {}, child: const Text('Demo: save')),
          ],
        ),
      );
      final said = rowsCheck();
      expect(said, contains('The Tab stop “Demo: save” sits in row 1 (OutlinedButton (test/design/row_keys_test.dart'));
      expect(said, contains('of the list ListView (test/design/row_keys_test.dart'));
      expect(said, contains('the row has no key'));
    });

    testWidgets('every screen’s guidelines hold it: expectGuidelines fails the same row', (tester) async {
      final handle = tester.ensureSemantics();
      await page(
        tester,
        ListView(
          children: [
            const Text('Demo: a heading'),
            OutlinedButton(onPressed: () {}, child: const Text('Demo: save')),
          ],
        ),
      );
      String? said;
      try {
        await expectGuidelines(tester);
      } on TestFailure catch (e) {
        said = e.message;
      }
      expect(said, contains('The Tab stop “Demo: save” sits in row 1'));
      handle.dispose();
    });

    testWidgets('the same row with a key passes', (tester) async {
      await page(
        tester,
        ListView(
          children: [
            const Text('Demo: a heading'),
            OutlinedButton(key: const ValueKey('demo.save'), onPressed: () {}, child: const Text('Demo: save')),
          ],
        ),
      );
      expect(rowsCheck(), isNull);
    });

    testWidgets('a button keyed inside an unkeyed Padding fails: the key that counts is the row’s own', (tester) async {
      await page(
        tester,
        ListView(
          children: [
            const Text('Demo: a heading'),
            Padding(
              padding: const EdgeInsets.all(8),
              child: OutlinedButton(
                key: const ValueKey('demo.save'),
                onPressed: () {},
                child: const Text('Demo: save'),
              ),
            ),
          ],
        ),
      );
      final said = rowsCheck();
      expect(said, contains('“Demo: save” sits in row 1 (Padding'));
      expect(said, contains('the row has no key'));
    });

    testWidgets('a builder list fails without an index callback, keyed rows or not, and passes with one', (
      tester,
    ) async {
      Widget row(BuildContext context, int i) =>
          OutlinedButton(key: ValueKey('demo.row.$i'), onPressed: () {}, child: Text('Demo: row $i'));
      await page(tester, ListView.builder(itemCount: 3, itemBuilder: row));
      expect(rowsCheck(), contains('the list has no index callback to find a row by its key'));

      await page(
        tester,
        ListView.builder(
          itemCount: 3,
          itemBuilder: row,
          findChildIndexCallback: (key) => int.parse((key as ValueKey<String>).value.split('.').last),
        ),
      );
      expect(rowsCheck(), isNull);

      // A separated list finds its items by their own index, the separators left out.
      await page(
        tester,
        ListView.separated(
          itemCount: 3,
          itemBuilder: row,
          separatorBuilder: (_, _) => const SizedBox(height: 8),
          findItemIndexCallback: (key) => int.parse((key as ValueKey<String>).value.split('.').last),
        ),
      );
      expect(rowsCheck(), isNull);

      await page(
        tester,
        ListView.builder(
          itemCount: 3,
          itemBuilder: (context, i) => OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
          findChildIndexCallback: (key) => null,
        ),
      );
      expect(rowsCheck(), contains('the row has no key'));
    });

    testWidgets('two rows with one key fail: the list finds the first by it', (tester) async {
      await page(
        tester,
        ListView(
          children: [
            OutlinedButton(key: const ValueKey('demo.row'), onPressed: () {}, child: const Text('Demo: one')),
            OutlinedButton(key: const ValueKey('demo.row'), onPressed: () {}, child: const Text('Demo: two')),
          ],
        ),
      );
      expect(rowsCheck(), contains('another row of the list has the same key'));
    });

    testWidgets('a stop nested in a keyed row of a list inside an unkeyed row of another fails on the outer', (
      tester,
    ) async {
      await page(
        tester,
        ListView(
          children: [
            const Text('Demo: a heading'),
            SizedBox(
              height: 200,
              child: ListView(
                children: [
                  OutlinedButton(key: const ValueKey('demo.inner'), onPressed: () {}, child: const Text('Demo: inner')),
                ],
              ),
            ),
          ],
        ),
      );
      final said = rowsCheck();
      expect(said, contains('“Demo: inner” sits in row 1 (SizedBox'));
      expect(said, isNot(contains('row 0 (OutlinedButton')));
    });

    testWidgets('Flutter’s own lists are left out: the date picker’s year grid and its days', (tester) async {
      await tester.pumpWidget(
        app(
          Builder(
            builder: (context) => Scaffold(
              body: Center(
                child: TextButton(
                  onPressed: () => showDatePicker(
                    context: context,
                    firstDate: DateTime(2000),
                    lastDate: DateTime(2030),
                    initialDate: DateTime(2026, 10, 20),
                    initialDatePickerMode: DatePickerMode.year,
                  ),
                  child: const Text('Demo: pick'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Demo: pick'));
      await tester.pumpAndSettle();
      // The grid's years are Tab stops in rows with no key, inside a list Flutter made.
      final inFlutterLists = FocusManager.instance.rootScope.traversalDescendants.where((n) {
        var inList = false;
        (n.context! as Element).visitAncestorElements((e) {
          inList = e is SliverMultiBoxAdaptorElement;
          return !inList;
        });
        return inList;
      });
      expect(inFlutterLists, isNotEmpty);
      expect(rowsCheck(), isNull);

      await tester.tap(find.text('2026'));
      await tester.pumpAndSettle();
      expect(find.text('20'), findsOneWidget);
      expect(rowsCheck(), isNull);
    });
  });

  group('why: a line or a record that goes in above a row', () {
    for (final keyed in [false, true]) {
      testWidgets('a line above the button: ${keyed ? 'keyed, the button keeps' : 'unkeyed, the button loses'} its '
          'focus and its TalkBack node', (tester) async {
        final handle = tester.ensureSemantics();
        await page(tester, _LineAbove(keyed: keyed));
        final node = buttonNode(tester, 'Demo: save')..requestFocus();
        await tester.pump();
        final before = tester.getSemantics(find.text('Demo: save'));
        tester.state<_LineAboveState>(find.byType(_LineAbove)).show();
        await tester.pumpAndSettle();
        final after = tester.getSemantics(find.text('Demo: save'));
        expect(node.hasPrimaryFocus, keyed);
        expect(identical(buttonNode(tester, 'Demo: save'), node), keyed);
        // The keyed button moves down its list, and Flutter keeps its node: the same ID, the same label.
        expect(after.id == before.id, keyed);
        expect(after.label, before.label);
        handle.dispose();
      });

      testWidgets(
        'rows of one kind, a record above the focused one: ${keyed ? 'keyed by record, the focus stays '
                  'with its record' : 'unkeyed, the focused row is handed to the other record'}',
        (tester) async {
          await page(tester, _LineAbove(keyed: keyed, records: true));
          final node = buttonNode(tester, 'Demo: open cough')..requestFocus();
          await tester.pump();
          tester.state<_LineAboveState>(find.byType(_LineAbove)).show();
          await tester.pumpAndSettle();
          expect(node.hasPrimaryFocus, isTrue);
          // The same focus node, its element kept: on its own record's row keyed, on the new one's not.
          expect(identical(buttonNode(tester, keyed ? 'Demo: open cough' : 'Demo: open abscess'), node), isTrue);
        },
      );
    }

    testWidgets('a Column keeps an unkeyed control through one change at either end, not through two at once', (
      tester,
    ) async {
      var top = false;
      var bottom = false;
      var keyed = false;
      late StateSetter set;
      await page(
        tester,
        SingleChildScrollView(
          child: StatefulBuilder(
            builder: (context, setState) {
              set = setState;
              return Column(
                children: [
                  if (top) const Text('Demo: a line above'),
                  const Text('Demo: a heading'),
                  OutlinedButton(
                    key: keyed ? const ValueKey('demo.save') : null,
                    onPressed: () {},
                    child: const Text('Demo: save'),
                  ),
                  const Text('Demo: a line under'),
                  if (bottom) const Text('Demo: a line below'),
                ],
              );
            },
          ),
        ),
      );

      Future<bool> keeps(void Function() change) async {
        set(() {
          top = false;
          bottom = false;
        });
        await tester.pumpAndSettle();
        final node = buttonNode(tester, 'Demo: save')..requestFocus();
        await tester.pump();
        set(change);
        await tester.pumpAndSettle();
        return node.hasPrimaryFocus;
      }

      // Matched from its top, then from its bottom, a Column keeps what lies past one change.
      expect(await keeps(() => top = true), isTrue);
      expect(await keeps(() => bottom = true), isTrue);
      // What lies between two changes is matched by key alone: unkeyed, it is built again.
      expect(
        await keeps(() {
          top = true;
          bottom = true;
        }),
        isFalse,
      );
      set(() => keyed = true);
      await tester.pumpAndSettle();
      expect(
        await keeps(() {
          top = true;
          bottom = true;
        }),
        isTrue,
      );
    });
  });

  testWidgets('a press from the keyboard reaches the keyed button after the line goes in', (tester) async {
    var pressed = 0;
    late StateSetter set;
    var shown = false;
    await page(
      tester,
      StatefulBuilder(
        builder: (context, setState) {
          set = setState;
          return ListView(
            children: [
              if (shown) const Text('Demo: a refusal'),
              OutlinedButton(
                key: const ValueKey('demo.save'),
                onPressed: () {
                  pressed++;
                  set(() => shown = true);
                },
                child: const Text('Demo: save'),
              ),
            ],
          );
        },
      ),
    );
    buttonNode(tester, 'Demo: save').requestFocus();
    await tester.pump();
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(pressed, 2);
  });
}
