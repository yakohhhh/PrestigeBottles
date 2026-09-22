import { describe, expect, it } from 'vitest';
import { checkAuthenticity } from './authenticity';

const CLEAN_PETRUS = {
  nom: 'Petrus',
  appellation: 'Pomerol',
  region: 'Bordeaux' as const,
  millesime: '2010',
  valeurUnitaire: 3450,
};

describe('checkAuthenticity (#73)', () => {
  it('laisse passer une bouteille cohérente', () => {
    const result = checkAuthenticity(CLEAN_PETRUS, 3500);
    expect(result.verdict).toBe('ok');
    expect(result.riskScore).toBe(0);
    expect(result.flags).toHaveLength(0);
  });

  it('signale un millésime futur comme suspect', () => {
    const result = checkAuthenticity({ ...CLEAN_PETRUS, millesime: '2035' }, 3500);
    expect(result.verdict).toBe('suspect');
    expect(result.flags.some((f) => f.code === 'millesime-futur' && f.severity === 'critique')).toBe(true);
  });

  it('signale un domaine connu déclaré dans la mauvaise région', () => {
    const result = checkAuthenticity({ ...CLEAN_PETRUS, region: 'Bourgogne' }, 3500);
    expect(result.verdict).toBe('suspect');
    expect(result.flags.some((f) => f.code === 'region-incoherente')).toBe(true);
  });

  it('signale une appellation incompatible avec le domaine', () => {
    const result = checkAuthenticity(
      { ...CLEAN_PETRUS, appellation: 'Meursault' },
      3500,
    );
    expect(result.flags.some((f) => f.code === 'appellation-incoherente')).toBe(true);
    expect(result.verdict).toBe('suspect');
  });

  it('signale un prix aberrant par rapport aux comparables', () => {
    const overpriced = checkAuthenticity({ ...CLEAN_PETRUS, valeurUnitaire: 12000 }, 3500);
    expect(overpriced.verdict).toBe('a-verifier');
    expect(overpriced.flags.some((f) => f.code === 'prix-aberrant-haut')).toBe(true);

    const tooCheap = checkAuthenticity({ ...CLEAN_PETRUS, valeurUnitaire: 500 }, 3500);
    expect(tooCheap.flags.some((f) => f.code === 'prix-aberrant-bas')).toBe(true);
  });

  it('signale un NV hors Champagne en avertissement', () => {
    const result = checkAuthenticity(
      { nom: 'Domaine Quelconque', appellation: 'Chinon', region: 'Loire', millesime: 'NV', valeurUnitaire: 20 },
      null,
    );
    expect(result.verdict).toBe('a-verifier');
    expect(result.flags.some((f) => f.code === 'nv-hors-champagne')).toBe(true);
  });

  it('accepte le NV en Champagne', () => {
    const result = checkAuthenticity(
      { nom: 'Krug Grande Cuvee', appellation: 'Champagne Brut', region: 'Champagne', millesime: 'NV', valeurUnitaire: 180 },
      175,
    );
    expect(result.verdict).toBe('ok');
  });

  it('signale un millésime faible vendu au prix fort (pattern de faux connu)', () => {
    const result = checkAuthenticity(
      { ...CLEAN_PETRUS, millesime: '2013', valeurUnitaire: 4000 },
      2000,
    );
    expect(result.flags.some((f) => f.code === 'millesime-faible-surcote')).toBe(true);
  });

  it('borne le score de risque à 100 et cumule les signaux', () => {
    const result = checkAuthenticity(
      { nom: 'Petrus', appellation: 'Meursault', region: 'Bourgogne', millesime: '2035', valeurUnitaire: 50000 },
      3500,
    );
    expect(result.riskScore).toBeLessThanOrEqual(100);
    expect(result.flags.length).toBeGreaterThanOrEqual(3);
    expect(result.verdict).toBe('suspect');
  });
});
