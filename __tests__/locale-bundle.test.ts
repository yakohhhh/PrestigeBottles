import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { euroFormatter, intlLocale, openGraphLocale } from "@/i18n/intl";

const ROOT = path.resolve(__dirname, "..");

/** Fichier local visé par un import (`@/…` ou relatif) ; un paquet npm : null. */
function resolveImport(from: string, specifier: string): string | null {
  const base = specifier.startsWith("@/")
    ? path.join(ROOT, specifier.slice(2))
    : specifier.startsWith(".")
      ? path.resolve(path.dirname(from), specifier)
      : null;
  if (!base) return null;
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")];
  return candidates.find((candidate) => existsSync(candidate) && !candidate.endsWith(path.sep)) ?? null;
}

/** Modules chargés à l'exécution depuis `entry` ; les `import type` sont effacés à la compilation. */
function runtimeGraph(entry: string): Set<string> {
  const seen = new Set<string>();
  const pending = [path.join(ROOT, entry)];
  while (pending.length > 0) {
    const file = pending.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.tsx?$/.test(file)) continue;
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/^\s*(import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gm)) {
      const target = resolveImport(file, match[2]);
      if (target) pending.push(target);
    }
  }
  return new Set([...seen].map((file) => path.relative(ROOT, file).replaceAll(path.sep, "/")));
}

describe("locales Intl hors du catalogue de messages (#202)", () => {
  it.each(["context/cart-context.tsx", "components/catalog/product-card.tsx", "lib/catalog/products.ts"])(
    "%s (monté sur toutes les pages ou côté client) n'embarque pas messages/*.json",
    (entry) => {
      const graph = runtimeGraph(entry);
      expect(graph.has(entry)).toBe(true);
      expect([...graph].filter((file) => file.startsWith("messages/"))).toEqual([]);
    },
  );

  it("garde les formats de #202 : euros, locale Intl et Open Graph", () => {
    expect(euroFormatter("es").format(48750)).toBe("48.750 €");
    expect(euroFormatter("fr", { precise: true }).format(12)).toBe("12,00 €");
    expect(intlLocale("es")).toBe("es-ES");
    expect(openGraphLocale("fr")).toBe("fr_FR");
  });
});
