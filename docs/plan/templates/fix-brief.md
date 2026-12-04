# Template: a fix round's brief

After a unit's two reviews, the coordinator triages every finding and question
(`docs/plan/agent-units.md`, "Triage") and writes the confirmed findings into cards for one fix
round. A new agent does the round, in the unit's own worktree, as new commits on the unit's branch.
Its brief is the standing part of `unit-brief.md` (every placeholder there, filled the same way,
with `{{BASE}}` the unit's head as reviewed, or as rebased since, and `{{UNIT}}` the round's own
name, `<unit>-fix`, so that its report and bites file are its own) followed by the part below the
line `<!-- fix -->`.

The coordinator fills these, besides `unit-brief.md`'s, and writes the cards themselves:

| Placeholder | What it is |
|---|---|
| `{{BASE}}` | As in `unit-brief.md`: here the unit's head as the reviews read it, or as rebased since |
| `{{UNIT_NAME}}` | The unit's ID as the design writes it (`I1b`) |
| `{{UNIT_DESC}}` | What the unit built, with its rows in the design's card list |
| `{{BUILT}}` | The unit's commits as built and the commit the reviews read (`6eeb9c4 to 1509c5f, reviewed at 1509c5f`) |
| `{{REBASED}}` | What happened to the branch since the reviews, if anything (a rebase onto another unit's fix, and which files that touched), or nothing |
| `{{REVIEWS}}` | The two reviews' reports, by path, and the folders of their probes |
| `{{BUILD_REPORT}}`, `{{BUILD_BRIEF}}` | The builder's report and brief, by path |
| `{{SECTIONS}}` | The design's sections the round reads, by number |
| `{{FIRST_TESTS}}` | The test files to run on `{{BASE}}` before any card, when the branch was rebased (else drop that paragraph) |

How to write the cards:

- One card per confirmed finding, or per few that one change closes. Its title says the rule, then
  the findings it closes and their severity:
  `**F2. A held alert rejected while its patient's create is held tells its sender (A-1).**`
- Say what is wrong, with path and line; the rule from now on, in words a reader of the design would
  accept; what holds it (the probe that already fails, which becomes the first test, or the cases to
  write); what the test server must mirror, with the same case on each side; and the words the
  design should take, for the coordinator.
- A card never widens: what the round must not change goes under "What the reviews raised that
  stays", with who settles it (a decision row, a limit in the As built, another unit's brief).
- Keep the files list exact: the unit's files the round may change, and every file it may not, with
  its owner.

<!-- fix -->

## Your unit: {{UNIT_NAME}}-fix, the fix round of {{UNIT_NAME}}'s two reviews

{{UNIT_NAME}} ({{UNIT_DESC}}) was built in this worktree, {{BUILT}}. {{REBASED}} The branch is at
{{BASE}}: the reviews' line numbers still hold unless a card says otherwise. You are a new agent:
the one that built {{UNIT_NAME}} is gone, and its report is {{BUILD_REPORT}}. You fix what the
coordinator chose from the reviews, as new commits on top of {{BASE}}, on the same branch.

Before any card, run on {{BASE}}, one file at a time: {{FIRST_TESTS}}. A failure there comes first,
in a commit of its own, fixed in {{UNIT_NAME}}'s code, never in another unit's (say so in the
report).

Read first:

- the reviews, {{REVIEWS}}, and the probes they cite: each finding's probe is your first failing
  test, though yours go in the repository's test files;
- {{UNIT_NAME}}'s report and its brief ({{BUILD_BRIEF}});
- the design: {{SECTIONS}}.

Each card says what to change and what holds it. Every rule you add or change gets a test that fails
without it, on an assertion, and a bite in your bites file. Where a card names a probe that already
fails at the reviewed commit, that probe's case is the test. A rule on the server that the test
server mirrors changes in both, in the same commit, with the same case on each side (`CLAUDE.md`:
the test server mirrors `services/api/src/sync/**` by hand).

### The cards

(The coordinator's cards, grouped by review: the server's first, then the phone's and its test
server's.)

### What the reviews raised that stays

(Each finding or question the round does not change, one line each: what settles it, and where.)

### Rules for this round

- Each card's commit says which finding it closes. A card you find wrong, or one that can't be built
  as written, gets the nearest thing that keeps its intent, with your evidence in the report.
- Don't widen a card. A defect you find outside the cards goes in the report as a finding, with a
  probe.
- `pnpm contract:generate` after a change that reaches the contract; commit what it writes.
- A migration that is merged never changes: a fix to one is a new file. A migration of this unit's
  own that is not yet on the PR may change; say so in the commit and the report.

### Files

Yours: (the unit's files the round may change, by path, and the tests they hold).

Not yours: (every other unit's files, the shared test helpers, every screen a card does not name,
and every document; the design's stale lines go in your report, with their section and words, for
the coordinator).

### Report

Follow the standing report's shape. Add a table, one row per review finding and question, saying
what closed it (commit, test, bite) or why it stays. Add the lines the coordinator must put in later
units' briefs. If asked for a structured answer, add `findingsTable` (that table, one line per
finding and question) to the standing fields.
