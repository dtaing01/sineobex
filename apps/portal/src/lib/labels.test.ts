import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { syncEntityLabel, syncEntityNoun } from './labels';

// The review queue names a held change by its entity ("New order", "Patient alert: Ended"). The
// contract's list is read at run time, so an entity it gains is named in words or this fails, as
// the typecheck of the total record does.
const spec = JSON.parse(
  readFileSync(createRequire(import.meta.url).resolve('@sineobex/contract/openapi.json'), 'utf8'),
) as { components: { schemas: { ChangeEntity: { enum: string[] } } } };

describe('a synced record’s name on the portal', () => {
  it('names every entity a phone can send in words, never by its code', () => {
    const entities = spec.components.schemas.ChangeEntity.enum;
    expect(entities).toContain('encounter_order');
    for (const entity of entities) expect(syncEntityNoun(entity), entity).toMatch(/^[A-Za-z][A-Za-z -]*$/);
  });

  it('names an order and a patient alert in the phone’s words', () => {
    expect(syncEntityNoun('encounter_order')).toBe('order');
    expect(syncEntityLabel('encounter_order')).toBe('Order');
    expect(syncEntityNoun('patient_alert')).toBe('patient alert');
    expect(syncEntityLabel('patient_alert')).toBe('Patient alert');
  });
});
