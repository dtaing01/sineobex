# Template: a fix round's verification

After a fix round, one verifier checks that each finding it took is closed and that the new parts
brought no new defect, before the coordinator re-runs the bites and lands the unit. The verifier is
never the agent that built the unit or did the round. Its brief is the part below the line
`<!-- verify -->`.

The coordinator fills every placeholder but `{{HEAD}}` and `{{RANGE}}`, which the chaining script
fills once the fix round returns its head, and writes the round's own checks:

| Placeholder | What it is |
|---|---|
| `{{PHASE}}`, `{{CHECKOUT}}`, `{{LOCK}}` | As in `unit-brief.md` |
| `{{UNIT_NAME}}` | The unit's ID as the design writes it (`I1b`) |
| `{{BUILT}}` | What the unit built, one item a line |
| `{{REVIEWS}}` | The two reviews' reports, with their probes and any differential's files, by path, and the commit they read |
| `{{SINCE}}` | What happened to the branch between the reviews and the round (a rebase, and which files it touched), or nothing |
| `{{BASE}}` | The commit the round started from |
| `{{FIX_BRIEF}}`, `{{FIX_REPORT}}` | The round's brief and report, by path |
| `{{RANGE}}`, `{{HEAD}}` | The round's commits and its head, filled by the chaining script |
| `{{CHECKS}}` | The round's own checks, a numbered list (below) |
| `{{SUITES}}` | The test files to run one at a time at the end, by side (the API, the phone, the portal) |
| `{{WTNAME}}` | The verifier's worktree's name (`p<n>-<unit>-ver`); the second is that name with `-base` |
| `{{DB_PREFIX}}` | The prefix of the verifier's scratch databases (`ver_<unit>_`) |
| `{{OUT}}` | The verification's folder in the phase's records folder (`unit-brief.md`'s `{{WORK}}`): `<work>/verify-<unit>-fix` |

How to write the round's own checks: one per card that changed a rule, each saying how to show the
rule holds by other means than the round's own tests. Re-run a review's model of the rules
(`review.md`, "How to write a lens") with the card's rule written into it, and add the sequences the
finding was about; re-run a differential with its seeds, then with a seed of the verifier's own that
holds the new cases; check a notice or a word on every surface that shows it. The verification
written for I1b's fix round (phase 6) has five: the model of the ledger again, with a void on its
dispense's outing; the notices of an order, an alert and a flag change rejected while their
patient's create is held; the differential again, with its three seeds and one of the verifier's
own; the allergy check under the orders; and the portal's labels.

<!-- verify -->

You verify a fix round of Sineobex's phase {{PHASE}} before it lands: **{{UNIT_NAME}}-fix**.
Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview
holds made-up patients only. Read the repository's `CLAUDE.md` first: its rules that never bend are
what you hold the code to.

## What you verify

{{UNIT_NAME}} built:

{{BUILT}}

Two reviews read it: {{REVIEWS}}. {{SINCE}} Then one fix round ran, from {{BASE}}. Its brief,
{{FIX_BRIEF}}, is what you hold the code to. Its report is {{FIX_REPORT}}. Its commits are
`{{RANGE}}`, now at `{{HEAD}}`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the
round lists, by script, separately. Spend your time where a bite can't look:

- a finding the fix doesn't close;
- a new defect the new parts bring;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses its intent.

## What to check

**Each finding closes.** At `{{HEAD}}`, in your worktree, every probe the reviews cite for a finding
the round took now passes, and every mutation a review ran now fails a test on an assertion. Then
put the base's files under the head's new tests (your second worktree at `{{BASE}}`, or
`git checkout {{BASE}} -- <file>` in a scratch copy) and show that each new test fails without its
rule.

**The round's own checks.**

{{CHECKS}}

**Tests changed outside the round's files.** Run `git diff {{BASE}}..{{HEAD}} --stat` and read every
changed test the brief's file list does not name. A change that hides another change of behaviour is
a finding.

**Everything else holds.** Run each of these, one file at a time: {{SUITES}}.

## Where you work

- Make two worktrees of your own:
  - `git -C {{CHECKOUT}} worktree add --detach {{CHECKOUT}}/.claude/worktrees/{{WTNAME}} {{HEAD}}`;
  - the same at `{{BASE}}` as `{{WTNAME}}-base`.

  Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`.
  Never write in {{CHECKOUT}} or in any other worktree. Never `cd` outside a subshell.
- Every shell sets the environment `CLAUDE.md` gives. In each worktree run
  `pnpm install --frozen-lockfile` first, and
  `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases. A scratch database of your own for a
  probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `{{DB_PREFIX}}`, and drop it
  when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent may share the
  machine. Never run a whole suite, `tools/live-sync.sh` or `tools/ci-local.sh`. An end-to-end spec
  runs only under the lock: `flock {{LOCK}} …`.
- You may write probe tests and scripts in your worktrees to show a finding. Never commit, never
  push. Copy each probe that shows a finding to `{{OUT}}/probes/` as you go, with its output.
- Remove both worktrees when you are done (`git -C {{CHECKOUT}} worktree remove --force <path>`),
  after copying what you need, and drop every scratch database you made.

## What a finding is

A finding is a defect you can show:

- a review finding not closed;
- a rule of the design or the brief not held, in a case the round's tests leave out;
- the server and the test server answering one input differently;
- a test that passes without its rule;
- patient details where the rules forbid them;
- words that mislead.

For each, give:

- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe that fails on `{{HEAD}}`, its file and its output;
- a severity: blocker (a rule that never bends, or a wrong answer a later unit would build on),
  major or minor;
- the fix you propose, and whether it changes a migration.

An edge no writer of the design will reach, and that breaks no rule, is a **limit**, not a finding.
List limits apart, each with its probe. Something you suspect but could not show is a question, with
what you tried.

## Report

Write your report to `{{OUT}}/verify.md` as you go, so a stop leaves it. It holds:

- your findings;
- your limits;
- your questions;
- what you checked and found sound, one line each;
- the probes' paths.

If whoever started you asks for a structured answer, give: the report's path; `findings`, each with
an ID, a title, its severity, its path, the failure, its probe, the fix and whether it changes a
migration; `questions`, the limits among them, each starting "Limit:"; and `sound`. A tool rule
can refuse a helper agent's write of a whole report file: if a write of yours is refused, carry
on, and let the structured answer hold all the report would.
