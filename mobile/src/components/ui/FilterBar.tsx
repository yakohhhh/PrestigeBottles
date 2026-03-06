import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ViewStyle } from 'react-native';
import { colors, typography, spacing, radius } from '../../design-system/tokens';

interface FilterChip {
  key: string;
  label: string;
}

interface FilterBarProps {
  filters: FilterChip[];
  selected: string;
  onSelect: (key: string) => void;
  style?: ViewStyle;
}

export function FilterBar({ filters, selected, onSelect, style }: FilterBarProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={style}
      contentContainerStyle={styles.container}
    >
      {filters.map((f) => {
        const isActive = f.key === selected;
        return (
          <TouchableOpacity
            key={f.key}
            style={[styles.chip, isActive && styles.chipActive]}
            onPress={() => onSelect(f.key)}
            activeOpacity={0.7}
          >
            <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.surface.primary,
  },
  chipActive: {
    backgroundColor: colors.charcoal,
    borderColor: colors.charcoal,
  },
  chipText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
  },
  chipTextActive: {
    color: colors.white,
  },
});
