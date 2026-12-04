#!/usr/bin/env python3
"""Writes a wave's workflow script from unit-common.md and each unit's section.

usage: make-wave-wf.py <wave-name> <base-sha> <base-desc> <unit>... > script.js
Each unit is a name with a unit-<name>.md beside this script; its worktree is
.claude/worktrees/p6-<name>, its branch p6/<name>, its backup claude/p6-wip-<name>."""
import json, os, re, sys

S = '<scratch>'
here = os.path.join(S, 'p6')
wave, base, base_desc, *units = sys.argv[1:]
if not re.fullmatch(r'[0-9a-f]{40}', base):
    sys.exit('base must be a full SHA')
common = open(os.path.join(here, 'unit-common.md'), encoding='utf-8').read()

prompts = []
for u in units:
    section = open(os.path.join(here, f'unit-{u}.md'), encoding='utf-8').read()
    text = common.rstrip('\n') + '\n\n' + section
    fill = {
        'WT': f'/home/user/sineobex/.claude/worktrees/p6-{u}',
        'BRANCH': f'p6/{u}',
        'BASE': base,
        'BASE_DESC': base_desc,
        'LOCK': f'{S}/ci.lock',
        'S': S,
        'UNIT': u,
        'BACKUP': f'claude/p6-wip-{u}',
    }
    for k, v in fill.items():
        text = text.replace('{{' + k + '}}', v)
    left = re.findall(r'\{\{\w+\}\}', text)
    if left:
        sys.exit(f'{u}: unfilled {sorted(set(left))}')
    prompts.append((u, text))

schema = {
    'type': 'object',
    'properties': {
        'reportPath': {'type': 'string'},
        'commits': {'type': 'array', 'items': {'type': 'object', 'properties': {'sha': {'type': 'string'}, 'subject': {'type': 'string'}}, 'required': ['sha', 'subject']}},
        'cards': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'id': {'type': 'string'}, 'status': {'type': 'string', 'enum': ['done', 'partial', 'not_done']},
            'summary': {'type': 'string'}, 'tests': {'type': 'string'}, 'bite': {'type': 'string'}, 'departure': {'type': 'string'}},
            'required': ['id', 'status', 'summary']}},
        'checks': {'type': 'string'},
        'staleDesignLines': {'type': 'array', 'items': {'type': 'string'}},
        'needsOtherUnit': {'type': 'array', 'items': {'type': 'string'}},
        'openQuestions': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['reportPath', 'commits', 'cards', 'checks', 'openQuestions'],
}

names = ' and '.join(units)
out = [
    'export const meta = {',
    f"  name: 'p6-{wave}',",
    f"  description: 'Phase 6 {wave}: {names}, side by side',",
    f"  phases: [{{ title: 'Build', detail: '{names} side by side' }}],",
    '}',
    f'const SCHEMA = {json.dumps(schema)}',
]
for i, (u, text) in enumerate(prompts):
    out.append(f'const P{i} = {json.dumps(text)}')
out.append("phase('Build')")
thunks = ', '.join(f"() => agent(P{i}, {{ label: 'p6-{u}', phase: 'Build', schema: SCHEMA }})" for i, (u, _) in enumerate(prompts))
out.append(f'const results = await parallel([{thunks}])')
out.append('return { ' + ', '.join(f"'{u}': results[{i}]" for i, (u, _) in enumerate(prompts)) + ' }')
print('\n'.join(out))
