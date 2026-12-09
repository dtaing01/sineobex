# I1b-fix2: a second small round on I1b (H1, N-1)

Worktree `.claude/worktrees/p6-i1b-fix2`, branch `p6/i1b-fix2`, base
`e6b600529f0191f13d6af6c492d40576d3433538`. Work folder `<work>/i1b-fix2/`; bites file
`<work>/i1b-fix2/bites.json` (its copy: `docs/plan/phase-6-orders-inventory-alerts/bites/i1b-fix2.json`).

Status: in progress. N-1 and H1 are committed; the change to I1b's test file, the bites after the
commits and the final checks are next.

## Commits

- `ffaf46d` N-1: `Refuse an accept of a held change the chart holds in the test server, as the route does`
- `259f4e0` H1: `Hold an end of an alert from a sender it is hidden from, for a reviewer who may read it`
- H1, in I1b's file: `In I1b's alert twin, accept a hidden sender's held end before reading its answer`
  (its SHA is in the next copy of this report).

## Cards

### N-1: an accept of a held change the chart already holds is refused on both sides

**What changed.**

- `apps/mobile/test/sync/fake_server.dart`, `acceptHeld`: after the `already_decided` check, a held
  change whose receipt is `accepted` now throws
  `ApiException(409, 'already_applied', 'This change already reached the chart.')`. It applies
  nothing and the change stays held. The doc comment names the route's check (`decideQuarantine`'s
  `existing?.status === 'accepted'`, under PL-36's marker) and the finding. No header line of the
  test server names `acceptHeld`'s refusals, so the header is unchanged.
- `services/api/test/sync.test.ts`, describe "permission and quarantine": the new case "an accept of a
  handed-over change the chart already holds answers already_applied and writes nothing". A member's
  phone pushes two changes, both taken. The member is removed and the phone hands both over: the
  first with the value it was taken under, the second under another value (PL-36's fault). Each
  accept answers 409 `already_applied` with the route's words. Nothing is written: no audit event,
  the item stays `pending`, and the chart's value, version and field meta are as the push left them.
  The route needed no change: it already refused, but no test held the refusal.
- `apps/mobile/test/sync/fake_parity_test.dart`: the same case under the same name, after G6's two
  cases. Its phone registers a real Ed25519 key, because the test server checks the hand-over's
  signature. It checks that the change is still held and not decided, that the receipt is the
  push's (`accepted`, the taken value's hash), that the chart is unchanged, and that no review or
  notice was opened.

**Before the fix.** The parity case failed on its first accept: `returned {'status': 'accepted',
'serverVersion': 2}`. A probe with the check taken out (`<work>/i1b-fix2/probe_n1_fake_test.dart`,
log `n1-fake-before-probe.log`) shows what the test server did:

- With the same value it decided the change accepted and took it off hold. The chart was unchanged.
- With another value it answered `kept_both`, opened a review against the change's own write, put the
  other value's hash on the receipt, and took it off hold.

**The route without its check.** A probe of the route with its check taken out
(`<work>/i1b-fix2/probe_accept_applied.test.ts`, log `n1-accept-unchecked-probe.log`; not committed):

- With the same value: 200, the item decided `accepted`, and `quarantine.accepted` written. The chart
  was unchanged.
- With another value: 200, a field review opened (`patient.field_contested`), the item decided
  `accepted`, and `quarantine.accepted` written. The receipt keeps the push's hash.

**Tests.**

- API: the case passed at once, since the route already refused.
- Bite by hand: with the route's condition made never true, the case fails on
  `expected [ 200, undefined, undefined ] to deeply equal [ 409, 'already_applied', …(1) ]`. The
  file was restored and `git diff --quiet` passes. Logs: `n1-api-first.log`, `n1-api-bite-manual.log`.
- Whole files: `sync.test.ts` 102 passed; `fake_parity_test.dart` all passed.

**Bites** (`bites.json`):

- `n1-api-already-applied`: review.ts `existing?.status === 'accepted'` made never true.
- `n1-fake-already-applied`: the test server's check made never true.

Each names its side's case.

**Departure.** None.

**What the route's reject does with such an item.** This is the brief's question, and a finding for
the coordinator. Nothing was changed.

The only way left to clear such an item is a reject, since the accept is refused. A reject:

- marks the item `rejected` with the reviewer's reason;
- writes `quarantine.rejected`;
- runs the not-applied writers (review.ts `decideQuarantine`, `if (decision === 'reject')`) without
  reading the change's receipt.

So the sender of an order, an alert, a flag change, a sign-off or a correction is told that a change
the chart holds "won't reach the chart". The writers are `order_not_applied`,
`patient_alert_not_applied`, `flag_change_not_applied`, `signoff_not_applied` and
`correction_not_applied`.

A probe (`<work>/i1b-fix2/probe_reject_applied.test.ts`, log `n1-reject-probe.log`; not committed)
shows it for an alert create and its end:

1. Both pushed and taken.
2. The member removed, and both handed over.
3. Each accept answered 409 `already_applied`.
4. Each reject answered 200. The item went to `rejected` and `quarantine.rejected` was written.
5. The chart still holds the alert as ended, at version 2.
6. One `patient_alert_not_applied` notice was written to the sender, naming the alert and its patient.
   The second reject was folded into the first notice, which was unread.

A removed member can be invited back (memberships.ts restores the membership). After that,
`GET /v1/team/notices` lists the notice to them, as the probe shows.

The phone files `patient_alert_not_applied` under the alert or its patient. Its words are
I4-needs-attention's: `noticeLabel` has no case for it yet.

How a reviewer clears such an item without telling its sender something false is PL-36's question.
Its row names the accept's words but not the reject's notice. Options:

- The reject reads the receipt and writes no not-applied notice for a change the chart holds.
- The queue marks the item "already on the chart".

### H1: an end of an alert hidden from its sender is held for a reviewer who may read it

I1b's open question 1. Before this, anyone who charts could end any alert their phone held, even one
the read rule hides from them. That is a sensitive alert they did not write, sent by someone with no
sensitive projection: a phone that held it before its member's role lost the key may still show it
with its End. A hidden flag's change is held for a reviewer who may read it (D137); an alert's end now is
too.

**What changed.**

- `services/api/src/sync/entities/patient-alert.ts`: `patientAlertRules` gains
  `mayChange: (actor, rec) => alertShown({ userId: actor.authorId, permissions: actor.permissions }, storedAlert(rec))`,
  with both functions imported from `read-rules.ts`. It is the read rule itself, so the two cannot
  drift.
  - apply.ts asks `mayChange` before the field's class (apply.ts:728), so such an end is held
    `permission` whether it would set `ended` or be kept in history.
  - The alert's author always passes (`isAuthor`, CO-18).
  - An accept runs under the sender's ID with the whole catalog (`PERMISSION_KEYS`), so the sensitive
    projection passes. The accept applies the end as its sender made it: `changedBy` the sender,
    `approvedBy` the reviewer, and `patient_alert.ended` in the accept's transaction.
  - BM-96's marker gains a sentence: "An end from a sender the alert is hidden from is held for a
    reviewer who may read it, as a hidden flag's change is (D137)."
- The queue needed no change. review.ts `leftOut` (`heldAlertOf`, D145) already leaves out a held end
  of a sensitive alert for a reviewer it is hidden from.
- `apps/mobile/test/sync/fake_server.dart`, `_set`: the same condition, beside the flag change's
  check, as `if (rules.entity == entityPatientAlert && !_alertShown(actor.userId, actor.permissions,
  named)) return _rejected('permission');`. Its comment names patient-alert.ts `mayChange`.
  `acceptHeld`'s actor holds `_allPermissions`, so the accept passes. The header's alert sentence now
  says the rule.
- `services/api/test/sync-patient-alerts.test.ts`: the header's sentence says the rule too.

**Tests.** Each side has the case "an end from a sender a sensitive alert is hidden from is held, and
applied on a reviewer’s accept".

- API (`sync-patient-alerts.test.ts`, after "a member without encounters.chart is held…"). Each role
  is made through `POST /v1/team/roles`, since no preset charts without the sensitive key: Charting
  (`patients.view`, `patients.edit`, `encounters.chart`) and Charting reviewer (`quarantine.review`,
  `patients.view`, `encounters.chart`).
  1. Kit charts with no sensitive key. His end of a sensitive alert Ana wrote is held `permission`.
     The alert is still active at version 1, with no history and no `patient_alert.ended`. One
     `sync.quarantined` is written, with `{changeId, reason: 'permission'}`.
  2. The queue leaves it out for Ida, a reviewer the alert is hidden from, and lists it for the
     Program Admin.
  3. The admin's accept answers 200. It ends the alert with Kit's reason, `endedBy` Kit, at version 2.
     Its history is `set` by Kit, approved by the admin. `patient_alert.ended` names the admin as
     actor, with `{onBehalfOf: Kit, quarantineItem, changeId, field: 'ended', kind: 'set',
     version: 1, alertKind: 'clinical'}`, in the row's own transaction.
  4. Kit's end of an alert not marked sensitive is taken at once.
  5. Wyn writes a sensitive alert, her role is lowered to Charting, and her own end of it is taken.
- Parity (`fake_parity_test.dart`, group "phase 6: patient alerts (design 6.2)"): the same, except the
  queue, which the test server does not keep (6.3). Dana's end is held; the record is active with no
  fields or history; `acceptHeld` by the admin ends it with Dana's reason, by Dana, with history
  `('set', dana)`. Dana's end of an unmarked alert and Blair's own end after his role lost the key
  are taken.

**Before the rule.** API: Kit's end was taken (`accepted`, serverVersion 1). Parity: Dana's end was
taken. Logs `h1-api-first.log`, `h1-fake-first.log`.

**Twins that changed.** A second end from a sender the alert is hidden from is now held, not kept in
history at once. Two cases named "sends an end kept in history back only as the sender may read the
alert" sent one and read its answer.

- The parity twin (mine) now holds Dana's end, has the admin accept it into history (`accepted`,
  `history_only`), and sends it again. The retry's `server` is still the empty value.
- The API twin, in `services/api/test/sync-orders-read.test.ts`, is I1b's file. It changes the same
  way, in a commit of its own (see "Files outside my list"). Between H1's commit and that one, the
  API twin fails; the backup was pushed only after both.

Both keep I1b's bites on the answer's read rule biting (`ap-field-alert`, `fake-alert-answer-hidden`):
the retry is answered from the receipt, through the read rule.

**Bites** (`bites.json`):

- `h1-api-maychange`: `mayChange` made to answer true (`true || alertShown(…)`).
- `h1-fake-alert-hidden`: the test server's condition made never true (`&& false`).

Each names its side's case and its side's twin. Their run is in "Checks".

**Departure.** None from the card. The design's lines that say anyone who charts may end any alert
are under "Stale design lines".

**Sentence for design 6.2 and BM-96's Choice.** "An end from a sender the alert is hidden from (a
sensitive alert, to a sender with no sensitive projection who did not write it) is held for a
reviewer who may read it, as a hidden flag's change is (D137); its author's own end always applies,
and a reviewer's accept applies it as its sender made it."

## Files outside my list

- `services/api/test/sync-orders-read.test.ts` (I1b's file, landed by the coordinator). Its case
  "sends an end kept in history back only as the sender may read the alert" sent Dee's second end of
  a sensitive alert hidden from her, and read the answer at once: `accepted`, `history_only`, and the
  empty value. H1 holds that end, so the case failed where it read Dee's answer (`h1-api-targeted.log`).
  - It now has the end held (`permission`, quarantined), accepted by the Program Admin (200), and
    sent again. The retry's answer is the same `kept` outcome with the empty value, now read from the
    receipt.
  - This is the pattern of the order twin in the same file ("sends a void kept in history back…").
  - The comment above the second end now says who may end an alert.
  - It is the smallest change that keeps the case's point, and I1b's bite `ap-field-alert` on it.
  - The whole file passes: 30 tests (`h1-orders-read.log`).
