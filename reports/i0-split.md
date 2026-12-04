# I0-split: the portal's end-to-end job across runners, and a shorter local CI

Worktree `/home/user/sineobex/.claude/worktrees/p6-i0-split`, branch `p6/i0-split`, from
`cefaa341dd2f9cccff57bfff5f34540347a20bfb`. Backup: `claude/p6-wip-i0-split`.

Status: done, in two commits; nothing left uncommitted. A second run took this unit over on Dec 2
from one a usage limit stopped on Nov 27, which had committed nothing; its uncommitted edits
(ci.yml, presets-pages.spec.ts, setup.md, setup-checks.test.mjs, the new tools/test/workflow.mjs)
were read and kept where right, with the changes below.

- **CI**: the portal job runs as four shards on four runners, each with its own Postgres and
  `tools/e2e-db.sh`. A final job keeps the old check name and passes only when every shard did.
- **Every spec stands alone**: shown by 52 runs on fresh databases. None needed a change.
- **Local CI**: the database and API suites run side by side, and the four shards one after another,
  each on a fresh database. Measured 48m16s, against about 50 before. CLAUDE.md's "about 50
  minutes" is still true, so it is left as it is.
- **Blocker found, not this unit's**: from today (Dec 2) a phone test fails on any commit, base
  included: a follow-up date typed against the real clock. It stops local CI at the Flutter step
  before the shards, and GitHub's Flutter job will fail the same way. The whole local CI passed, all
  250 end-to-end tests among it, in a scratch clone of this branch with only that test's year
  moved. See "A phone test that fails from today".

## Commits

| SHA | Subject |
|---|---|
| `63411d7` | Run the portal's end-to-end tests in four shards, each on its own runner |
| `cec0077` | Run local CI's database and API suites side by side |

Each is backed up on `claude/p6-wip-i0-split`, after a secret scan of
`cefaa34..HEAD` that found nothing.

## Bites

Each rule taken out by script (`p6/i0-split/bites-c1.sh`, `bites-c2.sh`), its test run, the file
put back and compared with a copy taken first; every one failed on an assertion and every file came
back as committed (`bites-c1.tsv`, `bites-c2.tsv`).

| Taken out | Test that failed | Its first failure |
|---|---|---|
| The gate's `if: ${{ always() }}` | setup-checks: "requires exactly the checks CI reports, but those another job stands for"; "requires one portal end-to-end check, which stands for every shard" | `expected [ 'Android debug build', …(14) ] to deeply equal [ 'Android debug build', …(18) ]` (the four shards would have to be required) |
| The gate's `test "$RESULT" = success` (an echo instead) | the same two | the same |
| The gate's `needs: portal` | the same two | the same |
| `Portal end-to-end and accessibility` from setup.md's list | "requires exactly the checks CI reports, …" | `expected [ … …(13) ] to deeply equal [ … …(14) ]` |
| The matrix as `[1, 2, 4]` | e2e-shards: "runs shards 1 to their count, each once"; "runs the shards CI runs" | `expected [ '1', '2', '4' ] to deeply equal [ '1', '2', '3' ]` |
| `--shard="$SHARD/4"` for `$SHARD/$SHARDS` | "gives Playwright its shard out of that count" | `expected '  portal:…' to contain 'test:a11y --shard="$SHARD/$SHARDS"'` |
| The runner's `run: tools/e2e-db.sh` | "prepares a database of its own on each runner" | `expected '  portal:…' to match /^ +run: tools\/e2e-db\.sh$/m` |
| `E2E_SHARDS=3` in ci-local.sh | "runs the shards CI runs" | `expected '3' to be '4'` |
| The loop's `tools/e2e-db.sh` | "runs each shard on a fresh database" | `expected -1 to be greater than or equal to 0` |
| One describe's `mode: 'default'` (bundles) | "keeps each describe’s tests together, in order" | `presets-pages.spec.ts:1428: expected '  const PAGE = …' to be '  test.describe.configure({ mode: 'd…'` |
| The file's `mode: 'parallel'` | "knows the files it is held to" | `expected [] to include 'presets-pages.spec.ts'` |
| `[ "$API_STATUS" -eq 0 ] \|\| …` | ci-local: "fail when the API tests fail, showing both suites" | `expected 'the db suite ran\nthe api suite ran\n…' to contain 'The API tests failed.'` |
| `[ "$DB_STATUS" -eq 0 ] \|\| …` | ci-local: "fail when the database tests fail, showing both suites" | `… to contain 'The database tests failed.'` |
| `cat` of the API log alone | all three ci-local cases | `expected 'the api suite ran\nthe step passed\n' to contain 'the db suite ran\n'` |
| The database suite in the foreground (no `&`) | all three ci-local cases | `expected '' to contain 'the db suite ran\n'` |

Test first: e2e-shards' two local CI cases failed before the script had its loop (`expected
undefined to be '4'`; `expected -1 to be greater than or equal to 0`); ci-local.test.mjs's three
cases failed on commit 1's script, the suites one after the other (`expected 'the db suite ran
alone\n' to contain 'the db suite ran\n'`).

## Measurements

- Before: the coordinator's local CI on the base (`cefaa34`, `scratchpad/ci-full.clean.log`): about
  50 minutes; e2e 250 passed in 26.6 min; database tests 26 s; API tests 78 s; Flutter tests 10:49.
  The earlier run's own timed run on the base died with the machine; its stamps up to Flutter
  (`p6/i0-split/ci-before.log`): secret scan 6 s, lint/format/types 66 s, unit tests 34 s,
  migrations 7 s, database tests 33 s then API tests 80 s (113 s one after the other), edge 2 s,
  contract 4 s, forms 3 s.
- `tools/e2e-db.sh` alone: 6.5 s. A spec file alone on a fresh database: its tests plus about 17 s
  (the database and the three servers).
- The portal build: 27 s.
- The database and API suites side by side (two runs, `ci-after.log` and `ci-after-clone-1.log`):
  the step took 106 s and 103 s, against 104 to 113 s one after the other before. Each suite takes
  longer beside the other: database 42 to 44 s (26 to 33 s alone), API 102 to 106 s (78 to 80 s
  alone). Both already keep the four cores busy with their own workers, so the step saves seconds,
  not minutes. Kept, as asked: it is no slower, and it fails as the old step did (ci-local.test.mjs).

## Shards

Playwright's `--shard` gives each shard whole test groups: by default a file's tests for one
project. presets-pages.spec.ts's 80 desktop tests are one group, so by default the four shards held
68, 128, 0 and 54 tests (the earlier run's listing). With that file's describes each a group of
their own (`mode: 'parallel'` for the file, `mode: 'default'` in each describe), they hold:

| Shard | Tests | Minutes of tests (the base's run) |
|---|---|---|
| 1/4 | 68 | 6.1 |
| 2/4 | 61 | 7.3 |
| 3/4 | 59 | 5.2 |
| 4/4 | 62 | 7.8 |
| Sum | 250 | 26.4 |

Every test is in exactly one shard (`p6/i0-split/shard-list.mjs`: whole 250, sum 250, none in two,
none in none).

On GitHub, the base's portal job (`cefaa34`, job 140271287589) took 22 minutes: 70 s to set up
(containers, checkout, install, database, build, Chromium) and 20.7 minutes of tests, 0.78 of the
local time. So each shard should take about 5 to 7.5 minutes there, against its 25-minute limit.
On that run the next longest jobs were Flutter's (8.5 min) and then the Android build that waits for
it (6 min), so the PR's checks should take about 15 minutes instead of 22.

## Every spec stands alone

Run from a copy of the worktree at commit 1's spec files (`p6/i0-split/probe-wt`), each selection
alone under the shared lock, on a database `tools/e2e-db.sh` had just made, with `CI=1`, as a shard
runs on its own runner (`p6/i0-split/alone.sh`, `probe-all.sh`; logs and `summary.tsv` in
`p6/i0-split/alone/`). 52 runs, 287 test runs, every one passed:

- Each spec file alone, both projects in order (13 runs: a11y 29, admin 5, attestation 25,
  corrections 3, duplicates 5, encounters 33, id-card 2, note-types 21, patient-flags 20,
  patients 5, phones 7, presets 1, problems 4; 160 tests, every test of the files but
  presets-pages.spec.ts).
- Each file's narrow tests alone (7 runs: a11y 8, attestation 7, duplicates 1, encounters 16,
  note-types 3, patient-flags 4, problems 1), since a shard may hold a file's narrow group without
  its desktop group.
- Each of presets-pages.spec.ts's 22 describes alone on desktop (80 tests), and each of the 10 that
  have narrow tests alone on narrow (10 tests), since a shard may start at any of them.

So no spec file reads an earlier file's data, nor a describe of presets-pages.spec.ts an earlier
describe's, nor a narrow test its desktop run's: none needed a change. (Phase 5's specs already put
back what they change: `setRole` asks it, `customRole` finds a role by name, `noOfferLeft` takes
back every offer.) The four shards on their own fresh databases are run by the final local CI below.

## What the other unit could meet

Nothing of I0-sweep's: no file under `services/` changed. Shared or later-touched files:

- `.github/workflows/ci.yml`: the `portal` job is a matrix (`shard: [1, 2, 3, 4]`), named
  `Portal end-to-end and accessibility (shard N of 4)`; a new job, `portal-result`, carries the old
  name `Portal end-to-end and accessibility` and passes only when every shard did. Branch protection
  needs no change: it still requires that one name.
- `tools/test/workflow.mjs` (new): `ciJobs(yaml)`, `matrixValues(block, key)`,
  `boundTo(block, expression)`, `standsFor(job)`; the tools' tests read the workflow through it.
- `tools/ci-local.sh`: `E2E_SHARDS=4`; a "Portal build" step, then one step per shard, each on a
  fresh `sineobex_e2e`; the database and API suites in the background, their logs in a `mktemp -d`.
- `apps/portal/e2e/presets-pages.spec.ts`: the file is in mode `'parallel'` and every top-level
  describe starts with `test.describe.configure({ mode: 'default' });`. A describe added later
  (I6b's, I0-words') must too, or `tools/test/e2e-shards.test.mjs` fails; and like every spec file,
  each describe makes the data it reads.
- A new spec file must pass alone on a fresh database, both projects, and its narrow tests alone.

## Design lines this makes stale

- 2.3, risks 11 and 12's row: "and only what needs the fixed ports under the lock". Not built: the
  task said to run `tools/ci-local.sh` whole under the shared lock, as `CLAUDE.md` says, and the
  script can't take that lock itself while a caller holds it (a second `flock` on the same file
  waits forever). See the open questions.
- 13.2: "`apps/portal/e2e/helpers.ts`: I0-split (if a shard needs it), then I0-words": no shard
  needed it, so I0-split left it alone. "Each spec file makes the data it reads (I0-split's rule); a
  new spec does too" also holds for each describe of presets-pages.spec.ts, the file whose describes
  are run apart.
- 13.4, I0-split's row: "`apps/portal/playwright.config.ts` (its shards)": the shards are given on
  the command line (`--shard`, from ci.yml's matrix and ci-local.sh's loop); the config only says
  why every spec file must stand alone. "`tools/e2e-db.sh`": unchanged; each runner runs it as
  before, and local CI runs it before each shard. The row doesn't name presets-pages.spec.ts's
  describes as groups of their own, nor the tools' tests (`tools/test/workflow.mjs`,
  `e2e-shards.test.mjs`, `ci-local.test.mjs`).
- 13.2: "`CLAUDE.md`: the coordinator's edit, with I0-split (local CI's time)": this task gave the one
  line to I0-split.

## Checks (on `cec0077`)

| Check | Exit |
|---|---|
| `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck` | 0 |
| `node tools/phi-guard.mjs` (1222 files clean) | 0 |
| `node tools/card-check.mjs` (3 cards clean) | 0 |
| `node tools/decisions-check.mjs` (354 markers clean) | 0 |
| `git diff --check cefaa34..HEAD` | 0 |
| `actionlint .github/workflows/ci.yml` | 0 |
| `git ls-files '*.sh' \| xargs shellcheck` | 0 |
| `flock … pnpm -s --filter @sineobex/tools test`: 9 files, 176 passed, 0 skipped, 0 failed | 0 |
| `flock … pnpm -s --filter @sineobex/portal test`: 55 files, 598 passed, 0 skipped, 0 failed | 0 |

## A phone test that fails from today, on any commit (not this unit's file)

`apps/mobile/test/features/encounters/correction_sheet_test.dart`, "a change that makes another
answer needed asks for it, and both go together" (line 228), fails on every run from 2026-12-02. It
types a follow-up date of 12/1/`fixtureNow.year` (2026-12-01) into `follow_up.date`, whose range is
`future` (`packages/forms/definitions/spec/red-flags.shape.json`). The phone's date field holds a
typed date to its range against the real clock (`apps/mobile/lib/features/forms/date_field.dart`:
`DateTime get _today => widget.today ?? DateTime.now()`, line 163; "The date can’t be before
today.", line 96), and the correction sheet passes no `today`. On Nov 27 the date was ahead of the
clock; since Dec 2 it is behind it, so the correction is refused and "Correction saved" never comes.

- My first final local CI (`p6/i0-split/ci-after.log`, on `cec0077` in the worktree) stopped there:
  Flutter 3975 passed, 29 skipped, 1 failed (this test), 18m43s in, before the end-to-end shards.
- Alone it fails the same way (`expected exactly one matching candidate … Found 0 widgets with text
  "Correction saved"`). Nothing under `apps/mobile/`, `packages/`, `services/` or `db/` differs
  between the base and this branch, so it fails on the base and the PR branch too. GitHub's
  "Flutter analyze and tests" will be red on the next push of any branch.
- With only its year moved a year ahead (`${fixtureNow.year + 1}`, in the typed year and the
  expected value) it passes.

`apps/mobile/**` is not this unit's, so the fix is not here. Suggested fix, for the coordinator or
the unit that owns the phone's tests: type a date the real clock always puts ahead, such as a year
after `DateTime.now()`, or give the date field the harness's clock. Other date-typed tests in the
phone suite may hold the same bomb for later dates; this was the only failure today.

To still run the whole local CI, I ran it in a scratch clone of this branch
(`git clone --shared` of the worktree, `cec0077`, `origin/main` set to `6571c3a`, removed after)
with only that test's year moved, uncommitted there (`p6/i0-split/ci-clone-test-date.diff`). Its
first try stopped at `tool/format_check.sh`, since the moved line wanted wrapping
(`ci-after-clone-1.log`); formatted, the second passed whole (next section).

## Local CI, after

`flock "$CI_LOCK" … tools/ci-local.sh`, stamped line by line (`p6/i0-split/timed-ci.sh`), in the
clone above at `cec0077` (`p6/i0-split/ci-after-clone.log`): **"All local CI checks passed.", 48m16s**
(15:06:18 to 15:54:34, another agent on the machine).

| Step | Time |
|---|---|
| Secret scan, PHI guard, card and decisions checks | 5 s |
| Lint, format, types | 62 s |
| Unit tests | 28 s |
| Migrations on the scratch database | 4 s |
| Database and API tests, side by side (361 and 1696 passed) | 110 s |
| Edge bundle, contract drift, forms drift | 8 s |
| Flutter (3976 passed, 29 skipped) | 13m25s |
| Portal build | 20 s |
| End-to-end shard 1 of 4, fresh database: 68 passed (7.3m) | 7m22s |
| Shard 2 of 4: 61 passed (8.2m) | 8m19s |
| Shard 3 of 4: 59 passed (5.9m) | 5m58s |
| Shard 4 of 4: 62 passed (8.0m) | 8m04s |
| Phone sync against the real API | 61 s |
| Website | 10 s |
| Workflows and scripts | 0 s |

250 end-to-end tests passed, 0 skipped, 0 failed. The coordinator's run on the base (`cefaa34`) took
about 50 minutes; from its parts, the e2e step's 26.6 minutes of tests and Flutter's 10:49 of
tests. Here Flutter and the shards ran 10 to 15 per cent slower: 13:05 of Flutter tests, 29.4
minutes of shard tests, with the other agent's suites on the same 4 cores. The shards' own cost is
small: Playwright's time for each includes its servers' start, and each shard's step took 4 to 7 s
more than that (its fresh database). So local CI takes about what it took: about 50 minutes, 48
measured. `CLAUDE.md`'s line is left as it is ("takes about 50 minutes").

The first try in the worktree itself (`ci-after.log`, `cec0077`) passed every step up to Flutter in
the same times, then stopped at the phone test above.

## The plan's risks 11 and 12, as they now stand (for the coordinator to carry into section 8)

11. **The portal's end-to-end job ran close to its time limit.** Whole, it took 22 to 31 minutes on
    GitHub by phase 5's close. Since phase 6's first unit (I0-split) it runs in four shards
    (Playwright's `--shard`), each on a runner and a database of its own with a 25-minute limit.
    One required check, `Portal end-to-end and accessibility`, passes only when every shard has. On
    `cefaa34` the shards held 68, 61, 59 and 62 tests, about 5 to 7.5 minutes each on GitHub. Every
    spec file makes the data it reads and passes alone on a fresh database. So does each describe of
    presets-pages.spec.ts: its describes are shard groups of their own, in mode `'default'`. The
    tools' tests hold the matrix, Playwright's count and local CI's to one number. A shard is added
    before one nears its limit.
12. **Local CI takes about 50 minutes** (48 measured on Dec 2). `tools/ci-local.sh` runs about 30
    minutes of end-to-end tests: the four shards one after another on the fixed ports, each on a
    fresh database as on its own runner. Then 13 of Flutter, and under 6 for the rest. It must pass
    on the exact commit pushed. Its database and API suites run side by side, each on its own
    scratch databases, but that saves seconds: each suite already keeps the four cores busy. A
    shorter run needs Flutter beside the shards, about 12 minutes saved at the risk of end-to-end
    timeouts on a shared 4-core machine, or the shards on ports and databases of their own. Neither
    is built.

## What I could not do

- Run the whole local CI to "All local CI checks passed" in the worktree itself. From Dec 2 the
  phone test above fails on every commit, and `apps/mobile/**` is not this unit's to fix. It passed
  whole in a clone of the same commit with only that test's year moved.
- See the shards run on GitHub: the backup branch has no pull request, so CI doesn't run on it.
  actionlint, the tools' tests and local CI's run of the same four shards stand in for it.
  `strategy.job-total` in a job's name and a step's env is in GitHub's documented contexts for both
  places, and actionlint accepts it.

## Open questions for the coordinator

0. **The phone test that fails from today** (above) blocks every landing: local CI stops at
   Flutter, and GitHub's "Flutter analyze and tests" will fail. It needs a fix in
   `apps/mobile/test/features/encounters/correction_sheet_test.dart` (or the date field's clock)
   before this unit, or any, lands.
1. **Local CI is no shorter by what this unit was asked to build** (48 minutes measured, about 50
   before). Running the database and API suites side by side saves seconds: each already keeps the
   four cores busy. Four shards one after another cost each a fresh database, a few seconds. The
   two long steps are the end-to-end shards (about 30 minutes) and Flutter (about 13 minutes), one
   after the other. Running Flutter beside the shards would save about 12 minutes. But an
   end-to-end run keeps about 1.8 of the machine's 4 cores busy (measured over a minute during a
   probe), and Flutter's tests at their default concurrency of 2 would take about 2 more. Several
   tests already run at 70 to 100 per cent of their timeout (phones.spec.ts's 21.8 s and admin's
   25.7 s against 30 s; others under `test.slow()`). With another agent's suites on the same 4
   cores, they would time out at random. It isn't built; say if you want it, perhaps with
   `flutter test --concurrency=1`.
2. **The lock around the whole run.** Design 2.3 says "only what needs the fixed ports under the
   lock". `CLAUDE.md` and this task run `tools/ci-local.sh` whole under `flock "$CI_LOCK"`, and the
   script can't take the same lock itself inside that (a second `flock` on the file waits for
   ever). If you want it, the script could take `$CI_LOCK` itself around the steps that need the
   fixed ports and databases (ci_scratch, the shards, live-sync), and `CLAUDE.md` would say to run
   it without `flock`. Then a landing would hold the lock for about 33 of its minutes instead of
   all of them. Not built, since it changes the rule `CLAUDE.md` gives every session.
3. **The shard count.** Four shards hold 5.2 to 7.8 minutes of tests each here, about 5 to 7.5
   minutes a shard on GitHub. Shards are cut by test count, not time, so shard 4 (every narrow test
   and the end of presets-pages) is the longest. A fifth shard comes before any nears 25 minutes:
   one number in ci.yml's matrix, and `E2E_SHARDS` in ci-local.sh, which the tools' tests hold to
   it.
