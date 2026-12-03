import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, spacing, radius } from '../../design-system/tokens';
import { text } from '../../design-system/helpers';
import { Screen, ScreenHeader, SectionHeader, NavRow } from '../../components/ui/Layout';
import { KPICard, KPIRow } from '../../components/ui/KPICard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ScoreBar } from '../../components/ui/ScoreBar';
import { useAppStore } from '../../store';
import { formatCurrency } from '../../utils/format';

const SUCCESSION_FEATURES: { icon: keyof typeof Feather.glyphMap; title: string; detail: string }[] = [
  { icon: 'file-text', title: 'Rapport de succession', detail: 'Horodaté, sourcé' },
  { icon: 'pie-chart', title: 'Répartition en lots', detail: 'Par héritier' },
  { icon: 'clock', title: 'Historique de valorisation', detail: 'Mois par mois' },
  { icon: 'shield', title: 'Score de confiance', detail: 'Par bouteille' },
];

type NavProps = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

export function SuccessionScreen({ navigation }: NavProps) {
  const portfolio = useAppStore((s) => s.portfolio);
  const user = useAppStore((s) => s.user);
  const isPremium = user.plan === 'premium' || user.plan === 'professional';
  const today = new Date().toLocaleDateString('fr-FR');

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          eyebrow="Transmettre"
          title="Succession"
          onBack={() => navigation.goBack()}
          style={styles.header}
        />

        {/* ---- Le patrimoine, dans le noir ---- */}
        <View style={styles.panel}>
          <View style={styles.panelTop}>
            <Text style={[text.label, styles.gold]}>Patrimoine estimé</Text>
            <Text style={[text.label, styles.muted]}>Exemple illustratif</Text>
          </View>
          <Text style={[text.hero, styles.panelFigure]} numberOfLines={1} adjustsFontSizeToFit>
            {formatCurrency(portfolio.totalValue)}
          </Text>
          <KPIRow onDark style={styles.panelFigures}>
            <KPICard onDark label="Bouteilles" value={portfolio.bottleCount.toString()} />
            <KPICard onDark label="Liquidité" value={`${portfolio.liquidityScore} /100`} />
            <KPICard onDark label="Régions" value={portfolio.regionDistribution.length.toString()} />
          </KPIRow>
          <ScoreBar onDark score={portfolio.confidenceScore} label="Confiance" style={styles.panelScore} />
        </View>

        {!isPremium && (
          <View style={styles.upgrade}>
            <View style={styles.upgradeHeader}>
              <Text style={text.cardTitle}>Réservé à l’offre Premium</Text>
              <Badge label="Premium" variant="gold" />
            </View>
            <Button
              title="Passer à Premium · 29 € / mois"
              variant="wine"
              fullWidth
              onPress={() => navigation.navigate('ProfileTab')}
            />
          </View>
        )}

        {isPremium && (
          <View style={styles.action}>
            <Button
              title="Générer le rapport"
              variant="wine"
              fullWidth
              icon={<Feather name="file-text" size={16} color={colors.paper} />}
            />
            <Text style={[text.label, styles.centered]}>Valorisations au {today}</Text>
          </View>
        )}

        <View style={styles.block}>
          <SectionHeader title="Inclus" />
          {SUCCESSION_FEATURES.map((feature, index) => (
            <View key={feature.title} style={[styles.featureRow, index > 0 && styles.rowBorder]}>
              <Feather name={feature.icon} size={16} color={colors.wine} />
              <Text style={styles.featureTitle} numberOfLines={1}>
                {feature.title}
              </Text>
              <Text style={text.label}>{feature.detail}</Text>
            </View>
          ))}
        </View>

        <View style={styles.block}>
          <SectionHeader title="Être accompagné" />
          <NavRow first icon="phone" label="Prendre rendez-vous" />
        </View>
      </ScrollView>
    </Screen>
  );
}

export default SuccessionScreen;

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.huge,
  },
  header: {
    paddingHorizontal: 0,
  },

  panel: {
    backgroundColor: colors.oxblood,
    borderRadius: radius.md,
    padding: spacing.lg,
    marginTop: spacing.xs,
  },
  panelTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  gold: {
    color: colors.gold,
  },
  muted: {
    color: colors.onDarkMuted,
  },
  panelFigure: {
    color: colors.onDark,
    marginTop: spacing.sm,
  },
  panelFigures: {
    marginTop: spacing.lg,
    paddingTop: spacing.base,
    borderTopWidth: 1,
    borderTopColor: colors.lineDark,
  },
  panelScore: {
    marginTop: spacing.lg,
  },

  upgrade: {
    marginTop: spacing.lg,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.paperHi,
    gap: spacing.base,
  },
  upgradeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  action: {
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  centered: {
    textAlign: 'center',
  },

  block: {
    marginTop: spacing.xxl,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
  },
  featureTitle: {
    ...text.body,
    flex: 1,
    fontSize: 15,
  },
});
