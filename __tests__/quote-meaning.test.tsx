import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QuoteMeaning } from "@/components/dashboard/quote-meaning";
import es from "@/messages/es.json";

const ROOT = path.resolve(__dirname, "..");

function components(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const file = path.join(dir, name);
    if (statSync(path.join(ROOT, file)).isDirectory()) return components(file);
    return name.endsWith(".tsx") ? [file] : [];
  });
}

describe("sens exact d'une cote (#204)", () => {
  it("prix payé par l'acheteur, pas montant perçu par un vendeur, dans les deux langues", () => {
    render(<QuoteMeaning />);
    expect(screen.getByText("Prix payé par l'acheteur, frais inclus ; pas le montant perçu par un vendeur.")).toBeInTheDocument();
    expect(es.shared.quoteMeaning).toBe("Precio pagado por el comprador, comisiones incluidas; no es el importe que recibe un vendedor.");
  });

  it("chaque écran qui affiche une cote porte ce libellé", () => {
    const quoting = ["app", "components"].flatMap(components).filter((file) =>
      /formatEur\([^)]*\b(estimateMid|marketMidEur|marketValueEur|marketValue|summary\.mid|valeurUnitaireMarche)\b|eur\([^)]*estimatedMid/.test(readFileSync(path.join(ROOT, file), "utf8")),
    );
    expect(quoting.length).toBeGreaterThanOrEqual(7);
    // Le rapport, gelé et en français seulement, écrit la phrase en clair.
    const missing = quoting.filter((file) => !/<QuoteMeaning|Prix payé par l&apos;acheteur, frais inclus/.test(readFileSync(path.join(ROOT, file), "utf8")));
    expect(missing).toEqual([]);
  });
});
