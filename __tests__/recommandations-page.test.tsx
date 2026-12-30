import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CellarRecommendations } from "@/lib/api";

const state: { data: CellarRecommendations | null } = { data: null };
vi.mock("@/lib/realtime", () => ({
  useRecommendations: () => ({ data: state.data, error: null, loading: false, status: "live", updatedAt: null, refresh: vi.fn(), mutate: vi.fn() }),
}));

const { default: RecommandationsPage } = await import("@/app/(dashboard)/dashboard/recommandations/page");

const SUMMARY = { vendre: 0, boire: 0, garder: 0, produitVenteEstime: null, ventesSansCote: 0, sansRecommandation: 0, aVerifier: 0 };

afterEach(() => vi.unstubAllEnvs());

describe("page Recommandations (#79)", () => {
  it("en production, un conseil de vente n'a aucun lien vers la marketplace gelée (#210)", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_ENABLE_FROZEN_FEATURES", "");
    state.data = {
      asOf: "2026-12-18T00:00:00.000Z",
      summary: { ...SUMMARY, vendre: 1, produitVenteEstime: 900 },
      items: [{
        bottleId: "b1", nom: "Petrus", millesime: "2010", region: "Bordeaux", quantite: 1, valeurUnitaire: 0,
        marketMidEur: 900, action: "vendre", horizon: "ce-trimestre", reasons: ["Tendance en baisse"],
      }],
    };
    const { container } = render(<RecommandationsPage />);
    expect(screen.getByText("Petrus 2010", { exact: false })).toBeInTheDocument();
    expect(container.querySelector('a[href*="marketplace"]')).toBeNull();
  });

  it("dit que les conseils sont indicatifs et cite la source de la fenêtre", () => {
    state.data = {
      asOf: "2026-12-18T00:00:00.000Z",
      summary: { ...SUMMARY, garder: 1, sansRecommandation: 2 },
      items: [{
        bottleId: "b1", nom: "Vega Sicilia Único", millesime: "2012", region: "RiberaDelDuero", quantite: 1, valeurUnitaire: 0,
        marketMidEur: null, action: "garder", horizon: "12-mois", reasons: ["Dans sa fenêtre de dégustation"],
        drinkWindow: { from: 2022, to: 2050, status: "apogee", position: 0.2, label: "", source: "grapeminds, fiche du vin" },
      }],
    };
    render(<RecommandationsPage />);
    expect(screen.getByText(/Conseils indicatifs/)).toBeInTheDocument();
    expect(screen.getByText(/source : grapeminds, fiche du vin/)).toBeInTheDocument();
    expect(screen.getByText(/2 références sans conseil : fenêtre de dégustation inconnue/)).toBeInTheDocument();
  });

  it("aucune fenêtre sourcée : explique l'absence de conseil au lieu d'inviter à ajouter des bouteilles", () => {
    state.data = { asOf: "2026-12-18T00:00:00.000Z", summary: { ...SUMMARY, sansRecommandation: 3 }, items: [] };
    render(<RecommandationsPage />);
    expect(screen.getByText("Aucun conseil pour le moment")).toBeInTheDocument();
    expect(screen.getByText(/nous ne conseillons ni de boire ni de garder sans source/)).toBeInTheDocument();
    expect(screen.queryByText(/à faire vérifier/)).toBeNull();
  });

  it("bouteilles suspectes : annoncées à faire vérifier, sans conseil ni invitation à ajouter des bouteilles (#73)", () => {
    state.data = { asOf: "2026-12-18T00:00:00.000Z", summary: { ...SUMMARY, aVerifier: 2 }, items: [] };
    render(<RecommandationsPage />);
    expect(screen.getByText(/2 références à faire vérifier : incohérence détectée/)).toBeInTheDocument();
    expect(screen.getByText("Aucun conseil pour le moment")).toBeInTheDocument();
    expect(screen.getByText(/ni de vendre avant vérification/)).toBeInTheDocument();
    expect(screen.queryByText(/fenêtre de dégustation inconnue/)).toBeNull();
  });
});
