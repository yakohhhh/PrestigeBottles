import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { CartButton } from "@/components/cart/cart-button";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { CartPageContent } from "@/components/cart/cart-page-content";
import { CartProvider } from "@/context/cart-context";
import { formatEuro } from "@/lib/cart/pricing";
import { useCartStore } from "@/lib/cart/store";
import { getProductBySlug } from "@/lib/catalog/products";
import { resetCart } from "./helpers/cart";

const petrus = getProductBySlug("chateau-petrus-2018")!; // 3 200 €, stock 2
const chevalBlanc = getProductBySlug("chateau-cheval-blanc-2016")!; // stock 4

function setup(ui: React.ReactNode) {
  return render(<CartProvider>{ui}</CartProvider>);
}

describe("CartButton", () => {
  beforeEach(() => resetCart());

  it("n'affiche pas de badge quand le panier est vide", () => {
    setup(<CartButton />);
    expect(screen.getByRole("button", { name: "Ouvrir le panier, vide" })).toBeInTheDocument();
  });

  it("affiche le nombre de bouteilles et ouvre le tiroir", () => {
    setup(<CartButton />);
    act(() => useCartStore.getState().addItem(chevalBlanc, 3));

    const button = screen.getByRole("button", { name: "Ouvrir le panier, 3 bouteilles" });
    expect(button).toHaveTextContent("3");

    fireEvent.click(button);
    expect(useCartStore.getState().drawerOpen).toBe(true);
  });
});

describe("CartDrawer", () => {
  beforeEach(() => resetCart());

  it("propose le catalogue quand le panier est vide", () => {
    setup(<CartDrawer />);
    act(() => useCartStore.getState().setDrawerOpen(true));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Votre panier est vide")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "Découvrir le catalogue" })).toHaveAttribute(
      "href",
      "/products",
    );
  });

  it("met à jour quantités et totaux en temps réel", () => {
    setup(<CartDrawer />);
    act(() => {
      useCartStore.getState().addItem(chevalBlanc, 1);
      useCartStore.getState().setDrawerOpen(true);
    });

    const dialog = screen.getByRole("dialog");
    const label = `${chevalBlanc.nom} ${chevalBlanc.millesime}`;
    fireEvent.click(within(dialog).getByLabelText(`Augmenter la quantité de ${label}`));

    expect(within(dialog).getByLabelText(`Quantité de ${label}`)).toHaveTextContent("2");
    expect(within(dialog).getByText(/^Sous-total/).nextElementSibling?.textContent).toBe(
      formatEuro(chevalBlanc.prix * 2),
    );
  });

  it("bloque l'augmentation au stock de l'annonce", () => {
    setup(<CartDrawer />);
    act(() => {
      useCartStore.getState().addItem(petrus, 2);
      useCartStore.getState().setDrawerOpen(true);
    });

    const label = `${petrus.nom} ${petrus.millesime}`;
    expect(screen.getByLabelText(`Augmenter la quantité de ${label}`)).toBeDisabled();
    expect(screen.getByText("Stock maximal atteint pour cette annonce.")).toBeInTheDocument();
  });

  it("retire une ligne", () => {
    setup(<CartDrawer />);
    act(() => {
      useCartStore.getState().addItem(petrus, 1);
      useCartStore.getState().setDrawerOpen(true);
    });

    fireEvent.click(screen.getByLabelText(`Retirer ${petrus.nom} ${petrus.millesime} du panier`));
    expect(screen.getByText("Votre panier est vide")).toBeInTheDocument();
  });

  it("rend le focus au bouton qui l'a ouvert", async () => {
    setup(
      <>
        <CartButton />
        <CartDrawer />
      </>,
    );
    const button = screen.getByRole("button", { name: "Ouvrir le panier, vide" });
    button.focus();
    fireEvent.click(button);

    const dialog = await screen.findByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(button).toHaveFocus());
  });

  it("offre la livraison au-delà du seuil", () => {
    setup(<CartDrawer />);
    act(() => {
      useCartStore.getState().addItem(petrus, 1);
      useCartStore.getState().setDrawerOpen(true);
    });

    expect(screen.getByText("Livraison assurée").nextElementSibling).toHaveTextContent("Offerte");
  });
});

describe("CartPageContent", () => {
  beforeEach(() => resetCart());

  it("affiche les lignes et le récapitulatif", () => {
    setup(<CartPageContent />);
    act(() => useCartStore.getState().addItem(chevalBlanc, 2));

    expect(screen.getByRole("region", { name: "Bouteilles du panier" })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Récapitulatif de la commande" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Passer commande" })).toHaveAttribute(
      "href",
      "/dashboard/checkout",
    );
  });

  it("vide le panier", () => {
    setup(<CartPageContent />);
    act(() => useCartStore.getState().addItem(chevalBlanc, 2));

    fireEvent.click(screen.getByRole("button", { name: "Vider le panier" }));
    expect(screen.getByText("Votre panier est vide")).toBeInTheDocument();
  });
});
