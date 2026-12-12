// The phone's focus ring (plan risk 15, phase 5's VX4; design 13.4, card IF-ring): the design
// system's `outline: 2px solid var(--focus-ring); outline-offset: 2px` around whatever the keyboard
// focuses, at 3:1 or more in Day, Night run and High contrast (contrast_test.dart), never for a
// touch. Where the outside ring would be cut off (a row that fills its card, a tab of the bottom
// navigation) it is drawn inside the edge, as the design system's row button (`outline-offset:
// -2px`).
import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart' show ValueListenable;
import 'package:flutter/gestures.dart' show PointerDeviceKind;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/api/generated/api.dart' show MatchBand;
import 'package:sineobex_field/design/theme.dart';
import 'package:sineobex_field/design/tokens.dart';
import 'package:sineobex_field/design/widgets/birth_field.dart';
import 'package:sineobex_field/design/widgets/focus_ring.dart';
import 'package:sineobex_field/features/forms/number_field.dart';
import 'package:sineobex_field/features/patients/patient_row.dart';
import 'package:sineobex_field/features/patients/patient_widgets.dart';
import 'package:sineobex_field/features/patients/patients_screen.dart' show ChosenFilterChip;
import 'package:sineobex_field/forms/definition.dart' show NumberDef;
import 'package:sineobex_field/patients/consent_script.dart';
import 'package:sineobex_field/patients/dob.dart' show BirthMode;
import 'package:sineobex_field/patients/patient_search.dart';
import 'package:sineobex_field/sync/entities.dart' show entityPatient;

import '../auth/fakes.dart';
import '../features/forms/forms_test_helpers.dart' show presetField;
import '../features/patients/patient_kit.dart';
import '../sync/fake_server.dart';
import 'tab_kit.dart' show drawnRing, expectRinged, expectTopRinged, focusWithin, focused;

/// The ring outside an edge: 2 px wide, 2 px out, its corners following the edge's (a square corner
/// stays square, as a browser draws an outline).
(RRect, RRect) outside(RRect edge) => (grow(edge, 4), grow(edge, 2));

/// The ring inside an edge: 2 px wide, flush with it.
(RRect, RRect) inside(RRect edge) => (edge, grow(edge, -2));

RRect grow(RRect r, double by) {
  Radius g(Radius c) => c == Radius.zero ? Radius.zero : Radius.circular(math.max(0, c.x + by));
  return RRect.fromRectAndCorners(
    r.outerRect.inflate(by),
    topLeft: g(r.tlRadius),
    topRight: g(r.trRadius),
    bottomRight: g(r.brRadius),
    bottomLeft: g(r.blRadius),
  );
}

/// A colour as its 8-bit ARGB: a painted colour comes back through float32, never quite `==`.
String hex(Color c) => c.toARGB32().toRadixString(16).padLeft(8, '0');

bool _near(RRect a, RRect b) {
  bool n(double x, double y) => (x - y).abs() < 0.01;
  return n(a.left, b.left) &&
      n(a.top, b.top) &&
      n(a.right, b.right) &&
      n(a.bottom, b.bottom) &&
      n(a.tlRadiusX, b.tlRadiusX) &&
      n(a.trRadiusX, b.trRadiusX) &&
      n(a.brRadiusX, b.brRadiusX) &&
      n(a.blRadiusX, b.blRadiusX);
}

/// Paints the ring: [outer] less [inner], filled in [color] (to a hundredth of a pixel).
PaintPattern drawsRing((RRect, RRect) ring, Color color) => paints
  ..something((method, args) {
    if (method != #drawDRRect) return false;
    final (outer, inner) = ring;
    final paint = args[2] as Paint;
    if (!_near(args[0] as RRect, outer) || !_near(args[1] as RRect, inner)) {
      throw 'drew ${args[0]} less ${args[1]}, not $outer less $inner';
    }
    if (hex(paint.color) != hex(color) || paint.style != PaintingStyle.fill) {
      throw 'drew it in ${hex(paint.color)} (${paint.style}), not ${hex(color)}';
    }
    return true;
  });

/// The ring the app's root draws (every control but a text field, which draws its own).
RenderObject ringPainter(WidgetTester tester) => tester.renderObject(find.byKey(FocusRing.ringKey));

/// A box's edge on screen, with [radius] at each corner (null: half its height, a stadium).
RRect edgeOf(WidgetTester tester, Finder box, {double? radius = FieldRadius.md}) {
  final rect = tester.getRect(box);
  return RRect.fromRectAndRadius(rect, Radius.circular(radius ?? rect.shortestSide / 2));
}

/// Presses Tab until [control], or something in it, has the focus (a lazy list builds it only as
/// focus scrolls near).
Future<void> tabTo(WidgetTester tester, Finder control) async {
  for (var i = 0; i < 80; i++) {
    final target = control.evaluate().singleOrNull;
    final focused = FocusManager.instance.primaryFocus?.context;
    var within = target != null && focused == target;
    if (target != null) focused?.visitAncestorElements((e) => !(within = within || e == target));
    if (within) return;
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pumpAndSettle();
  }
  fail('Tab never reached $control');
}

final shot = GlobalKey();

/// The app as a test page runs it: the theme, the root that draws the ring, at [run]'s text size
/// and width.
Future<void> pumpPage(WidgetTester tester, Run run, Widget home) async {
  usePhoneSize(tester);
  if (run.narrow) tester.view.physicalSize = const Size(960, 1920);
  if (run.scale != 1) {
    tester.platformDispatcher.textScaleFactorTestValue = run.scale;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  }
  await tester.pumpWidget(
    RepaintBoundary(
      key: shot,
      child: MaterialApp(
        theme: buildFieldTheme(run.theme),
        builder: (context, child) => FocusRing(child: child!),
        home: home,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

/// The colour on screen at [at], as the last frame composited it.
Future<Color> colorAt(WidgetTester tester, Offset at) async {
  final boundary = shot.currentContext!.findRenderObject()! as RenderRepaintBoundary;
  final data = await tester.runAsync(() async {
    final image = await boundary.toImage();
    final bytes = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
    final i = (at.dy.floor() * image.width + at.dx.floor()) * 4;
    image.dispose();
    return [for (var k = 0; k < 4; k++) bytes!.getUint8(i + k)];
  });
  return Color.fromARGB(data![3], data[0], data[1], data[2]);
}

/// How far the ring reaches past a control's edge: the room it needs on screen.
const ringRoom = FieldRing.offset + FieldRing.width;

/// The ring is drawn outside [edge], and each of its four sides shows on screen.
Future<void> expectWholeRing(WidgetTester tester, RRect edge, Color ring) async {
  expect(ringPainter(tester), drawsRing(outside(edge), ring));
  final r = edge.outerRect;
  for (final (side, at) in [
    ('left', Offset(r.left - 3, r.center.dy)),
    ('top', Offset(r.center.dx, r.top - 3)),
    ('right', Offset(r.right + 3, r.center.dy)),
    ('bottom', Offset(r.center.dx, r.bottom + 3)),
  ]) {
    expect(hex(await colorAt(tester, at)), hex(ring), reason: 'the ring’s $side side, round $r');
  }
}

/// Presses Shift+Tab once.
Future<void> shiftTab(WidgetTester tester) async {
  await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
  await tester.sendKeyEvent(LogicalKeyboardKey.tab);
  await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
  await tester.pumpAndSettle();
}

/// The surface of the button that has the focus, on screen.
RRect focusedSurface() {
  final surface = FocusManager.instance.primaryFocus!.context!.findAncestorRenderObjectOfType<RenderPhysicalShape>()!;
  final rect = MatrixUtils.transformRect(surface.getTransformTo(null), Offset.zero & surface.size);
  return RRect.fromRectAndRadius(rect, const Radius.circular(FieldRadius.md));
}

/// 30 outlined buttons down a list, 8 px apart; [node] is the focus node of the one at [at].
List<Widget> demoRows({int? at, FocusNode? node}) => [
  for (var i = 0; i < 30; i++)
    Padding(
      padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
      child: OutlinedButton(focusNode: i == at ? node : null, onPressed: () {}, child: Text('Demo: row $i')),
    ),
];

/// [rows] outlined buttons down a list, 8 px apart, and above the one at [at] as many lines as [lines]
/// holds: what a screen says above a button that was pressed. Each button is keyed, as a screen keys
/// the controls a line goes in above, so it keeps its place in the tree and its focus.
Widget linesAbove(ValueListenable<int> lines, {int at = 15, int rows = 30, ScrollController? scroll}) =>
    ValueListenableBuilder<int>(
      valueListenable: lines,
      builder: (context, n, _) => ListView(
        controller: scroll,
        padding: const EdgeInsets.all(FieldSpace.s4),
        children: [
          for (var i = 0; i < rows; i++) ...[
            if (i == at)
              for (var k = 0; k < n; k++) Text('Demo: a line said above, $k', key: ValueKey('line $k')),
            Padding(
              key: ValueKey('row $i'),
              padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
              child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
            ),
          ],
        ],
      ),
    );

/// The Patients tab's shape: a status at the top of a list, a header 120 px tall that pins to the list's
/// top as it scrolls, and 30 keyed rows below, 8 px apart. [said] holds how many lines the status says
/// below its first, [grown] how much taller the header is; the header holds a button when [button]
/// (verification of w2fix-r5, F2 and L3).
Widget statusOverHeader({
  required ScrollController scroll,
  required ValueListenable<int> said,
  ValueListenable<double>? grown,
  bool button = false,
}) => ListenableBuilder(
  listenable: Listenable.merge([said, grown]),
  builder: (context, _) => CustomScrollView(
    controller: scroll,
    slivers: [
      SliverToBoxAdapter(
        child: Column(
          children: [
            const SizedBox(height: 40, child: Text('Demo: a status line')),
            for (var k = 0; k < said.value; k++) Text('Demo: a status said above, $k', key: ValueKey('said $k')),
          ],
        ),
      ),
      PinnedHeaderSliver(
        child: Material(
          key: const ValueKey('header'),
          child: SizedBox(
            height: 120 + (grown?.value ?? 0),
            child: Center(
              child: button
                  ? OutlinedButton(onPressed: () {}, child: const Text('Demo: in the header'))
                  : const Text('Demo: a pinned header'),
            ),
          ),
        ),
      ),
      SliverPadding(
        padding: const EdgeInsets.all(FieldSpace.s4),
        sliver: SliverList.list(
          children: [
            for (var i = 0; i < 30; i++)
              Padding(
                key: ValueKey('row $i'),
                padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
                child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
              ),
          ],
        ),
      ),
    ],
  ),
);

/// [linesAbove]'s list, row 15 opening a route over it: a screen's button that opens a dialog or a
/// page, and says the answer above that button as it closes (verification of w2fix-r4, question 1).
/// Rows 14 and 15 take [row14] and [row15] for their focus; while [gone] holds true, row 15 is out
/// of the list.
class _Opener {
  _Opener() {
    addTearDown(lines.dispose);
    addTearDown(gone.dispose);
    addTearDown(scroll.dispose);
    addTearDown(row14.dispose);
    addTearDown(row15.dispose);
  }

  final lines = ValueNotifier(0);
  final gone = ValueNotifier(false);
  final scroll = ScrollController();
  final row14 = FocusNode(debugLabel: 'demo row 14');
  final row15 = FocusNode(debugLabel: 'demo row 15');
  final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);

  /// The answer, said: three lines above row 15.
  void say() => lines.value = 3;

  /// The page, with Tab on row 15, which opens what [open] pushes; the list's offset there.
  Future<double> pump(WidgetTester tester, Run run, void Function(BuildContext context) open) async {
    await pumpPage(
      tester,
      run,
      Scaffold(
        body: ListenableBuilder(
          listenable: Listenable.merge([lines, gone]),
          builder: (context, _) => ListView(
            controller: scroll,
            padding: const EdgeInsets.all(FieldSpace.s4),
            children: [
              for (var i = 0; i < 30; i++) ...[
                if (i == 15)
                  for (var k = 0; k < lines.value; k++) Text('Demo: a line said above, $k', key: ValueKey('line $k')),
                if (i != 15 || !gone.value)
                  Padding(
                    key: ValueKey('row $i'),
                    padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
                    child: Builder(
                      builder: (context) => OutlinedButton(
                        focusNode: switch (i) {
                          14 => row14,
                          15 => row15,
                          _ => null,
                        },
                        onPressed: i == 15 ? () => open(context) : () {},
                        child: Text('Demo: row $i'),
                      ),
                    ),
                  ),
              ],
            ],
          ),
        ),
      ),
    );
    await tabTo(tester, row);
    return scroll.offset;
  }
}

/// 30 keyed rows down a list, as [linesAbove]'s; above row 12 a block [tall] px high and as many lines as
/// [lines] holds, and pressing row 12 says why it can’t be done above it, as a refused Complete does
/// (verification of w2fix-r5, F1).
class _Refuses extends StatefulWidget {
  const _Refuses({required this.lines, required this.tall, required this.scroll});

  final ValueListenable<int> lines;
  final ValueListenable<double> tall;
  final ScrollController scroll;

  @override
  State<_Refuses> createState() => _RefusesState();
}

class _RefusesState extends State<_Refuses> {
  var _refused = false;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListenableBuilder(
      listenable: Listenable.merge([widget.lines, widget.tall]),
      builder: (context, _) => ListView(
        controller: widget.scroll,
        padding: const EdgeInsets.all(FieldSpace.s4),
        children: [
          for (var i = 0; i < 30; i++) ...[
            if (i == 12) ...[
              if (widget.tall.value > 0) SizedBox(key: const ValueKey('tall'), height: widget.tall.value),
              for (var k = 0; k < widget.lines.value; k++)
                Text('Demo: a line said above, $k', key: ValueKey('line $k')),
              if (_refused) const Text('Demo: that can’t be done yet.', key: ValueKey('refused')),
            ],
            Padding(
              key: ValueKey('row $i'),
              padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
              child: OutlinedButton(
                onPressed: i == 12 ? () => setState(() => _refused = true) : () {},
                child: Text('Demo: row $i'),
              ),
            ),
          ],
        ],
      ),
    ),
  );
}

/// A list of 40 rows, the first two of two buttons each (A, B above C, D), whose row 30 keeps itself
/// alive and fills in a button once [filled] holds true: what the patient chart's timeline does, its
/// chips coming with its read after its row has left what the list lays out, where the list never lays
/// them out (verification of w2fix-r5, F4). [a] is A's focus node and [kept] the filled-in button's.
class _FillsIn extends StatelessWidget {
  const _FillsIn({required this.filled, required this.scroll, required this.a, required this.kept});

  final ValueListenable<bool> filled;
  final ScrollController scroll;
  final FocusNode a;
  final FocusNode kept;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListView(
      controller: scroll,
      padding: const EdgeInsets.all(FieldSpace.s4),
      children: [
        for (final (left, right) in [('A', 'B'), ('C', 'D')])
          Padding(
            padding: const EdgeInsets.only(bottom: FieldSpace.s2),
            child: Row(
              children: [
                OutlinedButton(focusNode: left == 'A' ? a : null, onPressed: () {}, child: Text('Demo: $left')),
                const SizedBox(width: FieldSpace.s4),
                OutlinedButton(onPressed: () {}, child: Text('Demo: $right')),
              ],
            ),
          ),
        for (var i = 2; i < 40; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: FieldSpace.s2),
            child: i == 30
                ? _KeptAlive(filled: filled, node: kept)
                : OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
          ),
      ],
    ),
  );
}

class _KeptAlive extends StatefulWidget {
  const _KeptAlive({required this.filled, required this.node});

  final ValueListenable<bool> filled;
  final FocusNode node;

  @override
  State<_KeptAlive> createState() => _KeptAliveState();
}

class _KeptAliveState extends State<_KeptAlive> with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return ValueListenableBuilder<bool>(
      valueListenable: widget.filled,
      builder: (context, filled, _) => filled
          ? OutlinedButton(focusNode: widget.node, onPressed: () {}, child: const Text('Demo: filled in'))
          : const Text('Demo: still reading'),
    );
  }
}

/// Whether the list [control] is in keeps it without laying it out: it is not painted where it last lay.
bool keptPast(WidgetTester tester, Finder control) {
  RenderObject child = tester.renderObject(control);
  for (var p = child.parent; p != null; child = p, p = p.parent) {
    if (p is RenderSliverMultiBoxAdaptor) return !p.paintsChild(child as RenderBox);
  }
  return false;
}

/// What a button opens: a dialog with a button for each of [buttons], its words and what pressing it
/// does, given the dialog's own context to close it with.
void Function(BuildContext) dialogWith(Map<String, void Function(BuildContext dialog)> buttons) =>
    (context) => unawaited(
      showDialog<void>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: const Text('Demo: a question'),
          actions: [
            for (final MapEntry(key: words, value: press) in buttons.entries)
              TextButton(onPressed: () => press(dialog), child: Text(words)),
          ],
        ),
      ),
    );

/// What a button opens: a page with a button for each of [buttons], as [dialogWith].
void Function(BuildContext) pageWith(Map<String, void Function(BuildContext page)> buttons) =>
    (context) => unawaited(
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (page) => Scaffold(
            appBar: AppBar(title: const Text('Demo: another page')),
            body: Column(
              children: [
                for (final MapEntry(key: words, value: press) in buttons.entries)
                  TextButton(onPressed: () => press(page), child: Text(words)),
              ],
            ),
          ),
        ),
      ),
    );

/// What a route's button does to move on: replaces that route ([Navigator.pushReplacement]) with a
/// dialog, or a page, saying 'Demo: the next question', with a button for each of [buttons], as
/// [dialogWith].
void _replaceWith(BuildContext route, Map<String, void Function(BuildContext next)> buttons, {required bool dialog}) {
  List<Widget> actions(BuildContext next) => [
    for (final MapEntry(key: words, value: press) in buttons.entries)
      TextButton(onPressed: () => press(next), child: Text(words)),
  ];
  unawaited(
    Navigator.of(route).pushReplacement(
      dialog
          ? DialogRoute<void>(
              context: route,
              builder: (next) => AlertDialog(title: const Text('Demo: the next question'), actions: actions(next)),
            )
          : MaterialPageRoute<void>(
              builder: (next) => Scaffold(
                appBar: AppBar(title: const Text('Demo: the next question')),
                body: Column(children: actions(next)),
              ),
            ),
    ),
  );
}

/// Presses Tab until the button that says [words] has the focus, then Enter on it.
Future<void> pressWithKeys(WidgetTester tester, String words) async {
  await tabTo(tester, find.widgetWithText(TextButton, words));
  await tester.sendKeyEvent(LogicalKeyboardKey.enter);
  await tester.pumpAndSettle();
}

/// Presses Enter on the focused control.
Future<void> pressEnter(WidgetTester tester) async {
  await tester.sendKeyEvent(LogicalKeyboardKey.enter);
  await tester.pumpAndSettle();
}

/// patient_kit's signIn, the app in the repaint boundary [colorAt] reads.
Future<AppHarness> signInShot(WidgetTester tester) async {
  usePhoneSize(tester);
  final h = AppHarness(permissions: FakeSyncServer.healthcareStaff.toList())..wall = fixtureNow;
  await tester.pumpWidget(RepaintBoundary(key: shot, child: h.build()));
  await tester.pumpAndSettle();
  await enter(tester, 'Email', 'clinician@example.com');
  await enter(tester, 'Password', validPassword);
  await tapText(tester, 'Continue');
  await enter(tester, '6-digit code', validCode);
  await tapText(tester, 'Sign in');
  await enter(tester, 'New PIN', '482913');
  await enter(tester, 'Type it again', '482913');
  await tapText(tester, 'Save PIN');
  await tester.runAsync(h.sync.ready);
  await tester.pumpAndSettle();
  return h;
}

/// The Patients tab, its search for "Demo Person" run: 30 demo patients found, a long list.
Future<void> findPeople(WidgetTester tester, AppHarness h) async {
  seedP1(h.server);
  for (var i = 10; i < 40; i++) {
    h.server.seed(entityPatient, {
      'preferredName': 'Demo Person $i',
      'visualDescriptor': 'Demo: grey coat $i',
      'consent': {
        'id': '5eed0c00-0000-4000-8000-0000000002$i',
        'decision': 'given',
        'method': 'verbal',
        'scriptVersion': consentScriptVersion,
        'language': 'en',
      },
      'privacyNotice': {'id': '5eed0c00-0000-4000-8000-0000000003$i', 'decision': 'acknowledged'},
    }, id: '5eed0c00-0000-4000-8000-0000000001$i');
  }
  await syncAndRefresh(tester, h);
  await openPatientsTab(tester);
  await type(tester, 'search', 'Demo Person');
  await tester.pump(const Duration(seconds: 1));
  await settle(tester);
}

/// The Patients tab's list of results: what it shows.
Rect resultsList(WidgetTester tester) =>
    tester.getRect(find.descendant(of: find.byType(CustomScrollView).first, matching: find.byType(Viewport)));

/// The outline [button] draws round its segments, on screen, as it paints it: its line's outer edge.
RRect outlineOf(WidgetTester tester, Finder button) {
  RRect? line;
  expect(
    tester.renderObject(button),
    paints..something((method, args) {
      if (method != #drawRRect || (args[1] as Paint).style != PaintingStyle.stroke) return false;
      line = (args[0] as RRect).inflate((args[1] as Paint).strokeWidth / 2);
      return true;
    }),
  );
  return line!.shift(tester.getTopLeft(button));
}

/// A segment's edge as its button shows it: its box within [outline], in the outline's rounding where
/// it ends the button.
RRect segmentEdge(Rect segment, RRect outline) {
  final r = segment.intersect(outline.outerRect);
  final first = (r.left - outline.left).abs() < 0.5;
  final last = (r.right - outline.right).abs() < 0.5;
  return RRect.fromRectAndCorners(
    r,
    topLeft: first ? outline.tlRadius : Radius.zero,
    bottomLeft: first ? outline.blRadius : Radius.zero,
    topRight: last ? outline.trRadius : Radius.zero,
    bottomRight: last ? outline.brRadius : Radius.zero,
  );
}

const demoPatient = FoundPatient(
  patientId: 'demo-row',
  score: 1,
  band: MatchBand.likely,
  reasons: [],
  preferredName: 'Demo Robin',
  visualDescriptor: 'Demo: green jacket',
);

/// One of each control the app focuses.
class Controls extends StatefulWidget {
  const Controls({super.key});

  @override
  State<Controls> createState() => _ControlsState();
}

class _ControlsState extends State<Controls> {
  var _on = false;
  var _ticked = false;
  var _radio = 'a';
  var _chip = 'a';

  @override
  Widget build(BuildContext context) {
    const gap = SizedBox(height: FieldSpace.s3);
    const start = AlignmentDirectional.centerStart;
    return Scaffold(
      appBar: AppBar(title: const Text('Demo: controls')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(FieldSpace.s4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            FilledButton(onPressed: () {}, child: const Text('Demo: filled')),
            gap,
            OutlinedButton(onPressed: () {}, child: const Text('Demo: outlined')),
            gap,
            TextButton(onPressed: () {}, child: const Text('Demo: text')),
            gap,
            Align(
              alignment: start,
              child: IconButton(tooltip: 'Demo: close', onPressed: () {}, icon: const Icon(Icons.close)),
            ),
            gap,
            const TextField(decoration: InputDecoration(labelText: 'Demo: what they go by')),
            gap,
            RadioChips<String>(
              options: const {'a': 'Demo: yes', 'b': 'Demo: no'},
              selected: _chip,
              onSelected: (v) => setState(() => _chip = v),
            ),
            gap,
            Align(
              alignment: start,
              child: ActionChip(label: const Text('Demo: action'), onPressed: () {}),
            ),
            gap,
            Align(
              alignment: start,
              child: ChosenFilterChip(
                label: 'Demo: allergy',
                spoken: 'Demo: allergy filter',
                clearTooltip: 'Demo: clear the filter',
                onPressed: () {},
                onCleared: () {},
              ),
            ),
            gap,
            SwitchListTile(value: _on, onChanged: (v) => setState(() => _on = v), title: const Text('Demo: switch')),
            CheckboxListTile(
              value: _ticked,
              onChanged: (v) => setState(() => _ticked = v!),
              title: const Text('Demo: checkbox'),
            ),
            RadioGroup<String>(
              groupValue: _radio,
              onChanged: (v) => setState(() => _radio = v!),
              child: const Column(
                children: [
                  RadioListTile<String>(value: 'a', title: Text('Demo: radio a')),
                  RadioListTile<String>(value: 'b', title: Text('Demo: radio b')),
                ],
              ),
            ),
            ListTile(title: const Text('Demo: list row'), onTap: () {}),
            gap,
            PatientRow(patient: demoPatient, today: fixtureNow, onTap: () {}),
            gap,
            const WideButton(label: 'Demo: wide', filled: true, onPressed: _none),
          ],
        ),
      ),
    );
  }
}

void _none() {}

/// A control, the box its ring goes round, and whether the ring goes outside it or in.
typedef Case = ({String name, Finder control, Finder box, double? radius, bool inside});

Finder _in(Finder of, Type type) => find.descendant(of: of, matching: find.byType(type)).first;

final cases = <Case>[
  (
    name: 'a filled button',
    control: find.byType(FilledButton).first,
    box: _in(find.byType(FilledButton).first, Material),
    radius: FieldRadius.md,
    inside: false,
  ),
  (
    name: 'an outlined button',
    control: find.byType(OutlinedButton),
    box: _in(find.byType(OutlinedButton), Material),
    radius: FieldRadius.md,
    inside: false,
  ),
  (
    name: 'a text button',
    control: find.byType(TextButton),
    box: _in(find.byType(TextButton), Material),
    radius: FieldRadius.md,
    inside: false,
  ),
  (
    name: 'an icon button',
    control: find.widgetWithIcon(IconButton, Icons.close),
    box: _in(find.widgetWithIcon(IconButton, Icons.close), Material),
    radius: null,
    inside: false,
  ),
  (
    name: 'a chosen chip',
    control: find.widgetWithText(ChoiceChip, 'Demo: yes'),
    box: _in(find.widgetWithText(ChoiceChip, 'Demo: yes'), Material),
    radius: FieldRadius.md,
    inside: false,
  ),
  (
    name: 'a chip',
    control: find.byType(ActionChip),
    box: _in(find.byType(ActionChip), Material),
    radius: FieldRadius.md,
    inside: false,
  ),
  (
    name: 'a chip’s clear button',
    control: _in(find.byType(ChosenFilterChip), IconButton),
    box: _in(_in(find.byType(ChosenFilterChip), IconButton), Material),
    radius: null,
    inside: false,
  ),
  (
    name: 'a switch',
    control: find.byType(SwitchListTile),
    box: _in(find.byType(SwitchListTile), InkWell),
    radius: 0,
    inside: false,
  ),
  (
    name: 'a checkbox',
    control: find.byType(CheckboxListTile),
    box: _in(find.byType(CheckboxListTile), InkWell),
    radius: 0,
    inside: false,
  ),
  // A radio group is one Tab stop, its chosen radio; arrow keys move within it.
  (
    name: 'a radio button',
    control: find.widgetWithText(RadioListTile<String>, 'Demo: radio a'),
    box: _in(find.widgetWithText(RadioListTile<String>, 'Demo: radio a'), InkWell),
    radius: 0,
    inside: false,
  ),
  (
    name: 'a list row',
    control: find.widgetWithText(ListTile, 'Demo: list row'),
    box: _in(find.widgetWithText(ListTile, 'Demo: list row'), InkWell),
    radius: 0,
    inside: false,
  ),
  (
    name: 'a patient row',
    control: find.byType(PatientRow),
    box: _in(find.byType(PatientRow), Material),
    radius: FieldRadius.md,
    inside: false,
  ),
  (
    name: 'a wide button',
    control: find.byType(WideButton),
    box: _in(find.byType(WideButton), Material),
    radius: FieldRadius.md,
    inside: false,
  ),
];

void main() {
  for (final run in runs) {
    group(runName(run), () {
      final colors = FieldColors.of(run.theme);

      testWidgets('each control the keyboard reaches is ringed in the theme’s focus ring colour', (tester) async {
        await pumpPage(tester, run, const Controls());
        for (final c in cases) {
          printOnFailure('control: ${c.name}');
          await tabTo(tester, c.control);
          final edge = edgeOf(tester, c.box, radius: c.radius);
          expect(
            ringPainter(tester),
            drawsRing(c.inside ? inside(edge) : outside(edge), colors.focusRing),
            reason: c.name,
          );
        }
      });

      testWidgets('a text field draws the ring round its box, open where its label crosses it', (tester) async {
        await pumpPage(tester, run, const Controls());
        await tabTo(tester, find.byType(TextField));
        // The field's border draws it: the label that sits across the top edge leaves it a gap, as
        // it does the border's own line.
        expect(ringPainter(tester), paintsNothing);
        final box = InputDecorator.containerOf(tester.element(find.byType(EditableText)))!;
        final edge = RRect.fromRectAndRadius(Offset.zero & box.size, const Radius.circular(FieldRadius.md));
        final label = tester.getRect(find.text('Demo: what they go by'));
        final labelLeft = box.globalToLocal(label.topLeft).dx;
        final labelRight = box.globalToLocal(label.topRight).dx;
        expect(
          box,
          paints
            ..something((method, args) {
              if (method != #clipRect) return false;
              final gap = args[0] as Rect;
              // Cut out of the ring's top side, across the label's width.
              if (gap.left > labelLeft || gap.right < labelRight || gap.top > -4 || gap.bottom < -2 || gap.bottom > 0) {
                throw 'cut $gap out of the ring, not the label’s ${Rect.fromLTRB(labelLeft, -4, labelRight, -2)}';
              }
              return true;
            })
            ..something((method, args) {
              if (method != #drawDRRect) return false;
              final (outer, inner) = outside(edge);
              if (!_near(args[0] as RRect, outer) || !_near(args[1] as RRect, inner)) {
                throw 'drew ${args[0]} less ${args[1]}, not $outer less $inner';
              }
              if (hex((args[2] as Paint).color) != hex(colors.focusRing)) {
                throw 'drew it in ${hex((args[2] as Paint).color)}';
              }
              return true;
            }),
        );
      });

      testWidgets('a field with an error keeps its red border and is ringed', (tester) async {
        await pumpPage(
          tester,
          run,
          const Scaffold(
            body: Padding(
              padding: EdgeInsets.all(FieldSpace.s4),
              child: TextField(
                decoration: InputDecoration(labelText: 'Demo: date', errorText: 'Demo: not a date'),
              ),
            ),
          ),
        );
        await tabTo(tester, find.byType(TextField));
        final box = InputDecorator.containerOf(tester.element(find.byType(EditableText)))!;
        final edge = RRect.fromRectAndRadius(Offset.zero & box.size, const Radius.circular(FieldRadius.md));
        expect(box, paints..path(color: colors.critical));
        expect(box, drawsRing(outside(edge), colors.focusRing));
      });

      testWidgets('the tabs of the bottom navigation are ringed inside their edge', (tester) async {
        await pumpPage(tester, run, const _Tabs());
        for (final tab in ['Demo: home', 'Demo: patients', 'Demo: start']) {
          final destination = find.widgetWithText(NavigationDestination, tab);
          await tabTo(tester, destination);
          // Each fills the bar edge to edge and runs to the foot of the screen: outside, the ring
          // would be cut off by both.
          expect(
            ringPainter(tester),
            drawsRing(inside(edgeOf(tester, destination, radius: 0)), colors.focusRing),
            reason: tab,
          );
        }
      });

      testWidgets('a button filling a card that clips it is ringed inside, in on-accent on a filled one', (
        tester,
      ) async {
        await pumpPage(
          tester,
          run,
          Scaffold(
            body: Padding(
              padding: const EdgeInsets.all(FieldSpace.s4),
              child: Column(
                children: [
                  for (final filled in [false, true])
                    Padding(
                      padding: const EdgeInsets.only(bottom: FieldSpace.s4),
                      child: Material(
                        clipBehavior: Clip.hardEdge,
                        child: WideButton(
                          label: filled ? 'Demo: filled' : 'Demo: outlined',
                          filled: filled,
                          onPressed: _none,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        );
        await tabTo(tester, find.byType(OutlinedButton));
        final outlined = edgeOf(tester, _in(find.byType(OutlinedButton), Material));
        expect(ringPainter(tester), drawsRing(inside(outlined), colors.focusRing));
        await tabTo(tester, find.byType(FilledButton));
        final filled = edgeOf(tester, _in(find.byType(FilledButton), Material));
        expect(ringPainter(tester), drawsRing(inside(filled), colors.onAccent));
      });

      testWidgets('a button the chip’s card clips is ringed inside, its corners the card’s', (tester) async {
        await pumpPage(tester, run, const Controls());
        final chip = find.byType(ChosenFilterChip);
        final words = _in(chip, InkWell);
        await tabTo(tester, words);
        // The words fill the chip's left side, which clips them to its rounded corners.
        final rect = tester.getRect(words);
        const round = Radius.circular(FieldRadius.md);
        final edge = RRect.fromRectAndCorners(rect, topLeft: round, bottomLeft: round);
        expect(ringPainter(tester), drawsRing(inside(edge), colors.focusRing));
      });

      // A segmented button paints its segments only inside the one outline it draws round them all,
      // a few pixels inside the box its taps land in. Outside a segment, the ring would lie across
      // the next one and past the outline, its side on the chosen segment's accent unseen (review B,
      // SB-5).
      testWidgets('each segment of a segmented button is ringed inside the button’s outline, in on-accent on '
          'the chosen one', (tester) async {
        await pumpPage(tester, run, const _Segmented());
        for (final (button, labels) in [
          (find.byType(SegmentedButton<BirthMode>), ['Date of birth', 'Age']),
          (find.byType(SegmentedButton<bool>), ['cm', 'in']),
        ]) {
          final outline = outlineOf(tester, button);
          for (final (i, label) in labels.indexed) {
            final segment = find.descendant(of: button, matching: find.widgetWithText(TextButton, label));
            await tabTo(tester, segment);
            // The first is the one chosen, filled in the accent.
            expect(
              ringPainter(tester),
              drawsRing(
                inside(segmentEdge(tester.getRect(segment), outline)),
                i == 0 ? colors.onAccent : colors.focusRing,
              ),
              reason: label,
            );
          }
        }
      });

      testWidgets('with a touch, nothing is ringed', (tester) async {
        await pumpPage(tester, run, const Controls());
        // A touch anywhere turns the ring off, though the focus stays where the keyboard left it.
        await tabTo(tester, find.byType(OutlinedButton));
        final button = FocusManager.instance.primaryFocus;
        await tester.tapAt(tester.getCenter(find.text('Demo: controls')));
        await tester.pumpAndSettle();
        expect(FocusManager.instance.highlightMode, FocusHighlightMode.touch);
        expect(FocusManager.instance.primaryFocus, same(button));
        expect(ringPainter(tester), paintsNothing);
        // A field touched has the focus, and neither it nor the root draws a ring.
        await tester.tap(find.byType(TextField));
        await tester.pumpAndSettle();
        expect(FocusManager.instance.primaryFocus?.context?.widget, isA<Focus>());
        final box = InputDecorator.containerOf(tester.element(find.byType(EditableText)))!;
        expect(box, isNot(paints..drrect()));
        expect(ringPainter(tester), paintsNothing);
      });

      testWidgets('a field ringed from the keyboard loses the ring when touched, and gets it back', (tester) async {
        await pumpPage(tester, run, const Controls());
        await tabTo(tester, find.byType(TextField));
        final box = InputDecorator.containerOf(tester.element(find.byType(EditableText)))!;
        final rect = MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);
        // The middle of the ring's left side, 3 px out from the field's edge.
        final ring = Offset(rect.left - 3, rect.center.dy);
        expect(hex(await colorAt(tester, ring)), hex(colors.focusRing));
        await tester.tap(find.byType(TextField));
        await tester.pump();
        expect(hex(await colorAt(tester, ring)), isNot(hex(colors.focusRing)));
        await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
        await tester.pump();
        expect(hex(await colorAt(tester, ring)), hex(colors.focusRing));
      });

      testWidgets('a place focus is sent but Tab never stops draws no ring', (tester) async {
        final heading = FocusNode(debugLabel: 'demo heading');
        addTearDown(heading.dispose);
        await pumpPage(
          tester,
          run,
          Scaffold(
            body: Column(
              children: [
                Focus(focusNode: heading, skipTraversal: true, child: const Text('Demo: heading')),
                OutlinedButton(onPressed: () {}, child: const Text('Demo: next')),
              ],
            ),
          ),
        );
        await tabTo(tester, find.byType(OutlinedButton));
        heading.requestFocus();
        await tester.pumpAndSettle();
        expect(FocusManager.instance.highlightMode, FocusHighlightMode.traditional);
        expect(ringPainter(tester), paintsNothing);
      });
    });
  }

  final day = runs.first;
  final colors = FieldColors.of(day.theme);

  testWidgets('the ring moves with a focused row as its list scrolls, in the same frame', (tester) async {
    final scroll = ScrollController();
    addTearDown(scroll.dispose);
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: ListView(
          controller: scroll,
          padding: const EdgeInsets.all(FieldSpace.s4),
          children: [
            for (var i = 0; i < 30; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: FieldSpace.s2),
                child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
              ),
          ],
        ),
      ),
    );
    final row = find.widgetWithText(OutlinedButton, 'Demo: row 4');
    await tabTo(tester, row);
    final before = tester.getRect(row);
    expect(hex(await colorAt(tester, Offset(before.left - 3, before.center.dy))), hex(colors.focusRing));
    scroll.jumpTo(100);
    await tester.pump();
    final after = tester.getRect(row);
    expect(after.top, closeTo(before.top - 100, 0.01));
    expect(hex(await colorAt(tester, Offset(after.left - 3, after.center.dy))), hex(colors.focusRing));
    expect(hex(await colorAt(tester, Offset(before.left - 3, before.center.dy))), isNot(hex(colors.focusRing)));
  });

  testWidgets('the ring follows a focused field as its list scrolls', (tester) async {
    final scroll = ScrollController();
    addTearDown(scroll.dispose);
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: ListView(
          controller: scroll,
          padding: const EdgeInsets.all(FieldSpace.s4),
          children: [
            for (var i = 0; i < 20; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: FieldSpace.s4),
                child: TextField(decoration: InputDecoration(labelText: 'Demo: field $i')),
              ),
          ],
        ),
      ),
    );
    final field = find.widgetWithText(TextField, 'Demo: field 3');
    await tabTo(tester, field);
    final before = tester.getRect(field);
    scroll.jumpTo(120);
    await tester.pump();
    final after = tester.getRect(field);
    expect(after.top, closeTo(before.top - 120, 0.01));
    final box = InputDecorator.containerOf(
      tester.element(find.descendant(of: field, matching: find.byType(EditableText))),
    )!;
    final rect = MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);
    expect(hex(await colorAt(tester, Offset(rect.left - 3, rect.center.dy))), hex(colors.focusRing));
  });

  testWidgets('the ring follows a control that moves without a scroll, a frame later', (tester) async {
    final above = ValueNotifier<double>(40);
    addTearDown(above.dispose);
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: ValueListenableBuilder<double>(
          valueListenable: above,
          builder: (context, height, _) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(height: height),
              Padding(
                padding: const EdgeInsets.all(FieldSpace.s4),
                child: OutlinedButton(onPressed: () {}, child: const Text('Demo: moves')),
              ),
            ],
          ),
        ),
      ),
    );
    final button = _in(find.byType(OutlinedButton), Material);
    await tabTo(tester, find.byType(OutlinedButton));
    final before = tester.getRect(button);
    // Something above it grows: no focus change, no scroll, nothing to tell the ring.
    above.value = 100;
    await tester.pump();
    await tester.pump();
    final after = tester.getRect(button);
    expect(after.top, closeTo(before.top + 60, 0.01));
    expect(hex(await colorAt(tester, Offset(after.left - 3, after.center.dy))), hex(colors.focusRing));
    expect(hex(await colorAt(tester, Offset(before.left - 3, before.center.dy))), isNot(hex(colors.focusRing)));
  });

  testWidgets('the ring keeps up, frame by frame, with a control an animation moves', (tester) async {
    final open = ValueNotifier(false);
    addTearDown(open.dispose);
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ValueListenableBuilder<bool>(
              valueListenable: open,
              builder: (context, opened, _) =>
                  AnimatedContainer(duration: const Duration(milliseconds: 200), height: opened ? 200 : 40),
            ),
            Padding(
              padding: const EdgeInsets.all(FieldSpace.s4),
              child: OutlinedButton(onPressed: () {}, child: const Text('Demo: moves')),
            ),
          ],
        ),
      ),
    );
    final button = _in(find.byType(OutlinedButton), Material);
    await tabTo(tester, find.byType(OutlinedButton));
    open.value = true;
    await tester.pump();
    final start = tester.getRect(button);
    var last = start;
    for (var frame = 1; frame <= 6; frame++) {
      await tester.pump(const Duration(milliseconds: 16));
      final now = tester.getRect(button);
      // Above the middle of its top side: where the ring is this frame, and where it was the last.
      expect(
        hex(await colorAt(tester, Offset(now.center.dx, now.top - 3))),
        hex(colors.focusRing),
        reason: 'frame $frame',
      );
      if (now.top - last.top > 4) {
        expect(hex(await colorAt(tester, Offset(last.center.dx, last.top - 3))), isNot(hex(colors.focusRing)));
      }
      last = now;
    }
    // It moved a long way in those frames, not a pixel or two.
    expect(last.top - start.top, greaterThan(40));
  });

  testWidgets('the ring moves with a control the keyboard pushes up, in the same frame', (tester) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Spacer(),
            Padding(
              padding: const EdgeInsets.all(FieldSpace.s4),
              child: OutlinedButton(onPressed: () {}, child: const Text('Demo: at the foot')),
            ),
          ],
        ),
      ),
    );
    final button = _in(find.byType(OutlinedButton), Material);
    await tabTo(tester, find.byType(OutlinedButton));
    final before = tester.getRect(button);
    // A keyboard a third of the screen tall (physical pixels, at 3 to the logical one).
    tester.view.viewInsets = const FakeViewPadding(bottom: 900);
    await tester.pump();
    final after = tester.getRect(button);
    expect(after.top, closeTo(before.top - 300, 0.01));
    expect(hex(await colorAt(tester, Offset(after.left - 3, after.center.dy))), hex(colors.focusRing));
    expect(hex(await colorAt(tester, Offset(before.left - 3, before.center.dy))), isNot(hex(colors.focusRing)));
  });

  testWidgets('a control whose place never settles does not keep the app drawing frames', (tester) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Padding(
          padding: const EdgeInsets.all(FieldSpace.s4),
          child: _Restless(
            child: OutlinedButton(onPressed: () {}, child: const Text('Demo: restless')),
          ),
        ),
      ),
    );
    // One Tab onto it, then frames for as long as one is asked for, a second's worth at most: settling
    // would never end if the ring asked for frame after frame, and the check below would not be reached.
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pump();
    var frames = 0;
    while (frames < 60 && tester.binding.hasScheduledFrame) {
      await tester.pump(const Duration(milliseconds: 16));
      frames++;
    }
    expect(focusWithin(find.byType(OutlinedButton)), isTrue, reason: focused());
    expect(tester.binding.hasScheduledFrame, isFalse, reason: 'a frame still asked for after $frames');
  });

  // A line said above the control the keyboard is on (a refusal said above the button pressed) moves
  // it down its list with nothing to scroll it back (verification of w2fix-r3, R1). The ring brings it
  // back as Tab shows a control, and only then: never after a person's own scroll, for a new focus,
  // for a control that grows, for a list that moves or changes size whole, or against Flutter's own
  // correction of a list's offset; and never frame after frame.
  group('the control the keyboard is on stays in sight when what lies above it changes', () {
    testWidgets('lines going in above the focused button in a list bring it back, with room for its ring', (
      tester,
    ) async {
      final lines = ValueNotifier(0);
      addTearDown(lines.dispose);
      await pumpPage(tester, day, Scaffold(body: linesAbove(lines)));
      // Found wherever it lies, in sight or not: the checks say where.
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      final outline = find
          .descendant(of: row, matching: find.byType(Material, skipOffstage: false), skipOffstage: false)
          .first;
      await tabTo(tester, row);
      final list = tester.getRect(find.byType(Viewport));
      // Tab left it at the list's foot, as far as its ring.
      expect(edgeOf(tester, outline).bottom, closeTo(list.bottom - ringRoom, 0.5));
      lines.value = 3;
      await tester.pumpAndSettle();
      expect(focusWithin(row), isTrue, reason: focused());
      final edge = edgeOf(tester, outline);
      expect(edge.bottom, closeTo(list.bottom - ringRoom, 0.5), reason: 'scrolled on as far as its ring');
      await expectWholeRing(tester, edge, colors.focusRing);
      // The lines show above it.
      expect(tester.getRect(find.text('Demo: a line said above, 2')).bottom, lessThan(edge.top));
    });

    // What lies above the control can change again in the frame that brings it back, or go on changing
    // frame after frame: each frame's push is brought back, the same way (verification of w2fix-r4, V4-4).
    for (final (first, second) in [(1, 2), (3, 6)]) {
      testWidgets('$first then $second lines going in above the focused button, the second in the frame that '
          'brings it back, bring it back twice', (tester) async {
        final lines = ValueNotifier(0);
        final scroll = ScrollController();
        addTearDown(lines.dispose);
        addTearDown(scroll.dispose);
        await pumpPage(tester, day, Scaffold(body: linesAbove(lines, scroll: scroll)));
        final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
        await tabTo(tester, row);
        final tabbed = scroll.offset;
        lines.value = first;
        await tester.pump();
        lines.value = second;
        await tester.pump();
        await tester.pumpAndSettle();
        final line = tester.getSize(find.byKey(const ValueKey('line 0'))).height;
        expect(focusWithin(row), isTrue, reason: focused());
        expect(scroll.offset, closeTo(tabbed + second * line, 0.5), reason: 'scrolled on as far as both pushed it');
        expectRinged(tester, 'row 15, after the second change');
      });
    }

    testWidgets('a section growing in above the focused button over 300 ms is followed frame by frame', (tester) async {
      final open = ValueNotifier(false);
      final scroll = ScrollController();
      addTearDown(open.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ListView(
            controller: scroll,
            padding: const EdgeInsets.all(FieldSpace.s4),
            children: [
              for (var i = 0; i < 30; i++) ...[
                if (i == 15)
                  ValueListenableBuilder<bool>(
                    valueListenable: open,
                    builder: (context, shown, _) => AnimatedSize(
                      duration: const Duration(milliseconds: 300),
                      child: SizedBox(height: shown ? 240 : 0, width: double.infinity),
                    ),
                  ),
                Padding(
                  padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
                  child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
                ),
              ],
            ],
          ),
        ),
      );
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      await tabTo(tester, row);
      final tabbed = scroll.offset;
      final foot = tester.getRect(find.byType(Viewport)).bottom;
      open.value = true;
      final offsets = [tabbed];
      for (var frame = 0; frame < 24; frame++) {
        await tester.pump(const Duration(milliseconds: 16));
        offsets.add(scroll.offset);
        // A frame's growth (13 px) out of sight at most: each is brought back at the next frame's start.
        expect(tester.getRect(row).bottom, lessThan(foot + 16), reason: 'frame $frame: $offsets');
      }
      await tester.pumpAndSettle();
      for (var i = 1; i < offsets.length; i++) {
        expect(offsets[i], greaterThanOrEqualTo(offsets[i - 1]), reason: 'one way, frame $i: $offsets');
      }
      expect(scroll.offset, closeTo(tabbed + 240, 0.5), reason: 'scrolled on as far as the section grew');
      expectRinged(tester, 'row 15, the section open');
    });

    // A run ends at a look that finds the control whole: pushed the other way after that, it is brought
    // back the other way (verification of w2fix-r4, V4-4).
    testWidgets('lines going in above the focused button, then taken away once it is scrolled up to the list’s '
        'top, bring it back each time', (tester) async {
      final lines = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      // Rows enough below it that taking the lines away leaves the list's offset where it is.
      await pumpPage(tester, day, Scaffold(body: linesAbove(lines, rows: 50, scroll: scroll)));
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      final list = tester.getRect(find.byType(Viewport));
      await tabTo(tester, row);
      lines.value = 3;
      await tester.pump();
      expect(tester.getRect(row).bottom, greaterThan(list.bottom), reason: 'pushed down');
      await tester.pumpAndSettle();
      expectRinged(tester, 'row 15, brought back down');
      // Scrolled on until the row lies just below the list's top, the lines above it out of sight.
      scroll.jumpTo(scroll.offset + tester.getRect(row).top - list.top - ringRoom - 4);
      await tester.pumpAndSettle();
      final top = scroll.offset;
      lines.value = 0;
      await tester.pump();
      expect(scroll.offset, top, reason: 'the list keeps its offset');
      expect(tester.getRect(row).top, lessThan(list.top), reason: 'pushed up');
      await tester.pumpAndSettle();
      expect(focusWithin(row), isTrue, reason: focused());
      expectRinged(tester, 'row 15, the lines above it taken away');
      expect(drawnRing(tester)!.outerRect.top, closeTo(list.top, 0.5), reason: 'brought back up, as far as its ring');
    });

    testWidgets('lines going in above the focused button in a dialog’s own scroll view bring it back too', (
      tester,
    ) async {
      final lines = ValueNotifier(0);
      addTearDown(lines.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: Center(
            child: Builder(
              builder: (context) => OutlinedButton(
                onPressed: () => showDialog<void>(
                  context: context,
                  builder: (context) => AlertDialog(
                    scrollable: true,
                    title: const Text('Demo: a long dialog'),
                    content: ValueListenableBuilder<int>(
                      valueListenable: lines,
                      builder: (context, n, _) => Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          for (var i = 0; i < 20; i++) ...[
                            if (i == 12)
                              for (var k = 0; k < n; k++) Text('Demo: a line said above, $k', key: ValueKey('line $k')),
                            Padding(
                              key: ValueKey('row $i'),
                              padding: const EdgeInsets.only(top: FieldSpace.s2),
                              child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
                            ),
                          ],
                        ],
                      ),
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
      await tabTo(tester, find.widgetWithText(OutlinedButton, 'Demo: open'));
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 12', skipOffstage: false);
      await tabTo(tester, row);
      final shows = tester.getRect(find.descendant(of: find.byType(AlertDialog), matching: find.byType(Scrollable)));
      expect(edgeOf(tester, _in(row, Material)).bottom, closeTo(shows.bottom - ringRoom, 0.5));
      lines.value = 3;
      await tester.pumpAndSettle();
      expect(focusWithin(row), isTrue, reason: focused());
      expectRinged(tester, 'the dialog’s row 12, three lines said above it');
      expect(edgeOf(tester, _in(row, Material)).bottom, closeTo(shows.bottom - ringRoom, 0.5));
    });

    // The correction sheet's case (verification of w2fix-r4, V4-1): the line grows the sheet to its full
    // height, which moves its list up the screen, and pushes the button down inside it in the same frame.
    testWidgets('a line going in above the focused last row of a sheet just short of full brings it back', (
      tester,
    ) async {
      final lines = ValueNotifier(0);
      final filler = ValueNotifier(400.0);
      addTearDown(lines.dispose);
      addTearDown(filler.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: Center(
            child: Builder(
              builder: (context) => OutlinedButton(
                onPressed: () => showModalBottomSheet<void>(
                  context: context,
                  isScrollControlled: true,
                  // A list as tall as what it holds, until the sheet is full, as the correction sheet's.
                  builder: (context) => ListenableBuilder(
                    listenable: Listenable.merge([lines, filler]),
                    builder: (context, _) => ListView(
                      shrinkWrap: true,
                      padding: const EdgeInsets.all(FieldSpace.s4),
                      children: [
                        SizedBox(height: filler.value),
                        for (var k = 0; k < lines.value; k++)
                          Padding(
                            key: ValueKey('line $k'),
                            padding: const EdgeInsets.only(top: FieldSpace.s2),
                            child: Text('Demo: a line said above, $k'),
                          ),
                        Padding(
                          key: const ValueKey('last row'),
                          padding: const EdgeInsets.only(top: FieldSpace.s2),
                          child: OutlinedButton(onPressed: () {}, child: const Text('Demo: the last row')),
                        ),
                      ],
                    ),
                  ),
                ),
                child: const Text('Demo: open'),
              ),
            ),
          ),
        ),
      );
      await tabTo(tester, find.widgetWithText(OutlinedButton, 'Demo: open'));
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      final list = find.descendant(of: find.byType(BottomSheet), matching: find.byType(Scrollable));
      // Two pixels short of the screen's height: all it holds shows, with nothing to scroll.
      filler.value += tester.view.physicalSize.height / tester.view.devicePixelRatio - tester.getRect(list).height - 2;
      await tester.pumpAndSettle();
      final last = find.widgetWithText(OutlinedButton, 'Demo: the last row', skipOffstage: false);
      await tabTo(tester, last);
      final top = tester.getRect(list).top;
      expect(tester.state<ScrollableState>(list).position.maxScrollExtent, 0);
      expectRinged(tester, 'the sheet’s last row');
      lines.value = 1;
      await tester.pumpAndSettle();
      expect(tester.getRect(list).top, lessThan(top), reason: 'the sheet grew to hold the line');
      expect(focusWithin(last), isTrue, reason: focused());
      expectRinged(tester, 'the sheet’s last row, a line said above it');
      expect(tester.getRect(find.text('Demo: a line said above, 0')).bottom, lessThan(tester.getRect(last).top));
    });

    testWidgets('the screen getting narrower (the phone turning) scrolls nothing of the ring’s', (tester) async {
      final scroll = ScrollController();
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ListView(
            controller: scroll,
            padding: const EdgeInsets.all(FieldSpace.s4),
            children: [
              for (var i = 0; i < 26; i++) Text('Demo: line $i', key: ValueKey('line $i')),
              // One line each at the phone's width, two at 320 px: the button goes below the list's foot,
              // not so far that the list stops laying it out.
              for (var i = 0; i < 6; i++) Text('Demo: wraps if narrow', key: ValueKey('wraps $i')),
              // As wide as its words, not the list: the same size at either width, so only the list's
              // width tells the turn from a line said above it.
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: OutlinedButton(onPressed: () {}, child: const Text('Demo: turn')),
              ),
              ...demoRows(),
            ],
          ),
        ),
      );
      final button = find.widgetWithText(OutlinedButton, 'Demo: turn', skipOffstage: false);
      await tabTo(tester, button);
      expectRinged(tester, 'the button, before the turn');
      final size = tester.getSize(button);
      final tabbed = scroll.offset;
      tester.view.physicalSize = Size(960, tester.view.physicalSize.height);
      await tester.pumpAndSettle();
      expect(focusWithin(button), isTrue, reason: focused());
      expect(tester.getSize(button), size);
      expect(scroll.offset, tabbed);
      // The lines above it two each: it is pushed down below what the list shows, and left there.
      expect(tester.getRect(button).top, greaterThan(tester.getRect(find.byType(Viewport)).bottom));
    });

    // A row the list keeps (its focus highlight keeps it alive) but no longer lays out has no place on the
    // page: the look finds none, so there is nothing to keep or bring back, and nothing reads the list's
    // offsets for it, which Flutter no longer has once lines go in above it (verification of w2fix-r5, F1).
    for (final (name, change)
        in <(String, Future<void> Function(WidgetTester, ValueNotifier<int>, ValueNotifier<double>))>[
          (
            'the phone turned, the focused row now past what its list lays out, then two lines going in above it',
            (tester, lines, tall) async {
              tester.view.physicalSize = const Size(844, 390) * tester.view.devicePixelRatio;
              await tester.pumpAndSettle();
              lines.value = 2;
            },
          ),
          (
            'the phone turned, then Enter on the focused row, which says why it can’t be done above it',
            (tester, lines, tall) async {
              tester.view.physicalSize = const Size(844, 390) * tester.view.devicePixelRatio;
              await tester.pumpAndSettle();
              await tester.sendKeyEvent(LogicalKeyboardKey.enter);
            },
          ),
          (
            '700 px going in above the focused row, past the room the list lays out beyond its foot, then two lines',
            (tester, lines, tall) async {
              tall.value = 700;
              await tester.pumpAndSettle();
              lines.value = 2;
            },
          ),
        ]) {
      testWidgets('$name throws nothing and scrolls nothing', (tester) async {
        final lines = ValueNotifier(0), tall = ValueNotifier(0.0), scroll = ScrollController();
        addTearDown(lines.dispose);
        addTearDown(tall.dispose);
        addTearDown(scroll.dispose);
        await pumpPage(tester, day, _Refuses(lines: lines, tall: tall, scroll: scroll));
        final row = find.widgetWithText(OutlinedButton, 'Demo: row 12', skipOffstage: false);
        await tabTo(tester, row);
        final tabbed = scroll.offset;
        await change(tester, lines, tall);
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull, reason: 'the ring’s look after the change');
        expect(focusWithin(row), isTrue, reason: focused());
        expect(keptPast(tester, row), isTrue, reason: 'the list keeps the row without laying it out');
        expect(scroll.offset, tabbed);
      });
    }

    testWidgets('lines going in above a stop taller than the list bring its top back, as Tab shows it', (tester) async {
      final lines = ValueNotifier(0);
      addTearDown(lines.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ValueListenableBuilder<int>(
            valueListenable: lines,
            builder: (context, n, _) => ListView(
              padding: const EdgeInsets.all(FieldSpace.s4),
              children: [
                OutlinedButton(key: const ValueKey('above'), onPressed: () {}, child: const Text('Demo: above')),
                for (var k = 0; k < n; k++) Text('Demo: a line said above, $k', key: ValueKey('line $k')),
                Padding(
                  key: const ValueKey('tall'),
                  padding: const EdgeInsets.only(top: FieldSpace.s2),
                  child: OutlinedButton(
                    onPressed: () {},
                    child: const Column(children: [Text('Demo: the tall stop’s first line'), SizedBox(height: 1200)]),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
      final line = find.text('Demo: the tall stop’s first line', skipOffstage: false);
      await tabTo(tester, find.ancestor(of: line, matching: find.byType(OutlinedButton, skipOffstage: false)));
      expectTopRinged(tester, 'Tab onto it', line);
      lines.value = 3;
      await tester.pumpAndSettle();
      expectTopRinged(tester, 'three lines said above it', line);
    });

    testWidgets('lines taken away above a button bring it back from under a pinned header, below it', (tester) async {
      final lines = ValueNotifier(3);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ValueListenableBuilder<int>(
            valueListenable: lines,
            builder: (context, n, _) => CustomScrollView(
              controller: scroll,
              slivers: [
                const PinnedHeaderSliver(
                  child: Material(
                    key: ValueKey('header'),
                    child: SizedBox(height: 120, child: Center(child: Text('Demo: a pinned header'))),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.all(FieldSpace.s4),
                  sliver: SliverList.list(
                    children: [
                      for (var i = 0; i < 30; i++) ...[
                        if (i == 15)
                          for (var k = 0; k < n; k++) Text('Demo: a line said above, $k', key: ValueKey('line $k')),
                        Padding(
                          key: ValueKey('row $i'),
                          padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
                          child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      );
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      final header = tester.getRect(find.byKey(const ValueKey('header')));
      // Row 15 20 px below the header, focused by code, which scrolls nothing, with the keyboard in use.
      scroll.jumpTo(600);
      await tester.pumpAndSettle();
      scroll.jumpTo(scroll.offset + tester.getRect(row).top - header.bottom - 20);
      await tester.pumpAndSettle();
      Focus.of(tester.element(find.text('Demo: row 15'))).requestFocus();
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect(tester.getRect(row).top, closeTo(header.bottom + 20, 0.5));
      // The lines taken away move it up, under the header.
      lines.value = 0;
      await tester.pumpAndSettle();
      expect(focusWithin(row), isTrue, reason: focused());
      expect(tester.getRect(find.byKey(const ValueKey('header'))), header, reason: 'the header stays pinned');
      expectRinged(tester, 'row 15, the lines above it taken away');
      expect(drawnRing(tester)!.outerRect.top, closeTo(header.bottom, 0.5), reason: 'scrolled back as far as its ring');
    });

    // Flutter gives a control a pinned header holds no place in the content by its top (it is pinned
    // there), but lines said above the header push it down while the header isn't pinned (verification of
    // w2fix-r5, F2).
    testWidgets('lines said above a pinned header not pinned yet bring the button it holds back in sight, ringed', (
      tester,
    ) async {
      final said = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(said.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: statusOverHeader(scroll: scroll, said: said, button: true),
        ),
      );
      final button = find.widgetWithText(OutlinedButton, 'Demo: in the header', skipOffstage: false);
      final list = tester.getRect(find.byType(Viewport));
      await tabTo(tester, button);
      expect(scroll.offset, 0);
      // Thirty lines push the header, and the button in it, past the screen's foot.
      said.value = 30;
      await tester.pumpAndSettle();
      expect(focusWithin(button), isTrue, reason: focused());
      expectRinged(tester, 'the header’s button, thirty lines said above the header');
      expect(drawnRing(tester)!.outerRect.bottom, closeTo(list.bottom, 0.5), reason: 'scrolled as far as its ring');
      expect(tester.getRect(find.byKey(const ValueKey('header'))).top, greaterThan(list.top), reason: 'not pinned');
    });

    testWidgets('lines said above a pinned header, pinned, leave the button it holds where it is', (tester) async {
      final said = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(said.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: statusOverHeader(scroll: scroll, said: said, button: true),
        ),
      );
      final button = find.widgetWithText(OutlinedButton, 'Demo: in the header', skipOffstage: false);
      // The list scrolled 400 px, the header pinned over it; the button focused by code, which scrolls
      // nothing, with the keyboard in use.
      scroll.jumpTo(400);
      await tester.pumpAndSettle();
      Focus.of(tester.element(find.text('Demo: in the header'))).requestFocus();
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      final at = tester.getRect(button);
      // Three lines, less than the list is scrolled past the header's place: it stays pinned.
      said.value = 3;
      await tester.pumpAndSettle();
      expect(scroll.offset, 400);
      expect(tester.getRect(button), at);
      expectRinged(tester, 'the pinned header’s button, three lines said above the header');
    });

    testWidgets('the keyboard opening over a pinned header not pinned yet scrolls nothing of the ring’s', (
      tester,
    ) async {
      final said = ValueNotifier(15);
      final scroll = ScrollController();
      addTearDown(said.dispose);
      addTearDown(scroll.dispose);
      addTearDown(tester.view.resetViewInsets);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: statusOverHeader(scroll: scroll, said: said, button: true),
        ),
      );
      final button = find.widgetWithText(OutlinedButton, 'Demo: in the header', skipOffstage: false);
      await tabTo(tester, button);
      expect(scroll.offset, 0);
      expectRinged(tester, 'the header’s button, near the foot');
      // A keyboard a third of the screen tall: the list is shorter, and the button lies below what it shows.
      tester.view.viewInsets = const FakeViewPadding(bottom: 900);
      await tester.pumpAndSettle();
      expect(focusWithin(button), isTrue, reason: focused());
      expect(scroll.offset, 0);
      expect(tester.getRect(button).top, greaterThan(tester.getRect(find.byType(Viewport)).bottom));
    });

    // A limit (verification of w2fix-r5, L3): a row's place in the content is Flutter's, which takes the
    // pinned headers above it off, so a header that grows while pinned moves the row down the screen and
    // leaves its place as it was, as the view moving would.
    testWidgets('limit: a pinned header that grows pushes the row the keyboard is on past the foot, unseen', (
      tester,
    ) async {
      final said = ValueNotifier(0);
      final grown = ValueNotifier(0.0);
      final scroll = ScrollController();
      addTearDown(said.dispose);
      addTearDown(grown.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: statusOverHeader(scroll: scroll, said: said, grown: grown),
        ),
      );
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      final list = tester.getRect(find.byType(Viewport));
      await tabTo(tester, row);
      // Row 15 56 px above the list's foot, the header pinned over the list's top.
      scroll.jumpTo(scroll.offset + tester.getRect(row).bottom - (list.bottom - 56));
      await tester.pumpAndSettle();
      final offset = scroll.offset;
      final before = tester.getRect(row);
      expect(tester.getRect(find.byKey(const ValueKey('header'))).top, list.top, reason: 'pinned');
      expectRinged(tester, 'row 15, under the pinned header');
      grown.value = 80;
      await tester.pumpAndSettle();
      expect(focusWithin(row), isTrue, reason: focused());
      expect(scroll.offset, offset);
      expect(tester.getRect(row), before.translate(0, 80));
      expect(tester.getRect(row).bottom, greaterThan(list.bottom), reason: 'past the foot, not brought back');
    });

    testWidgets('a wheel that scrolls the focused button out of sight is not undone', (tester) async {
      final lines = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(tester, day, Scaffold(body: linesAbove(lines, scroll: scroll)));
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 5', skipOffstage: false);
      await tabTo(tester, row);
      expect(scroll.offset, 0);
      final wheel = TestPointer(1, PointerDeviceKind.mouse);
      await tester.sendEventToBinding(wheel.hover(tester.getCenter(find.byType(Viewport))));
      await tester.sendEventToBinding(wheel.scroll(const Offset(0, 400)));
      await tester.pumpAndSettle();
      // Above what the list shows, where the wheel left it, the keyboard still in use.
      expect(FocusManager.instance.highlightMode, FocusHighlightMode.traditional);
      expect(focusWithin(row), isTrue, reason: focused());
      expect(scroll.offset, 400);
      expect(tester.getRect(row).bottom, lessThan(tester.getRect(find.byType(Viewport)).top));
    });

    // The lines and the person's scroll in one frame: the scroll is theirs, and stands.
    testWidgets('a wheel turned as lines go in above the focused button leaves the list where the wheel put it', (
      tester,
    ) async {
      final lines = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(tester, day, Scaffold(body: linesAbove(lines, scroll: scroll)));
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      await tabTo(tester, row);
      final tabbed = scroll.offset;
      final wheel = TestPointer(1, PointerDeviceKind.mouse);
      await tester.sendEventToBinding(wheel.hover(tester.getCenter(find.byType(Viewport))));
      lines.value = 3;
      await tester.sendEventToBinding(wheel.scroll(const Offset(0, -40)));
      await tester.pumpAndSettle();
      expect(FocusManager.instance.highlightMode, FocusHighlightMode.traditional);
      expect(focusWithin(row), isTrue, reason: focused());
      expect(scroll.offset, tabbed - 40);
      expect(tester.getRect(row).top, greaterThan(tester.getRect(find.byType(Viewport)).bottom));
    });

    testWidgets('a drag that takes the focused button out of sight, then lines going in above it, scroll nothing', (
      tester,
    ) async {
      final lines = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(tester, day, Scaffold(body: linesAbove(lines, scroll: scroll)));
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      await tabTo(tester, row);
      final list = tester.getRect(find.byType(Viewport));
      // A finger draws the list back down: the button goes below the list's foot.
      await tester.drag(find.byType(Viewport), const Offset(0, 300));
      await tester.pumpAndSettle();
      final dragged = scroll.offset;
      expect(tester.getRect(row).top, greaterThan(list.bottom));
      // The keyboard in use again (a key that moves nothing), and then the lines.
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect(FocusManager.instance.highlightMode, FocusHighlightMode.traditional);
      lines.value = 3;
      await tester.pumpAndSettle();
      expect(focusWithin(row), isTrue, reason: focused());
      expect(scroll.offset, dragged);
      expect(tester.getRect(row).top, greaterThan(list.bottom));
    });

    // A person's scroll held still is theirs, with the keyboard still in use: a mouse on a scroll bar's
    // thumb, two fingers on a trackpad. The ring's jump would end it (verification of w2fix-r4, V4-2).
    testWidgets('a scroll bar’s thumb held as lines go in above the focused button still moves the list, and '
        'nothing is brought back', (tester) async {
      final lines = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: Scrollbar(
            controller: scroll,
            thumbVisibility: true,
            interactive: true,
            child: linesAbove(lines, scroll: scroll),
          ),
        ),
      );
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      await tabTo(tester, row);
      final list = tester.getRect(find.byType(Viewport));
      // The thumb taken with a mouse, moved a pixel and back: a drag held still.
      final thumb = list.top + list.height * scroll.offset / (scroll.position.maxScrollExtent + list.height) + 20;
      final mouse = await tester.startGesture(Offset(list.right - 3, thumb), kind: PointerDeviceKind.mouse);
      await tester.pump();
      await mouse.moveBy(const Offset(0, -1));
      await tester.pump();
      await mouse.moveBy(const Offset(0, 1));
      await tester.pumpAndSettle();
      expect(scroll.position.isScrollingNotifier.value, isTrue, reason: 'the drag is held');
      expect(FocusManager.instance.highlightMode, FocusHighlightMode.traditional);
      final held = scroll.offset;
      expectRinged(tester, 'row 15, the thumb held');
      lines.value = 3;
      await tester.pumpAndSettle();
      expect(scroll.offset, held, reason: 'nothing brought back while the person holds the list');
      await mouse.moveBy(const Offset(0, -20));
      await tester.pump();
      expect(scroll.offset, lessThan(held - 1), reason: 'the thumb still moves the list');
      final moved = scroll.offset;
      await mouse.up();
      await tester.pumpAndSettle();
      // Where the person's scroll left it: nothing brought back once they let go either.
      expect(scroll.offset, moved);
      expect(focusWithin(row), isTrue, reason: focused());
      expect(tester.getRect(row).top, greaterThan(list.bottom));
    });

    testWidgets('a trackpad pan held as lines go in above the focused button still moves the list', (tester) async {
      final lines = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(tester, day, Scaffold(body: linesAbove(lines, scroll: scroll)));
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      await tabTo(tester, row);
      final list = tester.getRect(find.byType(Viewport));
      // Two fingers move the list on 30 px and stay down.
      final pad = TestPointer(2, PointerDeviceKind.trackpad);
      final at = list.center;
      await tester.sendEventToBinding(pad.panZoomStart(at));
      await tester.pump();
      await tester.sendEventToBinding(pad.panZoomUpdate(at, pan: const Offset(0, -30)));
      await tester.pumpAndSettle();
      expect(scroll.position.isScrollingNotifier.value, isTrue, reason: 'the pan is held');
      expect(FocusManager.instance.highlightMode, FocusHighlightMode.traditional);
      final held = scroll.offset;
      expectRinged(tester, 'row 15, the pan held');
      lines.value = 3;
      await tester.pumpAndSettle();
      expect(scroll.offset, held, reason: 'nothing brought back while the person holds the list');
      // 60 px more: the row comes up into sight by the person's own scroll.
      await tester.sendEventToBinding(pad.panZoomUpdate(at, pan: const Offset(0, -90)));
      await tester.pump();
      expect(scroll.offset, greaterThan(held + 1), reason: 'the pan still moves the list');
      final panned = scroll.offset;
      await tester.sendEventToBinding(pad.panZoomEnd());
      await tester.pumpAndSettle();
      expect(scroll.offset, panned, reason: 'nothing brought back once the person lets go');
      expect(focusWithin(row), isTrue, reason: focused());
    });

    /// The list's offset before Enter on section 1's header, section 0 open above it ([above] tall), at each
    /// of 20 frames after, and where it ends: the app brings the header into view after the frame, over
    /// [glide] or at once ([_Sections]). On a page with the ring or without, from the same place. [laidOut]
    /// is told whether the list laid the header out in the frame Enter opens it in, the one the ring's look
    /// follows.
    Future<List<double>> openSection(
      WidgetTester tester, {
      required bool ring,
      required Duration glide,
      double above = 1500,
      void Function(bool laidOut)? laidOut,
    }) async {
      final scroll = ScrollController();
      addTearDown(scroll.dispose);
      final page = Scaffold(
        body: _Sections(scroll: scroll, glide: glide, above: above),
      );
      if (ring) {
        await pumpPage(tester, day, page);
      } else {
        usePhoneSize(tester);
        await tester.pumpWidget(MaterialApp(theme: buildFieldTheme(day.theme), home: page));
        await tester.pumpAndSettle();
      }
      // Section 1's header 20 px above the list's foot, focused with the keyboard in use.
      final header = find.widgetWithText(OutlinedButton, 'Demo: section 1', skipOffstage: false);
      scroll.jumpTo(1000);
      await tester.pumpAndSettle();
      scroll.jumpTo(
        scroll.offset + tester.getRect(header).bottom - (tester.getRect(find.byType(Viewport)).bottom - 20),
      );
      await tester.pumpAndSettle();
      Focus.of(tester.element(find.text('Demo: section 1'))).requestFocus();
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      final offsets = [scroll.offset];
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      for (var frame = 0; frame < 20; frame++) {
        await tester.pump(const Duration(milliseconds: 16));
        if (frame == 0) laidOut?.call(!keptPast(tester, header));
        offsets.add(scroll.offset);
      }
      await tester.pumpAndSettle();
      expect(focusWithin(header), isTrue, reason: focused());
      return offsets..add(scroll.offset);
    }

    // The app's own scroll started in the same frame's callbacks comes first: the note form glides a
    // section's header into view as the section opens (verification of w2fix-r4, V4-3).
    testWidgets('a section opened from the keyboard, the one above it closing, glides its header in as the app '
        'glides it, never back', (tester) async {
      final flutters = await openSection(tester, ring: false, glide: const Duration(milliseconds: 200));
      final ours = await openSection(tester, ring: true, glide: const Duration(milliseconds: 200));
      double largest(List<double> offsets) =>
          [for (var i = 1; i < offsets.length; i++) (offsets[i] - offsets[i - 1]).abs()].reduce(math.max);
      expect(largest(flutters), greaterThan(0), reason: 'the app glides it');
      expect(largest(ours), lessThanOrEqualTo(largest(flutters) + 0.5), reason: 'no step larger than the glide’s');
      for (var i = 1; i < ours.length; i++) {
        expect(ours[i], lessThanOrEqualTo(ours[i - 1] + 0.01), reason: 'never back, frame $i: $ours');
      }
      expectRinged(tester, 'section 1’s header, glided in');
    });

    testWidgets('a section opened from the keyboard whose header the app brings in at once ends where the app '
        'put it', (tester) async {
      final flutters = await openSection(tester, ring: false, glide: Duration.zero);
      final ours = await openSection(tester, ring: true, glide: Duration.zero);
      expect(ours, flutters);
      expectRinged(tester, 'section 1’s header, brought in by the app');
    });

    // The long section closing pushes the header past the room the list lays out beyond its top, where the
    // look finds no place for it and asks nothing (verification of w2fix-r5, F1). A shorter one leaves it
    // above the list's top within that room: the look finds it pushed out of sight and asks to bring it back
    // at the next frame's start, and the app's scroll, started after the look in the same frame's callbacks,
    // drops that (verification of w2fix-r4, V4-3).
    void laidOutForTheLook(bool laidOut) =>
        expect(laidOut, isTrue, reason: 'the list lays the header out in the frame the look follows');

    testWidgets('a section opened from the keyboard, a shorter one above it closing, glides its header in as the '
        'app glides it, never back', (tester) async {
      const glide = Duration(milliseconds: 200);
      final flutters = await openSection(tester, ring: false, glide: glide, above: 900);
      final ours = await openSection(tester, ring: true, glide: glide, above: 900, laidOut: laidOutForTheLook);
      double largest(List<double> offsets) =>
          [for (var i = 1; i < offsets.length; i++) (offsets[i] - offsets[i - 1]).abs()].reduce(math.max);
      expect(largest(flutters), greaterThan(0), reason: 'the app glides it');
      expect(largest(ours), lessThanOrEqualTo(largest(flutters) + 0.5), reason: 'no step larger than the glide’s');
      for (var i = 1; i < ours.length; i++) {
        expect(ours[i], lessThanOrEqualTo(ours[i - 1] + 0.01), reason: 'never back, frame $i: $ours');
      }
      expectRinged(tester, 'section 1’s header, glided in');
    });

    testWidgets('a section opened from the keyboard, a shorter one above it closing, whose header the app brings '
        'in at once ends where the app put it', (tester) async {
      final flutters = await openSection(tester, ring: false, glide: Duration.zero, above: 900);
      final ours = await openSection(tester, ring: true, glide: Duration.zero, above: 900, laidOut: laidOutForTheLook);
      expect(ours, flutters);
      expectRinged(tester, 'section 1’s header, brought in by the app');
    });

    // Pressed before the frame that would bring the button back: the focus is elsewhere by then.
    testWidgets('Shift+Tab pressed just after lines go in above the focused button scrolls nothing for the button '
        'it leaves', (tester) async {
      final lines = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(tester, day, Scaffold(body: linesAbove(lines, scroll: scroll)));
      await tabTo(tester, find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false));
      final tabbed = scroll.offset;
      lines.value = 3;
      await tester.pump();
      await shiftTab(tester);
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 14', skipOffstage: false);
      expect(focusWithin(row), isTrue, reason: focused());
      expect(scroll.offset, tabbed);
      expectRinged(tester, 'row 14');
    });

    // A finger put down before that frame puts the keyboard down: the button is the person's to find.
    testWidgets('a finger put on the list just after lines go in above the focused button scrolls nothing for '
        'it', (tester) async {
      final lines = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(tester, day, Scaffold(body: linesAbove(lines, scroll: scroll)));
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      await tabTo(tester, row);
      final tabbed = scroll.offset;
      lines.value = 3;
      await tester.pump();
      // On another row, still: it holds the list without scrolling it, and is taken off without a press.
      final finger = await tester.startGesture(tester.getCenter(find.widgetWithText(OutlinedButton, 'Demo: row 5')));
      await tester.pump();
      expect(FocusManager.instance.highlightMode, FocusHighlightMode.touch);
      expect(scroll.position.isScrollingNotifier.value, isFalse, reason: 'held, not scrolled');
      expect(scroll.offset, tabbed);
      await finger.cancel();
      await tester.pumpAndSettle();
      expect(focusWithin(row), isTrue, reason: focused());
      expect(scroll.offset, tabbed);
    });

    testWidgets('lines going in while the keyboard is put down are not brought back when a key is pressed', (
      tester,
    ) async {
      final lines = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(tester, day, Scaffold(body: linesAbove(lines, scroll: scroll)));
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      await tabTo(tester, row);
      final tabbed = scroll.offset;
      final list = tester.getRect(find.byType(Viewport));
      // A touch on words, which takes no focus and moves nothing: the keyboard is put down.
      await tester.tapAt(tester.getCenter(find.text('Demo: row 3')) + const Offset(0, 30));
      await tester.pumpAndSettle();
      expect(FocusManager.instance.highlightMode, FocusHighlightMode.touch);
      lines.value = 3;
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect(focusWithin(row), isTrue, reason: focused());
      expect(scroll.offset, tabbed);
      expect(tester.getRect(row).bottom, greaterThan(list.bottom));
    });

    testWidgets('focus moved by code onto a button below the list’s foot scrolls nothing', (tester) async {
      final node = FocusNode(debugLabel: 'demo row 16');
      final scroll = ScrollController();
      addTearDown(node.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ListView(
            controller: scroll,
            padding: const EdgeInsets.all(FieldSpace.s4),
            children: demoRows(at: 16, node: node),
          ),
        ),
      );
      await tabTo(tester, find.widgetWithText(OutlinedButton, 'Demo: row 2', skipOffstage: false));
      final list = tester.getRect(find.byType(Viewport));
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 16', skipOffstage: false);
      // The same size as the button that had the focus, built below the list's foot.
      expect(
        tester.getSize(row),
        tester.getSize(find.widgetWithText(OutlinedButton, 'Demo: row 2', skipOffstage: false)),
      );
      expect(tester.getRect(row).top, greaterThan(list.bottom));
      node.requestFocus();
      await tester.pumpAndSettle();
      expect(node.hasPrimaryFocus, isTrue);
      expect(scroll.offset, 0);
      expect(tester.getRect(row).top, greaterThan(list.bottom));
    });

    // Another scroll view: the control the app moves into another list keeps its focus, but where it lay
    // in the first says nothing of where it lies in the second.
    testWidgets('a focused button the app moves into another list scrolls nothing of the ring’s there', (tester) async {
      final moved = ValueNotifier(false);
      final left = ScrollController();
      final right = ScrollController();
      final key = GlobalKey();
      addTearDown(moved.dispose);
      addTearDown(left.dispose);
      addTearDown(right.dispose);
      Widget list(ScrollController scroll, String side, {required int holds}) => Expanded(
        child: ListView(
          controller: scroll,
          padding: const EdgeInsets.all(FieldSpace.s4),
          children: [
            for (var i = 0; i < 30; i++)
              Padding(
                padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
                child: i == holds
                    ? OutlinedButton(key: key, onPressed: () {}, child: const Text('Demo: moves'))
                    : OutlinedButton(onPressed: () {}, child: Text('Demo: $side $i')),
              ),
          ],
        ),
      );
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ValueListenableBuilder<bool>(
            valueListenable: moved,
            builder: (context, isMoved, _) => Row(
              children: [
                list(left, 'left', holds: isMoved ? -1 : 2),
                list(right, 'right', holds: isMoved ? 15 : -1),
              ],
            ),
          ),
        ),
      );
      final button = find.byKey(key, skipOffstage: false);
      await tabTo(tester, button);
      final foot = tester.getRect(find.byType(Viewport).last).bottom;
      moved.value = true;
      await tester.pumpAndSettle();
      expect(focusWithin(button), isTrue, reason: focused());
      // In the right list now, below its foot, where the move left it.
      expect(tester.getRect(button).left, greaterThan(tester.getRect(find.byType(Viewport).first).right));
      expect(right.offset, 0);
      expect(tester.getRect(button).top, greaterThan(foot));
    });

    testWidgets('a field growing as it is typed in is scrolled only as Flutter scrolls it', (tester) async {
      /// The offsets the list goes through as four lines are typed into a field 60 px above its foot,
      /// on a page with the ring or without.
      Future<List<double>> typeLines({required bool ring}) async {
        final scroll = ScrollController();
        final node = FocusNode(debugLabel: 'demo notes');
        addTearDown(scroll.dispose);
        addTearDown(node.dispose);
        final page = Scaffold(
          body: ListView(
            controller: scroll,
            padding: const EdgeInsets.all(FieldSpace.s4),
            children: [
              const SizedBox(height: 1000),
              TextField(
                focusNode: node,
                maxLines: null,
                decoration: const InputDecoration(labelText: 'Demo: notes'),
              ),
              const SizedBox(height: 1000),
            ],
          ),
        );
        if (ring) {
          await pumpPage(tester, day, page);
        } else {
          usePhoneSize(tester);
          await tester.pumpWidget(MaterialApp(theme: buildFieldTheme(day.theme), home: page));
          await tester.pumpAndSettle();
        }
        scroll.jumpTo(1000);
        await tester.pumpAndSettle();
        final field = tester.getRect(find.byType(TextField));
        scroll.jumpTo(1000 + field.bottom - (tester.getRect(find.byType(Viewport)).bottom - 60));
        await tester.pumpAndSettle();
        node.requestFocus();
        await tester.pumpAndSettle();
        await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
        await tester.pumpAndSettle();
        final offsets = <double>[];
        scroll.addListener(() => offsets.add(scroll.offset));
        await tester.enterText(find.byType(TextField), 'Demo: one\nDemo: two\nDemo: three\nDemo: four');
        await tester.pumpAndSettle();
        return offsets;
      }

      final flutters = await typeLines(ring: false);
      final ours = await typeLines(ring: true);
      expect(flutters, isNotEmpty, reason: 'Flutter scrolls the caret into sight');
      expect(ours, flutters);
    });

    // Its own size changed: a control that grew or shrank itself, its top moving with it (centred in a
    // taller row), is not taken for one a line above it pushed.
    testWidgets('a button whose words grow as it is pressed, centred in a taller row at the list’s foot, scrolls '
        'nothing of the ring’s', (tester) async {
      final pressed = ValueNotifier(false);
      final scroll = ScrollController();
      addTearDown(pressed.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ListView(
            controller: scroll,
            padding: const EdgeInsets.all(FieldSpace.s4),
            children: [
              for (var i = 0; i < 30; i++)
                Padding(
                  padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
                  child: i != 15
                      ? OutlinedButton(onPressed: () {}, child: Text('Demo: row $i'))
                      : Row(
                          children: [
                            const SizedBox(height: 160),
                            Expanded(
                              child: ValueListenableBuilder<bool>(
                                valueListenable: pressed,
                                builder: (context, done, _) => OutlinedButton(
                                  key: const ValueKey('grows'),
                                  onPressed: () => pressed.value = true,
                                  child: Text(
                                    done
                                        ? 'Demo: pressed, its words now running on over three lines, as a '
                                              'screen’s button can say what it did'
                                        : 'Demo: row 15',
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                ),
            ],
          ),
        ),
      );
      final button = find.byKey(const ValueKey('grows'), skipOffstage: false);
      await tabTo(tester, button);
      final tabbed = scroll.offset;
      final list = tester.getRect(find.byType(Viewport));
      final before = tester.getRect(button);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      final after = tester.getRect(button);
      expect(after.height, greaterThan(before.height + 20), reason: 'its words run on');
      expect(after.top, lessThan(before.top - 10), reason: 'centred in its row, its top moved up');
      expect(focusWithin(button), isTrue, reason: focused());
      expect(scroll.offset, tabbed);
      expect(after.bottom, greaterThan(list.bottom));
    });

    testWidgets('the keyboard opening under a list that starts at its foot scrolls nothing of the ring’s', (
      tester,
    ) async {
      final node = FocusNode(debugLabel: 'demo row 13');
      final scroll = ScrollController();
      addTearDown(node.dispose);
      addTearDown(scroll.dispose);
      addTearDown(tester.view.resetViewInsets);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ListView(
            controller: scroll,
            reverse: true,
            padding: const EdgeInsets.all(FieldSpace.s4),
            children: demoRows(at: 13, node: node),
          ),
        ),
      );
      // Row 13, near the top of what the list shows: it starts at its foot, row 0 at the bottom.
      node.requestFocus();
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 13', skipOffstage: false);
      expect(tester.getRect(row).top, greaterThan(tester.getRect(find.byType(Viewport)).top + ringRoom));
      // A keyboard a third of the screen tall: the list is shorter, and what it shows moves up with its foot.
      tester.view.viewInsets = const FakeViewPadding(bottom: 900);
      await tester.pumpAndSettle();
      expect(node.hasPrimaryFocus, isTrue);
      expect(scroll.offset, 0);
      expect(tester.getRect(row).bottom, lessThan(tester.getRect(find.byType(Viewport)).top));
    });

    testWidgets('a page pushed over the list and popped scrolls nothing of the ring’s', (tester) async {
      final scroll = ScrollController();
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ListView(controller: scroll, padding: const EdgeInsets.all(FieldSpace.s4), children: demoRows()),
        ),
      );
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      await tabTo(tester, row);
      final tabbed = scroll.offset;
      final at = tester.getRect(row);
      final navigator = Navigator.of(tester.element(row));
      unawaited(
        navigator.push(
          MaterialPageRoute<void>(
            builder: (_) => Scaffold(appBar: AppBar(title: const Text('Demo: another page'))),
          ),
        ),
      );
      await tester.pumpAndSettle();
      navigator.pop();
      await tester.pumpAndSettle();
      expect(focusWithin(row), isTrue, reason: focused());
      expect(scroll.offset, tabbed);
      expect(tester.getRect(row), at);
      expectRinged(tester, 'row 15, back from the page pushed over it');
    });

    // The focus leaves the button for a route above, and the route gives it back as it closes: where the
    // button lay as the focus left it stands as the last look, so what the route's answer says above
    // it brings it back (verification of w2fix-r4, question 1).
    for (final opens in ['dialog', 'page']) {
      testWidgets('a $opens opened from the focused button, closed saying its answer above the button, brings the '
          'button back, ringed', (tester) async {
        final o = _Opener();
        void answer(BuildContext route) {
          Navigator.pop(route);
          o.say();
        }

        final tabbed = await o.pump(
          tester,
          day,
          opens == 'dialog' ? dialogWith({'Demo: say it': answer}) : pageWith({'Demo: say it': answer}),
        );
        await pressEnter(tester);
        expect(focusWithin(o.row), isFalse, reason: 'the focus went to the $opens');
        await pressWithKeys(tester, 'Demo: say it');
        expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
        final line = tester.getSize(find.byKey(const ValueKey('line 0'))).height;
        expect(o.scroll.offset, closeTo(tabbed + 3 * line, 0.5), reason: 'scrolled on as far as the answer pushed it');
        expectRinged(tester, 'row 15, back from the $opens');
      });
    }

    testWidgets('a dialog opened from the focused button and closed with nothing said scrolls nothing', (tester) async {
      final o = _Opener();
      final tabbed = await o.pump(tester, day, dialogWith({'Demo: close': Navigator.pop}));
      final at = tester.getRect(o.row);
      await pressEnter(tester);
      await pressWithKeys(tester, 'Demo: close');
      expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
      expect(o.scroll.offset, tabbed);
      expect(tester.getRect(o.row), at);
      expectRinged(tester, 'row 15, back from the dialog');
    });

    testWidgets('once Tab has moved on from the button a dialog closed onto, lines going in above it scroll nothing', (
      tester,
    ) async {
      final o = _Opener();
      final tabbed = await o.pump(tester, day, dialogWith({'Demo: close': Navigator.pop}));
      await pressEnter(tester);
      await pressWithKeys(tester, 'Demo: close');
      await shiftTab(tester);
      expect(o.row14.hasPrimaryFocus, isTrue, reason: focused());
      o.say();
      await tester.pumpAndSettle();
      expect(o.scroll.offset, tabbed, reason: 'row 14, above the lines, stays where it was');
      // Nor when the app puts the focus back on row 15 by code.
      o.row15.requestFocus();
      await tester.pumpAndSettle();
      expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
      expect(o.scroll.offset, tabbed);
    });

    testWidgets('two dialogs, one opened from the other, the second saying its answer above the button, closed one '
        'by one, bring the button back as the first closes', (tester) async {
      final o = _Opener();
      final tabbed = await o.pump(
        tester,
        day,
        dialogWith({
          'Demo: more': dialogWith({
            'Demo: say it': (dialog) {
              Navigator.pop(dialog);
              o.say();
            },
          }),
          'Demo: close': Navigator.pop,
        }),
      );
      await pressEnter(tester);
      await pressWithKeys(tester, 'Demo: more');
      await pressWithKeys(tester, 'Demo: say it');
      expect(focusWithin(find.widgetWithText(TextButton, 'Demo: more')), isTrue, reason: focused());
      expect(o.scroll.offset, tabbed, reason: 'the first dialog still holds the focus');
      await pressWithKeys(tester, 'Demo: close');
      expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
      final line = tester.getSize(find.byKey(const ValueKey('line 0'))).height;
      expect(o.scroll.offset, closeTo(tabbed + 3 * line, 0.5), reason: 'scrolled on as far as the answer pushed it');
      expectRinged(tester, 'row 15, back from both dialogs');
    });

    testWidgets('a dialog closed by a touch, saying its answer above the button, scrolls nothing, nor does a key '
        'pressed after', (tester) async {
      final o = _Opener();
      final tabbed = await o.pump(
        tester,
        day,
        dialogWith({
          'Demo: say it': (dialog) {
            Navigator.pop(dialog);
            o.say();
          },
        }),
      );
      await pressEnter(tester);
      // A finger put down and lifted frames apart, as a person's is: the frames between are drawn with
      // the focus still in the dialog.
      final finger = await tester.startGesture(tester.getCenter(find.widgetWithText(TextButton, 'Demo: say it')));
      await tester.pump(const Duration(milliseconds: 100));
      await finger.up();
      await tester.pumpAndSettle();
      expect(FocusManager.instance.highlightMode, FocusHighlightMode.touch);
      expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
      expect(o.scroll.offset, tabbed);
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect(FocusManager.instance.highlightMode, FocusHighlightMode.traditional);
      expect(o.scroll.offset, tabbed, reason: 'the keyboard put down, where the button lay is forgotten');
    });

    testWidgets('a dialog that closes putting the focus on another row by code forgets the button it opened from', (
      tester,
    ) async {
      final o = _Opener();
      final tabbed = await o.pump(
        tester,
        day,
        dialogWith({
          'Demo: elsewhere': (dialog) {
            Navigator.pop(dialog);
            o.row14.requestFocus();
          },
        }),
      );
      await pressEnter(tester);
      await pressWithKeys(tester, 'Demo: elsewhere');
      expect(o.row14.hasPrimaryFocus, isTrue, reason: focused());
      o.say();
      await tester.pumpAndSettle();
      o.row15.requestFocus();
      await tester.pumpAndSettle();
      expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
      expect(o.scroll.offset, tabbed, reason: 'the focus put on it by code, long after the dialog closed');
    });

    testWidgets('a button that leaves the list while the dialog it opened is open is forgotten, even back with its '
        'focus node', (tester) async {
      final o = _Opener();
      final tabbed = await o.pump(
        tester,
        day,
        dialogWith({
          'Demo: back to the row': (dialog) {
            Navigator.pop(dialog);
            o.row15.requestFocus();
          },
        }),
      );
      await pressEnter(tester);
      o.gone.value = true;
      await tester.pumpAndSettle();
      expect(o.row, findsNothing);
      o
        ..gone.value = false
        ..say();
      await tester.pumpAndSettle();
      await pressWithKeys(tester, 'Demo: back to the row');
      expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
      expect(o.scroll.offset, tabbed, reason: 'a new button, where the old one lay forgotten');
    });

    testWidgets('the focus put back on the button by code while the dialog it opened is still open, as lines go in '
        'above it, scrolls nothing', (tester) async {
      final o = _Opener();
      final tabbed = await o.pump(
        tester,
        day,
        dialogWith({
          'Demo: to the row': (dialog) {
            o.row15.requestFocus();
            o.say();
          },
        }),
      );
      await pressEnter(tester);
      await pressWithKeys(tester, 'Demo: to the row');
      expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
      expect(find.byType(AlertDialog), findsOneWidget, reason: 'the dialog is still open');
      expect(o.scroll.offset, tabbed, reason: 'the dialog has not closed: the focus came back by code');
      Navigator.pop(tester.element(find.byType(AlertDialog)));
      await tester.pumpAndSettle();
      expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
      expect(o.scroll.offset, tabbed, reason: 'nor once it has, the button no longer whole');
    });

    // The route the button opened, replaced by another as it moves on (Navigator.pushReplacement): the
    // route the focus is in is the one whose closing is the return, not the one it first left the button
    // for, which is no longer open (verification of w2fix-r5, F5).
    testWidgets('the focus put back on the button by code while a dialog that replaced the one it opened is open, as '
        'lines go in above it, scrolls nothing', (tester) async {
      final o = _Opener();
      final tabbed = await o.pump(
        tester,
        day,
        dialogWith({'Demo: another': (dialog) => _replaceWith(dialog, {}, dialog: true)}),
      );
      await pressEnter(tester);
      await pressWithKeys(tester, 'Demo: another');
      expect(find.text('Demo: the next question'), findsOneWidget);
      o.row15.requestFocus();
      o.say();
      await tester.pumpAndSettle();
      expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
      expect(find.text('Demo: the next question'), findsOneWidget, reason: 'the second dialog is still open');
      expect(o.scroll.offset, tabbed, reason: 'the focus came back by code, under the second dialog');
    });

    for (final opens in ['dialog', 'page']) {
      testWidgets('a $opens that replaced the one the focused button opened, closed saying its answer above the '
          'button, brings the button back, ringed', (tester) async {
        final o = _Opener();
        void answer(BuildContext route) {
          Navigator.pop(route);
          o.say();
        }

        final next = {
          'Demo: next': (BuildContext route) =>
              _replaceWith(route, {'Demo: say it': answer}, dialog: opens == 'dialog'),
        };
        final tabbed = await o.pump(tester, day, opens == 'dialog' ? dialogWith(next) : pageWith(next));
        await pressEnter(tester);
        await pressWithKeys(tester, 'Demo: next');
        expect(find.text('Demo: the next question'), findsOneWidget);
        await pressWithKeys(tester, 'Demo: say it');
        expect(o.row15.hasPrimaryFocus, isTrue, reason: focused());
        final line = tester.getSize(find.byKey(const ValueKey('line 0'))).height;
        expect(o.scroll.offset, closeTo(tabbed + 3 * line, 0.5), reason: 'scrolled on as far as the answer pushed it');
        expectRinged(tester, 'row 15, back from the $opens that replaced the first');
      });
    }

    testWidgets('a list that corrects its own offset as a block above what it shows grows scrolls nothing of the '
        'ring’s', (tester) async {
      final node = FocusNode(debugLabel: 'demo row 10');
      final scroll = ScrollController();
      final grown = ValueNotifier(false);
      addTearDown(node.dispose);
      addTearDown(scroll.dispose);
      addTearDown(grown.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: CustomScrollView(
            controller: scroll,
            slivers: [
              ValueListenableBuilder<bool>(
                valueListenable: grown,
                builder: (context, g, _) => _Corrected(height: g ? 600 : 400),
              ),
              SliverPadding(
                padding: const EdgeInsets.all(FieldSpace.s4),
                sliver: SliverList.list(children: demoRows(at: 10, node: node)),
              ),
            ],
          ),
        ),
      );
      scroll.jumpTo(800);
      await tester.pumpAndSettle();
      node.requestFocus();
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 10', skipOffstage: false);
      final at = tester.getRect(row);
      grown.value = true;
      await tester.pumpAndSettle();
      // Flutter's correction alone: the offset on by as much as the block grew, what shows in place.
      expect(scroll.offset, 1000);
      expect(tester.getRect(row), at);
      expect(node.hasPrimaryFocus, isTrue);
      expectRinged(tester, 'row 10, the block above what shows grown');
    });

    testWidgets('a button an overlay draws over the list it is built in is never scrolled for, and is no fault', (
      tester,
    ) async {
      final portal = OverlayPortalController();
      final lines = ValueNotifier(0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ValueListenableBuilder<int>(
            valueListenable: lines,
            builder: (context, n, _) => ListView(
              controller: scroll,
              padding: const EdgeInsets.all(FieldSpace.s4),
              children: [
                for (var k = 0; k < n; k++) Text('Demo: a line said above, $k', key: ValueKey('line $k')),
                // Built in the list, drawn at the screen's foot over it, as a menu an anchor opens.
                OverlayPortal(
                  key: const ValueKey('portal'),
                  controller: portal,
                  overlayChildBuilder: (context) => Positioned(
                    left: FieldSpace.s4,
                    right: FieldSpace.s4,
                    bottom: FieldSpace.s4,
                    child: OutlinedButton(onPressed: () {}, child: const Text('Demo: drawn over the list')),
                  ),
                  child: const Text('Demo: built in the list'),
                ),
                ...demoRows(),
              ],
            ),
          ),
        ),
      );
      portal.show();
      await tester.pumpAndSettle();
      final over = find.widgetWithText(OutlinedButton, 'Demo: drawn over the list');
      // What the ring throws is kept and checked here: the test binding reports two throws or more as faults
      // of their own, ahead of the case's check.
      final faults = <Object>[];
      final report = FlutterError.onError;
      FlutterError.onError = (details) => faults.add(details.exception);
      try {
        await tabTo(tester, over);
        expect(faults, isEmpty, reason: 'Tab onto the button');
        lines.value = 3;
        await tester.pumpAndSettle();
        expect(faults, isEmpty, reason: 'the look after the lines');
      } finally {
        FlutterError.onError = report;
      }
      expect(focusWithin(over), isTrue, reason: focused());
      expect(scroll.offset, 0);
      expectRinged(tester, 'the button drawn over the list');
    });

    testWidgets('a control in a scroll view whose place never settles does not keep the app drawing frames', (
      tester,
    ) async {
      final node = FocusNode(debugLabel: 'demo restless');
      final scroll = ScrollController();
      addTearDown(node.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          // Its children laid out wherever it is scrolled, where a list drops one far out of sight.
          body: SingleChildScrollView(
            controller: scroll,
            child: Column(
              children: [
                const SizedBox(height: 3000),
                _Jumpy(
                  child: OutlinedButton(focusNode: node, onPressed: () {}, child: const Text('Demo: restless')),
                ),
                const SizedBox(height: 3000),
              ],
            ),
          ),
        ),
      );
      scroll.jumpTo(2600);
      await tester.pumpAndSettle();
      node.requestFocus();
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expectRinged(tester, 'the button, before it starts moving');
      tester.renderObject<_RenderJumpy>(find.byType(_Jumpy)).restless = true;
      // Each frame asked for is drawn, the first by the button. Pushed out of sight by a frame, it is
      // brought back at the next one's start, the way it was pushed; pushed back the other way the
      // frame after, it is not chased; and then the ring stops asking for frames.
      final offsets = <double>[];
      for (var frame = 0; frame < 20; frame++) {
        await tester.pump(const Duration(milliseconds: 16));
        offsets.add(scroll.offset);
      }
      expect(offsets[0], 2600, reason: 'not brought back in the frame that pushed it: $offsets');
      expect(offsets[1], greaterThan(2600), reason: 'brought back down at the next frame’s start: $offsets');
      for (var i = 2; i < offsets.length; i++) {
        if (offsets[i - 1] != offsets[i - 2]) {
          expect(offsets[i], offsets[i - 1], reason: 'not brought back two frames running, frame $i: $offsets');
        }
      }
      expect(tester.binding.hasScheduledFrame, isFalse);
    });

    // The other place that never settles: pushed the same way after every bring-back, by something above
    // it that grows as far as the list scrolls on. Each bring-back is the run's way, so the run would go
    // on every frame, forever (verification of w2fix-r5, F3). A run follows a section growing in to its
    // end (300 ms, above), and no longer than a second.
    testWidgets('a control in a scroll view pushed the same way after every bring-back is chased for a second at '
        'most, and then the app stops drawing frames', (tester) async {
      final lines = ValueNotifier(0);
      final grown = ValueNotifier(0.0);
      final scroll = ScrollController();
      addTearDown(lines.dispose);
      addTearDown(grown.dispose);
      addTearDown(scroll.dispose);
      await pumpPage(
        tester,
        day,
        Scaffold(
          body: ListenableBuilder(
            listenable: Listenable.merge([lines, grown]),
            builder: (context, _) => ListView(
              controller: scroll,
              padding: const EdgeInsets.all(FieldSpace.s4),
              children: [
                for (var i = 0; i < 30; i++) ...[
                  if (i == 15) ...[
                    SizedBox(key: const ValueKey('grows'), height: grown.value),
                    for (var k = 0; k < lines.value; k++) Text('Demo: a line said above, $k', key: ValueKey('line $k')),
                  ],
                  Padding(
                    key: ValueKey('row $i'),
                    padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
                    child: OutlinedButton(onPressed: () {}, child: Text('Demo: row $i')),
                  ),
                ],
              ],
            ),
          ),
        ),
      );
      final row = find.widgetWithText(OutlinedButton, 'Demo: row 15', skipOffstage: false);
      await tabTo(tester, row);
      final tabbed = scroll.offset;
      // The box above the row grows by as much as the list is scrolled on from where Tab left it.
      scroll.addListener(() {
        if (scroll.offset - tabbed > grown.value) grown.value = scroll.offset - tabbed;
      });
      lines.value = 1;
      // Three seconds of frames, 16 ms apart: whether one was asked for before each, and the offset after.
      final asked = <bool>[];
      final offsets = <double>[];
      for (var frame = 0; frame < 180; frame++) {
        asked.add(tester.binding.hasScheduledFrame);
        await tester.pump(const Duration(milliseconds: 16));
        offsets.add(scroll.offset);
      }
      // Followed as long as a section growing in is (19 frames over 300 ms), every frame one way.
      final moves = [
        for (var i = 1; i < offsets.length; i++)
          if (offsets[i] != offsets[i - 1]) i,
      ];
      expect(moves.length, greaterThan(19), reason: '$offsets');
      for (var i = 1; i < offsets.length; i++) {
        expect(offsets[i], greaterThanOrEqualTo(offsets[i - 1]), reason: 'one way, frame $i: $offsets');
      }
      // Then nothing more: the last second asks for no frame and moves nothing.
      expect(asked.skip(120), everyElement(isFalse), reason: 'frames asked for: $asked');
      expect(offsets.skip(119).toSet(), hasLength(1), reason: '$offsets');
      expect(tester.binding.hasScheduledFrame, isFalse);
      expect(focusWithin(row), isTrue, reason: focused());
    });
  });

  testWidgets('a field is ringed as soon as it takes the focus, not when its border has finished changing', (
    tester,
  ) async {
    await pumpPage(tester, day, const Controls());
    // The control before the field, then one Tab and a few frames of the border's change.
    await tabTo(tester, find.widgetWithIcon(IconButton, Icons.close));
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
    final box = InputDecorator.containerOf(tester.element(find.byType(EditableText)))!;
    final edge = RRect.fromRectAndRadius(Offset.zero & box.size, const Radius.circular(FieldRadius.md));
    expect(box, drawsRing(outside(edge), colors.focusRing));
  });

  testWidgets('a dialog’s focused button is ringed above the page and the dialog', (tester) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Center(
          child: Builder(
            builder: (context) => OutlinedButton(
              onPressed: () => showDialog<void>(
                context: context,
                builder: (context) => AlertDialog(
                  content: const Text('Demo: keep this change?'),
                  actions: [
                    TextButton(onPressed: () => Navigator.pop(context), child: const Text('Demo: undo')),
                    FilledButton(onPressed: () => Navigator.pop(context), child: const Text('Demo: keep')),
                  ],
                ),
              ),
              child: const Text('Demo: open'),
            ),
          ),
        ),
      ),
    );
    await tabTo(tester, find.byType(OutlinedButton));
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog), findsOneWidget);
    final keep = find.widgetWithText(FilledButton, 'Demo: keep');
    await tabTo(tester, keep);
    final edge = edgeOf(tester, _in(keep, Material));
    expect(ringPainter(tester), drawsRing(outside(edge), colors.focusRing));
    // Drawn over the dialog's surface and the page's scrim, not under them.
    final rect = edge.outerRect;
    expect(hex(await colorAt(tester, Offset(rect.center.dx, rect.top - 3))), hex(colors.focusRing));
    expect(hex(await colorAt(tester, Offset(rect.left - 3, rect.center.dy))), hex(colors.focusRing));
  });

  // Drawn in a layer above every page, the ring keeps within each clip the control is painted in, so
  // it never shows over what covers the control.
  testWidgets('a control half scrolled up under the app bar is ringed only below the app bar', (tester) async {
    final scroll = ScrollController();
    addTearDown(scroll.dispose);
    await pumpPage(
      tester,
      day,
      Scaffold(
        appBar: AppBar(title: const Text('Demo: a list')),
        body: ListView(controller: scroll, padding: const EdgeInsets.all(FieldSpace.s4), children: demoRows()),
      ),
    );
    final row = find.widgetWithText(OutlinedButton, 'Demo: row 3');
    await tabTo(tester, row);
    final list = tester.getRect(find.byType(ListView));
    // Its top half under the app bar.
    scroll.jumpTo(scroll.offset + tester.getRect(row).top - list.top + 24);
    await tester.pump();
    final rect = tester.getRect(row);
    expect(rect.top, closeTo(list.top - 24, 0.01));
    // The ring's left side, below the app bar and over it.
    expect(hex(await colorAt(tester, Offset(rect.left - 3, list.top + 10))), hex(colors.focusRing));
    expect(hex(await colorAt(tester, Offset(rect.left - 3, list.top - 3))), isNot(hex(colors.focusRing)));
  });

  testWidgets('a focused control Offstage takes off the screen is not ringed', (tester) async {
    final hidden = ValueNotifier(false);
    addTearDown(hidden.dispose);
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Column(
          children: [
            OutlinedButton(onPressed: () {}, child: const Text('Demo: first')),
            ValueListenableBuilder<bool>(
              valueListenable: hidden,
              builder: (context, off, child) => Offstage(offstage: off, child: child),
              child: OutlinedButton(onPressed: () {}, child: const Text('Demo: hidden')),
            ),
          ],
        ),
      ),
    );
    await tabTo(tester, find.widgetWithText(OutlinedButton, 'Demo: hidden'));
    expect(ringPainter(tester), paints..drrect(color: colors.focusRing));
    hidden.value = true;
    await tester.pumpAndSettle();
    // Still focused and laid out, but not painted.
    expect(FocusManager.instance.primaryFocus?.context?.findAncestorWidgetOfExactType<Offstage>()?.offstage, isTrue);
    expect(ringPainter(tester), paintsNothing);
  });

  // A list keeps a row alive past what it lays out (the patient chart its timeline), and what fills in
  // there is never laid out: reading order has nowhere to measure it, and every Tab threw, the focus held
  // where it was (verification of w2fix-r5, F4).
  group('a button filled in where its list keeps a row past what it lays out', () {
    /// The list, its row 30 laid out once and then kept past what the list lays out, where it fills in
    /// its button: a box never laid out.
    Future<(FocusNode, FocusNode)> fillIn(WidgetTester tester) async {
      final filled = ValueNotifier(false), scroll = ScrollController();
      final a = FocusNode(debugLabel: 'demo A'), kept = FocusNode(debugLabel: 'demo filled in');
      for (final d in [filled.dispose, scroll.dispose, a.dispose, kept.dispose]) {
        addTearDown(d);
      }
      await pumpPage(tester, day, _FillsIn(filled: filled, scroll: scroll, a: a, kept: kept));
      scroll.jumpTo(scroll.position.maxScrollExtent);
      await tester.pumpAndSettle();
      scroll.jumpTo(0);
      await tester.pumpAndSettle();
      filled.value = true;
      await tester.pumpAndSettle();
      final box = tester.renderObject<RenderBox>(
        find.widgetWithText(OutlinedButton, 'Demo: filled in', skipOffstage: false),
      );
      expect(box.hasSize, isFalse, reason: 'filled in where the list does not lay it out');
      // The keyboard in use: the ring shows.
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      return (a, kept);
    }

    Future<void> from(WidgetTester tester, FocusNode node, LogicalKeyboardKey key, {bool shift = false}) async {
      node.requestFocus();
      await tester.pumpAndSettle();
      if (shift) await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tester.sendKeyEvent(key);
      if (shift) await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: '${shift ? 'Shift+' : ''}${key.keyLabel} to ${focused()}');
    }

    Finder button(String words) => find.widgetWithText(OutlinedButton, 'Demo: $words', skipOffstage: false);

    testWidgets('Tab goes on in reading order, passing it over', (tester) async {
      final (a, _) = await fillIn(tester);
      await from(tester, a, LogicalKeyboardKey.tab);
      expect(focusWithin(button('B')), isTrue, reason: focused());
      expectRinged(tester, 'B');
    });

    // Flutter's arrow move measures every control the page holds: it waits for the list to be built
    // whole, which lays the filled-in button out, and goes to the nearest control the key's way.
    testWidgets('each arrow key goes to the nearest button its way: Down to C below A, not on to B as Tab goes', (
      tester,
    ) async {
      final (a, _) = await fillIn(tester);
      await from(tester, a, LogicalKeyboardKey.arrowDown);
      expect(focusWithin(button('C')), isTrue, reason: focused());
      expectRinged(tester, 'Down from A');
      await from(tester, a, LogicalKeyboardKey.arrowRight);
      expect(focusWithin(button('B')), isTrue, reason: focused());
      expectRinged(tester, 'Right from A');
    });

    // The focus put on it by code where the list keeps it: Tab and Shift+Tab build the list whole first,
    // which lays it out, and go on from it in the page's order to the rows round it, brought on screen.
    testWidgets('Tab and Shift+Tab from it, the focus put on it by code, go on to the rows round it, ringed', (
      tester,
    ) async {
      final (_, kept) = await fillIn(tester);
      await from(tester, kept, LogicalKeyboardKey.tab);
      expect(focusWithin(button('row 31')), isTrue, reason: focused());
      expectRinged(tester, 'Tab from the filled-in button');
      await from(tester, kept, LogicalKeyboardKey.tab, shift: true);
      expect(focusWithin(button('row 29')), isTrue, reason: focused());
      expectRinged(tester, 'Shift+Tab from the filled-in button');
    });
  });

  // A page built under another and never shown (as a link opens a screen with its parent below it) has
  // never been laid out, and the overlay says nothing of not painting it. No screen puts the focus
  // there; given it by code, Tab and Shift+Tab measure nothing of it.
  testWidgets('Tab and Shift+Tab from a button on a page built under another and never shown, given the focus by '
      'code, throw nothing', (tester) async {
    final under = FocusNode(debugLabel: 'demo under');
    addTearDown(under.dispose);
    usePhoneSize(tester);
    await tester.pumpWidget(
      MaterialApp(
        theme: buildFieldTheme(day.theme),
        builder: (context, child) => FocusRing(child: child!),
        initialRoute: '/top',
        routes: {
          '/': (_) => Scaffold(
            body: Column(
              children: [
                OutlinedButton(focusNode: under, onPressed: () {}, child: const Text('Demo: under')),
                OutlinedButton(onPressed: () {}, child: const Text('Demo: under too')),
              ],
            ),
          ),
          '/top': (_) => Scaffold(
            appBar: AppBar(title: const Text('Demo: on top')),
            body: OutlinedButton(onPressed: () {}, child: const Text('Demo: on top')),
          ),
        },
      ),
    );
    await tester.pumpAndSettle();
    final box = tester.renderObject<RenderBox>(find.widgetWithText(OutlinedButton, 'Demo: under', skipOffstage: false));
    expect(box.hasSize, isFalse, reason: 'built under the page on top, never shown');
    for (final back in [false, true]) {
      under.requestFocus();
      await tester.pumpAndSettle();
      expect(under.hasPrimaryFocus, isTrue);
      if (back) {
        await shiftTab(tester);
      } else {
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.pumpAndSettle();
      }
      expect(tester.takeException(), isNull, reason: back ? 'Shift+Tab' : 'Tab');
    }
  });

  testWidgets('a page with nothing to focus is not ringed round its edge', (tester) async {
    await pumpPage(tester, day, const Scaffold(body: Center(child: Text('Demo: nothing to press'))));
    await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
    await tester.pumpAndSettle();
    expect(FocusManager.instance.highlightMode, FocusHighlightMode.traditional);
    // The focus is the page's own scope.
    expect(FocusManager.instance.primaryFocus, isA<FocusScopeNode>());
    expect(ringPainter(tester), paintsNothing);
  });

  // A dropdown field's focus sits above its decorator, a text field's below it: either way the
  // field's border draws the ring, open where its label crosses it, and the root draws none.
  testWidgets('a dropdown field draws its own ring round its box, and the root none', (tester) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: Padding(
          padding: const EdgeInsets.all(FieldSpace.s4),
          child: DropdownButtonFormField<String>(
            initialValue: 'a',
            decoration: const InputDecoration(labelText: 'Demo: language'),
            items: const [
              DropdownMenuItem(value: 'a', child: Text('Demo: first')),
              DropdownMenuItem(value: 'b', child: Text('Demo: second')),
            ],
            onChanged: (_) {},
          ),
        ),
      ),
    );
    await tabTo(tester, find.byType(DropdownButtonFormField<String>));
    final box = InputDecorator.containerOf(tester.element(find.text('Demo: first').first))!;
    final edge = RRect.fromRectAndRadius(Offset.zero & box.size, const Radius.circular(FieldRadius.md));
    expect(box, drawsRing(outside(edge), colors.focusRing));
    expect(ringPainter(tester), paintsNothing);
  });

  // Flutter's own traversal scrolls a control Tab reaches flush with its list's end, and one Shift+Tab
  // reaches flush with its start, where the list's edge cut the ring's side off; Shift+Tab never
  // scrolled a list on to a control below it (review B, SB-1 and SB-3).
  testWidgets('Tab down a list brings each control on screen with room for its ring, every side shown', (tester) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: ListView(padding: const EdgeInsets.all(FieldSpace.s4), children: demoRows()),
        bottomNavigationBar: const SizedBox(height: 80),
      ),
    );
    final row = find.widgetWithText(OutlinedButton, 'Demo: row 15');
    await tabTo(tester, row);
    final list = tester.getRect(find.byType(Viewport));
    final edge = edgeOf(tester, _in(row, Material));
    // It was below the fold: Tab scrolled the list to it, as far as its ring.
    expect(edge.bottom, closeTo(list.bottom - ringRoom, 0.5));
    await expectWholeRing(tester, edge, colors.focusRing);
  });

  testWidgets('Shift+Tab back up a list brings each control on screen with room for its ring, every side shown', (
    tester,
  ) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        appBar: AppBar(title: const Text('Demo: list')),
        body: ListView(padding: const EdgeInsets.all(FieldSpace.s4), children: demoRows()),
      ),
    );
    await tabTo(tester, find.widgetWithText(OutlinedButton, 'Demo: row 25'));
    final list = tester.getRect(find.byType(Viewport));
    // Back up past the first row shown, until the list scrolls back with the focus.
    RRect? top;
    for (var i = 0; i < 20 && top == null; i++) {
      await shiftTab(tester);
      final edge = focusedSurface();
      if (edge.top < list.top + 2 * ringRoom) top = edge;
    }
    expect(top, isNotNull, reason: 'Shift+Tab never scrolled the list back');
    expect(top!.top, closeTo(list.top + ringRoom, 0.5));
    await expectWholeRing(tester, top, colors.focusRing);
  });

  testWidgets('the Patients tab: Tab down the results brings each row on screen with room for its ring', (
    tester,
  ) async {
    final h = await signInShot(tester);
    await findPeople(tester, h);
    final row = find.ancestor(of: find.text('Demo Person 20'), matching: find.byType(PatientRow));
    await tabTo(tester, row);
    final edge = edgeOf(tester, _in(row, Material));
    // Above the New patient bar, which ends the list.
    expect(edge.bottom, closeTo(resultsList(tester).bottom - ringRoom, 0.5));
    await expectWholeRing(tester, edge, colors.focusRing);
  });

  testWidgets('the Patients tab: Shift+Tab round from the bars below into the results shows the list’s last stop', (
    tester,
  ) async {
    final h = await signInShot(tester);
    await findPeople(tester, h);
    // From the search box, the results at their top, back round through the bars below the list.
    await tabTo(tester, find.byKey(const ValueKey('phi.search')));
    final results = find.descendant(of: find.byType(CustomScrollView).first, matching: find.byType(Viewport));
    bool inResults() {
      final at = results.evaluate().single;
      var within = false;
      FocusManager.instance.primaryFocus!.context!.visitAncestorElements((e) => !(within = e == at));
      return within;
    }

    for (var i = 0; i < 8; i++) {
      await shiftTab(tester);
      if (inResults()) break;
    }
    // The list's own last stop, under its last row: built for the move, it lay far below the list's end.
    expect(inResults(), isTrue, reason: 'Shift+Tab never reached the results');
    expect(
      FocusManager.instance.primaryFocus!.context!.findAncestorWidgetOfExactType<OutlinedButton>()?.child,
      isA<Text>().having((t) => t.data, 'words', 'Show more'),
      reason: 'Shift+Tab from the bars below comes to the list’s last stop',
    );
    final edge = focusedSurface();
    final list = resultsList(tester);
    // On screen with its ring's room: the list scrolled on to it, where it lay below the list's end.
    expect(edge.bottom, lessThanOrEqualTo(list.bottom - ringRoom + 0.5));
    expect(edge.top, greaterThan(list.top));
    await expectWholeRing(tester, edge, colors.focusRing);
  });

  // Where no scroll can make room (the list's very start, its very end) or none was made (focus put
  // there by the app, after a touch), the ring goes inside the control's edge, not across the list's.
  testWidgets('a control at the very start or end of its list is ringed inside its edge', (tester) async {
    await pumpPage(
      tester,
      day,
      Scaffold(
        appBar: AppBar(title: const Text('Demo: list')),
        body: ListView(
          padding: const EdgeInsets.symmetric(horizontal: FieldSpace.s4),
          children: demoRows(),
        ),
      ),
    );
    final list = tester.getRect(find.byType(Viewport));
    for (final (i, at) in [(0, 'start'), (29, 'end')]) {
      final row = find.widgetWithText(OutlinedButton, 'Demo: row $i');
      await tabTo(tester, row);
      final edge = edgeOf(tester, _in(row, Material));
      expect(i == 0 ? edge.top : edge.bottom, closeTo(i == 0 ? list.top : list.bottom, 0.5), reason: at);
      expect(ringPainter(tester), drawsRing(inside(edge), colors.focusRing), reason: at);
    }
  });

  testWidgets('a control the app leaves flush with its list’s end is ringed inside its edge once a key is pressed', (
    tester,
  ) async {
    final node = FocusNode(debugLabel: 'demo row 15');
    addTearDown(node.dispose);
    await pumpPage(
      tester,
      day,
      Scaffold(
        body: ListView(
          padding: const EdgeInsets.all(FieldSpace.s4),
          children: demoRows(at: 15, node: node),
        ),
      ),
    );
    // As patient_widgets' focusInView does when a touch took the control that had the focus away: the
    // row is below the fold, built but not shown.
    node.requestFocus();
    unawaited(Scrollable.ensureVisible(node.context!, alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd));
    await tester.pumpAndSettle();
    final row = find.widgetWithText(OutlinedButton, 'Demo: row 15');
    expect(ringPainter(tester), paintsNothing);
    await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
    await tester.pumpAndSettle();
    final edge = edgeOf(tester, _in(row, Material));
    expect(edge.bottom, closeTo(tester.getRect(find.byType(Viewport)).bottom, 0.5));
    expect(ringPainter(tester), drawsRing(inside(edge), colors.focusRing));
  });

  for (final run in runs.where((r) => r.theme == FieldTheme.day && !r.narrow)) {
    testWidgets('the Patients tab’s search box keeps its ring and its label whole when pinned (${runName(run)})', (
      tester,
    ) async {
      final h = await signIn(tester, scale: run.scale);
      await findPeople(tester, h);
      // The results scrolled under the search box, which stays at the top of the list; then a key,
      // as the keyboard is in use (the drag was a touch).
      await tester.drag(find.byType(CustomScrollView).first, const Offset(0, -400));
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pumpAndSettle();
      final search = find.byKey(const ValueKey('phi.search'));
      final list = resultsList(tester);
      final header = find.descendant(of: find.byType(PinnedHeaderSliver), matching: find.byType(ColoredBox)).first;
      expect(tester.getRect(header).top, list.top);
      final box = InputDecorator.containerOf(
        tester.element(find.descendant(of: search, matching: find.byType(EditableText))),
      )!;
      final edge = MatrixUtils.transformRect(box.getTransformTo(null), Offset.zero & box.size);
      expect(
        box,
        drawsRing(
          outside(RRect.fromRectAndRadius(Offset.zero & box.size, const Radius.circular(FieldRadius.md))),
          FieldColors.day.focusRing,
        ),
      );
      // The ring's top side and the floating label are inside the list's clip; its bottom side is
      // inside the header, on the header's own colour, not on the rows scrolling under it.
      const reach = FieldRing.offset + FieldRing.width;
      expect(edge.top - reach, greaterThanOrEqualTo(list.top));
      expect(
        tester.getRect(find.descendant(of: search, matching: find.textContaining('Search by name'))).top,
        greaterThanOrEqualTo(list.top),
      );
      expect(edge.bottom + reach, lessThanOrEqualTo(tester.getRect(header).bottom));
    });
  }

  for (final run in runs) {
    testWidgets('the app draws the ring on its own screens (${runName(run)})', (tester) async {
      usePhoneSize(tester);
      if (run.narrow) tester.view.physicalSize = const Size(960, 1920);
      if (run.scale != 1) {
        tester.platformDispatcher.textScaleFactorTestValue = run.scale;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      }
      final h = AppHarness(theme: run.theme);
      await tester.pumpWidget(h.build());
      await tester.pumpAndSettle();
      expect(find.byKey(FocusRing.ringKey), findsOneWidget);
      final ringColor = FieldColors.of(run.theme).focusRing;
      final email = find.widgetWithText(TextField, 'Email');
      await tabTo(tester, email);
      final box = InputDecorator.containerOf(
        tester.element(find.descendant(of: email, matching: find.byType(EditableText))),
      )!;
      final edge = RRect.fromRectAndRadius(Offset.zero & box.size, const Radius.circular(FieldRadius.md));
      expect(box, drawsRing(outside(edge), ringColor));
      final next = find.widgetWithText(FilledButton, 'Continue');
      await tabTo(tester, next);
      expect(ringPainter(tester), drawsRing(outside(edgeOf(tester, _in(next, Material))), ringColor));
      await expectGuidelines(tester);
    });
  }
}

/// Gives a new place for its child each time anything asks where it is: a place that never settles.
class _Restless extends SingleChildRenderObjectWidget {
  const _Restless({super.child});

  @override
  RenderObject createRenderObject(BuildContext context) => _RenderRestless();
}

class _RenderRestless extends RenderProxyBox {
  var _asked = 0;

  @override
  void applyPaintTransform(RenderBox child, Matrix4 transform) =>
      transform.translateByDouble((++_asked).toDouble(), 0, 0, 1);
}

/// A block [height] tall at the top of a list. Grown while the list is scrolled past it, it asks the
/// list to scroll on by as much ([SliverGeometry.scrollOffsetCorrection]), as a lazy list does when
/// rows above what it shows turn out taller than it took them for: what shows stays where it is.
class _Corrected extends LeafRenderObjectWidget {
  const _Corrected({required this.height});

  final double height;

  @override
  RenderObject createRenderObject(BuildContext context) => _RenderCorrected(height);

  @override
  void updateRenderObject(BuildContext context, _RenderCorrected block) => block.height = height;
}

class _RenderCorrected extends RenderSliver {
  _RenderCorrected(this._height);

  double _height;
  set height(double value) {
    if (value == _height) return;
    _height = value;
    markNeedsLayout();
  }

  double? _laidOut;

  @override
  void performLayout() {
    final last = _laidOut;
    _laidOut = _height;
    if (last != null && last != _height && constraints.scrollOffset >= last) {
      geometry = SliverGeometry(scrollOffsetCorrection: _height - last);
      return;
    }
    final shown = calculatePaintOffset(constraints, from: 0, to: _height);
    geometry = SliverGeometry(scrollExtent: _height, paintExtent: shown, maxPaintExtent: _height);
  }
}

/// Once [_RenderJumpy.restless], moves its child a pixel across each time anything asks where it is,
/// as [_Restless] does, and 1500 px down its scroll view and back again with each frame laid out: a
/// place that never settles, shown whole one frame and out of sight the next, which keeping it in
/// sight would chase. Between frames, and at a frame's start before its layout, it is where the last
/// frame left it, as anything laid out is.
class _Jumpy extends SingleChildRenderObjectWidget {
  const _Jumpy({super.child});

  @override
  RenderObject createRenderObject(BuildContext context) => _RenderJumpy();
}

class _RenderJumpy extends RenderProxyBox {
  var _restless = false;
  // Its place changes from the next frame on, which it asks for.
  set restless(bool value) {
    _restless = value;
    markNeedsPaint();
  }

  var _asked = 0;
  Duration? _frame;
  var _away = false;

  @override
  void applyPaintTransform(RenderBox child, Matrix4 transform) {
    if (!_restless) return;
    final scheduler = SchedulerBinding.instance;
    final laidOut = switch (scheduler.schedulerPhase) {
      SchedulerPhase.persistentCallbacks || SchedulerPhase.postFrameCallbacks => true,
      _ => false,
    };
    if (laidOut && scheduler.currentFrameTimeStamp != _frame) {
      _frame = scheduler.currentFrameTimeStamp;
      _away = !_away;
    }
    transform.translateByDouble((++_asked).toDouble(), _away ? 1500 : 0, 0, 1);
  }
}

/// Sections down a list as the note form draws them: a header each, the open one's long body under it,
/// one open at a time. A header pressed opens its section and closes the one open, and once that is
/// drawn the header is brought into view (note_form.dart's `_reveal`): over [glide], or at once.
class _Sections extends StatefulWidget {
  const _Sections({required this.scroll, required this.glide, this.above = 1500});

  final ScrollController scroll;
  final Duration glide;

  /// How tall section 0 is open; every other section is 1500 px.
  final double above;

  @override
  State<_Sections> createState() => _SectionsState();
}

class _SectionsState extends State<_Sections> {
  final _headers = [for (var i = 0; i < 6; i++) GlobalKey()];
  var _open = 0;

  void _toggle(int section) {
    setState(() => _open = _open == section ? -1 : section);
    if (_open != section) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final at = _headers[section].currentContext;
      if (at != null && at.mounted) Scrollable.ensureVisible(at, duration: widget.glide);
    });
  }

  @override
  Widget build(BuildContext context) => ListView(
    controller: widget.scroll,
    padding: const EdgeInsets.all(FieldSpace.s4),
    children: [
      for (var i = 0; i < 6; i++) ...[
        Padding(
          key: ValueKey('section $i'),
          padding: EdgeInsets.only(top: i == 0 ? 0 : FieldSpace.s2),
          child: OutlinedButton(key: _headers[i], onPressed: () => _toggle(i), child: Text('Demo: section $i')),
        ),
        if (_open == i) SizedBox(key: ValueKey('body $i'), height: i == 0 ? widget.above : 1500),
      ],
    ],
  );
}

/// The app's three tabs (lib/app.dart's TabShell), under a page with nothing else to focus.
class _Tabs extends StatelessWidget {
  const _Tabs();

  @override
  Widget build(BuildContext context) => Scaffold(
    body: const Center(child: Text('Demo: a tab')),
    bottomNavigationBar: NavigationBar(
      selectedIndex: 1,
      onDestinationSelected: (_) {},
      destinations: const [
        NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Demo: home'),
        NavigationDestination(icon: Icon(Icons.people_outline), label: 'Demo: patients'),
        NavigationDestination(icon: Icon(Icons.add), label: 'Demo: start'),
      ],
    ),
  );
}

/// A wound's length in cm or in: a number with a second unit.
final _length = presetField('wound_care', 'wound.measurements.length') as NumberDef;

/// The app's two segmented buttons: Date of birth or Age, and a number's two units.
class _Segmented extends StatelessWidget {
  const _Segmented();

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListView(
      padding: const EdgeInsets.all(FieldSpace.s4),
      children: [
        BirthField(today: fixtureNow, onChanged: (_) {}),
        const SizedBox(height: FieldSpace.s4),
        NumberField(field: _length, value: null, onChanged: (_) {}),
      ],
    ),
  );
}
