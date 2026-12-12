import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PUSH_MESSAGE_KEYS, pushMessage, type PushMessageKey } from '../src/push/messages.ts';

// What a push may say is a fixed list (phase 6 design 9): the sentences live in
// packages/contract/test-vectors/push-messages.json, and a sentence joins only by being added there
// and to messages.ts. This reader holds no answer of its own.

interface Case {
  name: string;
  input: { key: string; count: number };
  expected: { title: string; body: string } | { throws: string };
}

const IMPLEMENTATION = 'services/api/src/push/messages.ts';

const vectors = JSON.parse(
  readFileSync(
    new URL('../../../packages/contract/test-vectors/push-messages.json', import.meta.url),
    'utf8',
  ),
) as { answeredBy: Record<string, string[]>; cases: Record<string, Case[]> };

const cases = vectors.cases.pushMessage ?? [];
const fault = (c: Case) => ('throws' in c.expected ? c.expected.throws : undefined);

describe('push messages', () => {
  it('answers the one function the vectors give this file', () => {
    expect(vectors.answeredBy).toEqual({ pushMessage: [IMPLEMENTATION] });
    expect(Object.keys(vectors.cases)).toEqual(['pushMessage']);
    expect(new Set(cases.map((c) => c.name)).size, 'one name per case').toBe(cases.length);
  });

  it('says each listed sentence at 1 and at 2, and no other', () => {
    const said = cases.filter((c) => fault(c) === undefined).map((c) => c.input);
    expect([...new Set(said.map((s) => s.key))].sort()).toEqual([...PUSH_MESSAGE_KEYS].sort());
    for (const key of PUSH_MESSAGE_KEYS)
      for (const count of [1, 2]) expect(said, `${key} at ${count}`).toContainEqual({ key, count });
  });

  for (const c of cases) {
    it(c.name, () => {
      const message = fault(c);
      const say = () => pushMessage(c.input.key as PushMessageKey, c.input.count);
      if (message === undefined) expect(say()).toEqual(c.expected);
      else expect(say).toThrow(new RangeError(message));
    });
  }
});
