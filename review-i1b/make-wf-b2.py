#!/usr/bin/env python3
"""Writes the workflow that continues I1b's review B (stopped by a usage limit, Dec 3 22:47Z):
one agent, the continuation preamble before review B's brief, filled as the first run's was."""
import json, os, re

S = '<scratch>'
rev = os.path.join(S, 'p6', 'review-i1b')
BASE = '6eeb9c405223a677cbbb66199b23c1669346d118'
HEAD = '1509c5fd2896b3f75384ab024c248f74960dff6a'
BASE_DESC = "I1a's head: wave 2's sync parts and its first three ring rounds, then I1a's 26 commits; not on the PR yet"


def read(*p):
    return open(os.path.join(*p), encoding='utf-8').read()


text = read(rev, 'resume-b.md') + read(rev, 'common.md').replace('{{LENS}}', read(rev, 'lens-b.md').rstrip('\n'))
for k, v in {'S': S, 'BASE': BASE, 'BASE_DESC': BASE_DESC, 'WTNAME': 'p6-i1b-rev-b', 'PROBES': 'probes-b',
             'REPORT': 'review-b.md', 'HEAD': HEAD, 'RANGE': f'{BASE}..{HEAD}'}.items():
    text = text.replace('{{' + k + '}}', v)
left = sorted(set(re.findall(r'\{\{\w+\}\}', text)))
if left:
    raise SystemExit(f'unfilled {left}')

src = open(os.path.join(rev, 'wf-resume.js'), encoding='utf-8').read()
schema = re.search(r'^const REVIEW_SCHEMA = (.*)$', src, re.M).group(1)
json.loads(schema)
print('\n'.join([
    'export const meta = {',
    "  name: 'p6-i1b-review-b-continued',",
    "  description: 'Phase 6 wave 4: continue I1b review B (the phone and its test server) where a usage limit stopped it',",
    "  phases: [{ title: 'Review', detail: 'B, continued: the third difference, the store, the schema step, names and bites, the live probe' }],",
    '}',
    f'const REVIEW_SCHEMA = {schema}',
    f'const P = {json.dumps(text)}',
    "phase('Review')",
    "const b = await agent(P, { label: 'review-i1b-b2', phase: 'Review', schema: REVIEW_SCHEMA })",
    'return { b }',
]))
