import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  absorbs,
  alertEffect,
  alertVisibleTo,
  countDelta,
  outingOf,
  outingOver,
  outingUnderway,
  STOCK_ALERT_KINDS,
  type AlertEffect,
  type StockAlertKind,
} from '../src/inventory/rules.ts';

// The rules of stock, its alerts and the outings a movement falls on are data (phase 6 design 5.3):
// the answers live in packages/contract/test-vectors/stock-rules.json, which the phone's
// apps/mobile/test/inventory/rules_test.dart reads too. This reader holds no answer of its own.

interface Case {
  name: string;
  input: unknown;
  expected: unknown;
  /** The walk a case is a step of: one item in one bag through its movements. */
  walk?: string;
}

interface AlertInput {
  openKinds: StockAlertKind[];
  after: number;
  minimum: number | null;
}

const IMPLEMENTATION = 'services/api/src/inventory/rules.ts';

const vectors = JSON.parse(
  readFileSync(new URL('../../../packages/contract/test-vectors/stock-rules.json', import.meta.url), 'utf8'),
) as { answeredBy: Record<string, string[]>; cases: Record<string, Case[]> };

// What a refused case expects: the message its rule throws, as a RangeError.
const refusal = (c: Case): string | undefined =>
  typeof c.expected === 'object' && c.expected !== null && 'throws' in c.expected
    ? (c.expected as { throws: string }).throws
    : undefined;

// Each function takes a case's input as its one argument.
const RULES: Record<string, (input: never) => unknown> = {
  alertEffect,
  countDelta,
  absorbs,
  outingOver,
  outingUnderway,
  outingOf,
  alertVisibleTo,
};

describe('stock rules', () => {
  it('answers exactly the functions the vectors give this file, each with its cases', () => {
    expect(Object.keys(vectors.answeredBy).sort()).toEqual(Object.keys(vectors.cases).sort());
    const mine = Object.entries(vectors.answeredBy)
      .filter(([, files]) => files.includes(IMPLEMENTATION))
      .map(([rule]) => rule);
    expect(Object.keys(RULES).sort()).toEqual(mine.sort());
    for (const [rule, cases] of Object.entries(vectors.cases)) {
      expect(cases.length, rule).toBeGreaterThan(4);
      expect(new Set(cases.map((c) => c.name)).size, `${rule}: one name per case`).toBe(cases.length);
    }
  });

  it('shows both kinds, both surfaces and every answer a reader can be given', () => {
    const alerts = vectors.cases.alertEffect!.map((c) => c.input as AlertInput);
    expect(new Set(alerts.flatMap((a) => a.openKinds))).toEqual(new Set(STOCK_ALERT_KINDS));
    const seen = vectors.cases.alertVisibleTo!.map((c) => [
      (c.input as { surface: string }).surface,
      c.expected,
    ]);
    for (const surface of ['portal', 'phone'])
      for (const answer of ['shown', 'held', 'hidden'])
        expect(seen, `${surface} ${answer}`).toContainEqual([surface, answer]);
  });

  for (const [rule, call] of Object.entries(RULES)) {
    describe(rule, () => {
      for (const c of vectors.cases[rule] ?? []) {
        it(c.name, () => {
          const message = refusal(c);
          if (message === undefined) expect(call(c.input as never)).toEqual(c.expected);
          else expect(() => call(c.input as never)).toThrow(new RangeError(message));
        });
      }
    });
  }

  it("follows each walk: a step's open kinds are the last step's, with its opened added and its closed taken out", () => {
    const walks = new Map<string, Case[]>();
    for (const c of vectors.cases.alertEffect!)
      if (c.walk) walks.set(c.walk, [...(walks.get(c.walk) ?? []), c]);
    expect(walks.size).toBeGreaterThan(0);
    for (const steps of walks.values()) {
      expect(steps.length).toBeGreaterThan(10);
      steps.slice(1).forEach((step, i) => {
        const was = (steps[i]!.input as AlertInput).openKinds;
        const { open, close } = steps[i]!.expected as AlertEffect;
        const now = STOCK_ALERT_KINDS.filter(
          (k) => (was.includes(k) || open.includes(k)) && !close.includes(k),
        );
        expect((step.input as AlertInput).openKinds, step.name).toEqual(now);
      });
    }
  });
});

describe('a long walk of one line', () => {
  // A fixed seed, so a failure is the same walk every time (mulberry32).
  const random = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  it('never opens a kind already open, and leaves open exactly the kinds whose line is under', () => {
    const next = random(0x5eed);
    const pick = (n: number) => Math.floor(next() * n);
    let open: StockAlertKind[] = [];
    let balance = 3;
    let minimum: number | null = 3;
    for (let step = 0; step < 2000; step++) {
      // Now and then a minimum is changed in the portal, or minimums turned off; it counts at the next movement.
      if (pick(8) === 0) minimum = pick(4) === 0 ? null : 1 + pick(6);
      balance += pick(9) - 4;
      const effect = alertEffect({ openKinds: open, after: balance, minimum });
      expect(
        effect.open.filter((k) => open.includes(k)),
        `step ${step}`,
      ).toEqual([]);
      expect(
        effect.close.filter((k) => !open.includes(k)),
        `step ${step}`,
      ).toEqual([]);
      open = STOCK_ALERT_KINDS.filter(
        (k) => (open.includes(k) || effect.open.includes(k)) && !effect.close.includes(k),
      );
      const under = (k: StockAlertKind) =>
        k === 'negative' ? balance < 0 : minimum !== null && balance < minimum;
      expect(open, `step ${step}`).toEqual(STOCK_ALERT_KINDS.filter(under));
    }
  });
});
