/**
 * Calcul des totaux du panier (#29).
 *
 * Les prix du catalogue sont des prix TTC, comme tout prix affiché à un
 * particulier en France : la TVA n'est donc pas ajoutée, elle est extraite du
 * total pour être affichée (« dont TVA »). Le taux applicable au vin est le
 * taux normal de 20 %.
 *
 * Les calculs se font en centimes entiers : additionner des euros en virgule
 * flottante produit des écarts (0,1 + 0,2) qui finissent par se voir sur un
 * récapitulatif.
 *
 * Ces montants servent à l'affichage. Le checkout devra les recalculer côté
 * serveur à partir du catalogue : le panier vit chez le client et ses prix
 * sont des instantanés pris au moment de l'ajout.
 */

import { euroFormatter } from "@/i18n/intl";

/** Taux de TVA appliqué aux vins et champagnes. */
export const TVA_RATE = 0.2;

/** Forfait de livraison assurée, TTC. */
export const SHIPPING_FLAT_FEE = 29;

/** Sous-total TTC à partir duquel la livraison est offerte. */
export const FREE_SHIPPING_THRESHOLD = 1000;

export interface PricedLine {
  prix: number;
  quantite: number;
}

export interface CartTotals {
  /** Nombre total de bouteilles, toutes références confondues. */
  articles: number;
  /** Somme des lignes, TTC. */
  sousTotal: number;
  livraison: number;
  /** Total à payer, TTC. */
  total: number;
  /** Part de TVA comprise dans le total. */
  tva: number;
  /** Montant restant avant la livraison offerte (0 quand elle l'est). */
  resteAvantLivraisonOfferte: number;
}

const toCents = (euros: number) => Math.round(euros * 100);
const toEuros = (cents: number) => cents / 100;

export function computeCartTotals(lines: readonly PricedLine[]): CartTotals {
  const articles = lines.reduce((sum, line) => sum + line.quantite, 0);
  const sousTotalCents = lines.reduce(
    (sum, line) => sum + toCents(line.prix) * line.quantite,
    0,
  );

  // Panier vide : rien à livrer, donc pas de frais.
  const livraisonOfferte = sousTotalCents >= toCents(FREE_SHIPPING_THRESHOLD);
  const livraisonCents =
    articles === 0 || livraisonOfferte ? 0 : toCents(SHIPPING_FLAT_FEE);

  const totalCents = sousTotalCents + livraisonCents;
  // TTC = HT × (1 + taux), donc TVA = TTC − TTC / (1 + taux).
  const tvaCents = totalCents - Math.round(totalCents / (1 + TVA_RATE));

  return {
    articles,
    sousTotal: toEuros(sousTotalCents),
    livraison: toEuros(livraisonCents),
    total: toEuros(totalCents),
    tva: toEuros(tvaCents),
    resteAvantLivraisonOfferte:
      articles === 0 || livraisonOfferte
        ? 0
        : toEuros(toCents(FREE_SHIPPING_THRESHOLD) - sousTotalCents),
  };
}

// Pas `components/dashboard/format` : le panier est monté sur toutes les pages et
// n'embarque pas le catalogue de messages (#202).
const euro = euroFormatter("fr", { precise: true });

export function formatEuro(amount: number): string {
  return euro.format(amount);
}
