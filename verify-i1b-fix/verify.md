# I1b-fix verification, at 2c30207 (base 41699df)

Status: complete. No findings: every card closes at 2c30207 with tests that bite, and nothing in the round breaks a rule of CLAUDE.md's "Rules that never bend". Four limits and five questions follow.

Everything below sits under <scratch>/p6/verify-i1b-fix/ and paths are relative to it: probes/ (the probes and their outputs), allergy/, diff/, base-under-head/, mut/, runs/ (one file per single-file run), zz-ver-queue.spec.ts with queue-e2e.out. The worktrees p6-i1b-ver (2c30207) and p6-i1b-ver-base (41699df) were removed when done. I made no scratch database and left none.

## Findings

None shown.

## Limits

- Limit: F3's since-held clause tells once in one case the card's words do not name. One person sends two voids of one order and both are held before any reject. The first is rejected, its notice is read, then the second is rejected: one notice, read, not two (probes/ver-notices.test.ts, last case; probes/ver-notices-head.out, `twoVoidsHeldBeforeAnyReject`). The second void was sent before anything could be read, so the card's "a person who read the first notice and tried again" does not cover it. The clause also keeps phase 5's "a refused accept, then the reject it invites, tells once" (unit's open question 1).
- Limit: the BM-91 reading, through orders, finds no match in five cases, and does so the same on the API, the test server and the pure check: Russian ё against е; й typed as и plus a combining breve; Thai inside a longer run with no spaces; superscript digits against plain ones (Vitamin B¹² against B12); Hangul conjoining jamo against the same syllables precomposed (allergy/compare-extra.out). I1a named the first three as limits. The last two are named nowhere (question 4).
- Limit: F4 is not mirrored in the test server, which holds no outings until the field bundle brings them. Every movement there is on none, a void on its dispense's none, and no phone reads a movement's outing. This is the unit's stated departure; its header (fake_server.dart 154-157) and its line for I2 say what to mirror when outings come.
- Limit: a held void or end of a record the chart does not hold, and that no held create names, is listed in the review queue as "Order from …" or "Patient alert from …", with no value, reject only. This is leftOut and shownChange working as built: the queue shows nothing a Program Admin cannot read. Seen on the first run of zz-ver-queue.spec.ts, whose void and end named records never made; the run kept in queue-e2e.out charts them first.

## Questions

1. Should F3's departure become the rule, written into 6.1, 6.2 and a D-row (unit's open question 1)? The departure: a notice written since this change was held stops a new one, read or not.
2. What should the three not-applied notices say when they name no patient? Words a later unit must add: (a) `flag_change_not_applied` with no patient reads "A flag change you made wasn’t applied. Open the patient to check their flags." under **Got it** alone, with no Open patient button (phase 5's words, the coordinator's to place); (b) `order_not_applied` and `patient_alert_not_applied` show the catch-all "Something changed after it synced." until I4-needs-attention words them (the unit's line for I4 offers words). probes/ver-notices-phone-head.out.
3. N-1 (unit's open question 2): the test server's `acceptHeld` applies a held change the chart already holds, where the decide route answers 409 `already_applied`, and no API test holds that answer. Which card owns it? This was not re-probed here; the unit's own probe and its output are <scratch>/p6/i1b-fix/probe_already_applied_test.dart and probe-already-applied.log beside it.
4. Should the BM-91 words (I1a's) also name Hangul conjoining jamo against syllables and superscript digits against plain ones? allergy/compare-extra.out.
5. Is the test server holding no outings (F4's mirror deferred to I2) accepted as the departure, with I2's brief carrying the four parity twins the unit named?

## Sound

- 1. Each finding closes (review A's probes): `rev-i1b-holds.test.ts` cases 2 and 3 pass. Case 1 passes once its expectation reads the brief's rule (`patientId: null`; the probe asked `expect.anything()`, which no null matches). The alert's notice is written at the reject, naming no patient, and the patient's accept after it adds nothing (probes/rev-i1b-holds-head.out, probes/rev-i1b-holds-head-null-patient.out). `rev-i1b-credential.test.ts` passes (probes/rev-i1b-credential-head.out).
- 1. Review A's mutation runner, at the head: each of its twelve mutations was found once, with no re-pointing needed, and all twelve fail a test on an assertion, the eight A-4 to A-9 among them (probes/mutations-a-head.out, probes/mutations-a-run.py, mut/).
- 1. Review B's probes at 2c30207: cross_team_parent (2), order_read_snapshot (1), held_after_reject (4), held_create_case (3) and unbitten_rules (5) pass. decide_helpers' three cases were written against 1509c5f's shapes and now meet G6's: a StateError naming the change (never held; already on the chart), and ApiException(409, already_decided) for an accept after a reject, with nothing applied (probes/b-*-head.out, probes/b-decide-helpers-note.txt).
- 1. The head's tests over the base's source (41699df's services/api/src, fake_server.dart, labels.ts):
  - Every test of a rule the round added fails, each on an assertion. API, 10: sync-flag-change 4, sync-orders-read 3, sync-orders 2, sync-patient-alerts 1. Test server, 22 parity cases: G1 4, G2 5, G3 2, G6 3, the F2/F3 mirror 8. Portal: labels.test.ts's 2.
  - Every test of a rule the base already had passes (F5's, G1's API twins, G4's, G5's) (base-under-head/).
- 1. `pnpm -s typecheck` exits 0 (A-3 closed; probes/typecheck-head.out).
- 2. The ledger again (F4). Review A's model had no outings, so I extended it from 5.2's words and F4's rule, never from the code: each movement's, count's, count_absorbed's and alert's outing and time, the opener, the order row's stored outing (probes/ver-ledger-outings.test.ts).
  - At 2c30207, 30 seeds of 80 steps and 8 of 60 agree on every balance, carried mark, open alert, alert ever opened, movement, count_absorbed, count, named outing, receipt and hold (probes/ver-ledger-outings-head.out, probes/ver-ledger-outings-head-8seeds.out).
  - Coverage in the 30 seeds: 141 held voids accepted; voids by another person, 46 at team stock and 85 at a bag; 56 voids on a later day than their order; 94 voids where the old rule gives another outing; 5 voids held behind their order's held create (probes/ver-ledger-outings-head-coverage.json).
  - The same model fails at 41699df on the void's outing (probes/ver-ledger-outings-base-old-rule.out).
- 3. The notices (F2, F3) through the API (probes/ver-notices.test.ts): 14 cases, all pass at 2c30207; at 41699df 5 fail, each on an assertion (probes/ver-notices-head.out, probes/ver-notices-base.out).
  - An order, an alert or a flag change held behind its patient's held create, then rejected: one notice to the sender, `patientId` null, in the table and in the phone's list. The patient accepted after adds nothing.
  - A second void, end or mark, held after the first notice was read: a second notice.
  - A create and its void, end or mark rejected together, in either order: one notice.
- 3. Contract: `Notice.patientId` says a patient the team's chart does not hold is named as none and the notice is still sent. `pnpm contract:generate` leaves the tree clean (probes/contract-generate-head.out).
- 3. The phone, Needs attention (probes/ver_notices_no_patient_probe_test.dart, 6 pass; probes/ver-notices-phone-head.out).
  - Notices with no patient are filed under none and offer only **Got it**, which settles them. They pass the screen checks in Day, Night and High contrast, at 200% text and at 320 wide.
  - On the sending phone, they are filed under the patient the phone still holds, its rejected create never dropped, and offer Open buttons that reach that chart.
- 3. A second notice of one record, after the first was read, is a second card on the phone, for each of the three kinds (probes/ver_notices_told_again_probe_test.dart, 3 pass; probes/ver-notices-told-again-phone-head.out).
- 4. Review B's differential at 2c30207 (diff/):
  - Seeds 160, s11 and s23 (316, 529 and 534 steps): the only difference is the accepted `problems[].code` wording.
  - The await and reject traces: no difference.
  - My verify seeds 31, 41 and 53 (241, 435 and 449 steps): no difference. They cover held voids by others at team stock and at a bag, later-day voids, notices with and without a patient, notices read, and records told of twice (diff/coverage-v41.out, diff/coverage-v53.out).
- 5. Allergy check parity through orders: all 46 vectors and 24 extra BM-91 cases, each tried four ways. The API equals the test server equals the vector's count and the pure check, with zero differences; the flag is set exactly when an expected match is not overridden (allergy/compare-vectors.out, allergy/compare-extra.out).
- 6. Portal nouns: `SYNC_ENTITY` is the only total record over `ChangeEntity`, and it names the two entities "order" and "patient alert", as the phone's `entityLabel` does ("Order", "Patient alert"). `encounters.ts`'s switch has a default. labels.test.ts (2) and quarantine.test (3) pass.
- 6. Review queue, under the lock (zz-ver-queue.spec.ts, queue-e2e.out): four held changes are named "New order", "Order: Voided", "New patient alert" and "Patient alert: Ended", with their values. Axe and text-spacing reflow pass.
- 7. `git diff --stat` (18 files): every changed test is on the brief's list. Each changed expectation is F2's, F3's or G3's intended change, or a strengthening (G2). No hidden behaviour change.
- 8. Single-file runs, each alone under `nice`, all pass (runs/):
  - API: allergy-check 56, inventory-movements 17, patients-flags-sensitive 19, sync-flag-change 29, sync-orders-read 30, sync-orders 36, sync-patient-alerts 13, sync 101.
  - Phone: allergy_check 5, entities 277, fake_parity 257, flags 71, local_db 15, local_store 36, needs_attention_patients 28, sync_labels 9.
  - Portal: labels 2, quarantine 3.
- 8. Checks on the changed files: prettier, eslint, `dart format` and `flutter analyze --fatal-infos` are clean. The PHI guard passes (1274 files) and so does decisions-check (runs/).
