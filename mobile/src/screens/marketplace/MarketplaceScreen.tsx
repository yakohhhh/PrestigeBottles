import React from 'react';
import { View, Text, FlatList, ScrollView, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing } from '../../design-system/tokens';
import { text, trendColor } from '../../design-system/helpers';
import { Screen, ScreenHeader, SectionHeader } from '../../components/ui/Layout';
import { KPICard, KPIRow } from '../../components/ui/KPICard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useAppStore } from '../../store';
import { formatCurrency, formatNumber, formatPercentage } from '../../utils/format';
import { MarketplaceItem, MarketplaceStatus, MarketIndex } from '../../types';
import { useSimplifiedMode } from '../../hooks/useSimplifiedMode';

const STATUS: Record<MarketplaceStatus, { label: string; variant: 'success' | 'wine' | 'neutral' | 'info' }> = {
  disponible: { label: 'Disponible', variant: 'success' },
  en_vente: { label: 'En vente', variant: 'wine' },
  vendue: { label: 'Vendue', variant: 'neutral' },
  en_attente: { label: 'En attente', variant: 'info' },
};

function MarketplaceRow({ item, first }: { item: MarketplaceItem; first: boolean }) {
  const status = STATUS[item.status];
  const effectivePrice = item.listingPrice ?? item.suggestedPrice;
  const commissionAmount = effectivePrice * (item.commission / 100);
  const netAmount = effectivePrice - commissionAmount;

  return (
    <View style={[styles.item, !first && styles.itemBorder]}>
      <View style={styles.itemHeader}>
        <View style={styles.itemInfo}>
          <Text style={text.rowTitle} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={text.label} numberOfLines={1}>
            {item.appellation} · {item.vintage}
          </Text>
        </View>
        <Badge label={status.label} variant={status.variant} />
      </View>

      <KPIRow style={styles.itemFigures}>
        <KPICard label="Suggéré" value={formatCurrency(item.suggestedPrice)} />
        <KPICard label="Affiché" value={item.listingPrice ? formatCurrency(item.listingPrice) : '—'} />
        <KPICard label="Net vendeur" value={formatCurrency(netAmount)} />
      </KPIRow>

      <View style={styles.itemFooter}>
        <Text style={text.label}>
          Commission {item.commission} %
          {item.daysListed !== undefined ? ` · En ligne ${item.daysListed} j` : ''}
        </Text>
        {item.status === 'disponible' && (
          <Button
            title="Mettre en vente"
            variant="wine"
            size="sm"
            icon={<Feather name="tag" size={13} color={colors.paper} />}
          />
        )}
      </View>
    </View>
  );
}

function IndexCell({ index, first }: { index: MarketIndex; first: boolean }) {
  return (
    <View style={[styles.indexCell, !first && styles.indexCellBorder]}>
      <Text style={text.label} numberOfLines={1}>
        {index.region}
      </Text>
      <Text style={styles.indexValue}>{formatNumber(index.value, 1)}</Text>
      <Text style={[styles.indexChange, { color: trendColor(index.change) }]}>{formatPercentage(index.change)}</Text>
    </View>
  );
}

export function MarketplaceScreen() {
  const items = useAppStore((s) => s.marketplaceItems);
  const marketIndices = useAppStore((s) => s.marketIndices);
  const { isSimplified } = useSimplifiedMode();

  // ---- Mode simplifié : nom, statut, prix. ----
  if (isSimplified) {
    return (
      <Screen>
        <ScreenHeader large title="Vos ventes" />
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => (
            <View style={[styles.simpleRow, index > 0 && styles.itemBorder]}>
              <View style={styles.itemInfo}>
                <Text style={styles.simpleName} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={styles.simpleStatus}>{STATUS[item.status].label}</Text>
              </View>
              <Text style={styles.simplePrice}>{formatCurrency(item.suggestedPrice)}</Text>
            </View>
          )}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <>
            <ScreenHeader eyebrow="Vendre" title="Marché" style={styles.header} />

            <View style={styles.indices}>
              <View style={styles.indicesHeader}>
                <Text style={text.label}>Indices</Text>
                <Text style={text.label}>Exemple illustratif</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {marketIndices.map((idx, i) => (
                  <IndexCell key={idx.region} index={idx} first={i === 0} />
                ))}
              </ScrollView>
            </View>

            <SectionHeader
              title="Mes bouteilles"
              subtitle={`${items.length} ${items.length > 1 ? 'annonces' : 'annonce'}`}
              style={styles.sectionHeader}
            />
          </>
        }
        renderItem={({ item, index }) => <MarketplaceRow item={item} first={index === 0} />}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

export default MarketplaceScreen;

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 0,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.huge,
  },

  // Indices
  indices: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
    paddingVertical: spacing.base,
    gap: spacing.md,
  },
  indicesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  indexCell: {
    width: 104,
    gap: 2,
  },
  indexCellBorder: {
    borderLeftWidth: 1,
    borderLeftColor: colors.line,
    paddingLeft: spacing.base,
    width: 120,
  },
  indexValue: {
    ...text.figure,
    fontSize: 20,
    lineHeight: 26,
  },
  indexChange: {
    fontFamily: typography.families.mono,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },

  sectionHeader: {
    marginTop: spacing.xxl,
  },

  // Annonce
  item: {
    paddingVertical: spacing.lg,
    gap: spacing.base,
  },
  itemBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  itemInfo: {
    flex: 1,
    gap: 3,
  },
  itemFigures: {},
  itemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  // Mode simplifié
  simpleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    minHeight: 88,
    paddingVertical: spacing.base,
  },
  simpleName: {
    ...text.rowTitle,
    fontSize: 21,
    lineHeight: 27,
  },
  simpleStatus: {
    fontFamily: typography.families.sansMedium,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  simplePrice: {
    ...text.number,
    fontSize: 20,
    lineHeight: 26,
  },
});
