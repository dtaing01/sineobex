#!/usr/bin/env python3
"""Writes the verification workflow for wave 2's fix round: two verifiers, lens S and lens R.

usage: make-verify-wf.py <head-sha> <s-range> <r-range> > script.js
Each verifier works in .claude/worktrees/p6-w2-ver-<lens>, detached at the head (made beforehand)."""
import json, os, re, sys

S = '<scratch>'
here = os.path.join(S, 'p6', 'verify-w2')
head, s_range, r_range = sys.argv[1:]
if not re.fullmatch(r'[0-9a-f]{40}', head):
    sys.exit('head must be a full SHA')
common = open(os.path.join(here, 'common.md'), encoding='utf-8').read()

prompts = []
for lens in ('s', 'r'):
    text = common.rstrip('\n') + '\n\n' + open(os.path.join(here, f'lens-{lens}.md'), encoding='utf-8').read()
    fill = {
        'S': S,
        'HEAD': head,
        'S_RANGE': s_range,
        'R_RANGE': r_range,
        'LENS': lens,
        'WT': f'/home/user/sineobex/.claude/worktrees/p6-w2-ver-{lens}',
    }
    for k, v in fill.items():
        text = text.replace('{{' + k + '}}', v)
    left = re.findall(r'\{\{\w+\}\}', text)
    if left:
        sys.exit(f'{lens}: unfilled {sorted(set(left))}')
    prompts.append((lens, text))

schema = {
    'type': 'object',
    'properties': {
        'reportPath': {'type': 'string'},
        'findings': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'id': {'type': 'string'},
            'title': {'type': 'string'},
            'severity': {'type': 'string', 'enum': ['blocker', 'major', 'minor']},
            'path': {'type': 'string'},
            'failure': {'type': 'string'},
            'probe': {'type': 'string'},
            'fix': {'type': 'string'}},
            'required': ['id', 'title', 'severity', 'path', 'failure', 'fix']}},
        'questions': {'type': 'array', 'items': {'type': 'string'}},
        'sound': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['reportPath', 'findings', 'questions', 'sound'],
}

out = [
    'export const meta = {',
    "  name: 'p6-w2-verify',",
    "  description: 'Verify wave 2 fix round: lens S (sync) and lens R (focus ring), side by side',",
    "  phases: [{ title: 'Verify', detail: 'lens S and lens R side by side' }],",
    '}',
    f'const SCHEMA = {json.dumps(schema)}',
]
for i, (lens, text) in enumerate(prompts):
    out.append(f'const P{i} = {json.dumps(text)}')
out.append("phase('Verify')")
thunks = ', '.join(f"() => agent(P{i}, {{ label: 'verify-{lens}', phase: 'Verify', schema: SCHEMA }})" for i, (lens, _) in enumerate(prompts))
out.append(f'const results = await parallel([{thunks}])')
out.append("return { s: results[0], r: results[1] }")
print('\n'.join(out))
