## Your unit: IF-ring, the phone's focus ring (card IF-ring, level R; plan risk 15; phase 5's VX4)

Read your card's row in the design's 13.4 ("IF-ring"), 2.3's row for risk 15, and the plan's risk 15.

### The problem

The phone's focus look is faint: 1.16:1 to 1.63:1 against the surface in the three themes (phase 5's verification, VX4), where WCAG 1.4.11 asks 3:1 of a focus indicator that is the only sign of focus. The colour isn't the cause. `focusRing` (`apps/mobile/lib/design/tokens.dart`) is the accent, which measures 5.1:1 to 9.3:1 against every surface token in Day, Night run and High contrast (surface, ground, surfaceSunken and the soft fills). The cause is how it is drawn: `buildFieldTheme` (`apps/mobile/lib/design/theme.dart`) sets `focusColor: c.focusRing.withValues(alpha: 0.24)`, a see-through fill Material lays over a focused control. A text field's `focusedBorder` (2 px, the ring's colour) is already a ring.

### What to build

- **A ring, as the design system draws it.** The website's field styles draw focus as `outline: 2px solid var(--focus-ring); outline-offset: 2px` (`apps/website/src/styles/sineobex-field.css`, `--focus-ring: var(--accent)` in `tokens.css`): a solid 2 px ring with a gap, so it sits against the surface, not the control. That matters for a filled control: a border in its own fill's colour would not show at all.
- **On every control the app focuses**: each kind of button (filled, outlined, text, icon), a text field, a chip (and a chip's clear button), a switch, a checkbox or radio if the app has one, a list row (`ListTile` and the app's own rows, such as Patients' `PatientRow`), and the bottom navigation. Find them with a search of `apps/mobile/lib`.
- **Choose how to draw it, with evidence.** Through each control's theme in `theme.dart` (`WidgetStateProperty` sides and overlays), or one widget at the app's root that rings the focused node (`FocusManager.instance.primaryFocus`), placed in `MaterialApp.router`'s `builder` in `apps/mobile/lib/app.dart`, which is yours for that line only. Whichever draws it, it must follow the control as it scrolls and resizes, sit above a dialog's or a sheet's controls when they hold focus, and never be clipped to nothing.
- **Shown when focus is shown**: when Flutter's highlight mode is traditional (a keyboard, switch access), as Material shows focus; never for a touch.
- **No new colour value.** `tokens.dart` says its values are copied from the design system, never tuned. `focusRing` stays a getter over a token. If a surface the ring can sit on fails 3:1, say which and choose another existing token for that theme, with why.
- The translucent `focusColor` fill may stay as a second sign beside the ring, or go; say which and why.

### Tests (write them first)

- `apps/mobile/test/design/contrast_test.dart`: the ring against every surface it can sit on, at 3:1 or more, in Day, Night run and High contrast.
- `apps/mobile/test/design/focus_ring_test.dart` (new): with the highlight mode traditional, each control above, focused by the keyboard, draws the ring in the theme's `focusRing`, at 2 px with its gap (a `paints` matcher on the ring's painter, or the ring widget's geometry against the control's); with a touch, none; the ring follows a focused field in a scrolled list; a dialog's focused button is ringed above the page; in the three themes, at 200% text and at 320 px.
- Every existing screen's accessibility checks keep passing (`flutter test`, whole, at the end).
- Bite each: take the ring out (its painter or its sides): the focus test fails on an assertion; give it the old alpha: the contrast test fails.

### Files

Yours:
- `apps/mobile/lib/design/**` (tokens.dart, theme.dart, and a ring widget under `lib/design/widgets/` if you draw it at the root);
- `apps/mobile/lib/app.dart`: the `builder` line, only if you draw the ring at the root;
- `apps/mobile/test/design/**`;
- a control's own file in `apps/mobile/lib/features/**` only where its focus look can't come from the theme or the root (for example a widget that paints its own focus), each named in the report with why. Never `apps/mobile/lib/features/sync/**`.

Not yours (the other unit, I0-held, owns them; never edit):
- `apps/mobile/lib/sync/**`, `apps/mobile/lib/features/sync/**`, `apps/mobile/test/sync/**`, `apps/mobile/test/features/sync_labels_test.dart`, `apps/mobile/test/features/encounters/needs_attention_test.dart`, `docs/decisions-for-review.md`.

Also not yours: `services/**`, `apps/portal/**`, `apps/website/**`, `packages/**`, `db/**`, `.github/**`, `tools/**`, `apps/mobile/test/helpers/app_harness.dart` (a shared helper: if you need a change there, say what and why in the report, and work around it in your own test file), and every other document.

### Whole suites at the end, under the lock

- `(cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test)`
