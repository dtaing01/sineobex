# I1b-fix2 verification, at 450433a (base e6b6005)

Status: complete (Dec 9, 22:50Z). One finding (F1, major), which the round's own report already
raised as its open question 1, as the brief asked. This verification shows it on both sides for every
kind. Three limits and one question. H1 and N-1 each close, on the API and on the test server.

Every probe and output is under
<scratch>/p6/verify-i1b-fix2/:

- `probes/` holds the probes, their JSON and their logs.
- `diff/` holds the differential: harness copies, traces, replays, comparisons, the H1 oracle and the
  leak scan.
- `base-under-head/` holds the base's code run under the head's new tests.
- `logs/` holds the single-file suite runs.

The worktrees were `.claude/worktrees/p6-i1b-fix2-ver` (450433a) and `-ver-base` (e6b6005). Both were
removed after the run. No `ver_i1bfix2_` database was made, and the harness dropped its own.

## Findings

### F1 (major; pre-existing; out of the round's scope by its brief): a reject of a handed-over change the chart already holds tells its sender it wasn't applied

- **Where.**
  - The API: `services/api/src/sync/review.ts` `decideQuarantine`, lines 926-931 (`if (decision === 'reject')`), which runs every not-applied writer without reading the change's receipt.
  - The test server: `apps/mobile/test/sync/fake_server.dart` `rejectHeld`, lines 709-719.
- **Inputs.**
  1. A change is pushed and accepted, but the answer never reaches the phone.
  2. Its member is removed, and the phone hands the change over. It is held, with reason `access_removed`.
  3. The Program Admin's accept answers 409 `already_applied`, twice, writing nothing. This is N-1's fix, and it is sound.
  4. The only way to clear the item is a reject. The reject answers 200, the item goes to `rejected`, and `quarantine.rejected` is written.
- **Wrong outcome.** The chart still holds the change, yet its sender is told it wasn't applied:

  | Kind | Notice the sender gets |
  |---|---|
  | Order create | `order_not_applied`, naming the patient |
  | Alert end | `patient_alert_not_applied`, while the chart holds the alert ended with the pushed reason, at version 2 |
  | Flag change | `flag_change_not_applied`, while the flag change is active on the chart |
  | Complete (sign-off) | `signoff_not_applied`, while the note is `completed`. The phone words it "Your Complete of this note wasn’t applied. Open it and complete it again." |
  | Correction | `correction_not_applied`, by reading the code; not probed |
  | Visit field | No notice |

  - This holds for the same value handed over, and for another value under the ID (PL-36's fault).
  - After the member is invited back, `GET /v1/team/notices` lists all six notices.
  - The API and the test server agree cell for cell.
  - For an order, the false notice invites a second order of the same thing, with a second stock movement, once I4 gives `order_not_applied` its words.
- **Probe.** Each fails at the head on its assertion that a change the chart holds gets no notice:
  - `probes/zz-ver-n1-kinds.test.ts`, log `probes/n1-api-kinds.log`, data `probes/n1-api-kinds.json` and `.signoff.json`. It fails with:
    - `N1 PROBLEMS ["order/same: … [["order_not_applied","encounter_order",true]]", "alertEnd/same: … [["patient_alert_not_applied","patient_alert",true]]", "flag/same: … [["flag_change_not_applied","patient_flag_change",true]]"]`;
    - `AssertionError: expected [ [ 'signoff_not_applied', true ] ] to deeply equal []`.
  - `probes/zz_ver_n1_kinds_test.dart`, log `probes/n1-fake-kinds.log`, fails with the same PROBLEMS line.
  - `probes/compare_n1.py` gives `probes/compare-n1.out`: "8 cells compared, 0 differences".
- **Fix (proposed).**
  - When `findReceipt(tx, item.changeId)?.status === 'accepted'`, the reject writes no not-applied notice. Whether the "another value" variant should tell its sender something else is PL-36's call.
  - Optionally, record `alreadyApplied: true` in `quarantine.rejected`'s details, or have the queue mark the item "already on the chart". This is the report's second option.
  - Mirror it in `rejectHeld` (`receipts[changeId]?.status == 'accepted'`).
  - Add one case per kind on both sides.
  - No migration change.
- **Severity.** Major, not a blocker. It breaks no rule that never bends, and the brief told the round to leave it for the coordinator, which the round's report did (open question 1). I4-needs-attention's words for `order_not_applied` and `patient_alert_not_applied` should not be written as "chart it again" until this is settled.

## Limits

Each is an edge no writer of the design reaches, and none breaks a rule.

1. **Limit: an invalid end is refused before H1's hold.** An end whose value is invalid (a reason too short), from a sender the alert is hidden from, is refused as `validation` rather than held. `apply.ts` `set` checks the value before it loads the record and asks `mayChange`. The refusal says nothing of the alert, and the value would be refused anyway.
   - Probe: `diff/trace-s11.json`, step 20.
   - `diff/h1-coverage-s11.out` shows the one "held-rule mismatch": `('charts','hidden','sens','other','ended before')` → `rejected/validation`, problems `reason too_small`.
2. **Limit: an end names whether a hidden alert exists.** An end naming a hidden alert is held (`permission`, `quarantined`), while one naming an unknown ID is refused `stale_reference`. So a sender who knows a hidden alert's ID learns that it exists. A sender only knows the ID from their own phone, and the hold mirrors D137's hidden flag change.
   - Probe: `diff/h1-coverage-*.out`. "no alert on chart" ends are `rejected`; hidden ones are `held`.
3. **Limit: some differences come from how the test server's helpers are built, not from H1.**
   - Its decide helpers fail a test (`StateError`, "already reached the chart") on a decision made after an accept. The route answers 409 `already_decided`. This is review B's B-4, by design.
   - It serves no review queue (`GET /v1/team/quarantine`).
   - Its `acceptHeld` and `rejectHeld` take no reviewer's permissions (`change_hidden`).

   So the queue half of round check 1 is compared on the API only, against `alertShown`, in `probes/h1-api-matrix.json.queue.json`.
   - Probe: `diff/compare-h1-s5.out` and `diff/compare-h1-s17.out`, "(decide after an accept: the helper fails the test, B-4)" 2 and 6.

## Questions

1. **H1 on the phone, for I4 and the phone's owner.** No phone test holds any of these states. The probe `probes/zz_ver_h1_phone_test.dart` passes and prints them (`probes/h1-phone.json`, `probes/h1-phone.log`). It runs a test phone (`TestPhone`) against the test server, with `ServerNotices`. Its two senders:
   - **Kit** charts and has lost sight of a sensitive alert she had opened.
     - After the push of her end, the end is held and the server's alert is `active`. Her phone shows the alert **ended**. It has one in-review row, and the sync card reads "1 record was sent to a Program Admin to review." No Needs attention card appears.
     - After the reject, her phone still shows it **ended**, for good: the refresh brings nothing back for a record the read now hides. A `patient_alert_not_applied` notice is filed under the patient, in the catch-all words "Something changed after it synced.".
     - Ending it again with the same reason queues nothing, since the phone holds it ended. Another reason queues one change, which is held again.
   - **Cam** doesn't chart; the alert is plain.
     - After the push, the phone shows it `active` again, from the refresh.
     - After the reject, the same catch-all notice.
     - Ending it again with the same reason queues and is held.

   Design 8.8 says a held change shows "Sent for review". Two things for I4's brief:
   - Should a record the read now hides be dropped from the phone, or shown as no longer readable, rather than left ended?
   - What should the notice's words be?

   This overlaps the round's open question 3, whether the phone should offer End on a hidden alert at all.

## Sound

- **N-1 closes on the API.**
  - "an accept of a handed-over change the chart already holds answers already_applied and writes nothing" passes at the head, in `logs/head-sync.log`, 102/102.
  - At the base it passes too, because the route already refused (`base-under-head/sync-n1.log`).
  - With the route's `existing?.status === 'accepted'` made false, it fails on its assertion: `[ 200, undefined, undefined ]` vs `[ 409, 'already_applied', … ]` (`logs/n1-api-without-rule.log`). The file was restored after.
- **N-1 closes on the test server.** The parity case fails at the base: "returned {'status': 'accepted', 'serverVersion': 2}" (`base-under-head/parity-an accept of a hande.log`).
- **N-1 holds for every kind, on both sides.** For an order, an alert's end, a flag change and a visit's field, with the same value and with another:
  - the hand-over is held (`access_removed`);
  - the accept answers 409 `already_applied` twice, with no event and the item still pending;
  - the chart is unchanged;
  - the reject decides the item, and an accept after the reject answers 409 `already_decided`.

  8 cells, 0 differences (`probes/compare-n1.out`).
- **H1 closes on the API and the test server.** At the base, the API case in `sync-patient-alerts.test.ts`, its twin in `sync-orders-read.test.ts`, and both parity cases fail (`base-under-head/`). At the head, all pass.
- **The H1 matrix on the API** (`probes/zz-ver-h1-matrix.test.ts`, `probes/h1-api-matrix.json`) covers 6 senders × sensitive/plain × pushed/accepted/rejected. The senders are the author with and without `patients.view_sensitive`, another member who charts with and without it, and a member who doesn't chart.
  - An end applies exactly when the sender charts and `alertShown` holds.
  - An accept ends the alert by the sender, with one `patient_alert.ended` event (actor the admin, `onBehalfOf` the sender) in the accept's transaction.
  - A reject leaves the alert active and the sender one `patient_alert_not_applied` notice.
  - The queue lists the held end to each of five reviewers exactly as `alertShown` lets them read it. A left-out decide answers 403 `change_hidden`.
  - The audit holds no text and no reason.
- **The same matrix through the test server** (`probes/zz_ver_h1_matrix_test.dart`) gives "36 cells compared, 0 differences" (`probes/compare-h1.out`).
- **Review B's differential at the head** (`diff/run-seeds.sh`) ran seeds 160, s11 (300 pushes), s23 (300 pushes), `await` and `reject`, at 316, 529, 534, 72 and 60 steps. The only differences are the accepted `problems[].code` wording (82, 161 and 165 differences) and times within tolerance (`diff/compare-*.out`).
- **My own seeds.** `DIFF_MODE=h1` (`diff/zz-ver2-diff-h1.test.ts`, replay `diff/ver2_h1_replay_test.dart`, compare `diff/compare_h1diff.py`) ran with seed 5 (40 rounds, 288 steps) and seed 17 (80 rounds, 506 steps).
  - **What it does.**
    - Sensitive alerts are ended by members who chart without the projection, by members who don't chart, and by authors, including Rae moved between Healthcare Staff, a charting role without `patients.view_sensitive`, and Billing/Data.
    - The admin accepts and rejects the held ends, deciding some twice, with authors' ends between.
    - Senders retry as sent and under new IDs, and read their notices.
  - **What was compared.** The two sides agree on everything, every decision included:
    - 69 accepts, 47 rejects and five 409 `already_decided`, besides limit 3's 8;
    - 43 `patient_alert_not_applied` notices;
    - 1,320 alert reads.
  - **Checks on the API's answers.**
    - The H1 rule, checked on 249 first-sent ends, has 0 mismatches (`diff/h1-coverage-h1-*.out`, `diff/h1-oracle-h1-*.out`).
    - The leak scan (`diff/h1_leak_scan.py`) found 0 leaks of the numbered texts and end reasons of 103 sensitive alerts, in 1,046 answers on both sides (`diff/h1-leaks-*.out`).
- **The test changed outside the brief's list** is `services/api/test/sync-orders-read.test.ts`, at 61ac676.
  - Dee's second end of a sensitive alert hidden from her is now asserted held. The admin accepts it, and her resend still answers `history_only` with an empty server field.
  - It keeps the case's intent, that the resend tells her nothing of the alert, and adds only H1's hold. No other behaviour change is hidden.
  - Its bite is the base failure: "expected { …(6) } to match object { reason: 'permission', …(1) }".
- **`mayChange` covers every end.** Nothing outside the sync entity writes `patient_alerts` (grep of `services/api/src`), and the accept path passes the whole catalog.
- **Single-file runs at the head, each alone under `nice -n 10`** (`logs/head-*.log`):

  | Side | File | Tests passed |
  |---|---|---|
  | API | `sync-patient-alerts` | 14 |
  | API | `sync` | 102 |
  | API | `sync-orders-read` | 30 |
  | API | `sync-flag-change` | 29 |
  | API | `patients-flags-sensitive` | 19 |
  | Phone | `sync/fake_parity_test` | 259 |
  | Phone | `features/patients/needs_attention_patients_test` | 28 |
  | Phone | `patients/flags_test` | 71 |
  | Phone | `patients/patient_scenarios_test` | 28 |
  | Phone | `sync/fake_reads_test` | 55 |
  | Phone | `sync/store_encounters_test` | 84 |

  The phone files are every one under `apps/mobile/test` that calls `acceptHeld` or `rejectHeld`. All pass.

## Probes

- **H1 matrix:**
  - `probes/zz-ver-h1-matrix.test.ts`, `probes/zz_ver_h1_matrix_test.dart`, `probes/compare_h1.py`;
  - output: `probes/h1-api-matrix.json` (+ `.queue.json`), `probes/h1-fake-matrix.json`, `probes/compare-h1.out`, `probes/h1-*-matrix.log`.
- **H1 on the phone:** `probes/zz_ver_h1_phone_test.dart`, `probes/h1-phone.json`, `probes/h1-phone.log`.
- **N-1 by kind (F1):**
  - `probes/zz-ver-n1-kinds.test.ts`, `probes/zz_ver_n1_kinds_test.dart`, `probes/compare_n1.py`;
  - output: `probes/n1-api-kinds.json` (+ `.signoff.json`), `probes/n1-fake-kinds.json`, `probes/n1-*-kinds.log`, `probes/compare-n1.out`.
- **Differential:**
  - harness: `diff/zz-ver2-diff-seeds.test.ts` (the first verification's superset of review B's harness), `diff/ver2_diff_replay_test.dart`, `diff/compare_ver.py`, run by `diff/run-seeds.sh` (log `diff/run-seeds.log`);
  - my seed: `diff/zz-ver2-diff-h1.test.ts` (mode source `diff/h1-mode.ts.part`), `diff/ver2_h1_replay_test.dart`, `diff/compare_h1diff.py`, `diff/h1_coverage.py`, `diff/h1_leak_scan.py`, run by `diff/run-h1.sh`;
  - traces: `diff/trace-*.json` and `diff/fake-*.json`.
- **Base under the head's tests:** `base-under-head/*.log`.
