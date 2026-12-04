// Probe (review B of I1a, F1): who reads an order of a sensitive Non-Medical item.
// Design 5.1: "a `sensitive` item also `patients.view_sensitive`, as a sensitive note type (all of
// which are Medical) is read, which is the sensitive projection a sensitive flag needs (PL-23)";
// PL-23's projection is patients.view_sensitive with the problem list's keys (projectionFor).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Permission } from '../src/auth/permissions.ts';
import { orderVisibleTo } from '../src/orders/rules.ts';
import { projectionFor } from '../src/patients/projection.ts';
import { noteReader } from '../src/sync/records.ts';

const platform = JSON.parse(
  readFileSync(new URL('../../../packages/presets/data/platform.json', import.meta.url), 'utf8'),
) as { originKey: string; platformVersion: number; body: { medical: boolean; sensitivity?: string } }[];
const kit = platform.find((e) => e.originKey === 'item.injection_kit' && e.platformVersion === 2)!;

// A custom role (0002: custom roles combine any existing keys): patients.view and
// patients.view_sensitive, neither encounters.chart nor billing.view_codes.
const keys = new Set<Permission>(['patients.view', 'patients.view_sensitive']);

describe('F1: an Injection kit order to a reader with view_sensitive but not the problem list', () => {
  it('the design: this reader has no sensitive projection', () => {
    expect(projectionFor(keys, 'portal').sensitive).toBe(false);
    expect(kit.body).toMatchObject({ medical: false, sensitivity: 'sensitive' });
  });

  it("orderVisibleTo fed the note reader's own fields (as 2.2 says orders are read) hides it", () => {
    const reader = noteReader(keys, 'chw', false);
    const shown = orderVisibleTo({
      isAuthor: false,
      isProgramAdmin: false,
      canViewPatients: true,
      readsMedical: reader.readsMedical,
      viewSensitive: reader.viewSensitive,
      chartsMedical: reader.chartsMedical,
      itemMedical: kit.body.medical,
      sensitivity: 'sensitive',
      fromNote: null,
      voided: false,
    });
    expect(shown.visible).toBe(false);
  });

  it('the vector case "a sensitive item to a reader with the sensitive projection" is a possible reader', () => {
    const vectors = JSON.parse(
      readFileSync(new URL('../../../packages/contract/test-vectors/order-rules.json', import.meta.url), 'utf8'),
    ) as { cases: { orderVisibleTo: { name: string; input: { readsMedical: boolean; viewSensitive: boolean } }[] } };
    const c = vectors.cases.orderVisibleTo.find((x) => x.name === 'a sensitive item to a reader with the sensitive projection')!;
    // The projection needs the problem list's keys, which is readsMedical (mayViewProblems).
    expect(!c.input.viewSensitive || c.input.readsMedical).toBe(true);
  });
});
