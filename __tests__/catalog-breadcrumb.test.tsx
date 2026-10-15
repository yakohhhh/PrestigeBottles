import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Breadcrumb } from "@/components/catalog/breadcrumb";

const items = [
  { label: "Accueil", href: "/" },
  { label: "Catalogue", href: "/products" },
  { label: "Bordeaux", href: "/products?region=bordeaux" },
  { label: "Château Pétrus 2018" },
];

describe("Breadcrumb", () => {
  it("expose une navigation nommée et une liste ordonnée", () => {
    render(<Breadcrumb items={items} />);
    const nav = screen.getByRole("navigation", { name: "Fil d'ariane" });
    expect(nav.querySelector("ol")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });

  it("rend les maillons intermédiaires en liens", () => {
    render(<Breadcrumb items={items} />);
    expect(screen.getByRole("link", { name: "Catalogue" })).toHaveAttribute("href", "/products");
    expect(screen.getByRole("link", { name: "Bordeaux" })).toHaveAttribute(
      "href",
      "/products?region=bordeaux",
    );
  });

  it("marque la page courante et ne la transforme pas en lien", () => {
    render(<Breadcrumb items={items} />);
    expect(screen.queryByRole("link", { name: "Château Pétrus 2018" })).toBeNull();
    expect(screen.getByText("Château Pétrus 2018")).toHaveAttribute("aria-current", "page");
  });

  it("ne transforme pas le dernier maillon en lien même s'il porte une URL", () => {
    render(<Breadcrumb items={[{ label: "Accueil", href: "/" }, { label: "Fin", href: "/fin" }]} />);
    expect(screen.queryByRole("link", { name: "Fin" })).toBeNull();
  });
});
