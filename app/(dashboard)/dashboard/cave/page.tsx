"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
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
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  fetchBottles,
  deleteBottle as apiDeleteBottle,
  Bottle,
  Region,
} from "@/lib/api";
import { ScanBottleDialog } from "@/components/dashboard/ScanBottleDialog";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type SortField =
  | "nom"
  | "millesime"
  | "valeur"
  | "confiance"
  | "liquidite"
  | "tendance";

type SortDirection = "asc" | "desc";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const regions: Region[] = [
  "Bordeaux",
  "Bourgogne",
  "Champagne",
  "Rhone",
  "Autre",
];

const sortOptions: { value: SortField; label: string }[] = [
  { value: "nom", label: "Nom" },
  { value: "millesime", label: "Millesime" },
  { value: "valeur", label: "Valeur unitaire" },
  { value: "confiance", label: "Score confiance" },
  { value: "liquidite", label: "Score liquidite" },
  { value: "tendance", label: "Tendance 12m" },
];

// ---------------------------------------------------------------------------
// Region badge color map
// ---------------------------------------------------------------------------

const regionStyles: Record<string, string> = {
  Bordeaux: "bg-wine/10 text-wine border-wine/20",
  Bourgogne: "bg-gold/10 text-gold-muted border-gold/20",
  Champagne: "bg-olive/10 text-olive border-olive/20",
  Rhone: "bg-status-sell/10 text-status-sell border-status-sell/20",
  Loire: "bg-blue-50 text-blue-600 border-blue-200",
  Alsace: "bg-purple-50 text-purple-600 border-purple-200",
  Languedoc: "bg-orange-50 text-orange-600 border-orange-200",
  Provence: "bg-pink-50 text-pink-600 border-pink-200",
  Autre: "bg-slate/10 text-slate border-slate/20",
};

// ---------------------------------------------------------------------------
// Score bar component
// ---------------------------------------------------------------------------

function ScoreBar({ score }: { score: number }) {
  const color =
    score >= 90
      ? "bg-green-500"
      : score >= 80
      ? "bg-gold"
      : score >= 70
      ? "bg-amber-500"
      : "bg-red-500";

  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 bg-surface-bg rounded-full overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all", color)}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className="text-xs font-mono font-medium text-charcoal">
        {score}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------

export default function CavePage() {
  const [bottles, setBottles] = useState<Bottle[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeRegion, setActiveRegion] = useState<Region | "Tous">("Tous");
  const [sortField, setSortField] = useState<SortField>("valeur");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [sortDropdownOpen, setSortDropdownOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  // Load bottles from backend
  // L'état n'est mis à jour qu'à l'arrivée de la réponse : appelée depuis un
  // effet, la fonction ne déclenche pas de rendu en cascade.
  const fetchIntoState = useCallback(
    () =>
      fetchBottles()
        .then(
          (data) => setBottles(data),
          () =>
            setApiError(
              "Impossible de charger les bouteilles. Reconnectez-vous, puis réessayez ; en développement local, vérifiez que le backend est démarré (npm run dev)."
            )
        )
        .finally(() => setLoading(false)),
    []
  );

  // Bouton « Réessayer » : retour à l'état de chargement avant la requête.
  const loadBottles = useCallback(() => {
    setLoading(true);
    setApiError(null);
    return fetchIntoState();
  }, [fetchIntoState]);

  // Premier chargement : `loading` vaut déjà true.
  useEffect(() => {
    void fetchIntoState();
  }, [fetchIntoState]);

  const handleBottleAdded = useCallback((bottle: Bottle) => {
    setBottles((prev) => [bottle, ...prev]);
  }, []);

  const handleDelete = useCallback(async (id: string) => {
    if (!confirm("Supprimer cette bouteille de votre cave ?")) return;
    try {
      await apiDeleteBottle(id);
      setBottles((prev) => prev.filter((b) => b.id !== id));
    } catch {
      alert("Erreur lors de la suppression.");
    }
  }, []);

  // Derived filtered + sorted list
  const filteredBottles = useMemo(() => {
    let result = [...bottles];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (b) =>
          b.nom.toLowerCase().includes(q) ||
          b.appellation.toLowerCase().includes(q)
      );
    }

    if (activeRegion !== "Tous") {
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
  }, [bottles, search, activeRegion, sortField, sortDirection]);

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
  }

  // Dynamic stats
  const totalQty = bottles.reduce((s, b) => s + b.quantite, 0);
  const totalRefs = bottles.length;
  const totalValue = bottles.reduce(
    (s, b) => s + b.valeurUnitaire * b.quantite,
    0
  );
  const avgConfiance =
    bottles.length > 0
      ? Math.round(bottles.reduce((s, b) => s + b.confiance, 0) / bottles.length)
      : 0;
  const avgLiquidite =
    bottles.length > 0
      ? Math.round(bottles.reduce((s, b) => s + b.liquidite, 0) / bottles.length)
      : 0;

  const stats = [
    {
      label: "Total bouteilles",
      value: loading ? "..." : String(totalQty),
      icon: Wine,
      iconColor: "text-wine",
      iconBg: "bg-wine/5",
    },
    {
      label: "References",
      value: loading ? "..." : String(totalRefs),
      icon: Filter,
      iconColor: "text-gold",
      iconBg: "bg-gold/5",
    },
    {
      label: "Valeur totale",
      value: loading ? "..." : `${totalValue.toLocaleString("fr-FR")} EUR`,
      icon: TrendingUp,
      iconColor: "text-green-600",
      iconBg: "bg-green-50",
    },
    {
      label: "Score confiance moyen",
      value: loading ? "..." : `${avgConfiance}/100`,
      icon: Shield,
      iconColor: "text-wine",
      iconBg: "bg-wine/5",
    },
    {
      label: "Score liquidite moyen",
      value: loading ? "..." : `${avgLiquidite}/100`,
      icon: Droplets,
      iconColor: "text-blue-600",
      iconBg: "bg-blue-50",
    },
  ];

  return (
    <div className="flex flex-col overflow-hidden h-full">
      {/* ----------------------------------------------------------------- */}
      {/* Page header                                                       */}
      {/* ----------------------------------------------------------------- */}
      <header className="bg-white border-b border-surface-border px-6 py-5">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-2xl font-bold text-charcoal">Ma cave</h1>
          <p className="text-sm text-slate mt-1">
            {loading ? (
              "Chargement..."
            ) : (
              <>
                {totalQty} bouteilles &mdash; {totalRefs} references &mdash;
                Valeur totale :{" "}
                <span className="font-semibold text-charcoal">
                  {totalValue.toLocaleString("fr-FR")} EUR
                </span>
              </>
            )}
          </p>
        </div>
      </header>

      {/* ----------------------------------------------------------------- */}
      {/* Main scrollable area                                              */}
      {/* ----------------------------------------------------------------- */}
      <main className="flex-1 overflow-y-auto bg-surface-bg">
        <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">

          {/* API error banner */}
          {apiError && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-red-700 font-medium">{apiError}</p>
                <p className="text-[11px] text-red-500 mt-0.5">
                  Demarrez le backend :{" "}
                  <code className="font-mono bg-red-100 px-1 rounded">
                    cd backend && npm run start:dev
                  </code>
                </p>
              </div>
              <button
                onClick={loadBottles}
                className="shrink-0 p-1 rounded-lg hover:bg-red-100 text-red-500 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* Action bar                                                      */}
          {/* --------------------------------------------------------------- */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-4">
            {/* Search */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
              <Input
                placeholder="Rechercher un vin..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 border-surface-border bg-white"
              />
            </div>

            {/* Region filter buttons */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-slate font-medium mr-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                Region :
              </span>
              {(["Tous", ...regions] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setActiveRegion(r as Region | "Tous")}
                  className={cn(
                    "px-3 py-1 text-xs font-medium rounded-full border transition-all",
                    activeRegion === r
                      ? "bg-wine text-white border-wine shadow-sm"
                      : "bg-white text-slate border-surface-border hover:border-wine/30 hover:text-charcoal"
                  )}
                >
                  {r}
                </button>
              ))}
            </div>

            {/* Sort dropdown */}
            <div className="relative">
              <button
                onClick={() => setSortDropdownOpen((o) => !o)}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate bg-white border border-surface-border rounded-lg hover:border-wine/30 transition-colors"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                Trier par :{" "}
                {sortOptions.find((o) => o.value === sortField)?.label}
                <ChevronDown
                  className={cn(
                    "w-3.5 h-3.5 transition-transform",
                    sortDropdownOpen && "rotate-180"
                  )}
                />
              </button>
              {sortDropdownOpen && (
                <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-surface-border rounded-lg shadow-lg z-20 py-1">
                  {sortOptions.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => {
                        handleSort(opt.value);
                        setSortDropdownOpen(false);
                      }}
                      className={cn(
                        "w-full text-left px-4 py-2 text-xs transition-colors",
                        sortField === opt.value
                          ? "bg-wine/5 text-wine font-semibold"
                          : "text-charcoal hover:bg-surface-bg"
                      )}
                    >
                      {opt.label}
                      {sortField === opt.value && (
                        <span className="ml-1 text-[10px]">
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
                size="sm"
                onClick={() => setScanOpen(true)}
                className="bg-wine hover:bg-wine-hover text-white rounded-lg text-xs font-medium px-4 shadow-sm"
              >
                <ScanLine className="w-3.5 h-3.5 mr-1.5" />
                Scanner etiquette
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={loadBottles}
                className="border-surface-border text-charcoal rounded-lg text-xs font-medium px-3"
                title="Rafraichir"
              >
                <RefreshCw
                  className={cn(
                    "w-3.5 h-3.5",
                    loading && "animate-spin"
                  )}
                />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="border-surface-border text-charcoal rounded-lg text-xs font-medium px-4"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Exporter CSV
              </Button>
            </div>
          </div>

          {/* --------------------------------------------------------------- */}
          {/* Summary stats row                                               */}
          {/* --------------------------------------------------------------- */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {stats.map((s) => (
              <Card
                key={s.label}
                className="p-4 border-surface-border bg-white flex flex-row items-center gap-3"
              >
                <div
                  className={cn(
                    "w-9 h-9 rounded-lg flex items-center justify-center shrink-0",
                    s.iconBg
                  )}
                >
                  <s.icon className={cn("w-4 h-4", s.iconColor)} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate leading-tight truncate">
                    {s.label}
                  </p>
                  <p className="text-lg font-bold text-charcoal font-mono leading-tight mt-0.5">
                    {s.value}
                  </p>
                </div>
              </Card>
            ))}
          </div>

          {/* --------------------------------------------------------------- */}
          {/* Data table                                                       */}
          {/* --------------------------------------------------------------- */}
          <Card className="border-surface-border bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-bg/60">
                    <th className="text-left px-4 py-3">
                      <button
                        onClick={() => handleSort("nom")}
                        className="flex items-center gap-1 text-xs text-slate font-medium uppercase tracking-wider hover:text-charcoal transition-colors"
                      >
                        <Wine className="w-3 h-3" />
                        Vin
                        {sortField === "nom" && (
                          <span className="text-wine text-[10px]">
                            {sortDirection === "asc" ? "↑" : "↓"}
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="text-left px-4 py-3">
                      <span className="flex items-center gap-1 text-xs text-slate font-medium uppercase tracking-wider">
                        <MapPin className="w-3 h-3" />
                        Region
                      </span>
                    </th>
                    <th className="text-left px-4 py-3">
                      <button
                        onClick={() => handleSort("millesime")}
                        className="flex items-center gap-1 text-xs text-slate font-medium uppercase tracking-wider hover:text-charcoal transition-colors"
                      >
                        <Calendar className="w-3 h-3" />
                        Millesime
                        {sortField === "millesime" && (
                          <span className="text-wine text-[10px]">
                            {sortDirection === "asc" ? "↑" : "↓"}
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="text-center px-4 py-3">
                      <span className="text-xs text-slate font-medium uppercase tracking-wider">
                        Qte
                      </span>
                    </th>
                    <th className="text-right px-4 py-3">
                      <button
                        onClick={() => handleSort("valeur")}
                        className="flex items-center gap-1 text-xs text-slate font-medium uppercase tracking-wider hover:text-charcoal transition-colors ml-auto"
                      >
                        Valeur unitaire
                        {sortField === "valeur" && (
                          <span className="text-wine text-[10px]">
                            {sortDirection === "asc" ? "↑" : "↓"}
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="text-left px-4 py-3">
                      <button
                        onClick={() => handleSort("confiance")}
                        className="flex items-center gap-1 text-xs text-slate font-medium uppercase tracking-wider hover:text-charcoal transition-colors"
                      >
                        <Shield className="w-3 h-3" />
                        Confiance
                        {sortField === "confiance" && (
                          <span className="text-wine text-[10px]">
                            {sortDirection === "asc" ? "↑" : "↓"}
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="text-left px-4 py-3">
                      <button
                        onClick={() => handleSort("liquidite")}
                        className="flex items-center gap-1 text-xs text-slate font-medium uppercase tracking-wider hover:text-charcoal transition-colors"
                      >
                        <Droplets className="w-3 h-3" />
                        Liquidite
                        {sortField === "liquidite" && (
                          <span className="text-wine text-[10px]">
                            {sortDirection === "asc" ? "↑" : "↓"}
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="text-right px-4 py-3">
                      <button
                        onClick={() => handleSort("tendance")}
                        className="flex items-center gap-1 text-xs text-slate font-medium uppercase tracking-wider hover:text-charcoal transition-colors ml-auto"
                      >
                        Tendance 12m
                        {sortField === "tendance" && (
                          <span className="text-wine text-[10px]">
                            {sortDirection === "asc" ? "↑" : "↓"}
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="text-center px-4 py-3">
                      <span className="text-xs text-slate font-medium uppercase tracking-wider">
                        Actions
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {loading && (
                    <tr>
                      <td
                        colSpan={9}
                        className="text-center py-16 text-sm text-slate"
                      >
                        <RefreshCw className="w-6 h-6 mx-auto mb-3 text-surface-border animate-spin" />
                        Chargement de votre cave...
                      </td>
                    </tr>
                  )}
                  {!loading && filteredBottles.length === 0 && (
                    <tr>
                      <td
                        colSpan={9}
                        className="text-center py-16 text-sm text-slate"
                      >
                        <Wine className="w-8 h-8 mx-auto mb-3 text-surface-border" />
                        {bottles.length === 0
                          ? "Votre cave est vide. Scannez une etiquette pour commencer !"
                          : "Aucun vin ne correspond a votre recherche."}
                      </td>
                    </tr>
                  )}
                  {!loading &&
                    filteredBottles.map((bottle) => (
                      <tr
                        key={bottle.id}
                        className="hover:bg-surface-bg/50 transition-colors group"
                      >
                        {/* Vin */}
                        <td className="px-4 py-3">
                          <div>
                            <span className="font-medium text-charcoal text-sm">
                              {bottle.nom}
                            </span>
                            <p className="text-xs text-slate mt-0.5">
                              {bottle.appellation}
                            </p>
                          </div>
                        </td>
                        {/* Region */}
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[11px] font-medium",
                              regionStyles[bottle.region] ??
                                "bg-slate/10 text-slate border-slate/20"
                            )}
                          >
                            {bottle.region}
                          </Badge>
                        </td>
                        {/* Millesime */}
                        <td className="px-4 py-3">
                          <span className="text-sm text-charcoal font-mono">
                            {bottle.millesime}
                          </span>
                        </td>
                        {/* Quantite */}
                        <td className="px-4 py-3 text-center">
                          <span className="text-sm text-charcoal font-medium">
                            {bottle.quantite}
                          </span>
                        </td>
                        {/* Valeur unitaire */}
                        <td className="px-4 py-3 text-right">
                          <span className="text-sm font-bold text-charcoal font-mono">
                            {bottle.valeurUnitaire.toLocaleString("fr-FR")} EUR
                          </span>
                        </td>
                        {/* Confiance */}
                        <td className="px-4 py-3">
                          <ScoreBar score={bottle.confiance} />
                        </td>
                        {/* Liquidite */}
                        <td className="px-4 py-3">
                          <ScoreBar score={bottle.liquidite} />
                        </td>
                        {/* Tendance 12m */}
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <TrendingUp
                              className={cn(
                                "w-3.5 h-3.5",
                                bottle.tendance12m >= 10
                                  ? "text-green-600"
                                  : bottle.tendance12m >= 5
                                  ? "text-green-500"
                                  : bottle.tendance12m < 0
                                  ? "text-red-500"
                                  : "text-amber-500"
                              )}
                            />
                            <span
                              className={cn(
                                "text-sm font-semibold font-mono",
                                bottle.tendance12m >= 10
                                  ? "text-green-600"
                                  : bottle.tendance12m >= 5
                                  ? "text-green-500"
                                  : bottle.tendance12m < 0
                                  ? "text-red-500"
                                  : "text-amber-500"
                              )}
                            >
                              {bottle.tendance12m >= 0 ? "+" : ""}
                              {bottle.tendance12m.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        {/* Actions */}
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <Link href={`/dashboard/bottle/${bottle.id}`}>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-wine hover:text-wine-hover hover:bg-wine/5 opacity-60 group-hover:opacity-100 transition-opacity"
                              >
                                <Eye className="w-4 h-4" />
                              </Button>
                            </Link>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(bottle.id)}
                              className="text-slate hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
                {filteredBottles.length} vin
                {filteredBottles.length !== 1 && "s"} affiche
                {filteredBottles.length !== 1 && "s"}
                {(search.trim() || activeRegion !== "Tous") &&
                  " (filtre actif)"}
              </p>
              <p className="text-xs text-slate">
                Valeur affichee :{" "}
                <span className="font-semibold text-charcoal font-mono">
                  {filteredBottles
                    .reduce(
                      (sum, b) => sum + b.valeurUnitaire * b.quantite,
                      0
                    )
                    .toLocaleString("fr-FR")}{" "}
                  EUR
                </span>
              </p>
            </div>
          </Card>
        </div>
      </main>

      {/* Scan Dialog */}
      {scanOpen && (
        <ScanBottleDialog
          onClose={() => setScanOpen(false)}
          onBottleAdded={handleBottleAdded}
        />
      )}
    </div>
  );
}
