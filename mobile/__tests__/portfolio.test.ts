import {
  aggregateByRegion,
  cellarTotals,
  countriesOf,
  DEFAULT_FILTER,
  filterBottles,
  normalizeSearch,
  regionsOf,
  sortAlerts,
  topByDeclaredValue,
} from '../src/features/portfolio';
import type { CellarAlert } from '../src/api/types';
import { bottle, cellar } from './fixtures/cellar';

describe('totaux de la cave', () => {
  it('somme les valeurs déclarées et les quantités', () => {
    const totals = cellarTotals(cellar);
    expect(totals.value).toBe(6 * 380 + 2 * 250 + 420);
    expect(totals.bottles).toBe(12);
    expect(totals.references).toBe(4);
    expect(totals.bottlesWithoutDeclaredValue).toBe(3);
  });

  it('exclut les scores inconnus (0) des moyennes', () => {
    const totals = cellarTotals(cellar);
    // Confiance : (90×6 + 70×3) / 9
    expect(totals.averageConfidence).toBeCloseTo((90 * 6 + 70 * 3) / 9);
    // Liquidité pondérée par la valeur : (80×2280 + 60×420) / 2700
    expect(totals.weightedLiquidity).toBeCloseTo((80 * 2280 + 60 * 420) / 2700);
    expect(cellarTotals([bottle({ id: 'x' })])).toMatchObject({ averageConfidence: null, weightedLiquidity: null });
  });

  it('cave vide', () => {
    expect(cellarTotals([])).toEqual({ value: 0, bottles: 0, references: 0, bottlesWithoutDeclaredValue: 0, averageConfidence: null, weightedLiquidity: null });
  });
});

describe('répartition par région', () => {
  it('trie par valeur et calcule les parts', () => {
    const regions = aggregateByRegion(cellar);
    expect(regions.map((r) => r.region)).toEqual(['Bordeaux', 'Rhone', 'RiberaDelDuero', 'Champagne']);
    expect(regions.reduce((sum, r) => sum + r.pct, 0)).toBeCloseTo(100);
    expect(regions[0].pct).toBeCloseTo((2280 / 3200) * 100);
  });

  it('sans valeur déclarée, répartit par nombre de bouteilles', () => {
    const regions = aggregateByRegion([bottle({ id: 'a', quantite: 3 }), bottle({ id: 'b', region: 'Champagne', quantite: 1 })]);
    expect(regions.find((r) => r.region === 'Bordeaux')?.pct).toBe(75);
  });
});

describe('filtres de la cave', () => {
  it('recherche sans accents ni casse, sur plusieurs mots', () => {
    expect(normalizeSearch("  Côte-Rôtie  L'Ermite ")).toBe('cote rotie l ermite');
    expect(filterBottles(cellar, { ...DEFAULT_FILTER, search: 'cote rotie' }).map((b) => b.id)).toEqual(['b2']);
    expect(filterBottles(cellar, { ...DEFAULT_FILTER, search: 'margaux 2015' }).map((b) => b.id)).toEqual(['b1']);
    expect(filterBottles(cellar, { ...DEFAULT_FILTER, search: 'perignon' }).map((b) => b.id)).toEqual(['b3']);
    expect(filterBottles(cellar, { ...DEFAULT_FILTER, search: 'introuvable' })).toEqual([]);
  });

  it('filtre par pays puis par région (#197)', () => {
    expect(filterBottles(cellar, { ...DEFAULT_FILTER, country: 'ES' }).map((b) => b.id)).toEqual(['b4']);
    expect(filterBottles(cellar, { ...DEFAULT_FILTER, country: 'FR', region: 'Champagne' }).map((b) => b.id)).toEqual(['b3']);
    expect(countriesOf(cellar)).toEqual(['ES', 'FR']);
    expect(regionsOf(cellar, 'FR')).toEqual(['Bordeaux', 'Champagne', 'Rhone']);
    expect(countriesOf([bottle({ id: 'o', region: 'Autre' }), ...cellar])).toEqual(['ES', 'FR', null]);
  });

  it('trie par date, valeur, nom ou millésime (NV en dernier)', () => {
    expect(filterBottles(cellar, DEFAULT_FILTER).map((b) => b.id)).toEqual(['b4', 'b2', 'b1', 'b3']);
    expect(filterBottles(cellar, { ...DEFAULT_FILTER, sort: 'valeur' }).map((b) => b.id)).toEqual(['b1', 'b2', 'b4', 'b3']);
    expect(filterBottles(cellar, { ...DEFAULT_FILTER, sort: 'nom' }).map((b) => b.id)).toEqual(['b1', 'b2', 'b3', 'b4']);
    expect(filterBottles(cellar, { ...DEFAULT_FILTER, sort: 'millesime' }).map((b) => b.id)).toEqual(['b4', 'b2', 'b1', 'b3']);
  });

  it('top par valeur déclarée, sans les bouteilles non valorisées', () => {
    expect(topByDeclaredValue(cellar, 2).map((b) => b.id)).toEqual(['b1', 'b2']);
    expect(topByDeclaredValue(cellar).map((b) => b.id)).not.toContain('b3');
  });
});

it('trie les alertes de la plus grave à la moins grave', () => {
  const alert = (id: string, severity: CellarAlert['severity']): CellarAlert => ({
    id, severity, type: 'apogee-atteinte', bottleId: 'b', nom: 'n', millesime: '2015', message: 'm', suggestedAction: 's',
  });
  expect(sortAlerts([alert('1', 'info'), alert('2', 'critique'), alert('3', 'opportunite'), alert('4', 'attention')]).map((a) => a.id)).toEqual(['2', '4', '3', '1']);
});
