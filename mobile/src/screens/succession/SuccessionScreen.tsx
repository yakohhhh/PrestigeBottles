import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing, radius, shadows } from '../../design-system/tokens';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ScoreBar } from '../../components/ui/ScoreBar';
import { SectionHeader, Divider } from '../../components/ui/Layout';
import { useAppStore } from '../../store';
import { formatCurrency } from '../../utils/format';

const SUCCESSION_FEATURES = [
  {
    icon: 'file-text' as const,
    title: 'Rapport de succession certifie',
    description: 'Document PDF a valeur probante pour le notaire, avec estimation de liquidation au jour J.',
  },
  {
    icon: 'shield' as const,
    title: 'Conformite fiscale',
    description: 'Valorisation conforme aux referentiels de l\'administration fiscale pour le calcul des droits.',
  },
  {
    icon: 'pie-chart' as const,
    title: 'Repartition et lots',
    description: 'Proposition de repartition equitable entre heritiers basee sur la valorisation individuelle.',
  },
  {
    icon: 'clock' as const,
    title: 'Historique de valorisation',
    description: 'Evolution de la valeur du patrimoine vinicole sur les 5 dernieres annees.',
  },
];

type NavProps = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

export function SuccessionScreen({ navigation }: NavProps) {
  const portfolio = useAppStore((s) => s.portfolio);
  const user = useAppStore((s) => s.user);
  const isPremium = user.plan === 'premium' || user.plan === 'professional';

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Succession & Patrimoine</Text>
          <Text style={styles.subtitle}>
            Transmettez votre patrimoine vinicole en toute serenite
          </Text>
        </View>

        {!isPremium && (
          <Card variant="wine" style={styles.upgradeCard}>
            <View style={styles.upgradeIconRow}>
              <View style={styles.upgradeIconContainer}>
                <Feather name="star" size={20} color={colors.gold[600]} />
              </View>
              <Badge label="Premium" variant="gold" />
            </View>
            <Text style={styles.upgradeTitle}>Acces Premium requis</Text>
            <Text style={styles.upgradeDescription}>
              La generation de rapports de succession certifies est reservee aux abonnes Premium et Professional.
            </Text>
            <Button
              title="Passer a Premium -- 29 EUR/mois"
              variant="wine"
              fullWidth
              onPress={() => navigation.navigate('Profile')}
              style={styles.upgradeButton}
            />
          </Card>
        )}

        {/* Summary card */}
        <Card variant="elevated" style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.summaryLabel}>Patrimoine vinicole estime</Text>
              <Text style={styles.summaryValue}>{formatCurrency(portfolio.totalValue)}</Text>
            </View>
            <View style={styles.summaryRight}>
              <Text style={styles.summaryLabel}>Bouteilles</Text>
              <Text style={styles.summaryCount}>{portfolio.bottleCount}</Text>
            </View>
          </View>
          <Divider style={styles.summaryDivider} />
          <View style={styles.scoreRow}>
            <ScoreBar
              score={portfolio.confidenceScore}
              label="Score de confiance"
              color={colors.wine[700]}
              style={{ flex: 1 }}
            />
          </View>
        </Card>

        {/* Features */}
        <SectionHeader
          title="Services inclus"
          subtitle="Outils pour la transmission patrimoniale"
          style={styles.sectionHeader}
        />

        {SUCCESSION_FEATURES.map((feature, index) => (
          <View key={index} style={styles.featureRow}>
            <View style={styles.featureIconContainer}>
              <Feather name={feature.icon} size={18} color={colors.wine[700]} />
            </View>
            <View style={styles.featureContent}>
              <Text style={styles.featureTitle}>{feature.title}</Text>
              <Text style={styles.featureDescription}>{feature.description}</Text>
            </View>
          </View>
        ))}

        {/* Action */}
        {isPremium && (
          <View style={styles.actionSection}>
            <Button
              title="Generer le rapport de succession"
              variant="wine"
              size="lg"
              fullWidth
              icon={<Feather name="file-text" size={18} color={colors.white} />}
            />
            <Text style={styles.actionNote}>
              Le rapport sera genere a partir des valorisations en vigueur au {new Date().toLocaleDateString('fr-FR')}.
            </Text>
          </View>
        )}

        {/* Contact */}
        <Card variant="outlined" style={styles.contactCard}>
          <View style={styles.contactRow}>
            <Feather name="phone" size={18} color={colors.text.tertiary} />
            <View style={styles.contactContent}>
              <Text style={styles.contactTitle}>{"Besoin d'accompagnement ?"}</Text>
              <Text style={styles.contactDescription}>
                Notre equipe de conseillers patrimoniaux est a votre disposition pour vous accompagner dans vos demarches de succession.
              </Text>
            </View>
          </View>
          <TouchableOpacity style={styles.contactButton} activeOpacity={0.7}>
            <Text style={styles.contactButtonText}>Prendre rendez-vous</Text>
            <Feather name="arrow-right" size={14} color={colors.wine[700]} />
          </TouchableOpacity>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

export default SuccessionScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.secondary,
  },
  content: {
    paddingBottom: spacing.xxxl,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
    paddingBottom: spacing.md,
  },
  title: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h1,
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    marginTop: spacing.xxs,
  },
  upgradeCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.base,
  },
  upgradeIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  upgradeIconContainer: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.gold[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  upgradeTitle: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h3,
    color: colors.text.primary,
    marginBottom: spacing.xs,
  },
  upgradeDescription: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
    lineHeight: typography.sizes.bodySm * typography.lineHeights.relaxed,
    marginBottom: spacing.md,
  },
  upgradeButton: {
    marginTop: spacing.xs,
  },
  summaryCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.base,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  summaryLabel: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wider,
    marginBottom: spacing.xs,
  },
  summaryValue: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.h1,
    color: colors.text.primary,
  },
  summaryRight: {
    alignItems: 'flex-end',
  },
  summaryCount: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.h2,
    color: colors.wine[700],
  },
  summaryDivider: {
    marginVertical: spacing.md,
  },
  scoreRow: {
    flexDirection: 'row',
  },
  sectionHeader: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  featureRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.base,
    gap: spacing.md,
  },
  featureIconContainer: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.wine[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xxs,
  },
  featureContent: {
    flex: 1,
    gap: spacing.xxs,
  },
  featureTitle: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  featureDescription: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    lineHeight: typography.sizes.bodySm * typography.lineHeights.relaxed,
  },
  actionSection: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  actionNote: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
    textAlign: 'center',
  },
  contactCard: {
    marginHorizontal: spacing.lg,
    gap: spacing.md,
  },
  contactRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  contactContent: {
    flex: 1,
    gap: spacing.xxs,
  },
  contactTitle: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  contactDescription: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    lineHeight: typography.sizes.bodySm * typography.lineHeights.relaxed,
  },
  contactButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  contactButtonText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    color: colors.wine[700],
  },
});
