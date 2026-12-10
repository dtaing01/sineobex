# I0-words' landing: notes for the coordinator

- Stacked tables draw table, rows and cells `display: block` with no explicit roles (phase 5's
  pattern, kept by I0-words). Chromium keeps the table's semantics under that; Safari with VoiceOver
  has dropped them in the past. Fit-or-stack can stack a table at any width when its data needs it,
  so the exposure grows from phones to desktops. Not testable here (Chromium only). At the landing:
  record it as a limit in the design's As built and plan risk 14, and weigh explicit roles
  (`role="table"`, `row`, `columnheader`, `rowheader`, `cell`) on the stacked rule as a follow-up
  for I6, whose pages add tables.
- The round's C6 bites run through its own script until `tools/bites.mjs` has a Playwright runner;
  that runner is needed before I6 builds (kit task).
- Revise `docs-i0words.py` for the fit-or-stack rule and the round's outcome: RA-10, RA-7, the bites'
  "Not here" or the Playwright bites, plan risk 14's limits, and the corrections to I0-words' report
  (its open question 2 and line 202).
- Read at ccdb7bd (C2's first commit), 07:58Z: `StackedTable.tsx` decides in a ResizeObserver
  callback (before paint) and a MutationObserver on the table; it measures by drawing the table at
  `width: min-content` in columns (`data-measure`), two forced layouts per decision, the room's
  height pinned meanwhile; after a change it disconnects and observes again from the next frame, so
  no loop error. Sound in outline. Two things the verifier's brief doesn't ask and the landing
  should check itself:
  - Playwright's headless Chromium hides scrollbars (`--hide-scrollbars`), so no case sees the
    room lose a classic scrollbar's 15 to 17 px when the page grows taller than the window, as on
    Windows and many Linux desktops. Run one sweep with `ignoreDefaultArgs: ['--hide-scrollbars']`
    on a page whose tables sit near their fit point: the decision may differ by history (stacked is
    taller, so it keeps the scrollbar that keeps it stacked), which is self-consistent, but check it
    never flips frame to frame and nothing scrolls sideways.
  - The cost of a decision on the largest table: every decision lays the table out twice, all rows,
    with no cache of the narrowest width between decisions. If the audit log goes on the rule (C4)
    and the verifier's timing shows a slow frame while the window is dragged, cache the narrowest
    width until the table's words or text metrics change.
