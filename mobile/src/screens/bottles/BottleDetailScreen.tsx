import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, typography, spacing } from '../../design-system/tokens';
import { text, trendColor } from '../../design-system/helpers';
import { Screen, BackButton, SectionHeader, DataRow, EmptyState } from '../../components/ui/Layout';
import { KPICard, KPIRow } from '../../components/ui/KPICard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ScoreBar } from '../../components/ui/ScoreBar';
import { useAppStore } from '../../store';
import { formatCurrency, formatPercentage, formatDate, getConfidenceLabel, getLiquidityLabel } from '../../utils/format';
import { BottleStatus } from '../../types';
import { regionLabel } from '../../../../backend/src/shared/regions';

type RouteNavProps = { navigation: { goBack: () => void }; route: { params: { bottleId: string } } };

const STATUS: Record<BottleStatus, string> = {
  en_cave: 'En cave',
  en_vente: 'En vente',
  vendue: 'Vendue',
  en_attente: 'En attente',
};

export function BottleDetailScreen({ route, navigation }: RouteNavProps) {
  const insets = useSafeAreaInsets();
  const bottleId = route.params?.bottleId;
  const bottles = useAppStore((s) => s.bottles);
  const isSimplified = useAppStore((s) => s.isSimplified);
  const bottle = bottles.find((b) => b.id === bottleId);

  if (!bottle) {
    return (
      <Screen>
        <View style={styles.missingBack}>
          <BackButton onPress={() => navigation.goBack()} />
        </View>
        <EmptyState title="Bouteille introuvable" />
      </Screen>
    );
  }

  const totalValue = bottle.unitValue * bottle.quantity;
  const gainLoss = bottle.acquisitionPrice
    ? ((bottle.unitValue - bottle.acquisitionPrice) / bottle.acquisitionPrice) * 100
    : undefined;
  const quantityLabel = `${bottle.quantity} bouteille${bottle.quantity > 1 ? 's' : ''}`;

  return (
    <Screen bleed statusBar="light">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* ---- Hero ---- */}
        <View style={[styles.hero, { paddingTop: insets.top + spacing.base }]}>
          <View style={styles.heroBar}>
            <BackButton onDark onPress={() => navigation.goBack()} />
            <Badge label={STATUS[bottle.status]} onDark />
          </View>

          <Text style={[text.label, styles.heroEyebrow]}>
            {bottle.appellation} · {regionLabel(bottle.region)}
          </Text>
          <Text style={[text.title, styles.heroName, isSimplified && styles.heroNameLarge]}>{bottle.name}</Text>

          <Text style={[text.label, styles.heroLabel]}>Valeur unitaire</Text>
          <Text style={[text.hero, styles.heroFigure]} numberOfLines={1} adjustsFontSizeToFit>
            {formatCurrency(bottle.unitValue)}
          </Text>

          {isSimplified ? (
            <Text style={styles.simpleTotal}>
              {quantityLabel} · {formatCurrency(totalValue)}
            </Text>
          ) : (
            <KPIRow onDark style={styles.heroFigures}>
              <KPICard onDark label={`Total ×${bottle.quantity}`} value={formatCurrency(totalValue)} />
              <KPICard onDark label="12 mois" value={formatPercentage(bottle.trend12m)} />
              <KPICard onDark label="Plus-value" value={gainLoss !== undefined ? formatPercentage(gainLoss) : '—'} />
            </KPIRow>
          )}
        </View>

        {/* ---- Papier ---- */}
        <View style={styles.body}>
          {isSimplified ? (
            <View>
              <SectionHeader title="En bref" large />
              <DataRow large first label="Millésime" value={bottle.vintage.toString()} />
              <DataRow large label="Appellation" value={bottle.appellation} />
              <DataRow large label="Quantité" value={quantityLabel} />
              <DataRow large label="Valeur totale" value={formatCurrency(totalValue)} />
            </View>
          ) : (
            <>
              <View>
                <SectionHeader title="Estimation" subtitle="Précédente → actuelle" />
                <View style={styles.range}>
                  <Text style={[styles.rangeValue, styles.rangePrevious]}>{formatCurrency(bottle.previousValue)}</Text>
                  <View style={styles.rangeTrack}>
                    <View style={[styles.rangeDot, styles.rangeDotStart]} />
                    <View style={[styles.rangeDot, styles.rangeDotEnd]} />
                  </View>
                  <Text style={styles.rangeValue}>{formatCurrency(bottle.unitValue)}</Text>
                  <Text style={[styles.rangeDelta, { color: trendColor(bottle.unitValue - bottle.previousValue) }]}>
                    {formatPercentage(
                      bottle.previousValue ? ((bottle.unitValue - bottle.previousValue) / bottle.previousValue) * 100 : 0
                    )}
                  </Text>
                </View>
              </View>

              <View>
                <SectionHeader title="Scores" />
                <ScoreBar
                  score={bottle.confidenceScore}
                  label="Confiance"
                  hint={getConfidenceLabel(bottle.confidenceScore)}
                  style={styles.score}
                />
                <ScoreBar
                  score={bottle.liquidityScore}
                  label="Liquidité"
                  hint={getLiquidityLabel(bottle.liquidityScore)}
                  color={colors.ink}
                  style={styles.score}
                />
              </View>

              <View>
                <SectionHeader title="Ventes comparables" subtitle="0 vente" />
                <View style={styles.insufficient}>
                  <Badge label="Données insuffisantes" variant="neutral" />
                  <Text style={[text.bodyMuted, styles.insufficientText]}>Trois ventes conclues requises.</Text>
                </View>
              </View>

              <View>
                <SectionHeader title="Fiche" />
                <DataRow first label="Millésime" value={bottle.vintage.toString()} />
                <DataRow label="Appellation" value={bottle.appellation} />
                <DataRow label="Région" value={regionLabel(bottle.region)} />
                <DataRow label="Quantité" value={quantityLabel} />
                {bottle.acquisitionDate && <DataRow label="Acquise le" value={formatDate(bottle.acquisitionDate)} />}
                {bottle.acquisitionPrice !== undefined && (
                  <DataRow label="Prix d’acquisition" value={formatCurrency(bottle.acquisitionPrice)} />
                )}
              </View>
            </>
          )}

          <View style={styles.actions}>
            <Button
              title="Générer un rapport"
              size={isSimplified ? 'lg' : 'md'}
              fullWidth
              icon={<Feather name="file-text" size={16} color={colors.paper} />}
            />
            <Button
              title="Mettre en vente"
              variant="outline"
              size={isSimplified ? 'lg' : 'md'}
              fullWidth
              icon={<Feather name="tag" size={16} color={colors.ink} />}
            />
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

export default BottleDetailScreen;

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.huge,
  },
  missingBack: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },

  hero: {
    backgroundColor: colors.night,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  heroBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  heroEyebrow: {
    color: colors.gold,
  },
  heroName: {
    color: colors.onDark,
    marginTop: spacing.xs + 2,
  },
  heroNameLarge: {
    fontSize: 36,
    lineHeight: 42,
  },
  heroLabel: {
    color: colors.onDarkMuted,
    marginTop: spacing.xl,
  },
  heroFigure: {
    color: colors.onDark,
    marginTop: spacing.xs,
  },
  heroFigures: {
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.lineDark,
  },
  simpleTotal: {
    fontFamily: text.figure.fontFamily,
    fontSize: 20,
    lineHeight: 28,
    color: colors.onDark,
    marginTop: spacing.sm,
  },

  body: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.xxl,
  },

  range: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.base,
    paddingBottom: spacing.sm,
  },
  rangeValue: {
    ...text.figure,
  },
  rangePrevious: {
    color: colors.slate,
  },
  rangeDelta: {
    fontFamily: typography.families.mono,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  rangeTrack: {
    flex: 1,
    height: 1,
    backgroundColor: colors.ink,
    justifyContent: 'center',
  },
  rangeDot: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  rangeDotStart: {
    left: 0,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  rangeDotEnd: {
    right: 0,
    backgroundColor: colors.wine,
  },

  score: {
    paddingTop: spacing.base,
  },
  insufficient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.base,
  },
  insufficientText: {
    flex: 1,
  },
  actions: {
    gap: spacing.md,
  },
});
