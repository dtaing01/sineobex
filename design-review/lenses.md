=====code
## Your lens: the code as built (findings DC-n)

Check every claim the draft makes about the code, at 1fe1632. Start with section 2 (Ground truth), whole. Then check each path, function, table, column, migration number, permission key, route, synced entity, screen and test that any section names. For each claim, say whether it is right, stale (and what is true now), or missing (and what the draft should say).

Look hardest at what phase 5 built that the draft assumed, or now contradicts:
- items: the dispensing unit, the Medical flag, and the categories OTC, Rx, Labs and custom;
- bundles, field and condition supply mappings, and `suggestSupplies`;
- bags and their minimums, the status check, the team revision, and the phone's presets pull and its copy;
- what the phone holds offline of each.

Also:
- **The sync framework**: services/api/src/sync/entities/*, apply.ts, records.ts, read-rules.ts, review.ts and push.ts. Does each new synced entity the draft adds fit it as built: its load, its write, `readsRecord`, the receipt's details, quarantine, the hand-over, and the test server's mirror (apps/mobile/test/sync/fake_server.dart)?
- **The phone**: the local schema (apps/mobile/lib/sync/local_db.dart, now version 4, with `receipt_kept`), the outbox, the team index and its counter (team_index_versions, D142), the refreshers and the presets copy.
- **Migrations**: the next number is 0026. Does section 4's data model fit the conventions of migrations 0009 to 0025? That means team_id, row-level security policies, append-only triggers, the index counter's triggers (if anything phase 6 adds shows on the team index), and audit.
- **Permissions**: where the catalog and the roles' keys live, and which keys exist that phase 6 needs. The MVP allows no new permission types (CLAUDE.md), so name a key the draft invents that doesn't exist.
- **The portal's patterns**: the preset pages, refusals.ts, the stacked tables, expectReflowWithSpacing, and the Phones page.
- **Push notifications**: is anything for them built at all (a device token, a provider)? What would phase 6 add, and what account does it need?
=====prd
## Your lens: fidelity to the PRD (findings DP-n)

Check these against the design:
- every PRD line in section 1's In and Out tables;
- the Build plan's phase 6 lines (about 94 to 98: read the whole phase 6 block);
- every other main-tab line about supplies, orders, inventory, bags, stock, dispensing, restocking, alerts, allergies, banners and push notifications. Search the whole main tab for at least: bag, stock, dispens, order, inventory, restock, allerg, banner, push, notif, alert, Logistics, route lead, Labs, OTC, Rx, naloxone, minimum, count, supply, Non-Medical.

For each line, ask:
- Is it in the design, and in the right phase? Phase 7's routes and phase 5's admin pages are out.
- Is it read as the PRD says?
- Where the design reads a line a particular way, is the reading sound, and is it in section 12 (departures and readings)?

Then the gaps:
- What the PRD requires that the design leaves out.
- What the design adds that the PRD doesn't ask for.
- The Done when: does section 10's test hold exactly the Build plan's words? That is: 3 of an item a bag holds 1 of, the bag at −2, three roles alerted, nothing shown to the field user during the run.
- Each choice the PRD leaves open that the design must build as a default with a PLAN-OPEN marker, and who decides it.
=====rules
## Your lens: the rules that never bend (findings DR-n)

Read the design against the rules that never bend (CLAUDE.md) and the decisions that carry them: D5 and D146 (row-level security the second line), D40 (no legal names in the phone's index), D87, D98, D99, D136 to D149, and phase 4's for notes and the lifecycle.

- **Sync safety**, for each new synced entity (an order, a stock movement, an alert, or whatever the draft adds):
  - receipts confirmed by hash;
  - a rejected change never dropped, and its dependents held;
  - a rejection never stopping the queue;
  - what is created once, and what can change later;
  - conflicts. Two phones dispensing from one bag offline: the count goes negative, by design. Does the design say how both land, and what each phone shows?
  - the test server's mirror;
  - whether anything new shows on the team index, and so moves its counter.
- **Audit**:
  - every action's audit event in its own transaction;
  - what each event names: nothing beyond the existing rules. CO-14's lesson applies: an event can name a sensitive thing by its absence.
  - a refusal logged as phase 5's are.
- **PHI**, wherever it could appear:
  - push notifications, with no names or health details;
  - logs, URLs and page titles;
  - the allergy hard stop's override reason;
  - a stock movement's reason;
  - an alert's words;
  - what the phone keeps offline. D40: no legal names in the index.
- **Permissions**:
  - Existing keys only: the PRD allows no new permission types in the MVP. Which existing keys gate dispensing, restock, count correction, the supply log and alerts?
  - Do the three alerted roles (Program Admin, Logistics, route lead) exist as roles or keys today?
  - Row-level security is the second line: every list, count and decision names its team in its own SQL (D146).
- **Offline**:
  - The hard stop and the banners must work offline.
  - What happens when the phone's copy of the presets, or of the allergies, is old?
  - A dispense made before an item's change reached the phone.
- **Accessibility**:
  - every new screen in three themes, at 320 wide and at 200% text;
  - the hard stop's dialog: keyboard, screen reader, focus;
  - banners that never block.

For each rule, say where the design holds it, where it doesn't, and the fix.
=====units
## Your lens: the units and cards, and the tests (findings DU-n)

Read section 13 (units and a first card list), section 10 (tests) and the plan around them.

- **How the phase is built.** Phases 6 to 10 are built by the frontier model with helper agents, from a card index, as phases 4 and 5 were (D127; row PL-9 of docs/decisions-for-review.md). No card is written in full; the index is the work-list. Does section 13 say so? Does its index give each card a level (S, T, R or X), its files and what it needs first?
- **Phase 6's first unit carries phase 5's leftovers** (the plan's section 8, risks 11 to 16). It holds:
  - the D5 sweep: every synced entity's load by id, `fetchRecords`' team, flags.ts's id check and `requestWipe`. It uses the harness of sync.test.ts's describe "the review queue and the devices page, on a connection that bypasses row-level security".
  - split words in stacked tables: eight pages, with the R3 remedy;
  - a held answer that keeps naming another hash: VR3's remedy, a threshold to Needs attention and the backoff kept to that change alone;
  - the portal end-to-end job split across runners, which needs each spec file to stand without an earlier file's data.

  A focus ring for the whole app is its own unit, before phase 11. Is all this in the design, and in the right order?
- **The order of units.**
  - The schema and contract unit lands first, alone, with CI green. After it, units run in parallel only when they own disjoint files.
  - Check the file-ownership table: no file owned twice without an order, and generated files changed only through their generators.
  - Is the test server (level X) changed in the same unit as the server sync it mirrors?
- **The tests.**
  - Section 10 maps each step of the Done when, and each rule, to a test that bites.
  - The Done when runs on the API, on the phone (its test server, and the real API in `tools/live-sync.sh`), on the screens (three themes, 200% text, 320 wide) and in the portal, as phase 5's did.
  - Every rule that never bends has its test.
- **Size.** Is each unit one agent's work of a few hours? Is the whole phase's order realistic, with two agents at a time at most?

Report your findings, then propose a corrected section 13, as text.
