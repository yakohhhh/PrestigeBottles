"use client";

import { useState } from "react";
import { Minus, Plus, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCart } from "@/context/cart-context";
import type { Product } from "@/lib/catalog/products";

/**
 * Sélecteur de quantité + ajout au panier de la fiche produit (#28).
 *
 * La quantité est plafonnée par le stock de l'annonce, et le bouton se
 * désactive quand la référence est déjà au complet dans le panier.
 */
export function AddToCart({ product }: { product: Product }) {
  const { addItem, items, openCart } = useCart();
  const [quantite, setQuantite] = useState(1);

  const dejaAuPanier = items.find((item) => item.slug === product.slug)?.quantite ?? 0;
  const restant = Math.max(product.quantite - dejaAuPanier, 0);
  const epuise = restant === 0;

  // Le stock restant diminue à mesure qu'on ajoute : on reclampe l'affichage.
  const quantiteEffective = Math.min(quantite, Math.max(restant, 1));

  const handleAdd = () => {
    addItem(product, quantiteEffective);
    setQuantite(1);
    toast.success(
      `${product.nom} ${product.millesime} ajouté au panier`,
      {
        description: quantiteEffective > 1 ? `${quantiteEffective} bouteilles` : "1 bouteille",
        action: { label: "Voir le panier", onClick: openCart },
      },
    );
  };

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-lg border border-surface-border bg-surface-card">
          <button
            type="button"
            onClick={() => setQuantite((value) => Math.max(1, value - 1))}
            disabled={epuise || quantiteEffective <= 1}
            aria-label="Diminuer la quantité"
            className="flex h-11 w-11 items-center justify-center rounded-l-lg text-charcoal transition-colors hover:bg-surface-bg disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <output
            aria-live="polite"
            aria-label="Quantité"
            className="w-12 text-center text-base font-semibold text-charcoal"
          >
            {quantiteEffective}
          </output>
          <button
            type="button"
            onClick={() => setQuantite((value) => Math.min(restant, value + 1))}
            disabled={epuise || quantiteEffective >= restant}
            aria-label="Augmenter la quantité"
            className="flex h-11 w-11 items-center justify-center rounded-r-lg text-charcoal transition-colors hover:bg-surface-bg disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <Button
          variant="wine"
          size="lg"
          onClick={handleAdd}
          disabled={epuise}
          className="flex-1 min-w-[14rem]"
        >
          <ShoppingCart className="mr-2 h-4 w-4" aria-hidden="true" />
          {epuise ? "Stock épuisé" : "Ajouter au panier"}
        </Button>
      </div>

      {dejaAuPanier > 0 && (
        <p className="mt-3 text-sm text-slate" aria-live="polite">
          {dejaAuPanier} bouteille{dejaAuPanier > 1 ? "s" : ""} déjà dans votre panier
          {restant > 0 && ` — ${restant} encore disponible${restant > 1 ? "s" : ""}`}.
        </p>
      )}
    </div>
  );
}
