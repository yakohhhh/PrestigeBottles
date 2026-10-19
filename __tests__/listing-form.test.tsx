import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Bottle } from "@/lib/api";

const createListing = vi.fn(async () => ({ id: "l1" }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  createListing: (...args: unknown[]) => createListing(...(args as [])),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { ListingFormModal } = await import("@/components/marketplace/listing-form-modal");

const margaux: Bottle = {
  id: "b1",
  nom: "Château Margaux",
  appellation: "Margaux",
  region: "Bordeaux",
  millesime: "2015",
  quantite: 3,
  valeurUnitaire: 890,
  confiance: 90,
  liquidite: 85,
  tendance12m: 4,
  addedAt: "2026-01-01T00:00:00Z",
  color: "Rouge",
};

afterEach(() => createListing.mockClear());

describe("mise en vente depuis la cave", () => {
  it("refuse un prix inférieur à 50 €", () => {
    render(<ListingFormModal target={{ mode: "create", bottle: margaux }} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Prix de vente unitaire/), { target: { value: "45" } });

    expect(screen.getByRole("alert")).toHaveTextContent("Le prix minimum est de 50 €");
    expect(screen.getByRole("button", { name: "Publier" })).toBeDisabled();
  });

  it("publie l'annonce rattachée à la bouteille de la cave", async () => {
    const onClose = vi.fn();
    render(<ListingFormModal target={{ mode: "create", bottle: margaux }} onClose={onClose} />);
    // Prix initial : la valeur déclarée de la bouteille (pas une cote de marché).
    expect(screen.getByLabelText(/Prix de vente unitaire/)).toHaveValue(890);

    fireEvent.click(screen.getByRole("button", { name: "Publier" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(createListing).toHaveBeenCalledWith(
      expect.objectContaining({
        cellarBottleId: "b1",
        title: "Château Margaux",
        vintage: "2015",
        region: "Bordeaux",
        wineType: "vin_rouge",
        priceEur: 890,
        quantity: 1,
        status: "active",
      }),
    );
  });

  it("propose 50 € par défaut pour une bouteille sans cote suffisante", () => {
    render(<ListingFormModal target={{ mode: "create", bottle: { ...margaux, valeurUnitaire: 20 } }} onClose={vi.fn()} />);
    expect(screen.getByLabelText(/Prix de vente unitaire/)).toHaveValue(50);
  });
});
