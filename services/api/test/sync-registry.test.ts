import { expect, it } from 'vitest';

// The entity registry (sync/entities/index.ts) and the entities that reach it (the first wave's
// review B, question 3): sync/entities/patient.ts imports patients/charts.ts, which imports the
// registry. Imported before the registry, as a route's handler may be, the patient module is still
// loading when the registry is made; a registry that read each entity's rules then would hold none
// for it. Its own test file, so nothing has loaded either module before this one does.

it('holds every entity’s rules whichever module is imported first', async () => {
  await import('../src/sync/entities/patient.ts');
  const registry = await import('../src/sync/entities/index.ts').then(
    (m) => m.RULES,
    (e: unknown) => e,
  );
  expect(registry).not.toBeInstanceOf(Error);
  const rules = registry as Record<string, { entity: string } | undefined>;
  const entities = Object.keys(rules);
  expect(entities).toContain('patient');
  expect(entities).toContain('encounter_order');
  expect(Object.fromEntries(entities.map((e) => [e, rules[e]?.entity]))).toEqual(
    Object.fromEntries(entities.map((e) => [e, e])),
  );
});
