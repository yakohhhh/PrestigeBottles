import { describe, expect, it } from "vitest";
import { negotiateLocale, resolveLocale } from "@/i18n/locale";

describe("choix de la langue (#203)", () => {
  it("préfère le cookie posé sur choix explicite", () => {
    expect(resolveLocale("fr", "es-ES,es;q=0.9")).toBe("fr");
    expect(resolveLocale("es", "fr-FR")).toBe("es");
  });

  it("ignore un cookie inconnu et suit Accept-Language par poids", () => {
    expect(resolveLocale("de", "fr-FR,fr;q=0.9")).toBe("fr");
    expect(negotiateLocale("en-US,en;q=0.9,fr;q=0.5,es;q=0.8")).toBe("es");
    expect(negotiateLocale("fr;q=0, es")).toBe("es");
  });

  it("retombe sur l'espagnol, langue du pilote", () => {
    expect(resolveLocale(undefined, null)).toBe("es");
    expect(resolveLocale(null, "en-GB,de")).toBe("es");
  });
});
