import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { allergyMatches } from '../src/orders/allergy-check.ts';
import { createHarness, type Harness } from './harness.ts';
import { createPatient, logSpy } from './patient-fixtures.ts';
import { archiveDirect, insertPreset, platformIds } from './presets-fixtures.ts';
import {
  clinician,
  FakePhone,
  push,
  register,
  results,
  setupTeam,
  visitOf,
  type Change,
  type Clinician,
  type Team,
} from './sync-fixtures.ts';

// Verification probe (I1b-fix, check 5): every allergyMatches vector of
// packages/contract/test-vectors/allergy-check.json, through an order pushed to the API. The test
// server runs the same cases (apps/mobile/test/zz_ver/allergy_orders_probe_test.dart); a script
// compares both with the vector's answer. Every person and reason is made up.

interface VectorAllergy {
  id: string;
  substance: string;
  status: 'active' | 'entered_in_error';
}
interface VectorCase {
  name: string;
  input: { itemName: string; allergenTerms: string[]; allergies: VectorAllergy[] };
  expected: string[] | null;
}

const vectors = JSON.parse(
  readFileSync(
    process.env.ALLERGY_CASES ?? new URL('../../../packages/contract/test-vectors/allergy-check.json', import.meta.url),
    'utf8',
  ),
) as { cases: { allergyMatches: VectorCase[] } };

describe('verification probe: the allergy check through orders', () => {
  const spy = logSpy();
  let h: Harness;
  let t: Team;
  let ana: Clinician;
  let admin: { phone: FakePhone; send: (...c: Change[]) => Promise<{ status: string }[]> };
  let otc: string;

  beforeAll(async () => {
    h = await createHarness({ log: spy.log });
    t = await setupTeam(h);
    otc = (await platformIds(h, t.teamId))['order_category.otc']!;
    ana = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'attending');
    const phone = await FakePhone.create();
    await register(h, phone, t.adminToken, t.teamId);
    admin = { phone, send: async (...c) => results((await push(h, phone, t.adminToken, t.teamId, c)).body) };
  });
  afterAll(() => h.close());

  it('records each vector case through an order', async () => {
    const out: unknown[] = [];
    for (const [k, c] of vectors.cases.allergyMatches.entries()) {
      const body: Record<string, unknown> = {
        name: c.input.itemName,
        categoryId: otc,
        unit: 'tablet',
        medical: true,
        captureLot: false,
        result: null,
        ...(c.input.allergenTerms.length > 0 ? { allergenTerms: c.input.allergenTerms } : {}),
      };
      let itemId: string;
      try {
        itemId = (await insertPreset(h, t.teamId, 'item', body, t.adminId)).id;
      } catch (e) {
        out.push({ name: c.name, error: `item: ${String(e).slice(0, 160)}` });
        continue;
      }
      let patient: { id: string; allergyIds: string[] };
      try {
        patient = await createPatient(h, t.teamId, t.adminId, {
          preferredName: `Demo V${k}`,
          allergies: c.input.allergies.map((a) => ({ substance: a.substance })),
        });
      } catch (e) {
        out.push({ name: c.name, error: `allergy: ${String(e).slice(0, 160)}` });
        continue;
      }
      const idOf = new Map(c.input.allergies.map((a, i) => [a.id, patient.allergyIds[i]!]));
      for (const a of c.input.allergies) {
        if (a.status !== 'entered_in_error') continue;
        const mark = await admin.phone.change({
          entity: 'patient_allergy',
          recordId: idOf.get(a.id)!,
          op: 'set',
          field: 'enteredInError',
          value: { reason: 'Demo: recorded on the wrong patient' },
        });
        expect((await admin.send(mark)).map((r) => r.status)).toEqual(['accepted']);
      }
      const visit = await visitOf(ana, patient.id);
      const pure = allergyMatches(c.input);
      const expected = (c.expected ?? pure).map((id) => idOf.get(id)!);
      const all = c.input.allergies.map((a) => idOf.get(a.id)!);
      const tries: { label: string; ids: string[] | null }[] = [
        { label: 'no override', ids: null },
        { label: 'override the expected', ids: expected.length > 0 ? expected : null },
        { label: 'override every allergy', ids: all.length > 0 ? all : null },
        { label: 'override all but the first expected', ids: expected.length > 0 ? all.filter((id) => id !== expected[0]) : null },
      ];
      const answers: unknown[] = [];
      for (const tr of tries) {
        const made = await ana.phone.change({
          entity: 'encounter_order',
          op: 'create',
          value: {
            encounterId: visit.encounterId,
            itemId,
            itemVersion: 1,
            quantity: 1,
            locationId: null,
            outingId: null,
            source: 'manual',
            bundleId: null,
            bundleVersion: null,
            mapId: null,
            noteId: null,
            labResult: null,
            lot: null,
            expiry: null,
            allergyOverride:
              tr.ids === null || tr.ids.length === 0
                ? null
                : { allergyIds: tr.ids, reason: 'Demo: took it last month with no reaction' },
          },
        });
        const [r] = (await ana.send(made)) as unknown as {
          status: string;
          reason?: string;
          details?: { flags?: string[]; problems?: unknown };
        }[];
        answers.push({
          label: tr.label,
          sent: tr.ids === null || tr.ids.length === 0 ? 'none' : tr.ids.length,
          status: r!.status,
          reason: r!.reason ?? null,
          flags: r!.details?.flags ?? [],
        });
      }
      out.push({ name: c.name, vector: c.expected?.length ?? null, pure: pure.length, expectedCount: expected.length, answers });
      // A team's active items hold one name each: free it for the next case of the same name.
      await archiveDirect(h, t.teamId, itemId, t.adminId);
    }
    writeFileSync(process.env.ALLERGY_OUT ?? '/dev/null', JSON.stringify(out, null, 1));
  }, 600_000);
});
