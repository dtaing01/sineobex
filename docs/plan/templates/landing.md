# Template: landing a unit

The coordinator's checklist, from a unit's last report to the push. A person or any capable model
can follow it, or hand it to an agent with the placeholders filled. Nothing is pushed until every
step above the push is done, and a unit that others depend on (the schema and contract unit) lands
alone, in a push of its own, with CI green before they start.

| Placeholder | What it is |
|---|---|
| `{{CHECKOUT}}`, `{{LOCK}}`, `{{WORK}}` | As in `unit-brief.md` |
| `{{PR_BRANCH}}` | The PR branch (`CLAUDE.md`, "Git and the pull request") |
| `{{PUSHED}}` | The PR branch's head as last pushed, by its full SHA: `git -C {{CHECKOUT}} fetch origin {{PR_BRANCH}}`, then `git -C {{CHECKOUT}} rev-parse FETCH_HEAD`. The secret scan and the bites' `--changed-since` start there |
| `{{LAND}}` | The coordinator's landing worktree, outside the repository and never the PR checkout: `git -C {{CHECKOUT}} worktree add -b p<n>/land-<unit> <dir>/land-<unit> {{PUSHED}}` |
| `{{BITE_WT}}` | A worktree of its own for the bite runs, outside the repository: `git -C {{CHECKOUT}} worktree add --detach <dir>/bite-wt <merged head>`, then `pnpm install --frozen-lockfile` and `(cd apps/mobile && flutter pub get --enforce-lockfile)` in it |

## 1. Read

The unit's report, its two reviews and, after a fix round, the round's report and its verification.
List every finding, limit and question; every design line the unit or a review calls stale; every
line meant for a later unit's brief; and anything found outside the unit's files.

## 2. Triage

Each item goes one of four ways (`docs/plan/agent-units.md`, "Triage"):

- a **finding** a probe shows becomes a card of a fix round (`fix-brief.md`), then a verification
  (`verify.md`); another round only for a confirmed finding a person can reach;
- a **limit**, an edge no writer of the design will reach and that breaks no rule, goes in the
  design's As built, with its probe's evidence;
- a **question for a person** keeps the default built, with a `PLAN-OPEN (<row>):` marker and a row
  in `docs/decisions-for-review.md` under who decides;
- something an earlier review already judged safe is said so in the landing, with where it was
  judged.

## 3. Merge

In {{LAND}}: fast-forward when the unit was built on the landing head
(`git -C {{LAND}} merge --ff-only <unit branch>`), else cherry-pick its commits in order
(`git -C {{LAND}} cherry-pick <base>..<unit head>`). A document two units both edit (the decisions
document most often) may need a hand merge: keep both sides' rows.

## 4. Bites, by script, on the merged head

In {{BITE_WT}}, checked out at the merged head and clean, since the script runs only on a clean
worktree (run `pnpm install --frozen-lockfile` and
`(cd apps/mobile && flutter pub get --enforce-lockfile)` again if a lockfile moved):

```sh
node tools/bites.mjs <bites.json> {{BITE_WT}} [--changed-since {{PUSHED}}] [id...]
```

Run it for the unit's bites file and its fix round's, whole; then for each file in
`docs/plan/phase-<n>-<name>/bites/` with `--changed-since {{PUSHED}}`, which runs every earlier
bite whose rule's or tests' files the unit changed. Re-point an `old` that moved, and retire one
that no longer applies with a `retired` field saying why. Never run it beside a suite or local CI. Every bite must read as a bite; one that reads
FAIL is a finding. The count that bite goes in the documents.

## 5. The documents, in one commit

Where the code and a document disagree, find out which is right, fix the other, and say so in the
commit (`CLAUDE.md`).

- **The unit's bites files and reports.** A unit built from `unit-brief.md` carries them in its own
  commits, as `docs/plan/phase-<n>-<name>/bites/<unit>.json` and `reports/<unit>.md`, and its fix
  round's as `<unit>-fix`. Check each against its working copy in {{WORK}} (the last commit's copy
  is the one that lands), re-point what step 4 moved, and give each bites file its row in that
  folder's `README.md`: the unit, the count, and the head it ran on with what it read. A unit built
  before that rule: commit its bites file there yourself. Re-pointed and retired earlier bites go
  in their own files the same way.
- **The design**: the unit's Status row (the date it landed, what is on the branch, its reviews'
  count of findings and what closed them, what is left) and an As built paragraph (what was built,
  each departure and why, each limit); every stale line the unit and its reviews reported.
- **`IMPLEMENTATION_PLAN.md`**: the phase table's status and evidence; each risk the unit settled or
  changed; at the phase's close, the design's decisions copied into the D-table.
- **`docs/decisions-for-review.md`**: each row the build or the triage raised, under who decides,
  its Where naming every file that holds one of its markers (or "no marker"); the counts in its
  head; where the phase's rows came from, under "How this document is kept".
- **`docs/compliance/`**: the mapping of each rule the unit added (an audit event, an access rule,
  an accessibility check).
- **`docs/plan/standing-rules.md`**: the rules the unit's build, reviews and fix round taught, each
  with where it came from and the file that holds it; a correction to any rule the unit changed.
- **The phase's handoff folder** (`docs/plan/phase-<n>-<name>/README.md`): refresh it. Each unit's
  state, branch, backup branch and brief; a snapshot under `units/` updated when the base it was
  written against has moved, and removed once its unit has landed. Its "As of" line names
  {{PUSHED}}, the head this landing starts from, and says what this landing adds on top of it: the
  commit that carries the handoff cannot name itself.
- **`CLAUDE.md`**: only where a convention or a command changed.

## 6. Checks, each with its exit code

- `node tools/decisions-check.mjs`, `node tools/phi-guard.mjs`, `node tools/card-check.mjs`
- `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck`
- `(cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos)` when the phone changed
- after a route or schema change, `pnpm contract:generate` leaves nothing to commit
  (`git -C {{LAND}} status --short` prints nothing); after a change under
  `packages/forms/definitions/` or to the interpreter, `pnpm forms:export` leaves nothing either
- `pnpm -s --filter @sineobex/tools test` when `tools/` changed
- no model names in the diff (`CLAUDE.md`, "Conventions"): `card-check.mjs` reads every file in
  `docs/plan` for them; read the rest of the diff (`git -C {{LAND}} diff {{PUSHED}}`) yourself. No
  check reads commit messages: the attribution lines are the one place a model's name may stand
- every commit the handoff names resolves; this prints nothing when they all do, after a fetch of
  the backup branches (one on a branch since deleted is reworded or dropped):

  ```sh
  for s in $(grep -oE '`[0-9a-f]{7,40}`' {{LAND}}/docs/plan/phase-<n>-<name>/README.md | tr -d '`' | sort -u); do
    git -C {{LAND}} cat-file -e "$s^{commit}" 2>/dev/null || echo "not found: $s"
  done
  ```

## 7. Secret scan

From {{LAND}}: `gitleaks git --redact --exit-code 1 --log-opts="{{PUSHED}}..HEAD" .` must exit 0.

## 8. Local CI, on the exact commit to push

```sh
flock {{LOCK}} env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres PORTAL_ENV=test PW_CHROMIUM_PATH=/opt/pw-browsers/chromium tools/ci-local.sh
```

It must end with "All local CI checks passed" (about 50 minutes). Keep its log in {{WORK}}.

## 9. Push

`git -C {{LAND}} push origin HEAD:refs/heads/{{PR_BRANCH}}`, never forced. Then bring the PR
checkout to the pushed head; it holds no work of its own, so this only fast-forwards (if it
cannot, stop and look):

```sh
git -C {{CHECKOUT}} fetch origin {{PR_BRANCH}} && git -C {{CHECKOUT}} merge --ff-only FETCH_HEAD
```

Then watch the PR's checks: a red one is the next thing to fix, before new work goes on top.

## 10. The PR description

The phase's section gains what landed: the unit, its reviews and what they found, its bites, its
checks. Read the description back after the update.

## 11. After

- Tell the units that wait on this one to start from the pushed head, by its full SHA (a branch
  name in a checkout not yet fast-forwarded names an older head), and re-read each one's brief
  against what landed (signatures, constraint names, the design's rows) before it starts.
- Push the work branch (`agent-units.md`, "Surviving a stop").
- Remove the finished worktrees, once their agents have stopped.
- Keep the backup branches (`claude/p<n>-wip-<unit>`) until the phase lands; the project lead
  deletes them then.
