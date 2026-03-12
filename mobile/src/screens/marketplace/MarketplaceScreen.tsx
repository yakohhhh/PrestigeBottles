import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing, radius, shadows } from '../../design-system/tokens';
import { Badge } from '../../components/ui/Badge';
import { SectionHeader } from '../../components/ui/Layout';
import { useAppStore } from '../../store';
import { formatCurrency, formatPercentage } from '../../utils/format';
import { MarketplaceItem, MarketplaceStatus } from '../../types';
import { useSimplifiedMode } from '../../hooks/useSimplifiedMode';

function getStatusConfig(status: MarketplaceStatus): { label: string; variant: 'success' | 'gold' | 'neutral' | 'wine' } {
  switch (status) {
    case 'disponible': return { label: 'Disponible', variant: 'success' };
    case 'en_vente': return { label: 'En vente', variant: 'gold' };
    case 'vendue': return { label: 'Vendue', variant: 'neutral' };
    case 'en_attente': return { label: 'En attente', variant: 'wine' };
  }
}

function MarketplaceRow({ item }: { item: MarketplaceItem }) {
  const statusConfig = getStatusConfig(item.status);
  const effectivePrice = item.listingPrice ?? item.suggestedPrice;
  const commissionAmount = effectivePrice * (item.commission / 100);
  const netAmount = effectivePrice - commissionAmount;

  return (
    <View style={styles.itemCard}>
      <View style={styles.itemHeader}>
        <View style={styles.itemIconContainer}>
          <Feather name="circle" size={18} color={colors.gold[600]} />
        </View>
        <View style={styles.itemInfo}>
          <Text style={styles.itemName} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.itemMeta}>
            {item.appellation} {item.vintage}
          </Text>
        </View>
        <Badge label={statusConfig.label} variant={statusConfig.variant} />
      </View>

      <View style={styles.priceRow}>
        <View style={styles.priceCol}>
          <Text style={styles.priceLabel}>Prix suggere</Text>
          <Text style={styles.priceValue}>{formatCurrency(item.suggestedPrice)}</Text>
        </View>
        {item.listingPrice && (
          <View style={styles.priceCol}>
            <Text style={styles.priceLabel}>Prix affiche</Text>
            <Text style={styles.priceValueAccent}>{formatCurrency(item.listingPrice)}</Text>
          </View>
        )}
        <View style={styles.priceCol}>
          <Text style={styles.priceLabel}>Net vendeur</Text>
          <Text style={styles.priceValueNet}>{formatCurrency(netAmount)}</Text>
        </View>
      </View>

      <View style={styles.commissionRow}>
        <Text style={styles.commissionText}>
          Commission : {item.commission} %
        </Text>
        {item.daysListed !== undefined && (
          <Text style={styles.commissionText}>
            En ligne : {item.daysListed} j
          </Text>
        )}
      </View>

      {item.status === 'disponible' && (
        <TouchableOpacity style={styles.sellButton} activeOpacity={0.7}>
          <Feather name="tag" size={14} color={colors.wine[700]} />
          <Text style={styles.sellButtonText}>Mettre en vente</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const STATUS_LABELS: Record<MarketplaceStatus, string> = {
  disponible: 'Disponible à la vente',
  en_vente: 'En vente',
  vendue: 'Vendue',
  en_attente: 'En attente',
};

const STATUS_COLORS: Record<MarketplaceStatus, string> = {
  disponible: colors.status.buy,
  en_vente: colors.gold[600],
  vendue: colors.text.disabled,
  en_attente: colors.wine[700],
};

export function MarketplaceScreen() {
  const items = useAppStore((s) => s.marketplaceItems);
  const marketIndices = useAppStore((s) => s.marketIndices);
  const { isSimplified } = useSimplifiedMode();

  if (isSimplified) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={[styles.title, { fontSize: typography.sizes.h1 }]}>Marché</Text>
          <Text style={styles.subtitle}>Vos bouteilles à vendre</Text>
        </View>
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={simMktStyles.row}>
              <View style={simMktStyles.icon}>
                <Feather name="circle" size={18} color={colors.gold[600]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={simMktStyles.name} numberOfLines={1}>{item.name}</Text>
                <Text style={simMktStyles.year}>{item.vintage}</Text>
                <Text style={[simMktStyles.status, { color: STATUS_COLORS[item.status] }]}>{STATUS_LABELS[item.status]}</Text>
              </View>
              <Text style={simMktStyles.price}>{formatCurrency(item.suggestedPrice)}</Text>
            </View>
          )}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl }}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.border.subtle }} />}
          showsVerticalScrollIndicator={false}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Marketplace</Text>
        <Text style={styles.subtitle}>
          Vendez vos bouteilles au meilleur prix du marche
        </Text>
      </View>

      {/* Market indices strip */}
      <View style={styles.indicesStrip}>
        {marketIndices.slice(0, 4).map((idx) => (
          <View key={idx.region} style={styles.indexItem}>
            <Text style={styles.indexRegion}>{idx.region}</Text>
            <View style={styles.indexValueRow}>
              <Text style={styles.indexValue}>{idx.value.toFixed(1)}</Text>
              <Feather
                name={idx.trend === 'up' ? 'arrow-up-right' : idx.trend === 'down' ? 'arrow-down-right' : 'minus'}
                size={12}
                color={idx.trend === 'up' ? colors.status.buy : idx.trend === 'down' ? colors.status.sell : colors.text.tertiary}
              />
            </View>
          </View>
        ))}
      </View>

      <SectionHeader
        title="Mes bouteilles"
        subtitle={`${items.length} bouteilles sur le marche`}
        style={styles.sectionHeader}
      />

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <MarketplaceRow item={item} />}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      />
    </SafeAreaView>
  );
}

export default MarketplaceScreen;

const simMktStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.gold[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  name: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  year: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    marginTop: spacing.xxs,
  },
  status: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    marginTop: spacing.xxs,
  },
  price: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.secondary,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
    paddingBottom: spacing.sm,
  },
  title: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h1,
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    marginTop: spacing.xxs,
  },
  indicesStrip: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  indexItem: {
    flex: 1,
    backgroundColor: colors.surface.primary,
    borderRadius: radius.sm,
    padding: spacing.sm,
    alignItems: 'center',
    ...shadows.xs,
  },
  indexRegion: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.micro,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },
  indexValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    marginTop: spacing.xxs,
  },
  indexValue: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.bodySm,
    color: colors.text.primary,
  },
  sectionHeader: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  itemCard: {
    backgroundColor: colors.surface.primary,
    borderRadius: radius.lg,
    padding: spacing.base,
    ...shadows.sm,
    gap: spacing.md,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  itemIconContainer: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.gold[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemInfo: {
    flex: 1,
    gap: spacing.xxs,
  },
  itemName: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  itemMeta: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  priceCol: {
    gap: spacing.xxs,
  },
  priceLabel: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.micro,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },
  priceValue: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  priceValueAccent: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.body,
    color: colors.gold[600],
  },
  priceValueNet: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.body,
    color: colors.status.buy,
  },
  commissionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
  },
  commissionText: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
  },
  sellButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.wine[200],
    backgroundColor: colors.wine[50],
  },
  sellButtonText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    color: colors.wine[700],
  },
});
