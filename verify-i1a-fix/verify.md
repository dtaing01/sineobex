# Verification of I1a-fix (0b60235..6eeb9c4)

Status: done. One finding (V-1, minor, no migration), five limits, three questions; everything else checked sound.

Worktrees: /home/user/sineobex/.claude/worktrees/p6-i1a-ver (6eeb9c4), /home/user/sineobex/.claude/worktrees/p6-i1a-ver-base (0b60235).
Probes: <scratch>/p6/verify-i1a-fix/probes/
(paths below starting `probes/`, `base-under-head/`, `suites/` or `e2e/` are in <scratch>/p6/verify-i1a-fix/).
Both worktrees were removed and the scratch database `ver_i1a_seq` dropped when the checks ended.

## Findings

### V-1 (minor). The as-written reading brings false stops to Latin text the normalized reading kept apart

- Where: `services/api/src/orders/allergy-check.ts` 22 and 181-182 (`KEPT` is L and Nd; every other
  code point not a mark is a space) and its twin `apps/mobile/lib/orders/allergy_check.dart` 17 and
  170-172. No migration.
- Failure: 258 code points that the name normalization (D43, `unaccent-latin.json`) reads as letters
  or digits are a space as written: Roman numerals (Nl, U+2160-217F, U+3007), vulgar fractions and
  parenthesized digits (No), parenthesized letters, ℞, №, ©, ®, ℃, ℉ and unit squares (So), seven
  currency signs (Sc), ℘ (Sm). Two Latin names that differ only in one of them are kept apart by the
  normalized reading and read as one as written. An order of "Factor Ⅷ" (U+2167) is stopped by a
  "Factor Ⅸ" (U+2168) allergy at head on both sides (normalized "factor viii" against "factor ix",
  no match; as written "factor" against "factor", equal); at base it is not. The same for
  "Factor Ⅷ concentrate"/"Factor Ⅸ concentrate", "Type Ⅰ collagen"/"Type Ⅱ collagen",
  "Aspirin ½"/"Aspirin ¼", "Vitamin ⒜"/"Vitamin ⒝". Among 4,000 seeded random Latin names with such
  a code point, head adds a match to base's in 264 (not all false: "sulfa ℘" against a name holding
  "sulfa" is a fair stop). The task expected none; the BM-91 marker does not name it. A false stop
  only asks for an override with a reason, hence minor.
- Probe failing at head: `probes/f2-false-stop/zz-f2-false-stop.test.ts` (5 failed at head,
  `ts-head.out`; 5 passed at base, `ts-base.out`) and its twin `zz_f2_false_stop_test.dart`
  (`dart-head.out`: 5 failures, "Actual: ['00000000-0000-4000-8000-000000000501']"). Where as written
  is coarser than normalized, every code point: `probes/f2-allcp/coarser.out.txt`. The random and
  targeted inputs: `probes/f2-cases/compare-f2.out.txt`.
- Fix: as written, read a code point that is not a letter, a digit or a mark and that the
  normalization's map holds as the map's text (already `a-z`, `0-9` and spaces: "Ⅷ" is "viii"), on
  both sides (each holds the map: `MAP` in normalize.ts, `unaccentLatin` in normalize.dart). Tried on
  the server (`probes/f2-false-stop/proposed-fix.diff`): the 45 vector cases and the
  5 probe cases pass (`proposed-fix.ts.out`). Add the five pairs to `allergy-check.json`, and rerun
  the every-code-point differential. Or, if the coordinator keeps the reading, name it in the BM-91 marker
  ("a number or symbol the normalization reads as letters, such as Ⅷ or ½, is a space as written").

## Limits

Rows or inputs no design writer makes, which break no rule the brief or the design sets. Each is
taken; none is a finding.

- Limit: the push outbox's dedupe hour is a shape, not a clock: `<user id>:stock_alert:2025-13-45T99`
  is taken. It holds no words, which is what F5 asks; queuePush writes a real UTC hour.
  (`probes/db-seq/push.out`, "a hour no clock has").
- Limit: a count's quantity is not tied to its count less the balance before: a correction with
  `counted` 9 and quantity 3 on a line holding 1 is taken and leaves 4. The server works it out under
  the team lock (D152), and the sum test cannot see it. (`probes/limits/limits.sql`, `.out`, L1.)
- Limit: a restock's rows are not tied to each other: on one `pair_id`, 4 of one item out of team
  stock and 3 plus 1 of another into a bag are taken, and so is a `restock_out` with no `restock_in`.
  F6 asks only that a pair is a restock's; the writer's one transaction holds the rest.
  (`probes/limits/limits.out`, L2 and L3.)
- Limit: a stock location's kind and bag are not guarded against an update by the app (review A's
  C11: C11b taken; C11a refused only by the one-team-stock index), as triaged, a line for I2.
  (`probes/db-seq/candidates-head.out`.)
- Limit: year 0000 is a service date on both sides (read back the same, so one answer). Postgres has
  no year 0 for a `date`, and the phone's date picker gives none. (`probes/f3-dates/compare-dates.out.txt`.)

## Questions

- Q1. A format character inside a word splits it in both readings, at base as at head, on both sides:
  "Peni\u00ADcillin V" (soft hyphen), "Peni\u200Bcillin" (zero width space), "Peni\u2060cillin"
  (word joiner) and "Peni\u200Ccillin" stop no penicillin allergy; mathematical bold and circled
  Latin letters match no plain allergy either (fullwidth Latin does, through the map). It is no lost
  match (base the same), the brief's "every other code point is a space" makes it so, and BM-91's
  marker does not name it. A soft hyphen can come with a name pasted from a web page. Should the
  as-written reading drop a format character (Cf) as it drops a mark? That would also join a Persian
  word written with a zero width non-joiner: today "پنی\u200Cسیلین" matches its spaced spelling
  "پنی سیلین" and not its joined one "پنیسیلین"; dropped, the other way round. Or should the marker
  name it? (`probes/f2-compat/compare-ts.out.txt` and `compare-dart.out.txt`; `probes/f2-cases/compare-f2.out.txt`,
  [format], [joiner], [astral].)
- Q2. A script that writes its vowels as marks (Devanagari and the other abugidas) loses them as
  written: "काम" and "कम" read as one word, and "पेनिसिलिन" matches an allergy written "पनसलन". This
  errs towards matching, as F2 means to, but the marker's "a letter typed as a letter and a mark is
  another letter" does not say it: should BM-91 name "words that differ only in their vowel signs are
  one word"? (`probes/f2-cases/compare-f2.out.txt`, [abugida].)
- Q3. The as-written reading leans on each platform's Unicode tables (`\p{L}`, `\p{Nd}`, `\p{M}` and
  one code point's lower case). Today Node 22.23.5 (ICU 78.3, Unicode 17) and Dart 3.13.5 read every
  code point alike (`probes/f2-allcp/`), but `.nvmrc` says "22", so CI and the API take whatever 22.x
  is current, and the differential that found the pins was a one-off script, as the brief asked. A
  later Node or Dart with another Unicode version can read a new letter differently on the two sides
  with no test failing. Should a committed check hold it (for example a digest of the as-written
  reading of every L, Nd and M code point, computed by both readers and compared with a committed
  value)?

## Checked and sound

- Check 1, review A's probe (`probes/probe-a-review.head.out`): six of seven cases pass at head, each
  refused with its own constraint (F1 push words, F2a absorbed line, F2b dispense item and void
  direction, F2c alert opener's line, F3 note on a dispense, F5 override IDs and flags). F4 (a
  trigger of someone else's making writes a balance: 999 kept) still fails, as the brief meant: F9
  changed 0028's comment only and withdrew the "refused" proposal; the comment now says what the
  guard refuses and what the sum test catches.
- Check 1, review B's F1 probe passes at head (3/3, `probes/f1-sensitive-order-reader.head.out`).
- Check 1, review B's RB-2/RB-3 probe (`probes/rb2-rb3-time.ts.head.out`, `rb2-rb3-time.dart.head.out`):
  the four RB-3 dates are refused on both sides; the three RB-2 cases give the millisecond answers
  the brief chose (F3: 26 µs after is the same millisecond, so over; 922 µs inside the 7 days is
  not new; two alerts in one millisecond order by ID), the same on both sides; the probe asserted the
  microsecond answers F3 replaced.
- Check 1, design-gaps/design-readings (`probes/design-gaps.head.out`, `design-readings.head.out`):
  RB-5 closed (6 cases hold "PCN"); RB-4, RB-6 and RB-7 stay as the brief and the report say (the
  design's lines, the coordinator's); design-readings stops at RB-8's old case name, which F2 renamed
  when the katakana case turned into a match.
- Check 1, the differential (`probes/diff/compare.out.txt`, same seeded inputs as review B): no
  server/phone difference over 34,762 inputs (outingOver and outingUnderway 6,013 each,
  orderVisibleTo 2,304, allergyMatches 6,000, chartBanners 6,000, ...). The oracle's differences
  are the answers the fix round chose: milliseconds, '' as none given, the as-written reading.
  Year 0000 is a day on both sides (the oracle refuses it; the brief asks only for read-back).
- Check 1, base under head (`base-under-head/outcomes.txt`): each group of base source files under
  head's tests fails the new cases: order rules 5 (3 empty-value, 2 sensitive-reader), allergy 10
  (the others are non-matches or pins), inventory 7 refusals, phone banners/inventory/orders, charts
  registry 2, portal review 5, push 2, 0028 10, 0029 5 + 6. The server's banner and sub-millisecond
  vector cases pass with base source because `Date.parse` already reads to the millisecond; the
  phone's fail without its floor.
- Check 2: as written and normalized, every code point 0 to 0x10FFFF (lone surrogates included)
  between two letters, read the same on both sides (`probes/f2-allcp/`, 149,243 lines identical).
- Check 2: no lost match: over review B's 6,000 inputs and this verifier's 4,077, head's matches hold
  every match base gave (`probes/f2-cases/compare-f2.out.txt`); the normalized path is base's line
  for line, and the code-point count equals base's `.length` on ASCII sides.
- Check 2: format characters at a side's ends (RLM, LRM, BOM), emoji with ZWJ and VS16, other
  scripts' digits, title case, U+0130/U+0131, final sigma inside a word, astral capitals, lone
  surrogates, 2- and 3-code-point astral sides: one answer on both sides, each as the brief reads.
- Check 2: `node tools/decisions-check.mjs` passes (360 markers clean); both PLAN-OPEN (BM-91) markers
  say the same words; BM-91's Where names the two files.
- Check 3, as the app role with a team set (scratch database `ver_i1a_seq`, migrated to head, PG 16.15;
  `probes/db-seq/sequences.sql`, `.out`): thirteen writer sequences taken (an order from a bag on an
  outing and its negative alert; an order from team stock, its location made in the movement's
  transaction; a receipt closing the team-stock alert; a restock pair closing the outing's alert; a
  restock_in alone from outside, TM-38; the wrong-bag void; a set-up count with a row of 0; a late
  order absorbed; a correction with lines of 0; a late order and its late void both absorbed; Not
  carried of a held and a never-held item; a held order accepted later, absorbed; suggested lines
  with an unknown bundle stored null with its version and an unknown map keeping its note). Every
  balance equals its movements' sum; each alert is on its opener's outing.
- Check 3, wrong rows (`probes/db-seq/candidates-head.sql`, `.out`): C1-C7, C9, C10a/b each refused
  class 23 with its own constraint (23514 for checks and the guards' raises, 23503 for the line and
  order keys, 23505 for absorbed-once); C8 taken as F9 leaves it to the sum test; C10c and C11b taken
  and C11a refused by `stock_locations_team_stock`, as triaged (a line for I2). Nothing in the new SQL
  is version-specific (`cardinality`, `array_ndims`, `count(distinct)`, `<@`, `is not distinct from`,
  `raise ... using errcode, constraint`, ARE regex with `$` at the end only): the same on 16 and 17.
  Only 16 is installed here, so 17 was not run.
- Check 4 (`probes/db-seq/push.sql`, `.out`): `<user id>:<message key>:<UTC hour>` taken for the three
  keys; review A's three values refused (C1a-C1c); another person's ID, another key, the ID in capitals,
  a newline (with or without words) after the hour, words before or after, minutes, a day only,
  other-script digits, a lower-case t, spaces, empty: each refused `push_outbox_dedupe_key_check`. The
  seven listed errors taken; 22 others (FCM's own codes in any case, padded, near misses, a demo name,
  fullwidth and dotless-i spellings) refused `push_outbox_last_error_check`. A key with a pattern's
  bracket (`stock(`) is refused by the key's own check, the dedupe check's `case` keeping it out of
  the pattern.
- Check 5, `orderVisibleTo` over all 2,304 combinations of its ten inputs (`probes/diff/order-visible-oracle.mjs`,
  `.out.txt`): server and phone each equal design 5.1 worked by hand in every one, and the key and
  the projection give one answer.
- Check 5, instants and service dates (`probes/f3-dates/`: `gen-dates.mjs`, `inputs.json`, `ts-head.json`,
  `dart-head.json`, `compare-dates.mjs`, `compare-dates.out.txt`, `sub-ms.out.txt`): 940 cases,
  outingOver and outingUnderway, no server/phone difference. Refused on both sides: 30 February,
  31 April/June/September/November, months 00 and 13, days 00 and 32, 29 February of 2025, 1900 and
  2100, one-digit parts, a space before or after, a trailing newline, a time, a sign, no hyphens,
  slashes, Arabic-Indic and fullwidth digits, empty, five-digit and negative years. Read on both:
  29 February of 2000 and 2024, 1969-12-31, 1970-01-01, 0000-01-01, 9999-12-31. Below the millisecond
  (four to nine digits, before 1970 too, with offsets) both floor: 23:59:59.9995 on 31 December 1969
  is before 1 January's midnight on both sides (truncation toward zero would have put it after).
- Check 5, the new vector cases (`chart-banners.json` 4, `order-rules.json` 7, `stock-rules.json` 9,
  `allergy-check.json`): each expected value worked by hand from design 5.1-5.3 and 5.5 and the brief
  (922 µs inside 7 days is the 7-day millisecond, so not new; 57 µs apart is one instant, lower ID
  first; 400 µs after is no later, so not absorbed, design 5.3's `absorbs`; '' is none given; a
  sensitive or treatment item asks `readsMedical`, the author reads; refused dates throw), and each
  read on both sides by its readers (check 9).
- Check 6, the old shapes: no case of I1a's or this round's depends on them. Every row in the five DB
  test files and `patient-of-change-team.test.ts` that holds a note is a `recount` or `not_carried`
  (the walk's too), every `pair_id` is a restock's, every `bundle_id` has its version (the bundle
  key's case gained `bundle_version: 1` so the key, not the new check, answers), and the one case
  that refused a note without a map now takes it; `patient-of-change-team.test.ts`'s order is a
  manual line with none of them. No API, phone or test-server code writes these tables yet. Design
  4.3's `note_id` row ("set exactly when `map_id` is") is in the report's stale lines; 6.1's wire
  value ("`noteId` with `mapId` exactly") still holds for what a phone sends.
- Check 7, F10: `services/api/test/patients-charts.test.ts` passes at head (28) and fails with base's
  `charts.ts` (`base-under-head/`, f10).
- Check 7, F11 (`apps/portal/src/components/presets/review.test.ts`, 9 passed): an item's update
  shows "Allergy words" and "Sensitivity" with design 8's words exactly ("Not sensitive",
  "Sensitive: only staff who see sensitive details see who was given it", "Treatment record: only
  clinicians who see sensitive details see who was given it"), the settings' "Ask for a recount
  every" with "30 days" or "Off"; a field a body leaves out reads as none and is no change against
  the same said in words; an empty list renders "None" (`UpdateOffer.tsx`); no key or code shows.
- Check 7, `apps/portal/e2e/presets-pages.spec.ts`, under `flock <scratchpad>/ci.lock` (portal built
  at head, `tools/e2e-db.sh`, then `CI=1 pnpm -s test:a11y e2e/presets-pages.spec.ts`): 90 passed, exit
  0 (`e2e/presets-pages.log`), the Pregnancy test's version 2 offer reviewed in eight fields with
  "Sensitive: only staff who see sensitive details see who was given it", Mepilex's eight fields, and
  the settings' "Ask for a recount every" row among them.
- Check 8: the 25 changed files are all in the brief's own list; none outside it. Every changed test
  was read (`db/test/stock-movements.test.ts`, `encounter-orders.test.ts`, `push.test.ts`, both
  stock-rules readers, `review.test.ts`, `presets-pages.spec.ts`): the changes give fixtures the order,
  bag, item and quantity the new ties ask (each void's order voided first, as the sync write does),
  re-point a refusal to the constraint that now answers first (a 0-quantity dispense or absorbing row
  to the guard, the absorbed and alert keys to the line keys, another team's outing to the opener's
  guard), move the range's far end from a dispense to a restock (an order is 1 to 999), and read the
  absorbed balance row as its dispense makes it now that an absorbing row is of its own line. None
  hides a behaviour change the brief does not ask for. `docs/decisions-for-review.md` changes BM-91's
  Where cell only.
- Check 9, one file at a time under `nice` (`suites/summary.txt`, logs beside it): the DB files of
  0027-0031 (stock-locations 33, stock-movements 37, encounter-orders 25, patient-alerts 21, push 16)
  and `patient-of-change-team.test.ts` (4); the vector readers on the server (order-rules 56,
  inventory-rules 94, allergy-check 45, chart-banners 25, push-messages 12, patients-charts 28) and on
  the phone (orders/rules, orders/allergy_check, inventory/rules, alerts/banners, and
  presets/models_test 272 for `preset-bodies.json`); the nine presets package files (739); the portal's
  review test (9). Every one passed.
