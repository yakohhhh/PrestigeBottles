import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors } from '../../design-system/tokens';
import { Screen } from '../../components/common/Screen';
import { ErrorNotice, InfoNotice, LoadingView } from '../../components/common/StateViews';
import { Card } from '../../components/ui/Card';
import { api } from '../../services';
import { useApiQuery } from '../../hooks/useApiQuery';
import { OBSERVATION_KIND_LABELS, WINE_TYPE_LABELS, formatDate, formatEur, formatNumber, formatPct, regionLabel } from '../../utils/format';
import { LWIN_ATTRIBUTION } from '../../../../backend/src/market-data/contract';
import { marketStyles as styles } from './MarketScreen';

type Props = {
  route: { params: { wineVintageId: string; title?: string } };
  navigation: { goBack: () => void };
};

export function MarketWineScreen({ route, navigation }: Props) {
  const { wineVintageId, title } = route.params;
  const query = useApiQuery(() => api.marketWine(wineVintageId), [wineVintageId]);
  const detail = query.data;
  const wine = detail?.wine;

  return (
    <Screen
      title={wine ? `${wine.wineName} ${wine.vintage}` : title ?? 'Vin'}
      subtitle={wine ? [wine.producerName, wine.appellationName, regionLabel(wine.region), WINE_TYPE_LABELS[wine.wineType]].filter(Boolean).join(' · ') : undefined}
      left={
        <TouchableOpacity onPress={navigation.goBack} accessibilityRole="button" accessibilityLabel="Retour" hitSlop={10}>
          <Feather name="chevron-left" size={26} color={colors.text.primary} />
        </TouchableOpacity>
      }
      refreshing={query.refreshing}
      onRefresh={() => void query.refresh()}
    >
      {query.loading && !detail ? <LoadingView /> : null}
      {query.error ? <ErrorNotice message={query.error} onRetry={() => void query.refresh()} /> : null}
      {wine && detail ? (
        <>
          <Card header="Cote (75 cl)">
            {wine.estimateMid !== null ? (
              <>
                <Text style={[styles.totalValue, { color: colors.wine[700] }]}>{formatEur(wine.estimateMid)}</Text>
                <Text style={styles.caption}>
                  Fourchette {formatEur(wine.estimateLow)} – {formatEur(wine.estimateHigh)} · {formatNumber(wine.comparablesCount)} ventes comparables, {formatNumber(wine.sourcesCount)} source(s)
                </Text>
              </>
            ) : (
              <InfoNotice title="Données insuffisantes" message="Aucune estimation n'est publiée sans ventes conclues comparables." />
            )}
            <View style={styles.indexRow}>
              <Text style={[styles.caption, styles.flex]}>Tendance 12 mois</Text>
              <Text style={styles.price}>{formatPct(wine.trend12mPct)}</Text>
            </View>
            <View style={styles.indexRow}>
              <Text style={[styles.caption, styles.flex]}>Prix marchands</Text>
              <Text style={styles.price}>{wine.retailMinEur !== null ? `${formatEur(wine.retailMinEur)} – ${formatEur(wine.retailMaxEur)}` : '—'}</Text>
            </View>
            {wine.drinkFrom || wine.drinkTo ? (
              <View style={styles.indexRow}>
                <Text style={[styles.caption, styles.flex]}>À boire</Text>
                <Text style={styles.price}>
                  {wine.drinkFrom ?? '?'} – {wine.drinkTo ?? '?'}
                </Text>
              </View>
            ) : null}
          </Card>
          <Card header="Ventes conclues">
            {detail.sales.length === 0 ? <Text style={styles.caption}>Aucune vente conclue connue.</Text> : null}
            {detail.sales.slice(0, 15).map((sale) => (
              <View key={sale.id} style={styles.wineRow}>
                <View style={styles.flex}>
                  <Text style={styles.wineName}>{sale.venue ?? sale.sourceName}</Text>
                  <Text style={styles.caption}>
                    {OBSERVATION_KIND_LABELS[sale.kind] ?? sale.kind} · {formatDate(sale.observedAt)} · {sale.format}
                  </Text>
                </View>
                <Text style={styles.price}>{formatEur(sale.priceEur75cl)}</Text>
              </View>
            ))}
          </Card>
          {detail.offers.length > 0 ? (
            <Card header="Offres et prix marchands">
              <Text style={styles.caption}>Contexte, pas des ventes : ces prix n&apos;entrent pas dans la cote.</Text>
              {detail.offers.slice(0, 10).map((offer) => (
                <View key={offer.id} style={styles.wineRow}>
                  <View style={styles.flex}>
                    <Text style={styles.wineName}>{offer.venue ?? offer.sourceName}</Text>
                    <Text style={styles.caption}>
                      {OBSERVATION_KIND_LABELS[offer.kind] ?? offer.kind} · {formatDate(offer.observedAt)}
                    </Text>
                  </View>
                  <Text style={styles.price}>{formatEur(offer.priceEur75cl)}</Text>
                </View>
              ))}
            </Card>
          ) : null}
          {wine.lwin7 || wine.lwin11 ? <Text style={styles.attribution}>{LWIN_ATTRIBUTION.text}</Text> : null}
        </>
      ) : null}
    </Screen>
  );
}

export default MarketWineScreen;
