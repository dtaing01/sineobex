## What changed

This PR implements the Build plan of the [Sineobex Build & Strategy Plan](https://claude.ai/code/artifact/6f83b7b9-4134-4c36-ad0c-17a41eed3af3), phase by phase.

`IMPLEMENTATION_PLAN.md` is the plan this PR follows. It covers:
- architecture and decisions (D1–D149);
- how each regulation maps to code;
- CI/CD;
- defaults for open questions;
- what needs a person or an account;
- risks.

**Phases 0 to 5 are built and done. Phase 5, admin configuration, is done: its units P0 to P6 are on the branch, and its Done when passes on the server, on the phone, on the screens and against the real API. The whole phase was reviewed through three lenses, its fixes were verified twice by reviewers who had not written them, and every confirmed finding is fixed by a test that fails without the fix. Phase 6, orders, inventory and alerts, is being built: its first two waves have landed.**

**Picking up the work:** `CLAUDE.md` at the root holds the working rules, commands, the shared CI lock and how phases and units are run. Each phase has a design under `docs/design/` that opens with a **Status** section. Phase 5's table says how each of its units was built and how the phase closed. Phase 6's design is reviewed, and its Status table says which units have landed and what comes next. Its first wave carried phase 5's leftovers on the server and in CI.

**Choices left to a person** are all in `docs/decisions-for-review.md`, to be reviewed once the MVP (phases 5 to 10) is built, as the project lead asked on Nov 21. It holds 197 decisions, each with who decides, the default that was built, a recommendation, what a later change would cost and where it lives, and ten things that need a person or an account before the first real patient. Its first section names the eleven worth answering early, because a late answer means rebuilding several parts or cannot undo what was already sent. Nothing is asked mid-build. Each default is built and marked `PLAN-OPEN` in the code, and `tools/decisions-check.mjs` fails CI when a marker belongs to no row or a row's Where leaves out a file that holds one of its markers.

**Phase 0, setup and guardrails**
- pnpm monorepo; the website moves to `apps/website` and gains a Log in button.
- A checksummed migration runner.
- A runtime-neutral Hono API.
- An OpenAPI contract that generates the TS and Dart clients; CI fails on drift.
- Flutter and Next.js shells with three themes and the Demo banner.
- The PHI guard, plus the CI, security and preview workflows.

**Phase 1, foundation**
- Teams and memberships, OIDC sign-in with MFA, roles from a fixed permission catalog, and credentials.
- Server-side permission checks, with row-level security as a second line.
- A hash-chained audit log, written in the same transaction as each action.
- Portal administration screens.
- Phone sign-in, PIN and biometric unlock, and a wipe after 10 wrong PINs.

**Phase 2, offline data layer and sync (module 9)**
- Immutable change entries with hash-matched receipts and field-by-field reconciliation.
- Rejections, Needs attention and quarantine.
- Ed25519 device keys.
- Remote wipe for every database on the phone.
- The clock check, with sync that adapts to weak uplinks.
- Phones and Quarantine screens in the portal.
- Four adversarial review rounds; every confirmed finding is fixed with a regression test (D20–D24).

**Phase 3, patients**

Design: `docs/design/phase-3-patients.md` (decisions D25–D54).

- **Server.** Patients, aliases, allergies, consents, problems, problem notes and ID links all sync through the existing change protocol, each with its own permission check.
  - Demographics edited on two phones keep both values and open a review.
  - Legal name and birth date are admin corrections with a reason; a declined amendment is recorded too.
- **Search and duplicates.** One match formula in TypeScript and Dart, checked against shared vectors generated from Postgres.
  - Duplicates go to a queue (Merge / Keep separate / Not sure, each with a required comment), with exact undo.
  - A merge moves no rows and retires no ID card.
- **ID links.** 128-bit tokens carried in the URL fragment, with an offline issue that completes through a handshake.
- **Phone.** Intake with consent, edit through the intake form, search, the chart, problems, the ID card, field reviews and history.
  - It all works offline.
  - The phone's patient list holds no legal names and nothing derived from one.
  - A chart stays on the phone for 24 hours after it was opened, the team list for 7 days.
- **Portal.** Patient search and chart, history, identity corrections, the duplicate queue with side-by-side compare, merges with undo, field reviews and problem reversals.
- **Reviews.** Three adversarial reviews (server and portal; phone; phone screens) found 32 defects. Each is fixed with a regression test that fails when the fix is reverted.
- **The phone's test server is itself tested** against the API's rules (`fake_parity_test.dart`, `fake_reads_test.dart`, D52).
- **Compliance.** `docs/compliance/access-policy.md` states who sees what and the minimum-necessary reason for each; the HIPAA mapping, accessibility notes and risk analysis template are updated.

The done-when passes on the phone against the in-memory server and against the real API and Postgres: a made-up patient is found offline by a misspelled alias, edited, and flagged as a likely duplicate at intake.

**Phase 4, encounters (done)**

Design: `docs/design/phase-4-encounters.md`, with its two parts (`docs/design/phase-4/forms.md` and `lifecycle.md`) and an inventory of every field in the note-type specification. Four reviewers checked it against the PRD, the code, the rules that never bend and the card rules; their 95 findings are applied. The project lead decided on Nov 16 that the frontier model builds it with helper agents from the card index (`docs/plan/phase-4-encounters/README.md`). Each unit was built tests first, every rule was removed by a script to see its test fail, and each unit had an independent review before it landed. The design's Status section lists every unit; this is the short form.

On the branch:
- **Forms** (units F0 to F6 and E). The definition format with its schema, canonical JSON and hash; the resolver, the validator, the lock and the version rules; the eleven interpreter functions in TypeScript and in Dart, held to each other by 595 shared cases and by a golden file over every released note type (a reviewer ran about 900,000 generated calls through both and found no difference); the export; the note types on the server and on the phone, each checked against its hash; and the note form's fourteen kinds of field. Nine note types typed from the field specification are **released as version 1**: a released version never changes, so a change is a version 2.
- **The lifecycle** (units L0 to L7). Migrations 0017 to 0022: installed note types, the note lifecycle with its status trigger and the guard that keeps a signed note as it was signed, sign-offs, addenda, corrections, attestations, assignments and referrals. The content hash a signature covers is worked out the same way in TypeScript and in Dart (49,000 random notes through both, no difference). Then server sync for encounters and notes, with the Medical gate and the team lock; the online routes (the visit read, the timeline, co-sign and attest with their queues, assigning a departed author's note, notes not complete, Home's counts, and the EMS handoff PDF behind a recent sign-in, which names no legal name or birth date); the phone's sync store, which finishes notes offline and whose test server mirrors all seventeen rules of the lifecycle table; the phone's domain layer; the portal's pages; and the phone's screens. One new dependency, `geolocator` (MIT), asks Google Play services' location provider on Android (12.1 #32).
- **The Done when** (unit L7). One shared story, `packages/contract/test-vectors/encounters-done-when.json`: a resident charts a medical, wound and social visit as one encounter offline, saves and closes it, completes it later, and an attending attests it. The API, the phone on its test server and against the real API, the screens and the portal all pass it.

The reviews: eight waves of two to six reviewers each, then a review of the whole phase in two passes. Every confirmed finding was fixed with a test that fails without the fix, or settled by a recorded decision (D71 to D126). The blockers, in short:
- the EMS handoff carried a substance use treatment record. It now leaves out treatment records and sensitive diagnoses for every reader, as it already left out sensitive exams, and what reaches EMS does not depend on who exports or shows it;
- in server sync, seven ways a reader could learn what they may not see: a sign-off's hash over answers they could not see, the review queue's held values, a retry answered with the field unfiltered, and answers that do not count slipping past the hiding rules;
- a correction made while a diagnosis held a sensitive code was shown, text and all, to readers who may not see it (the demo case carried a buprenorphine dose);
- a note stayed locked on the phone for good after a Program Admin turned down two of its Completes, and a correction of a dropped or hidden answer was refused for good. Both were reproduced against the real API;
- a re-render of the visit page could make Co-sign or Attest send hashes the person never read;
- the correction sheet kept a patient's answer on screen after access to the team ended, and so did phase 3's patient picker, its What changed sheet and eight dialogs. Every sheet that shows a chart now sits in one freeze gate, and a test fails on any dialog without one;
- in the whole-phase review: an addendum that locked its visit for good; a visit screen whose Co-sign could send the hash of another copy of the note; conflicts that sent a summary and a teammate's answer to readers the sync read withholds them from; and a value sent back that followed the note rules but not the record's own read rules. Read rules now live in one copy, shared by the sync read, the review queue and every answer to a phone.

The closing documents were checked claim by claim against the code by three reviewers. Of their 36 points, one was refuted with the record and the rest are corrected, and two rules the documents relied on gained tests that fail with the rule taken out. Each unit's commits were also pushed to a backup branch (`claude/p4-wip-<unit>`), never merged, since the first builds of the screens and the portal were lost on Nov 19 when the build machine was replaced before they were pushed.

**Phase 5, admin configuration (done)** (`docs/design/phase-5-admin-configuration.md`). Its Done when: an admin adds a Labs item, a bundle and a secondary flag, and a phone sees all three after its next sync.
- **The design.** Every team setting becomes a preset: one head and append-only versions for eight kinds, written only online in the portal, each write with a recent sign-in and a reason.
  - Note types gain a head and are edited by fixed operations.
  - Patients carry flags, which sync as change records; one read rule hides a sensitive flag everywhere.
  - The platform's presets come from the PRD's own words.
  - Decisions D127 to D149, migrations 0023 to 0025.
- **Its review.** Four reviewers read it against the PRD and the code: 104 findings, 6 of them blockers. A revision in two passes applied 103. A check of the revision on Nov 22 found 20 more, and each was applied.
- **How it is built:** as phase 4 was (D127). The frontier model and helper agents work from the design's card index of 103 rows (37 T, 43 R, 23 X), writing tests first. A script takes out every rule to see its test fail, and each unit gets an independent review. Each unit's commits are backed up to `claude/p5-wip-<unit>`, which is never merged.
- **Where it is:** every unit is on this branch, and the phase is closed. Decisions D127 to D149 are in the plan's D-table, its defaults in the plan's section 6 (marked "phase 5"), and its risks in its design's 12.1 and the plan's section 8.
  - P0 holds migration 0023 (the preset tables and the note type head) and the `@sineobex/presets` package: the body shapes, `validatePreset`, the write rules, suggestions, the status check, and the platform data from the PRD's words. It also holds the team revision, and the installer that gives each new team, and both seeded teams, the platform presets.
  - The database holds the revision as well as the code. A team's revision never goes back, and a preset or note type head is refused unless it carries the revision its own transaction took. A route that forgets to take one therefore fails at once, rather than leaving a change that no phone's pull will ever fetch.
  - P1 holds the phone's presets pull and the eight admin preset routes: list, add, edit, archive, restore, take an update in place or as a new preset, history, and a tier's flag order. Every write goes through one store, with a recent sign-in, a reason and the team lock. P1 also holds their permission rows, the contract, and the demo team's own made-up item, bundle and bag.
  - The pull answers by revision and epoch, after the platform installer. It reads its rows and its revision in one statement, so a write that commits in between is never skipped.
  - An admin takes only the platform version they reviewed. A flag order carries each flag's version, so an order made from an old list can't undo another admin's change. A bundle that holds a medication stays Medical whatever moves its item.
  - P2 holds the phone's copy of the presets. Its table goes with the team's other server copies at every sign-out. The copy is pulled at each open, after each sync and on pull to refresh, and written in one local transaction. The Dart readers of every body, supplies and the status check are held to the same shared vectors as the server's. Team setup is a read-only screen of the team's items, bundles and flags.
  - A copy written by an older version of the app is pulled whole again, so a preset that version couldn't read comes back after an update.
  - P3 holds the portal's preset pages. A hub shows each area's count and an Update available badge. Categories, items, bundles, flags, condition supplies and bag minimums each have a page with Remove and Restore, a history and Sineobex's update offer. P3 also holds the portal half of the Done when.
  - The pages hold no rule of their own (D114). Each refusal the API gives has a plain sentence beside its field, and a refusal caused by another admin's act meanwhile says so on the page.
  - P4 holds note type editing. An admin changes a note type through fixed operations: rename it, hide a part and show it again, reword a label, add, reword, retire or move an answer, add a field or a section, and copy a section from another note type. One function says what an edit may not touch: the Red flags note, required, consent and chaperone fields, and every mark that decides who may read a note. No operation writes a mark, and each publish passes phase 4's validator and version rules, so every note already written reads as it did. An answer change also goes into every note type that shares the list through `mapsTo`, so the quick form and the full module keep one list.
  - The note type installer now decides each platform note type as the preset installer does, under the team lock and with a revision of its own. A type the team never edited gets the platform's next version in place; an edited one is offered it; a team's own version is never overtaken. A version under which one of the team's supply mappings would fire on an answer some readers may not see is only offered. Phones list only a team's active note types, and every version still opens.
  - The portal gains the note types list, the editor and the field supplies page. The editor holds its changes until Publish, and keeps them through a dropped connection or a stale sign-in, since no browser storage may hold them.
  - The first part of P5 holds migration 0024. A patient's flags are a record of changes: each set or clear is its own record, created once and only ever marked Entered in error, so two phones never overwrite each other's flags. The current flags are worked out from them the same way in TypeScript and in Dart.
  - One read rule hides a sensitive flag everywhere it is read: the sync read, the review queue, a retry's answer, the chart, the team index, search and the flag routes. The audit log names no flag for any flag change, so a sensitive one reads as any other (CO-14). The phone's entity and its test server copy the API's rules, each held by a case of the same name.
  - The second part of P5 holds the flag screens. On the phone: the profile's flags row and its Change flags sheet, a risk level at intake, each patient row's pill and the list's Risk level and Conditions filters, offline from the team index, "Status check due" on the problem lists, and Needs attention's two fixes, Choose a flag and Change the reason. In the portal: the header's pills, a Flags panel with the history, Set or clear and Entered in error, and the search's flag filters, sent in the POST body. The seed gives two demo patients a made-up flag each, in every demo environment.
  - A change confirmed on the phone is dated by its own time, and by when its receipt came, until a chart dates it, so a phone clock a few minutes off can't reorder a patient's flags.
  - The first part of P6 holds the Done when on four layers. On the API, in a scratch database: each write's version, revision, head and event, its audit event in the write's own transaction, and step 5's two refusals with nothing written. On the phone against its test server: the first pull, the pull after the admin's three writes, Team setup, and a flag set offline and synced. On the screens: Team setup and the flags sheet in the three themes, at 200% text and at 320 px, offline. Against the real API, last in `tools/live-sync.sh`: steps 1 to 8, with every pulled body read by the phone's readers.
  - It also settles 20 of the 26 points the unit reviews left for later (two were settled before; the phone's receipt bookkeeping and how its offline flag list is logged go to the whole-phase review; TM-36's flag colours, a person's choice, and a case no phone can reach stay as they are). Migration 0025 links a note type taken as a new one to the platform note type it came from, so the platform's later versions reach it and not the one it replaced. The editor offers Show again for a part a published version hid, and the field supplies page names a hidden field or a retired answer in the words it last had. A take names the state it was reviewed in, so another admin's Remove or Restore meanwhile is never undone unseen. A field supply map can't be restored onto an answer only some people may read, and a note type can't be renamed into a title another one holds. On the phone, the flag list lists everyone who carries the flags, 50 at a time with Show more, and a search the flag filters narrow logs only the patients it shows.
  - The second part of P6 is the whole-phase review and the close. Three reviewers found 17 points, 4 of them major. A lost answer's retry dated a flag change by when the answer came (S1). The review queue listed a held change of a flag hidden from the reviewer (A3). A preset's long word pushed its page sideways at 320 px (X3), and a chosen filter's words were cut off on its chip (X4). Sixteen are fixed; one is carried as a risk.
  - Two verifications of the fixes found 20 more. The main one: no rule on times can tell which team index holds a phone's own flag change, since a push can wait on the team's write lock while an index is worked out without it. A flag change's receipt now carries the team index's counter that its change set, and the phone compares counters (D142). Also fixed: a run waiting on a push no longer downloads the team index after the push brought a wipe order; the review queue and the Phones page name their team in their own SQL, with row-level security the second line; and four portal pages that scrolled sideways at 320 px now reflow.
  - Left for phase 6's first unit, each in the plan's risks:
    - the row-level security sweep of the synced entities' loads by id;
    - split words in stacked tables;
    - a held answer that keeps naming another hash, which holds the backoff for every later push.
    - A focus ring for the whole app is its own unit, before phase 11.

**Phase 6, orders, inventory and alerts (being built)** (`docs/design/phase-6-orders-inventory-alerts.md`). Its Done when: dispensing 3 of an item a bag holds 1 of leaves it at minus 2 and alerts the Program Admin, Logistics and the route lead, with nothing shown to the field user during the run.
- **The design.**
  - A count is a sum of immutable stock movements, never a number a phone writes, so two phones offline can't conflict and minus 2 is plain arithmetic.
  - Phones send orders, and the server writes their stock movements. An order is never refused for a judgment rule, since the item is already handed over: a missed allergy, or a credential that may not order, is stored and flagged for review.
  - The allergy hard stop is one pure function, run on the phone and again on the server.
  - Stock alerts open and close with the balance, in the movement's transaction. Nobody on a run is shown one, and no phone shows a count.
  - Push text comes from a fixed list of sentences with a count, and no new permission keys are added.
- **Its review.** The draft was written on Nov 14, before phase 5 was built. Four reviewers read it against the code as built at phase 5's close (`1fe1632`) and against the PRD, which has not changed since Nov 21. They found 95 points, 4 of them blockers. Each was checked against the source before it was applied: 82 whole and 13 in part. A check of the revision found 24 more, and all were applied.
- **How it is built:** as phases 4 and 5 were (D127, and PL-9's default), from a card index of 95 rows (27 T, 36 R, 32 X). Its first unit carries phase 5's leftovers:
  - the API's own team filter wherever row-level security was the only line;
  - the portal's end-to-end job split across runners;
  - a change whose answers keep naming another hash, or refusing the one it sent, shown as a sync fault with its own backoff;
  - the stacked tables' split words.
- **Its first wave (Dec 2).** Two of the first unit's four parts, built side by side:
  - **The API's own team filter** (I0-sweep). Row-level security was the only line in places where the API should name the team in its own SQL (D5). Every synced record's load by ID now names it, and so do the records read, the flag routes' ID check and a remote wipe. A scan of the whole API found fifteen more reads and writes by ID in nine files, each now fixed. Row-level security held every one of them. Without it, two would have let a person on two teams reach the other team: a push through the phone registered there, and that team's notices. Each fix has a case that runs the handlers on a database connection that bypasses row-level security, with two teams' data. Of the 48 team conditions the sweep added, 46 fail a case when taken out. The other two sit behind an earlier check that refuses first.
  - **The end-to-end job in four shards** (I0-split). The portal's 250 end-to-end tests run on four runners, each with its own database and about 6 to 8 minutes of tests against a 25-minute limit. One check, which branch protection requires, passes only when every shard has. Each spec file passed alone on a fresh database, so none depends on another's data. Local CI now runs the database and API suites side by side, but it is barely shorter (48 minutes), since each suite already keeps the machine's four cores busy.
  - **A test that read the real clock.** From Dec 2 one phone test failed on every commit. It typed 1 December into a date that can't be in the past, and the field held it to the phone's real clock instead of the test's. The note form's and the correction sheet's date fields now use the screen's clock, and the tests type dates relative to the test's clock. The screen's today is required wherever a date's range is held, so the compiler stops a new screen that leaves it out.
  - **Its review.** Two independent reviewers found five problems, each now fixed with a test that fails without it. One looked at the sweep's completeness and tests, the other at the right team in every call, the split and the date fix. Three were places where the team was still left to row-level security. The review queue's patient of a held change was read in SQL by ID alone; migration 0026 now names the team in all fifteen lookups. The receipt a change follows or answers was read across teams. A desk's card under another team's card ID answered 500, and now answers 409. Two were gaps in the tests: the bypass cases' digest of the other team's rows left out tables a handler could write, and the end-to-end gate's test took a gate allowed to fail as standing for the shards. A second review of the fixes found one more gap. The team test of `patient_of_change` held only 0026's own body, so a later migration copying an older body forward would pass. Its last case now checks the newest body, and the synced-entity pattern tells phases 6 to 10 to start from it. CI's workflow now refuses `continue-on-error`, which would let a failed shard pass its check.
- **Its second wave (Dec 4).** The first unit's third part and the focus ring, built side by side:
  - **A stuck change** (I0-held). A change whose answers keep naming another hash, or keep refusing the hash it sent, used to hold back every later push. It now backs off on its own, counted in its own outbox row so an unlock or a restart doesn't reset it, while every other change goes at the next tick. After three pushes in a row it shows in Needs attention as a sync fault: still unconfirmed, never let go of, and still trying. Only the person's own Sync now, or Wait when signing out, sends it early. A fault doesn't block Complete, since nothing on the phone ends one (BM-105). Its card says to tell a Program Admin, who has no tool for it yet (PL-36).
  - **One focus ring for the whole app** (IF-ring). It is drawn at the root round whatever the keyboard focuses, above every page, dialog and sheet, and shows only after a key press, as the web's `:focus-visible` does. It follows the control's own shape, and where an outside ring would be cut off it is drawn inside the control's edge. It is at 3:1 or more on every fill a ringed control sits on in the three themes (lowest 3.66:1). Each Tab stop is scrolled on screen with room for its ring, in either direction. Tab's round of a page, a sheet or a dialog meets every stop once, in reading order with each list's stops together, and comes back inside it; a list is built whole for a frame before Tab enters or leaves it, so its true first or last row is reached, and a page with nothing to focus is passed over. A control the keyboard is on stays in sight when a line goes in above it, such as the reason a press was refused, and when the focus comes back to it as a dialog closes; the ring never fights a person's own scroll or the app's.
  - **Its review.** Two independent reviewers found ten problems. Nine are fixed, each with a test that fails without the fix, and one is kept on purpose. The two blockers were at a removal's hand-over: a change the server held under another value was counted as handed over on the hash the phone sent, so the removal's wipe deleted the only copy of the phone's value. The hand-over now answers with the hash the server holds, and the phone keeps every change it didn't take, locked. A receipt for another record carrying the same value had confirmed a change the server never applied. A receipt or a held change now answers only its own change, and any other change under its ID is refused (D166). The other fixes: Tab and Shift+Tab bring a control on screen with room for its ring; New patient's boxes round its name fields left Tab's order; a segmented button's segments are ringed inside its outline; each Needs attention card's heading is a header of its own; and a test holds the fault list's filter. The ring drawn over a closing dialog or a snack bar is kept, since it shows where the focus is. One test outside the fix units expected a forced sync to send a stuck change early, and now waits out its retry. An independent verification of the fixes found the sync side sound and two faults in Tab's round of a page: at a page's end Tab left the page for a control off screen, and around a long list a round closed early or met a stop twice. A second ring round fixed both; its own verification found a keyboard trap on a tab page with nothing to focus (older than the ring), a frame lost to a whole-list build on Tab's every press, and the date picker's year grid entered a century away. A third round fixed those, a tall row's name hidden under the Patients tab's search box, and three saves that moved the focus off the page; its verification found the test check passing a stop a dialog cut off, and a refused button pushed off the screen. A fourth round fixed both; its verification found a refused button still left off the correction sheet at 115% and 120% text, a person's held drag and the note form's glide cut short, a growing section followed for one frame only, and the control a closing dialog gives the focus back to left out of sight. A fifth round fixed those; its verification found Tab throwing on every press on the patient chart wherever its timeline lay past what its list lays out (older than that round), and four smaller faults in keeping a control in sight. A sixth round fixed those with one rule for a control's place on the page, and took every screen a person reaches by keyboard into Tab's round test; its verification found no fault a person meets, and one test that passed without the rule at 100% text, fixed on landing. The ring's own Tab order took six rounds to hold, so whether to keep it or lean on Flutter's own is a decision for the project lead (PL-37). The rounds also found that most screens lose a control's focus, and TalkBack's, when a line goes in above it: IF-keep sweeps every screen in wave 3, beside I1a. 192 bites, re-run by script on the landed head, take out each fix and the wave's main rules one at a time, and each makes a test fail on an assertion. Every check CI runs passed on this head (below).
- **What needs a person:** 40 new rows in `docs/decisions-for-review.md`, each a default built for review. Among them are the push provider's accounts (BF-11, PL-32), counsel's question on push (CO-16), which items' orders are sensitive (CO-19), and three the second wave's build found: who fixes a sync fault, and with what (PL-36), whether a fault blocks Complete (BM-105), and whether to keep the focus ring's own Tab order (PL-37). The plan's section 7 lists them.

**The two-model build, ready for when a machine can run it**

The plan was for two models to build phases 5 on. A small local coding model would write the code, one short task card at a time, and decide nothing. A frontier model would plan, write the few parts that are too risky to hand over, and audit everything the small model wrote. No machine here can run the small model. Until the project lead names a phase for it, phases 6 to 10 are built as phases 4 and 5 are (row PL-9 of the decisions document). What follows is ready for that phase.

- **How it works:** `docs/plan/README.md`.
  - A card is at most 90 lines: a goal, what to read (exact lines, at most 200), what to write (a new file, a whole file or a line range), numbered steps, the tests, one block of commands, and an audit list for the frontier model.
  - Four levels say what stands between a card's code and the branch: a machine check (S), tests written first (T), the auditor reading the diff and the screen (R), or the frontier model writing it itself (X).
  - Level X is the sync core, the phone's store and test server, sign-in, migrations with policies, and CI.
- **The card driver:** `tools/card-run.mjs` runs one card with a local model that makes no tool calls. The coder model the cards are written for cannot make them, so an agent tool cannot drive it.
  - It sends the model the standing rules, the card, the lines to read and what is now in each place the card changes. The model answers with each part whole.
  - It writes the parts to the card's files and no others, runs the card's commands and no others, and asks once more with what went wrong. Then the card goes back to the planner.
  - It refuses a reply that leaves lines out, is a diff, carries line numbers or was cut off.
  - It sets the model's window with every request and stops if the runner would cut the prompt. Left alone, the runner gives a model 4,096 tokens on a small graphics card and drops the middle of a longer prompt without a word.
  - It commits nothing unless asked, and then only on a `work/` branch, marked "not audited". That is how the work reaches an auditor on another machine.
  - `docs/plan/implementer-rules.md` holds the ten rules sent with every card. `implementer-rules-agent.md` keeps the rules for a model that can call tools.
- **Recipes:** `docs/plan/patterns/`.
  - Twelve are built from the smallest good example in the code. A checker read every line range, helper and command they cite against the code and corrected ten of them.
  - A thirteenth covers form definitions.
  - Each ends with the list the auditor checks. The planner copies the lines that apply into a card's audit list.
- **A CI check for cards:** `tools/card-check.mjs` fails the build when a card lacks a section, runs too long, touches an always-X path below level X, asks for too much reading or rewriting, names lines or files in a form a program could misread, has a generated file written by hand, or names a file that neither exists nor is made by a card it needs. It also fails when a document under `docs/plan` names a model.
- **Phases 5 to 10 and 12:** one draft design each under `docs/design/`, to a fixed outline.
  - Each was checked against the reviewed phase 4 design and the phases before it.
  - Each ends in a first list of cards by level: 514 cards between them (20 S, 167 T, 147 R, 180 X).
- **The factory readiness handoff** (`docs/plan/factory-handoff/`, added by another session): a review of whether the cards can run through an external orchestrator, with proposed corrections to the plans. One is applied to phase 4: server sync lands in the same push as the phone's test server. The rest stand as proposals for phases 5 on; its README carries a dated note saying so.

**Fixes made along the way:**
- a race in the test database helper;
- a nullable contract field that could never be null;
- an axe check that sampled a theme fade mid-transition;
- custom role names of 28 or more characters failing with a 500;
- name keys drifting between Postgres 16 and 17, because their `unaccent` dictionaries differ (`normalize_name` is now pinned, migration 0015);
- an `openapi` script in the API's `package.json` that pointed at a file that never existed (removed);
- a signed-in person asking for a team they don't belong to, or a suspended team, was refused with nothing in the audit log; each such refusal now writes its event, to the platform chain;
- the preview deploy could be started from any branch; it now runs from `main` only;
- the portal's admin done-when test ran past its 30-second budget once while other suites shared the machine; like the long Phones queue test, it now has the slow budget;
- a fresh build machine's Postgres has no password for the tests' user, and the browser's path had changed: CLAUDE.md now says how to set up both;
- phase 3's patient picker, its What changed, Which is right? and Is this Del? sheets, and six of its dialogs kept a chart's details on screen after access to the team ended (found by the phone screens' review); they now close or show only why;
- `docs/setup.md` told whoever sets up branch protection to require a check named `Portal build and accessibility`, which no job reports, so every pull request would have waited on it for good. It also left out four jobs, so a red run of one of them would not have stopped a merge. It now lists every job, and a test holds the list to `ci.yml`;
- Next.js 16.4.2 → 16.4.5 and Hono 4.13.13 → 4.13.16 (with its Node server 2.1.5 → 2.1.6), for published advisories. Next.js had begun refusing to build. Two of the Hono advisories let a request skip middleware, and the API checks permissions in middleware. One advisory remains, in `minimatch` under the lint tooling; it is fixed only in a new major version and runs only on our own glob patterns at build time.
- three phase 5 database tests compared text the database sorted with a list sorted in code, which holds only where the database sorts by code point. GitHub's Postgres images sort by en_US rules, which pass over `_`, so both Postgres jobs went red on `baaf25a`. The tests now order `collate "C"`, and CLAUDE.md says how to make a local database sort as CI's do (`f599e28`).
- the portal's case that holds review R3 (no word split in the Flags history) counted a line break after a hyphen as a split. Where the line breaks moves with the width of the history's time column, so the case failed whenever the hour in the portal's time zone has two digits, and CI would have gone red by the time of day. It now reads the pieces between hyphens as the words, and still fails when a word is split mid-word (`e24a822`).
- the portal's end-to-end job outgrew its 25-minute limit on GitHub (it was cancelled at 234 of 248 on `7817a99`); it was given 40 minutes, and since phase 6's first wave it runs in four shards, each with 25.
- the Android debug build failed on `1fe1632` before compiling anything: Maven Central answered 429 Too Many Requests while Gradle resolved its plugins. The job had no Gradle cache, so every run fetched them again. It now caches them, and only a run whose Gradle files changed meets the rate limit.

**Open decisions** (the short form; every one of them, and every default built since, is a row of `docs/decisions-for-review.md`):
- **Phase 4.** `docs/design/phase-4-encounters.md` lists the questions whose answers would change the design most. The first: who may co-sign or attest a note that has a sensitive exam. The clinical and screen choices in the note types, the sync, the note form, the online routes and the phone's domain layer are an engineer's defaults until Brooke and Mercy or the team review them. Each is an open default in the forms design's 10.1, the lifecycle design's 12.1 and the plan's section 6 (92 for phase 4, six of them from its review). Among the newest:
  - what Expand does when the visit already holds a note of the full type (it opens that note and copies nothing);
  - what of the patient the EMS file's header carries (today the preferred name, age and allergies), and the time zone of its times;
  - whether any note of a sensitive type, sensitive exam finding or sensitive diagnosis should ever reach EMS (today none does; for counsel too);
  - gestational age bounded at 45 weeks;
  - records made at a visit staying with its first patient when the visit is moved;
  - a departed author's note that nobody left on the team may see all of: today it stays in Notes not complete (12.1 #31);
  - whether Use my location may ask Google's location service, as it does on Android wherever Google Play services is on the phone (12.1 #32; for the security questionnaire and counsel).

  Released versions keep their defaults; a change is a version 2.
- **How phases 6 to 10 are built (PL-9).** By default, by the frontier model with helper agents, as phases 4 and 5 are, while no machine here can run the small model. Once one can, `docs/plan/README.md` ("Which model") says how to choose the model: run the same three cards with each model that fits the machine, then compare the runs' records and the audit.
- **Android's clipboard rule.** The PRD says to clear a copied ID link as the user leaves the app. The build clears it after 60 seconds instead, so the link can be pasted into another app. I recommend either changing the PRD to match or restoring the rule and adding a share sheet. It is marked `PLAN-OPEN` in the code and in the plan's section 6. Since phase 4, text copied from a private box goes through the same private copy and says “Copied. It clears in 60 seconds.” On Android 10 and later that holds only while the app is in front. A copy whose minute ends in the background is cleared once the app is back in front, and on any Android not at all if Android ends the app first. The ID link has the same gap. I recommend settling both before real PHI, with a check on a device (plan risk 10).
- **Per-user rate limiting.** I recommend the API gateway in phase 12. Until then, a signed-in person's refused requests each add a row to the platform audit chain.
- **A Program Admin's credential after appointment** (phase 1's module 1; it came up while building phase 4's Done when). Only a platform owner who is also an active member of the team can change it, through the team's credential route, with a recent sign-in and a reason, and it is logged. An owner outside the team has no route, and no Program Admin can change their own or another's. An owner can instead remove the Program Admin and appoint them again under the right credential (another first, if they are the team's last). Or an owner can appoint themselves the team's Program Admin, which works today but gives them the team's patient data, is logged and needs no reason. I recommend an owner-console route that changes the credential with a recent sign-in, a reason and its audit event, where another Program Admin of the team may lower it but never raise it, and a reason on every appointment an owner makes. It is a row in the plan's section 6.
- The plan's section 6 lists phase 3's questions for counsel, for Brooke and Mercy, and for the team, each with the default that was built, and phase 4's defaults.

## How it was tested

`tools/ci-local.sh` runs everything CI runs except the Android build. It passed on `e4b9c56`, this head, in a clean worktree, against a database that sorts text by en_US rules as CI's do.

- Lint, format and typecheck across all packages, plus the secret scan, the PHI guard, the task card check and the decisions document check.
- DB tests (365) and API tests (1,739) against real Postgres.
- Contract tests (23), including the shared vectors that the API and the phone both read and the rule that keeps names, birth dates and search text out of URLs.
- Forms package tests (2,555) and presets package tests (696), and the forms drift check: the export and the golden file are written again and compared with what is committed, and the lock may only grow.
- The Edge Function bundle runs under Deno.
- Flutter analyze is clean and 4,495 phone tests pass.
- The phone against the real API and Postgres: 29 tests. They cover the sync scenarios, among them the held Completes of the store's blocker; the patients done-when; the domain layer's Expand, Complete, corrections and online routes; phase 4's Done when, steps 1 to 7; and phase 5's, steps 1 to 8, with the flag change's receipt naming the team index's counter.
- Portal: 598 unit tests, and 250 Playwright + axe tests in four shards covering every screen in three themes and at 390 px, and the preset, note type, Phones, Team members and owner pages at 320 px, with and without text spacing.
- The repository's tools: 179 tests. They cover the card check, the card driver (its tests run the tool itself, in scratch repositories, against a stand-in for the model runner), the PHI guard, the decisions document check, the setup page's list of required checks, and the end-to-end shards: CI's matrix, its gate and local CI's count held to one another.

GitHub CI runs the same checks on every push, on Postgres 16 and 17, plus the Android debug build.

**Phase 4.** Each rule was taken out by a script to see a test fail; survivors were fixed by a new test or by deleting code that could not change an answer. Every review fix comes with a test that fails without it. The designed database writes (28 of them, from creating a note to attesting it) were replayed as the application role, and every write the design forbids was refused with a class 23 error, which the sync stores as a rejection rather than stopping a phone's queue. The interpreter's answers were compared with evaluators the reviewers wrote from the design over thousands of generated forms and answer sets, and the Dart interpreter and content hash with the TypeScript ones as above. Before the release, the reviewers ran the Dart and TypeScript interpreters over thousands of generated answer sets on every real note type and found no difference; the golden file now keeps it so. A permanent test holds the validator's idea of what can show to the interpreter's, and `real-definitions.test.ts` holds what Normal fills, what each reader sees and what Complete needs on the released note types. The sync's reviewers attacked it with each kind of reader (a CHW, staff with and without each sensitive key, an admin, a removed member, another team) and with retried, held and concurrent changes; the phone's test server is held to the API rule by rule. The online routes' reviewers read every route as each of those readers and compared what it gave with the sync read, drove every co-sign and attestation rule through the routes, and ran the whole API suite three times to find the test that failed only sometimes. The note form's reviewers read its semantics tree, measured contrast the automated guideline skips, and typed into it one key at a time. The store's reviewers drove every rule through the phone's test server, held for review, refused, retried and lost receipts included, and reproduced the blocker against the real API, where a case now holds it. Migration 0022's foreign key names the note with its team, so a notice can never name another team's note. D108's recap lines are tested with a reader who may not see a section, a treatment record or a diagnosis. The domain layer's reviewers compared what each kind of reader is shown on the phone with what the server's sync and visit reads give the same reader, found no difference in the Dart copies of the server's read rules, and reproduced the stuck corrections against the real API, where cases now hold them. The portal's reviewers drove each page as every kind of reader against what the API gives that reader, attacked its route handlers with cross-site requests, re-renders, double presses and dropped connections, and reproduced the blocker end to end; a scripted reversal of every fix shows its test fail. The whole phase's reviewers attacked it with the same readers across the phone, the API and the portal at once: a sign-off refused beside the addenda that name it, a credential lowered offline, a role that loses a key between a push and its retry, a store frozen with a dialog, a picker or a sheet open, and a keyboard and a screen reader on every new control. The portal's handoff test failed twice in about fifteen runs during the review: its PDF reader lost a stream's last byte whenever that byte was a carriage return, about one page in 256, and the page's text changes only in its times, so the failures came and went with the time of day. Both PDF readers now read by length, and a test fails without the fix.

**Phase 5, unit P0.** Its tests were written before its code, as shared vector files the phone will read too. A script took each rule out in turn: 163 removals in the build, and 45 more for the review's fixes. Each one was noticed by a test. Two reviews, one of the storage and one of the rules with the data, found 13 points. Nine are fixed, each with a test that fails without the fix, and four are settled in the documents. Among them:
- names are compared as the database folds them, not as JavaScript does;
- a preset whose current version cannot be read is held, and never installed again;
- a team's revision can never go back.

A further review of the stricter head guard found 5 points, one reader on its soundness and one on its tests. The three test gaps are fixed, and the design now states the rule the guard holds. Six deliberate breakages of the guard each fail a test.

**Phase 5, unit P1.** The Done when's story and the route tests were written before the routes, and each test failed until its route was built. A script then took each rule out of the store, the pull and the routes in turn. Each removal was noticed by a test, or is one of two checks on the same thing (a recent sign-in, a reason), which are noticed when both are removed. Two reviews, one of sync safety, storage and permissions and one of the rules, PHI and the contract, found 11 points, 4 of them major. Each is fixed with a test that fails without the fix, checked again by reversing each fix at its own commit. Among them:
- an admin could take a platform update newer than the one they reviewed, since any phone's pull may offer one in between; a take now names the version reviewed, and a newer one is refused as stale;
- an item moved into a medication category could leave a Non-Medical bundle holding a medication, through an edit, an update, a restore or the installer at a pull; each is now refused, or held back until the bundle is Medical;
- a flag order sent from an old list could undo another admin's change unseen; it now carries each flag's version, and a changed one refuses the whole order;
- the team lock's rule rested on the database's default isolation level, which nothing set; every API transaction now begins read committed.

A third review of the flag order's change found two test gaps, both fixed.

**Phase 5, unit P2.** Its tests were written before its code, against stubs, and each failed until its code was built. A script then took each rule out in turn. Where no test noticed a removal, a test was added until one did. Two reviews, one of sync safety and the test server and one of the Dart readers and the screen, found 4 minor points. Each is fixed with a test that fails without the fix:
- an online run that found the team index too old cleared the presets it had just pulled; the presets now pull after the index's refresher;
- any 403 cleared the copy, though a member who must sign in again or accept new terms is still a member; now only the API's `not_a_member` clears it;
- Team setup dated the copy by the server's clock, while Home dates the same sync by the phone's; both now use the phone's;
- two of the test server's fault rules had no parity case.

The reviewers ran the phone's body reader against the server's schemas on 140,000 generated bodies, and the phone's supply suggestions against the server's on 110,000 cases. They ran the status check on 100,000 instants near its window's edge. They found no difference. The test server's pull answered as the API did on all 273 queries tried. The coordinator's own review found one more: a preset an older version of the app couldn't read was skipped and never fetched again after an update. The copy now records which reader wrote it, and asks for everything when that changes. The API's pull test gained the four lines the test server copies. A script took out the three rules behind them that live in the route, and each removal failed its line.

**Phase 5, unit P3.** Each page was built from the preset-kind recipe, tests first, and tested end to end with axe in three themes and at 320 px. Two reviews, one of correctness against the API, security and PHI and one of accessibility, wording and states, found 13 points, 4 of them major. Each is fixed with a test that fails without the fix, checked again by taking each fix out:
- a take refused for any reason but stale moved to the page's newer versions, so the next send took a copy or a platform version the person never reviewed;
- a refusal caused by another admin's Remove or Restore was never shown; the page now says what happened, and that nothing was saved;
- after a save, focus fell to the page, and a second save's message was not heard. This was fixed in the shared form, so every page gains it;
- at 320 px the history and the review broke words into pieces; their tables now scroll on their own.

The reviewers also replayed captured requests with another team's ids, sent them cross-site and twice, and read every server log line. Nothing was written to another team, no cross-site request was taken, and no log line holds a name or a reason. One more point went on the phase review's list, in the API's rules rather than the pages: a take as new, sent from a removed copy's offer after another admin restored the copy, removed it again, since a restore keeps the version the take compares. P6's first part fixed it: a take now names the state it was reviewed in.

**Phase 5, unit P4.** Its tests were written first, each failing until its code was built: 117 shared vector cases of the edit operations and 13 of the fan-out over 18 made-up note types, the installer's plan key by key, the routes and the pages. A script took each rule out in turn. Two reviews, one of the rules, the API, security and PHI and one of the pages' accessibility, wording and states in a browser, found 17 points, 3 of them major. Each is fixed with a test that fails without the fix, checked again by taking each fix out (22 runs):
- on a note type's own page, Sineobex's update offer skipped a heading level;
- a Publish whose answer a gateway replaced with its own page was read as an ended session: the page reloaded and every held change was lost. Now only a redirect reloads. Any other answer keeps the changes and says the connection dropped, and a Publish sent again after a lost one names the version that went live;
- at 320 px, a mapping on a hidden field showed a long stored path that pushed the page sideways. It now breaks, and a retired grid row is named in words;
- a removed quick encounter was left out of a publish's in-use check, so a field it maps to could be hidden;
- a platform version could be taken in place under one of the team's supply mappings that would then fire on an answer some readers may not see. It is now only offered until the mapping is removed (BM-77).

Two points were fixed in part and went on the phase review's list with five others; P6's first part settled all seven. The one that mattered most: a part hidden in a published version couldn't be shown again from the editor, because the list the portal reads carried each note type's current version only, though the API would have accepted the change.

**Phase 5, unit P5's first part.** Its tests were written first, migration 0024's against a database without it. A script took each rule out in turn; every guard of the migration bit (31 of 31). Two reviews, one of sync safety, the read rule, permissions, audit, PHI and the migration, and one of the phone's side and the shared rules, found 10 points, 3 of them blockers. Each is fixed with a test that fails without the fix:
- the audit log named the flag of every flag change but a sensitive one, so its absence told an audit reader which patient carried a sensitive flag. No flag event names its flag now, for any flag, and a refusal over a hidden flag is logged as an unreadable record is (D98). One way still remains for a custom role that reads the audit log without sensitive flags; it is row CO-14, for counsel;
- the Entered in error route answered a change of a hidden flag differently from a change that doesn't exist, which told which patient carried it. Both now answer the same;
- a retry's answer could give an Entered in error reason to a sender who may not read it;
- the phone's text checks counted UTF-16 units where the server counts code points, and trimmed a character the server keeps. A two-emoji reason passed the phone's minimum and failed the server's, so the change would have stayed on the phone for good. This was true of every record's text since phase 3. The shared check is fixed, and the shared vectors now hold such cases for each record.

The second reviewer compared the phone's checks with the server's on 7,750 values and the test server with the real API push by push, then reproduced the stuck change against the real API.

**Phase 5, unit P5's second part.** Its tests were written first, against stubs, and each failed until its code was built. A script took each rule out in turn, and a test noticed every removal. Two reviews, one of the phone's side and one of the portal, the permission rows and the seed, found 14 points, 1 of them major. Each is fixed with a test that fails without the fix; the fix round took each fix out again (43 runs), and the coordinator repeated ten of those at the landed head:
- a change confirmed on the phone was dated by the phone's own clock, uncorrected, until a chart dated it. With the clock a few minutes off, the profile and the list showed the wrong risk level, None cleared the level shown and left the one the server held, and a change could drop out of the flags read from the index. The phone now keeps each change's own time and when its receipt came;
- an Entered in error mark the server held for review showed as made, and the flag later came back with nothing said. It now shows as Sent for review;
- Choose a flag, on a refused clear, would have cleared whichever flag was chosen in its place. A refused clear now offers none, and its card says why;
- in the portal, a JSON answer from something in front of the portal crashed the patient page and lost what was typed. Anything but the route handler's own answer is now read as a dropped connection, and what was typed stays.

The phone's reviewer compared its flag rule with the server's for 9,768 readers and flags and found no difference. The portal's reviewer ran axe 168 times, in three themes at 320 and 1280 px, and found no violation.

**Phase 5, unit P6's first part.** The Done when's tests were each checked to bite: taking out the pull's since filter, the revision a write takes, the admin write's permission check, the flag change's receipt, or the flag in Team setup made its step fail, on the server, the phone, the screens and the real API (12 runs). Each point the reviews had left was fixed test first, each test failing before its fix, and a script took each fix out again (49 runs, and three end-to-end runs of nine cases). The coordinator repeated 35 of them at the landed head, each failing by assertion.

**Phase 5, unit P6's second part: the whole-phase review.** Three reviewers attacked the whole phase, each through one lens: sync safety and the test server; permissions, audit and PHI; accessibility and wording. Each built probes before judging: a 325-step differential of the test server against the API, a push held on the team's write lock while an index is read, and every portal page measured at 320, 640 and 1280 px with and without WCAG text spacing. Each fix has a test that fails without it. The fix units took each fix out, and the coordinator's own script took every rule of the three fix rounds out again at the phase's last code commit, 64 mutations, each failing a test by assertion. Two verifications by reviewers who had not written the fixes found 20 more points. The main one, a phone taking a team index that left out its own flag change as holding it, was reproduced against the API. Its fix, the team index's counter on the receipt, is checked against the real API in `tools/live-sync.sh`. The split-word probe ran from every accessibility and reflow call of the end-to-end suite (498 calls on 178 pages, 6,300 measurements).

**The driver's second review.** `tools/**` is level X, so five reviewers attacked the driver, each with one lens: the safety of writes and commits, what a small model really writes, the runner's API, the code and its tests, and the documents. They reported 58 findings, 7 of them blockers:
- a write outside the repository, through a link with no target named as a new file;
- `.git/config` sent to the model, and a rewrite of it that got a command run;
- an ignored file sent to the model, through a linked folder;
- a part that brought back only its changed line, written and reported as passed;
- a reply that said STOP and quoted a line, whose quote was written into the file;
- the wrong request field for refusing a prompt longer than the window.

Every confirmed finding is fixed with a regression test. Then each rule of the driver and the card check was taken out of a scratch copy, one at a time (101 removals): each is noticed by a test, or is one of two guards on the same thing, and those pairs are noticed when both are removed.

**The decisions document check's review.** One engineer built it and a second attacked it with about 75 cases. The second found four problems, and each is fixed with a test that fails without the fix. The most serious: a new marker could take an older marker's rule, so a default nobody listed would pass. Each older marker is now held to its opening words. A script also took out each check and reading rule in turn (54 removals), and a named test noticed every one.

**Not verified: the driver against a real model.** No model runner can be installed in the build container. The stand-in is built from the runner's own source (the request fields, the stream format, how a prompt longer than the window is treated), which was read for this. Phases 4 and 5 don't use the driver, so the first cards run on real hardware will be its real test.

The secret scan found four false positives, each recorded in `.gitleaksignore`, scoped to its commit and line:
- a task card's name in a table of the phase 12 design (`1968309`);
- a hash in the forms lock (`495d08a`);
- a made-up visit ID beside a test member's token in the EMS handoff's tests (`ff5b5db`), which the test now names in a constant of its own;
- three made-up note type keys in phase 5's database tests (`d0b8add`). These sit on that unit's backup branch, which CI reads because its checkout fetches every branch. They land here as keys the rule doesn't match.

Not run anywhere: an iOS build (plan risk 5).

Not checked on a device: a keyboard's own Copy and Cut. On Android a soft keyboard's Copy (Gboard's text editing panel, for one) is handled inside Flutter's engine and writes a plain clip that is never cleared, outside the private copy; an iPad keyboard's shortcut bar may do the same. Plan risk 10 says what the project lead decides before real PHI: team phones under device management, with the keyboard's clipboard history off or a work profile, and a check on both platforms in phase 11.

## Checklist

- [x] Every new action writes its audit event, in the same transaction
- [x] No patient details in logs, crash reports, notifications, URLs or page titles
- [x] The offline path is tested, not only the online one
- [x] New screens checked for accessibility in Day, Night run and High contrast
- [x] `pnpm contract:generate` run if any API route or schema changed
- [x] New migrations are additive; no applied migration was edited

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC
