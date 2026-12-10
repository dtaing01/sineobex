# Review B of I0-words (phase 6), at 3fe794909daf05bd5140e2d91fccf8fb59cb81c9

Base 24ceb45cbab21e0c798d23e22efd40b65ce74e16. Probes in
`<scratch>/p6/review-i0-words/probes-b/`
(`probes-b/` below). Status: done.

## How the pages were probed

- Review B's own stack: dev IdP, API and the head's portal on free ports, with its own database
  `rev_i0words_b_e2e`, so no lock was needed. The base's portal ran beside it on the same API and
  data, so each page was measured on the head and the base with the same rows (`probes-b/stack.sh`).
- `probes-b/revb/revb.spec.ts` makes the data through the API. It has two rounds:
  - "revb …" uses invented extremes: one-word names and aliases, an email address as a staff
    name, and pasted words of 170 characters.
  - "revb2 …" uses values a team could really type: a 19-letter medicine as an allergy, clinical
    words of 12 to 17 letters in reasons, reactions, descriptions and places, and an email address
    inside a reason or a place.
- `probes-b/revb/zz-revb-probe.ts` measures each page:
  - in Day, Night run and High contrast;
  - at 320, 640, 800, 960, 1024 and 1280 px, and at 200% zoom (160, 400, 480 and 512 CSS px);
  - plain and with WCAG 1.4.12 text spacing.

  At each of those it records the unit's own `tableWordsSplit`, a check of review B's own
  (`wider()`: captions, labels, words across two elements) and the sideways scroll, and runs axe.
  It also:
  - sweeps 320 to 1440 px in 8 px steps;
  - takes each table's accessibility tree at 320, 700, 900, 1100, 1270 and 1440 px;
  - walks Tab through the page at those widths.
- Results are in `probes-b/out/` (round 1) and `probes-b/out2/` (round 2), one file per page and
  build. They are summarised in `out-summary.txt`, `out2-summary.txt`, `out-axdiff.txt` and
  `out2-axdiff.txt` (made by `summarize.mjs` and `axdiff.mjs`).
- `probes-b/revb/zz-unitchecks.spec.ts` runs the unit's own `expectTableWords` and
  `expectReflowWithSpacing`, unchanged, on the round 2 pages, on both builds (`unitchecks.out`).
- Other scripts: `relax.mjs` changes one cell's `overflow-wrap` and measures again;
  `colwidths.mjs` measures column widths; `who-overflows.mjs` lists the elements past the
  viewport.
- `probes-b/static/` is an offline harness: the shell's markup with each build's compiled CSS, no
  server. It holds `onewords.mjs` and `fixcheck.mjs` (a check of the fix proposed for RB-1).
- Chromium only, as the project's tests use.
- To run the probes again:
  - Copy `probes-b/revb/` into a checkout's `apps/portal/` (the specs as `e2e-revb/`, beside
    `playwright.revb.config.ts`).
  - Run with `REVB_API`, `REVB_IDP`, `REVB_PORTAL` and `REVB_BASE_PORTAL` set to a stack's ports.
  - The `.mjs` scripts load Playwright from the removed worktree's `apps/portal/package.json`.
    Point their `createRequire` at any checkout.
- The review's processes are stopped, the database is dropped and both worktrees are removed.

## Findings

### RB-1 (blocker): a stacked table no longer breaks a kept-whole word wider than its line, so the page scrolls sideways at 320 px, where the base never did

- **Where.** `apps/portal/src/components/SideBySide.module.css:9-12`
  (`.stacked th, .stacked td { overflow-wrap: break-word }`). It holds inside the four stacked
  `@media` blocks too (from line 40), none of which sets `overflow-wrap`. `SideBySide.tsx:15-17`
  adds: "Names, dates and listed values don't [take FREE_TEXT]: their words stay whole".
- **Why it happens.**
  - `break-word` keeps the longest word in the cell's narrowest (min-content) width. A cell drawn
    as a block passes that width up through the table, `.px-panel` and `main.px-main` to the
    shell's grid track. The track is `1fr`, which is `minmax(auto, 1fr)`, so it cannot be
    narrower than that width, and the page scrolls sideways.
  - The base's `anywhere` left the word out. `globals.css` says this itself, in the comment above
    `.px-h1 … { overflow-wrap: anywhere }` (review finding X3) and in `.px-list`'s comment.
  - The Flags history's remedy, which this unit generalised, kept whole only values that are short
    by nature: preset flag names, times and a button. The unit extended it to typed values that can
    be one word wider than a line: names, aliases, staff names and allergy substances.
- **Inputs and outcome.** Same rows on the head and the base; the figure is how far the page
  scrolls sideways (`scrollWidth - clientWidth`) at 320 px:

  | Page and value | Base | Head |
  |---|---|---|
  | A patient's page, allergy "Demo: Medroxyprogesterone" (a real 19-letter medicine), text spacing | 0 | 16 px. Changing only that cell to `anywhere` gives 0 (`relax-medroxy.out`). Also 8 px at 960 px with spacing, in columns |
  | Members, a member whose name is an email address, `alexandra.<x>@example.org` (28 characters) | 0, plain and spaced | 38 px plain, 95 px spaced. Changing only the email-shaped names gives 0 (`relax-members-email.out`) |
  | Members, `demo.<x>rivera.montgomery@streetmedicine.example.org` (a display name may be 120 characters) | 0 at every width from 320 to 1440 px | 296 px (408 spaced). At 200% zoom: 216, 136 and 104 px at 400, 480 and 512 CSS px |
  | Patients search, a preferred name of one 44-character word (a name may be 80) and a one-word alias | 0 | 241 px |
  | Duplicates queue, the same kind of name | 0 | 204 px |
  | Duplicate pair | 151 px (a link outside the table: see Limits) | 177 px |
  | Co-sign queue, attestation queue | 0, 0 | 191 px, 192 px |
  | Notes not complete | 0 | 163 px |

  - The unit's own `expectReflowWithSpacing` fails on Members at 320 px, with 296 px received
    (`unitchecks.out`).
  - Tab still reaches the name, but its focus ring is drawn past the viewport (`"off": true` in
    the keys rows, `out2/r2-members-head.jsonl`).
  - Each page still passes axe.
- **Rules broken.**
  - WCAG 1.4.10 at 320 px, and under 1.4.12. CLAUDE.md: every screen "reflows at narrow width".
  - The brief's "What must keep working": "at 320 px nothing scrolls sideways, plain and with text
    spacing" and "A word wider than its table still breaks … so a long ID or a pasted reason never
    widens the page".
- **Why the unit's tests miss it.**
  - Every long word in its new cases is a pasted run of 150 to 170 x's in a FREE_TEXT cell.
  - Every kept-whole value is made of short words. The longest is "Marigoldthistlewood" (19
    letters, mostly narrow ones, in the queues' patient name), which fits a line at 320 px with
    spacing. "Medroxyprogesterone", also 19 letters, does not (the table's first row).
  - The allergy case uses "sulfamethoxazole" (16 letters): with spacing it is 173 px against a
    line of about 198 px.
- **Probe.**
  - `probes-b/revb/revb.spec.ts`, the cases "revb members", "revb2 members", "revb2 patient page",
    "revb search", "revb duplicates", "revb queues" and "revb incomplete". Output in
    `probes-b/out*/` and `out*-summary.txt`.
  - `probes-b/relax.mjs` with `relax-medroxy.out`, `relax-members-email.out` and
    `who-medroxy.out`.
  - `probes-b/revb/zz-unitchecks.spec.ts` with `unitchecks.out`.
  - Offline: `probes-b/static/onewords.mjs` with `onewords.out`.
- **Fix (this unit's file, `SideBySide.module.css`).**
  - In each of the four stacked `@media` blocks, set `overflow-wrap: anywhere` on the stacked
    cells: `.stacked th, .stacked td` below 640 px, and `.to800 …`, `.to1024 …`, `.to1280 …` below
    theirs. A stacked cell's line is the whole row, so `anywhere` breaks only a word wider than
    the line, as the base's stacked tables did.
  - Checked offline over the head's compiled CSS (`probes-b/static/fixcheck.mjs`, `fixcheck.out`):
    - Members with the email name stops scrolling from 320 to 639 px, plain and spaced. It was
      320 to 416 px spaced.
    - The allergies with Medroxyprogesterone stop scrolling at 320 px with spacing.
    - No word is split in the stacked range.
  - Add cases that call `expectReflowWithSpacing`, which covers 320 px plain and spaced: Members
    with an email-shaped name, a chart with a substance of 19 letters or more, and a queue with a
    one-word name.
  - The columns are RB-2.

### RB-2 (major): in columns, the same kept-whole word widens the page and squeezes the free-text column until it splits every word

- **Where.** The same rule (`SideBySide.module.css:9-12`) above each table's stacking width.
- **Inputs and outcome.**
  - **Duplicates queue at 800 px** (in columns from 640 px), with the one-word name:
    - the Records column is 474 px wide, against 216 px on the base;
    - Notes (FREE_TEXT) is squeezed to 60 px, against 205 px on the base;
    - the page scrolls 54 px sideways (`colwidths-duplicates.out`);
    - Notes splits "Possibly", "staff:", "check", "about", "anticonvulsant" and "prescription" from
      640 to 1280 px (`out-summary.txt`).

    This is VR6's failure again, on top of a page that scrolls.
  - **Members with the 28-character email name, with RB-1's fix in place:**
    - it still scrolls at 640 to 648 px plain, and at 640 to 744 and 960 to 984 px with spacing
      (112 px at 640) (`static/fixcheck.out`);
    - "Community" splits by a fraction, because Chromium rounds the column down to 85.000 px when
      the table is at its narrowest, and the word is 85.172 px (`static/community-head.out`). The
      unit's `expectTableWords` fails there at 640 px (`unitchecks.out`).
  - **A patient's page at 960 px with spacing**, with "Medroxyprogesterone": the page scrolls 8 px,
    and the Reaction column splits "itching" and "reaction" (`relax-medroxy.out`, `out2-summary.txt`).
  - **Patients search** with the one-word name: the page scrolls at 800 to 1432 px (480 px at
    960). Usually found splits "underneath", "transformer" and "substation".
- **Misleading premise.** The report's open question 2 asks whether to keep this. It says
  "Stacked (below each table's width) it breaks, as everything does" and "would scroll the page
  sideways from 640 px". Both statements are wrong (RB-1), so the question as asked hides a
  failure at 320 px.
- **Probe.** `probes-b/revb/revb.spec.ts` ("revb duplicates", "revb2 members", "revb2 patient page",
  "revb search"), `colwidths.mjs` with `colwidths-duplicates.out`, and `static/fixcheck.mjs`.
- **Fix (this unit's files, but the design must choose).** These are options, not yet checked:
  - Stack such tables wider: Members below 800 px, which holds an email-shaped name of up to
    about 35 characters.
  - Or cap what a kept-whole cell gives to its column's narrowest width. An inner inline-block
    with a fixed-length `max-inline-size` and `overflow-wrap: break-word` keeps words up to the cap
    whole and breaks a longer one inside the cap.
  - Or treat names, aliases, staff names and substances as typed text that may break.
  - Or accept a sideways scroll in columns for a one-word value longer than N characters, and say
    so in design 13.4, risk 14 and `accessibility.md`.

  Whichever is chosen, add the cases above with `expectTableWords`.

### RB-3 (major): at the chosen stacking widths, free-text columns split ordinary clinical words and email addresses, and the unit's own check fails on three pages

- **Where.** The stacking widths chosen in `patients/SearchForm.tsx` (800), the allergies in
  `patients/[patientId]/page.tsx` (800), `FlagsPanel.tsx` (1280) and `FieldHistory.tsx` (1280).
  The values in the new cases: `e2e/patients.spec.ts`, `e2e/patient-flags.spec.ts` and the
  history case.
- **Inputs and outcome.** Round 2's values: one patient with the Frost risk reason "Demo:
  methamphetamine intoxication; suspected rhabdomyolysis after a night outdoors" and the reaction
  "Demo: anaphylactoid reaction with angioedema and bronchospasm; epinephrine autoinjector given",
  a place "Demo: messages left at dropin.centre@example.org, …", and so on.
  - The unit's own `expectTableWords` fails (`unitchecks.out`):
    - a patient's page at 800 px with spacing (Reaction: "anaphylactoid", "bronchospasm;");
    - search results at 800 px plain (Usually found: "dropin.centre@example.org,");
    - a chart's history at 1280 px with spacing (New value: "outreach.coordinator@example.org").
  - The unit's own `expectReflowWithSpacing` fails on the patient's page at 1440 px plain (Flags
    history, Why: the email address).
  - The sweeps (`out2-summary.txt`) give the widths:
    - A patient's page:
      - the Reaction column splits "anaphylactoid", "angioedema", "bronchospasm;", "epinephrine",
        "autoinjector", "itching" and "reaction" at 800 to 816 and 960 to 1056 px with spacing;
      - the Flags history's Why column splits "methamphetamine", "rhabdomyolysis",
        "intoxication;", "misidentification", "encampment", "suspected", "outdoors" and
        "because:" at 1280 to 1440 px with spacing, and the email at 1280 to 1440 px plain.
    - Search results split "intermittently", "anticonvulsant", "laundromat", "underneath",
      "westbound", "transformer" and "substation" at 960 to 1352 px with spacing, and the email at
      800 to 1168 px plain.
    - The history splits the email at 1280 to 1424 px with spacing.
  - The base splits all of these and more (VR6), so the head is better. But 13.4's rule, held by
    `tableWordsSplit` at the checked widths, does not hold for ordinary chart text, at widths that
    `expectTableWords` itself checks.
- **Why.** The widths were measured with words of at most nine letters in the free-text columns
  ("slept outside again in the made-up park…", "a rash over both arms…", "under the made-up Fifth
  Street overpass…"), plus pasted words that the check skips because they are wider than the
  table. `SideBySide.tsx:20-25` says to measure "with long values in every column": the cases have
  long values, but not long words.
- **Probe.** `probes-b/revb/revb.spec.ts` (the "revb2 …" cases), `probes-b/out2/*.jsonl`,
  `out2-summary.txt`, and `probes-b/revb/zz-unitchecks.spec.ts` with `unitchecks.out`.
- **Fix (this unit's files).**
  - Measure each table's stacking width with realistic long words in each free-text column, with
    text spacing: words of 17 to 19 letters and an email address. Put those values in the cases so
    that `expectTableWords` holds them.
  - Where no width up to 1280 px holds them (the search results split up to 1352 px with spacing),
    there are two ways:
    - give the free-text column a minimum width. A first try, `width: 15ch` on the cell, was not
      enough with spacing (`static/fixcheck.out`, "Allergies, head + B");
    - or state in 13.4, risk 14 and `accessibility.md` the longest word the rule keeps whole.

### RB-4 (minor): the rule's comments and the report say the opposite of what the page does

- **Where.**
  - `SideBySide.module.css:1-3` and `SideBySide.tsx:11-13` both say "so nothing scrolls sideways
    at 320 px (WCAG 1.4.10)".
  - `SideBySide.tsx:15-17` says names "stay whole" but not what that costs.
  - The report's open question 2 says "Stacked (below each table's width) it breaks, as
    everything does" and "from 640 px".
  - The report's card table (line 202) says Members is "unchanged", although its cells went from
    `anywhere` to `break-word`. That is RB-1's largest case.
- **Failure.** A reader of the code or the report concludes that 320 px is safe and that Members
  did not change. The landing documents (design 13.4, risk 14, `accessibility.md`'s VR6 entry,
  which says of the base "The page never scrolls sideways") would carry that forward.
- **Probe.** As RB-1: `unitchecks.out` (Members at 320 px) and `relax-members-email.out`.
- **Fix (this unit).** Correct the comments with RB-1 and RB-2's fixes, and correct the report's
  open question 2 and line 202. The coordinator should not copy question 2's premise into the
  landing documents.

## Limits

These are edges outside the unit's change, or ones a design writer will not reach. Each has its
probe.

- **Phones' app version.** A 40-character app version
  (`0.3.0+demo.build.20261210.0123456789abcd`) scrolls the page 108 px at 320 to 424 px, and at
  800 and 960 to 1040 px (up to 1176 px with spacing). The base does exactly the same: the page
  kept its own `break-word` rule through phase 5. (`out/phones-{head,base}.jsonl`)
- **The severe-allergy line.** A patient header's "Severe allergy: <substance>" line
  (`PatientHeader.tsx:77`, `p.px-alert`, which wraps at spaces) widens the page at 320 px when the
  substance is one long word: 207 px on the base. It is outside the table rule and unchanged.
  (`out/patient-page-base.jsonl`)
- **The pair page's name link.** The pair page's link "Record A, <name>" and its note for field
  staff sit outside the table, so a one-word name scrolls the base 151 px at 320 px. This is the
  report's open question 1. (`out/duplicate-pair-base.jsonl`)
- **A false alarm in the unit's check.** `tableWordsSplit` takes a stacked cell's line to be the
  table's width less the cell's padding, which ignores the row's 1 px borders. A word within 2 px
  of that width is reported as split although it does not fit. Seen at 448 px with spacing: the
  email is 325 px, the line 326 px, and the cell holds 324 px. (`out2/r2-patient-page-head.jsonl`,
  sweep at 448 px spaced)
- **What the unit's check does not read.** `tableWordsSplit` skips a table's caption (now drawn as
  a block when stacked), the `::before` labels, and a word made of two elements with no space
  between them. Review B's `wider()` reads all three and found nothing the unit's check missed on
  the eleven pages at the head. (`zz-revb-probe.ts`, `out*/*-head.jsonl` "mine")
- **`expectReflowWithSpacing` does not restore after a failure.** It is unchanged by the unit. It
  leaves the viewport at the width where it failed (320 px in `zz-restore.spec.ts`), although its
  comment says the viewport is put back. A failure ends the test anyway. (`unitchecks.out`, first
  lines)
- **160 CSS px.** That is 320 px at 200% zoom, beyond WCAG's requirement. Both builds scroll there
  (Members on the base: 68 px). (`out*-summary.txt`)

## Questions

- Can a staff member's name be an email address? The invite form takes Name and Email separately,
  and nothing stops an admin from typing the address in both; RB-1's Members case assumes they
  might. RB-1 also fails without it, on the medicine name with text spacing.

## Checked and sound

- axe: 840 runs (15 page cases, head and base; three themes; 320 to 1280 px and zoomed; plain and
  spaced) found 0 violations.
- Accessibility tree: the same on the head and the base at 320 and 1440 px on every page. Where the
  head newly stacks (between 640 px and each table's stacking width), the row header comes first
  as a row header, and every cell is labelled ("Also known as: None", "Why: …", "Old value: …",
  "Entered in error: …" button). The visually hidden column headers stay.
- Keyboard: the Tab order through every table matches the DOM and reading order at 320, 700, 900,
  1100, 1270 and 1440 px, on the head and the base. Every in-table stop has a solid 2 px ring with
  no clipping ancestor. A ring is cut only where RB-1 or RB-2 make the page scroll.
- Free-text cells (FREE_TEXT): on a member's history and a chart's history, where no kept-whole
  value is long, a pasted 170-character word in a reason or a value breaks. It never widens the
  page, at any width from 320 to 1440 px, plain or spaced, stacked or in columns.
- Kept-whole cells (names, roles, credentials, kinds, severities, dates, flag names and column
  headings, not the free-text parts inside them): in round 2 the head splits none of their words
  at any width from 320 to 1440 px. The base split
  "Severity", "Recorded", "Medicine", "Moderate", "Healthcare", "credential", "Attending",
  "physician", "Registered", "Allergies", "Preferred", "language" and more (VR6). The one exception
  is RB-2's fractional "Community".
- `expectTableWords` puts the text spacing and the viewport back after a failure as well as a
  pass (`zz-restore.spec.ts`: viewport 1440, no element left spaced).
- The blind spots of `tableWordsSplit` (captions, `::before` labels, words across elements) hide no
  split on the eleven pages.
- Phones, now on the shared rule, behaves exactly as on the base.
- The member's history (now on the shared rule): no split and no sideways scroll at any width,
  plain or spaced, with a pasted reason and clinical words.
