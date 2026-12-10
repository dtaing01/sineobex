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

1. **Each route against section 7.** A table with each row of 7's route table and each line of 13.4's I2 rows: its key (checked by `require` before the route reads anything, the refusal logged in a transaction of its own), its answer, each refusal, its audit event and that event's details as 9 lists them, the team lock as a writer's first statement, and its act's id: where the code holds each and the test that holds it. A rule with no test is a finding, and so is a test that passes for a reason other than its rule.
2. **Counts, restocks and receipts by model.** A model of 4.2's and 5.2's words, written apart from the code: what a set-up, a correction (a line that matches written as 0), a removal of an item no longer carried, a restock from team stock (a `restock_out` and a `restock_in` of one item and quantity sharing a pair), a restock from outside and a receipt each give in movements, balances and alert rows. Many random sequences through the real routes, mixed with orders and voids pushed through the real sync route (two phones, outings under way and ended, counts between an order and its void), with every balance, movement, alert row and audit event compared with the model after each step. No valid act may meet a guard (a class 23 refusal or 42501). Then the races, each on two connections: a dispense committed while a count waits for the lock (the line ends at the count, as 13.4 says); two counts of one location; a set-up of one bag by two people (one gets `already_set_up`); a restock and a count of the same line. Nothing lost, nothing moved twice, never a second open alert.
3. **Acts' ids.** Each write sent twice with its id answers what its rows hold and writes nothing more (no second movement, alert row or audit event), also when another act came between; the same id sent with another body, another kind of act or from the other team is 409 `id_taken`; an outing's id alike.
4. **Outings and the field bundle.** Every refusal of 7 (`bag_taken`, `bag_archived`, `team_size`, `lead_not_member`, `member_not_field`, `already_ended`); one to three members with the lead among them; who may end an outing (`routes.manage`, or its own lead with `routes.view`, and no other lead); the bundle's outings on the server's UTC date and a day either side, with the server's clock set just before and just after UTC midnight; no number anywhere in the bundle's answer; a role with neither key refused.
5. **Audit and patient details.** Every event in its route's transaction (force the audit insert to fail and see nothing written); each event's details as 9 lists them and nothing more (a correction never its reason, a stock alert's event never its item or bag, the orders to review never a reason); `inventory.log_viewed` naming every patient whose visit the page showed and none it didn't, across pages; every logged read refused when its event can't be written; no patient ID or item name in a path, query or log line (read the request log of a probe run), and a date only on the paths 7 names.
6. **The team in the SQL.** On the connection that bypasses row-level security, with two teams' data that share item and bag names (bags, outings, movements, alerts, orders, patient alerts, locations, members), every new read and write by id names its team: another team's row is absent, refused or untouched. Take the team out of each query, one at a time, and see its bypass case fail.
7. **What no bite looks at.** The coordinator re-runs the builder's bites by script. From your table in 1, list the rules no bite takes out, take each out in turn, and run its tests: each must fail on an assertion.

## Where you work

- Make a worktree of your own:
  `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-i2-rev-a {{HEAD}}`.
  Check it with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`.
  Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell sets the environment `CLAUDE.md` gives. In your worktree run
  `pnpm install --frozen-lockfile` first, and
  `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases:
  `(cd db && npx vitest run test/<file>.test.ts)`,
  `(cd services/api && npx vitest run test/<file>.test.ts -t '<name>')`. A scratch database of your
  own for a probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `rev_i2_a_`,
  and drop it when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent may share the
  machine. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or
  `tools/ci-local.sh`, unless your lens names one, and then only under the lock: `flock <scratch>/ci.lock …`.
- You may write probe tests and scripts in your worktree to show a finding. Never commit, never
  push. Copy each probe that shows a finding to `<scratch>/p6/review-i2/probes-a/` as you go, with its output.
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

Write your report to `<scratch>/p6/review-i2/review-a.md` as you go, so a stop leaves it. It holds your findings,
your limits, your questions, what you checked and found sound (one line each), and the probes'
paths. If whoever started you asks for a structured answer, give: the report's path; `findings`,
each with an ID, a title, its severity, its path, the failure, its probe and the fix; `questions`,
the limits among them, each starting "Limit:"; and `sound`, one line per check that held. A tool
rule can refuse a helper agent's write of a whole report file: if a write of yours is refused,
carry on, and let the structured answer hold all the report would.
