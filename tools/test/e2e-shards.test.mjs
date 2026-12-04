import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { boundTo, ciJobs, matrixValues } from './workflow.mjs';

// The portal's end-to-end tests run in shards (Playwright's --shard): in CI each on a runner and a
// database of its own, in tools/ci-local.sh one after another, each on a fresh database. Every test
// runs once only while the shards run are 1 to their count, the count Playwright is given, and local
// CI runs the same ones (risks 11 and 12 of the plan's section 8; phase 6 design 2.3).

const repo = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, repo), 'utf8');

const portal = ciJobs(read('.github/workflows/ci.yml')).find((j) => j.id === 'portal');
const shards = matrixValues(portal?.block ?? '', 'shard') ?? [];

describe('the portal job', () => {
  it('runs shards 1 to their count, each once', () => {
    expect(shards.length).toBeGreaterThan(1);
    expect(shards).toEqual(shards.map((_, i) => String(i + 1)));
  });

  it('gives Playwright its shard out of that count', () => {
    const shard = boundTo(portal.block, 'matrix.shard');
    const count = boundTo(portal.block, 'strategy.job-total');
    expect(shard).toBeDefined();
    expect(count).toBeDefined();
    expect(portal.block).toContain(`test:a11y --shard="$${shard}/$${count}"`);
  });

  it('prepares a database of its own on each runner', () => {
    expect(portal.block).toMatch(/^ {4}services:\n {6}postgres:$/m);
    expect(portal.block).toMatch(/^ +run: tools\/e2e-db\.sh$/m);
  });
});

describe('local CI', () => {
  const script = read('tools/ci-local.sh');
  const loop = /^for shard in \$\(seq "\$E2E_SHARDS"\); do\n([\s\S]*?)\ndone$/m.exec(script)?.[1] ?? '';

  it('runs the shards CI runs', () => {
    expect(/^E2E_SHARDS=(\d+)$/m.exec(script)?.[1]).toBe(String(shards.length));
    expect(loop).toContain('test:a11y --shard="$shard/$E2E_SHARDS"');
  });

  // A spec that reads another's data fails here as it would on its own runner.
  it('runs each shard on a fresh database', () => {
    const fresh = loop.indexOf('tools/e2e-db.sh');
    expect(fresh).toBeGreaterThanOrEqual(0);
    expect(fresh).toBeLessThan(loop.indexOf('--shard='));
  });
});

describe('a spec file that runs its describes apart', () => {
  // A shard takes whole test groups: by default a file's tests for one project. A file in mode
  // 'parallel' makes each test a group, and each describe in mode 'default' one, its tests in order;
  // a describe left without it would have its tests shared among shards.
  const dir = new URL('apps/portal/e2e/', repo);
  const apart = readdirSync(dir)
    .filter((file) => file.endsWith('.spec.ts'))
    .map((file) => ({ file, text: readFileSync(new URL(file, dir), 'utf8') }))
    .filter(({ text }) => /^test\.describe\.configure\(\{ mode: 'parallel' \}\);$/m.test(text));

  it('knows the files it is held to', () => {
    expect(apart.map(({ file }) => file)).toContain('presets-pages.spec.ts');
  });

  it('keeps each describe’s tests together, in order', () => {
    for (const { file, text } of apart) {
      const lines = text.split('\n');
      lines.forEach((line, i) => {
        if (line.startsWith('test.describe('))
          expect(lines[i + 1], `${file}:${i + 1}`).toBe("  test.describe.configure({ mode: 'default' });");
      });
    }
  });
});
