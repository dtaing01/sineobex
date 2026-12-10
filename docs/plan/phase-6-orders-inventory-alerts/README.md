# Phase 6's handoff: orders, inventory and alerts

Where each of phase 6's units stands, where its work is and where its brief is, so that another
coordinator, another model or a person can take any of them up. **The coordinator refreshes this
file at each landing** (`docs/plan/templates/landing.md`, step 5): each unit's row, its branches,
and the snapshots under `units/`.

Phase 6 is built by agent units (`docs/plan/agent-units.md`) from the card list in its design's
section 13 (`docs/design/phase-6-orders-inventory-alerts.md`). This folder holds no task cards: no
card is written in full (the design's "How this phase is built"). The design's Status records what
landed; this file adds what is in flight and where it lives.

**As of Dec 10.** The PR branch, `claude/modest-feynman-1bz6ws`, was at `24ceb45` on the remote
when the landing of I1b's second and third fix rounds started: waves 1 and 2, I1a, the kit this
folder relies on (`tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/`
folder), and I1b with its first fix round, each with its documents. The landing adds the two
rounds, IF-keep and their documents on top, through the landing branch `p6/land-i1b-fix2`, as
I1b landed through `p6/land-i1b`.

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
| I2 | 5 | Brief drafted; not started. Starts from this landing's head: I1b's second and third fix rounds, with IF-keep | None yet | `units/i2.md` |
| I0-words | 5 | Building on `p6/i0-words` from `24ceb45`, with two reviews after it, one on the rule and its reach, one on each page at every width, theme and zoom | `p6/i0-words`; `claude/p6-wip-i0-words` | `units/i0-words.md` |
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
  reader may not read (BM-108). The reports of I1b's second and third fix rounds joined the
  brief's reading when they landed (Dec 10): they change an alert's end rule, the test server's
  `acceptHeld` and the hand-over's answer, which I2's parity cases can meet.
- **I3** (not written). Its writer settles three things in the design or the brief first. Where a
  wipe deletes the device's push tokens: 13.4's I3-tokens row says `requestWipe`'s transaction,
  section 7 says the wipe confirmation's too. How ending an outing early makes its held pushes due
  (their `not_before`). And the recording sender in `services/api/test/harness.ts`, a shared
  helper: the builder adds it in a commit of its own, named in its report, and the coordinator
  reviews it as the helper's owner. A draft of I3's own part, written from the design alone by a
  reader new to the kit, is on the work branch (`kit/cold-read-brief.md`): a start, not reviewed.
- **I4** (not written). I1b-fix2's verification asks two questions of its screens
  (`verify-i1b-fix2/verify.md`, question 1, on the work branch). A phone shows its own end of
  an alert now hidden from its person as ended once it is held, and still ended after a
  reject, since the read brings back nothing of a record it hides; and the rejected end's
  notice reads in the catch-all words. Its writer settles both in the design (what the alert
  shows; the notice's words with the other not-applied notices', I4-needs-attention) or as a
  decisions row, and whether End is offered at all on an alert hidden from the phone's person
  (I1b-fix2's report, open question 3).
  IF-keep's verification asks one more of I4-needs-attention (`verify-ifkeep/verify.md`,
  question 1): Needs attention's card actions, the `Wrap` of buttons in
  `needs_attention_screen.dart`, carry no keys. No way was found for a button to go in above
  another today; the unit keys them if it adds one that can.
