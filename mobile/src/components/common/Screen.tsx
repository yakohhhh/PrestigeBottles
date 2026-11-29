import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../../design-system/tokens';

interface ScreenProps {
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  left?: React.ReactNode;
  children: React.ReactNode;
  /** Contenu défilant (défaut) avec « tirer pour actualiser » si `onRefresh` est fourni. */
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: ViewStyle;
  testID?: string;
}

/** Cadre d'écran : marges sûres, en-tête et contenu défilant. */
export function Screen({ title, subtitle, right, left, children, scroll = true, refreshing = false, onRefresh, contentStyle, testID }: ScreenProps) {
  const header = title ? (
    <View style={styles.header}>
      {left}
      <View style={styles.headerText}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  ) : null;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']} testID={testID}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, contentStyle]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.wine[700]} /> : undefined
          }
        >
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, contentStyle]}>
          {header}
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.secondary },
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.huge, gap: spacing.base },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.base, paddingBottom: spacing.xs },
  headerText: { flex: 1 },
  title: { fontFamily: typography.families.heading, fontSize: typography.sizes.h1, color: colors.text.primary },
  subtitle: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    marginTop: spacing.xxs,
  },
});
