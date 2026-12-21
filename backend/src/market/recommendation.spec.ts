import { describe, expect, it } from 'vitest';
import { Bottle } from '../shared/types';
import type { SourcedDrinkRange } from './drink-window';
import { recommend } from './recommendation';

const YEAR = new Date().getFullYear();
const SOURCE = 'grapeminds, fiche du vin';
/** Plages sourcées relatives à l'année en cours. */
const PAST: SourcedDrinkRange = { fromYear: YEAR - 15, toYear: YEAR - 2, source: SOURCE };
const YOUNG: SourcedDrinkRange = { fromYear: YEAR + 4, toYear: YEAR + 30, source: SOURCE };
const OPEN: SourcedDrinkRange = { fromYear: YEAR - 2, toYear: YEAR + 20, source: SOURCE };
const LATE: SourcedDrinkRange = { fromYear: YEAR - 20, toYear: YEAR + 2, source: SOURCE };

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

describe('recommend (#81, #79)', () => {
  it('bouteille suspecte : aucun conseil, même si les ventes du vin pousseraient à vendre (#73, #79)', () => {
    const market = { trend12mPct: -10, liquidityScore: 100, marketMidEur: 2000 };
    expect(recommend(makeBottle(), market)?.action).toBe('vendre');
    expect(recommend(makeBottle(), { ...market, suspect: true })).toBeNull();
  });

  it('fenêtre inconnue (aucune source) et aucune règle de marché : aucune recommandation', () => {
    // La Rioja Alta Gran Reserva 904 2010 : « dépassée » avec l'ancien barème « Autre » (3 à 15 ans), sans source.
    const gr904 = makeBottle({ nom: 'La Rioja Alta Gran Reserva 904', appellation: 'Rioja', region: 'Rioja', millesime: '2010' });
    expect(recommend(gr904)).toBeNull();
    expect(recommend(gr904, { liquidityScore: 85 })).toBeNull();
    // Cuvée non millésimée : pas de fenêtre, donc pas de « boire » par défaut.
    expect(recommend(makeBottle({ millesime: 'NV', region: 'Champagne' }), { trend12mPct: -1 })).toBeNull();
  });

  it('chaque recommandation est explicable (raisons non vides) et sans lien vers la marketplace', () => {
    const cases = [
      recommend(makeBottle(), { drinkRange: OPEN }),
      recommend(makeBottle(), { trend12mPct: -4, liquidityScore: 85 }),
      recommend(makeBottle(), { drinkRange: PAST, liquidityScore: 40 }),
      recommend(makeBottle(), { marketMidEur: 700 }),
    ];
    for (const reco of cases) {
      expect(reco).not.toBeNull();
      expect(['boire', 'garder', 'vendre']).toContain(reco!.action);
      expect(reco!.reasons.length).toBeGreaterThan(0);
      expect(reco).not.toHaveProperty('marketplacePath');
    }
  });

  it('cite la source de la fenêtre dans les raisons', () => {
    const reco = recommend(makeBottle(), { drinkRange: PAST, liquidityScore: 40 })!;
    expect(reco.drinkWindow).toMatchObject({ source: SOURCE, status: 'depassee' });
    expect(reco.reasons.join(' ')).toContain(`source : ${SOURCE}`);
  });

  it('recommande de vendre quand la tendance des ventes baisse et que le marché est liquide (#258), même sans fenêtre', () => {
    const reco = recommend(makeBottle(), { trend12mPct: -3, liquidityScore: 82 })!;
    expect(reco.action).toBe('vendre');
    expect(reco.horizon).toBe('ce-trimestre');
    expect(reco.reasons.join(' ')).toContain('baisse');
  });

  it('« liquidité élevée » = niveau « haute » partagé (≥ 75) : 72 est moyenne, aucune vente conseillée (#258)', () => {
    expect(recommend(makeBottle(), { trend12mPct: -3, liquidityScore: 72 })?.action).not.toBe('vendre');
    expect(recommend(makeBottle(), { trend12mPct: -3, liquidityScore: 75 })?.action).toBe('vendre');
    // Au-delà de la fenêtre sourcée : vente rapide seulement si la liquidité est haute.
    expect(recommend(makeBottle(), { drinkRange: PAST, liquidityScore: 74 })?.action).toBe('boire');
    expect(recommend(makeBottle(), { drinkRange: PAST, liquidityScore: 75 })?.action).toBe('vendre');
  });

  it('ignore la tendance et la liquidité saisies sur la bouteille (#258)', () => {
    // Saisies « baisse + très liquide » : sans ventes calculées, aucune règle de vente ne se déclenche.
    const reco = recommend(makeBottle({ tendance12m: -3, liquidite: 82 }), { drinkRange: OPEN })!;
    expect(reco.action).not.toBe('vendre');
    expect(reco.reasons.join(' ')).not.toContain('82/100');
  });

  it('recommande de vendre en cas de forte plus-value et de momentum faible', () => {
    const reco = recommend(makeBottle({ valeurUnitaire: 500 }), { marketMidEur: 700, trend12mPct: 1 })!;
    expect(reco.action).toBe('vendre');
    expect(reco.horizon).toBe('12-mois');
    expect(reco.reasons.join(' ')).toContain('supérieure');
  });

  it('recommande de boire une bouteille au-delà de sa fenêtre sourcée, peu liquide', () => {
    const reco = recommend(makeBottle(), { drinkRange: PAST, liquidityScore: 40 })!;
    expect(reco.action).toBe('boire');
    expect(reco.reasons.join(' ')).toContain('fenêtre de dégustation');
  });

  it('recommande de vendre une bouteille dépassée mais encore liquide', () => {
    const reco = recommend(makeBottle(), { drinkRange: PAST, liquidityScore: 85 })!;
    expect(reco.action).toBe('vendre');
    expect(reco.reasons.join(' ')).toContain('85/100');
  });

  it('liquidité inconnue d\'une bouteille dépassée : boire, en le disant', () => {
    const reco = recommend(makeBottle({ liquidite: 85 }), { drinkRange: PAST, liquidityScore: null })!;
    expect(reco.action).toBe('boire');
    expect(reco.reasons.join(' ')).toContain('Liquidité inconnue');
  });

  it('recommande la garde longue avant la fenêtre sourcée', () => {
    const reco = recommend(makeBottle({ millesime: '2022' }), { drinkRange: YOUNG })!;
    expect(reco.action).toBe('garder');
    expect(reco.horizon).toBe('long-terme');
    expect(reco.drinkWindow).toMatchObject({ from: YOUNG.fromYear, to: YOUNG.toYear, status: 'en-garde' });
  });

  it('recommande de garder une bouteille dans sa fenêtre avec tendance positive', () => {
    const reco = recommend(makeBottle(), { drinkRange: OPEN, trend12mPct: 6 })!;
    expect(reco.action).toBe('garder');
    expect(reco.reasons.join(' ')).toContain('fenêtre de dégustation');
  });

  it('seconde moitié de la fenêtre sourcée : boire sous 12 mois', () => {
    const reco = recommend(makeBottle(), { drinkRange: LATE })!;
    expect(reco).toMatchObject({ action: 'boire', horizon: '12-mois' });
  });

  it('est déterministe', () => {
    const bottle = makeBottle();
    expect(recommend(bottle, { drinkRange: OPEN })).toEqual(recommend(bottle, { drinkRange: OPEN }));
  });
});
