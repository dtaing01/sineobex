# Phase 6 draft design: PRD fidelity review (DP findings)

Draft: `docs/design/phase-6-orders-inventory-alerts.md` at 1fe1632 (481 lines, written Nov 14).
PRD: scratchpad `prd/main.md` ("main N") and `prd/build-plan.md` ("Build plan N"), the same bytes as
the Nov 26 exports (sha256 match, `prd/diff-nov26.txt`).
Worktree read: scratchpad `p6/review-prd-wt`, detached at 1fe1632. Nothing in the repository was
changed.

Status: complete. 1 blocker, 10 major (DP2 to DP11), 14 minor (DP12 to DP25); then what was checked and found sound, and what could not be checked.

## Findings

### DP1 (blocker) Orders of sensitive items are read by roles the PRD keeps them from

- **Design.** 5.3, `orderVisibleTo` (line 196): "the author always; a line a mapping suggested ...
  only when its note is readable ...; otherwise a Non-Medical item with `patients.view`; a Medical
  item as a Medical note is read (lifecycle 6.4): `patients.view` with `encounters.chart` or
  `billing.view_codes`". Section 11 (line 367): "Who reads an order, and is a test result (a
  pregnancy test) a sensitive detail? | A Medical item's order is read as a Medical note is; there
  is no sensitive mark on an item, so a result is not hidden from a clinical reader". Section 9
  (lines 310-312): `order.created`, `order.allergy_override`, `order.flagged` carry `itemId`, with
  the patient ID in the event's column. Section 7 (line 266): the supply log gives `encounterId` to
  any caller with `patients.view`.
- **Evidence.** PRD main 121: "Sensitive details, including pregnancy, are visible to Healthcare
  staff, Logistics and Program Admins ... Billing and Data does not see them." Main 435 and 808:
  the behavioral health, harm reduction and reproductive modules "are hidden from roles that don't
  need them". Billing/Data holds `patients.view`, `billing.view_codes`, `inventory.view` and not
  `patients.view_sensitive` (`db/migrations/0002_identity_access.sql` 96-97). The platform ships
  `item.pregnancy_test` (Labs, `medical: true`, result Positive/Negative), `item.sexual_health_kit`
  and `item.naloxone_kit` (Medical), and `item.safe_smoking_kit`, `item.safer_crack_use_kit`,
  `item.injection_kit`, `item.menstrual_care_kit` (Supplies, `medical: false`)
  (`packages/presets/data/platform.json`). So, as drafted, Billing/Data reads a patient's pregnancy
  test and its result, and Billing/Data and the CHW preset (`patients.view`) read that a patient
  was given safer-use kits. Phase 4 hides the same facts inside their notes: a sensitive note type
  needs `patients.view_sensitive`, and the MOUD section also a clinical credential
  (`docs/design/phase-4/lifecycle.md` 6.4 table). Phase 5 left exactly this to phase 6: "What is
  given in a sensitive note is entered by hand, or through a bundle in phase 6 ... allowing it
  needs a reader rule on every supply line of phases 6 and 7" (`docs/decisions-for-review.md`
  BM-77; phase 5 design risk 11). CO-2's sensitive codes include O00-O9A and Z30-Z39, so the
  diagnosis a positive test implies is hidden on the problem list while the test result would not
  be. The section 11 question is answered by the PRD itself ("including pregnancy"), so it is not
  open, and the reading is not in section 12.
- **Fix.** Add to 4.3's paragraph on the item body: "The item body gains a second optional field,
  `sensitivity`: `none` (default), `sensitive` or `treatment`, fixed at creation as a flag's
  `sensitive` is (D132). The platform marks the pregnancy test, the sexual health, menstrual care,
  safe smoking, safer crack use and injection kits and the naloxone kit `sensitive`; a team marks
  its own items, a buprenorphine or methadone item `treatment`." Replace `orderVisibleTo`'s rule
  with: "the author always; then the rule as drafted; and besides it, an order of a `sensitive`
  item needs `patients.view_sensitive`, and of a `treatment` item also a credential with
  `chartMedical`, as phase 4's sensitive note types and treatment sections are read (lifecycle
  6.4)." Apply the same rule to the visit read, `recentVisits`, the sync read, `chartBanners`'
  "New test result", the orders-to-review list, and the supply log (an `encounterId` on a movement
  of a sensitive item only for a caller who may read that order). Section 9: "`order.created`,
  `order.voided`, `order.allergy_override` and `order.flagged` name the item only when it is not
  sensitive, as a flag change's events name only a flag that is not (phase 5 section 11 #40)."
  Section 10 gains: "Billing/Data and the CHW preset get no pregnancy test, no safer-use kit and no
  naloxone kit order in the visit read, `recentVisits`, the sync read or the banners; the supply
  log gives them no encounter ID for those movements." Drop section 11's row as worded and replace
  it with the row below.
- **Needs a person.** Counsel, with Brooke and Mercy: which items are sensitive and whether a
  treatment item's orders follow CO-1. Default to build: the rule above with the platform's marks
  above. New row under Counsel: "Which items' orders are sensitive, and who reads them? (with
  Brooke and Mercy)", Where `packages/presets/data/platform.json`, the read rule file, the vectors.

### DP2 (major) A bundle's prompt is never asked

- **Design.** Section 2 (line 65): "`bundle` (`medical`, `lines` of `itemId`, `qty`, `core`)". 5.1
  (line 161): "Suggested ... A bundle is applied (`bundleLines`)". 8.2 and 8.4 show no step before a
  bundle's lines. `prompt` appears nowhere in the draft.
- **Evidence.** PRD main 445: "Clinical red-flag prompts (heat illness, frostbite, respiratory
  symptoms) come before a bundle, so a bundle never stands in for an assessment." Phase 5 4.4: the
  bundle body has "`prompt: text 0-300 (default '')` ... `prompt` is asked before the bundle is
  applied (`main.md:445`); phase 6 asks it"; its Out table gives phase 6 "asking a bundle's prompt
  before it is applied". `platform.json` ships three: Summer/dehydration "Check for signs of heat
  illness before giving this bundle.", Winter/frostbite "Check for frostbite before giving this
  bundle.", Cold/flu "Ask about respiratory symptoms before giving this bundle." BM-74 holds the
  words.
- **Fix.** Section 2's bundle row: add `prompt`. 5.1, Suggested: "Applying a bundle whose `prompt`
  is not empty first shows the prompt on its own screen, with Continue and Back; its lines are
  suggested only after Continue (PRD main 445). Nothing is stored and nothing else waits on it." A
  row in 8: "8.x Before a bundle: the prompt's words, Continue, Back". A test in 10: "a bundle with a
  prompt suggests no line until Continue; Back suggests none".
- **Needs a person.** No new decision: BM-74 (Brooke and Mercy) already holds the prompts' words.
  The screen's wording joins section 11's wording row.

### DP3 (major) The outing has no team, so a field user on the run can be alerted during it

- **Design.** 4.1 (lines 96-101): an outing is a date, a lead, a name, bags. 6.4 (line 247): "The
  outing the worker chose today | Phone only, kept in memory and re-asked after a restart". 8.1
  (line 284): "Which bags are you carrying today?". Section 11 (line 361): "Is an admin on the run
  pushed at once? | Only the lead's push is held; others with `inventory.manage` get it at once".
  Principle 8 (line 79) and risk 3 (line 383): no stock signal on any phone while the outing runs,
  "the lead's included".
- **Evidence.** PRD main 126 and 472: "The field user sees no alert during the run"; Build plan 98:
  "with nothing shown to the field user during the run". A route goes "to a team of one to three
  staff, which can include themselves, with one designated route lead" (main 327, 361, 819);
  Logistics charts in Field mode (main 956, 968), and Program Admins and Logistics hold
  `inventory.manage` (`0002_identity_access.sql` 88-92). A Logistics user or Program Admin on the run
  is a field user and, under the section 11 default, gets the stock push at once, while the
  server cannot tell who is on the run: only the lead is stored. The PRD also has encounters "on
  that route deduct from its bags" (main 930, 448, 475), not from bags each worker names each day;
  reading "the route's bags" as "the bags you say you carry" is not in section 12. Phase 7's design
  asks only "when they are on none or several" once members exist (`docs/design/phase-7-routes-runs.md`
  line 222), but holds no push for members either (its line 145 releases only "its held pushes").
- **Fix.** 4.1 gains `bag_outing_members` (`outing_id`, `user_id`; one to three, the lead among
  them, PRD main 327), set in the outing create. 6.4: "The field bundle names the outing the person
  is a member of today; 8.1 asks only when they are on none or on several, and never after a
  restart when the answer is the same." Section 11's row becomes: "Is an admin on the run pushed at
  once? | No: every member of the outing, the lead included, gets the push and the Home tile only
  once the outing is over; people not on it get them at once". `alertVisibleTo` and `queuePush`
  take `isMember` where they take `isLead`. Section 10: step 2 names a second member who holds
  `inventory.manage`, and step 7 asserts nothing reaches that member's phone or push either. Add to
  12: "Reading: the route's bags are the bags of the outing the person is on."
- **Needs a person.** Brooke and Mercy (the existing section 11 row); the default to build is the
  one above. The row goes to `docs/decisions-for-review.md` under Brooke and Mercy when the phase
  closes.

### DP4 (major) Required periodic recounts are pushed past the MVP, and asked as a question

- **Design.** Section 1, Out (line 32): "Required periodic recounts; medication distribution
  tracking on desktop | After the MVP (PLAN-OPEN, section 11) | main 450, 475". Section 11 (line
  378): "Questions with no default ... (3) whether required periodic recounts and desktop medication
  distribution tracking (PRD main 450, 475) are in the MVP, and in which phase".
- **Evidence.** PRD main 475 (module 5): "Admins can require a periodic recount to correct drift."
  Module 5 is stage 6 (main 772), which Build plan 93 makes this phase; nothing in the PRD moves
  recounts later. Phase 7's design counts on this phase for them: "'Request supplies', recounts, bag
  minimums | Phase 6 | main 366, 477" (`phase-7-routes-runs.md` line 32). Desktop medication
  distribution is different: the PRD puts it in stage 18 (main 784: "Desktop medication
  distribution, billing automation, supply barcode scanning"), after the pilot MVP of stages 1 to 13
  (main 789), so it needs no question. CLAUDE.md: "Nothing is asked of a person mid-build ... built
  as a default".
- **Fix.** Out row: "Medication distribution tracking on desktop | After the MVP | main 450, 784".
  In: "Required periodic recounts: a team setting, off by default | main 475". 4.x: "The settings
  body gains `recountDays` (optional, null for off, 7 to 365), as phase 5 4.4 has later settings
  join it, with a default in both parsers." 5.2: "A location whose last `setup_count` or `recount`
  is older than `recountDays` is due a recount: 'Recount due' on the Inventory page, the bag's page
  and the portal Home count; nothing blocks." Drop question (3).
- **Needs a person.** Brooke and Mercy: whether a team wants a recount interval and its default
  (off). New row under Brooke and Mercy: "Do teams require periodic recounts, and how often?
  Default: a team setting, off; when on, bags past it show Recount due."

### DP5 (major) A count correction carries no reason, and an item can never leave a bag

- **Design.** 7 (line 265): `POST /v1/inventory/counts` takes "`{locationId, lines: [{itemId,
  counted}]}`" and audits "`inventory.set_up` or `inventory.recounted` (lines, how many changed)".
  4.2 (line 119): "A row exists once an item has moved at a location; 'the bag lists the item' means
  the row exists." No route or form removes an item from a bag.
- **Evidence.** PRD main 954 (Oct 8 v3, which supersedes "Separate 'Correct count' and 'Remove'
  buttons, where removing needed no reason"): "One edit path for kit items: ... change a count, add
  an item or remove an item. All three need a reason, and the audit log records the old value, new
  value and reason. Applies to personal kits and team stock." Main 961: "Program Admins can correct
  kit and team stock counts on desktop." Main 125: the order screen lists "the route's in-bag
  items"; as drafted, an item dispensed once from a bag by mistake stays in that bag's list on
  every phone for good. Phase 5 keeps a write's reason with the act, never in the audit log
  (PL-14, D129).
- **Fix.** 4.2: "`stock_movements.note` text null (3 to 300), required for `recount` and for
  `not_carried`, kept with the row and shown in the supply log, never audited (PL-14); `reason`
  gains `not_carried`." 4.2's balances: "`stock_balances.carried boolean not null default true`;
  'the bag lists the item' means a row with `carried`." 7: the counts route takes `reason` for a
  correction; a new `POST /v1/inventory/locations/{id}/items/{itemId}/not-carried` (`team.manage_presets`
  with `inventory.manage`, a reason; refused `balance_not_zero` until a recount brings it to 0)
  clears `carried`, and a later restock sets it again. Audit `inventory.recounted` details: "for
  each line `{itemId, before, after}`" (counts are not patient data). A bag's page: "Not carried"
  with its reason box.
- **Needs a person.** None for the rule (the PRD gives it). Who may mark an item not carried is
  the correction's key by default (PRD main 961); it joins section 11's permissions rows.

### DP6 (major) Suggest-then-confirm is a row the worker may never open

- **Design.** Section 2 (line 62): "There is no 'step before signing': the supply screen opens from
  the summary, before Complete". 8.4 (line 287): "opened from phase 4's summary screen ... by a
  'Supplies' row above Complete; never a condition of Complete".
- **Evidence.** PRD main 424: "The supply screen that follows the template pre-fills the mapped
  items for the worker to confirm or adjust". Main 471: "Charting pre-fills likely items; the user
  confirms or adjusts before signing." Main 382, the encounter flow's step 6: "Apply one or more
  order sets; confirm the suggested orders and supplies", before the summary (7) and signing (9).
  Main 467: "Inventory is tracked as a side effect of charting"; main 879 makes "Share of
  encounters with inventory recorded" a pilot metric. As drafted, a worker who taps Complete never
  sees the suggestions, nothing deducts, and the reading is in section 2, not section 12.
- **Fix.** 8.4: "When the visit holds suggested lines from the person's own notes that were neither
  confirmed nor dismissed, Complete opens the supply screen first. Confirm supplies and Nothing
  given both go on to Complete; Back returns to the summary. It never stops Complete." Add to 12:
  "Reading: 'before signing' (PRD main 471) is the supply screen shown once at Complete when
  suggestions are untouched; an order can still be added or removed after signing (D57)." Section
  10: a widget test that Complete opens the supply screen once, and that Nothing given completes.
- **Needs a person.** Brooke and Mercy (the flow). Default: the above. New row under Brooke and
  Mercy: "Is the supply screen shown at Complete when suggestions are untouched?"

### DP7 (major) The Quick encounter's medication answers cannot become an order through a mapping

- **Design.** Section 1, In (line 15): "The Quick encounter's medication answers become a suggested
  order". 5.1 (line 169): "A phase 5 mapping on that section's fields turns its answers into a
  suggested line". Section 11 (line 378), question (4): "which fields of the Quick encounter's
  Medication section the platform's default mapping reads".
- **Evidence.** PRD main 404: "Medication (OTC or prescription, delivery yes/no, delivery
  instructions)"; main 409: the quick encounter "carries signing, orders and billing codes, and its
  Medication section needs an ordering credential". The section as built holds `order` (choose-many:
  `otc`, `prescription`), `delivery` (yes/no) and `instructions` (text)
  (`packages/forms/definitions/note-types/quick_encounter/v1.json`, section `medication`): nothing
  names which medication was given, so a map on it can only suggest a fixed item. Phase 5 shipped
  no map on it (`platform.json`'s 25 maps; phase 5 section 11 #32, "Fields that record something
  given"), which answers question (4). Phase 4 handed this to phase 6: "Orders, medication order in
  the quick form | The answers are recorded; no order is placed | Phase 6"
  (`docs/design/phase-4/forms.md` 6.8).
- **Fix.** 5.1, The Quick encounter: "When its Medication section's Order holds OTC or Prescription,
  the supply screen shows a line 'Which medication was given?' that opens the Orders tab on the OTC
  or the Rx chip; the order is placed there, through the allergy check, as any single item. Nothing
  given clears the line. No mapping is used." In row: "The Quick encounter's Medication answer
  leads to the order". Drop question (4).
- **Needs a person.** Brooke and Mercy (the wording and the flow). New row: "How does the quick
  form's Medication answer become an order? Default: it opens the Orders tab on its category."

### DP8 (major) "Request supplies" falls between phases 6 and 7

- **Design.** Not named anywhere in the draft.
- **Evidence.** PRD main 366 (a run holds): "Each route's bag check result vs. supplies used,
  including patient-specific items (size 9 sneakers for Marcus T.), and Request supplies". Phase 7's
  design gives it to this phase: "'Request supplies', recounts, bag minimums | Phase 6 | main 366,
  477" (`phase-7-routes-runs.md` line 32). So no phase builds it.
- **Fix.** Section 1, Out: "'Request supplies' beside a route's bag check result (main 366) | Phase
  7, with the run it belongs to", and the coordinator corrects phase 7's line 32 to match; or, if
  the project lead puts it here, an In row and a phone action that sends items and counts, naming
  no patient, to the Restock alerts page.
- **Needs a person.** The project lead: which phase. Default: phase 7 (main 366 sits in the run's
  list). New row under the project lead: "Which phase builds Request supplies?"

### DP9 (major) A bag's owner changes nothing

- **Design.** 4.1 (line 94): "`.owner_user_id` | uuid null | A bag someone carries themselves (PRD
  main 474)". 6.4 (line 246): the field bundle holds "Today's and tomorrow's outings, and per bag the
  items it lists". `pickLocation` (line 192) chooses among the chosen bags. Nothing reads the owner
  except the portal.
- **Evidence.** PRD main 474: "a bag may have an owner for supplies a person carries themselves."
  As drafted, an owned bag that is on no outing never reaches its owner's phone, so what they give
  from it deducts from team stock (6.4, line 253: no bags, team stock), and the bag's count never
  moves.
- **Fix.** 6.4: "The field bundle also lists the bags the person owns, whether or not an outing
  takes them; 8.1 offers them ticked every day. `pickLocation` looks in the person's own bags after
  the outing's." 8.1: "Your bags" above the outing's bags. Section 10: an owner's order deducts from
  their bag with no outing.
- **Needs a person.** Brooke and Mercy: whether an owned bag is always carried by its owner.
  Default: as above. New row under Brooke and Mercy.

### DP10 (major) A Labs order can be placed without its result, and never given one

- **Design.** 8.2 (line 285): "One tap on an item orders 1". 6.1 (line 218): the only settable
  field is `voided`; 5.1 (line 165): "There is no edit". `orderProblem` (line 195) refuses a result
  that is wrong, never one that is missing. 8.5 (line 288): "lab rows with 'Result'".
- **Evidence.** PRD main 104: "Labs are point-of-care tests ... the app records which test was done
  and its result"; main 836: "Labs are point-of-care tests with results recorded". The platform's
  two Labs items (`item.pregnancy_test`, `item.glucose_test`) both carry a `result`. As drafted, one
  tap on either places an order with no result, and the only way to add one is Remove and order
  again.
- **Fix.** 8.2: "Tapping an item with a `result` asks for it first (its options, or a number in its
  unit); the order is placed with it." `orderProblem` also answers `result_missing` for an item with
  a `result` and no `labResult`, settled by **Enter the result** as `result_invalid` is (6.1's
  table gains the row; 8.8 its sentence). Section 10: a one-tap Labs order is not placed until a
  result is entered.
- **Needs a person.** None: the PRD decides it.

### DP11 (major) Section 11 asks four questions with no default

- **Design.** Section 11 (line 378): "Questions with no default, which need a person: (1) accounts
  for the push provider ...; (2) whether counsel accepts any push at all through a provider without
  a BAA ...; (3) whether required periodic recounts and desktop medication distribution tracking
  ... are in the MVP ...; (4) which fields of the Quick encounter's Medication section the
  platform's default mapping reads".
- **Evidence.** CLAUDE.md: "Nothing is asked of a person mid-build ... Every default the PRD leaves
  open, and every other choice that needs a person, is built as a default: a `PLAN-OPEN (<row>):`
  comment naming its row". Phase 12's design already gives (2) a default: "production stays `none`
  until counsel answers" (`docs/design/phase-12-aws-production.md` line 351, 11.1 #17). (3) and (4)
  are DP4 and DP7.
- **Fix.** Replace the paragraph with: "(1) The push provider's, Apple's and Google's accounts are
  needs, not decisions: they join 'Before the first real patient'. (2) Default: push is built
  with fixed sentences and the sender is `none` until counsel answers (phase 12 11.1 #17); Home
  shows every alert either way. (3) DP4's default. (4) DP7's default." Each becomes a row.
- **Needs a person.** Counsel for (2), with a row under Counsel ("May a push with a fixed sentence
  go through a provider without a BAA?"); a BF row for (1).

### DP12 (minor) Staff can change the bag only on the supply screen

- **Design.** 8.4 (line 287): "bag chip (tap to change)". 8.2 (line 285): "One tap on an item
  orders 1"; 8.5 (line 288) offers only Remove.
- **Evidence.** PRD main 475: "the app picks the bag that holds the item; staff can change it". A
  single item ordered in one tap from the Orders tab has no way to name another bag: Remove and
  order again picks the same bag.
- **Fix.** 8.5: "Each row shows its bag as a chip; choosing another bag removes the order (reason
  'Wrong bag', filled in) and places the same order at the chosen bag, as one action."
- **Needs a person.** No.

### DP13 (minor) "Team stock A–Z with search" is applied to the wrong list

- **Design.** 8, Inventory (line 295): "Team stock and bags, A–Z, a search box (PRD main 473)". The
  bag page (line 296) lists "Items, balance, minimum" with no order or search.
- **Evidence.** PRD main 473: "The team stock list sorts A–Z by default and has a search box";
  main 772 (stage 6): "team stock A–Z with search". The list is team stock's items, as phase 5's
  `/items` page is "grouped by category, A–Z, with a search box".
- **Fix.** "A location's page, team stock's and each bag's, lists its items A–Z by name by default,
  with a search box; the list of locations is A–Z too."
- **Needs a person.** No.

### DP14 (minor) The restock form misses two PRD rules, and two PRD words are not placed

- **Design.** 8, Restock, Receive, Count forms (line 297): "A stepper or typed number per line; an
  item the bag does not carry can be added; the Save button stays pinned (PRD main 950, 960)".
  Section 8's opening (line 280) cites the kit stepper "− 2 kits +" (main 442), and no screen row
  uses it.
- **Evidence.** PRD main 957: "The restock list keeps its row order and scroll position while
  quantities change. Pre-filled rows sit on top when it opens and stay put." Main 950 names the
  button: "The Save restock button ... stays pinned". Main 442: "A kit counts as one, with a
  multiplier ('− 2 kits +')"; phase 5 made a kit an item (phase 5 12.2, D140), so the multiplier is
  a line's stepper in its unit.
- **Fix.** Line 297: "... the Save restock button stays pinned (PRD main 950); the list keeps its
  row order and scroll position while quantities change, and a restock opened from an alert opens
  pre-filled with the shortfall, those rows on top (PRD main 957)." 8.4 and 8.2: "A line's stepper
  reads in its unit, '− 2 kits +' (PRD main 442)."
- **Needs a person.** No.

### DP15 (minor) Below-minimum reminders outlive minimums turned off or lowered

- **Design.** 5.2 (line 181): "A minimum changed in the portal takes effect at the item's next
  movement". `alertVisibleTo` (line 191) reads no minimum.
- **Evidence.** PRD main 477: "Admins can turn this on or off per team." Phase 5's Bag minimums
  page says, when off: "Bag minimums are off. Nobody is reminded to restock." (phase 5 design 8.1).
  As drafted, a below-minimum alert opened while minimums were on stays on Home, in the portal and
  in the push count after they are turned off, until that item next moves.
- **Fix.** `alertVisibleTo` gains `minimumHolds`: "a `below_minimum` alert is shown and counted only
  while `bagMinimumsOn` is true and the bag's current minimum for the item is above its balance; the
  row stays as history". Section 10: turning minimums off empties `stockAlerts` of below-minimum
  alerts at once.
- **Needs a person.** No.

### DP16 (minor) Team stock gets no low-stock warning, and the choice is not marked

- **Design.** 4.2 (line 119): minimums are read from the bag preset; team stock has none, so its
  only alert is `negative`.
- **Evidence.** PRD main 473: "Stock levels per team, with low-stock warnings". Phase 5 sets
  minimums per bag only (phase 5 4.4, `bag.minimums`).
- **Fix.** Section 11 row: "Does team stock warn when low? | Not in the MVP: team stock alerts only
  when negative; bags warn through their minimums | Brooke and Mercy", with its `PLAN-OPEN` marker in
  `alertEffect`'s caller.
- **Needs a person.** Brooke and Mercy. Default: as above. New row under Brooke and Mercy.

### DP17 (minor) The allergy "alternative" is read narrowly, and the reading is not in section 12

- **Design.** 5.4 (line 205): "'Choose something else' returns to the list." Section 11 (line 369):
  "The button 'Choose something else'; the app suggests no drug".
- **Evidence.** Build plan 97: "Allergy hard stop with an alternative and a logged override". The
  plan's phase 6 row drops the alternative: "allergy hard stop with a logged override"
  (`IMPLEMENTATION_PLAN.md` section 4).
- **Fix.** 5.4: "'Choose something else' returns to the same category's list with the items that
  match the allergy marked 'Allergy', so another item is one tap; the app recommends no drug." Add
  to 12: "Reading: the alternative of Build plan 97 is choosing another item of the category." At
  the close, the plan's row carries "with an alternative".
- **Needs a person.** Brooke and Mercy (the existing row).

### DP18 (minor) Two PRD alerts are never pushed, and the push list is called whole

- **Design.** Section 9 (line 320): "`note_incomplete` ... nothing queues it in this phase ...;
  `tasks_due`: 'Tasks' / '{n} tasks due today' (PRD main 746). Nothing else can be sent." Section 7
  (line 277): the scheduled drain "waits for accounts (`IMPLEMENTATION_PLAN.md` section 7: Apple,
  Google, and a push provider project)".
- **Evidence.** PRD main 99: "a note still incomplete after 24 hours alerts its author, the route
  lead and the Program Admin"; phase 4 left its push to this phase ("Push notifications arrive in
  phase 6", lifecycle 3.9). Main 746 implies a "tasks due today" notification. No later phase queues
  either: "No phase designs the job that would queue them" (phase 12 design 11.1 #20). Phase 7 adds
  its own sentences to this list (`phase-7-routes-runs.md` line 254, main 330), so "Nothing else" is
  wrong as written. `IMPLEMENTATION_PLAN.md` section 7 lists Apple and Google accounts, and no push
  provider project.
- **Fix.** Section 9: "... Phase 7 adds its route sentences (main 330)." Section 12: "Departure: no
  push for the 24-hour alert (main 99) or tasks due (main 746) until a scheduled job exists (phase
  12 11.1 #20); both still show on Home and in the portal." Section 7's account list gains the push
  provider project.
- **Needs a person.** The project lead (phase 12's #20). New row under the project lead: "Is a
  scheduled job built so the 24-hour alert and tasks due are pushed? Default: not built; both show
  in the app."

### DP19 (minor) The Done when test holds the words only for the lead, and skips one case

- **Design.** Section 10 (lines 327-335). Step 3: "The lead's phone goes offline, opens a visit and
  orders 3". Step 6: "Outbox rows exist for all three". Step 7 reads only the lead's phone. The
  rules table (lines 337-352) has no case for an item the bag does not list.
- **Evidence.** Build plan 98: "dispensing 3 of an item a bag holds 1 of leaves it at minus 2 and
  alerts all three roles, with nothing shown to the field user during the run". Build plan 96:
  "Dispensing past the count, or an item not recorded in the bag, is allowed; the count goes
  negative". 6.4 (line 247): the outing is chosen on the phone; with none chosen, `pickLocation`
  gives team stock (line 253), so step 3 as written never reaches the bag. The dispensing field user
  is the lead, so "the field user" and "the route lead" are one person in the test.
- **Fix.** Step 2: "... the lead's phone downloads the field bundle, and 8.1 shows the outing
  chosen". Step 3: "... orders 3 from that bag". Step 6: "The Program Admin's and Logistics' pushes
  were sent at step 4's drain; the lead's waits". With DP3, a second member holding
  `inventory.manage` sees nothing and is pushed nothing until step 8. Rules table: "Dispensing an
  item a bag does not list: its balance starts at minus the quantity, one `negative` alert, nothing
  on the phone (API and fake)".
- **Needs a person.** No.

### DP20 (minor) Orders have no place in the sign-out progress

- **Design.** 13, I1-phone-entities and I1-labels (lines 417, 421) register the entities and their
  problem sentences; no category is named.
- **Evidence.** PRD main 575: logging out shows progress "by category, for example 'Patient
  encounters: 35%', 'Encounter inventory: 85%'". `categoryLabel` has `encounters`, `notes`,
  `patients`, `problems`, `activity` (`apps/mobile/lib/features/sync/sync_labels.dart` 34-42), and
  an entity with no category falls into `activity`, "Activity log" (`apps/mobile/lib/sync/entities.dart`
  978).
- **Fix.** 6.4 or I1-phone-entities: "`encounter_order` is category `inventory`, labelled
  'Encounter inventory' (PRD main 575); `patient_alert` is `patients`."
- **Needs a person.** No.

### DP21 (minor) Readings that are not in section 12

- **Design and evidence.**
  - 5.4 "When" (line 204) checks allergies only for an item "in a `medication` category or has any
    allergen term"; PRD main 450: "Every order runs the allergy hard-stop check first".
  - Section 11 (line 365) stores and flags a medication ordered by a credential that may not order;
    PRD main 450: "Only credentials allowed to order can place them."
  - Section 11 (line 357) reads the alerted roles as `inventory.manage` holders plus the lead, and
    the same is used, unsaid, for main 477's "the team gets a restock reminder".
  - 12.4 (line 384) and principle 8 (line 79) say the phone shows no counts, at any time; phase 7
    shows needed and held at confirm on the lead's phone (main 476) and calls it "the one exception,
    and it needs a yes" (`phase-7-routes-runs.md` lines 363, 384).
- **Fix.** Add each to 12 as a reading: "every order" is every medication order and every order of
  an item with allergen words; the phone enforces the ordering credential and the server flags what
  a lowered credential sent; "the team" of main 477 is the people alerted for a negative count; "no
  counts" holds on the Orders tab and while a run is under way, and phase 7's bag check is its one
  exception (main 476).
- **Needs a person.** No new one: the rows of section 11 already name who decides.

### DP22 (minor) Two choices are built with no PLAN-OPEN row

- **Design.** 5.2 (line 179): a correction needs `team.manage_presets`; 5.5 (line 212): "Adding an
  alert ... and ending one with a reason both need `encounters.chart`". Neither is in section 11.
- **Evidence.** PRD main 966, still open: "Should Logistics be able to correct team stock counts if
  they run the storeroom day to day?" The PRD names no one who writes a patient alert (main 498).
- **Fix.** Section 11 rows: "May Logistics correct team stock counts (PRD main 966)? | No: a
  correction needs `team.manage_presets` (PRD main 961) | Brooke and Mercy"; "Who adds and ends a
  patient alert? | `encounters.chart` | Brooke and Mercy". Each with its marker.
- **Needs a person.** Brooke and Mercy, two new rows.

### DP23 (minor) The "Allergies not asked yet" banner repeats the badge

- **Design.** 5.5 (line 210): "'Allergies not asked yet' when `allergyScreen` is `not_asked` and
  there is no allergy".
- **Evidence.** The allergy badge already says "Allergies not asked yet"
  (`apps/mobile/lib/design/widgets/allergy_badge.dart` 9-13, from `allergyBadge()`). PRD main 498's
  banners are "New lab results, TB/HIV status, patient hostility toward staff".
- **Fix.** Drop it from `chartBanners` and say in 5.4 that the badge carries it; or keep it and list
  it in 12 as an addition.
- **Needs a person.** No.

### DP24 (minor) The Out table misses five PRD lines

- **Design.** Section 1, Out (lines 27-33).
- **Evidence.** Not named, and not built here: banners on a route stop (main 331, 498: "Shows on the
  chart or route stop"); the medication delivery task (main 418; phase 7 builds it,
  `phase-7-routes-runs.md` line 21); the after-run checklist's "update bag counts and restock"
  (main 362); Logistics' team kits in Assignment mode on the phone (main 956); the route change
  push (main 330; phase 7 line 254).
- **Fix.** Out rows: "Banners on a route stop; the medication delivery task; the after-run bag
  counts and restock; the route push sentences | Phase 7 | main 331, 362, 418, 330". "Team kits on a
  Logistics phone (Assignment mode) | Not built: bags are managed in the portal | main 956", with a
  Brooke and Mercy row if kept out.
- **Needs a person.** Brooke and Mercy for the Assignment mode line only.

### DP25 (minor) Section 2 and risk 1 still describe phase 5 as unbuilt

- **Design.** Section 2 (line 53): "What phases 4 and 5 deliver first (designed and checked, not
  built on Nov 14)"; 12.1 (line 381): "Phases 4 and 5 are designed, not built."
- **Evidence.** Phase 5 closed at 1fe1632 (`IMPLEMENTATION_PLAN.md` section 4, phase 5 row "Done
  (Nov 26)"). What it built differs from section 2's table: the bundle body has `prompt` (DP2); the
  settings body has `newBagMinimums` and `problemCheckDays`; kits are items (D140, BM-79); BM-77
  leaves a reader rule on supply lines to this phase (DP1). Outside this lens but seen: "Migrations
  stop at `0016`" (line 40) where they stop at `0025_note_type_origin.sql`, the header's "0025 to
  0029" (line 5), and section 13 does not carry the plan's risks 11 to 16, which it says go into
  phase 6's first unit.
- **Fix.** Re-derive section 2's second table from phase 5 as built and drop risk 1's phase 5 half;
  the code reviewers own the migration numbers and the first unit's list.
- **Needs a person.** No.

## Checked and found sound

- Section 1's Done when (line 8) holds Build plan 98's words and the plan's phase 6 row: 3 of an item
  a bag holds 1 of, −2, the Program Admin, Logistics and the route lead alerted, nothing to the field
  user during the run.
- Section 10's steps 1, 5, 6 and 8 hold "a bag holds 1 of" (set-up count of 1), "dispensing 3"
  (one order of 3), −2 (one `dispense` of −3) and "all three roles" (portal for the Program Admin and
  Logistics, the lead after the outing) (lines 327-334).
- Negative counts are allowed and the count is a sum: "No check that a sum stays above 0" (4.2) and
  principle 1, matching main 126, 472 and main 579 (supply use append-only).
- The route lead is alerted after the run, recorded as a reading (12.3), the only reading that
  keeps main 126's "the field user sees no alert during the run" for a lead who is on the run.
- The order screen's in-bag list with a search bar and no counts, recorded as a departure (12.4;
  main 125); single items in one tap (main 443); category chips OTC, Rx, Labs and others (main 104).
- Core lines checked and optional unchecked, quantities editable (8.4; main 441).
- A Medical item or bundle is not offered in a Non-Medical visit, and medications are disabled for a
  credential that may not order (5.1, `itemOffered`; main 447, main 208-214), with OTC a medication
  as the quick form's ordering-credential rule implies (main 404, 409; `platform.json` OTC
  `behaviour: medication`).
- "No orders" in Non-Medical work read as no Medical items, supplies still deducting (12.6; main 379).
- The allergy hard stop blocks until a reason is given and logs the override (5.4, 8.3, 9; main 497,
  Build plan 97); it works offline from the chart or the team index (main 272, 501; test line 346);
  the server re-checks over the patient group, as allergies merge as a union (main 581).
- Every stock change is a row with user, location, item, quantity, reason and time (4.2; main 475),
  and the supply log shows them (line 298); restock moves stock from team stock as a pair (main 475,
  960); a correction is Program Admin's and not Logistics' (5.2; main 961); a bag is counted once at
  set-up (main 474); a bag goes on one outing a day (unique index, line 101; main 474).
- Restocks from outside team stock are a marked default for the team (section 11; main 967).
- Quantities are in the item's unit with no conversion (4.3; main 127); lot and expiry for items that
  capture them (4.3; main 426).
- The below-minimum reminder opens after a dispense or a recount whether or not an outing exists,
  and only while minimums are on (4.2, 5.2; main 477), subject to DP15.
- Passive banners never block and work offline from the chart (5.5, 6.4; main 498, 501); a
  sensitive banner needs `patients.view_sensitive` (6.2; main 121), TB/HIV marked by the author as a
  counsel default (section 11).
- Push text is a fixed list with no free-text field; the outbox has no column for a name (4.5, 9;
  main 601, 746, Build plan 97); the provider is a marked default for the project lead and counsel.
- No new permission keys (principle 13; main 202, D37); Logistics is offered neither Change owner nor
  Count (8; main 166, 948).
- The clock pause covers orders as it covers encounters (6.1; main 590).
- Orders are outside a note's content hash (D57), so a signed note stays locked (main 452), as a
  marked default for Brooke and Mercy and counsel.
- Adding to the medication list is not an order; "+ Order" opens a visit (8.2; main 721, 724).
- Home's Supplies to restock tile sits under Needs your attention's Alerts (8.7; main 744).
- Out of phase, correctly: phase 5's catalog and admin pages (the "Allergy words" box is an optional
  field, which phase 5 4.4 allows); phase 7's routes, bag check, packing list and Restock now (main
  476, 478; phase 7 absorbs the outing, `phase-7-routes-runs.md` line 103); billing codes and the
  supply log in exports (phase 10; main 437, 473); send-out labs (main 104), geofenced alerts (main
  499), barcode scanning (main 479); desktop medication distribution after the MVP (main 784; cite
  it, DP4).
- Alert rules (main 190) stay out of the MVP by phase 5's PL-22; naloxone and safer-use supplies
  follow phase 5's default (plan section 6; main 447, 852).
- Every screen is tested in the three themes, at narrow width and offline (8; Build plan 140-141;
  CLAUDE.md).

## Could not check

- The clickable prototype and the mockups (linked artifacts): the build follows the main tab, and
  the PRD says they predate Oct 19 (Build plan 158).
- The Google Doc Contents tab beyond the released definitions in `packages/forms/definitions/`.
- Phase 7's design as it will be revised: DP3, DP4, DP8 and DP21 lean on its Nov 14 draft.
- Whether counsel accepts a push through a provider without a BAA, and push delivery on devices.
- No test was run: this is a document review, and the checks above are reads of the code at 1fe1632.
