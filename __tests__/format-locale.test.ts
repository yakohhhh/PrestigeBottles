import { describe, expect, it } from "vitest";
import { createFormat, parseAmount } from "@/components/dashboard/format";

// Espaces que `Intl` et les claviers glissent dans un montant français.
const NBSP = " ";
const NNBSP = " ";

describe("saisie des montants selon la langue (#202)", () => {
  it.each([
    ["1.250", 1250],
    ["1.250,50", 1250.5],
    ["1.250.000", 1_250_000],
    ["48.750 €", 48750],
    ["25", 25],
    ["25,5", 25.5],
    ["0,99", 0.99],
    ["12.5", 12.5],
  ])("es : « %s » → %s", (raw, value) => {
    expect(parseAmount(raw, "es")).toEqual({ ok: true, value, empty: false });
  });

  it.each([
    ["1 250,5", 1250.5],
    [`1${NBSP}250,5`, 1250.5],
    [`1${NNBSP}250,5`, 1250.5],
    ["1.250", 1250],
    ["1 250.5", 1250.5],
    [" 25,50 € ", 25.5],
  ])("fr : « %s » → %s", (raw, value) => {
    expect(parseAmount(raw, "fr")).toEqual({ ok: true, value, empty: false });
  });

  it("un champ vide n'est pas une erreur : valeur non renseignée", () => {
    expect(parseAmount("  ", "es")).toEqual({ ok: true, value: 0, empty: true });
  });

  it.each([
    ["1,250", "ambiguous"],
    ["0.500", "ambiguous"],
    ["1.25.0", "invalid"],
    ["1.2345", "invalid"],
    ["1.250.5", "invalid"],
    ["12 50", "invalid"],
    ["1,250.50", "invalid"],
    ["-5", "invalid"],
    ["abc", "invalid"],
    ["25,5055", "invalid"],
    ["10.000.001", "tooLarge"],
  ])("refuse explicitement « %s » (%s)", (raw, error) => {
    expect(parseAmount(raw, "es")).toEqual({ ok: false, error });
    expect(parseAmount(raw, "fr")).toEqual({ ok: false, error });
  });

  it("le montant pré-rempli se relit à l'identique", () => {
    for (const locale of ["fr", "es"] as const) {
      const { formatAmountInput } = createFormat(locale);
      for (const value of [0.5, 25, 1250.5, 48750]) {
        expect(parseAmount(formatAmountInput(value), locale)).toEqual({ ok: true, value, empty: false });
      }
    }
  });
});

describe("formats régionaux (#202)", () => {
  it("48750 → « 48.750 € » en espagnol", () => {
    expect(createFormat("es").formatEur(48750)).toBe(`48.750${NBSP}€`);
    expect(createFormat("fr").formatEur(48750)).toBe(`48${NNBSP}750${NBSP}€`);
  });

  it("nom du pays selon la langue : CA → « Canadá » en espagnol", () => {
    expect(createFormat("es").countryName("CA")).toBe("Canadá");
    expect(createFormat("fr").countryName("CA")).toBe("Canada");
    expect(createFormat("es").countryName("fr")).toBe("Francia");
    expect(createFormat("es").countryName("Enchères")).toBe("Enchères");
  });

  it("date au fuseau de l'interface, quel que soit le fuseau de la machine (pas d'écart d'hydratation)", () => {
    // 23 h 30 UTC le 31 décembre : déjà le 1er janvier à Madrid.
    expect(createFormat("es").formatDate("2026-12-31T23:30:00Z")).toBe("1 ene 2027");
    expect(createFormat("fr").formatDateTime("2026-12-31T23:30:00Z")).toBe("1 janv. 2027, 00:30");
  });
});
