import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddToCart } from "@/components/catalog/add-to-cart";
import { CartProvider } from "@/context/cart-context";
import { getProductBySlug } from "@/lib/catalog/products";
import { resetCart } from "./helpers/cart";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

const petrus = getProductBySlug("chateau-petrus-2018")!; // stock 2
const latour = getProductBySlug("chateau-latour-2010")!; // stock 1
const chevalBlanc = getProductBySlug("chateau-cheval-blanc-2016")!; // stock 4

function setup(product = petrus) {
  return render(
    <CartProvider>
      <AddToCart product={product} />
    </CartProvider>,
  );
}

const quantite = () => screen.getByLabelText("Quantité").textContent;
const plus = () => screen.getByLabelText("Augmenter la quantité");
const moins = () => screen.getByLabelText("Diminuer la quantité");
const ajouter = () => screen.getByRole("button", { name: /Ajouter au panier|Stock épuisé/ });

describe("AddToCart", () => {
  beforeEach(() => {
    resetCart();
  });

  it("démarre à 1, avec le bouton « − » désactivé", () => {
    setup();
    expect(quantite()).toBe("1");
    expect(moins()).toBeDisabled();
  });

  it("incrémente jusqu'au stock, puis désactive « + »", () => {
    setup(chevalBlanc);

    for (let i = 0; i < 3; i += 1) fireEvent.click(plus());
    expect(quantite()).toBe("4");
    expect(plus()).toBeDisabled();
  });

  it("désactive « + » d'emblée sur une dernière bouteille", () => {
    setup(latour);
    expect(quantite()).toBe("1");
    expect(plus()).toBeDisabled();
    expect(ajouter()).toBeEnabled();
  });

  it("ajoute au panier et repasse la quantité à 1", () => {
    setup(chevalBlanc);

    fireEvent.click(plus());
    fireEvent.click(ajouter());

    expect(quantite()).toBe("1");
    expect(screen.getByText(/2 bouteilles déjà dans votre panier/)).toBeInTheDocument();
  });

  it("bascule sur « Stock épuisé » quand le panier absorbe tout le stock", () => {
    setup(petrus);

    fireEvent.click(plus());
    fireEvent.click(ajouter());

    expect(ajouter()).toHaveTextContent("Stock épuisé");
    expect(ajouter()).toBeDisabled();
    expect(plus()).toBeDisabled();
  });

  it("décompte le stock restant après un ajout partiel", () => {
    setup(chevalBlanc);

    fireEvent.click(ajouter());

    expect(screen.getByText(/1 bouteille déjà dans votre panier/)).toBeInTheDocument();
    expect(screen.getByText(/3 encore disponibles/)).toBeInTheDocument();
  });
});
