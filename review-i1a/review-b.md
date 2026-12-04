# Review B of I1a: the vectors, the pure functions and the preset fields

Reviewed at `0b6023563aa1224b7974f8c2d8fde3c85798eaf3` (base `58147c908094e45977db54db600cef5640d8173e`),
in the worktree `/home/user/sineobex/.claude/worktrees/p6-i1a-rev-b` (removed when done; nothing
committed, no scratch database made).
Probes: `<scratch>/p6/review-i1a/probes-b/`
(`probes-b/` below). A probe test named `*.test.ts` runs from `services/api/test/` (or
`packages/presets/test/`), a `*_test.dart` from `apps/mobile/test/`.

One blocker (RB-1), seven minor findings (RB-2 to RB-8). None needs a migration changed.

## Findings

### RB-1 (blocker): a sensitive Non-Medical item's order is shown without the problem list's keys
- **Where.** `services/api/src/orders/rules.ts:93-99` and `apps/mobile/lib/orders/rules.dart:100-106`
  (`orderVisibleTo`'s `visible`), and `packages/contract/test-vectors/order-rules.json:258`, case
  "a sensitive item to a reader with the sensitive projection".
- **Failure.** Design 5.1: a `sensitive` item is read with `patients.view_sensitive` "as a sensitive
  note type (all of which are Medical) is read, which is the sensitive projection a sensitive flag
  needs (PL-23)"; PL-23's projection is `view_sensitive` with the problem list's keys
  (`projectionFor(...).sensitive = problems && view_sensitive`). `orderVisibleTo` asks `readsMedical`
  only for a Medical item, so for the platform's Injection kit, Safe smoking kit and Safer crack use
  kit (v2: `medical: false`, `sensitivity: sensitive`) the only guard is `viewSensitive`. Fed what
  2.2 says an order is read like (`noteReader`, whose `viewSensitive` is the raw key), a custom role
  holding `patients.view` and `patients.view_sensitive` (0002 lets a custom role combine any keys)
  reads the Injection kit order: `visible: true`, where `projectionFor` gives that reader no
  sensitive projection. The vector pins exactly that answer: its case gives `readsMedical: false,
  viewSensitive: true` (impossible under its own note, which defines `viewSensitive` as the
  projection) and expects `visible: true`. The function is right only if every later caller folds
  `readsMedical` into `viewSensitive`, and the name it takes is the note reader's raw-key field. The
  exhaustive differential finds 24 of 2,304 combinations where both sides answer otherwise than the
  design (`viewSensitive` without `readsMedical`, sensitivity above none).
- **Probe.** `probes-b/f1-sensitive-order-reader.test.ts`, output
  `probes-b/f1-sensitive-order-reader.out.txt`: 2 of 3 fail at 0b60235 (the reader's own fields give
  `visible: true`; the vector case's input has `viewSensitive` without `readsMedical`);
  `probes-b/diff/compare.out.txt` ("orderVisibleTo ms:ts!=design": 24).
- **Fix.** On both sides, ask `readsMedical` for any sensitivity above `none`
  (`(i.sensitivity === 'none' || (i.viewSensitive && i.readsMedical))`), which answers right whether
  a caller passes the raw key or the projection; give the vector case `readsMedical: true`, and add
  "a sensitive Non-Medical item to a reader with patients.view_sensitive who may not read the problem
  list" → hidden, and the same for `treatment`. No migration change.

### RB-2 (minor): an instant below the millisecond: the server reads it to the millisecond, the phone to the microsecond
- **Where.** `services/api/src/inventory/rules.ts:17-22` (`msOf`: `Date.parse` drops every digit
  past the third), as `absorbs` (:70-72), `outingOver` and `outingUnderway` (:86-97) read it, and
  `services/api/src/alerts/banners.ts:33-38, 57-64` (`chartBanners`); against
  `apps/mobile/lib/inventory/rules.dart:41-50` and `apps/mobile/lib/alerts/banners.dart:39-41, 59-60`,
  which compare `DateTime`s to the microsecond.
- **Failure.** One input, two answers, and the server's is not the one the design's words give:
  `outingOver({serviceDate: '2025-01-01', endedAt: '2025-01-01T00:00:00.000026Z', at:
  '2025-01-01T00:00:00Z'})` is `true` on the server (`outingUnderway` `false`) and `false` on the
  phone (`true`), where 5.3 says over when "`endedAt` set and not after `at`" and it is 26 µs after.
  `chartBanners` with a lab order at `2025-01-03T12:00:01.000922Z` and `now` `2025-01-10T12:00:01Z`:
  no banner on the server, New test result on the phone (it is inside the 168 hours). Two active
  clinical alerts at `2025-01-09T19:00:04.000241Z` (`…1a1`) and `…04.000298Z` (`…1a2`): the server
  gives `[1a1, 1a2]` (a tie to it, so the lower ID), the phone `[1a2, 1a1]` (the one recorded last
  first, as the vector note says). In the random differential with microsecond digits, 338 of 3,000
  `outingOver`, 277 of 3,000 `outingUnderway` and 240 of 3,000 `chartBanners` cases differ; every
  millisecond case agrees. Postgres keeps microseconds, the sync read already sends a note's
  `createdAt` to the microsecond (D108), and `services/api/src/encounters/signer.ts:61` already rounds
  for this very mismatch, so such an instant can reach the phone's copy. The window is one
  millisecond, hence minor.
- **Probe.** `probes-b/rb2-rb3-time.test.ts` (output `rb2-rb3-time.ts.out.txt`: the three RB-2 cases
  fail) and its twin `probes-b/rb2_rb3_time_test.dart` (output `rb2-rb3-time.dart.out.txt`: the same
  three pass); `probes-b/diff/compare.out.txt` (counts and examples).
- **Fix.** One precision on both sides, said in 5.3: instants compared to the millisecond, the phone
  truncating each `DateTime` to its millisecond before it compares (the server's `Date` already
  holds no more); a vector case with digits below the millisecond for `outingOver`,
  `outingUnderway` and `chartBanners` (and `absorbs`, server only). No migration change.

### RB-3 (minor): a service date that is no day is answered for, and differently on each side
- **Where.** `services/api/src/inventory/rules.ts:25-28` (`midnightOf`: the shape is checked, then
  `Date.parse`, which reads `2025-02-30` as 2 March and refuses only month 00 or 13+ and day 00 or
  32+) and `apps/mobile/lib/inventory/rules.dart:33-38` (`_midnightOf`: `DateTime.utc` rolls every
  month and day over). Both carry the comment "refused, never guessed at".
- **Failure.** `outingUnderway({serviceDate: '2025-02-30', endedAt: null, at:
  '2025-03-01T12:00:00Z'})`: both sides answer `false` (the window read as starting 2 March) where
  both comments say such a date is refused; the same for `2025-04-31`. For `2025-13-01`,
  `2025-00-10`, `2025-01-00` and `2025-01-32` the server throws `RangeError` and the phone answers
  (`2025-13-01` read as 1 January 2026). Of 13 dates that are no day, the server answers 4 and the
  sides differ on 4. Only malformed input reaches it (the `date` column holds no such day), hence
  minor.
- **Probe.** `probes-b/rb2-rb3-time.test.ts` (server: `2025-02-30` and `2025-04-31` not refused) and
  `probes-b/rb2_rb3_time_test.dart` (phone: all four not refused), outputs beside them;
  `probes-b/diff/compare.out.txt` (`baddate`).
- **Fix.** Each side refuses a date whose year, month and day do not read back the same once built,
  and each reader holds a refusal case (`2025-02-30`, `2025-13-01`). No migration change.

### RB-4 (minor): a CHW is offered OTC items hidden; design 5.1 says disabled
- **Where.** `packages/contract/test-vectors/order-rules.json:84-86` (case "an OTC medication is
  hidden from a CHW, who charts no Medical note"), `apps/mobile/lib/orders/rules.dart:42-53`; design
  `docs/design/phase-6-orders-inventory-alerts.md:419` and `:276`.
- **Failure.** `itemOffered({visitKind: 'medical', hasPatient: true, itemMedical: true, behaviour:
  'medication', chartMedical: false, orderMedications: false})` → `hidden`. 5.1 (line 419) says "a
  student or a CHW is offered OTC items disabled (BM-63)", and line 276 "5.1 offers OTC items
  disabled to a student or a CHW". The design contradicts itself: 5.1's first sentence lists a
  Medical item only to `chartMedical`, and BM-63 makes every OTC item Medical (the platform's five
  are all `medical: true`). The vector settles what the design leaves open (the implementer's Q5).
- **Probe.** `probes-b/design-gaps.mjs` (output `design-gaps.out.txt`: RB-4 FAIL).
- **Fix.** Correct lines 419 and 276: a student is offered OTC items disabled; a CHW none, since
  every OTC item is Medical (BM-63). The function and the vector then stand. No migration change.

### RB-5 (minor): design 10.2's PCN case is not in allergy-check.json
- **Where.** `packages/contract/test-vectors/allergy-check.json` (`allergyMatches`, 18 cases); design
  `:692` (10.2's hard stop row: "`allergy-check.json` (PCN against "penicillin" words, …)") and
  `:761` (risk 7).
- **Failure.** No case names PCN. Both sides give: a "PCN" allergy against an item "Penicillin V
  500 mg" with no allergy words → `[]`; with `allergenTerms: ["PCN"]` → the match. Nothing pins risk
  7's reading, so a change that matched an abbreviation by a table would pass both readers.
- **Probe.** `probes-b/design-gaps.mjs` (RB-5 FAIL: "cases holding "PCN": 0");
  `probes-b/diff/odd-allergy.out.txt` (last two lines: the two answers, alike on both sides).
- **Fix.** Add "an abbreviation is another word: PCN against a penicillin item" → `[]`, and "the
  item's allergy word PCN matches a PCN allergy" → its ID. No migration change.

### RB-6 (minor): note_incomplete's sentence at 2 is not in section 9
- **Where.** `services/api/src/push/messages.ts:26`, `packages/contract/test-vectors/push-messages.json:29`
  (case "two notes waiting"); design `:651`.
- **Failure.** `pushMessage('note_incomplete', 2)` → `{title: 'Notes', body: '2 notes are waiting to
  be finished.'}`. Section 9 gives `stock_alert` and `tasks_due` at 1 and at {n}, but
  `note_incomplete` only as "A note is waiting to be finished." The words are plain and carry no
  patient detail; the design does not give them (the implementer's Q2).
- **Probe.** `probes-b/design-gaps.mjs` (RB-6 FAIL).
- **Fix.** Section 9 gives "{n} notes are waiting to be finished." No migration change.

### RB-7 (minor): answers the vectors pin that 5.3 and 5.5 do not give
- **Where.** `packages/contract/test-vectors/chart-banners.json:50-79` (order within a kind, the
  tie) and `:98-125` (168 hours, a voided result, a result dated after now), as
  `services/api/src/alerts/banners.ts:57-64` and `apps/mobile/lib/alerts/banners.dart:39-41, 59-60`
  give them; `packages/contract/test-vectors/order-rules.json:181-220` (what "a number" is), as
  `apps/mobile/lib/orders/rules.dart:63-66` and `services/api/src/orders/rules.ts:56-62` give it.
- **Failure.** Each is an expected value the design does not give. 5.5 orders the kinds, not the
  alerts within one ("the one recorded last comes first", "the lower ID" on a tie); says "recorded
  in the last 7 days" without saying whether exactly 168 hours is new (the vector: not new) or a
  result dated after now (the vector: new); and draws the banner from the `labOrders` `orderShown`
  gives, which holds a voided order (order-rules' "a voided order read by anyone else, without its
  reason" is visible), while the vector gives a voided result no banner. 5.3's "text that is not a
  number" does not say an exponent, a decimal comma, ".5", "5.", "+5", a space or line break, or
  another script's digits are not numbers (eight cases).
- **Probe.** `probes-b/design-readings.mjs` (output `design-readings.out.txt`: RB-7a to RB-7e FAIL).
- **Fix.** Give each as a reading in 5.5 and 5.3, as the vector notes already word them; no code
  change. No migration change.

### RB-8 (minor): two equal sides in a script the normalization does not read match nothing: the hard stop fails open
- **Where.** `services/api/src/orders/allergy-check.ts:40-45` and
  `apps/mobile/lib/orders/allergy_check.dart:34-42` (a side whose `normalizeName` is null is
  dropped); `packages/contract/test-vectors/allergy-check.json:99-101`.
- **Failure.** `allergyMatches({itemName: 'ペニシリン', allergenTerms: [], allergies: [{id: '…d1',
  substance: 'ペニシリン', status: 'active'}]})` → `[]` on both sides: an allergy written in the same
  words as the item's name shows no stop. 5.4 says "An allergy matches when a term (or the item name)
  and the substance are equal"; it does not say a side that normalizes to nothing matches nothing.
  The vector note cites phase 3's design 14.2, whose risk 10 is about names dropping out of search,
  not a hard stop failing open (the implementer's Q4). Rare (an item named in such a script), hence
  minor.
- **Probe.** `probes-b/design-readings.mjs` (RB-8 FAIL).
- **Fix.** A design call, either way written into 5.4 and risk 7: compare such a side's text as
  written (trimmed) for equality, so equal text still stops, with a case each way; or keep "matches
  nothing" as a stated reading. No migration change.

## Questions (suspicions, not shown as defects)

1. `allergyOutcome` compares override IDs exactly, case included (both sides; every vector ID is
   lower case). Whether IDs reach it lower-cased is I1-order-entity's; an upper-case ID from a phone
   would read as `unchecked`. Tried: both sides' code and the vectors only.
2. `orderProblem('', item)` gives `result_invalid` for an item with no result, a choice and a number
   (`probes-b/q-empty.mts`, `q-empty.out.txt`), not `result_missing`; 5.3's "none given" could read
   either way and no vector holds `""`.
3. RB-2's reach: whether the sync read sends an alert's `recordedAt` and an order's `orderedAt` to the
   microsecond (as D108 does a note's `createdAt`) is I2's call; if it sends milliseconds only,
   RB-2 is a gap in the vectors rather than a live difference.
4. The short-side rule counts the normalized side's characters, space included: "a b" (two
   one-letter words) is 3 long, so it may be a run inside another side ("Vitamin A B complex").
   Both sides agree; whether 5.4's "shorter than 3 characters" means letters is the design's.
5. `patientAlertShown`'s vectors hold 6 of 8 combinations (missing: not author, projection, not
   sensitive; author, projection, not sensitive). The exhaustive differential gives the design's
   answer for all 8 on both sides, so only a gap.
6. `chartBanners` orders alerts within a kind by `recordedAt`, which 0030 takes from the phone
   unchecked (the implementer's Q1): a phone whose clock ran ahead puts its alert first in its kind
   until the clock passes it. 4.4 asks for no check; whether the strip's order should rest on the
   receipt time is the design's.
7. 5.3's chart-banners row (line 479) still names `today`; the function takes the instant `now` (the
   implementer's stated departure: 168 hours is not a whole number of days from a date). The row
   wants correcting when the design is next edited.

## Checked and sound

- Each file holds at least 10 cases: stock-rules 86, order-rules 59, allergy-check 26, chart-banners 19, push-messages 10.
- Every stock-rules answer worked by hand from 5.2, 5.3 and 5.6: 86 of 86 match.
- 13.4's edges are all held: a minimum raised above the balance (alertEffect 7, 22), one lowered under an open alert (8, 20), the 13-step walk (13-25), outingOf at 20:00 Detroit named and not (1-3), the late order (4, 5), override with no match → clear (allergyOutcome 2), each push key at 1 and 2 (pushMessage 1-7), a lowering of sensitivity refused (preset-rules' changedFixedFields cases).
- 5.1 mayOrderItem's two flags: mayOrderItem 1-8.
- 5.1 itemOffered (Medical only in a Medical visit with a patient to chartMedical; a medication disabled without ordering): itemOffered 1-12 (the CHW reading is RB-4).
- 5.1/5.3 orderProblem (none, exact option, number, missing): orderProblem 1-22 (number readings RB-7).
- 5.1 orderVisibleTo (author, patients.view, Medical, sensitive, treatment, mapped line, void reason): orderVisibleTo 1-17 (sensitive is RB-1).
- 5.2/5.3 alertEffect's open and close lines, minimum null when off or not carried: alertEffect 1-25.
- 4.2/5.3 countDelta, 0 a row of 0: countDelta 1-7.
- 5.3 absorbs (a count after the movement's time; the same instant does not; instants not text): absorbs 1-7.
- 5.2/5.3 the outing window (UTC midnight to 36 hours, or to its end; TM-37): outingOver 1-8, outingUnderway 1-8.
- 5.2/5.3 outingOf (the named one when under way, else the earliest service date, the lower ID on a tie, none): outingOf 1-10.
- 5.6 alertVisibleTo (portal by inventory.view; phone by inventory.manage or the lead; held on a run; hidden once a minimum no longer holds; a field user never told): alertVisibleTo 1-15.
- 5.3 pickLocation (the outing's bag first; in stock, then listed, then the first bag; team stock with none): pickLocation 1-6.
- 5.4 the match (normalized words, equal or a run, short sides equal only, entered in error never): allergyMatches 1-18 (PCN is RB-5, nothing is RB-8).
- 5.4 allergyOutcome (clear with no match whatever the override, overridden, unchecked): allergyOutcome 1-8.
- 5.5 chartBanners' order of kinds and the new result: chartBanners 1-13 (readings RB-7); patientAlertShown 1-6.
- Section 9's sentences: pushMessage 1-10 (note_incomplete at 2 is RB-6).
- Every case of every file runs on both readers that answeredBy names; each reader asserts it answers exactly those functions; all 12 readers green at 0b60235.
- Random and exhaustive differential at millisecond precision, server against phone and a hand oracle: outingOver 3,000, outingUnderway 3,000, alertVisibleTo 128 (all), mayOrderItem 24 (all), itemOffered 96 (all, phone against oracle), orderProblem 176, orderVisibleTo 2,304 (all), allergyMatches 6,000, allergyOutcome 2,000, chartBanners 3,000, patientAlertShown 8 (all), pickLocation 3,000 (phone against oracle): no server/phone difference.
- Odd allergy text, 17 cases, same answer on both sides through the pinned normalization (D43; 5.4 names it, nothing finer): astral emoji a separator; astral letters outside the map dropped, enclosed letters in it folded; U+0085 a separator, alone nothing; combining acute dropped inside or after a word; dotted capital I and dotless i fold to i; full-width letters and digits fold to ASCII; a term inside a longer word no match unless given as an allergy word; ß against ss and the fi ligature fold.
- Both body parsers accept or refuse 16 odd allergy words alike (BOM, NUL, zero-width space, spaces only, astral counted as one code point, JavaScript's trim for U+0085).
- Every function is pure (inputs only; no clock, random, network or database; imports are types and normalizeName) and sits where 5.3's table says: alertEffect, countDelta, absorbs, outingOf and pushMessage server only; pickLocation and itemOffered phone only; the rest both.
- Push sentences carry the key's count only, no patient, item or free text; at 1 and 2 they are the design's words for stock_alert and tasks_due, plain; none holds an apostrophe; a key off the list, a count of 0 or a fraction gives none.
- allergenTerms, sensitivity and recountDays are optional in both parsers and read as their defaults (no words, none, no recount) where read.
- 4.3's ranges (words 2-60 trimmed, at most 20; one of three levels; 7-365 days or null) are refused alike by both parsers (preset-bodies.json, read by both).
- Bodies without the new fields parse as before; an older phone keeps them (unknown keys ignored by the unknownFields vectors; the store keeps the body as sent at base and head); presetsReaderRevision stays 1 while the sensitivity codes move the presetsReader text (a whole pull).
- Sensitivity only rises: RISING_FIELDS {item: {sensitivity: [none, sensitive, treatment]}}; changedFixedFields reports a lowering after the fixed fields; a left-out level reads none, an unknown one below none; the edit route refuses it, the installer offers it, a take treats it as fixed_field.
- platformUpdateEffect treats a raise as any change: an untouched copy updated in place, an edited one offered (platform-data.test.ts, 21 pass).
- The six platform items at their next version equal their first plus sensitivity: sensitive; Menstrual care kit untouched; none carries allergenTerms.
- models_test.dart's moved pin of preset-bodies.json reproduced by hand without Dart: base 09bb4744fe3da9ef0ebf1b0c7b8c2e68aa633cf9102517ce20561415e4fce3c4, head 5e9e9d67f1372797e230b2119d75a6470d8b13b9214ef87b76b54071faa7ed02.
- `pnpm contract:generate` at 0b60235 changes nothing (exit 0, tree clean).
- `node tools/decisions-check.mjs` passes (358 markers).
- `PLAN-OPEN (CO-19):` sits beside RISING_FIELDS (`packages/presets/src/rules.ts:212`) and the platform marks' check (`packages/presets/test/platform-data.test.ts:49`), BM-103's beside the no-words default (`:53`); both rows' Where cells name those files; the read rule's CO-19 marker is I1-read-rule's.
- Bites: one rule taken out of each function, 32 on the server side and 17 on the phone side, each run against its own reader: all 49 fail on an assertion, none on a load or compile error; the 12 readers are green without them.

## Probes (`probes-b/`)

- `f1-sensitive-order-reader.test.ts`, `.out.txt`: RB-1.
- `rb2-rb3-time.test.ts`, `rb2-rb3-time.ts.out.txt`, `rb2_rb3_time_test.dart`, `rb2-rb3-time.dart.out.txt`: RB-2, RB-3.
- `design-gaps.mjs`, `design-gaps.out.txt`: RB-4, RB-5, RB-6 (`node design-gaps.mjs <worktree>`).
- `design-readings.mjs`, `design-readings.out.txt`: RB-7, RB-8 (`node design-readings.mjs <worktree>`).
- `q-empty.mts`, `q-empty.out.txt`: question 2.
- `diff/`: the differential (`gen.mjs`, `inputs.json`, `ts-runner.test.ts`, `dart_runner_test.dart`, `ts-out.json`, `dart-out.json`, `compare.mjs`, `compare.out.txt`); odd allergy text (`odd-inputs.json`, `odd-names.json`, `odd-ts.json`, `odd-dart.json`, `odd-allergy.out.txt`); odd allergy words in bodies (`terms-inputs.json`, `terms-ts.json`, `terms-dart.json`, `terms.out.txt`, `terms-body.test.ts`, `terms_body_test.dart`).
- `bites/`: `run.mjs`, `baseline.json`, `bites-ts.json`, `bites-dart.json`.
- `pin-by-hand.py`, `pin-by-hand.out.txt`, `preset-bodies.base.json`, `pin_dart_encode_test.dart`, `pin-dart-encoded.txt`, `pin-py-encoded.txt`: the pin.
- `contract-generate.log`, `decisions-check.log`, `pnpm-install.log`, `pub-get.log`.
