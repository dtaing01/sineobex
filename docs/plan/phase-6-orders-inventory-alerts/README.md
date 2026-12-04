# Phase 6's handoff: orders, inventory and alerts

Where each of phase 6's units stands, where its work is and where its brief is, so that another
coordinator, another model or a person can take any of them up. **The coordinator refreshes this
file at each landing** (`docs/plan/templates/landing.md`, step 5): each unit's row, its branches,
and the snapshots under `units/`.

Phase 6 is built by agent units (`docs/plan/agent-units.md`) from the card list in its design's
section 13 (`docs/design/phase-6-orders-inventory-alerts.md`). This folder holds no task cards: no
card is written in full (the design's "How this phase is built"). The design's Status records what
landed; this file adds what is in flight and where it lives.

**As of Dec 4**, at `e4b9c56`. The PR branch, `claude/modest-feynman-1bz6ws`, is at `a32fb61` on
the remote: wave 1. Wave 2 landed with its documents on the landing branch `p6/land` (`e4b9c56`),
whose local CI was running; it is pushed once that passes.

## Where the work is

- **Branches.** Each unit's branch, `p6/<unit>`, is in the coordinating checkout only; its backup,
  `claude/p6-wip-<unit>`, is on the remote, and is what a session elsewhere fetches
  (`git ls-remote --heads origin 'claude/p6-wip-*'`). A backup is never merged; the project lead
  deletes them when the phase lands.
- **Reports, reviews, bites files and probes** are in the coordinator's scratch directory, outside
  the repository (the templates' `{{WORK}}`). What later work needs from them goes into the
  design's As built paragraphs when their unit lands.
- **Briefs.** A brief drafted ahead is under `units/`, as the unit's own part, with the templates'
  placeholders; it follows the standing part of `docs/plan/templates/unit-brief.md`. Briefs of
  units already built, and of a round in flight, are not kept here.

## The units

In the order of the design's 13.1; each unit's rows are in 13.4.

| Unit | Wave | State | Branch and backup | Brief |
|---|---|---|---|---|
| I0-sweep | 1 | Landed Dec 2, on the PR branch: 13 commits ending `1f3102f`, then its review's fixes, in the push that ends at `a32fb61` | `p6/i0-sweep` (`1f3102f`); `claude/p6-wip-i0-sweep` | Built; not kept |
| I0-split | 1 | Landed Dec 2 with I0-sweep: `a613cd9`, `0d6ef33` | `p6/i0-split` (`cec0077`, before the landing picked it); `claude/p6-wip-i0-split` | Built; not kept |
| I0-held | 2 | Landed Dec 4 on `p6/land` (`a32fb61..e4b9c56`), with its fix round, w2fix-s; to be pushed with wave 2 | `p6/i0-held` (`329506e`), `p6/w2fix-s` (`721be97`); `claude/p6-wip-i0-held`, `claude/p6-wip-w2fix-s` | Built; not kept |
| IF-ring | 2 | Landed Dec 4 on `p6/land` with I0-held, after six ring rounds, each verified | `p6/if-ring` (`bec9619`), `p6/w2fix-r` to `p6/w2fix-r6` (the last at `5aa6263`); `claude/p6-wip-if-ring`, `claude/p6-wip-w2fix-r` to `claude/p6-wip-w2fix-r6` | Built; not kept |
| I1a | 3 | Built, reviewed through two lenses, a fix round, a second fix by the coordinator, verified. Picked onto `e4b9c56` as `p6/land-i1a` (`13071ed`, 30 commits); lands, alone, after wave 2's push: bites on the landing head, documents, local CI | `p6/i1a` (`6eeb9c4`), `p6/i1a-fix2` (`2443ffa`), `p6/land-i1a` (`13071ed`); `claude/p6-wip-i1a` (`6eeb9c4`: the second fix's four commits are not on the remote) | Built; not kept |
| IF-keep | 3 | Brief drafted; not started. Starts from wave 2's pushed head | None yet | `units/if-keep.md` |
| I1b | 4 | Built (12 commits); rebased onto I1a's second fix as `p6/i1b` (`ddde502`); review A done, review B running; the fix round's brief is being written | `p6/i1b` (`ddde502`); `claude/p6-wip-i1b` (`1509c5f`, before the rebase) | In flight; not kept |
| I2 | 5 | Brief drafted; not started. Starts once I1b has landed with CI green | None yet | `units/i2.md` |
| I0-words | 5 | Brief drafted; not started. Runs beside I2 | None yet | `units/i0-words.md` |
| I3 | 6 | Not started | None yet | Not written |
| I6a | 6 | Not started | None yet | Not written |
| I4 | 7 | Not started | None yet | Not written |
| I6b | 7 | Not started | None yet | Not written |
| I5 | 8 | Not started | None yet | Not written |
| I7-server | 8 | Not started | None yet | Not written |
| I7 | 9 | Not started: the Done when in its other places, the PHI pins, the whole-phase review, the close | None yet | Not written |

## Before a drafted brief is used

- Re-read it against everything that landed since it was written (`docs/plan/agent-units.md`,
  "A brief"): signatures, constraint names, the design's rows, and the earlier units' reports.
- **IF-keep** was written for wave 3, while I1a ran beside it: its first paragraph names I1a as
  its neighbour. Its "What must keep working" runs the second ring round's Tab-order walk and two
  semantics probes, which are in the coordinator's scratch directory, not in the repository.
- **I2** reads I1a's and I1b's reports and I1b's two reviews by path; its list of what I1b left
  was written before I1b's reviews, and says so.
