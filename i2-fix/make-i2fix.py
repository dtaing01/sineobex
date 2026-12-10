#!/usr/bin/env python3
"""Writes I2-fix's launch: the round's values and brief (the standing part of unit-brief.md and the
coordinator's part, fix-part.md, filled by tools/fill-brief.mjs in I2's worktree), the verifier's
values and brief (verify.md, its checks from verify-checks.md), and the workflow script that chains
them (the round, then its verification when every card is done).

usage: make-i2fix.py <base: full SHA the round starts from>
The worktree .claude/worktrees/p6-i2 (branch p6/i2) must be a clean checkout of that SHA: I2's head
as its two reviews read it."""
import json, os, re, subprocess, sys

S = '<scratch>'
P6 = f'{S}/p6'
D = f'{P6}/i2-fix'
CHECKOUT = '/home/user/sineobex'
OUT = os.environ.get('I2F_OUT', D)
WT = f'{CHECKOUT}/.claude/worktrees/p6-i2'
base = sys.argv[1]
if not re.fullmatch(r'[0-9a-f]{40}', base):
    sys.exit('base must be a full SHA')
head = subprocess.run(['git', '-C', WT, 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
dirty = subprocess.run(['git', '-C', WT, 'status', '--short'], capture_output=True, text=True, check=True).stdout.strip()
if head != base or dirty:
    sys.exit(f'{WT} is not a clean checkout of {base}')
LOCK = f'{S}/ci.lock'
DB_PREFIX = 'ver_i2fix_'

unit = {
    'PHASE': '6', 'DESIGN': 'docs/design/phase-6-orders-inventory-alerts.md', 'UNIT': 'i2-fix',
    'CHECKOUT': CHECKOUT, 'WT': WT, 'BRANCH': 'p6/i2', 'BASE': base,
    'BASE_DESC': "I2's head as its two reviews read it: its 36 commits on the PR head as pushed (`de23687`)",
    'BACKUP': 'claude/p6-wip-i2-fix', 'LOCK': LOCK, 'WORK': P6,
    'PLAN_DIR': 'docs/plan/phase-6-orders-inventory-alerts',
    'TRAILER': 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n'
               '  Claude-Session: https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC',
}

checks = (open(f'{D}/verify-checks.md', encoding='utf-8').read()
          .replace('{{WORK}}', P6).replace('{{DB_PREFIX}}', DB_PREFIX).replace('{{BASE}}', base[:7])
          .rstrip('\n'))
left = set(re.findall(r'\{\{\w+\}\}', checks)) - {'{{HEAD}}'}
if left:
    sys.exit(f'verify-checks.md: unfilled {sorted(left)}')
verify = {
    'PHASE': '6', 'CHECKOUT': CHECKOUT, 'LOCK': LOCK, 'UNIT_NAME': 'I2',
    'BUILT': "- the inventory routes: the locations list and a bag's owner, a location's stock and the "
             "supply log, restock and receipt, counts and Not carried, the outings with their end "
             "(`services/api/src/inventory/`, `services/api/src/routes/inventory.ts`);\n"
             "- the field bundle, the stock alerts on the portal and a phone, and Home's count of them;\n"
             "- the orders at a visit, a chart's alerts and lab orders, and the orders to review "
             "(`services/api/src/orders/reads.ts`, `services/api/src/patients/charts.ts`);\n"
             "- the test server's mirror of those reads (`apps/mobile/test/sync/fake_server.dart`), the "
             "permission rows and the contract;\n"
             "- the Done when's story (`packages/contract/test-vectors/inventory-done-when.json`) and "
             "the demo team's stock (`db/seed/demo-inventory.ts`).",
    'REVIEWS': f"review A, `{P6}/review-i2/review-a.md`, with its probes and mutation runner in "
               f"`probes-a/` beside it; and review B, `{P6}/review-i2/review-b.md`, with its probes, "
               "its differential's files and its story walk in `probes-b/`. Both read I2 at "
               f"`{base[:7]}`, against its base `de23687`",
    'SINCE': "Nothing changed on the branch between the reviews and the round. The coordinator took "
             "the five findings of review A and the two of review B as cards F1 to F7, made review B's "
             "limit L-1 (an alert's minute telling a sensitive dispense's) card F8, and added F9, three "
             "small things from I2's report.",
    'BASE': base,
    'FIX_BRIEF': f'`{D}/brief.md`',
    'FIX_REPORT': f'`{P6}/reports/i2-fix.md`',
    'CHECKS': checks,
    'SUITES': "the API's `inventory-locations`, `inventory-stock`, `inventory-alerts`, "
              "`inventory-counts`, `inventory-restock`, `inventory-outings`, `inventory-field-bundle`, "
              "`inventory-movements`, `inventory-rules`, `orders-review`, `orders-visit-read`, "
              "`chart-alerts`, `me-counts-stock`, `encounters-counts` and `permissions` "
              "(`cd services/api && pnpm -s vitest run test/<file>.test.ts`); the database's "
              "`demo-inventory` and `demo-flags` (`cd db && pnpm -s vitest run test/<file>.test.ts`); "
              "the contract package's tests (`pnpm -s --filter @sineobex/contract test`); the phone's "
              "`test/sync/fake_reads_test.dart`, `test/sync/fake_parity_test.dart` and "
              "`test/inventory/rules_test.dart`, then `flutter analyze --fatal-infos`; and "
              "`node tools/decisions-check.mjs` and `node tools/phi-guard.mjs`",
    'WTNAME': 'p6-i2-fix-ver', 'DB_PREFIX': DB_PREFIX, 'OUT': f'{P6}/verify-i2-fix',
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

build_schema = {
    'type': 'object',
    'properties': {
        'reportPath': {'type': 'string'},
        'head': {'type': 'string', 'description': 'full SHA of the last commit on p6/i2'},
        'commits': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'sha': {'type': 'string'}, 'subject': {'type': 'string'}}, 'required': ['sha', 'subject']}},
        'cards': {'type': 'array', 'items': {'type': 'object', 'properties': {
            'id': {'type': 'string'}, 'status': {'type': 'string', 'enum': ['done', 'partial', 'not_done']},
            'summary': {'type': 'string'}, 'tests': {'type': 'string'}, 'bite': {'type': 'string'},
            'departure': {'type': 'string'}}, 'required': ['id', 'status', 'summary']}},
        'checks': {'type': 'string'},
        'findingsTable': {'type': 'array', 'items': {'type': 'string'},
                          'description': 'one line per review finding and question: what closed it, or why it stays'},
        'staleDesignLines': {'type': 'array', 'items': {'type': 'string'}},
        'needsOtherUnit': {'type': 'array', 'items': {'type': 'string'}},
        'openQuestions': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['reportPath', 'head', 'commits', 'cards', 'checks', 'findingsTable', 'openQuestions'],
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
    "  name: 'p6-i2-fix',",
    "  description: 'Phase 6: I2’s fix round (the team in two reads, an owner change that changes nothing, the seed’s inserts, two read rules, the story, an alert by its day for a hidden dispense), then one verification',",
    "  phases: [{ title: 'Fix', detail: 'I2-fix: cards F1 to F9 from I2’s two reviews and its report' }, "
    "{ title: 'Verify', detail: 'the alert by its day on every surface and reader, the differential, the owner, the seed, "
    "the mutations, the story, the bites' }],",
    '}',
    f'const BASE = {J(base)}',
    f'const BUILD_SCHEMA = {J(build_schema)}',
    f'const VERIFY_SCHEMA = {J(verify_schema)}',
    f'const P_FIX = {J(brief)}',
    f'const P_VERIFY = {J(ver)}',
    "phase('Fix')",
    "const fixed = await agent(P_FIX, { label: 'p6-i2-fix', phase: 'Fix', schema: BUILD_SCHEMA })",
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
    "const verified = await agent(fill(P_VERIFY), { label: 'verify-i2-fix', phase: 'Verify', schema: VERIFY_SCHEMA })",
    'return { fixed, verified }',
]
open(f'{OUT}/wf.js', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('wrote', f'{OUT}/wf.js', len(brief), len(ver))
