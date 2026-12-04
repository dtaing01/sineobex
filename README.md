# Phase 6's coordinator records

This branch holds the working records of the session that coordinates phase 6: the briefs it sent,
the reports and reviews that came back, its triage notes, the probes the reviewers wrote, every bites
file, and the scripts it ran. It is an orphan branch and is never merged. Nothing here is the
product, and nothing here overrides the PR branch's documents. It exists so that another session,
on any model, can take the phase over if this one stops (`docs/plan/agent-units.md`, "Surviving a
stop").

## Start here

1. On the PR branch: the phase's handoff, `docs/plan/phase-6-orders-inventory-alerts/README.md`;
   then the Status section of `docs/design/phase-6-orders-inventory-alerts.md`; then the PR
   description.
2. Here: `coord-w2/landing-todo.md`, the coordinator's running notes, newest at the end. They say
   what is running, what has landed and what each next step needs.
3. Then the unit you take up: its brief (`unit-<unit>.md`), its report (`reports/<unit>.md`), its
   reviews (`review-<unit>/`) and the verification of its fix round (`verify-<unit>-fix/`).

## What is where

| Records | What they are |
|---|---|
| `unit-*.md`, `unit-common.md` | Each unit's brief as sent, or drafted and not yet sent (`unit-i2.md`, `unit-i0-words.md`). `unit-i1b-fix.md` is the next fix round's |
| `reports/` | Each unit's own report, written as it worked |
| `review-*/` | Each review: its lens briefs, its report, the probes it wrote and what they printed |
| `verify-*/` | Each verification of a fix round: its prompt and its report |
| `coord-w2/`, `coord-w3/` | The coordinator's notes and bite runs for waves 2 and 3 |
| `<unit>/bites*.json`, `w2-bites*/`, `land-bites/` | Bites files as written and as re-pointed since. The landed units' bites are kept on the PR branch, in `docs/plan/phase-6-orders-inventory-alerts/bites/`, from the kit's landing on |
| `kit/` | How the kit for other models was made: the reports on its documents and its bite tool, the cold read and its brief, the bites of the kit's own tools |
| `make-*.py`, `*/make-wf.py`, `*/wf.js` | The scripts that made each workflow from its brief |
| `docs-*.py`, `pr-body-*.py`, `prw*/` | The scripts that wrote each landing's documents and PR description |
| `counts-*.json`, `ci-counts.py` | The test counts read from each local CI run |
| `run-bites2.mjs`, `run-bites.py` | The scratch bite runners used before `tools/bites.mjs`. `run-bites.py` was retired early: it counted any failing exit as a bite |

## Paths in the records

- `<scratch>` is the coordinator's scratch folder on the machine that wrote the records, and
  `<scratch>/p6/` is this branch's root: `<scratch>/p6/reports/i1a.md` is `reports/i1a.md` here.
  The rest of `<scratch>` is not kept: the lock file `ci.lock`, phase 5's records in `p5/`, and the
  landing and bite worktrees.
- `/home/user/sineobex` is the PR checkout on that machine, and `.claude/worktrees/<unit>` is an
  agent's worktree there. An agent's work is on the PR branch or on its backup branch,
  `claude/p6-wip-<unit>`.
- A script that names either path needs it put back before it runs. Most were run once and are
  kept as the record of what was run.

## Keeping it current

The coordinator commits here after each step a successor would need to know of (a launch, a
triage, a landing), and pushes only after a secret scan of the branch:

```sh
gitleaks git --redact --exit-code 1 --log-opts=HEAD <this worktree> && git -C <this worktree> push origin HEAD
```

CI's scan reads every branch, this one included, so a value it flags here turns the PR red. The
records hold demo data only, like everything else in the project. Not kept: test logs and outputs a
later reader doesn't need, and copies of documents the PR branch's history already holds.
