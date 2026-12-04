#!/usr/bin/env python3
"""Writes the workflow for wave 3's schema unit: I1a builds in its worktree (made beforehand), then
two reviewers read it one after the other (A: the schema; B: the vectors, the functions and the preset
fields), so this workflow never runs more than one agent at a time.

usage: make-wf.py <base-sha> <base-desc> > script.js"""
import json, os, re, sys

S = '<scratch>'
here = os.path.join(S, 'p6')
rev = os.path.join(here, 'review-i1a')
base, base_desc = sys.argv[1:]
if not re.fullmatch(r'[0-9a-f]{40}', base):
    sys.exit('base must be a full SHA')


def filled(text, fill):
    for k, v in fill.items():
        text = text.replace('{{' + k + '}}', v)
    return text


def read(*p):
    return open(os.path.join(*p), encoding='utf-8').read()


unit = 'i1a'
build = filled(read(here, 'unit-common.md').rstrip('\n') + '\n\n' + read(here, f'unit-{unit}.md'), {
    'WT': f'/home/user/sineobex/.claude/worktrees/p6-{unit}',
    'BRANCH': f'p6/{unit}',
    'BASE': base,
    'BASE_DESC': base_desc,
    'LOCK': f'{S}/ci.lock',
    'S': S,
    'UNIT': unit,
    'BACKUP': f'claude/p6-wip-{unit}',
})
left = re.findall(r'\{\{\w+\}\}', build)
if left:
    sys.exit(f'build: unfilled {sorted(set(left))}')

reviews = []
for lens, name in (('a', 'p6-i1a-rev-a'), ('b', 'p6-i1a-rev-b')):
    text = read(rev, 'common.md').replace('{{LENS}}', read(rev, f'lens-{lens}.md').rstrip('\n'))
    text = filled(text, {'S': S, 'BASE': base, 'WTNAME': name, 'PROBES': f'probes-{lens}',
                         'REPORT': f'review-{lens}.md'})
    # HEAD and RANGE are known only once the build returns: the script fills them.
    left = set(re.findall(r'\{\{\w+\}\}', text)) - {'{{HEAD}}', '{{RANGE}}'}
    if left:
        sys.exit(f'review {lens}: unfilled {sorted(left)}')
    reviews.append(text)

build_schema = {
    'type': 'object',
    'properties': {
        'reportPath': {'type': 'string'},
        'head': {'type': 'string', 'description': 'full SHA of the last commit on p6/i1a'},
        'commits': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'sha': {'type': 'string'}, 'subject': {'type': 'string'}}, 'required': ['sha', 'subject']}},
        'cards': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'id': {'type': 'string'}, 'status': {'type': 'string', 'enum': ['done', 'partial', 'not_done']},
            'summary': {'type': 'string'}, 'tests': {'type': 'string'}, 'bite': {'type': 'string'},
            'departure': {'type': 'string'}},
            'required': ['id', 'status', 'summary']}},
        'checks': {'type': 'string'},
        'staleDesignLines': {'type': 'array', 'items': {'type': 'string'}},
        'needsOtherUnit': {'type': 'array', 'items': {'type': 'string'}},
        'openQuestions': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['reportPath', 'head', 'commits', 'cards', 'checks', 'openQuestions'],
}
review_schema = {
    'type': 'object',
    'properties': {
        'reportPath': {'type': 'string'},
        'findings': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'id': {'type': 'string'}, 'title': {'type': 'string'},
            'severity': {'type': 'string', 'enum': ['blocker', 'major', 'minor']},
            'path': {'type': 'string'}, 'failure': {'type': 'string'}, 'probe': {'type': 'string'},
            'fix': {'type': 'string'}, 'migrationChange': {'type': 'boolean'}},
            'required': ['id', 'title', 'severity', 'path', 'failure', 'fix']}},
        'questions': {'type': 'array', 'items': {'type': 'string'}},
        'sound': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['reportPath', 'findings', 'questions', 'sound'],
}

out = [
    'export const meta = {',
    "  name: 'p6-i1a',",
    "  description: 'Phase 6 wave 3: I1a (the schema, vectors, preset fields and pure functions), then two reviews one after the other',",
    "  phases: [{ title: 'Build', detail: 'I1a: five migrations, the vectors, the pure functions, the preset fields' }, "
    "{ title: 'Review', detail: 'A: the schema; B: the vectors, functions and preset fields' }],",
    '}',
    f'const BASE = {json.dumps(base)}',
    f'const BUILD_SCHEMA = {json.dumps(build_schema)}',
    f'const REVIEW_SCHEMA = {json.dumps(review_schema)}',
    f'const P_BUILD = {json.dumps(build)}',
    f'const P_REV_A = {json.dumps(reviews[0])}',
    f'const P_REV_B = {json.dumps(reviews[1])}',
    "phase('Build')",
    "const built = await agent(P_BUILD, { label: 'p6-i1a', phase: 'Build', schema: BUILD_SCHEMA })",
    "if (!built || !/^[0-9a-f]{40}$/.test(built.head || '') || built.head === BASE) {",
    "  log('Nothing to review: the build returned no head past the base')",
    '  return { built, a: null, b: null }',
    '}',
    "const open = (built.cards || []).filter(c => c.status !== 'done')",
    'if (open.length) {',
    "  log(`Not reviewed: ${open.length} card(s) not done (${open.map(c => c.id).join(', ')})`)",
    '  return { built, a: null, b: null }',
    '}',
    "phase('Review')",
    "const fill = p => p.split('{{HEAD}}').join(built.head).split('{{RANGE}}').join(BASE + '..' + built.head)",
    "const a = await agent(fill(P_REV_A), { label: 'review-i1a-a', phase: 'Review', schema: REVIEW_SCHEMA })",
    "const b = await agent(fill(P_REV_B), { label: 'review-i1a-b', phase: 'Review', schema: REVIEW_SCHEMA })",
    'return { built, a, b }',
]
print('\n'.join(out))
