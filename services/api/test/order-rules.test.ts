import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  mayOrderItem,
  orderProblem,
  orderVisibleTo,
  REVIEW_FLAGS,
  type OrderedItem,
} from '../src/orders/rules.ts';

// What an order needs and who reads it are data (phase 6 design 5.1, 5.3): the answers live in
// packages/contract/test-vectors/order-rules.json, which the phone's
// apps/mobile/test/orders/rules_test.dart reads too. This reader holds no answer of its own.

interface Case {
  name: string;
  input: unknown;
  expected: unknown;
}

const IMPLEMENTATION = 'services/api/src/orders/rules.ts';

const vectors = JSON.parse(
  readFileSync(new URL('../../../packages/contract/test-vectors/order-rules.json', import.meta.url), 'utf8'),
) as { answeredBy: Record<string, string[]>; cases: Record<string, Case[]> };

// Each function takes a case's input as its one argument, but orderProblem, which takes its two.
const RULES: Record<string, (input: never) => unknown> = {
  mayOrderItem,
  orderProblem: (input: { value: string | null; item: OrderedItem }) => orderProblem(input.value, input.item),
  orderVisibleTo,
};

describe('order rules', () => {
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
  });

  it('shows each credential flag, each problem and both void answers', () => {
    const flags = new Set(vectors.cases.mayOrderItem!.flatMap((c) => c.expected as string[]));
    expect([...flags].sort()).toEqual(REVIEW_FLAGS.filter((f) => f !== 'allergy_unchecked'));
    expect(new Set(vectors.cases.orderProblem!.map((c) => c.expected))).toEqual(
      new Set([null, 'result_invalid', 'result_missing']),
    );
    const answers = vectors.cases.orderVisibleTo!.map((c) => JSON.stringify(c.expected));
    for (const visible of [true, false])
      for (const voidReasonShown of visible ? [true, false] : [false])
        expect(answers).toContain(JSON.stringify({ visible, voidReasonShown }));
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
