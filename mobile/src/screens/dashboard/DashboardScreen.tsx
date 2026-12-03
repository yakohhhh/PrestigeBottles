import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, tint, typography, spacing, radius } from '../../design-system/tokens';
import { text, trendColor } from '../../design-system/helpers';
import { Screen, SectionHeader, LabelLink, NavRow } from '../../components/ui/Layout';
import { KPICard, KPIRow } from '../../components/ui/KPICard';
import { BottleRow } from '../../components/ui/BottleRow';
import { Button } from '../../components/ui/Button';
import { SimplifiedModePopup } from '../../components/ui/SimplifiedModePopup';
import { useAppStore } from '../../store';
import { formatCurrency, formatNumber, formatPercentage } from '../../utils/format';
import { useSimplifiedMode } from '../../hooks/useSimplifiedMode';
import { regionLabel } from '../../../../backend/src/shared/regions';

const CHART_HEIGHT = 112;
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « 2025-06 » → « juin 25 ». */
function monthLabel(date: string): string {
  const [year, month] = date.split('-');
  return `${MONTHS[Number(month) - 1] ?? month} ${year.slice(2)}`;
}

/** 34 680 → « 34,7 k€ » : forme courte pour les colonnes étroites. */
function formatCompact(value: number): string {
  return value >= 1000 ? `${formatNumber(value / 1000, 1)} k€` : formatCurrency(value);
}

// ---------------------------------------------------------------------------
// Courbe de valorisation (react-native-svg)
// ---------------------------------------------------------------------------

function ValueChart({ history }: { history: { date: string; value: number }[] }) {
  const [width, setWidth] = useState(0);

  const geometry = useMemo(() => {
    if (width === 0 || history.length < 2) return null;
    const values = history.map((d) => d.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const padY = 8;
    const points = history.map((d, i) => ({
      x: (i / (history.length - 1)) * (width - 6) + 1,
      y: padY + (1 - (d.value - min) / range) * (CHART_HEIGHT - padY * 2),
    }));
    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const last = points[points.length - 1];
    const area = `${line} L${last.x.toFixed(1)} ${CHART_HEIGHT} L${points[0].x.toFixed(1)} ${CHART_HEIGHT} Z`;
    return { line, area, last, top: padY, bottom: CHART_HEIGHT - padY };
  }, [history, width]);

  if (history.length < 2) {
    return <Text style={text.label}>Données insuffisantes</Text>;
  }

  const first = history[0];
  const last = history[history.length - 1];

  return (
    <View>
      <View style={styles.chartScale}>
        <Text style={text.label}>{formatCurrency(first.value)}</Text>
        <Text style={[text.label, styles.chartScaleEnd]}>{formatCurrency(last.value)}</Text>
      </View>
      <View style={styles.chart} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {geometry && (
          <Svg width={width} height={CHART_HEIGHT}>
            <Line x1={0} y1={geometry.top} x2={width} y2={geometry.top} stroke={colors.line} strokeWidth={1} strokeDasharray="2 4" />
            <Line x1={0} y1={geometry.bottom} x2={width} y2={geometry.bottom} stroke={colors.line} strokeWidth={1} strokeDasharray="2 4" />
            <Path d={geometry.area} fill={tint(colors.wine, 0.07)} />
            <Path d={geometry.line} fill="none" stroke={colors.wine} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={geometry.last.x} cy={geometry.last.y} r={3.5} fill={colors.wine} />
          </Svg>
        )}
      </View>
      <View style={styles.chartScale}>
        <Text style={text.label}>{monthLabel(first.date)}</Text>
        <Text style={text.label}>{monthLabel(last.date)}</Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Écran
// ---------------------------------------------------------------------------

type NavProps = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

function DashboardScreen({ navigation }: NavProps) {
  const insets = useSafeAreaInsets();
  const user = useAppStore((s) => s.user);
  const portfolio = useAppStore((s) => s.portfolio);
  const bottles = useAppStore((s) => s.bottles);
  const { isSimplified } = useSimplifiedMode();

  const totalValueChange = useMemo(() => {
    if (portfolio.previousTotalValue === 0) return 0;
    return ((portfolio.totalValue - portfolio.previousTotalValue) / portfolio.previousTotalValue) * 100;
  }, [portfolio.totalValue, portfolio.previousTotalValue]);

  // Fourchette : plus bas et plus haut de l'historique de valorisation.
  const valueRange = useMemo(() => {
    const values = portfolio.valuationHistory.map((d) => d.value);
    if (values.length === 0) return null;
    return { min: Math.min(...values), max: Math.max(...values) };
  }, [portfolio.valuationHistory]);

  const sortedRegions = useMemo(
    () => [...portfolio.regionDistribution].sort((a, b) => b.percentage - a.percentage),
    [portfolio.regionDistribution]
  );

  const topBottles = useMemo(() => bottles.slice(0, 3), [bottles]);

  const openBottle = (bottleId: string) => navigation.navigate('BottleDetail', { bottleId });
  const openCave = () => navigation.navigate('CaveTab');

  // ---- Mode simplifié : la valeur, le nombre de bouteilles, cinq lignes. ----
  if (isSimplified) {
    return (
      <Screen bleed statusBar="light">
        <SimplifiedModePopup />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={[styles.hero, { paddingTop: insets.top + spacing.xl }]}>
            <Text style={[text.label, styles.simpleEyebrow]}>Bonjour, {user.firstName}</Text>
            <Text style={styles.simpleHeroLabel}>Votre cave vaut</Text>
            <Text style={[text.hero, styles.heroFigure]} numberOfLines={1} adjustsFontSizeToFit>
              {formatCurrency(portfolio.totalValue)}
            </Text>
            <Text style={styles.simpleHeroCount}>{portfolio.bottleCount} bouteilles</Text>
          </View>

          <View style={styles.body}>
            <View>
              <SectionHeader title="Vos bouteilles" large />
              {bottles.slice(0, 5).map((bottle, index) => (
                <BottleRow key={bottle.id} bottle={bottle} large first={index === 0} onPress={() => openBottle(bottle.id)} />
              ))}
            </View>
            <Button title="Voir toutes mes bouteilles" size="lg" fullWidth onPress={openCave} />
          </View>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen bleed statusBar="light">
      <SimplifiedModePopup />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* ---- Hero : la cave, dans le noir ---- */}
        <View style={[styles.hero, { paddingTop: insets.top + spacing.xl }]}>
          <View style={styles.heroTop}>
            <Text style={[text.label, styles.heroEyebrow]}>Bonjour, {user.firstName}</Text>
            <Text style={[text.label, styles.heroNote]}>Exemple illustratif</Text>
          </View>

          <Text style={[text.label, styles.heroLabel]}>Valeur de la cave</Text>
          <Text style={[text.hero, styles.heroFigure]} numberOfLines={1} adjustsFontSizeToFit>
            {formatCurrency(portfolio.totalValue)}
          </Text>
          <View style={styles.heroDelta}>
            <View style={[styles.deltaPill, { backgroundColor: tint(colors.gold, 0.14) }]}>
              <Text style={styles.deltaText}>{formatPercentage(totalValueChange)}</Text>
            </View>
            <Text style={[text.label, styles.heroNote]}>depuis la dernière estimation</Text>
          </View>

          <KPIRow onDark style={styles.heroFigures}>
            <KPICard
              onDark
              label="12 mois · k€"
              value={
                valueRange
                  ? `${formatNumber(valueRange.min / 1000, 1)}–${formatNumber(valueRange.max / 1000, 1)}`
                  : '—'
              }
            />
            <KPICard onDark label="Confiance" value={`${portfolio.confidenceScore} /100`} />
            <KPICard onDark label="Liquidité" value={`${portfolio.liquidityScore} /100`} />
          </KPIRow>
        </View>

        {/* ---- Papier ---- */}
        <View style={styles.body}>
          <KPIRow style={styles.kpiRow}>
            <KPICard label="Bouteilles" value={portfolio.bottleCount.toString()} />
            <KPICard label="Références" value={bottles.length.toString()} />
            <KPICard label="Régions" value={portfolio.regionDistribution.length.toString()} />
          </KPIRow>

          <View>
            <SectionHeader title="Valorisation" subtitle={`${portfolio.valuationHistory.length} mois`} />
            <View style={styles.sectionBody}>
              <ValueChart history={portfolio.valuationHistory} />
            </View>
          </View>

          <View>
            <SectionHeader title="Top bouteilles" right={<LabelLink label="Tout voir" onPress={openCave} />} />
            {topBottles.map((bottle, index) => (
              <BottleRow key={bottle.id} bottle={bottle} first={index === 0} onPress={() => openBottle(bottle.id)} />
            ))}
          </View>

          <View>
            <SectionHeader title="Régions" subtitle="Part de la valeur" />
            {sortedRegions.map((item, index) => (
              <View key={item.region} style={[styles.regionRow, index > 0 && styles.rowBorder]}>
                <Text style={styles.regionName} numberOfLines={1}>
                  {regionLabel(item.region)}
                </Text>
                <View style={styles.regionTrack}>
                  <View style={[styles.regionFill, { width: `${item.percentage}%` }]} />
                </View>
                <Text style={[text.number, styles.regionValue]}>{formatCompact(item.value)}</Text>
                <Text style={[text.number, styles.regionPercent]}>{item.percentage} %</Text>
              </View>
            ))}
          </View>

          <View>
            <SectionHeader title="Transmettre" />
            <NavRow first icon="file-text" label="Succession" detail="Rapport" onPress={() => navigation.navigate('Succession')} />
            <NavRow icon="briefcase" label="Espace notaire" detail="B2B" onPress={() => navigation.navigate('Notaire')} />
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

export { DashboardScreen };
export default DashboardScreen;

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing.huge,
  },

  // Hero
  hero: {
    backgroundColor: colors.night,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xxl,
  },
  heroEyebrow: {
    color: colors.onDark,
  },
  heroNote: {
    color: colors.onDarkMuted,
  },
  heroLabel: {
    color: colors.gold,
  },
  heroFigure: {
    color: colors.onDark,
    marginTop: spacing.xs,
  },
  heroDelta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  deltaPill: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  deltaText: {
    fontFamily: typography.families.monoMedium,
    fontSize: 11,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
    color: colors.gold,
  },
  heroFigures: {
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.lineDark,
  },

  // Mode simplifié
  simpleEyebrow: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.gold,
    marginBottom: spacing.xl,
  },
  simpleHeroLabel: {
    fontFamily: typography.families.sans,
    fontSize: 20,
    lineHeight: 26,
    color: colors.onDark,
  },
  simpleHeroCount: {
    fontFamily: typography.families.sansMedium,
    fontSize: 20,
    lineHeight: 26,
    color: colors.onDark,
    marginTop: spacing.sm,
  },

  // Papier
  body: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.xxl,
  },
  kpiRow: {
    paddingBottom: spacing.xs,
  },
  sectionBody: {
    paddingTop: spacing.base,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },

  // Courbe
  chart: {
    height: CHART_HEIGHT,
    marginVertical: spacing.xs,
  },
  chartScale: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  chartScaleEnd: {
    color: colors.wine,
  },

  // Régions
  regionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 46,
  },
  regionName: {
    width: 124,
    fontFamily: typography.families.sansMedium,
    fontSize: 14,
    color: colors.ink,
  },
  regionTrack: {
    flex: 1,
    height: 3,
    backgroundColor: colors.paperDeep,
  },
  regionFill: {
    height: 3,
    backgroundColor: colors.wine,
  },
  regionValue: {
    width: 62,
    fontSize: 14,
  },
  regionPercent: {
    width: 40,
    fontFamily: typography.families.mono,
    fontSize: 12,
    color: colors.slate,
  },
});
