#!/usr/bin/env python3
"""Checks every bite's anchor against a commit, and says which bites touch what changed since a base.

usage: anchors.py <repo> <base> <head> <bites.json> [...]
Prints, per bite: its set, id, how many times its `old` occurs in its file at <head>, and whether
its file or one of its test files changed between <base> and <head>.
"""
import json, subprocess, sys


def show(repo, rev, path):
    r = subprocess.run(['git', '-C', repo, 'show', f'{rev}:{path}'], capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None


def main():
    repo, base, head, *sets = sys.argv[1:]
    changed = set(subprocess.run(['git', '-C', repo, 'diff', '--name-only', f'{base}..{head}'],
                                 capture_output=True, text=True, check=True).stdout.split())
    print('changed:', ' '.join(sorted(changed)))
    for path in sets:
        bites = json.load(open(path, encoding='utf-8'))
        name = path.rsplit('/', 2)[-2] + '/' + path.rsplit('/', 1)[-1]
        for b in bites:
            text = show(repo, head, b['file'])
            n = -1 if text is None else text.count(b['old'])
            tests = set()
            for t in b['tests']:
                cwd = t.get('cwd') or ('apps/mobile' if t['runner'] == 'flutter' else 'services/api')
                tests.add(f"{cwd}/{t['file']}")
            touches = b['file'] in changed or bool(tests & changed)
            print(f"{name}\t{b['id']}\tfound={n}\ttouches={'yes' if touches else 'no'}")


main()
