"use client";

import React, { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { MAX_AMOUNT, useFormat, type ParsedAmount } from "@/components/dashboard/format";
import { fetchRegionHint, type RegionHint } from "@/lib/api";
import {
  COUNTRY_LABELS,
  REGION_COUNTRIES,
  regionCountry,
  regionLabel,
  regionsOfCountry,
  type Region,
  type RegionCountry,
} from "@/backend/src/shared/regions";
import {
  BOTTLE_FORMAT_CODES,
  CAPSULE_CONDITIONS,
  LABEL_CONDITIONS,
  MAX_BOTTLE_QUANTITY,
  STORAGE_HISTORIES,
  ULLAGE_LEVELS,
  type BottleFormatCode,
} from "@/backend/src/shared/types";

/**
 * Champs partagés de la saisie d'une bouteille (#256) : saisie à la main dans
 * la fenêtre de scan et écran « Modifier la bouteille ». Région choisie par
 * pays puis région (taxonomie `backend/src/shared/regions.ts`), jamais
 * « Autre » par défaut ; quantité bornée comme l'API. Libellés des codes
 * (format, niveau, état, conservation) : espace `bottleFields` des catalogues (#203).
 */

export const selectClassName =
  "h-10 w-full rounded-md border border-input bg-card px-3 font-sans text-sm normal-case tracking-normal text-ink transition-colors focus:border-wine focus:outline-none focus:ring-2 focus:ring-wine/25 disabled:opacity-60";

export { BOTTLE_FORMAT_CODES, CAPSULE_CONDITIONS, LABEL_CONDITIONS, MAX_BOTTLE_QUANTITY, STORAGE_HISTORIES, ULLAGE_LEVELS };

/** Pays choisi dans la liste : un pays couvert, ou « autre » (région `Autre`). */
type CountryChoice = RegionCountry | "autre" | "";

function countryOf(region: Region | ""): CountryChoice {
  if (!region) return "";
  return regionCountry(region) ?? "autre";
}

/**
 * Quantité saisie : entier de 1 à {@link MAX_BOTTLE_QUANTITY}, sinon la clé
 * du message `bottleFields.quantity.*` (jamais de correction silencieuse, #256).
 */
export function parseQuantity(raw: string): { value: number } | { error: "integer" | "min" | "max" } {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return { error: "integer" };
  const value = Number(trimmed);
  if (value < 1) return { error: "min" };
  if (value > MAX_BOTTLE_QUANTITY) return { error: "max" };
  return { value };
}

/** Message d'une quantité refusée par {@link parseQuantity}. */
export function useQuantityError() {
  const t = useTranslations("bottleFields.quantity");
  return (error: "integer" | "min" | "max") => t(error, { max: MAX_BOTTLE_QUANTITY });
}

/**
 * Retour d'un montant saisi (#202) : l'erreur explicite, ou la valeur retenue
 * avant validation (« 1.250 » → « Valeur retenue : 1 250 € »). Champ vide : rien.
 */
export function useAmountFeedback() {
  const t = useTranslations("bottleFields.amount");
  const { formatEur } = useFormat();
  return (parsed: ParsedAmount): { tone: "slate" | "error"; text: string } | null => {
    if (!parsed.ok) return { tone: "error", text: t(parsed.error, { max: formatEur(MAX_AMOUNT) }) };
    if (parsed.empty) return null;
    return { tone: "slate", text: t("retained", { amount: formatEur(parsed.value, { precise: !Number.isInteger(parsed.value) }) }) };
  };
}

/** Libellé d'un format (« bouteille », « magnum »…), y compris ceux des ventes du marché ; un format inconnu reste tel quel. */
export function useFormatLabel() {
  const t = useTranslations("bottleFields.format");
  return (format: string) => ((BOTTLE_FORMAT_CODES as readonly string[]).includes(format) ? t(format as BottleFormatCode) : format);
}

/** Région : pays, puis région de ce pays (« Autre pays » = région `Autre`). */
export function RegionSelect({
  value,
  onChange,
  idPrefix,
  disabled,
}: {
  value: Region | "";
  onChange: (region: Region | "") => void;
  idPrefix: string;
  disabled?: boolean;
}) {
  const t = useTranslations("bottleFields");
  const locale = useLocale();
  // Pays affiché : celui de la région choisie, sinon le dernier pays sélectionné.
  const [pickedCountry, setPickedCountry] = useState<CountryChoice>(countryOf(value));
  const country = value ? countryOf(value) : pickedCountry;
  const regions = country && country !== "autre" ? regionsOfCountry(country) : [];

  const selectCountry = (next: CountryChoice) => {
    setPickedCountry(next);
    if (next === "autre") onChange("Autre");
    else if (!value || countryOf(value) !== next) onChange("");
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      <div>
        <label htmlFor={`${idPrefix}-pays`} className="label mb-1.5 block text-slate">
          {t("country")}
        </label>
        <select
          id={`${idPrefix}-pays`}
          className={selectClassName}
          value={country}
          disabled={disabled}
          onChange={(event) => selectCountry(event.target.value as CountryChoice)}
        >
          <option value="">{t("choose")}</option>
          {REGION_COUNTRIES.map((code) => (
            <option key={code} value={code}>
              {COUNTRY_LABELS[code][locale]}
            </option>
          ))}
          <option value="autre">{t("otherCountry")}</option>
        </select>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-region`} className="label mb-1.5 block text-slate">
          {t("region")}
        </label>
        <select
          id={`${idPrefix}-region`}
          className={selectClassName}
          value={value}
          disabled={disabled || !country}
          onChange={(event) => onChange(event.target.value as Region | "")}
        >
          {country === "autre" ? (
            <option value="Autre">{regionLabel("Autre", locale)}</option>
          ) : (
            <>
              <option value="">{country ? t("choose") : t("countryFirst")}</option>
              {regions.map((region) => (
                <option key={region} value={region}>
                  {regionLabel(region, locale)}
                </option>
              ))}
            </>
          )}
        </select>
      </div>
    </div>
  );
}

/**
 * Région déduite du référentiel pour le nom et l'appellation saisis (vin,
 * domaine ou appellation reconnus), après une courte pause de frappe. null :
 * rien de reconnu (ou pas encore de nom).
 */
export function useRegionHint(nom: string, appellation: string, enabled = true): RegionHint | null {
  const [hint, setHint] = useState<{ key: string; value: RegionHint } | null>(null);
  const key = `${nom.trim()}|${appellation.trim()}`;
  useEffect(() => {
    if (!enabled || nom.trim().length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchRegionHint(nom, appellation)
        .then((value) => {
          if (!cancelled) setHint({ key, value });
        })
        .catch(() => {
          if (!cancelled) setHint({ key, value: { region: null, source: null } });
        });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, nom, appellation, enabled]);
  return enabled && hint?.key === key ? hint.value : null;
}

/** Petit libellé d'aide sous un champ. */
export function FieldHint({ children, tone = "slate", id }: { children: React.ReactNode; tone?: "slate" | "error"; id?: string }) {
  return (
    <p id={id} className={cn("mt-1.5 font-sans text-xs normal-case leading-snug tracking-normal", tone === "error" ? "text-status-sell" : "text-slate")} role={tone === "error" ? "alert" : undefined}>
      {children}
    </p>
  );
}
