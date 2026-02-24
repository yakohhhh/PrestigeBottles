"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import {
  Globe,
  TrendingUp,
  TrendingDown,
  BarChart3,
  ArrowRight,
  ExternalLink,
  Calendar,
  Wine,
  Shield,
  Zap,
  Lock,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import Link from "next/link";

const marketIndices = [
  {
    label: "Indice Bordeaux",
    value: "1 247",
    unit: "pts",
    change: "+3.2%",
    trend: "up" as const,
    period: "30 derniers jours",
  },
  {
    label: "Indice Bourgogne",
    value: "2 891",
    unit: "pts",
    change: "+8.7%",
    trend: "up" as const,
    period: "30 derniers jours",
  },
  {
    label: "Indice Champagne",
    value: "456",
    unit: "pts",
    change: "-1.4%",
    trend: "down" as const,
    period: "30 derniers jours",
  },
  {
    label: "Indice Global",
    value: "1 580",
    unit: "pts",
    change: "+4.1%",
    trend: "up" as const,
    period: "30 derniers jours",
  },
];

const recentMovements = [
  {
    title: "Petrus 2005 - Adjuge 4 200 EUR chez Christie's",
    time: "Il y a 2h",
    type: "hausse" as const,
  },
  {
    title: "Romanee-Conti 2010 - Nouveau record a 18 500 EUR",
    time: "Il y a 5h",
    type: "record" as const,
  },
  {
    title: "Dom Perignon 2008 - Lot de 6 vendu 1 890 EUR",
    time: "Il y a 8h",
    type: "vente" as const,
  },
  {
    title: "Indice Bourgogne depasse les 2 900 points",
    time: "Il y a 12h",
    type: "alerte" as const,
  },
  {
    title: "Lafite Rothschild 2009 - Hausse de 9% sur 3 mois",
    time: "Il y a 1j",
    type: "hausse" as const,
  },
  {
    title: "Opus One 2016 - Premiere vente sous les 300 EUR",
    time: "Il y a 2j",
    type: "baisse" as const,
  },
];

const auctionResults = [
  {
    date: "22 Fev 2025",
    maison: "Christie's",
    vin: "Petrus",
    millesime: 2005,
    prix: 4200,
    ecart: "+12%",
    positive: true,
  },
  {
    date: "21 Fev 2025",
    maison: "Sotheby's",
    vin: "Romanee-Conti",
    millesime: 2010,
    prix: 18500,
    ecart: "+24%",
    positive: true,
  },
  {
    date: "20 Fev 2025",
    maison: "iDealwine",
    vin: "Dom Perignon",
    millesime: 2008,
    prix: 315,
    ecart: "-3%",
    positive: false,
  },
  {
    date: "19 Fev 2025",
    maison: "Baghera",
    vin: "Lafite Rothschild",
    millesime: 2009,
    prix: 890,
    ecart: "+9%",
    positive: true,
  },
  {
    date: "18 Fev 2025",
    maison: "Acker Merrall",
    vin: "Mouton Rothschild",
    millesime: 2000,
    prix: 1150,
    ecart: "+6%",
    positive: true,
  },
  {
    date: "17 Fev 2025",
    maison: "Christie's",
    vin: "Opus One",
    millesime: 2016,
    prix: 295,
    ecart: "-8%",
    positive: false,
  },
  {
    date: "16 Fev 2025",
    maison: "Sotheby's",
    vin: "Sassicaia",
    millesime: 2017,
    prix: 310,
    ecart: "+2%",
    positive: true,
  },
  {
    date: "15 Fev 2025",
    maison: "iDealwine",
    vin: "Chateau Margaux",
    millesime: 2015,
    prix: 720,
    ecart: "-1%",
    positive: false,
  },
];

const dataSources = [
  {
    name: "Christie's",
    type: "Encheres",
    volume: "12 400 transactions/an",
    icon: Globe,
  },
  {
    name: "Sotheby's",
    type: "Encheres",
    volume: "9 800 transactions/an",
    icon: Globe,
  },
  {
    name: "iDealwine",
    type: "Plateforme",
    volume: "45 000 transactions/an",
    icon: BarChart3,
  },
  {
    name: "Liv-ex",
    type: "Index",
    volume: "8 200 transactions/an",
    icon: TrendingUp,
  },
  {
    name: "Wine-Searcher",
    type: "Plateforme",
    volume: "120 000 references",
    icon: Search,
  },
  {
    name: "Baghera Wines",
    type: "Encheres",
    volume: "3 400 transactions/an",
    icon: Globe,
  },
];

const premiumFeatures = [
  { label: "Historique complet", icon: Calendar },
  { label: "Alertes de prix", icon: Zap },
  { label: "Export donnees", icon: ArrowRight },
  { label: "API", icon: ExternalLink },
];

function MovementIcon({ type }: { type: string }) {
  switch (type) {
    case "hausse":
      return (
        <div className="w-8 h-8 rounded-full bg-green-50 flex items-center justify-center shrink-0">
          <TrendingUp className="w-4 h-4 text-green-600" />
        </div>
      );
    case "record":
      return (
        <div className="w-8 h-8 rounded-full bg-gold/10 flex items-center justify-center shrink-0">
          <Zap className="w-4 h-4 text-gold" />
        </div>
      );
    case "vente":
      return (
        <div className="w-8 h-8 rounded-full bg-wine/5 flex items-center justify-center shrink-0">
          <Wine className="w-4 h-4 text-wine" />
        </div>
      );
    case "alerte":
      return (
        <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
          <BarChart3 className="w-4 h-4 text-blue-600" />
        </div>
      );
    case "baisse":
      return (
        <div className="w-8 h-8 rounded-full bg-red-50 flex items-center justify-center shrink-0">
          <TrendingDown className="w-4 h-4 text-red-500" />
        </div>
      );
    default:
      return (
        <div className="w-8 h-8 rounded-full bg-surface-bg flex items-center justify-center shrink-0">
          <Globe className="w-4 h-4 text-slate" />
        </div>
      );
  }
}

function MovementBadge({ type }: { type: string }) {
  const config: Record<string, { label: string; className: string }> = {
    hausse: {
      label: "Hausse",
      className: "bg-green-50 text-green-700 border-green-200",
    },
    record: {
      label: "Record",
      className: "bg-gold/10 text-gold border-gold/20",
    },
    vente: {
      label: "Vente",
      className: "bg-wine/5 text-wine border-wine/15",
    },
    alerte: {
      label: "Alerte",
      className: "bg-blue-50 text-blue-700 border-blue-200",
    },
    baisse: {
      label: "Baisse",
      className: "bg-red-50 text-red-600 border-red-200",
    },
  };

  const c = config[type] || {
    label: type,
    className: "bg-surface-bg text-slate border-surface-border",
  };

  return <Badge className={cn("text-xs", c.className)}>{c.label}</Badge>;
}

export default function MarchePage() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeRegion, setActiveRegion] = useState("all");

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h2 className="text-2xl font-bold text-charcoal">
                  Donnees marche
                </h2>
                <Badge className="bg-gold/10 text-gold border-gold/20 text-xs">
                  <Calendar className="w-3 h-3 mr-1" />
                  Donnees mises a jour quotidiennement
                </Badge>
              </div>
              <p className="text-slate text-sm mt-1">
                Tendances et intelligence du marche secondaire viticole
              </p>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
              <Input
                placeholder="Rechercher un vin, un indice..."
                className="pl-10 w-72 border-surface-border"
              />
            </div>
          </div>

          {/* Market Indices */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {marketIndices.map((index, i) => (
              <Card
                key={i}
                className={cn(
                  "p-5 border-surface-border bg-white cursor-pointer transition-all hover:shadow-md",
                  activeIndex === i && "ring-2 ring-wine/20 border-wine/30"
                )}
                onClick={() => setActiveIndex(i)}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs text-slate font-medium uppercase tracking-wider">
                    {index.label}
                  </span>
                  <BarChart3 className="w-4 h-4 text-slate/50" />
                </div>
                <div className="flex items-end justify-between">
                  <div>
                    <span className="text-2xl font-bold text-charcoal font-mono">
                      {index.value}
                    </span>
                    <span className="text-sm text-slate ml-1">
                      {index.unit}
                    </span>
                  </div>
                  <div className="text-right">
                    <div
                      className={cn(
                        "flex items-center gap-1",
                        index.trend === "up"
                          ? "text-green-600"
                          : "text-red-500"
                      )}
                    >
                      {index.trend === "up" ? (
                        <TrendingUp className="w-4 h-4" />
                      ) : (
                        <TrendingDown className="w-4 h-4" />
                      )}
                      <span className="text-sm font-semibold">
                        {index.change}
                      </span>
                    </div>
                    <span className="text-xs text-slate">{index.period}</span>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Mouvements recents du marche */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">
                  Mouvements recents du marche
                </h3>
                <p className="text-xs text-slate mt-1">
                  Dernieres transactions et evenements significatifs
                </p>
              </div>
              <Badge className="bg-wine/5 text-wine border-wine/15 text-xs">
                Temps reel
              </Badge>
            </div>
            <div className="space-y-2">
              {recentMovements.map((movement, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 p-3 rounded-xl hover:bg-surface-bg transition-colors"
                >
                  <MovementIcon type={movement.type} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-charcoal truncate">
                      {movement.title}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <MovementBadge type={movement.type} />
                    <span className="text-xs text-slate whitespace-nowrap">
                      {movement.time}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Ventes aux encheres recentes */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">
                  Ventes aux encheres recentes
                </h3>
                <p className="text-xs text-slate mt-1">
                  Resultats des dernieres adjudications sur le marche secondaire
                </p>
              </div>
              <div className="flex gap-1 bg-surface-bg rounded-lg p-0.5 border border-surface-border">
                {[
                  { key: "all", label: "Toutes" },
                  { key: "bordeaux", label: "Bordeaux" },
                  { key: "bourgogne", label: "Bourgogne" },
                  { key: "champagne", label: "Champagne" },
                ].map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => setActiveRegion(key)}
                    className={cn(
                      "px-3 py-1 text-xs font-medium rounded-md transition-all",
                      activeRegion === key
                        ? "bg-wine text-white shadow-sm"
                        : "text-slate hover:text-charcoal"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-border">
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Date
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Maison
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Vin
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Millesime
                    </th>
                    <th className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Prix realise (EUR)
                    </th>
                    <th className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Ecart vs estimation
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {auctionResults.map((result, i) => (
                    <tr
                      key={i}
                      className="hover:bg-surface-bg/50 transition-colors"
                    >
                      <td className="p-3 text-sm text-slate">
                        {result.date}
                      </td>
                      <td className="p-3">
                        <span className="text-sm font-medium text-charcoal">
                          {result.maison}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className="text-sm font-medium text-charcoal">
                          {result.vin}
                        </span>
                      </td>
                      <td className="p-3 text-sm text-charcoal font-mono">
                        {result.millesime}
                      </td>
                      <td className="p-3 text-right">
                        <span className="text-sm font-bold text-charcoal font-mono">
                          {result.prix.toLocaleString("fr-FR")} &euro;
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <span
                          className={cn(
                            "text-sm font-semibold font-mono",
                            result.positive
                              ? "text-green-600"
                              : "text-red-500"
                          )}
                        >
                          {result.ecart}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Sources de donnees */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">
                  Sources de donnees
                </h3>
                <p className="text-xs text-slate mt-1">
                  Flux de donnees integres pour la valorisation en temps reel
                </p>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 border border-green-200 rounded-full">
                <Shield className="w-3.5 h-3.5 text-green-600" />
                <span className="text-xs font-medium text-green-700">
                  6 sources actives
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {dataSources.map((source, i) => {
                const IconComp = source.icon;
                return (
                  <div
                    key={i}
                    className="p-4 rounded-xl border border-surface-border hover:border-wine/20 transition-all hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-surface-bg border border-surface-border flex items-center justify-center">
                          <IconComp className="w-5 h-5 text-wine" />
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-charcoal">
                            {source.name}
                          </h4>
                          <span className="text-xs text-slate">
                            {source.type}
                          </span>
                        </div>
                      </div>
                      <Badge className="bg-green-50 text-green-700 border-green-200 text-xs">
                        Connecte
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate">
                      <BarChart3 className="w-3.5 h-3.5" />
                      <span>{source.volume}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Premium Gate */}
          <Card className="p-0 border-surface-border bg-white overflow-hidden">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-r from-wine/5 via-gold/5 to-wine/5" />
              <div className="relative p-8 md:p-10">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
                  <div className="lg:max-w-xl">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-12 h-12 rounded-xl bg-wine flex items-center justify-center">
                        <Lock className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-charcoal">
                          Acces Premium
                        </h3>
                        <p className="text-sm text-slate">
                          Debloquez l&apos;acces complet aux donnees de marche
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 mt-6">
                      {premiumFeatures.map((feature, i) => {
                        const FeatureIcon = feature.icon;
                        return (
                          <div
                            key={i}
                            className="flex items-center gap-2.5 p-3 rounded-lg bg-white border border-surface-border"
                          >
                            <FeatureIcon className="w-4 h-4 text-gold shrink-0" />
                            <span className="text-sm font-medium text-charcoal">
                              {feature.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex flex-col items-center lg:items-end gap-4">
                    <div className="text-center lg:text-right">
                      <p className="text-xs text-slate uppercase tracking-wider font-medium mb-1">
                        A partir de
                      </p>
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-bold text-charcoal font-mono">
                          29
                        </span>
                        <span className="text-lg text-slate">&euro;/mois</span>
                      </div>
                    </div>
                    <Link href="/dashboard/settings">
                      <Button className="bg-wine hover:bg-wine-hover text-white font-bold px-8 py-3 h-auto shadow-lg shadow-wine/20 rounded-xl text-sm">
                        Passer au plan Premium
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
