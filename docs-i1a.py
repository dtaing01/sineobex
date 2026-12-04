#!/usr/bin/env python3
"""I1a's documents, on top of wave 2's: the design's Status and its I1 row, an As built paragraph
after 4.5, and the lines the build, its two reviews and its fix round made stale (2.2, 4.2 to 4.5,
5.1, 5.3 to 5.5, 6.1, 6.2, 9, risk 7, 13.2, 13.3, and the cards I1b, I2, I3 and I6 build from); the plan's
phase 6 row; the decisions document's BM-91, BM-103 and CO-19 Default cells. Also the comment over
0028's balance trigger, which leaves out a row an item no longer carried makes (review A's
question 6): it goes in a commit of its own. Every replacement must match exactly once.

  W2_DATE=<"Dec 3"> DATE=<"Dec 3"> BITES=<count> VERIFY=<sentence> python3 -I docs-i1a.py <worktree>

W2_DATE is the date wave 2's documents give its landing; VERIFY is the fix round's verification
sentence; BITES the count of I1a's bites (its rules and its fixes) that failed on an assertion when
re-run on the landed head."""
import os, sys

root = sys.argv[1]
W2_DATE = os.environ['W2_DATE']
DATE = os.environ['DATE']
BITES = os.environ['BITES']
VERIFY = os.environ['VERIFY']

# Text that waits on the fix round's report and its verification is drafted between the two
# brackets; nothing is written while one is left.
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')


def apply(path, pairs):
    p = os.path.join(root, path)
    text = open(p, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:80]!r}')
        text = text.replace(old, new)
    open(p, 'w', encoding='utf-8').write(text)


# Review A's question 6, in the migration I1a made (not merged before this landing).
apply('db/migrations/0028_stock_movements.sql', [
    ("-- because it was given from it is \"an item that isn't recorded in the bag\" (PRD main 126): a row a\n"
     "-- dispense, a void or an absorbed movement makes starts not carried, and one any other movement\n"
     "-- makes starts carried. An item no longer carried is not listed; a restock, a receipt or a count\n"
     "-- lists it again.\n",
     "-- because it was given from it is \"an item that isn't recorded in the bag\" (PRD main 126): a row a\n"
     "-- dispense, a void, an absorbed movement or an item no longer carried makes starts not carried, and\n"
     "-- one any other movement makes starts carried. An item no longer carried is not listed; a restock, a\n"
     "-- receipt or a count lists it again.\n"),
])

DESIGN = 'docs/design/phase-6-orders-inventory-alerts.md'

i1a_built = (
    f"**As built (I1a, {DATE}).** Migrations 0027 to 0031 hold the five tables as 4.1 to 4.5 give "
    "them, and tie each row to what it records, so a writer of I1b or I2 that gets a row wrong is "
    "refused, class 23, by a rule that names it. A `dispense` or `void` is of its order's item (a key "
    "to `encounter_orders (team_id, id, item_id)`), at its order's bag or, for an order with no bag, "
    "at the team's stock, by its order's quantity (taken away for a dispense, given back for a void), "
    "and a void only of an order that is voided; a `count_absorbed` row cancels a dispense or a void "
    "of its own location and item (a key to `stock_movements (team_id, id, location_id, item_id)`), by "
    "its opposite quantity; each reason moves its own way, only a restock's two rows share a "
    "`pair_id`, and only a correction and Not carried hold a note. A stock alert is opened and closed "
    "by movements of its own location and item, and is on its opener's outing. What a key can't hold, "
    "a guard trigger before the insert does (`stock_movements_tied`, `stock_alerts_opener_outing`), "
    "reading what earlier statements wrote. So the writers write the order, and a void's `voided_at`, "
    "before the movement each makes, and each movement in a statement of its own, after any row it "
    "names (5.2). A row whose order or absorbed movement comes later in its own statement, or beside it "
    "in a `WITH`, passes the guard with a wrong quantity: no writer of this design writes one, and an "
    "after-insert constraint trigger, which would close the gap, would also change which rule answers a "
    "row with two faults. A "
    "balance is written only by its movements' trigger: a guard refuses a write made outside a "
    "trigger, and the test that every balance is its movements' sum catches the rest. An order's "
    "`bundle_id` and `bundle_version` are both or neither, its note outlives a map the server doesn't "
    "know, and its override IDs and review flags are lists, one dimension with no null and no repeat "
    "(`is_distinct_list`). The push outbox's `dedupe_key` is the row's own `<user id>:<message "
    "key>:<UTC hour>` and nothing else, and its `last_error` one of seven codes, each standing for an "
    "answer of the provider's that the migration names (FCM's, PL-32); a code joins the list only by a "
    "migration. `patient_alerts` is listed in `CHART_TABLES` by I1a, which made the table, so the "
    "API's suite holds with it (4.4). The three preset fields are optional and read as their defaults "
    "wherever a body is read, never filled in: the installer stores the platform's bodies as written "
    "and bodies are compared as stored, so a default filled in would turn a save that changes nothing "
    "into a change of two fields, in `no_change`, the audit and the portal's update review. "
    "`RISING_FIELDS`, beside `FIXED_FIELDS`, holds `item.sensitivity`, and a level a reader doesn't "
    "know reads below `none`, so a body holding one is a lowering. The portal's update review names "
    "the three fields in 8's words and reads a field left out as its default, so a default written out "
    "is no change. Both sides' functions answer every case of the five vector files "
    "(5.3): instants are read to the millisecond on both sides, a service date that is no day is "
    "refused, an empty result is none given, and the allergy check reads every text as written too "
    "(5.4). Two independent reviewers read it: one the five migrations and their database tests "
    "against 4.1 to 4.5, probing them as the app's role and walking 1,658 random movements through the "
    "balance trigger against a model of its own; the other the vectors, both sides' functions and the "
    "preset fields against the design. They found 14 points, one a blocker (5.1's sensitive order, read "
    "without the problem list's keys) and one major (the push outbox's key and error took words). The "
    "fix round closed nine in the code, each with a test that fails without it, one in the vectors and "
    "one in a comment, and this design now says the other three (the CHW's offer, the push sentence for "
    "several notes, the readings of 5.3 and 5.5). It settled six of the reviewers' questions in the code "
    "or the vectors too, and found and fixed a fault of its own: the portal's review marked a change "
    "between a field left out and the same said in so many words. Two of I1a's own bites no longer bite "
    "after the ties, as their notes say: the alert's outing key, which the opener's outing now answers "
    "first, and the balance trigger's arm for an absorbing row that makes a balance, which only a row "
    "written before the movement it names, in one statement, reaches. "
    f"{BITES} bites, re-run by script on the landed head, take out each rule and each fix one at a "
    f"time, and each makes a test fail on an assertion. {VERIFY}"
)

apply(DESIGN, [
    (f"Its first wave, I0-sweep and I0-split, landed on Dec 2, and its second, I0-held and IF-ring, on "
     f"{W2_DATE}, each after an independent review (Status).",
     f"Its first wave, I0-sweep and I0-split, landed on Dec 2, its second, I0-held and IF-ring, on "
     f"{W2_DATE}, and I1a, the first unit of its third, on {DATE}, each after an independent review "
     "(Status)."),
    (f"## Status ({W2_DATE}): waves 1 and 2 landed (I0-sweep, I0-split; I0-held, IF-ring); the other units "
     "not started",
     f"## Status ({DATE}): waves 1 and 2 landed (I0-sweep, I0-split; I0-held, IF-ring), and wave 3's "
     "I1a; the other units not started"),
    ("| I1 Schema, rules and sync | Not started | I0-sweep and I0-held. I1a, then I1b, each landed alone "
     "with CI green |",
     f"| I1 Schema, rules and sync | In part. **I1a** landed alone in wave 3 ({DATE}) with local CI "
     "green, after an independent review through two lenses (the five migrations and their database "
     "tests against 4.1 to 4.5; the vectors, both sides' functions and the preset fields against the "
     "design) and a fix round: 14 points, a blocker and a major one among them, all closed, the nine in "
     "the code each with a test that fails without it. "
     "Migrations 0027 to 0031, each row tied to what it records; the three preset fields and the "
     "platform's six sensitivity marks; the pure functions on both sides with their five vector files "
     "(4, \"As built (I1a)\"). Left: **I1b** (wave 4) | I0-sweep and I0-held. I1a, then I1b, each landed "
     "alone with CI green |"),
    # 2.2
    ("A later phase's field joins a body optional, with a default (PL-21).",
     "A later phase's field joins a body optional, with a default (PL-21), read wherever the body is "
     "read and never filled in (4.3)."),
    ("5.1 offers OTC items disabled to a student or a CHW;",
     "5.1 offers OTC items disabled to a student, and none to a CHW, who charts no Medical note;"),
    # 4.2
    ("even where it changes nothing. No check that a sum stays above 0 |",
     "even where it changes nothing. A `dispense` or `restock_out` is never above 0, and a `void`, "
     "`restock_in` or `received` never below (a check). No check that a sum stays above 0 |"),
    ("| `order_id` | uuid null | Set for `dispense` and `void`; unique (`team_id`, `order_id`, `reason`), "
     "so a replay writes nothing twice |",
     "| `order_id` | uuid null | Set for `dispense` and `void`; unique (`team_id`, `order_id`, `reason`), "
     "so a replay writes nothing twice. A key with `item_id` to the order's (`team_id`, `id`, "
     "`item_id`); a guard holds the row at its order's bag, or at team stock for an order with none, "
     "and to its quantity: −q for a dispense, +q for a void, which only a voided order has |"),
    ("| `absorbs_movement_id` | uuid null | Set exactly for `count_absorbed`: the `dispense` or `void` it "
     "cancels (5.2) |",
     "| `absorbs_movement_id` | uuid null | Set exactly for `count_absorbed`: the `dispense` or `void` it "
     "cancels (5.2), of the same location and item (a key to (`team_id`, `id`, `location_id`, "
     "`item_id`)), by its opposite quantity (the guard) |"),
    ("| `pair_id` | uuid null | The two rows of one restock share it |",
     "| `pair_id` | uuid null | The two rows of one restock share it; no other row holds one |"),
    ("| `note` | text null | 3 to 300, required for `recount` and `not_carried`: why.",
     "| `note` | text null | 3 to 300, set exactly for `recount` and `not_carried`: why."),
    ("A balance row that a `dispense`, `void` or `count_absorbed` makes starts with `carried` false, and "
     "one any other movement makes with it true:",
     "A balance row that a `dispense`, `void`, `count_absorbed` or `not_carried` makes starts with "
     "`carried` false, and one any other movement makes with it true:"),
    ("a DB test checks that every balance equals its sum after random movements, so a direct write is "
     "caught.",
     "a guard refuses a write to a balance made outside a trigger, and a DB test checks that every "
     "balance equals its sum after random movements, so a direct write is caught."),
    ("A guard trigger lets only `closed_*` change, once; `revoke delete`.",
     "Its opening and closing movements are of its own location and item (keys to (`team_id`, `id`, "
     "`location_id`, `item_id`)), and its `outing_id` is its opener's (a guard before the insert). A "
     "guard trigger lets only `closed_*` change, once; `revoke delete`."),
    # 4.3
    ("one that is no bundle or field map of the team is stored null (6.1) |",
     "one that is no bundle or field map of the team is stored null (6.1). `bundle_id` and "
     "`bundle_version` are both or neither, so an unknown bundle goes with its version |"),
    ("| `note_id` | uuid null | The note a mapping fired on, set exactly when `map_id` is; a parent of the "
     "order (6.1).",
     "| `note_id` | uuid null | The note a mapping fired on: set whenever `map_id` is, and kept when an "
     "unknown `mapId` is stored null (6.1), so the line is still read as its note is; a parent of the "
     "order (6.1)."),
    ("| `override_allergy_ids`, `override_reason` | uuid[] null, text null (3 to 300) | Both or neither |",
     "| `override_allergy_ids`, `override_reason` | uuid[] null, text null (3 to 300) | Both or neither; "
     "the IDs a list of 1 to 30, one dimension, no null, no repeat |"),
    ("| `review_flags` | text[] not null default `{}` | Subset of `allergy_unchecked`, "
     "`needs_medical_credential`, `needs_ordering_credential`;",
     "| `review_flags` | text[] not null default `{}` | A list, with no repeat, of `allergy_unchecked`, "
     "`needs_medical_credential`, `needs_ordering_credential`;"),
    ("Three optional fields join phase 5's bodies, each with a default in both parsers (PL-21's rule):",
     "Three optional fields join phase 5's bodies, each read as its default wherever a body is read, in "
     "both parsers, and never filled in, so a body stored without them is compared as stored (PL-21's "
     "rule; 4, \"As built (I1a)\"):"),
    ("`FIXED_FIELDS` gains a list of fields that may only rise;",
     "`RISING_FIELDS`, beside `FIXED_FIELDS`, lists the fields that may only rise;"),
    # 4.4
    ("Listed in `CHART_TABLES` as `group`, so a merged chart shows both sides' alerts (D27).",
     "Listed in `CHART_TABLES` as `group`, so a merged chart shows both sides' alerts (D27), by I1a, "
     "which made the table. `recorded_at` is the phone's and is not checked against the receipt, so a "
     "phone whose clock ran ahead orders its alert first within its kind until the clock passes it "
     "(5.5)."),
    # 4.5
    ("`dedupe_key` text, unique (`team_id`, `dedupe_key`), `sent_at` null, `dropped_at` null, `attempts` "
     "integer, `last_error` text null (a code, never the provider's text) |",
     "`dedupe_key` text (the row's own `<user id>:<message key>:<YYYY-MM-DDTHH>`, the hour in UTC: a "
     "check), unique (`team_id`, `dedupe_key`), `sent_at` null, `dropped_at` null, `attempts` integer, "
     "`last_error` text null (one of seven codes the migration lists, each for an answer of the "
     "provider's, never the provider's text; a code joins only by a migration) |"),
    ("`push_outbox` has no column that could hold a name, an item or free text. A schema test pins its "
     "column list.\n",
     "`push_outbox` has no column that could hold a name, an item or free text. A schema test pins its "
     "column list.\n\n" + i1a_built + "\n"),
    # 5.1
    ("On the platform's categories OTC and Rx are both medications, so a student or a CHW is offered OTC "
     "items disabled (BM-63). A CHW adding a Social needs note to a teammate's Medical visit is offered "
     "Non-Medical items only.",
     "On the platform's categories OTC and Rx are both medications, so a student is offered OTC items "
     "disabled (BM-63), and a CHW, whose credential charts no Medical note, is offered neither. A CHW "
     "adding a Social needs note to a teammate's Medical visit is offered Non-Medical items only."),
    ("- a `sensitive` item also `patients.view_sensitive`, as a sensitive note type (all of which are "
     "Medical) is read, which is the sensitive projection a sensitive flag needs (PL-23);",
     "- a `sensitive` item, Medical or not, also the sensitive projection (`patients.view_sensitive` "
     "with the problem list's keys), as a sensitive note type (all of which are Medical) is read and as "
     "a sensitive flag needs (PL-23);"),
    ("- a `treatment` item also `patients.view_sensitive` and a credential that charts Medical, as a "
     "treatment record section is (CO-1).",
     "- a `treatment` item, Medical or not, also the sensitive projection and a credential that charts "
     "Medical, as a treatment record section is (CO-1)."),
    # 5.3
    ("and is tested against one hand-written vector file both sides read "
     "(`docs/plan/patterns/shared-vectors.md`).",
     "and is tested against one hand-written vector file both sides read "
     "(`docs/plan/patterns/shared-vectors.md`). Instants are read to the millisecond on both sides, "
     "since the server's `Date` holds no less: the phone floors its microseconds first."),
    ("or `at` ≥ the service date's UTC midnight + 36 h.",
     "or `at` ≥ the service date's UTC midnight + 36 h; a service date that is no day (30 February, "
     "month 13) is refused before anything else is read, never read as another."),
    ("text that is not a number for a number result) or `result_missing` (an item with a `result` and "
     "none given) |",
     "text that is not a number, digits with an optional decimal part and an optional leading minus, for "
     "a number result) or `result_missing` (an item with a `result` and none given, an empty text being "
     "none) |"),
    ("`chartBanners({alerts, labOrders, today})`",
     "`chartBanners({alerts, labOrders, now})`"),
    # 5.4
    ("- **Match.** Normalize the item name, each of the item's `allergenTerms` and each active allergy's "
     "substance with the pinned name normalization (D43; `packages/contract/test-vectors/normalize.json`) "
     "and split into words. An allergy matches when a term (or the item name) and the substance are "
     "equal, or one is a run of whole words inside the other. A side shorter than 3 characters matches "
     "only when equal. Allergies marked entered in error never match. All categories are checked "
     "(BM-91).",
     "- **Match.** Read the item name, each of the item's `allergenTerms` and each active allergy's "
     "substance three ways, each split into words: normalized, with the pinned name normalization (D43; "
     "`packages/contract/test-vectors/normalize.json`), which reads Latin letters and digits only; as "
     "written (`asWritten`: a letter or digit of any script kept and lower-cased on its own, a final "
     "sigma read as a sigma and the code points the two platforms lower-case differently pinned in a "
     "table, a mark dropped, anything else a space), so the same words in any script stop an order; and "
     "as written and joined (`asWrittenJoined`: the same, but a format character, one of Unicode's 170 "
     "in a list both sides hold, dropped too), so a word broken by a soft hyphen or a zero width space "
     "pasted with it still stops. In each reading an allergy matches when a term (or the item name) and "
     "the substance are equal, or one is a run of whole words inside the other, and it matches when any "
     "reading does: a missed match is a missed stop, and a false one only asks for a reason. A side "
     "shorter than 3 characters (code points) matches only when equal. Allergies marked entered in "
     "error never match. All categories are checked. The vectors hold a digest of both readings as "
     "written of every code point, which each side's test computes, so the two read every code point "
     "alike. The check reads words, never meaning (risk 7; BM-91)."),
    # 5.5
    ("; `other` alerts (BM-95). ",
     "; `other` alerts (BM-95). Within a kind the alert recorded last comes first, and of two recorded "
     "in the same millisecond the lower ID. A result is new until 168 hours after it was recorded, and "
     "one recorded after now (a clock ahead) is new too; a voided one makes no banner. "),
    ("`patientAlertShown`, one copy in `read-rules.ts`, which the chart answer, the sync read, the records "
     "read, the review queue, a value sent back and the banners all ask.",
     "`patientAlertShown`, one copy, in `services/api/src/alerts/banners.ts`, which `read-rules.ts` asks "
     "for the chart answer, the sync read, the records read, the review queue, a value sent back and the "
     "banners."),
    # 6.1. The wire's `noteId (with mapId exactly)` stays: the phone sends a note exactly with its map,
    # and the database takes a note without one only so that the server can drop an unknown map.
    ("| The item, bundle or mapping is archived or at an older version; the bag is archived; the "
     "encounter is finished; `outingId`, `bundleId` or `mapId` is unknown | `accepted` (phase 5 6.4); an "
     "unknown id stored as null |",
     "| The item, bundle or mapping is archived or at an older version; the bag is archived; the "
     "encounter is finished; `outingId`, `bundleId` or `mapId` is unknown | `accepted` (phase 5 6.4); an "
     "unknown id stored as null, an unknown `bundleId` with its `bundleVersion`, and an unknown `mapId` "
     "keeping its `noteId` |"),
    ("A `bundleId` that is no bundle of the team and a `mapId` that is no field supply map of the team "
     "are stored as null and the line kept, as an unknown `outingId` is: they are provenance.",
     "A `bundleId` that is no bundle of the team, with its `bundleVersion`, and a `mapId` that is no "
     "field supply map of the team, its `noteId` kept, are stored as null and the line kept, as an "
     "unknown `outingId` is: they are provenance. An empty `labResult` is none given (`orderProblem`) "
     "and is stored null."),
    # 6.2
    ("**The read rule** is `patientAlertShown` (5.5), in `read-rules.ts`:",
     "**The read rule** is `patientAlertShown` (5.5), asked in `read-rules.ts`:"),
    # 9
    ("\"Notes\" / \"A note is waiting to be finished.\" (reserved by phase 4, lifecycle 3.9)",
     "\"Notes\" / \"A note is waiting to be finished.\" or \"{n} notes are waiting to be finished.\" "
     "(reserved by phase 4, lifecycle 3.9)"),
    # 12
    ("7. **Text matching misses.** \"PCN\" matches only if an admin lists it as a word, and the platform "
     "ships none (BM-103). A miss shows no stop.",
     "7. **Text matching misses.** The check reads words, never meaning. \"PCN\" matches only if an admin "
     "lists it as a word, and the platform ships none (BM-103); a plural or an abbreviation is another "
     "word; \"latex-free\" holds the word latex, so it stops for a latex allergy; a word its script writes "
     "with an accent only sometimes (Greek's tonos, Russian's ё for е) is two words; a letter typed as a "
     "letter and a mark is another letter; words that differ only in their vowel signs (Devanagari and "
     "the other scripts that write vowels as marks) are one word; a number or symbol the normalization "
     "reads as letters (Ⅷ, ½, ℞) is a space as written, so \"Factor Ⅷ\" stops for a \"Factor Ⅸ\" "
     "allergy; in a script written without spaces (Chinese, Japanese, Thai) a word inside a longer run "
     "matches only when it is given on its own, as an allergy word; and, as with any misspelling, a word "
     "typed with a letter of another script that looks the same is another word (BM-91). A miss shows "
     "no stop. The readings as written lean on each runtime's Unicode tables past the pinned table: the "
     "digest of both readings of every code point holds CI's Node (which follows version 22's "
     "releases) and the phone's Flutter to the same answers, and fails on the side a new Unicode "
     "version moves. The preview's server runs on Deno, so CI checks the digest under its pinned Deno too "
     "(`services/api/scripts/allergy-readings.ts`, beside the edge bundle's smoke test)."),
    # 13.2
    ("- `services/api/src/patients/charts.ts`: I1-alert-entity (`CHART_TABLES`), then I2-chart-alerts.",
     "- `services/api/src/patients/charts.ts`: I1a (`CHART_TABLES`, landed), then I2-chart-alerts."),
    # 13.3
    ("| The five tables: constraints, the team policy, append-only movements, alerts closed only,",
     "| The five tables: constraints, the team policy, append-only movements, each movement tied to its "
     "order and its line and an alert to its opener (0028's and 0029's guards), alerts closed only,"),
    ("| `allergenTerms`, `sensitivity` (raised, never lowered) and `recountDays`, optional with a default "
     "in both parsers | 4.3 | I1-preset-fields |",
     "| `allergenTerms`, `sensitivity` (raised, never lowered) and `recountDays`, optional, read as their "
     "defaults in both parsers and never filled in | 4.3 | I1-preset-fields |"),
    # 13.4: I1a's own cards, as built
    ("`allergenTerms`, `sensitivity` and `recountDays` cases in `vectors/preset-bodies.json`, with a "
     "lowering of `sensitivity` refused | I0-sweep |",
     "`allergenTerms`, `sensitivity` and `recountDays` cases in `vectors/preset-bodies.json`, and a "
     "lowering of `sensitivity` refused in `vectors/preset-rules.json` | I0-sweep |"),
    ("`presets/src/schemas.ts` (the three fields, optional with their defaults)",
     "`presets/src/schemas.ts` (the three fields, optional, read as their defaults, never filled in)"),
    # 13.4: what I1a leaves the cards that write its rows
    ("`api-test/inventory-movements.test.ts` (an item the bag does not list, not carried;",
     "`api-test/inventory-movements.test.ts` (each row as 0028's and 0029's keys and guards hold it, the "
     "order first and each movement its own statement, after any row it names, an alert on its opener's "
     "outing; an item the bag does not list, not carried;"),
    ("an override logged with no match left; the audit insert forced to fail writes nothing) |",
     "an override logged with no match left; the audit insert forced to fail writes nothing). It keeps "
     "`noteId` when `mapId` is unknown and nulls `bundleVersion` with an unknown `bundleId`; its wire "
     "schema refuses a repeated allergy ID, takes `bundleId` and `bundleVersion` both or neither, and "
     "compares allergy IDs lower-cased or refuses upper case; it stores an empty `labResult` as null; "
     "it writes the order, and a void's `voided_at`, before the movement each makes, since the guard "
     "reads the order as stored; "
     "it clamps `ordered_at` and `voided_at` to the receipt, as `patient-flag-change.ts` does, so a "
     "void's movement meets its receipt check; it inserts plainly, never `on conflict (id)`, so a create "
     "whose ID another team holds is refused, class 23 (4, \"As built (I1a)\") |"),
    ("`api/sync/entities/index.ts`, `api/patients/charts.ts` (`CHART_TABLES`), "
     "`api-test/sync-patient-alerts.test.ts` (an end held behind its create) |",
     "`api/sync/entities/index.ts`, `api-test/sync-patient-alerts.test.ts` (an end held behind its "
     "create; `patient_alerts` is in `CHART_TABLES` from I1a) |"),
    ("`orderShown` through `orderVisibleTo`, a bundled line read by its bundle's strictest item,",
     "`orderShown` through `orderVisibleTo`, its `fromNote` keyed on `note_id` and its `viewSensitive` "
     "the key alone (the function asks the problem list's keys beside it), a bundled line read by its "
     "bundle's strictest item,"),
    ("| I2-tests | X | `api-test/inventory-{locations,stock,restock,counts,outings,field-bundle,alerts}.test.ts`, "
     "`orders-{visit-read,review}.test.ts`, `chart-alerts.test.ts`, `me-counts-stock.test.ts` (each with "
     "another team on the bypass scope;",
     "| I2-tests | X | `api-test/inventory-{locations,stock,restock,counts,outings,field-bundle,alerts}.test.ts`, "
     "`orders-{visit-read,review}.test.ts`, `chart-alerts.test.ts`, `me-counts-stock.test.ts` (each with "
     "another team on the bypass scope; each movement as 0028's and 0029's keys and guards hold it, each "
     "its own statement, and no insert `on conflict (id)`; a location changed by no route but the "
     "owner's, or given a guard;"),
    ("| I2-restock | T | `api/routes/inventory.ts`, `api/inventory/restock.ts` (restock, from outside: "
     "`PLAN-OPEN (TM-38)`; receive) |",
     "| I2-restock | T | `api/routes/inventory.ts`, `api/inventory/restock.ts` (restock, from outside: "
     "`PLAN-OPEN (TM-38)`; receive; a restock's two rows share a `pair_id` and a lone `restock_in` holds "
     "none, a `restock_out` below 0 and a `restock_in` or `received` above, one row a statement: 4, \"As "
     "built (I1a)\") |"),
    ("set-up and correction by the body's `kind`, `already_set_up` and `not_set_up`, a row per line, 0 "
     "included; not carried;",
     "set-up and correction by the body's `kind`, `already_set_up` and `not_set_up`, a row per line, 0 "
     "included, a note on each `recount` and `not_carried` row and on no other; not carried;"),
    ("| I3-outbox | X | `api/push/outbox.ts` (`queuePush`),",
     "| I3-outbox | X | `api/push/outbox.ts` (`queuePush`, its `dedupe_key` the row's own "
     "`<userId>:<messageKey>:<YYYY-MM-DDTHH>` in UTC, which 0031's check holds, and never `on conflict "
     "(id)`),"),
    ("| I3-drain | X | `api/push/drain.ts` (the second look,",
     "| I3-drain | X | `api/push/drain.ts` (`last_error` only one of 0031's listed codes, a new one a new "
     "migration; the second look,"),
    # I6: the review's part of the card is I1a's (F11), and the form takes its words from it
    (", `apps/portal/src/components/presets/review.ts` (\"Allergy words\" and \"Sensitivity\", in the form "
     "and in an update's review; sensitivity offered only upward)",
     " (\"Allergy words\" and \"Sensitivity\" in the form, sensitivity offered only upward, in the words of "
     "`SENSITIVITIES` from `apps/portal/src/components/presets/review.ts`, whose update review names the "
     "three fields from I1a and reads a default written out as no change)"),
])

PLAN = 'IMPLEMENTATION_PLAN.md'
apply(PLAN, [
    ("If the preview stays on Supabase for long, consider running the Node container there too.",
     "If the preview stays on Supabase for long, consider running the Node container there too. Each "
     "runtime's Unicode tables are one more difference: the allergy check's reading as written leans on "
     "them, so CI reads every code point under Deno as well as Node, against the digest the phone's "
     "test checks too (phase 6 design, risk 7)."),
    ("that loses a control's focus when a line goes in above it: IF-keep sweeps it in wave 3, beside "
     "I1a. Design in",
     "that loses a control's focus when a line goes in above it: IF-keep sweeps it in wave 3, beside "
     f"I1a. I1a landed alone on {DATE}: migrations 0027 to 0031, each row tied to what it records, the "
     "three preset fields with the platform's sensitivity marks, and both sides' rules with their "
     "vectors; its two reviews found 14 points, a blocker and a major one among them, all closed in one "
     "fix round. Design in"),
])

DECISIONS = 'docs/decisions-for-review.md'
apply(DECISIONS, [
    ("| BM-91 | What does the allergy hard stop match on, and which orders does it check? | Chosen, not yet "
     "built (phase 6): every order, whatever its category (PRD main 450): the item's name and its "
     "allergy words against every active allergy, all categories, by whole words; no drug-class "
     "dictionary |",
     "| BM-91 | What does the allergy hard stop match on, and which orders does it check? | Chosen "
     "(phase 6): every order, whatever its category (PRD main 450): the item's name and its "
     "allergy words against every active allergy, all categories, by whole words, read three ways, "
     "normalized, as written and as written with format characters (a soft hyphen, a zero width "
     "space) dropped, so the same words in any script match; no drug-class dictionary. A clinician "
     "should know what it can't see: a plural or an abbreviation is another word (\"PCN\" matches only "
     "an allergy word PCN); \"latex-free\" holds the word latex, so it stops for a latex allergy; a word "
     "its script writes with an accent only sometimes (Greek's tonos, Russian's ё for е) is two words; "
     "a letter typed as a letter and a mark is another letter; words that differ only in their vowel "
     "signs (Devanagari and the other scripts that write vowels as marks) are one word; a number or "
     "symbol the normalization reads as letters (Ⅷ, ½, ℞) is a space as written, so \"Factor Ⅷ\" "
     "stops for a \"Factor Ⅸ\" allergy; in a script written without spaces (Chinese, Japanese, Thai) a "
     "word inside a longer run matches only when it is given on its own, as an allergy word; and, as "
     "with any misspelling, a word typed with a letter of another script that looks the same is another "
     "word |"),
    ("| BM-103 | Which allergy words each platform item carries | Chosen, not yet built (phase 6): none:",
     "| BM-103 | Which allergy words each platform item carries | Chosen (phase 6): none:"),
    ("Mercy) | Chosen, not yet built (phase 6): by the item's sensitivity.",
     "Mercy) | Chosen (phase 6): by the item's sensitivity."),
])
print('ok')
