## Your unit: I1a-fix, the fix round of I1a's two reviews

I1a (the schema, the vectors, the preset fields and the pure functions; design 13.4, "First part, I1a") was built in this worktree, 14 commits from 58147c9 to 0b60235, and reviewed through two lenses. You are a new agent: the one that built it is gone, and its report is {{S}}/p6/reports/i1a.md. You fix what the coordinator chose from the reviews, as new commits on top of 0b60235, on the same branch. **The five migrations are not merged: change 0027 to 0031 in place.** Add no migration file. Beside you runs one other agent, the focus ring's verifier, in worktrees of its own, on `apps/mobile/lib/design/**` and phone tests only; it runs single test files under `nice`.

Read first:
- the reviews, `{{S}}/p6/review-i1a/review-a.md` (the schema) and `review-b.md` (the vectors, the functions, the preset fields), and the probes they cite (`probes-a/`, `probes-b/`): each finding's probe is your first failing test, though yours go in the repository's test files;
- I1a's report and its brief (`{{S}}/p6/unit-i1a.md`);
- the design: 4.2 to 4.5, 5.1 to 5.6, 6.1, 7, 8's item form row (line 629), 9, and 13.4's I1 table.

Each card says what to change and what holds it. Every rule you add gets a test that fails without it, on an assertion, and a bite in your bites file. A database refusal is class 23 with a constraint of its own name, as 0024's guards answer, so the sync's `server_constraint` path names it.

### The cards

**F1. A sensitive item asks the problem list's keys too (review B's RB-1, a blocker).** `orderVisibleTo` (`services/api/src/orders/rules.ts`, `apps/mobile/lib/orders/rules.dart`) asks `readsMedical` only of a Medical item, so the platform's three Non-Medical sensitive kits (Injection kit, Safe smoking kit, Safer crack use kit) are read by a custom role holding `patients.view` and `patients.view_sensitive` without the problem list's keys. Design 5.1 reads a sensitive item as a sensitive note type, which is Medical, which is the sensitive projection (PL-23). On both sides, any sensitivity above `none` asks `viewSensitive` **and** `readsMedical`, whatever the Medical mark; `treatment` asks `chartsMedical` besides. The function is then right whether a caller passes the key or the projection. In `order-rules.json`:
- the case "a sensitive item to a reader with the sensitive projection" gets `readsMedical: true`;
- new cases: "a sensitive Non-Medical item to a reader with patients.view_sensitive who may not read the problem list" → hidden, and the same for `treatment` → hidden;
- the author still reads both;
- the note says `viewSensitive` is `patients.view_sensitive`, asked with `readsMedical` for any sensitivity above none.

Both doc comments say so.

**F2. The allergy check reads text as written too (review B's RB-8; BM-91).** Today a side that normalizes to nothing matches nothing, so an allergy and an item name both written "ペニシリン" stop no order: the hard stop fails open for every script the name normalization (D43) does not read. A missed match is a missed stop, and a false match only asks for an override with a reason, so the check errs towards matching. Keep the normalized reading unchanged. Add a second reading of each side (the item's name, each allergy word, each active allergy's substance), "as written":
- a code point that is a letter (Unicode category L) or a decimal digit (Nd) is kept, lower-cased on its own. Use the platform's lower case of that one code point when it gives exactly one code point, else keep the code point. Read final sigma ς (U+03C2) as σ (U+03C3);
- a mark (category M) is dropped, as the normalization drops a combining accent;
- every other code point is a space. Runs of spaces become one, the ends are trimmed, and nothing left is null.

As-written sides match by the same rule as normalized ones:
- they are equal, or one is a run of whole words inside the other;
- a side shorter than 3 **code points** matches only when equal. Count code points, not UTF-16 units, on both sides (`[...s]` and `runes`).

An allergy matches when either reading matches for some side. Use `\p{L}`, `\p{Nd}` and `\p{M}` with the Unicode flag on both sides.

So the same words in any script stop an order, case aside, and the normalized reading still folds Latin accents. What it still can't see goes in a `PLAN-OPEN (BM-91):` marker beside the rule on both sides, after its first words "the check reads words, never meaning":
- a plural and an abbreviation are other words;
- "latex-free" stops a latex allergy;
- a word written with and without an accent its script writes only sometimes (Greek's tonos, Russian's ё for е) is two words;
- a letter typed as a letter and a mark is another letter;
- in a script written without spaces (Chinese, Japanese, Thai) a word inside a longer run matches only when it is given on its own, as an allergy word.

BM-91's Where cell in `docs/decisions-for-review.md` names the two files and keeps the design's references. Leave its other cells to the coordinator. `node tools/decisions-check.mjs` must pass.

The vectors (`allergy-check.json`) each say in their name what they hold:
- katakana equal;
- a Cyrillic substance inside a longer item name, case aside ("Амоксициллин 500 мг" and "амоксициллин");
- a Cyrillic allergy word on a Latin-named item;
- Greek in capitals against small letters ending in final sigma, with no accent;
- the same Greek word with and without its tonos: no match (the limit, pinned);
- Arabic with and without a haraka: a match (marks dropped);
- a Thai or Chinese word inside a longer run: no match, and the same word as an allergy word: a match;
- a two-letter word in another script: equal matches, inside another does not;
- an astral case pair (Deseret, U+10400 and U+10428), and a two-letter astral word inside a longer astral text (no match: code points, not units);
- a substance of symbols or emoji only: nothing;
- mixed Latin and Cyrillic;
- one Latin case each way, showing the normalized reading still decides.

The note describes both readings.

The differential: compare what the as-written reading makes of every code point from 0 to 0x10FFFF that is L, Nd or M, on the TypeScript side and the Dart side.
- Make it a one-off script and its output under `{{S}}/p6/i1a-fix/`, not a test.
- Report the count and every difference.
- Where they differ, make both sides give one answer with an explicit table in both readers for those code points, and add a vector case for one.

**F3. Instants to the millisecond; a service date that is no day refused (review B's RB-2 and RB-3).**
- RB-2: the server's `Date` holds milliseconds and the phone's `DateTime` microseconds, so one input gets two answers: `outingOver`, `outingUnderway`, `chartBanners`'s seven days and its order within a kind. Compare to the millisecond on both sides. The phone floors each `DateTime` to its millisecond before it compares, as `Date.parse` drops the digits past the third. Add vector cases with digits below the millisecond for `outingOver`, `outingUnderway` and `chartBanners`, using review B's three inputs, and for `absorbs` (server only). The notes say instants are read to the millisecond.
- RB-3: refuse, on both sides, a service date whose year, month and day don't read back the same once built: `2025-02-30`, `2025-04-31`, `2025-13-01`, `2025-00-10`, `2025-01-00` and `2025-01-32`. The comment already promises this ("refused, never guessed at"). Refuse each the way that side refuses a bad date today. Add vector cases for the refusals, read by both readers.

**F4. Gaps in the vectors (review B's RB-5, its questions 2 and 5).**
- `allergy-check.json`: "an abbreviation is another word: a PCN allergy against Penicillin V 500 mg" → `[]`; "an item's allergy word PCN matches a PCN allergy" → its ID.
- `orderProblem`: an empty value (`''`) is none given. It gives `result_missing` for an item with a result and null for one without, on both sides, with cases.
- `patientAlertShown`: the two missing combinations (not the author, with the projection, not sensitive; the author, with the projection, not sensitive).

**F5. The push outbox holds no words (review A's A1, major).** In 0031:
- `dedupe_key` holds only its row's recipient, sentence and hour: `check (dedupe_key ~ ('^' || user_id::text || ':' || message_key || ':[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}$'))`. The hour is UTC, as `queuePush` (I3) will write it.
- `last_error` is one of a closed list: `unregistered`, `invalid_token`, `sender_mismatch`, `rate_limited`, `provider_unavailable`, `auth_failed`, `provider_error`. The header says what each stands for in the provider PL-32 chose (FCM's UNREGISTERED; INVALID_ARGUMENT for a token; SENDER_ID_MISMATCH; QUOTA_EXCEEDED; UNAVAILABLE, INTERNAL or no answer; THIRD_PARTY_AUTH_ERROR; anything else). It also says a code joins the list only by a migration, since the real sender waits for BF-11.

The header's sentence "Nothing here can hold a name, an item or free text" is then true. `db/test/push.test.ts`'s "keeps its dedupe key and its error to codes, never words":
- refuses review A's three values, another person's ID and another key;
- takes the right shape.

The outbox cases that write `randomUUID()` as a key write their row's shape instead (review A tried it: `probes-a/fix-f1-0031.diff`).

**F6. Smaller checks on movements and orders (review A's A4, A6, questions 3 and 4).**
- A4: a note is held exactly by `recount` and `not_carried`: `check ((note is not null) = (reason in ('recount', 'not_carried')))`, in place of the one-way check. Design 7 gives a reason only to a correction and to Not carried, and a note beside a dispense would sit by a patient's order in a log read by people who may not read that order. Add cases: a dispense, a set-up count and a restock with a note are each refused.
- Question 3: `pair_id` only on `restock_out` and `restock_in`.
- Question 4: `(bundle_id is null) = (bundle_version is null)`: an unknown bundle is stored null with its version (6.1).
- A6: `override_allergy_ids` is one dimension, with no null, no repeat, and 1 to 30 elements. `review_flags` is one dimension or empty, with no null and no repeat, and is a subset of the three. A check can't hold a subquery, so hold both through one immutable SQL function, named in the migrations' style. Remember `array_ndims('{}')` is null, and an empty `review_flags` must pass. Add review A's four cases (`'{NULL}'`, an ID twice, a 2-by-2 array, a flag twice).

**F7. A movement and an alert are tied to their line, their order and their opener (review A's A2 and A3).** The ledger can agree with itself and still be wrong about the bag; tie the rows. The declarative ties:
- `stock_movements` gains `unique (team_id, id, location_id, item_id)`;
- `absorbs_movement_id` becomes a foreign key `(team_id, absorbs_movement_id, location_id, item_id)` to it;
- `stock_alerts.opened_by_movement_id` and `closed_by_movement_id` the same;
- `encounter_orders` gains `unique (team_id, id, item_id)`, and the movement's order key becomes `(team_id, order_id, item_id)` (in 0029, where that key is added today);
- one check gives the sign by reason: `dispense` and `restock_out` below 0; `void`, `restock_in` and `received` above 0.

A guard trigger before insert on `stock_movements` (in 0029, since it reads `encounter_orders`) refuses:
- a `count_absorbed` that names anything but a `dispense` or `void`, or that is not its opposite;
- a `dispense` or `void` that is not at its order's location, or not of its order's quantity (−q for a dispense, +q for a void). When the order's location is null, its location is the team's stock location, which `ensureLocation` makes in the movement's own transaction (4.1);
- a `void` of an order that is not voided.

At insert, an alert's outing is its opener's, by `is not distinct from` (5.2).

Add a case for each refusal, built from review A's C2 to C5 (`probes-a/candidates.sql`). Also add a case each showing the writer's own sequences are taken:
- a late order absorbed after a count;
- a void after a recount;
- an order from team stock;
- a held order accepted later, which is a movement dated earlier than its receipt.

The unit's walk already writes conforming rows (`stock-movements.test.ts` 578-582). Correct any test row that doesn't, and list them.

**F8. A note outlives an unknown map (review A's question 1).** 0029's `(note_id is null) = (map_id is null)` becomes `check (map_id is null or note_id is not null)`. A map needs its note, and the note stays when an unknown `mapId` is stored null (6.1). The line is then still read as its note is: 5.1's `fromNote`, which the read rule keys on `note_id`. Dropping the note with the map would read a line a sensitive note suggested by its item alone. Cases: a line with a note and no map is taken; a map without a note is refused. The report tells I1-order-entity to keep `noteId` when `mapId` is unknown.

**F9. The balance guard's words (review A's A5).** 0028's comment says what the guard does: it refuses a write to a balance made outside a trigger. A trigger of someone else's making could still write one, and the sum check catches that, as 4.2 says. Withdraw I1a's proposal to make the design say "refused". This is a comment only.

**F10. The chart registry (I1a's own note).** `services/api/src/patients/charts.ts` gains `patient_alerts: 'group'`, with a comment: a merged chart shows both sides' alerts (design 4.4; D27). The line is taken from I1-alert-entity. `services/api/test/patients-charts.test.ts`'s two cases then pass, and so does the whole API suite.

**F11. The portal after the platform marks.** The six items at version 2 reach the portal's update review now, with a field it has no words for. In `apps/portal/src/components/presets/review.ts`, label the three new fields with design 8's words (the item form and Bag minimums rows, lines 629 and 630):
- `allergenTerms`: "Allergy words";
- `sensitivity`: "Sensitivity", its values "Not sensitive", "Sensitive: only staff who see sensitive details see who was given it" and "Treatment record: only clinicians who see sensitive details see who was given it";
- `recountDays`: from "Ask for a recount every … days", with "Off" for null.

No raw key or code then shows in a review. Then run `apps/portal/e2e/presets-pages.spec.ts` under the lock. Fix what the marks change there:
- the comment "the platform ships version 1 of every entry";
- the Pregnancy test case, which now meets a version 2 on offer.

Run the portal's unit tests for `review.ts`, adding a case. These words come from I6-preset-fields' card, which the coordinator narrows.

**F12. Bites and suites.**
- Write the new rules' bites to `{{S}}/p6/i1a-fix/bites.json` and run them.
- The 299 earlier bites (`{{S}}/p6/i1a/bites.json`): re-point every one whose `old` text this round changes or removes. Write all 299, re-pointed, to `{{S}}/p6/i1a-fix/bites-earlier.json`. Run the ones in files this round changes, with `{{S}}/p6/i1a/run-bites.mjs` or `python3 -I {{S}}/p6/run-bites.py`. The coordinator runs all of them again on the landing head.
- Run the whole suites at the end, under the lock: db, api, presets, contract, the phone, and the portal's unit tests and `presets-pages.spec.ts`.

### Rules for this round

- Each card's commit says which finding it closes. A card you find wrong, or one that can't be built as written, gets the nearest thing that keeps its intent, with your evidence in the report.
- Don't widen a card. A defect you find outside the cards goes in the report as a finding, with a probe.
- A vector's expected value comes from the design and the card, worked by hand, never from your code's output.
- `pnpm contract:generate` after a schema change that reaches the contract; commit what it writes.

### Files

Yours:
- `db/migrations/0027` to `0031` and `db/test/` (I1a's test files, and `patient-of-change-team.test.ts`'s probes);
- I1a's five vector files and `preset-bodies.json`;
- `services/api/src/{inventory,orders,alerts,push}/` and their readers in `services/api/test/`;
- `apps/mobile/lib/{inventory,orders,alerts}/` and `apps/mobile/test/{inventory,orders,alerts}/`;
- `packages/presets/**`, as I1a had them;
- `services/api/src/patients/charts.ts` (F10's one line);
- `apps/portal/src/components/presets/review.ts` and its unit test, and `apps/portal/e2e/presets-pages.spec.ts` (F11 only);
- `docs/decisions-for-review.md` (BM-91's Where cell only);
- the generated contract, if it changes.

Not yours:
- `services/api/src/sync/**`, `services/api/src/routes/**` and `apps/mobile/lib/sync/**`;
- the test server (`apps/mobile/test/sync/**`);
- every other screen and page;
- `apps/mobile/lib/design/**` and `apps/mobile/test/design/**` (the ring's);
- `db/seed/**`, `.github/**` and `tools/**`;
- the shared test helpers;
- every other document. The design's stale lines go in your report, with their section and words, for the coordinator.

### Report

Follow the common report's shape. Add a table, one row per review finding and question, saying what closed it (commit, test, bite) or why it stays. Add the lines the coordinator must put in later units' cards:
- I1-order-entity keeps `noteId` with an unknown `mapId`, nulls `bundleVersion` with an unknown `bundleId`, and has its wire schema refuse a repeated allergy ID;
- the writers of movements (I1-order-entity's `after` step, I2) write what F7's guard holds;
- I3's `queuePush` writes F5's key, and its drain only listed codes.
