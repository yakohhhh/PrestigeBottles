import React from 'react';
import {
  Pressable,
  Text,
  View,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
  PressableProps,
} from 'react-native';
import { colors, tint, typography, radius, spacing } from '../../design-system/tokens';

/**
 * primary = encre sur papier ; wine = l'action de marque ; outline = filet ;
 * outlineDark = filet sur fond sombre ; ghost = texte seul.
 */
type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'outlineDark' | 'ghost' | 'wine' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<PressableProps, 'style'> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  fullWidth?: boolean;
  style?: ViewStyle;
}

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  fullWidth = false,
  disabled,
  style,
  ...props
}: ButtonProps) {
  const vStyle = variantStyles[variant];
  const sStyle = sizeStyles[size];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading) }}
      style={({ pressed }) => [
        styles.base,
        vStyle.container,
        sStyle.container,
        fullWidth && styles.fullWidth,
        disabled && styles.disabled,
        pressed && !disabled && vStyle.pressed,
        style,
      ]}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <ActivityIndicator size="small" color={vStyle.text.color} />
      ) : (
        <View style={styles.contentRow}>
          {icon}
          <Text style={[styles.text, vStyle.text, sStyle.text]} numberOfLines={1}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.transparent,
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  disabled: {
    opacity: 0.4,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  text: {
    fontFamily: typography.families.sansMedium,
  },
});

const variantStyles: Record<
  ButtonVariant,
  { container: ViewStyle; pressed: ViewStyle; text: TextStyle & { color: string } }
> = {
  primary: {
    container: { backgroundColor: colors.ink, borderColor: colors.ink },
    pressed: { backgroundColor: colors.wine, borderColor: colors.wine },
    text: { color: colors.paper },
  },
  wine: {
    container: { backgroundColor: colors.wine, borderColor: colors.wine },
    pressed: { backgroundColor: colors.winePressed, borderColor: colors.winePressed },
    text: { color: colors.paper },
  },
  secondary: {
    container: { backgroundColor: colors.paperDeep, borderColor: colors.paperDeep },
    pressed: { backgroundColor: colors.line, borderColor: colors.line },
    text: { color: colors.ink },
  },
  outline: {
    container: { backgroundColor: colors.transparent, borderColor: colors.ink },
    pressed: { backgroundColor: colors.paperDeep },
    text: { color: colors.ink },
  },
  outlineDark: {
    container: { backgroundColor: colors.transparent, borderColor: tint(colors.paper, 0.4) },
    pressed: { backgroundColor: tint(colors.paper, 0.1) },
    text: { color: colors.onDark },
  },
  ghost: {
    container: { backgroundColor: colors.transparent },
    pressed: { backgroundColor: colors.paperDeep },
    text: { color: colors.ink },
  },
  danger: {
    container: { backgroundColor: colors.status.sell, borderColor: colors.status.sell },
    pressed: { opacity: 0.85 },
    text: { color: colors.paper },
  },
};

const sizeStyles: Record<ButtonSize, { container: ViewStyle; text: TextStyle }> = {
  sm: {
    container: { height: 36, paddingHorizontal: spacing.md },
    text: { fontSize: 13 },
  },
  md: {
    container: { height: 48, paddingHorizontal: spacing.lg },
    text: { fontSize: 15 },
  },
  /** Mode simplifié : cible et texte plus grands. */
  lg: {
    container: { height: 56, paddingHorizontal: spacing.xl },
    text: { fontSize: 17 },
  },
};
