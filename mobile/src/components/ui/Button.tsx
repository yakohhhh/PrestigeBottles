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
import { colors, typography, radius, spacing, shadows } from '../../design-system/tokens';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'wine' | 'danger';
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
      style={({ pressed }) => [
        styles.base,
        vStyle.container,
        sStyle.container,
        fullWidth && styles.fullWidth,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
      disabled={disabled || loading}
      android_ripple={
        variant === 'ghost' || variant === 'outline'
          ? { color: colors.slate[300], borderless: false }
          : undefined
      }
      {...props}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' || variant === 'wine' || variant === 'danger' ? colors.white : colors.wine[700]}
        />
      ) : (
        <View style={styles.contentRow}>
          {icon && <View style={styles.iconContainer}>{icon}</View>}
          <Text style={[styles.text, vStyle.text, sStyle.text, disabled && styles.disabledText]}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontFamily: typography.families.bodyMedium,
    textAlign: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.78,
  },
  disabledText: {
    color: colors.text.disabled,
  },
});

const variantStyles: Record<ButtonVariant, { container: ViewStyle; text: TextStyle }> = {
  primary: {
    container: {
      backgroundColor: colors.charcoal,
      ...shadows.sm,
    },
    text: { color: colors.white },
  },
  secondary: {
    container: {
      backgroundColor: colors.slate[100],
    },
    text: { color: colors.text.primary },
  },
  outline: {
    container: {
      backgroundColor: colors.transparent,
      borderWidth: 1,
      borderColor: colors.border.default,
    },
    text: { color: colors.text.primary },
  },
  ghost: {
    container: {
      backgroundColor: colors.transparent,
    },
    text: { color: colors.text.secondary },
  },
  wine: {
    container: {
      backgroundColor: colors.wine[700],
      ...shadows.sm,
    },
    text: { color: colors.white },
  },
  danger: {
    container: {
      backgroundColor: colors.status.sell,
      ...shadows.sm,
    },
    text: { color: colors.white },
  },
};

const sizeStyles: Record<ButtonSize, { container: ViewStyle; text: TextStyle }> = {
  sm: {
    container: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      minHeight: 36,
      borderRadius: radius.sm,
    },
    text: { fontSize: typography.sizes.bodySm },
  },
  md: {
    container: {
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      minHeight: 44,
    },
    text: { fontSize: typography.sizes.body },
  },
  lg: {
    container: {
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.base,
      minHeight: 52,
      borderRadius: radius.lg,
    },
    text: { fontSize: typography.sizes.bodyLg },
  },
};
