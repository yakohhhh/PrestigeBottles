import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, typography, radius, spacing } from '../../design-system/tokens';

type BadgeVariant = 'default' | 'wine' | 'gold' | 'success' | 'danger' | 'neutral' | 'info';

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
}

export function Badge({ label, variant = 'default' }: BadgeProps) {
  const config = variantMap[variant];
  return (
    <View style={[styles.base, { backgroundColor: config.bg }]}>
      <Text style={[styles.text, { color: config.color }]}>{label}</Text>
    </View>
  );
}

const variantMap: Record<BadgeVariant, { bg: string; color: string }> = {
  default: { bg: colors.slate[100], color: colors.slate[700] },
  wine: { bg: colors.wine[100], color: colors.wine[700] },
  gold: { bg: colors.gold[100], color: colors.gold[700] },
  success: { bg: colors.status.buyLight, color: colors.status.buy },
  danger: { bg: colors.status.sellLight, color: colors.status.sell },
  neutral: { bg: colors.slate[200], color: colors.slate[600] },
  info: { bg: colors.status.infoLight, color: colors.status.info },
};

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    alignSelf: 'flex-start',
  },
  text: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
});
