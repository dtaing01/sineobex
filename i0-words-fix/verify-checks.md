Run the portal pages on a stack of your own, as review B did: dev IdP, API and portal on free ports
with a database of your own named `{{DB_PREFIX}}e2e` (`{{WORK}}/review-i0-words/probes-b/stack.sh`).
That needs no lock. Run the base's portal beside the head's, on the same API and data, as review A's
`zz-review.config.ts` and review B's `stack-base` did, so each page is measured with the same rows on
both builds. Only the repository's own stack, on its fixed ports, runs under the lock.

1. **Every page, every width, both reviews' data (C2, C3).** Make the data of both reviews on your
   stack: review A's long names (`{{WORK}}/review-i0-words/probes-a/e2e/zz-review-lib.ts`) and
   review B's two rounds (`{{WORK}}/review-i0-words/probes-b/revb/revb.spec.ts`, "revb" and "revb2").
   Then, on each page with a table on the rule (the co-sign and attestation queues share one, on
   two pages), on the audit log's search results, and on a patient's page with a one-word allergy
   and the pair's page with its note:
   - sweep 320 to 1440 px in 8 px steps, plain and with WCAG 1.4.12 text spacing, at
     deviceScaleFactor 1; and every 32 px at deviceScaleFactor 1.5 and 2, where columns round to
     other fractions of a pixel;
   - at 320, 640 and 1280 px, with the root font size doubled by an injected style, as a person's
     browser setting for text size does.

   At each, after the page has decided (every table on the rule measured, and two animation frames),
   record: the sideways scroll; each word that fits its line but is split, by the round's
   `tableWordsSplit` and by review B's `wider()` (`{{WORK}}/review-i0-words/probes-b/revb/zz-revb-probe.ts`);
   and which tables stack. A scroll, or a split word that fits, is a finding. A table that stacks at
   a width where its columns would have fit by 2 px or more is a finding too: the rule says columns
   wherever they fit.
2. **The decision is stable (C2, items 4 and 5).**
   - Drag the window 1 px at a time from 1440 to 320 px and back, on Members, Patients' results and
     the audit log with several hundred entries. Count each table's decisions and their changes. A
     table may change only where its fit point is crossed, once each way. Record the time each
     decision takes on the audit log.
   - At a fixed width where a table fits only without text spacing: add the spacing, take it off,
     and add it again. The table must stack and come back each time.
   - Change rows in place: a new search on Patients and on the audit log, from no results to many
     and back, and a longer name brought in by the search. The decision must follow each time.
   - Load each page cold with the CPU slowed six times (CDP `Emulation.setCPUThrottlingRate`) and
     the page's scripts held back by about 2 s (`page.route`), at 320, 800 and 1280 px. Record what
     the first paint draws, when the page decides, and the layout shift that follows
     (`PerformanceObserver`, `layout-shift`), beside the base's. A shift with the cases' ordinary
     data, where the base had none, is a finding.
   - Read every page's console in all of the above. Then run the portal under `next dev`, with its
     hydration checks, over those pages at 320 and 1280 px. A "ResizeObserver loop" message, a
     hydration warning or any error that the base doesn't log is a finding.
3. **With scripts off (C2, item 5).** In a context with `javaScriptEnabled: false` (signed in
   through another context, its storage state carried over), load every page whose table the server
   draws at 320 and 640 px, with both reviews' longest values. Nothing may scroll sideways. Say
   which words split for that moment.
4. **Nothing a person uses moved.** At 320, 1280 and one width where a table stacks above 640 px:
   - take each table's accessibility tree (review A's lens 3, review B's `axdiff.mjs`) on the head
     and on the base, with the same data, whether the table draws columns or stacks. It must be the
     base's, whitespace from the hidden header cells aside. The table's wrapper adds no role, no name
     and no Tab stop;
   - walk Tab through each page. The order must be the base's, and each stop's ring must be drawn
     inside the viewport;
   - run axe in Day, Night run and High contrast.
5. **The words outside tables (C3) and the audit log (C4).** Sign in as a member whose display name
   is review A's long name and as one whose name is an email address. Then check at 320 px, plain
   and with spacing:
   - the top bar on every page;
   - a patient header with a one-word substance of 40 characters as a severe allergy and as an
     allergy;
   - the pair's note with a pasted word of 150 characters;
   - the pair's "Full charts:" line with a one-word name.

   If the round left the audit log as it was, run its probe again at the five widths with a long
   display name and say whether its reason holds.
6. **What the comments say (C5).** Read `SideBySide.tsx`'s doc comment, `SideBySide.module.css`'s
   header, `FieldHistory.tsx` and each page's comment on its width, against what the code does at
   the head. A comment that says what the code doesn't do is a finding (minor).
7. **The cases don't pass by luck (C2, C6).** Run each case the round added or changed 10 times
   (`--repeat-each=10`), on your stack. Run `duplicates.spec.ts` in its own order, then with the
   queue's case after the pair's case (`--grep` for each, in that order, in one run). Then run the
   round's bite script once over every bite and check each bite failed on an assertion, not on a
   timeout or a missing element. Add bites of your own where the round has none:
   - the wait for the decision taken out of the helpers. A case that still passes is a finding: it
     doesn't wait for what it checks;
   - the 2 px margin set to 0;
   - stacked cells back to `break-word`.
8. **The reviews' probes at the head.** Run review A's probe specs (`{{WORK}}/review-i0-words/probes-a/e2e/`)
   and review B's (`{{WORK}}/review-i0-words/probes-b/revb/`, with `relax.mjs` and `colwidths.mjs`
   on the cells they name), against the head. Say, finding by finding, what each shows now. A probe
   the round's rule makes wrong (one that expects a table to stack at a fixed width) is not a
   finding: say what it expected, and what the head does.
