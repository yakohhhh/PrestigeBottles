import React, { useMemo } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '../../design-system/tokens';
import { Input } from '../../components/ui/Input';
import { FilterBar } from '../../components/ui/FilterBar';
import { EmptyState } from '../../components/ui/Layout';
import { Button } from '../../components/ui/Button';
import { ErrorNotice, LoadingView } from '../../components/common/StateViews';
import { useAppStore } from '../../store';
import { api } from '../../services';
import { useApiQuery } from '../../hooks/useApiQuery';
import { bottleValue, cellarTotals, countriesOf, filterBottles, regionsOf, type CellarFilter } from '../../features/portfolio';
import { formatEur, formatNumber, plural, regionColor, regionLabel } from '../../utils/format';
import { COUNTRY_LABELS, type RegionCountry } from '../../../../backend/src/shared/regions';
import type { Bottle, Region } from '../../api/types';

type Props = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void } };

const SORTS: { key: CellarFilter['sort']; label: string }[] = [
  { key: 'recent', label: 'Récentes' },
  { key: 'valeur', label: 'Valeur' },
  { key: 'nom', label: 'Nom' },
  { key: 'millesime', label: 'Millésime' },
];

/** Clé de filtre « pays » : 'all', code pays, ou 'Autre' pour les régions sans pays. */
export function countryKey(country: RegionCountry | null | 'all'): string {
  return country === null ? 'Autre' : country;
}

function BottleRow({ bottle, onPress }: { bottle: Bottle; onPress: () => void }) {
  const value = bottleValue(bottle);
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.6}
      accessibilityRole="button"
      accessibilityLabel={`${bottle.nom} ${bottle.millesime}`}
      testID={`bottle-row-${bottle.id}`}
    >
      <View style={[styles.rowIcon, { backgroundColor: `${regionColor(bottle.region)}22` }]}>
        <Feather name="droplet" size={18} color={regionColor(bottle.region)} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowName} numberOfLines={1}>
          {bottle.nom}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {[bottle.appellation !== bottle.nom ? bottle.appellation : null, bottle.millesime, regionLabel(bottle.region)].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <View style={styles.rowValues}>
        <Text style={styles.rowQty}>× {formatNumber(bottle.quantite)}</Text>
        <Text style={styles.rowValue}>{value > 0 ? formatEur(value) : 'Valeur non déclarée'}</Text>
      </View>
    </TouchableOpacity>
  );
}

export function CaveScreen({ navigation }: Props) {
  const filter = useAppStore((s) => s.cellarFilter);
  const setFilter = useAppStore((s) => s.setCellarFilter);
  const cellar = useApiQuery(() => api.listBottles(), [], { topics: ['cellar'] });
  const bottles = useMemo(() => cellar.data ?? [], [cellar.data]);

  const visible = useMemo(() => filterBottles(bottles, filter), [bottles, filter]);
  const totals = useMemo(() => cellarTotals(bottles), [bottles]);
  const countries = useMemo(() => countriesOf(bottles), [bottles]);
  const regions = useMemo(() => regionsOf(bottles, filter.country), [bottles, filter.country]);

  const countryFilters = [
    { key: 'all', label: 'Tous' },
    ...countries.map((country) => ({ key: countryKey(country), label: country === null ? regionLabel('Autre') : COUNTRY_LABELS[country].fr })),
  ];
  const regionFilters = [{ key: 'all', label: 'Toutes régions' }, ...regions.map((region) => ({ key: region, label: regionLabel(region) }))];

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.title} accessibilityRole="header">
            Ma cave
          </Text>
          <Text style={styles.subtitle}>
            {cellar.data
              ? `${plural(totals.bottles, 'bouteille')} · ${plural(totals.references, 'référence')} · ${formatEur(totals.value)} déclarés`
              : 'Vos bouteilles et leur valeur déclarée'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.scanButton}
          onPress={() => navigation.navigate('ScanTab')}
          accessibilityRole="button"
          accessibilityLabel="Scanner une étiquette"
        >
          <Feather name="camera" size={18} color={colors.white} />
        </TouchableOpacity>
      </View>
      <Input
        placeholder="Rechercher (nom, appellation, millésime)"
        value={filter.search}
        onChangeText={(search) => setFilter({ search })}
        icon={<Feather name="search" size={16} color={colors.text.tertiary} />}
        autoCorrect={false}
        testID="cave-search"
        clearButtonMode="while-editing"
      />
      {countries.length > 1 ? (
        <FilterBar
          filters={countryFilters}
          selected={countryKey(filter.country)}
          onSelect={(key) => setFilter({ country: key === 'all' ? 'all' : key === 'Autre' ? null : (key as RegionCountry) })}
        />
      ) : null}
      {regions.length > 1 ? (
        <FilterBar filters={regionFilters} selected={filter.region} onSelect={(key) => setFilter({ region: key as Region | 'all' })} />
      ) : null}
      <FilterBar filters={SORTS} selected={filter.sort} onSelect={(key) => setFilter({ sort: key as CellarFilter['sort'] })} />
      {cellar.error ? <ErrorNotice message={cellar.error} onRetry={() => void cellar.refresh()} /> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <BottleRow bottle={item} onPress={() => navigation.navigate('BottleDetail', { bottleId: item.id })} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          cellar.loading ? (
            <LoadingView label="Chargement de la cave…" />
          ) : cellar.error ? undefined : bottles.length === 0 ? (
            <EmptyState
              title="Votre cave est vide"
              message="Scannez l'étiquette d'une bouteille : la fiche est pré-remplie, vous la vérifiez puis l'ajoutez."
              icon={<Feather name="inbox" size={28} color={colors.wine[700]} />}
              action={<Button title="Scanner une étiquette" variant="wine" onPress={() => navigation.navigate('ScanTab')} />}
            />
          ) : (
            <EmptyState title="Aucun vin ne correspond" message="Modifiez la recherche ou les filtres." />
          )
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={cellar.refreshing} onRefresh={() => void cellar.refresh()} tintColor={colors.wine[700]} />}
        keyboardShouldPersistTaps="handled"
        testID="cave-list"
      />
    </SafeAreaView>
  );
}

export default CaveScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.secondary },
  flex: { flex: 1 },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.huge },
  headerBlock: { gap: spacing.sm, paddingBottom: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.base },
  title: { fontFamily: typography.families.heading, fontSize: typography.sizes.h1, color: colors.text.primary },
  subtitle: { fontFamily: typography.families.body, fontSize: typography.sizes.bodyXs, color: colors.text.tertiary, marginTop: spacing.xxs },
  scanButton: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.wine[700], alignItems: 'center', justifyContent: 'center' },
  separator: { height: 1, backgroundColor: colors.border.subtle },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.md },
  rowIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  rowInfo: { flex: 1, gap: spacing.xxs },
  rowName: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.body, color: colors.text.primary },
  rowMeta: { fontFamily: typography.families.body, fontSize: typography.sizes.caption, color: colors.text.tertiary },
  rowValues: { alignItems: 'flex-end', gap: spacing.xxs },
  rowQty: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.caption, color: colors.text.secondary },
  rowValue: { fontFamily: typography.families.heading, fontSize: typography.sizes.bodySm, color: colors.text.primary },
});
