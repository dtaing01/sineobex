#!/usr/bin/env python3
"""Bite checks for IF-ring: take one rule out, run the test that holds it, record the failure,
put the rule back. Run from anywhere; works in the IF-ring worktree only."""
import os
import re
import subprocess
import sys

ROOT = '/home/user/sineobex/.claude/worktrees/p6-if-ring'
MOBILE = os.path.join(ROOT, 'apps/mobile')
LOGS = '<scratch>/p6/if-ring/bites'
RING = 'lib/design/widgets/focus_ring.dart'
THEME = 'lib/design/theme.dart'
TOKENS = 'lib/design/tokens.dart'
APP = 'lib/app.dart'
PATIENTS = 'lib/features/patients/patients_screen.dart'
FOCUS_TEST = 'test/design/focus_ring_test.dart'
CONTRAST_TEST = 'test/design/contrast_test.dart'

BITES = [
    ('painter', 'the root ring painter draws nothing (drawDRRect taken out)', RING,
     '    canvas.drawDRRect(ring.outer.shift(offset), ring.inner.shift(offset), Paint()..color = ring.color);\n', '',
     FOCUS_TEST, 'each control the keyboard reaches is ringed'),
    ('sides', 'the ring has no width (FieldRing.outside\'s inner edge moved out to its outer one)', THEME,
     '(_grow(edge, offset + width), _grow(edge, offset));', '(_grow(edge, offset + width), _grow(edge, offset + width));',
     FOCUS_TEST, 'each control the keyboard reaches is ringed'),
    ('old-alpha', 'focusRing given the old focus look\'s alpha (accent at 0.24)', TOKENS,
     '  Color get focusRing => accent;', '  Color get focusRing => accent.withValues(alpha: 0.24);',
     CONTRAST_TEST, 'the focus ring on'),
    ('touch-root', 'the root rings in touch mode too (highlight mode check taken out of _ring)', RING,
     '    if (FocusManager.instance.highlightMode != FocusHighlightMode.traditional) return null;\n', '',
     FOCUS_TEST, 'with a touch, nothing is ringed'),
    ('touch-field', 'a field\'s border rings in touch mode too (its highlight mode check taken out)', THEME,
     '    if (FocusManager.instance.highlightMode != FocusHighlightMode.traditional) return;\n', '',
     FOCUS_TEST, 'with a touch, nothing is ringed'),
    ('skip-traversal', 'a node Tab skips is ringed (skipTraversal check taken out)', RING,
     'if (node == null || node is FocusScopeNode || node.skipTraversal) return null;',
     'if (node == null || node is FocusScopeNode) return null;',
     FOCUS_TEST, 'a place focus is sent but Tab never stops draws no ring'),
    ('scroll', 'a scroll does not repaint the ring (the notification listener tells nothing)', RING,
     '      onNotification: (_) {\n        _moved.tell();\n        return false;\n      },',
     '      onNotification: (_) {\n        return false;\n      },',
     FOCUS_TEST, 'the ring moves with a focused row as its list scrolls, in the same frame'),
    ('screen', 'a new screen size or inset does not repaint the ring (the screen setter tells nothing)', RING,
     '    _screen = value;\n    _tell();\n', '    _screen = value;\n',
     FOCUS_TEST, 'the ring moves with a control the keyboard pushes up'),
    ('piggyback', 'no fresh ring in an animation\'s next frame (the hasScheduledFrame branch taken out)', RING,
     '      if (SchedulerBinding.instance.hasScheduledFrame) {\n        markNeedsPaint();\n      } else if (_ring() == _painted) {',
     '      if (_ring() == _painted) {',
     FOCUS_TEST, 'the ring keeps up, frame by frame'),
    ('guard', 'no limit on looking again (the two-miss guard taken out)', RING,
     '      } else if (_misses++ < 2) {\n        markNeedsPaint();\n      }', '      } else {\n        markNeedsPaint();\n      }',
     FOCUS_TEST, 'a control whose place never settles'),
    ('watch', 'no look after the frame (_watch taken out of paint)', RING,
     '    _painted = ring;\n    _watch();\n', '    _painted = ring;\n',
     FOCUS_TEST, 'the ring follows a control that moves without a scroll'),
    ('mode-repaint', 'a mode change does not repaint the focused field (decorator repaint taken out)', RING,
     '      _fieldOf(focused)?.decorator.renderObject?.markNeedsPaint();\n', '',
     FOCUS_TEST, 'a field ringed from the keyboard loses the ring when touched'),
    ('label-gap', 'the ring runs through the label (the gap\'s clipRect taken out)', THEME,
     '      canvas.clipRect(Rect.fromLTRB(left, outer.top, left + extent, inner.top), clipOp: ClipOp.difference);\n', '',
     FOCUS_TEST, 'a text field draws the ring round its box, open where its label crosses it'),
    ('on-accent', 'a filled button\'s inside ring in the focus ring colour (on-accent rule taken out)', RING,
     'final color = ownFill?.toARGB32() == _colors.accent.toARGB32() ? _colors.onAccent : _colors.focusRing;',
     'final color = _colors.focusRing;',
     FOCUS_TEST, 'a button filling a card that clips it is ringed inside'),
    ('inside', 'always outside (the cut-off check taken out)', RING,
     '    if (!room.any((r) => _cuts(r.outerRect, rect, outer.outerRect))) {', '    if (room.isNotEmpty) {',
     FOCUS_TEST, 'the tabs of the bottom navigation are ringed inside their edge'),
    ('corners', 'an inside ring keeps square corners where the card clips round (top-left adoption taken out)', RING,
     '      if (_at(r.left, rect.left) && _at(r.top, rect.top) && r.tlRadiusX > tl.x) tl = r.tlRadius;\n', '',
     FOCUS_TEST, 'a button the chip’s card clips is ringed inside, its corners the card’s'),
    ('lerp', 'the focus animation loses the ring until it ends (lerpFrom override taken out)', THEME,
     '  ShapeBorder? lerpFrom(ShapeBorder? a, double t) {\n    if (a is OutlineInputBorder) {',
     '  ShapeBorder? lerpFrom(ShapeBorder? a, double t) {\n    if (identical(a, this) && a is OutlineInputBorder) {',
     FOCUS_TEST, 'a field is ringed as soon as it takes the focus'),
    ('error-border', 'a focused field with an error takes Material\'s plain border (no FieldFocusedBorder)', THEME,
     '      focusedErrorBorder: FieldFocusedBorder(\n        ring: c.focusRing,\n', '      focusedErrorBorder: OutlineInputBorder(\n',
     FOCUS_TEST, 'a field with an error keeps its red border and is ringed'),
    ('field-skip', 'the root rings a field its border rings (field.ringed skip taken out)', RING,
     '      if (field.ringed) return null;\n', '',
     FOCUS_TEST, 'a text field draws the ring round its box, open where its label crosses it'),
    ('above', 'the ring under the app, not above it (Stack order swapped)', RING,
     '          widget.child,\n          Positioned.fill(\n            child: _Ring(key: FocusRing.ringKey, moved: _moved, colors: c, screen: screen),\n          ),\n',
     '          Positioned.fill(\n            child: _Ring(key: FocusRing.ringKey, moved: _moved, colors: c, screen: screen),\n          ),\n          widget.child,\n',
     FOCUS_TEST, 'a dialog’s focused button is ringed above the page and the dialog'),
    ('app', 'the app without the ring (FocusRing taken out of its builder)', APP,
     '        child: FocusRing(\n          child: DemoFrame(enabled: config.isDemo, child: child ?? const SizedBox.shrink()),\n        ),',
     '        child: DemoFrame(enabled: config.isDemo, child: child ?? const SizedBox.shrink()),',
     FOCUS_TEST, 'the app draws the ring on its own screens'),
    ('pinned-top', 'the search header without its own room above the box (top padding back to 0)', PATIENTS,
     'padding: const EdgeInsets.fromLTRB(FieldSpace.s4, FieldSpace.s3, FieldSpace.s4, FieldSpace.s1),',
     'padding: const EdgeInsets.fromLTRB(FieldSpace.s4, 0, FieldSpace.s4, FieldSpace.s1),',
     FOCUS_TEST, 'search box keeps its ring and its label whole when pinned'),
    ('pinned-bottom', 'the search header without room below the box for the ring (bottom padding 0)', PATIENTS,
     'padding: const EdgeInsets.fromLTRB(FieldSpace.s4, FieldSpace.s3, FieldSpace.s4, FieldSpace.s1),',
     'padding: const EdgeInsets.fromLTRB(FieldSpace.s4, FieldSpace.s3, FieldSpace.s4, 0),',
     FOCUS_TEST, 'search box keeps its ring and its label whole when pinned'),
]


def first_failure(log):
    lines = log.splitlines()
    for i, line in enumerate(lines):
        if re.search(r'pumpAndSettle timed out|Tab never reached', line):
            return line.strip()
        if line.strip().startswith('Expected:'):
            chunk = [l.strip() for l in lines[i:i + 6] if l.strip()]
            return ' | '.join(chunk)[:600]
    for line in lines:
        if 'Error' in line or 'error' in line:
            return line.strip()[:300]
    return '(no failure line found)'


def main():
    only = set(sys.argv[1:])
    os.makedirs(LOGS, exist_ok=True)
    env = dict(os.environ, PATH='/opt/flutter/bin:/opt/bin:' + os.environ['PATH'])
    results = []
    for bite_id, what, rel, old, new, test, name in BITES:
        if only and bite_id not in only:
            continue
        path = os.path.join(MOBILE, rel)
        original = open(path, encoding='utf-8').read()
        if original.count(old) != 1:
            results.append((bite_id, 'NOT APPLIED', f'{rel}: the text to take out is there {original.count(old)} times', what, test, name))
            continue
        try:
            open(path, 'w', encoding='utf-8').write(original.replace(old, new))
            proc = subprocess.run(['flutter', 'test', test, '--plain-name', name], cwd=MOBILE, env=env,
                                  capture_output=True, text=True, timeout=1500)
            log = proc.stdout + proc.stderr
        except subprocess.TimeoutExpired as e:
            log = (e.stdout or '') + (e.stderr or '') if isinstance(e.stdout, str) else 'TIMEOUT'
            proc = None
        finally:
            open(path, 'w', encoding='utf-8').write(original)
        open(os.path.join(LOGS, f'{bite_id}.log'), 'w', encoding='utf-8').write(log)
        summary = re.findall(r'\+(\d+)(?: ~(\d+))?(?: -(\d+))?: (?:Some tests failed|All tests passed)', log)
        code = proc.returncode if proc else 'timeout'
        verdict = 'BITES' if code not in (0,) else 'DOES NOT BITE'
        results.append((bite_id, verdict, f'exit {code}; {summary[-1] if summary else "?"}; {first_failure(log)}', what, test, name))
        print(f'{bite_id}: {verdict} (exit {code})', flush=True)
    diff = subprocess.run(['git', 'diff', '--quiet'], cwd=ROOT).returncode
    with open(os.path.join(LOGS, 'summary.md'), 'w', encoding='utf-8') as out:
        for bite_id, verdict, detail, what, test, name in results:
            out.write(f'- **{bite_id}** ({verdict}): {what}. Test: `{test}` "{name}". {detail}\n')
        out.write(f'\ngit diff --quiet after the bites: exit {diff}\n')
    print(f'git diff --quiet: {diff}')


if __name__ == '__main__':
    main()
