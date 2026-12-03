import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allergyMatches, allergyOutcome, asWritten, asWrittenJoined } from '../src/orders/allergy-check.ts';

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
) as {
  answeredBy: Record<string, string[]>;
  cases: Record<string, Case[]>;
  readings: { digest: string };
};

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

  // The phone's reader computes the same lines and compares them with the same digest, so a Node
  // whose Unicode tables read a code point otherwise than Dart's fails here or there (I1a's
  // verification, question 3).
  it("reads every code point as the vectors' digest says, as the phone does", () => {
    const lines: string[] = [];
    for (let point = 0; point <= 0x10ffff; point++) {
      const text = `a${String.fromCodePoint(point)}b`;
      lines.push(`${point.toString(16)}\t${asWritten(text) ?? ''}\t${asWrittenJoined(text) ?? ''}\n`);
    }
    const all = lines.join('');
    const out = process.env.ALLERGY_READINGS_OUT;
    if (out) writeFileSync(out, all);
    expect(
      createHash('sha256').update(all, 'utf8').digest('hex'),
      'This Node reads a code point otherwise than the digest in the vectors, as a new Unicode version ' +
        "does. Write each side's lines (ALLERGY_READINGS_OUT=<file> here and for the phone's " +
        'allergy_check_test.dart) and compare them: pin each code point the two read differently in ' +
        "both pinned tables, with the server's answer, then commit the new digest.",
    ).toBe(vectors.readings.digest);
  }, 60_000);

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
