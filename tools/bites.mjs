#!/usr/bin/env node
// Bite check: a sync, audit or permission rule's test must bite (CLAUDE.md, "Conventions"). For
// each bite of a bites file this takes the rule out of a checkout, runs the tests the bite names
// and says whether they bit: every test that ran and failed failed on an assertion, and at least one
// failed. A load or compile error, a suite or hook error (a database that refused the connection
// among them), a throw that is not an assertion, or nothing failing is a FAIL, never a bite. It puts
// the rule back after each bite and checks the checkout is as committed, or stops there.
//
//   node tools/bites.mjs <bites.json> <checkout> [--changed-since <rev>] [id...]
//
// The checkout is the top of a git worktree at the commit the bites were written for, with nothing
// changed or added: a bite runs only on a clean checkout. With ids, only those bites run. With
// --changed-since, only the bites one of whose files (the rule's, or a test's) differs between <rev>
// and the checkout's HEAD: a landing runs each earlier unit's bites file so, from the PR head it
// builds on. A change elsewhere can still stop a bite biting (a helper its test imports, a second
// check that catches what the rule did): only a run of the whole file shows that. Tests run
// one at a time under nice -n 15, with the PATH and TEST_ADMIN_DATABASE_URL of the environment, so
// export them first as CLAUDE.md's "Environment" does. Each test run's report and output go to a
// temporary directory the command names at its start.
//
// A bites file is a JSON list, one entry per bite:
//
//   {"id": "s1-api-op",                                    unique in the file
//    "file": "services/api/src/sync/apply.ts",             from the repository root
//    "old": "  stored.op === c.op &&\n",                   the rule: exact text, found once
//    "new": "",                                            what replaces it (may be empty)
//    "tests": [{"runner": "vitest", "file": "test/sync.test.ts", "name": "a receipt answers only its own change"},
//              {"runner": "flutter", "file": "test/sync/sync_scenarios_test.dart"}],
//    "retired": "why it no longer runs"}                   optional: listed, not run
//
// A test's file is from its runner's folder: services/api for vitest, apps/mobile for flutter, or
// the test's cwd, from the repository root (db, packages/presets, apps/portal). Its name is
// optional: vitest reads it as a pattern (-t), flutter as plain text (--plain-name), and without
// one the whole file runs. A test takes no other field. An entry may carry others (from, was, a
// note): they are kept and not read. Take a rule out by changing a condition or a value, not by
// deleting a name something else uses, or the tests fail to load: a FAIL.
//
// The verdicts, one for each test and then one for the bite (ok only when each of its tests bit):
// - vitest: only the file the bite names counts (vitest reads a file argument as part of a path and
//   may run others). A file that failed to load, or failed with no test failing (a hook that could
//   not reach the database leaves its tests skipped), is a FAIL. A failed test failed on an
//   assertion when each of its errors is an AssertionError, or an Error whose first line says
//   "expected" (another library's matcher).
// - flutter: a failed expect is a TestFailure, except in a widget test. A widget test's failure
//   reaches flutter's JSON reporter as flutter_test's own words ('Test failed. See exception logs
//   above.', registered as a String by test_exception_reporter.dart), never as the TestFailure, so
//   its error event's isFailure is false even when an expect failed. Such an error counts as an
//   assertion when every exception flutter_test printed for that test is a TestFailure ('The
//   following TestFailure was thrown'), and there is at least one. Anything else it printed is a
//   FAIL: an assertion (a pumpAndSettle time-out is a FlutterError, so one too), a StateError, a
//   number, 'Multiple exceptions' or 'Another exception was thrown'. A file that does not compile,
//   or is not there, fails flutter's loading test, and a failing setUpAll or tearDownAll is a hook
//   error: each a FAIL.
// - Either: a run that could not start, was stopped by a signal, or took longer than its limit
//   (vitest 15 minutes, flutter 20: everything it started is stopped) is a FAIL.
//
// Exit: 0 every bite that ran bit; 1 one did not, or could not be run (its old text was not found
// exactly once, its file is missing, or the checkout changed); 2 nothing ran (the arguments, the
// bites file or the checkout are not fit for it); 130 or 143 stopped by a signal, with the rule
// put back.
import { spawn, spawnSync } from 'node:child_process';
import {
  accessSync,
  closeSync,
  constants,
  existsSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import {
  biteFiles,
  flutterVerdict,
  readBites,
  RUNNERS,
  summary,
  takeOut,
  testCommand,
  testLine,
  vitestVerdict,
} from './bites-rules.mjs';

const USAGE = 'Usage: node tools/bites.mjs <bites.json> <checkout> [--changed-since <rev>] [id...]';

/** Nothing has run: says why and stops. */
function refuse(...lines) {
  for (const line of lines) console.error(line);
  process.exit(2);
}

// Two arguments in their places, then ids; --changed-since and its commit may stand anywhere among them.
const positional = [];
let since = null;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--changed-since' && since === null && i + 1 < argv.length) since = argv[++i];
  else if (argv[i].startsWith('-')) refuse(USAGE);
  else positional.push(argv[i]);
}
const [bitesPath, checkout, ...ids] = positional;
if (!bitesPath || !checkout) refuse(USAGE);

let source;
try {
  source = readFileSync(bitesPath, 'utf8');
} catch (e) {
  refuse(`Cannot read ${bitesPath}: ${e.message}`);
}
const { bites, problems } = readBites(source);
if (problems.length > 0)
  refuse(`${bitesPath} has ${problems.length} problem(s):`, ...problems.map((p) => `  ${p}`));
// An id no bite has would run nothing and pass: a misspelt id is refused instead.
const unknown = ids.filter((id) => !bites.some((b) => b.id === id));
if (unknown.length > 0) refuse(`No bite in ${bitesPath} has the id ${unknown.join(', ')}`);
let chosen = ids.length > 0 ? bites.filter((b) => ids.includes(b.id)) : bites;

let root;
try {
  root = realpathSync(resolve(checkout));
} catch {
  refuse(`${checkout} is not a folder`);
}
// Reading the checkout never writes its index, so it never holds the index lock while another git
// works there: status would refresh the index and write it back, diff does even with this option.
const git = (...args) => spawnSync('git', ['--no-optional-locks', '-C', root, ...args], { encoding: 'utf8' });
const top = git('rev-parse', '--show-toplevel');
if (top.status !== 0 || realpathSync(top.stdout.trim()) !== root)
  refuse(`${checkout} is not the top of a git worktree`);
/**
 * What git says differs from the commit in the checkout, or in the paths given, untracked files
 * included whatever the person's git config hides: nothing, where it is as committed.
 */
const changes = (...paths) => {
  const status = git(
    'status',
    '--porcelain',
    '--untracked-files=normal',
    ...(paths.length > 0 ? ['--', ...paths] : []),
  );
  return status.status === 0 ? status.stdout.split('\n').filter(Boolean) : ['(git status failed)'];
};
const changed = changes();
if (changed.length > 0)
  refuse(
    `${checkout} is not clean; a bite runs only on a clean checkout:`,
    ...changed.slice(0, 10).map((c) => `  ${c}`),
  );

/** The bites --changed-since left out, their files as they were at <rev>. */
let left = 0;
if (since !== null) {
  const commit = git('rev-parse', '--verify', '--quiet', `${since}^{commit}`);
  if (commit.status !== 0) refuse(`${since} is not a commit in ${checkout}`);
  // Each path whole (-z: git quotes an unusual one otherwise), and a file renamed away under its old
  // path too, so the bite that names it runs and says it is gone.
  const diff = git('diff', '--name-only', '-z', '--no-renames', commit.stdout.trim(), 'HEAD');
  if (diff.status !== 0) refuse(`git diff from ${since} failed: ${diff.stderr.trim()}`);
  const touched = new Set(diff.stdout.split('\0').filter(Boolean));
  const kept = chosen.filter((b) => b.retired || biteFiles(b).some((f) => touched.has(f)));
  left = chosen.length - kept.length;
  chosen = kept;
}

const onPath = (program) =>
  (process.env.PATH ?? '').split(delimiter).some((dir) => {
    try {
      accessSync(join(dir, program), constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
const programs = new Set(
  chosen.filter((b) => !b.retired).flatMap((b) => b.tests.map((t) => RUNNERS[t.runner].program)),
);
for (const program of ['nice', ...programs])
  if (!onPath(program)) refuse(`${program} is not on PATH: export PATH as CLAUDE.md's "Environment" sets it`);

/** The test run under way, and the rule taken out while one is: a signal puts it back before the command stops. */
let running = null;
let taken = null;
const stop = (child, signal = 'SIGTERM') => {
  try {
    process.kill(-child.pid, signal); // its process group: flutter starts a tester and a compiler
  } catch {
    // It has already gone.
  }
};
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
])
  process.on(signal, () => {
    if (running) stop(running);
    let back = '';
    if (taken) {
      writeFileSync(taken.path, taken.before);
      back =
        changes(taken.file).length === 0
          ? ` ${taken.file} is back as committed.`
          : ` ${taken.file} was put back but differs from the commit: look at it before anything else.`;
    }
    console.log(`\nStopped by ${signal}.${back}`);
    process.exit(code);
  });

const work = mkdtempSync(join(tmpdir(), 'bites-'));
console.log(`Each test run's report and output: ${work}/<run>.json and <run>.log\n`);

/** Runs one test as the bite names it and reads its verdict. */
async function runTest(test, run) {
  const report = join(work, `${run}.json`);
  const log = join(work, `${run}.log`);
  const { program, args, cwd } = testCommand(test, report);
  const dir = join(root, cwd);
  // vitest writes its report to a file and prints the rest; flutter prints its report.
  const err = openSync(log, 'w');
  const out = test.runner === 'flutter' ? openSync(report, 'w') : err;
  const limit = RUNNERS[test.runner].minutes;
  const end = await new Promise((done) => {
    // In its own process group, so a stop reaches what it starts, and a ^C reaches this command first.
    const child = spawn('nice', ['-n', '15', program, ...args], {
      cwd: dir,
      stdio: ['ignore', out, err],
      detached: true,
    });
    running = child;
    let late = false;
    let kill;
    const timer = setTimeout(() => {
      late = true;
      stop(child);
      kill = setTimeout(() => stop(child, 'SIGKILL'), 10_000);
    }, limit * 60_000);
    let settled = false;
    const settle = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(kill);
      running = null;
      done(result);
    };
    child.on('error', (error) => settle({ error }));
    child.on('exit', (status, signal) => settle({ status, signal, late }));
  });
  closeSync(err);
  if (out !== err) closeSync(out);
  if (end.late) return { ok: false, why: `took longer than ${limit} minutes` };
  if (end.error) return { ok: false, why: `could not start: ${end.error.message}` };
  if (end.signal) return { ok: false, why: `stopped by ${end.signal}` };
  const output = readFileSync(log, 'utf8');
  if (test.runner === 'flutter') return flutterVerdict(readFileSync(report, 'utf8'), output);
  let parsed = null;
  try {
    parsed = JSON.parse(readFileSync(report, 'utf8'));
  } catch {
    // No report, or half of one: the verdict says so.
  }
  const named = join(dir, test.file);
  return vitestVerdict(parsed, output, existsSync(named) ? realpathSync(named) : named);
}

let ran = 0;
let failed = 0;
let retired = 0;
let runs = 0;
for (const [i, bite] of chosen.entries()) {
  if (bite.retired) {
    retired++;
    console.log(`${bite.id}: retired (${bite.retired.slice(0, 200)})`);
    continue;
  }
  ran++;
  const path = join(root, bite.file);
  if (!existsSync(path) || !statSync(path).isFile()) {
    failed++;
    console.log(`${bite.id}: FAIL ${bite.file} is not in the checkout`);
    continue;
  }
  const text = readFileSync(path, 'utf8');
  const out = takeOut(bite, text);
  if (out.why) {
    failed++;
    console.log(`${bite.id}: FAIL ${out.why}`);
    continue;
  }
  const lines = [];
  let ok = true;
  taken = { path, before: text, file: bite.file };
  writeFileSync(path, out.text);
  try {
    for (const test of bite.tests) {
      const verdict = await runTest(test, ++runs);
      lines.push(`${testLine(test, verdict)} [run ${runs}]`);
      ok &&= verdict.ok;
    }
  } finally {
    writeFileSync(path, text);
    taken = null;
  }
  // The whole checkout, not only the bite's file: a test that left a file behind fails the bite that
  // ran it, and no later bite runs on a checkout that is not as committed.
  const after = changes();
  const clean = after.length === 0;
  const listed = after
    .slice(0, 3)
    .map((c) => c.trim())
    .join('; ');
  if (!clean)
    lines.push(`  FAIL the checkout differs from the commit after the rule was put back: ${listed}`);
  ok &&= clean;
  if (!ok) failed++;
  console.log(`${bite.id}: ${ok ? 'ok' : 'FAIL'}\n${lines.join('\n')}`);
  if (!clean) {
    console.log(`The bites after it were not run (${chosen.length - i - 1} left).`);
    break;
  }
}
console.log(`\n${summary({ ran, failed, retired, ...(since === null ? {} : { left, since }) })}`);
process.exit(failed > 0 ? 1 : 0);
