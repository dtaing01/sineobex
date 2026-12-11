# plan-p6a progress (I3, I6a, I6b, I7-server briefs)

Worktree: /home/user/sineobex/.claude/worktrees/plan-p6a, branch p6/plan-p6a, base 0d8f4e5.
Backup: claude/p6-wip-plan-p6a.

## Done
- Read kit: agent-units.md, unit-brief.md, standing-rules.md (no "The portal" section at base:
  docs-i0words.py adds it at I0-words' landing: "A portal table is a <StackedTable>" and "A line of
  typed text outside a table breaks a word only when it is longer than the line").
- Read the three own parts and the handoff README.
- Read design top, 13 whole, 4.5, 5.2, 5.6, 7, 8, 9, 10, 11, 12.
- Read cold-read-brief.md (I3 draft).

## Next
- I2 report + I2-fix report sections; reviews a/b; i0-words reports.
- Code checks for I3 (devices.ts, memberships.ts, routes/sync.ts, outings.ts, movements.ts, types.ts,
  harness.ts, push/messages.ts, 0031).
- Code checks for I6 (portal pages, actions, refusals, lib, e2e helpers).
- Write i3.md, i6a.md, i6b.md, i7-server.md; commit each; gitleaks; push.

## Dec 11, after compaction: I3 decisions settled (writing i3.md now)
- Clock: queuePush judges by the alert's opened_at (DB clock). Due = not_before <= greatest(now(), deps.now()).
  Second look = alertsListed (deps.now()). End hook: not_before = the outing's ended_at (read in SQL).
- Recording sender class in services/api/test/push-fixtures.ts (new); harness.ts only wires h.push (own commit).
- Wipe: requestWipe `for update` -> `for no key update`; token delete after audit, behind lockTeamWrites,
  in requestWipe and confirmWiped (deleted whatever the update changed). Removal: in removeMember after audit.
- Refusal not_your_device: 403, the act's tx writes only access.denied {rule, route} and commits (secondAct model).
- recipientCount on alert_opened only; alert_closed unchanged (report 9's row stale).
- alerts.ts: widen openAlertsShown/alertsListed param to structural AlertReader (TeamScope satisfies it).
- CO-19 marker in outbox.ts (recipient rule); PL-32/CO-16 in sender.ts.
- Drain: groups by (user, key), each its own tx, rows `for update skip locked`, 100 rows max, 5 attempts max.
- Phone: PushTokenSource (NoPushTokens), PushTokens service; register after first SyncDone per open;
  delete at team switch (old team, unawaited) and in SessionController.beforeSignOut hook (<=5 s) before auth.signOut.
- spec.test.ts: one case pinning the two operation ids, 204, token only in the PUT body.

## Dec 11: i3.md committed (3757c4a) and pushed to claude/p6-wip-plan-p6a
- Second pass found: push.ts tx1 also reads devices `for update` before clock_flagged audit (same
  deadlock class) -> brief has builder change both; confirmWiped accepts any status but wiped, so
  both deletes are needed (that is the reason, not re-registration); access.denied is an AUDIT
  event, not a log line; deviceId path param must be Uuid (spec.test "takes no name..."); drain must
  not take team lock (deadlock vs queue's team lock -> outbox row order); send inside group tx only
  while senders answer at once (comment for BF-11).
- Next: I6a, I6b (portal), I7-server.

## Dec 11, second compaction: writing i6a.md now
- Repo copies of reports exist at base: docs/plan/phase-6-orders-inventory-alerts/reports/{i0-words-fix,i2,i2-fix}.md -> cite by repo path.
- Bag's location id == its preset id (list gives id even before location row); team stock id null until first movement -> /inventory/team-stock word.
- Counts accept archived items (any team item preset); restock/receipt only active (item_unknown).
- markNotCarried again: writes a 0 row + event (harmless). Owner same value: nothing.
- FlagsPanel forms have no method -> with scripts off, GET with reason in URL (pre-existing; my openQuestion). I6a's fetch forms carry method="post".

## Dec 11, third compaction: i6a.md committed (d58b759) and pushed
- Corrections applied (migration 0002_identity_access, a11y sweep asserts no numbers, Home reads only
  with inventory.view, push words + "No supply items need a restock.", refusals as flag section,
  DROPPED + id_taken words, minutesAgo 0 order, Done-when first, CHW role is routes.view w/o
  inventory.view (seed!), naloxone kit hidden line for billing@, "run" wording, StockList.tsx).
- rewrap.py fixed to keep indented fences (line.lstrip()).
- Next: i6b.md (I6-review, I6-patient-banners, I6-visit-orders, I6-preset-fields, I6-e2e-chart;
  e2e/orders.spec.ts), then i7-server.md (api-test/inventory-done-when.test.ts; needs I2-done-when,
  I3-contract).

## Dec 11, fourth compaction: researching I6b at the base (no i6b.md yet)
- Found: review flags have no words in the design; phone has rules.dart enum + noticeOrderFlagged.

## Dec 11, fifth compaction: writing i6b.md (decisions in summary; checking VisitRead alerts, alert end op)

## Dec 11, sixth compaction: writing i6b.md now (re-checking a few facts, then write in one go)

## Dec 11, seventh run (new session after a stop): no i6b.md draft survived; redoing its research
- Re-read: template, agent-units, standing-rules, i6a.md whole, handoff README, design top/Status,
  13.1-13.4 (I6b cards: I6-review, I6-patient-banners, I6-visit-orders, I6-preset-fields,
  I6-e2e-chart; I7-server one R card), 5.1, 5.5, 5.6, 7, 8.
- I2 report (repo copy) I2-visit-orders, I2-chart-alerts, I2-review read; I2-fix (WORK copy) lines
  for I6 (hidden alert by day; open q 1, 2) and I7 (one clock from select now(); members A-Z; walk
  probe probes-b/rev-b-story.probe.test.ts ALIGN=1 -> 44 ok BAD 0).
- I6b facts checked (seventh run): OrdersToReview answer {orders:[{id, encounterId, patientId, itemId,
  flags[], overriddenAllergyIds|null, voided, author{userId,displayName}, orderedAt}], nextAfterId};
  query afterId; no item name (page names item from GET /v1/presets), no patient name. Logs
  order.review_viewed on every read -> Home must not read it; nav entry needed (design names none).
- Banners: chart answer has alerts/labOrders (RecordSnapshot[], optional) but NO banners. Portal
  can't import services/api. Decision: portal copy lib/banners.ts (new) held to chart-banners.json,
  as lib/dob.ts is to dob.json; answeredBy.chartBanners gains the portal file in a commit of its
  own (packages/ not I6b's; I1a's vectors, coordinator reviews). Words = I5 brief's (sibling, 3f8fbce):
  "Safety alert"/"Clinical alert"/"Alert" + alert text + "Only for staff who see sensitive details."
  on a marked one; "New test result" detail "A test result was recorded in the last 7 days.";
  lucide ShieldAlert/Stethoscope/FlaskConical/Info; BM-95 marker in Banners.tsx, Where cell.
- PatientHeader (components/PatientHeader.tsx) used only by patient page; banners go after it.
- Item edit sends {...now.body, ...fields}: must not write allergenTerms []/sensitivity none when
  stored body leaves them out (standing rule; LEFT_OUT in review.ts). recountDays on settings preset.

## Dec 11, eighth run: writing i6b.md (facts re-checked at base)
- Visit's orders: separate section "Given in this visit" (phone 8.5 does so; I4 leaves orders out of
  _snapshotRow); madeAtRows filters encounter_order; orderRows + words in lib/orders.ts (pure, no
  server-only). Row: "{name}, {plural(n, unit)}" (phone's plural: "each" kept, else +s), From {bag}
  / From team stock, Result, Lot/Expiry, flags' words, "Given past an allergy stop: {reason}" (visit
  read gives override reason, section 7), struck "Removed" / "Removed: {reason}" (reason to author
  and Program Admin only: voidReasonShown).
- Logistics (credential none, encounters.chart) -> both credential flags on Acetaminophen (OTC,
  medication, Medical); Naloxone kit v2 sensitive. Custom role team.view_audit+patients.view sees
  only Non-Medical non-sensitive orders (readsMedical false).
- Orders from a bag of the spec's own, never team stock (I6a's Done when step 1 expects team stock
  not set up; an order from team stock gives it an ID).
- Sensitivity on add: defaultValue 'none' (reversible), departs from ChoiceGroup's "none on add".
- NavLink gets optional prefetch prop; entry sets false (each read logs order.review_viewed).
- Reversals page model: API refuses typed URL; no can() gate on main read; "Opening this page is logged."
- BM-93 marker in lib/orders.ts (covers banners, item form, recount words); BM-95 in Banners.tsx
  (aligned with I5); CO-19 in ItemFields.tsx. lib/presets.ts types gain 3 optional fields.
- BM-95 Where says "not built" though I1a built banners.ts/banners.dart without marker: stale cell.

## Dec 11, ninth run: i6b.md committed (47f1a28) and pushed to claude/p6-wip-plan-p6a
- Corrections found while writing: Billing/Data READS Medical (mayViewProblems = patients.view &&
  (encounters.chart || billing.view_codes)) -> sees New test result, not the sensitive alert; CHW
  (no encounters.chart/billing codes) sees neither. orderVisibleTo needs canViewPatients (or author).
- Flag words changed: allergy_unchecked "Matched an allergy the phone didn't check"; credential flags
  "Given without a credential that charts Medical" / "... that orders medications".
- No CO-19 marker in ItemFields.tsx (comment names CO-19 + RISING_FIELDS; no Where edit). BM-95 marker
  in Banners.tsx; BM-93 in lib/orders.ts. I4 edits BM-93's cell too (wave 7): coordinator joins.
- Problem reversals' nav entry has no prefetch=false and its read logs (problem.reversals_viewed):
  e2e Home case counts both events; builder flags that entry too if it moves.
- missingPaths (all I6a's): docs/plan/phase-6-orders-inventory-alerts/reports/i6a.md,
  apps/portal/e2e/inventory.spec.ts, apps/portal/src/lib/inventory.ts,
  apps/portal/src/app/actions/inventory.ts.
- Next: i7-server.md (services/api/test/inventory-done-when.test.ts; needs I2-done-when, I3-contract).

## Dec 11, tenth run (after compaction): researching i7-server.md
- Read so far: design 10.1 (story table, five places), 13.4's I7 rows (I7-server R card, Needs
  I2-done-when, I3-contract; I7-phi-pins is a separate X card, not I7-server's).
- i7-server facts (tenth run): story = inventory-done-when.json (people by email/role/credential/
  device platform+pushToken; bag body {name,minimums:[]} + reason; item platform item.socks; outing
  made by logistics, ended by lead; patient id d06e...0001 Kestrel; encounter medical + locationText;
  order value full OrderCreate with refs; steps 1-9 with expect.api/testServer/live/screens/portal;
  neverInAuditDetails (incl "demo-push-token", "sensitive"), neverLogged).
- CLOCK TRAP: dispense dated before step 1's count is absorbed (writeMovement: count_absorbed if
  effectiveAt <= last count's effective_at) -> balance stays 1, no alert. So harness clock must be
  re-set from select now() AFTER step 1 before the phone's change (probe ALIGN set it before step 1 and
  before the dispense). Decision: set h.clock from select now() at the start of every step.
- Model reader: encounters-done-when.test.ts reads story inline with interfaces, step(n), xmin checks
  (sync_changes/audit_events/row same xid), expectAuditClean(h, neverInAuditDetails, mark), logSpy
  spy.expectClean(NEVER_LOGGED) in afterAll, setupTeam + SQL for PA's display name and credential.
- I7 brief (p6b 95e491a): phone side has one reader done_when_story.dart; I7-phi-pins
  (inventory-phi.test.ts) does NOT read the story; expects I7-server report: how it reads story,
  sets clock, story faults. So API reader inline (one file reads it), resolver for refs.
- Fixtures: sync-fixtures register() hardcodes platform android (shared; don't edit) -> local POST
  /v1/devices with story platform. addMember(h,{teamId,adminToken},email,name,role,credential).
  clinician() = addMember + FakePhone + register + send. push(h, phone, token, teamId, changes,
  {deviceTime}) defaults deviceTime h.clock.now. results(). Receipt accepted = {changeId, status,
  serverVersion: 1, hash} with no details key (details only for flags).
- presetsTeam's admin email is <slug>-admin@ -> not story's; setupTeam has admin@ + 3 extra members +
  test note types. Decision pending: build team via owner routes with exactly story's four.
- push_outbox cols: team_id,user_id,message_key,count,not_before,dedupe_key,sent_at,dropped_at,
  attempts,last_error. device_push_tokens(team_id, device_id, user_id, platform, token).

## Dec 11, eleventh run (after compaction): writing i7-server.md now
- New facts: FakePhone.change defaults deviceTime to 2026-10-20T14:50Z (must pass h.clock); owner's
  program-admins route takes credential + credentialFields (no SQL needed for PA's credential);
  end answers 200 with the outing; ended_at = deps.now() (API clock); field bundle dates by API clock.
- Story-note fault 2: "Nothing a step answers on a phone ... names the item, the bag" is false for
  step 2's field bundle (bag + outing names) and step 8's phone list (bag + item) by design: rewrite
  with the clock clause in one commit naming I2-done-when.
- Bites run the whole file (steps share state; -t would skip set-up).
- recipientCount on alert_opened = alerted.length (3), read from story.

## Dec 11, twelfth run: i7-server.md committed (bfece6f) and pushed to claude/p6-wip-plan-p6a
- All four own briefs done: i3 3757c4a, i6a d58b759, i6b 47f1a28, i7-server bfece6f. HEAD bfece6f.
- i7-server decisions (as written): clock from select now() first in beforeAll (before any token:
  RECENT_AUTH_MINUTES 15 in auth/context.ts refuses a token minted at the harness's 2026-10-20) and
  at every step's start; never advance, never new Date(). "today" = dayOf(h) once at step 2. Reader
  inline + typed, step(n), one resolve (platform by originKey in field user's GET /v1/presets; bag
  location id = preset id; teamStock by SQL after step 1). Act ids randomUUID for count, receipt,
  outing, end, restock (not the preset create). Team via owner routes with exactly the story's four
  (PA appointed with credential + credentialFields; userIdOf-style SQL by email; others addMember).
  Patient by createPatient (PA author). Mark after team/people/patient, before phones and tokens.
  Phones: own POST /v1/devices with story platform; PUT push-token {platform, token} from
  device.platform/device.pushToken, 204, via h.request. as(who, method, path, json?) mints per call.
  Step 3 deviceTime h.clock.now; order value drops `by`, adds encounterId + itemVersion. Step 4
  receipt = taken; hash vs sync_changes; h.push counted by token, platform checked. Step 5 extras:
  no count_absorbed; xmin one across stock_alerts, sync_changes, encounter_orders, stock_movements,
  alert_opened event; recipientCount = alerted.length. Step 6 outbox rows per the story's words.
  Step 8: lead's empty push drains; phone rows no balance/outing; pushMessage name parsed by regex.
  Step 9: pair_id, closed_by = restock_in; Logistics' empty push; h.push length unchanged.
  Scans: expectAuditClean + usualArea/locationText/bag reason; spy.expectClean + descriptor, outing
  name, usualArea. Ten bites, whole file each.
- Bite 2 (hold made 'shown') fails at step 6 (portal), not step 4: I3's drain second look holds a
  person on a run (onRun) whatever queuePush decided.
- Note fixes in the brief: clock clause + phone sentence (new words: no one on the run is shown or
  pushed the alert while under way; bundle names bags and outing, items by ID + inStock; phone
  alerts name bag + item with no balance; no audit event holds the words of item/bag/outing/patient).
- Facts: .prettierignore skips *.md and packages/contract/test-vectors (format:check checks neither);
  rewrap.py mangles markdown tables (use sub-lists); awk length counts bytes, use python for chars;
  standing-rules "Time" (line 83) reconciled: walk types no date, builds all from h.clock.
- fill-brief --paths-at flags 7 paths, all other units' files (X makes it): reports/i3.md,
  push-drain.test.ts, inventory-phi.test.ts, push-fixtures.ts, apps/portal/e2e/inventory.spec.ts,
  push/outbox.ts, push/drain.ts. phi-guard and card-check exit 0; gitleaks 0.
- Open: I7's brief (p6b) says I7-server's clock is set "before step 1"; align when both land.
