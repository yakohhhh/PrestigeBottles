import { TextStyle, ViewStyle } from 'react-native';
import { colors, typography, radius, shadows, spacing } from './tokens';

type TypographyVariant =
  | 'display1'
  | 'display2'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'bodyLg'
  | 'body'
  | 'bodySm'
  | 'bodyXs'
  | 'caption'
  | 'label'
  | 'micro';

export function createTextStyle(
  variant: TypographyVariant,
  color?: string
): TextStyle {
  const styles: Record<TypographyVariant, TextStyle> = {
    display1: {
      fontFamily: typography.families.display,
      fontSize: typography.sizes.d1,
      lineHeight: typography.sizes.d1 * typography.lineHeights.tight,
      letterSpacing: typography.letterSpacing.tight,
      color: color ?? colors.text.primary,
    },
    display2: {
      fontFamily: typography.families.display,
      fontSize: typography.sizes.d2,
      lineHeight: typography.sizes.d2 * typography.lineHeights.tight,
      letterSpacing: typography.letterSpacing.tight,
      color: color ?? colors.text.primary,
    },
    h1: {
      fontFamily: typography.families.heading,
      fontSize: typography.sizes.h1,
      lineHeight: typography.sizes.h1 * typography.lineHeights.tight,
      letterSpacing: typography.letterSpacing.tight,
      color: color ?? colors.text.primary,
    },
    h2: {
      fontFamily: typography.families.heading,
      fontSize: typography.sizes.h2,
      lineHeight: typography.sizes.h2 * typography.lineHeights.tight,
      color: color ?? colors.text.primary,
    },
    h3: {
      fontFamily: typography.families.heading,
      fontSize: typography.sizes.h3,
      lineHeight: typography.sizes.h3 * typography.lineHeights.normal,
      color: color ?? colors.text.primary,
    },
    h4: {
      fontFamily: typography.families.heading,
      fontSize: typography.sizes.h4,
      lineHeight: typography.sizes.h4 * typography.lineHeights.normal,
      color: color ?? colors.text.primary,
    },
    bodyLg: {
      fontFamily: typography.families.body,
      fontSize: typography.sizes.bodyLg,
      lineHeight: typography.sizes.bodyLg * typography.lineHeights.relaxed,
      color: color ?? colors.text.secondary,
    },
    body: {
      fontFamily: typography.families.body,
      fontSize: typography.sizes.body,
      lineHeight: typography.sizes.body * typography.lineHeights.normal,
      color: color ?? colors.text.secondary,
    },
    bodySm: {
      fontFamily: typography.families.body,
      fontSize: typography.sizes.bodySm,
      lineHeight: typography.sizes.bodySm * typography.lineHeights.normal,
      color: color ?? colors.text.secondary,
    },
    bodyXs: {
      fontFamily: typography.families.body,
      fontSize: typography.sizes.bodyXs,
      lineHeight: typography.sizes.bodyXs * typography.lineHeights.normal,
      color: color ?? colors.text.tertiary,
    },
    caption: {
      fontFamily: typography.families.bodyMedium,
      fontSize: typography.sizes.caption,
      lineHeight: typography.sizes.caption * typography.lineHeights.normal,
      letterSpacing: typography.letterSpacing.wide,
      color: color ?? colors.text.tertiary,
    },
    label: {
      fontFamily: typography.families.bodyMedium,
      fontSize: typography.sizes.label,
      lineHeight: typography.sizes.label * typography.lineHeights.normal,
      letterSpacing: typography.letterSpacing.wider,
      textTransform: 'uppercase',
      color: color ?? colors.text.tertiary,
    },
    micro: {
      fontFamily: typography.families.bodyMedium,
      fontSize: typography.sizes.micro,
      lineHeight: typography.sizes.micro * typography.lineHeights.normal,
      letterSpacing: typography.letterSpacing.widest,
      textTransform: 'uppercase',
      color: color ?? colors.text.tertiary,
    },
  };

  return styles[variant];
}

export function createCardStyle(
  variant: 'default' | 'elevated' | 'outlined' | 'wine' = 'default'
): ViewStyle {
  const base: ViewStyle = {
    backgroundColor: colors.surface.primary,
    borderRadius: radius.lg,
    padding: spacing.base,
  };

  switch (variant) {
    case 'elevated':
      return { ...base, ...shadows.md };
    case 'outlined':
      return {
        ...base,
        borderWidth: 1,
        borderColor: colors.border.default,
      };
    case 'wine':
      return {
        ...base,
        borderWidth: 1,
        borderColor: colors.border.wine,
        backgroundColor: colors.wine[50],
      };
    default:
      return { ...base, ...shadows.sm };
  }
}

type BadgeVariant = 'default' | 'wine' | 'gold' | 'success' | 'danger' | 'neutral';

export function createBadgeStyle(
  variant: BadgeVariant = 'default'
): { container: ViewStyle; text: TextStyle } {
  const base: ViewStyle = {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    alignSelf: 'flex-start',
  };

  const textBase: TextStyle = {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.caption,
    letterSpacing: typography.letterSpacing.wide,
  };

  const variants: Record<BadgeVariant, { container: ViewStyle; text: TextStyle }> = {
    default: {
      container: { ...base, backgroundColor: colors.slate[100] },
      text: { ...textBase, color: colors.slate[700] },
    },
    wine: {
      container: { ...base, backgroundColor: colors.wine[100] },
      text: { ...textBase, color: colors.wine[700] },
    },
    gold: {
      container: { ...base, backgroundColor: colors.gold[100] },
      text: { ...textBase, color: colors.gold[700] },
    },
    success: {
      container: { ...base, backgroundColor: colors.status.buyLight },
      text: { ...textBase, color: colors.status.buy },
    },
    danger: {
      container: { ...base, backgroundColor: colors.status.sellLight },
      text: { ...textBase, color: colors.status.sell },
    },
    neutral: {
      container: { ...base, backgroundColor: colors.slate[200] },
      text: { ...textBase, color: colors.slate[600] },
    },
  };

  return variants[variant];
}
