import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors, typography, spacing } from '../../design-system/tokens';
import { text } from '../../design-system/helpers';

interface ScoreBarProps {
  score: number;
  label?: string;
  /** Qualificatif à droite de l'étiquette (« Excellent », « Haute »…). */
  hint?: string;
  color?: string;
  height?: number;
  showValue?: boolean;
  onDark?: boolean;
  style?: ViewStyle;
}

/** Score sur 100 : étiquette mono, valeur tabulaire, trait fin. */
export function ScoreBar({
  score,
  label,
  hint,
  color,
  height = 3,
  showValue = true,
  onDark = false,
  style,
}: ScoreBarProps) {
  const clampedScore = Math.max(0, Math.min(100, score));
  const fill = color ?? (onDark ? colors.gold : colors.wine);

  return (
    <View
      style={style}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: clampedScore }}
    >
      {(label || showValue) && (
        <View style={styles.header}>
          <View style={styles.labelRow}>
            {label && <Text style={[text.label, onDark && styles.labelOnDark]}>{label}</Text>}
            {hint && <Text style={[styles.hint, onDark && styles.hintOnDark]}>{hint}</Text>}
          </View>
          {showValue && (
            <Text style={[styles.value, onDark && styles.valueOnDark]}>
              {clampedScore}
              <Text style={[styles.unit, onDark && styles.hintOnDark]}> /100</Text>
            </Text>
          )}
        </View>
      )}
      <View style={[styles.track, { height }, onDark && styles.trackOnDark]}>
        <View style={{ width: `${clampedScore}%`, backgroundColor: fill, height }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.sm,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  labelOnDark: {
    color: colors.gold,
  },
  hint: {
    fontFamily: typography.families.sans,
    fontSize: 13,
    color: colors.ink,
  },
  hintOnDark: {
    color: colors.onDarkMuted,
  },
  value: {
    fontFamily: typography.families.sansMedium,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  valueOnDark: {
    color: colors.onDark,
  },
  unit: {
    fontFamily: typography.families.mono,
    fontSize: 11,
    color: colors.slate,
  },
  track: {
    backgroundColor: colors.paperDeep,
    overflow: 'hidden',
  },
  trackOnDark: {
    backgroundColor: colors.lineDark,
  },
});
