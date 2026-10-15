import { useEffect } from "react";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { CartProvider, useCart } from "@/context/cart-context";
import { CART_STORAGE_KEY, useCartStore } from "@/lib/cart/store";
import { getProductBySlug } from "@/lib/catalog/products";
import { resetCart } from "./helpers/cart";

// Pétrus : stock 2. Cheval Blanc : stock 4.
const petrus = getProductBySlug("chateau-petrus-2018")!;
const chevalBlanc = getProductBySlug("chateau-cheval-blanc-2016")!;

let cart: ReturnType<typeof useCart>;

function Probe() {
  const value = useCart();
  // Capture après commit, jamais pendant le rendu : assigner une variable
  // externe pendant le rendu est un effet de bord (règles des composants React).
  useEffect(() => {
    cart = value;
  });
  return (
    <div>
      <span data-testid="references">{value.items.length}</span>
      <span data-testid="articles">{value.totalArticles}</span>
      <span data-testid="prix">{value.totalPrix}</span>
    </div>
  );
}

function setup() {
  render(
    <CartProvider>
      <Probe />
    </CartProvider>,
  );
}

function stored() {
  return JSON.parse(localStorage.getItem(CART_STORAGE_KEY)!);
}

function store(items: unknown, extra: Record<string, unknown> = {}) {
  localStorage.setItem(
    CART_STORAGE_KEY,
    JSON.stringify({ state: { items, ...extra }, version: 1 }),
  );
}

describe("CartProvider", () => {
  beforeEach(() => {
    resetCart();
  });

  it("démarre vide", () => {
    setup();
    expect(screen.getByTestId("references").textContent).toBe("0");
    expect(screen.getByTestId("articles").textContent).toBe("0");
    expect(screen.getByTestId("prix").textContent).toBe("0");
  });

  it("ajoute une référence et calcule les totaux", () => {
    setup();
    act(() => cart.addItem(petrus, 2));

    expect(screen.getByTestId("references").textContent).toBe("1");
    expect(screen.getByTestId("articles").textContent).toBe("2");
    expect(screen.getByTestId("prix").textContent).toBe(String(2 * petrus.prix));
    expect(cart.items[0]).toMatchObject({
      slug: "chateau-petrus-2018",
      quantite: 2,
      stockMax: 2,
    });
  });

  it("cumule les ajouts successifs d'une même référence", () => {
    setup();
    act(() => cart.addItem(chevalBlanc, 1));
    act(() => cart.addItem(chevalBlanc, 2));

    expect(screen.getByTestId("references").textContent).toBe("1");
    expect(screen.getByTestId("articles").textContent).toBe("3");
  });

  it("plafonne la quantité au stock de l'annonce", () => {
    setup();
    act(() => cart.addItem(petrus, 99));
    expect(cart.items[0].quantite).toBe(2);

    act(() => cart.addItem(petrus, 5));
    expect(cart.items[0].quantite).toBe(2);
  });

  it("ajoute une bouteille par défaut", () => {
    setup();
    act(() => cart.addItem(petrus));
    expect(cart.items[0].quantite).toBe(1);
  });

  it("modifie une quantité, sans dépasser le stock", () => {
    setup();
    act(() => cart.addItem(chevalBlanc, 1));
    act(() => cart.setQuantite(chevalBlanc.slug, 3));
    expect(cart.items[0].quantite).toBe(3);

    act(() => cart.setQuantite(chevalBlanc.slug, 50));
    expect(cart.items[0].quantite).toBe(4);
  });

  it("retire la référence quand la quantité tombe à zéro", () => {
    setup();
    act(() => cart.addItem(petrus, 1));
    act(() => cart.setQuantite(petrus.slug, 0));
    expect(cart.items).toHaveLength(0);
  });

  it("retire une référence et vide le panier", () => {
    setup();
    act(() => cart.addItem(petrus, 1));
    act(() => cart.addItem(chevalBlanc, 1));
    expect(screen.getByTestId("references").textContent).toBe("2");

    act(() => cart.removeItem(petrus.slug));
    expect(screen.getByTestId("references").textContent).toBe("1");

    act(() => cart.clear());
    expect(screen.getByTestId("references").textContent).toBe("0");
  });

  it("expose sous-total, livraison, TVA et total", () => {
    setup();
    act(() => cart.addItem(chevalBlanc, 1));
    expect(cart.totals.sousTotal).toBe(chevalBlanc.prix);
    expect(cart.totals.total).toBe(cart.totals.sousTotal + cart.totals.livraison);
    expect(cart.totals.tva).toBeGreaterThan(0);
  });

  it("marque le panier comme à synchroniser après une modification", () => {
    setup();
    expect(useCartStore.getState().dirty).toBe(false);
    act(() => cart.addItem(petrus, 1));
    expect(useCartStore.getState().dirty).toBe(true);
  });

  it("ouvre le tiroir panier", () => {
    setup();
    act(() => cart.openCart());
    expect(useCartStore.getState().drawerOpen).toBe(true);
  });
});

describe("Persistance du panier", () => {
  beforeEach(() => {
    resetCart();
  });

  it("persiste le panier dans localStorage", () => {
    setup();
    act(() => cart.addItem(petrus, 2));

    const { state } = stored();
    expect(state.items).toHaveLength(1);
    expect(state.items[0]).toMatchObject({ slug: "chateau-petrus-2018", quantite: 2 });
  });

  it("ne persiste pas l'état d'interface", () => {
    setup();
    act(() => cart.openCart());
    act(() => cart.addItem(petrus, 1));
    expect(stored().state).not.toHaveProperty("drawerOpen");
    expect(stored().state).not.toHaveProperty("hydrated");
  });

  it("relit le panier au montage", () => {
    store([
      { slug: "chateau-petrus-2018", nom: "Château Pétrus", millesime: "2018", prix: 3200, quantite: 1, stockMax: 2 },
    ]);
    setup();
    expect(screen.getByTestId("articles").textContent).toBe("1");
    expect(screen.getByTestId("prix").textContent).toBe("3200");
    expect(cart.hydrated).toBe(true);
  });

  it("ignore un stockage corrompu plutôt que de planter", () => {
    localStorage.setItem(CART_STORAGE_KEY, "{pas du json");
    setup();
    expect(screen.getByTestId("references").textContent).toBe("0");
    expect(cart.hydrated).toBe(true);
  });

  it("écarte les entrées mal formées d'un stockage bricolé", () => {
    store([
      { slug: "valide", nom: "X", millesime: "2020", prix: 10, quantite: 1, stockMax: 1 },
      { slug: "sans-prix", quantite: 1 },
      { slug: "prix-negatif", nom: "X", millesime: "2020", prix: -5, quantite: 1, stockMax: 1 },
      "pas un objet",
      null,
    ]);
    setup();
    expect(screen.getByTestId("references").textContent).toBe("1");
  });

  it("ramène une quantité bricolée dans les bornes du stock", () => {
    store([
      { slug: "x", nom: "X", millesime: "2020", prix: 10, quantite: 500, stockMax: 3 },
      { slug: "y", nom: "Y", millesime: "2020", prix: 10, quantite: -2, stockMax: 3 },
    ]);
    setup();
    expect(cart.items).toEqual([expect.objectContaining({ slug: "x", quantite: 3 })]);
  });

  it("se met à jour quand un autre onglet modifie le panier", () => {
    setup();
    store([
      { slug: "chateau-petrus-2018", nom: "Château Pétrus", millesime: "2018", prix: 3200, quantite: 2, stockMax: 2 },
    ]);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: CART_STORAGE_KEY }));
    });
    expect(screen.getByTestId("articles").textContent).toBe("2");
  });
});
