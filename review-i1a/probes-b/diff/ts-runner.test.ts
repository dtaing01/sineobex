// Review B of I1a: the server's answers to the differential's inputs (PROBE_IN), written to PROBE_OUT.
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { chartBanners, patientAlertShown } from '../src/alerts/banners.ts';
import { alertVisibleTo, outingOver, outingUnderway } from '../src/inventory/rules.ts';
import { allergyMatches, allergyOutcome } from '../src/orders/allergy-check.ts';
import { mayOrderItem, orderProblem, orderVisibleTo } from '../src/orders/rules.ts';

type Case = { tag: string; input: any };
const calls: Record<string, (i: any) => unknown> = {
  outingOver, outingUnderway, alertVisibleTo, mayOrderItem, orderVisibleTo, allergyMatches, allergyOutcome, chartBanners, patientAlertShown,
  orderProblem: (i) => orderProblem(i.value, i.item),
};

it('answers every input', () => {
  const inputs = JSON.parse(readFileSync(process.env.PROBE_IN!, 'utf8')) as Record<string, Case[]>;
  const out: Record<string, unknown[]> = {};
  for (const [fn, cases] of Object.entries(inputs)) {
    const call = calls[fn];
    if (!call) continue;
    out[fn] = cases.map((c) => {
      try {
        return { answer: call(c.input) ?? null };
      } catch (e) {
        return { throws: (e as Error).name };
      }
    });
  }
  writeFileSync(process.env.PROBE_OUT!, JSON.stringify(out));
  expect(Object.keys(out).length).toBeGreaterThan(5);
});
