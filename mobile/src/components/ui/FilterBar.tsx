import React from 'react';
import { Text, Pressable, StyleSheet, ScrollView, ViewStyle } from 'react-native';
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
  /** Mode simplifié : puces plus hautes, texte plus grand. */
  large?: boolean;
}

/** Puces de filtre : pilule à filet, la puce active passe en encre. */
export function FilterBar({ filters, selected, onSelect, style, large = false }: FilterBarProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.scroll, style]}
      contentContainerStyle={styles.container}
    >
      {filters.map((f) => {
        const isActive = f.key === selected;
        return (
          <Pressable
            key={f.key}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            style={[styles.chip, large && styles.chipLarge, isActive && styles.chipActive]}
            onPress={() => onSelect(f.key)}
          >
            <Text style={[styles.chipText, large && styles.chipTextLarge, isActive && styles.chipTextActive]}>
              {f.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
  },
  container: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center',
  },
  chip: {
    height: 32,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paperHi,
    justifyContent: 'center',
  },
  chipLarge: {
    height: 44,
    paddingHorizontal: spacing.base,
  },
  chipActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  chipText: {
    fontFamily: typography.families.sansMedium,
    fontSize: 13,
    color: colors.slate,
  },
  chipTextLarge: {
    fontSize: 16,
    color: colors.ink,
  },
  chipTextActive: {
    color: colors.paper,
  },
});
