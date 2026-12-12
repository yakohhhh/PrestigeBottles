import { describe, expect, it } from 'vitest';
import { Bottle } from '../shared/types';
import { recommend } from './recommendation';

function makeBottle(overrides: Partial<Bottle> = {}): Bottle {
  return {
    id: 'b1',
    ownerId: 'owner-1',
    nom: 'Chateau Test',
    appellation: 'Margaux',
    region: 'Bordeaux',
    millesime: '2015',
    quantite: 2,
    valeurUnitaire: 500,
    confiance: 90,
    liquidite: 60,
    tendance12m: 2,
    addedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('recommend (#81)', () => {
  it('chaque recommandation est explicable (raisons non vides)', () => {
    const cases = [
      makeBottle(),
      makeBottle({ millesime: 'NV', region: 'Champagne' }),
      makeBottle({ tendance12m: -4, liquidite: 85 }),
      makeBottle({ region: 'Provence', millesime: '2015', liquidite: 40 }),
    ];
    for (const bottle of cases) {
      const reco = recommend(bottle);
      expect(['boire', 'garder', 'vendre']).toContain(reco.action);
      expect(reco.reasons.length).toBeGreaterThan(0);
    }
  });

  it('recommande de vendre quand la tendance des ventes baisse et que le marché est liquide (#258)', () => {
    const reco = recommend(makeBottle(), { trend12mPct: -3, liquidityScore: 82 });
    expect(reco.action).toBe('vendre');
    expect(reco.horizon).toBe('ce-trimestre');
    expect(reco.marketplacePath).toBe('/dashboard/marketplace');
    expect(reco.reasons.join(' ')).toContain('baisse');
  });

  it('« liquidité élevée » = niveau « haute » partagé (≥ 75) : 72 est moyenne, aucune vente conseillée (#258)', () => {
    // Tendance en baisse : vendre seulement si la liquidité est haute.
    expect(recommend(makeBottle(), { trend12mPct: -3, liquidityScore: 72 }).action).not.toBe('vendre');
    expect(recommend(makeBottle(), { trend12mPct: -3, liquidityScore: 75 }).action).toBe('vendre');
    // Bouteille au-delà de sa fenêtre : vente rapide seulement si la liquidité est haute.
    const past = makeBottle({ region: 'Provence', millesime: '2015' });
    expect(recommend(past, { liquidityScore: 74 }).action).toBe('boire');
    expect(recommend(past, { liquidityScore: 75 }).action).toBe('vendre');
  });

  it('ignore la tendance et la liquidité saisies sur la bouteille (#258)', () => {
    // Saisies « baisse + très liquide » : sans ventes calculées, aucune règle de vente ne se déclenche.
    const reco = recommend(makeBottle({ tendance12m: -3, liquidite: 82 }));
    expect(reco.action).not.toBe('vendre');
    expect(reco.reasons.join(' ')).not.toContain('82/100');
  });

  it('recommande de vendre en cas de forte plus-value et de momentum faible', () => {
    const reco = recommend(makeBottle({ valeurUnitaire: 500, tendance12m: 1 }), { marketMidEur: 700 });
    expect(reco.action).toBe('vendre');
    expect(reco.reasons.join(' ')).toContain('supérieure');
  });

  it('recommande de boire une bouteille au-delà de sa fenêtre, peu liquide', () => {
    const reco = recommend(makeBottle({ region: 'Provence', millesime: '2015', liquidite: 40 }));
    expect(reco.action).toBe('boire');
    expect(reco.reasons.join(' ')).toContain('fenêtre de dégustation');
  });

  it('recommande de vendre une bouteille dépassée mais encore liquide', () => {
    const reco = recommend(makeBottle({ region: 'Provence', millesime: '2015' }), { liquidityScore: 85 });
    expect(reco.action).toBe('vendre');
    expect(reco.reasons.join(' ')).toContain('85/100');
  });

  it('liquidité inconnue d\'une bouteille dépassée : boire, en le disant', () => {
    const reco = recommend(makeBottle({ region: 'Provence', millesime: '2015', liquidite: 85 }), { liquidityScore: null });
    expect(reco.action).toBe('boire');
    expect(reco.reasons.join(' ')).toContain('Liquidité inconnue');
  });

  it('recommande la garde longue pour un millésime jeune', () => {
    const reco = recommend(makeBottle({ millesime: '2022' }));
    expect(reco.action).toBe('garder');
    expect(reco.horizon).toBe('long-terme');
    expect(reco.drinkWindow).toMatchObject({ from: 2030, to: 2057, status: 'en-garde' });
  });

  it('recommande de garder une bouteille dans sa fenêtre avec tendance positive', () => {
    const reco = recommend(makeBottle({ millesime: '2015' }), { trend12mPct: 6 });
    expect(reco.action).toBe('garder');
    expect(reco.reasons.join(' ')).toContain('fenêtre de dégustation');
  });

  it('oriente les cuvées non millésimées vers la consommation', () => {
    const reco = recommend(makeBottle({ millesime: 'NV', region: 'Champagne', tendance12m: -1 }));
    expect(reco.action).toBe('boire');
    expect(reco.reasons.join(' ')).toContain('non millésimée');
  });

  it('est déterministe', () => {
    const bottle = makeBottle();
    expect(recommend(bottle)).toEqual(recommend(bottle));
  });
});
