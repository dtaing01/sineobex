#!/usr/bin/env python3
"""I0-words' documents, at its landing with its fix round. Runs on the landing worktree after
I0-words' and its fix round's commits are on it, before I2's documents when the two land together;
every replacement must match exactly once.

  - the design: Status, the I0 row, 2.2's ground truth row, 2.3 row 14 and an As built paragraph,
    section 8's tables, wave 5's row, 13.3's rule row and 13.4's I0-words row: the rule as the fix
    round built it (`StackedTable.tsx`: columns only where every word fits whole, measured in the
    page; stacked everywhere else), checked by `expectTableWords` at 640, 800, 960, 1024 and
    1280 px and `expectReflowWithSpacing` at 320 and 640 px, on each table's two data sets;
  - the plan's phase 6 row and risk 14; the accessibility page's table bullet;
  - two standing rules for the portal (a table; a line of typed text outside one);
  - the handoff's I0-words row (and its As of paragraph when I0-words lands alone) and the bites
    index's row for `i0-words-fix.json`, run by the round's own script.

  DATE="Dec 11" PUSHED=<sha> HEAD=<sha> WITH_I2=<1 or empty> BITES=<n> \
    python3 -I docs-i0words.py <landing worktree>

PUSHED: the PR head the landing starts from; HEAD: the landing's code head (the fix round's last
commit, or the last code commit of a combined landing); WITH_I2: 1 when I2 lands in the same push
(docs-i2.py then writes the handoff's As of paragraph); BITES: how many of `i0-words-fix.json`'s
bites ran and bit at HEAD through `reports/i0-words-fix-bites.mjs`."""
import os, sys, textwrap

root = sys.argv[1]
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')

E = {k: os.environ[k] for k in ('DATE', 'PUSHED', 'HEAD', 'BITES')}
for k in ('PUSHED', 'HEAD'):
    E[k] = E[k][:7]
DATE = E['DATE']
WITH_I2 = os.environ.get('WITH_I2', '') == '1'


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


def whole_row(path, row, new):
    """Replaces the table row whose first cell is `row` by `new`, whatever it holds now."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(f'| {row} |')]
    if len(hits) != 1:
        sys.exit(f'{path}: {len(hits)} rows named {row!r}')
    lines[hits[0]] = new
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


def paragraph_of(path, prefix, new):
    """Replaces the paragraph (up to its blank line) whose first line starts with `prefix`."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    if len(hits) != 1:
        sys.exit(f'{path}: {len(hits)} lines start {prefix!r}')
    i = hits[0]
    j = next(k for k in range(i, len(lines)) if lines[k] == '')
    lines[i:j] = new.rstrip('\n').split('\n')
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


def after_last_row(path, first_cell_prefix, rows):
    """Puts `rows` after the last line of the file that starts with `first_cell_prefix`."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(first_cell_prefix)]
    if not hits:
        sys.exit(f'{path}: no line starts {first_cell_prefix!r}')
    lines[hits[-1] + 1:hits[-1] + 1] = rows.rstrip('\n').split('\n')
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


def came_that_way(path, names):
    """Adds `names` to the bites index's list of files that came with their unit's own commits,
    whichever names it holds already, and wraps that paragraph again at 100 columns."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith("From I1b's second fix round on,")]
    if len(hits) != 1:
        sys.exit(f'{path}: {len(hits)} paragraphs on the files that came with their unit')
    i = hits[0]
    j = next(k for k in range(i, len(lines)) if lines[k] == '')
    text = ' '.join(lines[i:j])
    start, end = 'stop never loses it. ', ' came that way;'
    a, b = text.index(start) + len(start), text.index(end)
    have = [w.strip('`,') for w in text[a:b].replace(' and ', ' ').split()]
    assert all(w.endswith('.json') for w in have), have
    named = have + [n for n in names if n not in have]
    listed = ', '.join(f'`{n}`' for n in named[:-1]) + f' and `{named[-1]}`'
    text = text[:a] + listed + text[b:]
    lines[i:j] = textwrap.wrap(text, width=100, break_long_words=False, break_on_hyphens=False)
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
CHECKS = (f"`expectTableWords` (`tableWordsSplit` and reflow at {WIDTHS}) and "
          "`expectReflowWithSpacing` (320 and 640 px), plain and with text spacing, on each table's two "
          "data sets")

i0words_built = (
    f"**As built (I0-words, {DATE}).** One component draws every portal table but the presets' review "
    "and history: `<StackedTable>` (`apps/portal/src/components/StackedTable.tsx`, its rules in "
    "`SideBySide.module.css`; its doc comment says how a page uses it), on eleven tables on nine pages "
    "and the audit log. The page decides each table before it paints, and again whenever the window's "
    "width, the table's room or its words change (zoom, text spacing, fonts loading, rows coming and "
    "going): from 640 px it lays the table out unpainted at its narrowest in columns, every word of "
    "every cell whole, and draws columns where that width fits the room main gives the table; "
    "otherwise, and always below 640 px, it stacks the table, the row header first and each cell a "
    "labelled line that breaks only a word longer than the line. In columns no word breaks, and a "
    "table is never wider than its room, so the page never scrolls sideways whatever its words. No "
    "width is chosen by hand but a first guess, how the server's HTML draws a table until the page has "
    "measured, and with scripts off: 1280 px for the Flags history, none for the search results and "
    "the audit log (only the page's script draws them), 640 px for the rest, each page's comment saying "
    "what was measured. `FREE_TEXT`, `STACKED_TABLE` and `stackedTable()` are gone; `WHOLE_VALUE` keeps "
    "a short value on one line in columns, and raises the width from which its table draws them. A "
    "line of typed text outside a table breaks only a word longer than the line: the top bar's name, an "
    "alert's line and the allergies line (`globals.css`), and the pair page's lines "
    "(`BREAKS_ANYWHERE`). `expectTableWords(page, label)` (`apps/portal/e2e/helpers.ts`) checks "
    "`tableWordsSplit`, which measures a stacked cell against its own line, and reflow at "
    f"{WIDTHS}, plain and with text spacing; each table's two cases run it with `LONG`'s two data sets "
    "(what a team ordinarily writes at its longest, and one long word wherever a person can type one), "
    "with `expectReflowWithSpacing` and axe at 320 and 640 px. The unit's first build stacked each "
    "table below a fixed width chosen for demo data; its two reviews found that real values broke it "
    "(Team members scrolled 285 px sideways at 320 px under a long email address, and short words "
    "still split at wider widths), and its fix round built the rule above "
    "(`docs/plan/phase-6-orders-inventory-alerts/reports/i0-words-fix.md`). ⟦What its verification "
    "found.⟧ Left, as limits: ⟦the audit log's Person list, a `<select>` as wide as its longest "
    "option, widens the page at 320 px under a long display name (112 px, 194 px with text spacing), "
    "unless the landing fixes it⟧; ⟦the Details lists keep a one-word name or email whole, so a "
    "patient's page scrolls 67 px at 320 px under a name of 41 letters, and a member's page 2 to 6 px "
    "under a 25-character email with text spacing, unless the landing fixes it⟧; ⟦with scripts off, "
    "every form on a server action answers 500, since the browser sends `Origin: null` under the "
    "portal's `no-referrer` policy (its row, if one is opened)⟧; a stacked table's table, rows and "
    "cells are drawn as blocks with no explicit roles, which Chromium still reads as a table and "
    "Safari with VoiceOver has dropped in the past (untested here; I6's pages weigh explicit roles); "
    "and between its first paint and the page's decision a table may change once from stacked to "
    "columns, as the Flags history does from 1088 to 1279 px with usual words.\n\n")

apply(DESIGN, [
    ("I1 (I1a in wave 3, I1b in wave 4) and IF-keep (wave 3); I0-words in flight, the rest not "
     "started",
     "I1 (I1a in wave 3, I1b in wave 4), IF-keep (wave 3) and I0-words (wave 5); ⟦what is in flight: "
     "I2, IF-keep-fix⟧, the rest not started"),
    ("| I0 Phase 5's leftovers | In part. **I0-sweep**",
     f"| I0 Phase 5's leftovers | Done ({DATE}). **I0-sweep**"),
    ("(D166; 2.3, \"As built\"). Left: **I0-words** (wave 5) |",
     f"(D166; 2.3, \"As built\"). **I0-words** landed in wave 5 ({DATE}) after its two reviews and a "
     "fix round: one component draws every portal table, its columns only where every word fits "
     "whole, measured in the page, and stacked everywhere else; checked at five widths and at 320 px "
     "on each table's two data sets (2.3, \"As built (I0-words)\") |"),
    ("| The portal's stacked table (`STACKED_TABLE`); the Phones page's rule that wraps cells at "
     "spaces; `expectReflowWithSpacing`, `tableWordsSplit` and `expectNothingStored`;",
     "| The portal's tables (`<StackedTable>`, with `WHOLE_VALUE` and `BREAKS_ANYWHERE`: I0-words' "
     "one rule); `expectReflowWithSpacing`, `expectTableWords`, `tableWordsSplit`, `tablesDecided`, "
     "`LONG` and `expectNothingStored`;"),
    ("| `apps/portal/src/components/SideBySide.tsx` 11; "
     "`apps/portal/src/app/(app)/team/devices/devices.module.css`; `apps/portal/e2e/helpers.ts` "
     "184-283;",
     "| `apps/portal/src/components/StackedTable.tsx`, `SideBySide.tsx` and `SideBySide.module.css`; "
     f"`apps/portal/e2e/helpers.ts` {helpers_range()};"),
    ("| 14 | The Flags history's remedy (cells wrap at spaces, free text anywhere, the table stacked "
     "up to the width it needs) as one rule of the stacked table, on the eight pages the risk lists, "
     "held by `tableWordsSplit` at 640, 800 and 1024 px, plain and with text spacing. Every new table "
     "of this phase takes it | I0-words |",
     "| 14 | One rule for every portal table, built by I0-words and its fix round: `<StackedTable>` "
     "draws a table's columns only where every word fits whole, measured in the page, and stacks it "
     "everywhere else, each cell breaking only a word longer than its line; on the eight pages the "
     "risk lists and every other table but the presets' review and history. Held by "
     f"{CHECKS}. Every new table of this phase takes it. As built: \"As built (I0-words)\", below "
     "| I0-words |"),
    ("\n## 3. The design in one page\n", "\n" + i0words_built + "## 3. The design in one page\n"),
    ("is a `STACKED_TABLE` on I0-words' rule (plan risk 14): cells wrap at spaces, free text anywhere, "
     "the table stacked up to the width its columns need. Each page passes axe in the three themes, "
     "reflows at 320 px, and passes `expectReflowWithSpacing` and `tableWordsSplit` at 640, 800 and "
     "1024 px, plain and with text spacing, and `expectNothingStored`;",
     "is a `<StackedTable>` on I0-words' rule (plan risk 14; 2.3, \"As built (I0-words)\"): its row "
     "header first and every other cell labelled, no width but a first guess its page's comment "
     "explains, and `WHOLE_VALUE` only on a value short by nature. Each page passes axe in the three "
     "themes, reflows at 320 px, and passes `expectReflowWithSpacing` and `expectTableWords(page, "
     f"label)` (at {WIDTHS}, plain and with text spacing) on a case for each of `LONG`'s two data "
     "sets, and `expectNothingStored`;"),
    ("| A table's words split only when wider than the table: the stacked table's remedy, held at "
     "640, 800 and 1024 px, plain and with text spacing |",
     "| In columns no word of a table splits, since columns are drawn only where every word fits "
     "whole; stacked, a word splits only when wider than its cell's line. Held by "
     f"{CHECKS} |"),
    ("I0-words needs I0-split, and comes before any of I6's tables.",
     "I0-words needs I0-split, and comes before any of I6's tables; it landed "
     f"{'with I2' if WITH_I2 else 'first'} ({DATE})."),
])
in_row(DESIGN, "I0 Phase 5's leftovers",
       "the stacked table's remedy on eight pages (I0-words: risk 14) |",
       "one rule for every portal table, eleven tables on nine pages and the audit log (I0-words: "
       "risk 14) |")
in_row(DESIGN, 'I0-words',
       "`SideBySide.tsx`: cells wrap at spaces, free text anywhere, a table stacked up to the width it "
       "needs)",
       "`SideBySide.tsx`; as built, `StackedTable.tsx`, which draws a table's columns only where every "
       "word fits whole)")
in_row(DESIGN, 'I0-words',
       "`e2e/helpers.ts` (`expectTableWords`: `tableWordsSplit` at 640, 800 and 1024 px, plain and "
       "with text spacing)",
       f"`e2e/helpers.ts` (`expectTableWords`: `tableWordsSplit` and reflow at {WIDTHS}, plain and "
       "with text spacing)")
in_row(DESIGN, 'I0-words', "and `e2e/a11y.spec.ts`. Risk 14 |",
       "and `e2e/a11y.spec.ts`. Risk 14. As built: 2.3, \"As built (I0-words)\", on eleven tables on "
       "nine pages and the audit log |")

# --- The plan, the accessibility page and the standing rules -------------------------------------

LIMITS = ("⟦the audit log's Person list and the Details lists' one-word values at 320 px, unless the "
          "landing fixes them⟧, and stacked tables drawn as blocks with no explicit table roles, which "
          "Safari with VoiceOver has dropped in the past, untested here")
apply('IMPLEMENTATION_PLAN.md', [
    ("rather than holding it for a review whose reject told its sender it wasn't applied.",
     "rather than holding it for a review whose reject told its sender it wasn't applied. "
     f"I0-words (wave 5) landed on {DATE} with its fix round: one component draws every portal table, "
     "its columns only where every word fits whole, measured in the page, and stacked everywhere "
     "else, checked at five widths and at 320 px on two data sets (risk 14)⟦; its verification ...⟧."),
    ("is the remedy, and phase 6's first unit applies it on each (I0-words, in the phase's fifth "
     "wave, after I0-split and before any of the phase's portal pages, whose tables take the same "
     "rule), held by the `tableWordsSplit` check (`apps/portal/e2e/helpers.ts`) at 640, 800 and "
     "1024 px, plain and with text spacing.",
     f"was the remedy. Since phase 6's I0-words and its fix round ({DATE}), one component draws every "
     "portal table but the presets' review and history, which keep every word whole and scroll in "
     "their own group (VR5): `<StackedTable>` (`apps/portal/src/components/StackedTable.tsx`) draws a "
     "table's columns only where its narrowest width with every word whole fits main's room, from "
     "640 px, and stacks it everywhere else, each cell breaking only a word longer than its line, "
     "decided in the page before it paints and again whenever the window's width, the room or the "
     "words change. In columns no word breaks, and no table is wider than its room. Its first build "
     "stacked each table below a fixed width, and its reviews found that real values broke it: pages "
     "scrolled sideways at 320 px with text spacing (Team members by 285 px under a long email "
     "address), and short words still split at wider widths. `expectTableWords` "
     f"(`apps/portal/e2e/helpers.ts`) holds the rule at {WIDTHS} and `expectReflowWithSpacing` at "
     "320 and 640 px, plain and with text spacing, on each table's two data sets (long ordinary "
     "words; one long word wherever a person can type one), and every later table takes it "
     f"(`docs/plan/standing-rules.md`, \"The portal\"). Left: {LIMITS} (phase 6's design 2.3, "
     "\"As built (I0-words)\")."),
])
apply('docs/compliance/accessibility.md', [
    ("  scrolls sideways. The Flags history's fix (cells wrap at spaces, free text anywhere), which the\n"
     "  Phones page and a member's history took in phase 5, is the remedy, in phase 6's first unit\n"
     "  (`IMPLEMENTATION_PLAN.md`, risk 14).\n",
     "  scrolls sideways. The Flags history's fix (cells wrap at spaces, free text anywhere), which the\n"
     f"  Phones page and a member's history took in phase 5, was the remedy. Since phase 6's I0-words\n"
     f"  ({DATE}), one component draws every portal table: it draws a table's columns only where every\n"
     "  word fits whole, measured in the page whenever the window, the room or the words change, and\n"
     "  otherwise stacks it, each cell breaking only a word longer than its line, so no short word\n"
     "  splits and the page doesn't scroll sideways. Each table is checked at 640, 800, 960, 1024 and\n"
     "  1280 px and at 320 px, plain and with text spacing, with long ordinary words and with one long\n"
     f"  word. Left: {LIMITS}\n"
     "  (`IMPLEMENTATION_PLAN.md`, risk 14).\n"),
])
apply('docs/plan/standing-rules.md', [(
    "\n## The portal's tests\n",
    "\n## The portal\n\n"
    "- **A portal table is a `<StackedTable>`.** Draw it where `<table className=\"px-table\">` would\n"
    "  go, with its caption and head; each body row's first cell is a `<th scope=\"row\">` naming the\n"
    "  row, and every other cell has a `data-label` naming its column\n"
    "  (`apps/portal/src/components/StackedTable.tsx`, whose doc comment says how). The page draws its\n"
    "  columns only where every word fits whole and stacks it everywhere else, so choose no width but\n"
    "  its `firstGuess` (640, 800, 1024 or 1280 px: how the server's HTML draws it before the page has\n"
    "  measured), and say in a comment what you measured. Don't put it in a scroll box or give it a\n"
    "  width. `WHOLE_VALUE` goes only on a value short by nature, since it raises the width from which\n"
    "  the table draws columns. The page's test runs `expectTableWords(page, label)` and\n"
    "  `expectReflowWithSpacing` on a case for each of `LONG`'s two data sets\n"
    "  (`apps/portal/e2e/helpers.ts`), and waits with `tablesDecided` after any size it sets. A table\n"
    "  that must keep every word whole (the presets' review) scrolls in its own group instead (`.scroll`\n"
    "  in `apps/portal/src/components/presets/presets.module.css`). From plan risk 14 (phase 5's R3,\n"
    "  VR5 and VR6; phase 6's I0-words and its fix round). Held by `expectTableWords` and each table's\n"
    "  two cases.\n"
    "- **A line of typed text outside a table breaks a word only when it is longer than the line.** It\n"
    "  takes `BREAKS_ANYWHERE` (`apps/portal/src/components/SideBySide.tsx`), or a global rule beside\n"
    "  the one it changes, as the top bar's name and the alert lines have in\n"
    "  `apps/portal/src/app/globals.css`. From I0-words' fix round (its C3). Held by the top bar's, the\n"
    "  patient header's and the pair page's cases at 320 px with text spacing.\n"
    "\n## The portal's tests\n")])

# --- The handoff and the bites index ------------------------------------------------------------

HANDOFF = 'docs/plan/phase-6-orders-inventory-alerts/README.md'
if not WITH_I2:
    paragraph_of(HANDOFF, '**As of ', (
        f"**As of {DATE}.** The PR branch, `claude/modest-feynman-1bz6ws`, was at `{E['PUSHED']}` on "
        "the remote\n"
        "when I0-words' landing started: waves 1 to 4, IF-keep, the kit this folder relies on\n"
        "(`tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/` folder), each with its\n"
        "documents. The landing adds I0-words, its fix round and their documents on top, through the\n"
        "landing branch `p6/land-i0-words`, as the units before it landed through theirs.\n"))
# The row is replaced whole: the handoff's refresh of Dec 11 set it to built and fixed, not landed.
whole_row(HANDOFF, 'I0-words',
       "| I0-words | 5 | Built from `24ceb45`: a usage limit stopped it on Dec 9 after 152 steps with nothing "
       "committed, and a continuation on Dec 10 judged that work, measured each table and finished it "
       "at `3fe7949`, 11 commits (`reports/i0-words.md`). Two reviews, one on the rule and its reach, "
       "one on each page at every width, theme and zoom, found that real values broke its fixed "
       "widths; the fix round, on I0-words rebased onto `de23687`, built the measured rule in "
       "16 commits ending `75e67e0` (`reports/i0-words-fix.md`)⟦, verified ...⟧. Landed "
       f"{DATE} in the push after `{E['PUSHED']}`, ending `{E['HEAD']}` | `p6/i0-words` (`3fe7949`), "
       "`p6/i0-words-fix` (`75e67e0`); `claude/p6-wip-i0-words`, `claude/p6-wip-i0-words-fix` | "
       "`units/i0-words.md`; the fix round's brief on the work branch |")

BITES_INDEX = 'docs/plan/phase-6-orders-inventory-alerts/bites/README.md'
came_that_way(BITES_INDEX, ['i0-words-fix.json'])
after_last_row(BITES_INDEX, '| `', (
    "| `i0-words-fix.json` | I0-words' fix round: the measured rule (`StackedTable.tsx`), a stacked "
    "cell measured against its own line, long words outside the tables, and the audit log on the "
    "rule. Its entries are Playwright cases, which `tools/bites.mjs` can't run yet: "
    "`reports/i0-words-fix-bites.mjs` runs them. I0-words' own cases each failed with the old rule "
    "put back on every cell, by the unit's own script (`reports/i0-words.md`, \"Card 5\") | 19, 2 "
    f"retired | At `{E['HEAD']}` ({DATE}), the landing's code head, by that script: {E['BITES']} of "
    "the 17 that run bit⟦, and why any other didn't⟧ |"))

print('docs-i0words: every replacement matched once')
