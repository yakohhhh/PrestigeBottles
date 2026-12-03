import React from 'react';
import { View, Text, Pressable, StyleSheet, ViewStyle } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Feather } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, typography, spacing, radius } from '../../design-system/tokens';
import { text } from '../../design-system/helpers';
import { platformHitSlop } from '../../design-system/platform';

// ---------------------------------------------------------------------------
// Screen : fond papier (ou nuit), zone sûre du haut, barre d'état assortie.
// ---------------------------------------------------------------------------

interface ScreenProps {
  children: React.ReactNode;
  /** `night` : fond sombre et barre d'état claire. */
  tone?: 'paper' | 'night';
  /** Le contenu gère lui-même la zone sûre du haut (hero plein bord). */
  bleed?: boolean;
  /** Couleur de la barre d'état si elle diffère du fond (hero sombre sur écran papier). */
  statusBar?: 'light' | 'dark';
  style?: ViewStyle;
}

export function Screen({ children, tone = 'paper', bleed = false, statusBar, style }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const barStyle = statusBar ?? (tone === 'night' ? 'light' : 'dark');

  return (
    <View
      style={[
        styles.screen,
        tone === 'night' && styles.screenNight,
        !bleed && { paddingTop: insets.top },
        style,
      ]}
    >
      {focused && <StatusBar style={barStyle} />}
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// ScreenHeader : sur-titre mono + titre Fraunces. Pas de barre native.
// ---------------------------------------------------------------------------

interface ScreenHeaderProps {
  eyebrow?: string;
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
  onDark?: boolean;
  /** Mode simplifié : titre plus grand. */
  large?: boolean;
  style?: ViewStyle;
}

export function ScreenHeader({ eyebrow, title, onBack, right, onDark = false, large = false, style }: ScreenHeaderProps) {
  return (
    <View style={[styles.header, style]}>
      {onBack && <BackButton onPress={onBack} onDark={onDark} />}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          {eyebrow && (
            <Text style={[text.label, onDark && styles.eyebrowOnDark]} numberOfLines={1}>
              {eyebrow}
            </Text>
          )}
          <Text
            accessibilityRole="header"
            style={[text.title, large && styles.titleLarge, onDark && styles.onDark]}
          >
            {title}
          </Text>
        </View>
        {right}
      </View>
    </View>
  );
}

export function BackButton({ onPress, onDark = false }: { onPress: () => void; onDark?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Retour"
      onPress={onPress}
      hitSlop={platformHitSlop()}
      style={({ pressed }) => [
        styles.backButton,
        onDark && styles.backButtonDark,
        pressed && { opacity: 0.6 },
      ]}
    >
      <Feather name="arrow-left" size={18} color={onDark ? colors.onDark : colors.ink} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// SectionHeader : titre de section + étiquette mono, contrôle à droite.
// ---------------------------------------------------------------------------

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  style?: ViewStyle;
  large?: boolean;
}

export function SectionHeader({ title, subtitle, right, style, large = false }: SectionHeaderProps) {
  return (
    <View style={[styles.section, style]}>
      <View style={styles.sectionLeft}>
        <Text style={[text.cardTitle, large && styles.sectionTitleLarge]}>{title}</Text>
        {subtitle && <Text style={text.label}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

/** Lien discret en étiquette mono, à droite d'un en-tête de section. */
export function LabelLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={platformHitSlop()} style={styles.labelLink}>
      <Text style={[text.label, styles.labelLinkText]}>{label}</Text>
      <Feather name="arrow-right" size={12} color={colors.wine} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Divider, DataRow, NavRow
// ---------------------------------------------------------------------------

export function Divider({ style, onDark = false }: { style?: ViewStyle; onDark?: boolean }) {
  return <View style={[styles.divider, onDark && styles.dividerDark, style]} />;
}

/** Ligne étiquette / valeur, séparée par un filet. */
export function DataRow({
  label,
  value,
  first = false,
  large = false,
}: {
  label: string;
  value: string | React.ReactNode;
  first?: boolean;
  large?: boolean;
}) {
  return (
    <View style={[styles.dataRow, !first && styles.rowBorder, large && styles.dataRowLarge]}>
      <Text style={[text.label, large && styles.dataLabelLarge]}>{label}</Text>
      {typeof value === 'string' ? (
        <Text style={[styles.dataValue, large && styles.dataValueLarge]} numberOfLines={1}>
          {value}
        </Text>
      ) : (
        value
      )}
    </View>
  );
}

/** Ligne de navigation : icône, libellé, détail, chevron. */
export function NavRow({
  icon,
  label,
  detail,
  onPress,
  first = false,
  large = false,
}: {
  icon?: keyof typeof Feather.glyphMap;
  label: string;
  detail?: string;
  onPress?: () => void;
  first?: boolean;
  large?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.navRow,
        large && styles.navRowLarge,
        !first && styles.rowBorder,
        pressed && styles.pressed,
      ]}
    >
      {icon && <Feather name={icon} size={large ? 20 : 16} color={colors.ink} />}
      <Text style={[styles.navLabel, large && styles.navLabelLarge]} numberOfLines={1}>
        {label}
      </Text>
      {detail && <Text style={text.label}>{detail}</Text>}
      <Feather name="chevron-right" size={16} color={colors.slate} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// EmptyState
// ---------------------------------------------------------------------------

interface EmptyStateProps {
  title: string;
  message?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export function EmptyState({ title, message, icon, action }: EmptyStateProps) {
  return (
    <View style={styles.empty}>
      {icon}
      <Text style={styles.emptyTitle}>{title}</Text>
      {message && <Text style={styles.emptyMessage}>{message}</Text>}
      {action && <View style={styles.emptyAction}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  screenNight: {
    backgroundColor: colors.night,
  },

  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.base,
    gap: spacing.base,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerLeft: {
    flex: 1,
    gap: spacing.xs + 2,
  },
  eyebrowOnDark: {
    color: colors.gold,
  },
  onDark: {
    color: colors.onDark,
  },
  titleLarge: {
    fontSize: 38,
    lineHeight: 44,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonDark: {
    borderColor: colors.lineDark,
  },

  section: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.ink,
  },
  sectionLeft: {
    flex: 1,
    gap: 2,
  },
  sectionTitleLarge: {
    fontSize: 20,
    lineHeight: 26,
  },
  labelLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  labelLinkText: {
    color: colors.wine,
  },

  divider: {
    height: 1,
    backgroundColor: colors.line,
  },
  dividerDark: {
    backgroundColor: colors.lineDark,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  pressed: {
    backgroundColor: colors.paperDeep,
  },

  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.base,
    minHeight: 46,
    paddingVertical: spacing.sm,
  },
  dataRowLarge: {
    minHeight: 60,
  },
  dataLabelLarge: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.ink,
  },
  dataValue: {
    flexShrink: 1,
    fontFamily: typography.families.sansMedium,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    color: colors.ink,
  },
  dataValueLarge: {
    fontSize: 19,
  },

  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingVertical: spacing.sm,
  },
  navRowLarge: {
    minHeight: 64,
  },
  navLabel: {
    flex: 1,
    fontFamily: typography.families.sansMedium,
    fontSize: 15,
    color: colors.ink,
  },
  navLabelLarge: {
    fontSize: 18,
  },

  empty: {
    alignItems: 'center',
    paddingVertical: spacing.huge,
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  emptyTitle: {
    ...text.rowTitle,
    fontSize: 20,
    lineHeight: 26,
    textAlign: 'center',
  },
  emptyMessage: {
    ...text.bodyMuted,
    textAlign: 'center',
  },
  emptyAction: {
    marginTop: spacing.md,
  },
});
