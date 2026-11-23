import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RetailBenchmarks } from "@/components/dashboard/retail-benchmarks";
import type { RetailBenchmark } from "@/backend/src/market-data/contract";

const benchmark = (overrides: Partial<RetailBenchmark>): RetailBenchmark => ({
  sourceId: "faits-publics",
  venue: "Systembolaget",
  taxCountry: "SE",
  priceTaxBasis: "ttc",
  includesExcise: true,
  foreign: true,
  regimeLabel: "SE, TTC, accises incluses",
  priceEur75cl: 940,
  observedAt: "2026-11-01",
  url: "https://www.systembolaget.se/9038501",
  ...overrides,
});

describe("repères de prix de détail (#199)", () => {
  it("affiche le pays et le régime de chaque repère et signale les repères étrangers", () => {
    render(
      <RetailBenchmarks
        benchmarks={[
          benchmark({}),
          benchmark({ venue: "Caviste", taxCountry: "FR", foreign: false, regimeLabel: "FR, TTC", includesExcise: null }),
        ]}
      />,
    );
    expect(screen.getByText("SE, TTC, accises incluses")).toBeInTheDocument();
    expect(screen.getByText("FR, TTC")).toBeInTheDocument();
    expect(screen.getAllByText("Repère étranger")).toHaveLength(1);
  });

  it("ne rend rien sans repère", () => {
    const { container } = render(<RetailBenchmarks benchmarks={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
