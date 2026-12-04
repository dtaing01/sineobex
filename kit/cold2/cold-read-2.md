# Cold read 2 of the build kit (kit head dbd059f; work branch c57aae0)

Verdict in one line: a model at my level can now build a unit and review one from the kit with few stops; it can
coordinate only with care, because the coordinator's runner for chaining agents is not in the repository and the
state of in-flight agents is not recoverable from the records.

## 1. Orientation, and where I guessed

AGENTS.md -> CLAUDE.md -> (role: coordinating) agent-units.md -> the design's Status -> the handoff README -> the work
branch README -> landing-todo.md. The route is clear and short. Guesses:
- Which of two statements wins for the worktree start: CLAUDE.md says every agent is "told to `git reset --hard <PR branch>`
  first"; the brief says check, never reset a worktree with work. AGENTS.md says CLAUDE.md wins. I followed the brief
  (agent-units.md step 3 reconciles it) but the sentence in CLAUDE.md is still the unconditional one.
- Whether IF-keep's agent is still running (handoff: "Building"; landing-todo: "launch when a slot frees").
- What `{{WORK}}` is: unit-brief.md's table says "the phase's scratch directory outside the repository"; agent-units.md
  says a worktree of the work branch. I used a worktree of the work branch.
- `{{LOCK}}`: no path is stated anywhere (CLAUDE.md: "any file"); I invented one.
- `{{BASE}}` for I2: I2 starts after I1b lands, which has not happened; no document says to use the PR head then.

## 2. The twelve gaps

| # | State | Evidence |
|---|---|---|
| 1 fill script | closed | `tools/fill-brief.mjs` (usage in its header, lines 1-23); agent-units.md "A brief" (the command); CLAUDE.md row at line 89. I ran it: 12 values, exit 0, 275 lines, no `{{` left; with one value it exits 1 listing 44 placeholders by part and line, nothing written. Mistyped and unused values are reported. Templates' placeholder tables agree with their bodies (checked with `documented`/`placeholders`: no drift in any of the six templates). |
| 2 state outside the repo | mostly closed | Work branch `claude/p6-wip-work` holds reports, reviews, briefs as sent, probes, bites files (README.md there; agent-units.md "Surviving a stop", the command block). Unit branches are still "in the coordinating checkout only" (handoff, "Where the work is") but backups are on the remote. Open remainder: i2.md lines 5 and 13 and if-keep.md still say "the coordinator's scratch directory"; and what a builder writes in `{{WORK}}` is never pushed (see new gap N2). |
| 3 stale drafted briefs | partly closed | Each snapshot names its base (`i2.md` line 3: a32fb61), agent-units.md step 2 gives `git log --oneline <drafted at>..<base> -- <the design> <each file the brief names>`. I ran it for I2: it surfaced 8a0b50e (charts.ts), 78e2d1b and others, which is useful. But the file list is hand-made (nothing extracts the brief's paths), no tool runs it, and the same check does not test that named paths exist: I2 names `apps/mobile/test/sync/scripted_api.dart` twice, the file is `apps/mobile/test/encounters/scripted_api.dart`. |
| 4 after the push | partly closed | landing.md step 9 now gives the ff-only command and "tell units the full SHA" (step 11). Still missing: how to word the handoff's "As of" (it cannot hold the commit that carries it; the README says "at 78e2d1b ... land in the push after"). That wording is ad hoc, and step 5 (handoff refresh) precedes the push in step 9 with no instruction to name the parent. |
| 5 landing vs CLAUDE.md | closed | landing.md step 5 opening (code and documents disagree: say so in the commit); step 6 bullets (forms export leaves nothing; model names in the diff, `card-check` reads docs/plan, read the rest yourself; tools tests). Weak spot: `card-check-rules.mjs` MODEL_NAME lists qwen/claude/gpt/llama/gemini/gemma/mistral/codestral/deepseek/phi and not sonnet, opus, haiku. |
| 6 level X | mostly closed | AGENTS.md last paragraph: level X code "is yours to write only when your brief says so", second review always. i2.md marks cards 1, 2, 14 "(X)" but never says "you write them"; the brief template's unit-part list says only "each with its ID, level". A literal reader can't tell if a tag is permission. |
| 7 attribution vs no model names | closed | CLAUDE.md line 121 states the exception; unit-brief `{{TRAILER}}`. |
| 8 worktree start | partly closed | The brief's start check (three cases) and agent-units step 3 are consistent with each other; CLAUDE.md "Running units with helper agents" still gives the unconditional reset and AGENTS.md says CLAUDE.md wins. |
| 9 commands | closed | CLAUDE.md lines 87-89: tools tests `pnpm -s --filter @sineobex/tools test`, bites, fill-brief. (I did not run the tools tests: vitest writes a cache in the checkout; bites.mjs itself ran vitest on tools/test/bites.test.mjs 18+ times, all fine.) |
| 10 sources of placeholders | mostly closed | The brief makes `{{WORK}}/{{UNIT}}` and `{{WORK}}/reports`; landing.md's table gives commands for PUSHED, LAND, BITE_WT and the PR branch. Not stated: where `{{LOCK}}` lives and who `touch`es it (flock creates it, but a path must be chosen and shared); `{{BASE}}` after a wave lands. |
| 11 handoff staleness; I3 pre-settling | partly closed | The handoff now lists the three things I3's writer settles first (wipe/tokens: design 13.4 I3-tokens vs section 7 and line 24; held pushes' `not_before`; harness sender). They are flagged, not settled, in the design. No mechanical check of the handoff's SHAs (all 18 resolve today, by my loop; nothing runs one). |
| 12 files on other branches | closed | I extracted every path in standing-rules.md, agent-units.md, the templates, the handoff and AGENTS.md and tested it in the kit checkout: none missing. The remaining absent paths are the I2 cards' own new files and I1b's `movements.ts` (not landed yet). |

## 3. The coordinator's tasks

### 3a. I2's brief

Values (file `i2-values.json`):

| Value | Where found |
|---|---|
| PHASE 6, UNIT i2 | the handoff / template table |
| DESIGN | template table pattern; `ls docs/design` |
| CHECKOUT /home/user/sineobex | CLAUDE.md, the handoff, work notes; stated as "PR checkout" |
| WT, BRANCH, BACKUP | template table patterns (`p6-i2`, `p6/i2`, `claude/p6-wip-i2`) |
| BASE | GUESSED: 78e2d1b (full SHA from `git rev-parse`). Right answer is the PR head after I1b lands; not yet existing |
| BASE_DESC | invented |
| LOCK | GUESSED, a file in my output folder; no document names one |
| WORK | inferred from agent-units.md and the work README: a worktree of the work branch (I used the p6-work-read checkout, which holds reports/i1a.md, i1b.md, review-i1b/); the unit-brief table contradicts it |
| TRAILER | the session's attribution reminder (CLAUDE.md "Git and the pull request") |

Result: exit 0, 275 lines, no placeholder left. As I2's builder I could start building, but I would stop and ask at:
1. BASE and "I1b landed": I1b is not on the branch. `movements.ts` and `orderShown` do not exist at 78e2d1b, so cards 3 to
   13 cannot be written; the brief cannot be sent now, correctly.
2. `scripted_api.dart`, named twice as `apps/mobile/test/sync/`: it is under `test/encounters/`. I would find it by search; a
   weaker agent would stop.
3. "You touch `harness.ts`... say what you need": the standing rule says make the smallest change in a commit of its own,
   the unit part says it is not yours. Contradiction; I would follow the standing part and say so.
4. X cards (1, 2, 14): not stated whether I write them; the coordinator "lands your unit whole" yet the design says an X row
   gets the coordinator's second review. I would write them and flag.
5. The brief reads I1b's report and reviews "by path" from `{{WORK}}`, and the preface still says "coordinator's scratch
   directory". It does not name I1b's fix-round report (`reports/i1b-fix.md`) which will exist and changes what I1b left.
6. Card 17 (seed): whether the seed already has Logistics and two Healthcare Staff is not said (the first reader's same question).
7. A report and bites file written under `{{WORK}}` would not survive a stop on another machine (N2).

It is otherwise a strong brief: each card has files, level, markers and its test's content; rules are only the extras.

### 3b. The kit's own bites

Environment as CLAUDE.md; TMPDIR set; `node tools/bites.mjs docs/plan/phase-6-orders-inventory-alerts/bites/kit.json .`
Last line: `31 bites run, 31 bite, 0 failed; 0 retired` (exit 0). It ran every bite's tests once each (about 3 minutes).
With `--changed-since 0ba7364`: `0 bites run, 0 bite, 0 failed; 0 retired; 31 left out, no file of theirs changed since
0ba7364` (exit 0). Why: the filter runs a bite only when its rule's or tests' file differs between the revision and HEAD;
no file under `tools/` changed since 0ba7364 (the later commits are documents and the bites folder). Correct and useful:
it says plainly that a doc-only landing costs nothing. Both runs left the checkout clean.

### 3c. Takeover

See `takeover.md` (same folder). Main points: the kit is not pushed; I1b's fix round is generated and unlaunched; IF-keep's
liveness cannot be told from the records; I2 is not startable.

## 4. New or still-open gaps, ranked by cost to a model taking over

1. **N1. No runner for "one agent after another" is in the repository.** agent-units.md ("One agent after another") says any
   runner will do; the real ones (`wf.js`, `make-wf.py`) are on the work branch only and written for one platform.
   Cost: a coordinator elsewhere must invent the structured-answer parser, the stop rules (head past base, every card done)
   and the `--leave HEAD,RANGE` call; each is specified in prose but not once in code. Smallest change: put one
   `docs/plan/chain.md` with the exact sequence of fill-brief calls and the structured-answer fields, or commit a generic
   `tools/chain-units.mjs` that takes an "agent command" and does the stops. At least a worked example of the review's
   filled `{{LENS}}`: the template says "written for this unit", and the only examples are on the work branch.
2. **N2. What a builder writes into `{{WORK}}` is lost on a stop away from the coordinator's machine.** The report, bites
   file and probes go to `{{WORK}}`, a worktree of a branch that "no one else pushes" (agent-units "A builder or a reviewer ...
   never by a push of its own"). "Surviving a stop" promises the report survives; only the unit's backup branch is pushed.
   Smallest change: have the builder commit its report and `bites.json` on its own unit branch (excluded by the coordinator's
   cherry-pick, or kept as `docs/plan/<phase>/work/<unit>/`), or allow the builder one named push of `reports/<unit>.md`
   and `<unit>/bites.json` to the work branch.
3. **N3. `{{WORK}}` is defined two ways.** unit-brief.md line 23 (and review.md line 27, verify.md line 25): "scratch
   directory outside the repository"; agent-units.md and the handoff: a worktree of `claude/p<n>-wip-work`; i2.md and
   if-keep.md prefaces: "the coordinator's scratch directory". Smallest change: reword the three tables to "a worktree of
   `claude/p<n>-wip-work` (agent-units, Surviving a stop); the coordinator makes it once" and the two prefaces to match.
4. **N4. I2's brief names a wrong path and cannot be checked mechanically.** `apps/mobile/test/sync/scripted_api.dart` (twice;
   real: `apps/mobile/test/encounters/scripted_api.dart`). The kit's stale check lists changed files but never tests that
   named paths exist. Smallest change: a `--check-paths <checkout>` flag on fill-brief (every backticked path with a
   directory that has no glob or placeholder must exist, unless the part lists it as "(new)"), and fix i2.md.
5. **N5. In-flight liveness is not recoverable.** The handoff says IF-keep is "Building"; landing-todo says "launch when a slot
   frees". Nothing says how to tell a running agent from a stopped one, nor who owns the other two-agent slot.
   Smallest change: the handoff table gets a "last seen" column (time, last backup commit), and agent-units "A new
   coordinator..." gets a command (`git log -1 --format=%cd origin/claude/p<n>-wip-<unit>`).
6. **N6. CLAUDE.md still states the worktree start unconditionally** (see gap 8) and AGENTS.md says CLAUDE.md wins. One
   sentence: "(a worktree the coordinator made is already at the base; the brief says what to check)".
7. **N7. Level X permission is implicit** (gap 6): add "Level X cards of this unit that are yours: ..." as a required
   line in the unit part's shape (unit-brief.md lines 195-210) and to i2.md.
8. **N8. The handoff's "As of" and the landing's push order.** Step 5 refreshes the handoff before step 9 pushes. Say in step 5:
   name the PR head the landing starts from (`{{PUSHED}}`) and say "the push that carries this commit lands next". Add a
   one-line check in step 6: every 7-hex SHA in the handoff resolves (`git cat-file -t`).
9. **N9. The lock path and the first `{{BASE}}` of a wave.** One sentence in agent-units step 3: `{{LOCK}}` is a file in the
   coordinator's scratch directory, `touch`ed once and given to every agent; `{{BASE}}` is the pushed head's full SHA
   (`landing.md` step 11).
10. **N10. Model-name scan misses the vendor's own model family names** (`sonnet|opus|haiku` are not in MODEL_NAME at
    tools/card-check-rules.mjs:52). It scans only docs/plan; the landing relies on a human for the rest of the diff. Add them
    and a note that commit messages are not scanned.
11. **N11. I3's pre-conditions are flagged, not decided** (handoff, "Before a brief is used"): design 13.4's I3-tokens row
    ("a wipe drops the device's token in its transaction") against section 7 and line 24 ("`requestWipe`'s and the wipe
    confirmation's transaction"); `not_before` for an outing ended early. Smallest change: settle both in the design's
    section 7 now, since the coordinator owns it, instead of at brief-writing time.
12. **N12. The design's Status table shows none of the in-flight work** (I1b built and reviewed, IF-keep building). The
    handoff does. A newcomer who follows CLAUDE.md's "start with the Status" misses it. Minor; say in the Status header
    "in flight: see the handoff".

## 5. Can a model at my level do each role?

- **(a) Build a unit: yes, mostly.** The brief is complete, the cards say what each test must hold, the rules are set out,
  commands run. I filled and read I2's. Stops: the wrong path, the unnamed level-X permission, the lost report on a stop.
  Closing: N4, N7, N2.
- **(b) Review a unit: yes.** The review template is long but concrete: lens, probes that fail on the head, no commits,
  reads the report as claims. Weak points: lens text is written per unit and only examples on the work branch show how;
  and the structured-answer fields are the chain's. Closing: ship one worked lens in the repository (N1).
- **(c) Coordinate a phase: with care, not yet comfortably.** What works: fill-brief, bites.mjs with --changed-since (31/31
  bit, as claimed), the landing checklist (11 steps, now complete against CLAUDE.md), the work branch with the
  records, the stale-brief log command. What fails: no chain runner or lens in the repository (N1); in-flight agent state
  cannot be told (N5); the lock and base are guesses (N9); the 50-minute local CI and the two-agent cap make mistakes
  expensive. Closing: N1, N5, N9, N3.

## 6. What is right and should stay

- AGENTS.md: one screen, a role table, CLAUDE.md first. Said "CLAUDE.md is right" once.
- fill-brief: refuses with part and line, flags unused values, `--leave`; the template tables are consistent with their bodies.
- bites.mjs: counts a bite only on an assertion failure and refuses a dirty checkout; `--changed-since` says why it left bites out.
- The brief's start check (three cases), the secret-scan-then-push loop, the report that is written as it goes.
- The unit part's discipline: each card with level, files, markers, what its test must hold beyond the design's words.
- The work branch with its README (`<scratch>` mapping) and the landing-todo notes: honest, dated, with reasons.
- landing.md's table with commands for each placeholder; "a red check is the next thing to fix".
- The handoff's "Before a brief is used or written" list, with the specific caution for each brief.
