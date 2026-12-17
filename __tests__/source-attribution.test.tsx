import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LWIN_ATTRIBUTION } from "@/lib/api";
import { SourceAttribution } from "@/components/source-attribution";
import { AvisoLegal } from "@/components/legal/aviso-legal";
import { mapSourceRow } from "@/backend/src/market-data/market-query.service";
import { SOURCE_REGISTRY, sourceAttributions, staticSourceStatus } from "@/backend/src/market-data/registry";

const LWIN_TEXT =
  "Identifiants LWIN et données descriptives : base LWIN de Liv-ex Ltd (liv-ex.com/lwin), licence CC BY 4.0 ; données adaptées par Prestige Bottles";

describe("attribution LWIN (CC BY 4.0, #274)", () => {
  it("garde le texte exact demandé, repris tel quel dans docs/market-data.md", () => {
    expect(LWIN_ATTRIBUTION.text).toBe(LWIN_TEXT);
    const doc = readFileSync(join(process.cwd(), "docs/market-data.md"), "utf8");
    const quoted = doc
      .split("\n")
      .filter((line) => line.startsWith("> "))
      .map((line) => line.slice(2))
      .join(" ");
    expect(quoted).toContain(LWIN_TEXT);
  });

  it("est portée par la source lwin du registre et seulement par elle", () => {
    expect(sourceAttributions()).toEqual([{ id: "lwin", attribution: LWIN_ATTRIBUTION }]);
    const lwin = SOURCE_REGISTRY.find((source) => source.id === "lwin")!;
    expect(staticSourceStatus(lwin).attribution).toEqual(LWIN_ATTRIBUTION);
    expect(staticSourceStatus(SOURCE_REGISTRY.find((source) => source.id === "wikidata")!).attribution).toBeNull();
  });

  it("vient du registre, jamais de la base, pour les sources lues en base", () => {
    expect(mapSourceRow({ id: "lwin", name: "LWIN", kind: "referentiel", access: "import" }).attribution).toEqual(
      LWIN_ATTRIBUTION,
    );
    expect(mapSourceRow({ id: "liv-ex", name: "Liv-ex", kind: "bourse", access: "cle_api" }).attribution).toBeNull();
  });

  it("s'affiche avec un lien vers la source et vers la licence", () => {
    render(<SourceAttribution attribution={LWIN_ATTRIBUTION} />);
    expect(screen.getByText(LWIN_TEXT, { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Source/ })).toHaveAttribute("href", "https://www.liv-ex.com/lwin/");
    expect(screen.getByRole("link", { name: /Licence/ })).toHaveAttribute(
      "href",
      "https://creativecommons.org/licenses/by/4.0/",
    );
  });

  it("s'affiche en espagnol dans le parcours pilote (#203), avec les mêmes liens", () => {
    render(<SourceAttribution attribution={LWIN_ATTRIBUTION} lang="es" />);
    expect(screen.getByText(/licencia CC BY 4\.0; datos adaptados por Prestige Bottles/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Fuente/ })).toHaveAttribute("href", "https://www.liv-ex.com/lwin/");
    expect(screen.getByRole("link", { name: /Licencia/ })).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
  });

  it("figure dans l'aviso legal, dans les deux langues (#37)", () => {
    const { unmount } = render(<AvisoLegal locale="fr" />);
    expect(screen.getByRole("heading", { name: "Sources de données" })).toBeInTheDocument();
    expect(screen.getByText(LWIN_TEXT, { exact: false })).toBeInTheDocument();
    unmount();
    render(<AvisoLegal locale="es" />);
    expect(screen.getByRole("heading", { name: "Fuentes de datos" })).toBeInTheDocument();
    expect(screen.getByText(/licencia CC BY 4\.0/)).toBeInTheDocument();
  });
});
