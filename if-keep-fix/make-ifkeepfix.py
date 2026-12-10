#!/usr/bin/env python3
"""Writes IF-keep-fix's launch: the round's values and brief (the standing part of unit-brief.md and
the coordinator's part, fix-part.md, filled by tools/fill-brief.mjs in the round's new worktree), the
verifier's values and brief (verify.md, its checks from verify-checks.md), and the workflow script
that chains them (the round, then its verification when every card is done).

usage: make-ifkeepfix.py <base: full SHA of the PR head the round starts from>
The worktree .claude/worktrees/p6-if-keep-fix (branch p6/if-keep-fix) must already exist at that SHA.
A dry run sets IFK_OUT (where the files go) and IFK_WT (the checkout fill-brief runs in, which may
then be at another commit than the base: --paths-at still reads the base)."""
import json, os, re, subprocess, sys

S = '<scratch>'
P6 = f'{S}/p6'
D = f'{P6}/if-keep-fix'
CHECKOUT = '/home/user/sineobex'
OUT = os.environ.get('IFK_OUT', D)
WT = os.environ.get('IFK_WT', f'{CHECKOUT}/.claude/worktrees/p6-if-keep-fix')
base = sys.argv[1]
if not re.fullmatch(r'[0-9a-f]{40}', base):
    sys.exit('base must be a full SHA')
head = subprocess.run(['git', '-C', WT, 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
if (head != base and 'IFK_WT' not in os.environ) or subprocess.run(['git', '-C', WT, 'status', '--short'], capture_output=True, text=True,
                                  check=True).stdout.strip():
    sys.exit(f'{WT} is not a clean checkout of {base}')
LOCK = f'{S}/ci.lock'
short = base[:7]

unit = {
    'PHASE': '6', 'DESIGN': 'docs/design/phase-6-orders-inventory-alerts.md', 'UNIT': 'if-keep-fix',
    'CHECKOUT': CHECKOUT, 'WT': WT, 'BRANCH': 'p6/if-keep-fix', 'BASE': base,
    'BASE_DESC': "the PR branch's head as pushed, with IF-keep landed beside I1b's second and third fix rounds",
    'BACKUP': 'claude/p6-wip-if-keep-fix', 'LOCK': LOCK, 'WORK': P6,
    'PLAN_DIR': 'docs/plan/phase-6-orders-inventory-alerts',
    'TRAILER': 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n'
               '  Claude-Session: https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC',
}

checks = open(f'{D}/verify-checks.md', encoding='utf-8').read().replace('{{WORK}}', P6).rstrip('\n')
left = re.findall(r'\{\{\w+\}\}', checks)
if left:
    sys.exit(f'verify-checks.md: unfilled {sorted(set(left))}')
verify = {
    'PHASE': '6', 'CHECKOUT': CHECKOUT, 'LOCK': LOCK, 'UNIT_NAME': 'IF-keep',
    'BUILT': "- keys on the rows of the app's lists that a line or a row can go in above, across 32 files "
             "under `apps/mobile/lib/features/`, so a control keeps its focus, and TalkBack's;\n"
             "- the check `expectRowsKeyed` in `apps/mobile/test/helpers/app_harness.dart`, called from "
             "`expectGuidelines`, with its one exemption (`_leftUnkeyed`);\n"
             "- Needs attention's list finding a card by its key (`findItemIndexCallback`);\n"
             "- Home's tiles kept alive and keyed by their role;\n"
             "- the key on `pumpField`'s row (`apps/mobile/test/features/forms/forms_test_helpers.dart`), and "
             "Home in `tab_order_test.dart` at 200% text.",
    'REVIEWS': f"IF-keep's independent verification, at `035df99`: `{P6}/verify-ifkeep/verify.md`, with its "
               "probes in `probes/`, its walks in `walks/`, its mutations in `bites/`, its scans in "
               "`audit/` and its suite runs in `step7/` beside it. IF-keep had no review of its own: the "
               "ring's six rounds and their verifications came before it.",
    'SINCE': f"IF-keep was built from `e4b9c56` to `035df99`, 28 commits (its report, completed by the "
             f"coordinator at the landing, `{P6}/reports/if-keep.md`, and on the branch as "
             "`docs/plan/phase-6-orders-inventory-alerts/reports/if-keep.md`). The verification found five "
             "findings and three questions. The coordinator cherry-picked the 28 commits unchanged onto the "
             f"PR head with I1b's second and third fix rounds, closed F1 (the report's gaps) in the landing's "
             f"documents, and pushed it as `{short}`. This round, IF-keep-fix, takes F2 to F5 and the "
             "question on busy frames (Q2), as its cards C1 to C4. It also takes V3-1 of I1b-fix3's "
             f"verification (`{P6}/verify-i1b-fix3/verify.md`), the phone's words after a removal whose "
             "hand-over the server held nothing of, as C5. Where the text below says the round's "
             "report or brief, it means IF-keep-fix's.",
    'BASE': base,
    'FIX_BRIEF': f'`{D}/brief.md`',
    'FIX_REPORT': f'`{P6}/reports/if-keep-fix.md`',
    'CHECKS': checks,
    'SUITES': "the phone's `test/design/focus_ring_test.dart`, `test/design/tab_round_test.dart`, "
              "`test/design/tab_order_test.dart`, `test/design/row_keys_test.dart`, "
              "`test/features/encounters/referrals_sheet_test.dart`, `test/encounters/referrals_test.dart`, "
              "`test/features/encounters/summary_screen_test.dart`, "
              "`test/features/patients/problem_screen_test.dart`, `test/sync/sync_controller_test.dart`, "
              "`test/sync/sync_scenarios_test.dart`, `test/features/sync_flow_test.dart`, and every other "
              "test file under "
              "`apps/mobile/test` that pumps a screen the round changed",
    'WTNAME': 'p6-if-keep-fix-ver', 'DB_PREFIX': 'ver_ifkeepfix_', 'OUT': f'{P6}/verify-if-keep-fix',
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
        'head': {'type': 'string', 'description': 'full SHA of the last commit on p6/if-keep-fix'},
        'commits': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'sha': {'type': 'string'}, 'subject': {'type': 'string'}}, 'required': ['sha', 'subject']}},
        'cards': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'id': {'type': 'string'}, 'status': {'type': 'string', 'enum': ['done', 'partial', 'not_done']},
            'summary': {'type': 'string'}, 'tests': {'type': 'string'}, 'bite': {'type': 'string'},
            'departure': {'type': 'string'}}, 'required': ['id', 'status', 'summary']}},
        'checks': {'type': 'string'},
        'busyTable': {'type': 'string', 'description': "C4's table of the busy sites, if the report could not hold it"},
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
    "  name: 'p6-if-keep-fix',",
    "  description: 'Phase 6: IF-keep’s fix round (F2 to F5, the busy frames, and V3-1’s words after a removal), then one verification, one after the other',",
    "  phases: [{ title: 'Fix', detail: 'IF-keep-fix: the Referrals sheet keyed, the focus after a status move, the "
    "ring and a row its list has not laid out, the busy frames, the words after a removal' }, { title: 'Verify', detail: 'each card by "
    "other means than its tests; the walks, the semantics probes and the earlier bites' }],",
    '}',
    f'const BASE = {J(base)}',
    f'const BUILD_SCHEMA = {J(build_schema)}',
    f'const VERIFY_SCHEMA = {J(verify_schema)}',
    f'const P_FIX = {J(brief)}',
    f'const P_VERIFY = {J(ver)}',
    "phase('Fix')",
    "const fixed = await agent(P_FIX, { label: 'p6-if-keep-fix', phase: 'Fix', schema: BUILD_SCHEMA })",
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
    "const verified = await agent(fill(P_VERIFY), { label: 'verify-if-keep-fix', phase: 'Verify', schema: VERIFY_SCHEMA })",
    'return { fixed, verified }',
]
open(f'{OUT}/wf.js', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('wrote', f'{OUT}/wf.js', len(brief), len(ver))
