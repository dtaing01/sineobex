# What is left to build, and in what order

**As of Dec 11.** Phases 0 to 5 are done. Phase 6 is in its fifth wave of nine: waves 1 to 4 are
on the PR branch, and wave 5 is built and fixed, waiting on its verifications and its landing.
Phase 6's remaining units have briefs drafted ahead on Dec 11. Phases 7 to 10 and 12 are designed,
not built: their designs are being checked against the code, with a handoff and a brief for each
unit. Until that work lands here, its drafts are on the backup branches `claude/p6-wip-plan-p7`,
`-p8`, `-p9`, `-p10` and `-p12`. Phase 11 needs people.

This page gives the order of the remaining work. For each step it says which units can be built
side by side, what must land first, where the briefs are and what kind of builder each unit needs.
It is written for a coordinator, a model or a person who has not followed the build so far. The
rules every role follows are in `CLAUDE.md`. The method, from a brief to a landing, is
`docs/plan/agent-units.md`, and each phase's state is in its handoff, `docs/plan/<phase>/README.md`.
**The coordinator updates this page when a phase starts or closes**, and the handoff at every
landing.

## Taking up a unit

1. Read `CLAUDE.md`, `docs/plan/agent-units.md`, `docs/plan/standing-rules.md` and the phase's
   handoff. Then read the design sections the brief names, and nothing more of the design.
2. Check that everything the unit needs is on the PR branch with CI green. The handoff's units
   table and the design's Status section say what has landed.
3. Re-read the brief against what has landed since it was drafted:
   `git log --oneline <drafted at>..<base> -- <the design> <each file the brief names>` lists what
   to read. Briefs drafted ahead go stale as other units land. The path check in step 4 catches a
   missing file, but not a changed signature, a renamed constraint or a design row that has moved.
4. Fill the brief: `node tools/fill-brief.mjs <values.json> docs/plan/templates/unit-brief.md
   docs/plan/<phase>/units/<unit>.md --paths-at <base> --out <brief>` (`agent-units.md`, step 2).
   It fails on a path that doesn't exist at the base and on a placeholder left unfilled.
5. Build, review, fix, verify, bite-check and land as `agent-units.md` sets out, with the templates
   in `docs/plan/templates/`. At most two agents at once. Each one commits a card at a time and pushes
   its backup after every commit.
6. After a stop (a usage limit, a restart), whatever was committed and pushed survives. Continue
   from the last commit with `docs/plan/templates/continuation.md`.

## Before a later phase starts

- **Its design is reviewed first.** This is step 1 of "How a phase is run" in `CLAUDE.md`: a
  critique against the PRD and the code as built by then. Phases 7 to 10 were drafted on Dec 2,
  and phase 12 on Nov 19, against designs rather than code. The check of Dec 11, under way,
  compares each design's section 2 and card list with the code and fixes what has gone stale; it
  is not that critique. Fix the design first, then the briefs it changes.
- **Its defaults become rows first.** Each default its design leaves open becomes a row of
  `docs/decisions-for-review.md` before the first unit starts. The cards that build one mark it
  `PLAN-OPEN (<row>):`.
- **Its schema unit lands alone.** Every phase starts with one schema-and-contract unit (I1, W1, U0,
  Q1, B0, A0). It lands by itself, with CI green, before any other unit of the phase starts.

## The order

One step at a time, in this order, unless the section after the table says a step can run on a
second track. "Side by side" means two units built at once, each owning its own files. A brief's
path is under its phase's folder: phase 6's are in `docs/plan/phase-6-orders-inventory-alerts/`.

| Step | Phase | Units | Can start when | Briefs |
|---|---|---|---|---|
| 1 | 6, wave 5 | **I2** with **I0-words**: built and fixed, waiting on their verifications, then landed together | Now. Their records and the launch kits for both verifications are on the work branch (phase 6's handoff, "Wave 5, in flight") | `units/i2.md`, `units/i0-words.md`, as sent |
| 2 | 6, wave 6 | **I3** (push) with **I6a** (the portal's inventory pages) | Step 1 has landed. Before I6a starts, **portal-post** (every portal form posts: three forms can put a typed reason in the address) lands; before I6a lands, `kit-pw` (a Playwright runner for `tools/bites.mjs`) | `units/i3.md`, `units/i6a.md` |
| 3 | 6, wave 7 | **I4** (the phone's orders) with **I6b** (the portal's orders and chart) | Step 2 has landed. **IF-keep-fix**, a fix round on IF-keep, lands before I4 starts, since both edit the phone's screens | `units/i4.md`, `units/i6b.md` |
| 4 | 6, wave 8 | **I5** (the phone's banners and stock alerts) with **I7-server** (the Done when's API test) | Step 3 has landed | `units/i5.md`, `units/i7-server.md` |
| 5 | 6, wave 9 | **I7**: the Done when everywhere else, the PHI pins, the whole-phase review, the close | Step 4 has landed | `units/i7.md` |
| 6 | 7 | **W1** alone (schema, rules and sync) | Its design review. Its cards need phase 6's I2 (step 1) | Being drafted (`claude/p6-wip-plan-p7`) |
| 7 | 7 | **W2** (the routes API) with **W3** (the phone's route data) | W1 has landed | the same |
| 8 | 7 | **W4** (the phone's screens) with **W5** (the portal) | W2 and W3 have landed, and phase 6's I4 and I5 (steps 3 and 4) | the same |
| 9 | 7 | **W6**: the Done when and the close | W4 and W5 have landed | the same |
| 10 | 8 | **U0** alone; then **U1** with **U2** (the server); **U3**, then **U4** (the phone's core), with **U5** beside them; then **U6** with **U7**; then **U8** | Its design review. It needs only phase 4's cards, so it can run on a second track | Being drafted (`claude/p6-wip-plan-p8`) |
| 11 | 9 | **Q1** alone; then **Q2** with **Q3**; then **Q4** with **Q5**; then **Q6** | Its design review. Phase 7 has landed (W1, W2, W3 and W5's cards), and phase 8's U5-android | Being drafted (`claude/p6-wip-plan-p9`) |
| 12 | 10 | **B0** alone; then **B1** with **B3**; then **B2**; then **B4**; then **B5** | Its design review. It needs phase 6's I1 (landed) and earlier phases' cards | Being drafted (`claude/p6-wip-plan-p10`) |
| 13 | 11 | Preview review: Brooke and Mercy run the preview; an accessibility pass with VoiceOver, TalkBack, axe, a keyboard and 200% text; a VPAT draft | Phases 6 to 10 are on the preview | People; no briefs |
| 14 | 12 | **A0** alone; then **A1**, **A2**, **A3** and **A5** side by side, two at a time; **A4** after A3; **A6** last | Its design review. Phase 6's I3, phase 8's U2-s3-store and phase 10's B1-pipeline and B4-audit-filter, for the units that use them | Being drafted (`claude/p6-wip-plan-p12`) |
| 15 | 12 | The first production deploy (the design's 13.1) | Phase 11's sign-off, and the people's steps in bold in 13.1: decisions, accounts, the BAA, domains, an approver, store accounts | People, with the runbooks phase 12 builds |


## What can run on a second track

The table is one coordinator's order. A second coordinator, with its own usage budget, can take a
phase whose needs are met and build it beside the first. The two still land one at a time on the
one PR branch, each after local CI on the exact commit it pushes, under one lock.

- **Phase 8** needs only phase 4's cards, all landed. It can start once its design is reviewed.
  Its shared files (`api/app.ts`, `api-test/permissions.test.ts`, `db/seed/seed.ts`, the chart's
  read files, `chart_cache.dart`, the photo field, the note's read view and summary screen,
  `features/sync/*`, the portal's `NoteView.tsx`) take its edits after the other phases' cards that
  have landed. The second unit to land merges the first's changes into its own.
- **Phase 12's** code needs accounts only to deploy. A0, then the units that need nothing from
  phases 6, 8 and 10, can be built beside phase 7 or 8. Units that need phase 6's I3, phase 8's
  U2-s3-store or phase 10's B1-pipeline wait for them.
- **Phase 10** needs only cards that have landed, but its sync files (`api/sync/schemas.ts`, the
  entities, the phone's test server, `chart_cache.dart`, `patient_screen.dart`, `sync_labels.dart`)
  are the ones phases 6 and 7 edit most. Build it between their units, not beside them.
- Nothing of phase 7 or 9 runs on a second track: each needs the phase before it.

## Who can build what

`agent-units.md`, "Roles", sets the rule, and each phase's handoff applies it unit by unit in its
"Who can build it" column. In short:

- **Units with level X code** go to the strongest model at hand, and their reviews to a different
  model where two are at hand. Level X covers the server's sync, sign-in and database code, the
  phone's sync, security and sign-in, the phone's test server, migrations with a policy, a trigger
  or the audit tables, `.github/` and `tools/`. Every phase's first unit is level X, and so are
  phase 6's I3 and every Done when unit.
- **Screens and pages** (level R: I4, I5, I6a, I6b, W4, W5, the phone and portal units of phases 8
  to 10) can go to any capable model. Their second review checks accessibility in Day, Night run
  and High contrast, at 320 px, at 200% text and with text spacing.
- **Small level S and T cards**, whose tests come first, could go to a small model through
  `tools/card-run.mjs` once a machine can run one (`docs/plan/README.md`; rows PL-9 and PL-38).
  Until then, the unit's builder writes them.
- **Never the builder's own model for its review.** A reviewer or verifier is never the agent that
  built the unit.

## What waits on a person

Nothing here stops a unit from being built. Each item has a default built in, or the code takes
it as configuration. These items stop a release.

- **The decisions document.** `docs/decisions-for-review.md` lists every default built in place of
  a person's choice, by who decides, and is reviewed once phases 5 to 10 are built.
- **The project lead.** PL-9 decides whether phases 7 to 10 are built by agent units or by cards.
  PL-38 decides which models may take which role, and where the code may go. PL-32 and BF-11
  concern the push provider's accounts (a Firebase project, an APNs key) and who owns them. I3
  builds with a recording sender, so live pushes wait for those accounts and the build doesn't.
- **Counsel.** CO-16: whether a push with a fixed sentence and a count may go through a provider
  with no BAA. CO-19: which items' orders are sensitive and who reads them, and I2-fix's question
  on holding a push. Each row names the rest.
- **Phase 11.** The team's sign-off, the outside accessibility audit, the VPAT and the HIPAA risk
  analysis.
- **Phase 12's first deploy.** Its design's 13.1 lists the steps in bold: the AWS accounts, the BAA
  in AWS Artifact, the domain names, an approver for each production deploy, and the Apple and
  Google store accounts.
- **The preview deploy.** Supabase and Vercel secrets (`docs/setup.md`).

## Risks to this plan

- **Briefs go stale.** A brief drafted ahead names the code at its planning base. Every unit that
  lands before it changes something it reads. Step 3 of "Taking up a unit" is not optional.
- **The later designs have not been critiqued.** Their reviews will move rows and change briefs.
  A later phase's brief that disagrees with its design as reviewed follows the design. Phase 6's
  briefs were drafted after its design review, and each departs from the design only where its
  opening says so, with the reason; the phase's close corrects the design.
- **Usage limits stop agents mid-unit.** Two agents at a time, narrow jobs, a commit and a backup
  push after every card, and records on the phase's work branch keep a stop cheap. Six agents at
  once has twice used a whole window without one finishing.
- **One branch, one lock.** Landings happen one at a time. Each takes about 50 minutes of local CI
  on the exact commit it pushes (`tools/ci-local.sh`), and a red check is fixed before anything new
  goes on top.
