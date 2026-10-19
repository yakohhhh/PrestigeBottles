import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CatalogFilters, CatalogUrlProvider } from "@/components/catalog/catalog-filters";
import { getCatalogFacets } from "@/lib/catalog/query";

// Routeur simulé : la navigation aboutit tout de suite, l'URL suit.
let search = "";
const replace = vi.fn((url: string) => {
  search = url.split("?")[1] ?? "";
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/products",
  useSearchParams: () => new URLSearchParams(search),
}));

function renderFilters() {
  render(
    <CatalogUrlProvider>
      <CatalogFilters facets={getCatalogFacets()} />
    </CatalogUrlProvider>,
  );
  // Deux panneaux identiques (repliable sur mobile, barre latérale ensuite) :
  // on prend celui de la barre latérale.
  return {
    min: screen.getAllByLabelText("Prix minimum")[1],
    max: screen.getAllByLabelText("Prix maximum")[1],
  };
}

describe("CatalogFilters — prix (#27)", () => {
  beforeEach(() => {
    search = "";
    replace.mockClear();
  });

  it("garde le focus et la saisie en passant du prix minimum au prix maximum", () => {
    const { min, max } = renderFilters();
    act(() => min.focus());
    fireEvent.change(min, { target: { value: "100" } });
    // Tab vers « Max » : la perte de focus de « Min » valide sa valeur.
    act(() => max.focus());

    expect(replace).toHaveBeenCalledWith("/products?prixMin=100", { scroll: false });
    expect(screen.getAllByLabelText("Prix maximum")[1]).toBe(max);
    expect(max).toHaveFocus();
    expect(min).toHaveValue(100);

    fireEvent.change(max, { target: { value: "500" } });
    fireEvent.submit(max.closest("form")!);
    expect(replace).toHaveBeenLastCalledWith("/products?prixMin=100&prixMax=500", { scroll: false });
  });

  it("vide les champs quand les filtres sont réinitialisés", () => {
    search = "prixMin=100&prixMax=500";
    const { min, max } = renderFilters();
    expect(min).toHaveValue(100);

    fireEvent.click(screen.getAllByRole("button", { name: "Réinitialiser" })[1]);

    expect(replace).toHaveBeenLastCalledWith("/products", { scroll: false });
    expect(min).toHaveValue(null);
    expect(max).toHaveValue(null);
  });
});

describe("CatalogFilters — type et région", () => {
  beforeEach(() => {
    search = "";
    replace.mockClear();
  });

  it("ne propose que vins et champagnes, un type à la fois", () => {
    renderFilters();
    const types = screen.getAllByRole("group", { name: "Type" })[1];
    const labels = Array.from(types.querySelectorAll("label")).map((label) => label.textContent);
    expect(labels).toEqual(["Tous", "Vins rouges", "Vins blancs", "Vins liquoreux", "Champagnes"]);

    fireEvent.click(screen.getAllByRole("radio", { name: "Champagnes" })[1]);
    expect(replace).toHaveBeenLastCalledWith("/products?type=champagnes", { scroll: false });
  });

  it("remplace la région choisie (choix unique)", () => {
    search = "region=bordeaux";
    renderFilters();
    expect(screen.getAllByRole("radio", { name: "Bordeaux" })[1]).toBeChecked();

    fireEvent.click(screen.getAllByRole("radio", { name: "Vallée du Rhône" })[1]);
    expect(replace).toHaveBeenLastCalledWith("/products?region=rhone", { scroll: false });
  });
});
