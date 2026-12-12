# Template: a unit's review

Every unit is read by two reviewers before it lands, one after the other, each through one lens,
each in a worktree of its own at the unit's head. The brief a reviewer gets is the common part below
the line `<!-- review -->`, with its lens where `{{LENS}}` stands. A reviewer is never the agent
that built the unit; where two models are at hand, the review goes to the one that did not build
(`docs/plan/agent-units.md`, "Roles").

The coordinator fills every placeholder but `{{HEAD}}` and `{{RANGE}}` when it writes the brief; the
script that chains the agents fills those two once the build returns its head, and refuses to start
a review while any other `{{…}}` is left.

| Placeholder | What it is |
|---|---|
| `{{PHASE}}`, `{{DESIGN}}`, `{{CHECKOUT}}`, `{{LOCK}}` | As in `unit-brief.md` |
| `{{UNIT_NAME}}` | The unit's ID as the design writes it (`I1b`) |
| `{{UNIT_DESC}}` | One sentence: what the unit built |
| `{{WHY}}` | One or two sentences: where a wrong line in this unit does harm, and what would hide it |
| `{{SECTIONS}}` | The design's sections the review reads, by number and name, the unit's rows among them |
| `{{BRIEF}}` | The unit's brief (and fix brief, for a review of a fix round), by path |
| `{{BUILD_REPORT}}` | The builder's report, by path |
| `{{BITES}}` | The builder's bites file, by path |
| `{{BASE}}`, `{{BASE_DESC}}` | The commit the unit started from, and a few words on it |
| `{{RANGE}}`, `{{HEAD}}` | The unit's commits (`<base>..<head>`) and its head, filled by the chaining script |
| `{{WTNAME}}` | The reviewer's worktree's name (`p<n>-<unit>-rev-a`) |
| `{{DB_PREFIX}}` | The prefix of the reviewer's scratch databases (`rev_<unit>_`) |
| `{{OUT}}` | The review's folder in the phase's records folder (`unit-brief.md`'s `{{WORK}}`): `<work>/review-<unit>` |
| `{{PROBES}}` | The lens's probe folder there (`probes-a`) |
| `{{REPORT}}` | The lens's report file there (`review-a.md`) |
| `{{LENS}}` | The lens, written for this unit (below) |

## How to write a lens

A lens is a numbered list of checks, each naming what to compare with what: the design's words,
never the code's own idea of itself. Split the unit along the line where one reader's attention runs
out. For a unit that touches sync, lens A reads the server and lens B the phone and the phone's test
server; for a unit of screens or pages, lens A reads behaviour, permissions and audit, and lens B
accessibility and words (each theme, 200% text, 320 px, text spacing, the keyboard, a double press,
a dropped connection). Ask for what tests the builder wrote can't show:

- **Each rule against the code.** A table of every rule in the unit's rows of the design: where the
  code holds it and the test that holds it. A rule with no test is a finding, and so is a test that
  passes for a reason other than its rule.
- **A model of the rules, written apart.** Where the unit computes something (a ledger, a read
  rule, a current state), a short program written from the design's words alone, fed the same many
  random sequences as the real route, and compared with it after every step.
- **By reader.** Where the unit decides who sees what: the presets and custom roles that split the
  keys, crossed with every mark and source, against each surface that shows the record.
- **Against the real API.** Where the phone's test server mirrors a rule: a world built through the
  real API, the same pushes replayed on the test server, every answer compared, each difference
  explained or called a finding.
- **What no bite looks at.** The coordinator re-runs the builder's bites by script; the lens takes
  out the rules none of them takes out, and runs their tests.

### A worked example: I1b's two lenses (phase 6)

I1b built two synced entities (an order and a patient alert), the one writer of stock movements,
their read rule, the phone's side and the test server's mirror. Lens A read the server:

1. **Each rule against the code.** A table with each row of 6.1's table, each rule of 6.2, and each
   line of 13.4's I1b rows (with what I1a left for them): where the code holds it and the test that
   holds it.
2. **The ledger by model.** A model of 5.2's words, not of the code: each order, void, held change,
   accept, reject and count gives which movements, at which place, time and outing, and which alerts
   open and close. Many random sequences through the real sync route (two phones and three people;
   voids by the author and by someone else; replays; a create refused and then fixed; a role lowered
   before a push; held changes accepted and rejected; counts written between them), with every
   balance, movement, alert row and receipt compared after each step. No valid write may meet a
   guard, and no replay may move stock twice. Then two pushes at once on two connections against the
   same bag and item: nothing lost, and never a second open alert.
3. **The read rule, by reader.** The presets and custom roles that split the keys, crossed with each
   item mark, at the order's version and raised since, each source and voided or not, against the
   sync read, the review queue (its items, count and people filter) and a value sent back. An order
   a reader may not see is absent, never blanked; a void reason is left out, key and all.
4. **Holds and notices.** A held order, void, alert and end moves nothing until accepted; the accept
   writes the movement dated by the change's own time; a reject leaves a notice naming the patient
   and no text; a change held behind a refused create goes once the fix lands.
5. **Audit and patient details.** Every event in its change's transaction (force the audit insert to
   fail and see no row written), and no event naming what 9 forbids.
6. **The team in the SQL.** On the connection that bypasses row-level security, with two teams'
   data, every new load, read and write by id names its team.
7. **What no bite looks at.**

Lens B read the phone and its test server:

1. **The test server against the real API, by differential.** One world built through the real API
   on a scratch database (two teams, the presets and custom roles, items with each mark, bags, notes
   with mappings and bundles, allergies); hundreds of generated changes pushed (each refusal and
   each fix, each flag, holds by a lowered role, voids by the author and by others, replays, alerts
   and their ends), with hostile values among them (astral characters, U+0085, IDs in capitals, an
   empty field, an ID twice). The same pushes replayed on the test server, and every answer, notice,
   record read by each reader and balance compared. Phase 5's mirror review built the method: a test
   that builds the world and traces the API, a phone test that replays the trace on the test server,
   and a script that compares the two.
2. **The phone's store.** Records made offline; a change held behind a held or refused one; a record
   filed under its parent; a freeze; a team switch on one phone; a sign-out that keeps work.
3. **The schema step.** A real file at the previous version, with work in it, opens with its work
   kept; nothing new goes where `CLAUDE.md` forbids it (D40).
4. **Against the real API.** One probe from a phone through `tools/live-sync.sh`'s set-up, under the
   lock.
5. **Names and bites.** Each case of the test server's parity test has an API case of the same name;
   each mirrored rule taken out of the test server fails its parity test on an assertion.

Lens A found nine: a blocker (the portal no longer typechecked once the contract named the two new
entities), two notices a sender never got, and six rules no test held, each shown by a probe or a
mutation; and seven questions, among them a void's movement on another outing than the dispense it
reversed. `fix-brief.md` shows what the fix round made of them.

<!-- review -->

You review one unit of phase {{PHASE}} of Sineobex before it lands: **{{UNIT_NAME}}**,
{{UNIT_DESC}}. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated,
and the preview holds made-up patients only. Read the repository's `CLAUDE.md` first: its rules that
never bend are what you hold the code to. {{WHY}} This review comes before the push.

## What you review

- The design, `{{DESIGN}}`: its top matter and Status, and {{SECTIONS}}.
- The unit's brief, {{BRIEF}}, with the rules every unit follows: `docs/plan/standing-rules.md` and
  the standing brief, `docs/plan/templates/unit-brief.md`.
- Its commits: `{{RANGE}}`, now at `{{HEAD}}`, on top of `{{BASE}}` ({{BASE_DESC}}).
- Its report, {{BUILD_REPORT}}, and its bites, {{BITES}}. Treat the report's claims as claims to
  check, not facts. The coordinator re-runs every bite it lists, by script, separately: spend your
  time where a bite can't look.

{{LENS}}

## Where you work

- Make a worktree of your own:
  `git -C {{CHECKOUT}} worktree add --detach {{CHECKOUT}}/.claude/worktrees/{{WTNAME}} {{HEAD}}`.
  Check it with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`.
  Never write in {{CHECKOUT}} or in any other worktree. Never `cd` outside a subshell.
- Every shell sets the environment `CLAUDE.md` gives. In your worktree run
  `pnpm install --frozen-lockfile` first, and
  `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases:
  `(cd db && npx vitest run test/<file>.test.ts)`,
  `(cd services/api && npx vitest run test/<file>.test.ts -t '<name>')`. A scratch database of your
  own for a probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `{{DB_PREFIX}}`,
  and drop it when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent may share the
  machine. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or
  `tools/ci-local.sh`, unless your lens names one, and then only under the lock: `flock {{LOCK}} …`.
- You may write probe tests and scripts in your worktree to show a finding. Never commit, never
  push. Copy each probe that shows a finding to `{{OUT}}/{{PROBES}}/` as you go, with its output.
- Remove your worktree when you are done (`git -C {{CHECKOUT}} worktree remove --force <path>`),
  after copying what you need, and drop every scratch database you made.

## What a finding is

A finding is a defect you can show: a rule of the design not held; a write lost, or applied twice; a
change refused that the design accepts or holds, or a refusal with no fix; a queue a fault stops;
another team's row reachable, writable or counted; a reader shown what the read rule hides, or a
held change shown or counted for a reviewer the rule hides it from; an audit event missing, outside
its change's transaction, or naming what the design says it may not; the phone's test server
answering otherwise than the real API; the phone's store losing or leaking work; a screen that fails
its checks in a theme, at 200% text or at 320 px; a test or a vector that passes without the rule it
claims to hold; a broken rule that never bends; words that mislead.

For each one, give:

- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe that fails on `{{HEAD}}` where you can write one, its file and its output;
- a severity: blocker (a rule that never bends, or a wrong answer a phone, the portal or a later
  unit would build on), major or minor;
- the fix you propose, and whether it belongs to this unit or to another unit's file (a shared
  helper, an earlier unit's function or table). A fix in a merged migration is a new migration.

An edge no writer of the design will reach, and that breaks no rule, is a **limit**, not a finding:
list limits apart, each with its probe. Something you suspect but could not show is a **question**,
with what you tried.

## Report

Write your report to `{{OUT}}/{{REPORT}}` as you go, so a stop leaves it. It holds your findings,
your limits, your questions, what you checked and found sound (one line each), and the probes'
paths. If whoever started you asks for a structured answer, give: the report's path; `findings`,
each with an ID, a title, its severity, its path, the failure, its probe and the fix; `questions`,
the limits among them, each starting "Limit:"; and `sound`, one line per check that held. A tool
rule can refuse a helper agent's write of a whole report file: if a write of yours is refused,
carry on, and let the structured answer hold all the report would.
