# I1b-fix2: a second small round on I1b (H1, N-1)

Worktree `.claude/worktrees/p6-i1b-fix2`, branch `p6/i1b-fix2`, base
`e6b600529f0191f13d6af6c492d40576d3433538`. Work folder `<work>/i1b-fix2/`; bites file
`<work>/i1b-fix2/bites.json` (its copy: `docs/plan/phase-6-orders-inventory-alerts/bites/i1b-fix2.json`).

Status: done. Both cards are committed, with the change H1 needs in I1b's test file. Every bite
and check passed, the whole suites under the lock among them. The backup branch
`claude/p6-wip-i1b-fix2` holds the head.

## Commits

- `ffaf46d` N-1: `Refuse an accept of a held change the chart holds in the test server, as the route does`
- `259f4e0` H1: `Hold an end of an alert from a sender it is hidden from, for a reviewer who may read it`
- `61ac676` H1, in I1b's file: `In I1b's alert twin, accept a hidden sender's held end before reading its answer`
- The report's last copy, with the checks: `Record I1b-fix2's checks and suites in its report` (its SHA
  is the branch's head).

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
the read rule hides from them: a sensitive alert they did not write, when they have no sensitive
projection. A phone that held it before its member's role lost the key may still show it with its
End. A hidden flag's change is held for a reviewer who may read it (D137); an alert's end now is too.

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

## Summary

| Card | Status | Commits | Test, on each side | Bite |
|---|---|---|---|---|
| N-1 | done | `ffaf46d` | "an accept of a handed-over change the chart already holds answers already_applied and writes nothing" (`sync.test.ts`; `fake_parity_test.dart`) | `n1-api-already-applied`, `n1-fake-already-applied`: each bites |
| H1 | done | `259f4e0`; `61ac676` (I1b's test file) | "an end from a sender a sensitive alert is hidden from is held, and applied on a reviewer’s accept" (`sync-patient-alerts.test.ts`; `fake_parity_test.dart`), and each side's twin "sends an end kept in history back only as the sender may read the alert" | `h1-api-maychange`, `h1-fake-alert-hidden`: each bites, on its case and its twin |

## Signatures and shared files

- `patientAlertRules.mayChange(actor, rec)` in `services/api/src/sync/entities/patient-alert.ts`: the
  `EntityRules` hook every entity has (records.ts), here the read rule. No new export; it imports
  `alertShown` and `storedAlert` from `read-rules.ts`, which are unchanged.
- The test server (`fake_server.dart`):
  - `_set` holds an alert's end from a sender the alert is hidden from (H1).
  - `acceptHeld` throws `ApiException(409, 'already_applied', …)` for a held change whose receipt is
    `accepted` (N-1). A phone test that hands over a taken change and accepts it must expect the
    refusal now. None in the suite did.
- No shared test helper changed (`harness.ts`, `sync-fixtures.ts`, `patient-fixtures.ts`, the phone's
  helpers).
- No route, schema, migration or generated file changed.
- `services/api/test/sync-orders-read.test.ts` (I1b's) changed in one case; see "Files outside my
  list".

## Stale design lines

None edited: the documents are the coordinator's.

- Design 5.5, line 515: "Adding an alert … and ending one with a reason both need `encounters.chart`,
  and both work offline (BM-96)." It could add: "an end from a sender the alert is hidden from is held
  for a reviewer who may read it."
- Design 6.2, line 563: "No rule refuses: the only failures are the wire schema's. A sender without
  the key is held for a Program Admin, as any change is;" It could add H1's sentence (under "Cards",
  H1). "No rule refuses" stays true: H1 holds, it does not refuse.
- Design 6.3, line 572: "`voided` and `ended` as `set_once`; a void by anyone but the author held;"
  It could add "an end from a sender the alert is hidden from held;".
- Design 11 #28, line 760: BM-96's default "`encounters.chart`, online or offline (5.5)" could add the
  hold.
- `docs/decisions-for-review.md` line 221, BM-96's row: its Choice ("whoever charts
  (`encounters.chart`), online or offline, ending one with a reason") could take H1's sentence. Its
  "Chosen, not yet built" is for the landing to update.
- The phone's own BM-96 marker, `apps/mobile/lib/sync/entities.dart:1075`, says "as the server's
  entity says". It is still true, since the phone sends the end and the server holds it, but it could
  name the hold. `apps/mobile/lib/**` is not mine.
- PL-36's row (`docs/decisions-for-review.md` line 113) names the accept's words for a handed-over
  fault but not the reject's notice (N-1's finding, under "Open questions").

## What I could not do

Nothing in the cards was left undone.

`tools/live-sync.sh` was not run. It is not among the brief's checks, and none of its scenarios sends
an alert or uses the test server's accept.

## Checks

All at `61ac676`, the last commit with code, on the clean worktree. Logs are in `<work>/i1b-fix2/`.

| Check | Result |
|---|---|
| `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck` | exit 0 (`final-lint.log`) |
| `node tools/phi-guard.mjs` | exit 0: "1299 files clean" |
| `node tools/card-check.mjs` | exit 0: "3 cards clean" |
| `node tools/decisions-check.mjs` | exit 0: "372 markers clean, 112 naming their row and 260 by rule" |
| `git diff --check e6b6005..HEAD` | exit 0 |
| `pnpm contract:generate` | exit 0, and the tree is unchanged after it |
| `gitleaks git --redact --exit-code 1 --log-opts="e6b6005..HEAD" .` | exit 0: 3 commits, no leaks. Run again after the report's last commit. |
| DB suite: `pnpm -s --filter @sineobex/db test`, under the lock | exit 0: 28 files, 497 tests passed (`suite-db.log`) |
| API suite: `pnpm -s --filter @sineobex/api test`, under the lock | exit 0: 70 files, 2155 tests passed (`suite-api.log`) |
| Phone: `tool/format_check.sh`, `flutter analyze --fatal-infos`, `flutter test`, under the lock | each exit 0: 339 files formatted (0 changed); "No issues found!"; "+4709 ~29: All tests passed!" (`suite-phone-*.log`) |
| This unit's bites: `node tools/bites.mjs <work>/i1b-fix2/bites.json <worktree>` | exit 0: "4 bites run, 4 bite, 0 failed" (`bites-all.log`). Each test failed on an assertion. |
| I1b's alert bites: 36 ids from `<work>/i1b/bites.json` | 30 bite (`bites-i1b-alerts.log`). See below for the 6 that did not run. |
| I1b fix round's alert bites: 5 ids from `<work>/i1b-fix/bites.json` | exit 0: 5 bite (`bites-i1bfix-alerts.log`) |

**I1b's bites, re-run.** H1 changes which ends are held, so I re-ran every I1b bite on the alert entity,
its read rule, its queue rule and the test server's alert code. That is 36 from I1b's file and 5 from
its fix round's. `ap-field-alert` and `fake-alert-answer-hidden` bite on the changed twins.

Six could not run, and none is from this unit. Each was already stale at the base `e6b6005`:

- Five have old text that is gone at the base: `rv-notice-alert-none`, `fake-alert-read-hidden`,
  `fake-alert-read-version`, `fake-alert-read-created` and `fake-alert-no-patient`. I1b's fix round
  replaced that code (for example `49216d7`), and the `f2-*` and `g3-*` bites hold the rules now.
- `fake-alert-team` names a test, "another team’s member finds none of the team’s alerts", that
  `65058d2` renamed. It ran no test.

The landing's own bites file may already point these elsewhere.

`pnpm -s typecheck` tried to reach `dl.deno.land`. The proxy refused it, and the check still passed,
so nothing it needed came from there.

## Open questions

1. **N-1's reject, for PL-36.** A reject of a handed-over item whose change the chart already holds
   tells its sender the change won't reach the chart (`order_not_applied`,
   `patient_alert_not_applied`, `flag_change_not_applied`, `signoff_not_applied` or
   `correction_not_applied`), which is false (see N-1, "What the route's reject does"). Since the
   accept is refused, a reject is the only way to clear such an item. Either the reject reads the
   receipt and writes no notice for a change the chart holds, or the queue marks the item "already on
   the chart". PL-36's row names the accept's words but not this.
2. **H1: a hidden sender's second end.** `mayChange` runs before the field's class, so an end from a
   sender the alert is hidden from is held even when the alert is already ended, and a reviewer must
   accept it into history. An order's void by anyone but its author is held the same way (BM-94, the
   order twin), so I kept it. If a second end should instead go to history without review, the rule
   would have to look at whether `ended` is set. That is not built.
3. **H1: the phone's End.** The phone's registry asks only for `encounters.chart` before it sends an
   end (`apps/mobile/lib/sync/entities.dart`, `permission: (_, _) => _chart`), not the read rule. So a
   member whose role lost the key, on a phone that still holds a sensitive alert, sees the end wait
   for review. Should the phone not offer End on an alert hidden from its member? That is
   `apps/mobile/lib/**`, not mine.

I1b's open questions 2 to 4 are the coordinator's, and question 5 goes to I2's brief. This unit
changes neither.

## Lines for later briefs

- Who may end an alert is now the read rule. `patient-alert.ts` `mayChange` is `alertShown`, so a
  change to the read rule changes who may end an alert, and the test server's `_set` must follow it.
- A test that ends a sensitive alert as a sender it is hidden from gets a hold, not a take. Accept it
  as the Program Admin first, as the twins "sends an end kept in history back only as the sender may
  read the alert" now do.
- The test server's `acceptHeld` refuses a held change whose receipt is `accepted` with 409
  `already_applied`, as the route does. A phone test that hands over a taken change must expect the
  refusal.
- For I4-needs-attention: the words of `patient_alert_not_applied` are still to come. A reject of a
  handed-over alert the chart holds writes one (open question 1).
- Six of I1b's alert bites cannot run at this base (see "Checks"). Five lost their old text in I1b's
  fix round, whose `f2-*` and `g3-*` bites hold those rules now. One, `fake-alert-team`, names a test
  that `65058d2` renamed. The landing's bites file should retire or re-point them, if it has not.
