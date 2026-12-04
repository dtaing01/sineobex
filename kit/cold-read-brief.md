# I3's brief, drafted ahead (cold-read draft)

The unit's own part of I3's brief (push), for wave 6, written from the design's rows alone: the
repository at its current base has none of I1a, I1b or I2 (no `services/api/src/inventory/`, no
`services/api/src/push/`, no `routes/inventory.ts`), so every signature below marked RE-READ is
the design's word, not the code's. Its brief is the standing part of
`docs/plan/templates/unit-brief.md`, filled, followed by everything below the line. Placeholders
left: `{{WORK}}`, `{{LOCK}}`, `{{CHECKOUT}}`, `{{WT}}`, `{{BASE}}`, `{{BASE_DESC}}`, `{{TRAILER}}` (the
standing part's; `{{BASE}}` is I2's landing head, not yet known). Before the unit starts, the
coordinator re-reads it against I1b's and I2's reports (`{{WORK}}/reports/i1b.md`,
`{{WORK}}/reports/i2.md`, I2's reviews) and what landed.

Wave 6 pairs this unit with I6a (the portal). Each touches none of the other's files.

---

## Your unit: I3, push (section 13.4, "I3 Push"; design sections 4.5, 5.6, 7 (the token routes and "Push: built now"), 9 (the push sentences), 10.2's rows on push, 12 risk 9)

You build the push plumbing and nothing that sends for real: the token routes and a token's going,
the `PushSender` interface whose default sends nothing, the outbox's `queuePush`, the drain that
asks again before it sends, and the phone's empty `PushTokenSource`. The real sender, the phone's
plugin and its permission prompt and a scheduled drain wait for accounts (BF-11) and counsel
(CO-16): you build none of them (7, "Waits for accounts"). Your base has I1a (migration 0031: the
two tables, `push_outbox_dedupe_key_check` and the `last_error` code list; `push/messages.ts` and
`push-messages.json`: the fixed sentences), I1b (`inventory/movements.ts`, the one writer of
movements, where a stock alert opens) and I2 (the routes, `inventory/outings.ts`, `alerts.ts`
and `alertVisibleTo`'s use, the contract). You call them. You edit two of their files in one place
each (`movements.ts`, `outings.ts`: one `queuePush` call), as 13.2 orders.

Beside you runs I6a on the portal (`apps/portal/**` only). You touch no portal file.

Read, in this order:
- The design: top matter and Status; 4.5 (both tables; a token's device is a composite key through
  `devices_team_id_key`); 5.6 whole (who is pushed, when held, the drain's second look); 7's two
  rows for `PUT` and `DELETE /v1/devices/{deviceId}/push-token` and the paragraph "Push: built
  now"; 9's last bullet (the sentences) and its table's `push.token_*` row; 10.1 steps 4, 6, 8
  and 9 (what the recording sender must show); 10.2's rows "Push tokens go with their person",
  "Row-level security is the second line" and "No patient detail in a push"; 11's rows PL-32,
  CO-16, PL-33; 12 risks 9 and 14; 13.1 to 13.3; 13.4's I3 table.
- The recipes: `docs/plan/patterns/api-route.md`, `permission-check.md`, `audit-event.md`,
  `contract.md`, `phone-domain.md`.
- Models already on the branch: the token-like online write with a team lock first and the device
  guard: `services/api/src/routes/devices.ts` and `services/api/src/sync/devices.ts`
  (`requestWipe` at about line 472, `confirmWiped` at about 393); a removal:
  `services/api/src/services/memberships.ts` (`removeMember`, about 337); a post-commit hook that
  must never fail its request: look at how `routes/sync.ts` ends a push (RE-READ: the design says
  `routes/sync.ts` gains `drainPush` "after a push commits"); the bypass scope for another team's
  rows: `services/api/test/bypass-scope.ts`.
- Reports and reviews, by path: I1a's `{{WORK}}/reports/i1a.md`, `i1a-fix.md` (the outbox columns
  and the constraint names as built), I1b's `{{WORK}}/reports/i1b.md` ("Signatures", where
  `writeMovement` opens an alert and what it returns), I2's `{{WORK}}/reports/i2.md` ("Signatures
  others call": `alertVisibleTo`'s callers, the outing's end). Where they and the code at your
  base differ, the code wins, then the reports.

### The cards, in the order of their Needs

1. **I3-tests** (X): `services/api/test/push-{tokens,sender,outbox,drain}.test.ts` and
   `apps/mobile/test/push/push_tokens_test.dart`, written before the code they hold. Beyond the
   design's words, they hold:
   - `push-tokens`: registering a token deletes the team's other rows that hold it (a second
     person on the phone); a wipe request, the wipe's confirmation, a member's removal each delete
     the token(s) in their own transaction (force the later write to fail and see the token
     stay); `not_your_device` for another member's device and for a device that is not active;
     the audit event carries `deviceId` and `platform`, never the token; another team's device is
     absent on the bypass scope.
   - `push-sender`: the default does nothing and `Deps` built by hand without `push` still
     works (`bypass-scope.ts`, `presets-store.test.ts` build `Deps`); the recording sender keeps
     `(token, platform, {title, body})` and nothing else.
   - `push-outbox`: one row per team, recipient, sentence and hour (a burst is one row, one
     person on two teams is two rows in the same hour); `dedupe_key` is
     `<userId>:<messageKey>:<YYYY-MM-DDTHH>` in UTC (standing rules); `not_before` is the end of
     the recipient's outing's window when held, now otherwise; the row is written in the opening
     movement's transaction and not at all when the movement rolls back; no column can hold a
     name, an item or text (the column-list pin; migration 0031 already refuses others).
   - `push-drain`: asks `alertVisibleTo` again; sends each due row's sentence with the count it
     works out then; one push per recipient and sentence, only to an active device of an active
     member; leaves a row whose recipient is on a run; drops a row with nothing left or whose
     recipient no longer holds the key (a role lowered before the drain); a sender that throws
     leaves `attempts` and a `last_error` code from the fixed list, and the sync request still
     answers; the 10.1 story's steps 4, 6, 8 and 9 on the recording sender.
   - `push_tokens_test.dart`: the empty source registers nothing; the token is deleted at every
     sign-out, Log out anyway included, and at a team switch, through `DELETE` when online;
     offline, the next sign-in registers it under the new person; nothing is stored in browser
     storage or logged.
2. **I3-tokens** (X): `services/api/src/routes/push.ts`, `services/api/src/push/tokens.ts`,
   `services/api/src/app.ts` (after I2-review's line), `services/api/src/sync/devices.ts`,
   `services/api/src/services/memberships.ts`. `PUT` and `DELETE /v1/devices/{deviceId}/push-token`
   (the signed-in user's own active device; `{platform, token}`; 204; `not_your_device`; events
   `push.token_registered` and `.token_removed`). Existing permission keys only: the key is "the
   caller's own device", not a new permission (`permission-check.md`). The team lock first, the
   write and its audit in one transaction. Drop the device's token in `requestWipe`'s and
   `confirmWiped`'s transactions and a removed member's tokens in `removeMember`'s: section 7
   names both wipe points, 13.4's row names only `requestWipe`; build both (see Questions).
3. **I3-sender** (T): `services/api/src/types.ts` (`PushSender`, optional `push?` in `Deps`),
   `services/api/src/push/sender.ts` (the empty sender, the default, and the recording sender:
   `PLAN-OPEN (PL-32)`, `PLAN-OPEN (CO-16)`). The recording sender needs `services/api/test/harness.ts`
   to build it: that file is the coordinator's. Your commit changes it only to wire the recording
   sender into `h.push` (a few lines), and says so in the report for the coordinator to take or
   rewrite.
4. **I3-outbox** (X): `services/api/src/push/outbox.ts` (`queuePush`), one call in
   `services/api/src/inventory/movements.ts` (where an alert opens: for each person the phone
   surface gives `shown` or `held`) and one in `services/api/src/inventory/outings.ts` (an outing
   ending makes its members' held rows due: `not_before` moves to now). One row a statement
   (standing rules). `ON CONFLICT (team_id, dedupe_key) DO NOTHING` is right here (that table's
   key names the team); the standing rule against `on conflict (id)` is about the id key only.
5. **I3-drain** (X): `services/api/src/push/drain.ts`, `services/api/src/routes/sync.ts` (after a
   push commits; a throw in it is caught, logged without a patient or token, and never changes
   the request's answer; it runs outside the sync transaction). The second look is the same
   function the portal and phone read (`alertVisibleTo`, 5.6), never a copy of it. No scheduled
   job exists (PL-33): nothing but a sync request drains.
6. **I3-permissions** (R): `services/api/test/permissions.test.ts`, a `ROUTES` row for each
   token route, after I2's rows; `not_your_device` refused for a member of the same team on
   another's device.
7. **I3-contract** (R): `pnpm contract:generate` as the last commit, on top of I2's regenerated
   files; commit what it changes; `packages/contract/test/spec.test.ts` needs nothing new unless a
   query is added (it should not be: the token travels in the body, never a URL).
8. **I3-phone** (X): `apps/mobile/lib/push/push_tokens.dart` (`PushTokenSource`, an empty
   implementation, a service that registers and removes), `apps/mobile/lib/app_providers.dart`
   (provider; registered after sign-in), `apps/mobile/lib/auth/session_controller.dart` (the
   token deleted at every sign-out, Log out anyway included; it never blocks or delays a
   sign-out, and never deletes unsynced data), `apps/mobile/lib/sync/sync_controller.dart` (at a
   team switch). Level X: the strongest model's second review applies.

**Land together:** none of your cards is a sync rule, so no fake change is required
(`services/api/src/sync/**` is touched only in `devices.ts`: a phone cannot see a token's going
through the sync routes, so `fake_server.dart` needs none). Say so in the report. If the code at
your base shows a phone can see it (a changed receipt or wipe answer), the fake changes in the
same commit (plan risk 7).

### What earlier units left for your cards (RE-READ each at your base)

- I1a: `push_outbox` and `device_push_tokens` (migration 0031), `devices_team_id_key` (0027),
  `pushMessage(key, count)` and the fixed list (`push/messages.ts`; `push-messages.json`);
  `alertVisibleTo`, `outingUnderway`, `OUTING_WINDOW_HOURS` (`inventory/rules.ts`).
- I1b: `writeMovement(tx, audit, input)`: the one place an alert opens or closes; its result
  tells which alerts opened (RE-READ for the field you need). You add one call, not a second
  writer.
- I2: `outings.ts` end route; `alerts.ts`' read function; the contract's state.
- Rules that bind every file you touch: team in your own SQL with a bypass case; no words in an
  outbox row, a log or a push; one row a statement; instants to the millisecond; no real clock
  in a test (`h.clock`) (standing rules).

### Rules for this unit

- **A token is a secret of the person's device**: it never appears in a log line, an audit event,
  a URL, a notice or a test's snapshot; the audit event names `deviceId` and `platform` only.
  Reason: it is a credential to push to a person's phone.
- **A drain never fails a sync and never runs inside its transaction.** Reason: a rejected push
  must never stop a phone's queue (CLAUDE.md).
- **Existing permission keys only.** Reason: the PRD allows no new key in the MVP.
- **Nothing that sends for real.** No provider SDK, no network call, no dependency added to
  `package.json` or `pubspec.yaml`. Reason: CO-16 and BF-11 wait on people.

### Files

**Yours:** `services/api/src/routes/push.ts` and `services/api/src/push/{tokens,sender,outbox,drain}.ts`
(new); `services/api/src/app.ts`; `services/api/src/types.ts`; `services/api/src/sync/devices.ts`
(`requestWipe`, `confirmWiped`); `services/api/src/services/memberships.ts`;
`services/api/src/routes/sync.ts`; one call each in `services/api/src/inventory/{movements,outings}.ts`;
the four API test files; `services/api/test/permissions.test.ts`; the generated contract;
`apps/mobile/lib/push/push_tokens.dart`, `apps/mobile/lib/app_providers.dart`,
`apps/mobile/lib/auth/session_controller.dart`, `apps/mobile/lib/sync/sync_controller.dart`,
`apps/mobile/test/push/push_tokens_test.dart`; `docs/decisions-for-review.md` Where cells only.

**Not yours:** `services/api/src/push/messages.ts` and the rest of I1a/I1b/I2 (call, never
change; a fault goes in your report with a probe); `apps/portal/**` (I6a); `.github/**`, `tools/**`;
`apps/mobile/test/sync/fake_server.dart`; the shared helpers (`services/api/test/harness.ts`: see
card 3; `bypass-scope.ts`, `app_harness.dart`, `scripted_api.dart`); every other document.

### Whole suites at the end, under the lock

- `pnpm -s --filter @sineobex/db test`, `pnpm -s --filter @sineobex/api test`,
  `pnpm -s --filter @sineobex/contract test`
- `(cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test)`
- `flock {{LOCK}} env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/live-sync.sh`
- `pnpm -s typecheck` (the portal reads the contract; report a break, do not fix it)

### Report additions

The push outbox's exact columns and constraint names as you used them; which alert-opening
return value `queuePush` read; every bite (token key, team lock, audit event, second look, dedupe,
role lowered before drain, drain never failing a sync, token deleted at wipe, removal and
sign-out); whether a phone can see any of your sync-file edits.

### Questions for the coordinator (draft-time; settle before the unit starts)

1. 13.4's I3-tokens row says a wipe drops the token in `requestWipe`; section 7 says "requestWipe's
   and the wipe confirmation's". This draft builds both. Confirm.
2. `harness.ts` is the coordinator's, yet the recording sender must be built there. This draft lets
   the builder wire it in its own worktree and flags it. Confirm or give the builder a
   pre-made harness commit.
3. "Ending an outing makes its members' held pushes due" does not say how: this draft moves
   `not_before` to now on the members' unsent rows in the end route's transaction. Confirm.
4. I2's `outings.ts` end route left "a comment where it goes": confirm the comment is at the base.
