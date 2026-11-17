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
import { colors, typography, spacing, radius } from '../../design-system/tokens';
import { Input } from '../../components/ui/Input';
import { FilterBar } from '../../components/ui/FilterBar';
import { useAppStore } from '../../store';
import { formatCurrency, formatPercentage } from '../../utils/format';
import { Bottle, Region } from '../../types';
import { COUNTRY_LABELS, REGION_COUNTRIES, regionLabel, regionsOfCountry, type RegionCountry } from '../../../../backend/src/shared/regions';
import { useSimplifiedMode } from '../../hooks/useSimplifiedMode';

// Filtre « pays, puis région » (#197). « Autres régions » = la région `Autre`, sans pays.
const COUNTRY_FILTERS = [
  { key: 'all', label: 'Tous' },
  ...REGION_COUNTRIES.map((country) => ({ key: country, label: COUNTRY_LABELS[country].fr })),
  { key: 'Autre', label: regionLabel('Autre') },
];

function BottleRow({ bottle, onPress }: { bottle: Bottle; onPress: () => void }) {
  const isPositive = bottle.trend12m >= 0;

  return (
    <TouchableOpacity style={styles.bottleRow} onPress={onPress} activeOpacity={0.6}>
      <View style={styles.bottleIconContainer}>
        <Feather name="circle" size={20} color={colors.wine[700]} />
      </View>
      <View style={styles.bottleInfo}>
        <Text style={styles.bottleName} numberOfLines={1}>{bottle.name}</Text>
        <Text style={styles.bottleMeta}>
          {bottle.appellation} {bottle.vintage} -- Qte: {bottle.quantity}
        </Text>
      </View>
      <View style={styles.bottleValues}>
        <Text style={styles.bottlePrice}>{formatCurrency(bottle.unitValue)}</Text>
        <View style={styles.trendRow}>
          <Feather
            name={isPositive ? 'trending-up' : 'trending-down'}
            size={12}
            color={isPositive ? colors.status.buy : colors.status.sell}
          />
          <Text
            style={[
              styles.trendText,
              { color: isPositive ? colors.status.buy : colors.status.sell },
            ]}
          >
            {formatPercentage(bottle.trend12m)}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

type NavProps = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

export function CaveScreen({ navigation }: NavProps) {
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const selectedCountry = useAppStore((s) => s.selectedCountryFilter);
  const setCountryFilter = useAppStore((s) => s.setCountryFilter);
  const selectedRegion = useAppStore((s) => s.selectedRegionFilter);
  const setRegionFilter = useAppStore((s) => s.setRegionFilter);
  const getFilteredBottles = useAppStore((s) => s.getFilteredBottles);
  const bottles = getFilteredBottles();
  const allBottles = useAppStore((s) => s.bottles);
  const { isSimplified } = useSimplifiedMode();

  const totalValue = allBottles.reduce((sum, b) => sum + b.unitValue * b.quantity, 0);

  if (isSimplified) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={[styles.title, { fontSize: typography.sizes.h1 }]}>Vos bouteilles</Text>
          <Text style={styles.subtitle}>{allBottles.length} bouteilles — {formatCurrency(totalValue)}</Text>
        </View>
        <FlatList
          data={allBottles}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={simCaveStyles.row}
              onPress={() => navigation.navigate('BottleDetail', { bottleId: item.id })}
              activeOpacity={0.6}
            >
              <View style={simCaveStyles.icon}>
                <Feather name="circle" size={18} color={colors.wine[700]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={simCaveStyles.name} numberOfLines={1}>{item.name}</Text>
                <Text style={simCaveStyles.year}>{item.vintage} · Qté : {item.quantity}</Text>
              </View>
              <Text style={simCaveStyles.price}>{formatCurrency(item.unitValue)}</Text>
              <Feather name="chevron-right" size={18} color={colors.text.disabled} style={{ marginLeft: spacing.sm }} />
            </TouchableOpacity>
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
        <Text style={styles.title}>Ma cave</Text>
        <Text style={styles.subtitle}>
          {allBottles.length} references -- {formatCurrency(totalValue)}
        </Text>
      </View>

      <View style={styles.searchContainer}>
        <Input
          placeholder="Rechercher une bouteille..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          icon={<Feather name="search" size={18} color={colors.text.tertiary} />}
        />
      </View>

      <FilterBar
        filters={COUNTRY_FILTERS}
        selected={selectedCountry === null ? 'Autre' : selectedCountry}
        onSelect={(key) => setCountryFilter(key === 'Autre' ? null : (key as RegionCountry | 'all'))}
        style={styles.filterBar}
      />
      {selectedCountry !== 'all' && selectedCountry !== null && (
        <FilterBar
          filters={[
            { key: 'all', label: 'Toutes' },
            ...regionsOfCountry(selectedCountry).map((region) => ({ key: region, label: regionLabel(region) })),
          ]}
          selected={selectedRegion}
          onSelect={(key) => setRegionFilter(key as Region | 'all')}
          style={styles.filterBar}
        />
      )}

      <FlatList
        data={bottles}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <BottleRow
            bottle={item}
            onPress={() =>
              navigation.navigate('BottleDetail', { bottleId: item.id })
            }
          />
        )}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

export default CaveScreen;

const simCaveStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.wine[50],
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
  searchContainer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  filterBar: {
    marginBottom: spacing.sm,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  separator: {
    height: 1,
    backgroundColor: colors.border.subtle,
  },
  bottleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  bottleIconContainer: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.wine[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottleInfo: {
    flex: 1,
    gap: spacing.xxs,
  },
  bottleName: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  bottleMeta: {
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
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  trendText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.caption,
  },
});
