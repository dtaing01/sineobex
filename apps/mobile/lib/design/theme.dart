import 'dart:math' as math;
import 'dart:ui' show ClipOp, lerpDouble;

import 'package:flutter/material.dart';

import 'tokens.dart';

/// Theme extension so widgets can reach the full token set, not only Material's color scheme.
@immutable
class FieldPalette extends ThemeExtension<FieldPalette> {
  const FieldPalette(this.colors, this.theme);

  final FieldColors colors;
  final FieldTheme theme;

  @override
  FieldPalette copyWith({FieldColors? colors, FieldTheme? theme}) =>
      FieldPalette(colors ?? this.colors, theme ?? this.theme);

  @override
  FieldPalette lerp(ThemeExtension<FieldPalette>? other, double t) => t < 0.5 ? this : (other as FieldPalette? ?? this);
}

extension FieldThemeContext on BuildContext {
  FieldColors get field => Theme.of(this).extension<FieldPalette>()!.colors;
}

/// Variable fonts need the weight axis set explicitly; FontWeight alone doesn't move it everywhere.
TextStyle _sans(double size, double height, FontWeight weight, Color color) => TextStyle(
  fontFamily: FieldFonts.sans,
  fontSize: size,
  height: height / size,
  fontWeight: weight,
  fontVariations: [FontVariation('wght', weight.value.toDouble())],
  color: color,
);

ThemeData buildFieldTheme(FieldTheme theme) {
  final c = FieldColors.of(theme);
  final brightness = theme == FieldTheme.night ? Brightness.dark : Brightness.light;
  final scheme = ColorScheme(
    brightness: brightness,
    primary: c.accent,
    onPrimary: c.onAccent,
    primaryContainer: c.accentSoft,
    onPrimaryContainer: c.ink,
    secondary: c.accent,
    onSecondary: c.onAccent,
    tertiary: c.hivis,
    onTertiary: c.inkOnHivis,
    error: c.critical,
    onError: c.surface,
    errorContainer: c.criticalSoft,
    onErrorContainer: c.ink,
    surface: c.surface,
    onSurface: c.ink,
    onSurfaceVariant: c.inkMuted,
    surfaceContainerLowest: c.surface,
    surfaceContainerLow: c.surface,
    surfaceContainer: c.ground,
    surfaceContainerHigh: c.surfaceSunken,
    surfaceContainerHighest: c.surfaceSunken,
    outline: c.lineStrong,
    outlineVariant: c.line,
  );

  final text = TextTheme(
    headlineMedium: _sans(28, 34, FontWeight.w700, c.ink),
    headlineSmall: _sans(24, 30, FontWeight.w700, c.ink),
    titleLarge: _sans(20, 26, FontWeight.w700, c.ink),
    titleMedium: _sans(18, 24, FontWeight.w700, c.ink),
    bodyLarge: _sans(17, 24, FontWeight.w400, c.ink),
    bodyMedium: _sans(15, 22, FontWeight.w400, c.ink),
    bodySmall: _sans(13, 18, FontWeight.w400, c.inkMuted),
    labelLarge: _sans(17, 20, FontWeight.w700, c.ink),
    labelMedium: TextStyle(
      fontFamily: FieldFonts.label,
      fontSize: 14,
      height: 18 / 14,
      fontWeight: FontWeight.w600,
      letterSpacing: 14 * 0.06,
      color: c.inkMuted,
    ),
  );

  final buttonShape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(FieldRadius.md));
  const minSize = Size(FieldTap.min, FieldTap.min);

  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: c.ground,
    fontFamily: FieldFonts.sans,
    textTheme: text,
    materialTapTargetSize: MaterialTapTargetSize.padded,
    visualDensity: VisualDensity.standard,
    extensions: [FieldPalette(c, theme)],
    focusColor: c.focusRing.withValues(alpha: 0.24),
    appBarTheme: AppBarTheme(
      backgroundColor: c.surface,
      foregroundColor: c.ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      titleTextStyle: text.titleLarge,
      shape: Border(bottom: BorderSide(color: c.line)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: c.accent,
        foregroundColor: c.onAccent,
        disabledBackgroundColor: c.surfaceSunken,
        disabledForegroundColor: c.inkMuted,
        minimumSize: minSize,
        shape: buttonShape,
        textStyle: text.labelLarge,
        padding: const EdgeInsets.symmetric(horizontal: FieldSpace.s4),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: c.ink,
        backgroundColor: c.surface,
        side: BorderSide(color: c.lineStrong, width: 1.5),
        minimumSize: minSize,
        shape: buttonShape,
        textStyle: text.labelLarge,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: c.accent,
        minimumSize: minSize,
        shape: buttonShape,
        textStyle: text.labelLarge,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: c.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: FieldSpace.s3, vertical: FieldSpace.s3),
      constraints: const BoxConstraints(minHeight: FieldTap.min),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(FieldRadius.md),
        borderSide: BorderSide(color: c.lineStrong, width: 1.5),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(FieldRadius.md),
        borderSide: BorderSide(color: c.lineStrong, width: 1.5),
      ),
      focusedBorder: FieldFocusedBorder(
        ring: c.focusRing,
        borderRadius: BorderRadius.circular(FieldRadius.md),
        borderSide: BorderSide(color: c.focusRing, width: 2),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(FieldRadius.md),
        borderSide: BorderSide(color: c.critical, width: 2),
      ),
      // Material's own for a focused field with an error (2 px in the error colour), with the ring.
      focusedErrorBorder: FieldFocusedBorder(
        ring: c.focusRing,
        borderRadius: BorderRadius.circular(FieldRadius.md),
        borderSide: BorderSide(color: c.critical, width: 2),
      ),
      labelStyle: text.bodyLarge,
      helperStyle: text.bodyMedium?.copyWith(color: c.inkMuted),
      errorStyle: text.bodyMedium?.copyWith(color: c.critical, fontWeight: FontWeight.w700),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: c.surface,
      selectedColor: c.accent,
      checkmarkColor: c.onAccent,
      side: BorderSide(color: c.lineStrong, width: 1.5),
      shape: buttonShape,
      labelStyle: _sans(16, 20, FontWeight.w500, c.ink),
      secondaryLabelStyle: _sans(16, 20, FontWeight.w700, c.onAccent),
      padding: const EdgeInsets.symmetric(horizontal: FieldSpace.s3, vertical: FieldSpace.s3),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: c.surface,
      indicatorColor: c.accentSoft,
      height: 72,
      labelTextStyle: WidgetStatePropertyAll(_sans(13, 16, FontWeight.w700, c.ink)),
      iconTheme: WidgetStatePropertyAll(IconThemeData(color: c.ink, size: 24)),
    ),
    dividerTheme: DividerThemeData(color: c.line, thickness: 1, space: 1),
    cardTheme: CardThemeData(
      color: c.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(FieldRadius.md),
        side: BorderSide(color: c.line),
      ),
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: c.ink,
      contentTextStyle: _sans(15, 22, FontWeight.w500, c.surface),
      behavior: SnackBarBehavior.floating,
    ),
  );
}

/// The design system's focus ring (apps/website/src/styles/sineobex-field.css): `outline: 2px solid
/// var(--focus-ring); outline-offset: 2px` round a focused control, and `outline-offset: -2px` on a
/// row button that fills its card. lib/design/widgets/focus_ring.dart draws it for every control but
/// a text field, which draws its own ([FieldFocusedBorder]).
abstract final class FieldRing {
  static const width = 2.0;
  static const offset = 2.0;

  /// The ring round [edge]: what it covers is the outer rounded rectangle less the inner one.
  static (RRect, RRect) outside(RRect edge) => (_grow(edge, offset + width), _grow(edge, offset));

  /// The ring inside [edge], flush with it: for a control whose outside ring would be cut off.
  static (RRect, RRect) inside(RRect edge) => (edge, _grow(edge, -width));

  /// [r] moved out by [by] (in, when negative), each rounded corner with it; a square corner stays
  /// square, as a browser draws an outline.
  static RRect _grow(RRect r, double by) {
    Radius corner(Radius c) => c == Radius.zero ? c : Radius.elliptical(math.max(0, c.x + by), math.max(0, c.y + by));
    return RRect.fromRectAndCorners(
      r.outerRect.inflate(by),
      topLeft: corner(r.tlRadius),
      topRight: corner(r.trRadius),
      bottomRight: corner(r.brRadius),
      bottomLeft: corner(r.blRadius),
    );
  }
}

/// A focused text field's border, and the focus ring round it while the keyboard is in use, never
/// for a touch (the design system's `.sx-input:focus-within`). The field draws its own ring, not
/// the app's root, so the ring can leave the gap the border leaves where the floating label crosses
/// the top edge: drawn across the label, it would cut through its words.
class FieldFocusedBorder extends OutlineInputBorder {
  const FieldFocusedBorder({required this.ring, super.borderSide, super.borderRadius, super.gapPadding});

  final Color ring;

  @override
  FieldFocusedBorder copyWith({BorderSide? borderSide, BorderRadius? borderRadius, double? gapPadding}) =>
      FieldFocusedBorder(
        ring: ring,
        borderSide: borderSide ?? this.borderSide,
        borderRadius: borderRadius ?? this.borderRadius,
        gapPadding: gapPadding ?? this.gapPadding,
      );

  /// Focus animates the border from the field's resting one; the ring is there from the start (as
  /// OutlineInputBorder.lerpFrom, which would lose it).
  @override
  ShapeBorder? lerpFrom(ShapeBorder? a, double t) {
    if (a is OutlineInputBorder) {
      return FieldFocusedBorder(
        ring: ring,
        borderRadius: BorderRadius.lerp(a.borderRadius, borderRadius, t)!,
        borderSide: BorderSide.lerp(a.borderSide, borderSide, t),
        gapPadding: a.gapPadding,
      );
    }
    return super.lerpFrom(a, t);
  }

  @override
  void paint(
    Canvas canvas,
    Rect rect, {
    double? gapStart,
    double gapExtent = 0.0,
    double gapPercentage = 0.0,
    TextDirection? textDirection,
  }) {
    super.paint(
      canvas,
      rect,
      gapStart: gapStart,
      gapExtent: gapExtent,
      gapPercentage: gapPercentage,
      textDirection: textDirection,
    );
    // FocusRing repaints the field when the mode changes.
    if (FocusManager.instance.highlightMode != FocusHighlightMode.traditional) return;
    final (outer, inner) = FieldRing.outside(borderRadius.toRRect(rect));
    canvas.save();
    if (gapStart != null && gapExtent > 0 && gapPercentage > 0) {
      // The label's gap, where OutlineInputBorder.paint leaves it in the border, through the ring's
      // top side.
      final extent = lerpDouble(0, gapExtent + gapPadding * 2, gapPercentage)!;
      final start = switch (textDirection!) {
        TextDirection.rtl => gapStart + gapPadding - extent,
        TextDirection.ltr => gapStart - gapPadding,
      };
      final left = rect.left + math.max(0, start);
      canvas.clipRect(Rect.fromLTRB(left, outer.top, left + extent, inner.top), clipOp: ClipOp.difference);
    }
    canvas.drawDRRect(outer, inner, Paint()..color = ring);
    canvas.restore();
  }

  @override
  bool operator ==(Object other) => other is FieldFocusedBorder && other.ring == ring && super == other;

  @override
  int get hashCode => Object.hash(super.hashCode, ring);
}

/// Picks the theme: the user's explicit choice, else the platform's high-contrast setting, else
/// light or dark from the system (dark maps to Night run).
FieldTheme resolveFieldTheme({
  FieldTheme? userChoice,
  required bool platformHighContrast,
  required Brightness platformBrightness,
}) {
  if (userChoice != null) return userChoice;
  if (platformHighContrast) return FieldTheme.contrast;
  return platformBrightness == Brightness.dark ? FieldTheme.night : FieldTheme.day;
}
