// Reads every code point as the allergy check's two readings as written do, under whatever runtime
// runs this file, and compares the SHA-256 of the lines with the digest in
// packages/contract/test-vectors/allergy-check.json (its `readings` note gives the lines). The API's
// tests hold Node to that digest and the phone's hold Dart; CI runs this file under Deno, which serves
// the API at the edge (plan risk 2), so the server's re-check reads each code point as the phone does.
// It builds the lines itself rather than share the API test's code: each must give the one digest.
// Given a file, it writes its lines there too (Deno needs --allow-write for it).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { asWritten, asWrittenJoined } from '../src/orders/allergy-check.ts';

const vectors = JSON.parse(
  readFileSync(
    new URL('../../../packages/contract/test-vectors/allergy-check.json', import.meta.url),
    'utf8',
  ),
) as { readings: { digest: string } };

const lines: string[] = [];
for (let point = 0; point <= 0x10ffff; point++) {
  const text = `a${String.fromCodePoint(point)}b`;
  lines.push(`${point.toString(16)}\t${asWritten(text) ?? ''}\t${asWrittenJoined(text) ?? ''}\n`);
}
const all = lines.join('');
const out = process.argv[2];
if (out) writeFileSync(out, all);
const digest = createHash('sha256').update(all, 'utf8').digest('hex');
if (digest !== vectors.readings.digest) {
  console.error(
    `This runtime reads a code point otherwise than the vectors' digest (${digest}, not ` +
      `${vectors.readings.digest}), as a new Unicode version does. Write its lines (give this ` +
      "script a file) and the phone's (ALLERGY_READINGS_OUT=<file> for allergy_check_test.dart) and " +
      'compare them: pin each code point the two read differently in both pinned tables, with the ' +
      "server's answer, then commit the new digest.",
  );
  process.exit(1);
}
console.log('The allergy check reads every code point as the vectors say.');
