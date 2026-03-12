import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing, radius, shadows } from '../../design-system/tokens';
import { formatCurrency, formatPercentage } from '../../utils/format';

interface KPICardProps {
  label: string;
  value: string;
  change?: number;
  subtitle?: string;
  icon?: keyof typeof Feather.glyphMap;
  accentColor?: string;
}

export function KPICard({
  label,
  value,
  change,
  subtitle,
  icon,
  accentColor = colors.wine[700],
}: KPICardProps) {
  const isPositive = change !== undefined && change >= 0;
  const changeColor = change === undefined
    ? colors.text.tertiary
    : isPositive
    ? colors.status.buy
    : colors.status.sell;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        {icon && (
          <View style={[styles.iconContainer, { backgroundColor: accentColor + '12' }]}>
            <Feather name={icon} size={16} color={accentColor} />
          </View>
        )}
        <Text style={styles.label}>{label}</Text>
      </View>
      <Text style={styles.value}>{value}</Text>
      <View style={styles.footer}>
        {change !== undefined && (
          <View style={[styles.changeBadge, { backgroundColor: changeColor + '12' }]}>
            <Feather
              name={isPositive ? 'trending-up' : 'trending-down'}
              size={12}
              color={changeColor}
            />
            <Text style={[styles.changeText, { color: changeColor }]}>
              {formatPercentage(change)}
            </Text>
          </View>
        )}
        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface.primary,
    borderRadius: radius.lg,
    padding: spacing.base,
    ...shadows.sm,
    gap: spacing.sm,
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconContainer: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
    letterSpacing: typography.letterSpacing.wide,
    textTransform: 'uppercase',
    flex: 1,
  },
  value: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.h2,
    color: colors.text.primary,
    letterSpacing: typography.letterSpacing.tight,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  changeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radius.xs,
  },
  changeText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.micro,
  },
  subtitle: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
  },
});
