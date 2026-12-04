## Your lens: R, the focus ring fixes (w2fix-r)

Your worktree: {{WT}}.

Read w2fix-r's brief and report first, then review B in full, and IF-ring's report ({{S}}/p6/reports/if-ring.md) for what the ring was before. Review B's probes are in {{S}}/p6/review-w2/probes-b/: copy what you need into your worktree's `apps/mobile/test/design/` to run it. Check each card against its brief.

1. **R1: every Tab stop is revealed with room for its ring.**
   - Run review B's probes for SB-1 a, b and c and SB-3 against `{{HEAD}}`.
   - Say which Flutter mechanism the unit used and whether it does what the report claims.
   - **The root's traversal actions** (R1's departure). The unit bound the Next, Previous and Directional focus intents at the root to actions that run through its policy wherever the focus is. Check that no group's own behaviour changed:
     - a radio group (Tab skips the radios not chosen; the arrows move between them);
     - a dialog and a sheet (focus stays inside);
     - a dropdown menu and a date picker;
     - a text field (the arrows move the caret; Tab leaves the field);
     - any widget in `apps/mobile/lib` or Flutter's own controls the app uses that binds these intents itself (search for `NextFocusIntent`, `PreviousFocusIntent`, `DirectionalFocusIntent`, `FocusTraversalGroup` and `Shortcuts`).
   - **Tab order.** It must be reading order, as before, on the screens a person tabs through most:
     - New patient and its edit;
     - a note form (a long one, with a date field, a segmented button and a number field);
     - the encounter screen;
     - Patients and its search results;
     - Needs attention;
     - the sign-in and unlock screens;
     - a dialog and a sheet.
     Compare against `477e289` where you can (a second worktree of your own, detached there).
   - **When a reveal must not happen.** A pointer's focus, autofocus on a screen's first build, and focus moved by code (a field's next on Enter) must not jump the list in a way they didn't before. A screen that scrolls under the person's finger is a finding.
   - **Reveal in both directions**, inside nested scroll views (a horizontal list in a vertical one), in a dialog and in a sheet, and at 200% text and 320 px. Also review B's Question 4: rows partly under the pinned search box.
   - **`_ring`'s viewport branch.** A control at a list's end gets the inside ring. A control in the middle still gets the outside ring. A control half scrolled out is drawn as the brief says.
   - **Cost.** No new work every frame. Check that the ring still settles (no endless frames).
2. **R2: New patient.** No Tab stop is a bare wrapper. Check-on-blur and given-fills-preferred still work, with Tab and with a pointer.
3. **R3: the segmented buttons** (Date of birth / Age, a note's unit switch). Each segment is ringed inside, with the button's rounding at its outer corners, in on-accent on the chosen one, in all three themes, and at 200% text, where a segment's words may wrap.
4. **R4.**
   - The same-person sheet: focus starts on its heading with no ring, Tab reaches the first button, and Shift+Tab never lands on the heading.
   - Add another note type: the button is ringed after a note is removed from the keyboard, and Enter opens the note types. Every other use of `WideButton` is unchanged.
5. **R5 and R6.**
   - The four ring tests: each must fail on an assertion with its rule out. The coordinator re-runs the bites, so read the tests for a pass that doesn't hold the rule.
   - The contrast rows: every fill a ringed control can sit on, in the three themes, at 3:1. Look for a fill left out: a chip's, a selected row's, a dialog's, a sheet's, a banner's, a disabled control's.
6. **Tests outside w2fix-r's files that it changed.** The brief allowed a change only when the failure was the new reveal alone (a scroll position or a pixel). Read each such change in `git diff 477e289..{{HEAD}} -- apps/mobile/test`, outside `test/design/` and w2fix-r's screen tests. One that hides a behaviour change is a finding.
7. **Accessibility.** Every screen these commits touched still passes `expectScreenOk` (or its kit's guideline matchers) in Day, Night run and High contrast, at 200% text and at 320 px.

Not yours: the sync fixes and w2fix-s's files (the other verifier has them).
