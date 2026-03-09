"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  Search,
  Filter,
  Wine,
  ArrowUpDown,
  Eye,
  Plus,
  Download,
  ChevronDown,
  Shield,
  Droplets,
  TrendingUp,
  MapPin,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { OcrScannerModal } from "@/components/ocr-scanner-modal";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Region = "Bordeaux" | "Bourgogne" | "Champagne" | "Rhone" | "Autre";

type SortField =
  | "nom"
  | "millesime"
  | "valeur"
  | "confiance"
  | "liquidite"
  | "tendance";

type SortDirection = "asc" | "desc";

interface Bottle {
  id: string;
  nom: string;
  appellation: string;
  region: Region;
  millesime: string;
  quantite: number;
  valeurUnitaire: number;
  confiance: number;
  liquidite: number;
  tendance12m: number;
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

// Initial bottles (kept for fallback)
const initialBottles: Bottle[] = [
  {
    id: "chateau-margaux-2015",
    nom: "Chateau Margaux",
    appellation: "Margaux, 1er Grand Cru Classe",
    region: "Bordeaux",
    millesime: "2015",
    quantite: 2,
    valeurUnitaire: 890,
    confiance: 94,
    liquidite: 91,
    tendance12m: 7.2,
  },
  {
    id: "dom-perignon-2012",
    nom: "Dom Perignon",
    appellation: "Champagne Brut",
    region: "Champagne",
    millesime: "2012",
    quantite: 6,
    valeurUnitaire: 220,
    confiance: 91,
    liquidite: 85,
    tendance12m: 3.1,
  },
  {
    id: "petrus-2010",
    nom: "Petrus",
    appellation: "Pomerol",
    region: "Bordeaux",
    millesime: "2010",
    quantite: 1,
    valeurUnitaire: 3450,
    confiance: 96,
    liquidite: 93,
    tendance12m: 12.4,
  },
  {
    id: "romanee-conti-2016",
    nom: "Romanee-Conti",
    appellation: "Vosne-Romanee Grand Cru",
    region: "Bourgogne",
    millesime: "2016",
    quantite: 1,
    valeurUnitaire: 12800,
    confiance: 89,
    liquidite: 72,
    tendance12m: 18.6,
  },
  {
    id: "opus-one-2018",
    nom: "Opus One",
    appellation: "Napa Valley",
    region: "Autre",
    millesime: "2018",
    quantite: 2,
    valeurUnitaire: 420,
    confiance: 92,
    liquidite: 78,
    tendance12m: 5.8,
  },
  {
    id: "sassicaia-2017",
    nom: "Sassicaia",
    appellation: "Bolgheri Sassicaia DOC",
    region: "Autre",
    millesime: "2017",
    quantite: 3,
    valeurUnitaire: 280,
    confiance: 88,
    liquidite: 74,
    tendance12m: 4.2,
  },
  {
    id: "lafite-rothschild-2009",
    nom: "Lafite Rothschild",
    appellation: "Pauillac, 1er Grand Cru Classe",
    region: "Bordeaux",
    millesime: "2009",
    quantite: 3,
    valeurUnitaire: 1250,
    confiance: 93,
    liquidite: 89,
    tendance12m: 9.1,
  },
  {
    id: "krug-grande-cuvee-nv",
    nom: "Krug Grande Cuvee",
    appellation: "Champagne Brut",
    region: "Champagne",
    millesime: "NV",
    quantite: 12,
    valeurUnitaire: 180,
    confiance: 87,
    liquidite: 82,
    tendance12m: 2.8,
  },
  {
    id: "guigal-la-mouline-2015",
    nom: "Guigal La Mouline",
    appellation: "Cote-Rotie",
    region: "Rhone",
    millesime: "2015",
    quantite: 4,
    valeurUnitaire: 320,
    confiance: 85,
    liquidite: 68,
    tendance12m: 6.3,
  },
  {
    id: "clos-de-tart-2014",
    nom: "Clos de Tart",
    appellation: "Clos de Tart Grand Cru",
    region: "Bourgogne",
    millesime: "2014",
    quantite: 2,
    valeurUnitaire: 580,
    confiance: 90,
    liquidite: 76,
    tendance12m: 8.7,
  },
  {
    id: "chateau-dyquem-2009",
    nom: "Chateau d'Yquem",
    appellation: "Sauternes, 1er Cru Superieur",
    region: "Bordeaux",
    millesime: "2009",
    quantite: 6,
    valeurUnitaire: 350,
    confiance: 91,
    liquidite: 80,
    tendance12m: 4.5,
  },
  {
    id: "bollinger-rd-2007",
    nom: "Bollinger RD",
    appellation: "Champagne Extra Brut",
    region: "Champagne",
    millesime: "2007",
    quantite: 3,
    valeurUnitaire: 195,
    confiance: 86,
    liquidite: 79,
    tendance12m: 3.9,
  },
];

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

const regionStyles: Record<Region, string> = {
  Bordeaux: "bg-wine/10 text-wine border-wine/20",
  Bourgogne: "bg-gold/10 text-gold-muted border-gold/20",
  Champagne: "bg-olive/10 text-olive border-olive/20",
  Rhone: "bg-status-sell/10 text-status-sell border-status-sell/20",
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
  const [bottles, setBottles] = useState<Bottle[]>(initialBottles);
  const [search, setSearch] = useState("");
  const [activeRegion, setActiveRegion] = useState<Region | "Tous">("Tous");
  const [sortField, setSortField] = useState<SortField>("valeur");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [sortDropdownOpen, setSortDropdownOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [isLoadingBottles, setIsLoadingBottles] = useState(true);

  // Load bottles from API on component mount
  useEffect(() => {
    const loadBottles = async () => {
      try {
        const response = await fetch("http://localhost:3001/api/bottles");
        if (response.ok) {
          const data = await response.json();
          // If API returns bottles, use them; otherwise use initial bottles
          if (data.length > 0) {
            setBottles(data);
          }
        }
      } catch (err) {
        console.warn("Could not load bottles from API, using initial data", err);
      } finally {
        setIsLoadingBottles(false);
      }
    };

    loadBottles();
  }, []);

  // Handle successful scan
  const handleScanSuccess = (result: any) => {
    // Add new bottle to the list
    const newBottle: Bottle = result.bottle;
    setBottles((prev) => [newBottle, ...prev]);
  };

  // Derived filtered + sorted list
  const filteredBottles = useMemo(() => {
    let result = [...bottles];

    // Search filter
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (b) =>
          b.nom.toLowerCase().includes(q) ||
          b.appellation.toLowerCase().includes(q)
      );
    }

    // Region filter
    if (activeRegion !== "Tous") {
      result = result.filter((b) => b.region === activeRegion);
    }

    // Sort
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
  }, [search, activeRegion, sortField, sortDirection]);

  // Handle column header click for inline sorting
  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
  }

  // Summary stats (static data matching the page subtitle)
  const stats = [
    {
      label: "Total bouteilles",
      value: "326",
      icon: Wine,
      iconColor: "text-wine",
      iconBg: "bg-wine/5",
    },
    {
      label: "References",
      value: "87",
      icon: Filter,
      iconColor: "text-gold",
      iconBg: "bg-gold/5",
    },
    {
      label: "Valeur moyenne",
      value: "150 EUR",
      icon: TrendingUp,
      iconColor: "text-green-600",
      iconBg: "bg-green-50",
    },
    {
      label: "Score confiance moyen",
      value: "87/100",
      icon: Shield,
      iconColor: "text-wine",
      iconBg: "bg-wine/5",
    },
    {
      label: "Score liquidite moyen",
      value: "78/100",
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
            326 bouteilles &mdash; 87 references &mdash; Valeur totale :{" "}
            <span className="font-semibold text-charcoal">48 750 EUR</span>
          </p>
        </div>
      </header>

      {/* ----------------------------------------------------------------- */}
      {/* Main scrollable area                                              */}
      {/* ----------------------------------------------------------------- */}
      <main className="flex-1 overflow-y-auto bg-surface-bg">
        <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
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
                  onClick={() =>
                    setActiveRegion(r as Region | "Tous")
                  }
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
                Trier par : {sortOptions.find((o) => o.value === sortField)?.label}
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
                onClick={() => setScannerOpen(true)}
                size="sm"
                className="bg-wine hover:bg-wine-hover text-white rounded-lg text-xs font-medium px-4 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Ajouter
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
                    {/* Vin */}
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
                    {/* Region */}
                    <th className="text-left px-4 py-3">
                      <span className="flex items-center gap-1 text-xs text-slate font-medium uppercase tracking-wider">
                        <MapPin className="w-3 h-3" />
                        Region
                      </span>
                    </th>
                    {/* Millesime */}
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
                    {/* Quantite */}
                    <th className="text-center px-4 py-3">
                      <span className="text-xs text-slate font-medium uppercase tracking-wider">
                        Qte
                      </span>
                    </th>
                    {/* Valeur unitaire */}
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
                    {/* Confiance */}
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
                    {/* Liquidite */}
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
                    {/* Tendance 12m */}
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
                    {/* Action */}
                    <th className="text-center px-4 py-3">
                      <span className="text-xs text-slate font-medium uppercase tracking-wider">
                        Action
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {filteredBottles.length === 0 && (
                    <tr>
                      <td
                        colSpan={9}
                        className="text-center py-16 text-sm text-slate"
                      >
                        <Wine className="w-8 h-8 mx-auto mb-3 text-surface-border" />
                        Aucun vin ne correspond a votre recherche.
                      </td>
                    </tr>
                  )}
                  {filteredBottles.map((bottle) => (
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
                            regionStyles[bottle.region]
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
                                : "text-amber-500"
                            )}
                          >
                            +{bottle.tendance12m.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      {/* Action */}
                      <td className="px-4 py-3 text-center">
                        <Link href={`/dashboard/bottle/${bottle.id}`}>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-wine hover:text-wine-hover hover:bg-wine/5 opacity-60 group-hover:opacity-100 transition-opacity"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Table footer */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-surface-border bg-surface-bg/40">
              <p className="text-xs text-slate">
                {filteredBottles.length} vin{filteredBottles.length !== 1 && "s"}{" "}
                affiche{filteredBottles.length !== 1 && "s"}
                {(search.trim() || activeRegion !== "Tous") && " (filtre actif)"}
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

      {/* OCR Scanner Modal */}
      <OcrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onSuccess={handleScanSuccess}
      />
    </div>
  );
}
