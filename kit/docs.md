# Kit docs: the build method, portable across models (report)

Worktree: /home/user/sineobex/.claude/worktrees/p6-kit-docs, branch p6/kit-docs, base e4b9c56c6d7cf6c3027dcad124001d6f0446a370.
Head: 049ae7a895c6340b47c16eb681687852ba1c7253. Backup: claude/p6-wip-kit-docs, at the same head (checked with ls-remote).

Status: done. Ten commits, 16 files (11 new, 5 changed), 1549 lines added and 8 removed, all Markdown. Every item of the task is in: agent-units.md, the six templates, standing-rules.md, AGENTS.md, the pointers in CLAUDE.md and docs/plan/README.md, phase 6's handoff with three brief snapshots, and PL-38 with the counts and PL-9's cells. Every check below exits 0.

## Commits

Oldest first. After each, the secret scan exited 0 (31710f3 and 2083658 were scanned together, so nine scans for ten commits; logs gitleaks-1.log to gitleaks-9.log in <scratch>/kit-docs-work/), then the backup push exited 0.

1. 3ffea16cb24a44acaea17021ff742214db4eef09 Write the standing rules every unit follows into the repository
2. 786f4bbfdc4290216d817e9cb74f671cbd7a5c1c Add the briefs the agent-unit method runs on, as templates
3. 31710f3e390ee6f6b4723bf2d3c4230342cb405e Write the agent-unit method into the repository
4. 2083658010a27cdf110be830bfd46911387987a9 Name a review's model of the rules plainly; bites run on a clean worktree
5. cc46321d1d2d55749924ce99dfd3236b5e885ca1 Point every agent at the method: AGENTS.md and pointers
6. 80e7d7809255c5d0e28fb8d09cf0b49cc76a396e Put phase 6's handoff and its drafted briefs in the repository
7. 786c2dd9c57e0456835e1d0d717682fc4039688c Add PL-38: which models build and review, and where the code may go
8. 05877add15c00830eb4308a18cc6af53ee03736e Say where level X's second review goes, as phases 5 and 6 gave it
9. c17c32c78f286268674f0f25c86bb754ac0c5ab0 Name the card method's auditor in its opening as its table does
10. 049ae7a895c6340b47c16eb681687852ba1c7253 Refresh phase 6's handoff: wave 2 is pushed, IF-keep's worktree made

## Files

- **docs/plan/agent-units.md** (new: 31710f3; cc46321, 05877ad). "Building a phase with agent units".
  - Roles table: coordinator, builder, reviewer, verifier, with who may fill each. Any capable model may take any role, and a person may take the coordinator's.
  - Who reviews whom. A reviewer or verifier never built the unit. Where two models are at hand, the one that did not build reviews.
  - Level X code. It goes to the strongest model at hand and always gets its second review, by an agent that did not write it. Phases 5 and 6 gave that review to the coordinator, as each design's "How this phase is built" says (05877ad).
  - PL-38: which models may be used, and where the code may go.
  - What lives where.
  - The loop in ten steps, with commands:
    1. the unit list;
    2. a brief from the template;
    3. worktree, branch and backup. cc46321 added when CLAUDE.md's `git reset --hard` first step applies: a worktree that an agent's own tool made from main;
    4. build;
    5. reviews A and B;
    6. triage, four ways: a finding, a limit, a choice for a person, or something already judged safe;
    7. the fix round;
    8. the verifier;
    9. every bite re-run by `node tools/bites.mjs` on the merged head;
    10. landing.
  - One agent after another: what a chaining script fills, what it refuses and where it stops.
  - Surviving a stop. A continuation preamble. The coordinator's state lives in the design's Status and the handoff folder. Three commands find the work in flight.
  - How it meets the card method: a phase switches only at a unit's boundary; a brief is to an agent what a card is to a small model; a card's level decides who writes its code.
  - Usage: two agents at most, narrow jobs, reports written as they go, bites checked by script.
- **docs/plan/templates/unit-brief.md** (786f4bb; 2083658). The kit's unit-common.md, generalized.
  - The standing part sits between `<!-- brief -->` and `<!-- unit -->`: where you work, what to read and how, commits and backups, checks, the bites file, the report, and the structured answer's fields.
  - It ends with the shape of a unit's own part.
  - Placeholders kept: WT, BRANCH, BASE, BASE_DESC, LOCK, UNIT, BACKUP.
  - WORK stands where the kit's S stood. PHASE, DESIGN, CHECKOUT and TRAILER are added.
  - The waves' rules are replaced by a pointer to standing-rules.md.
- **docs/plan/templates/review.md** (786f4bb; 2083658). The kit's review-i1b/common.md, generalized.
  - Opens with its placeholders and who fills each.
  - How to write a lens: rules against the code, a model of the rules written apart, by reader, against the real API, what no bite looks at, and the A/B split for sync units and screen units.
  - I1b's lenses A and B as the worked example, then the common brief.
  - Limits stand beside findings and questions, as the verifier has them.
- **docs/plan/templates/fix-brief.md** (786f4bb). The skeleton of the kit's unit-i1b-fix.md:
  - a new agent, and the first tests to run after a rebase;
  - what to read first, and each card's shape;
  - what stays, the round's rules, its files;
  - the report, with its findings table;
  - how to write the cards.
- **docs/plan/templates/verify.md** (786f4bb; 2083658). The kit's verify-i1b-fix/prompt.md, generalized:
  - each finding closes;
  - the round's own checks: how to write them, with I1b's five as the example;
  - tests changed outside the round's files;
  - everything else still holds;
  - two worktrees;
  - findings, limits and questions;
  - the report and the structured answer.
- **docs/plan/templates/landing.md** (786f4bb; 2083658). The steps of the kit's landing-todo.md, without phase 6's state:
  1. read;
  2. triage;
  3. merge;
  4. bites by `node tools/bites.mjs` on the merged head, in a clean worktree;
  5. the documents: design Status and As built, plan, decisions document, compliance, standing rules, the phase's handoff README (this step was added as the task asked), CLAUDE.md;
  6. the remaining steps: checks, secret scan, local CI under the lock, push, PR description, after.
- **docs/plan/templates/continuation.md** (786f4bb, an addition). The preamble for an agent that continues a stopped one, drawn from the kit's resume-build.md, resume-fix.md and resume-b.md. It never resets, stashes or cleans the worktree.
- **2083658's changes to the templates.**
  - "An independent model" became "a model of the rules, written apart" in review.md and verify.md. In a method whose agents are models, the old words read as another agent.
  - "Models already on the branch" became "examples" in unit-brief.md.
  - The builder runs its bites after the card's commit.
  - The landing runs bites.mjs without an outer nice, because the tool nices each test itself and refuses an unclean checkout.
- **docs/plan/standing-rules.md** (new: 3ffea16). The rules of unit-common.md's first, second and third waves, written for all later work.
  - Grouped by subject: data on the server, time, the phone, the portal's tests.
  - Each rule gives its origin (D-numbers, rows, finding IDs) and the file that holds it.
  - Phase-6-only facts are generalized: the phone's next schema step is the one after the highest `_vN`; no `on conflict (id)` on a table added since phase 6.
  - Its top says the coordinator adds rules at each landing.
  - It notes that six I1a rules' files reach the branch only when I1a lands; until then they are on p6/i1a-fix2.
- **AGENTS.md** (new: cc46321).
  - CLAUDE.md is the source of truth: read it first, and whole.
  - A table of where each role starts:
    - a card's implementer: implementer-rules-agent.md and the card, then only what the card names;
    - a unit's builder or fix round: the brief, then standing-rules.md;
    - a reviewer or verifier: the brief, then standing-rules.md, and never a unit it built;
    - a coordinator: agent-units.md, then the design's Status, then the handoff README;
    - planning or auditing cards: docs/plan/README.md.
  - No model or vendor names.
- **CLAUDE.md** (cc46321). Its own rules are unchanged.
  - Two rows in "Where the truth lives": agent-units.md with the templates, and standing-rules.md.
  - A two-line lead in "Running units with helper agents", naming agent-units.md as the full method.
- **docs/plan/README.md** (cc46321; c17c32c).
  - The auditor row: any capable model, preferably not the one whose work it audits. c17c32c makes the opening paragraph say the same; it had still said the frontier model audits.
  - "Which model": a paragraph on PL-38, giving the default and noting that `--allow-remote` sends a card elsewhere.
  - "Checking that a test bites": the bites file, and `node tools/bites.mjs <bites.json> <worktree> [id...]`.
  - "Where things are": five rows, for agent-units.md with AGENTS.md, the templates, standing-rules.md, a phase's handoff with its units/, and tools/bites.mjs.
- **docs/plan/phase-6-orders-inventory-alerts/README.md** (new: 80e7d78; 049ae7a). The phase's handoff.
  - Its top says the coordinator refreshes it at each landing, that it holds no cards, and "As of Dec 4, at e4b9c56". 049ae7a records that wave 2 has been pushed: the remote PR branch is at e4b9c56.
  - Where the work is: local p6/<unit> branches; backups claude/p6-wip-<unit>; reports in the scratch directory; briefs under units/.
  - A table of all 16 units in 13.1's order, each with wave, state, branch and backup, and where its brief is.
  - Notes on using a drafted brief: IF-keep's neighbour line is stale and its probes live outside the repository; I2's list of what I1b left predates I1b's reviews.
- **docs/plan/phase-6-orders-inventory-alerts/units/i2.md, i0-words.md, if-keep.md** (new: 80e7d78).
  - The kit's unit-i2.md, unit-i0-words.md and unit-if-keep.md, byte for byte once `{{S}}/p6/` becomes `{{WORK}}/`. A script checked this.
  - Each sits under a header saying:
    - what it is;
    - that only placeholders changed;
    - what it reads outside the repository;
    - that the design's As built holds the substance.
- **docs/decisions-for-review.md** (786c2dd).
  - PL-38 comes after PL-37, with the task's Question, Default, Recommendation and Cost text.
    - Where: agent-units.md, AGENTS.md, docs/plan/README.md ("Which model"), tools/card-run.mjs (`--allow-remote`), "raised Dec 4; no marker".
    - Phase: 6 to 10.
  - The head's counts: 201 decisions, of which 38 for the project lead, 105 for Brooke and Mercy, 19 for counsel and 39 for the team.
  - PL-9's Recommendation now names the agent-unit route, written for any capable model, beside the small model's trial. Its Where cell gains agent-units.md.
  - "How this document is kept" gains PL-38's origin.

## Left out of the kit, and why

- **The make-wf.py scripts** (review-i1b/make-wf.py, make-wf-b2.py, verify-i1b-fix/make-wf.py). They only work with the workflow tool that runs them. agent-units.md, "One agent after another", says what they do so that any runner, or a person, can do the same:
  - fill each placeholder, and refuse to start while one is left, except HEAD and RANGE;
  - ask each agent for its structured answer;
  - stop where they stop.
- **The JSON schemas of the structured answers.** Each template lists its answer's fields in words.
- **coord-w2/landing-todo.md's phase 6 state and the triage notes in use** (for example coord-w3/i1a-triage-notes.md). The steps became templates/landing.md. The state belongs to phase 6 and goes stale; the handoff README holds the current state.
- **unit-i1b-fix.md.** It is in flight, so the task left it out. Its skeleton became fix-brief.md.
- **The briefs of units already built** (I0-sweep, I0-split, I0-held, IF-ring, the w2fix rounds, I1a, I1b). Their substance is in the design's As built; the handoff says "Built; not kept".
- **run-bites2.mjs.** The other kit agent moved it into the repository as tools/bites.mjs; these documents name that.
- **docs-*.py and pr-body-*.py.** One-off patchers of phase 6's documents and PR text.
- **Generalized rather than copied.** lens-a.md and lens-b.md are review.md's worked example; the resume-*.md files are continuation.md.

## Where the repository and the kit disagree

The code and the repository are what run. I changed only my own files.

1. **CLAUDE.md's D range is stale.** It says the plan holds "decisions D1–D126". The plan's table runs to D149, and phase 6's D150–D166 are in its design. The plan is right. I left CLAUDE.md's line alone: it is outside the pointers I was given, and the coordinator updates it at phase 6's close (open question).
2. **Resetting a new worktree.** CLAUDE.md tells each agent to `git reset --hard <PR branch>` first. In the kit, the coordinator makes the worktree at the unit's base and the builder checks it, never resets it. Both are right in their own case: an agent's own tool can make a worktree from main. agent-units.md, step 3, says when each applies. CLAUDE.md is unchanged.
3. **The handoff folder.** The phase 6 design says no such folder exists:
   - line 27, "How this phase is built": "there is no `docs/plan/phase-6-orders-inventory-alerts/` folder";
   - line 792, section 13: "no card folder under `docs/plan/`".

   The task made that folder for the handoff. It holds no cards, which its README says. The substance still holds, since no card is written. The design's two sentences are the coordinator's to update at the next landing.
4. **Prettier and Markdown.** The task says Markdown is formatted by the repository's formatter. But `.prettierignore` line 14 is `*.md`, so format:check never reads Markdown. The repository is right. My Markdown follows docs/plan's hand wrapping at 100 columns, with table rows left whole, and I ran no `prettier --write`.
5. **Model names in the kit.** unit-common.md says "You are the frontier model" and carries a trailer naming a model. CLAUDE.md's rule against model names in documents is right. The template says nothing about which model reads it, and the trailer is `{{TRAILER}}`, which the coordinator fills from its session's instructions.
6. **The task's name grep cannot come back empty on these files.** It finds 56 lines (exit 0):
   - 5 were there before this branch: CLAUDE.md line 12's link to the PRD, and docs/plan/README.md lines 166, 167, 177 and 178, which name the local model runner, its address variable and its cache setting;
   - every other line names CLAUDE.md as a file (31 lines), the `.claude/worktrees/` path CLAUDE.md sets (9), or a branch under `claude/`, either `claude/p<n>-wip-<unit>` or the PR branch (15). Some lines hold two of these.

   Take out those file, path and branch names, and no line this branch adds matches, and the commit messages match nowhere outside the trailers. The repository's own check, card-check, leaves out exactly those names. The task's wording is too strict for files that must name CLAUDE.md; the substance, no model or vendor names in prose, holds.
7. **tools/bites.mjs is not on this branch's base.** It is on claude/p6-wip-kit-bites, at a170b8c when this was written. I read the tool's header there. Its interface is the one these documents give:
   - `node tools/bites.mjs <bites.json> <checkout> [id...]`, on a clean checkout only;
   - each test under nice -n 15;
   - a bite only when every failure is an assertion;
   - exit 0, 1, 2, or 130/143;
   - `retired` bites are listed, not run.

   Its commits after 870cf25 change only how it reads git: no index lock, and untracked files counted whatever git's config. The two kit branches should land together, or these documents point at a tool that isn't there.
8. **The outer nice around bites.** The kit's landing ran the bite runner under an outer `nice -n 15`. tools/bites.mjs nices each test itself and refuses an unclean checkout, so the templates run it bare in a clean worktree. The tool is right.
9. **The IF-keep snapshot's neighbour line.** Its first paragraph names I1a as the unit running beside it in wave 3. I1a has since been built and lands next. Kept verbatim, since the task allows only placeholder changes; the handoff's "Before a drafted brief is used" flags it.
10. **The IF-keep snapshot's probes.** It runs the second ring round's Tab-order walk and two semantics probes. These live only in the coordinator's scratch directory. The snapshot's header and the handoff both say so.
11. **The I2 snapshot cites D115 for "an act's id is made once per form".** The plan's D115 says the portal's acts are route handlers that do not re-render the page, which is what keeps a form's id. The design's section on routes (line 589) cites it the same way. This is consistent, and kept verbatim.
12. **The `on conflict (id)` rule.** standing-rules.md says no `on conflict (id)` on a table added since phase 6 (from I1a's reviews). Older entities still use `on conflict (id) do nothing`. The rule is scoped to new tables, so code and rule agree.
13. **The design's Status for I1.** It still reads "Not started", while I1a is built and verified and I1b is in review. The Status records only what landed, so it is right on its own terms. The handoff README says what is in flight.
14. **Some work is local only:**
    - p6/i1a-fix2's four commits past 6eeb9c4;
    - p6/land-i1a (13071ed);
    - p6/i1b at ddde502, whose backup holds 1509c5f, from before the rebase.

    A session elsewhere cannot continue these. The handoff names each one (open question).
15. **Reading only what a card lists.** implementer-rules-agent.md tells a card's implementer to read only what is listed. AGENTS.md says to read CLAUDE.md first, whole, then only what the card names. CLAUDE.md is about 13 KB, which fits the small model's window. Whether implementer-rules-agent.md should say so too is an open question; that file is not mine.
16. **Fixed here.** The card README's opening said the frontier model audits everything, against its own auditor row (c17c32c). The handoff said wave 2 was not yet pushed (049ae7a).

**Housekeeping.** I wrote two working files into p6/kit/ against the rule: `.task-text.txt` and `pnpm-install.log`. Both were moved to <scratch>/kit-docs-work/. Of what remains in p6/kit/, bites-proof.json, bites-proof.out and bites.md are the other kit agent's; only docs.md is mine.

## Checks

All run on 049ae7a, the head, after the last commit.

| Check | Exit | Output |
|---|---|---|
| `git status --short` | 0 | Prints nothing |
| `node tools/decisions-check.mjs` | 0 | "359 markers clean, 99 naming their row and 260 by rule" |
| `node tools/phi-guard.mjs` | 0 | "1244 files clean" |
| `node tools/card-check.mjs` | 0 | "3 cards clean" |
| `pnpm -s format:check` | 0 | Reads no Markdown: `.prettierignore` has `*.md` |
| `pnpm -s lint` | 0 | |
| `git diff --check e4b9c56c6d7cf6c3027dcad124001d6f0446a370..HEAD` | 0 | |
| The task's name grep over the 16 files | 0 | grep's 0 means it found lines: 56 of them, each explained in item 6 above. 0 lines left in the lines this branch adds once file, path and branch names are taken out; 0 in commit messages outside the trailers |
| Secret scan after each commit | 0 | All nine scans |
| Backup push after each commit | 0 | ls-remote shows claude/p6-wip-kit-docs at 049ae7a |

Not run, as the task forbids: tools/ci-local.sh, live-sync, the portal's end-to-end tests and the whole suites. This branch changes only Markdown.

## Open questions

1. Should IF-keep's Tab-order walk and its two semantics probes move from the scratch directory into the repository, before another model or session takes IF-keep up? Its worktree was made at e4b9c56 while I wrote this.
2. Are the added placeholders acceptable? They are PHASE, DESIGN, CHECKOUT and TRAILER, plus the other templates' own. And is the extra template, continuation.md, acceptable?
3. CLAUDE.md's "D1–D126": update it at phase 6's close. The plan has D149, and the design has D150–D166.
4. standing-rules.md's note on I1a's six rules: drop it when I1a lands.
5. The design's two sentences saying there is no docs/plan/phase-6 folder (lines 27 and 792): reword them at the next landing.
6. Back up the local-only branches: p6/i1a-fix2, p6/land-i1a, and p6/i1b's rebase.
7. Land p6/kit-docs together with p6/kit-bites, since the documents name tools/bites.mjs.
8. Should implementer-rules-agent.md say to read CLAUDE.md first, as AGENTS.md does?
9. docs/plan/README.md still opens "Two models build the remaining phases", the card method's framing. Under PL-9's default, phases 6 to 10 are built by agent units. It now points to agent-units.md in "Which model" and "Where things are". Rewording its framing beyond that is the coordinator's call.
