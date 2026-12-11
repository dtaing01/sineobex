# Cold read of I3, I6a, I6b and I7-server's briefs (plan-p6a)

Worktree /home/user/sineobex/.claude/worktrees/plan-p6a, branch p6/plan-p6a, base 0d8f4e5.
Briefs as drafted: i3.md (3757c4a), i6a.md (d58b759), i6b.md (47f1a28), i7-server.md (bfece6f).

## Progress
- (Dec 11) started the cold read: reading the kit.
- (Dec 11) I3 done: findings 1-9, fixed in be6c42b, pushed. Next: I6a.
- (Dec 11) I6a done: findings 1-13, fixed in e058fdb, pushed. Next: I6b.
- (Dec 11) I6b done: findings 1-10, fixed in c8d04f8, pushed. Next: I7-server.
- (Dec 11) I7-server done: findings 1-4, fixed in 3959461, pushed. Next: the drafter's
  questions, phi-guard and card-check, the structured output.

## Findings

Each: brief; what was wrong; what a builder would have done; the fix (commit).

### I3 (`units/i3.md`): all nine fixed in be6c42b (fill-brief: no missing path)

Checked and holding (no change): every path the unit part names at 0d8f4e5; 0031's tables, keys,
checks and policies; `pushMessage`'s `RangeError`s; `followBalance`'s insert and the two events'
details; `endOuting` and I2's comment; `onRunNow`, `openAlertsShown` (reads only `team.teamId`,
`principal.userId`, `deps.now()` and `can`) and `alertsListed` (`{onRun, rows}`); `requestWipe`'s
`for update` and `confirmWiped`; push.ts's first transaction; `removeMember` and its two callers;
`lockTeamWrites`; `Deps` and its three hand builds; the harness (`request` takes any method; no
push); `logSpy`, `withAuditRefused`, `dispensed`; the lock-first test; `sync-concurrency.test.ts`;
`checksMembership` (GET only) and the phase 6 describe; spec.test.ts's path case; dart.ts's
`Future<void>`; transport.dart's 204; the phone's `syncNow`, `_onSession`, `signOut` (tokens cleared
at a lock, so a lock-screen sign-out has none), `endAfterWipe`, `_AfterClear` twice, `Uplink`; the
test server's header (no push, no alert events) and catch-all 404; the reports' sections the brief
cites (i2.md "I2-outings", "I2-alerts", "For other units and the coordinator"; i2-fix.md
"Signatures and shared files another unit could meet", "Lines for later units' briefs"; i1a-fix.md
F5 and "Lines for later units' cards"); decisions rows PL-32, PL-33 and CO-16 ("not built, so no
marker yet") and CO-19; card order, levels and Needs against 13.4; the wave (6, beside I6a, portal
only) against 13.1. `confirmWiped`'s and `requestWipe`'s updates name no team, but I0-sweep's report
judged both (a signed phone's own row; a write by the ID of a row read under the team), so the brief
rightly leaves them. The demo seed opens no alert (it stops where a line would), so the queue's call
in `followBalance` never runs at seeding.

1. **The recording sender's place contradicts 13.4 and section 7, and the brief named neither.**
   Card 3 puts the recording sender in `push-fixtures.ts` and names only 13.2's line as stale. The
   unit part tells the builder to read 13.4's I3 table, whose I3-sender row puts "the recording one"
   in `api/push/sender.ts`, and section 7 puts it in `harness.ts`; the reason for the brief's choice
   was in the preamble, which `fill-brief` does not send. A builder could have built a recording
   sender in the API's source as 13.4 says, beside the test's. Also new: `harness.ts` will import
   `push-fixtures.ts`, so a value imported back from `harness.ts` makes a module cycle. Fix: card 3
   names both lines and the reason, says `push-fixtures.ts` takes only types from `harness.ts`, and
   the Report lists 13.4's and 7's lines as stale.
2. **The `not_your_device` event's shape contradicted its own model.** Card 2 said "write it as
   `secondAct` does" and then `access.denied {rule: 'not_your_device', route}`. `secondAct`, and every
   refusal about the caller found in a transaction (`not_a_member`, `cannot_read`,
   `cannot_see_red_flags`, the queues'), writes `{reason, route}`; `rule` is `requireRule`'s, a rule
   over keys (`hasFieldAccess`), and the platform chain's (`logTeamRefusal`). A builder would have
   followed one or the other, and I3-permissions' expectation with it. Fix: `{reason:
   'not_your_device', route}` in cards 2 and 6, with the reason.
3. **A removal that commits while a token `PUT` waits for the lock had no stated answer.** Card 2
   re-reads the membership and user under the lock, but named only `not_your_device` for a phone that
   is not the caller's. A builder would have guessed the code, and no test held that the `PUT` writes
   no row back after the removal deleted the person's tokens. Fix: such a caller is refused
   `not_a_member`, logged `{reason: 'not_a_member', route}`, as `secondAct` refuses it, before the
   phone is read; a case holds it with the lock held from a second connection; the Report's bites
   name it.
4. **The drain's reader, its transaction and the queue's read of the members were not pointed to.**
   "With their role's permissions as they are now" named no reader and no model, the object passed
   to the widened `alertsListed` was not spelled out, and nothing said which context each group's
   transaction opens with. A builder would have looked for a helper that does not exist or built a
   `TeamScope` (which the brief forbids) or opened a transaction with no team. Fix: card 4 points to
   `callerNow` in `services/api/src/encounters/cosign.ts` (the membership by team joined to its role,
   `permissions` filtered by `isPermission`) and `access` in `devices.ts` (the user's status) for the
   read of every member; card 5 reuses it, spells the reader out and opens each group as
   `deps.db.tx({ teamId })`, with why.
5. **Two places worked out a run's end, with nothing tying them.** The queue (held `not_before`) and
   the drain (the wait on a run) each need the latest window end among a person's outings under way;
   `onRunNow` answers only a boolean and its `WINDOW_DAYS_BACK` is private. A builder would have
   written the read twice. Fix: one function in `outbox.ts` that both call.
6. **`send` in `inventory-fixtures.ts` takes no `PUT` or `DELETE`.** The token routes' tests need
   both, and the helper is I2's. A builder would have widened I2's helper. Fix: card 2's test bullet
   says to call them with `h.request` or a helper in `push-fixtures.ts`, and leave `send` alone.
7. **The sign-out hook wired eagerly is a provider cycle.** `syncControllerProvider` watches
   `sessionProvider`, and `sessionProvider` reaches the sync controller only through
   `DeferredLocalData(() => ref.read(...))`. A builder reading the sync controller while the session
   controller is built would have made a cycle. Fix: card 8 says to wire the hook the same way, read
   when called.
8. **The phone's two calls lacked their guards.** The `PUT` after `SyncDone` named no check that the
   engine is still the open one (a sync that ends after a team switch would register the token in
   the team just left, after its `DELETE`), and the switch's `DELETE` had no stated condition beside
   "with `NoPushTokens` neither call". Fix: the `PUT` only for the engine still open
   (`identical(engine, _engine)`, as `syncNow` checks after its await); the `DELETE` whenever the
   source gives a token, whether or not this open's `PUT` went through.
9. **The generated body's platform is its own enum.** The phone holds `RegisterDevicePlatform`; the
   `PUT`'s body gets a class and enum of its own, named from its schema or, unnamed, from the
   operation. Fix: card 2 names the body's schema `RegisterPushToken` (as `RegisterDevice` is named in
   `services/api/src/sync/schemas.ts`), and card 8 maps the platform by name.

### I6a (`units/i6a.md`): all thirteen fixed in e058fdb (fill-brief: no missing path)

Checked and holding (no change): every model path and function the unit part names at 0d8f4e5
(the encounter page's `UUID.test` and `notFound`; `decideReview`; `ActionState`, `formValues`;
presets-bags.test.ts's mocks and `run`; the flags route, `changeFlag`, `flagChangeRequest`,
`flagAnswer`; FlagsPanel's `post`, `DROPPED`, `leave`, `flagAnswerOf`, `checkFlagForm`; the form
pieces and `ReasonBox`; refusals.ts's flag section and `REASON_PROBLEM`; ItemList.tsx,
AuditSearch.tsx, the devices page, `longPhones`; phone-records.ts; the encounters case); the e2e
helpers it names; a11y.spec.ts's list, `patientScreens` and `PHASE_4_SCREENS`; layout.tsx's order;
Home's `px-cards`, `waitingText` and `/v1/me/counts`; the contract's InventoryLocation,
LocationStock, SupplyLog, Outings and StockAlerts against "What earlier units left"; every
operation ID and request body; each refusal code and its words; `namedLocation`,
`orderLinesRead`; the standard roles and the seeded CHW; BM-93's Where cell and BM-97's form;
decisions-check's four failures; I0-words-fix's report sections; `firstGuess`, `WHOLE_VALUE`,
`BREAKS_ANYWHERE`; 13.4's I6 rows, 8's table, 5.2 and 5.6 against the brief's departures; the
vectors' names and portal expectations. The Add a bag form starts from the team's template for
new bags, which is empty on the demo team (platform.json) and which presets-pages.spec.ts puts
back after its case, and the demo team's minimums are off (`bagMinimumsOn` false; a line's
`minimum` is null then), so step 1's bag has no minimum and opens no second alert: no change.
Only the Supply log's read writes an event (`inventory.log_viewed`, reads.ts 394).

1. **Server actions cannot say `forbidden` in words.** Card 2 lists `forbidden` "in words for its
   act" for every act. Every portal action calls the API through `unwrap`, whose
   `refusalRedirect` sends a 403 to `/home?denied=1` before any `PortalApiError` reaches the
   action; only a route handler that reads the answer itself (the flags route's `flagAnswer`)
   says a 403 in words. A builder would have written and tested sentences no action can show, or
   bypassed `unwrap` to show them. Fix: actions call `unwrap` as every action does; `forbidden`
   has words only for Restock and Receive, the route handler's acts.
2. **No unit test for what RestockForm decides in the browser.** Card 3 lists no test of the
   form's own reading of the route's answer or its check before sending, and Files had no room
   for one; its model, FlagsPanel.tsx, exports `flagAnswerOf` and `checkFlagForm` for
   `FlagsPanel.test.ts`. A builder would have left the dropped-connection rule to the end-to-end
   case alone, or put the line order and pre-fill in the client. Fix: `RestockForm.test.ts` (new)
   on that model; the lines' order and pre-fill are worked out on the page by a function in
   `lib/inventory.ts`, tested in `inventory.test.ts`.
3. **The Supply log's links prefetched a read that logs.** Its read writes `inventory.log_viewed`
   when a page shows a visit; the portal turns prefetch off on every link to a page whose read
   logs (the Reviews page's own paging links among them). The brief asked it only of the visit
   link. Fix: Inventory's Supply log link and "Older lines" carry `prefetch={false}`; card 5 also
   says `patient-links.test.ts` already fails a visit link without it.
4. **What a page does without its key was not said.** Card 1 said a page checks `can()` "before a
   read it may not make", but not where it then sends the reader; card 8 expects `/inventory` to
   end at `/home?denied=1` for the CHW. The portal has two models: the Patients page redirects
   itself, the preset pages let the API refuse and log the typed address (presets.spec.ts step
   5). Fix: the Patients page's model by name, with the reason, and the CHW case checks that no
   new `access.denied` is logged, read as presets.spec.ts's `auditOf` reads it.
5. **Change owner's "role with `team.manage_presets` alone" cannot open the page.** The location
   page needs `inventory.view`, so a custom role holding only `team.manage_presets` is sent to
   Home and never sees the owner. A builder would have made that role and found the case
   impossible. Fix: the role holds `inventory.view` and `team.manage_presets`, and neither
   `team.manage_users` nor `routes.manage`; put back in a `finally`.
6. **A case tagged `@responsive` runs twice on one database.** The narrow project greps
   `@responsive`; the Done when's bag name would be taken (409 `name_taken`) and team stock set
   up on the second run. Nothing in the brief said not to tag, and encounters.spec.ts's long-word
   case is tagged. Fix: tag no case, as phones.spec.ts (the model) tags none; each case sets 320
   px itself.
7. **Names a case makes were fixed.** A preset's name is its kind's once; a bag named
   `LONG.oneWord` or an item named `LONG.medicine` collides with a rerun or another spec's. Fix:
   every bag and item but the Done when's takes `newSurname()`, a long word keeping its length as
   `draftNote` in encounters.spec.ts does; `customRole` reuses a role found by name, so the
   spec's role takes a name of its own.
8. **The dropped answer could be aborted before it reached the API.** "`page.route` aborting the
   first post" saves nothing, so the `id_taken` case after a change could not happen. Fix: the
   flags case's model, `await r.fetch()` then `r.abort('connectionreset')`, with the reason.
9. **Which lines offer Not carried was ambiguous.** "A line the location holds a balance of"
   reads as a balance other than 0, which would hide it on a carried line at 0, the line most
   often taken off. `stockAt` lists only lines with a balance row, and the API answers 404 only
   for an item never held. Fix: every listed line; on a line already not carried it takes what is
   held or owed to 0; `count_out_of_range` beyond 9,999.
10. **End's forms and its lead check.** `ActionForm`'s `id` is required and prefixes its fields'
    ids, so one `id` for every run's End form repeats ids on the page (axe fails). And the lead
    check named no fields. Fix: `id` `end-` and the run's ID; the lead is `outing.lead.userId`
    equal to `me.user.id` from `currentUser()`.
11. **Step 3's order would be sent without its visit.** `OrderCreate` requires `encounterId` (and
    `itemVersion`); the vectors' `order` leaves both out, and "the rest null" would null the
    visit. Fix: each field named, the visit's ID among them.
12. **"The five addresses" were not named.** Six pages exist (a bag's needs an ID). Fix: the five
    named: `/inventory`, `/inventory/team-stock`, `/inventory/log`, `/inventory/outings`,
    `/inventory/alerts`.
13. **The log's note and its rows' keys.** "A count's note" would leave out Not carried's reason,
    which `note` also carries; a hidden line's `id` is null, so rows keyed by `id` repeat a key.
    Fix: the note is a correction's or a Not carried's reason; rows are keyed by their place.

### I6b (`units/i6b.md`): all ten fixed in c8d04f8 (fill-brief: only I6a's four paths missing)

Checked and holding: card 1's route, page size, event and `REVIEW_FLAGS` order, `afterId`,
`Schemas['OrdersToReview']`, the Problem reversals model, `formatDateTime`, `can`, `NavLink` used by
`layout.tsx` alone, BM-93's Where cell as I6a's brief leaves it; card 2's BM-95 cell text, the
vectors' `answeredBy` and both readers' checks, `bannersOf`, the `dob.test.ts` and
`PatientHeader.test.ts` models, the four lucide icons and the eight colour tokens, `BREAKS_ANYWHERE`,
the patient page's `<PatientHeader>` then "This chart"; card 3's `madeAtText`, `madeAtRows`, the
describe "the records made at a visit", `styles.plain`, `formatDay`, `plural`; card 4's `AddItem`
and `EditItem` (the check box "Capture lot and expiry" is drawn in `ItemsView.tsx` and
`ItemView.tsx`, so "after" it is placement, right), `itemSummary`, `CONTEXT`, `typedFields`, both
actions, `TextList`, `ChoiceGroup`'s comment, `FixedFact`, `ReasonBox`, `FIELD_LABELS`,
`SENSITIVITIES`, `RISING_FIELDS`, the three fields optional with no default in the schema,
`ItemBody`, `SettingsBody`, `wholeNumber`, `readTexts`, `Reminders`, `saveSettings`'s merge,
`DaysField`'s props, `no_change`'s words; card 5's helpers, the seeded members and their keys, who
sees which order, banner and void reason (worked through `orderVisibleTo`, `patientAlertShown` and
`mayViewProblems`), the limits (Name 80, Text200, SyncReason 3 to 300), the bite script's usage.
The page's unchecked read (Problem reversals' model) differs from I6a's check-first pages on
purpose; finding 10 makes the rules say so.

1. **Only one other logged entry was counted, and by the wrong model.** The Home case counted
   `order.review_viewed` and `problem.reversals_viewed` "as `audited` counts", which filters by
   patient: a read naming none of the spec's patients is never counted, so the check could pass
   while Home logged reads. And eight entries at the base lead to a page whose read logs as it loads
   (Reviews, both queues, Notes not complete, Duplicates, Merges, Problem reversals, Quarantine),
   none flagged; the rules section asked every such entry to carry `prefetch={false}`, card 1 only
   the new one. If Next prefetches no page segment (no `loading.tsx` anywhere; every page reads the
   session), the e2e case can't bite and the flag's rule has no test. Builder would have: flagged
   one entry, counted two events by patient, and reported a rule with no biting test. Fix: card 1
   flags all nine in a commit of its own and holds them with a source check,
   `apps/portal/src/lib/nav-prefetch.test.ts` (new), on `patient-links.test.ts`'s model; the Home
   case searches by actor and `from`, no patient (`auditOf`'s model), for all nine events. Answers
   the drafter's question 7.
2. **Names fixed, and `@responsive` left open.** The `beforeAll`'s bag and item, the item form's
   items and the long-words presets had no names given; a preset's name is its kind's once
   (`name_taken`), and a case tagged `@responsive` (encounters.spec.ts tags 16) makes the narrow
   project run the `beforeAll` again. Builder would have: tagged a case as other specs do and failed
   on 409 in the narrow project. Fix: every bag and item takes this run's `newSurname()`, the role a
   name of its own; tag no case, as phones.spec.ts. The Zorblat item's category is named: the team's
   Supplies, `medical: false`.
3. **"Long words" was one ambiguous paragraph.** It did not say whether the two sets share a case,
   whose patient, visit and orders carry the words, or how an override's reason reaches a page.
   Adding a long alert to the `beforeAll`'s patient would break the banners case's count of four; a
   41-letter patient name would fail the patient page's reflow on I0-words' open question 3, not
   I6b's. Fix: two cases on `longPhones`' model, each with its own patient (an ordinary name),
   allergy, visit, alert, bag, item and one overridden order; each set's values named; card 3's
   `BREAKS_ANYWHERE` covers an item's and a bag's name too.
4. **The custom role's member and restore were left to guess.** "A seeded member who made none of
   the spec's orders, put back in a `finally`" named neither, nor the role key to put back. Fix: the
   resident, back to `healthcare_staff`, as presets-pages.spec.ts does; the role named "Orders review
   (demo)".
5. **The vectors' note would have said the portal gives every answer.** The note says `answeredBy`
   names "the files that must give every answer"; appending the portal's copy, which answers
   `chartBanners` alone, makes it false. Fix: the sentence's new words given in full.
6. **A consent banner the portal doesn't have.** "The banner about being unable to consent (phase
   3) stays where it is" is the phone's ("Consent not recorded yet. Ask at the next visit."); the
   portal has a Consent section with "Unable to consent yet". Builder would have: hunted for it, or
   drawn one. Fix: say so; the strip draws only `chartBanners`' answer.
7. **Who is shown a void's reason.** `voidReasonShown` is a field `orderVisibleTo` answers, and the
   Program Admin is recognised by `team.manage_users` (`read-rules.ts`). And "the resident sees
   'Removed' alone" read as the resident seeing nothing else. Fix: both said exactly.
8. **I0-words' open questions and the table roles never reached the builder.** Only the preamble,
   which is not sent, named the landing notes. Fix: a rule, as I6a's brief has: report questions 1
   to 3 as met, fix none; the table roles are `StackedTable.tsx`'s; report whether Chromium reads
   Orders to review, stacked, as a table. The report asks for both.
9. **The tokens' file.** They are set per theme in `apps/portal/src/styles/tokens.css`, which
   `globals.css` imports and copies for the system's dark preference. Fix: named.
10. **The rules contradicted card 1 on `can()`.** "A page checks `can()` before a link or a read the
    API would refuse" asks a check before the list read, which card 1 forbids. Builder would have:
    followed one and broken the other's test. Fix: `can()` before a link only; the page's own read
    unchecked, and why it differs from I6a's pages.

### I7-server (`units/i7-server.md`): all four fixed in 3959461 (fill-brief: seven paths missing, each made by an earlier unit)

Checked and holding (no change): every route, status and answer shape the steps use at 0d8f4e5
(counts, receipts and restocks 200; outings 201 with `Outing`; end 200 with `EndOutingBody {id}`,
which `routes.view` allows the outing's own lead; the field bundle; `{onRun, alerts}` with `balance`
and `outing` on the portal only; `stockAlerts` from `alertsListed(tx, scope, 'phone')`); the roles
(0002: the lead and the field user hold `routes.view` and `inventory.view`, Logistics
`routes.manage` and `inventory.manage`, so all four read the portal surface and Logistics makes the
outing and the restock); the events and their details (`inventory.alert_opened` and
`inventory.alert_closed` carry `{alertId, kind, balance}`, no words); `createPatient` and
`NewPatient`; `createHarness({log})`; the owner routes and `AppointAdmin`'s credential fields;
`GET /v1/presets` carries `originKey`, and the platform's `item.socks` has no sensitivity key; an
empty sync push is accepted (`SyncPush.changes` has no minimum) and `call` fails on a 204, so the
token route goes through `h.request`; the visit and its order go in one push without `follows`,
and an attending's order of socks with no allergy has no flags, so its receipt's `details` is null;
the `xmin` check's model (encounters-done-when.test.ts 448-463); `outingOver` is over at equality,
so step 8's end works on the fixed clock; the drain's timing at steps 4, 8 and 9; each bite's first
failing step (`under` at 4; the hold at 6, since the drain's on-run wait keeps step 4 green; the
phone's `told` at step 5's `recipientCount`; `alertsListed`'s filter at 6; counts' surface at 8;
the field bundle's `> 1` at 2; `queuePush`'s lead at 5; the drain call at 4; `outingEnded` at 8; the
restock's close at 9); the records it cites (review B's B-2, review-b.md line 28; the probe sets the
clock at lines 53 and 215 under ALIGN=1; story-walk.aligned.out, 44 `ok` lines, last `BAD 0`;
I2-fix's F7 at reports/i2-fix.md 162-175); standing-rules "Time"; the commands
(`pnpm -s --filter @sineobex/api test`, `tools/e2e-db.sh`, the portal's `test:a11y`); waves 6 to 9
as 13.1 has them; 13.4's row (R; needs I2-done-when and I3-contract); I5 does not edit
`fake_server.dart`; the preamble's account of the once-set clock (a `count_absorbed` of +3; steps
4, 5, 6, 8 and 9 fail); both replacement passages of the note, read in context against the code;
the field bundle holds no number at the base (strings, booleans, null); the answer's members are
A-Z by display name, which is the story's order (Casey, Jordan, Sam).

1. **Step 2 compared references with objects.** The story's `lead`, `members` and `bags` are
   references `resolve` turns into IDs; the answer names a person `{userId, displayName}`
   (`UserRef`) and a bag `{bagId, name, state}` (`OutingBag`, `Outing` in outings.ts), and
   `bagItems` is keyed by the story's `"bag"`. Builder would have: compared resolved IDs with whole
   objects and failed step 2, or guessed a mapping. Fix: compare `userId` and `bagId` with what
   `resolve` gives; `bagItems`' key resolves as `"at": "bag"` does, its value matched with the
   answer's `bags` entry of that `bagId`.
2. **`holdsNoNumber` was narrower than the design.** It checked each item's two keys; the field
   bundle's doc comment (design 6.4) says "No number, neither a balance nor a minimum", and a number
   added to a bag or an outing would have passed. Builder would have: checked the items' keys
   alone. Fix: no value anywhere in the answer is a number, and each item holds exactly its two
   keys.
3. **"Its count is the event's `recipientCount`" named the wrong count.** `push_outbox.count` is
   the alerts queued for one person in the hour (1 here), raised by one on conflict and set by the
   drain to the number its push says; `recipientCount` is how many rows `queuePush` wrote (I3's
   card 4). Builder would have: asserted each row's `count` equal to 3. Fix: the two numbers said
   apart.
4. **The note's commit "first" against showing the fault.** Card 1 asked the note's change in a
   commit of its own "first", and the fault shown by walking steps 1 to 5 with the clock set once,
   which needs steps 3 to 5 written. Builder would have: committed the note before any test, or
   committed a test with the once-set clock to show it failing. Fix: the note's commit comes before
   the commit of steps 3 to 5; steps 1 and 2 pass on either clock, so their commit may come first;
   the once-set clock is a local change, run and never committed.

Also in 3959461: the preamble (not sent to the builder) says I7's brief still gives this unit's
clock as set once, and that the coordinator changes that line before I7 starts (question 1).

Fill-brief after the fix: exit 1 with the two harmless notes and eleven lines naming seven paths,
each marked with the unit that makes it: I3's `docs/plan/phase-6-orders-inventory-alerts/reports/i3.md`,
`services/api/test/push-drain.test.ts`, `services/api/test/push-fixtures.ts`,
`services/api/src/push/outbox.ts` and `services/api/src/push/drain.ts`; I7's
`services/api/test/inventory-phi.test.ts`; I6a's `apps/portal/e2e/inventory.spec.ts`. Lines over
100 characters: four, each a code block (the note's two passages, two commands).

## The drafter's open questions

1. **I7's brief sets I7-server's clock once; this brief at every step.** This brief is right:
   review B's walk (B-2) set the clock twice and passed, and set once, steps 4, 5, 6, 8 and 9 fail.
   I7's brief (p6/plan-p6b at 7270365, line 469, under "What earlier units left for your cards")
   says "`select now()` before step 1, as I2-fix's F7 asks". That branch is not mine to write, so
   I7-server's preamble now says the coordinator changes the line before I7 starts, to: before its
   first request and again at the start of every step, as the note says once I7-server rewrites it.
   Open for the coordinator.
2. **Who rewrites the story note's two passages.** Settled in the brief: I7-server (Files, "Yours"),
   in a commit of its own naming I2-done-when, 13.4's owner of the story, with the reason. The
   coordinator approves by sending the brief, and tells I7 the note changed when I7-server lands.
   Open for the coordinator's approval.
3. **I3 is not built.** Holds: the brief works either way (the preamble names both cases; card 1's
   token step goes through `h.request` or push-fixtures' helper; the report names `h.push`'s list).
   The coordinator fills them from I3's report at the re-read the preamble asks. Nothing open.
4. **FlagsPanel's forms have no method.** With scripts off, a GET puts the reason in the URL. It is
   outside I6b and every brief here. Open: needs an owner (a portal fix with an e2e case), which the
   coordinator assigns.
5. **I2-fix's open questions 1 to 3.** Outside these four briefs. Open for the coordinator.
6. **I0-words' landing notes (the table roles; the cost on a large table).** I6a and I6b report
   only (I6b finding 8: the roles are `StackedTable.tsx`'s; report whether Chromium reads Orders
   to review, stacked, as a table). Open for the coordinator at I0-words' landing.
7. **Next prefetch: Problem reversals has no `prefetch={false}`.** Answered by I6a finding 3 and
   I6b finding 1: I6b's card 1 flags the eight logged entries at the base, Problem reversals among
   them, and its own, in a commit of its own, held by `apps/portal/src/lib/nav-prefetch.test.ts`
   (new). Nothing open.
8. **BM-108's limit is still a default.** Open: a default in the decisions document; no brief here
   changes it.
9. **BM-93's Where cell is edited by I4 and I6b in wave 7.** Open for the coordinator, who merges
   the cell when the second of them lands.

## Totals

36 findings (I3 9, I6a 13, I6b 10, I7-server 4), all fixed, one commit per brief: be6c42b,
e058fdb, c8d04f8, 3959461 on p6/plan-p6a (base 0d8f4e5), pushed to claude/p6-wip-plan-p6a.
