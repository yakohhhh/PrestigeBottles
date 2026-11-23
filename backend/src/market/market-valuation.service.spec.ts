import { describe, expect, it } from 'vitest';
import { MarketValuationService } from './market-valuation.service';
import { LocalSnapshotSource } from './sources/local-snapshot.source';

function makeService(): MarketValuationService {
  return new MarketValuationService([new LocalSnapshotSource()]);
}

describe('MarketValuationService (#69)', () => {
  it('valorise une bouteille connue de façon cohérente avec le marché', async () => {
    const service = makeService();
    const result = await service.estimate({ nom: 'Petrus', millesime: '2010' });

    expect(result.basis).toBe('ventes-comparables');
    // Comparables snapshot entre 3410 et 3620 € : la médiane pondérée doit rester dans la fourchette.
    expect(result.estimatedMid).toBeGreaterThanOrEqual(3400);
    expect(result.estimatedMid).toBeLessThanOrEqual(3650);
    expect(result.estimatedLow!).toBeLessThanOrEqual(result.estimatedMid!);
    expect(result.estimatedHigh!).toBeGreaterThanOrEqual(result.estimatedMid!);
  });

  it('expose ses sources, ses comparables et sa date (#69 traçabilité)', async () => {
    const service = makeService();
    const result = await service.estimate({ nom: 'Chateau Margaux', millesime: '2015' });

    expect(result.sources.length).toBeGreaterThanOrEqual(3);
    expect(result.comparablesUsed.length).toBeGreaterThanOrEqual(3);
    for (const comparable of result.comparablesUsed) {
      expect(comparable.source).toBeTruthy();
      expect(comparable.saleDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(comparable.weight).toBeGreaterThan(0);
    }
    expect(new Date(result.asOf).getTime()).not.toBeNaN();
  });

  it('normalise les formats (un magnum ne fausse pas la médiane)', async () => {
    const service = makeService();
    const result = await service.estimate({ nom: 'Chateau Margaux', millesime: '2015' });

    const magnum = result.comparablesUsed.find((c) => c.format === 'magnum');
    expect(magnum).toBeDefined();
    expect(magnum!.normalizedPriceEur).toBe(Math.round(magnum!.priceEur / 2));
    // Le prix magnum brut (~1980 €) ne doit pas tirer la médiane hors marché bouteille.
    expect(result.estimatedMid).toBeLessThan(1200);
  });

  it('est reproductible : deux appels identiques donnent la même estimation', async () => {
    const service = makeService();
    const a = await service.estimate({ nom: 'Lafite Rothschild', millesime: '2009' });
    const b = await service.estimate({ nom: 'Lafite Rothschild', millesime: '2009' });

    expect(a.estimatedLow).toBe(b.estimatedLow);
    expect(a.estimatedMid).toBe(b.estimatedMid);
    expect(a.estimatedHigh).toBe(b.estimatedHigh);
    expect(a.stats).toEqual(b.stats);
  });

  it('tolère les variantes de casse et d\'accents dans le nom', async () => {
    const service = makeService();
    const result = await service.estimate({ nom: 'CHÂTEAU MARGAUX', millesime: '2015' });
    expect(result.basis).toBe('ventes-comparables');
  });

  it('renvoie « données insuffisantes » sans aucun chiffre quand il manque des comparables', async () => {
    const service = makeService();
    const result = await service.estimate({
      nom: 'Domaine Totalement Inconnu',
      millesime: '2018',
      appellation: 'Chinon',
    });

    expect(result.basis).toBe('donnees-insuffisantes');
    expect(result.estimatedLow).toBeNull();
    expect(result.estimatedMid).toBeNull();
    expect(result.estimatedHigh).toBeNull();
    expect(result.insufficientReason).toContain('Données insuffisantes');
    expect(result.insufficientReason).toContain('aucune vente conclue');
    expect(result.comparablesUsed).toHaveLength(0);
    expect(result.sources).toHaveLength(0);
    expect(result.stats.comparablesCount).toBe(0);
    expect(result).not.toHaveProperty('fallbackReason');
  });

  it('une appellation ou un domaine « connus » ne suffisent pas : pas de barème de repli', async () => {
    const service = makeService();
    const result = await service.estimate({ nom: 'Terres de Schistes', millesime: '2018', appellation: 'Saint-Joseph' });
    expect(result.basis).toBe('donnees-insuffisantes');
    expect(result.estimatedMid).toBeNull();
  });

  it('expose les ventes trouvées sous le seuil, sans publier de cote', async () => {
    const sale = (priceEur: number, saleDate: string) => ({
      source: 'Enchères test',
      wine: 'domaine rare',
      millesime: '2015',
      priceEur,
      saleDate,
      format: 'bouteille' as const,
    });
    const service = new MarketValuationService([
      { name: 'test', findComparables: async () => [sale(120, '2026-05-01'), sale(130, '2026-06-01')] },
    ]);
    const result = await service.estimate({ nom: 'Domaine Rare', millesime: '2015' });

    expect(result.basis).toBe('donnees-insuffisantes');
    expect(result.estimatedMid).toBeNull();
    expect(result.comparablesUsed).toHaveLength(2);
    expect(result.stats.comparablesCount).toBe(2);
    expect(result.insufficientReason).toContain('2 lots vendus de 2 ventes distinctes');
  });

  it('deux bouteilles identiques d\'état différent ont des valeurs différentes (#71)', async () => {
    const service = makeService();
    const pristine = await service.estimate({
      nom: 'Petrus',
      millesime: '2010',
      condition: { ullage: 'dans-le-goulot', owc: true, storageHistory: 'cave-professionnelle' },
    });
    const damaged = await service.estimate({
      nom: 'Petrus',
      millesime: '2010',
      condition: { ullage: 'basse-epaule', labelCondition: 'abimee', storageHistory: 'domicile-non-controle' },
    });

    expect(pristine.estimatedMid!).toBeGreaterThan(damaged.estimatedMid!);
    expect(pristine.conditionImpact.adjustments.length).toBeGreaterThan(0);
    expect(damaged.conditionImpact.adjustments.length).toBeGreaterThan(0);
  });
});
