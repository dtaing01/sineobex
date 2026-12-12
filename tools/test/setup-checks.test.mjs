import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ciJobs, standsFor } from './workflow.mjs';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

/** The checks the setup page says branch protection requires. */
function requiredChecks(setup) {
  const bullet = setup.split('\n').find((line) => line.startsWith('- **Branch protection on `main`:**'));
  const list = /as a CI check \((.+?)\); a name here/.exec(bullet ?? '')?.[1];
  if (!list) throw new Error('docs/setup.md has no list of required checks');
  return [...list.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
}

describe('the setup page', () => {
  const jobs = ciJobs(read('.github/workflows/ci.yml'));
  const stoodFor = new Set(jobs.flatMap((j) => standsFor(j, jobs)));

  // A required check no job reports holds every pull request open, waiting for it; a job left off
  // the list is one a red run doesn't stop from merging. A job another stands for is left off: the
  // other fails when it does, and its own names change with its matrix.
  it('requires exactly the checks CI reports, but those another job stands for', () => {
    const listed = requiredChecks(read('docs/setup.md'));
    const required = jobs.filter((j) => !stoodFor.has(j.id)).flatMap((j) => j.names);
    expect(required).toContain('Migrations and API tests (Postgres 17)');
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual([...required].sort());
  });

  // The portal's end-to-end shards (tools/test/e2e-shards.test.mjs): branch protection names one
  // check for them, however many there are.
  it('requires one portal end-to-end check, which stands for every shard', () => {
    expect(jobs.find((j) => j.id === 'portal')?.names.length).toBeGreaterThan(1);
    expect(stoodFor.has('portal')).toBe(true);
    expect(jobs.filter((j) => standsFor(j, jobs).includes('portal')).map((j) => j.names)).toEqual([
      ['Portal end-to-end and accessibility'],
    ]);
  });
});

describe('a job that stands for others', () => {
  const job = (id, ...lines) => ({ id, names: [id], needs: [], block: [`  ${id}:`, ...lines].join('\n') });
  const shards = job('shards', '    runs-on: ubuntu-latest');
  const gate = (...lines) => ({ ...job('gate', ...lines), needs: ['shards'] });
  const standsForIn = (g, needed = shards) => standsFor(g, [needed, g]);
  const always = '    if: ${{ always() }}';
  const bound = '          RESULT: ${{ needs.shards.result }}';
  const check = '          test "$RESULT" = success';
  /** The gate as CI writes it: its check is one step, binding the result and testing it. */
  const stepped = (...stepKeys) =>
    gate(
      always,
      '    steps:',
      '      - name: Every shard passed',
      ...stepKeys,
      '        env:',
      bound,
      '        run: |',
      check,
    );

  it('runs whatever their result and fails unless they passed', () => {
    expect(standsForIn(gate(always, bound, check))).toEqual(['shards']);
    expect(standsForIn(stepped())).toEqual(['shards']);
  });

  it('is not one when a failure would skip it, and a skipped check passes', () => {
    expect(standsForIn(gate(bound, check))).toEqual([]);
  });

  it('is not one when it passes whatever they did', () => {
    expect(standsForIn(gate(always, bound, '          echo "$RESULT"'))).toEqual([]);
    expect(standsForIn(gate(always, bound, '          test "$OTHER" = success'))).toEqual([]);
  });

  it('stands only for the jobs whose result it checks', () => {
    const other = '          RESULT: ${{ needs.other.result }}';
    expect(standsForIn(gate(always, other, check))).toEqual([]);
  });

  // Review finding RB-1: each of these lets the gate pass with a shard failed or cut short.
  it('is not one when its check may fail, or runs only on a condition', () => {
    expect(standsForIn(stepped('        continue-on-error: true'))).toEqual([]);
    expect(standsForIn(stepped("        if: ${{ needs.shards.result == 'success' }}"))).toEqual([]);
    expect(standsForIn({ ...stepped(), block: `${stepped().block}\n    continue-on-error: true` })).toEqual(
      [],
    );
    const conditionFirst = gate(
      always,
      '    steps:',
      '      - if: ${{ success() }}',
      '        env:',
      bound,
      '        run: |',
      check,
    );
    expect(standsForIn(conditionFirst)).toEqual([]);
  });

  it('stands for no job allowed to fail, which reads as passed to the jobs that need it', () => {
    expect(
      standsForIn(stepped(), job('shards', '    continue-on-error: true', '    runs-on: ubuntu-latest')),
    ).toEqual([]);
  });
});

// A step allowed to fail passes its job, and a job allowed to fail reads as passed to the jobs that
// need it, so a failing check could merge with no gate to see it: one on the shard job's own
// Playwright step would hide the end-to-end tests from every job (the wave's second review).
describe('the CI workflow', () => {
  it('lets no job or step pass when it fails', () => {
    expect(read('.github/workflows/ci.yml')).not.toMatch(/continue-on-error/);
  });
});

describe('the check names a job reports', () => {
  const workflow = (...job) => ['on: push', 'jobs:', ...job, ''].join('\n');

  it('are a matrix job’s once for each value, with their count', () => {
    const [job] = ciJobs(
      workflow(
        '  shards:',
        '    name: Shards (${{ matrix.shard }} of ${{ strategy.job-total }})',
        '    strategy:',
        '      matrix:',
        '        shard: [1, 2, 3]',
      ),
    );
    expect(job.names).toEqual(['Shards (1 of 3)', 'Shards (2 of 3)', 'Shards (3 of 3)']);
  });

  // A name read with its expression left in would be listed as a check no job reports.
  it('are refused when an expression is left that the tests can’t read', () => {
    expect(() => ciJobs(workflow('  other:', '    name: Other (${{ github.ref }})'))).toThrow(
      /can't read: Other/,
    );
  });
});
