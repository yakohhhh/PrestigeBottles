/**
 * Platform-specific style adaptations for iOS and Android.
 * Same logic, same visual identity, but native feel on each platform.
 */
import { Platform, ViewStyle, TextStyle } from 'react-native';
import { colors, typography, spacing, radius, shadows } from './tokens';

/**
 * Platform-aware shadow. iOS uses shadowX props, Android uses elevation.
 */
export function platformShadow(level: 'xs' | 'sm' | 'md' | 'lg' | 'xl'): ViewStyle {
  const elevationMap = { xs: 1, sm: 2, md: 4, lg: 8, xl: 12 };

  if (Platform.OS === 'android') {
    return { elevation: elevationMap[level] };
  }
  return shadows[level];
}

/**
 * Platform-aware card style.
 * iOS: shadow-based depth. Android: elevation + subtle border.
 */
export function platformCard(): ViewStyle {
  if (Platform.OS === 'android') {
    return {
      backgroundColor: colors.surface.primary,
      borderRadius: radius.lg,
      elevation: 2,
      borderWidth: 0.5,
      borderColor: colors.border.subtle,
    };
  }
  return {
    backgroundColor: colors.surface.primary,
    borderRadius: radius.lg,
    ...shadows.sm,
  };
}

/**
 * Tab bar height per platform.
 */
export const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 88 : 64;
export const TAB_BAR_PADDING_BOTTOM = Platform.OS === 'ios' ? 28 : 8;
export const TAB_BAR_PADDING_TOP = 8;

/**
 * Status bar offset for headers.
 */
export const HEADER_TOP_INSET = Platform.OS === 'ios' ? 0 : spacing.sm;

/**
 * Navigation bar style per platform.
 * iOS: translucent with blur. Android: solid background.
 */
export function platformNavBar(): ViewStyle {
  if (Platform.OS === 'android') {
    return {
      backgroundColor: colors.surface.primary,
      elevation: 4,
      borderBottomWidth: 0,
    };
  }
  return {
    backgroundColor: colors.surface.primary,
    borderBottomWidth: StyleSheet_hairlineWidth(),
    borderBottomColor: colors.border.subtle,
  };
}

function StyleSheet_hairlineWidth(): number {
  return Platform.OS === 'ios' ? 0.5 : 1;
}

/**
 * Font weight handling per platform.
 * Android sometimes needs explicit fontFamily instead of fontWeight.
 */
export function platformFont(
  variant: 'regular' | 'medium' | 'semibold' | 'bold'
): TextStyle {
  const familyMap = {
    regular: typography.families.body,
    medium: typography.families.bodyMedium,
    semibold: typography.families.heading,
    bold: typography.families.display,
  };

  return { fontFamily: familyMap[variant] };
}

/**
 * Hit slop per platform. Android needs larger touch targets.
 */
export function platformHitSlop(): { top: number; bottom: number; left: number; right: number } {
  const size = Platform.OS === 'android' ? 12 : 8;
  return { top: size, bottom: size, left: size, right: size };
}

/**
 * Input style per platform.
 * Android: underline-style border. iOS: rounded border.
 */
export function platformInputContainer(): ViewStyle {
  if (Platform.OS === 'android') {
    return {
      borderWidth: 0,
      borderBottomWidth: 1.5,
      borderBottomColor: colors.border.default,
      borderRadius: 0,
      backgroundColor: colors.transparent,
      paddingHorizontal: spacing.xs,
    };
  }
  return {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radius.md,
    backgroundColor: colors.surface.primary,
  };
}

/**
 * Button border radius per platform.
 * iOS: more rounded. Android: slightly less rounded (Material feel).
 */
export function platformButtonRadius(size: 'sm' | 'md' | 'lg'): number {
  if (Platform.OS === 'android') {
    return size === 'lg' ? radius.md : radius.sm;
  }
  return size === 'lg' ? radius.lg : radius.md;
}

/**
 * List separator per platform.
 */
export function platformSeparator(): ViewStyle {
  if (Platform.OS === 'android') {
    return {
      height: 1,
      backgroundColor: colors.border.subtle,
      marginLeft: 0,
    };
  }
  return {
    height: 0.5,
    backgroundColor: colors.border.default,
    marginLeft: spacing.base,
  };
}
