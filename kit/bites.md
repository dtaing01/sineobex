# The bite runner in the repository (tools/bites.mjs)

Worktree /home/user/sineobex/.claude/worktrees/p6-kit-bites, branch p6/kit-bites, from e4b9c56.
Head d329ab75860bd8db64f58aae28e1730a5dbdd0aa. Backup branch claude/p6-wip-kit-bites (at d329ab7).

Status: done. All six checks exit 0 at d329ab7. The proof's four verdicts match run.out's, on
bite-wt at 985d09c and again at the final head. The tool's own 17 bites all bite at d329ab7.

Below, SP is <scratch>.

## Commits (e4b9c56..d329ab7)

| Commit | Subject | What |
|---|---|---|
| bdc26d13ad2e990f2f840b40f594b779a3c38134 | Add the bite runner's rules, tested on recorded reporter output | tools/bites-rules.mjs and the rules' tests in tools/test/bites.test.mjs |
| 870cf254da050193146215450b02b679e2f3ae93 | Add tools/bites.mjs: check that a rule's tests bite, on any checkout | the command and its tests (scratch repository, stand-in runners) |
| dcea01f435b9d7c03975f73efc37dd5c6d3e7bbf | Word the widget-test rule in bites.mjs as the scratch runner states it | the header's widget rule, word for word |
| a6c2e1ad4d46f785359f48f97688a68f33ee2aa7 | Read the checkout in bites.mjs without taking its index lock | `git --no-optional-locks status`, never `git diff`; a test that the index is never written |
| a170b8c48673525b475513721a470e1b04d7e22d | Count untracked files in bites.mjs's clean check whatever git's config | `--untracked-files=normal`; the test sets `status.showUntrackedFiles no` |
| 324c81fc539b34fe2bfeaea5f56d5cd8aff1f7da | Make the index test in bites.test.mjs fail whatever second a run lands in | the index test dates the rule back first (see "The tool's own bites") |
| ee14f6ef16db768193915139985c2d94e0ad7052 | Count every exception a widget test printed in bites-rules.mjs | each printed line read on its own; a test of the two cases the old pattern missed |
| 687d67badc10c0908653feb65900236fcb5fe4f8 | Say in bites.mjs's header which runs are a FAIL whatever they printed | header: a run that could not start, was stopped by a signal or ran too long |
| de2ed324d10e03ca684c0927e64b5564858cb3e4 | Name the earlier runner in bites.test.mjs without its scratch file name | a comment and a test name said run-bites2, a file not in the repository |
| d329ab75860bd8db64f58aae28e1730a5dbdd0aa | Check the whole checkout after each bite in bites.mjs | a test that leaves a file behind fails the bite that ran it, and the run stops |

Each passed `gitleaks git --redact --exit-code 1 --log-opts="e4b9c56..HEAD" .` (exit 0) and was
pushed to claude/p6-wip-kit-bites. Three files, all new, mode 644 like the other tools:
tools/bites-rules.mjs (231 lines), tools/bites.mjs (297), tools/test/bites.test.mjs (1126). No
other file changed.

## Usage and exit codes

```sh
export PATH=/opt/flutter/bin:/opt/bin:$PATH TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres
node tools/bites.mjs <bites.json> <checkout> [id...]
```

- The checkout is the top of a git worktree at the commit the bites were written for, clean
  (untracked files count, whatever `status.showUntrackedFiles` says).
- With ids, only those bites run; an id no bite has is refused.
- Tests run one at a time under `nice -n 15`, with the environment's PATH and
  TEST_ADMIN_DATABASE_URL. vitest runs in services/api, flutter in apps/mobile, or in the test's
  cwd from the repository root.
- The first line names a new folder under TMPDIR. Each run writes `<run>.json` (vitest's report,
  or flutter's JSON stream) and `<run>.log` (what else it printed) there, and each test line
  ends `[run n]`. The folder is kept.
- Output: one line per bite (`<id>: ok` or `<id>: FAIL`), one per test
  (`  vitest <file> -t "<name>": bites (k/n failed on an assertion) [run n]` or `FAIL (<why>)`),
  then `N bites run, B bite, F failed; R retired`, as run-bites2 printed it.

| Exit | When |
|---|---|
| 0 | every bite that ran bit |
| 1 | a bite did not bite, or could not be run (old text not found exactly once, its file missing, the checkout not as committed after it) |
| 2 | nothing ran: bad arguments, an unreadable or malformed bites file, an unknown id, a checkout that is not a clean worktree top, `nice` or a runner not on PATH |
| 130 / 143 | stopped by SIGINT / SIGTERM: the test run is stopped, the rule put back, and the command says whether the file is as committed |

The bites file is the one run-bites2 read: a JSON list of
`{id, file, old, new, tests: [{runner: "vitest"|"flutter", file, name?, cwd?}], retired?}`. An entry
may carry other fields (from, was, a note); a test may not.

## Fixtures (tools/test/bites.test.mjs)

The fixtures are inline, recorded from real runs of vitest 4.1.12 and flutter 3.47.6. The
recordings are in SP/kit-bites-rec/ (vt/ and fl/out/). Paths are shortened to /w, stack traces
cut, and fields no verdict reads left out; UNIT_EXPECT is kept whole. SP/kit-bites-gen/compare.mjs
and compare-vt.mjs check each fixture against its recording. At d329ab7 every one is the same, and
UNIT_EXPECT, HOOK_OUTPUT and NO_FILE_OUTPUT are byte for byte.

The cases asked for:

| Case | Fixture: what it holds | Test |
|---|---|---|
| vitest: an assertion | ASSERTION: an expect that failed beside a test that passed | 'bites when every test that failed failed on an expect' |
| vitest: a load error | LOAD_ERROR: a file importing one that does not parse; the file failed with a message and no tests | 'is a FAIL when the file did not load' |
| vitest: a suite hook error | HOOK_ERROR (three files: a describe-level beforeAll whose connection was refused, so the file failed with an empty message and skipped tests; a file-level beforeAll, with the error in the file's message; a beforeEach, so each test failed with the connection error) and HOOK_OUTPUT (the whole printed output, the only place that names the describe-level error) | 'is a FAIL when a hook could not reach the database, naming the error it printed' |
| vitest: nothing failing | PASSED | 'is a FAIL when nothing failed' |
| flutter: a unit-test expect | UNIT_EXPECT: every event flutter wrote but allSuites; the error has isFailure true | "bites on a unit test's expect, whatever else the stream carries" |
| flutter: a widget test whose every printed exception is a TestFailure | WIDGET_EXPECT: `expect(find.text('Demo: sent'), findsOneWidget)`; the error is "Test failed. See exception logs above." with isFailure false, and the print names a TestFailure | 'bites on a widget test when every exception it printed is a TestFailure' |
| flutter: StateError | WIDGET_STATE_ERROR (`<String>[].single` in a widget test) and UNIT_THROW (a unit test that threw) | 'is a FAIL when a widget test printed a StateError', 'is a FAIL when a unit test threw' |
| flutter: "Multiple exceptions" | WIDGET_MULTIPLE: a StateError from a build, the expect after it, then flutter_test's 'Multiple exceptions' message | 'is a FAIL on Multiple exceptions, though one was a TestFailure' |
| flutter: a pumpAndSettle time-out | WIDGET_SETTLE: a spinner that never stops; flutter prints it as "The following assertion was thrown" | 'is a FAIL when pumpAndSettle timed out: flutter calls that FlutterError an assertion' |
| flutter: a compile error | COMPILE_ERROR: the loading test fails, not hidden; the compiler's error is on standard error | 'is a FAIL when the file does not compile, naming the error' |
| a retired bite listed and not run; `old` found twice refused | the command on a scratch repository | 'lists a retired bite without running it, and refuses old text found twice' |

Also recorded: THROWN (a test that threw a TypeError of its own), NO_FILE and NO_FILE_OUTPUT (a vitest
file that is not there), MISSING_FILE (the same for flutter), SETUP_ALL (a setUpAll that threw:
a test named "(setUpAll)"), and NO_MATCH (a name no test has).

Not recorded, and marked so in the file:
- 'Another exception was thrown', and no exception printed at all;
- an exception printed last, or on the line straight after a TestFailure's (ee14f6e).

Built from a recording:
- a stream cut before flutter's done event (UNIT_EXPECT cut short);
- `failingWith(...)`: the recorded assertion with its messages swapped, for the first-line rule.

The command's tests, 10 of the 45, run tools/bites.mjs on a scratch git repository. Stand-ins for
`pnpm` and `flutter` on PATH print the recordings, note where they ran and what the rule files held,
and act on marker files (.wait, .litter). They cover:
- both runners bite;
- the index is never written;
- a StateError bite fails and the next bite still runs;
- retired and twice;
- named ids and an unknown id;
- a malformed file;
- not clean (with untracked files hidden by config) or not the top;
- a runner not on PATH;
- a test that leaves a file behind;
- SIGINT mid-test (exit 130, rule back).

The other 35 test the rules on the fixtures.

## What the recordings showed

- vitest's JSON report:
  - a load error is a failed file with a message and no tests;
  - a `beforeAll` in a `describe` that refuses its connection leaves the file failed with an
    empty message and its tests skipped (only the default reporter's output names the error);
  - a file-level `beforeAll` puts the error in the file's message;
  - a `beforeEach` fails each test with the connection error.
- vitest's file argument is a substring filter: `hook.test.mjs` also ran `filehook.test.mjs` and
  `eachhook.test.mjs`. An absolute path does not narrow it (vitest also matches its relative form).
- flutter:
  - a compile error, and a test file that does not exist, fail the `loading <path>` test, which is
    then NOT hidden (`hidden: false`, result `error`);
  - run-bites2 read both as "not an assertion: Failed to load ..." (a FAIL, under another name);
  - a failing `setUpAll` is a test named `(setUpAll)`, not hidden.
- flutter widget tests: as run-bites2's header says, the error event is "Test failed. See exception
  logs above." with `isFailure: false`. The print event names each exception: `TestFailure`,
  `StateError`, `assertion` (pumpAndSettle timed out), `message` (Multiple exceptions).
- git 2.43 here compares file times to the second (SP/kit-bites-exp/same-second.mjs):
  - a file rewritten with the same text in the second it was committed looks untouched, so an index
    written then is byte for byte the one before;
  - `git status` writes the index unless `--no-optional-locks` is given;
  - `git diff` writes it even then.

## Behaviour changed from run-bites2, and why

1. **The bites file is checked before anything runs**: a malformed one is refused whole (exit 2),
   every problem named by bite.
   - What counts as malformed:
     - no id, or a repeated one;
     - a file outside the checkout;
     - an empty `old`, or `new` that is not text or equals `old`;
     - `retired` that is not text;
     - no tests;
     - a test with no runner, an unknown field, or a name or cwd that is not text.
   - Why: run-bites2 crashed partway on some of these (no tests: a TypeError after the earlier bites
     ran) and quietly ran the wrong thing on others: a test with no runner ran under vitest, and a
     misspelt `name` ran the whole file.
2. **An unknown id is refused (exit 2).** run-bites2 ran nothing and exited 0, which reads as a pass.
3. **The checkout must be a clean worktree top at the start (exit 2), and after each bite the whole
   checkout must be as committed**, untracked files included. Otherwise that bite FAILs, naming what
   changed, and the run stops.
   - run-bites2 checked only the bite's own file after it.
   - Why: a verdict on a changed checkout cannot be trusted. Since d329ab7, a test that leaves a file
     behind fails the bite that ran it, the last bite included, where before d329ab7 it failed the
     next bite and went unseen after the last.
4. **Reading the checkout never writes its index** (`git --no-optional-locks status`; no `git diff`).
   run-bites2's `git diff` rewrote the index, so it could take the lock from another git working in
   that worktree.
5. **No PATH is added and no database URL is assumed.** Both come from the environment, as the brief
   asks; `nice` and each runner the bites need must be on PATH, or nothing runs.
6. **Outputs go to a new folder under TMPDIR, named at the start**, and each test line ends `[run n]`.
   run-bites2 wrote `bite-out-*` beside the bites file.
7. **Each run is in its own process group.**
   - A time-out (still 15 minutes for vitest, 20 for flutter) stops the whole group, with SIGKILL
     10 s later, and is a FAIL, "took longer than N minutes". run-bites2's spawnSync timeout
     stopped only the direct child and read whatever had been written.
   - A run that could not start, or was killed by a signal, is a FAIL.
   - ^C or SIGTERM stops the run, puts the rule back and exits 130 or 143; run-bites2 left the rule
     out.
8. **vitest verdicts:**
   - only the file the bite names counts, because vitest's argument is a substring filter, so other
     files may run;
   - "the file did not run" is a FAIL of its own;
   - a file that did not load ("load error") is told apart from a suite or hook error;
   - every error of a failed test must be an assertion, read from its first line: an
     AssertionError, or `Error: ... expected ...`. run-bites2 read the first message only, and
     anywhere in it, so a TypeError whose text said "expected" counted.
9. **flutter verdicts:**
   - a compile error or a missing file is read from the loading test, as
     "load error: <the compiler's first error>";
   - a failing setUpAll or tearDownAll is a "hook error";
   - skipped tests are not counted;
   - an empty stream, or one with no done event, is a FAIL;
   - reasons are on one line and name each exception with its message;
   - each printed line is read on its own (ee14f6e). The old pattern took the line after each
     "The following ... was thrown" into its match. An exception printed last, or on the line
     straight after a TestFailure's, was missed, and a TestFailure beside it read as a bite;
     reverting the fix makes the new test fail with exactly that false "bites".
10. **A bite whose file is missing is a FAIL line**, not a crash.

Kept as run-bites2 had them:
- the verdict words and the summary line;
- the retired listing and "old text found N times in FILE";
- `nice -n 15`, the default folders, `-t` and `--plain-name`, and the 15 and 20 minute limits;
- the widget-test rule, word for word in the header;
- an afterAll or unhandled vitest error beside assertion failures still counts as a bite;
- exit 0 only when every bite that ran bit, and the run stops after a bite whose checkout is not as
  committed.

## The end-to-end proof

Four bites from SP/p6/coord-w2/final/bites.json, copied verbatim to SP/p6/kit/bites-proof.json:
- s1-api-entity (vitest);
- s4-ended (a flutter unit test);
- r6-run-bound (a widget test);
- x-no-v5-step, which must FAIL.

Run on bite-wt, detached at 985d09c, with 870cf25's command. Output: SP/p6/kit/bites-proof.out.

| Bite | bites-proof.out | run.out |
|---|---|---|
| s1-api-entity | ok: `vitest test/sync.test.ts -t "a receipt answers only its own change": bites (1/1 failed on an assertion)` | the same (lines 389-390) |
| s4-ended | ok: `flutter test/sync/sync_scenarios_test.dart -t "its count is kept in the outbox across a restart": bites (1/1 failed on an assertion)` | the same (433-434) |
| r6-run-bound | ok: `flutter test/design/focus_ring_test.dart -t "is chased for a second at most": bites (1/1 failed on an assertion)` | the same (22-23) |
| x-no-v5-step | FAIL: `not an assertion: SqliteException(1): while preparing statement, no such column: stuck, SQL logic error (code 1) Causing statement: UPDATE outbox SET stuck = 1, stuck_on = ?` | the same reason, there over two lines (310-312) |
| summary | `4 bites run, 3 bite, 1 failed; 0 retired`, exit 1 | (run.out's is for its 192) |

Each test that should have run did run:
- run 1: sync.test.ts, 1 failed with "AssertionError: another entity: expected { …(4) } to deeply
  equal { …(5) }", 96 skipped;
- run 2: isFailure true, "Expected: [0, null, null]";
- run 3: a TestFailure print plus "Test failed. See exception logs above.";
- run 4: two expects failed and one test threw the SqliteException (isFailure false).

bite-wt was clean at 985d09c after the first run (01:25:52 to 01:26:24) and after a second run with
TMPDIR in my scratch (01:26:59 to 01:27:30, identical verdicts, reports kept in
SP/kit-bites-proof/bites-wNGHLG/). A third run later found bite-wt at 13071ed with someone else's
change in it. It refused: "not clean", exit 2, nothing touched, kept as
SP/kit-bites-proof/third-run-refused.out. That run had overwritten bites-proof.out, so I restored the
file from the first run's copy. I have not touched bite-wt since.

The command changed after the proof (dcea01f to d329ab7), so I checked it twice more:
- The second run's saved reports, read again with the final rules (bites-rules.mjs is unchanged since
  ee14f6e; SP/kit-bites-gen/reread-proof.mjs), give the four test lines of bites-proof.out byte for
  byte (diff exit 0).
- The four bites, run with d329ab7's command on my own worktree, give the same four verdicts in 42 s,
  and the worktree is clean afterwards (SP/kit-bites-proof/head/proof-at-d329ab7.out).
  - That checkout is e4b9c56's code. apply.ts, local_db.dart and the four test files are the same as
    at 985d09c. focus_ring.dart and local_store.dart differ elsewhere; each bite's old text is found
    once.
  - `flutter pub get --enforce-lockfile` was run there first.

## The tool's own bites

SP/kit-bites-self/bites-self.json holds 17 bites on bites-rules.mjs and bites.mjs, each naming the
test that must catch it:
- own-file, assertion-anywhere, first-error-only;
- widget-another, widget-some, widget-every-line;
- flutter-load, flutter-done;
- no-runner, test-fields;
- cli-unknown-id, cli-clean-before, cli-signal-restore, cli-restore;
- cli-lock-flag, cli-lock-diff, cli-untracked.

At d329ab7: "17 bites run, 17 bite, 0 failed; 0 retired" (SP/kit-bites-self/bites-self-d329ab7.out).

The index test flaked at a170b8c:
- cli-lock-flag and cli-lock-diff read "nothing failed (1 ran)" there, having bitten at a6c2e1a.
- Cause: the second-granularity times above. When the rule was put back in the second
  beforeEach committed it, an index write changed no byte.
- Fix (324c81f): the test dates the rule file back to 2001 and runs `git update-index --refresh`
  first, so the rule put back always looks touched.
- After the fix, both bites bit in three runs in a row and in every full run since.

Re-pointed after the code moved (the earlier files are kept beside it):
- widget-some after ee14f6e;
- cli-clean-before and cli-lock-diff after d329ab7.

## The time limit, probed by hand

No test covers it: one would wait 15 minutes, or need a knob in the tool. Probe in
SP/kit-bites-exp/timeout/: a copy of the tool with flutter's limit set to 0.03 minutes, a scratch
repository, and a stand-in runner that starts a background sleep and then sleeps.
- Runner that stops on SIGTERM:
  - `FAIL (took longer than 0.03 minutes)` after 1.9 s, exit 1;
  - the rule was out while it ran and is back after;
  - both processes gone. The background one still answered `kill -0` at the first look while
    being reaped, and was gone at the next.
- Runner that ignores SIGTERM: the same FAIL after 11.9 s (SIGKILL 10 s later), both processes gone.

## Which existing bites files it takes

SP/kit-bites-gen/scan.out reads every bites file under SP/p6 with readBites. Every file in
run-bites2's form is taken (49 files), among them:
- SP/p6/coord-w2/final/bites.json (192);
- SP/p6/coord-w3/i1a-bites.json (381, 2 retired: the 379 that ran);
- SP/p6/i1b/bites.json (155).

Refused:
- SP/p6/review-i1a/probes-a/bites-a.json: its 13 tests have no runner. run-bites2 ran them as vitest;
  each needs `"runner": "vitest"`.
- SP/p6/bites2-smoke/vitest.json: its `same-text` bite has new equal to old (a smoke test of
  "nothing failed").
- Files of an older form, which run-bites2 never read either:
  - name/test/pattern or name/case/expect, in SP/p6/land-bites/all.json,
    SP/p6/review-w1/rev-a/bites/*.json and SP/p6/i0-sweep/bites-*.json;
  - SP/p6/i1a-fix/repoint.json, which is not a list.

## Checks at d329ab7

| Check | Exit |
|---|---|
| `pnpm -s --filter @sineobex/tools test` | 0 (10 files, 224 tests; bites.test.mjs has 45) |
| `pnpm -s lint` | 0 |
| `pnpm -s format:check` | 0 |
| `pnpm -s typecheck` | 0 |
| `git diff --check e4b9c56c6d7cf6c3027dcad124001d6f0446a370..HEAD` | 0 |
| `node tools/phi-guard.mjs` | 0 ("1234 files clean") |

Logs and exit codes are in SP/kit-bites-checks/ (`*-final.log`, `exits-final.txt`). The same six
also exited 0 at 870cf25, dcea01f, a6c2e1a and 687d67b. Each check ran under `nice -n 10`; no
whole suite, local CI, live-sync or portal end-to-end run.

## Open questions

1. **Where people look for it.** CLAUDE.md's Commands table and the docs/plan recipes still say
   to check a bite by hand or with a scratch runner, and they are outside my file list. A row for
   CLAUDE.md:
   `| Bite check (a rule's tests fail without it) | node tools/bites.mjs <bites.json> <clean checkout> [id...] |`
2. **bites-a.json** needs `"runner": "vitest"` on its 13 tests before the command takes it.
3. **vitest's afterAll and unhandled errors.** An afterAll error or an unhandled error beside
   assertion failures still counts as a bite, as it did. Should it be a FAIL?
4. **Other files in a vitest run.** vitest's file argument is a substring filter, so other files
   may run; only the named file counts. When a run FAILs with no better reason, the reason line is
   the first error line printed, and that could come from another file.
5. **A describe-level hook error** is only in vitest's printed output, not its report. If that
   output changes, the reason becomes "(no error line)"; it is still a FAIL.
6. **The time limit has no automated test** (probed by hand, above). A test needs a way to shorten
   the limit, which I did not add.
7. **The proof was not rerun on bite-wt at the final head**: bite-wt is now someone else's. See the
   two checks under "The end-to-end proof".
