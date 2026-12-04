// Review B of I1a: the server's answer to each allergy word body of PROBE_IN, written to PROBE_OUT.
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BODY_SCHEMAS } from '../src/index.ts';

it('answers', () => {
  const bodies = JSON.parse(readFileSync(process.env.PROBE_IN!, 'utf8')) as unknown[];
  const out = bodies.map((b) => BODY_SCHEMAS.item.safeParse(b).success);
  writeFileSync(process.env.PROBE_OUT!, JSON.stringify(out));
  expect(out.length).toBe(bodies.length);
});
