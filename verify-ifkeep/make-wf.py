#!/usr/bin/env python3
"""Writes the workflow for wave 3's focus-keeping sweep: IF-keep builds in its worktree (made
beforehand), then one verifier reads what it built, in worktrees of its own.

usage: make-wf.py <base-sha> <base-desc> [<preface.md>] > script.js

A preface (a stopped run's continuation note) goes before the unit's brief, filled alike."""
import json, os, re, sys

S = '<scratch>'
here = os.path.join(S, 'p6')
base, base_desc = sys.argv[1:3]
preface = sys.argv[3] if len(sys.argv) > 3 else None
if not re.fullmatch(r'[0-9a-f]{40}', base):
    sys.exit('base must be a full SHA')


def filled(text, fill):
    for k, v in fill.items():
        text = text.replace('{{' + k + '}}', v)
    return text


unit = 'if-keep'
common = open(os.path.join(here, 'unit-common.md'), encoding='utf-8').read()
# IF-keep starts from wave 2's head, before I1a's tables exist: the rules the third wave set are about
# them, so its brief leaves them out.
a, b = common.find('\n## Rules the third wave set\n'), common.find('\n## Commits and backups\n')
if a != -1:
    assert b > a, 'unit-common.md: the third wave\'s rules must come before Commits and backups'
    common = common[:a] + common[b:]
section = open(os.path.join(here, f'unit-{unit}.md'), encoding='utf-8').read()
fix = filled((open(preface, encoding='utf-8').read() if preface else '') + common.rstrip('\n') + '\n\n' + section, {
    'WT': f'/home/user/sineobex/.claude/worktrees/p6-{unit}',
    'BRANCH': f'p6/{unit}',
    'BASE': base,
    'BASE_DESC': base_desc,
    'LOCK': f'{S}/ci.lock',
    'S': S,
    'UNIT': unit,
    'BACKUP': f'claude/p6-wip-{unit}',
})
left = re.findall(r'\{\{\w+\}\}', fix)
if left:
    sys.exit(f'fix: unfilled {sorted(set(left))}')
# HEAD and RANGE are known only once the fix returns: the script fills them.
verify = filled(open(os.path.join(here, 'verify-ifkeep', 'prompt.md'), encoding='utf-8').read(), {'S': S, 'BASE': base})
left = set(re.findall(r'\{\{\w+\}\}', verify)) - {'{{HEAD}}', '{{RANGE}}'}
if left:
    sys.exit(f'verify: unfilled {sorted(left)}')

fix_schema = {
    'type': 'object',
    'properties': {
        'reportPath': {'type': 'string'},
        'head': {'type': 'string', 'description': 'full SHA of the last commit on p6/if-keep'},
        'commits': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'sha': {'type': 'string'}, 'subject': {'type': 'string'}}, 'required': ['sha', 'subject']}},
        'cards': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'id': {'type': 'string'}, 'status': {'type': 'string', 'enum': ['done', 'partial', 'not_done']},
            'summary': {'type': 'string'}, 'tests': {'type': 'string'}, 'bite': {'type': 'string'},
            'departure': {'type': 'string'}},
            'required': ['id', 'status', 'summary']}},
        'checks': {'type': 'string'},
        'staleDesignLines': {'type': 'array', 'items': {'type': 'string'}},
        'outsideTestsChanged': {'type': 'array', 'items': {'type': 'string'}},
        'openQuestions': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['reportPath', 'head', 'commits', 'cards', 'checks', 'openQuestions'],
}
verify_schema = {
    'type': 'object',
    'properties': {
        'reportPath': {'type': 'string'},
        'findings': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'id': {'type': 'string'}, 'title': {'type': 'string'},
            'severity': {'type': 'string', 'enum': ['blocker', 'major', 'minor']},
            'path': {'type': 'string'}, 'failure': {'type': 'string'}, 'probe': {'type': 'string'},
            'fix': {'type': 'string'}},
            'required': ['id', 'title', 'severity', 'path', 'failure', 'fix']}},
        'questions': {'type': 'array', 'items': {'type': 'string'}},
        'sound': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['reportPath', 'findings', 'questions', 'sound'],
}

out = [
    'export const meta = {',
    "  name: 'p6-if-keep',",
    "  description: 'Phase 6 wave 3: IF-keep (a control keeps its focus when a line goes in above it), then an independent verification',",
    "  phases: [{ title: 'Build', detail: 'IF-keep: the audit, the keys, the check' }, "
    "{ title: 'Verify', detail: 'one verifier on what IF-keep built' }],",
    '}',
    f'const BASE = {json.dumps(base)}',
    f'const FIX_SCHEMA = {json.dumps(fix_schema)}',
    f'const VERIFY_SCHEMA = {json.dumps(verify_schema)}',
    f'const P_FIX = {json.dumps(fix)}',
    f'const P_VERIFY = {json.dumps(verify)}',
    "phase('Build')",
    "const fix = await agent(P_FIX, { label: 'p6-if-keep', phase: 'Build', schema: FIX_SCHEMA })",
    "if (!fix || !/^[0-9a-f]{40}$/.test(fix.head || '') || fix.head === BASE) {",
    "  log('No commits to verify: the fix returned no head past the base')",
    '  return { fix, verify: null }',
    '}',
    "phase('Verify')",
    "const prompt = P_VERIFY.split('{{HEAD}}').join(fix.head).split('{{RANGE}}').join(BASE + '..' + fix.head)",
    "const verify = await agent(prompt, { label: 'verify-ifkeep', phase: 'Verify', schema: VERIFY_SCHEMA })",
    'return { fix, verify }',
]
print('\n'.join(out))
