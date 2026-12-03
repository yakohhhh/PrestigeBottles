import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors, radius, spacing } from '../../design-system/tokens';
import { text } from '../../design-system/helpers';

type CardVariant = 'default' | 'elevated' | 'outlined' | 'wine' | 'night';

interface CardProps {
  children: React.ReactNode;
  variant?: CardVariant;
  style?: ViewStyle;
  header?: string;
  /** Sous-titre en étiquette mono, sous le titre. */
  subtitle?: string;
  headerRight?: React.ReactNode;
}

/** Carte : papier clair et filet 1 px. `night` et `wine` sont les panneaux sombres. */
export function Card({ children, variant = 'default', style, header, subtitle, headerRight }: CardProps) {
  const dark = variant === 'night' || variant === 'wine';
  return (
    <View style={[styles.base, variantMap[variant], style]}>
      {header && (
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <Text style={[text.cardTitle, dark && styles.onDark]}>{header}</Text>
            {subtitle && <Text style={[text.label, dark && styles.onDarkMuted]}>{subtitle}</Text>}
          </View>
          {headerRight}
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.base,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  onDark: {
    color: colors.onDark,
  },
  onDarkMuted: {
    color: colors.onDarkMuted,
  },
});

const variantMap: Record<CardVariant, ViewStyle> = {
  default: { backgroundColor: colors.paperHi, borderColor: colors.line },
  elevated: { backgroundColor: colors.paperHi, borderColor: colors.line },
  outlined: { backgroundColor: colors.transparent, borderColor: colors.line },
  wine: { backgroundColor: colors.oxblood, borderColor: colors.oxblood },
  night: { backgroundColor: colors.night, borderColor: colors.night },
};
