#!/usr/bin/env python3
"""Writes I2's launch: the brief's values, the two reviews' values, the three briefs (by
tools/fill-brief.mjs, run in the unit's new worktree so it reads the landed head's templates and
unit part) and the workflow script that chains them (build, then review A, then review B).

usage: make-i2.py <base: full SHA of the PR head I2 starts from>
The worktree .claude/worktrees/p6-i2 (branch p6/i2) must already exist at that SHA."""
import json, os, re, subprocess, sys

S = '<scratch>'
P6 = f'{S}/p6'
CHECKOUT = '/home/user/sineobex'
# A dry run writes elsewhere and fills from another checkout: I2_OUT and I2_WT.
OUT = os.environ.get('I2_OUT', f'{P6}/i2')
D = f'{P6}/i2'
WT = os.environ.get('I2_WT', f'{CHECKOUT}/.claude/worktrees/p6-i2')
base = sys.argv[1]
if not re.fullmatch(r'[0-9a-f]{40}', base):
    sys.exit('base must be a full SHA')
head = subprocess.run(['git', '-C', WT, 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
if head != base or subprocess.run(['git', '-C', WT, 'status', '--short'], capture_output=True, text=True,
                                  check=True).stdout.strip():
    sys.exit(f'{WT} is not a clean checkout of {base}')
BASE_DESC = "the PR branch's head as pushed, with I1b's second and third fix rounds and IF-keep landed"
DESIGN = 'docs/design/phase-6-orders-inventory-alerts.md'
LOCK = f'{S}/ci.lock'

unit = {
    'PHASE': '6', 'DESIGN': DESIGN, 'UNIT': 'i2', 'CHECKOUT': CHECKOUT, 'WT': WT, 'BRANCH': 'p6/i2',
    'BASE': base, 'BASE_DESC': BASE_DESC, 'BACKUP': 'claude/p6-wip-i2', 'LOCK': LOCK, 'WORK': P6,
    'PLAN_DIR': 'docs/plan/phase-6-orders-inventory-alerts',
    'TRAILER': 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n'
               '  Claude-Session: https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC',
}

common = {
    'PHASE': '6', 'DESIGN': DESIGN, 'CHECKOUT': CHECKOUT, 'LOCK': LOCK, 'WORK': P6, 'UNIT_NAME': 'I2',
    'UNIT_DESC': "the server's online inventory: locations and their stock, restocks, receipts, counts "
                 "and outings, the field bundle the phone pulls, stock alerts and Home's count of them, "
                 "the supply log, the orders a visit read and a chart carry and the orders to review, "
                 "with the test server's mirror of the reads the phone takes, the Done when's story as "
                 "vectors and the demo team's stock",
    'WHY': "A route that forgets its team, its lock or its act's id writes into another team's stock, "
           "loses a dispense to a count, or moves stock twice when a desk's connection drops and the "
           "form is sent again; a read that asks the wrong rule shows a sensitive order's patient, or "
           "a stock alert to someone on a run. Each shows only with another team's rows, two acts at "
           "once, another role or another time of day, where a route's own tests seldom look.",
    'SECTIONS': "4 (the tables the routes write and read, with what each guard refuses), 5.2 (stock), "
                "5.3's table, 5.5 (the banners), 5.6 (who is shown a stock alert, and when), 6.1's and "
                "6.2's read rules, 6.3 and 6.4, 7 (every route, its key, answer, refusals and audit "
                "event), 9 (audit events and the PHI rules), 10.1 (the Done when's story), 13.4's I2 "
                "rows, and the As built paragraphs of I1a, I1b and I1b's three fix rounds",
    'BRIEF': f'`{D}/brief.md`',
    'BUILD_REPORT': f'`{P6}/reports/i2.md`',
    'BITES': f'`{D}/bites.json`',
    'BASE': base, 'BASE_DESC': BASE_DESC, 'OUT': f'{P6}/review-i2',
}

LENS_A = """1. **Each route against section 7.** A table with each row of 7's route table and each line of 13.4's I2 rows: its key (checked by `require` before the route reads anything, the refusal logged in a transaction of its own), its answer, each refusal, its audit event and that event's details as 9 lists them, the team lock as a writer's first statement, and its act's id: where the code holds each and the test that holds it. A rule with no test is a finding, and so is a test that passes for a reason other than its rule.
2. **Counts, restocks and receipts by model.** A model of 4.2's and 5.2's words, written apart from the code: what a set-up, a correction (a line that matches written as 0), a removal of an item no longer carried, a restock from team stock (a `restock_out` and a `restock_in` of one item and quantity sharing a pair), a restock from outside and a receipt each give in movements, balances and alert rows. Many random sequences through the real routes, mixed with orders and voids pushed through the real sync route (two phones, outings under way and ended, counts between an order and its void), with every balance, movement, alert row and audit event compared with the model after each step. No valid act may meet a guard (a class 23 refusal or 42501). Then the races, each on two connections: a dispense committed while a count waits for the lock (the line ends at the count, as 13.4 says); two counts of one location; a set-up of one bag by two people (one gets `already_set_up`); a restock and a count of the same line. Nothing lost, nothing moved twice, never a second open alert.
3. **Acts' ids.** Each write sent twice with its id answers what its rows hold and writes nothing more (no second movement, alert row or audit event), also when another act came between; the same id sent with another body, another kind of act or from the other team is 409 `id_taken`; an outing's id alike.
4. **Outings and the field bundle.** Every refusal of 7 (`bag_taken`, `bag_archived`, `team_size`, `lead_not_member`, `member_not_field`, `already_ended`); one to three members with the lead among them; who may end an outing (`routes.manage`, or its own lead with `routes.view`, and no other lead); the bundle's outings on the server's UTC date and a day either side, with the server's clock set just before and just after UTC midnight; no number anywhere in the bundle's answer; a role with neither key refused.
5. **Audit and patient details.** Every event in its route's transaction (force the audit insert to fail and see nothing written); each event's details as 9 lists them and nothing more (a correction never its reason, a stock alert's event never its item or bag, the orders to review never a reason); `inventory.log_viewed` naming every patient whose visit the page showed and none it didn't, across pages; every logged read refused when its event can't be written; no patient ID or item name in a path, query or log line (read the request log of a probe run), and a date only on the paths 7 names.
6. **The team in the SQL.** On the connection that bypasses row-level security, with two teams' data that share item and bag names (bags, outings, movements, alerts, orders, patient alerts, locations, members), every new read and write by id names its team: another team's row is absent, refused or untouched. Take the team out of each query, one at a time, and see its bypass case fail.
7. **What no bite looks at.** The coordinator re-runs the builder's bites by script. From your table in 1, list the rules no bite takes out, take each out in turn, and run its tests: each must fail on an assertion."""

LENS_B = """1. **Orders by reader, on every surface.** The presets and custom roles that split the keys (`patients.view`, the Medical records keys, `patients.view_sensitive`, `team.view_audit`, `inventory.view`, a credential that charts Medical or not), crossed with each item mark (Medical, sensitive, a treatment item, none) at the order's version and raised since, each source (a visit, a note's answer) and voided or not, against every answer that carries or names an order: the supply log, the visit read's records, the chart's `labOrders` (the group's, the last 7 days, at the window's edges), and the orders to review (its rows, its count and its `patientIds`). An order a reader may not see is absent, never blanked; each order shown logs `patient.viewed` on its entity and id; a void's reason and an override's reason reach only whoever 5.1 lets read them. For the supply log's hidden lines (CO-19), page through with every page size and both directions: a hidden line shows its bag, item, quantity, reason and day only, and neither its place, its neighbours nor a cursor tells its user or time of day.
2. **Stock alerts by viewer and time.** 5.6's words, as a table written apart from the code, against the routes: a Program Admin, Logistics, an outing's lead, a member who is neither, a custom role with `inventory.view` alone and one with `inventory.manage` alone; before, during and after an outing's window, an outing ended early, one of another day, one of the other team; `surface=portal` and `surface=phone`; `onRun` the same whether or not an alert is held; a `below_minimum` alert with minimums off, the item no longer carried and the minimum lowered to the balance; the locations list's and a location's stock's open alerts. Home's `stockAlerts` equals the phone list's length for every member at every moment, and is absent only where 7 says.
3. **The test server against the real API, by differential.** One world built through the real API on a scratch database: two teams; outings on the server's UTC date and either side, built around UTC midnight; bags owned and not; items with each mark; stock alerts open, held and closed; patient alerts sensitive or not, active and ended; lab orders inside and outside 7 days, voided or not. The same world on the test server, and each read the phone takes (the field bundle, the chart's `alerts` and `labOrders`, `alerts?surface=phone`, Home's count) compared reader by reader. Each difference is explained or a finding, and each read answers its own team's rows only, on both.
4. **The Done when's story and the seed.** `inventory-done-when.json` against the words the design quotes (Build plan 98; PRD main 126 and 327) and 10.1's table: its people (the field user not the lead, one alerted role on the run, each with a device and a push token), its nine steps, each place's expected answer and its numbers. Each route test that reads the file reads what it says. The seed (`db/seed/demo-inventory.ts`) writes each row as the API writes it: run it on a scratch database, send the same acts through the routes on another, and compare the rows (movements with their audit events, balances the sums, alerts by `alertEffect`); a second run writes nothing; every name and descriptor is demo data, and the PHI guard passes.
5. **The contract and its readers.** Regenerate the contract at the head: no difference. `QUERY_PATTERNS` admits a date on exactly the outings' `date` and the supply log's `from` and `to`; the phone's generated client analyzes clean; the portal typechecks against it.
6. **Names and bites in the test server.** Each case of `fake_reads_test.dart` that pins one of these reads names its API twin, and each mirrored rule taken out of the test server (its team filter, the bundle's date window, `inStock`, each read rule, the alert's visibility) fails a pin on an assertion."""

reviews = {
    'a': {'WTNAME': 'p6-i2-rev-a', 'DB_PREFIX': 'rev_i2_a_', 'PROBES': 'probes-a', 'REPORT': 'review-a.md',
          'LENS': LENS_A},
    'b': {'WTNAME': 'p6-i2-rev-b', 'DB_PREFIX': 'rev_i2_b_', 'PROBES': 'probes-b', 'REPORT': 'review-b.md',
          'LENS': LENS_B},
}

os.makedirs(OUT, exist_ok=True)
json.dump(unit, open(f'{OUT}/values.json', 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
for k, v in reviews.items():
    json.dump({**common, **v}, open(f'{OUT}/review-{k}-values.json', 'w', encoding='utf-8'), indent=2,
              ensure_ascii=False)


def fill(args):
    r = subprocess.run(['node', 'tools/fill-brief.mjs', *args], cwd=WT, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'fill-brief {args}: {r.stdout}{r.stderr}')


fill([f'{OUT}/values.json', 'docs/plan/templates/unit-brief.md',
      'docs/plan/phase-6-orders-inventory-alerts/units/i2.md', '--paths-at', base, '--out', f'{OUT}/brief.md'])
for k in reviews:
    fill([f'{OUT}/review-{k}-values.json', 'docs/plan/templates/review.md', '--leave', 'HEAD,RANGE',
          '--out', f'{OUT}/review-{k}.md'])

brief = open(f'{OUT}/brief.md', encoding='utf-8').read()
rev = {k: open(f'{OUT}/review-{k}.md', encoding='utf-8').read() for k in reviews}
for name, text in [('brief', brief), *rev.items()]:
    left = set(re.findall(r'\{\{\w+\}\}', text)) - ({'{{HEAD}}', '{{RANGE}}'} if name in reviews else set())
    if left:
        sys.exit(f'{name}: unfilled {sorted(left)}')
    if '⟦' in text:
        sys.exit(f'{name}: a drafted passage is left')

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
            'fix': {'type': 'string'},
            'fixOwner': {'type': 'string', 'description': 'I2, or the unit or helper whose file the fix is in'}},
            'required': ['id', 'title', 'severity', 'path', 'failure', 'fix']}},
        'questions': {'type': 'array', 'items': {'type': 'string'}},
        'sound': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['reportPath', 'findings', 'questions', 'sound'],
}
J = lambda v: json.dumps(v, ensure_ascii=False)
out = [
    'export const meta = {',
    "  name: 'p6-i2',",
    "  description: 'Phase 6 wave 5: I2 (the inventory routes and reads), then two reviews, one after the other',",
    "  phases: [{ title: 'Build', detail: 'I2: locations, stock, restocks, counts, outings, the field bundle, "
    "stock alerts, the supply log, orders read, the test server reads, the Done when vectors, the seed' }, "
    "{ title: 'Review', detail: 'A: the routes, counts by model, act ids, audit, the team; B: by reader, "
    "alerts by viewer, the test server by differential, the story and the seed' }],",
    '}',
    f'const BASE = {J(base)}',
    f'const BUILD_SCHEMA = {J(build_schema)}',
    f'const REVIEW_SCHEMA = {J(review_schema)}',
    f'const P_BUILD = {J(brief)}',
    f"const P_REV_A = {J(rev['a'])}",
    f"const P_REV_B = {J(rev['b'])}",
    "phase('Build')",
    "const built = await agent(P_BUILD, { label: 'p6-i2', phase: 'Build', schema: BUILD_SCHEMA })",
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
    "const a = await agent(fill(P_REV_A), { label: 'review-i2-a', phase: 'Review', schema: REVIEW_SCHEMA })",
    "const b = await agent(fill(P_REV_B), { label: 'review-i2-b', phase: 'Review', schema: REVIEW_SCHEMA })",
    'return { built, a, b }',
]
open(f'{OUT}/wf.js', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('wrote', f'{OUT}/wf.js', len(brief), len(rev['a']), len(rev['b']))
