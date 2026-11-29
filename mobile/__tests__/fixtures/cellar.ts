import type { Bottle } from '../../src/api/types';

export function bottle(overrides: Partial<Bottle> & { id: string }): Bottle {
  return {
    nom: 'Château Margaux',
    appellation: 'Margaux',
    region: 'Bordeaux',
    millesime: '2015',
    quantite: 1,
    valeurUnitaire: 0,
    confiance: 0,
    liquidite: 0,
    tendance12m: 0,
    addedAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  };
}

export const cellar: Bottle[] = [
  bottle({ id: 'b1', nom: 'Château Margaux', millesime: '2015', quantite: 6, valeurUnitaire: 380, confiance: 90, liquidite: 80, addedAt: '2026-10-01T10:00:00Z' }),
  bottle({ id: 'b2', nom: 'Côte-Rôtie La Landonne', appellation: 'Côte-Rôtie', region: 'Rhone', millesime: '2012', quantite: 2, valeurUnitaire: 250, addedAt: '2026-11-02T10:00:00Z' }),
  bottle({ id: 'b3', nom: 'Dom Pérignon', appellation: 'Champagne', region: 'Champagne', millesime: 'NV', quantite: 3, valeurUnitaire: 0, confiance: 70, addedAt: '2026-09-01T10:00:00Z' }),
  bottle({ id: 'b4', nom: 'Vega Sicilia Único', appellation: 'Ribera del Duero', region: 'RiberaDelDuero', millesime: '2010', quantite: 1, valeurUnitaire: 420, liquidite: 60, addedAt: '2026-11-20T10:00:00Z' }),
];
