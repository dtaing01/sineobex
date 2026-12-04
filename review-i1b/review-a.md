# I1b review A (the server lens), at 1509c5f (base 6eeb9c4)

Worktree: /home/user/sineobex/.claude/worktrees/p6-i1b-rev-a (detached at 1509c5f; removed at the end).
Probes and outputs: <scratch>/p6/review-i1b/probes-a/

Status: done.

## Findings

### A-1 (minor) A held alert rejected while its patient's create is still held tells its sender nothing, ever
- Where: services/api/src/sync/review.ts:694 (`if (!patient && item.entity === 'patient_alert') return;`), I1b.
- Failure: a member whose role was lowered registers a patient (held, permission); back at Healthcare Staff they add a safety alert on that patient (held, awaiting_review behind the patient). The reviewer rejects the alert, then accepts the patient. The phone let go of the alert when it was held; the server writes no `patient_alert_not_applied` at the reject (patient not on the chart) and none later. The sender believes the alert is on the chart; it never is. Design 6.2: "a held alert or end that is rejected leaves its sender patient_alert_not_applied". The order path in the same function does tell its sender with no patient named.
- Probe: probes-a/rev-i1b-holds.test.ts, case 1 fails: `{"afterReject":[],"afterAccept":[]}` (output rev-i1b-holds.out). Case 2 (an order at a held visit) passes: one notice, no patient.
- Fix: write the alert's notice with `patient_id` null when its patient is not on the chart, as the order's is (the phone words a notice with no patient already for orders); or name the patient once it lands. The builder noted this as a departure; it follows phase 5's flagChangeNotApplied, so the same gap is pre-existing there.

### A-2 (minor) A second held change of the same record, rejected, tells its sender nothing
- Where: services/api/src/sync/review.ts:697-701 (the `where not exists` dedupe over every notice of the record, read or not), I1b; the same pattern is phase 5's flagChangeNotApplied (review.ts:660), pre-existing.
- Failure: Kim (not the author) voids Ana's order: held, rejected, Kim told. Kim reads the notice, sees the order still on the chart and removes it again: held, rejected. No second notice: the dedupe finds the first, already read. The phone let go of the second void when it was held; Kim is never told it was not applied (design 6.1: "its sender gets order_not_applied").
- Probe: probes-a/rev-i1b-holds.test.ts, case 3 fails: one notice where two are expected.
- Fix: dedupe only against an unread notice of the record (`and read_at is null`), which keeps one notice for an order and its void rejected together.


### A-3 (blocker) The portal no longer typechecks: its sync entity nouns miss the two new entities
- Where: apps/portal/src/lib/labels.ts:80 (`const SYNC_ENTITY: Record<Schemas['ChangeEntity'], string>`), made red by I1b's contract (ChangeEntity now lists encounter_order and patient_alert).
- Failure: `cd apps/portal && npx tsc --noEmit -p .` at 1509c5f: `src/lib/labels.ts(80,7): error TS2739 ... is missing the following properties ...: encounter_order, patient_alert`. `pnpm -s typecheck` (CI's lint and types step, and tools/ci-local.sh) fails, so I1b cannot land as it stands. The builder reported it as an open item.
- Probe: probes-a/portal-typecheck.out.
- Fix: add `encounter_order: 'order'` and `patient_alert: 'patient alert'` (plain nouns, as the map's others) in the same landing. Owner: the coordinator at I1b's landing (a portal file outside I1b's list), or I1b if its list is widened.

### A-4 (minor) No test holds the outing an order names: dropped from the dispense or the void, every test passes
- Where: services/api/src/sync/entities/order.ts:352 (`namedOuting: outing?.id ?? null`, the dispense) and :460 (`namedOuting: order.outingId`, the void), I1b.
- Failure: each line replaced by `namedOuting: null` passes test/sync-orders.test.ts 26/26 (probes-a/mutations-run1/A-dispense-named-outing--*.log, A-void-named-outing--*.log). Design 5.2 puts a movement on the outing its order names when that outing takes its bag at its time; with the line gone, an order at a bag that two outings hold at once (consecutive service dates, 36-hour windows) lands on outingOf's pick, not the outing the phone recorded, and its void may land on another, and no test says so.
- Fix: in sync-orders.test.ts, two outings taking the bag whose windows both hold the order's time, the order naming the one outingOf would not pick: assert the dispense's and the void's outing_id.

### A-5 (minor) No test holds that a "not carried" mark absorbs an earlier-dated dispense or void
- Where: services/api/src/inventory/movements.ts:254 (`and reason in ('setup_count', 'recount', 'not_carried')`), I1b.
- Failure: with `'not_carried'` taken out of the list, test/inventory-movements.test.ts 15/15 and test/sync-orders.test.ts 26/26 pass (mutations-run1/A-not-carried-absorbs--*.log). Design 5.2 lists the mark beside the counts: without it, a dispense dated before a line was marked not carried, arriving after the mark, moves the line below the level the mark set, with no count_absorbed to put it back.
- Fix: an inventory-movements case: a not_carried mark, then a dispense dated before it: the dispense and its count_absorbed both written, the balance unchanged.

### A-6 (minor) No test holds that a bag's minimum is read from its own team's settings
- Where: services/api/src/inventory/movements.ts:124 (`where p.team_id = ${teamId} and (p.kind = 'settings' or ...)`), I1b.
- Failure: with `p.team_id = ${teamId} and` removed, both suites pass, the D146 "another team's rows" bypass case included (mutations-run1/A-minimum-team--*.log). Without it, `rows.find((r) => r.kind === 'settings')` takes any team's settings row, so on a bypass connection another team's bagMinimumsOn decides whether this team's low-stock alert opens.
- Fix: in the D146 describe, give the other team's settings the opposite bagMinimumsOn and assert this team's alert follows its own.

### A-7 (minor) No test holds that the value sent back reads the sender's own credential
- Where: services/api/src/sync/read-rules.ts:202 (`credential: member?.credential ?? 'none'`, senderReader), I1b.
- Failure: with it replaced by `credential: 'attending'`, test/sync-orders-read.test.ts passes 26/26 (mutations-run1/A-sender-credential--sync-orders-read.test.ts.log). The builder's sent-back cases use attending senders only. Under the mutation a CHW-credential sender whose held second void of a treatment item's order is taken into history is sent back `{value: {}, version: 1, changedBy: <author>}`: told the order exists and was voided, which the records read hides from her.
- Probe: probes-a/rev-i1b-credential.test.ts passes at 1509c5f and fails under the mutation on its assertion (probes-a/rev-i1b-credential.out).
- Fix: add the probe's case to sync-orders-read.test.ts.

### A-8 (minor) No test holds which version of the item the review flags and the allergy check read
- Where: services/api/src/sync/entities/order.ts:258 (`itemMedical: item.ordered.medical`, mayOrderItem at the order's version, 5.1) and :273 (`itemName: item.head.name`, the allergy check by the item as the team holds it now, 5.4), I1b.
- Failure: swapping ordered and head in either line passes test/sync-orders.test.ts 26/26 (mutations-run1/A-flags-ordered-medical--*.log, A-allergy-head-name--*.log). An item whose Medical mark changed after the order's version, or one renamed since to a word a patient's allergy matches, would be flagged by the other version and no test would tell.
- Fix: two cases: a CHW-credential order of an item at a version that is not Medical whose head is (the flag by the order's version); an item renamed since to a name an allergy of the patient matches (allergy flag by the head's name).

### A-9 (minor) No test holds that a dispense records whether its phone's clock was verified
- Where: services/api/src/sync/entities/order.ts:349 (`clockVerified: c.clockVerified`), I1b.
- Failure: replaced by `clockVerified: true`, test/sync-orders.test.ts passes 26/26 (mutations-run1/A-dispense-clock--sync-orders.test.ts.log). A dispense from a phone whose clock was not verified is stored as a movement whose time was (design 4.2, 0028: `clock_verified` as patient_consents), and no test says so.
- Fix: assert the dispense's and the void's stock_movements.clock_verified in the existing unverified-clock order case.

## Rule table (lens item 1) and bites (lens item 7)

Every 6.1 row, 6.2 rule and 13.4 I1b row has a named case in sync-orders.test.ts, sync-orders-read.test.ts, sync-patient-alerts.test.ts or inventory-movements.test.ts. Twelve rules were taken out by script (mut/run.py, mutations.json, run1.out, copied to probes-a/mutations-run1/): four are bitten on an assertion (the dispense's recorder, the absorbed row opening alerts, an alert's approved_by, an alert's ended_by); the eight that are not are A-4 to A-9.

## Questions

- Q1. A void at the team's stock (no bag) of an order that named no outing finds its outing by the voider (recordedBy = the voider, order.ts:457), not the order's author: a void by someone else can land on another outing than its dispense. 5.2's words ("those its recorder goes on") allow it. Tried: read order.ts afterWrite and movements.ts outingFor; the ledger model follows the code. Intended?
- Q2. A void is dated by its own time (order.ts:428, greatest(ordered_at, least(void time, receipt))). When a count falls between an order and a "never given" void, the count saw the item in the bag and the void adds it again: the line ends one above what was counted. Tried: the ledger model of 5.2 reproduces it as designed. A design question, not a code one.
- Q3. A Program Admin's void of another member's order is held (BM-94, order.ts:196) and nobody decides their own change (review.ts:761): in a team whose only reviewer is that admin it waits for good. Tried: read the rule; not probed. Intended for small teams?
- Q4. A Program Admin with no credential cannot read a treatment item's order, so cannot decide its held create or void (builder's open item); a team whose reviewers all lack a Medical credential holds such work for good.
- Q5. writeMovement takes a count's quantity from its caller: I2 must read the line's sum under the team lock writeMovement takes, or a count computed before the lock loses a concurrent dispense. Not an I1b defect; a hazard for I2's brief. Tried: the concurrency probe with a recount computed inside the lock passes.
- Q6. An order's allergy override reason is part of the order's attributes, read by every reader of the order (design silent on who reads it), and the order read is logged as patient.viewed. Intended?
- Q7. The two alert events name `alertKind`, not `kind` (builder's departure from design 9's wording). Fine by the lens; confirm the design's wording is updated.

## Sound

- Ledger: 48 random sequences (40 x 80 steps, then 8 x 60) through the real sync route (two phones, three people, orders, voids by author and by others, replays, refused then fixed, role lowered, held accepted and rejected, counts through writeMovement as I2 will call it) matched an independent model of 5.2 on balances, carried, open alerts, alerts ever opened, movements (quantity, effective_at, absorbed), orders and voids, receipts and holds; no server_constraint or definition_error for a valid order; replays moved nothing (probes-a/rev-i1b-ledger.test.ts).
- Concurrency: two phones pushing at once on two connections against one bag and item, with a recount at the same time, six rounds: nothing lost, never two open alerts of a kind, the line at what was counted.
- Audit PHI: the 532 events the sequences wrote (order.*, inventory.alert_*, sync.*, quarantine.*) name no item, bag, location or void reason; alert events name their kind alone.
- Audit in the transaction: the builder's failing-trigger cases cover order.created, order.flagged, order.allergy_override, order.voided, inventory.alert_opened and alert_closed, patient_alert.created and ended.
- The accept path's all-keys answer is never sent or logged; a retry recomputes the value as its sender reads it now (apply.ts resultFromReceipt, logSentBack).
- The read rule by reader: the builder's matrix (author, attending with the sensitive key, CHW credential, Program Admin with no credential, a charting member with no sensitive key, no patients.view, CHW and Billing/Data presets refused) and the queue (listed, hidden, left out, people filter, decide refused) agree with orderVisibleTo and alertShown; alertShown's portal projection differs from the phone's by legal name only.
- A void's reason: its key left out (`{}`) for everyone but its author and team.manage_users, in the records read, the queue and the value sent back.
- Holds: a held order at a held visit, rejected, tells its sender, naming no patient (rev-i1b-holds case 2).
- Team in SQL: every new statement in order.ts, patient-alert.ts, movements.ts, read-rules.ts and review.ts names its team; every insert carries team_id; both entities are in sync.test.ts's per-entity case and their tables in THEIR_TABLES.
- A late order or alert naming a merged patient is stored as sent and read through its group (canonical_id, 0009).
- Wire vectors (sync-values.json) cover a bundle with its version, a note with its map, an allergy named twice, astral text and U+0085.

## Probes (all in probes-a/)

- rev-i1b-ledger.test.ts, rev-i1b-ledger.out: the ledger model, the concurrency case and the audit scan (all pass: sound).
- rev-i1b-holds.test.ts, rev-i1b-holds.out: A-1 (case 1 fails), case 2 passes, A-2 (case 3 fails).
- rev-i1b-credential.test.ts, rev-i1b-credential.out: A-7 (passes at 1509c5f, fails under the mutation).
- portal-typecheck.out: A-3.
- mutations-run1/: the mutation runner, its twelve mutations and each run's log (A-4 to A-9).

No scratch database was made by hand, and every probe run's harness dropped its own: the six sineobex_test_* databases left on the machine were all made before this review began (the latest at 12:52 UTC).
