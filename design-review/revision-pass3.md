# Phase 6 design: third pass, from the check (DK findings)

Worktree `/home/user/sineobex/.claude/worktrees/p6-design`, branch `p6/design`, from 5349bf1 (the
second pass's last commit; base 1fe1632). Every commit backed up to `claude/p6-wip-design` after a
clean secret scan (`gitleaks ... --log-opts="1fe1632..HEAD"`, exit 0 each time).

Status: complete. All 24 of the check's findings (6 major, 18 minor) were checked against the PRD
(saved copies `scratchpad/prd/main.md`, `build-plan.md`) and the code at 1fe1632, and applied: 22
as the check proposed (DK5 and DK15 and DK18 by one of the two fixes each offered), two by another
means (DK2, DK14), with the reason below. None was wrong; none applied in part. Files changed:
`docs/design/phase-6-orders-inventory-alerts.md`, `docs/decisions-for-review.md` (phase 6's rows,
the intro's counts and "Decide early"), `IMPLEMENTATION_PLAN.md` (phase 6's row in section 4). No
code. Plan section 8: no risk moves. The working notes are the third pass of `revision.md`.

## Commits
- d675109 Revise phase 6's data model and rules from the check of the revision
- 143d36e Revise phase 6's sync, routes, screens and audit from the check
- 5b8f09b Revise phase 6's story, tests, defaults and risks from the check
- 15e6539 Bring phase 6's card list into line with the check's fixes
- 45edafc Record the check of phase 6's revision in its top matter and decisions
- 8277e2a Bring phase 6's decisions rows into line with the check's third pass
- fc0ccbb Say in the plan that phase 6's design was revised from its check
- 0fd449d Tidy phase 6's third pass: onRun, the outing tie-break and the day residual
- d8b531f Name the chart's lab orders in phase 6's Status row for I2

## Findings and outcomes
| Finding | Outcome |
|---|---|
| DK1 (major) | Applied. `alertEffect({openKinds, after, minimum})`: a kind opens when its line is under and none of that kind is open, closes when the line no longer holds; the writer reads the open kinds under the team lock; an absorbed pair runs it once after both rows. Reproduced with the check's script, and the new rule worked over its cases and 20000 random walks (`pass3/fixed_rules.py`): no second open alert. 3.8, 4.2, 5.2, 5.3, 10.2, D157, I1-tests, I1-movements |
| DK2 (major) | Applied, with a change. `outingOf`: the outing the order names when the server finds it, else the earliest. Not taken as worded: "that is not ended", read as now, would put an order given during a run and synced after it ended on tomorrow's outing; instead `outingOver` reads at the movement's time (`endedAt` not after `at`), so the window ends at the outing's end. Worked by script in Detroit, Chicago and Los Angeles. 5.2, 5.3, 10.2, D158, TM-37 (11 #3 and its row) |
| DK3 (major) | Applied. The alert events carry `alertId`, `kind`, `balance`, `recipientCount`, never item or bag, for any alert; I7-phi-pins pins that no event in a sync change's transaction names `itemId` or `locationId`. The remaining join (alert id to its row, for a custom role with `team.view_audit` and `inventory.view` without `patients.view_sensitive`) is CO-14's case, recorded in risk 17. 9, 10.2, D161 |
| DK4 (major) | Applied. A movement of an order the reader may not read shows bag, item, quantity, reason and day; no user, time of day or visit; listed after the day's other lines, by item, so neither its place nor a cursor tells its time (an addition). CO-19's question is widened in 11 #13 and its row; risk 21 records the reading and the one-patient-day residual. 7, 8, 10.2, 12, D156 |
| DK5 (major) | Applied, by the check's default. The portal holds a stock alert from anyone on an outing under way, as the phone and the push do (anyone on a run is a field user, BM-86); every portal read that shows an alert asks `alertVisibleTo`; balances still show, as the stock record. Story step 6: only the Program Admin sees it on the portal during the run; step 8: the portal shows it to all four. BM-87's default is now yes, its row naming the other choice and its cost under TM-37. 3.9, 5.3, 5.6, 7 (`onRun`), 8, 10.1, 10.2, 11 #5, 12 risk 3, D157 |
| DK6 (major) | Applied. `encounter_missing` is settled by phase 4's Choose a visit (`visitsToChoose`, `moveToVisit`, through `fixRejected`), never Send without the visit; with none to choose the order stays in Needs attention ("This can’t be fixed on this phone. Tell a Program Admin."), never withdrawn. I4-orders-store gains `phone/encounters/refusal_fixes.dart`. 6.1, 8.8, 10.2, D154 |
| DK7 | Applied: the Done when in Build plan 98's words at the top and in 1, its three roles named from Build plan 96; the story file quotes it (10.1, I2-done-when) |
| DK8 | Applied: step 1 receives 10 into team stock; step 9 asserts team stock 5 and no alert there; each person registers a push token (10.1, I2-done-when) |
| DK9 | Applied: `mayOrderItem` and the re-check run before the insert and their flags are written with the row; `order.created` is `storeCreate`'s, and the `after` step writes the notice, the flag events, the movement and the alerts (4.3, 6.1, 10.2, D154, I1-order-entity) |
| DK10 | Applied: an order that carries an override writes `order.allergy_override` whatever the outcome; no match is `clear`, pinned by a vector (5.3, 5.4, 6.1, 9, 10.2, D159) |
| DK11 | Applied: `stockAlerts` goes to every member; the tile is drawn for `inventory.manage` or above 0, "None waiting" at 0 as phase 4's queue tiles; step 7 reads 0 for each (7, 8.7, 10.1, I2-home-count, I5-home) |
| DK12 | Applied: `order_not_applied` names the order and its visit's patient; a held alert's or end's reject leaves `patient_alert_not_applied` naming its patient (6.1, 6.2, 6.3, 8.8, 9, 10.2, D153, I1-read-rule, I1-wire, I1-fake-*, I4-needs-attention) |
| DK13 | Applied, and extended: a balance row a dispense, void or absorbed movement makes starts not carried; a minimum counts only for a carried item; since that would hide an unlisted item's −2 from the location's page, the stock read lists any row whose balance is not 0, marked "Not carried" (PRD main 959's words) (4.2, 5.2, 5.6, 7, 8, 10.2, D152) |
| DK14 | Applied, with a change. The body names its kind; a set-up of a location set up since is 409 `already_set_up`, a correction of one never set up 409 `not_set_up`. In place of `set_up_act_id`, every count line is a movement, a matching line a row of 0: a column on the location would leave a correction that changed nothing held by no row, so its retry would re-run against later balances, it would never end "Recount due", and it would absorb no late order. With the kind in the body no key is decided after a read (7's sentence and D162's clause removed) (4.1, 4.2, 5.2, 5.3, 7, 8, 10.2, D152, D162, I2-counts, I6-count) |
| DK15 | Applied, by the API option: the members are checked when the outing is made, their only write, and `inventory-outings.test.ts` holds it; moved out of I1-migration-locations (4.1, 10.2, I2-tests, I2-outings) |
| DK16 | Applied: the chart answer carries `labOrders`, the group's lab orders of 7 days `orderShown` gives the reader, each logged `patient.viewed`; the phone imports them as records (`labOrderIds`) and adds its own (5.5, 6.3, 6.4, 7, 8, 10.2, D160, I2-chart-alerts, I2-fake-reads, I5-chart-cache) |
| DK17 | Applied: "Decide early" item 12, CO-19 (decisions document) |
| DK18 | Applied: the shape is `patient_flag_changes`' (`change_id`, `approved_by`, `received_at`); 4.2 lists `received_at`; `devices_team_id_key` moves to 0026, so every device key of the phase is composite (4, 4.1 to 4.5, I1-migration-locations, I1-migration-push) |
| DK19 | Applied: departure in 12 (risk 19); PL-31 cites PRD main 954 in 11 #23 and its row; 4.2's `note` and 9 point to it; D162 |
| DK20 | Applied: I1-read-rule adds `api/routes/sync.ts` (13.2: I1-read-rule, then I3-drain); I2-visit-orders adds `api/patients/schemas.ts` (13.2: I2-visit-orders, then I2-chart-alerts); I7-close adds plan section 7 (BF-11, CO-16, CO-19); I1-wire names the notices' descriptions |
| DK21 | Applied: (a) 6.3's "Not mirrored" names the portal's inventory routes; (b) 13.1: IF may move only to a wave before I4's; (c) 6.4 and D164: the next additive step, `_v5`, or `_v6` if I0-held took `_v5` |
| DK22 | Applied: a line a bundle suggested is read by the strictest marks among its bundle's items at that version, as the team holds them; CO-19's default says so (5.1, 5.3, 10.2, D156, I1-read-rule) |
| DK23 | Applied: reading in 12 (risk 20) and a new row, BM-104 (11 #36) |
| DK24 | Applied: (a) the stop's body without a severity; (b) push sentences and the Home tile singular at 1, pinned by vectors; (c) a count's and Not carried's reason box is phase 5's `ReasonBox`, "Don’t put patient names here." (8, 8.3, 8.7, 9, 5.3) |

## New decisions rows
- BM-104 (Brooke and Mercy): Who records a restock of a bag its owner carries? Default:
  `inventory.manage`, Logistics for any bag, its owner's included (PRD main 960); an owner without
  the key asks Logistics. Where: Phase 6 design 11 #36, 5.2, 7, risk 20.

Rows changed: BM-87 (default now yes, the portal held too), CO-19 (question widened to the supply
log; a bundled line; Where adds 7 and risk 21), TM-37 (the two-window tie-break; Where adds 5.3),
PL-31 (PRD main 954's reason; Where adds risk 19). "Decide early" gains item 12 (CO-19). The intro
counts 197 decisions (35, 104, 19, 39); the Brooke and Mercy intro and "How this document is kept"
name BM-85 to BM-104; the plan's phase 6 row too.

## Checks (from the worktree, at d8b531f)
- `pnpm -s format:check`: exit 0 ("All matched files use Prettier code style!").
- `node tools/decisions-check.mjs`: exit 0 ("354 markers clean, 94 naming their row and 260 by rule").
- `node tools/card-check.mjs`: exit 0 ("3 cards clean").
- `node tools/phi-guard.mjs`: exit 0 ("1219 files clean").
- `git diff --check 1fe1632..HEAD`: exit 0.
- `gitleaks git --redact --exit-code 1 --log-opts="1fe1632..HEAD" .`: exit 0 after every commit.
- By script: 13.4 still 95 cards (X 32, R 36, T 27; I0 4, IF 1, I1 27, I2 17, I3 8, I4 12, I5 6,
  I6 13, I7 7), no duplicate id, every Needs names a card or unit (the check's `cards.py`); each of
  section 11's 36 rows matches a decisions row with its item number, in its decider's section
  (`rows.py`); "What the review found" holds 119 rows (95 + 24 DK, 6 DK majors, 13 in part).

## Open questions (for the coordinator)
1. DK5's default has two costs worth a look before the build: under TM-37's UTC window, someone on
   tomorrow's outing (Logistics, often) sees no portal alert from about 19:00 Detroit the evening
   before; and the portal's balances, a count below zero included, still show to a field user
   mid-run. BM-87's row names the other choice (the portal at any time). A team time zone in the
   settings preset (PL-21's rule) would shrink the first cost and settle DK2's remaining edge.
2. DK2's remaining edge: an outing never ended, read the next morning before 12:00Z by an order
   naming no outing, is yesterday's. The phone names its local date's outing, so only an order with
   none meets it; TM-37 keeps the window's question.
3. DK14's rows of 0 put a count's matching lines in the supply log ("counted 4, 0"). Honest, and
   what makes the count hold its id; the supply log page may want to fold them under their count.
   No row asks; say if one should (BM-93's words).
4. DK4's day-level residual: on a day the team saw one patient, a hidden line's day points at them.
   CO-19 asks; a stricter default would show such lines with no day either, at the cost of the
   grant and billing exports' supply log (phase 10).
5. Still standing from the second pass: phase 7's design lists "Request supplies" as phase 6's
   (PL-34 puts it in phase 7); phase 7 absorbs the outing with its lead as its only member, where
   `bag_outing_members` is stored here; `CLAUDE.md` says local CI takes about 15 minutes and plan
   risk 12 about 50 (I0-split's edit); and the sensitivity mark that may rise but not fall (both
   original reviewers said "fixed at creation").
