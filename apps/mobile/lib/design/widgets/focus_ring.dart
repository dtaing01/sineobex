import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import '../theme.dart';
import '../tokens.dart';

/// The design system's focus ring round whatever the keyboard has focused, anywhere in the app (plan
/// risk 15, phase 5's VX4): [FieldRing], in the theme's focus ring colour, 3:1 or more against what
/// it lies on (test/design/contrast_test.dart).
///
/// One widget at the app's root draws it, in a layer above every page, dialog and sheet, so a new
/// control is ringed without being told, and a theme can't miss one. It shows only once a key has
/// been pressed since the last touch (Flutter's traditional highlight mode), never for a touch, as
/// a browser's :focus-visible. It goes round the control's own shape: a button's rounded corners,
/// an icon button's circle. Tab, Shift+Tab and the arrow keys scroll the control they move to on
/// screen with room for the ring round it, and a line said above the control that pushes it out of
/// sight scrolls it back the same way. Where the ring would still be cut off (by a card that
/// clips the control, a segmented button's outline, the edge of a bar, a sheet or the screen, or a
/// list's end with no more to scroll), it is drawn inside the control's edge instead, as the design
/// system's row button, in on-accent on a filled button or a chosen segment. A text field draws its
/// own ([FieldFocusedBorder]), to leave its label's gap. A place focus is sent but Tab never stops at
/// (a section's heading) draws none: it does nothing, as the portal's tabIndex=-1 heading (review
/// finding VX-3).
// PLAN-OPEN (PL-37): should the phone keep its own Tab order and keep-in-sight rule, or lean on Flutter's? It took
// six fix rounds to hold; kept for the MVP with its limits written down (phase 6 design 2.3), its tests the check.
class FocusRing extends StatefulWidget {
  const FocusRing({super.key, required this.child});

  final Widget child;

  /// The ring's own painter, for tests.
  @visibleForTesting
  static const Key ringKey = ValueKey('focus ring');

  @override
  State<FocusRing> createState() => _FocusRingState();
}

class _FocusRingState extends State<FocusRing> {
  final _moved = _Moved();

  /// Tab's order is a page's reading order, each scroll view's controls one unit in it ([_ScrollStops]),
  /// but where a page gives an order of its own ([FocusTraversalOrder]); how far it scrolls, and where
  /// it goes at a page's end, are the app's.
  late final _traversal = _Traversal(() => _group);

  /// The node of the ring's own traversal group, round every route.
  FocusNode? _group;

  /// The app's scroll behaviour, with a traversal group round each scroll view.
  _ScrollStops? _scrolling;

  /// The keys that move the focus move it through [_traversal] wherever the focus is. Inside a group
  /// with an order of its own (a radio group's, which skips the radios not chosen) they would move
  /// it through that group's policy, which scrolls as Flutter's own does; the order is still each
  /// group's own.
  late final _keys = <Type, Action<Intent>>{
    NextFocusIntent: _Next(_traversal),
    PreviousFocusIntent: _Previous(_traversal),
    DirectionalFocusIntent: _InDirection(_traversal),
  };

  @override
  void initState() {
    super.initState();
    FocusManager.instance.addListener(_moved.tell);
    FocusManager.instance.addHighlightModeListener(_modeChanged);
  }

  @override
  void dispose() {
    FocusManager.instance.removeListener(_moved.tell);
    FocusManager.instance.removeHighlightModeListener(_modeChanged);
    _moved.dispose();
    super.dispose();
  }

  void _modeChanged(FocusHighlightMode mode) {
    // A text field's border draws its ring as the field paints, and nothing repaints the field when
    // only the mode changes.
    final focused = FocusManager.instance.primaryFocus?.context;
    if (focused is Element && (focused.renderObject?.attached ?? false)) {
      _fieldOf(focused)?.decorator.renderObject?.markNeedsPaint();
    }
    _moved.tell();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.field;
    final scrolling = ScrollConfiguration.of(context);
    if (_scrolling?.inner != scrolling) _scrolling = _ScrollStops(scrolling, _traversal);
    // The keyboard opening, the phone turning: the page lays out afresh and the focused control
    // moves, with no scroll to say so. Each new screen rebuilds this before that layout, and the
    // ring is drawn afresh after it, in the same frame.
    final screen = (MediaQuery.sizeOf(context), MediaQuery.viewInsetsOf(context), MediaQuery.paddingOf(context));
    return NotificationListener<ScrollNotification>(
      // A scroll moves the focused control before the frame paints: the ring moves in that frame.
      onNotification: (_) {
        _moved.tell();
        return false;
      },
      child: Stack(
        fit: StackFit.passthrough,
        children: [
          // Above every navigator, which takes its policy from here: a field's Next key moves through
          // it too.
          Actions(
            actions: _keys,
            child: FocusTraversalGroup(
              policy: _traversal,
              onFocusNodeCreated: (node) => _group = node,
              child: ScrollConfiguration(behavior: _scrolling!, child: widget.child),
            ),
          ),
          Positioned.fill(
            child: _Ring(key: FocusRing.ringKey, moved: _moved, colors: c, screen: screen),
          ),
        ],
      ),
    );
  }
}

class _Moved extends ChangeNotifier {
  void tell() => notifyListeners();
}

class _Next extends NextFocusAction {
  _Next(this.policy);
  final FocusTraversalPolicy policy;

  @override
  bool invoke(NextFocusIntent intent) => policy.next(primaryFocus!);
}

class _Previous extends PreviousFocusAction {
  _Previous(this.policy);
  final FocusTraversalPolicy policy;

  @override
  bool invoke(PreviousFocusIntent intent) => policy.previous(primaryFocus!);
}

class _InDirection extends DirectionalFocusAction {
  _InDirection(this.policy);
  final FocusTraversalPolicy policy;

  @override
  void invoke(DirectionalFocusIntent intent) => policy.inDirection(primaryFocus!, intent.direction);
}

/// The order Tab and Shift+Tab move the focus in: Flutter's own step within a page, a sheet or a
/// dialog, through [_reveal]; at its end, where the app says.
///
/// Only a control with a place on the page ([_hasPlace]) is a stop in it: reading order measures where
/// each control lies, and one with no place has nowhere to be measured (verification of w2fix-r5, F4).
/// The rule as built, each condition with the case that holds it and the bite (this round's bites
/// file) that takes it out and fails that case:
///
/// - A place is a box laid out (focus_ring_test, "Tab and Shift+Tab from a button on a page built under
///   another and never shown, given the focus by code, throw nothing"; bite r6-place-laidout) and
///   painted now by every render object above it (tab_order_test, "the patient chart, its timeline past
///   what its list lays out" at 320 px, whose round went wrong; bite r6-place-painted).
/// - Reading order sorts only the controls with a place ([sortDescendants], which [_peek] and [_step]
///   sort through: focus_ring_test, "Tab goes on in reading order, passing it over", and the chart's
///   round at 320 px and 200% text, where every press threw; bite r6-sort-place).
/// - The control a step starts from stays in the sort, first in its group, place or none
///   (focus_ring_test, "Tab and Shift+Tab from it, the focus put on it by code, go on to the rows round
///   it, ringed"; bite r6-start-kept).
/// - From a control with no place, the step waits for its lists to be built whole, which gives it its
///   place again, and goes on from there ([_buildLists]: the same case, and tab_order_test, "the
///   patient chart: Tab and Shift+Tab from a timeline chip the wheel has scrolled past what the list
///   lays out go on from it in the page’s order"; bite r6-buildlists-placeless).
/// - The arrow keys measure every control the scope holds ([inDirection]): where one has no place, the
///   move waits for the scope's lists to be built whole and is made then (focus_ring_test, "each arrow
///   key goes to the nearest button its way: Down to C below A, not on to B as Tab goes"; bite
///   r6-arrows-widen), and Flutter's move is made only when every control it measures has a place
///   (tab_order_test, "the patient chart: each arrow key from Change flags moves the focus to a control
///   on the page, ringed" at 320 px and 200% text, where every arrow key threw; bite r6-arrows-place).
///
/// So no press throws and none holds the focus: a control left out comes in when its list is built
/// whole, and from one that still has none then (Offstage, faded out, in a grid or a list across the
/// screen), Tab goes to its group's first stop and Shift+Tab back past its group, and an arrow key as Tab
/// (down, right) or Shift+Tab (up, left).
class _Traversal extends OrderedTraversalPolicy {
  _Traversal(this._ring) : super(requestFocusCallback: _reveal, secondary: ReadingOrderTraversalPolicy());

  /// The node of the ring's own traversal group. A scope above it is outside the app's routes.
  final FocusNode? Function() _ring;

  /// Whether a move is under way (Flutter's own step on to the scope round a page runs this policy
  /// again, and that step must not wait), whether one waits for its lists to build ([_buildLists]),
  /// and the presses that came while it waited.
  final _moves = _Moves();

  @override
  bool next(FocusNode currentNode) => _move(currentNode, forward: true);

  @override
  bool previous(FocusNode currentNode) => _move(currentNode, forward: false);

  /// Reading order, among the controls with a place on the page. A box never laid out throws: the
  /// patient chart keeps its timeline alive past what its list lays out and fills its chips in there.
  /// A row kept alive measures at no number at all (Flutter gives it a zero transform), and its place
  /// in the order was chance. The control a step starts from stays in, with any group round it, as
  /// Flutter finds the next stop from there.
  @override
  Iterable<FocusNode> sortDescendants(Iterable<FocusNode> descendants, FocusNode currentNode) {
    final start = <FocusNode>[];
    final placed = <FocusNode>[];
    for (final node in descendants) {
      if (_hasPlace(node)) {
        placed.add(node);
      } else if (node == currentNode || currentNode.ancestors.contains(node)) {
        start.add(node);
      }
    }
    return [...start, ...super.sortDescendants(placed, currentNode)];
  }

  /// The arrow keys: Flutter's own move, to the nearest control the key's way. It measures where every
  /// control the scope holds lies, not through [sortDescendants], and a box never laid out throws there
  /// too: every arrow key on the chart threw (verification of w2fix-r5, question 2). Where the scope
  /// holds a control with no place ([_measurable]), the move waits for the scope's lists to be built
  /// whole for a frame, as a Tab into a list does, and is made after it, through here again; a control
  /// still with none then (a grid's, a list's across the screen, one Offstage or faded out) leaves the
  /// move to Tab's order, which passes over it: down and right as Tab, up and left as Shift+Tab.
  /// Flutter's own move keeps the rest: which control is nearest, where a scope's edge sends the key, and
  /// the way back along the keys pressed.
  @override
  bool inDirection(FocusNode currentNode, TraversalDirection direction) {
    if (!_moves.inside) {
      if (_moves.waiting) {
        _moves.pressed.add(direction);
        return true;
      }
      if (!_measurable(currentNode)) {
        final reach = _reach(currentNode);
        if (reach != null && _widen(_unbuiltIn(reach), () => inDirection(currentNode, direction))) return true;
      }
    }
    if (_measurable(currentNode)) return super.inDirection(currentNode, direction);
    final forward = direction == TraversalDirection.down || direction == TraversalDirection.right;
    if (_moves.inside) return _step(currentNode, forward: forward);
    _moves.inside = true;
    try {
      return _step(currentNode, forward: forward);
    } finally {
      _moves.inside = false;
    }
  }

  /// Whether every control Flutter's arrow move from [current] measures has a place on the page: those
  /// its scope holds, and the one in it the focus last had.
  static bool _measurable(FocusNode current) {
    final scope = current.nearestScope;
    if (scope == null) return true;
    final last = scope.focusedChild;
    return (last == null || _hasPlace(last)) && scope.traversalDescendants.every(_hasPlace);
  }

  bool _move(FocusNode current, {required bool forward}) {
    if (_moves.inside) return _step(current, forward: forward);
    // A key pressed again before the frame the last one waits for: taken after that move, in turn
    // ([_takeWaiting]).
    if (_moves.waiting) {
      _moves.pressed.add(forward);
      return true;
    }
    if (_buildLists(current, forward: forward)) return true;
    _moves.inside = true;
    try {
      return _step(current, forward: forward);
    } finally {
      _moves.inside = false;
    }
  }

  /// The presses that came while a move waited for its frame, one after another in the order they
  /// came, each from where the one before it sent the focus: the focus goes there in a microtask, so
  /// each goes in one of its own, after it. One that waits for a build of its own holds the rest until
  /// its frame.
  void _takeWaiting() {
    if (_moves.pressed.isEmpty) return;
    scheduleMicrotask(() {
      if (_moves.waiting || _moves.pressed.isEmpty) return;
      final press = _moves.pressed.removeAt(0);
      try {
        final at = FocusManager.instance.primaryFocus;
        if (at != null) {
          switch (press) {
            case final TraversalDirection direction:
              inDirection(at, direction);
            case final bool forward:
              _move(at, forward: forward);
          }
        }
      } finally {
        _takeWaiting();
      }
    });
  }

  bool _step(FocusNode current, {required bool forward}) {
    final scope = current.nearestScope;
    if (scope == null) return forward ? super.next(current) : super.previous(current);
    final child = scope.focusedChild;
    if (child == null) {
      // The scope itself has the focus. With nothing in it to focus (a page that shows only a
      // notice) it is at its end, and its edge says where Tab goes: the focus never rests on it
      // unseen (verification of w2fix-r2, F3).
      if (!_holdsStop(scope)) return _atEnd(scope, forward: forward);
      // Nothing in it has had the focus yet: its first (last) stop, Flutter's own way.
      final moved = forward ? super.next(current) : super.previous(current);
      return moved && _passOver(scope, forward: forward);
    }
    if (_intoGrid(current, forward: forward) case final stop?) {
      requestFocusCallback(stop);
      return true;
    }
    // Flutter's own step, told to stop at the scope's end, so the app can say where that goes.
    final edge = scope.traversalEdgeBehavior;
    scope.traversalEdgeBehavior = TraversalEdgeBehavior.stop;
    final bool moved;
    try {
      moved = forward ? super.next(current) : super.previous(current);
    } finally {
      scope.traversalEdgeBehavior = edge;
    }
    if (moved) return _passOver(scope, forward: forward);
    return _atEnd(scope, child: child, forward: forward);
  }

  /// At [scope]'s end, from [child] (or from the scope itself, with nothing in it to focus): round
  /// inside it, on to the scope round it, or nowhere, as the app says. Nowhere is false: the key is
  /// left to the system, as Flutter leaves it.
  bool _atEnd(FocusScopeNode scope, {FocusNode? child, required bool forward}) {
    switch (_keepsFocus(scope) ? TraversalEdgeBehavior.closedLoop : scope.traversalEdgeBehavior) {
      case TraversalEdgeBehavior.closedLoop:
        return _wrap(scope, forward: forward);
      case TraversalEdgeBehavior.parentScope:
        final parent = scope.enclosingScope;
        if (parent == null || parent == FocusManager.instance.rootScope) return _wrap(scope, forward: forward);
        // As Flutter does: on to the scope round it, whose own next stop (through this policy, which
        // every route inside the ring takes) follows this scope's place in it.
        if (child == null) return forward ? parent.nextFocus() : parent.previousFocus();
        child.unfocus();
        if (forward) {
          parent.nextFocus();
        } else {
          parent.previousFocus();
        }
        return child.enclosingScope?.focusedChild != child;
      case TraversalEdgeBehavior.stop:
        return false;
      case TraversalEdgeBehavior.leaveFlutterView:
        child?.unfocus();
        return false;
    }
  }

  /// After a step in [scope]: where it went to a scope inside with nothing in it to focus (a page that
  /// shows only a notice), on past that scope to the next stop in order, as if it weren't there.
  bool _passOver(FocusScopeNode scope, {required bool forward}) {
    // Where the focus is going: a scope's focused child is set as the focus is asked for.
    FocusNode at = scope;
    while (at is FocusScopeNode && at.focusedChild != null) {
      at = at.focusedChild!;
    }
    final outer = at.enclosingScope;
    if (at == scope || at is! FocusScopeNode || _holdsStop(at) || outer == null) return true;
    return _step(outer, forward: forward);
  }

  /// Where a step from [current] into a grid goes instead of Flutter's: the first (last) stop the grid
  /// shows, in the grid's own order. A grid is left as it stands ([_unbuilt]), and it builds stops past
  /// what it shows: the date picker's years, opened at the chosen year, have rows built above them,
  /// and Flutter's step goes to the first of those, rows away from what the person was looking at
  /// (verification of w2fix-r2, F1). Null where the step stays in a grid or goes to none, and where the
  /// grid shows no stop.
  FocusNode? _intoGrid(FocusNode current, {required bool forward}) {
    final grid = _listOf(_peek(current, forward: forward));
    if (grid is! RenderSliverGrid || grid == _listOf(current)) return null;
    final RenderObject? viewport = RenderAbstractViewport.maybeOf(grid);
    final scope = current.nearestScope;
    if (viewport is! RenderBox || !viewport.hasSize || scope == null) return null;
    final shown = MatrixUtils.transformRect(viewport.getTransformTo(null), Offset.zero & viewport.size);
    // A grid's children run in its reading order, whichever way its rows run.
    int indexIn(FocusNode node) {
      var at = node.context?.findRenderObject();
      while (at != null && at.parent != grid) {
        at = at.parent;
      }
      return at is RenderBox ? grid.indexOf(at) : -1;
    }

    FocusNode? stop;
    var stopAt = 0;
    for (final node in scope.traversalDescendants) {
      if (_listOf(node) != grid || !node.rect.overlaps(shown)) continue;
      final at = indexIn(node);
      if (stop == null || (forward ? at < stopAt : at > stopAt)) (stop, stopAt) = (node, at);
    }
    return stop;
  }

  /// Whether [scope] holds anything Tab can stop at, not only scopes.
  static bool _holdsStop(FocusScopeNode scope) => scope.traversalDescendants.any((node) => node is! FocusScopeNode);

  /// Whether Tab comes round inside [scope] at its end rather than going on to the scope round it. A
  /// route of the root navigator does: the scope round it is above the ring, where Flutter's own
  /// policy would pick the stop among every route's controls and scroll its own way, often leaving it
  /// off screen with no ring (review V-R1). So does a sheet, a dialog or any popup, wherever its
  /// navigator is: it holds the focus as long as it is open, as the Born sheet on the tab shell's
  /// navigator did not (it went on to the bottom bar). Only a page on the shell's navigator goes on,
  /// to the bar: the shell's scope round it is inside the ring.
  bool _keepsFocus(FocusScopeNode scope) {
    final parent = scope.enclosingScope;
    final ring = _ring();
    if (parent == null || ring == null) return false;
    if (ring.ancestors.contains(parent)) return true;
    final context = scope.context;
    if (context == null) return false;
    final route = ModalRoute.of(context);
    // A route's own scope sits on its navigator's node; a scope a widget makes inside a page keeps
    // its own edge.
    return route is! PageRoute && route?.navigator?.focusNode == scope.parent;
  }

  /// Round to [scope]'s first stop (its last, back), in its own order, and into a page it holds (the
  /// tab shell's): that page's first (last) stop, not the one it last had. A page in it with nothing
  /// to focus is passed over; with nothing in [scope] at all, the focus stays where it is.
  bool _wrap(FocusScopeNode scope, {required bool forward}) {
    if (!_holdsStop(scope)) return false;
    FocusNode? stop = scope;
    while (stop is FocusScopeNode) {
      final inner = forward
          ? findFirstFocus(stop, ignoreCurrentFocus: true)
          : findLastFocus(stop, ignoreCurrentFocus: true);
      if (inner == null || inner == stop) break;
      stop = inner;
    }
    if (stop == null || stop == scope) return false;
    final had = stop.hasPrimaryFocus;
    requestFocusCallback(stop);
    if (stop is FocusScopeNode) return _passOver(scope, forward: forward);
    return !had;
  }

  /// A list builds its children as they come near the screen and lets them go as they leave it, so
  /// the stops of a long one (a form at 200% text, the Patients tab's results) are only partly there.
  /// Before a move into or out of a list, or one whose end can't be seen, every list in the scope Tab
  /// goes round that has children it hasn't built is given room to build them all, for one frame, and
  /// the move waits for that frame: Tab then meets each of a list's stops in its turn wherever the
  /// list stands, and the wrap reaches a page's own first (last) stop. Into or out of a list: the stop
  /// it leaves, or the one Flutter's own step goes to as the lists stand, is in a list the other is
  /// not in. Can't be seen: that step finds no stop (the scope's end, the wrap) or a page with nothing
  /// to focus, which it goes on past. Any other move goes at once, in its key's own event: one from a
  /// stop of a list to the next of the same list (what a list has built is always one run of its
  /// children), and one between two stops in no list (the bottom bar's), unless a list with none of
  /// its stops built could hold some between them. From a control with no place on the page (a row its
  /// list keeps alive past what it lays out, the focus on it as the person scrolled away) it always
  /// waits where there is a list to build: built whole, the list gives that control its place again, and
  /// the step goes on from it in the page's order, as from any other. Returns whether the move waits.
  bool _buildLists(FocusNode current, {required bool forward}) {
    final next = _peek(current, forward: forward);
    final seen = next != null && next is! FocusScopeNode;
    final list = _listOf(current), into = _listOf(next);
    final placed = current is FocusScopeNode || _hasPlace(current);
    if (placed && seen && list != null && list == into) return false;
    final reach = _reach(current);
    if (reach == null) return false;
    final unbuilt = _unbuiltIn(reach);
    if (placed && seen && list == null && into == null) {
      // A list with a stop built is one unit in the order (its scroll view's group, [_ScrollStops]):
      // a step between two stops in no list that lay across it would have met that stop.
      final holding = {for (final node in reach.traversalDescendants) _listOf(node)};
      if (unbuilt.every(holding.contains)) return false;
    }
    return _widen(unbuilt, () => _step(current, forward: forward));
  }

  /// The lists in [reach] with children they haven't built ([_unbuilt]).
  static List<RenderSliverMultiBoxAdaptor> _unbuiltIn(FocusScopeNode reach) {
    final unbuilt = <RenderSliverMultiBoxAdaptor>[];
    final root = reach.context?.findRenderObject();
    void visit(RenderObject child) {
      if (child is RenderSliverMultiBoxAdaptor && _unbuilt(child)) unbuilt.add(child);
      child.visitChildren(visit);
    }

    if (root != null) visit(root);
    return unbuilt;
  }

  /// Gives each of [unbuilt] room to build every child, for one frame, and makes the move [then] after
  /// that frame, unless something else moved the focus meanwhile. Returns whether the move waits: false
  /// where there was nothing to widen.
  bool _widen(List<RenderSliverMultiBoxAdaptor> unbuilt, void Function() then) {
    final widened = <(RenderViewportBase, ScrollCacheExtent)>[];
    for (final child in unbuilt) {
      final viewport = RenderAbstractViewport.maybeOf(child);
      if (viewport is RenderViewportBase && !widened.any((w) => w.$1 == viewport)) {
        widened.add((viewport, viewport.scrollCacheExtent));
        viewport.scrollCacheExtent = _whole;
      }
    }
    if (widened.isEmpty) return false;
    final from = FocusManager.instance.primaryFocus;
    _moves.waiting = true;
    SchedulerBinding.instance.addPostFrameCallback((_) {
      _moves.waiting = false;
      // Unless something else moved the focus meanwhile (a touch, the app).
      if (FocusManager.instance.primaryFocus == from) {
        _moves.inside = true;
        try {
          then();
        } finally {
          _moves.inside = false;
        }
      }
      for (final (viewport, was) in widened) {
        if (viewport.attached && viewport.scrollCacheExtent == _whole) viewport.scrollCacheExtent = was;
      }
      _takeWaiting();
    }, debugLabel: 'FocusRing.buildLists');
    SchedulerBinding.instance.ensureVisualUpdate();
    return true;
  }

  /// Room to build every child of a list: far more than any of the app's lists is long.
  static const _whole = ScrollCacheExtent.pixels(1e6);

  /// Whether [list] holds fewer than all its children now. Only a list down the page, of a known
  /// length that [_whole] holds, is built whole: a list that never ends, a date picker's months side
  /// by side, or a grid (the date picker's years, opened at the chosen year, where Tab goes in among
  /// the years it shows, [_intoGrid], not a century before them) are left as they stand.
  static bool _unbuilt(RenderSliverMultiBoxAdaptor list) {
    if (list is RenderSliverGrid) return false;
    final length = list.geometry?.scrollExtent;
    if (length == null || !length.isFinite || length > _whole.value) return false;
    if (list.constraints.axis != Axis.vertical) return false;
    final first = list.firstChild, last = list.lastChild;
    if (first == null || last == null) return length > 0;
    return list.indexOf(first) > 0 || list.childScrollOffset(last)! + last.size.height < length - _slack;
  }

  /// The list [node] is a stop in, if any.
  static RenderSliverMultiBoxAdaptor? _listOf(FocusNode? node) {
    final context = node?.context;
    if (context is! Element || !context.mounted) return null;
    for (RenderObject? at = context.findRenderObject(); at != null; at = at.parent) {
      if (at is RenderSliverMultiBoxAdaptor) return at;
    }
    return null;
  }

  /// Where Flutter's own step from [current] goes within its scope, without going there: null at
  /// the scope's end, and a page with nothing to focus where it goes to one (or from one).
  FocusNode? _peek(FocusNode current, {required bool forward}) {
    final scope = current.nearestScope;
    if (scope == null) return null;
    FocusNode? found;
    final peek = ReadingOrderTraversalPolicy(
      requestFocusCallback: (node, {alignmentPolicy, alignment, duration, curve}) => found = node,
    );
    final edge = scope.traversalEdgeBehavior;
    scope.traversalEdgeBehavior = TraversalEdgeBehavior.stop;
    try {
      forward ? peek.next(current) : peek.previous(current);
    } finally {
      scope.traversalEdgeBehavior = edge;
    }
    return found;
  }

  /// The scope Tab goes round from [node]: the nearest that comes round inside itself.
  FocusScopeNode? _reach(FocusNode node) {
    var scope = node.nearestScope;
    while (scope != null && !_keepsFocus(scope) && scope.traversalEdgeBehavior == TraversalEdgeBehavior.parentScope) {
      final parent = scope.enclosingScope;
      if (parent == null || parent == FocusManager.instance.rootScope) break;
      scope = parent;
    }
    return scope;
  }
}

class _Moves {
  bool inside = false;
  bool waiting = false;

  /// The presses that came while a move waited, in order: true for Tab, false for Shift+Tab, a
  /// direction for an arrow key.
  final pressed = <Object>[];
}

/// The app's scroll behaviour, [inner], with each scroll view's controls one unit in Tab's order: a
/// group round each scroll view, placed by the scroll view's own box, that sorts its controls among
/// themselves. Reading order sorts by where each control is laid out, and a scroll view lays out
/// controls past its visible edge (above the app bar, level with the button below the list), where
/// they sorted among the controls outside it: where the list stood decided the order, and a round of
/// Tab closed early or met a control twice (review V-R2). The group takes the ring's policy, or a
/// field's Next key inside it would go back to Flutter's own scroll. A text field's own scroll view,
/// a dropdown's menu and a menu turn their overscroll indicator off, so they get no group: a field is
/// one stop, and a menu's items keep their own order.
class _ScrollStops extends ScrollBehavior {
  const _ScrollStops(this.inner, this.policy);

  final ScrollBehavior inner;
  final FocusTraversalPolicy policy;

  @override
  Widget buildOverscrollIndicator(BuildContext context, Widget child, ScrollableDetails details) =>
      FocusTraversalGroup(policy: policy, child: inner.buildOverscrollIndicator(context, child, details));

  @override
  Widget buildScrollbar(BuildContext context, Widget child, ScrollableDetails details) =>
      inner.buildScrollbar(context, child, details);

  @override
  TargetPlatform getPlatform(BuildContext context) => inner.getPlatform(context);

  @override
  Set<PointerDeviceKind> get dragDevices => inner.dragDevices;

  @override
  MultitouchDragStrategy getMultitouchDragStrategy(BuildContext context) => inner.getMultitouchDragStrategy(context);

  @override
  Set<LogicalKeyboardKey> get pointerAxisModifiers => inner.pointerAxisModifiers;

  @override
  GestureVelocityTrackerBuilder velocityTrackerBuilder(BuildContext context) => inner.velocityTrackerBuilder(context);

  @override
  ScrollPhysics getScrollPhysics(BuildContext context) => inner.getScrollPhysics(context);

  @override
  ScrollViewKeyboardDismissBehavior getKeyboardDismissBehavior(BuildContext context) =>
      inner.getKeyboardDismissBehavior(context);

  @override
  bool shouldNotify(_ScrollStops oldDelegate) =>
      policy != oldDelegate.policy || (inner != oldDelegate.inner && inner.shouldNotify(oldDelegate.inner));
}

/// Focuses [node] for Tab, Shift+Tab or an arrow key, then scrolls only as far as brings the control
/// on screen with its ring's room round it, whichever way it lies off its list. Flutter's own scroll
/// leaves it flush with the list's end, where the list cuts the ring off, and Shift+Tab's never
/// scrolls on to a control below the list's end, which is then focused out of sight (review B, SB-1
/// and SB-3). A control taller than its scroll view shows, less what a pinned header covers, shows its
/// top part whichever way the key went: Flutter's own scroll lines it up by its bottom when it lies
/// above, which leaves its top and first line under the header (a Patients row at 200% text, under
/// the search box; verification of w2fix-r2, question 1) or above a dialog's title (verification of
/// w2fix-r3, question 2).
void _reveal(
  FocusNode node, {
  ScrollPositionAlignmentPolicy? alignmentPolicy,
  double? alignment,
  Duration? duration,
  Curve? curve,
}) {
  final focused = node.context;
  // A scope (a page with nothing in it to focus) has no ring to make room for.
  if (node is FocusScopeNode || focused is! Element || !focused.mounted) {
    FocusTraversalPolicy.defaultTraversalRequestFocusCallback(
      node,
      alignmentPolicy: alignmentPolicy,
      alignment: alignment,
      duration: duration,
      curve: curve,
    );
    return;
  }
  node.requestFocus();
  _show(focused, duration: duration ?? Duration.zero, curve: curve ?? Curves.ease);
}

/// Scrolls [focused]'s control on screen with its ring's room round it, as far as that takes and no
/// further ([_reveal]).
void _show(Element focused, {Duration duration = Duration.zero, Curve curve = Curves.ease}) {
  if (_boxOf(focused) case final box? when _placed(box)) {
    box.showOnScreen(rect: _roomOf(box, _listAround(focused)?.$1), duration: duration, curve: curve);
  }
}

/// Whether [node]'s control has a place on the page now ([_placed]). Every reader of a control's place
/// asks this first: Tab's order ([_Traversal.sortDescendants], and through it [_Traversal._peek] and
/// [_Traversal._step]), the arrow keys ([_Traversal.inDirection]), the look that keeps the focused
/// control in sight ([_placeOf]) and a scroll to show one ([_show]); the ring asks the same of every
/// render object as far as its own layer ([_RenderRing._ring]). A step into a grid
/// ([_Traversal._intoGrid]) measures only the cells of a grid a stop with a place led it to: a cell the
/// grid keeps past what it lays out measures at no number, which overlaps nothing shown, and a grid lays
/// out each cell at a fixed size, by itself, so a cell's controls are laid out even there.
bool _hasPlace(FocusNode node) {
  final context = node.context;
  return context is Element && context.mounted && _placed(context.findRenderObject());
}

/// Whether [box] has a place on the page now: laid out, and painted by every render object above it.
///
/// Laid out: a box built and never laid out has no size, and measuring it throws. A list keeps a row
/// alive past what it lays out (a focused control's, the patient chart's timeline), and a row filled in
/// there holds boxes never laid out (verification of w2fix-r5, F4).
///
/// Painted ([RenderObject.paintsChild]) by every render object above it, as far as the screen's own:
/// the row a list keeps alive past what it lays out, which measures at no number at all (Flutter gives
/// it a zero transform) and holds an offset that no longer says where it would lie (the phone turned:
/// F1); a page Offstage while a hero flight measures it; a control faded to nothing; a FittedBox's empty
/// child; a list inside a row kept alive. As far as the screen's own, not the list's or the ring's: an
/// Offstage or a fade round a whole page counts as much as a list's, and the walk is short (some 60
/// render objects above a control on the patient chart). Two things are out of the focus's way by other
/// means, which this does not see: an IndexedStack's hidden child (laid out and, to Flutter, painted;
/// its ExcludeFocus keeps it out of Tab's order; the app has none) and a route below the top one (laid
/// out no more, its old size kept and called painted; its scope is out of Tab's order until it is the
/// top one again). A page built under another and never shown has never been laid out, which the first
/// test sees.
bool _placed(RenderObject? box) {
  if (box == null || !box.attached || !_laidOut(box)) return false;
  RenderObject child = box;
  for (var p = box.parent; p != null; child = p, p = p.parent) {
    // Each laid out too: a FittedBox reads its own size and its child's.
    if (!_laidOut(p) || !p.paintsChild(child)) return false;
  }
  return true;
}

bool _laidOut(RenderObject object) => switch (object) {
  RenderBox() => object.hasSize,
  RenderSliver() => object.geometry != null,
  _ => true,
};

/// The box the ring goes round [focused]: a text field's bordered box, or the control's own; null
/// for one not laid out.
RenderBox? _boxOf(Element focused) {
  var box = focused.renderObject;
  // A text field's ring goes round its bordered box.
  if (_fieldOf(focused)?.box case final field?) box = field;
  return box is RenderBox && box.attached && box.hasSize ? box : null;
}

/// What of [box] is shown in [list], the scroll view round it: the box with its ring's room, or the
/// top part of one taller than what the list shows.
Rect _roomOf(RenderBox box, RenderAbstractViewport? list) {
  var room = (Offset.zero & box.size).inflate(FieldRing.offset + FieldRing.width);
  if (list != null) {
    // Flutter's place for it by its top less its place by its bottom is what the list shows, less a
    // pinned header, less its height: below none, it is taller than that, and only its top part, as
    // tall as what shows, is shown.
    final spare = list.getOffsetToReveal(box, 0, rect: room).offset - list.getOffsetToReveal(box, 1, rect: room).offset;
    if (spare.isFinite && spare < 0) room = Rect.fromLTWH(room.left, room.top, room.width, room.height + spare);
  }
  return room;
}

/// The nearest scroll view down the screen round [focused], with its place: a list, or a dialog's own
/// (AlertDialog(scrollable: true) scrolls its content in a SingleChildScrollView, which is not a list
/// of slivers). Never one across the screen, a row of cards a control sits in, whose room is across.
(RenderAbstractViewport, ScrollPosition)? _listAround(Element focused) {
  (RenderAbstractViewport, ScrollPosition)? found;
  // A scroll view that is not a list says its axis and its place only through the Scrollable round it.
  RenderAbstractViewport? other;
  focused.visitAncestorElements((e) {
    final object = e is RenderObjectElement ? e.renderObject : null;
    if (object is RenderViewportBase) {
      final offset = object.offset;
      if (object.axis == Axis.vertical && offset is ScrollPosition) found = (object, offset);
    } else if (object is RenderAbstractViewport) {
      other = object;
    } else if (e.widget is Scrollable && other != null) {
      final scrollable = (e as StatefulElement).state as ScrollableState;
      if (axisDirectionToAxis(scrollable.axisDirection) == Axis.vertical) found = (other!, scrollable.position);
      other = null;
    }
    return found == null;
  });
  // A control an overlay draws (an OverlayPortal's child, as a menu an anchor opens) is built in a
  // scroll view but drawn outside it, where the scroll view can't show it.
  if (found case (final list, _) when !_drawnIn(focused.renderObject, list)) return null;
  return found;
}

/// Whether [box] is drawn inside [list].
bool _drawnIn(RenderObject? box, RenderAbstractViewport list) {
  for (var at = box?.parent; at != null; at = at.parent) {
    if (at == list) return true;
  }
  return false;
}

/// Where the focused control lay after a frame: in which scroll view, scrolled how far, where in that
/// scroll view's content, the scroll view how wide, the control how big, and whether it showed whole,
/// with its ring's room ([_roomOf]): whether [_show] would leave the scroll view where it is, and if
/// not, which way it would scroll it (1 on into the content, -1 back).
typedef _Place = ({
  FocusNode node,
  Element focused,
  RenderAbstractViewport list,
  ScrollPosition position,
  double pixels,
  double lead,
  double width,
  Size size,
  bool whole,
  double way,
});

/// How far into [list]'s content [box]'s leading edge lies: what a line said above it moves, and what
/// moves or resizes the scroll view itself doesn't (a sheet growing to hold that line, the keyboard
/// opening, a page's transition). Flutter's offset for it by its leading edge, which leaves out the
/// scroll view's own size, taken for its own edge: its room cut to what shows would take that size in.
///
/// Flutter gives a control a pinned header holds no such offset (infinity: wherever the list is
/// scrolled, the header shows it at that edge), though what goes in above the header pushes it down
/// while the header isn't pinned. For such a control, where its header starts in the content
/// ([SliverConstraints.precedingScrollExtent]) and its place in the header, found as Flutter finds
/// a place in a sliver (verification of w2fix-r5, F2): not less the pinned headers above it, as
/// Flutter's offset is, but [_keep] only compares a control's lead with its own. In a list that runs up
/// the screen, such a control keeps Flutter's infinity, and is left alone.
double _leadOf(RenderBox box, RenderAbstractViewport list) {
  final lead = list.getOffsetToReveal(box, 0, rect: Offset.zero & box.size).offset;
  if (lead.isFinite || list is! RenderViewportBase || list.axisDirection != AxisDirection.down) return lead;
  // Up to the sliver the list holds: the outermost box on the way, and how far into that sliver it lies.
  RenderObject child = box;
  var pivot = box;
  var within = 0.0;
  while (child.parent != list) {
    final parent = child.parent;
    if (parent == null) return lead;
    if (child is RenderBox) pivot = child;
    if (parent is! RenderSliver) {
      within = 0;
    } else if (parent.childScrollOffset(child) case final offset?) {
      within += offset;
    } else {
      return lead;
    }
    child = parent;
  }
  if (child is! RenderSliver || child.constraints.growthDirection != GrowthDirection.forward) return lead;
  final inPivot = MatrixUtils.transformRect(box.getTransformTo(pivot), Offset.zero & box.size);
  return child.constraints.precedingScrollExtent + within + inPivot.top;
}

/// Where [node]'s control lies in the scroll view down the screen round it, or null for none to keep
/// in sight: a page, a place Tab never stops at, a control in no scroll view.
_Place? _placeOf(FocusNode? node) {
  final focused = node?.context;
  if (node == null || node.skipTraversal || node is FocusScopeNode || focused is! Element || !focused.mounted) {
    return null;
  }
  final box = _boxOf(focused);
  // A control with no place on the page has nowhere to be kept: the phone turned, a row kept alive past
  // what its list lays out measures nowhere, and Flutter's offset for it there is no number, or throws
  // (verification of w2fix-r5, F1).
  if (box == null || !_placed(box)) return null;
  final around = _listAround(focused);
  if (around == null) return null;
  final (list, position) = around;
  if (list case final RenderBox view when view.hasSize && position.hasPixels && position.hasContentDimensions) {
    final room = _roomOf(box, list);
    final to = RevealedOffset.clampOffset(
      leadingEdgeOffset: list.getOffsetToReveal(box, 0, rect: room),
      trailingEdgeOffset: list.getOffsetToReveal(box, 1, rect: room),
      currentOffset: position.pixels,
    );
    // How far [_show] would scroll the list to show it so, as far as the list goes: at an end of what the
    // list holds, nothing more to scroll, it is as whole as it can be shown.
    final shift = to == null
        ? 0.0
        : clampDouble(to.offset, position.minScrollExtent, position.maxScrollExtent) - position.pixels;
    return (
      node: node,
      focused: focused,
      list: list,
      position: position,
      pixels: position.pixels,
      lead: _leadOf(box, list),
      width: view.size.width,
      size: box.size,
      whole: _at(shift, 0),
      way: _at(shift, 0) ? 0 : shift.sign,
    );
  }
  return null;
}

/// The screen's size, and what covers its edges (the keyboard, the system's bars).
typedef _Screen = (Size, EdgeInsets, EdgeInsets);

class _Ring extends LeafRenderObjectWidget {
  const _Ring({super.key, required this.moved, required this.colors, required this.screen});

  final Listenable moved;
  final FieldColors colors;
  final _Screen screen;

  @override
  _RenderRing createRenderObject(BuildContext context) => _RenderRing(moved, colors, screen);

  @override
  void updateRenderObject(BuildContext context, _RenderRing ring) => ring
    ..moved = moved
    ..colors = colors
    ..screen = screen;
}

/// What the ring paints: [outer] less [inner], in [color], within every clip the control is painted
/// in, so it never shows over what covers the control (a pinned header, an app bar).
@immutable
class _Drawn {
  const _Drawn(this.outer, this.inner, this.color, this.clips);

  final RRect outer;
  final RRect inner;
  final Color color;
  final List<RRect> clips;

  @override
  bool operator ==(Object other) =>
      other is _Drawn &&
      other.outer == outer &&
      other.inner == inner &&
      other.color == color &&
      listEquals(other.clips, clips);

  @override
  int get hashCode => Object.hash(outer, inner, color, Object.hashAll(clips));
}

class _RenderRing extends RenderBox {
  _RenderRing(this._moved, this._colors, this._screen);

  Listenable _moved;
  set moved(Listenable value) {
    if (value == _moved) return;
    if (attached) {
      _moved.removeListener(_tell);
      value.addListener(_tell);
    }
    _moved = value;
  }

  FieldColors _colors;
  set colors(FieldColors value) {
    if (value == _colors) return;
    _colors = value;
    markNeedsPaint();
  }

  _Screen _screen;
  set screen(_Screen value) {
    if (value == _screen) return;
    _screen = value;
    _tell();
  }

  /// What the last paint drew, and whether a look after the next frame is due.
  _Drawn? _painted;
  bool _watching = false;
  int _misses = 0;

  /// Where the focused control lay at the last look ([_keep]), or where the last bring-back left it.
  _Place? _place;

  /// Which way the bring-backs of a run go ([_Place.way]): 0 for no run.
  double _way = 0;

  /// The time stamp of the frame whose look asked for the run's first bring-back.
  Duration _runFrom = Duration.zero;

  /// How long a run goes on at most: more than three times the longest the app's sections take to grow in
  /// (300 ms).
  static const _runFor = Duration(seconds: 1);

  /// Where each control the focus left for another route lay at the last look, with the route it is in
  /// and the route the focus went to ([_lastLook]).
  final _parked = <({_Place place, Route<Object?> own, Route<Object?> away})>[];

  @override
  void attach(PipelineOwner owner) {
    super.attach(owner);
    _moved.addListener(_tell);
  }

  @override
  void detach() {
    _moved.removeListener(_tell);
    super.detach();
  }

  void _tell() {
    _misses = 0;
    markNeedsPaint();
  }

  @override
  bool get isRepaintBoundary => true;

  @override
  bool get sizedByParent => true;

  @override
  Size computeDryLayout(BoxConstraints constraints) => constraints.biggest;

  @override
  bool hitTestSelf(Offset position) => false;

  @override
  void paint(PaintingContext context, Offset offset) {
    final ring = _ring();
    _painted = ring;
    _watch();
    if (ring == null) return;
    final canvas = context.canvas;
    canvas.save();
    for (final clip in ring.clips) {
      canvas.clipRRect(clip.shift(offset));
    }
    canvas.drawDRRect(ring.outer.shift(offset), ring.inner.shift(offset), Paint()..color = ring.color);
    canvas.restore();
  }

  /// Some things move the focused control without a word: a page's transition, a section opening
  /// above it, a list growing. After each frame drawn while the keyboard is in use, look again: first
  /// bring the control back in sight where what lies above it has pushed it out ([_keep]). When
  /// another frame is already on its way (something is moving), draw the ring afresh in it, which
  /// costs no frame. When none is and the ring has moved, ask for one: a frame late, where a
  /// scroll's is not. Twice in a row with nothing in between is a ring that can't settle: stop,
  /// rather than draw frames forever.
  void _watch() {
    // The keyboard put down, what moves the control is the person's own doing, or happens unseen: no
    // place is kept to bring it back to, nor one the focus left for a route above.
    if (FocusManager.instance.highlightMode != FocusHighlightMode.traditional) {
      _place = null;
      _parked.clear();
    }
    if (_watching || FocusManager.instance.highlightMode != FocusHighlightMode.traditional) return;
    _watching = true;
    SchedulerBinding.instance.addPostFrameCallback((frame) {
      _watching = false;
      if (!attached) return;
      _keep(frame);
      if (SchedulerBinding.instance.hasScheduledFrame) {
        markNeedsPaint();
      } else if (_ring() == _painted) {
        _misses = 0;
        _watch();
      } else if (_misses++ < 2) {
        markNeedsPaint();
      }
    }, debugLabel: 'FocusRing.watch');
  }

  /// A line said above the control the keyboard is on (a refusal said above the button pressed)
  /// pushes it down its list, out of sight, with nothing to scroll it back (verification of
  /// w2fix-r3, R1). The rule:
  ///
  /// A control the keyboard is on is brought back in sight, as Tab shows one ([_show]), when all of
  /// these hold between the last look that found it whole and this one: it kept the focus, or got it
  /// back when a route above closed (verification of w2fix-r4, question 1: [_lastLook]); it is in the
  /// same scroll view, and that view has not scrolled (same pixels), is not scrolling (no drag, held
  /// or moving; no fling; no animation) (verification of w2fix-r4, V4-2), is the same width;
  /// the control is the same size; its own place in the view's content moved ([_leadOf]; verification
  /// of w2fix-r4, V4-1). The bring-back happens at the start of the next frame, after this frame's other
  /// callbacks ([_bringBack]). There it is dropped if the keyboard was put down, the control lost the
  /// focus or left the tree, the ring left the tree, or the scroll view scrolled or began to scroll
  /// (verification of w2fix-r4, V4-3). After a bring-back, the place kept is where it left the
  /// control: whole. A later look that finds it pushed the same way again brings it back again. A
  /// control pushed back the other way is not chased: the run ends. A look that finds it whole, or a
  /// new focus, also ends the run (verification of w2fix-r4, V4-4). So does a second: a look a second
  /// or more after the one that asked for the run's first bring-back, by the frames' time stamps, brings
  /// nothing back (verification of w2fix-r5, F3).
  ///
  /// Its place in the content, not the view's on the screen: the line can grow a sheet to its full
  /// height in the same frame, which moves the view up the screen too. Not while the view scrolls: a
  /// drag held still (a scroll bar's thumb, two fingers on a trackpad) is someone's scroll, which a
  /// jump would end, and the place kept is then the one cut off, so nothing is brought back once it
  /// ends either. At the next frame's start: a scroll the app starts in this frame's callbacks (the
  /// note form glides a section's header into view as it opens) comes first. Run after run: a section
  /// above can grow in over several frames, and each frame's push is brought back; a place that never
  /// settles is chased one way, for a second at most (something above it that grows as far as the list
  /// is scrolled on pushes it the same way after every bring-back). A second, not a count of frames: a
  /// section grows in over its animation's time, however many frames the phone draws in it (the app's
  /// longest, 300 ms, is some 19 frames at 60 Hz and 36 at 120 Hz), and the frames' time stamps run
  /// slow with the animations' when they are slowed. Back from a route above: a dialog or a page says
  /// its answer above the button that opened it as it closes, in the frame its navigator gives the
  /// focus back.
  /// Nothing else is undone: a scroll (a person's, or a view's own correction of its place), a new
  /// focus (Tab shows its own; a touch, autofocus or the app moving it scroll to nothing), a view
  /// moving or changing height whole (a page's transition, the keyboard opening), the content laid out
  /// afresh at a new width (the phone turning), a control that grew or shrank itself (a text field
  /// keeps its caret in sight itself).
  void _keep(Duration frame) {
    final focus = FocusManager.instance.primaryFocus;
    final last = _place;
    final now = _place = _placeOf(focus);
    final before = _lastLook(last, now, focus);
    // A run goes on only through a look that brings the control back again.
    final way = _way;
    _way = 0;
    if (before == null || now == null || !before.whole || now.whole) return;
    if (now.node != before.node || now.list != before.list) return;
    if (!_still(now.position, before.pixels)) return;
    if (!_at(now.width, before.width)) return;
    if (!_at(now.size.width, before.size.width) || !_at(now.size.height, before.size.height)) return;
    if (!now.lead.isFinite || _at(now.lead, before.lead)) return;
    // Pushed back the other way after a bring-back: not chased.
    if (way != 0 && now.way != way) return;
    // Nor the same way for longer than anything grows in.
    if (way == 0) {
      _runFrom = frame;
    } else if (frame - _runFrom >= _runFor) {
      return;
    }
    SchedulerBinding.instance.scheduleFrameCallback((_) => _bringBack(now));
  }

  /// The look [_keep] compares [now] with: the last one ([last]), or, for a control the focus has come
  /// back to as the route it left it for closed, where it lay as the focus left it (verification of
  /// w2fix-r4, question 1). The focus leaving a control for another route, its own still open, parks
  /// its place; the control leaving the tree, or another control of its own route taking the focus,
  /// forgets it, as does the keyboard put down ([_watch]). The route closed is Flutter's to tell:
  /// popped or removed, a route is no longer active ([Route.isActive]), and the route below, current
  /// again, gives its scope the focus, which goes to the control that last had it there
  /// ([FocusScopeNode.setFirstFocus]). The focus put back on the control by code while that route is
  /// still open is no return from it: the last look stands. That route is the one the focus is in, out of
  /// the control's own, as it moves on: a dialog that replaces the one the control opened
  /// ([Navigator.pushReplacement]) is the one whose closing is the return, not the first, closed as it
  /// was replaced (verification of w2fix-r5, F5).
  _Place? _lastLook(_Place? last, _Place? now, FocusNode? focus) {
    final here = focus == null ? null : _routeOf(focus);
    _parked.removeWhere(
      (p) => !p.place.focused.mounted || (here == p.own && focus is! FocusScopeNode && focus != p.place.node),
    );
    for (var i = 0; i < _parked.length; i++) {
      final p = _parked[i];
      if (here != null && here != p.own && here != p.away) _parked[i] = (place: p.place, own: p.own, away: here);
    }
    if (last != null && here != null && focus != last.node && last.focused.mounted) {
      if (_routeOf(last.node) case final own? when own != here && own.isActive) {
        _parked.add((place: last, own: own, away: here));
      }
    }
    final back = now == null ? -1 : _parked.indexWhere((p) => p.place.node == now.node);
    if (back < 0) return last;
    final parked = _parked.removeAt(back);
    return parked.away.isActive ? last : parked.place;
  }

  /// [_keep]'s bring-back of [place]'s control, at the start of the frame after the look that asked
  /// for it. The frame it runs in is the one it asks for; nothing else is asked.
  void _bringBack(_Place place) {
    if (!attached || FocusManager.instance.highlightMode != FocusHighlightMode.traditional) return;
    if (!place.focused.mounted || FocusManager.instance.primaryFocus != place.node) return;
    if (!_still(place.position, place.pixels)) return;
    // The ring's own scroll is no news: the count of looks that found it moving stands, so a control that
    // never settles stops the ring asking for frames once its run has ended (pushed back the other way, or
    // a second gone: [_keep]).
    final misses = _misses;
    _show(place.focused);
    _misses = misses;
    // The place kept is where it left the control, whole: a look that finds it pushed the same way again
    // (a section above still growing in) brings it back again.
    if (_placeOf(place.node) case final kept? when kept.whole) {
      _place = kept;
      _way = place.way;
    }
  }

  /// The ring round the focused control as it is now, or null for none.
  _Drawn? _ring() {
    if (FocusManager.instance.highlightMode != FocusHighlightMode.traditional) return null;
    final node = FocusManager.instance.primaryFocus;
    // A scope is a page or a dialog, not a control.
    if (node == null || node is FocusScopeNode || node.skipTraversal) return null;
    final focused = node.context;
    if (focused is! Element) return null;
    var box = focused.renderObject;
    // Not attached: the control left the tree this frame and its focus has yet to move on.
    if (box is! RenderBox || !box.attached || !box.hasSize) return null;
    if (_fieldOf(focused) case final field?) {
      if (field.ringed) return null;
      box = field.box ?? box;
    }
    final stack = parent;
    var rect = MatrixUtils.transformRect(box.getTransformTo(this), Offset.zero & box.size);
    if (!rect.isFinite || rect.isEmpty) return null;

    // Up from the control: its own shape, the clips it is painted in, and what an outside ring has
    // room within (every clip and surface it lies on, as far as what the nearest scroll view shows,
    // or the screen's edges where there is none).
    RRect? own;
    Color? ownFill;
    var looked = false;
    var scrolled = false;
    final clips = <RRect>[];
    final room = <RRect>[];
    RenderObject child = box;
    for (var p = box.parent; p != stack; child = p, p = p.parent) {
      // Not under this ring: another view.
      if (p == null) return null;
      // Offstage, see-through or not the child shown: not painted, so not ringed.
      if (!p.paintsChild(child)) return null;
      final clip = p.describeApproximatePaintClip(child);
      if (p is RenderAbstractViewport) {
        if (clip != null) clips.add(RRect.fromRectAndRadius(_inRing(p, clip), Radius.zero));
        // What it shows, less a pinned header's overlap: its ends cut a ring off as its sides do.
        // Tab leaves room at an end ([_reveal]); a control still flush with one is at the very start
        // or end of what the list holds, or the app put the focus there.
        if (!scrolled) room.add(RRect.fromRectAndRadius(_inRing(p, clip ?? p.paintBounds), Radius.zero));
        scrolled = true;
        looked = true;
        continue;
      }
      final surface = p is RenderPhysicalShape || p is RenderPhysicalModel;
      if (!surface && clip == null) continue;
      final shape = _shapeOf(p) ?? RRect.fromRectAndRadius(clip ?? Offset.zero & (p as RenderBox).size, Radius.zero);
      final at = _moveRRect(shape, p.getTransformTo(this));
      // The first surface or clip above the control, when it is the control's size, is the
      // control's own: the ring goes round it.
      if (!looked) {
        looked = true;
        if (_same(at.outerRect, rect)) {
          own = at;
          ownFill = switch (p) {
            RenderPhysicalShape(:final color) => color,
            RenderPhysicalModel(:final color) => color,
            _ => null,
          };
          continue;
        }
      }
      if (clip != null) clips.add(at);
      if (!scrolled) room.add(at);
    }
    if (!scrolled) room.add(RRect.fromRectAndRadius(Offset.zero & size, Radius.zero));
    // A segmented button paints each segment only inside the one outline it draws round them all, a
    // few pixels within the box its taps land in: the ring goes round what shows of the segment, and
    // the outline cuts an outside ring off as a card does (review B, SB-5).
    if (_segmentedOf(focused) case (final button, final outline)) {
      final shown = _moveRRect(outline, button.getTransformTo(this));
      rect = rect.intersect(shown.outerRect);
      if (rect.isEmpty) return null;
      room.add(shown);
    }

    final edge = own ?? RRect.fromRectAndRadius(rect, Radius.zero);
    final (outer, inner) = FieldRing.outside(edge);
    if (!room.any((r) => _cuts(r.outerRect, rect, outer.outerRect))) {
      return _Drawn(outer, inner, _colors.focusRing, clips);
    }
    // Inside: a corner the control shares with what cuts it off takes that one's rounding, as a row
    // that fills its card is clipped to the card's corners.
    var tl = edge.tlRadius, tr = edge.trRadius, br = edge.brRadius, bl = edge.blRadius;
    for (final r in room) {
      if (_at(r.left, rect.left) && _at(r.top, rect.top) && r.tlRadiusX > tl.x) tl = r.tlRadius;
      if (_at(r.right, rect.right) && _at(r.top, rect.top) && r.trRadiusX > tr.x) tr = r.trRadius;
      if (_at(r.right, rect.right) && _at(r.bottom, rect.bottom) && r.brRadiusX > br.x) br = r.brRadius;
      if (_at(r.left, rect.left) && _at(r.bottom, rect.bottom) && r.blRadiusX > bl.x) bl = r.blRadius;
    }
    final (outerIn, innerIn) = FieldRing.inside(
      RRect.fromRectAndCorners(rect, topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl),
    );
    // On a filled button, accent on accent would not show.
    final color = ownFill?.toARGB32() == _colors.accent.toARGB32() ? _colors.onAccent : _colors.focusRing;
    return _Drawn(outerIn, innerIn, color, clips);
  }

  Rect _inRing(RenderObject from, Rect rect) => MatrixUtils.transformRect(from.getTransformTo(this), rect);
}

/// The text field (or dropdown field) the keyboard is in: its decorator, the box its border goes
/// round, and whether that border draws the ring itself ([FieldFocusedBorder]).
({Element decorator, RenderBox? box, bool ringed})? _fieldOf(Element focused) {
  Element? decorator;
  var editing = false;
  var dropdown = false;
  var depth = 0;
  // A text field's focus is inside its editable text, under the decorator; a dropdown field's is
  // above its decorator.
  focused.visitAncestorElements((e) {
    final widget = e.widget;
    if (widget is EditableText) editing = true;
    if (widget is DropdownButton) dropdown = true;
    if (editing && widget is InputDecorator) {
      decorator = e;
      return false;
    }
    return ++depth < 48 && !dropdown;
  });
  if (dropdown) decorator = _below<InputDecorator>(focused, 16);
  final found = decorator;
  if (found == null) return null;
  final input = found.widget as InputDecorator;
  final d = input.decoration;
  final border = d.errorText != null || d.error != null ? d.focusedErrorBorder : d.focusedBorder;
  return (decorator: found, box: _containerOf(found), ringed: input.isFocused && border is FieldFocusedBorder);
}

/// The first element under [from], at most [depth] down, whose widget is a [T].
Element? _below<T extends Widget>(Element from, int depth) {
  Element? found;
  void visit(Element e, int level) {
    if (found != null || level > depth) return;
    if (e.widget is T) {
      found = e;
      return;
    }
    e.visitChildren((c) => visit(c, level + 1));
  }

  from.visitChildren((c) => visit(c, 1));
  return found;
}

/// The bordered box of the decorator at [decorator].
RenderBox? _containerOf(Element decorator) {
  RenderBox? found;
  void visit(Element e) {
    if (found != null) return;
    found = InputDecorator.containerOf(e);
    if (found == null) e.visitChildren(visit);
  }

  decorator.visitChildren(visit);
  return found;
}

/// The segmented button the keyboard is in, and the outline it draws round its segments, in its
/// own box's coordinates. Its segments fill the box its taps land in, but it paints them only inside
/// that outline: the box less what it adds above and below to make a 48 px tap target of a shorter
/// outline, worked out here as SegmentedButton works it out. Its own build looks up the same themes,
/// so looking them up here adds no dependency it doesn't have.
(RenderBox, RRect)? _segmentedOf(Element focused) {
  Element? found;
  var depth = 0;
  focused.visitAncestorElements((e) {
    if (e.widget is SegmentedButton<Object?>) found = e;
    return found == null && ++depth < 48;
  });
  final button = found;
  final box = button?.renderObject;
  if (button == null || box is! RenderBox || !box.hasSize) return null;
  final widget = button.widget as SegmentedButton<Object?>;
  final theme = Theme.of(button);
  final themed = SegmentedButtonTheme.of(button).style;
  const states = {WidgetState.focused};
  T? pick<T>(WidgetStateProperty<T>? Function(ButtonStyle? style) of) =>
      of(widget.style)?.resolve(states) ?? of(themed)?.resolve(states);
  final dy = (widget.style?.visualDensity ?? themed?.visualDensity ?? theme.visualDensity).baseSizeAdjustment.dy;
  final fontSize = pick((s) => s?.textStyle)?.fontSize ?? theme.textTheme.labelLarge?.fontSize ?? 20;
  final padding = pick((s) => s?.padding)?.vertical ?? 0;
  final drawn = math.max(fontSize + padding + dy * 2, 40 + dy);
  final added = switch (widget.style?.tapTargetSize ?? themed?.tapTargetSize ?? theme.materialTapTargetSize) {
    MaterialTapTargetSize.padded => math.max(0.0, kMinInteractiveDimension + dy - drawn),
    MaterialTapTargetSize.shrinkWrap => 0.0,
  };
  final whole = widget.expandedInsets?.deflateRect(Offset.zero & box.size) ?? Offset.zero & box.size;
  final outline = Rect.fromLTRB(whole.left, whole.top + added / 2, whole.right, whole.bottom - added / 2);
  final shape = _rrectOf(
    pick<OutlinedBorder?>((s) => s?.shape) ?? const StadiumBorder(),
    outline,
    Directionality.maybeOf(button),
  );
  return shape == null ? null : (box, shape);
}

/// [shape] round [rect], where it is a rounded rectangle.
RRect? _rrectOf(ShapeBorder shape, Rect rect, TextDirection? direction) => switch (shape) {
  RoundedRectangleBorder(:final borderRadius) => borderRadius.resolve(direction).toRRect(rect),
  StadiumBorder() => RRect.fromRectAndRadius(rect, Radius.circular(rect.shortestSide / 2)),
  CircleBorder() => RRect.fromRectAndRadius(
    Rect.fromCenter(center: rect.center, width: rect.shortestSide, height: rect.shortestSide),
    Radius.circular(rect.shortestSide / 2),
  ),
  _ => null,
};

/// The rounded rectangle [box] paints its surface in or clips to, in its own coordinates, where it
/// is one.
RRect? _shapeOf(RenderObject box) {
  if (box is! RenderBox || !box.hasSize) return null;
  final rect = Offset.zero & box.size;
  return switch (box) {
    RenderPhysicalShape(:final ShapeBorderClipper clipper) => _rrectOf(clipper.shape, rect, clipper.textDirection),
    RenderPhysicalModel(:final shape, :final borderRadius) => switch (shape) {
      BoxShape.circle => RRect.fromRectAndRadius(rect, Radius.circular(rect.shortestSide / 2)),
      BoxShape.rectangle => (borderRadius ?? BorderRadius.zero).toRRect(rect),
    },
    RenderClipRRect(:final clipper?) => clipper.getClip(box.size),
    RenderClipRRect(:final borderRadius, :final textDirection) => borderRadius.resolve(textDirection).toRRect(rect),
    _ => null,
  };
}

/// [r] through [transform]: a move and a scale, as the app's boxes have.
RRect _moveRRect(RRect r, Matrix4 transform) {
  final rect = MatrixUtils.transformRect(transform, r.outerRect);
  final k = r.width == 0 ? 1.0 : rect.width / r.width;
  Radius scaled(Radius c) => Radius.elliptical(c.x * k, c.y * k);
  return RRect.fromRectAndCorners(
    rect,
    topLeft: scaled(r.tlRadius),
    topRight: scaled(r.trRadius),
    bottomRight: scaled(r.brRadius),
    bottomLeft: scaled(r.blRadius),
  );
}

const _slack = 0.5;

bool _at(double a, double b) => (a - b).abs() < _slack;

/// The route [node] is in (a page, a dialog, a sheet, a menu), asked of the scope round it, or of
/// itself for a scope, as [_keepsFocus] asks.
Route<Object?>? _routeOf(FocusNode node) {
  final context = (node is FocusScopeNode ? node : node.enclosingScope)?.context;
  return context != null && context.mounted ? ModalRoute.of(context) : null;
}

/// Whether [position] is still at [pixels], with nothing scrolling it: no drag, held or moving, no
/// fling, no animation. A pointer pressed without moving holds the list (a [HoldScrollActivity]) and
/// is not scrolling it: a jump ends the hold, and the drag that follows starts from where the jump
/// left the list.
bool _still(ScrollPosition position, double pixels) =>
    !position.isScrollingNotifier.value && _at(position.pixels, pixels);

bool _same(Rect a, Rect b) =>
    _at(a.left, b.left) && _at(a.top, b.top) && _at(a.right, b.right) && _at(a.bottom, b.bottom);

/// Whether [bound] cuts off the ring [ring] round [control] on a side the control itself is within.
bool _cuts(Rect bound, Rect control, Rect ring) =>
    (control.left > bound.left - _slack && ring.left < bound.left - _slack) ||
    (control.top > bound.top - _slack && ring.top < bound.top - _slack) ||
    (control.right < bound.right + _slack && ring.right > bound.right + _slack) ||
    (control.bottom < bound.bottom + _slack && ring.bottom > bound.bottom + _slack);
