import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '../../design-system/tokens';

export function LoadingView({ label = 'Chargement…' }: { label?: string }) {
  return (
    <View style={styles.loading} accessibilityLiveRegion="polite" testID="loading">
      <ActivityIndicator color={colors.wine[700]} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

/** Erreur de chargement, avec « Réessayer ». */
export function ErrorNotice({ message, onRetry, title = 'Données indisponibles' }: { message: string; onRetry?: () => void; title?: string }) {
  return (
    <View style={styles.error} accessibilityRole="alert" testID="error-notice">
      <Feather name="alert-triangle" size={16} color={colors.status.sell} />
      <View style={styles.flex}>
        <Text style={styles.errorTitle}>{title}</Text>
        <Text style={styles.errorText}>{message}</Text>
      </View>
      {onRetry ? (
        <TouchableOpacity onPress={onRetry} accessibilityRole="button" style={styles.retry}>
          <Text style={styles.retryText}>Réessayer</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** Information (données insuffisantes, conseils) : jamais un chiffre inventé. */
export function InfoNotice({ title, message, tone = 'info' }: { title?: string; message: string; tone?: 'info' | 'warning' }) {
  const color = tone === 'warning' ? colors.gold[800] : colors.status.info;
  return (
    <View style={[styles.info, tone === 'warning' && styles.infoWarning]} accessibilityRole="text">
      <Feather name={tone === 'warning' ? 'alert-circle' : 'info'} size={15} color={color} />
      <View style={styles.flex}>
        {title ? <Text style={[styles.infoTitle, { color }]}>{title}</Text> : null}
        <Text style={styles.infoText}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm },
  loadingText: { fontFamily: typography.families.body, fontSize: typography.sizes.bodySm, color: colors.text.tertiary },
  error: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.status.sellLight,
    borderWidth: 1,
    borderColor: '#B23A4833',
  },
  errorTitle: { fontFamily: typography.families.heading, fontSize: typography.sizes.bodySm, color: colors.status.sell },
  errorText: { fontFamily: typography.families.body, fontSize: typography.sizes.caption, color: colors.text.secondary, marginTop: 2 },
  retry: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  retryText: { fontFamily: typography.families.heading, fontSize: typography.sizes.caption, color: colors.wine[700] },
  info: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.status.infoLight,
  },
  infoWarning: { backgroundColor: colors.gold[50] },
  infoTitle: { fontFamily: typography.families.heading, fontSize: typography.sizes.bodySm },
  infoText: { fontFamily: typography.families.body, fontSize: typography.sizes.caption, color: colors.text.secondary, marginTop: 2, lineHeight: 17 },
});
