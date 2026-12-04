// Runs each bite of a bites file against a worktree: takes the rule out, runs the tests the bite
// names, and counts it only when every test that ran and failed failed on an assertion. A load
// error, a suite or hook error (a database that refused the connection among them), a throw that
// is not an assertion, or nothing failing is a FAIL, never a bite. Puts the rule back and checks
// the file is as committed. A bite with a `retired` field is listed, not run.
// From I1a's run-bites.mjs, which read only the bites.json beside it; this one takes the file.
//
// A widget test's failure reaches flutter's JSON reporter as flutter_test's own words ('Test failed.
// See exception logs above.', registered as a String by test_exception_reporter.dart), never as the
// TestFailure, so its error event's isFailure is false even when an expect failed. Such an error
// counts as an assertion when every exception flutter_test printed for that test is a TestFailure
// ('The following TestFailure was thrown'), and there is at least one. Anything else it printed is a
// FAIL: an assertion (a pumpAndSettle time-out is a FlutterError, so one too), a StateError, a
// number, 'Multiple exceptions' or 'Another exception was thrown'. w2fix-r6 found the gap (its
// report's "The bite runner reads no widget test failure as an assertion"): before, every widget
// test's bite read "not an assertion", a FAIL, never a false bite.
//
//   node run-bites2.mjs <bites.json> <worktree> [id...]
//
// Each test is {runner: "vitest" | "flutter", file, name?, cwd?}; cwd is from the repository root
// (vitest's default services/api, flutter's apps/mobile). Tests run under nice -n 15, against
// TEST_ADMIN_DATABASE_URL when it is set (local Postgres otherwise).
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const [bitesPath, root, ...ids] = process.argv.slice(2);
if (!bitesPath || !root) {
  console.error('usage: node run-bites2.mjs <bites.json> <worktree> [id...]');
  process.exit(2);
}
const only = new Set(ids);
const bites = JSON.parse(readFileSync(bitesPath, 'utf8'));
const env = {
  ...process.env,
  PATH: `/opt/flutter/bin:/opt/bin:${process.env.PATH}`,
  TEST_ADMIN_DATABASE_URL:
    process.env.TEST_ADMIN_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres',
};
const work = mkdtempSync(join(dirname(resolve(bitesPath)), 'bite-out-'));
let failures = 0;
let retired = 0;
let ran = 0;
let reports = 0;

function firstError(text) {
  return text.split('\n').find((l) => /\w*Error\b:|ECONNREFUSED/.test(l))?.trim() ?? '(no error line)';
}

function vitest(test) {
  const cwd = join(root, test.cwd ?? 'services/api');
  const out = join(work, `v-${++reports}.json`);
  const args = ['-n', '15', 'pnpm', '-s', 'vitest', 'run', test.file, '--reporter=json', '--reporter=default', `--outputFile.json=${out}`];
  if (test.name) args.push('-t', test.name);
  const run = spawnSync('nice', args, { cwd, env, encoding: 'utf8', timeout: 900_000, maxBuffer: 1 << 28 });
  if (!existsSync(out)) return { ok: false, why: 'no report' };
  const report = JSON.parse(readFileSync(out, 'utf8'));
  const done = [];
  for (const file of report.testResults) {
    if (file.status === 'failed' && file.assertionResults.every((a) => a.status !== 'failed')) {
      const said = String(file.message ?? '') || firstError(`${run.stdout ?? ''}\n${run.stderr ?? ''}`);
      return { ok: false, why: `suite error: ${said.slice(0, 300)}` };
    }
    for (const a of file.assertionResults) if (a.status === 'passed' || a.status === 'failed') done.push(a);
  }
  const failed = done.filter((a) => a.status === 'failed');
  if (failed.length === 0) return { ok: false, why: `nothing failed (${done.length} ran)` };
  const odd = failed.filter((a) => !/AssertionError|\bexpected\b/.test(String(a.failureMessages?.[0] ?? '')));
  if (odd.length) {
    return { ok: false, why: `not an assertion: ${odd[0].fullName}: ${String(odd[0].failureMessages[0]).slice(0, 300)}` };
  }
  return { ok: true, why: `${failed.length}/${done.length} failed on an assertion` };
}

// Why a flutter error event is not an assertion, or null when it is one.
function notAssertion(events, error) {
  if (error.isFailure) return null;
  if (!String(error.error).startsWith('Test failed. See exception logs above.')) return String(error.error).slice(0, 300);
  const text = events
    .filter((e) => e.type === 'print' && e.testID === error.testID)
    .map((e) => e.message)
    .join('\n');
  const kinds = [...text.matchAll(/The following (.+?) was thrown/g)].map((m) => m[1]);
  const other = /Another exception was thrown|The number .* was thrown/.test(text);
  if (kinds.length && kinds.every((k) => k === 'TestFailure') && !other) return null;
  return [...kinds, ...(other ? ['another exception'] : [])].join(', ') || 'no exception printed';
}

function flutter(test) {
  const cwd = join(root, test.cwd ?? 'apps/mobile');
  const args = ['-n', '15', 'flutter', 'test', test.file, '--reporter', 'json'];
  if (test.name) args.push('--plain-name', test.name);
  const run = spawnSync('nice', args, { cwd, env, encoding: 'utf8', timeout: 1_200_000, maxBuffer: 1 << 28 });
  const events = (run.stdout ?? '')
    .split('\n')
    .filter((l) => l.startsWith('{'))
    .flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    });
  const errors = events.filter((e) => e.type === 'error');
  const done = events.filter((e) => e.type === 'testDone' && !e.hidden);
  const failed = done.filter((e) => e.result !== 'success');
  if (/Compilation failed|Error: /.test(run.stdout ?? '') && failed.length === 0) {
    return { ok: false, why: 'load error' };
  }
  if (failed.length === 0) return { ok: false, why: `nothing failed (${done.length} ran)` };
  const odd = errors.map((e) => notAssertion(events, e)).filter((why) => why !== null);
  if (odd.length) return { ok: false, why: `not an assertion: ${odd[0]}` };
  return { ok: true, why: `${failed.length}/${done.length} failed on an assertion` };
}

for (const bite of bites) {
  if (only.size && !only.has(bite.id)) continue;
  if (bite.retired) {
    retired++;
    console.log(`${bite.id}: retired (${String(bite.retired).slice(0, 200)})`);
    continue;
  }
  ran++;
  const path = join(root, bite.file);
  const before = readFileSync(path, 'utf8');
  const count = before.split(bite.old).length - 1;
  if (count !== 1) {
    failures++;
    console.log(`${bite.id}: FAIL old text found ${count} times in ${bite.file}`);
    continue;
  }
  // A function, so a $ in the new text is never read as a replacement pattern.
  writeFileSync(path, before.replace(bite.old, () => bite.new));
  const lines = [];
  let ok = true;
  try {
    for (const test of bite.tests) {
      const r = test.runner === 'flutter' ? flutter(test) : vitest(test);
      lines.push(`  ${test.runner} ${test.file}${test.name ? ` -t "${test.name}"` : ''}: ${r.ok ? 'bites' : 'FAIL'} (${r.why})`);
      ok &&= r.ok;
    }
  } finally {
    writeFileSync(path, before);
  }
  const clean = spawnSync('git', ['-C', root, 'diff', '--quiet', '--', bite.file]).status === 0;
  if (!clean) lines.push('  FAIL file differs from the commit after restoring');
  ok &&= clean;
  if (!ok) failures++;
  console.log(`${bite.id}: ${ok ? 'ok' : 'FAIL'}\n${lines.join('\n')}`);
  if (!clean) break;
}
console.log(`\n${ran} bites run, ${ran - failures} bite, ${failures} failed; ${retired} retired`);
process.exit(failures ? 1 : 0);
