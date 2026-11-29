import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '../../design-system/tokens';

export function Checkbox({ checked, onChange, label, testID }: { checked: boolean; onChange: (value: boolean) => void; label: string; testID?: string }) {
  return (
    <Pressable
      style={styles.row}
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      testID={testID}
      hitSlop={6}
    >
      <View style={[styles.box, checked && styles.boxChecked]}>{checked ? <Feather name="check" size={13} color={colors.white} /> : null}</View>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  box: {
    width: 20,
    height: 20,
    borderRadius: radius.xs,
    borderWidth: 1.5,
    borderColor: colors.border.strong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    backgroundColor: colors.surface.primary,
  },
  boxChecked: { backgroundColor: colors.wine[700], borderColor: colors.wine[700] },
  label: { flex: 1, fontFamily: typography.families.body, fontSize: typography.sizes.bodySm, color: colors.text.secondary, lineHeight: 19 },
});
