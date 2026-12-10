## Read this first: you continue a build that stopped

Another agent worked this before you and was stopped on Dec 9 at 23:31 UTC by a usage limit, after 152 steps. The rule and most of the moves were written, and the new end-to-end cases were half added. Nothing was committed, and no spec had run. Its work is kept. You continue
from it; you do not start over.

- The worktree is /home/user/sineobex/.claude/worktrees/p6-i0-words, branch p6/i0-words, at its base 24ceb45cbab21e0c798d23e22efd40b65ce74e16: no commit past it, and the backup branch claude/p6-wip-i0-words was never pushed. Uncommitted, file by file; none of it has run in a browser, and only prettier has run on the specs:
  - `apps/portal/src/components/SideBySide.module.css` (+104 lines) and `SideBySide.tsx` (+29): the one rule (card 1), with the classes it exports and its doc comment;
  - the moves (card 2): `apps/portal/src/app/(app)/patients/patients.module.css` (its `.stack` taken out), `apps/portal/src/app/(app)/patients/[patientId]/FlagsPanel.module.css` (its history remedy taken out) and `FlagsPanel.tsx`, `apps/portal/src/app/(app)/team/devices/devices.module.css` (deleted, the deletion staged) and `apps/portal/src/app/(app)/team/devices/page.tsx`, `apps/portal/src/app/(app)/team/members/members.module.css` (its `.history` taken out) and `apps/portal/src/app/(app)/team/members/[membershipId]/page.tsx`, `apps/portal/src/app/(app)/patients/SearchForm.tsx`, `apps/portal/src/app/(app)/patients/[patientId]/page.tsx`, `apps/portal/src/components/FieldHistory.tsx` and `apps/portal/src/app/(app)/team/duplicates/page.tsx`;
  - not yet touched, from the unit’s list: `SignatureQueue.tsx`, `team/incomplete-notes/page.tsx`, `team/members/page.tsx`, `team/duplicates/[pairId]/page.tsx`, `team/attestation/page.tsx`, `team/cosign/page.tsx`, `patients/[patientId]/history/page.tsx` and `patients/page.tsx`. Each may need nothing beyond what `STACKED_TABLE` now gives, or a free-text cell, a whole value or a stacking width that card 3 chooses by measuring;
  - `apps/portal/e2e/helpers.ts`: `expectTableWords`, at 640, 800, 960, 1024 and 1280 px. The 960 is not in the brief. The earlier agent added it because the navigation takes a column there and the main area is narrower than at 800 px. Keep it and name it in the report as a departure, or take it out;
  - new cases (card 5), written but never run: `duplicates.spec.ts` (the queue and a pair, with a `longPair()` helper), `attestation.spec.ts` (two queue cases), `patients.spec.ts`, `patient-flags.spec.ts`, `encounters.spec.ts` (Notes not complete) and `corrections.spec.ts` (a patient’s history). The last batch of edits (Patients, a patient’s page, the history, Notes) ended with a typecheck command that failed: it pointed `tsc` at `e2e`, which has no tsconfig. So the specs’ types have not been checked;
  - probes in <scratch>/p6/i0-words/probes/: three static Chromium layout checks of the wrapping rules (`css-static*.mjs`). <scratch>/p6/i0-words/run-spec.sh runs specs from a worktree under the lock; read it before you use it. The start-up check under "Where you work" (a clean tree at the base) does not apply to
  you where it says otherwise here. Never reset, stash, clean, check out over or otherwise discard
  anything in the worktree, and never rewrite the branch's commits.
- Done so far: nothing is committed. Cards 1 and 2 are written but have not run. Card 3’s widths have not been measured. Card 4 is written. Card 5 is partly written. No check has passed on this tree.
- The report so far is <scratch>/p6/reports/i0-words.md. It does not exist yet: write it from this preamble and your own work. Keep writing that file: keep what it says of the earlier work and
  add to it. The bites so far are in <scratch>/p6/i0-words/bites.json, which does not exist. Your tests are end-to-end, which `tools/bites.mjs` does not run (vitest and flutter only), so make no bites file: card 5’s runs with the old rule go in the report instead. The earlier agent’s probes and script are in <scratch>/p6/i0-words/: add yours to the same file.
- What is left: in this order:
  1. Read the whole diff and judge it against cards 1 to 5 and “What must keep working”. Then check the types the way the repository does: `pnpm -s typecheck` from the root, and the portal’s own script if that one leaves `e2e` out.
  2. Run `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck` and `pnpm -s --filter @sineobex/portal test`.
  3. Run the three moved tables’ specs, unchanged, under the lock: `patient-flags.spec.ts`, `phones.spec.ts` and `admin.spec.ts`. Once they pass, commit the rule and the moves (cards 1 and 2) with your report’s copy, run the secret scan, and push the backup.
  4. Card 3, page by page. Measure the narrowest width at which its case’s `expectTableWords` passes with text spacing. Choose its free-text cells, its whole values and its stacking width from that, and say why in its CSS or its page. Commit each page with its case (card 5) once the case passes. The untouched tables above are part of this.
  5. Show that each new case fails with the old rule: put `overflow-wrap: anywhere` back on the pattern’s cells and run it. Record each run in the report.
  6. At the end, once: the local CI under the lock, as the brief gives it. It must end with “All local CI checks passed”.
  7. The report, its last copy committed, and the backup pushed.

  What changed since the brief: nothing in this worktree, and its base is the same. Another unit (I1b-fix3, API and phone files only) runs beside you. It takes the lock for the API’s and the phone’s whole suites, so a `flock` may wait a while. Let it wait; never break the lock or run a spec outside it
- Uncommitted work is judged before it is kept: read the whole diff, keep what is right against the
  brief and the design, finish it, write its tests, see each fail without its rule, and commit it as
  its own commit before the next card.
- Your structured answer lists the standing fields under “Report”: the report’s path; `head`; every commit past 24ceb45cbab21e0c798d23e22efd40b65ce74e16 (`commits`); cards 1 to 5 in `cards`, each with its status, tests, its run with the old rule as its bite, and any departure; `checks`; `staleDesignLines`; `needsOtherUnit`; and `openQuestions`.
- A usage limit can stop you too. Commit each card once its tests pass, push the backup, and keep
  the report current as you go.

---
