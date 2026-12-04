## Your unit: I0-sweep, the API's own team filter (card I0-sweep; plan risk 13; D5 and D146)

Read your card's row in the design's 13.4 ("I0-sweep"), its 2.3, and D146 in the plan. In short:

- **What to change.** Row-level security is the second line (D5): a handler names its team in its own SQL. Phase 5 did this for the review queue and the Phones page (D146). This unit does it for every path that still leaves the team to row-level security alone:
  - `EntityRules.load` in services/api/src/sync/records.ts takes the team. Every entity in services/api/src/sync/entities/*.ts names it in its load's SQL, and so does `entities/index.ts` where it dispatches;
  - `fetchRecords` (services/api/src/sync/review.ts) compares each record's team;
  - apply.ts's and read-rules.ts's loads;
  - the loads' other callers in services/api/src/encounters/ (assign, cosign, handoff, queues, read, timeline) and services/api/src/patients/ (corrections, field-reviews, problems-admin);
  - the flag routes' id check (services/api/src/patients/flags.ts);
  - `requestWipe` (services/api/src/sync/devices.ts).
  - Find any other read or write by id that names no team: grep services/api/src for queries by `id =`, `record_id =` and `change_id =` without a `team_id` condition. Fix each, or say why it needs none, for example a lookup by a globally unique change id that is already the caller's own.
- **The harness.** Phase 5's case runs handlers on a connection that bypasses row-level security, with two teams' data: services/api/test/sync.test.ts, describe "the review queue and the devices page, on a connection that bypasses row-level security". Move its scope-making helper into services/api/test/bypass-scope.ts, which later units' tests use too. Then add one case per path: on the bypass connection, another team's record is not loaded, fetched, flag-checked or wiped. Each case must fail with its line taken out. Record every bite.
- **No phone can see this change**: with row-level security on, every answer is the same. So the test server needs no change. Say so in your report, and check that the whole API suite and live-sync pass unchanged.
- **Performance.** A team condition must use an index, or it must cost nothing measurable. Check `explain` for the hot loads (the sync push's and the records read's) on a scratch database with a few thousand rows, and say what you found.

### Files

Yours:
- services/api/src/sync/**, services/api/src/encounters/**, services/api/src/patients/**, and any other services/api/src file with a load by id you fix;
- services/api/test/** (bypass-scope.ts is new and yours).

Not yours (the other unit, I0-split, owns them; never edit):
- .github/**, tools/**;
- apps/portal/**;
- CLAUDE.md, docs/setup.md.

Also not yours: apps/mobile/**, packages/**, db/**, and every other document. No migration is expected. If you find you need one, stop and say why in the report.

### Whole suites at the end, under the lock

- `pnpm -s --filter @sineobex/db test`
- `pnpm -s --filter @sineobex/api test`
- `flock {{LOCK}} env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/live-sync.sh`
