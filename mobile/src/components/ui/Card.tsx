import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors, typography, radius, spacing, shadows } from '../../design-system/tokens';

type CardVariant = 'default' | 'elevated' | 'outlined' | 'wine';

interface CardProps {
  children: React.ReactNode;
  variant?: CardVariant;
  style?: ViewStyle;
  header?: string;
  headerRight?: React.ReactNode;
}

export function Card({
  children,
  variant = 'default',
  style,
  header,
  headerRight,
}: CardProps) {
  return (
    <View style={[styles.base, variantMap[variant], style]}>
      {header && (
        <View style={styles.headerRow}>
          <Text style={styles.headerText}>{header}</Text>
          {headerRight}
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.surface.primary,
    borderRadius: radius.lg,
    padding: spacing.base,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  headerText: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h4,
    color: colors.text.primary,
  },
});

const variantMap: Record<CardVariant, ViewStyle> = {
  default: {
    ...shadows.sm,
  },
  elevated: {
    ...shadows.md,
  },
  outlined: {
    borderWidth: 1,
    borderColor: colors.border.default,
  },
  wine: {
    borderWidth: 1,
    borderColor: colors.wine[200],
    backgroundColor: colors.wine[50],
  },
};
