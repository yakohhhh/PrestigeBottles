import React, { useState } from 'react';
import { Platform, TextInput, View, Text, StyleSheet, TextInputProps, TextStyle, ViewStyle } from 'react-native';
import { colors, typography, radius, spacing } from '../../design-system/tokens';
import { text } from '../../design-system/helpers';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
  containerStyle?: ViewStyle;
}

export function Input({ label, error, icon, containerStyle, style, onFocus, onBlur, ...props }: InputProps) {
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(error);

  return (
    <View style={containerStyle}>
      {label && <Text style={[text.label, styles.label]}>{label}</Text>}
      <View style={[styles.field, focused && styles.fieldFocused, hasError && styles.fieldError]}>
        {icon}
        <TextInput
          style={[styles.input, webNoOutline, style]}
          placeholderTextColor={colors.slate}
          selectionColor={colors.wine}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...props}
        />
      </View>
      {hasError && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

// Web : le navigateur dessine son propre contour au focus ; le filet `wine` du champ suffit.
const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

const styles = StyleSheet.create({
  label: {
    marginBottom: spacing.xs + 2,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    height: 46,
    paddingHorizontal: spacing.md + 2,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    backgroundColor: colors.paperHi,
  },
  fieldFocused: {
    borderColor: colors.wine,
  },
  fieldError: {
    borderColor: colors.status.sell,
  },
  input: {
    flex: 1,
    height: '100%',
    padding: 0,
    fontFamily: typography.families.sans,
    fontSize: 15,
    color: colors.ink,
  },
  errorText: {
    fontFamily: typography.families.sans,
    fontSize: 13,
    color: colors.status.sell,
    marginTop: spacing.xs,
  },
});
