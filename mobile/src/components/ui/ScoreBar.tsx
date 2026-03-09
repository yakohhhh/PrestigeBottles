import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors, typography, spacing, radius } from '../../design-system/tokens';

interface ScoreBarProps {
  score: number;
  label?: string;
  color?: string;
  height?: number;
  showValue?: boolean;
  style?: ViewStyle;
}

export function ScoreBar({
  score,
  label,
  color = colors.wine[700],
  height = 6,
  showValue = true,
  style,
}: ScoreBarProps) {
  const clampedScore = Math.max(0, Math.min(100, score));

  return (
    <View style={[styles.container, style]}>
      {(label || showValue) && (
        <View style={styles.header}>
          {label && <Text style={styles.label}>{label}</Text>}
          {showValue && (
            <Text style={[styles.value, { color }]}>{clampedScore}/100</Text>
          )}
        </View>
      )}
      <View style={[styles.track, { height }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${clampedScore}%`,
              backgroundColor: color,
              height,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
  },
  value: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.bodySm,
  },
  track: {
    backgroundColor: colors.slate[200],
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  fill: {
    borderRadius: radius.full,
  },
});
