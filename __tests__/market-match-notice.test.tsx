import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import React, { useState } from "react";
import type { BottleMarketMatch } from "@/lib/api";
import { MarketMatchNotice, marketMatchView } from "@/components/dashboard/market-match-notice";

const certain: BottleMarketMatch = {
  wineId: "w-904",
  wineVintageId: "11111111-1111-4111-8111-111111111111",
  wineName: "La Rioja Alta Gran Reserva 904",
  vintage: "2010",
  method: "alias",
  confidence: 1,
  status: "certain",
};

const uncertain: BottleMarketMatch = {
  ...certain,
  wineId: "w-rose",
  wineVintageId: "22222222-2222-4222-8222-222222222222",
  wineName: "Louis Roederer Cristal Rosé",
  vintage: "2012",
  method: "trigram",
  confidence: 0.769,
  status: "a-confirmer",
};

describe("marketMatchView (un seul appariement pour la fiche bouteille)", () => {
  it("rapprochement sûr : le millésime du moteur porte la cote et le marché", () => {
    expect(marketMatchView(certain, false)).toEqual({ wineVintageId: certain.wineVintageId, pending: false });
  });

  it("rapprochement à confirmer : aucun marché tant que le membre n'a pas confirmé", () => {
    expect(marketMatchView(uncertain, false)).toEqual({ wineVintageId: null, pending: true });
    expect(marketMatchView(uncertain, true)).toEqual({ wineVintageId: uncertain.wineVintageId, pending: false });
  });

  it("aucun rapprochement : ni cote ni marché, jamais une seconde recherche par nom", () => {
    expect(marketMatchView(null, false)).toEqual({ wineVintageId: null, pending: false });
    expect(marketMatchView(undefined, true)).toEqual({ wineVintageId: null, pending: false });
  });
});

describe("MarketMatchNotice", () => {
  it("rapprochement incertain : affiché « à confirmer », jamais comme le vin de la bouteille", () => {
    const onConfirm = vi.fn();
    render(<MarketMatchNotice match={uncertain} bottleName="Roederer Cristal Rose" confirmed={false} onConfirm={onConfirm} />);

    expect(screen.getByText("Rapprochement à confirmer")).toBeInTheDocument();
    expect(screen.getByText(/ressemble à « Louis Roederer Cristal Rosé 2012 » \(similarité 77 %\)/)).toBeInTheDocument();
    expect(screen.getByText(/qu'après votre confirmation/)).toBeInTheDocument();
    expect(screen.queryByText(/Cote et marché de la référence/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "C'est bien ce vin" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("confirmation par le membre : la référence retenue reste rappelée", () => {
    function Harness() {
      const [confirmed, setConfirmed] = useState(false);
      return <MarketMatchNotice match={uncertain} bottleName="Roederer Cristal Rose" confirmed={confirmed} onConfirm={() => setConfirmed(true)} />;
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "C'est bien ce vin" }));
    expect(screen.queryByText("Rapprochement à confirmer")).not.toBeInTheDocument();
    expect(screen.getByText("Rapprochement confirmé par vous : cote et marché de « Louis Roederer Cristal Rosé 2012 ».")).toBeInTheDocument();
  });

  it("rapprochement sûr par alias : rappelle la référence ; nom identique : rien à signaler", () => {
    const { rerender, container } = render(
      <MarketMatchNotice match={certain} bottleName="La Rioja Alta 904" confirmed={false} onConfirm={() => {}} />,
    );
    expect(screen.getByText("Cote et marché de la référence « La Rioja Alta Gran Reserva 904 2010 ».")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();

    rerender(<MarketMatchNotice match={certain} bottleName="la rioja alta gran reserva 904" confirmed={false} onConfirm={() => {}} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<MarketMatchNotice match={null} bottleName="Flor de Pingus" confirmed={false} onConfirm={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
