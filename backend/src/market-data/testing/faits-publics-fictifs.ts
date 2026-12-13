/**
 * Ventes FICTIVES pour les tests (jamais dans le jeu `faits-publics`) : les
 * scénarios de cote (vente unique de 5 lots, 3 ventes distinctes, vin voisin,
 * alias…) s'appuyaient sur les lignes de Waddington's, retirées du jeu le
 * 2026-11-23 (fiche « à demander », revue de #225). Mêmes structures de vente,
 * maisons et prix inventés, page sur un hôte réservé (`.example`) couvert par
 * une fiche de test relue par une personne.
 *
 * Les dates sont écrites pour le jeu du 2026-11-23 (`VERSION_DE_REFERENCE`) et
 * décalées d'autant de jours que `FAITS_PUBLICS_VERSION` a avancé depuis : l'âge
 * de chaque vente (fenêtre de 36 mois, demi-vie, fraîcheur) ne bouge pas quand
 * une veille écrit une nouvelle version. Sans ce décalage, la version du
 * 2026-12-12 sortait de la fenêtre la vente B du 2023-12-05 et Louis Roederer
 * Cristal Rosé 2012 perdait sa cote (3 ventes distinctes, plus que 2).
 */
import { FaitsPublicsConnector } from '../connectors/faits-publics.connector';
import { FAITS_PUBLICS, FAITS_PUBLICS_VERSION, type FaitPublic } from '../faits-publics.data';
import { FICHES_LEGALITE } from '../legalite/fiches.data';
import type { FicheLegalite } from '../legalite/legalite';
import { slugify } from '../normalize';
import { REFERENTIEL_WINES } from '../referentiel.data';

export const HOTE_FICTIF = 'ventes-test.example';

/** Version du jeu pour laquelle les dates des ventes fictives sont écrites. */
export const VERSION_DE_REFERENCE = '2026-11-23';

function jourUtc(day: string): number {
  const time = Date.parse(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(time)) throw new Error(`date invalide : ${day}`);
  return time;
}

/** Jour du calendrier de référence (`VERSION_DE_REFERENCE`) ramené à la version courante du jeu, même âge. */
export function jourFictif(jourDeReference: string): string {
  const decalage = jourUtc(FAITS_PUBLICS_VERSION) - jourUtc(VERSION_DE_REFERENCE);
  return new Date(jourUtc(jourDeReference) + decalage).toISOString().slice(0, 10);
}

/** Fiche « autorisé » du site fictif, relue par une personne (12 mois à compter de la version du jeu). */
export const FICHE_FICTIVE: FicheLegalite = {
  ...FICHES_LEGALITE.find((fiche) => fiche.id === 'bonhams')!,
  id: 'ventes-test',
  nom: 'Maisons de ventes fictives (tests)',
  hotes: [HOTE_FICTIF],
  decision: 'autorisé',
  relecteur: 'Jeu de test fictif',
  typeRelecteur: 'humain',
  revue: FAITS_PUBLICS_VERSION,
  volume: null,
};

/**
 * Un lot vendu : maison fictive (A à D), jour de la vente au calendrier de référence (décalé par
 * `jourFictif`), numéro de lot, prix TTC frais inclus en euros.
 */
export function lot(wineName: string, vintage: string, house: string, jourDeReference: string, lotNumber: number, price: number): FaitPublic {
  const wine = REFERENTIEL_WINES.find((candidate) => candidate.name === wineName);
  if (!wine) throw new Error(`hors référentiel : ${wineName}`);
  const day = jourFictif(jourDeReference);
  const venue = `Maison Test ${house}, Paris`;
  return {
    wine_name: wine.name,
    producer: wine.producer,
    vintage,
    wine_type: wine.wineType,
    kind: 'enchere_frais_inclus',
    price,
    currency: 'EUR',
    format: 'bouteille',
    lot_quantity: 1,
    includes_buyer_premium: true,
    buyer_premium_basis: 'publie',
    observed_at: day,
    country: 'FR',
    venue,
    sale_name: `Vente ${house} ${day}`,
    lot_number: String(lotNumber),
    url: `https://${HOTE_FICTIF}/${house.toLowerCase()}/${day}/lot/${lotNumber}`,
    external_ref: `maison-test-${house.toLowerCase()}:${day}:lot-${lotNumber}:${slugify(wine.name)}:${vintage}:bouteille`,
    license: 'Vente fictive (tests)',
    source_title: `Vente fictive ${house} du ${day}`,
  };
}

export const VENTES_FICTIVES: readonly FaitPublic[] = [
  // Dom Pérignon P2 2002 : 3 lots, 2 ventes distinctes (pas de cote).
  lot('Dom Pérignon P2', '2002', 'A', '2024-06-04', 1, 450),
  lot('Dom Pérignon P2', '2002', 'A', '2024-06-04', 2, 470),
  lot('Dom Pérignon P2', '2002', 'A', '2026-06-02', 3, 520),
  // Vega Sicilia Único 2009 : 2 ventes (pas de cote) ; voisin de la Reserva Especial 2009.
  lot('Vega Sicilia Único', '2009', 'B', '2024-03-05', 4, 520),
  lot('Vega Sicilia Único', '2009', 'C', '2025-06-03', 5, 560),
  // Louis Roederer Cristal 2012 : 5 lots d'une seule vente (données insuffisantes).
  ...[300, 305, 310, 315, 320].map((price, index) => lot('Louis Roederer Cristal', '2012', 'A', '2024-06-04', 10 + index, price)),
  // Louis Roederer Cristal 2008 : voisin de Cristal Rosé 2008 (sans vente).
  lot('Louis Roederer Cristal', '2008', 'A', '2024-06-04', 20, 350),
  lot('Louis Roederer Cristal', '2008', 'A', '2024-06-04', 21, 360),
  // Krug Grande Cuvée NV : 5 lots de 2 ventes (pas de cote).
  lot('Krug Grande Cuvée', 'NV', 'A', '2024-06-04', 30, 200),
  lot('Krug Grande Cuvée', 'NV', 'A', '2024-06-04', 31, 210),
  lot('Krug Grande Cuvée', 'NV', 'D', '2025-09-16', 32, 220),
  lot('Krug Grande Cuvée', 'NV', 'D', '2025-09-16', 33, 225),
  lot('Krug Grande Cuvée', 'NV', 'D', '2025-09-16', 34, 230),
  // Louis Roederer Cristal Rosé 2012 : 6 lots, 3 ventes distinctes (cote).
  lot('Louis Roederer Cristal Rosé', '2012', 'B', '2023-12-05', 40, 700),
  lot('Louis Roederer Cristal Rosé', '2012', 'B', '2023-12-05', 41, 710),
  lot('Louis Roederer Cristal Rosé', '2012', 'C', '2025-12-02', 42, 730),
  lot('Louis Roederer Cristal Rosé', '2012', 'C', '2025-12-02', 43, 740),
  lot('Louis Roederer Cristal Rosé', '2012', 'D', '2026-03-03', 44, 750),
  lot('Louis Roederer Cristal Rosé', '2012', 'D', '2026-03-03', 45, 760),
  // Dominus 2013 : 6 lots, 4 ventes distinctes (cote).
  lot('Dominus', '2013', 'B', '2023-12-05', 50, 280),
  lot('Dominus', '2013', 'C', '2024-12-03', 51, 290),
  lot('Dominus', '2013', 'C', '2024-12-03', 52, 295),
  lot('Dominus', '2013', 'D', '2026-03-03', 53, 300),
  lot('Dominus', '2013', 'D', '2026-03-03', 54, 310),
  lot('Dominus', '2013', 'A', '2026-09-15', 55, 320),
  // Sassicaia 2016 : 5 lots, 4 ventes distinctes (cote).
  lot('Sassicaia', '2016', 'C', '2025-12-02', 60, 300),
  lot('Sassicaia', '2016', 'D', '2026-03-03', 61, 310),
  lot('Sassicaia', '2016', 'A', '2026-06-02', 62, 320),
  lot('Sassicaia', '2016', 'A', '2026-06-02', 63, 330),
  lot('Sassicaia', '2016', 'B', '2026-09-15', 64, 340),
  // Sassicaia 2020 : 3 lots, 3 ventes distinctes (cote, perdue si une vente est exclue).
  lot('Sassicaia', '2020', 'C', '2024-12-03', 70, 260),
  lot('Sassicaia', '2020', 'D', '2026-03-03', 71, 275),
  lot('Sassicaia', '2020', 'A', '2026-06-02', 72, 290),
];

/** Le jeu réel plus les ventes fictives, et le registre de légalité plus la fiche du site fictif. */
export const JEU_AVEC_VENTES_FICTIVES: readonly FaitPublic[] = [...FAITS_PUBLICS, ...VENTES_FICTIVES];
export const FICHES_AVEC_FICHE_FICTIVE: readonly FicheLegalite[] = [...FICHES_LEGALITE, FICHE_FICTIVE];

/** Connecteur `faits-publics` sur le jeu réel complété des ventes fictives. */
export function connecteurAvecVentesFictives(): FaitsPublicsConnector {
  return new FaitsPublicsConnector(JEU_AVEC_VENTES_FICTIVES, FAITS_PUBLICS_VERSION, FICHES_AVEC_FICHE_FICTIVE);
}
