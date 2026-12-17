"use client";

import React, { Suspense, useCallback, useMemo, useState } from "react";
import { csvCell } from "@/lib/csv-cell";
import {
  Search,
  Wine,
  ArrowUpDown,
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  Eye,
  Download,
  ChevronDown,
  ScanLine,
  Trash2,
  RefreshCw,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { deleteBottle as apiDeleteBottle, Bottle, Region, type PositionAnalytics } from "@/lib/api";
import { COUNTRY_LABELS, REGION_COUNTRIES, regionCountry, regionsOfCountry, type RegionCountry } from "@/backend/src/shared/regions";
import { useCellar, usePortfolioAnalytics } from "@/lib/realtime";
import { ScanBottleDialog } from "@/components/dashboard/ScanBottleDialog";
import { EditBottleDialog } from "@/components/dashboard/edit-bottle-dialog";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { formatEur, formatNumber, formatPct, PLACEHOLDER, regionColor, regionLabel } from "@/components/dashboard/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type SortField = "nom" | "millesime" | "valeur" | "confiance" | "liquidite" | "tendance";

type SortDirection = "asc" | "desc";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// Filtre « pays, puis région » (#197). « Autres régions » = la région `Autre`, sans pays.
const countryFilters: { key: RegionCountry | null | "Tous"; label: string }[] = [
  { key: "Tous", label: "Tous" },
  ...REGION_COUNTRIES.map((country) => ({ key: country, label: COUNTRY_LABELS[country].fr })),
  { key: null, label: regionLabel("Autre") },
];

const sortOptions: { value: SortField; label: string }[] = [
  { value: "nom", label: "Nom" },
  { value: "millesime", label: "Millésime" },
  { value: "valeur", label: "Valeur déclarée" },
  { value: "confiance", label: "Score de confiance" },
  { value: "liquidite", label: "Score de liquidité" },
  { value: "tendance", label: "Tendance 12 mois" },
];

// ---------------------------------------------------------------------------
// Export CSV
// ---------------------------------------------------------------------------

const CSV_COLUMNS: (keyof Bottle)[] = ["nom", "appellation", "region", "millesime", "quantite", "valeurUnitaire"];

/**
 * Scores calculés (#258) : confiance sur les données, liquidité et tendance
 * sur les ventes du vin ; cellule vide si inconnus, jamais une saisie.
 */
const CSV_COMPUTED_COLUMNS = ["confiance_donnees", "liquidite_ventes_36m", "tendance_12m_ventes_pct"] as const;

function downloadCsv(bottles: Bottle[], positions: ReadonlyMap<string, PositionAnalytics>) {
  const rows = [
    [...CSV_COLUMNS, ...CSV_COMPUTED_COLUMNS].join(","),
    ...bottles.map((bottle) => {
      const position = positions.get(bottle.id);
      const computed = [position?.confidenceScore ?? "", position?.liquidity.score ?? "", position?.trend12m.pct ?? ""];
      return [...CSV_COLUMNS.map((column) => csvCell(bottle[column])), ...computed.map((value) => csvCell(value))].join(",");
    }),
  ];
  // BOM UTF-8 : les accents s'affichent correctement à l'ouverture dans un tableur.
  const blob = new Blob(["﻿" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ma-cave-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Score bar component
// ---------------------------------------------------------------------------

function ScoreBar({ score, label }: { score: number; label: string }) {
  // 0 = score inconnu (moins de 3 ventes, analyse en cours) : « — » plutôt qu'une note nulle.
  if (!(score > 0)) {
    return (
      <span className="font-mono text-xs text-slate" aria-label={`${label} : inconnu`}>
        {PLACEHOLDER}
      </span>
    );
  }
  const color =
    score >= 90 ? "bg-status-good" : score >= 80 ? "bg-gold" : score >= 70 ? "bg-status-amber" : "bg-status-sell";

  return (
    <div className="flex items-center justify-end gap-2.5">
      <div
        className="h-1 w-12 overflow-hidden rounded-full bg-paper-deep"
        role="img"
        aria-label={`${label} : ${score} sur 100`}
      >
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${score}%` }} />
      </div>
      <span className="w-6 text-right font-mono text-xs tabular-nums text-ink" aria-hidden="true">
        {score}
      </span>
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-8 rounded-full border px-3.5 text-xs font-medium transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
        active ? "border-wine bg-wine text-paper-hi" : "border-line text-slate hover:border-ink hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

/** Valeur connue pour le tri ; inconnue = −∞ (toujours après les valeurs connues en ordre décroissant). */
function known(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY;
}

/** Tendance 12 mois des ventes (#258) ; « — » si trop peu de ventes. */
function TrendValue({ value }: { value: number | null }) {
  // Seul null est inconnu : une tendance calculée de 0 % (médianes égales) s'affiche.
  if (value === null) return <span className="font-mono text-xs text-slate">{PLACEHOLDER}</span>;
  const Icon = value < 0 ? ArrowDownRight : value > 0 ? ArrowUpRight : Minus;
  return (
    <span
      className={cn(
        "inline-flex items-center justify-end gap-1 whitespace-nowrap text-[13px] font-medium tabular-nums",
        trendColor(value),
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {formatPct(value)}
    </span>
  );
}

function trendColor(value: number) {
  if (value >= 5) return "text-status-good";
  if (value < 0) return "text-status-sell";
  return "text-status-amber";
}

function SortHeader({
  field,
  label,
  align = "left",
  className,
  sortField,
  sortDirection,
  onSort,
}: {
  field: SortField;
  label: string;
  align?: "left" | "right";
  className?: string;
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
}) {
  const active = sortField === field;
  return (
    <th
      scope="col"
      className={cn("h-10 px-3 font-normal", align === "right" ? "text-right" : "text-left", className)}
      aria-sort={active ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={cn(
          "label inline-flex items-center gap-1 whitespace-nowrap transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
          active ? "text-ink" : "text-slate",
        )}
      >
        {label}
        {active && (
          <span className="text-wine" aria-hidden="true">
            {sortDirection === "asc" ? "↑" : "↓"}
          </span>
        )}
      </button>
    </th>
  );
}

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------

export default function CavePage() {
  // `useSearchParams` (pré-remplissage de la recherche via `?q=`) exige une
  // frontière Suspense pour que le reste de la route reste prérendu.
  return (
    <Suspense fallback={<CaveFallback />}>
      <CaveContent />
    </Suspense>
  );
}

function CaveFallback() {
  return (
    <div className="flex flex-col">
      <header>
        <p className="label text-slate">Inventaire</p>
        <h1 className="display mt-3 text-[clamp(2rem,1.4rem+1.6vw,3rem)] text-ink">Ma cave</h1>
        <p className="label mt-4 text-slate">Chargement…</p>
      </header>
    </div>
  );
}

function CaveContent() {
  const searchParams = useSearchParams();
  const { data, error, loading, status, updatedAt, refresh, mutate } = useCellar();
  // Confiance, liquidité et tendance calculées (#258), les mêmes que sur la fiche et la page Liquidité.
  const analytics = usePortfolioAnalytics();
  const positions = useMemo(
    () => new Map((analytics.data?.positions ?? []).map((position) => [position.bottleId, position])),
    [analytics.data],
  );
  const [search, setSearch] = useState(() => searchParams.get("q") ?? "");
  const [activeCountry, setActiveCountry] = useState<RegionCountry | null | "Tous">("Tous");
  const [activeRegion, setActiveRegion] = useState<Region | "Toutes">("Toutes");
  const [sortField, setSortField] = useState<SortField>("valeur");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [sortDropdownOpen, setSortDropdownOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  // Bouteille en cours de modification (#256).
  const [editing, setEditing] = useState<Bottle | null>(null);

  const bottles = useMemo(() => data ?? [], [data]);
  const pending = loading && data === null;
  const isEmpty = !pending && bottles.length === 0;

  const handleBottleAdded = useCallback(
    (bottle: Bottle) => {
      // Affichage immédiat ; la notification de lib/api déclenche aussi un rechargement.
      mutate((current) => [bottle, ...(current ?? []).filter((b) => b.id !== bottle.id)]);
    },
    [mutate],
  );

  const handleBottleSaved = useCallback(
    (bottle: Bottle) => {
      mutate((current) => (current ?? []).map((b) => (b.id === bottle.id ? bottle : b)));
      toast.success("Bouteille modifiée.");
    },
    [mutate],
  );

  const handleDelete = useCallback(
    async (bottle: Bottle) => {
      if (!confirm(`Supprimer « ${bottle.nom} » de votre cave ?`)) return;
      try {
        await apiDeleteBottle(bottle.id);
        mutate((current) => (current ?? []).filter((b) => b.id !== bottle.id));
        toast.success("Bouteille supprimée de votre cave.");
      } catch {
        toast.error("La suppression a échoué. Réessayez dans un instant.");
      }
    },
    [mutate],
  );

  // Derived filtered + sorted list
  const filteredBottles = useMemo(() => {
    let result = [...bottles];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter(
        (b) => b.nom.toLowerCase().includes(q) || b.appellation.toLowerCase().includes(q),
      );
    }

    if (activeCountry !== "Tous") {
      result = result.filter((b) => regionCountry(b.region) === activeCountry);
    }
    if (activeRegion !== "Toutes") {
      result = result.filter((b) => b.region === activeRegion);
    }

    result.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "nom":
          cmp = a.nom.localeCompare(b.nom);
          break;
        case "millesime":
          cmp = a.millesime.localeCompare(b.millesime);
          break;
        case "valeur":
          cmp = a.valeurUnitaire - b.valeurUnitaire;
          break;
        // Valeur inconnue (null) : classée après toutes les valeurs connues.
        case "confiance":
          cmp = known(positions.get(a.id)?.confidenceScore) - known(positions.get(b.id)?.confidenceScore);
          break;
        case "liquidite":
          cmp = known(positions.get(a.id)?.liquidity.score) - known(positions.get(b.id)?.liquidity.score);
          break;
        case "tendance":
          cmp = known(positions.get(a.id)?.trend12m.pct) - known(positions.get(b.id)?.trend12m.pct);
          break;
      }
      return sortDirection === "asc" ? cmp : -cmp;
    });

    return result;
  }, [bottles, positions, search, activeCountry, activeRegion, sortField, sortDirection]);

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
  }

  // Dynamic stats — « — » tant que la cave est vide : aucune valeur inventée.
  const totalQty = bottles.reduce((s, b) => s + b.quantite, 0);
  const totalRefs = bottles.length;
  const totalValue = bottles.reduce((s, b) => s + b.valeurUnitaire * b.quantite, 0);
  // Moyennes de l'analyse (#258), les mêmes que le tableau de bord ; « — » si inconnues.
  const averageOf = (value: number | null | undefined) => (typeof value === "number" ? Math.round(value) : null);
  const avgConfiance = averageOf(analytics.data?.confidence.averageScore);
  const avgLiquidite = averageOf(analytics.data?.liquidity.weightedScore);

  const statValue = (value: string) => (pending ? "…" : isEmpty ? PLACEHOLDER : value);

  const stats = [
    { label: "Total bouteilles", value: statValue(formatNumber(totalQty)) },
    { label: "Références", value: statValue(formatNumber(totalRefs)) },
    {
      label: "Score de confiance moyen",
      value: statValue(avgConfiance === null ? PLACEHOLDER : `${avgConfiance}/100`),
    },
    {
      label: "Score de liquidité moyen",
      value: statValue(avgLiquidite === null ? PLACEHOLDER : `${avgLiquidite}/100`),
    },
  ];

  const filtersActive = Boolean(search.trim()) || activeCountry !== "Tous";
  const cellClass = "px-3 first:pl-5 last:pr-5 md:first:pl-7 md:last:pr-7";

  return (
    <div className="flex flex-col">
      {/* En-tête : titre, chiffre clé, repères */}
      <header className="border-b border-line pb-10 md:pb-12">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="label text-slate">Inventaire</p>
            <h1 className="display mt-3 text-[clamp(2rem,1.4rem+1.6vw,3rem)] text-ink">Ma cave</h1>
          </div>
          <RealtimeIndicator status={status} updatedAt={updatedAt} />
        </div>

        <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-8 md:mt-12 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <p className="label text-slate">Valeur déclarée</p>
            <p className={cn("figure mt-3 text-[clamp(3rem,1.6rem+5.2vw,6rem)] font-normal text-ink", pending && "text-slate/60")}>
              {statValue(formatEur(totalValue))}
            </p>
            {(pending || isEmpty) && (
              <p className="label mt-4 text-slate">
                {pending ? "Chargement…" : "Aucune bouteille enregistrée pour le moment."}
              </p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4 lg:col-span-7 lg:border-l lg:border-line lg:pl-12">
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col-reverse justify-start gap-2">
                <dd className="text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink">{s.value}</dd>
                <dt className="label text-slate">{s.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <main className="mt-8 space-y-6 md:mt-10">
        {error && <DataNotice kind="error" onRetry={() => void refresh()} />}

        {/* Barre d'actions */}
        <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-center">
          {/* Recherche */}
          <div className="relative flex-1 lg:max-w-sm">
            <label htmlFor="cave-search" className="sr-only">
              Rechercher un vin dans ma cave
            </label>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" aria-hidden="true" />
            <Input
              id="cave-search"
              type="search"
              placeholder="Rechercher un vin…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* Filtre pays, puis région du pays choisi : sa propre ligne, sous les actions */}
          <div className="flex flex-col gap-2.5 lg:order-last lg:basis-full">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer par pays">
              <span className="label mr-2 text-slate">Pays</span>
              {countryFilters.map(({ key, label }) => (
                <FilterChip
                  key={String(key)}
                  active={activeCountry === key}
                  onClick={() => {
                    setActiveCountry(key);
                    setActiveRegion("Toutes");
                  }}
                >
                  {label}
                </FilterChip>
              ))}
            </div>
            {activeCountry !== "Tous" && activeCountry !== null && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer par région">
                <span className="label mr-2 text-slate">Région</span>
                {(["Toutes", ...regionsOfCountry(activeCountry)] as const).map((r) => (
                  <FilterChip key={r} active={activeRegion === r} onClick={() => setActiveRegion(r)}>
                    {r === "Toutes" ? r : regionLabel(r)}
                  </FilterChip>
                ))}
              </div>
            )}
          </div>

          {/* Tri */}
          <div className="relative">
            <button
              type="button"
              aria-expanded={sortDropdownOpen}
              onClick={() => setSortDropdownOpen((o) => !o)}
              className="flex h-10 w-full items-center gap-2 rounded-md border border-line px-3 text-[13px] font-medium text-ink transition-colors duration-300 hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine lg:w-auto"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-slate" aria-hidden="true" />
              Trier par : {sortOptions.find((o) => o.value === sortField)?.label}
              <ChevronDown
                className={cn("ml-auto h-3.5 w-3.5 text-slate transition-transform", sortDropdownOpen && "rotate-180")}
                aria-hidden="true"
              />
            </button>
            {sortDropdownOpen && (
              <div className="absolute left-0 top-full z-20 mt-1 w-52 rounded-md border border-line bg-card p-1 shadow-[0_18px_40px_-12px_rgb(23_18_15/0.22)] lg:left-auto lg:right-0">
                {sortOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      handleSort(opt.value);
                      setSortDropdownOpen(false);
                    }}
                    className={cn(
                      "w-full rounded-[4px] px-3 py-2 text-left text-[13px] transition-colors",
                      sortField === opt.value ? "bg-wine/10 font-medium text-wine" : "text-ink hover:bg-paper-deep",
                    )}
                  >
                    {opt.label}
                    {sortField === opt.value && (
                      <span className="ml-1 text-[10px]" aria-hidden="true">
                        {sortDirection === "asc" ? "↑" : "↓"}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <Button type="button" variant="wine" onClick={() => setScanOpen(true)} className="w-full sm:w-auto">
              <ScanLine className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              Scanner une étiquette
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void refresh()}
              aria-label="Actualiser ma cave"
              title="Actualiser"
            >
              <RefreshCw className={cn("h-4 w-4", pending && "animate-spin")} strokeWidth={1.5} aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadCsv(filteredBottles, positions)}
              disabled={filteredBottles.length === 0}
              className="flex-1 sm:flex-none"
            >
              <Download className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              Exporter CSV
            </Button>
          </div>
        </div>

        {/* Registre */}
        <Card className="gap-0 overflow-hidden p-0">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[460px]">
              <caption className="sr-only">Bouteilles de ma cave</caption>
              <thead>
                <tr className="border-b border-line bg-paper/60 [&>th:first-child]:pl-5 [&>th:last-child]:pr-5 md:[&>th:first-child]:pl-7 md:[&>th:last-child]:pr-7">
                  <SortHeader field="nom" label="Vin" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <th scope="col" className="label hidden h-10 px-3 text-left font-normal text-slate md:table-cell">
                    Région
                  </th>
                  <SortHeader field="millesime" label="Millésime" align="right" className="hidden sm:table-cell" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <th scope="col" className="label h-10 px-3 text-right font-normal text-slate">
                    <abbr title="Quantité" className="no-underline">
                      Qté
                    </abbr>
                  </th>
                  <SortHeader field="valeur" label="Valeur déclarée" align="right" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <SortHeader field="confiance" label="Confiance" align="right" className="hidden lg:table-cell" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <SortHeader field="liquidite" label="Liquidité" align="right" className="hidden lg:table-cell" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <SortHeader field="tendance" label="Tendance 12 mois" align="right" className="hidden sm:table-cell" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <th scope="col" className="label h-10 px-3 text-right font-normal text-slate">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {pending && (
                  <tr>
                    <td colSpan={9} className="py-16 text-center">
                      <RefreshCw className="mx-auto mb-3 h-5 w-5 animate-spin text-slate/50" strokeWidth={1.5} aria-hidden="true" />
                      <span className="label text-slate">Chargement de votre cave…</span>
                    </td>
                  </tr>
                )}
                {!pending && filteredBottles.length === 0 && (
                  <tr>
                    <td colSpan={9}>
                      {bottles.length === 0 ? (
                        <EmptyState
                          icon={Wine}
                          title={error ? "Votre cave n'a pas pu être chargée" : "Votre cave est vide"}
                          description={
                            error
                              ? "Vos bouteilles s'afficheront ici dès que le service répondra à nouveau."
                              : "Scannez une étiquette de vin ou de champagne : la bouteille est identifiée, puis valorisée sur les ventes de marché."
                          }
                          action={error ? undefined : { label: "Scanner une étiquette", onClick: () => setScanOpen(true) }}
                        />
                      ) : (
                        <EmptyState
                          title="Aucun vin ne correspond à votre recherche"
                          description="Modifiez la recherche ou le filtre de région."
                          action={{
                            label: "Réinitialiser les filtres",
                            onClick: () => {
                              setSearch("");
                              setActiveCountry("Tous");
                              setActiveRegion("Toutes");
                            },
                          }}
                        />
                      )}
                    </td>
                  </tr>
                )}
                {!pending &&
                  filteredBottles.map((bottle) => (
                    <tr key={bottle.id} className="group transition-colors duration-300 hover:bg-paper">
                      <td className={cn(cellClass, "min-w-[150px] py-3.5 lg:min-w-[260px]")}>
                        <span className="block text-sm font-medium text-ink">{bottle.nom}</span>
                        <span className="mt-0.5 block text-[13px] text-slate">
                          {bottle.appellation}
                          <span className="font-mono text-xs sm:hidden"> · {bottle.millesime}</span>
                        </span>
                      </td>
                      <td className={cn(cellClass, "hidden md:table-cell")}>
                        <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] text-ink">
                          <span
                            className="h-2 w-2 shrink-0 rounded-[2px]"
                            style={{ backgroundColor: regionColor(bottle.region) }}
                            aria-hidden="true"
                          />
                          {regionLabel(bottle.region)}
                        </span>
                      </td>
                      <td className={cn(cellClass, "hidden text-right font-mono text-[13px] tabular-nums text-ink sm:table-cell")}>{bottle.millesime}</td>
                      <td className={cn(cellClass, "text-right text-sm tabular-nums text-ink")}>{bottle.quantite}</td>
                      <td className={cn(cellClass, "text-right")}>
                        <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-ink">
                          {bottle.valeurUnitaire > 0 ? formatEur(bottle.valeurUnitaire) : PLACEHOLDER}
                        </span>
                      </td>
                      <td className={cn(cellClass, "hidden text-right lg:table-cell")}>
                        <ScoreBar score={positions.get(bottle.id)?.confidenceScore ?? 0} label="Confiance" />
                      </td>
                      <td
                        className={cn(cellClass, "hidden text-right lg:table-cell")}
                        title={positions.get(bottle.id)?.liquidity.explanation}
                      >
                        <ScoreBar score={positions.get(bottle.id)?.liquidity.score ?? 0} label="Liquidité" />
                      </td>
                      <td
                        className={cn(cellClass, "hidden text-right sm:table-cell")}
                        title={positions.get(bottle.id)?.trend12m.explanation}
                      >
                        <TrendValue value={positions.get(bottle.id)?.trend12m.pct ?? null} />
                      </td>
                      <td className={cellClass}>
                        <div className="-mr-2 flex items-center justify-end">
                          <Button asChild variant="ghost" size="icon" className="h-9 w-9 text-wine hover:bg-wine/10">
                            <Link href={`/dashboard/bottle/${bottle.id}`} aria-label={`Voir la fiche de ${bottle.nom}`}>
                              <Eye className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                            </Link>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setEditing(bottle)}
                            aria-label={`Modifier ${bottle.nom}`}
                            className="h-9 w-9 text-slate hover:bg-paper-deep hover:text-ink"
                          >
                            <Pencil className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => void handleDelete(bottle)}
                            aria-label={`Supprimer ${bottle.nom} de ma cave`}
                            className="h-9 w-9 text-slate hover:bg-status-sell/10 hover:text-status-sell md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {/* Pied de registre */}
          <div className="label flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-t border-line bg-paper/60 px-5 py-3.5 text-slate md:px-7">
            <p>
              {filteredBottles.length} vin{filteredBottles.length > 1 && "s"} affiché
              {filteredBottles.length > 1 && "s"}
              {filtersActive && " (filtre actif)"}
            </p>
            <p>
              Valeur déclarée affichée :{" "}
              <span className="text-ink">
                {filteredBottles.length > 0
                  ? formatEur(filteredBottles.reduce((sum, b) => sum + b.valeurUnitaire * b.quantite, 0))
                  : PLACEHOLDER}
              </span>
            </p>
          </div>
        </Card>
      </main>

      {scanOpen && <ScanBottleDialog onClose={() => setScanOpen(false)} onBottleAdded={handleBottleAdded} />}
      {editing && <EditBottleDialog bottle={editing} onClose={() => setEditing(null)} onSaved={handleBottleSaved} />}
    </div>
  );
}
