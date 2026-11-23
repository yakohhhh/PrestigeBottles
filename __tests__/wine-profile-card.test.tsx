import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import type { Bottle, WineProfile } from "@/lib/api";
import { resetInvalidationBus } from "@/lib/realtime/invalidation";
import { WineProfileCard } from "@/components/dashboard/wine-profile-card";

beforeEach(() => resetInvalidationBus());
afterEach(() => {
  vi.restoreAllMocks();
  resetInvalidationBus();
});

const bottle: Bottle = {
  id: "b1",
  nom: "Terres de Schistes",
  appellation: "Saint-Joseph",
  region: "Rhone",
  millesime: "2018",
  quantite: 1,
  valeurUnitaire: 25,
  confiance: 0,
  liquidite: 0,
  tendance12m: 0,
  addedAt: "2026-10-19T08:00:00.000Z",
};

/** Fiche synthétique (textes inventés, courts). */
function profile(overrides: Partial<WineProfile> = {}): WineProfile {
  return {
    source: "grapeminds",
    status: "ok",
    message: null,
    match: {
      id: 101,
      displayName: "Domaine du Vallon, Saint-Joseph Terres de Schistes",
      producer: "Domaine du Vallon",
      region: "Rhône",
      country: "fr",
      color: "red",
      type: "wine",
      subType: "still",
      lwin: null,
      confidence: "probable",
    },
    candidates: [
      { id: 101, displayName: "Domaine du Vallon, Saint-Joseph Terres de Schistes", producer: "Domaine du Vallon", color: "red" },
      { id: 100, displayName: "Domaine des Coteaux, Saint-Joseph Rouge", producer: "Domaine des Coteaux", color: "red" },
    ],
    grapes: ["Syrah"],
    description: "Syrah de coteaux schisteux.",
    tastingNotes: "Fruits noirs, poivre.",
    contentLanguage: "fr",
    pairings: ["Agneau rôti."],
    flavorProfile: { sweetness: 1, acidity: 6, tannins: 7, alcohol: 6, body: 7, finish: 7 },
    drinkWindow: { fromYear: 2021, toYear: 2030, statement: "À ouvrir après quelques années.", generating: false },
    drinkWindowNote: null,
    quota: { monthlyLimit: 250, monthlyRemaining: 200 },
    attribution: { label: "Données grapeminds", url: "https://grapeminds.eu" },
    fetchedAt: "2026-10-19T10:00:00.000Z",
    ...overrides,
  };
}

describe("WineProfileCard", () => {
  it("affiche la fiche : vin, cépages, profil, fenêtre sourcée, estimation générique et attribution", async () => {
    const fetchProfile = vi.spyOn(api, "fetchWineProfile").mockResolvedValue(profile());
    render(
      <WineProfileCard
        bottle={bottle}
        genericWindow={{ from: 2023, to: 2043, status: "apogee", position: 0.2, label: "Apogée" }}
      />,
    );

    expect(await screen.findByText("Domaine du Vallon, Saint-Joseph Terres de Schistes")).toBeInTheDocument();
    expect(fetchProfile).toHaveBeenCalledTimes(1);
    expect(fetchProfile).toHaveBeenCalledWith({ name: "Terres de Schistes", vintage: "2018", appellation: "Saint-Joseph", lang: "fr" });
    expect(screen.getByText("Rapprochement probable")).toBeInTheDocument();
    expect(screen.getByText("Syrah")).toBeInTheDocument();
    expect(screen.getByText("Agneau rôti.")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Tanins" })).toHaveAttribute("aria-valuenow", "7");
    expect(screen.getByText(/2021 – 2030/)).toBeInTheDocument();
    expect(screen.getByText(/Estimation générique.*2023 – 2043/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Données grapeminds/ })).toHaveAttribute("href", "https://grapeminds.eu");
    expect(screen.getByText(/200 consultations grapeminds restantes/)).toBeInTheDocument();
  });

  it("rapprochement incertain : « à confirmer », jamais affiché comme le vin, puis recharge avec l'id du candidat choisi", async () => {
    const fetchProfile = vi
      .spyOn(api, "fetchWineProfile")
      .mockResolvedValueOnce(profile({ match: { ...profile().match!, confidence: "incertain" } }))
      .mockResolvedValueOnce(
        profile({
          match: { ...profile().match!, id: 100, displayName: "Domaine des Coteaux, Saint-Joseph Rouge", confidence: "choisi" },
          candidates: [],
        }),
      );
    render(<WineProfileCard bottle={bottle} />);

    expect(await screen.findByText("À confirmer")).toBeInTheDocument();
    expect(screen.getByText(/Vin proposé/)).toBeInTheDocument();
    // Ni fiche ni badge « probable » : le vin proposé n'est pas présenté comme celui de la bouteille.
    expect(screen.queryByText("Rapprochement probable")).not.toBeInTheDocument();
    expect(screen.queryByText("Syrah")).not.toBeInTheDocument();
    expect(screen.queryByText("Syrah de coteaux schisteux.")).not.toBeInTheDocument();
    expect(screen.queryByText(/2021 – 2030/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Ce n'est pas ce vin ?"), { target: { value: "100" } });

    expect(await screen.findByText("Vin choisi")).toBeInTheDocument();
    expect(fetchProfile).toHaveBeenLastCalledWith({ name: "Terres de Schistes", vintage: "2018", appellation: "Saint-Joseph", id: 100, lang: "fr" });
    // Les candidats de la première recherche restent proposés.
    expect(screen.getByLabelText("Ce n'est pas ce vin ?")).toHaveValue("100");
    expect(screen.getAllByRole("option")).toHaveLength(2);
  });

  it.each([
    ["quota-epuise", "Quota de consultations atteint"],
    ["non-configure", "Fiche du vin non activée"],
    ["indisponible", "grapeminds momentanément indisponible"],
  ] as const)("état %s : gabarit explicite, attribution conservée", async (status, title) => {
    vi.spyOn(api, "fetchWineProfile").mockResolvedValue(
      profile({ status, match: null, candidates: [], message: "Message du serveur.", quota: null }),
    );
    render(<WineProfileCard bottle={bottle} />);
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText("Message du serveur.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Données grapeminds/ })).toBeInTheDocument();
  });

  it("introuvable avec candidats : propose de choisir le bon vin", async () => {
    vi.spyOn(api, "fetchWineProfile").mockResolvedValue(profile({ status: "introuvable", match: null, message: "Choisissez." }));
    render(<WineProfileCard bottle={bottle} />);
    expect(await screen.findByText("Vin introuvable chez grapeminds")).toBeInTheDocument();
    expect(screen.getByLabelText("Choisissez le bon vin")).toHaveValue("");
  });

  it("fenêtre en génération : message et bouton Réessayer (aucun rechargement automatique)", async () => {
    const fetchProfile = vi.spyOn(api, "fetchWineProfile").mockResolvedValue(
      profile({ drinkWindow: { fromYear: null, toYear: null, statement: null, generating: true }, drinkWindowNote: "En génération." }),
    );
    render(<WineProfileCard bottle={bottle} />);
    expect(await screen.findByText(/en cours de génération, réessayez dans 30 s/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Réessayer/ }));
    await waitFor(() => expect(fetchProfile).toHaveBeenCalledTimes(2));
  });

  it("rapprochement incertain confirmé par le membre : rechargé comme vin choisi, fiche affichée", async () => {
    const fetchProfile = vi
      .spyOn(api, "fetchWineProfile")
      .mockResolvedValueOnce(profile({ match: { ...profile().match!, confidence: "incertain" }, message: "Rapprochement à confirmer." }))
      .mockResolvedValueOnce(profile({ match: { ...profile().match!, confidence: "choisi" } }));
    render(<WineProfileCard bottle={bottle} />);

    expect(await screen.findByText("À confirmer")).toBeInTheDocument();
    expect(screen.getByText(/Rapprochement à confirmer\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "C'est bien ce vin" }));

    expect(await screen.findByText("Vin choisi")).toBeInTheDocument();
    expect(screen.getByText("Syrah")).toBeInTheDocument();
    expect(screen.queryByText("À confirmer")).not.toBeInTheDocument();
    expect(fetchProfile).toHaveBeenLastCalledWith({ name: "Terres de Schistes", vintage: "2018", appellation: "Saint-Joseph", id: 101, lang: "fr" });
  });

  it("demande les textes dans la langue de l'utilisateur (prop, sinon attribut lang du document)", async () => {
    const fetchProfile = vi.spyOn(api, "fetchWineProfile").mockResolvedValue(profile({ contentLanguage: "es" }));
    const { unmount } = render(<WineProfileCard bottle={bottle} lang="es" />);
    expect(await screen.findByText("Syrah")).toBeInTheDocument();
    expect(fetchProfile).toHaveBeenLastCalledWith(expect.objectContaining({ lang: "es" }));
    // Texte déjà dans la langue demandée : aucun avertissement de traduction.
    expect(screen.queryByText(/pas encore traduit/)).not.toBeInTheDocument();
    unmount();

    const previous = document.documentElement.lang;
    document.documentElement.lang = "es-ES";
    try {
      render(<WineProfileCard bottle={{ ...bottle, id: "b2", nom: "Vega Sicilia Único" }} />);
      await waitFor(() =>
        expect(fetchProfile).toHaveBeenLastCalledWith(expect.objectContaining({ name: "Vega Sicilia Único", lang: "es" })),
      );
    } finally {
      document.documentElement.lang = previous;
    }
  });

  it("texte pas encore traduit : le signale", async () => {
    vi.spyOn(api, "fetchWineProfile").mockResolvedValue(profile({ contentLanguage: "en", description: "Elegant red." }));
    render(<WineProfileCard bottle={bottle} />);
    expect(await screen.findByText("Elegant red.")).toBeInTheDocument();
    expect(screen.getByText(/pas encore traduit/)).toBeInTheDocument();
  });

  it("non millésimé : explication à la place de la fenêtre", async () => {
    vi.spyOn(api, "fetchWineProfile").mockResolvedValue(
      profile({ drinkWindow: null, drinkWindowNote: "Vin non millésimé : pas de fenêtre." }),
    );
    render(<WineProfileCard bottle={{ ...bottle, millesime: "NV" }} />);
    expect(await screen.findByText("Vin non millésimé : pas de fenêtre.")).toBeInTheDocument();
  });

  it("erreur réseau : bandeau d'erreur", async () => {
    vi.spyOn(api, "fetchWineProfile").mockRejectedValue(new api.ApiError(401, "Session expirée"));
    render(<WineProfileCard bottle={bottle} />);
    expect(await screen.findByText("Session expirée")).toBeInTheDocument();
  });
});
