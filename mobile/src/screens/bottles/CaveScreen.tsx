import React from 'react';
import { View, Text, FlatList, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, spacing } from '../../design-system/tokens';
import { text } from '../../design-system/helpers';
import { Screen, ScreenHeader, EmptyState } from '../../components/ui/Layout';
import { Input } from '../../components/ui/Input';
import { FilterBar } from '../../components/ui/FilterBar';
import { BottleRow } from '../../components/ui/BottleRow';
import { Button } from '../../components/ui/Button';
import { useAppStore } from '../../store';
import { formatCurrency } from '../../utils/format';
import { Region } from '../../types';
import { COUNTRY_LABELS, REGION_COUNTRIES, regionLabel, regionsOfCountry, type RegionCountry } from '../../../../backend/src/shared/regions';
import { useSimplifiedMode } from '../../hooks/useSimplifiedMode';

// Filtre « pays, puis région » (#197). « Autres régions » = la région `Autre`, sans pays.
const COUNTRY_FILTERS = [
  { key: 'all', label: 'Tous' },
  ...REGION_COUNTRIES.map((country) => ({ key: country, label: COUNTRY_LABELS[country].fr })),
  { key: 'Autre', label: regionLabel('Autre') },
];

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
  const totalQuantity = allBottles.reduce((sum, b) => sum + b.quantity, 0);
  const openBottle = (bottleId: string) => navigation.navigate('BottleDetail', { bottleId });

  // ---- Mode simplifié : toute la cave, sans recherche ni filtres. ----
  if (isSimplified) {
    return (
      <Screen>
        <ScreenHeader large title="Vos bouteilles" />
        <Text style={styles.simpleSummary}>
          {totalQuantity} bouteilles · {formatCurrency(totalValue)}
        </Text>
        <FlatList
          data={allBottles}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => (
            <BottleRow bottle={item} large first={index === 0} onPress={() => openBottle(item.id)} />
          )}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      </Screen>
    );
  }

  const isFiltered = searchQuery.trim() !== '' || selectedCountry !== 'all';

  return (
    <Screen>
      <ScreenHeader
        eyebrow={`${allBottles.length} références · ${totalQuantity} bouteilles`}
        title="Ma cave"
        right={
          <View style={styles.total}>
            <Text style={text.label}>Valeur</Text>
            <Text style={styles.totalValue}>{formatCurrency(totalValue)}</Text>
          </View>
        }
      />

      <View style={styles.search}>
        <Input
          placeholder="Rechercher"
          accessibilityLabel="Rechercher une bouteille"
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
          autoCorrect={false}
          icon={<Feather name="search" size={16} color={colors.slate} />}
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

      <View style={styles.listHeader}>
        <Text style={text.label}>
          {bottles.length} {bottles.length > 1 ? 'résultats' : 'résultat'}
        </Text>
        <Text style={text.label}>Valeur unitaire · 12 mois</Text>
      </View>

      <FlatList
        data={bottles}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <BottleRow bottle={item} first={index === 0} onPress={() => openBottle(item.id)} />
        )}
        ListEmptyComponent={
          <EmptyState
            title="Aucune bouteille"
            message="Aucun résultat pour ces critères."
            action={
              isFiltered ? (
                <Button
                  title="Tout afficher"
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    setSearchQuery('');
                    setCountryFilter('all');
                  }}
                />
              ) : undefined
            }
          />
        }
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

export default CaveScreen;

const styles = StyleSheet.create({
  total: {
    alignItems: 'flex-end',
    gap: 2,
    paddingBottom: 4,
  },
  totalValue: {
    ...text.figure,
    fontSize: 20,
    lineHeight: 26,
  },
  search: {
    paddingHorizontal: spacing.lg,
  },
  filterBar: {
    marginTop: spacing.md,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    marginHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.ink,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.huge,
  },
  simpleSummary: {
    fontFamily: text.figure.fontFamily,
    fontSize: 19,
    lineHeight: 26,
    color: colors.ink,
    marginHorizontal: spacing.lg,
    paddingBottom: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.ink,
  },
});
