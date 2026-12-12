# I0-words' brief, drafted ahead

The unit's own part of I0-words' brief (one rule for the portal's tables that keeps short words
whole), as the coordinator drafted it on Dec 3 for wave 5, against the PR branch at a32fb61. Only
its placeholders are changed, to the templates' (`{{WORK}}` where the coordinator's scratch
directory stood; `{{LOCK}}` as it was): the wording and the decisions are the coordinator's. Its
brief is the standing part of `docs/plan/templates/unit-brief.md`, filled, followed by everything
below the line `<!-- unit -->`, which `tools/fill-brief.mjs` sends. Before the unit starts, the
coordinator re-reads it against what has landed since (`git log --oneline a32fb61..<base> -- <the
design> <each file it names>`) and fills its placeholders (`docs/plan/agent-units.md`, "A brief";
`../README.md`).

**What it reads outside the repository.** Nothing: every file it names is in the repository, and
what phase 5's verification found (VR5, VR6) is in `docs/compliance/accessibility.md`. It writes its
report to `{{WORK}}/reports/i0-words.md`.

---

<!-- unit -->

## Your unit: I0-words, one rule for the portal's tables that keeps short words whole (card I0-words; plan risk 14)

**Level X cards that are yours:** none.

Read your card's row in the design's 13.4 ("I0-words"), its 2.3 (row 14), its section 8 (the paragraph on every list being a `STACKED_TABLE` on your rule), its 13.2 (the lines on `e2e/helpers.ts` and a patient's page), and the plan's risk 14. Read `docs/compliance/accessibility.md` on phase 5's VR6 and VR5. In short:

- **The problem.** The portal's tables let a cell's words break anywhere (`overflow-wrap: anywhere`), so that no value pushes the page sideways. In columns, that lets one long value take the width and split the short words of every other column mid-word ("Act|ive", the headings). Phase 5's second verification (VR6) measured it on seven pages, and its fix round's sweep found an eighth: the duplicates queue and a duplicate pair (640 to 1024 px), the attestation and co-sign queues (640 px with text spacing), Patients and a patient's page (up to 1280 px with text spacing), a patient's history, and Notes not complete (640 px with text spacing). The page never scrolls sideways. WCAG 1.4.10 and 1.4.12 are met in the letter; a word split in the middle is still hard to read, at 200% zoom most of all.
- **The remedy exists, three times over.** The Flags history (phase 5's review finding R3; `patients/[patientId]/FlagsPanel.module.css`, `table.history`), the Phones page (`team/devices/devices.module.css`, `.phones`) and a member's history (`team/members/members.module.css`, `table.history`) each took it in their own CSS:
  - cells wrap at spaces (`overflow-wrap: break-word`), so a column is at least as wide as its longest word;
  - a cell of free text that may be one long word (a reason) still wraps anywhere;
  - a short value kept on one line (a time, "Entered in error") stays whole in columns;
  - the table stacks, row by row, each cell labelled, up to the width its columns need (the Phones table to 800 px, the Flags history to 1024 px), as the pattern stacks every table below 640 px.
- **Two patterns hold the rest.** `STACKED_TABLE` (`apps/portal/src/components/SideBySide.tsx` and `.stacked` in `SideBySide.module.css`) and the patient screens' own `.stack` (`patients/patients.module.css`), alike but for small differences (`clip` against `clip-path`, a border against a card). Today's tables, by file:
  - `STACKED_TABLE`: `SideBySide.tsx` (a duplicate pair), `team/duplicates/page.tsx`, `team/cosign/SignatureQueue.tsx` (the attestation and co-sign queues), `team/incomplete-notes/page.tsx`, `team/members/page.tsx`, `team/members/[membershipId]/page.tsx` (with `.history`), `team/devices/page.tsx` (with `.phones`);
  - `.stack`: `patients/SearchForm.tsx` (Patients), `patients/[patientId]/page.tsx`, `patients/[patientId]/FlagsPanel.tsx` (with `.history`), `components/FieldHistory.tsx` (a patient's history);
  - neither, and not yours: `AuditSearch.tsx`, `presets/VersionHistory.tsx` and `presets/UpdateOffer.tsx` (the presets' review tables, which keep their words whole by their own rule: VR5).

  Re-run `grep -rn "<table" apps/portal/src` at your base: a table added since is yours too if it uses either pattern.

### What to build

1. **One rule, in the stacked table pattern.** `SideBySide.module.css` and `SideBySide.tsx` hold it, and every table above takes it from there:
   - cells wrap at spaces;
   - a free-text cell (a class the pattern exports) wraps anywhere;
   - a whole-value cell (another) stays on one line in columns and wraps at spaces when stacked;
   - each table says up to which width it stacks: below 640 px, as now, by default; 800 or 1024 px where its columns need it. CSS media queries take no variables, so a fixed set of widths, each a class, is enough. Export them so a page writes one constant or one call (I6's pages will: design section 8).
   - Write the pattern's doc comment for the next person who adds a table: which cell is free text, which value stays whole, and how to find the width a table needs (the narrowest width at which `expectTableWords` passes with text spacing, rounded up to one of the widths).
2. **Move every table onto it.** The patient screens' `.stack` goes, and so do the three tables' own remedies: the Flags history, the Phones page and a member's history keep exactly what they do now, through the one rule. Their tests (`patient-flags.spec.ts`, `phones.spec.ts`, `admin.spec.ts`) keep passing unchanged.
3. **Apply it on the eight pages.** For each, choose its free-text cells, its whole values and its stacking width by measuring, not guessing, and say in its CSS or its page why. A stacked row reads as it does today below 640 px: its row header first, every cell labelled.
4. **The check.** `expectTableWords(page, label)` in `apps/portal/e2e/helpers.ts`: at 640, 800, 1024 and 1280 px, plain and with text spacing, `tableWordsSplit` finds nothing and nothing scrolls sideways (`expectReflow`). The design names 640, 800 and 1024; VR6 measured splits on Patients and a patient's page up to 1280 px with text spacing, so 1280 is added. Put the viewport and the spacing back after, as `expectReflowWithSpacing` does.
5. **The tests.** For each of the eight pages, a case in its spec (or in `a11y.spec.ts` where the page has no spec of its own) that makes data with a long value where VR6 found the split (a long reason, a long name or descriptor), and calls `expectTableWords` and `expectReflowWithSpacing` with axe. Made-up data only: invented names, descriptors starting "Demo:", no realistic identifiers (`node tools/phi-guard.mjs`). Each spec file makes the data it reads (I0-split's rule: every spec passes alone on a fresh database). Each new case must fail with the old rule: show it by putting `overflow-wrap: anywhere` back on the pattern's cells and running the case.

### What must keep working

- Below 640 px every table stacks as today; at 320 px nothing scrolls sideways, plain and with text spacing; axe passes in the three themes. Every existing `expectReflow`, `expectReflowWithSpacing` and `expectAccessible` call passes unchanged.
- A word wider than its table still breaks (only a word that fits a line must stay whole), so a long ID or a pasted reason never widens the page.
- No visible text changes, and no data or route does. Nothing of a patient's goes into a title, an address or browser storage (`expectNothingStored` where the page's spec calls it).

### Files

Yours:
- `apps/portal/src/components/SideBySide.tsx`, `SideBySide.module.css`, `FieldHistory.tsx`;
- the eight pages and the components and CSS modules their tables live in: `(app)/team/duplicates/page.tsx`, `(app)/team/duplicates/[pairId]/page.tsx`, `(app)/team/attestation/page.tsx`, `(app)/team/cosign/page.tsx` and `SignatureQueue.tsx`, `(app)/patients/page.tsx` and `SearchForm.tsx`, `(app)/patients/[patientId]/page.tsx`, `FlagsPanel.tsx` and `FlagsPanel.module.css`, `(app)/patients/[patientId]/history/page.tsx`, `(app)/team/incomplete-notes/page.tsx`, `(app)/patients/patients.module.css`;
- the two tables that move: `(app)/team/devices/page.tsx` and `devices.module.css`, `(app)/team/members/[membershipId]/page.tsx`, `team/members/page.tsx` and `members.module.css`;
- `apps/portal/e2e/helpers.ts` (`expectTableWords` only), `a11y.spec.ts`, and the specs of those pages: `duplicates.spec.ts`, `attestation.spec.ts`, `patients.spec.ts`, `patient-flags.spec.ts`, `encounters.spec.ts` (Notes not complete), `corrections.spec.ts` (a patient's history, if it is there), `phones.spec.ts`, `admin.spec.ts`. New cases only in a spec you share with no one; a changed line of an existing case is a departure: name it in your report.

Not yours (the other unit of this wave, I2, owns them; never edit): `services/**`, `db/**`, `apps/mobile/**`, `packages/**`. Also not yours: the presets' pages and components (`presets/**`, `(app)/team/presets/**`), `AuditSearch.tsx`, `globals.css`, every other portal page, and every document. A rule that needs `globals.css` goes in your report as a question.

### Checks as you go, and whole suites at the end

- `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck`, and `pnpm -s --filter @sineobex/portal test`.
- One spec at a time, under the lock: `flock {{LOCK}} tools/e2e-db.sh`, then the one spec (as `tools/ci-local.sh` runs a shard), with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- At the end, once: `flock {{LOCK}} env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres PORTAL_ENV=test PW_CHROMIUM_PATH=/opt/pw-browsers/chromium tools/ci-local.sh`. It must end with "All local CI checks passed".

### Report

Write `{{WORK}}/reports/i0-words.md` as you go. It holds: your branch and commits; the rule's classes and how a page uses them (I6's pages will read this); for each table, its stacking width, its free-text and whole cells, and the measurement that chose them; each new case and the run that showed it fails with the old rule; the suites' results and timings; departures from this brief or the design; questions.
