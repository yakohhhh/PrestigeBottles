import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing, radius } from '../../design-system/tokens';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Divider } from '../../components/ui/Layout';
import { useAppStore } from '../../store';
import { useSimplifiedMode } from '../../hooks/useSimplifiedMode';

const PLAN_OPTIONS = [
  {
    key: 'free' as const,
    label: 'Gratuit',
    price: '0',
    features: ['5 bouteilles max', 'Score de confiance', 'Vue marche'],
  },
  {
    key: 'premium' as const,
    label: 'Premium',
    price: '29',
    features: [
      'Bouteilles illimitees',
      'Rapports PDF certifies',
      'Score de liquidite',
      'Marketplace',
      'Support prioritaire',
    ],
  },
  {
    key: 'professional' as const,
    label: 'Professional',
    price: '89',
    features: [
      'Tout Premium',
      'Mode B2B Notaire',
      'Multi-clients',
      'API acces',
      'Account manager dedie',
    ],
  },
];

const USER_TYPES = [
  { key: 'particulier' as const, label: 'Particulier', icon: 'user' as const },
  { key: 'notaire' as const, label: 'Notaire', icon: 'briefcase' as const },
  { key: 'gestionnaire' as const, label: 'Gestionnaire', icon: 'bar-chart' as const },
];

type NavProps = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

export function ProfileScreen({ navigation }: NavProps) {
  const user = useAppStore((s) => s.user);
  const updateUser = useAppStore((s) => s.updateUser);
  const { isSimplified, enable, disable } = useSimplifiedMode();

  const handleLogout = () => {
    Alert.alert(
      'Deconnexion',
      'Cette fonctionnalite sera disponible prochainement.',
      [{ text: 'Compris', style: 'default' }]
    );
  };

  if (isSimplified) {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={[styles.content, { alignItems: 'center', paddingTop: spacing.xxl }]} showsVerticalScrollIndicator={false}>
          <View style={styles.avatarContainer}>
            <Text style={styles.avatarText}>{user.firstName[0]}{user.lastName[0]}</Text>
          </View>
          <Text style={[styles.userName, { fontSize: typography.sizes.h2, marginTop: spacing.lg }]}>{user.firstName} {user.lastName}</Text>
          <Text style={[styles.userEmail, { fontSize: typography.sizes.body, marginBottom: spacing.xl }]}>{user.email}</Text>
          <Badge
            label={user.plan === 'free' ? 'Abonnement Gratuit' : user.plan === 'premium' ? 'Abonnement Premium' : 'Abonnement Professional'}
            variant={user.plan === 'free' ? 'neutral' : user.plan === 'premium' ? 'gold' : 'wine'}
          />

          <View style={{ width: '100%', marginTop: spacing.xxl, gap: spacing.md }}>
            <Button
              title="Passer en mode complet"
              variant="outline"
              fullWidth
              onPress={async () => { await disable(); navigation.navigate('DashboardTab'); }}
            />
            <Button
              title="Se déconnecter"
              variant="ghost"
              fullWidth
              onPress={handleLogout}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Profile header */}
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            <Text style={styles.avatarText}>
              {user.firstName[0]}{user.lastName[0]}
            </Text>
          </View>
          <Text style={styles.userName}>{user.firstName} {user.lastName}</Text>
          <Text style={styles.userEmail}>{user.email}</Text>
          <View style={styles.badgeRow}>
            <Badge
              label={user.plan === 'free' ? 'Gratuit' : user.plan === 'premium' ? 'Premium' : 'Professional'}
              variant={user.plan === 'free' ? 'neutral' : user.plan === 'premium' ? 'gold' : 'wine'}
            />
            <Badge
              label={USER_TYPES.find((t) => t.key === user.userType)?.label ?? user.userType}
              variant="default"
            />
          </View>
        </View>

        {/* User type */}
        <Card header="Type de compte" style={styles.section}>
          {USER_TYPES.map((type) => (
            <TouchableOpacity
              key={type.key}
              style={[
                styles.typeRow,
                user.userType === type.key && styles.typeRowActive,
              ]}
              activeOpacity={0.6}
              onPress={() => updateUser({ userType: type.key })}
            >
              <View style={[
                styles.typeIconContainer,
                user.userType === type.key && styles.typeIconContainerActive,
              ]}>
                <Feather
                  name={type.icon}
                  size={16}
                  color={user.userType === type.key ? colors.wine[700] : colors.text.tertiary}
                />
              </View>
              <Text style={[
                styles.typeLabel,
                user.userType === type.key && styles.typeLabelActive,
              ]}>
                {type.label}
              </Text>
              {user.userType === type.key && (
                <Feather name="check" size={16} color={colors.wine[700]} />
              )}
            </TouchableOpacity>
          ))}
        </Card>

        {/* Plans */}
        <Card header="Abonnement" style={styles.section}>
          {PLAN_OPTIONS.map((plan, index) => {
            const isActive = user.plan === plan.key;
            return (
              <React.Fragment key={plan.key}>
                <View style={[styles.planRow, isActive && styles.planRowActive]}>
                  <View style={styles.planHeader}>
                    <View>
                      <Text style={styles.planLabel}>{plan.label}</Text>
                      <Text style={styles.planPrice}>
                        {plan.price} EUR<Text style={styles.planPeriod}>/mois</Text>
                      </Text>
                    </View>
                    {isActive && <Badge label="Actif" variant="success" />}
                  </View>
                  <View style={styles.planFeatures}>
                    {plan.features.map((f) => (
                      <View key={f} style={styles.featureRow}>
                        <Feather name="check" size={12} color={colors.olive[500]} />
                        <Text style={styles.featureText}>{f}</Text>
                      </View>
                    ))}
                  </View>
                  {!isActive && (
                    <Button
                      title={`Passer a ${plan.label}`}
                      variant="outline"
                      size="sm"
                      fullWidth
                    />
                  )}
                </View>
                {index < PLAN_OPTIONS.length - 1 && <Divider />}
              </React.Fragment>
            );
          })}
        </Card>

        {/* Settings links */}
        <Card style={styles.section}>
          <SettingsRow icon="bell" label="Notifications" />
          <Divider />
          <SettingsRow icon="lock" label="Securite" />
          <Divider />
          <SettingsRow icon="file-text" label="Conditions d'utilisation" />
          <Divider />
          <SettingsRow icon="help-circle" label="Centre d'aide" />
        </Card>

        {/* Mode simplifié */}
        <Card style={styles.section}>
          <View style={styles.simplifiedRow}>
            <View style={styles.simplifiedIcon}>
              <Feather name="smartphone" size={16} color={colors.wine[700]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.simplifiedLabel}>Mode simplifié</Text>
              <Text style={styles.simplifiedSub}>Interface épurée pour une navigation plus simple</Text>
            </View>
          </View>
          <Button
            title="Activer le mode simplifié"
            variant="outline"
            fullWidth
            onPress={async () => { await enable(); navigation.navigate('DashboardTab'); }}
          />
        </Card>

        {/* Logout */}
        <View style={styles.logoutSection}>
          <Button
            title="Se deconnecter"
            variant="outline"
            fullWidth
            onPress={handleLogout}
            icon={<Feather name="log-out" size={16} color={colors.text.secondary} />}
          />
          <Text style={styles.versionText}>Prestige Bottles v1.0.0</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SettingsRow({ icon, label }: { icon: keyof typeof Feather.glyphMap; label: string }) {
  return (
    <TouchableOpacity style={styles.settingsRow} activeOpacity={0.6}>
      <View style={styles.settingsIconContainer}>
        <Feather name={icon} size={16} color={colors.text.tertiary} />
      </View>
      <Text style={styles.settingsLabel}>{label}</Text>
      <Feather name="chevron-right" size={16} color={colors.text.disabled} />
    </TouchableOpacity>
  );
}

export default ProfileScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.secondary,
  },
  content: {
    paddingBottom: spacing.xxxl,
  },
  header: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  avatarContainer: {
    width: 72,
    height: 72,
    borderRadius: radius.full,
    backgroundColor: colors.wine[700],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  avatarText: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h1,
    color: colors.white,
  },
  userName: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h2,
    color: colors.text.primary,
  },
  userEmail: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  section: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.base,
  },
  typeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  typeRowActive: {
    backgroundColor: colors.wine[50],
  },
  typeIconContainer: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.slate[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeIconContainerActive: {
    backgroundColor: colors.wine[100],
  },
  typeLabel: {
    flex: 1,
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.body,
    color: colors.text.secondary,
  },
  typeLabelActive: {
    color: colors.text.primary,
  },
  planRow: {
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  planRowActive: {
    backgroundColor: colors.wine[50],
    marginHorizontal: -spacing.base,
    paddingHorizontal: spacing.base,
    borderRadius: radius.md,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  planLabel: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h4,
    color: colors.text.primary,
  },
  planPrice: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.h2,
    color: colors.text.primary,
    marginTop: spacing.xxs,
  },
  planPeriod: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
  },
  planFeatures: {
    gap: spacing.xs,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  featureText: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  settingsIconContainer: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.slate[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsLabel: {
    flex: 1,
    fontFamily: typography.families.body,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  logoutSection: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
    gap: spacing.md,
    alignItems: 'center',
  },
  versionText: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.disabled,
  },
  simplifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  simplifiedIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.wine[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  simplifiedLabel: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  simplifiedSub: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    marginTop: spacing.xxs,
  },
});
