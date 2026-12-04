# I1a-fix: the fix round of I1a's two reviews

Worktree /home/user/sineobex/.claude/worktrees/p6-i1a, branch p6/i1a, on top of 0b60235. Backup
branch claude/p6-wip-i1a. Bites: <scratch>/p6/i1a-fix/bites.json
(this round's rules), bites-earlier.json (I1a's 299, re-pointed). Probe files and logs in the same
directory.

Complete. All twelve cards are done in 12 commits (head 6eeb9c4), one of them (6eeb9c4) fixing a
defect F11 made. This round's 72 bites all bite; of I1a's 299, 297 bite at the head and two are
retired by F7 (open question 1). Every check exits 0, and the whole suites pass under the lock.

## Commits

| SHA | Subject | Card, and what it closes |
|---|---|---|
| 8dcabe2 | Ask the problem list's keys of any sensitive order (closes RB-1) | F1: RB-1 |
| 7226691 | Read the allergy check's words as written too (closes RB-8; BM-91) | F2: RB-8, I1a's question 6 (BM-91 markers) |
| f59b7d3 | Read instants to the millisecond on the phone too; refuse a service date that is no day | F3: RB-2, RB-3, B's question 3 |
| a47775a | Read an empty lab result as none given; fill three gaps in the vectors | F4: RB-5, B's questions 2 and 5 |
| d90cc61 | Hold the push outbox's dedupe key to its row and its error to a list | F5: A1 |
| 2eb7500 | Hold a movement's note and pair, and an order's bundle and lists, to their rows | F6: A4, A6, A's questions 3 and 4 |
| edd831f | Tie a movement to its order and line, and an alert to its opener (closes review A's A2 and A3) | F7: A2, A3 |
| 433914f | Let an order's note outlive a map the server doesn't know (closes review A's question 1) | F8: A's question 1 |
| 5f834d5 | Say what the balance guard refuses and what the sum test catches (closes review A's A5) | F9: A5 |
| 0deb9ea | Read a patient's alerts through the merged group (from I1-alert-entity's card) | F10: the coordinator's item 1 (`CHART_TABLES`) |
| 51ca359 | Say the platform's marks and the recount in the preset review's words | F11: the coordinator's item 2 (the portal after the platform marks) |
| 6eeb9c4 | Mark no change in the preset review between a field left out and the same said | F11: a defect F11 made (a false Changes mark) |

Head: 6eeb9c405223a677cbbb66199b23c1669346d118 (12 commits on 0b60235), pushed to
claude/p6-wip-i1a. The secret scan over 0b60235..HEAD exits 0 after every commit.

## Cards

### F1. A sensitive item asks the problem list's keys too (RB-1) — done

- `services/api/src/orders/rules.ts` `orderVisibleTo` and `apps/mobile/lib/orders/rules.dart`
  `orderVisibleTo`: any sensitivity above none asks `viewSensitive && readsMedical`, whatever the
  Medical mark; treatment asks `chartsMedical` besides. Both doc comments say so.
- `packages/contract/test-vectors/order-rules.json`: "a sensitive item to a reader with the sensitive
  projection" now has `readsMedical: true`; new cases "a sensitive Non-Medical item to a reader with
  patients.view_sensitive who may not read the problem list" (hidden), "a treatment Non-Medical item
  to a clinician with patients.view_sensitive who may not read the problem list" (hidden; charts
  Medical, so only the new rule hides it), "its author reads a sensitive Non-Medical item without
  the problem list's keys" and the same for treatment (visible). The note says `viewSensitive` is
  patients.view_sensitive, asked with `readsMedical` for any sensitivity above none.
- Tests: services/api/test/order-rules.test.ts (53 passed), apps/mobile/test/orders/rules_test.dart
  (6 passed). Before the fix both failed on the two new hidden cases (`expected { visible: true }
  to deeply equal { visible: false }`; Dart `at location ['visible'] is <true> instead of <false>`).
- Bites (run by script, clean after): `f1-sensitive-asks-problem-list-ts` (the clause back to
  `|| i.viewSensitive`): order-rules.test.ts "orderVisibleTo" fails on an AssertionError;
  `f1-sensitive-asks-problem-list-dart`: rules_test.dart fails, "a sensitive Non-Medical item to a
  reader with patients.view_sensitive who may not read the problem list".

### F2. The allergy check reads text as written too (RB-8; BM-91) — done

- `services/api/src/orders/allergy-check.ts` and `apps/mobile/lib/orders/allergy_check.dart`: new
  exported `asWritten(text)` on both sides (letters L and digits Nd kept, each lower-cased alone:
  the one code point its lower case gives, else itself; final sigma U+03C2 read as U+03C3; marks M
  dropped; anything else a space; spaces collapsed, trimmed, null when empty; `\p{L}`, `\p{Nd}`,
  `\p{M}` with the Unicode flag on both sides). `allergyMatches` reads every side both ways
  (`READINGS` / `_readings`: `[normalizeName, asWritten]`), each reading compared only with the same
  reading of the other side; the short-side limit counts code points (`[...s].length`, `runes.length`)
  on both sides. The normalized reading is unchanged. `PLAN-OPEN (BM-91):` beside the rule on both
  sides, starting "the check reads words, never meaning", with the card's five limits. BM-91's
  Where in docs/decisions-for-review.md now names the two files, keeping "Phase 6 design 11 #16,
  5.4" (other cells untouched). `node tools/decisions-check.mjs`: exit 0 (360 markers clean, 100
  naming their row).
- Vectors (`allergy-check.json`, each worked by hand from the card): "katakana written the same
  matches, read as written" (the old "a substance in a script the normalization does not read
  matches nothing", flipped to a match); "a Cyrillic substance is a run of whole words in a longer
  item name, case aside" (Амоксициллин 500 мг / амоксициллин); "a Cyrillic allergy word on a
  Latin-named item matches"; "Greek in capitals matches small letters ending in final sigma, with no
  accent" (ΑΣΠΙΡΙΝΗΣ / ασπιρινης); "the same Greek word with and without its tonos is two words, a
  limit the check keeps" ([]); "Arabic with and without its harakat matches, the marks dropped";
  "a Chinese word inside a longer run, written without spaces, is no match" ([]) and "the same
  Chinese word given as an allergy word matches"; "a two-letter word in another script matches when
  equal" (碘伏) and "... is no run of another" ([]); "astral capitals match their small letters
  (Deseret U+10400 to U+10402 and U+10428 to U+1042A)"; "Cherokee capitals match their small letters
  (U+13A0 to U+13A2 and U+AB70 to U+AB72), a case pair the two sides' platforms read differently"
  (the differential's vector case); "a two-letter astral word is no run of a longer astral text: code
  points are counted, not units" ([]); "a substance of symbols or emoji only reads as nothing and
  matches nothing" (💊💊💊 and ★★★: []); "a name mixing Latin and Cyrillic matches the Cyrillic word
  in it"; "an accent on the allergy alone: the normalized reading still decides, a match" and "an
  accent on the item's name alone: ..." (my reading of "one Latin case each way": the accent on each
  side, the as-written reading alone would miss both). The note describes both readings.
- Before the reading: 9 of the new cases failed on both readers (`expected [] to deeply equal
  [ Array(1) ]`); after: allergy-check.test.ts 43 passed, allergy_check_test.dart all passed.
- **The differential** (one-off scripts, not tests:
  `<scratch>/p6/i1a-fix/differential/as-written.mts`
  and `as_written.dart`, compared by `compare.py`): every code point 0 to 0x10FFFF read as
  `asWritten('a' + c + 'a')`, so a kept letter, a dropped mark and a space differ. Node 22.23.5 (ICU
  78.3, Unicode 17.0) against Dart 3.13.5. **148,985** code points are L, Nd or M to the server;
  the phone read **5,134** of them otherwise, in 112 runs (full list, one line per code point:
  `differential/differences-before-table.tsv`; runs: `differential/runs-before-table.txt`):
  - 4,626 letters the server keeps and the phone read as spaces (its regexp categories lack Unicode
    17's letters: CJK Extension J U+323B0..U+33479, 4,298 of them; Sidetic, Tolong Siki, Beria Erfe,
    Tai Yo and others; U+088F, U+0C5C, U+0CDC, U+A7CF, U+A7F1 ...);
  - 28 more of Unicode 17's letters the server lower-cases and the phone read as spaces (U+A7CE,
    U+A7D2, U+A7D4, Beria Erfe's capitals U+16EA0..U+16EB8);
  - 42 marks the server drops and the phone read as spaces (U+1ACF..U+1ADD, U+1AE0..U+1AEB,
    U+10EFA..U+10EFB, U+11B60..U+11B67, Tai Yo's marks);
  - 437 capitals the server lower-cases and the phone kept (its `toLowerCase` has no lower case for
    Cherokee U+13A0..U+13F5, Georgian U+10C7, U+10CD and Mtavruli U+1C90..U+1CBF, Osage, Vithkuqi,
    Old Hungarian, Garay, Warang Citi, Medefaidrin, Adlam U+1E900..U+1E921, Greek yot U+037F,
    Cyrillic U+0524..U+052E, Coptic, Latin Extended-D additions ...);
  - U+0130 İ, which the server keeps (its lower case is two code points) and the phone lowered to i.
  Both sides now read those code points from one explicit table (`PINNED_RUNS` / `_pinnedRuns`, 112
  rows `[first, last, read as]`, null for a mark) before their platform, with the server's answer.
  The differential run again: 148,985 on both sides, **0 differences**.
- Bites (run by script, all bite, tree clean after): `f2-as-written-reading-ts/-dart` (the second
  reading removed: katakana and 9 others fail), `f2-code-points-counted-ts/-dart` (units counted:
  the astral run case fails), `f2-letter-lower-cased-ts/-dart` (no lower case: the Cyrillic cases
  fail), `f2-final-sigma-ts/-dart` (the Greek case fails), `f2-marks-dropped-ts/-dart` (the Arabic
  case fails), `f2-letters-kept-ts/-dart` (letters read as spaces), `f2-pinned-table-dart` (the
  table skipped: the Cherokee case fails on the phone). The table on the server side cannot bite
  while Node answers as the table does (it is there so both sides read one table whatever their
  platform's Unicode version); the phone's bite holds it.
- Note (not a finding): a word mixing scripts letter by letter (a Latin word typed with a Cyrillic
  е, a homoglyph) is another word in both readings, so it stops nothing; the card's limit list does
  not name it, so the marker doesn't either.

### F3. Instants to the millisecond; a service date that is no day refused (RB-2, RB-3) — done

- RB-2: `apps/mobile/lib/inventory/rules.dart` and `apps/mobile/lib/alerts/banners.dart` gain a
  private `_toMillisecond(DateTime)` (floor: `us - us % 1000`, Dart's `%` never negative, so an
  instant before 1970 floors as `Date.parse` reads it); `outingOver` floors `at` and `endedAt`,
  `outingUnderway` floors `at`, `chartBanners` floors `now`, each `orderedAt` and each `recordedAt`
  in its sort. The server already reads to the millisecond (`Date.parse`); its two `msOf` gain a
  comment saying both sides read to the millisecond.
- RB-3: `services/api/src/inventory/rules.ts` `midnightOf` parses the date and refuses it unless
  `new Date(ms).toISOString().slice(0, 10)` reads back the same (`RangeError('not a service date')`,
  the error it threw for a bad shape; month 13, month 00, day 00 and day 32 used to throw `not an
  instant`, 30 February and 31 April were answered). The phone's `_midnightOf` builds
  `DateTime.utc` and refuses unless year, month and day read back (`ArgumentError.value(...,
  'not a service date')`, as for a bad shape). **Addition (within the card):** `outingOver` reads
  the date first on both sides, so a date that is no day is refused even for an outing that ended
  before the time asked about (else that path answered `true` without reading the date); one case
  pins it.
- Vectors (worked by hand): stock-rules.json `outingOver` "ended 26 microseconds after the time
  asked about, in the same millisecond, it is over" (review B's input; true), `outingUnderway` the
  same input (false), `absorbs` "a count 400 microseconds after the movement, in the same
  millisecond, does not absorb it" (.000300 / .000700; false; server only), and refusals
  `{"throws": "not a service date"}`: `outingOver` month 00, day 00, 32 January, and 30 February for
  an outing ended before the time asked about; `outingUnderway` 30 February (review B's input),
  31 April, month 13. chart-banners.json: review B's two inputs, "a result recorded 922
  microseconds less than 7 days ago, in the same millisecond as 7 days, is no longer new" ([]) and
  "two alerts recorded 57 microseconds apart, in the same millisecond, were recorded at the same
  instant: the lower ID comes first" ([1a1, 1a2]). Both notes say instants are read to the
  millisecond; stock-rules.json's note says how a refusal case reads and what each side throws.
- Readers: services/api/test/inventory-rules.test.ts takes a case expecting `{throws}` as
  `toThrow(new RangeError(message))` (push-messages.test.ts's convention); the phone's
  rules_test.dart as `throwsA(isA<ArgumentError>().having((e) => e.message, ...))`
  (fake_parity_test.dart's convention). chart-banners readers unchanged.
- Before: the server failed the 7 refusal cases (4 on `not an instant` against `not a service
  date`, 3 not throwing); the sub-millisecond cases passed there. The phone failed the
  sub-millisecond cases (outingOver `<true>` expected, `<false>` given; chartBanners `[]` against
  New test result; with the result floored first, the alerts' order `1a2` instead of `1a1`) and
  every refusal (answered `false`). After: inventory-rules.test.ts and chart-banners.test.ts 117
  passed; rules_test.dart and banners_test.dart 9 passed; `flutter analyze --fatal-infos` clean on
  the four paths; `tsc --noEmit` on services/api exit 0.
- Bites (run by script, all 8 bite, tree clean after): `f3-service-date-reads-back-ts` (read-back
  removed: both 30 February cases answer), `f3-service-date-not-an-instant-ts` (`isNaN` removed:
  month 13 throws `Invalid time value`), `f3-service-date-read-first-ts` and `-dart` (the date read
  after the ended check: the refusal for an ended outing answers `true`),
  `f3-service-date-reads-back-dart` (no read-back: 30 February answers `false`),
  `f3-ended-to-the-millisecond-dart` (endedAt not floored: outingOver and outingUnderway fail on
  review B's input), `f3-result-to-the-millisecond-dart` (orderedAt not floored: New test result
  shown), `f3-alerts-tie-to-the-millisecond-dart` (recordedAt not floored: 1a2 first). Flooring `at`
  and `now` cannot bite: once the other side of each comparison is a whole millisecond (endedAt,
  orderedAt floored; a service date's midnight), comparing it with an instant or with that
  instant's floor gives the same answer; they are floored so every comparison reads alike.
- Stale design line: 5.3 does not say instants are compared to the millisecond (review B's fix
  asks it to); left for the design's owner.

### F4. Gaps in the vectors (RB-5, review B's questions 2 and 5) — done

- `orderProblem` on both sides (`services/api/src/orders/rules.ts`, `apps/mobile/lib/orders/rules.dart`):
  `given = value === '' ? null : value` (Dart `value == ''`), so an empty value is none given:
  `result_missing` for an item with a result, null for one without. Doc comments say so; the
  order-rules note says "an empty text being none given". 0029 already refuses an empty
  `lab_result` (`length(btrim(lab_result)) between 1 and 120`), so the writer stores such an order
  with a null result (a line for I1-order-entity below).
- Vectors (by hand from the card): order-rules.json "an empty value is none given: a test with a
  choice is missing its result" (`result_missing`), "... a test with a number is missing its result"
  (`result_missing`), "... a supply that records nothing takes it" (null); allergy-check.json "an
  abbreviation is another word: a PCN allergy against Penicillin V 500 mg" (`[]`) and "an item's
  allergy word PCN matches a PCN allergy" (its ID), placed after "a plural is another word";
  chart-banners.json `patientAlertShown` "an alert not marked sensitive is shown to a reader with the
  sensitive projection" and "its author with the sensitive projection reads an alert not marked
  sensitive" (both true): all 8 combinations now held.
- Before: the three empty-value cases failed on both sides (`expected 'result_invalid' to deeply
  equal 'result_missing'` / `null`; Dart `Expected: 'result_missing' Actual: 'result_invalid'`); the
  PCN and patientAlertShown cases passed already (both sides gave those answers, as review B found):
  they pin present answers, so there is no rule to take out for them and no bite. After:
  order-rules, allergy-check and chart-banners readers 126 passed (server), 14 passed (phone).
- Bites (run by script, clean after): `f4-empty-is-none-ts` and `f4-empty-is-none-dart` (the empty
  reading removed: the three cases fail on `result_invalid`).

### F5. The push outbox holds no words (A1) — done, with one departure

- `db/migrations/0031_push.sql`: `dedupe_key text not null` (the column check gone) and table
  constraint `push_outbox_dedupe_key_check`: the card's expression, `dedupe_key ~ ('^' ||
  user_id::text || ':' || message_key || ':[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}$')`, read inside
  `case when message_key ~ '^[a-z_]+$' then ... else true end`. `last_error` is null or one of
  `unregistered`, `invalid_token`, `sender_mismatch`, `rate_limited`, `provider_unavailable`,
  `auth_failed`, `provider_error`. The header says the dedupe key is the row's own person, sentence
  and UTC hour and nothing else, an error one of a listed few, which FCM answer each code stands for
  (UNREGISTERED; INVALID_ARGUMENT for a token; SENDER_ID_MISMATCH; QUOTA_EXCEEDED; UNAVAILABLE,
  INTERNAL or no answer; THIRD_PARTY_AUTH_ERROR; anything else) and that a code joins the list only
  by a migration since the real sender waits for BF-11. "Nothing here can hold a name, an item or
  free text" is now true of every column.
- **Departure (the `case` guard).** Evidence: `probes/f5-outbox.mts` (output `probes/f5-outbox.out`):
  with the card's bare expression, an unlisted sentence key holding a bracket (`stock(`) made the
  insert fail with 2201B, invalid regular expression, not a class-23 refusal, because checks run in
  name order and `push_outbox_dedupe_key_check` comes before `push_outbox_message_key_check`. With the
  guard (`probes/f5-outbox-after.out`) the same row is refused by `push_outbox_message_key_check`
  (23514). The guard admits every listed key (all letters and underscores), so the shape is the
  card's for every row that can stand. The probe also shows the hour part is a shape, not a date:
  `2025-13-45T99` passes, as the card's expression has it (no name or item can hide in digits).
- `db/test/push.test.ts`: `queued()` builds each row's key from its own person and sentence, in the
  next UTC hour of March 2025 (a counter, no clock), so the cases that wrote `randomUUID()` (six
  places) write their row's shape; "says one of the listed sentences" refuses `stock(` too (by its
  own check); "keeps its dedupe key and its error to codes, never words" refuses review A's three
  values (`Demo.Person:Naloxone-kit:Pregnancy-test`, `Demo_Person_has_hep_C.bag-North-loop` as keys,
  `demo_person_naloxone_kit` as an error), another person's ID, another sentence's key, a date with
  no hour, words after the hour, words before the person, a trailing newline and an empty key; it
  takes the right shape and each of the seven codes, and refuses `''`, `Unregistered`,
  `UNREGISTERED`, `invalid token` and `not-registered` as errors.
- Before: the new test failed on review A's first key (`expected null to deeply equal { code:
  '23514', ... }`); with the card's expression, the `stock(` case failed on `2201B`. After: push.test.ts
  16 passed.
- Bites (run by script, all 5 bite, clean after): `f5-dedupe-key-shape` (the old 200-character
  pattern: review A's key accepted), `f5-dedupe-key-person` (any UUID for the person: another
  person's ID accepted), `f5-dedupe-key-sentence` (any key for the sentence: another sentence's key
  accepted), `f5-error-listed` (the old word pattern: `demo_person_naloxone_kit` accepted),
  `f5-pattern-guard` (`when true`: `stock(` fails with 2201B).
- Stale design line: 4.5's `push_outbox` row ("`last_error` text null (a code, never the provider's
  text)", "`dedupe_key` text") does not say the key is the row's own person, sentence and UTC hour,
  nor that an error is one of seven listed codes.

### F6. Smaller checks on movements and orders (A4, A6, questions 3 and 4) — done

- `db/migrations/0028_stock_movements.sql`: `stock_movements_note_with_reason` is now
  `check ((note is not null) = (reason in ('recount', 'not_carried')))`, with a comment saying why
  nothing else holds a note (design 7, 9); new `stock_movements_pair_with_reason`
  `check (pair_id is null or reason in ('restock_out', 'restock_in'))` (a `restock_in` from outside
  the team still stands alone, 5.2, TM-38).
- `db/migrations/0029_encounter_orders.sql`: new `sineobex.is_distinct_list(p_values anyarray)
  returns boolean`, `language sql immutable parallel safe`, before the table: `(cardinality(p_values)
  = 0 or array_ndims(p_values) = 1) and (select count(distinct v) = count(*) from unnest(p_values))`.
  It never raises for an array of any shape (no `array_position`, which errors on two dimensions),
  and an empty array is a list (`array_ndims('{}')` is null, so the cardinality arm takes it). The
  override check is `override_allergy_ids is null or (cardinality between 1 and 30 and
  is_distinct_list(...))`; the flags check `is_distinct_list(review_flags) and review_flags <@ [the
  three]`. Both keep their names (`encounter_orders_override_allergy_ids_check`,
  `encounter_orders_review_flags_check`). New `encounter_orders_bundle_with_version`
  `check ((bundle_id is null) = (bundle_version is null))` (6.1).
- Tests, written first and seen failing (`expected null to deeply equal { code: '23514', ... }` on
  each: `f6-before.log`): stock-movements.test.ts "says why a count was corrected..." refuses a
  dispense, a set-up count, a `restock_out` and a `restock_in` with a note (and takes the dispense
  without one); new "pairs the two rows of a restock, and nothing else" refuses a pair on a receipt,
  a dispense and a set-up count, takes a restock's two rows with one pair and a `restock_in` alone.
  encounter-orders.test.ts "comes from a hand, a bundle or a mapping..." refuses a version with no
  bundle and a bundle with no version, takes both null and both set; "overrides an allergy..."
  refuses review A's `{NULL}`, an ID twice and a 2 by 2 array, plus a null among IDs and a 2 by 1
  array; "flags only what the server checks" refuses a flag twice and a 2 by 1 array of flags, and
  takes `[]`. After: 55 passed in the two files (`f6-after.log`).
- The new dispense rows are already written as F7 will want them (at team stock, -1, for an order
  of 1 with no bag), so F7 has nothing of F6's to correct.
- Test rows corrected for the new rules: encounter-orders.test.ts "comes from a hand, a bundle or a
  mapping" took `{ source: 'bundle', bundle_id: null, bundle_version: 2 }` and now refuses it (the
  rule changed); its foreign key case for another team's bundle gained `bundle_version: 1`, so the
  key and not the new check answers it.
- Bites (run by script, all 8 bite, tree clean after; `bites-run-f6/results.md`): `f6-note-exact`
  (back to the one-way check: the dispense with a note taken), `f6-pair-with-reason` (`check
  (true)`: a pair on a receipt taken), `f6-bundle-with-version` (`check (true)`: a version with no
  bundle taken), `f6-list-one-dimension` (`true`: a 2 by 1 array taken as IDs and as flags),
  `f6-list-no-null` (`count(v)` in place of `count(*)`: `{NULL}` taken), `f6-list-no-repeat`
  (`count(v)` in place of `count(distinct v)`: an ID twice and a flag twice taken),
  `f6-override-is-list` and `f6-flags-are-list` (the function's call taken out of each check).
- The function's answer for an empty array is held only by the flags check taking `[]`: a function
  that answered null for it would pass that check too (a check passes on null), so no test tells
  `coalesce`-free variants apart; the function says true, as its comment does.

### F7. Movements and alerts tied to their line, order and opener (A2, A3) — done, with one reading and one limit

- `db/migrations/0028_stock_movements.sql`:
  - `stock_movements_team_id_id_location_id_item_id_key unique (team_id, id, location_id, item_id)`.
  - `stock_movements_absorbs_its_line foreign key (team_id, absorbs_movement_id, location_id, item_id)`
    to it, in place of the key on `(team_id, absorbs_movement_id)`.
  - `stock_movements_sign_by_reason check ((reason not in ('dispense', 'restock_out') or quantity <= 0)
    and (reason not in ('void', 'restock_in', 'received') or quantity >= 0))`. **Reading:** the card
    says `< 0` and `> 0`; a 0 for these five reasons is already refused by
    `stock_movements_zero_only_counted` ("Nothing else moves 0"), so the two checks together take
    exactly the card's rows, and a 0 keeps one refusal under its old name (checks run in name order,
    and a strict sign check would answer first for a restock or receipt of 0).
  - stock_alerts: `stock_alerts_opener_of_its_line` and `stock_alerts_closer_of_its_line`, each
    `foreign key (team_id, <movement>, location_id, item_id)` to the new key, in place of the keys on
    `(team_id, <movement>)`; the location and item keys stay first and the outing key last, so a case
    with another team's location or item still names those keys.
  - `sineobex.guard_alert_open()` and `create trigger stock_alerts_opener_outing before insert`: reads
    the opener's `outing_id` in the alert's team and, when it finds the opener, refuses an alert whose
    `outing_id is distinct from` it (`stock_alerts_outing_of_opener`, class 23). An opener of another
    team is found nowhere, as the owner too, and its key answers.
- `db/migrations/0029_encounter_orders.sql`:
  - `encounter_orders_team_id_id_item_id_key unique (team_id, id, item_id)`; the movement's order key
    is now `(team_id, order_id, item_id)` to it (auto-named
    `stock_movements_team_id_order_id_item_id_fkey`), where 0029 added the old one.
  - `sineobex.guard_stock_movement()` and `create trigger stock_movements_tied before insert on
    stock_movements`. For a `dispense` or `void` whose order it finds in the movement's team:
    `stock_movements_order_location` (the order's bag, or, for an order with no bag, a `team_stock`
    location of the movement's team), `stock_movements_order_quantity` (-q for a dispense, +q for a
    void), `stock_movements_void_of_voided_order`. For a `count_absorbed` whose movement it finds in
    the team: `stock_movements_absorbs_order_movement` (a dispense or a void),
    `stock_movements_absorbs_opposite`. Each is `raise exception ... using errcode =
    'check_violation', constraint = '...'`. A row it does not find is left to its key; a null is left
    to its not-null rule (`<>`, not `is distinct from`).
- Tests, written first (`f7-before.log`: 14 failed, each on the missing refusal or the old key's
  name). After: the two files 62 passed (`f7-after.log`); the whole DB suite 28 files, 497 passed
  (`f7-db.log`). New cases in stock-movements.test.ts: "moves each reason its own way...", "absorbs
  only a dispense or a void of its own line, by its opposite" (review A's C2 and C3: a receipt
  absorbed, a chain, quantities 37, -3 and 2, another bag, another item), "moves a dispense or a void
  of its order's item, at its order's bag, by its order's quantity" (C4: the item, another bag, team
  stock for a bag's order, -7, -1, -4, a bag for a team-stock order; the void's bag and quantity),
  "gives stock back only for an order that is voided" (C4's void), "reads its order, its team stock
  and what it absorbs in its own team, as the owner too" (bypass cases), "takes the writer's own
  sequences" (a late order absorbed after a count, balance 6; a void after a recount, voided first,
  dated by the void and absorbed, balance 4; an order from team stock given and voided there; a held
  order accepted later, dated at its order's time, received 55 minutes on), and, among the alerts,
  "is opened and closed by movements of its own line, on its opener's outing" (C5: another outing,
  none where the opener had one, another bag, another item, a closer of another bag). The cross-team
  cases now give the absorbed row a quantity that is not the other team's row's opposite, and put
  the other team's alert opener on an outing, so a guard that read across teams would answer with a
  check and the bypass cases bite. encounter-orders.test.ts: "moves stock only for an order of its
  own team, and of its item" (another item refused), and the key list.
- Review A's candidates replayed on this head (`probes/replay-a/replay.sh`; its fixture with the
  outbox's two keys made F5's shape): C2 refused (`stock_movements_absorbs_order_movement`), C3's
  first row refused (`stock_movements_order_location`: its order names no bag and the probe gives at
  bag A1), C4 refused (`stock_movements_order_location`), C5 refused (`stock_alerts_outing_of_opener`).
- **Test rows corrected** to what the writer writes (each listed): the range test's far ends (+-9999,
  +-10000) are a `restock_out` at team stock, since an order's quantity is 1 to 999; a dispense, a
  void and an absorbing row of 0 now meet the guard's `stock_movements_order_quantity` and
  `stock_movements_absorbs_opposite`; "names its order exactly..." makes its order at the bag for 2
  and voids it before the void moves stock; "names the movement it absorbs..." gives its dispense at
  the bag and expects the new key's name; the cross-team case's other-team dispense has an order at
  its bag; "starts a row..." (balances) makes each order of its item, bag, quantity 2 and voided for a
  void, and its absorbed case is a dispense at the fresh line followed by its absorbing row (balance
  0, not carried); "lists the item again..." makes its orders of the step's item and bag and voids the
  void's; the walk makes each dispense's or void's order of its item, bag and quantity, voided for a
  void; the alert cross-team case creates the other team's outing first and expects the new key
  names, and its outing case now meets the guard (`stock_alerts_outing_of_opener`); the index and
  trigger lists. The fixture `orderFor` takes `{ teamId, itemId, location, quantity, voided }`;
  `voidOrder(orderId, at)` voids as the sync write does (bookkeeping included); `dispense()` makes an
  order to match its row. encounter-orders.test.ts's dispense case moves from the order's own bag.
- **Limit (probe `probes/f7-same-statement.mts`, `.out`):** a before-insert trigger reads what earlier
  statements wrote and the rows its own statement processed before it, not the rows its statement
  writes after it, while the keys are checked at the end of the statement. So two shapes pass with a
  wrong quantity: one insert of an absorbing row of 37 followed by the dispense it names (taken,
  balance 35), and an order written in a WITH the statement does not read, beside its dispense of -7
  (taken). The same rows as separate statements are refused, as is a dispense listed before its
  absorbing row. The writer (I1-movements, 5.2) writes the order, then each movement, one statement
  each; the nearest closure would be an after-insert constraint trigger, which moves the guard after
  the checks and keys and changes which constraint answers a row with two faults. Not built: the
  card names a before-insert guard.
- The alert's outing key (`stock_alerts_team_id_outing_id_fkey`) can no longer be met: an alert whose
  opener is found is on its opener's outing, which the movement's own key holds to the team, and one
  whose opener is not found meets the opener key first. It stays as the relation's statement; I1a's
  bite `0028-alert-outing-own-team` no longer bites (F12).
- Bites (run by script, all 19 bite, tree clean after each; `bites-run-f7/results.md`):
  `f7-absorbs-line`, `f7-opener-line`, `f7-closer-line` (each key back to `(team_id, <movement>)`
  under the same name: another bag's or item's movement taken), `f7-sign-take-away` and `f7-sign-add`
  (each half of the sign check out), `f7-alert-outing` (the outing test out), `f7-alert-outing-null`
  (`<>` for `is distinct from`: an outing where the opener had none taken), `f7-alert-outing-team`
  (the alert guard's team condition out: the owner's case answers with the check, not the key),
  `f7-order-item` (the order key back to `(team_id, order_id)` under the new name: another item
  taken, in both files), `f7-guard-bag`, `f7-guard-team-stock`, `f7-guard-team-stock-kind` (any
  location of the team taken for a team-stock order), `f7-guard-team-stock-team` and
  `f7-guard-order-team` (bypass: the owner's case answers with the other rule), `f7-guard-quantity`,
  `f7-guard-voided`, `f7-guard-absorbs-reason`, `f7-guard-absorbs-opposite`, `f7-guard-absorbs-team`.

### F8. A note outlives an unknown map (review A's question 1) — done

- `db/migrations/0029_encounter_orders.sql`: `encounter_orders_note_with_map check (map_id is null or
  note_id is not null)`, under the same name, with a comment: a map names the note it fired on; a
  note outlives a map the server doesn't know, stored null with the line kept (6.1), so the line is
  still read as its note is (5.1's `fromNote`, keyed on `note_id`).
- Test first (`f8-before.log`): "comes from a hand, a bundle or a mapping, and a mapped line names its
  note" failed on `refused({ source: 'mapping', note_id: note })` (refused by the old both-or-neither
  rule). After (`f8-after.log`): it takes a mapped line with its note and no map, takes both, and
  refuses a map with no note (`encounter_orders_note_with_map`). As the check is written, a hand or
  bundle line with a note is taken too (the old test's `refused({ note_id: note })` case is gone with
  the old rule); the card's check says nothing of the source, and 6.1 is what decides when a note is
  sent.
- Bites: `f8-note-outlives-map` (the check back to both-or-neither: the mapped line with its note and
  no map refused) and `f8-map-needs-note` (the check out: a map with no note taken). Both fail
  "comes from a hand, a bundle or a mapping, and a mapped line names its note" on an AssertionError
  (`bites-run-f8-f10-db/`, and again at the head, `run-final/A`).

### F9. The balance guard's words (review A's A5) — done (comment only)

- `db/migrations/0028_stock_movements.sql`, the comment over `guard_stock_balance`: a balance is
  written by its movements' trigger, so it is always their sum; a write straight to a balance, from
  the API or the owner, is refused when it is made; only a statement a trigger runs has a depth above
  1, so the guard refuses a write made outside a trigger; a trigger of someone else's making could
  still write one, and the test that every balance is its movements' sum catches that (4.2). No rule
  changed, so no test or bite. I1a's proposal to make design 4.2 say "refused" is withdrawn.

### F10. The chart registry (I1a's own note) — done

- `services/api/src/patients/charts.ts`: `patient_alerts: 'group'` after `patient_flag_changes`, with
  `// A merged chart shows both records' alerts (phase 6 design 4.4).` The line is I1-alert-entity's,
  taken here.
- `services/api/test/patients-charts.test.ts`: before (`f10-before.log`) both "lists every table with a
  patient_id column" and "fails for a new child table until it is registered" failed (2 failed, 2
  passed); after (`f10-after.log`) both pass. The whole API suite after it: 65 files, 1971 passed
  (`f10-api.log`).
- Bite: `f10-alerts-in-chart-tables` (the line out): "lists every table with a patient_id column"
  fails on an AssertionError (`bites-run-f8-f10-db/`, and again at the head, `run-final/A`).

### F11. The portal after the platform marks — done

(Written by the resumed run from 51ca359 and the first run's logs, `f11-*.log`.)

- `apps/portal/src/components/presets/review.ts`:
  - `FIELD_LABELS.item` gains `allergenTerms: 'Allergy words'` and `sensitivity: 'Sensitivity'`;
    `FIELD_LABELS.settings` gains `recountDays: 'Ask for a recount every'`, after Bag minimums, as
    design 8 puts it beside "Bag minimums on".
  - New exported `SENSITIVITIES` (`none` "Not sensitive", `sensitive` "Sensitive: only staff who see
    sensitive details see who was given it", `treatment` "Treatment record: only clinicians who see
    sensitive details see who was given it"), design 8 line 629's words, exported for the item form
    I6-preset-fields builds.
  - `describeField`: `item.allergenTerms` is listed as words (an empty list shows "None", as
    `DescribedValue` shows any empty list); `item.sensitivity` reads through `SENSITIVITIES`;
    `settings.recountDays` is "N days", or "Off" for null. A body that leaves `sensitivity` out reads
    "Not sensitive", and one that leaves `recountDays` out reads "Off", as the API reads them
    (`packages/presets/src/schemas.ts`: left out, none; null or left out, off). `recountDays` is 7 to
    365, so "days" is always plural.
  - No raw key or code shows in a review now: every field of both kinds has a label and every value
    its words.
- `apps/portal/src/components/presets/review.test.ts`: new "says an item’s allergy words and
  sensitivity as its form does, and a body that leaves them out" and "says the recount as the Bag
  minimums page does, off where the settings leave it out or turn it off"; "leaves out the settings’
  name, which is no choice" gains the recount's row; "reads each kind’s values as its page says
  them" gains eight lines. With review.ts as it was (`f11-before.log`): 4 failed, 4 passed (the raw
  labels `allergenTerms`, `sensitivity` and `recountDays`, "None" and "30" for the recount,
  `'["penicillin"]'` for the words). After (`f11-after.log`): 8 passed.
- `apps/portal/e2e/presets-pages.spec.ts`, run under the lock:
  - the offer helper's comment no longer says the platform ships version 1 of every entry: the seed
    installs each at its latest platform version (1, or 2 for the six items phase 6 marks), so a
    take gives back the version installed;
  - the Pregnancy test case ("a take sent after another admin removed the item …") checks the item is
    marked sensitive, that the offer is version 2 with the same body and no fixed change, and that
    the review shows all eight fields in words, alike on both sides;
  - the item describe's `ITEM_FIELDS` gains "Allergy words" and "Sensitivity" (Mepilex: None, Not
    sensitive); the settings case gains "Ask for a recount every", Off and Off.
  - With review.ts's labels out (`f11-e2e-before.log`, `f11-e2e-before-settings.log`): the item
    describe failed 2 of 5 (the Mepilex review had 6 rows where 8 were expected; the Pregnancy test 7,
    the raw `sensitivity` row among them) and the settings case 1 of 1 (3 rows where 4). With them
    (`f11-e2e-after.log`): those 6 passed. The whole spec: 90 passed (`f11-e2e-1.log`), and again in
    the suites at the end (F12).
- Bites (8, run by script at 6eeb9c4, `bites-run-f8-f11/results.md`, and again at the head,
  `run-final/B`): `f11-label-allergy-words`, `f11-label-sensitivity` and `f11-label-recount` (each
  label line out: the label falls to its raw key, after the known ones), `f11-sensitivity-left-out`
  and `f11-recount-left-out` (a left-out field read as "None"), `f11-sensitivity-words` (the code
  shown: "none"), `f11-recount-null-off` ("null days"), `f11-allergy-words-listed` (the JSON text).
  Each fails its tests on an AssertionError.
- No departure from the card.

### F11, one more commit: the review marked a change between two cells that say the same — fixed (6eeb9c4)

A defect in F11 found while reading it against its card, closed in its own files with a test and
bites.

- **What was wrong.** F11 reads a left-out `sensitivity` as "Not sensitive", a left-out
  `recountDays` as "Off", and an empty list of allergy words shows "None" as a left-out one does. But
  `reviewRows`' `changes` still compared the stored values, so a body that says `sensitivity:
  'none'`, `allergenTerms: []` or `recountDays: null` beside one that leaves the field out was
  marked **Changes** between two cells that say the same. No body says them in so many words today
  (no platform, seed or demo body does: `grep` over the repository), but the item form and the Bag
  minimums page I6-preset-fields builds may write them.
- **Fix.** `review.ts`: a private `LEFT_OUT` table (`item: { allergenTerms: [], sensitivity: 'none' }`,
  `settings: { recountDays: null }`), what the API reads where a body leaves the field out; in
  `reviewRows`, `held(body, field)` reads a left-out field as its `LEFT_OUT` value, and `changes`
  compares `held(a, field)` with `held(b, field)`. The words (`describeField`) are unchanged.
- **Test, first.** `review.test.ts` "marks no change between a field left out and the same said in so
  many words": both ways for the item (`[]` and `'none'` against a body that leaves both out) and for
  the settings (`null` against left out), and a `treatment` mark still changes. Before the fix
  (`f11b/before.log`): failed, `expected [ …(2) ] to deeply equal []` (the allergy words and
  sensitivity rows marked). After (`f11b/after.log`): 9 passed. prettier, eslint and the portal's
  `tsc --noEmit` exit 0.
- **Bites** (4, all bite on an AssertionError, `bites-run-f8-f11/results.md`):
  `f11b-left-out-held` (`held` reads the stored value: both rows marked), `f11b-allergy-words-left-out`
  (`allergenTerms` out of the table: its row marked), `f11b-sensitivity-left-out-held` (`sensitivity`
  out: its row marked), `f11b-recount-left-out-held` (`settings: {}`: the recount row marked).
- The e2e is unchanged by it: no case there holds a field said in so many words.

### F12. Bites and suites — done

- **This round's bites**: 72 in `bites.json` (F1 2, F2 13, F3 8, F4 2, F5 5, F6 8, F7 19, F8 2,
  F10 1, F11 8, F11's second commit 4). F9 changed a comment only, and F4's PCN and
  `patientAlertShown` cases pin answers both sides already gave, so neither has a rule to take out.
  Each card's bites ran as it landed; all 72 ran again at the head (6eeb9c4) with I1a's runner
  (`p6/i1a/run-bites.mjs`, which counts a bite only when a test fails on an assertion, never on a
  load error), in three streams with the earlier bites: `run-final/A` (70: 14 of this round's, 56
  earlier), `run-final/B` (220: 58 and 162) and `run-final/C` (3 earlier). **All 72 bite**, and the
  tree is clean after each (`git diff --quiet`).
- **Earlier bites**: I1a's 299 (`p6/i1a/bites.json`) are in `bites-earlier.json`, in the same order.
  33 are re-pointed where this round changed or removed their `old` text (`repoint.json`: each one's
  new `old`, `new` and why); each still takes out the rule it took out before (a key widened to the
  line is taken back to the bare movement, a check made exact is taken out whole, a reading moved
  into `matches()` or `read` is taken out where it now stands). Two carry a `retired` field saying
  why they can no longer bite (below). `bites-earlier.before-retire.json` is the file before those
  two fields.
- **Run at the head**: the 221 whose file this round changed: **219 bite; the two retired do not**
  ("nothing failed", as their notes say). The other 78 are in files this round did not change (0030
  23, 0027 18, `packages/presets/src/schemas.ts` 11, `apps/mobile/lib/presets/models.dart` 11,
  `services/api/src/push/messages.ts` 7, `packages/presets/src/rules.ts` 5, `platform.json` 3), and
  none of their tests is in a file this round changed. The card asks only for the first group; I ran
  the 78 as well, after the suites, with the same runner (`run-rest/`): **all 78 bite**, the tree clean
  before and after. So of I1a's 299, 297 bite at the head and the two retired do not.
- **The two retired**, both by F7 (edd831f):
  - `0028-alert-outing-own-team` (the alert's outing key back to the bare outing): an alert whose
    opener is found in its team is refused unless its outing is the opener's
    (`stock_alerts_outing_of_opener`), and the opener's outing is held to the team by the movement's
    own (`team_id`, `outing_id`) key; an alert whose opener is not found meets
    `stock_alerts_opener_of_its_line` first. The alert's outing key can no longer answer, so it
    stays only as the relation's statement.
  - `0028-new-row-absorbed` (the balance trigger's `count_absorbed` arm): an absorbing row names a
    dispense or void of its own line, which made the line's balance row first (not carried), so the
    absorbing row only updates it. The arm is reached only by F7's same-statement shape
    (`probes/f7-same-statement.mts`). F7 rewrote the test's absorbed case to the writer's order (a
    dispense at a fresh line, then its absorbing row: balance 0, not carried), which the dispense's
    own arm answers.
- **A void run, re-run.** The machine restarted at about 14:42 UTC and Postgres was down after it.
  The first run of F8's and F10's bites (`bites-run-f8-f11`, with `run-bites.py`) read the refused
  connection (ECONNREFUSED 127.0.0.1:5432, every test skipped) as a bite, so its three F8 and F10
  lines are void. I started Postgres (`pg_ctlcluster 16 main start`; the en_US locale, template1's
  en_US.UTF-8 and the password checked) and re-ran the three (`bites-run-f8-f10-db`): each bites on
  an AssertionError. No other run met a refused connection (grep over every run's logs), and the head
  run used `run-bites.mjs`, which takes no load failure as a bite.
- **Suites**: the whole suites under the lock at 6eeb9c4, below.

## Signatures and shared files another unit could meet

**The ring's verifier** (`apps/mobile/lib/design/**`, phone tests) meets nothing of this round: no
file of `lib/design` or `test/design`, no shared test helper, no `pubspec`. It meets this round only
through the whole phone suite, where the four phone libraries changed here
(`lib/inventory/rules.dart`, `lib/orders/rules.dart`, `lib/orders/allergy_check.dart`,
`lib/alerts/banners.dart`) and `test/inventory/rules_test.dart` pass `tool/format_check.sh`,
`flutter analyze --fatal-infos` and `flutter test` (below).

**Later units (I1b, I2, I3, I6) and the coordinator:**
- TypeScript: `export function asWritten(text: string): string | null`
  (`services/api/src/orders/allergy-check.ts`); `allergyMatches` keeps its signature and reads both
  ways. `export const SENSITIVITIES` (`apps/portal/src/components/presets/review.ts`), for
  I6-preset-fields' item form; `FIELD_LABELS.item` gains `allergenTerms` and `sensitivity`,
  `FIELD_LABELS.settings` gains `recountDays`; `reviewRows` compares a phase 6 field a body leaves
  out as what it holds (private `LEFT_OUT`).
- Dart: `String? asWritten(String text)` (`apps/mobile/lib/orders/allergy_check.dart`); the
  `_toMillisecond` helpers are private.
- Throws: the server's `midnightOf` throws `RangeError('not a service date')` for a date that is no
  day, as for a bad shape; the phone's `ArgumentError.value(..., 'not a service date')`. `outingOver`
  reads the date first on both sides.
- Answers: `orderVisibleTo` (both sides) asks `viewSensitive && readsMedical` for any sensitivity
  above none; `orderProblem` (both sides) reads `''` as none given.
- SQL (0028, 0029, 0031, changed in place): unique keys `stock_movements_team_id_id_location_id_item_id_key`
  and `encounter_orders_team_id_id_item_id_key`; foreign keys `stock_movements_absorbs_its_line`,
  `stock_alerts_opener_of_its_line`, `stock_alerts_closer_of_its_line` and
  `stock_movements_team_id_order_id_item_id_fkey`; checks `stock_movements_sign_by_reason`,
  `stock_movements_note_with_reason` (now exact), `stock_movements_pair_with_reason`,
  `encounter_orders_bundle_with_version`, `encounter_orders_note_with_map` (now one way),
  `encounter_orders_override_allergy_ids_check` and `encounter_orders_review_flags_check` (now through
  the function), `push_outbox_dedupe_key_check` and `last_error`'s list; the function
  `sineobex.is_distinct_list(anyarray) returns boolean`; the triggers `stock_movements_tied` (before
  insert on `stock_movements`, `sineobex.guard_stock_movement()`, in 0029) and
  `stock_alerts_opener_outing` (before insert on `stock_alerts`, `sineobex.guard_alert_open()`, in
  0028), which raise class 23 (`check_violation`) naming `stock_movements_order_location`,
  `stock_movements_order_quantity`, `stock_movements_void_of_voided_order`,
  `stock_movements_absorbs_order_movement`, `stock_movements_absorbs_opposite` and
  `stock_alerts_outing_of_opener`. A writer that reads a class 23 refusal by its constraint name
  meets these names.
- DB test fixtures, local to `db/test/stock-movements.test.ts` (not shared helpers):
  `orderFor({ teamId, itemId, location, quantity, voided })`, `voidOrder(orderId, at)`, and
  `dispense()`, which makes an order to match its row.
- `docs/decisions-for-review.md`: BM-91's Where cell only. The coordinator's `docs-i1a.py` edits other
  cells (BM-91's Default, CO-19, BM-103); its rehearsal at 51ca359 found every match once, and
  6eeb9c4 touches no document.
- `services/api/src/patients/charts.ts`: one line, I1-alert-entity's, taken here; I2-chart-alerts
  edits the file next.
- `apps/portal/e2e/presets-pages.spec.ts`: the offer helper's comment, the Pregnancy test case, the
  item describe's `ITEM_FIELDS` and the settings case. F11 adds no test: `playwright test --list`
  gives 250 tests in 14 files, and shards 1 to 4 give 68, 61, 59 and 62.

## Checks (at 6eeb9c4; logs in `i1a-fix/final2/`)

| Check | Exit | Output |
|---|---|---|
| `pnpm -s lint` | 0 | nothing |
| `pnpm -s format:check` | 0 | "All matched files use Prettier code style!" |
| `pnpm -s typecheck` | 0 | nothing |
| `node tools/phi-guard.mjs` | 0 | "PHI guard: 1264 files clean" |
| `node tools/card-check.mjs` | 0 | "Task card check: 3 cards clean" |
| `node tools/decisions-check.mjs` | 0 | "360 markers clean, 100 naming their row and 260 by rule" |
| `git diff --check 0b60235..HEAD` | 0 | nothing |
| `gitleaks git --redact --exit-code 1 --log-opts="0b60235..HEAD" .` | 0 | after every commit, the last at 6eeb9c4 |
| `pnpm --filter @sineobex/portal exec playwright test --list` (whole and `--shard=1/4` to `4/4`) | 0 | 250 tests in 14 files; 68, 61, 59, 62 |
| `pnpm -s --filter @sineobex/tools test` | 0 | 9 files, 179 passed |

## Suites (whole, under the lock, at 6eeb9c4; logs in `i1a-fix/suites-final/`)

`flock <lock> bash i1a-fix/suites-final.sh`, which records the full head
(6eeb9c405223a677cbbb66199b23c1669346d118) and a clean tree first; the run exits 0.

| Suite | Command | Exit | Passed | Skipped | Failed |
|---|---|---|---|---|---|
| db | `pnpm -s --filter @sineobex/db test` | 0 | 497 (28 files) | 0 | 0 |
| api | `pnpm -s --filter @sineobex/api test` | 0 | 1971 (65 files) | 0 | 0 |
| presets | `pnpm -s --filter @sineobex/presets test` | 0 | 739 (9 files) | 0 | 0 |
| contract | `pnpm -s --filter @sineobex/contract test` | 0 | 23 (3 files) | 0 | 0 |
| portal unit | `pnpm -s --filter @sineobex/portal test` | 0 | 601 (55 files) | 0 | 0 |
| phone | `tool/format_check.sh` (339 files, 0 changed), `flutter analyze --fatal-infos` (no issues), `flutter test` | 0 | 4332 | 29 | 0 |
| portal build | `pnpm -s --filter @sineobex/portal build` | 0 | built | | |
| presets pages | `tools/e2e-db.sh`, then `CI=1 pnpm -s test:a11y e2e/presets-pages.spec.ts` | 0 | 90 | 0 | 0 |

## Stale design lines (`docs/design/phase-6-orders-inventory-alerts.md`, unchanged since 0b60235)

By section, the words this round makes stale, and what the code now holds. The coordinator's own
list (RB-4, RB-6, RB-7, A's question 6, 5.3's `today`, CO-19 and BM-103) is not repeated here.
- **4.2, `quantity` row**, "Signed, between −9999 and 9999, never 0 but for `setup_count`, `recount`
  and `not_carried`": also signed by reason: a `dispense` or `restock_out` is never above 0, a
  `void`, `restock_in` or `received` never below (`stock_movements_sign_by_reason`, F7).
- **4.2, `order_id` row**, "Set for `dispense` and `void`; unique (`team_id`, `order_id`, `reason`)":
  its key is now (`team_id`, `order_id`, `item_id`), the order's item; 0029's guard
  (`stock_movements_tied`) holds a dispense at its order's bag (a `team_stock` location of the team
  when the order names none) by −quantity, and a void there by +quantity, only of a voided order
  (F7).
- **4.2, `absorbs_movement_id` row**, "the `dispense` or `void` it cancels (5.2)": of its own line
  (location and item), by its opposite quantity (F7).
- **4.2, `pair_id` row**, "The two rows of one restock share it": and only a restock's rows carry
  one; a `restock_in` from outside stands alone (F6).
- **4.2, `note` row**, "required for `recount` and `not_carried`": held exactly by them; no other
  movement carries a note (F6).
- **4.2, the `stock_alerts` paragraph**, "`opened_by_movement_id`, … `outing_id` null, …
  `closed_by_movement_id` null": the opener and closer are movements of the alert's own line, and its
  outing is its opener's (`stock_alerts_opener_outing`), as 5.2's "An alert's outing is the outing of
  the movement that opened it" (F7).
- **4.3, `note_id` row**, "set exactly when `map_id` is": required by `map_id`, and kept when an
  unknown `mapId` is stored null (F8).
- **4.3, `bundle_id`, `bundle_version`, `map_id` row**, "one that is no bundle or field map of the
  team is stored null (6.1)": `bundle_id` and `bundle_version` are both or neither, so an unknown
  bundle's version is stored null with it (F6).
- **4.3, `override_allergy_ids`, `override_reason` row**, "Both or neither": and the IDs 1 to 30, none
  twice, no null, one dimension (F6).
- **4.3, `review_flags` row**, "Subset of `allergy_unchecked`, …": no flag twice, one dimension (F6).
- **4.5, `push_outbox` row**, "`dedupe_key` text": the row's own person, sentence and UTC hour,
  `<user_id>:<message_key>:<YYYY-MM-DDTHH>`; "`last_error` text null (a code, never the provider's
  text)": one of `unregistered`, `invalid_token`, `sender_mismatch`, `rate_limited`,
  `provider_unavailable`, `auth_failed`, `provider_error`, a new one only by a migration (F5).
- **5.1, "Who reads an order", the third and fourth bullets**, "a `sensitive` item also
  `patients.view_sensitive`" and "a `treatment` item also `patients.view_sensitive` and a credential
  that charts Medical": the code asks the sensitive projection (`patients.view_sensitive` with the
  problem list's keys) whatever the item's Medical mark, as the third bullet's own reason says
  ("which is the sensitive projection a sensitive flag needs (PL-23)"); the words could name the
  problem list's keys (F1).
- **5.3, the stock rules' rows** (`absorbs`, `outingOver`): instants are compared to the
  millisecond on both sides (review B's fix for RB-2 asks 5.3 to say so); the `outingOver` row: a
  service date that is no day is refused ("not a service date"), read before anything else (F3).
  The same for `chartBanners`' instants.
- **5.3, `orderProblem` row**, "`result_missing` (an item with a `result` and none given)": an empty
  value is none given (F4).
- **5.4, Match**, "Normalize the item name, … with the pinned name normalization (D43; …) and split
  into words … A side shorter than 3 characters matches only when equal": each side is read two ways,
  normalized and as written (letters and digits kept, each lower-cased alone, a final sigma read as a
  sigma, marks dropped, anything else a space, and a pinned table where the two platforms read a code
  point differently), each reading compared only with the same reading of the other side; a short
  side counts code points (F2). The limits are the BM-91 marker's: a plural or an abbreviation is
  another word; "latex-free" stops a latex allergy; a word with and without an accent its script
  writes only sometimes is two words; a letter typed as a letter and a mark is another letter; in a
  script written without spaces a word inside a longer run matches only when given on its own.
- **12, risk 7**, "Text matching misses. "PCN" matches only if an admin lists it as a word …": text
  the normalization can't read now matches as written; what the check still can't see is the BM-91
  marker's list above (F2).
- **6.1, "Before the insert"**, "A `bundleId` that is no bundle of the team and a `mapId` that is no
  field supply map of the team are stored as null and the line kept": and an unknown `bundleId`'s
  `bundleVersion` is stored null with it, while an unknown `mapId` keeps its `noteId` (F6, F8). The
  table row "… `outingId`, `bundleId` or `mapId` is unknown | `accepted` (phase 5 6.4); an unknown id
  stored as null" the same. "Create value … `noteId` (with `mapId` exactly)" can stay as the wire
  rule: the database now takes a note without a map only so that the server can keep it.
- **13.2, line 810**, "`services/api/src/patients/charts.ts`: I1-alert-entity (`CHART_TABLES`), then
  I2-chart-alerts": I1a-fix (F10) took the `CHART_TABLES` line; I2-chart-alerts is next.
- **13.3, "The five tables" row**, "constraints, the team policy, append-only movements, …": the two
  guards (a movement tied to its order and line, an alert to its opener) are 0028's and 0029's, here.
- **13.4, I1-alert-entity (line 913)**, "`api/patients/charts.ts` (`CHART_TABLES`)": done by F10;
  the card keeps `patient-alert.ts`, `index.ts` and its test.
- **13.4, I6-preset-fields (line 1000)**, "`apps/portal/src/components/presets/review.ts` ("Allergy
  words" and "Sensitivity", in the form and in an update's review; …)": the review's labels and words,
  the recount's among them, are done (F11, 6eeb9c4), and `SENSITIVITIES` is exported for the form;
  the card keeps the item form and the Bag minimums page.

## Lines for later units' cards

- **I1-order-entity** (I1b):
  - Keep `noteId` when `mapId` is unknown: store `map_id` null and keep `note_id`
    (`encounter_orders_note_with_map` refuses a map without its note; the line is still read as its
    note, 5.1's `fromNote`).
  - Null `bundleVersion` with an unknown `bundleId` (`encounter_orders_bundle_with_version`: both or
    neither); the wire schema holds `bundleId` and `bundleVersion` both or neither too.
  - Have the wire schema refuse `allergyOverride.allergyIds` with an ID twice (and hold 1 to 30):
    the row's check refuses a repeat, and a row the database refuses after the rules pass is stored
    `server_constraint`, which 6.1 says a valid order never is.
  - Store an empty `labResult` as null: `orderProblem` reads it as none given (F4), and 0029 refuses
    an empty `lab_result`.
  - Compare override IDs lower-cased, or have the wire schema refuse upper case (review B's question
    1): `allergyOutcome` compares exactly.
  - Clamp `ordered_at` and `voided_at` to the receipt as
    `services/api/src/sync/entities/patient-flag-change.ts:110` does (review A's question 2), so the
    void's movement meets its own receipt check.
  - Never `on conflict (id)` (review A's question 8): a create whose id another team holds is a
    plain-insert class 23 rejection (`encounter_orders_pkey`).
  - Write the order before its movement, and the void (`voided_at` set) before the void's movement:
    `stock_movements_tied` reads the order as stored.
- **The writers of movements** (I1-movements, I1-order-entity's `after` step, I2-restock,
  I2-counts): write what F7's guard and checks hold, one row a statement, a row before any row that
  names it:
  - a `dispense` at its order's location (the team's `team_stock` location, through `ensureLocation`,
    when the order names none), of its order's item, by −quantity; a `void` at the same by +quantity,
    once the order's `voided_at` is set;
  - a `count_absorbed` after the movement it names, a `dispense` or `void` of its own line (location
    and item), by that movement's opposite quantity;
  - signs by reason: `dispense` and `restock_out` below 0, `void`, `restock_in` and `received` above;
  - a note on every `recount` and `not_carried` row and on no other; a `pair_id` only on a
    `restock_out` or `restock_in`;
  - an alert's opener and closer movements of its own line, and its `outing_id` its opener's;
  - never two rows of these in one statement where a row comes before the row it names (F7's limit:
    the guard does not see later rows of its own statement);
  - never `on conflict (id)` (review A's question 8); and if any route but the owner's update changes
    a location, a guard for it (review A's question 5, I2).
- **I3** (I3-outbox, I3-drain): `queuePush` writes `dedupe_key` as `<userId>:<messageKey>:<YYYY-MM-DDTHH>`
  in UTC, the row's own person and sentence (`push_outbox_dedupe_key_check`); the drain writes
  `last_error` only as `unregistered`, `invalid_token`, `sender_mismatch`, `rate_limited`,
  `provider_unavailable`, `auth_failed` or `provider_error` (0031's header says which FCM answer each
  stands for); a new code is a new migration.
- **I1-read-rule**: `fromNote` keyed on `note_id` (a line whose map was unknown keeps its note);
  `orderVisibleTo` asks `readsMedical` beside `viewSensitive` for any sensitivity above none, so
  passing the raw key is safe.
- **I6-preset-fields**: the review's labels, words and `SENSITIVITIES` are in place; the item form
  takes its sensitivity words from `SENSITIVITIES`; a form may write `allergenTerms: []`,
  `sensitivity: 'none'` or `recountDays: null` without a false Changes mark in a later review
  (6eeb9c4). The card's `review.ts` part is done.
- **I1-alert-entity**: the `CHART_TABLES` line is done (F10).

## What I could not do

- Every card is done. Two things stay open by design: F7's same-statement limit (the card names a
  before-insert guard; an after-insert constraint trigger would close the gap, open question 2), and
  the two earlier bites F7 retired (open question 1).
- Postgres stopped with the machine at about 14:42 UTC; one bite run was void and re-run (F12).

## Open questions for the coordinator

1. **The two retired bites** (`0028-alert-outing-own-team`, `0028-new-row-absorbed`) cannot bite
   after F7 (F12, and each one's `retired` field). Accept, and have the landing run expect them not
   to bite?
2. **F7's limit**: a before-insert guard does not see rows its own statement writes after the current
   one, so one insert of an absorbing row followed by the dispense it names, or an order written in a
   WITH beside its dispense, passes with a wrong quantity (`probes/f7-same-statement.mts`, `.out`).
   The writer writes a row a statement, in order (a line for the writers' cards). Keep it as a
   stated limit, or build the after-insert constraint trigger later (it moves the guard after the
   checks and keys, and so changes which constraint answers a row with two faults)?
3. **F5's departure**: the `case` guard around the dedupe key's check. With the card's bare
   expression an unlisted sentence key holding a bracket failed as 2201B (invalid regular
   expression) before the key's own check; with the guard it is refused by
   `push_outbox_message_key_check`, and every listed key's shape is exactly the card's. Accept?
4. **6eeb9c4** goes beyond F11's card, inside F11's files, to close a defect F11 made (a Changes mark
   between two cells that say the same). It touches no document, so the landing rehearsal's matches
   should hold; re-run the rehearsal anyway?
5. **`run-bites.py`** (`p6/run-bites.py`) counts a non-zero exit with no compile error as a bite, so a
   refused database connection (every test skipped) reads as BITES; its first run of F8's and F10's
   bites did that while Postgres was down. Teach it to refuse a run where nothing failed on an
   assertion (as `run-bites.mjs` does), or use `run-bites.mjs` on the landing head?
6. **F2's accent cases**: I read the card's "one Latin case each way" as an accent on each side, the
   normalized reading deciding both (the as-written reading alone would miss both). Say if another
   reading was meant.

## Findings table

One row per review finding and question, and the coordinator's own items.

| Finding | Closed by, or why it stays |
|---|---|
| A1 (major): the push outbox can hold words | **F5**, d90cc61: `push_outbox_dedupe_key_check` (the row's person, sentence, UTC hour) and `last_error` one of seven codes; push.test.ts "keeps its dedupe key and its error to codes, never words"; bites f5-dedupe-key-shape, f5-dedupe-key-person, f5-dedupe-key-sentence, f5-error-listed, f5-pattern-guard |
| A2: an absorbed movement and an alert's opener not tied to their line | **F7**, edd831f: `stock_movements_absorbs_its_line`, `stock_alerts_opener_of_its_line`, `stock_alerts_closer_of_its_line`, the guards' `stock_movements_absorbs_order_movement`, `stock_movements_absorbs_opposite`, `stock_alerts_outing_of_opener`; stock-movements.test.ts "absorbs only a dispense or a void of its own line, by its opposite" and "is opened and closed by movements of its own line, on its opener's outing"; bites f7-absorbs-line, f7-opener-line, f7-closer-line, f7-guard-absorbs-reason, f7-guard-absorbs-opposite, f7-guard-absorbs-team, f7-alert-outing, f7-alert-outing-null, f7-alert-outing-team |
| A3: a dispense or void not tied to its order's item or direction | **F7**, edd831f: the order key (`team_id`, `order_id`, `item_id`), `stock_movements_sign_by_reason`, the guard's order location, quantity and void of a voided order; "moves each reason its own way", "moves a dispense or a void of its order's item, at its order's bag, by its order's quantity", "gives stock back only for an order that is voided", encounter-orders.test.ts "moves stock only for an order of its own team, and of its item"; bites f7-order-item, f7-sign-take-away, f7-sign-add, f7-guard-bag, f7-guard-team-stock, f7-guard-team-stock-kind, f7-guard-team-stock-team, f7-guard-order-team, f7-guard-quantity, f7-guard-voided |
| A4: any movement may carry a note | **F6**, 2eb7500: `stock_movements_note_with_reason` exact; "says why a count was corrected…"; bite f6-note-exact |
| A5: the balance guard said to refuse every direct write | **F9**, 5f834d5: the comment says what the guard refuses and what the sum test catches; no rule changed, so no test or bite; I1a's "refused" proposal withdrawn; the design's lines stay (triage) |
| A6: override IDs and flags take NULL, repeats, two dimensions | **F6**, 2eb7500: `sineobex.is_distinct_list`; "overrides an allergy…", "flags only what the server checks"; bites f6-list-one-dimension, f6-list-no-null, f6-list-no-repeat, f6-override-is-list, f6-flags-are-list |
| A's question 1: a mapped line whose map is unknown | **F8**, 433914f: `encounter_orders_note_with_map` one way; "comes from a hand, a bundle or a mapping, and a mapped line names its note"; bites f8-note-outlives-map, f8-map-needs-note; a line for I1-order-entity |
| A's question 2: a void's time and its movement | Stays: a line for I1-order-entity (clamp `ordered_at` and `voided_at` to the receipt) |
| A's question 3: a restock's pair | **F6**, 2eb7500: `stock_movements_pair_with_reason`; "pairs the two rows of a restock, and nothing else"; bite f6-pair-with-reason |
| A's question 4: source and provenance | **F6**, 2eb7500: `encounter_orders_bundle_with_version`; "comes from a hand, a bundle or a mapping…"; bite f6-bundle-with-version. A manual line with a map and a note stays (it reads stricter), as triaged |
| A's question 5: locations have no guard | Stays: a line for I2 |
| A's question 6: 4.2's sentence and 0028's comment on `not_carried` | Stays: the coordinator's `docs-i1a.py` fixes the comment and 4.2 at landing (this round left that comment as it was) |
| A's question 7: `patient_alerts.recorded_at` unchecked | Stays as designed: a limit in As built (triage) |
| A's question 8: primary keys on `id` alone | Stays as designed: a line for I1-order-entity, I2 and I3 (never `on conflict (id)`) |
| RB-1 (blocker): a sensitive Non-Medical order shown without the problem list's keys | **F1**, 8dcabe2: `orderVisibleTo` on both sides; order-rules.json's four new cases and the corrected one; order-rules.test.ts, rules_test.dart; bites f1-sensitive-asks-problem-list-ts, f1-sensitive-asks-problem-list-dart |
| RB-2: instants below the millisecond | **F3**, f59b7d3: the phone floors to the millisecond; review B's inputs as vectors; bites f3-ended-to-the-millisecond-dart, f3-result-to-the-millisecond-dart, f3-alerts-tie-to-the-millisecond-dart |
| RB-3: a service date that is no day | **F3**, f59b7d3: refused on both sides, read first; refusal vectors; bites f3-service-date-reads-back-ts, f3-service-date-not-an-instant-ts, f3-service-date-read-first-ts, f3-service-date-reads-back-dart, f3-service-date-read-first-dart |
| RB-4: a CHW offered OTC items hidden | Stays: design lines 419 and 276, the coordinator's |
| RB-5: no PCN case | **F4**, a47775a: the two PCN cases (they pin answers both sides gave; no bite) |
| RB-6: `note_incomplete` at 2 | Stays: section 9, the coordinator's |
| RB-7: answers the vectors pin that 5.3 and 5.5 do not give | Stays: readings in 5.3 and 5.5, the coordinator's |
| RB-8: equal text the normalization can't read matches nothing | **F2**, 7226691: the as-written reading on both sides, the pinned table (0 differences over 148,985 code points), the BM-91 markers and Where; 16 new vector cases and the katakana case flipped to a match; 13 bites f2-* |
| B's question 1: override IDs compared exactly | Stays: a line for I1-order-entity |
| B's question 2: `orderProblem('')` | **F4**, a47775a: an empty value is none given; three vectors; bites f4-empty-is-none-ts, f4-empty-is-none-dart |
| B's question 3: RB-2's reach | Closed by F3: both sides read to the millisecond whatever I2 sends |
| B's question 4: the short-side rule counts spaces | Stays as designed (triage); F2 counts code points, spaces still counted |
| B's question 5: `patientAlertShown` holds 6 of 8 | **F4**, a47775a: the two missing cases (no bite: present answers) |
| B's question 6: alerts ordered by an unchecked `recorded_at` | Stays as designed: a limit in As built (triage) |
| B's question 7: 5.3's `today` | Stays: line 479, the coordinator's |
| I1a's question 6: no `PLAN-OPEN (BM-91)` marker | **F2**, 7226691: the marker on both sides; BM-91's Where names the two files |
| The coordinator's item 1: `CHART_TABLES` | **F10**, 0deb9ea: `patient_alerts: 'group'`; patients-charts.test.ts; bite f10-alerts-in-chart-tables |
| The coordinator's item 2: the portal after the platform marks | **F11**, 51ca359 and 6eeb9c4: labels, words, `SENSITIVITIES`, left-out fields; review.test.ts; presets-pages.spec.ts (90 passed); bites f11-* (8) and f11b-* (4) |
| The coordinator's item 3: CO-19's and BM-103's Default cells | Stays: the coordinator's docs commit (not this round's cells) |
| Found this round: a Changes mark between two cells that say the same (F11) | **6eeb9c4**: "marks no change between a field left out and the same said in so many words"; bites f11b-left-out-held, f11b-allergy-words-left-out, f11b-sensitivity-left-out-held, f11b-recount-left-out-held |
