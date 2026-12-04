# Phase 6 design: revision from its review

Worktree `/home/user/sineobex/.claude/worktrees/p6-design`, branch `p6/design`, from 1fe1632.
Every commit backed up to `claude/p6-wip-design` after a clean secret scan.

Status: complete. The four reports' 95 findings were each checked against the PRD and the code at
1fe1632 and applied, 82 whole and 13 in part; none was refuted whole. Files changed:
`docs/design/phase-6-orders-inventory-alerts.md` (rewritten: sections 1 to 12, then section 13,
then the top matter), `docs/decisions-for-review.md` (phase 6's rows only, and the intro's count
and upkeep lines that describe them), `IMPLEMENTATION_PLAN.md` (phase 6's row in section 4; risks
11 to 16 name their units). No code.

## Commits
- a0eb81b Revise phase 6's design, sections 1 to 6, from its review
- 6dc0fb0 Revise phase 6's design, sections 7 to 12, from its review
- f78254d Rewrite phase 6's units and card list from its review
- e442cb3 Give phase 6's reviewed design its top matter
- b0466d0 List phase 6's defaults in the decisions document, ahead of its build
- e4a35e8 Mark phase 6 designed and reviewed in the plan, and name each risk's unit
- 5349bf1 Say in phase 6's one-page summary what a count is and who is held

## Findings and outcomes
The same table as the design's "What the review found". "Applied in part" says why the rest is not.

| Finding | What it found | Outcome |
|---|---|---|
| DC1 | Migration numbers and "no bag table" were stale: migrations stop at 0025, and a bag is a preset | Applied (top matter, 2.1) |
| DC2 (blocker) | The read rule's one copy is `read-rules.ts`, applied in the review queue, the records read and a value sent back; built in `routes/sync.ts`, both entities fell to `default` and were shown whole | Applied in part: I1-read-rule owns `read-rules.ts`, `review.ts` and `apply.ts` (6.1, 6.2, 13.4); the split into two cards for the three-file limit is not needed, since the limit no longer applies (DU3) |
| DC3 | `preset_error` is no stored rejection; only `DefinitionError` and class 23 are caught | Applied: bodies read with no cast, a fault is `definition_error` (6) |
| DC4 | A void by someone else is held for review, not stored with no effect | Applied: held for a Program Admin, as phase 5's flag mark (6.1; BM-94) |
| DC5 | Phase 5's leftovers were not in the unit list | Applied: unit I0, with IF (2.3, 13) |
| DC6 | A bundle's prompt, which phase 5 left to this phase, was never asked | Applied (5.1, 8.3a; BM-74) |
| DC7 | A patient alert is a synced record, so it cannot ride in `_chart` as JSON | Applied: imported as records, ids in `_chart` (6.4) |
| DC8 | The visit read already lists the records made at a visit, each logged on its own | Applied: orders join `records`; no new key (7) |
| DC9 | The Quick encounter's Medication section names no item for a mapping | Applied, in DP7's form (5.1; BM-100) |
| DC10 | Section 11's defaults had no rows, and the decisions check fails a marker without one | Applied: 35 rows from PL-27, BM-85, CO-16, TM-37, and BF-11 (11) |
| DC11 | New portal tables must take phase 5's stacked-table remedy and reflow checks; actions live in `app/actions/` | Applied (8, 13.4) |
| DC12 | The field bundle needs local schema v5 and must go with the server copies | Applied (6.4; I1-local-db) |
| DC13 | "A client requestId" has no counterpart; the built pattern is an id made once per form | Applied: `act_id`, `id_taken` (4.2, 7) |
| DC14 | Nothing is built for push; `Deps` is built in four places; `devices` has no composite key; removal and wipe must drop tokens | Applied in part: `push` optional in `Deps` with the empty default, `devices_team_id_key`, tokens dropped at wipe and removal, PL-32, CO-16 and BF-11 (4.5, 7); the plan's section 7 gains the push provider at the close (I7-close), not in this revision |
| DC15 | The new tables did not follow the shape of a record changed by one mark | Applied (4) |
| DC16 | New sheets, dialogs and text boxes must sit in the freeze gates and be private boxes | Applied (8) |
| DC17 | Section 2's second table and risk 1 forecast phases now built | Applied (2.2, 12) |
| DC18 | Stale line citations in section 2 | Applied (2.1) |
| DC19 | Not every id the order names was checked before the insert; a missing visit had no fix | Applied (6.1) |
| DC20 | The credential at the order's time is `signedUnder`'s, with its time rule | Applied (5.1; PL-30) |
| DC21 | The phone's registry, labels and screens need more than the cards named | Applied in part: each part designed and given a card (6.1, 8, 13.4); the outbox category is DP20's `inventory`, the PRD's words, not `supplies` |
| DC22 | The Done when should run from one shared story in five places | Applied (10.1) |
| DC23 | Allergy words on the platform's items are a platform update, and the phone's reader pin moves | Applied: the pin moves, no platform words ship (4.3; BM-103) |
| DC24 | "Program Admin" is read one way in the code, another here; the field bundle's and the count's keys | Applied (5.2, 7; PL-31) |
| DC25 | The 24-hour alert's push is reserved but never queued | Applied: a departure and PL-33 (9, 12) |
| DC26 | No "How this phase is built" section | Applied (top matter) |
| DC27 | The test server's mirror list missed what phase 5 taught it | Applied (6.3) |
| DP1 (blocker) | Orders of sensitive items were read by roles the PRD keeps them from (PRD main 121) | Applied in part: three levels read as phase 4 reads notes (4.3, 5.1; CO-19); the mark may be raised, not "fixed at creation"; the platform marks leave out the Menstrual care kit, a Non-Medical bundle in PRD main 447, which CO-19 asks; audit details name no item at all (DR8), not only a sensitive one |
| DP2 | A bundle's prompt was never asked | Applied (5.1, 8.3a) |
| DP3 | The outing had no members, so a field user on the run could be alerted during it | Applied: `bag_outing_members`; members held (4.1, 5.6; BM-86) |
| DP4 | Required periodic recounts were pushed past the MVP | Applied: `recountDays`, "Recount due" (4.3, 5.2; BM-97) |
| DP5 | A correction carried no reason, and an item could never leave a bag | Applied in part: the reason and Not carried (4.2, 5.2, 7); the act counts the item out to 0 itself instead of refusing `balance_not_zero`, since a `not_carried` row after a recount to 0 would need a quantity of 0, which DP5's own 4.2 forbade; its key is a correction's (PL-31) |
| DP6 | Suggest-then-confirm was a row the worker might never open | Applied (5.1; BM-99) |
| DP7 | The Quick encounter's medication answers cannot become an order through a mapping | Applied (5.1; BM-100) |
| DP8 | "Request supplies" fell between phases 6 and 7 | Applied in part: an Out row and PL-34 (1); phase 7's design, which lists it as phase 6's, is not this revision's to change (an open question for the coordinator) |
| DP9 | A bag's owner changed nothing | Applied (6.4, 8.1; BM-101) |
| DP10 | A Labs order could be placed without its result | Applied: asked first, `result_missing` (5.1, 6.1) |
| DP11 | Section 11 asked four questions with no default | Applied: BF-11, CO-16, BM-97; the fourth is gone (DP7) |
| DP12 | Staff could change the bag only on the supply screen | Applied (5.1, 8.5) |
| DP13 | "Team stock A–Z with search" was applied to the wrong list | Applied (7, 8) |
| DP14 | The restock form missed two PRD rules and "− 2 kits +" was not placed | Applied (8) |
| DP15 | Below-minimum reminders outlived minimums turned off or lowered | Applied (5.2, 5.6) |
| DP16 | Team stock got no low-stock warning, and the choice was not marked | Applied (5.2; BM-98) |
| DP17 | The allergy "alternative" was read narrowly | Applied (5.4; BM-92); the plan's phase 6 row now says "with an alternative" |
| DP18 | Two PRD alerts were never pushed, and the push list was called whole | Applied (9, 12; PL-33) |
| DP19 | The Done when held the words only for the lead and skipped a case | Applied (10.1, 10.2) |
| DP20 | Orders had no place in the sign-out progress | Applied: "Encounter inventory" (6.1) |
| DP21 | Readings not in section 12 | Applied in part: three readings added (12); "every order" is followed as the PRD says (5.4), not recorded as a narrower reading |
| DP22 | Two choices were built with no row | Applied in part: PL-31 and BM-96; the correction's default is PL-19's Program Admin, not `team.manage_presets`, and its row the project lead's (DR15) |
| DP23 | The "Allergies not asked yet" banner repeated the badge | Applied: dropped from the banners (5.5) |
| DP24 | The Out table missed five PRD lines | Applied (1; BM-102) |
| DP25 | Section 2 and risk 1 still described phase 5 as unbuilt | Applied (2.2, 12) |
| DR1 (blocker) | An order of a sensitive item was read as any order | Applied in part, with DP1: the sensitive projection is DR1's own rule; a `treatment` level and the Naloxone kit's mark come from DP1; the mark may be raised, not fixed |
| DR2 | The new read rules were in the wrong file; the review queue and the records read would show every held order and sensitive alert; a held order's accept and reject were unsaid | Applied (6.1, 6.2) |
| DR3 | The supply log read an order by a rule of its own, and its audit event named no patient | Applied (7) |
| DR4 | Patient alerts in `_chart` could not be ended offline, and the author's own sensitive alert vanished | Applied (5.5, 6.4) |
| DR5 | A count taken while a phone held unsynced dispenses counted them twice | Applied: `count_absorbed` (5.2) |
| DR6 | An admin on the run was pushed at once; an order with no outing opened an alert every manager's phone showed; "today" had no time zone | Applied in part: the outing found by the server, the drain's second look and the date window (5.2, 5.6, 6.4); not every push of an alert on an outing waits, only those of people on a run (DP3) |
| DR7 | Phase 5's leftovers were not in the first unit, and nothing new named its team in its SQL | Applied (4, 13) |
| DR8 | Audit details named sensitive things the chain can never redact | Applied, and extended to the bag (9) |
| DR9 | Which item version an order is judged by was unsaid | Applied, a missing version being `definition_error` (DC3) (5.1, 6.1) |
| DR10 | An order that names a note did not wait for that note | Applied (6.1) |
| DR11 | The hard stop could read the index's allergies and miss one recorded on the phone minutes earlier | Applied (5.4) |
| DR12 | Every way out of the hard stop but Record and give must order nothing | Applied (5.4, 8.3) |
| DR13 | The outbox's one-column unique key stopped a queue for a person on two teams | Applied: every unique index starts with `team_id` (4) |
| DR14 | `preset_error` caught a throw in TypeScript, not a SQL cast | Applied in part: no cast, parsed in TypeScript (6); the existing `definition_error` and its sentence instead of a new code (DC3) |
| DR15 | "Program Admin" was read a third way, and the count's second key was refused after a read | Applied (5.2, 7; PL-31) |
| DR16 | A void's reason went to every reader of the order | Applied, as a new row (PL-35) rather than an edit of phase 5's PL-18 (5.1) |
| DR17 | No read showed the override reason | Applied (7) |
| DR18 | What can change after an order is stored was said two ways | Applied (4.3, 8.5) |
| DR19 | Push tokens outlived the person who registered them | Applied (4.5, 7) |
| DR20 | The test server's list left out holds, team checks and the new notices | Applied (6.3) |
| DR21 | The accessibility bar was lower than the project's | Applied (8, 10) |
| DR22 | Dispensing and the bags it deducts from were gated by different keys | Applied (7) |
| DU1 (blocker) | No first unit carried phase 5's leftovers | Applied: I0 and IF; the threshold is TM-39 (2.3, 13) |
| DU2 | The order put the leftovers nowhere | Applied (13.1) |
| DU3 | No "How this phase is built"; section 13 was written for the two-model build | Applied (top matter, 13) |
| DU4 | I2 and I3 shared files and waited on each other | Applied (13.1, 13.4) |
| DU5 | I4 and I5 shared files too | Applied (13.1) |
| DU6 | The test server's mirror of the reads was in the wrong unit and assumed reads it does not serve | Applied (6.3; I2-fake-reads) |
| DU7 | I1-read-rules named the wrong file | Applied (I1-read-rule) |
| DU8 | The Done when ran in three places from no shared story | Applied (10.1; I2-done-when, I7) |
| DU9 | The story tested "nothing shown" on the lead alone | Applied in part: the dispenser is a field user who is not the lead, and BM-87 asks of the portal (10.1); Logistics goes on the run too (DP3), so its push waits with the lead's |
| DU10 | Six rules that never bend had no test row | Applied (10.2) |
| DU11 | The accessibility tests were thinner than phase 5's | Applied (8, 13.4) |
| DU12 | Three S rows, and a T row on an always-X path | Applied (13.4) |
| DU13 | No file-ownership section | Applied (13.2, 13.3) |
| DU14 | Card rows left out files they must edit | Applied, `push` optional in `Deps` rather than edited in three tests (13.4) |
| DU15 | Section 11's defaults had no rows, and no card added them | Applied: listed in this revision, ahead of the build |
| DU16 | I1 was two units' work, and the order did not fit two agents | Applied (13.1) |
| DU17 | No whole-phase review card | Applied (I7-review, I7-close) |
| DU18 | Rules in scope had no test row | Applied (10.2) |
| DU19 | Stale needs and a stale migration count | Applied (13) |
| DU20 | The allergy words the hard stop relies on shipped in no card | Applied in part: BM-103 asks which words; no platform words ship, since which drug classes a word stands for is a clinical choice (D140) |
| DU21 | The bundle's prompt had no card | Applied (I4-flow, I4-bundle-prompt) |

## New decisions rows (docs/decisions-for-review.md)
All read "Chosen, not yet built (phase 6)", Where "Phase 6 design 11 #N, <section>; not built, so
no marker yet", Phase 6, as phase 5's rows read before its build.

- PL-27: Who counts as "Program Admin" and "Logistics" when a stock alert is sent, with custom roles and no new keys?
- PL-28: What is "the route" before phase 7 builds routes?
- PL-29: Who may give a bag an owner?
- PL-30: What happens to a Medical item ordered under a credential lowered while the phone was offline?
- PL-31: Who may correct a count, or take an item off a bag's list, with no new keys? (with Brooke and Mercy)
- PL-32: Which push provider sends the phones' notifications? (with counsel)
- PL-33: Is a scheduled job built so that the 24-hour incomplete-note alert and tasks due are pushed (PRD main 99, 746)?
- PL-34: Which phase builds "Request supplies" beside a route's bag check result (PRD main 366)?
- PL-35: Who reads why an order was removed?
- BM-85: Does a field user see how many of an item a bag holds?
- BM-86: Is someone on the run pushed a stock alert at once?
- BM-87: Does "nothing shown to the field user during the run" cover the portal?
- BM-88: Who may dispense?
- BM-89: What makes an order Medical: the visit, a note or the item?
- BM-90: Is an order part of what a signature covers? (with counsel)
- BM-91: What does the allergy hard stop match on, and which orders does it check?
- BM-92: What is the "alternative" of Build plan 97's hard stop?
- BM-93: The words of the hard stop, the order screens and Needs attention; how long a reason may be; whether a lot may be left empty
- BM-94: Who may remove (void) an order?
- BM-95: Which kinds of banner a patient alert can be, and how long a test result counts as new
- BM-96: Who adds and ends a patient alert?
- BM-97: Do teams require periodic recounts, and how often?
- BM-98: Does team stock warn when it runs low (PRD main 473)?
- BM-99: Is the supply screen shown at Complete when its suggestions are untouched?
- BM-100: How does the Quick encounter's Medication answer become an order?
- BM-101: Is a bag with an owner carried by its owner?
- BM-102: Are team kits managed on a Logistics phone in Assignment mode (PRD main 956)?
- BM-103: Which allergy words each platform item carries
- CO-16: May a push notification with a fixed sentence and a count go through a provider with no BAA?
- CO-17: What happens to an order the server finds unsafe after the fact, such as one given against an allergy the phone did not hold? (with Brooke and Mercy)
- CO-18: Is TB or HIV status in a patient alert a sensitive detail?
- CO-19: Which items' orders are sensitive details, and who reads them? (with Brooke and Mercy)
- TM-37: When does a run start and end, for its members' stock alerts?
- TM-38: Do restocks ever come from outside team stock (PRD main 967)?
- TM-39: When does a change whose answer keeps naming another hash show in Needs attention (plan risk 16)?
- BF-11: The push provider's accounts: a Firebase project and an APNs key from the Apple Developer account, and who owns them (PL-32)

Also: the intro counts 196 decisions (35, 103, 19, 39); the Brooke and Mercy intro names
BM-85 to BM-103; CO-16 and CO-19 join the rows due before the first real patient; "How this
document is kept" says where phase 6's rows came from. Rows reused, not repeated: BM-74, BM-77,
BM-63, PL-15, PL-19, PL-23, CO-1, CO-14, CO-15, PL-9.

## Checks (run from the worktree at the last commit)
- `pnpm -s format:check`: exit 0 ("All matched files use Prettier code style!"; `*.md` is ignored).
- `node tools/decisions-check.mjs`: exit 0 ("354 markers clean, 94 naming their row and 260 by rule").
- `node tools/card-check.mjs`: exit 0 ("3 cards clean").
- `node tools/phi-guard.mjs`: exit 0 ("1219 files clean").
- `git diff --check 1fe1632..HEAD`: exit 0.
- `gitleaks git --redact --exit-code 1 --log-opts="1fe1632..HEAD" .`: exit 0 after every commit.
- By script: section 13.4 holds 95 cards (T 27, R 36, X 32; I0 4, IF 1, I1 27, I2 17, I3 8, I4 12,
  I5 6, I6 13, I7 7), no duplicate id, every Needs names a card or unit; each of section 11's 35 rows
  is cited by its decisions row's Where with the same item number; the findings table has 95 rows,
  13 in part, 27/25/22/21 by lens.

## Open questions (for the coordinator)
1. Phase 7's design (`docs/design/phase-7-routes-runs.md` line 32) lists "Request supplies" as
   phase 6's; PL-34's default puts it in phase 7. That file is not this revision's to change.
2. Phase 7's design absorbs the outing with its lead as its only member ("The outing, absorbed");
   with `bag_outing_members` stored here, its migration should take the members as the route's.
   To check when phase 7's design is reviewed.
3. DC14 asked that the plan's section 7 gain the push provider's accounts. Section 7 is not in this
   revision's files; BF-11 holds it, and I7-close's row says the plan's section 7 gains it at the
   close. The coordinator may add it now.
4. CO-19 (who reads sensitive items' orders) is a candidate for "Decide early" in the decisions
   document (what a reader saw can't be called back); not added, since this revision edits phase 6's
   rows only.
5. A departure from both reviewers worth a second look: an item's sensitivity may be raised but not
   lowered, so `FIXED_FIELDS` (`packages/presets/src/rules.ts`) gains a "may only rise" list, and a
   platform version that raises it is taken in place for an untouched copy. Both reviewers said
   "fixed at creation"; that would leave every team that installed the platform's items before this
   phase (the preview's) with its Pregnancy test unmarked until an admin acts.
6. `CLAUDE.md` says local CI takes about 15 minutes; plan risk 12 says about 50. I0-split should
   leave one number in both (13.2 names the coordinator's `CLAUDE.md` edit with I0-split).
7. If I0-held's threshold needs a phone schema column, I0-held takes `_v5` and I1-local-db the next
   step (13.2 says so); the design's 6.4 says `_v5` for the field bundle on the assumption it does not.
8. TM-37's window (the service date's UTC midnight) holds a member of tomorrow's outing from the
   evening before in US zones, since teams carry no time zone; the portal formats days in
   America/Detroit (`apps/portal/src/components/SideBySide.tsx`), so a team time zone may be wanted.

## Working notes (decisions where findings disagree, checked against the PRD and the code)

- DP1 vs DR1 (sensitive items): DP1's three levels (`none`, `sensitive`, `treatment`), read as phase 4
  reads a sensitive note type and a treatment record section (`packages/forms/src/interp/visible.ts`
  `visibleAnswers`; `services/api/src/sync/records.ts` 450, 496). Every sensitive note type is
  Medical-only (`harm_reduction`, `psychological`, `sexual_reproductive` v1.json), so "read as a
  sensitive note" is `patients.view_sensitive` with the problem list's keys: DR1's sensitive
  projection (PL-23) exactly. Both reviewers said "fixed at creation"; not taken: the mark may be
  raised, never lowered, since lowering is what D132 guards against and raising is how the
  platform's marks reach teams that installed its items before this phase (FIXED_FIELDS,
  `packages/presets/src/rules.ts` 201). Platform marks: pregnancy test, sexual health kit, three
  safer-use kits, naloxone kit (DP1's list less the menstrual care kit, which PRD main 447 names
  among the Non-Medical bundles a Non-Medical visit offers, beside hygiene; asked in CO-19).
  Audit: DR8 (never the item, for any item) over DP1 (the item when not sensitive): naming only
  the others marks the sensitive ones by absence (CO-14's reasoning).
- DC9 vs DP7 (quick form): both say no mapping; DP7's supply screen line that opens the Orders
  screen on the chip is the concrete form of DC9's.
- DC21 vs DP20 (outbox category): DP20's `inventory`, "Encounter inventory" (PRD main 575's words).
- DC24, DR15, DP22 (who corrects): `inventory.manage` and `team.manage_users` (PL-19's Program Admin);
  DP22's `team.manage_presets` not taken.
- DP3 vs DR6 vs DU9 (who is held): DP3's members, with DR6's server-derived outing, the drain's second
  look and the date window; DR6's "hold everyone's push" not taken: with members known only those
  on a run need holding. DU9's portal reading becomes its own row.
- DC3 vs DR14 (`preset_error`): DC3's reuse of `DefinitionError` (`definition_error`, sentence at
  `sync_labels.dart` 94); DR14's new code not built.
- DU20 (platform allergy words): not taken (D140: nothing clinical invented); a row asks.
- DP5 (not carried): taken with a change: DP5's `not_carried` movement would have quantity 0, which
  its own 4.2 forbids; the act counts the item out to 0 (quantity may be 0 for that reason only).
- DP21's first point: the PRD says every order is checked (main 450); followed rather than recorded
  as a narrower reading.
- notBefore for an order is its visit's receipt, as an addendum's is (note-addendum.ts 81), so an
  order made offline in a visit the server did not hold is judged by the credential at receipt.

## Third pass, from the check (Nov 27)

The check (`check.md`, DK1 to DK24: 6 major, 18 minor) read the design at 5349bf1. Each finding
was checked against the PRD (saved copies) and the code at 1fe1632 before it was applied; all 24
were applied, two by another means than the check proposed (DK2, DK14), and DK5 by the first of
the two fixes it offered. Commits on `p6/design`, each backed up to `claude/p6-wip-design` after a
clean secret scan: d675109, 143d36e, 5b8f09b, 15e6539, 45edafc, 8277e2a, fc0ccbb, 0fd449d,
d8b531f. The full outcome per finding is in `revision-pass3.md` and the design's "What the review
found"; the working notes follow.

- DK1: reproduced with the check's `alert_effect.py`; the level rule (`pass3/fixed_rules.py`) was
  run over the check's two cases and 20000 random walks of 30 movements with minimums changed,
  turned off and items taken off the list: no second open alert, and the open set always equals
  the lines that are under. `count_absorbed`: alertEffect runs once after both rows, so an
  unchanged minimum opens and closes nothing in the pair's transaction.
- DK2: reproduced with `outing_window.py`. The check's "else the earliest that is not ended" was
  not taken as worded: read as now, "not ended" would move an order given during a run and synced
  after the run ended onto tomorrow's outing. `outingOver` now reads at a time `at` (`endedAt` not
  after `at`), so the window itself ends at the outing's end; `outingOf` picks the named outing
  among those, else the earliest. Worked by `fixed_rules.py` in three zones at 15:00 to 23:00 and
  for a late order of an ended run. Left: an outing never ended, read the next morning before
  12:00Z with no outing named, falls to yesterday's; the phone names its local date's outing, so
  only an order naming none meets it (TM-37 keeps the window's question).
- DK3: `append_audit` (0003) numbers a team's events in one chain with actor, device and request;
  confirmed. Only Program Admin holds `team.view_audit` among the standard roles (0002 87-97), so
  the join is CO-14's custom-role case, which risk 17 now names, alert id included.
- DK4: Billing/Data holds `inventory.view`, `patients.view`, `billing.view_codes` (0002) and so
  reads visits' authors and times; confirmed. Applied, plus the line's place: a hidden line is
  listed after the day's other lines, by item, so neither its place nor a cursor tells its time.
  Day-level residual on a day with one patient recorded in risk 21 for CO-19.
- DK5: weighed the check's alternative (keep the portal at any time). Took its default: BM-86
  already reads anyone on a run as a field user, and BM-87's flip is cheap either way. Recorded
  both costs: balances (a count below zero) still show on the portal to a field user mid-run,
  and under TM-37's UTC window someone on tomorrow's outing sees no portal alert from the evening
  before (risk 3, BM-87's recommendation).
- DK6: `refusal_fixes.dart` has Choose a visit (`visitsToChoose`, `moveToVisit`) and its words
  for a note it can't settle (`cannotRemoveRefusedNote`); `_choices` skips visits with no patient,
  so an order in a visit with no patient has nothing to choose and stays. I4-orders-store gains
  that file (`part of` the encounter repository; no other card edits it).
- DK9: `storeCreate` runs check, insert, history, audit, then `after` (records.ts 729-764);
  confirmed, so the flags are computed before the insert and `order.created` carries them.
- DK11: `counts.ts` 6-11 confirmed; phase 4's queue tiles are drawn for whoever may use them, with
  "None waiting" at 0, which the stock tile now follows.
- DK12: `flagChangeNotApplied` (review.ts 486-512) names the patient through `patient_of_change`;
  4.3's branch for `encounter_order` (through its encounter) gives the order's.
- DK13: extended: with a dispensed, unlisted item now not carried, the location's page would have
  hidden its −2; the stock read lists any row whose balance is not 0, marked "Not carried" (PRD
  main 959's words).
- DK14: in place of `stock_locations.set_up_act_id`, every count line is a movement, a line that
  matches being a row of 0 (quantity 0 allowed for `setup_count` and `recount`). A column on the
  location would hold a set-up's id only: a correction that changed nothing would still be held
  by no row (its retry re-run against later balances), would never end "Recount due", and would
  absorb no late order of an item it counted. With the kind in the body, no key is decided after
  a read, so 7's own-transaction sentence and D162's clause went.
- DK15: took the API-check option; `bag_outing_members` has one write (the outing's create).
- DK16: `RECENT_VISITS = 3` and the portal's chart carrying no recent visits confirmed
  (timeline.ts 29-31, 140-143). The phone's own unsynced lab orders count too.
- DK18: `referrals` has no `change_id` or `received_at`; `patient_consents` no `received_at`;
  `patient_flag_changes` has `change_id`, `approved_by`, `received_at`; every device key so far is
  one column (0009, 0021, 0024): confirmed. Took the 0026 option.
- DK20: the records route's description (routes/sync.ts 40-49), the visit read's `records`
  description (patients/schemas.ts 538-541), `Notice.kind` a plain string with descriptions
  (sync/schemas.ts 379-395) and plan section 7's "Phase 5's, from its review" list: confirmed.
- DK22: the platform's sensitive bundles (Safe smoking, Safer crack use, Injection, Overdose
  response, Sexual health) hold one line each (platform.json); confirmed.
- DK24: `ALLERGY_SEVERITIES` includes `unknown` and severity is optional (values.ts 162-174);
  `ReasonBox.tsx` says "Don’t put patient names here."; phase 4's `notesToFinishText` already
  words 1 in the singular.
- Not changed: plan section 8 (no risk moves; risk 15 already says "before the phase's screens",
  which 13.1 now matches); the card count (95: no card added or removed).
- Second pass's open questions: 4 (CO-19 in Decide early) and 7 (`_v5`) are settled by DK17 and
  DK21; 3 (plan section 7) is now I7-close's (DK20); 1, 2, 5, 6 and 8 stand.
