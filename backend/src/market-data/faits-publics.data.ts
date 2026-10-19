/**
 * Faits publics sourcés : prix réels publiés, relevés à la main, un par ligne,
 * chacun avec l'URL de sa page source (docs/donnees-faits-publics.md).
 *
 * Lu par le connecteur `faits-publics` (connectors/faits-publics.connector.ts) :
 * chaque ligne suit le gabarit d'import (docs/templates/README.md) et passe par
 * le pipeline commun (taux BCE du jour de la vente, équivalent 75 cl, seuil de
 * 50 €, appariement exact au référentiel, dédoublonnage par `external_ref`).
 *
 * Ce qui entre :
 * - résultats d'enchères annoncés par la maison de ventes (communiqué, page de
 *   résultats) ou rapportés par un média identifié : prix réellement payé pour
 *   un lot identifié, ramené à une bouteille du format (prix du lot ÷ quantité) ;
 * - transactions explicitement publiées par une bourse (Liv-ex) : prix « in
 *   bond » (hors droits et TVA, `includes_vat: false`), caisse ramenée à la bouteille ;
 * - prix publics des monopoles d'État relevés sur la fiche produit
 *   (`prix_marchand`, TTC) : contexte, jamais une vente.
 * Ce qui n'entre pas : estimations avant-vente, lots invendus ou mixtes, cotes,
 * moyennes et indices, pages de Vivino, CellarTracker, Wine-Searcher (hors
 * articles), cote iDealwine, pages derrière connexion, collecte automatisée.
 * Aucun texte ni image des pages citées n'est reproduit.
 *
 * Ajouter une ligne : mêmes règles, `external_ref` unique et stable, URL de la
 * page lue, puis `npm test -- faits-publics` (champs, référentiel, gabarit,
 * ingestion complète). Retrait sur demande d'un ayant droit : supprimer ses
 * lignes ici et exclure les observations déjà écrites (procédure dans la doc).
 *
 * Fichier sans import ni syntaxe TypeScript non effaçable (lisible par Node).
 */

export type FaitPublicKind = 'enchere_frais_inclus' | 'enchere_marteau' | 'transaction_bourse' | 'prix_marchand';
export type FaitPublicFormat = 'demi-bouteille' | 'bouteille' | 'magnum' | 'double-magnum' | 'jeroboam' | 'rehoboam' | 'mathusalem' | 'imperiale';
export type FaitPublicWineType = 'vin_rouge' | 'vin_blanc' | 'vin_rose' | 'vin_liquoreux' | 'vin_effervescent' | 'champagne';

/** Une ligne du gabarit d'import, plus la référence de la page source (gardée dans `raw`). */
export interface FaitPublic {
  /** Nom exact du vin dans le référentiel (`referentiel.data.ts`). */
  wine_name: string;
  producer: string;
  /** Année sur 4 chiffres ou `NV`. */
  vintage: string;
  wine_type: FaitPublicWineType;
  kind: FaitPublicKind;
  /** Prix d'UNE bouteille du format, dans la devise publiée. */
  price: number;
  currency: string;
  format: FaitPublicFormat;
  /** Bouteilles du lot (ou de la caisse) dont le prix a été ramené à l'unité. */
  lot_quantity: number;
  /** Enchères : le prix publié inclut-il la commission acheteur ? */
  includes_buyer_premium?: boolean;
  buyer_premium_pct?: number;
  /** Bourse : `false` (in bond) ; prix public : `true` (TTC). */
  includes_vat?: boolean;
  /** Date de la vente, de la transaction ou du relevé (AAAA-MM-JJ). */
  observed_at: string;
  /** Pays du lieu de vente (ISO 3166-1 alpha-2). */
  country: string;
  venue: string;
  sale_name?: string;
  lot_number?: string;
  /** Page publique lue (https). */
  url: string;
  /** Référence stable : clé de dédoublonnage `faits-publics:<external_ref>`. */
  external_ref: string;
  license: string;
  source_title: string;
  source_published_at?: string;
  /** Conversion appliquée (lot, caisse), TVA, précision sur la source. */
  notes?: string;
}

/** Date du dernier relevé : aucune ligne n'est postérieure. */
export const FAITS_PUBLICS_VERSION = '2026-10-19';

export const FAITS_PUBLICS: readonly FaitPublic[] = [

];
