#!/usr/bin/env python3
"""Writes the workflow for I1b's fix round: the fix unit works in I1b's worktree, on top of I1b's
rebased head, then one verifier reads it, one after the other, so this workflow never runs more than one
agent at a time.

usage: make-wf.py <base-sha> <base-desc> [<preface.md>] > script.js

A preface (a stopped run's continuation note) goes before the unit's brief, filled alike."""
import json, os, re, sys

S = '<scratch>'
here = os.path.join(S, 'p6')
ver = os.path.join(here, 'verify-i1b-fix')
base, base_desc = sys.argv[1:3]
preface = sys.argv[3] if len(sys.argv) > 3 else None
if not re.fullmatch(r'[0-9a-f]{40}', base):
    sys.exit('base must be a full SHA')


def filled(text, fill):
    for k, v in fill.items():
        text = text.replace('{{' + k + '}}', v)
    return text


def read(*p):
    return open(os.path.join(*p), encoding='utf-8').read()


unit = 'i1b-fix'
build = filled((open(preface, encoding='utf-8').read() if preface else '') + read(here, 'unit-common.md').rstrip('\n') + '\n\n' + read(here, f'unit-{unit}.md'), {
    'WT': '/home/user/sineobex/.claude/worktrees/p6-i1b',
    'BRANCH': 'p6/i1b',
    'BASE': base,
    'BASE_DESC': base_desc,
    'LOCK': f'{S}/ci.lock',
    'S': S,
    'UNIT': unit,
    'BACKUP': 'claude/p6-wip-i1b-rebased',
})
left = re.findall(r'\{\{\w+\}\}', build)
if left:
    sys.exit(f'build: unfilled {sorted(set(left))}')

verify = filled(read(ver, 'prompt.md'), {'S': S, 'BASE': base})
# HEAD and RANGE are known only once the fix returns: the script fills them.
left = set(re.findall(r'\{\{\w+\}\}', verify)) - {'{{HEAD}}', '{{RANGE}}'}
if left:
    sys.exit(f'verify: unfilled {sorted(left)}')

build_schema = {
    'type': 'object',
    'properties': {
        'reportPath': {'type': 'string'},
        'head': {'type': 'string', 'description': 'full SHA of the last commit on p6/i1b'},
        'commits': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'sha': {'type': 'string'}, 'subject': {'type': 'string'}}, 'required': ['sha', 'subject']}},
        'cards': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'id': {'type': 'string'}, 'status': {'type': 'string', 'enum': ['done', 'partial', 'not_done']},
            'summary': {'type': 'string'}, 'tests': {'type': 'string'}, 'bite': {'type': 'string'},
            'departure': {'type': 'string'}},
            'required': ['id', 'status', 'summary']}},
        'findingsTable': {'type': 'string', 'description': 'one line per review finding and question: what closed it, or why it stays'},
        'checks': {'type': 'string'},
        'staleDesignLines': {'type': 'array', 'items': {'type': 'string'}},
        'needsOtherUnit': {'type': 'array', 'items': {'type': 'string'}},
        'openQuestions': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['reportPath', 'head', 'commits', 'cards', 'findingsTable', 'checks', 'openQuestions'],
}
verify_schema = {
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
    "  name: 'p6-i1b-fix',",
    "  description: 'Phase 6 wave 4: the fix round of I1b’s two reviews, then one verification, one after the other',",
    "  phases: [{ title: 'Fix', detail: 'I1b-fix: the portal’s labels, the not-applied notices, a void’s outing, review A’s missing tests, review B’s test server cards' }, "
    "{ title: 'Verify', detail: 'every finding closed; the ledger model and the differential again' }],",
    '}',
    f'const BASE = {json.dumps(base)}',
    f'const BUILD_SCHEMA = {json.dumps(build_schema)}',
    f'const VERIFY_SCHEMA = {json.dumps(verify_schema)}',
    f'const P_FIX = {json.dumps(build)}',
    f'const P_VERIFY = {json.dumps(verify)}',
    "phase('Fix')",
    "const fixed = await agent(P_FIX, { label: 'p6-i1b-fix', phase: 'Fix', schema: BUILD_SCHEMA })",
    "if (!fixed || !/^[0-9a-f]{40}$/.test(fixed.head || '') || fixed.head === BASE) {",
    "  log('Nothing to verify: the fix returned no head past the base')",
    '  return { fixed, verified: null }',
    '}',
    "const open = (fixed.cards || []).filter(c => c.status !== 'done')",
    'if (open.length) {',
    "  log(`Verified with ${open.length} card(s) not done (${open.map(c => c.id).join(', ')}): the verifier reads what is there`)",
    '}',
    "phase('Verify')",
    "const fill = p => p.split('{{HEAD}}').join(fixed.head).split('{{RANGE}}').join(BASE + '..' + fixed.head)",
    "const verified = await agent(fill(P_VERIFY), { label: 'verify-i1b-fix', phase: 'Verify', schema: VERIFY_SCHEMA })",
    'return { fixed, verified }',
]
print('\n'.join(out))
