
### I1-fake-alerts (done, SHA9)
- `apps/mobile/test/sync/fake_server.dart` (header paragraph "Phase 6's patient alerts"): an alert's create
  through the phone's registry, its patient its one parent (held behind a held create, as any parent is; a late
  create naming a merged patient stored as sent); stored with the team, the author, `recordedAt` the change's own
  time (the corrected one when it has one, as an allergy's, D35), to the ms, and `clockVerified`; `ended` set once
  with a reason by anyone who charts (`_write` sets the status `ended`), a second end kept in history
  (`kept_both`). The read rule `_alertShown` is the phone's own `patientAlertShown` (`alerts/banners.dart`, the
  copy read-rules.ts's `alertShown` asks) with the sensitive projection as projection.ts builds it
  (`mayViewProblems` and `patients.view_sensitive`) and the mark read as the API reads its column; it answers the
  records read (a hidden alert absent, never blanked) and a value sent back (`_fieldForAnswer`). The read gives the
  row's version (1, and 1 more for the end) and `createdAt` when the server first received it (a held alert's hold
  time). `rejectHeld` → `_orderOrAlertNotApplied` tells the sender `patient_alert_not_applied`, naming the patient
  as 0029's `patient_of_change` does (`_patientOfHeldAlert`: the stored alert's in the team; else, for an end, whose
  value names none, the latest held create's; else the value's), and only when that patient is on the team's
  chart; once per sender and record, so an alert rejected after its end tells no more.
- Another team's record, for every entity: `_exists` (a parent) and `_set` (the record a set names) now find
  another team's missing, as the API's loads by id name their team (D146; I0-sweep). The fake had no such check
  for any entity; no other test of `test/sync/` changed with it (583 pass).
- `_uuidIn` and `_latestHeldCreate` are factored out of `_patientOfHeldOrder`, which the alert's patient shares.
- API tests added in `services/api/test/sync-orders-read.test.ts`, each with its fake twin, for what no API case
  pinned:
  - the reader "a member with the sensitive key who reads no problems" (`patients.view` and
    `patients.view_sensitive`): open alerts only. Neither side had a case for the projection's `mayViewProblems`
    half, so `alertShown` asking `patients.view_sensitive` alone passed every test.
  - "reads an alert at its row’s version, made when the server received it, with its end": the read's version,
    status, `createdAt` and its `ended` field before and after an end.
  - "tells the sender of a rejected end, naming its alert’s patient, stored or held, and no one for an end of no
    alert": no API case rejected an end. It also pins that a member without the key is held `permission` for the
    end of their own held alert, not `awaiting_review`.
- Tests: `apps/mobile/test/sync/fake_parity_test.dart`, group "phase 6: patient alerts (design 6.2)" (21 cases,
  each named after its API case in `sync-patient-alerts.test.ts` or `sync-orders-read.test.ts`), and the orders
  group's "tells the sender of a rejected order or alert, naming its patient, and none for a visit with no
  patient" carries the two alerts the API's case rejects. `test/sync/` passes whole; `sync-orders-read.test.ts`
  26 pass.
- Bites: BITES9
- Departures:
  - Not mirrored: the team lock, the audit events (`patient_alert.created`, `patient_alert.ended`), the chart's
    alerts (the chart answer, I2), and the review queue's listing of held alerts and ends. An alert under another
    team's alert's ID is answered `record_exists` by the fake where the API's key refuses it
    (`server_constraint`); the fake's case "finds nothing of another team’s by its ID" mirrors the API case's
    other two parts and says so.
  - `_patientOfHeldAlert`'s team condition on the stored alert has no bite: an end of another team's alert is
    refused `record_missing` before it could be held, so nothing reaches it. It is kept to read as
    `patient_of_change` reads.
