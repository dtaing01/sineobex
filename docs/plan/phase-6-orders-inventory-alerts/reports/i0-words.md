# I0-words: one rule for the portal's tables (plan risk 14)

Unit I0-words of phase 6 (`docs/design/phase-6-orders-inventory-alerts.md`, 13.4 "I0-words"; 2.3 row
14; section 8's paragraph on every list being a `STACKED_TABLE`). Branch `p6/i0-words`, worktree
`/home/user/sineobex/.claude/worktrees/p6-i0-words`, base `24ceb45cbab21e0c798d23e22efd40b65ce74e16`
(the PR branch's head as pushed, with I1b landed). Backup branch `claude/p6-wip-i0-words`.

## Where this stands

Being continued. A first agent wrote cards 1 and 2 (the rule and the moves), card 4
(`expectTableWords`) and most of card 5's cases, and was stopped on Dec 9 at 23:31 UTC by a usage
limit after 152 steps, with nothing committed and nothing run. A second agent (this report's writer
from here on) took the work over on Dec 10 at 01:50 UTC: it judged the uncommitted work, ran it, and
commits card by card.

- Cards 1 and 2 (the rule and the moves): committed once the three moved tables' specs passed
  unchanged (Checks so far). The new cases and `expectTableWords` stay out of that commit: they go
  in with each page's card 3 commit.
- Card 3: measured on Dec 10 (below, "Measuring card 3"); each page is committed with its case.
- Cards 4 and 5: `expectTableWords` is kept; the cases' data is being corrected where the first
  run showed it tested something else (below).

## Commits

Listed in each copy as of the commit before it; the last copy lists them all.

## The earlier agent's work, as found (Dec 10, 01:50 UTC)

Uncommitted, file by file; none of it had run in a browser, and only prettier had run on the specs:

- `apps/portal/src/components/SideBySide.module.css` (+104 lines) and `SideBySide.tsx` (+29): the
  rule (card 1), the classes it exports and its doc comment.
- The moves (card 2): `apps/portal/src/app/(app)/patients/patients.module.css` (its `.stack` taken
  out), `apps/portal/src/app/(app)/patients/[patientId]/FlagsPanel.module.css` (its history remedy
  taken out) and `FlagsPanel.tsx`, `apps/portal/src/app/(app)/team/devices/devices.module.css`
  (deleted, the deletion staged) and `team/devices/page.tsx`,
  `apps/portal/src/app/(app)/team/members/members.module.css` (its `.history` taken out) and
  `team/members/[membershipId]/page.tsx`, `patients/SearchForm.tsx`, `patients/[patientId]/page.tsx`,
  `apps/portal/src/components/FieldHistory.tsx` and `team/duplicates/page.tsx`.
- Not yet touched from the unit's list: `team/cosign/SignatureQueue.tsx`,
  `team/incomplete-notes/page.tsx`, `team/members/page.tsx`, `team/duplicates/[pairId]/page.tsx`,
  `team/attestation/page.tsx`, `team/cosign/page.tsx`, `patients/[patientId]/history/page.tsx` and
  `patients/page.tsx`.
- `apps/portal/e2e/helpers.ts`: `expectTableWords` at 640, 800, 960, 1024 and 1280 px (960 is not in
  the brief: see Departures).
- New cases (card 5), written but never run: `duplicates.spec.ts` (the queue and a pair, with a
  `longPair()` helper), `attestation.spec.ts` (two queue cases), `patients.spec.ts`,
  `patient-flags.spec.ts`, `encounters.spec.ts` (Notes not complete) and `corrections.spec.ts` (a
  patient's history). Its last typecheck pointed `tsc` at `e2e`, which has no tsconfig of its own, and
  failed; the specs' types had not been checked.
- Probes in `<work>/i0-words/probes/` (`css-static.mjs`, `css-static2.mjs`, `css-static3.mjs`):
  static Chromium layouts of the wrapping rules. `<work>/i0-words/run-spec.sh` runs specs from a
  worktree under the lock.

## Judging the uncommitted work (Dec 10)

Read whole against cards 1 to 5 and "What must keep working". Kept, with what follows from the runs
below. What the static probes show, re-run on Dec 10:

- A cell that wraps at spaces (`break-word`) keeps its longest word as its column's narrowest width,
  so in columns a short word is never split; a cell that wraps anywhere gives that width up, which
  is why one long value could squeeze every other column (`css-static.mjs`: anywhere everywhere
  gives the short columns 82 and 57 px, break-word 100 and 103 px).
- A word longer than its table in a `break-word` cell widens the table in columns (a 300-character
  word: 2410 px), but not when the table is stacked (600 px). So a cell of typed text that may be
  one long word must be `FREE_TEXT`; `max-width` on a cell does not cap it (`css-static3.mjs`: 658 px
  in a 400 px table).
- A table drawn as a block wraps its caption in an anonymous table box as narrow as its longest
  word (52 px); with the caption a block too it runs the table's width (600 px). Hence
  `.stacked > caption` in each stacked block.

The types: the portal's `tsconfig.json` includes `**/*.ts`, so `pnpm -s typecheck` from the root
checks `e2e` (16 files listed by `tsc --listFilesOnly`).

## Checks so far

| Check | When | Exit |
|---|---|---|
| `pnpm -s typecheck` (root; the portal's includes `e2e`) | Dec 10, on the earlier agent's tree | 0 |
| `pnpm -s lint` | same | 0 |
| `pnpm -s format:check` | same | 0 |
| `pnpm -s --filter @sineobex/portal test` | same: 56 files, 603 tests passed | 0 |
| The moved tables' specs, unchanged, under the lock: `patient-flags.spec.ts`, `phones.spec.ts`, `admin.spec.ts`, desktop and narrow projects, the new cases left out (`--grep-invert "short words whole"`, a phrase only they carry) | Dec 10, 01:55 to 01:59 UTC: 32 passed in 3.3 min, among them R3's "the Flags history splits no word with a reason of 500 characters, at 1280 and 640 px and on a phone" (`<work>/i0-words/logs/moved1.log`) | 0 |

## Departures

- `expectTableWords` also checks 960 px, which the brief does not name (640, 800, 1024, 1280). At
  960 px the navigation takes a 240 px column, so main's content is about 671 px, narrower than at
  800 px (about 752 px): a table stacked below 800 px has least room in columns there.

## Open questions

(none yet)
