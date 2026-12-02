import 'dart:math' as math;

import 'package:flutter/painting.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/theme.dart';
import 'package:sineobex_field/design/tokens.dart';

/// WCAG 2.x relative luminance and contrast ratio.
double _luminance(Color c) {
  double channel(double v) => v <= 0.03928 ? v / 12.92 : math.pow((v + 0.055) / 1.055, 2.4).toDouble();
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

double contrast(Color a, Color b) {
  final la = _luminance(a);
  final lb = _luminance(b);
  return (math.max(la, lb) + 0.05) / (math.min(la, lb) + 0.05);
}

void main() {
  // Text pairs every screen relies on. WCAG 2.2 AA needs 4.5:1 for body text; the High contrast
  // theme promises 7:1 (module 15).
  final pairs = <String, (Color Function(FieldColors), Color Function(FieldColors))>{
    'ink on surface': ((c) => c.ink, (c) => c.surface),
    'ink on ground': ((c) => c.ink, (c) => c.ground),
    'muted ink on surface': ((c) => c.inkMuted, (c) => c.surface),
    'button text on accent': ((c) => c.onAccent, (c) => c.accent),
    'critical on critical-soft': ((c) => c.critical, (c) => c.criticalSoft),
    'warning on warning-soft': ((c) => c.warning, (c) => c.warningSoft),
    'good on good-soft': ((c) => c.good, (c) => c.goodSoft),
    'info on info-soft': ((c) => c.info, (c) => c.infoSoft),
    'ink on warning-soft (demo banner)': ((c) => c.ink, (c) => c.warningSoft),
    // Phase 3's chips, badges and banners (lib/design/widgets/status_chip.dart, allergy_badge.dart):
    // each tone's words on its own background, and a banner's detail line in ink on it.
    'ink on surface-sunken (neutral chip, locked field)': ((c) => c.ink, (c) => c.surfaceSunken),
    'ink on info-soft (banner detail)': ((c) => c.ink, (c) => c.infoSoft),
    'ink on good-soft (banner detail)': ((c) => c.ink, (c) => c.goodSoft),
    'ink on critical-soft (banner detail)': ((c) => c.ink, (c) => c.criticalSoft),
    'ink on accent-soft (chosen review value)': ((c) => c.ink, (c) => c.accentSoft),
    'muted ink on ground (profile details)': ((c) => c.inkMuted, (c) => c.ground),
    'accent on surface (text buttons)': ((c) => c.accent, (c) => c.surface),
    'accent on ground (text buttons)': ((c) => c.accent, (c) => c.ground),
    'critical on surface (field errors)': ((c) => c.critical, (c) => c.surface),
    // A note form's read-only answer (lib/features/forms/text_field.dart, ReadOnlyAnswer): its label
    // in muted ink on its sunken box, its value in ink (the neutral chip's pair, above).
    'muted ink on surface-sunken (a read-only answer’s label)': ((c) => c.inkMuted, (c) => c.surfaceSunken),
  };

  // What the focus ring (lib/design/widgets/focus_ring.dart) can sit on. It needs 3:1 against each
  // (WCAG 1.4.11; plan risk 15). Outside a control it lies on what is behind the control: a screen's
  // ground, a card or sheet's surface, a dialog's sunken surface, a tinted banner or panel. Inside one
  // (a row that fills its card, a tab of the bottom navigation) it lies on the control's own fill
  // under the theme's focus highlight; a filled button's inside ring is drawn in on-accent instead.
  // A snack bar's ink is not here: accent on ink is under 3:1 in every theme, and no snack bar holds
  // a control. One that gets an action needs a ring of its own colour.
  final ringSurfaces = <String, Color Function(FieldColors, Color highlight)>{
    'ground': (c, _) => c.ground,
    'surface': (c, _) => c.surface,
    'surface-sunken (dialogs)': (c, _) => c.surfaceSunken,
    'accent-soft': (c, _) => c.accentSoft,
    'critical-soft': (c, _) => c.criticalSoft,
    'warning-soft (demo banner)': (c, _) => c.warningSoft,
    'good-soft': (c, _) => c.goodSoft,
    'info-soft': (c, _) => c.infoSoft,
    'surface under the focus highlight': (c, h) => Color.alphaBlend(h, c.surface),
    'ground under the focus highlight': (c, h) => Color.alphaBlend(h, c.ground),
    'surface-sunken under the focus highlight': (c, h) => Color.alphaBlend(h, c.surfaceSunken),
  };

  for (final theme in FieldTheme.values) {
    final colors = FieldColors.of(theme);
    final minimum = theme == FieldTheme.contrast ? 7.0 : 4.5;
    group('${theme.name} theme', () {
      for (final entry in pairs.entries) {
        test('${entry.key} meets $minimum:1', () {
          final (fg, bg) = entry.value;
          expect(contrast(fg(colors), bg(colors)), greaterThanOrEqualTo(minimum));
        });
      }
      // The ring as it is drawn: a translucent ring is what shows through it, blended.
      final highlight = buildFieldTheme(theme).focusColor;
      for (final entry in ringSurfaces.entries) {
        test('the focus ring on ${entry.key} meets 3:1', () {
          final under = entry.value(colors, highlight);
          expect(contrast(Color.alphaBlend(colors.focusRing, under), under), greaterThanOrEqualTo(3.0));
        });
      }
      test('the focus ring inside a filled button (on-accent on accent) meets 3:1', () {
        final under = Color.alphaBlend(highlight, colors.accent);
        expect(contrast(Color.alphaBlend(colors.onAccent, under), under), greaterThanOrEqualTo(3.0));
      });
    });
  }
}
