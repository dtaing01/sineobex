# Template: continuing a stopped agent

Usage limits and restarts stop agents mid-task. What a stopped agent committed, pushed to its backup
branch and wrote to its report survives; nothing else does, and the next agent knows nothing the
files don't say. A new agent continues the work with the same brief as before, filled the same way,
headed by the preamble below the line `<!-- continue -->`. It never starts over.

The coordinator fills these from the stopped agent's report, its branch and its worktree (read
`git -C <worktree> log --oneline <base>..HEAD`, `status --short` and `diff --stat` first):

| Placeholder | What it is |
|---|---|
| `{{ROLE}}` | What stopped: `a build`, `a fix round`, `a review` or `a verification` |
| `{{STOPPED}}` | When it stopped, and after how much of its work ("after four of its ten cards") |
| `{{STATE}}` | The worktree's state: its path, its head, whether its tree is clean, and what is uncommitted, file by file, with what it is (a card unfinished, a probe) and whether any test has run on it |
| `{{DONE}}` | Each commit past the base, with the card or finding it closes; for a review, each finding and check already written |
| `{{REPORT}}`, `{{BITES}}` | The report so far and the bites file so far, by path: the working copies in the records folder (`unit-brief.md`'s `{{WORK}}`) where this machine still holds them, else the copies the earlier agent's last commit carries (`docs/plan/phase-<n>-<name>/reports/` and `bites/`), copied back into the records folder first; and where the earlier agent's logs and probes are |
| `{{NEXT}}` | What is left, in the brief's order, and anything learned since the brief was written (a tool replaced, a rebase, a lock held until a given time) |
| `{{FIELDS}}` | What the structured answer must list, the earlier agent's part included ("every commit past the base, and every card's status") |

<!-- continue -->

## Read this first: you continue {{ROLE}} that stopped

Another agent worked this before you and was stopped {{STOPPED}}. Its work is kept. You continue
from it; you do not start over.

- {{STATE}} The start-up check under "Where you work" (a clean tree at the base) does not apply to
  you where it says otherwise here. Never reset, stash, clean, check out over or otherwise discard
  anything in the worktree, and never rewrite the branch's commits.
- Done so far: {{DONE}}
- The report so far is {{REPORT}}. Keep writing that file: keep what it says of the earlier work and
  add to it. The bites so far are in {{BITES}}: add yours to the same file.
- What is left: {{NEXT}}
- Uncommitted work is judged before it is kept: read the whole diff, keep what is right against the
  brief and the design, finish it, write its tests, see each fail without its rule, and commit it as
  its own commit before the next card.
- Your structured answer lists {{FIELDS}}.
- A usage limit can stop you too. Commit each card once its own tests pass, before the bites and
  the whole suites, push the backup, and keep the report current as you go.

---
