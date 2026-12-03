import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allergyMatches, allergyOutcome } from '../src/orders/allergy-check.ts';

// The allergy hard stop's match is data (phase 6 design 5.4): the answers live in
// packages/contract/test-vectors/allergy-check.json, which the phone's
// apps/mobile/test/orders/allergy_check_test.dart reads too, so an order the phone let through
// unstopped is one the server's re-check also finds clear. This reader holds no answer of its own.

interface Case {
  name: string;
  input: unknown;
  expected: unknown;
}

const IMPLEMENTATION = 'services/api/src/orders/allergy-check.ts';

const vectors = JSON.parse(
  readFileSync(
    new URL('../../../packages/contract/test-vectors/allergy-check.json', import.meta.url),
    'utf8',
  ),
) as { answeredBy: Record<string, string[]>; cases: Record<string, Case[]> };

// Each function takes a case's input as its one argument.
const RULES: Record<string, (input: never) => unknown> = { allergyMatches, allergyOutcome };

describe('the allergy check', () => {
  it('answers exactly the functions the vectors give this file, each with its cases', () => {
    expect(Object.keys(vectors.answeredBy).sort()).toEqual(Object.keys(vectors.cases).sort());
    const mine = Object.entries(vectors.answeredBy)
      .filter(([, files]) => files.includes(IMPLEMENTATION))
      .map(([rule]) => rule);
    expect(Object.keys(RULES).sort()).toEqual(mine.sort());
    for (const [rule, cases] of Object.entries(vectors.cases)) {
      expect(cases.length, rule).toBeGreaterThan(5);
      expect(new Set(cases.map((c) => c.name)).size, `${rule}: one name per case`).toBe(cases.length);
    }
    expect(new Set(vectors.cases.allergyOutcome!.map((c) => c.expected))).toEqual(
      new Set(['clear', 'overridden', 'unchecked']),
    );
  });

  for (const [rule, call] of Object.entries(RULES)) {
    describe(rule, () => {
      for (const c of vectors.cases[rule] ?? []) {
        it(c.name, () => {
          expect(call(c.input as never)).toEqual(c.expected);
        });
      }
    });
  }
});
