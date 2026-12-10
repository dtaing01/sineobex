#!/usr/bin/env python3
"""I0-words' documents, at its landing. Runs on the landing worktree after I0-words' commits are on
it; every replacement must match exactly once.

  - the design: Status, the I0 row, 2.2's ground truth row, 2.3 row 14 and an As built paragraph,
    section 8's tables, wave 5's row, the Done when row and 13.4's I0-words row: the widths are
    640, 800, 960, 1024 and 1280 px, one rule of the stacked table, the Flags history stacked below
    1280 px;
  - the plan's phase 6 row and risk 14; the accessibility page's table bullet;
  - a standing rule for every portal table;
  - the handoff's I0-words row and the bites index's "Not here".

  DATE="Dec 10" PUSHED=<sha> HEAD=<sha> python3 -I docs-i0words.py <landing worktree>

PUSHED: the PR head the landing starts from; HEAD: the landing's code head (I0-words' last commit,
or its fix round's)."""
import os, sys

root = sys.argv[1]
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')

E = {k: os.environ[k] for k in ('DATE', 'PUSHED', 'HEAD')}
for k in ('PUSHED', 'HEAD'):
    E[k] = E[k][:7]
DATE = E['DATE']


def apply(path, pairs):
    p = os.path.join(root, path)
    text = open(p, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:80]!r}')
        text = text.replace(old, new)
    open(p, 'w', encoding='utf-8').write(text)


def in_row(path, row, old, new):
    """Replaces `old` once inside the table row whose first cell is `row`."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(f'| {row} |')]
    if len(hits) != 1:
        sys.exit(f'{path}: {len(hits)} rows named {row!r}')
    i = hits[0]
    if lines[i].count(old) != 1:
        sys.exit(f'{path}: row {row!r} holds {lines[i].count(old)} of {old[:80]!r}')
    lines[i] = lines[i].replace(old, new)
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


def helpers_range():
    """The lines of `expectNothingStored` to the end of `expectReflowWithSpacing` in the helpers."""
    lines = open(os.path.join(root, 'apps/portal/e2e/helpers.ts'), encoding='utf-8').read().split('\n')
    start = [i for i, l in enumerate(lines) if l.startswith('export async function expectNothingStored(')]
    last = [i for i, l in enumerate(lines) if l.startswith('export async function expectReflowWithSpacing(')]
    if len(start) != 1 or len(last) != 1:
        sys.exit('apps/portal/e2e/helpers.ts: the helpers moved')
    end = next(i for i in range(last[0], len(lines)) if lines[i] == '}')
    return f'{start[0] + 1}-{end + 1}'


# --- The design ---------------------------------------------------------------------------------

DESIGN = 'docs/design/phase-6-orders-inventory-alerts.md'
WIDTHS = '640, 800, 960, 1024 and 1280 px'

i0words_built = (
    f"**As built (I0-words, {DATE}).** One rule holds the portal's tables "
    "(`apps/portal/src/components/SideBySide.module.css`, with `SideBySide.tsx`, whose doc comment says "
    "how a page uses it). In columns a cell's words wrap at spaces only, so a column is at least as "
    "wide as its longest word and no short word is split. A cell, or a part of one, of typed text that "
    "may be one long word (a reason, a note, a description, a pasted address) takes `FREE_TEXT`: it "
    "still breaks anywhere, and leaves that word out of its column's narrowest width, so it never "
    "widens the page. A short value read as one (a time, a button) may take `WHOLE_VALUE`, one line "
    "in columns, only where the table has room. Below 640 px every table is stacked, each row a block "
    "with its row header first and every cell labelled; a table whose columns need more room stays "
    "stacked up to 800, 1024 or 1280 px (`stackedTable(width)`). Each table's width is the narrowest "
    "from which its page's case passes with the table in columns, with text spacing, rounded up, and "
    "the page says why with what was measured: Patients' search results and a patient's allergies "
    "below 800 px, as the Phones already were; the Flags history and a chart's history below "
    "1280 px; the duplicates queue, a duplicate pair, the co-sign and attestation queues, Notes not "
    "complete, Members and a member's history below 640 px. The Flags history's own remedy, stacked "
    "below 1024 px since phase 5's review R3, still split its reason's words up to 1240 px and "
    "scrolled the page sideways up to 1176 px with text spacing. The Phones page's and a member's "
    "history's rules moved into the one rule, and the copies in four CSS modules went "
    "(`devices.module.css`, deleted, and the remedies in `patients.module.css`, "
    "`FlagsPanel.module.css` and `members.module.css`). `expectTableWords(page, label)` "
    "(`apps/portal/e2e/helpers.ts`) checks `tableWordsSplit` and reflow at "
    f"{WIDTHS}, plain and with text spacing: at 960 px the navigation takes a column, so main is "
    "narrower there than at 800 px. Each of the eight pages has a case with long values in every "
    "column, a pasted word wider than any line it is checked against among them, and each case "
    "failed with the old rule put back on every cell (the unit's report, "
    "`docs/plan/phase-6-orders-inventory-alerts/reports/i0-words.md`, \"Card 5\"). The presets' "
    "review and history tables keep their own rule, every word whole and the table scrolling in its "
    "own group (phase 5's VR5). ⟦What reviews A and B found and the fix round, if any.⟧ Left, as "
    "limits: a typed word in a cell that keeps its words whole (a name, which may be one word of 80 "
    "characters, an allergy's substance, a problem's title) still widens its table in columns, so "
    "such a name scrolls the page sideways from 640 px until main is wider than it; stacked, it "
    "breaks. ⟦The pair page's note for field staff (a paragraph outside the table), if the fix round "
    "doesn't take it; the audit search's results table, a plain `px-table`, if neither review "
    "settles it.⟧\n\n")

apply(DESIGN, [
    ("I1 (I1a in wave 3, I1b in wave 4) and IF-keep (wave 3); I0-words in flight, the rest not "
     "started",
     "I1 (I1a in wave 3, I1b in wave 4), IF-keep (wave 3) and I0-words (wave 5); ⟦I2 and IF-keep-fix in "
     "flight⟧, the rest not started"),
    ("| I0 Phase 5's leftovers | In part. **I0-sweep**",
     f"| I0 Phase 5's leftovers | Done ({DATE}). **I0-sweep**"),
    ("(D166; 2.3, \"As built\"). Left: **I0-words** (wave 5) |",
     f"(D166; 2.3, \"As built\"). **I0-words** landed in wave 5 ({DATE}) ⟦after its two reviews and a fix "
     "round⟧: one rule for the portal's tables, cells wrapping at spaces and typed text anywhere, each "
     "table stacked up to the width its columns need, checked at five widths on each page's case with "
     "long values (2.3, \"As built (I0-words)\") |"),
    ("| The portal's stacked table (`STACKED_TABLE`); the Phones page's rule that wraps cells at "
     "spaces; `expectReflowWithSpacing`, `tableWordsSplit` and `expectNothingStored`;",
     "| The portal's stacked table (`STACKED_TABLE`, `stackedTable(width)`, `FREE_TEXT`, "
     "`WHOLE_VALUE`: I0-words' one rule); `expectReflowWithSpacing`, `tableWordsSplit`, "
     "`expectTableWords` and `expectNothingStored`;"),
    ("| `apps/portal/src/components/SideBySide.tsx` 11; "
     "`apps/portal/src/app/(app)/team/devices/devices.module.css`; `apps/portal/e2e/helpers.ts` "
     "184-283;",
     "| `apps/portal/src/components/SideBySide.tsx` 10-41 and `SideBySide.module.css`; "
     f"`apps/portal/e2e/helpers.ts` {helpers_range()};"),
    ("held by `tableWordsSplit` at 640, 800 and 1024 px, plain and with text spacing. Every new table "
     "of this phase takes it | I0-words |",
     f"held by `expectTableWords` (`tableWordsSplit` and reflow at {WIDTHS}, plain and with text "
     "spacing), a table stacked up to 800, 1024 or 1280 px where its columns need it. Every new table "
     "of this phase takes it. As built: \"As built (I0-words)\", below | I0-words |"),
    ("\n## 3. The design in one page\n", "\n" + i0words_built + "## 3. The design in one page\n"),
    ("is a `STACKED_TABLE` on I0-words' rule (plan risk 14): cells wrap at spaces, free text anywhere, "
     "the table stacked up to the width its columns need. Each page passes axe in the three themes, "
     "reflows at 320 px, and passes `expectReflowWithSpacing` and `tableWordsSplit` at 640, 800 and "
     "1024 px, plain and with text spacing, and `expectNothingStored`;",
     "is a stacked table on I0-words' rule (plan risk 14; 2.3, \"As built (I0-words)\"): "
     "`STACKED_TABLE`, cells wrapping at spaces; `FREE_TEXT` on a cell of typed text that may be one "
     "long word; `WHOLE_VALUE` only where the table has room; and `stackedTable(800)`, `(1024)` or "
     "`(1280)` where its columns need more room than 640 px gives, the width found with "
     "`expectTableWords` on the page's case with long values in every column and said in the page "
     "with what was measured. Each page passes axe in the three themes, reflows at 320 px, and passes "
     f"`expectReflowWithSpacing`, `expectTableWords(page, label)` (at {WIDTHS}, plain and with text "
     "spacing) and `expectNothingStored`;"),
    ("| A table's words split only when wider than the table: the stacked table's remedy, held at "
     "640, 800 and 1024 px, plain and with text spacing |",
     "| A table's words split only when wider than the table: the stacked table's rule, held at "
     f"{WIDTHS}, plain and with text spacing |"),
    ("I0-words needs I0-split, and comes before any of I6's tables.",
     f"I0-words needs I0-split, and comes before any of I6's tables; it landed first ({DATE}), "
     "⟦alone⟧."),
])
in_row(DESIGN, 'I0-words',
       "`e2e/helpers.ts` (`expectTableWords`: `tableWordsSplit` at 640, 800 and 1024 px, plain and "
       "with text spacing)",
       f"`e2e/helpers.ts` (`expectTableWords`: `tableWordsSplit` and reflow at {WIDTHS}, plain and "
       "with text spacing)")
in_row(DESIGN, 'I0-words', "and `e2e/a11y.spec.ts`. Risk 14 |",
       "and `e2e/a11y.spec.ts`. Risk 14. As built: 2.3, \"As built (I0-words)\" |")

# --- The plan, the accessibility page and the standing rules -------------------------------------

apply('IMPLEMENTATION_PLAN.md', [
    ("rather than holding it for a review whose reject told its sender it wasn't applied.",
     "rather than holding it for a review whose reject told its sender it wasn't applied. "
     f"I0-words (wave 5) landed on {DATE}: one rule for the portal's tables, each stacked up to the "
     "width its columns need, checked at five widths (risk 14)⟦; its reviews found ...⟧."),
    ("is the remedy, and phase 6's first unit applies it on each (I0-words, in the phase's fifth "
     "wave, after I0-split and before any of the phase's portal pages, whose tables take the same "
     "rule), held by the `tableWordsSplit` check (`apps/portal/e2e/helpers.ts`) at 640, 800 and "
     "1024 px, plain and with text spacing.",
     f"was the remedy. Since phase 6's I0-words ({DATE}) it is one rule of the stacked table "
     "(`apps/portal/src/components/SideBySide.module.css`: `stackedTable`, `FREE_TEXT`, "
     "`WHOLE_VALUE`) on each of those pages and every portal table but the presets' review and "
     "history, which keep every word whole and scroll in their own group (VR5)⟦, and the audit "
     "search's⟧. Each table is stacked up to the width its columns need: the Flags history and a "
     "chart's history below 1280 px (the Flags history's own remedy, stacked below 1024 px, still "
     "split its reason up to 1240 px), Patients' search results, a patient's allergies and the "
     "Phones below 800 px, the rest below 640 px. `expectTableWords` "
     f"(`apps/portal/e2e/helpers.ts`) holds it at {WIDTHS}, plain and with text spacing, on each "
     "page's case with long values in every column, every phase 6 table takes it, and so does every "
     "later one (`docs/plan/standing-rules.md`). Left: a typed word in a cell that keeps its words "
     "whole (a name of one long word) widens its table in columns, until main is wider than it "
     "⟦; the pair page's note⟧ (phase 6's design 2.3, \"As built (I0-words)\")."),
])
apply('docs/compliance/accessibility.md', [
    ("  scrolls sideways. The Flags history's fix (cells wrap at spaces, free text anywhere), which the\n"
     "  Phones page and a member's history took in phase 5, is the remedy, in phase 6's first unit\n"
     "  (`IMPLEMENTATION_PLAN.md`, risk 14).\n",
     "  scrolls sideways. The Flags history's fix (cells wrap at spaces, free text anywhere), which the\n"
     f"  Phones page and a member's history took in phase 5, was the remedy. Since phase 6's I0-words\n"
     f"  ({DATE}) it is one rule of the portal's stacked table: a column's words wrap at spaces, typed\n"
     "  text that may be one long word breaks anywhere, and each table stays stacked up to the width its\n"
     "  columns need (up to 1280 px), checked at 640, 800, 960, 1024 and 1280 px, plain and with text\n"
     "  spacing, on each page's case with long values. Left: a name typed as one long word widens its\n"
     "  table in columns until the page is wider than it ⟦; the pair page's note⟧\n"
     "  (`IMPLEMENTATION_PLAN.md`, risk 14).\n"),
])
apply('docs/plan/standing-rules.md', [(
    "\n## The portal's tests\n",
    "\n## The portal\n\n"
    "- **A portal table is the stacked table, measured.** A table is `STACKED_TABLE`, or\n"
    "  `stackedTable(800 | 1024 | 1280)` where its columns need more room than 640 px gives\n"
    "  (`apps/portal/src/components/SideBySide.tsx`, whose doc comment says how): in columns its words\n"
    "  wrap at spaces, so no short word is split. A cell of typed text that may be one long word takes\n"
    "  `FREE_TEXT`, which breaks anywhere and never widens the page; a short value read as one (a time,\n"
    "  a button) takes `WHOLE_VALUE` only where the table has room. The page's test has a case with long\n"
    "  values in every column and calls `expectTableWords(page, label)`; the width is the narrowest\n"
    "  from which that case passes with the table in columns, with text spacing, rounded up, and the\n"
    "  page says why with what was measured. A table that must keep every word whole (the presets'\n"
    "  review) scrolls in its own group instead (`.scroll` in\n"
    "  `apps/portal/src/components/presets/presets.module.css`). From plan risk 14 (phase 5's R3, VR5\n"
    "  and VR6; phase 6's I0-words). Held by `apps/portal/src/components/SideBySide.module.css` and\n"
    "  `expectTableWords` in `apps/portal/e2e/helpers.ts`.\n"
    "\n## The portal's tests\n")])

# --- The handoff and the bites index ------------------------------------------------------------

HANDOFF = 'docs/plan/phase-6-orders-inventory-alerts/README.md'
in_row(HANDOFF, 'I0-words',
       "Building on `p6/i0-words` from `24ceb45`, with two reviews after it, one on the rule and its "
       "reach, one on each page at every width, theme and zoom | `p6/i0-words`; "
       "`claude/p6-wip-i0-words` |",
       "Built from `24ceb45`: a usage limit stopped it on Dec 9 after 152 steps with nothing "
       "committed, and a continuation on Dec 10 judged that work, measured each table and finished it "
       "at `3fe7949`, 11 commits (`reports/i0-words.md`). ⟦Reviews A and B, and the fix round.⟧ "
       f"Landed {DATE} in the push after `{E['PUSHED']}`, ending `{E['HEAD']}` | `p6/i0-words` "
       "(`3fe7949`); `claude/p6-wip-i0-words` |")

BITES_INDEX = 'docs/plan/phase-6-orders-inventory-alerts/bites/README.md'
apply(BITES_INDEX, [(
    "they covered are held by their tests, which CI runs; what is lost is only the check that each test\n"
    "still fails without its rule.\n",
    "they covered are held by their tests, which CI runs; what is lost is only the check that each test\n"
    "still fails without its rule. I0-words' rule is CSS, held by end-to-end cases, which\n"
    "`tools/bites.mjs` doesn't run: its report says how each new case failed with the old rule put back\n"
    "on every cell by the unit's own script (`reports/i0-words.md`, \"Card 5\").\n")])
