import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing, radius, shadows } from '../../design-system/tokens';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { ScoreBar } from '../../components/ui/ScoreBar';
import { Divider } from '../../components/ui/Layout';
import { useAppStore } from '../../store';
import { formatCurrency, formatPercentage, formatDate, getConfidenceLabel, getLiquidityLabel } from '../../utils/format';
import { regionLabel } from '../../../../backend/src/shared/regions';

type RouteNavProps = { navigation: { goBack: () => void }; route: { params: { bottleId: string } } };

export function BottleDetailScreen({ route, navigation }: RouteNavProps) {
  const bottleId = route.params?.bottleId;
  const bottles = useAppStore((s) => s.bottles);
  const bottle = bottles.find((b) => b.id === bottleId);

  if (!bottle) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.errorText}>Bouteille introuvable</Text>
        </View>
      </SafeAreaView>
    );
  }

  const totalValue = bottle.unitValue * bottle.quantity;
  const gainLoss = bottle.acquisitionPrice
    ? ((bottle.unitValue - bottle.acquisitionPrice) / bottle.acquisitionPrice) * 100
    : undefined;
  const isPositive = bottle.trend12m >= 0;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Feather name="arrow-left" size={22} color={colors.text.primary} />
          </TouchableOpacity>
          <View style={styles.headerContent}>
            <Text style={styles.title}>{bottle.name}</Text>
            <Text style={styles.subtitle}>
              {bottle.appellation} -- {regionLabel(bottle.region)}
            </Text>
          </View>
        </View>

        {/* Main value */}
        <Card variant="elevated" style={styles.valueCard}>
          <View style={styles.valueRow}>
            <View>
              <Text style={styles.valueLabel}>Valeur unitaire</Text>
              <Text style={styles.valueAmount}>{formatCurrency(bottle.unitValue)}</Text>
            </View>
            <View style={styles.valueRight}>
              <Text style={styles.valueLabel}>Valeur totale</Text>
              <Text style={styles.valueTotalAmount}>{formatCurrency(totalValue)}</Text>
            </View>
          </View>
          <Divider style={styles.divider} />
          <View style={styles.trendRow}>
            <View style={[styles.trendBadge, { backgroundColor: (isPositive ? colors.status.buy : colors.status.sell) + '12' }]}>
              <Feather
                name={isPositive ? 'trending-up' : 'trending-down'}
                size={14}
                color={isPositive ? colors.status.buy : colors.status.sell}
              />
              <Text style={[styles.trendText, { color: isPositive ? colors.status.buy : colors.status.sell }]}>
                {formatPercentage(bottle.trend12m)} sur 12 mois
              </Text>
            </View>
            {gainLoss !== undefined && (
              <Text style={styles.gainText}>
                Plus-value: {formatPercentage(gainLoss)}
              </Text>
            )}
          </View>
        </Card>

        {/* Info grid */}
        <Card header="Informations" style={styles.section}>
          <InfoRow label="Millesime" value={bottle.vintage.toString()} />
          <InfoRow label="Appellation" value={bottle.appellation} />
          <InfoRow label="Region" value={regionLabel(bottle.region)} />
          <InfoRow label="Quantite" value={`${bottle.quantity} bouteille${bottle.quantity > 1 ? 's' : ''}`} />
          {bottle.acquisitionDate && (
            <InfoRow label="Date d'acquisition" value={formatDate(bottle.acquisitionDate)} />
          )}
          {bottle.acquisitionPrice !== undefined && (
            <InfoRow label="Prix d'acquisition" value={formatCurrency(bottle.acquisitionPrice)} />
          )}
          <InfoRow
            label="Statut"
            value={
              <Badge
                label={
                  bottle.status === 'en_cave' ? 'En cave' :
                  bottle.status === 'en_vente' ? 'En vente' :
                  bottle.status === 'vendue' ? 'Vendue' : 'En attente'
                }
                variant={
                  bottle.status === 'en_cave' ? 'success' :
                  bottle.status === 'en_vente' ? 'gold' :
                  bottle.status === 'vendue' ? 'neutral' : 'wine'
                }
              />
            }
          />
        </Card>

        {/* Scores */}
        <Card header="Scores d'analyse" style={styles.section}>
          <ScoreBar
            score={bottle.confidenceScore}
            label={`Confiance -- ${getConfidenceLabel(bottle.confidenceScore)}`}
            color={colors.wine[700]}
            style={styles.scoreItem}
          />
          <ScoreBar
            score={bottle.liquidityScore}
            label={`Liquidite -- ${getLiquidityLabel(bottle.liquidityScore)}`}
            color={colors.gold[600]}
            style={styles.scoreItem}
          />
        </Card>

        {/* Actions */}
        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed]}
            android_ripple={{ color: colors.slate[300], borderless: false }}
          >
            <Feather name="file-text" size={18} color={colors.wine[700]} />
            <Text style={styles.actionText}>Generer un rapport</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed]}
            android_ripple={{ color: colors.slate[300], borderless: false }}
          >
            <Feather name="shopping-bag" size={18} color={colors.gold[600]} />
            <Text style={styles.actionText}>Mettre en vente</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value }: { label: string; value: string | React.ReactNode }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      {typeof value === 'string' ? (
        <Text style={styles.infoValue}>{value}</Text>
      ) : (
        value
      )}
    </View>
  );
}

export default BottleDetailScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.secondary,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.body,
    color: colors.text.tertiary,
  },
  content: {
    paddingBottom: spacing.xxxl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surface.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.xs,
    marginTop: spacing.xxs,
  },
  headerContent: {
    flex: 1,
    gap: spacing.xxs,
  },
  title: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h2,
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
  },
  valueCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.base,
  },
  valueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  valueLabel: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wider,
    marginBottom: spacing.xs,
  },
  valueAmount: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.h1,
    color: colors.text.primary,
  },
  valueRight: {
    alignItems: 'flex-end',
  },
  valueTotalAmount: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h2,
    color: colors.wine[700],
  },
  divider: {
    marginVertical: spacing.md,
  },
  trendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  trendText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
  },
  gainText: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
  },
  section: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.base,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
  },
  infoLabel: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
  },
  infoValue: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    color: colors.text.primary,
  },
  scoreItem: {
    marginTop: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.surface.primary,
    overflow: 'hidden',
  },
  actionPressed: {
    opacity: 0.78,
  },
  actionText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    color: colors.text.primary,
  },
});
