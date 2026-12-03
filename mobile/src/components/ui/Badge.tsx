import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors, tint, typography, radius, spacing } from '../../design-system/tokens';

type BadgeVariant = 'default' | 'wine' | 'gold' | 'success' | 'danger' | 'neutral' | 'info';

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  /** Sur fond sombre : filet or, texte or. */
  onDark?: boolean;
  style?: ViewStyle;
}

/** Pastille : la couleur d'état sur une teinte à 10 % d'elle-même. */
export function Badge({ label, variant = 'default', onDark = false, style }: BadgeProps) {
  const color = onDark ? colors.gold : variantColor[variant];
  return (
    <View
      style={[
        styles.base,
        { backgroundColor: onDark ? colors.transparent : tint(color, 0.1) },
        onDark && styles.onDark,
        style,
      ]}
    >
      <Text style={[styles.text, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const variantColor: Record<BadgeVariant, string> = {
  default: colors.slate,
  wine: colors.wine,
  gold: colors.goldInk,
  success: colors.status.good,
  danger: colors.status.sell,
  neutral: colors.status.stable,
  info: colors.status.amber,
};

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radius.full,
    alignSelf: 'flex-start',
  },
  onDark: {
    borderWidth: 1,
    borderColor: tint(colors.gold, 0.45),
  },
  text: {
    fontFamily: typography.families.monoMedium,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
});
