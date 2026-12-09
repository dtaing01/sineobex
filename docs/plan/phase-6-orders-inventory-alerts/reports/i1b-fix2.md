# I1b-fix2: a second small round on I1b (H1, N-1)

Worktree `.claude/worktrees/p6-i1b-fix2`, branch `p6/i1b-fix2`, base
`e6b600529f0191f13d6af6c492d40576d3433538`. Work folder `<work>/i1b-fix2/`; bites file
`<work>/i1b-fix2/bites.json` (its copy: `docs/plan/phase-6-orders-inventory-alerts/bites/i1b-fix2.json`).

Status: in progress. N-1 is committed; H1 is next.

## Commits

- N-1: `Refuse an accept of a held change the chart holds in the test server, as the route does`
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

(in progress)
