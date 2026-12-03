import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors, typography, spacing } from '../../design-system/tokens';
import { text, trendColor } from '../../design-system/helpers';
import { formatPercentage } from '../../utils/format';

interface KPICardProps {
  label: string;
  value: string;
  change?: number;
  subtitle?: string;
  /** Sur fond sombre (hero) : étiquette or, chiffre papier. */
  onDark?: boolean;
  /** Mode simplifié : chiffre plus grand. */
  large?: boolean;
  style?: ViewStyle;
}

/** Un chiffre sous son étiquette mono. S'aligne en rangée, séparé par des filets. */
export function KPICard({ label, value, change, subtitle, onDark = false, large = false, style }: KPICardProps) {
  return (
    <View style={[styles.container, style]}>
      <Text style={[text.label, onDark && styles.labelOnDark]} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[styles.value, large && styles.valueLarge, onDark && styles.valueOnDark]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      {change !== undefined && (
        <Text style={[styles.change, { color: trendColor(change) }]}>{formatPercentage(change)}</Text>
      )}
      {subtitle && (
        <Text style={[styles.subtitle, onDark && styles.subtitleOnDark]} numberOfLines={1}>
          {subtitle}
        </Text>
      )}
    </View>
  );
}

/** Rangée de chiffres séparés par des filets verticaux. */
export function KPIRow({
  children,
  onDark = false,
  style,
}: {
  children: React.ReactNode;
  onDark?: boolean;
  style?: ViewStyle;
}) {
  const items = React.Children.toArray(children);
  return (
    <View style={[styles.row, style]}>
      {items.map((child, index) => (
        <View
          key={index}
          style={[
            styles.cell,
            index > 0 && styles.cellDivider,
            index > 0 && onDark && styles.cellDividerDark,
          ]}
        >
          {child}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  labelOnDark: {
    color: colors.gold,
  },
  value: {
    fontFamily: typography.families.sansMedium,
    fontSize: 18,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  valueLarge: {
    fontSize: 26,
    lineHeight: 32,
  },
  valueOnDark: {
    color: colors.onDark,
  },
  change: {
    fontFamily: typography.families.mono,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  subtitle: {
    fontFamily: typography.families.sans,
    fontSize: 12,
    color: colors.slate,
  },
  subtitleOnDark: {
    color: colors.onDarkMuted,
  },
  row: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
  },
  cellDivider: {
    borderLeftWidth: 1,
    borderLeftColor: colors.line,
    paddingLeft: spacing.base,
  },
  cellDividerDark: {
    borderLeftColor: colors.lineDark,
  },
});
