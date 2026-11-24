"use client";

import React, { Suspense, useCallback, useMemo, useState } from "react";
import {
  Search,
  Filter,
  Wine,
  ArrowUpDown,
  Eye,
  Download,
  ChevronDown,
  Shield,
  Droplets,
  TrendingUp,
  MapPin,
  Calendar,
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
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { deleteBottle as apiDeleteBottle, Bottle, Region } from "@/lib/api";
import { COUNTRY_LABELS, REGION_COUNTRIES, regionCountry, regionsOfCountry, type RegionCountry } from "@/backend/src/shared/regions";
import { useCellar } from "@/lib/realtime";
import { ScanBottleDialog } from "@/components/dashboard/ScanBottleDialog";
import { EditBottleDialog } from "@/components/dashboard/edit-bottle-dialog";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { formatEur, formatNumber, formatPct, PLACEHOLDER, regionBadgeStyle, regionLabel } from "@/components/dashboard/format";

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

const CSV_COLUMNS: (keyof Bottle)[] = [
  "nom",
  "appellation",
  "region",
  "millesime",
  "quantite",
  "valeurUnitaire",
  "confiance",
  "liquidite",
  "tendance12m",
];

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(bottles: Bottle[]) {
  const rows = [
    CSV_COLUMNS.join(","),
    ...bottles.map((bottle) => CSV_COLUMNS.map((column) => csvCell(bottle[column])).join(",")),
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
  // 0 = score non renseigné (bouteille scannée) : « — » plutôt qu'une note nulle.
  if (!(score > 0)) {
    return (
      <span className="text-xs font-mono text-slate" aria-label={`${label} : non renseigné`}>
        {PLACEHOLDER}
      </span>
    );
  }
  const color =
    score >= 90 ? "bg-green-500" : score >= 80 ? "bg-gold" : score >= 70 ? "bg-amber-500" : "bg-red-500";

  return (
    <div className="flex items-center gap-2">
      <div
        className="w-16 h-1.5 bg-surface-bg rounded-full overflow-hidden"
        role="img"
        aria-label={`${label} : ${score} sur 100`}
      >
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-mono font-medium text-charcoal" aria-hidden="true">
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
        "px-3 py-1 text-xs font-medium rounded-full border transition-all",
        active
          ? "bg-wine text-white border-wine shadow-sm"
          : "bg-white text-slate border-surface-border hover:border-wine/30 hover:text-charcoal",
      )}
    >
      {children}
    </button>
  );
}

function trendColor(value: number) {
  if (value >= 10) return "text-green-600";
  if (value >= 5) return "text-green-500";
  if (value < 0) return "text-red-500";
  return "text-amber-500";
}

function SortHeader({
  field,
  label,
  icon: Icon,
  align = "left",
  sortField,
  sortDirection,
  onSort,
}: {
  field: SortField;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  align?: "left" | "right";
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
}) {
  const active = sortField === field;
  return (
    <th
      scope="col"
      className={cn("px-4 py-3", align === "right" ? "text-right" : "text-left")}
      aria-sort={active ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={cn(
          "flex items-center gap-1 text-xs text-slate font-medium uppercase tracking-wider hover:text-charcoal transition-colors",
          align === "right" && "ml-auto",
        )}
      >
        {Icon && <Icon className="w-3 h-3" aria-hidden="true" />}
        {label}
        {active && (
          <span className="text-wine text-[10px]" aria-hidden="true">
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
    <div className="flex flex-col overflow-hidden h-full">
      <header className="bg-white border-b border-surface-border px-6 py-5">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-2xl font-bold text-charcoal">Ma cave</h1>
          <p className="text-sm text-slate mt-1">Chargement…</p>
        </div>
      </header>
      <main className="flex-1 bg-surface-bg" />
    </div>
  );
}

function CaveContent() {
  const searchParams = useSearchParams();
  const { data, error, loading, status, updatedAt, refresh, mutate } = useCellar();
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
        case "confiance":
          cmp = a.confiance - b.confiance;
          break;
        case "liquidite":
          cmp = a.liquidite - b.liquidite;
          break;
        case "tendance":
          cmp = a.tendance12m - b.tendance12m;
          break;
      }
      return sortDirection === "asc" ? cmp : -cmp;
    });

    return result;
  }, [bottles, search, activeCountry, activeRegion, sortField, sortDirection]);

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
  // Moyennes sur les seuls scores renseignés (> 0) ; « — » si aucun.
  const rated = (key: "confiance" | "liquidite") => bottles.filter((b) => b[key] > 0);
  const average = (key: "confiance" | "liquidite") => {
    const list = rated(key);
    return list.length > 0 ? Math.round(list.reduce((s, b) => s + b[key], 0) / list.length) : null;
  };
  const avgConfiance = average("confiance");
  const avgLiquidite = average("liquidite");

  const statValue = (value: string) => (pending ? "…" : isEmpty ? PLACEHOLDER : value);

  const stats = [
    { label: "Total bouteilles", value: statValue(formatNumber(totalQty)), icon: Wine, iconColor: "text-wine", iconBg: "bg-wine/5" },
    { label: "Références", value: statValue(formatNumber(totalRefs)), icon: Filter, iconColor: "text-gold", iconBg: "bg-gold/5" },
    { label: "Valeur déclarée", value: statValue(formatEur(totalValue)), icon: TrendingUp, iconColor: "text-green-600", iconBg: "bg-green-50" },
    {
      label: "Score de confiance moyen",
      value: statValue(avgConfiance === null ? PLACEHOLDER : `${avgConfiance}/100`),
      icon: Shield,
      iconColor: "text-wine",
      iconBg: "bg-wine/5",
    },
    {
      label: "Score de liquidité moyen",
      value: statValue(avgLiquidite === null ? PLACEHOLDER : `${avgLiquidite}/100`),
      icon: Droplets,
      iconColor: "text-blue-600",
      iconBg: "bg-blue-50",
    },
  ];

  const filtersActive = Boolean(search.trim()) || activeCountry !== "Tous";

  return (
    <div className="flex flex-col overflow-hidden h-full">
      {/* Page header */}
      <header className="bg-white border-b border-surface-border px-6 py-5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-charcoal">Ma cave</h1>
            <p className="text-sm text-slate mt-1">
              {pending ? (
                "Chargement…"
              ) : isEmpty ? (
                "Aucune bouteille enregistrée pour le moment."
              ) : (
                <>
                  {formatNumber(totalQty)} bouteille{totalQty > 1 ? "s" : ""} &mdash; {formatNumber(totalRefs)}{" "}
                  référence{totalRefs > 1 ? "s" : ""} &mdash; Valeur déclarée :{" "}
                  <span className="font-semibold text-charcoal">{formatEur(totalValue)}</span>
                </>
              )}
            </p>
          </div>
          <RealtimeIndicator status={status} updatedAt={updatedAt} />
        </div>
      </header>

      {/* Main scrollable area */}
      <main className="flex-1 overflow-y-auto bg-surface-bg">
        <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
          {error && <DataNotice kind="error" onRetry={() => void refresh()} />}

          {/* Action bar */}
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-4">
            {/* Search */}
            <div className="relative flex-1 max-w-md">
              <label htmlFor="cave-search" className="sr-only">
                Rechercher un vin dans ma cave
              </label>
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" aria-hidden="true" />
              <Input
                id="cave-search"
                type="search"
                placeholder="Rechercher un vin…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 border-surface-border bg-white"
              />
            </div>

            {/* Filtre pays, puis région du pays choisi : sa propre ligne, sous les actions */}
            <div className="flex flex-col gap-2 lg:order-last lg:basis-full">
              <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filtrer par pays">
                <span className="text-xs text-slate font-medium mr-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  Pays :
                </span>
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
                <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filtrer par région">
                  <span className="text-xs text-slate font-medium mr-1">Région :</span>
                  {(["Toutes", ...regionsOfCountry(activeCountry)] as const).map((r) => (
                    <FilterChip key={r} active={activeRegion === r} onClick={() => setActiveRegion(r)}>
                      {r === "Toutes" ? r : regionLabel(r)}
                    </FilterChip>
                  ))}
                </div>
              )}
            </div>

            {/* Sort dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={sortDropdownOpen}
                onClick={() => setSortDropdownOpen((o) => !o)}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate bg-white border border-surface-border rounded-lg hover:border-wine/30 transition-colors"
              >
                <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                Trier par : {sortOptions.find((o) => o.value === sortField)?.label}
                <ChevronDown
                  className={cn("w-3.5 h-3.5 transition-transform", sortDropdownOpen && "rotate-180")}
                  aria-hidden="true"
                />
              </button>
              {sortDropdownOpen && (
                <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-surface-border rounded-lg shadow-lg z-20 py-1">
                  {sortOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        handleSort(opt.value);
                        setSortDropdownOpen(false);
                      }}
                      className={cn(
                        "w-full text-left px-4 py-2 text-xs transition-colors",
                        sortField === opt.value
                          ? "bg-wine/5 text-wine font-semibold"
                          : "text-charcoal hover:bg-surface-bg",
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

            {/* Action buttons */}
            <div className="flex items-center gap-2 lg:ml-auto">
              <Button
                type="button"
                size="sm"
                onClick={() => setScanOpen(true)}
                className="bg-wine hover:bg-wine-hover text-white rounded-lg text-xs font-medium px-4 shadow-sm"
              >
                <ScanLine className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                Scanner une étiquette
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refresh()}
                className="border-surface-border text-charcoal rounded-lg text-xs font-medium px-3"
                aria-label="Actualiser ma cave"
                title="Actualiser"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", pending && "animate-spin")} aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadCsv(filteredBottles)}
                disabled={filteredBottles.length === 0}
                className="border-surface-border text-charcoal rounded-lg text-xs font-medium px-4"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                Exporter CSV
              </Button>
            </div>
          </div>

          {/* Summary stats row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {stats.map((s) => (
              <Card key={s.label} className="p-4 border-surface-border bg-white flex flex-row items-center gap-3">
                <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center shrink-0", s.iconBg)}>
                  <s.icon className={cn("w-4 h-4", s.iconColor)} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate leading-tight truncate">{s.label}</p>
                  <p className="text-lg font-bold text-charcoal font-mono leading-tight mt-0.5">{s.value}</p>
                </div>
              </Card>
            ))}
          </div>

          {/* Data table */}
          <Card className="border-surface-border bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <caption className="sr-only">Bouteilles de ma cave</caption>
                <thead>
                  <tr className="border-b border-surface-border bg-surface-bg/60">
                    <SortHeader field="nom" label="Vin" icon={Wine} sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                    <th scope="col" className="text-left px-4 py-3">
                      <span className="flex items-center gap-1 text-xs text-slate font-medium uppercase tracking-wider">
                        <MapPin className="w-3 h-3" aria-hidden="true" />
                        Région
                      </span>
                    </th>
                    <SortHeader field="millesime" label="Millésime" icon={Calendar} sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                    <th scope="col" className="text-center px-4 py-3">
                      <span className="text-xs text-slate font-medium uppercase tracking-wider">
                        <abbr title="Quantité" className="no-underline">
                          Qté
                        </abbr>
                      </span>
                    </th>
                    <SortHeader field="valeur" label="Valeur déclarée" align="right" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                    <SortHeader field="confiance" label="Confiance" icon={Shield} sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                    <SortHeader field="liquidite" label="Liquidité" icon={Droplets} sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                    <SortHeader field="tendance" label="Tendance 12 mois" align="right" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                    <th scope="col" className="text-center px-4 py-3">
                      <span className="text-xs text-slate font-medium uppercase tracking-wider">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {pending && (
                    <tr>
                      <td colSpan={9} className="text-center py-16 text-sm text-slate">
                        <RefreshCw className="w-6 h-6 mx-auto mb-3 text-surface-border animate-spin" aria-hidden="true" />
                        Chargement de votre cave…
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
                                : "Scannez l'étiquette d'une bouteille de vin ou de champagne : elle sera identifiée et valorisée à partir des ventes de marché."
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
                      <tr key={bottle.id} className="hover:bg-surface-bg/50 transition-colors group">
                        <td className="px-4 py-3">
                          <div>
                            <span className="font-medium text-charcoal text-sm">{bottle.nom}</span>
                            <p className="text-xs text-slate mt-0.5">{bottle.appellation}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className="text-[11px] font-medium text-charcoal"
                            style={regionBadgeStyle(bottle.region)}
                          >
                            {regionLabel(bottle.region)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm text-charcoal font-mono">{bottle.millesime}</span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-sm text-charcoal font-medium">{bottle.quantite}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="text-sm font-bold text-charcoal font-mono">
                            {bottle.valeurUnitaire > 0 ? formatEur(bottle.valeurUnitaire) : PLACEHOLDER}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <ScoreBar score={bottle.confiance} label="Confiance" />
                        </td>
                        <td className="px-4 py-3">
                          <ScoreBar score={bottle.liquidite} label="Liquidité" />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <TrendingUp className={cn("w-3.5 h-3.5", trendColor(bottle.tendance12m))} aria-hidden="true" />
                            <span className={cn("text-sm font-semibold font-mono", trendColor(bottle.tendance12m))}>
                              {bottle.tendance12m !== 0 ? formatPct(bottle.tendance12m) : PLACEHOLDER}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              asChild
                              variant="ghost"
                              size="sm"
                              className="text-wine hover:text-wine-hover hover:bg-wine/5 opacity-60 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                            >
                              <Link href={`/dashboard/bottle/${bottle.id}`} aria-label={`Voir la fiche de ${bottle.nom}`}>
                                <Eye className="w-4 h-4" aria-hidden="true" />
                              </Link>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditing(bottle)}
                              aria-label={`Modifier ${bottle.nom}`}
                              className="text-slate hover:text-wine hover:bg-wine/5 opacity-60 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleDelete(bottle)}
                              aria-label={`Supprimer ${bottle.nom} de ma cave`}
                              className="text-slate hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {/* Table footer */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-surface-border bg-surface-bg/40">
              <p className="text-xs text-slate">
                {filteredBottles.length} vin{filteredBottles.length > 1 && "s"} affiché
                {filteredBottles.length > 1 && "s"}
                {filtersActive && " (filtre actif)"}
              </p>
              <p className="text-xs text-slate">
                Valeur déclarée affichée :{" "}
                <span className="font-semibold text-charcoal font-mono">
                  {filteredBottles.length > 0
                    ? formatEur(filteredBottles.reduce((sum, b) => sum + b.valeurUnitaire * b.quantite, 0))
                    : PLACEHOLDER}
                </span>
              </p>
            </div>
          </Card>
        </div>
      </main>

      {scanOpen && <ScanBottleDialog onClose={() => setScanOpen(false)} onBottleAdded={handleBottleAdded} />}
      {editing && <EditBottleDialog bottle={editing} onClose={() => setEditing(null)} onSaved={handleBottleSaved} />}
    </div>
  );
}
