## Your unit: I0-split, the end-to-end job across runners and a shorter local CI (card I0-split; plan risks 11 and 12)

Read your card's row in the design's 13.4 ("I0-split"), and the plan's risks 11 and 12. In short:

- **The problem.** The portal's end-to-end and accessibility job runs 250 tests, one at a time, on fixed ports and one database (apps/portal/playwright.config.ts). It takes about 26 minutes locally and 23 to 31 of its 40-minute limit on GitHub, and every phase adds to it. `tools/ci-local.sh` takes about 50 minutes, and every landing runs it under one lock.
- **What to build.**
  - **GitHub CI.** .github/workflows/ci.yml's portal job runs as several shards on separate runners (a matrix), each with its own Postgres and `tools/e2e-db.sh`. Use Playwright's own sharding (`--shard=i/n`), with about 4 shards, each well under its limit.
  - **Required checks.** docs/setup.md lists the checks branch protection must require, and a test holds that list to ci.yml (find it under tools/test). Update both for the shards' job names.
    - The simplest choice is a final job that needs every shard and reports one stable name. Branch protection then requires one name, however many shards there are. Prefer it, unless you find a reason not to.
  - **Every spec stands alone.** Every e2e spec that reads an earlier spec file's data must make what it reads, so each spec file passes alone on a fresh database. Find them by running each spec file alone on a fresh database (`tools/e2e-db.sh`, then the one file), under the lock, and list what you find.
  - **Local CI.** `tools/ci-local.sh` runs the database and API suites side by side, each on its own scratch database: they already make their own, so they can run at once. The end-to-end shards run one after another on the fixed ports, as now, since one machine has one set of ports. Measure it before and after.
  - **CLAUDE.md** says how long `tools/ci-local.sh` takes. Leave one true number there, and say the same in the plan's risk 12, through the report (the coordinator edits the plan).
- **Nothing a test checks may change.** The same 250 tests must run, with the same assertions. Splitting must not skip or drop any test: count them per shard, and check the sum.
- **Keep the job safe**: pinned action versions, as ci.yml pins every action, and `persist-credentials: false`. actionlint must pass: `actionlint .github/workflows/ci.yml`, with /opt/bin on PATH.

### Files

Yours:
- .github/workflows/ci.yml;
- apps/portal/playwright.config.ts and apps/portal/e2e/**;
- tools/e2e-db.sh, tools/ci-local.sh, and tools/test/** for the required checks' test;
- docs/setup.md (the required checks);
- CLAUDE.md (the one line on how long local CI takes).

Not yours (the other unit, I0-sweep, owns them; never edit):
- services/**.

Also not yours: apps/mobile/**, packages/**, db/**, apps/portal/src/**, and every other document.

### Whole suites at the end, under the lock

- `pnpm -s --filter @sineobex/tools test` (the tools' tests, the required checks' among them)
- `pnpm -s --filter @sineobex/portal test`
- `flock {{LOCK}} env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres PORTAL_ENV=test PW_CHROMIUM_PATH=/opt/pw-browsers/chromium tools/ci-local.sh`: your new local CI, whole, once, at the end. It must end with "All local CI checks passed". Report how long it took, before and after your change.
