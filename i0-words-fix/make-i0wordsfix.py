#!/usr/bin/env python3
"""Writes I0-words-fix's launch: the round's values and brief (the standing part of unit-brief.md and
the coordinator's part, fix-part.md, filled by tools/fill-brief.mjs in the round's worktree), the
verifier's values and brief (verify.md, its checks from verify-checks.md), and the workflow script
that chains them (the round, then its verification when every card is done).

usage: make-i0wordsfix.py <base: full SHA the round starts from>
The worktree .claude/worktrees/p6-i0-words-fix (branch p6/i0-words-fix) must already exist at that
SHA: the PR head as pushed with I0-words' 11 commits cherry-picked on top. A dry run sets I0F_OUT
(where the files go) and I0F_WT (the checkout fill-brief runs in, which may then be at another
commit than the base: --paths-at still reads the base)."""
import json, os, re, subprocess, sys

S = '<scratch>'
P6 = f'{S}/p6'
D = f'{P6}/i0-words-fix'
CHECKOUT = '/home/user/sineobex'
OUT = os.environ.get('I0F_OUT', D)
WT = os.environ.get('I0F_WT', f'{CHECKOUT}/.claude/worktrees/p6-i0-words-fix')
base = sys.argv[1]
if not re.fullmatch(r'[0-9a-f]{40}', base):
    sys.exit('base must be a full SHA')
head = subprocess.run(['git', '-C', WT, 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
dirty = subprocess.run(['git', '-C', WT, 'status', '--short'], capture_output=True, text=True, check=True).stdout.strip()
if (head != base and 'I0F_WT' not in os.environ) or dirty:
    sys.exit(f'{WT} is not a clean checkout of {base}')
LOCK = f'{S}/ci.lock'
short = base[:7]
DB_PREFIX = 'ver_i0wordsfix_'

unit = {
    'PHASE': '6', 'DESIGN': 'docs/design/phase-6-orders-inventory-alerts.md', 'UNIT': 'i0-words-fix',
    'CHECKOUT': CHECKOUT, 'WT': WT, 'BRANCH': 'p6/i0-words-fix', 'BASE': base,
    'BASE_DESC': "the PR branch's head as pushed (`de23687`) with I0-words' 11 commits cherry-picked on "
                 "top, unchanged",
    'BACKUP': 'claude/p6-wip-i0-words-fix', 'LOCK': LOCK, 'WORK': P6,
    'PLAN_DIR': 'docs/plan/phase-6-orders-inventory-alerts',
    'TRAILER': 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n'
               '  Claude-Session: https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC',
}

checks = (open(f'{D}/verify-checks.md', encoding='utf-8').read()
          .replace('{{WORK}}', P6).replace('{{DB_PREFIX}}', DB_PREFIX).rstrip('\n'))
left = set(re.findall(r'\{\{\w+\}\}', checks)) - {'{{HEAD}}'}
if left:
    sys.exit(f'verify-checks.md: unfilled {sorted(left)}')
verify = {
    'PHASE': '6', 'CHECKOUT': CHECKOUT, 'LOCK': LOCK, 'UNIT_NAME': 'I0-words',
    'BUILT': "- one rule for the portal's tables, in `apps/portal/src/components/SideBySide.tsx` and "
             "`SideBySide.module.css`: `STACKED_TABLE`, `stackedTable(800 | 1024 | 1280)`, `FREE_TEXT` "
             "and `WHOLE_VALUE`. In columns a cell wraps at spaces only, free text anywhere, and a short "
             "value stays on one line; a table stacks below 640 px, or below a width chosen by hand "
             "for its columns;\n"
             "- eleven tables put on it: the duplicates queue and a pair, the co-sign and attestation "
             "queues (one component), Notes not complete, Team members and a member's history, Phones, "
             "Patients' results, and on a patient's page the allergies, the chart history "
             "(`FieldHistory`) and the Flags history;\n"
             "- the checks `tableWordsSplit` and `expectTableWords`, and the spaced runs of "
             "`expectReflowWithSpacing`, in `apps/portal/e2e/helpers.ts`, with a case for each table "
             "with long names.",
    'REVIEWS': f"review A, `{P6}/review-i0-words/review-a.md`, with its probes in `probes-a/` beside it; "
               f"and review B, `{P6}/review-i0-words/review-b.md`, with its probes in `probes-b/`. Both "
               "read I0-words at `3fe7949`, against its base `24ceb45`",
    'SINCE': "The coordinator cherry-picked I0-words' 11 commits unchanged onto the PR head as pushed "
             "(`de23687`: I1b's second and third fix rounds and IF-keep, which touched no portal file), "
             f"as `{short}`, whose `apps/portal` is `3fe7949`'s. The round, I0-words-fix, takes both "
             "reviews' findings as six cards. Its C2 replaces the widths I0-words chose by hand with a "
             "decision each table makes in the page: columns where every word fits, stacked where "
             "they don't, a stacked cell breaking only a word wider than its line.",
    'BASE': base,
    'FIX_BRIEF': f'`{D}/brief.md`',
    'FIX_REPORT': f'`{P6}/reports/i0-words-fix.md`',
    'CHECKS': checks,
    'SUITES': "the portal's unit tests (`pnpm -s --filter @sineobex/portal test`); then, with the head's "
              "portal built (`pnpm --filter @sineobex/portal build`) and `tools/e2e-db.sh` run first, "
              "each of the portal's end-to-end specs on the repository's stack, under the lock, in the "
              "desktop project and, for a spec with `@responsive` cases, the `narrow` project: "
              "`a11y.spec.ts`, `admin.spec.ts`, `attestation.spec.ts`, `corrections.spec.ts`, "
              "`duplicates.spec.ts`, `encounters.spec.ts`, `id-card.spec.ts`, `note-types.spec.ts`, "
              "`patient-flags.spec.ts`, `patients.spec.ts`, `phones.spec.ts`, `presets.spec.ts`, "
              "`presets-pages.spec.ts` and `problems.spec.ts`",
    'WTNAME': 'p6-i0-words-fix-ver', 'DB_PREFIX': DB_PREFIX, 'OUT': f'{P6}/verify-i0-words-fix',
}

os.makedirs(OUT, exist_ok=True)
json.dump(unit, open(f'{OUT}/values.json', 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
json.dump(verify, open(f'{OUT}/verify-values.json', 'w', encoding='utf-8'), indent=2, ensure_ascii=False)


def fill(args):
    r = subprocess.run(['node', 'tools/fill-brief.mjs', *args], cwd=WT, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'fill-brief {args}: {r.stdout}{r.stderr}')
    if r.stderr.strip():
        print(r.stderr.strip())


fill([f'{OUT}/values.json', 'docs/plan/templates/unit-brief.md', f'{D}/fix-part.md', '--paths-at', base,
      '--out', f'{OUT}/brief.md'])
fill([f'{OUT}/verify-values.json', 'docs/plan/templates/verify.md', '--leave', 'HEAD,RANGE',
      '--out', f'{OUT}/verify.md'])

brief = open(f'{OUT}/brief.md', encoding='utf-8').read()
ver = open(f'{OUT}/verify.md', encoding='utf-8').read()
for name, text, allowed in [('brief', brief, set()), ('verify', ver, {'{{HEAD}}', '{{RANGE}}'})]:
    left = set(re.findall(r'\{\{\w+\}\}', text)) - allowed
    if left:
        sys.exit(f'{name}: unfilled {sorted(left)}')
    if '⟦' in text:
        sys.exit(f'{name}: a drafted passage is left')

build_schema = {
    'type': 'object',
    'properties': {
        'reportPath': {'type': 'string'},
        'head': {'type': 'string', 'description': 'full SHA of the last commit on p6/i0-words-fix'},
        'commits': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'sha': {'type': 'string'}, 'subject': {'type': 'string'}}, 'required': ['sha', 'subject']}},
        'cards': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'id': {'type': 'string'}, 'status': {'type': 'string', 'enum': ['done', 'partial', 'not_done']},
            'summary': {'type': 'string'}, 'tests': {'type': 'string'}, 'bite': {'type': 'string'},
            'departure': {'type': 'string'}}, 'required': ['id', 'status', 'summary']}},
        'checks': {'type': 'string'},
        'howItDecides': {'type': 'string', 'description': "how C2's component decides, for a page's author"},
        'widths': {'type': 'string', 'description': "each table's first-guess width and what its cases measured"},
        'biteScript': {'type': 'string', 'description': "path of C6's script that runs the bites today"},
        'staleDesignLines': {'type': 'array', 'items': {'type': 'string'}},
        'needsOtherUnit': {'type': 'array', 'items': {'type': 'string'}},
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
            'fix': {'type': 'string'}, 'migrationChange': {'type': 'boolean'}},
            'required': ['id', 'title', 'severity', 'path', 'failure', 'fix']}},
        'questions': {'type': 'array', 'items': {'type': 'string'}},
        'sound': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['reportPath', 'findings', 'questions', 'sound'],
}
J = lambda v: json.dumps(v, ensure_ascii=False)
out = [
    'export const meta = {',
    "  name: 'p6-i0-words-fix',",
    "  description: 'Phase 6: I0-words’ fix round (a table draws columns only where its words fit, decided in the page; long words outside tables; the audit log; comments; bites), then one verification',",
    "  phases: [{ title: 'Fix', detail: 'I0-words-fix: the check, fit-or-stack measured in the page, long words outside "
    "tables, the audit log, comments, bites a landing can run' }, { title: 'Verify', detail: 'every page at every width "
    "with both reviews’ data; the decision’s stability; scripts off; the tree, Tab order and axe; the bites' }],",
    '}',
    f'const BASE = {J(base)}',
    f'const BUILD_SCHEMA = {J(build_schema)}',
    f'const VERIFY_SCHEMA = {J(verify_schema)}',
    f'const P_FIX = {J(brief)}',
    f'const P_VERIFY = {J(ver)}',
    "phase('Fix')",
    "const fixed = await agent(P_FIX, { label: 'p6-i0-words-fix', phase: 'Fix', schema: BUILD_SCHEMA })",
    "if (!fixed || !/^[0-9a-f]{40}$/.test(fixed.head || '') || fixed.head === BASE) {",
    "  log('Nothing to verify: the round returned no head past its base')",
    '  return { fixed, verified: null }',
    '}',
    "const open = (fixed.cards || []).filter(c => c.status !== 'done')",
    'if (open.length) {',
    "  log(`Not verified: ${open.length} card(s) not done (${open.map(c => c.id).join(', ')})`)",
    '  return { fixed, verified: null }',
    '}',
    "phase('Verify')",
    "const fill = p => p.split('{{HEAD}}').join(fixed.head).split('{{RANGE}}').join(BASE + '..' + fixed.head)",
    "const verified = await agent(fill(P_VERIFY), { label: 'verify-i0-words-fix', phase: 'Verify', schema: VERIFY_SCHEMA })",
    'return { fixed, verified }',
]
open(f'{OUT}/wf.js', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('wrote', f'{OUT}/wf.js', len(brief), len(ver))
