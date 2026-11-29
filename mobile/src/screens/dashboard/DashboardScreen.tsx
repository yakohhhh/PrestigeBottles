import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '../../design-system/tokens';
import { Screen } from '../../components/common/Screen';
import { ErrorNotice, InfoNotice, LoadingView } from '../../components/common/StateViews';
import { KPICard } from '../../components/ui/KPICard';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { api, useSession } from '../../services';
import { useApiQuery } from '../../hooks/useApiQuery';
import { aggregateByRegion, bottleValue, cellarTotals, sortAlerts, topByDeclaredValue } from '../../features/portfolio';
import { ALERT_SEVERITY_LABELS, formatEur, formatNumber, formatScore, initials, plural, regionColor, regionLabel } from '../../utils/format';
import type { AlertSeverity, PortfolioAnalytics } from '../../api/types';
import type { CellarTotals } from '../../features/portfolio';

type Props = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void } };

const SEVERITY_BADGE: Record<AlertSeverity, 'danger' | 'gold' | 'success' | 'info'> = {
  critique: 'danger',
  attention: 'gold',
  opportunite: 'success',
  info: 'info',
};

/** Indications sous les indicateurs, mêmes règles que le site. */
export function dashboardHints(totals: CellarTotals | null, portfolio: PortfolioAnalytics | undefined) {
  const market: string[] = [];
  if (totals && totals.bottles > 0) market.push(totals.value > 0 ? `Valeur déclarée : ${formatEur(totals.value)}` : 'Valeur déclarée non renseignée');
  const without = portfolio?.coverage.bottlesWithoutMarketValue ?? 0;
  if (without > 0) market.push(`${plural(without, 'bouteille')} sans cote (données insuffisantes)`);
  const confidence = !portfolio
    ? undefined
    : portfolio.coverage.referencesWithMarketValue === 0
    ? 'Aucune vente comparable : confiance faible'
    : 'Fondée sur les ventes comparables';
  const liquidityScore = portfolio ? portfolio.liquidity.weightedScore : null;
  const withoutLiquidity = portfolio?.liquidity.referencesWithoutLiquidity ?? 0;
  const liquidity = !portfolio
    ? undefined
    : liquidityScore === null
    ? 'Non renseignée'
    : withoutLiquidity > 0
    ? `Hors ${withoutLiquidity} référence${withoutLiquidity > 1 ? 's' : ''} non renseignée${withoutLiquidity > 1 ? 's' : ''}`
    : 'Moyenne pondérée par la valeur';
  return { market: market.join(' · ') || undefined, confidence, liquidity, liquidityScore };
}

export function DashboardScreen({ navigation }: Props) {
  const user = useSession((state) => state.user);
  const cellar = useApiQuery(() => api.listBottles(), [], { topics: ['cellar'] });
  const bottles = useMemo(() => cellar.data ?? [], [cellar.data]);
  const hasBottles = bottles.length > 0;
  const analytics = useApiQuery(() => api.portfolioAnalytics(), [], { topics: ['cellar'] });
  const alerts = useApiQuery(() => api.alerts(), [], { topics: ['cellar'] });

  const totals = useMemo(() => (cellar.data ? cellarTotals(bottles) : null), [bottles, cellar.data]);
  const regions = useMemo(() => aggregateByRegion(bottles), [bottles]);
  const top = useMemo(() => topByDeclaredValue(bottles), [bottles]);
  const portfolio = hasBottles ? analytics.data : undefined;
  const roi = portfolio?.roi;
  const hints = dashboardHints(totals, portfolio);
  const alertItems = useMemo(() => sortAlerts(alerts.data?.items ?? []), [alerts.data]);

  const refresh = () => {
    void cellar.refresh();
    void analytics.refresh();
    void alerts.refresh();
  };

  const avatar = user ? (
    <TouchableOpacity style={styles.avatar} onPress={() => navigation.navigate('ProfileTab')} accessibilityRole="button" accessibilityLabel="Mon profil">
      <Text style={styles.avatarText}>{initials(user.name, user.email)}</Text>
    </TouchableOpacity>
  ) : null;

  return (
    <Screen
      title={user?.name ? `Bonjour ${user.name.split(' ')[0]}` : 'Tableau de bord'}
      subtitle="Vue d'ensemble de la valorisation de votre cave"
      right={avatar}
      refreshing={cellar.refreshing || analytics.refreshing}
      onRefresh={refresh}
      testID="dashboard"
    >
      {cellar.error ? <ErrorNotice message={cellar.error} onRetry={() => void cellar.refresh()} /> : null}
      {cellar.loading && !cellar.data ? <LoadingView label="Chargement de la cave…" /> : null}

      {cellar.data && !hasBottles ? (
        <Card>
          <Text style={styles.emptyTitle}>Votre cave est vide</Text>
          <Text style={styles.caption}>
            Ajoutez vos premières bouteilles par le scan d&apos;étiquette : valeur, scores et cotes s&apos;afficheront ici à partir de vos données.
          </Text>
          <Button title="Scanner une étiquette" variant="wine" onPress={() => navigation.navigate('ScanTab')} style={styles.emptyButton} />
        </Card>
      ) : null}

      {hasBottles ? (
        <>
          <View style={styles.kpiRow}>
            <KPICard
              label="Valeur de marché"
              value={roi ? formatEur(roi.marketValueEur) : analytics.loading ? '…' : '—'}
              change={roi && roi.latentGainPct !== null ? roi.latentGainPct : undefined}
              subtitle={hints.market}
              icon="trending-up"
            />
            <KPICard label="Bouteilles" value={formatNumber(totals?.bottles)} subtitle={plural(totals?.references ?? 0, 'référence')} icon="grid" />
          </View>
          <View style={styles.kpiRow}>
            <KPICard
              label="Confiance des cotes"
              value={portfolio ? formatScore(portfolio.confidence.averageScore) : '—'}
              subtitle={hints.confidence}
              icon="shield"
              accentColor={colors.gold[700]}
            />
            <KPICard label="Liquidité" value={formatScore(hints.liquidityScore)} subtitle={hints.liquidity} icon="droplet" accentColor={colors.gold[700]} />
          </View>
          {analytics.error ? (
            <ErrorNotice
              title="Analyse de marché indisponible"
              message="La valeur de marché et la plus-value latente ne peuvent pas être calculées pour le moment."
              onRetry={() => void analytics.refresh()}
            />
          ) : null}
          {roi && roi.latentGainEur !== null ? (
            <InfoNotice
              message={`Plus-value latente ${roi.latentGainEur >= 0 ? '+' : ''}${formatEur(roi.latentGainEur)} sur les bouteilles cotées (cote ${formatEur(
                roi.comparedMarketValueEur,
              )} pour ${formatEur(roi.comparedCaveValueEur)} déclarés).`}
            />
          ) : null}

          <View style={styles.shortcuts}>
            {[
              { icon: 'check-square' as const, label: 'Actions', screen: 'Recommandations' },
              { icon: 'file-text' as const, label: 'Rapports', screen: 'Reports' },
              { icon: 'bar-chart-2' as const, label: 'Marché', screen: 'MarketTab' },
            ].map((item) => (
              <TouchableOpacity key={item.screen} style={styles.shortcut} onPress={() => navigation.navigate(item.screen)} accessibilityRole="button">
                <Feather name={item.icon} size={18} color={colors.wine[700]} />
                <Text style={styles.shortcutText}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Card header="Répartition du portefeuille">
            {regions.map((region) => (
              <View key={region.region} style={styles.regionRow}>
                <View style={styles.regionHeader}>
                  <View style={[styles.dot, { backgroundColor: regionColor(region.region) }]} />
                  <Text style={styles.regionName}>{regionLabel(region.region)}</Text>
                  <Text style={styles.regionValue}>
                    {region.value > 0 ? formatEur(region.value) : plural(region.bottles, 'bouteille')} · {Math.round(region.pct)} %
                  </Text>
                </View>
                <View style={styles.bar}>
                  <View style={[styles.barFill, { width: `${Math.min(100, Math.max(2, region.pct))}%`, backgroundColor: regionColor(region.region) }]} />
                </View>
              </View>
            ))}
          </Card>

          <Card header="Alertes" headerRight={alerts.data ? <Text style={styles.caption}>{alertItems.length}</Text> : undefined}>
            {alerts.loading && !alerts.data ? <LoadingView /> : null}
            {alerts.error ? <ErrorNotice title="Alertes indisponibles" message={alerts.error} onRetry={() => void alerts.refresh()} /> : null}
            {alerts.data && alertItems.length === 0 ? <Text style={styles.caption}>Aucune alerte sur votre cave.</Text> : null}
            {alertItems.slice(0, 5).map((alert) => (
              <TouchableOpacity
                key={alert.id}
                style={styles.alertRow}
                onPress={() => navigation.navigate('BottleDetail', { bottleId: alert.bottleId })}
                accessibilityRole="button"
              >
                <View style={styles.flex}>
                  <Text style={styles.alertTitle}>
                    {alert.nom} {alert.millesime}
                  </Text>
                  <Text style={styles.caption}>{alert.message}</Text>
                  <Text style={styles.alertAction}>{alert.suggestedAction}</Text>
                </View>
                <Badge label={ALERT_SEVERITY_LABELS[alert.severity]} variant={SEVERITY_BADGE[alert.severity]} />
              </TouchableOpacity>
            ))}
          </Card>

          <Card header="Top 5 par valeur déclarée">
            {top.length === 0 ? <Text style={styles.caption}>Aucune valeur déclarée : renseignez vos prix d&apos;achat depuis la fiche de chaque bouteille.</Text> : null}
            {top.map((bottle, index) => (
              <TouchableOpacity
                key={bottle.id}
                style={styles.topRow}
                onPress={() => navigation.navigate('BottleDetail', { bottleId: bottle.id })}
                accessibilityRole="button"
              >
                <Text style={styles.rank}>{index + 1}</Text>
                <View style={styles.flex}>
                  <Text style={styles.alertTitle} numberOfLines={1}>
                    {bottle.nom}
                  </Text>
                  <Text style={styles.caption}>
                    {bottle.millesime} · × {bottle.quantite}
                  </Text>
                </View>
                <Text style={styles.regionValue}>{formatEur(bottleValue(bottle))}</Text>
              </TouchableOpacity>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

export default DashboardScreen;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  avatar: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: colors.wine[700], alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: typography.families.heading, fontSize: typography.sizes.bodySm, color: colors.white },
  kpiRow: { flexDirection: 'row', gap: spacing.md },
  caption: { fontFamily: typography.families.body, fontSize: typography.sizes.caption, color: colors.text.tertiary, lineHeight: 17 },
  emptyTitle: { fontFamily: typography.families.heading, fontSize: typography.sizes.h4, color: colors.text.primary, marginBottom: spacing.xs },
  emptyButton: { marginTop: spacing.md },
  shortcuts: { flexDirection: 'row', gap: spacing.sm },
  shortcut: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface.primary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border.default,
  },
  shortcutText: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.caption, color: colors.text.primary },
  regionRow: { paddingVertical: spacing.xs, gap: spacing.xs },
  regionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  regionName: { flex: 1, fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.bodySm, color: colors.text.primary },
  regionValue: { fontFamily: typography.families.heading, fontSize: typography.sizes.caption, color: colors.text.secondary },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.slate[200], overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  alertRow: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border.subtle, alignItems: 'flex-start' },
  alertTitle: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.bodySm, color: colors.text.primary },
  alertAction: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.caption, color: colors.wine[700], marginTop: spacing.xxs },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border.subtle },
  rank: { width: 20, fontFamily: typography.families.heading, fontSize: typography.sizes.bodySm, color: colors.gold[700] },
});
