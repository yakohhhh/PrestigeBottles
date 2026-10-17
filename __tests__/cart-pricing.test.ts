import { describe, expect, it } from "vitest";
import {
  computeCartTotals,
  FREE_SHIPPING_THRESHOLD,
  SHIPPING_FLAT_FEE,
} from "@/lib/cart/pricing";

describe("computeCartTotals", () => {
  it("renvoie des totaux nuls pour un panier vide, livraison comprise", () => {
    expect(computeCartTotals([])).toEqual({
      articles: 0,
      sousTotal: 0,
      livraison: 0,
      total: 0,
      tva: 0,
      resteAvantLivraisonOfferte: 0,
    });
  });

  it("additionne les lignes et facture la livraison sous le seuil", () => {
    const totals = computeCartTotals([
      { prix: 185, quantite: 2 },
      { prix: 220, quantite: 1 },
    ]);
    expect(totals.articles).toBe(3);
    expect(totals.sousTotal).toBe(590);
    expect(totals.livraison).toBe(SHIPPING_FLAT_FEE);
    expect(totals.total).toBe(590 + SHIPPING_FLAT_FEE);
    expect(totals.resteAvantLivraisonOfferte).toBe(FREE_SHIPPING_THRESHOLD - 590);
  });

  it("offre la livraison à partir du seuil, seuil inclus", () => {
    const totals = computeCartTotals([{ prix: FREE_SHIPPING_THRESHOLD, quantite: 1 }]);
    expect(totals.livraison).toBe(0);
    expect(totals.total).toBe(FREE_SHIPPING_THRESHOLD);
    expect(totals.resteAvantLivraisonOfferte).toBe(0);
  });

  it("extrait la TVA à 20 % d'un total TTC", () => {
    // 1 200 € TTC = 1 000 € HT + 200 € de TVA.
    expect(computeCartTotals([{ prix: 1200, quantite: 1 }]).tva).toBe(200);
    // 619 € TTC (590 + 29 de livraison) → 515,83 € HT, 103,17 € de TVA.
    expect(
      computeCartTotals([
        { prix: 185, quantite: 2 },
        { prix: 220, quantite: 1 },
      ]).tva,
    ).toBe(103.17);
  });

  it("calcule au centime sans erreur d'arrondi flottant", () => {
    const totals = computeCartTotals([
      { prix: 0.1, quantite: 1 },
      { prix: 0.2, quantite: 1 },
    ]);
    expect(totals.sousTotal).toBe(0.3);
  });
});
