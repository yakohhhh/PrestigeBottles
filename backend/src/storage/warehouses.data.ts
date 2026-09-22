import { CustodyType } from '../shared/types';

export interface Warehouse {
  id: string;
  name: string;
  type: Exclude<CustodyType, 'domicile'>;
  location: string;
  /** Conditions de conservation garanties par le partenaire. */
  conditions: string;
  /** Coût de garde indicatif par bouteille et par an (EUR). */
  annualFeePerBottleEur: number;
}

/** Entrepôts partenaires (référentiel embarqué, en attendant l'onboarding réel). */
export const WAREHOUSES: Warehouse[] = [
  {
    id: 'wh-bordeaux-pro',
    name: 'Prestige Cellar Bordeaux',
    type: 'entrepot-pro',
    location: 'Bordeaux, France',
    conditions: '12-14°C, hygrométrie 70-75%, assurance incluse',
    annualFeePerBottleEur: 2.4,
  },
  {
    id: 'wh-beaune-pro',
    name: 'Cave Professionnelle de Beaune',
    type: 'entrepot-pro',
    location: 'Beaune, France',
    conditions: '12°C constant, hygrométrie contrôlée, inventaire trimestriel',
    annualFeePerBottleEur: 2.1,
  },
  {
    id: 'wh-geneve-douane',
    name: 'Ports Francs de Genève',
    type: 'sous-douane',
    location: 'Genève, Suisse',
    conditions: 'Suspension de droits & TVA, 13°C, traçabilité scellée',
    annualFeePerBottleEur: 4.5,
  },
  {
    id: 'wh-le-havre-douane',
    name: 'Entrepôt Sous Douane Le Havre',
    type: 'sous-douane',
    location: 'Le Havre, France',
    conditions: 'Régime suspensif douanier, 12-14°C, expédition internationale',
    annualFeePerBottleEur: 3.8,
  },
];
