"use client";

import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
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
  type CapsuleCondition,
  type LabelCondition,
  type StorageHistory,
  type UllageLevel,
} from "@/backend/src/shared/types";

/**
 * Champs partagés de la saisie d'une bouteille (#256) : saisie à la main dans
 * la fenêtre de scan et écran « Modifier la bouteille ». Région choisie par
 * pays puis région (taxonomie `backend/src/shared/regions.ts`), jamais
 * « Autre » par défaut ; quantité bornée comme l'API.
 */

export const selectClassName =
  "h-10 w-full rounded-md border border-input bg-card px-3 font-sans text-sm normal-case tracking-normal text-ink transition-colors focus:border-wine focus:outline-none focus:ring-2 focus:ring-wine/25 disabled:opacity-60";

export const FORMAT_LABELS: Record<BottleFormatCode, string> = {
  "demi-bouteille": "Demi-bouteille (37,5 cl)",
  bouteille: "Bouteille (75 cl)",
  magnum: "Magnum (1,5 L)",
  "double-magnum": "Double magnum (3 L)",
  jeroboam: "Jéroboam (4,5 L)",
  rehoboam: "Réhoboam (4,5 L)",
  mathusalem: "Mathusalem (6 L)",
  imperiale: "Impériale (6 L)",
};

export const ULLAGE_LABELS: Record<UllageLevel, string> = {
  "dans-le-goulot": "Dans le goulot",
  "bas-goulot": "Bas du goulot",
  "haute-epaule": "Haute épaule",
  "mi-epaule": "Mi-épaule",
  "basse-epaule": "Basse épaule",
  "sous-epaule": "Sous l'épaule",
};

export const LABEL_CONDITION_LABELS: Record<LabelCondition, string> = {
  parfaite: "Parfaite",
  bonne: "Bonne",
  marquee: "Marquée",
  abimee: "Abîmée",
  illisible: "Illisible",
};

export const CAPSULE_LABELS: Record<CapsuleCondition, string> = {
  intacte: "Intacte",
  "legerement-marquee": "Légèrement marquée",
  corrodee: "Corrodée",
  endommagee: "Endommagée",
};

export const STORAGE_HISTORY_LABELS: Record<StorageHistory, string> = {
  "cave-professionnelle": "Cave professionnelle",
  "cave-naturelle": "Cave naturelle",
  "armoire-a-vin": "Armoire à vin",
  "domicile-non-controle": "Domicile, non contrôlé",
  inconnu: "Inconnue",
};

export { BOTTLE_FORMAT_CODES, CAPSULE_CONDITIONS, LABEL_CONDITIONS, MAX_BOTTLE_QUANTITY, STORAGE_HISTORIES, ULLAGE_LEVELS };

/** Pays choisi dans la liste : un pays couvert, ou « autre » (région `Autre`). */
type CountryChoice = RegionCountry | "autre" | "";

function countryOf(region: Region | ""): CountryChoice {
  if (!region) return "";
  return regionCountry(region) ?? "autre";
}

/**
 * Quantité saisie : entier de 1 à {@link MAX_BOTTLE_QUANTITY}, sinon un
 * message (jamais de correction silencieuse, #256).
 */
export function parseQuantity(raw: string): { value: number } | { error: string } {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return { error: "Indiquez un nombre entier de bouteilles." };
  const value = Number(trimmed);
  if (value < 1) return { error: "Au moins une bouteille." };
  if (value > MAX_BOTTLE_QUANTITY) return { error: `${MAX_BOTTLE_QUANTITY} bouteilles au plus par ligne de cave.` };
  return { value };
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
          Pays
        </label>
        <select
          id={`${idPrefix}-pays`}
          className={selectClassName}
          value={country}
          disabled={disabled}
          onChange={(event) => selectCountry(event.target.value as CountryChoice)}
        >
          <option value="">Choisir…</option>
          {REGION_COUNTRIES.map((code) => (
            <option key={code} value={code}>
              {COUNTRY_LABELS[code].fr}
            </option>
          ))}
          <option value="autre">Autre pays</option>
        </select>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-region`} className="label mb-1.5 block text-slate">
          Région
        </label>
        <select
          id={`${idPrefix}-region`}
          className={selectClassName}
          value={value}
          disabled={disabled || !country}
          onChange={(event) => onChange(event.target.value as Region | "")}
        >
          {country === "autre" ? (
            <option value="Autre">{regionLabel("Autre")}</option>
          ) : (
            <>
              <option value="">{country ? "Choisir…" : "Choisissez d'abord le pays"}</option>
              {regions.map((region) => (
                <option key={region} value={region}>
                  {regionLabel(region)}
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

export const HINT_SOURCE_LABELS: Record<NonNullable<RegionHint["source"]>, string> = {
  vin: "vin reconnu",
  domaine: "domaine reconnu",
  appellation: "appellation reconnue",
};

/** Petit libellé d'aide sous un champ. */
export function FieldHint({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "error" }) {
  return (
    <p className={cn("mt-1.5 font-sans text-xs normal-case leading-snug tracking-normal", tone === "error" ? "text-status-sell" : "text-slate")} role={tone === "error" ? "alert" : undefined}>
      {children}
    </p>
  );
}
