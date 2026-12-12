import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import type { Bottle } from "@/lib/api";

const updateBottle = vi.fn(async (id: string, data: object) => ({ ...BOTTLE, id, ...data }) as Bottle);
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  updateBottle: (id: string, data: object) => updateBottle(id, data),
}));

const { EditBottleDialog } = await import("@/components/dashboard/edit-bottle-dialog");

const BOTTLE: Bottle = {
  id: "11111111-1111-4111-8111-111111111111",
  nom: "Vega Sicilia Único",
  appellation: "Ribera del Duero",
  region: "RiberaDelDuero",
  millesime: "2010",
  quantite: 2,
  valeurUnitaire: 400,
  confiance: 0,
  liquidite: 0,
  tendance12m: 0,
  addedAt: "2026-11-01T00:00:00.000Z",
  condition: { ullage: "haute-epaule", labelCondition: "bonne", storageHistory: "cave-professionnelle" },
  emplacement: "Cave, casier B3",
};

afterEach(() => updateBottle.mockClear());

describe("Modifier la bouteille (#256)", () => {
  it("pré-remplit la fiche et n'envoie que les informations d'état modifiées (fusion côté serveur)", async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();
    render(<EditBottleDialog bottle={BOTTLE} onClose={onClose} onSaved={onSaved} />);
    expect(screen.getByLabelText("Nom du vin")).toHaveValue("Vega Sicilia Único");
    expect(screen.getByLabelText("Pays")).toHaveValue("ES");
    expect(screen.getByLabelText("Région")).toHaveValue("RiberaDelDuero");
    expect(screen.getByLabelText("Emplacement")).toHaveValue("Cave, casier B3");
    expect(screen.getByLabelText("Niveau")).toHaveValue("haute-epaule");

    fireEvent.change(screen.getByLabelText("Étiquette"), { target: { value: "abimee" } });
    fireEvent.change(screen.getByLabelText("Quantité"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "magnum" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(updateBottle).toHaveBeenCalledWith(BOTTLE.id, {
      nom: "Vega Sicilia Único",
      appellation: "Ribera del Duero",
      region: "RiberaDelDuero",
      millesime: "2010",
      quantite: 3,
      valeurUnitaire: 400,
      format: "magnum",
      emplacement: "Cave, casier B3",
      condition: { labelCondition: "abimee" },
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("revenir à « Bouteille (75 cl) » après un magnum envoie « bouteille » (le serveur efface le format)", async () => {
    const onSaved = vi.fn();
    render(<EditBottleDialog bottle={{ ...BOTTLE, format: "magnum" }} onClose={vi.fn()} onSaved={onSaved} />);
    expect(screen.getByLabelText("Format")).toHaveValue("magnum");
    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(updateBottle).toHaveBeenCalledWith(BOTTLE.id, expect.objectContaining({ format: "bouteille" }));
  });

  it("« 1.250,50 » est lu 1 250,50 €, affiché avant l'enregistrement (#202)", async () => {
    const onSaved = vi.fn();
    render(<EditBottleDialog bottle={{ ...BOTTLE, valeurUnitaire: 1250.5 }} onClose={vi.fn()} onSaved={onSaved} />);
    // Pré-rempli dans l'écriture de la langue, relu à l'identique.
    expect(screen.getByLabelText("Valeur déclarée (€ / bouteille)")).toHaveValue("1250,5");
    fireEvent.change(screen.getByLabelText("Valeur déclarée (€ / bouteille)"), { target: { value: "1.250,50" } });
    expect(screen.getByText("Valeur retenue : 1 250,50 €")).toBeInTheDocument();
    // Annoncée avec le champ aux lecteurs d'écran, pas seulement affichée dessous.
    expect(screen.getByLabelText("Valeur déclarée (€ / bouteille)")).toHaveAccessibleDescription(/^Valeur retenue : 1\s250,50\s€$/);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(updateBottle.mock.calls[0][1]).toMatchObject({ valeurUnitaire: 1250.5 });
  });

  it("un montant illisible bloque l'enregistrement avec un message explicite (#202)", () => {
    render(<EditBottleDialog bottle={BOTTLE} onClose={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Valeur déclarée (€ / bouteille)"), { target: { value: "1.250.5" } });
    expect(screen.getByRole("alert")).toHaveTextContent(/Montant illisible/);
    expect(screen.getByLabelText("Valeur déclarée (€ / bouteille)")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  });

  it("une 75 cl laissée en 75 cl n'envoie pas de format", async () => {
    const onSaved = vi.fn();
    render(<EditBottleDialog bottle={BOTTLE} onClose={vi.fn()} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(updateBottle.mock.calls[0][1]).not.toHaveProperty("format");
  });

  it("quantité au-delà de 999 refusée dans le formulaire ; erreur du serveur affichée", async () => {
    updateBottle.mockRejectedValueOnce(new Error("Bouteille introuvable"));
    const onClose = vi.fn();
    render(<EditBottleDialog bottle={BOTTLE} onClose={onClose} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Quantité"), { target: { value: "5000" } });
    expect(screen.getByText("999 bouteilles au plus par ligne de cave.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Quantité"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Bouteille introuvable");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("pays « Autre pays » : région « Autres régions » ; changer de pays demande une région", () => {
    render(<EditBottleDialog bottle={BOTTLE} onClose={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Pays"), { target: { value: "FR" } });
    expect(screen.getByLabelText("Région")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Pays"), { target: { value: "autre" } });
    expect(screen.getByLabelText("Région")).toHaveValue("Autre");
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeEnabled();
  });
});
