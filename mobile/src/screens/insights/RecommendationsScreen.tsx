import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, spacing, typography } from '../../design-system/tokens';
import { Screen } from '../../components/common/Screen';
import { ErrorNotice, LoadingView } from '../../components/common/StateViews';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { FilterBar } from '../../components/ui/FilterBar';
import { api } from '../../services';
import { useApiQuery } from '../../hooks/useApiQuery';
import { HORIZON_LABELS, RECOMMENDATION_LABELS, formatEur, formatNumber } from '../../utils/format';
import type { RecommendationAction } from '../../api/types';

type Props = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

const ACTION_BADGE: Record<RecommendationAction, 'success' | 'wine' | 'gold'> = { boire: 'success', garder: 'wine', vendre: 'gold' };

export function RecommendationsScreen({ navigation }: Props) {
  const query = useApiQuery(() => api.recommendations(), [], { topics: ['cellar'] });
  const [action, setAction] = useState<RecommendationAction | 'all'>('all');
  const data = query.data;
  const items = (data?.items ?? []).filter((item) => action === 'all' || item.action === action);

  return (
    <Screen
      title="Actions recommandées"
      subtitle="Boire, garder ou vendre : selon la fenêtre de dégustation et le marché"
      left={
        <TouchableOpacity onPress={navigation.goBack} accessibilityRole="button" accessibilityLabel="Retour" hitSlop={10}>
          <Feather name="chevron-left" size={26} color={colors.text.primary} />
        </TouchableOpacity>
      }
      refreshing={query.refreshing}
      onRefresh={() => void query.refresh()}
    >
      {query.loading && !data ? <LoadingView /> : null}
      {query.error ? <ErrorNotice message={query.error} onRetry={() => void query.refresh()} /> : null}
      {data ? (
        <>
          <View style={styles.summary}>
            {(['boire', 'garder', 'vendre'] as const).map((key) => (
              <Card key={key} style={styles.summaryCard}>
                <Text style={styles.summaryValue}>{formatNumber(data.summary[key])}</Text>
                <Text style={styles.caption}>{RECOMMENDATION_LABELS[key]}</Text>
              </Card>
            ))}
          </View>
          {data.summary.produitVenteEstime !== null ? (
            <Text style={styles.caption}>Produit estimé des ventes recommandées (références cotées) : {formatEur(data.summary.produitVenteEstime)}</Text>
          ) : null}
          {data.summary.ventesSansCote > 0 ? <Text style={styles.caption}>{data.summary.ventesSansCote} vente(s) recommandée(s) sans cote : données insuffisantes.</Text> : null}
          <FilterBar
            filters={[{ key: 'all', label: 'Toutes' }, ...(['boire', 'garder', 'vendre'] as const).map((key) => ({ key, label: RECOMMENDATION_LABELS[key] }))]}
            selected={action}
            onSelect={(key) => setAction(key as RecommendationAction | 'all')}
          />
          {items.length === 0 ? <Text style={styles.caption}>Aucune recommandation pour ce filtre.</Text> : null}
          {items.map((item) => (
            <TouchableOpacity
              key={item.bottleId}
              onPress={() => navigation.navigate('BottleDetail', { bottleId: item.bottleId })}
              accessibilityRole="button"
              testID={`reco-${item.bottleId}`}
            >
              <Card>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Text style={styles.name}>
                      {item.nom} {item.millesime}
                    </Text>
                    <Text style={styles.caption}>
                      × {item.quantite} · {HORIZON_LABELS[item.horizon]}
                      {item.marketMidEur !== null ? ` · cote ${formatEur(item.marketMidEur)}` : ' · sans cote'}
                    </Text>
                  </View>
                  <Badge label={RECOMMENDATION_LABELS[item.action]} variant={ACTION_BADGE[item.action]} />
                </View>
                {item.drinkWindow ? <Text style={styles.caption}>Fenêtre {item.drinkWindow.from}–{item.drinkWindow.to} : {item.drinkWindow.label}</Text> : null}
                {item.reasons.slice(0, 3).map((reason) => (
                  <Text key={reason} style={styles.reason}>
                    • {reason}
                  </Text>
                ))}
              </Card>
            </TouchableOpacity>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

export default RecommendationsScreen;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  summary: { flexDirection: 'row', gap: spacing.sm },
  summaryCard: { flex: 1, alignItems: 'center' },
  summaryValue: { fontFamily: typography.families.display, fontSize: typography.sizes.h1, color: colors.text.primary },
  caption: { fontFamily: typography.families.body, fontSize: typography.sizes.caption, color: colors.text.tertiary, lineHeight: 17, marginTop: spacing.xxs },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  name: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.body, color: colors.text.primary },
  reason: { fontFamily: typography.families.body, fontSize: typography.sizes.bodyXs, color: colors.text.secondary, marginTop: spacing.xs, lineHeight: 18 },
});
