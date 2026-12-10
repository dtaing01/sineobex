# Building a phase with agent units

Phases 4, 5 and 6 were built this way; this page sets the method down as phase 6 runs it. A
coordinator splits the phase's reviewed design into units. One agent builds each unit, in a worktree
of its own, from a written brief. Two reviewers read the unit through two lenses, and every finding
they confirm is shown by a probe. A fix round closes the findings, a verifier checks the round, a
script re-runs every rule's test with the rule taken out, and the coordinator lands the unit with
its documents. `CLAUDE.md` calls this "Running units with helper agents". It is written so that any
capable model, from any vendor, can take any role in it, and a person the coordinator's.

Read `CLAUDE.md` first. Its rules hold in every role here, and `docs/plan/standing-rules.md` adds
the rules the build has taught since. The other way to build a phase, task cards run by a small
model, is in `README.md`; how the two meet is under "The card method" below.

## Roles

| Role | Who may fill it | Does |
|---|---|---|
| Coordinator | Any capable model, or a person | Writes the phase's design and its list of units, and each unit's brief from the templates. Starts the agents, one or two at a time. Triages the reviews, writes the fix round's cards, and lands each unit: the bites, the documents, local CI, the push. |
| Builder | Any capable model | Builds one unit from its brief, in its own worktree: each rule's test first, a commit a card, a backup push after each commit, its bites file and its report kept as it goes. |
| Reviewer | Any capable model but the unit's builder | Reads one unit through one lens, adversarially, and shows each finding with a probe that fails on the unit's head. Commits nothing. |
| Verifier | Any capable model but the unit's builder and its fix round's | Checks that a fix round closed each finding it took and brought no new defect. Commits nothing. |

- A reviewer or a verifier is never the agent that built the unit. It reads the builder's report as
  claims to check, and the code and the tests as they are.
- Where two models are at hand, the review goes to the one that did not build: their blind spots
  differ, so what one wrote and missed the other is likelier to see.
- A unit with code on the level X paths (`README.md`, "Card levels": the server's sync, sign-in and
  database code, the phone's sync, security and sign-in, the phone's test server, a migration that
  touches a policy, a trigger or the audit tables, `.github/`, `tools/`) goes to the strongest model
  at hand, and its level X code always gets the second review that level asks for, by an agent
  that did not write it, beside the unit's own reviews. Phases 5 and 6 gave it to the coordinator
  (each design's "How this phase is built": "An X row gets the coordinator's second review").
- Which models may be used, and where the code may go, is row PL-38 of
  `docs/decisions-for-review.md`. By default any capable model may build or review in a checkout of
  this repository; the code goes only to models the build already uses or to one on a machine the
  team controls.

## What lives where

| What | Where |
|---|---|
| The phase's design: its units and card list, who owns each file and rule, its Status and As built | `docs/design/phase-<n>-<name>.md` |
| The rules every unit follows | `CLAUDE.md`, then `docs/plan/standing-rules.md` |
| The briefs, as templates | `docs/plan/templates/`: `unit-brief.md`, `review.md`, `fix-brief.md`, `verify.md`, `continuation.md`, `landing.md` |
| The phase's handoff: each unit's state, branch and brief, and briefs drafted ahead | `docs/plan/phase-<n>-<name>/README.md` and its `units/` |
| A unit's work in progress | Its branch, `p<n>/<unit>`, in its worktree, `<checkout>/.claude/worktrees/p<n>-<unit>`; and its backup branch on the remote, `claude/p<n>-wip-<unit>`, which is never merged |
| A builder's report and bites file | Written in the phase's records folder (below), and copied into every commit the builder makes, as `docs/plan/phase-<n>-<name>/reports/<unit>.md` and `bites/<unit>.json` (a fix round's as `<unit>-fix`). The backup push carries the copies, so a stop on any machine keeps them, and they land with the unit, where a later landing, by whoever coordinates it, re-runs every earlier bite whose file it changes |
| Probes, logs, and the reports of reviews and verifications | The phase's records folder, outside the repository (the templates' `{{WORK}}`): a worktree of the work branch, or a folder the coordinator copies into one. What later work needs from them goes into the design's As built when the unit lands |
| The coordinator's records of work in flight: each brief as sent, each review and verification, each triage, the probes that show a finding | The phase's work branch, `claude/p<n>-wip-work`, which only the coordinator commits and pushes, after each step ("Surviving a stop"), and which is never merged. Logs, and copies of the repository's own files, stay out of it |
| Phase 6's bites and reports from before this rule (its waves 1 to 4) | The coordinator committed the landed units' bites files to `docs/plan/phase-6-orders-inventory-alerts/bites/` at each landing; their reports are on the work branch |
| Choices for a person | `docs/decisions-for-review.md` |

## The loop

### 1. The unit list

The design's last section lists the units and their cards (phase 6: section 13): each card's files,
level and needs; the waves, at most two units at a time, on disjoint files; the files more than one
unit edits, and in which order; who owns each rule. A unit starts when the cards it needs are on
the branch with CI green. A unit others depend on (the schema and contract unit) lands first, alone.
A sync rule and its mirror in the phone's test server land in one push.

Before the phase's first unit starts, the coordinator makes the phase's plan folder,
`docs/plan/phase-<n>-<name>/`, after phase 6's: its `README.md`, the handoff (an "As of" line, where
the work is, a row for each unit in the waves' order, and what to check before a brief is used or
written), and `bites/README.md`, the index of the landed units' bites files. The work branch is
made then too ("Surviving a stop").

### 2. A brief

Write the brief from `templates/unit-brief.md`: its standing part, filled, then the unit's own
part, written from the unit's rows in the card list and from what earlier units left (their
reports' signatures and their lines for later units). Fill it with `tools/fill-brief.mjs`: a values
file (one JSON object, a value for each placeholder), then the parts in the order they are sent.
With `--paths-at <base>` it also checks that each path in the repository the parts name between
backticks is a file or a folder at the unit's base, unless `(new)` follows it: a file the unit makes.
It writes nothing while any `{{…}}` is left or any path is missing, and names each by its part and
line:

```sh
node tools/fill-brief.mjs <values.json> docs/plan/templates/unit-brief.md <the unit's own part> --paths-at <base> --out <work>/<unit>/brief.md
```

A path the check names is written wrong, or belongs to a unit that has not landed: either way the
brief is not ready to send.

A brief written before its unit can start goes in the phase's handoff folder, under `units/`, with
its placeholders, its own part below a line `<!-- unit -->`, and the commit it was drafted against.
Before the unit starts, re-read it against everything that landed since (signatures, constraint
names, the design's rows). This lists it:

```sh
git -C <checkout> log --oneline <drafted at>..<base> -- <the design> <each file the brief names>
```

### 3. Worktree, branch and backup

The coordinator makes the worktree at the unit's base, so the builder's first step is to check it,
never to reset it. Where an agent's tool makes the worktree itself, it may start from `main`, and
the agent's first step is `git reset --hard <base>` instead, as `CLAUDE.md` says for the PR branch.

```sh
git -C <checkout> worktree add -b p<n>/<unit> <checkout>/.claude/worktrees/p<n>-<unit> <base>
(cd <checkout>/.claude/worktrees/p<n>-<unit> && pnpm install --frozen-lockfile)
(cd <checkout>/.claude/worktrees/p<n>-<unit>/apps/mobile && flutter pub get --enforce-lockfile)
```

After each commit the builder runs the secret scan and pushes the backup branch:

```sh
gitleaks git --redact --exit-code 1 --log-opts="<base>..HEAD" .
git -C <worktree> push -q origin HEAD:refs/heads/claude/p<n>-wip-<unit>
```

CI's checkout fetches every branch and its secret scan reads them all, so a value the scan flags on
a backup branch turns the PR's check red: reword a made-up value before the push.

### 4. Build

The builder follows its brief: each rule's test first, seen failing for the right reason; each card
in a commit of its own; each sync, audit and permission rule taken out once to see its test fail on
an assertion, and written into its bites file; the report written as it goes, and each commit
carrying copies of the report and the bites file; the whole suites run once, at the end, under the
lock. It returns its head, its commits and each card's state (done, partial or not done).

### 5. Review A and review B

Two reviews from `templates/review.md`, one after the other, each with its lens. Each reviewer makes
a worktree of its own at the unit's head:

```sh
git -C <checkout> worktree add --detach <checkout>/.claude/worktrees/p<n>-<unit>-rev-a <head>
```

The reviewers commit nothing. Each copies the probes that show its findings out of its worktree
before removing it, and writes its report as it goes. A review starts only when the build returned
a head past its base with every card done; otherwise the coordinator reads the report first.

### 6. Triage

The coordinator reads both reviews and the build's report, and each item goes one of four ways:

- **A finding** is a defect a probe shows on the unit's head. Run the probe before believing it;
  until a probe shows it, it is a question. A finding becomes a card of the fix round; one in
  another unit's file goes to that unit's owner, as a fix with a test, or into its brief. A shared
  test helper is fixed by its owner only, and every unit is told to rebase.
- **A limit** is an edge no writer of the design will reach and that breaks no rule. It goes in the
  design's As built, with its probe, and nothing is built for it.
- **A choice for a person** keeps its default, built, with a `PLAN-OPEN (<row>):` marker and a row
  in `docs/decisions-for-review.md` under who decides. The round builds nothing more for it.
- **Something already judged safe** by an earlier review is said so in the landing, with where it
  was judged.

Nothing in the loop stops to ask a person (`CLAUDE.md`, "Conventions"). A choice is built as its
default, with its row; a finding that shows the design wrong is settled by the coordinator, in the
design, with the reason; a red check is the next thing fixed.

### 7. The fix round

The confirmed findings become cards in a brief from `templates/fix-brief.md`. A new agent does the
round in the unit's worktree, as new commits on the unit's branch. If another unit landed in between
and the round needs it, the coordinator rebases the unit's branch first and says which files the
rebase touched.

### 8. The verifier

One verifier, from `templates/verify.md`, re-runs each review's probes on the round's head, shows
each new test failing without its rule, runs the round's own checks (a review's model of the rules
or its differential again, with the new cases), and reads every test the round changed outside its
files. A finding it confirms is one more card; a limit goes in the As built.

### 9. Every bite, by script, on the merged head

```sh
node tools/bites.mjs <bites.json> <worktree at the merged head> [--changed-since <rev>] [id...]
```

It takes each rule out as its bites file says, runs the tests the bite names, and counts a bite only
when at least one test failed and every test that failed, failed on an assertion. A load error, a
hook or suite error (a database that refused the connection among them), a throw that is not an
assertion, or nothing failing reads FAIL, never a bite. It runs only on a clean checkout, puts each
rule back, and stops if a file is not as committed. A bite with a `retired` field is listed, not
run. Run it for the unit's bites and its fix round's; then for every file in
`docs/plan/phase-<n>-<name>/bites/` with `--changed-since <the PR head the unit lands on>`, which
runs each earlier bite whose rule's or tests' files the unit changed. Run it in a worktree of its
own, never beside a suite or local CI.

### 10. Landing

`templates/landing.md`, step by step: the documents (the design's Status and As built, the plan,
the decisions document, the compliance mapping, the standing rules, the phase's handoff), the
checks, the secret scan, `tools/ci-local.sh` under the lock, the push, the PR description.

## One agent after another

A unit's agents run one after another: the build, then review A, then review B; or a fix round, then
its verifier. Any runner that starts an agent with a prompt and waits for its answer can chain
them, and so can a person who pastes each brief into a session and reads its report. The steps:

1. Before the chain starts, fill every brief in it with `tools/fill-brief.mjs`: the build's or the
   fix round's with `--paths-at <base>`; each review's and the verification's with
   `--leave HEAD,RANGE`, the two values only the build's or the round's answer gives.
2. Start the build or the round, and ask for the structured answer its template lists at the end of
   its "Report": the report's path, the full SHA of its last commit (`head`), its `commits`, and its
   `cards`, each with its status (`done`, `partial` or `not_done`).
3. Stop before the reviews if `head` is not past the base (it is the base itself, or
   `git merge-base --is-ancestor <base> <head>` fails), or if any card is not `done`: read the
   report first. Before a verification, stop only on the head: a round with a card not done is
   verified as it stands, and the log says which.
4. Fill each review's or the verification's brief again, with a values file holding `HEAD` (the
   answer's `head`) and `RANGE` (`<base>..<head>`), and no `--leave`: it refuses while anything is
   left.
5. Start review A, then review B, each when the one before has answered, with the structured answer
   `review.md` lists (the report's path and its `findings`); or the verifier, with `verify.md`'s.
6. After each answer, commit the records folder and push the work branch ("Surviving a stop").

`review.md` shows a lens written for one unit ("A worked example"). The work branch keeps the
scripts that chained phase 6's agents (`make-wf.py` and `wf.js`, in the folder of each unit's
reviews, `review-<unit>/`, and of each verification, `verify-<round>/`): written for one runner, they
do these steps and may serve as an example.

## Surviving a stop

Usage limits and restarts stop agents mid-task, and a session's machine can be lost while it is
stopped. What an agent committed and pushed to its backup branch survives; so does what the
coordinator pushed to the work branch; nothing else is sure to.

- Every brief tells its agent to commit each working piece as soon as its own tests pass, before
  the bites and the whole suites, to push the backup after each commit, and to write its report
  as it goes. A builder's commits carry copies of its report and bites file, so
  they survive with its code; a review or a verification lost with a machine is run again.
- A stopped agent is continued, never started over: a new agent gets the same brief, headed by a
  preamble from `templates/continuation.md` that starts from the report and the last commit, says
  what is done and what is uncommitted, and forbids resetting, stashing or cleaning the worktree.
- The coordinator's own state lives in the repository: the design's Status (what landed, with its
  evidence) and the phase's handoff folder (each unit's state, branch and brief), refreshed at each
  landing.
- Its records of work in flight live on the phase's work branch, `claude/p<n>-wip-work`, an orphan
  branch that is never merged. After each step (a brief sent; a report, a review or a verification
  returned; a triage written) the coordinator copies them into the branch's worktree, with its
  scratch folder's path written `<scratch>` (the branch's `README.md` says what each folder holds),
  scans the branch and pushes it:

  ```sh
  git -C <checkout> worktree add --orphan -b claude/p<n>-wip-work <work-wt>   # once
  git -C <work-wt> add -A && git -C <work-wt> commit -qm '<the step>'
  gitleaks git --redact --exit-code 1 --log-opts=HEAD <work-wt> && git -C <work-wt> push -q origin HEAD
  ```

  The scan reads only the work branch's commits. Without `--log-opts`, gitleaks reads every branch,
  and this worktree has no `.gitleaksignore`, so it stops on the PR branch's known false positives.

  That worktree, or the folder the coordinator copies into it, is the records folder, each brief's
  `{{WORK}}`: agents read earlier units' records there and write their probes, logs and working
  copies there. Only the coordinator commits and pushes it; an agent on another machine works in a
  worktree of the branch there, and what it writes reaches the coordinator in its answer, in its
  own commits (a builder's report and bites file) or by hand, never by a push of the work branch.
- A new coordinator starts from the Status, the handoff, the PR description and the work branch,
  never from a scratch directory alone, and finds the work in flight with:

  ```sh
  git -C <checkout> branch --list 'p<n>/*'
  git -C <checkout> fetch -q origin 'refs/heads/claude/p<n>-wip-*:refs/remotes/origin/claude/p<n>-wip-*'
  git -C <checkout> for-each-ref --sort=-committerdate --format='%(committerdate:relative) %(refname:short)' 'refs/remotes/origin/claude/p<n>-wip-*'
  git -C <checkout> worktree list
  ```

- An agent another session started is out of a new coordinator's reach: it may still be running, or
  may have stopped without a word. Its backup branch's last commit says when it last worked, and the
  work branch's when its coordinator last wrote (the second command above lists both). Count it as
  running while either has moved in the last two hours (an agent can run a whole suite for an hour
  without committing), and start nothing on its unit or its files meanwhile; the two-agent limit
  counts it. Once both have been still that long, continue its unit from its backup branch
  (`templates/continuation.md`).

## The card method

`README.md` describes the other way to build: a planner writes short task cards, a small local
model writes each card's code, and an auditor checks every card. The two meet in three places.

- **A phase can switch at a unit's boundary** (row PL-9 of `docs/decisions-for-review.md`). Both
  start from the same design and card list, so one unit can be built one way and the next the other.
- **A unit brief is to an agent what a card is to a small model**: the one written thing it works
  from. A brief covers a whole unit and trusts its agent to read the design; a card covers a few
  edits and tells the model exactly what to type.
- **A card's level decides who may write its code either way.** Level X code is never the small
  model's: the strongest model at hand writes it, and it gets a second review. Levels S, T and R
  are what a small model may write from a card, and what any capable builder may write in a unit.

## Usage

- Two agents at a time at most, each on its own unit, on disjoint files. More at once has used a
  whole usage window without one of them finishing.
- Give each agent a narrow job, and have it write its report to disk as it goes.
- Check that a rule's test bites by script (`node tools/bites.mjs`), never by spending an agent on
  it.
- The lock (`CLAUDE.md`, "Environment") is for the runs with fixed ports and databases: the
  portal's end-to-end tests, `tools/live-sync.sh` and `tools/ci-local.sh`. The briefs put each whole
  suite under it too, so that two whole runs never share the machine's processors.
