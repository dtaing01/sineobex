#!/usr/bin/env python3
"""Pass the form tests' fixed day to every FieldHost and NoteForm a test builds without a today.
Run as: python3 -I today-required.py <apps/mobile dir>. Prints each file and how many it changed."""
import re
import sys

root = sys.argv[1]
ARG = 'today: formsDay'


def close_of(text, start):
    """The index of the parenthesis closing the one at [start], skipping strings."""
    depth, i, quote = 0, start, None
    while i < len(text):
        c = text[i]
        if quote:
            if c == '\\':
                i += 2
                continue
            if c == quote:
                quote = None
        elif c in '\'"':
            quote = c
        elif c == '(':
            depth += 1
        elif c == ')':
            depth -= 1
            if depth == 0:
                return i
        i += 1
    raise SystemExit('unbalanced call')


def add_today(path, names):
    p = f'{root}/{path}'
    text = open(p, encoding='utf-8').read()
    changed = 0
    for name in names:
        out, pos = [], 0
        for m in re.finditer(rf'\b{name}\(', text):
            open_at = m.end() - 1
            if open_at < pos:
                raise SystemExit(f'{path}: a {name} inside another; edit it by hand')
            end = close_of(text, open_at)
            args = text[open_at + 1:end]
            # Only this call's own arguments count: a nested call's today is its own.
            if re.search(r'(^|[\s,(])today:', args.split('child:')[0]):
                continue
            stripped = args.rstrip()
            if stripped.endswith(','):
                indent = re.search(r'\n([ ]*)$', args)
                pad = (indent.group(1) if indent else '') + '  '
                new_args = stripped + f'\n{pad}{ARG},' + args[len(stripped):]
            else:
                new_args = stripped + f', {ARG}' + args[len(stripped):]
            out.append(text[pos:open_at + 1])
            out.append(new_args)
            pos = end
            changed += 1
        out.append(text[pos:])
        text = ''.join(out)
    open(p, 'w', encoding='utf-8').write(text)
    print(f'{path}: {changed}')


add_today('test/features/forms/field_host_test.dart', ['FieldHost'])
add_today('test/features/forms/note_form_expand_test.dart', ['NoteForm'])
add_today('test/features/forms/problem_field_list_test.dart', ['NoteForm'])
add_today('test/features/forms/forms_test_helpers.dart', ['NoteForm'])
