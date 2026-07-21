import React, { useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing, radius, shadows } from '../../design-system/tokens';
import { KPICard } from '../../components/ui/KPICard';
import { Card } from '../../components/ui/Card';
import { useAppStore } from '../../store';
import { formatCurrency, formatPercentage } from '../../utils/format';
import { SimplifiedModePopup } from '../../components/ui/SimplifiedModePopup';
import { useSimplifiedMode } from '../../hooks/useSimplifiedMode';

const REGION_BAR_COLORS: Record<string, string> = {
  Bordeaux: '#722F37',
  Bourgogne: '#A6873A',
  Champagne: '#B8963E',
  Rhone: '#6F7D4E',
  Loire: '#78716C',
};

const CHART_BAR_MAX_HEIGHT = 120;

type NavProps = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

function DashboardScreen({ navigation }: NavProps) {
  const user = useAppStore((s) => s.user);
  const portfolio = useAppStore((s) => s.portfolio);
  const bottles = useAppStore((s) => s.bottles);
  const { isSimplified } = useSimplifiedMode();

  // --- KPI computed values ---
  const totalValueChange = useMemo(() => {
    if (portfolio.previousTotalValue === 0) return 0;
    return (
      ((portfolio.totalValue - portfolio.previousTotalValue) /
        portfolio.previousTotalValue) *
      100
    );
  }, [portfolio.totalValue, portfolio.previousTotalValue]);

  // --- Valuation chart: last 6 months ---
  const chartData = useMemo(() => {
    const history = portfolio.valuationHistory;
    const slice = history.slice(-6);
    if (slice.length === 0) return [];
    const maxValue = Math.max(...slice.map((d) => d.value));
    const minValue = Math.min(...slice.map((d) => d.value));
    const range = maxValue - minValue || 1;
    return slice.map((entry) => {
      const monthLabel = entry.date.split('-')[1];
      const monthNames: Record<string, string> = {
        '01': 'Jan',
        '02': 'Fev',
        '03': 'Mar',
        '04': 'Avr',
        '05': 'Mai',
        '06': 'Jun',
        '07': 'Jul',
        '08': 'Aou',
        '09': 'Sep',
        '10': 'Oct',
        '11': 'Nov',
        '12': 'Dec',
      };
      return {
        label: monthNames[monthLabel] || monthLabel,
        heightRatio: 0.2 + 0.8 * ((entry.value - minValue) / range),
      };
    });
  }, [portfolio.valuationHistory]);
  //}, [portfolio.valuationHistory]);

  const latestValuation =
    portfolio.valuationHistory.length > 0
      ? portfolio.valuationHistory[portfolio.valuationHistory.length - 1].value
      : portfolio.totalValue;

  // --- Region distribution sorted descending ---
  const sortedRegions = useMemo(() => {
    return [...portfolio.regionDistribution].sort(
      (a, b) => b.percentage - a.percentage
    );
  }, [portfolio.regionDistribution]);

  // --- Top 3 bottles ---
  const topBottles = useMemo(() => {
    return bottles.slice(0, 3);
  }, [bottles]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <SimplifiedModePopup />
      {isSimplified ? (
        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.headerSection}>
            <Text style={[styles.greeting, { fontSize: typography.sizes.h1 }]}>Bonjour, {user.firstName} 👋</Text>
            <Text style={[styles.headerSubtitle, { fontSize: typography.sizes.body }]}>Voici votre cave</Text>
          </View>

          {/* Valeur + Bouteilles */}
          <View style={simplifiedStyles.bigCardRow}>
            <View style={[simplifiedStyles.bigCard, { borderLeftColor: colors.wine[700] }]}>
              <Text style={simplifiedStyles.bigCardLabel}>Valeur de votre cave</Text>
              <Text style={simplifiedStyles.bigCardValue}>{formatCurrency(portfolio.totalValue)}</Text>
            </View>
            <View style={[simplifiedStyles.bigCard, { borderLeftColor: colors.gold[600] }]}>
              <Text style={simplifiedStyles.bigCardLabel}>Nombre de bouteilles</Text>
              <Text style={simplifiedStyles.bigCardValue}>{portfolio.bottleCount}</Text>
            </View>
          </View>

          {/* Liste simple des bouteilles */}
          <View style={simplifiedStyles.section}>
            <Text style={simplifiedStyles.sectionTitle}>Vos bouteilles</Text>
            {bottles.slice(0, 5).map((bottle) => (
              <TouchableOpacity
                key={bottle.id}
                style={simplifiedStyles.bottleRow}
                onPress={() => navigation.navigate('BottleDetail', { bottleId: bottle.id })}
                activeOpacity={0.6}
              >
                <View style={simplifiedStyles.bottleIcon}>
                  <Feather name="circle" size={16} color={colors.wine[700]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={simplifiedStyles.bottleName} numberOfLines={1}>{bottle.name}</Text>
                  <Text style={simplifiedStyles.bottleYear}>{bottle.vintage}</Text>
                </View>
                <Text style={simplifiedStyles.bottlePrice}>{formatCurrency(bottle.unitValue)}</Text>
                <Feather name="chevron-right" size={18} color={colors.text.disabled} style={{ marginLeft: spacing.sm }} />
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={simplifiedStyles.seeAllBtn} onPress={() => navigation.navigate('Cave')} activeOpacity={0.7}>
              <Text style={simplifiedStyles.seeAllText}>Voir toutes mes bouteilles</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.bottomSpacer} />
        </ScrollView>
      ) : (
        <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ========== HEADER ========== */}
        <View style={styles.headerSection}>
          <Text style={styles.greeting}>Bonjour, {user.firstName}</Text>
          <Text style={styles.headerSubtitle}>
            {"Vue d'ensemble de votre patrimoine vinicole"}
          </Text>
        </View>

        {/* ========== KPI ROW ========== */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiRow}>
            <KPICard
              label="Valeur totale"
              value={formatCurrency(portfolio.totalValue)}
              change={totalValueChange}
              icon="trending-up"
              accentColor={colors.wine[700]}
            />
            <KPICard
              label="Bouteilles"
              value={portfolio.bottleCount.toString()}
              icon="package"
              accentColor={colors.gold[600]}
            />
          </View>
          <View style={styles.kpiRow}>
            <KPICard
              label="Score confiance"
              value={`${portfolio.confidenceScore}/100`}
              icon="shield"
              accentColor={colors.olive[500]}
            />
            <KPICard
              label="Liquidite"
              value={`${portfolio.liquidityScore}/100`}
              icon="droplet"
              accentColor={colors.status.info}
            />
          </View>
        </View>

        {/* ========== VALUATION CHART ========== */}
        <Card
          header="Evolution de la valorisation"
          variant="default"
          style={styles.sectionCard}
        >
          <Text style={styles.chartLatestValue}>
            {formatCurrency(latestValuation)}
          </Text>
          <Text style={styles.chartLatestLabel}>Valeur actuelle</Text>

          <View style={styles.chartContainer}>
            {chartData.map((bar, index) => (
              <View key={index} style={styles.chartBarColumn}>
                <View style={styles.chartBarWrapper}>
                  <View
                    style={[
                      styles.chartBar,
                      {
                        height: bar.heightRatio * CHART_BAR_MAX_HEIGHT,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.chartBarLabel}>{bar.label}</Text>
              </View>
            ))}
          </View>
        </Card>

        {/* ========== DISTRIBUTION BY REGION ========== */}
        <Card
          header="Repartition par region"
          variant="default"
          style={styles.sectionCard}
        >
          {sortedRegions.map((item, index) => {
            const barColor =
              REGION_BAR_COLORS[item.region] || colors.slate[500];
            return (
              <View
                key={item.region}
                style={[
                  styles.regionRow,
                  index < sortedRegions.length - 1 && styles.regionRowBorder,
                ]}
              >
                <View style={styles.regionHeader}>
                  <Text style={styles.regionName}>{item.region}</Text>
                  <Text style={styles.regionPercentage}>
                    {item.percentage}%
                  </Text>
                </View>
                <View style={styles.regionBarTrack}>
                  <View
                    style={[
                      styles.regionBarFill,
                      {
                        width: `${item.percentage}%`,
                        backgroundColor: barColor,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </Card>

        {/* ========== TOP BOTTLES ========== */}
        <Card
          header="Top bouteilles"
          headerRight={
            <TouchableOpacity
              onPress={() => navigation.navigate('Cave')}
              activeOpacity={0.6}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.seeAllText}>Voir tout</Text>
            </TouchableOpacity>
          }
          variant="default"
          style={styles.sectionCard}
        >
          {topBottles.map((bottle, index) => {
            const isPositive = bottle.trend12m >= 0;
            const trendColor = isPositive
              ? colors.status.buy
              : colors.status.sell;

            return (
              <TouchableOpacity
                key={bottle.id}
                style={[
                  styles.bottleRow,
                  index < topBottles.length - 1 && styles.bottleRowBorder,
                ]}
                onPress={() =>
                  navigation.navigate('BottleDetail', { bottleId: bottle.id })
                }
                activeOpacity={0.6}
              >
                <View style={styles.bottleInfo}>
                  <Text style={styles.bottleName} numberOfLines={1}>
                    {bottle.name}
                  </Text>
                  <Text style={styles.bottleVintage}>{bottle.vintage}</Text>
                </View>
                <View style={styles.bottleValues}>
                  <Text style={styles.bottlePrice}>
                    {formatCurrency(bottle.unitValue)}
                  </Text>
                  <View style={styles.bottleTrendRow}>
                    <Feather
                      name={isPositive ? 'arrow-up-right' : 'arrow-down-right'}
                      size={12}
                      color={trendColor}
                    />
                    <Text style={[styles.bottleTrendText, { color: trendColor }]}>
                      {formatPercentage(bottle.trend12m)}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </Card>

        {/* Bottom spacing */}
        <View style={styles.bottomSpacer} />
      </ScrollView>
      )}
    </SafeAreaView>
  );
}

export { DashboardScreen };
export default DashboardScreen;

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface.secondary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },

  // -- Header --
  headerSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.base,
  },
  greeting: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h2,
    color: colors.text.primary,
  },
  headerSubtitle: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    marginTop: spacing.xs,
  },

  // -- KPI Grid --
  kpiGrid: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },

  // -- Section Card common --
  sectionCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.xl,
  },

  // -- Chart --
  chartLatestValue: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.h1,
    color: colors.text.primary,
    letterSpacing: typography.letterSpacing.tight,
  },
  chartLatestLabel: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
    marginBottom: spacing.base,
  },
  chartContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: CHART_BAR_MAX_HEIGHT + spacing.xl,
    paddingTop: spacing.sm,
  },
  chartBarColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  chartBarWrapper: {
    width: '60%',
    alignItems: 'stretch',
    justifyContent: 'flex-end',
    backgroundColor: colors.wine[100],
    borderRadius: radius.xs,
    overflow: 'hidden',
  },
  chartBar: {
    backgroundColor: colors.wine[700],
    borderRadius: radius.xs,
    width: '100%',
  },
  chartBarLabel: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.micro,
    color: colors.text.tertiary,
    marginTop: spacing.xs,
    letterSpacing: typography.letterSpacing.wide,
    textTransform: 'uppercase',
  },

  // -- Region distribution --
  regionRow: {
    paddingVertical: spacing.md,
  },
  regionRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
  },
  regionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  regionName: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
  },
  regionPercentage: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h4,
    color: colors.text.primary,
  },
  regionBarTrack: {
    height: 6,
    backgroundColor: colors.slate[200],
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  regionBarFill: {
    height: '100%',
    borderRadius: radius.full,
  },

  // -- Top bottles --
  seeAllText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    color: colors.wine[700],
  },
  bottleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  bottleRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
  },
  bottleInfo: {
    flex: 1,
    marginRight: spacing.md,
    gap: spacing.xxs,
  },
  bottleName: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    color: colors.text.primary,
  },
  bottleVintage: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
  },
  bottleValues: {
    alignItems: 'flex-end',
    gap: spacing.xxs,
  },
  bottlePrice: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.bodySm,
    color: colors.text.primary,
  },
  bottleTrendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  bottleTrendText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.caption,
  },

  // -- Bottom --
  bottomSpacer: {
    height: spacing.xxl,
  },
});

const simplifiedStyles = StyleSheet.create({
  bigCardRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  bigCard: {
    backgroundColor: colors.surface.primary,
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderLeftWidth: 4,
    ...shadows.sm,
    marginBottom: spacing.md,
  },
  bigCardLabel: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.body,
    color: colors.text.secondary,
    marginBottom: spacing.sm,
  },
  bigCardValue: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.h1,
    color: colors.text.primary,
  },
  section: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadows.sm,
  },
  sectionTitle: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h3,
    color: colors.text.primary,
    marginBottom: spacing.lg,
  },
  bottleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
  },
  bottleIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.wine[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  bottleName: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  bottleYear: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    marginTop: spacing.xxs,
  },
  bottlePrice: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  seeAllBtn: {
    marginTop: spacing.lg,
    paddingVertical: spacing.md,
    alignItems: 'center',
    backgroundColor: colors.wine[50],
    borderRadius: radius.md,
  },
  seeAllText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.body,
    color: colors.wine[700],
  },
});
