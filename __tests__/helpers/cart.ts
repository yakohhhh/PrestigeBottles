import { useCartStore } from "@/lib/cart/store";

/** Le store est un singleton de module : chaque test repart d'un panier vide
 *  et d'un stockage vierge. */
export function resetCart() {
  localStorage.clear();
  useCartStore.setState(useCartStore.getInitialState(), true);
}
