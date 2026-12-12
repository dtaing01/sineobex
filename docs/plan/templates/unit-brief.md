# Template: a unit's build brief

The brief a builder gets is two parts: the standing part, between the lines `<!-- brief -->` and
`<!-- unit -->` below and the same for every unit, then the unit's own part, which the coordinator
writes for each unit (its shape is at the end of this file). `docs/plan/agent-units.md` says how a
brief is made, sent and chained.

The coordinator fills these placeholders before the brief is sent, and a brief with one left
unfilled is never sent (a script that fills them refuses to run while any `{{…}}` is left):

| Placeholder | What it is |
|---|---|
| `{{PHASE}}` | The phase's number |
| `{{DESIGN}}` | The phase's design, from the repository root (`docs/design/phase-<n>-<name>.md`) |
| `{{UNIT}}` | The unit's ID in lower case, as its worktree and files name it (`i2`, `i0-words`) |
| `{{CHECKOUT}}` | The PR checkout, which no agent writes in |
| `{{WT}}` | The unit's worktree: `{{CHECKOUT}}/.claude/worktrees/p<n>-<unit>` |
| `{{BRANCH}}` | The unit's branch: `p<n>/<unit>` |
| `{{BASE}}` | The full SHA the worktree starts at: the PR branch's head as last pushed (`landing.md`'s `{{PUSHED}}`), or, for a fix round, the unit's head |
| `{{BASE_DESC}}` | A few words on what that commit is ("wave 2 landed, with its documents") |
| `{{BACKUP}}` | The backup branch: `claude/p<n>-wip-<unit>`, never merged |
| `{{LOCK}}` | The shared lock file (`CLAUDE.md`, "Environment"): one path that every session and agent on the machine uses. The coordinator makes it once (`touch`), in its own scratch folder, and gives every agent the same path |
| `{{WORK}}` | The phase's records folder, outside the repository: a worktree of the work branch, `claude/p<n>-wip-work`, which only the coordinator commits and pushes, or a folder it copies into one (`docs/plan/agent-units.md`, "Surviving a stop"). An agent's probes and logs go there, and the working copies of a builder's report and bites file |
| `{{PLAN_DIR}}` | The phase's plan folder, from the repository root (`docs/plan/phase-<n>-<name>`). A builder commits the copies of its report and bites file there, so they travel with its backup branch and land with the unit |
| `{{TRAILER}}` | The attribution lines the builder's session asks commits to end with (`CLAUDE.md`, "Git and the pull request"); `(none)` if it gives none |

<!-- brief -->

You build one unit of phase {{PHASE}} of Sineobex from its reviewed design, `{{DESIGN}}`. Sineobex
is offline-first charting for street medicine teams, HIPAA-regulated; the preview holds made-up
patients only. Read the repository's `CLAUDE.md` first and follow it: its rules that never bend are
what your work is held to. The phase is built in units from the design's card list
(`docs/plan/agent-units.md`). You write the code yourself from your unit's cards; no card is written
in full. Another agent may build another unit at the same time, in its own worktree, on files you
must not touch (your unit's part names them).

## Where you work

- Your worktree: {{WT}}, branch {{BRANCH}}, at {{BASE}} ({{BASE_DESC}}). Never write in {{CHECKOUT}}
  (the PR checkout) or in any other worktree.
- Start with `git -C {{WT}} status --short` and `git -C {{WT}} log --oneline -1`, and go by what
  they show:
  - at {{BASE}}, nothing changed: begin;
  - past {{BASE}} (`git -C {{WT}} merge-base --is-ancestor {{BASE}} HEAD` exits 0), or anything
    changed: an earlier agent's work is here. Stop and report it; the coordinator continues that
    work (`docs/plan/templates/continuation.md`);
  - elsewhere, nothing changed (a tool made the worktree from `main`):
    `git -C {{WT}} reset --hard {{BASE}}`, then begin.

  Never reset, stash or clean a worktree that holds work. Never `cd` outside a subshell: use
  `git -C`, `(cd {{WT}}/… && …)` or absolute paths.
- Every shell sets the environment `CLAUDE.md` gives (`PATH`, `TEST_ADMIN_DATABASE_URL`).
- If `node_modules` is missing in the worktree, run `pnpm install --frozen-lockfile` there. If
  `.dart_tool` is missing in `apps/mobile`, run `(cd apps/mobile && flutter pub get --enforce-lockfile)`.
- Check every exit code explicitly (append `; echo exit $?`): `pnpm -s` and pipes hide failures.
- The shared lock is `{{LOCK}}`. Run the portal's end-to-end tests, `tools/live-sync.sh` and
  `tools/ci-local.sh` only as `flock {{LOCK}} <command>`: they use fixed ports and databases.
- Another agent may share the machine. Run targeted tests while you work, under `nice -n 10`. Run
  each whole suite (the API's, the phone's) once, at the end, under the lock too
  (`flock {{LOCK}} …`), so two whole runs never share the processors.
- Probes, logs and the working copy of your bites file go in {{WORK}}/{{UNIT}}/, and your report's
  in {{WORK}}/reports/. None of them goes in the repository, except the copies of the report and
  bites file you commit (below) and the probes that become tests. Make both folders first:
  `mkdir -p {{WORK}}/{{UNIT}} {{WORK}}/reports`.

## What to read

- The design, `{{DESIGN}}`: its top matter and Status; its section on units (the order, the files
  more than one unit edits, who owns each rule); your unit's rows in its card list; and every
  section your cards cite. It is long: read the ranges you need.
- `docs/plan/standing-rules.md`, whole, before your first card. Every rule there holds for you.
- `IMPLEMENTATION_PLAN.md` section 8, the risks your unit settles, and the decisions they cite (grep
  the D-table; a phase not yet closed keeps its own decisions in its design).
- What your unit's part names. A report or a probe it names outside the repository is in {{WORK}};
  the design's Status and As built paragraphs hold what each says that later work needs.

## How

- Write each rule's test first, see it fail for the right reason, then build the rule. Every rule
  gets a regression test. For sync, audit and permission rules, check that the test bites: take the
  rule out, see the test fail on an assertion (not a load error), put it back, and check the file
  matches your commit (`git diff --quiet`). Record each bite in your bites file (below).
- Departing from the design needs evidence. If the code shows the design is wrong or can't be built
  as written, build the nearest thing that keeps its intent, say why in your report and in the
  commit, and name the design line it makes stale. Change nothing else.
- A question for a person becomes a default with a `PLAN-OPEN (<row>):` marker naming its row in
  `docs/decisions-for-review.md`. Name the row exactly; `node tools/decisions-check.mjs` must pass.
  Change a row's Where only to name the file that now holds its marker. A question the design did
  not list: build the nearest default that keeps the design's intent, say so in a plain comment, and
  put it in your report; the coordinator adds its row and its marker.
- Match the code around you: its comment density, naming and idiom. Comments say why. User-facing
  copy uses plain language and curly apostrophes and quotes, as the existing copy does. No model
  names anywhere. Demo data only: invented names; descriptors and reasons start "Demo:".
- Generated files only through their generators:
  - after a route or schema change, `pnpm contract:generate`, then commit
    `packages/contract/openapi.json`, `packages/contract/src/generated/**` and
    `apps/mobile/lib/api/generated/**` with the change;
  - never `dart format` `apps/mobile/lib/api/generated`;
  - phone formatting is `(cd apps/mobile && tool/format_check.sh)`.
- Any change under `services/api/src/sync/**` that a phone can see comes with the same change to
  `apps/mobile/test/sync/fake_server.dart`, in the same commit (plan risk 7). A change no phone can
  see (a second line of defence) needs none: say so in the report.
- A file your unit needs changed but does not own (a shared test helper such as
  `services/api/test/harness.ts`, or another unit's file): nobody answers a question mid-build, so
  don't stop to ask. Make the smallest change your cards need, in your worktree, in a commit of its
  own whose message names the file's owner and why; list it in your report. Its owner (the
  coordinator, for a shared helper) reviews it when the unit lands.
- Code on the level X paths (`docs/plan/README.md`, "Card levels") is yours to write only when
  your unit's part names its card on its line "Level X cards that are yours"; it always gets a
  second review by an agent that did not write it, after the unit's own reviews.

## Commits and backups

- Commit each card as soon as its own tests pass (the cases it adds and the test files it
  changes), with its test, in a focused commit. The bites, the whole suites and the other long
  checks come after it; what they find gets a commit of its own on top. A card kept back until
  everything has run is lost whole when a usage limit stops you: two of phase 6's builders were
  stopped after 152 and 233 steps with nothing committed. Use a plain message saying what changed
  and why, ending after a blank line with:

  {{TRAILER}}

- Usage limits stop agents mid-task, and a machine can be lost with them: what is committed and
  pushed survives, and nothing else does. So each commit carries copies of your report and your
  bites file, made just before it (your folders in {{WORK}} need not survive):

  ```sh
  mkdir -p {{WT}}/{{PLAN_DIR}}/reports {{WT}}/{{PLAN_DIR}}/bites
  sed -e 's#{{WORK}}#<work>#g' -e 's#{{LOCK}}#<lock>#g' {{WORK}}/reports/{{UNIT}}.md > {{WT}}/{{PLAN_DIR}}/reports/{{UNIT}}.md
  git -C {{WT}} add {{PLAN_DIR}}/reports/{{UNIT}}.md
  if [ -f {{WORK}}/{{UNIT}}/bites.json ]; then
    cp {{WORK}}/{{UNIT}}/bites.json {{WT}}/{{PLAN_DIR}}/bites/{{UNIT}}.json
    (cd {{WT}} && pnpm -s exec prettier --write {{PLAN_DIR}}/bites/{{UNIT}}.json) && git -C {{WT}} add {{PLAN_DIR}}/bites/{{UNIT}}.json
  fi
  ```

  After each commit:
  1. Run the secret scan, from {{WT}}:
     `gitleaks git --redact --exit-code 1 --log-opts="{{BASE}}..HEAD" .` It must exit 0. Reword a
     made-up value it flags (a low-entropy one, such as `t_000000000001`).
  2. Push a backup: `git -C {{WT}} push -q origin HEAD:refs/heads/{{BACKUP}}`, retrying a network
     error up to 4 times with backoff. Never push anywhere else. Never force-push.

## Checks before your final report, each with its exit code

- `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck`
- `node tools/phi-guard.mjs`
- `node tools/card-check.mjs`
- `node tools/decisions-check.mjs`
- `git diff --check {{BASE}}..HEAD`
- The suites your unit's part names, whole, under the lock.

## Bites file

The coordinator re-runs every bite by script on the merged head
(`node tools/bites.mjs <bites.json> <worktree> [id...]`). Keep {{WORK}}/{{UNIT}}/bites.json current
as you go: a JSON list, one item per bite:

```json
{
  "id": "s1-receipt-record",
  "file": "<path from the repository root>",
  "old": "<exact text, found once in the file at your last commit>",
  "new": "<what replaces it: the rule taken out>",
  "tests": [
    { "runner": "flutter", "file": "<path from apps/mobile>", "name": "<--plain-name, optional>" },
    {
      "runner": "vitest",
      "file": "<path from its package>",
      "name": "<-t pattern, optional>",
      "cwd": "<its package from the repository root, only when it isn't services/api>"
    }
  ]
}
```

A vitest test runs in `services/api` unless its `cwd` names another package (`db`,
`packages/presets`, `packages/contract`); a flutter test runs in `apps/mobile`. A bite that no
longer applies keeps its entry with a `retired` field saying why, and is listed, not run. Each bite
must fail its tests on an assertion, never a compile or load error: take a rule out by changing a
condition or a value, not by deleting a name something else uses. Run your own after the card's
commit, since the script runs only on a clean worktree, and from the working copy, outside it:
`node tools/bites.mjs {{WORK}}/{{UNIT}}/bites.json {{WT}} <id>`. Its copy on your branch,
`{{PLAN_DIR}}/bites/{{UNIT}}.json`, lands with the unit (the coordinator re-points a rule's text
that the landing moved), and later units' landings run it again.

## Report

Write {{WORK}}/reports/{{UNIT}}.md as you go, and let each commit carry its copy (above), so a stop
leaves it wherever it happens. Write it a section at a time: a tool rule can refuse a helper
agent's write of a whole report file. If a write of it is refused, carry on, and put each section
you couldn't write in your structured answer; the coordinator copies them into the report when the
unit lands, as it did for phase 6's IF-keep. Name a file in the repository by its path from the
repository's root. It holds:

- the commits (SHA, subject);
- for each card: what changed (files, functions), its tests (file and case name), its bites (what
  was taken out, the failure), and any departure from the design, with why;
- every signature or shared file another unit could meet;
- the checks with their exit codes, and the suites' counts (passed, skipped, failed);
- each design line your work makes stale, by section and the words (the coordinator updates the
  design's Status and those lines when the unit lands);
- what you could not do, and why;
- open questions for the coordinator.

If whoever started you asks for a structured answer, give: the report's path; `head`, the full SHA
of your last commit; `commits` (SHA and subject, every commit past {{BASE}}); `cards`, each with its
ID, its status (`done`, `partial` or `not_done`), a summary, its tests, its bite and any departure;
`checks`; `staleDesignLines`; `needsOtherUnit`; and `openQuestions`.

<!-- unit -->

## The unit's own part

The coordinator writes it for each unit, headed `## Your unit: <ID>, <what it builds>`, and sends it
after the standing part. `docs/plan/phase-6-orders-inventory-alerts/units/` holds three written this
way. Its sections, in order:

- **What you build, and on what.** A paragraph naming the design's rows (section and card IDs), what
  the base already holds that the unit calls and must not change, and who builds beside it, on which
  files.
- **Level X.** One line: `**Level X cards that are yours:**` and the cards' IDs, or `none`. The
  builder writes level X code only on the cards it names, and the coordinator gets that code its
  second review (`docs/plan/agent-units.md`, "Roles"), after the unit's own.
- **Read, in this order.** The design's sections by number; the recipes in `docs/plan/patterns/`;
  examples already on the branch (a route, a read, a test that shows the idiom); earlier units'
  reports and reviews by path, with which part of each matters ("Signatures others call", "Lines for
  later units' cards"), and which wins where they differ (the code at the base, then the reports).
- **The cards, in the order of their Needs.** Each with its ID, level, files, the routes or
  functions it adds, its `PLAN-OPEN` rows, and what its test must hold beyond the design's words.
  Cards that land together (a rule and its mirror in the test server) say so.
- **What earlier units left for your cards.** The signatures to call, as built, and the rules of the
  files the unit reads but does not own.
- **Rules for this unit.** Only what `docs/plan/standing-rules.md` and the design do not already
  say, each with its reason.
- **Files.** Yours, by path, each file the unit makes marked `(new)` after it (`tools/fill-brief.mjs
  --paths-at` checks every other path a brief names); not yours, by path, with who owns each; the
  shared test helpers and their owner (a change one needs follows "How", above).
- **Whole suites at the end, under the lock.** The exact commands.
- **Report.** What to add to the standing report for this unit.
