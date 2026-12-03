import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing } from '../../design-system/tokens';
import { text, trendColor } from '../../design-system/helpers';
import { formatCurrency, formatPercentage } from '../../utils/format';
import { Bottle } from '../../types';

interface BottleRowProps {
  bottle: Bottle;
  onPress: () => void;
  first?: boolean;
  /** Mode simplifié : caractères plus grands, sans variation, chevron visible. */
  large?: boolean;
}

/** Ligne de bouteille : nom en Fraunces, appellation et millésime en mono, valeur à droite. */
export function BottleRow({ bottle, onPress, first = false, large = false }: BottleRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        large && styles.rowLarge,
        !first && styles.rowBorder,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.info}>
        <Text style={[text.rowTitle, large && styles.nameLarge]} numberOfLines={large ? 2 : 1}>
          {bottle.name}
        </Text>
        <Text style={[text.label, large && styles.metaLarge]} numberOfLines={1}>
          {large
            ? `${bottle.vintage} · ${bottle.quantity} bouteille${bottle.quantity > 1 ? 's' : ''}`
            : `${bottle.appellation} · ${bottle.vintage} · ×${bottle.quantity}`}
        </Text>
      </View>
      <View style={styles.values}>
        <Text style={[text.number, large && styles.priceLarge]}>{formatCurrency(bottle.unitValue)}</Text>
        {!large && (
          <Text style={[styles.trend, { color: trendColor(bottle.trend12m) }]}>
            {formatPercentage(bottle.trend12m)}
          </Text>
        )}
      </View>
      {large && <Feather name="chevron-right" size={22} color={colors.ink} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingVertical: spacing.md,
  },
  rowLarge: {
    minHeight: 84,
    paddingVertical: spacing.base,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  pressed: {
    backgroundColor: colors.paperDeep,
  },
  info: {
    flex: 1,
    gap: 3,
  },
  nameLarge: {
    fontSize: 21,
    lineHeight: 27,
  },
  metaLarge: {
    fontFamily: typography.families.sans,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0,
    textTransform: 'none',
    color: colors.ink,
  },
  values: {
    alignItems: 'flex-end',
    gap: 3,
  },
  priceLarge: {
    fontSize: 20,
    lineHeight: 26,
  },
  trend: {
    fontFamily: typography.families.mono,
    fontSize: 11,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
});
