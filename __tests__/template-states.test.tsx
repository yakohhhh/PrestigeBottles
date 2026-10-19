import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChartPlaceholder, DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { formatEur, formatPct, formatRelativeTime, formatScore } from "@/components/dashboard/format";

describe("gabarits d'état vide", () => {
  it("annonce une base non configurée", () => {
    render(<DataNotice kind="database" />);
    expect(screen.getByRole("status")).toHaveTextContent("Configurez Supabase");
  });

  it("annonce l'attente de la première synchronisation", () => {
    render(<DataNotice kind="sync" />);
    expect(screen.getByRole("status")).toHaveTextContent("En attente de la première synchronisation des sources");
  });

  it("annonce des comparables insuffisants", () => {
    render(<DataNotice kind="insufficient" />);
    expect(screen.getByRole("status")).toHaveTextContent("Aucune vente comparable : données insuffisantes");
  });

  it("propose de réessayer après une erreur", () => {
    const onRetry = vi.fn();
    render(<DataNotice kind="error" onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Impossible de charger les données");
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("affiche un appel à l'action vers la cave", () => {
    render(
      <EmptyState
        title="Votre cave est vide"
        description="Ajoutez une bouteille pour voir sa valorisation."
        action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
      />,
    );
    expect(screen.getByText("Votre cave est vide")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ajouter une bouteille" })).toHaveAttribute("href", "/dashboard/cave");
  });

  it("garde la zone du graphique avec un message", () => {
    render(<ChartPlaceholder height={200} title="Historique en cours de constitution" />);
    expect(screen.getByText("Historique en cours de constitution")).toBeInTheDocument();
  });
});

describe("valeurs absentes", () => {
  it("affiche « — » au lieu d'un chiffre inventé", () => {
    expect(formatEur(null)).toBe("—");
    expect(formatEur(undefined)).toBe("—");
    expect(formatEur(Number.NaN)).toBe("—");
    expect(formatPct(null)).toBe("—");
    expect(formatScore(null)).toBe("—");
  });

  it("formate les montants, variations et scores", () => {
    expect(formatEur(48750).replace(/\s/g, " ")).toBe("48 750 €");
    expect(formatPct(6.42)).toBe("+6,4 %");
    expect(formatPct(-1.4)).toBe("-1,4 %");
    expect(formatScore(87.4)).toBe("87/100");
  });

  it("exprime une date relative", () => {
    const now = Date.parse("2026-10-18T12:00:00Z");
    expect(formatRelativeTime(now - 10_000, now)).toBe("à l'instant");
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe("il y a 5 min");
    expect(formatRelativeTime(now - 3 * 3_600_000, now)).toBe("il y a 3 h");
    expect(formatRelativeTime(now - 2 * 86_400_000, now)).toBe("il y a 2 j");
  });
});

describe("RealtimeIndicator", () => {
  it.each([
    ["live", "Temps réel"],
    ["polling", "Actualisation auto"],
    ["offline", "Hors ligne"],
  ] as const)("affiche l'état %s", (status, label) => {
    render(<RealtimeIndicator status={status} updatedAt={Date.now()} />);
    const indicator = screen.getByRole("status");
    expect(indicator).toHaveTextContent(label);
    expect(indicator).toHaveTextContent("à l'instant");
  });
});
