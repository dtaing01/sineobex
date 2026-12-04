**G1. The test server keeps a team on visits and notes (review B's B-1).** The test server finds
another team's visit or note (`_exists` through `_inTeam`, `fake_server.dart` near 1188 and 3607: a
visit and a note keep no team), so an order naming one is accepted, stored in the sender's team with
the other team's visit, and its dispense, void and stock alert land in the sender's ledger, where the
API answers `stale_reference` (`encounter_missing`, `encounter_note_missing`: `apply.ts` reads
parents in the sender's team). Keep a team on a visit and a note at their create and at their seed,
as the test server does for orders and alerts, so `_inTeam` reads it. The change reaches phase 4's
entities too (a note naming another team's visit, and whatever else names a visit or a note): find
each answer that moves, check each moves to the API's answer, and give each its parity case, named as
the API's. Correct the header's sentence (near 146 and 165-166) to say which parents are checked by
team. Probe: `probes-b/cross_team_parent_probe_test.dart` (its two cases are your first tests).

**G2. The test server reads an order as the API sends it (B-2).** `_readSnapshot` sends `version: 1`
and both times as the moment of the read, and `_orderShown` (near 4601) keeps them, where the API
sends the row's version (one more after its void), `createdAt` its receipt and `updatedAt` its last
write; an alert's `updatedAt` is the read's moment too. Send what the API sends (read `order.ts`'s
load and the records route's bookkeeping for the version, and the alert's snapshot for how it already
sends its own), or, where the test server keeps no such time, name it in the header's list of what is
not mirrored. No phone code reads them today; a phone test that asserts on them must not pass against
an answer the API never gives. Probe: `probes-b/order_read_snapshot_probe_test.dart`; a parity case
for an order read before and after its void, on both sides.
