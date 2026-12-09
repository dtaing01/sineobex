# Phase 6's handoff: orders, inventory and alerts

Where each of phase 6's units stands, where its work is and where its brief is, so that another
coordinator, another model or a person can take any of them up. **The coordinator refreshes this
file at each landing** (`docs/plan/templates/landing.md`, step 5): each unit's row, its branches,
and the snapshots under `units/`.

Phase 6 is built by agent units (`docs/plan/agent-units.md`) from the card list in its design's
section 13 (`docs/design/phase-6-orders-inventory-alerts.md`). This folder holds no task cards: no
card is written in full (the design's "How this phase is built"). The design's Status records what
landed; this file adds what is in flight and where it lives.

**As of Dec 9.** The PR branch, `claude/modest-feynman-1bz6ws`, was at `936b75f` on the remote
when I1b's landing started: waves 1 and 2, I1a, and the kit this folder relies on
(`tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/` folder), each with its
documents. The landing adds I1b, its fix round and their documents on top, through the landing
branch `p6/land-i1b`, as wave 2 landed through `p6/land`, I1a through `p6/land-i1a` and the kit
through `p6/land-kit`.

## Where the work is

- **Branches.** Each unit's branch, `p6/<unit>`, is in the coordinating checkout only; its backup,
  `claude/p6-wip-<unit>`, is on the remote, and is what a session elsewhere fetches
  (`git ls-remote --heads origin 'claude/p6-wip-*'`). A backup is never merged; the project lead
  deletes them when the phase lands.
- **The coordinator's records**: each brief as sent, each review and verification, each triage,
  the probes that show a finding, and the reports and bites files of the units built before I2.
  They are on the phase's work branch, `claude/p6-wip-work`, from Dec 4 (`docs/plan/agent-units.md`,
  "Surviving a stop"), the earlier ones as far as the coordinator's scratch directory still held
  them. A worktree of that branch is the records folder, each brief's `{{WORK}}`. What later work
  needs from them goes into the design's As built paragraphs when their unit lands.
- **Reports and bites.** From I2 on, a builder's commits carry copies of its report and bites file,
  as `reports/<unit>.md` and `bites/<unit>.json` here, so they travel with its backup branch and
  land with the unit. Each landed unit's bites file is in `bites/`, indexed in its `README.md`. A
  landing runs each with `--changed-since` the PR head it lands on
  (`docs/plan/templates/landing.md`, step 4).
- **Briefs.** A brief drafted ahead is under `units/`: the unit's own part below its
  `<!-- unit -->` line, with the templates' placeholders, and the commit it was drafted against.
  `tools/fill-brief.mjs` sends it after the standing part of `docs/plan/templates/unit-brief.md`.
  Briefs as sent, of units built and of rounds in flight, are on the work branch.

## The units

In the order of the design's 13.1; each unit's rows are in 13.4.

| Unit | Wave | State | Branch and backup | Brief |
|---|---|---|---|---|
| I0-sweep | 1 | Landed Dec 2, on the PR branch: 13 commits ending `1f3102f`, then its review's fixes, in the push that ends at `a32fb61` | `p6/i0-sweep` (`1f3102f`); `claude/p6-wip-i0-sweep` | Built; not kept |
| I0-split | 1 | Landed Dec 2 with I0-sweep: `a613cd9`, `0d6ef33` | `p6/i0-split` (`cec0077`, before the landing picked it); `claude/p6-wip-i0-split` | Built; not kept |
| I0-held | 2 | Landed Dec 4 with its fix round, w2fix-s, in the push `a32fb61..e4b9c56` | `p6/i0-held` (`329506e`), `p6/w2fix-s` (`721be97`); `claude/p6-wip-i0-held`, `claude/p6-wip-w2fix-s` | Built; not kept |
| IF-ring | 2 | Landed Dec 4 with I0-held, in the same push, after six ring rounds, each verified | `p6/if-ring` (`bec9619`), `p6/w2fix-r` to `p6/w2fix-r6` (the last at `5aa6263`); `claude/p6-wip-if-ring`, `claude/p6-wip-w2fix-r` to `claude/p6-wip-w2fix-r6` | Built; not kept |
| I1a | 3 | Landed Dec 4, alone, in the push `e4b9c56..78e2d1b`: 30 commits ending `13071ed` (its build, a fix round and a second fix by the coordinator, each reviewed or verified), then its landing commits, `096f354` and `78e2d1b`. 379 bites bit at `13071ed` (`bites/i1a.json`) | `p6/i1a` (`6eeb9c4`), `p6/i1a-fix2` (`2443ffa`), `p6/land-i1a` (`78e2d1b`); `claude/p6-wip-i1a` (`6eeb9c4`) | Built; on the work branch |
| IF-keep | 3 | Building, from `e4b9c56`. A usage limit stopped it on Dec 4 after six commits; a continuation took it up on Dec 9 from `7037c79`, and another limit stopped that one the same day after seventeen more, at `05f0e70`; a second continuation took it up from there, with a verifier after it. It lands after I1b, rebased onto it | `p6/if-keep`; `claude/p6-wip-if-keep` from its first commit | `units/if-keep.md`, as sent; the continuations' prefaces on the work branch |
| I1b | 4 | Landed Dec 9, alone, in the push after `936b75f`: 27 commits ending `e6b6005`, its build's 12 as reviewed and its fix round's 15 (review A's cards F1 to F5, review B's G1 to G7, `unit-i1b-fix.md`), which a usage limit stopped on Dec 4 and a continuation finished on Dec 9 from its last commit, then verified, with no findings; then its landing commits. 220 bites bit on the landed code head (`bites/i1b.json`, `bites/i1b-fix.json`). A second fix round, I1b-fix2 (`i1b-fix2/brief.md` on the work branch: H1, an end of an alert hidden from its sender held for a reviewer, I1b's open question 1; N-1, the test server answering an accept of a change the chart already holds as the decide route does), was building on `p6/i1b-fix2` from `e6b6005` when I1b landed, pushing to `claude/p6-wip-i1b-fix2`, with a verifier after it. It lands next | `p6/i1b` (`2c30207`); `claude/p6-wip-i1b` (`1509c5f`, as reviewed), `claude/p6-wip-i1b-fix` (`ddde502`, before I1a's landing), `claude/p6-wip-i1b-rebased` (the fix round's backup) | Built; on the work branch |
| I2 | 5 | Brief drafted; not started. Starts once I1b has landed with CI green | None yet | `units/i2.md` |
| I0-words | 5 | Brief drafted; not started. Runs beside I2 | None yet | `units/i0-words.md` |
| I3 | 6 | Not started | None yet | Not written |
| I6a | 6 | Not started | None yet | Not written |
| I4 | 7 | Not started | None yet | Not written |
| I6b | 7 | Not started | None yet | Not written |
| I5 | 8 | Not started | None yet | Not written |
| I7-server | 8 | Not started | None yet | Not written |
| I7 | 9 | Not started: the Done when in its other places, the PHI pins, the whole-phase review, the close | None yet | Not written |

## Before a brief is used or written

- Re-read a drafted brief against everything that landed since it was written
  (`docs/plan/agent-units.md`, "A brief"): signatures, constraint names, the design's rows, and the
  earlier units' reports. `git log --oneline <drafted at>..<base> -- <the design> <each file it
  names>` lists what to read.
- **IF-keep** was sent as written, for wave 3, while I1a ran beside it. Its "What must keep
  working" runs the second ring round's Tab-order walk and two semantics probes, which are on the
  work branch, not in the repository.
- **I2** reads I1a's and I1b's reports, I1b's two reviews, and I1b's fix round's report and
  verification by path, from the work branch. Its brief was brought up to date with the fix round
  at I1b's landing (Dec 9): a void's movement goes on its dispense's outing (F4), a count's
  quantity is read under the team lock its movement takes (review A's question 5), the test
  server's movements go on outings once it holds them, and the orders to review leave out what a
  reader may not read (BM-108). I1b-fix2 lands before I2 starts: add its report to the brief's
  reading then, since it changes an alert's end rule and the test server's `acceptHeld`, both of
  which I2's parity cases can meet.
- **I3** (not written). Its writer settles three things in the design or the brief first. Where a
  wipe deletes the device's push tokens: 13.4's I3-tokens row says `requestWipe`'s transaction,
  section 7 says the wipe confirmation's too. How ending an outing early makes its held pushes due
  (their `not_before`). And the recording sender in `services/api/test/harness.ts`, a shared
  helper: the builder adds it in a commit of its own, named in its report, and the coordinator
  reviews it as the helper's owner. A draft of I3's own part, written from the design alone by a
  reader new to the kit, is on the work branch (`kit/cold-read-brief.md`): a start, not reviewed.
