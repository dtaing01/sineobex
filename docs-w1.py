#!/usr/bin/env python3
"""Wave 1's documents: the design's Status, 2.3, 13.2, 13.4 and D151; the plan's phase 6 row and
risks 11 to 13. Every replacement must match exactly once. Run from the landing worktree with
REVIEW set to the review's sentence (what it found, what was fixed)."""
import os, sys

root = sys.argv[1]
review = os.environ['REVIEW']  # e.g. "4 findings, each fixed with a test that fails without it"


def apply(path, pairs):
    p = os.path.join(root, path)
    text = open(p, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:80]!r}')
        text = text.replace(old, new)
    open(p, 'w', encoding='utf-8').write(text)


DESIGN = 'docs/design/phase-6-orders-inventory-alerts.md'

sweep_built = (
    "**As built (I0-sweep, Dec 2).** `EntityRules.load(tx, teamId, id, lock)` takes the team, and each "
    "of the fourteen entities' loads names it in its SQL. A join from the loaded row follows a composite "
    "foreign key, `(team_id, x)` to `(team_id, id)`, so it names no team of its own. Every caller passes "
    "the team it works under: its own, or that of a record already loaded under it. `fetchRecords` names "
    "the team in each load it makes, so another team's record is missing as one the team lacks; a "
    "comparison after the load could fail no case that the load's team does not. flags.ts's id check and "
    "`requestWipe` name it too. The unit's scan of `services/api/src` found fifteen more reads and writes "
    "by id in nine files, each fixed in its own commit with its case: a push's phone and a registration's "
    "(`sync/push.ts`, `sync/devices.ts`), through which a person on two teams could push into one with the "
    "phone registered on the other; a person's notices and marking them read (`sync/review.ts`), which "
    "sent such a person the other team's notices, naming its notes and patients; a field review's decision "
    "and its queue's cursor (`patients/field-reviews.ts`); a problem's reverse, decline and merge, and the "
    "reversals' cursor (`patients/problems-admin.ts`); ID cards' issue, handshake and read "
    "(`patients/id-links.ts`); a create's record IDs (a patient's consent IDs, a correction's ID); and "
    "whether a rejected sign-off is on the team's own chart (`sync/records.ts`). An ID another team holds "
    "is now met by the insert's key, as it is with row-level security on, so each answer is the one "
    "production gives today. The reads and writes by id left without a team are each by a key the caller "
    "already holds on its team, a signed phone's own row, or not a team's row at all. The tests run the "
    "handlers on a connection that bypasses row-level security, with two teams' data "
    "(`services/api/test/bypass-scope.ts`, which I1b's, I2's and I3's tests use; `sync.test.ts`, \"the "
    "API’s own team filter, on a connection that bypasses row-level security\"). Each team condition was "
    "taken out in turn, 48 in all, and 46 failed a case. The two that did not are the identity "
    "correction's patient load, which no case can reach: `correctIdentity` ends with `loadChart`, whose "
    "`canonicalOf` names the team and "
    "refuses another team's patient first, so a push's set holds the patient load instead. The callers in "
    "`encounters/`, `resultFromReceipt`, `onRecord` and `read-rules.ts` pass the team but were never "
    "row-level security's alone (each compares the team after its load, or loads along a composite key), "
    "so they have no case. No phone can see the change: with row-level security on, every answer is the "
    "same, and the test server is unchanged. Each load with the team is an index scan on its table's "
    "unique `(team_id, id)` key, as cheap as the primary key's (`explain` and `pgbench` on a scratch "
    "database of 6,000 patients, visits and notes)."
)

review_built = (
    "**As built (the wave's review, Dec 2).** Two independent reviewers found three more places where "
    "the team was left to row-level security, each now fixed with a case that fails without it. The "
    "review queue names the patient of each held change through the database function "
    "`patient_of_change`, which read the records a change names, and the held creates it falls back to, "
    "by ID alone: on a connection the policies don't bind, a held change naming another team's record "
    "logged that team's patient on this team's audit chain. Migration `0026_patient_of_change_team.sql` "
    "names the transaction's team in each of its fifteen lookups, and a transaction with no team reads "
    "none; with the policies on, every answer is the one it was, and the signature stays, so an API "
    "still running the old code through a deploy reads the same answers "
    "(`db/test/patient-of-change-team.test.ts`; each of the fifteen conditions fails it when taken "
    "out). The receipt a set follows (`follows`) and the one a conflict's answer names (`conflictOf`) "
    "were read by change ID across teams (`sync/apply.ts`): they are now read in the team's own changes "
    "(`teamReceipt`), while the sender's own receipt is still found across teams, so a reused change ID "
    "stays refused. A desk's card issue under a card ID another team holds answered 500, since before "
    "this wave: the handshake reads only the team's rows and the primary key refused the insert. It now "
    "answers 409 `link_id_taken`, as it does for the team's own card (`patients/id-links.ts`); the "
    "phone's push of the same collision still answers `server_constraint`. The bypass cases' digest of "
    "the other team's rows now covers all 22 tables they could write, and the addendum case holds each "
    "of its sign-off read's team conditions. A held change's patient taken from its own value "
    "(`patientId`) is still not checked against the team: the phone sent that ID, nothing of another "
    "team's is read, and the queue must name patients that exist only as held creates, not yet among the "
    "team's patients (review A, question 1). A second review of these fixes, through the same two lenses, "
    "found one more gap in the tests: the function's test held only 0026's own body, so a later migration "
    "that replaced it from 0024's body would pass. Its last case now migrates the database on and checks "
    "the newest body; 0024's body, or 0026's without any one of its fifteen conditions, fails it as a "
    "later migration, and each later replacement starts from the newest body "
    "(`docs/plan/patterns/synced-entity.md`, step 1). CI's workflow now refuses `continue-on-error` "
    "(`tools/test/setup-checks.test.mjs`): a step allowed to fail passes its job, and a job allowed to "
    "fail reads as passed to the jobs that need it, so one on a shard's test step would hide the "
    "end-to-end tests from every check. The test server mirrors none of the review's three team rules, "
    "as it mirrors none of the sweep's: it keeps one table of records for all teams, and with row-level "
    "security on, every answer is the one it was. It differs from the API only when an ID is another "
    "team's too, which takes a 1 in 2^122 chance or a member of both teams copying an ID across: a "
    "phone's card under another team's card ID is refused there as `record_exists` and by the API as "
    "`server_constraint`, and a held flag change's patient is read there across teams. The receipt a set "
    "follows, or a conflict's answer names, is compared by person, record and field but not entity, which "
    "matters only when two entities share a record ID within one team. None of these is changed (the "
    "second review's questions)."
)

split_built = (
    "**As built (I0-split, Dec 2).** The portal's end-to-end job runs as four shards (Playwright's "
    "`--shard`, from `.github/workflows/ci.yml`'s matrix), each on a runner with its own Postgres and "
    "`tools/e2e-db.sh` and a 25-minute limit. One job, `portal-result`, needs every shard and reports the "
    "check branch protection requires, `Portal end-to-end and accessibility`, which passes only when every "
    "shard has (`docs/setup.md`). Playwright cuts shards by test groups, by default a file's tests for one "
    "project, so `presets-pages.spec.ts`'s 80 desktop tests made one group and one shard twice the others; "
    "each of its describes is now a group of its own (`mode: 'default'` in each, the file `'parallel'`). "
    "The shards hold 68, 61, 59 and 62 of the 250 tests, each test in exactly one, about 6 to 8 minutes "
    "of tests each here. Every spec file, each describe of `presets-pages.spec.ts` and each file's narrow "
    "tests passed alone on a fresh database, so none needed a change. The tools' tests "
    "(`tools/test/workflow.mjs`, `e2e-shards.test.mjs`, `ci-local.test.mjs`, `setup-checks.test.mjs`) "
    "hold the matrix, the gate, local CI's shard count and the required checks to one another. "
    "`tools/ci-local.sh` runs the database and API suites side by side and the four shards one after "
    "another, each on a fresh database. It took 48 minutes, against about 50 before, since each of the "
    "two suites already keeps the machine's four cores busy. The lock stays around the whole run: the "
    "script cannot take the lock its caller holds, and a narrower one would change `CLAUDE.md`'s rule for "
    "every session for little gain on four cores. Flutter beside the shards would save about 12 minutes, "
    "but some end-to-end tests already run at 70 to 100 per cent of their timeouts, and on four shared "
    "cores they would time out at random; it is not built (plan risk 12)."
)

apply(DESIGN, [
    ("No unit is built (Status).",
     "Its first wave, I0-sweep and I0-split, landed on Dec 2 after an independent review (Status)."),
    ("## Status (Nov 27): designed and reviewed; no unit built",
     "## Status (Dec 2): wave 1 landed (I0-sweep, I0-split); the other units not started"),
    ("| I0 Phase 5's leftovers | Not started | Nothing:",
     "| I0 Phase 5's leftovers | In part. **I0-sweep** and **I0-split** landed together (Dec 2, wave 1) "
     "with local CI green, after an independent review through two lenses (the sweep's completeness and "
     f"its tests; the right team in every call, the split and the date fix) that found {review}. "
     "I0-sweep: every load by id names its team, and so do fifteen more reads and writes by id its scan "
     "found in nine files and three more the review found (the review queue's patient of a held change, "
     "in migration 0026; the receipt a change follows or answers; a desk's card under another team's "
     "card ID). Each has a case on a connection that bypasses row-level security, and 46 of the sweep's "
     "48 team conditions fail one when taken out; the other two can't be reached (2.3, \"As built\"). "
     "I0-split: the end-to-end job runs as four shards behind one check, and local CI runs its database "
     "and API suites side by side (2.3). With them, a fix the landing needed: the note form's and the "
     "correction sheet's date fields hold a typed date to the screen's clock (`todayOf`), not the "
     "phone's own, which a test's harness clock could not reach; a test whose typed date the calendar "
     "passed began failing on Dec 2. The screen's today is required wherever a date's range is held, so "
     "a new screen can't leave it out (review B, question 1). A repeating entry's time (`entryAt`) still "
     "reads the phone's own clock, which in the app is the same clock (review B, question 4). Left: "
     "**I0-held** (wave 2) and **I0-words** (wave 5) | Nothing:"),
    ("tested on phase 5's harness, whose database bypasses row-level security "
     "(`services/api/test/sync.test.ts` 2259). `EntityRules.load` gains the team, which both new "
     "entities then take | I0-sweep |",
     "tested on phase 5's harness, whose database bypasses row-level security (now "
     "`services/api/test/bypass-scope.ts`). `EntityRules.load` gains the team, which both new entities "
     "then take. Built, with fifteen more the sweep found (below) | I0-sweep |"),
    ("local CI running the database and API suites side by side on their own scratch databases, and only "
     "what needs the fixed ports under the lock | I0-split |",
     "local CI running the database and API suites side by side on their own scratch databases. Built, "
     "but for a narrower lock: local CI still runs whole under it (below) | I0-split |"),
    ("| 15 | A focus ring at 3:1 in the three themes for the whole phone app, before this phase's screens "
     "| IF-ring |\n",
     "| 15 | A focus ring at 3:1 in the three themes for the whole phone app, before this phase's screens "
     "| IF-ring |\n\n" + sweep_built + "\n\n" + review_built + "\n\n" + split_built + "\n"),
    ("`apps/portal/e2e/helpers.ts`: I0-split (if a shard needs it), then I0-words (`expectTableWords`). "
     "`apps/portal/e2e/a11y.spec.ts`: I0-split, I0-words, I6-e2e-inventory, I6-e2e-chart. Each spec file "
     "makes the data it reads (I0-split's rule); a new spec does too.",
     "`apps/portal/e2e/helpers.ts`: I0-words (`expectTableWords`; no shard needed I0-split to change it). "
     "`apps/portal/e2e/a11y.spec.ts`: I0-words, I6-e2e-inventory, I6-e2e-chart. Each spec file makes the "
     "data it reads (I0-split's rule), and so does each describe of `presets-pages.spec.ts`, a shard group "
     "of its own (`mode: 'default'`); a new spec, or a new describe there, does too."),
    ("`.github/workflows/ci.yml`, `apps/portal/playwright.config.ts`, `tools/e2e-db.sh`, "
     "`tools/ci-local.sh`: I0-split only.",
     "`.github/workflows/ci.yml`, `apps/portal/playwright.config.ts`, `tools/e2e-db.sh`, "
     "`tools/ci-local.sh`: I0-split only. A fifth shard is one number in ci.yml's matrix and "
     "`E2E_SHARDS` in `tools/ci-local.sh`, which the tools' tests hold to each other."),
    ("`CLAUDE.md`: the coordinator's edit, with I0-split (local CI's time).",
     "`CLAUDE.md`'s line on local CI's time stays at about 50 minutes (I0-split measured 48)."),
    ("each fails with its line taken out). Risk 13 | — |",
     "each fails with its line taken out). Risk 13. As built (Dec 2): also `api/sync/push.ts`, "
     "`api/patients/id-links.ts`, `api/sync/entities/id-link.ts` and `api-test/id-links.test.ts`, for "
     "what the sweep found; `fetchRecords` names the team in its loads rather than comparing it after "
     "them; `patients/corrections.ts` and the `encounters/` callers pass the team with no case of their "
     "own, since none was row-level security's alone (2.3, \"As built\") | — |"),
    ("the end-to-end shards one after another on the fixed ports). Risks 11 and 12 | — |",
     "the end-to-end shards one after another on the fixed ports). Risks 11 and 12. As built (Dec 2): "
     "the shards come on the command line (`--shard`) from ci.yml's matrix and `tools/ci-local.sh`'s "
     "loop, and the config says why every spec stands alone; `tools/e2e-db.sh` is unchanged; "
     "`e2e/presets-pages.spec.ts`'s describes are shard groups of their own; the tools' tests "
     "(`tools/test/workflow.mjs`, `e2e-shards.test.mjs`, `ci-local.test.mjs`, `setup-checks.test.mjs`) "
     "and `docs/setup.md`'s required checks are new or edited (2.3, \"As built\") | — |"),
    ("name their team in their SQL (D146); the portal's end-to-end job is split across runners and local "
     "CI shortened;",
     "name their team in their SQL (D146), and so do the fifteen more reads and writes by id its sweep "
     "found and the three its review found, the review queue's patient of a held change among them "
     "(migration 0026); the portal's end-to-end job is split across four runners behind one required check, and "
     "local CI runs its database and API suites side by side, which saves seconds, not minutes (risk 12 "
     "stays open);"),
])

# The wave's review took migration 0026, so the phase's own five are 0027 to 0031, and the one that
# replaces patient_of_change starts from 0026's body. The import cycle is the card that edits the
# registry's.
apply(DESIGN, [
    ("phase 5 took 0023 to 0025, so 0026 to 0030 if nothing lands between.",
     "phase 5 took 0023 to 0025, and the first wave's review 0026 (`patient_of_change` names its team), "
     "so 0027 to 0031 if nothing more lands between."),
    ("Migrations 0026 to 0030;", "Migrations 0027 to 0031;"),
    ("`devices_team_id_key` comes in 0026 (4)", "`devices_team_id_key` comes in 0027 (4)"),
    ("the next free number is 0026.",
     "the next free number is 0026, which the first wave's review took; this phase's own start at 0027."),
    ("`patient_of_change` was last replaced in 0024 |",
     "`patient_of_change` was last replaced in 0024, and since in 0026, where every lookup names the "
     "transaction's team |"),
    ("Five migrations, 0026 to 0030 if nothing lands between,",
     "Five migrations, 0027 to 0031 if nothing more lands between (0026 went to the first wave's review),"),
    ("### 4.1 `0026_stock_locations_outings.sql`", "### 4.1 `0027_stock_locations_outings.sql`"),
    ("### 4.2 `0027_stock_movements.sql`", "### 4.2 `0028_stock_movements.sql`"),
    ("### 4.3 `0028_encounter_orders.sql`", "### 4.3 `0029_encounter_orders.sql`"),
    ("### 4.4 `0029_patient_alerts.sql`", "### 4.4 `0030_patient_alerts.sql`"),
    ("### 4.5 `0030_push.sql`", "### 4.5 `0031_push.sql`"),
    ("as 0024 did for its entity;",
     "as 0024 did for its entity, starting from 0026's body: every lookup, the new branches' included, "
     "names the transaction's team (`team_id = v_team`), and `db/test/patient-of-change-team.test.ts` "
     "takes a probe for each new entity;"),
    ("which 0026 adds (4.1).", "which 0027 adds (4.1)."),
    ("Migrations take the next free numbers, 0026 to 0030 if nothing lands between.",
     "Migrations take the next free numbers, 0027 to 0031 if nothing more lands between."),
    ("`api/sync/entities/index.ts`, `api-test/sync-orders.test.ts` (every row of 6.1;",
     "`api/sync/entities/index.ts` (and its import cycle broken: `RULES` built when first asked for, or "
     "`patient.ts` not importing `charts.ts` at load, with a test that imports a patient handler before "
     "the registry; the first wave's review B, question 3), `api-test/sync-orders.test.ts` (every row "
     "of 6.1;"),
])

PLAN = 'IMPLEMENTATION_PLAN.md'
apply(PLAN, [
    ("| Planned: designed and reviewed (Nov 26), revised from the review (Nov 27), and revised again from "
     "a check of that revision (Nov 27); no unit built.",
     "| In progress: designed and reviewed (Nov 26), revised from the review (Nov 27), and revised again "
     "from a check of that revision (Nov 27). Its first wave landed on Dec 2: I0-sweep, the API's own team "
     "filter wherever row-level security was the only line (risk 13), and I0-split, the end-to-end job in "
     "four shards (risks 11 and 12)."),
    ("11. **The portal's end-to-end job takes most of its time limit.** It runs about 26 minutes locally, "
     "and 28 to 31 of its 40-minute limit on GitHub (raised from 25 at `3d888d2`), with seven reflow checks "
     "added in phase 5's second fix round, each with axe at 320 px in three themes. Phase 6's first unit "
     "splits it across runners (card I0-split of its design's 13.4, in the phase's first wave), which needs "
     "each spec file to stand without an earlier file's data.",
     "11. **The portal's end-to-end job ran close to its time limit.** Whole, it took 22 to 31 minutes of "
     "its 40 on GitHub by phase 5's close. Since phase 6's first wave (I0-split, Dec 2) it runs in four "
     "shards (Playwright's `--shard`), each on a runner and a database of its own with a 25-minute limit, "
     "and one required check, `Portal end-to-end and accessibility`, passes only when every shard has. The "
     "shards hold 68, 61, 59 and 62 of its 250 tests, about 6 to 8 minutes of tests each. Every spec file "
     "makes the data it reads and passes alone on a fresh database, and so does each describe of "
     "`presets-pages.spec.ts`, a shard group of its own. The tools' tests hold the matrix, the gate and "
     "local CI's shard count to one number. A shard is added before one nears its limit."),
    ("12. **Local CI takes about 50 minutes.** `tools/ci-local.sh` runs every check one after another, the "
     "portal's end-to-end tests the longest of them (risk 11), and it must pass on the exact commit pushed. "
     "Phase 6's first unit shortens it (I0-split, with the split of risk 11): the API and database suites "
     "each make their own scratch database, and only the end-to-end tests, `tools/live-sync.sh` and "
     "`tools/ci-local.sh` itself need the fixed ports and databases (`CLAUDE.md`).",
     "12. **Local CI takes about 50 minutes** (48 measured on Dec 2), and it must pass on the exact commit "
     "pushed. `tools/ci-local.sh` runs 13 minutes of Flutter, then about 30 of end-to-end tests: the four "
     "shards one after another on the fixed ports, each on a fresh database as on its own runner; under 6 "
     "for the rest. Since phase 6's first wave its database and API suites run side by side, each on its "
     "own scratch databases, but that saves seconds: each suite already keeps the four cores busy. A "
     "shorter run needs Flutter beside the shards, about 12 minutes saved at the risk of end-to-end "
     "timeouts on a shared 4-core machine, or the shards on ports and databases of their own. Neither is "
     "built."),
    ("13. **The API's own team filter is missing in four places, where row-level security is the only line "
     "(D146's D5 sweep).** They are the synced entities' loads by id, every entity's since phase 2, "
     "`patient_flag_change`'s included; the sync records read (`fetchRecords` never compares a record's "
     "team); flags.ts's id check; and `requestWipe` (`devices.ts`). Row-level security holds each today. "
     "Phase 6's first unit names the team in each (I0-sweep, in the phase's first wave, before its two new "
     "entities take the same interface), with phase 5's harness: the handlers run through a scope whose "
     "database bypasses row-level security (`services/api/test/sync.test.ts`, \"the review queue and the "
     "devices page, on a connection that bypasses row-level security\").",
     "13. **The API's own team filter was missing where row-level security was the only line (D146's D5 "
     "sweep).** Phase 6's first wave (I0-sweep, Dec 2) names the team in each: the synced entities' loads "
     "by id (`EntityRules.load(tx, teamId, id, lock)`, which both new entities take), the records read, "
     "flags.ts's id check and `requestWipe`, fifteen more reads and writes by id in nine files that its "
     "scan found, and three its review found: the review queue's patient of a held change, read in SQL "
     "(migration 0026), the receipt a change follows or answers, and a desk's card under another team's "
     "card ID. Among them were a push's phone, through which a person on two teams could push into one "
     "with the phone registered on the other, and a person's notices, which sent such a person the other "
     "team's. Each has a case on a connection that bypasses row-level security "
     "(`services/api/test/bypass-scope.ts`; `services/api/test/sync.test.ts`, \"the API’s own team "
     "filter, on a connection that bypasses row-level security\") that fails with its line taken out, and "
     "a new read or write by id takes the same case. The reads and writes by id left without a team are "
     "each by a key the caller already holds on its team (phase 6's design 2.3, \"As built\")."),
])
print('ok')
