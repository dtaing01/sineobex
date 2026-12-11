#!/usr/bin/env node
// I0-words-fix's bites, run as tools/bites.mjs runs a bites file, for the portal's end-to-end
// cases, which tools/bites.mjs has no runner for yet (until it has, this runs them; review A's
// RA-8). For each bite of the file it takes the rule out in a scratch worktree at <rev>, builds the
// portal there, prepares the end-to-end database (tools/e2e-db.sh) and runs the cases the bite
// names, both under the lock, then says whether they bit: each named case ran and failed, and every
// error of each failed on an assertion (an expect's own failure: "expect(received)…" or
// "expect(locator)…"). A case that passed, was not found, timed out, or failed on anything else (a
// page closed, a server that did not start) is a FAIL, never a bite. It puts the rule back after
// each bite and checks the worktree is as committed, or stops there.
//
//   CI_LOCK=<lock file> ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres \
//   PW_CHROMIUM_PATH=/opt/pw-browsers/chromium \
//     node docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix-bites.mjs \
//       <bites.json> <rev> [--work <dir>] [--keep] [id...]
//
// A test is {"runner": "playwright", "file": "e2e/<spec>.ts", "name": "<the case's title>"}, its
// file from apps/portal; it runs in the desktop project, and in the narrow one too when its title
// carries @responsive. The worktree is made at <rev> in <dir> (a new folder under the system's
// temporary folder if none), installed once, and removed at the end unless --keep. A bite of a file
// under apps/portal/e2e/ needs no build of its own: the portal is built once from the committed
// source for those, and again with each other bite's rule taken out. Every run's output and
// Playwright's JSON report go to <dir>/../<name>-logs. Exit: 0 every bite that ran bit; 1 one did
// not, or could not run; 2 nothing ran (the arguments or the bites file).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const [, value] = args.splice(i, 2);
  return value;
};
const keep = args.includes('--keep') ? (args.splice(args.indexOf('--keep'), 1), true) : false;
const workArg = flag('--work');
const [bitesFile, rev, ...only] = args;
const lock = process.env.CI_LOCK;
if (!bitesFile || !rev || !lock || !process.env.ADMIN_URL) {
  console.error(
    'usage: CI_LOCK=<lock> ADMIN_URL=<admin url> node i0-words-fix-bites.mjs <bites.json> <rev> [--work <dir>] [--keep] [id...]',
  );
  process.exit(2);
}
const bites = JSON.parse(readFileSync(resolve(bitesFile), 'utf8')).filter(
  (b) => !b.retired && (only.length === 0 || only.includes(b.id)),
);
if (bites.length === 0) {
  console.error('no bite to run');
  process.exit(2);
}
for (const b of bites) {
  if (!b.tests?.length || b.tests.some((t) => t.runner !== 'playwright' || !t.file || !t.name)) {
    console.error(`${b.id}: every test must be {"runner": "playwright", "file": ..., "name": ...}`);
    process.exit(2);
  }
}

const repo = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const work = resolve(workArg ?? join(mkdtempSync(join(tmpdir(), 'i0wf-bites-')), 'wt'));
const logs = join(dirname(work), `${basename(work)}-logs`);
mkdirSync(logs, { recursive: true });
const run = (cmd, argv, opts = {}) =>
  spawnSync(cmd, argv, { cwd: work, encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
const log = (name, r) => writeFileSync(join(logs, name), `${r.stdout ?? ''}\n${r.stderr ?? ''}`);

console.log(`worktree ${work} at ${rev}; logs ${logs}`);
execFileSync('git', ['-C', repo, 'worktree', 'add', '--detach', work, rev], { stdio: 'inherit' });
let restore = null;
const cleanUp = () => {
  if (restore) restore();
  if (!keep) spawnSync('git', ['-C', repo, 'worktree', 'remove', '--force', work]);
};
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    cleanUp();
    process.exit(signal === 'SIGINT' ? 130 : 143);
  });
}

const installed = run('pnpm', ['install', '--frozen-lockfile', '--prefer-offline']);
log('install.log', installed);
if (installed.status !== 0) {
  console.error(`install failed (${join(logs, 'install.log')})`);
  cleanUp();
  process.exit(2);
}

const env = { ...process.env, PORTAL_ENV: 'test', NEXT_TELEMETRY_DISABLED: '1' };
function build(label) {
  const r = run('nice', ['-n', '10', 'pnpm', '--filter', '@sineobex/portal', 'build'], { env });
  log(`build-${label}.log`, r);
  return r.status === 0;
}

// The expect matchers' own failures: "expect(received).toBe…", "expect(locator).toHaveText…", with
// or without a message of the case's before them. A test's time-out is not one, nor a closed page.
// The reporter's colours, built from the escape character's code: a regular expression may not hold it.
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
const onAssertion = (e) => {
  const text = String(e?.message ?? '').replace(ANSI, '');
  return (
    /(^|\n)\s*(Error: )?(Timed out \d+ms waiting for )?expect(\.[a-z]+)?\((received|locator|page)\)/i.test(
      text,
    ) && !/Test timeout of \d+ms exceeded/.test(text)
  );
};
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function cases(id, tests) {
  // Each case in a run of its own, after one database for them all: most specs run their cases in
  // series, so a case that failed would leave the next case of its spec unrun.
  const reports = tests.map((t, i) => join(logs, `${id}-${i + 1}.json`));
  const script = [
    'set -e',
    'tools/e2e-db.sh',
    'cd apps/portal',
    ...tests.map((t, i) => {
      const projects = ['--project=desktop', ...(t.name.includes('@responsive') ? ['--project=narrow'] : [])];
      return `PLAYWRIGHT_JSON_OUTPUT_NAME="$REPORT_${i}" pnpm exec playwright test '${t.file}' ${projects.join(' ')} --reporter=json -g "$GREP_${i}" || true`;
    }),
  ].join('\n');
  const vars = Object.fromEntries(
    tests.flatMap((t, i) => [
      [`GREP_${i}`, escape(t.name)],
      [`REPORT_${i}`, reports[i]],
    ]),
  );
  const r = run('flock', [lock, 'nice', '-n', '10', 'bash', '-c', script], {
    env: { ...env, CI: '1', ...vars },
  });
  log(`${id}.log`, r);
  return tests.map((t, i) => verdict(t, reports[i], r.status, join(logs, `${id}.log`)));
}

function verdict(t, report, status, output) {
  let json;
  try {
    json = JSON.parse(readFileSync(report, 'utf8'));
  } catch {
    return { t, ok: false, why: `no report (exit ${status}; ${output})` };
  }
  const found = [];
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) found.push(spec);
    for (const s of suite.suites ?? []) walk(s);
  };
  for (const s of json.suites ?? []) walk(s);
  const specs = found.filter((s) => s.title === t.name && s.file.endsWith(basename(t.file)));
  if (specs.length === 0) return { t, ok: false, why: 'not found' };
  for (const spec of specs) {
    // A case not run (a run stopped before it, or no project of the run takes it) is no bite.
    if (spec.tests.length === 0) return { t, ok: false, why: 'did not run' };
    for (const test of spec.tests) {
      if (test.results.length === 0) return { t, ok: false, why: `did not run (${test.projectName})` };
      for (const result of test.results) {
        if (result.status === 'passed') return { t, ok: false, why: `passed (${test.projectName})` };
        if (result.status !== 'failed')
          return { t, ok: false, why: `${result.status} (${test.projectName})` };
        const errors = result.errors?.length ? result.errors : [result.error];
        const bad = errors.find((e) => !onAssertion(e));
        if (bad)
          return {
            t,
            ok: false,
            why: `failed, not on an assertion: ${
              String(bad?.message ?? '')
                .replace(ANSI, '')
                .split('\n')[0]
            }`,
          };
      }
    }
  }
  const first = String(specs[0].tests[0].results[0].errors?.[0]?.message ?? '').replace(ANSI, '');
  return { t, ok: true, why: first.split('\n').filter(Boolean).slice(0, 3).join(' / ') };
}

const clean = () => run('git', ['status', '--porcelain']).stdout.trim() === '';
const e2eOnly = (b) => b.file.startsWith('apps/portal/e2e/');
let built = null; // 'clean' or the id of the bite whose rule the build lacks
let failed = 0;
for (const b of [...bites.filter(e2eOnly), ...bites.filter((x) => !e2eOnly(x))]) {
  const path = join(work, b.file);
  const text = readFileSync(path, 'utf8');
  if (text.split(b.old).length !== 2) {
    console.log(`FAIL ${b.id}: its old text is not found exactly once in ${b.file}`);
    failed++;
    continue;
  }
  if (e2eOnly(b) && built !== 'clean') {
    if (!build('clean')) {
      console.log(`FAIL ${b.id}: the portal did not build (${join(logs, 'build-clean.log')})`);
      failed++;
      continue;
    }
    built = 'clean';
  }
  restore = () => writeFileSync(path, text);
  writeFileSync(
    path,
    text.replace(b.old, () => b.new),
  );
  if (!e2eOnly(b)) {
    built = b.id;
    if (!build(b.id)) {
      restore();
      restore = null;
      console.log(
        `FAIL ${b.id}: the portal did not build with the rule out (${join(logs, `build-${b.id}.log`)})`,
      );
      failed++;
      continue;
    }
  }
  const verdicts = cases(b.id, b.tests);
  restore();
  restore = null;
  if (!clean()) {
    console.log(`STOP ${b.id}: the worktree is not as committed after putting the rule back`);
    process.exit(1);
  }
  const bit = verdicts.every((v) => v.ok);
  if (!bit) failed++;
  console.log(`${bit ? 'BIT ' : 'FAIL'} ${b.id}`);
  for (const v of verdicts) console.log(`  ${v.ok ? 'bit ' : 'FAIL'} ${v.t.file} › ${v.t.name}: ${v.why}`);
}
cleanUp();
process.exit(failed ? 1 : 0);
