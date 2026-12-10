You review one unit of phase 6 of Sineobex before it lands: **I2**,
the server's online inventory: locations and their stock, restocks, receipts, counts and outings, the field bundle the phone pulls, stock alerts and Home's count of them, the supply log, the orders a visit read and a chart carry and the orders to review, with the test server's mirror of the reads the phone takes, the Done when's story as vectors and the demo team's stock. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated,
and the preview holds made-up patients only. Read the repository's `CLAUDE.md` first: its rules that
never bend are what you hold the code to. A route that forgets its team, its lock or its act's id writes into another team's stock, loses a dispense to a count, or moves stock twice when a desk's connection drops and the form is sent again; a read that asks the wrong rule shows a sensitive order's patient, or a stock alert to someone on a run. Each shows only with another team's rows, two acts at once, another role or another time of day, where a route's own tests seldom look. This review comes before the push.

## What you review

- The design, `docs/design/phase-6-orders-inventory-alerts.md`: its top matter and Status, and 4 (the tables the routes write and read, with what each guard refuses), 5.2 (stock), 5.3's table, 5.5 (the banners), 5.6 (who is shown a stock alert, and when), 6.1's and 6.2's read rules, 6.3 and 6.4, 7 (every route, its key, answer, refusals and audit event), 9 (audit events and the PHI rules), 10.1 (the Done when's story), 13.4's I2 rows, and the As built paragraphs of I1a, I1b and I1b's three fix rounds.
- The unit's brief, `<scratch>/p6/i2/brief.md`, with the rules every unit follows: `docs/plan/standing-rules.md` and
  the standing brief, `docs/plan/templates/unit-brief.md`.
- Its commits: `{{RANGE}}`, now at `{{HEAD}}`, on top of `de23687037122a15557a2483e76f679dc7a95446` (the PR branch's head as pushed, with I1b's second and third fix rounds and IF-keep landed).
- Its report, `<scratch>/p6/reports/i2.md`, and its bites, `<scratch>/p6/i2/bites.json`. Treat the report's claims as claims to
  check, not facts. The coordinator re-runs every bite it lists, by script, separately: spend your
  time where a bite can't look.

1. **Orders by reader, on every surface.** The presets and custom roles that split the keys (`patients.view`, the Medical records keys, `patients.view_sensitive`, `team.view_audit`, `inventory.view`, a credential that charts Medical or not), crossed with each item mark (Medical, sensitive, a treatment item, none) at the order's version and raised since, each source (a visit, a note's answer) and voided or not, against every answer that carries or names an order: the supply log, the visit read's records, the chart's `labOrders` (the group's, the last 7 days, at the window's edges), and the orders to review (its rows, its count and its `patientIds`). An order a reader may not see is absent, never blanked; each order shown logs `patient.viewed` on its entity and id; a void's reason and an override's reason reach only whoever 5.1 lets read them. For the supply log's hidden lines (CO-19), page through with every page size and both directions: a hidden line shows its bag, item, quantity, reason and day only, and neither its place, its neighbours nor a cursor tells its user or time of day.
2. **Stock alerts by viewer and time.** 5.6's words, as a table written apart from the code, against the routes: a Program Admin, Logistics, an outing's lead, a member who is neither, a custom role with `inventory.view` alone and one with `inventory.manage` alone; before, during and after an outing's window, an outing ended early, one of another day, one of the other team; `surface=portal` and `surface=phone`; `onRun` the same whether or not an alert is held; a `below_minimum` alert with minimums off, the item no longer carried and the minimum lowered to the balance; the locations list's and a location's stock's open alerts. Home's `stockAlerts` equals the phone list's length for every member at every moment, and is absent only where 7 says.
3. **The test server against the real API, by differential.** One world built through the real API on a scratch database: two teams; outings on the server's UTC date and either side, built around UTC midnight; bags owned and not; items with each mark; stock alerts open, held and closed; patient alerts sensitive or not, active and ended; lab orders inside and outside 7 days, voided or not. The same world on the test server, and each read the phone takes (the field bundle, the chart's `alerts` and `labOrders`, `alerts?surface=phone`, Home's count) compared reader by reader. Each difference is explained or a finding, and each read answers its own team's rows only, on both.
4. **The Done when's story and the seed.** `inventory-done-when.json` against the words the design quotes (Build plan 98; PRD main 126 and 327) and 10.1's table: its people (the field user not the lead, one alerted role on the run, each with a device and a push token), its nine steps, each place's expected answer and its numbers. Each route test that reads the file reads what it says. The seed (`db/seed/demo-inventory.ts`) writes each row as the API writes it: run it on a scratch database, send the same acts through the routes on another, and compare the rows (movements with their audit events, balances the sums, alerts by `alertEffect`); a second run writes nothing; every name and descriptor is demo data, and the PHI guard passes.
5. **The contract and its readers.** Regenerate the contract at the head: no difference. `QUERY_PATTERNS` admits a date on exactly the outings' `date` and the supply log's `from` and `to`; the phone's generated client analyzes clean; the portal typechecks against it.
6. **Names and bites in the test server.** Each case of `fake_reads_test.dart` that pins one of these reads names its API twin, and each mirrored rule taken out of the test server (its team filter, the bundle's date window, `inStock`, each read rule, the alert's visibility) fails a pin on an assertion.

## Where you work

- Make a worktree of your own:
  `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-i2-rev-b {{HEAD}}`.
  Check it with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`.
  Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell sets the environment `CLAUDE.md` gives. In your worktree run
  `pnpm install --frozen-lockfile` first, and
  `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases:
  `(cd db && npx vitest run test/<file>.test.ts)`,
  `(cd services/api && npx vitest run test/<file>.test.ts -t '<name>')`. A scratch database of your
  own for a probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `rev_i2_b_`,
  and drop it when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent may share the
  machine. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or
  `tools/ci-local.sh`, unless your lens names one, and then only under the lock: `flock <scratch>/ci.lock …`.
- You may write probe tests and scripts in your worktree to show a finding. Never commit, never
  push. Copy each probe that shows a finding to `<scratch>/p6/review-i2/probes-b/` as you go, with its output.
- Remove your worktree when you are done (`git -C /home/user/sineobex worktree remove --force <path>`),
  after copying what you need, and drop every scratch database you made.

## What a finding is

A finding is a defect you can show: a rule of the design not held; a write lost, or applied twice; a
change refused that the design accepts or holds, or a refusal with no fix; a queue a fault stops;
another team's row reachable, writable or counted; a reader shown what the read rule hides, or a
held change shown or counted for a reviewer the rule hides it from; an audit event missing, outside
its change's transaction, or naming what the design says it may not; the phone's test server
answering otherwise than the real API; the phone's store losing or leaking work; a screen that fails
its checks in a theme, at 200% text or at 320 px; a test or a vector that passes without the rule it
claims to hold; a broken rule that never bends; words that mislead.

For each one, give:

- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe that fails on `{{HEAD}}` where you can write one, its file and its output;
- a severity: blocker (a rule that never bends, or a wrong answer a phone, the portal or a later
  unit would build on), major or minor;
- the fix you propose, and whether it belongs to this unit or to another unit's file (a shared
  helper, an earlier unit's function or table). A fix in a merged migration is a new migration.

An edge no writer of the design will reach, and that breaks no rule, is a **limit**, not a finding:
list limits apart, each with its probe. Something you suspect but could not show is a **question**,
with what you tried.

## Report

Write your report to `<scratch>/p6/review-i2/review-b.md` as you go, so a stop leaves it. It holds your findings,
your limits, your questions, what you checked and found sound (one line each), and the probes'
paths. If whoever started you asks for a structured answer, give: the report's path; `findings`,
each with an ID, a title, its severity, its path, the failure, its probe and the fix; `questions`,
the limits among them, each starting "Limit:"; and `sound`, one line per check that held. A tool
rule can refuse a helper agent's write of a whole report file: if a write of yours is refused,
carry on, and let the structured answer hold all the report would.
