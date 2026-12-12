import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

// tools/ci-local.sh runs the database and API suites side by side: each test file makes its own
// scratch database (@sineobex/db/testing), so neither waits on the other (plan risk 12). Its step
// runs here as the script has it, with a stand-in pnpm on PATH: local CI must still fail when either
// suite does, and show both suites' output.

const script = readFileSync(new URL('../ci-local.sh', import.meta.url), 'utf8');
const lines = script.split('\n');
const from = lines.findIndex((line) => line.startsWith('step "Database and API tests"'));
const to = lines.findIndex((line, i) => i > from && line.startsWith('step "'));
const stepText = lines.slice(from, to).join('\n');

let dir;
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/**
 * Runs the step with a pnpm that stands in for `pnpm -s --filter <package> test`: it says which
 * suite ran, waits until the other has started (so one after another, the first never ends), and
 * fails for each package in `failing`.
 */
function runStep(failing = []) {
  dir = mkdtempSync(join(tmpdir(), 'ci-local-'));
  const pnpm = join(dir, 'pnpm');
  writeFileSync(
    pnpm,
    [
      '#!/usr/bin/env bash',
      'suite=${3#@sineobex/}',
      `touch "${dir}/$suite.started"`,
      'other=db; [ "$suite" = db ] && other=api',
      `for _ in $(seq 50); do [ -e "${dir}/$other.started" ] && break; sleep 0.1; done`,
      `[ -e "${dir}/$other.started" ] || { echo "the $suite suite ran alone"; exit 1; }`,
      'echo "the $suite suite ran"',
      `case " ${failing.join(' ')} " in *" $suite "*) exit 1 ;; esac`,
      '',
    ].join('\n'),
  );
  chmodSync(pnpm, 0o755);
  const program = `set -euo pipefail\nstep() { :; }\n${stepText}\necho "the step passed"`;
  const run = spawnSync('bash', ['-c', program], {
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
    encoding: 'utf8',
    timeout: 30_000,
  });
  return { status: run.status, out: `${run.stdout}${run.stderr}` };
}

describe('local CI’s database and API tests', () => {
  it('run side by side and pass when both pass', () => {
    const { status, out } = runStep();
    expect(out).toContain('the db suite ran\n');
    expect(out).toContain('the api suite ran\n');
    expect(out).toContain('the step passed');
    expect(status).toBe(0);
  });

  it('fail when the API tests fail, showing both suites', () => {
    const { status, out } = runStep(['api']);
    expect(out).toContain('the db suite ran\n');
    expect(out).toContain('the api suite ran\n');
    expect(out).toContain('The API tests failed.');
    expect(out).not.toContain('the step passed');
    expect(status).toBe(1);
  });

  it('fail when the database tests fail, showing both suites', () => {
    const { status, out } = runStep(['db']);
    expect(out).toContain('the db suite ran\n');
    expect(out).toContain('the api suite ran\n');
    expect(out).toContain('The database tests failed.');
    expect(out).not.toContain('the step passed');
    expect(status).toBe(1);
  });
});
