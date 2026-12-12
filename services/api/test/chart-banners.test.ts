import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chartBanners, patientAlertShown } from '../src/alerts/banners.ts';

// A chart's banners and who reads a patient alert are data (phase 6 design 5.5): the answers live
// in packages/contract/test-vectors/chart-banners.json, which the phone's
// apps/mobile/test/alerts/banners_test.dart reads too, so the phone and the portal draw the same
// strip. This reader holds no answer of its own.

interface Case {
  name: string;
  input: unknown;
  expected: unknown;
}

const IMPLEMENTATION = 'services/api/src/alerts/banners.ts';

const vectors = JSON.parse(
  readFileSync(
    new URL('../../../packages/contract/test-vectors/chart-banners.json', import.meta.url),
    'utf8',
  ),
) as { answeredBy: Record<string, string[]>; cases: Record<string, Case[]> };

// Each function takes a case's input as its one argument.
const RULES: Record<string, (input: never) => unknown> = { chartBanners, patientAlertShown };

describe('chart banners', () => {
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

  it('shows every banner', () => {
    const keys = vectors.cases.chartBanners!.flatMap((c) =>
      (c.expected as { key: string }[]).map((b) => b.key),
    );
    expect(new Set(keys)).toEqual(new Set(['safety', 'clinical', 'new_test_result', 'other']));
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
