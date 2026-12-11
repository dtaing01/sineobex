# Phase 6's handoff: orders, inventory and alerts

Where each of phase 6's units stands, where its work is and where its brief is, so that another
coordinator, another model or a person can take any of them up. **The coordinator refreshes this
file at each landing** (`docs/plan/templates/landing.md`, step 5): each unit's row, its branches,
and the snapshots under `units/`.

Phase 6 is built by agent units (`docs/plan/agent-units.md`) from the card list in its design's
section 13 (`docs/design/phase-6-orders-inventory-alerts.md`). This folder holds no task cards: no
card is written in full (the design's "How this phase is built"). The design's Status records what
landed; this file adds what is in flight and where it lives.

**As of Dec 11.** The PR branch, `claude/modest-feynman-1bz6ws`, was at `de23687` on the remote
when the write-ups of Dec 11 landed: waves 1 to 4, IF-keep, the kit this folder relies on
(`tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/` folder), each with its
documents. Wave 5, I2 and I0-words, is built and fixed but not landed ("Wave 5, in flight",
below). The briefs of waves 6 to 9 were drafted on Dec 11 against a planning base, `0d8f4e5`: the
PR head with wave 5's two fix rounds merged in (`claude/p6-wip-plan-base`), so they name I2's
code as built. Each was then read cold by an agent that had not written it, as its builder would
read it, and fixed where that reading found a gap. The order of everything left, in this phase and
the later ones, is `docs/plan/roadmap.md`.

## Where the work is

- **Branches.** Each unit's branch, `p6/<unit>`, is in the coordinating checkout only; its backup,
  `claude/p6-wip-<unit>`, is on the remote, and is what a session elsewhere fetches
  (`git ls-remote --heads origin 'claude/p6-wip-*'`). A backup is never merged; the project lead
  deletes them when the phase lands.
- **The coordinator's records**: each brief as sent, each review and verification, each triage,
  the probes that show a finding, and the reports and bites files of the units built before I1b's
  second fix round. They are on the phase's work branch, `claude/p6-wip-work`, from Dec 4
  (`docs/plan/agent-units.md`, "Surviving a stop"), the earlier ones as far as the coordinator's
  scratch directory still held them. A worktree of that branch is the records folder, each
  brief's `{{WORK}}`. What later work needs from them goes into the design's As built paragraphs
  when their unit lands.
- **Reports and bites.** From I1b's second fix round on, a builder's commits carry copies of its
  report and bites file, as `reports/<unit>.md` and `bites/<unit>.json` here, so they travel with
  its backup branch and land with the unit; IF-keep's, built before, were added by the coordinator
  at its landing. Each landed unit's bites file is in `bites/`, indexed in its `README.md`. A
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
| IF-keep | 3 | Built from `e4b9c56`: a usage limit stopped it on Dec 4 after six commits, and two continuations on Dec 9 finished it at `035df99`, 28 commits. Verified sound but for five findings: the report's gaps, closed at the landing (`reports/if-keep.md`), and four for its fix round, IF-keep-fix, which runs next from the landed head (its brief's own part is `if-keep-fix/fix-part.md` on the work branch: the four findings, the verification's question on a busy button and I1b-fix3's V3-1). Landed Dec 10 with I1b's second and third fix rounds, in the push after `24ceb45`: its 28 commits, cherry-picked unchanged, ending `33a97b4`, where its 45 bites all bit (`bites/if-keep.json`) | `p6/if-keep` (`035df99`); `claude/p6-wip-if-keep` (`035df99`) | `units/if-keep.md`, as sent; the continuations' prefaces on the work branch |
| I1b | 4 | Landed Dec 9, alone, in the push after `936b75f`: 27 commits ending `e6b6005`, its build's 12 as reviewed and its fix round's 15 (review A's cards F1 to F5, review B's G1 to G7, `unit-i1b-fix.md`), which a usage limit stopped on Dec 4 and a continuation finished on Dec 9 from its last commit, then verified, with no findings; then its landing commits. 220 bites bit on the landed code head (`bites/i1b.json`, `bites/i1b-fix.json`). A second fix round, I1b-fix2 (`i1b-fix2/brief.md` on the work branch: H1, an end of an alert hidden from its sender held for a reviewer, I1b's open question 1; N-1, the test server answering an accept of a change the chart already holds as the decide route does), built on `p6/i1b-fix2` from `e6b6005` and verified sound, with one defect found that was there before it (F1: a reject of a handed-over change the chart held told its sender it wasn't applied). A third, I1b-fix3 (`i1b-fix3/brief.md`: R1, a hand-over of a change the chart holds as sent answered `recorded` and held for no one), built on `p6/i1b-fix3` from `f8acd69` (I1b-fix2 cherry-picked onto `24ceb45`), was verified sound but for one finding of the phone's, V3-1 (its words after a removal whose hand-over the server held nothing of), which goes to IF-keep-fix as its card C5. Both landed Dec 10 in the push after `24ceb45`: 6 commits ending `deddce8`, I1b-fix2's 4 and I1b-fix3's 2, whose 14 bites bit on the landing's code head (`bites/i1b-fix2.json`, `bites/i1b-fix3.json`) | `p6/i1b` (`2c30207`); `claude/p6-wip-i1b` (`1509c5f`, as reviewed), `claude/p6-wip-i1b-fix` (`ddde502`, before I1a's landing), `claude/p6-wip-i1b-rebased` (the fix round's backup); `p6/i1b-fix2` (`450433a`), `claude/p6-wip-i1b-fix2`; `p6/i1b-fix3` (`a71af6b`), `claude/p6-wip-i1b-fix3` (their backups) | Built; on the work branch |
| I2 | 5 | Built from `de23687`: 36 commits ending `aae74c8` (`reports/i2.md`). Two reviews (`review-i2/review-a.md` and `review-b.md` on the work branch) found seven small points and a limit taken as a finding (a stock alert told the minute of a dispense hidden from its reader, CO-19). A fix round, I2-fix (`i2-fix/fix-part.md` on the work branch: F1 to F9), built on `p6/i2` from `aae74c8`: 11 commits ending `c957e90` (`reports/i2-fix.md`). Its checks pass at its head, and its 17 bites and the 11 of I2's that it moved all bite. Not verified or landed yet (below) | `p6/i2` (`c957e90`); `claude/p6-wip-i2` (`aae74c8`), `claude/p6-wip-i2-fix` (`c957e90`) | `units/i2.md`, as sent; the fix round's own part on the work branch |
| I0-words | 5 | Built from `24ceb45`: a usage limit stopped it on Dec 9 with nothing committed, and a continuation on Dec 10 finished it at `3fe7949`, 11 commits (`reports/i0-words.md`). Two reviews, one on the rule and its reach, one on each page at every width, theme and zoom, found that real values broke its fixed widths. Its fix round, on I0-words rebased onto `de23687`, built the measured rule in 16 commits ending `75e67e0` (`reports/i0-words-fix.md`). Its verification stopped at a usage limit on Dec 10, part done (below). Not landed | `p6/i0-words` (`3fe7949`), `p6/i0-words-fix` (`75e67e0`); `claude/p6-wip-i0-words`, `claude/p6-wip-i0-words-fix` | `units/i0-words.md`, as sent; the fix round's brief on the work branch |
| I3 | 6 | Not started | None yet | `units/i3.md`, drafted Dec 11 |
| I6a | 6 | Not started | None yet | `units/i6a.md`, drafted Dec 11 |
| I4 | 7 | Not started | None yet | `units/i4.md`, drafted Dec 11 |
| I6b | 7 | Not started | None yet | `units/i6b.md`, drafted Dec 11 |
| I5 | 8 | Not started | None yet | `units/i5.md`, drafted Dec 11 |
| I7-server | 8 | Not started | None yet | `units/i7-server.md`, drafted Dec 11 |
| I7 | 9 | Not started: the Done when in its other places, the PHI pins, the whole-phase review, the close | None yet | `units/i7.md`, drafted Dec 11 |

## Wave 5, in flight

I2 and I0-words are built and fixed. Each fix round's verification is left, then one landing of
both. Everything needed to run them is on the work branch:

- **I2-fix's verification.** `i2-fix/verify-filled.md` is the verification brief
  (`docs/plan/templates/verify.md`) filled for `c957e90`, and `i2-fix/verify-run/wf.js` sends it
  to one agent. Not started.
- **I0-words-fix's verification.** It started on Dec 10 and a usage limit stopped it, part done;
  its notes so far are `verify-i0-words-fix/verify.md`. Its continuation is ready:
  `verify-i0-words-fix/cont/brief.md` (the preamble of `docs/plan/templates/continuation.md`,
  then the verification's brief) and `cont/wf.js`. Its scratch worktrees were in the coordinating
  checkout. On another machine, make them again at `75e67e0` and `2c6f95c`, as the preamble says.
- **Their landing** (`docs/plan/templates/landing.md`), from the PR head:
  - I0-words-fix's 27 commits and I2's 47 (I2's 36, then I2-fix's 11), cherry-picked
    unchanged. The planning base merged both onto `de23687` with no conflict;
  - every bites file with `--changed-since` the PR head. I0-words-fix's are Playwright cases,
    which `reports/i0-words-fix-bites.mjs` runs. At the landing, I2's 11 bites that I2-fix moved
    are re-pointed in `bites/i2.json` from `i2-fix/i2-repointed.json`, and the two older ones
    that no longer apply are re-pointed or retired (`reports/i2-fix.md`, "Found outside the
    cards");
  - the documents, drafted as scripts on the work branch: `docs-i0words.py`, `docs-i2.py` and
    `pr-w5/pr-body-w5.py`. Each holds drafted passages to settle from its verification and the
    landing's runs, and refuses to run while one is left. Bring their old strings up to date with
    this file first;
  - local CI on the exact commit, the push and the PR description.

Three more pieces of work come before wave 6's units land:

- **IF-keep-fix**: the fix round of IF-keep's verification (IF-keep's row). Its own part is
  `if-keep-fix/fix-part.md` on the work branch. It lands before I4 starts, since both edit the
  phone's screens.
- **kit-pw**: a Playwright runner for `tools/bites.mjs`, so the portal's bites run by script as
  the API's and the phone's do. I0-words-fix's `reports/i0-words-fix-bites.mjs` shows what it
  takes. It lands before I6a does, since I6a's bites are portal cases.
- **portal-post**: every portal form posts (`portal-post/fix-part.md` on the work branch). Three
  forms send a reason typed about a patient's record by script and name no method, so a submit
  before the page hydrates puts the reason in the address. It lands before I6a starts, so that its
  guard test holds wave 6's forms too.

## Before a brief is used or written

- Re-read a drafted brief against everything that landed since it was written
  (`docs/plan/agent-units.md`, "A brief"): signatures, constraint names, the design's rows, and the
  earlier units' reports. `git log --oneline <drafted at>..<base> -- <the design> <each file it
  names>` lists what to read.
- **The briefs of waves 6 to 9** (I3, I6a, I4, I6b, I5, I7-server and I7) were drafted on Dec 11
  against `0d8f4e5`, the PR head `de23687` with wave 5 merged in. Each was then read cold by an
  agent that had not written it, as its builder will read it, and fixed where that reading found a
  gap: 64 gaps over the seven. A brief names a file an earlier unit makes by that unit ("(I3 makes
  it)"), and its opening says where it departs from the design and why. None of those departures
  needs a person; the design takes them at the close (I7's brief, "Two of I7's cards are the
  coordinator's"). `0d8f4e5` is on the backup branch `claude/p6-wip-plan-base`. If that branch is
  gone, re-read from `de23687` and skip wave 5's own commits, which the briefs already read.
- **IF-keep** was sent as written, for wave 3, while I1a ran beside it. Its "What must keep
  working" runs the second ring round's Tab-order walk and two semantics probes, which are on the
  work branch, not in the repository.
- **I2** reads I1a's and I1b's reports, I1b's two reviews, and I1b's fix round's report and
  verification by path, from the work branch. Its brief was brought up to date with the fix round
  at I1b's landing (Dec 9): a void's movement goes on its dispense's outing (F4), a count's
  quantity is read under the team lock its movement takes (review A's question 5), the test
  server's movements go on outings once it holds them, and the orders to review leave out what a
  reader may not read (BM-108). The reports of I1b's second and third fix rounds joined the
  brief's reading when they landed (Dec 10): they change an alert's end rule, the test server's
  `acceptHeld` and the hand-over's answer, which I2's parity cases can meet.
- **I3** (`units/i3.md`) settles the three things this note used to leave open. A wipe deletes the
  phone's push token at its request and at its confirmation, and the row lock `requestWipe` and the
  sync push take becomes `for no key update`, which ends a deadlock the writer found. Ending an
  outing early moves its members' waiting pushes to the outing's end, and the drain's second look
  decides the rest. The recording sender lives in `services/api/test/push-fixtures.ts`, and
  `harness.ts` only wires it in as `h.push`, in a commit of its own that the coordinator reviews as
  the helper's owner. CO-19's question on when a push may arrive stays the coordinator's: the card
  builds 5.6 as written and marks it.
- **I6a** (`units/i6a.md`) sends Restock and Receive to route handlers from forms that post, as
  section 8 and D115 say over 13.4's row, and keeps the other acts server actions. It starts after
  portal-post and lands after kit-pw ("Wave 5, in flight", above); its bites are written for either
  runner.
- **I4** (`units/i4.md`, "Needs attention") settles the questions this note named from I1b-fix2's
  and IF-keep's verifications: an alert hidden from the phone's person is absent, as a hidden flag
  is (no new row: CO-18, BM-96), so End is never offered on it; the not-applied notices take their
  words as BM-93 defaults; and Needs attention's buttons are keyed by action and change. It starts
  from a base that holds IF-keep-fix and wave 6, and re-reads IF-keep-fix's C4 and the names I3
  gave in `app_providers.dart` first.
- **I6b** (`units/i6b.md`) gives Orders to review an entry in the navigation that is never
  prefetched, since every read of it is logged, and stops the prefetch of the eight entries whose
  pages log their read. The portal draws the banners from the chart answer through
  `apps/portal/src/lib/banners.ts`, held to `chart-banners.json`. I6b and I4 both edit BM-93's Where
  cell in wave 7: the coordinator merges the cell when the second of them lands.
- **I5** (`units/i5.md`) builds the hidden-alert rule I4's brief settled for both, and re-reads
  I4's and I6b's names and words first. Its markers: BM-93 in `alert_labels.dart`, BM-95 in
  `banner_strip.dart`, BM-96 and CO-18 in `alert_repository.dart`.
- **I7-server** (`units/i7-server.md`) sets the API test's clock from the database before its first
  request and at the start of every step: one clock set before step 1 dates step 1's count after
  step 3's order, and the count absorbs the dispense (review B of I2, B-2). Its card 1 rewrites the
  story's note to say so, with its sentence on phones, in a commit naming I2-done-when, the story's
  owner. Sending the brief approves that change; I7 is told once it lands.
- **I7** (`units/i7.md`) builds four of 13.4's seven I7 cards: the story on the test server, on the
  screens and live, and the PHI pins. I7-review and I7-close stay the coordinator's, and the brief
  lists what each needs. I7-live ends with a check of the live API's log in `tools/live-sync.sh`
  (level X) for the story's words that are never logged; the coordinator took it on Dec 11, since it
  holds "no patient details in logs" on the real process.
