import React from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, Alert } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing, radius } from '../../design-system/tokens';
import { text } from '../../design-system/helpers';
import { Screen, SectionHeader } from '../../components/ui/Layout';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useAppStore } from '../../store';
import { useSimplifiedMode } from '../../hooks/useSimplifiedMode';

// Source : docs/offres.md.
const PLAN_OPTIONS = [
  {
    key: 'decouverte' as const,
    label: 'Découverte',
    price: '0 €',
    features: ['15 bouteilles', '1 cave', 'Fourchette de prix'],
  },
  {
    key: 'patrimoine' as const,
    label: 'Patrimoine',
    price: '59 € / an',
    features: ['Bouteilles illimitées', '1 cave', 'Score de confiance', 'Recommandations'],
  },
  {
    key: 'expert' as const,
    label: 'Expert',
    price: '149 € / an',
    features: ['Tout Patrimoine', 'Plusieurs caves', 'Historique de valeur', 'Alertes avancées', 'Export Excel / CSV'],
  },
];

const USER_TYPES = [
  { key: 'particulier' as const, label: 'Particulier', icon: 'user' as const },
  { key: 'gestionnaire' as const, label: 'Gestionnaire', icon: 'bar-chart' as const },
];

const PLAN_LABEL = { decouverte: 'Découverte', patrimoine: 'Patrimoine', expert: 'Expert' } as const;

type NavProps = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

export function ProfileScreen({ navigation }: NavProps) {
  const user = useAppStore((s) => s.user);
  const updateUser = useAppStore((s) => s.updateUser);
  const { isSimplified, enable, disable } = useSimplifiedMode();

  const handleLogout = () => {
    Alert.alert('Déconnexion', 'Cette fonctionnalité sera disponible prochainement.', [
      { text: 'Compris', style: 'default' },
    ]);
  };

  const identity = (large: boolean) => (
    <View style={styles.identity}>
      <View style={[styles.avatar, large && styles.avatarLarge]}>
        <Text style={[styles.avatarText, large && styles.avatarTextLarge]}>
          {user.firstName[0]}
          {user.lastName[0]}
        </Text>
      </View>
      <View style={styles.identityText}>
        <Text style={[text.title, styles.name, large && styles.nameLarge]} accessibilityRole="header">
          {user.firstName} {user.lastName}
        </Text>
        <Text style={[styles.email, large && styles.emailLarge]} numberOfLines={1}>
          {user.email}
        </Text>
      </View>
    </View>
  );

  // ---- Mode simplifié : identité, offre, deux actions. ----
  if (isSimplified) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={[text.label, styles.eyebrow]}>Profil</Text>
          {identity(true)}
          <Text style={styles.simplePlan}>Offre {PLAN_LABEL[user.plan]}</Text>

          <View style={styles.simpleActions}>
            <Button
              title="Passer en mode complet"
              size="lg"
              fullWidth
              onPress={async () => {
                await disable();
                navigation.navigate('DashboardTab');
              }}
            />
            <Button title="Se déconnecter" variant="outline" size="lg" fullWidth onPress={handleLogout} />
          </View>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[text.label, styles.eyebrow]}>Profil</Text>
        {identity(false)}
        <View style={styles.badgeRow}>
          <Badge label={PLAN_LABEL[user.plan]} variant={user.plan === 'decouverte' ? 'neutral' : 'wine'} />
          <Badge label={USER_TYPES.find((t) => t.key === user.userType)?.label ?? user.userType} />
          {user.company && <Text style={[text.label, styles.company]} numberOfLines={1}>{user.company}</Text>}
        </View>

        {/* ---- Type de compte ---- */}
        <View style={styles.block}>
          <SectionHeader title="Type de compte" />
          <View style={styles.segments}>
            {USER_TYPES.map((type) => {
              const active = user.userType === type.key;
              return (
                <Pressable
                  key={type.key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  style={[styles.segment, active && styles.segmentActive]}
                  onPress={() => updateUser({ userType: type.key })}
                >
                  <Feather name={type.icon} size={16} color={active ? colors.paper : colors.slate} />
                  <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]} numberOfLines={1}>
                    {type.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* ---- Offres ---- */}
        <View style={styles.block}>
          <SectionHeader title="Abonnement" />
          {PLAN_OPTIONS.map((plan, index) => {
            const isActive = user.plan === plan.key;
            return (
              <View key={plan.key} style={[styles.plan, index > 0 && styles.rowBorder]}>
                <View style={styles.planHeader}>
                  <View style={styles.planTitle}>
                    <Text style={text.rowTitle}>{plan.label}</Text>
                    {isActive && <Badge label="Actif" variant="success" />}
                  </View>
                  <Text style={styles.planPrice}>{plan.price}</Text>
                </View>
                <Text style={styles.planFeatures}>{plan.features.join(' · ')}</Text>
              </View>
            );
          })}
        </View>

        {/* ---- Affichage ---- */}
        <View style={styles.block}>
          <SectionHeader title="Affichage" />
          <View style={styles.simplified}>
            <View style={styles.simplifiedText}>
              <Text style={styles.simplifiedLabel}>Mode simplifié</Text>
              <Text style={text.label}>Grands caractères · l’essentiel</Text>
            </View>
            <Button
              title="Activer"
              variant="outline"
              size="sm"
              accessibilityLabel="Activer le mode simplifié"
              onPress={async () => {
                await enable();
                navigation.navigate('DashboardTab');
              }}
            />
          </View>
        </View>

        <View style={styles.logout}>
          <Button
            title="Se déconnecter"
            variant="outline"
            fullWidth
            onPress={handleLogout}
            icon={<Feather name="log-out" size={16} color={colors.ink} />}
          />
          <Text style={[text.label, styles.version]}>Prestige Bottles · v1.0.0</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

export default ProfileScreen;

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.huge,
  },
  eyebrow: {
    marginBottom: spacing.base,
  },

  // Identité
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.night,
    borderWidth: 1,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLarge: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  avatarText: {
    fontFamily: typography.families.display,
    fontSize: 20,
    color: colors.gold,
  },
  avatarTextLarge: {
    fontSize: 26,
  },
  identityText: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 26,
    lineHeight: 32,
  },
  nameLarge: {
    fontSize: 30,
    lineHeight: 36,
  },
  email: {
    fontFamily: typography.families.mono,
    fontSize: 12,
    lineHeight: 18,
    color: colors.slate,
  },
  emailLarge: {
    fontFamily: typography.families.sans,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.base,
  },
  company: {
    flex: 1,
    textAlign: 'right',
  },

  block: {
    marginTop: spacing.xxl,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },

  // Type de compte
  segments: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.base,
  },
  segment: {
    flex: 1,
    height: 64,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    backgroundColor: colors.paperHi,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  segmentActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  segmentLabel: {
    fontFamily: typography.families.sansMedium,
    fontSize: 13,
    color: colors.slate,
  },
  segmentLabelActive: {
    color: colors.paper,
  },

  // Offres
  plan: {
    paddingVertical: spacing.base,
    gap: spacing.xs + 2,
  },
  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  planTitle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  planPrice: {
    ...text.number,
    fontSize: 17,
    lineHeight: 22,
  },
  planFeatures: {
    ...text.bodyMuted,
    fontSize: 13,
    lineHeight: 19,
  },

  // Mode simplifié
  simplified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    paddingTop: spacing.base,
  },
  simplifiedText: {
    flex: 1,
    gap: 2,
  },
  simplifiedLabel: {
    fontFamily: typography.families.sansMedium,
    fontSize: 15,
    color: colors.ink,
  },
  simplePlan: {
    fontFamily: typography.families.sansMedium,
    fontSize: 19,
    lineHeight: 26,
    color: colors.ink,
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.ink,
  },
  simpleActions: {
    marginTop: spacing.xxl,
    gap: spacing.md,
  },

  logout: {
    marginTop: spacing.xxl,
    gap: spacing.base,
  },
  version: {
    textAlign: 'center',
  },
});
