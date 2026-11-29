import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, spacing, typography } from '../../design-system/tokens';
import { Screen } from '../../components/common/Screen';
import { ErrorNotice, InfoNotice, LoadingView } from '../../components/common/StateViews';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { api } from '../../services';
import { useApiQuery } from '../../hooks/useApiQuery';
import { OBSERVATION_KIND_LABELS, WINE_TYPE_LABELS, formatDate, formatEur, formatNumber, formatPct, regionLabel } from '../../utils/format';
import { LWIN_ATTRIBUTION } from '../../../../backend/src/market-data/contract';
import type { MarketWine } from '../../api/types';

type Props = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void } };

/** Délai avant d'interroger le serveur pendant la frappe (ms). */
export const SEARCH_DEBOUNCE_MS = 350;

function useDebounced(value: string, delay = SEARCH_DEBOUNCE_MS): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function trendColor(value: number | null | undefined) {
  if (typeof value !== 'number' || value === 0) return colors.text.tertiary;
  return value > 0 ? colors.status.buy : colors.status.sell;
}

export function WineRow({ wine, onPress }: { wine: MarketWine; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.wineRow} onPress={onPress} accessibilityRole="button" testID={`wine-${wine.wineVintageId}`}>
      <View style={styles.flex}>
        <Text style={styles.wineName} numberOfLines={1}>
          {wine.wineName} {wine.vintage}
        </Text>
        <Text style={styles.caption} numberOfLines={1}>
          {[wine.producerName, wine.appellationName, regionLabel(wine.region), WINE_TYPE_LABELS[wine.wineType]].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <View style={styles.right}>
        <Text style={styles.price}>{wine.estimateMid !== null ? formatEur(wine.estimateMid) : 'Sans cote'}</Text>
        <Text style={[styles.caption, { color: trendColor(wine.trend12mPct) }]}>{formatPct(wine.trend12mPct)}</Text>
      </View>
    </TouchableOpacity>
  );
}

export function MarketScreen({ navigation }: Props) {
  const overview = useApiQuery(() => api.marketOverview(), []);
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const wines = useApiQuery(() => api.marketWines({ search: term || undefined, pageSize: 20, sortBy: term ? 'wineName' : 'estimateMid', sortOrder: term ? 'asc' : 'desc' }), [term]);
  const data = overview.data;
  const open = (wine: MarketWine) => navigation.navigate('MarketWine', { wineVintageId: wine.wineVintageId, title: `${wine.wineName} ${wine.vintage}` });

  return (
    <Screen
      title="Marché"
      subtitle="Cotes issues des ventes conclues (enchères, bourses, plateformes)"
      refreshing={overview.refreshing}
      onRefresh={() => {
        void overview.refresh();
        void wines.refresh();
      }}
      testID="market"
    >
      <Input
        placeholder="Rechercher un vin du référentiel"
        value={search}
        onChangeText={setSearch}
        icon={<Feather name="search" size={16} color={colors.text.tertiary} />}
        autoCorrect={false}
        testID="market-search"
      />

      {!term ? (
        <>
          {overview.loading && !data ? <LoadingView label="Chargement du marché…" /> : null}
          {overview.error ? <ErrorNotice message={overview.error} onRetry={() => void overview.refresh()} /> : null}
          {data ? (
            <>
              {data.storage === 'memoire' ? (
                <InfoNotice tone="warning" message="Données de démonstration en mémoire du serveur : elles disparaissent à son redémarrage." />
              ) : null}
              <View style={styles.totals}>
                <Card style={styles.total}>
                  <Text style={styles.totalValue}>{formatNumber(data.totals.vintages)}</Text>
                  <Text style={styles.caption}>Millésimes suivis</Text>
                </Card>
                <Card style={styles.total}>
                  <Text style={styles.totalValue}>{formatNumber(data.totals.auctionResults12m)}</Text>
                  <Text style={styles.caption}>Ventes sur 12 mois</Text>
                </Card>
              </View>
              {data.indices.length > 0 ? (
                <Card header="Indices">
                  {data.indices.map((index) => (
                    <View key={index.code} style={styles.indexRow}>
                      <Text style={[styles.wineName, styles.flex]}>{index.label}</Text>
                      <Text style={styles.price}>{index.latest !== null ? formatNumber(index.latest) : '—'}</Text>
                      <Text style={[styles.change, { color: trendColor(index.change12mPct) }]}>{formatPct(index.change12mPct)}</Text>
                    </View>
                  ))}
                </Card>
              ) : null}
              {data.topMovers.up.length > 0 ? (
                <Card header="Plus fortes hausses (12 mois)">
                  {data.topMovers.up.slice(0, 5).map((wine) => (
                    <WineRow key={wine.wineVintageId} wine={wine} onPress={() => open(wine)} />
                  ))}
                </Card>
              ) : null}
              {data.latestAuctions.length > 0 ? (
                <Card header="Dernières ventes">
                  {data.latestAuctions.slice(0, 8).map((sale) => (
                    <View key={sale.id} style={styles.wineRow}>
                      <View style={styles.flex}>
                        <Text style={styles.wineName} numberOfLines={1}>
                          {sale.wineName} {sale.vintage}
                        </Text>
                        <Text style={styles.caption}>
                          {OBSERVATION_KIND_LABELS[sale.kind] ?? sale.kind} · {sale.venue ?? sale.sourceId} · {formatDate(sale.observedAt)}
                        </Text>
                      </View>
                      <Text style={styles.price}>{formatEur(sale.priceEur75cl)}</Text>
                    </View>
                  ))}
                </Card>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      <Card header={term ? `Résultats pour « ${term} »` : 'Références les mieux cotées'}>
        {wines.loading ? <LoadingView /> : null}
        {wines.error ? <ErrorNotice message={wines.error} onRetry={() => void wines.refresh()} /> : null}
        {wines.data && wines.data.items.length === 0 ? <Text style={styles.caption}>Aucun vin du référentiel ne correspond.</Text> : null}
        {wines.data?.items.map((wine) => (
          <WineRow key={wine.wineVintageId} wine={wine} onPress={() => open(wine)} />
        ))}
      </Card>
      <Text style={styles.attribution}>{LWIN_ATTRIBUTION.text}</Text>
    </Screen>
  );
}

export default MarketScreen;

export const marketStyles = StyleSheet.create({
  flex: { flex: 1 },
  caption: { fontFamily: typography.families.body, fontSize: typography.sizes.caption, color: colors.text.tertiary, lineHeight: 17 },
  wineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border.subtle },
  wineName: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.bodySm, color: colors.text.primary },
  right: { alignItems: 'flex-end' },
  price: { fontFamily: typography.families.heading, fontSize: typography.sizes.bodySm, color: colors.text.primary },
  change: { width: 64, textAlign: 'right', fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.caption },
  totals: { flexDirection: 'row', gap: spacing.sm },
  total: { flex: 1, alignItems: 'center' },
  totalValue: { fontFamily: typography.families.display, fontSize: typography.sizes.h1, color: colors.text.primary },
  indexRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  attribution: { fontFamily: typography.families.body, fontSize: typography.sizes.micro, color: colors.text.disabled, textAlign: 'center' },
});
const styles = marketStyles;
