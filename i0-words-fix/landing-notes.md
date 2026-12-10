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
