"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import {
  Shield,
  Database,
  BarChart3,
  TrendingUp,
  ArrowLeft,
  Calendar,
  FileText,
  Check,
  Target,
  Search,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from "recharts";

/* ─── Valuation chart data by time range ─── */

const valuationData6m = [
  { month: "Sep", value: 44200 },
  { month: "Oct", value: 44800 },
  { month: "Nov", value: 45100 },
  { month: "D\u00e9c", value: 45900 },
  { month: "Jan", value: 47200 },
  { month: "F\u00e9v", value: 48750 },
];

const valuationData12m = [
  { month: "Mar", value: 42100 },
  { month: "Avr", value: 42500 },
  { month: "Mai", value: 42800 },
  { month: "Jun", value: 43200 },
  { month: "Jul", value: 43600 },
  { month: "Ao\u00fb", value: 43900 },
  { month: "Sep", value: 44200 },
  { month: "Oct", value: 44800 },
  { month: "Nov", value: 45100 },
  { month: "D\u00e9c", value: 45900 },
  { month: "Jan", value: 47200 },
  { month: "F\u00e9v", value: 48750 },
];

const valuationData24m = [
  { month: "Mar 23", value: 38200 },
  { month: "Mai 23", value: 38800 },
  { month: "Jul 23", value: 39200 },
  { month: "Sep 23", value: 39900 },
  { month: "Nov 23", value: 40400 },
  { month: "Jan 24", value: 41000 },
  { month: "Mar 24", value: 41500 },
  { month: "Mai 24", value: 42100 },
  { month: "Jul 24", value: 42800 },
  { month: "Sep 24", value: 44200 },
  { month: "Nov 24", value: 45100 },
  { month: "Jan 25", value: 47200 },
  { month: "F\u00e9v 25", value: 48750 },
];

const valuationData5y = [
  { month: "2021", value: 32000 },
  { month: "2022", value: 35500 },
  { month: "2023", value: 39200 },
  { month: "2024", value: 43800 },
  { month: "2025", value: 48750 },
];

/* ─── Regional breakdown data ─── */

const regionData = [
  {
    region: "Bordeaux",
    valeur: 21900,
    pourcentage: 45,
    bouteilles: 142,
    color: "#722F37",
  },
  {
    region: "Bourgogne",
    valeur: 12190,
    pourcentage: 25,
    bouteilles: 48,
    color: "#B8963E",
  },
  {
    region: "Champagne",
    valeur: 7310,
    pourcentage: 15,
    bouteilles: 89,
    color: "#6F7D4E",
  },
  {
    region: "Vall\u00e9e du Rh\u00f4ne",
    valeur: 4870,
    pourcentage: 10,
    bouteilles: 32,
    color: "#B23A48",
  },
  {
    region: "Autres",
    valeur: 2480,
    pourcentage: 5,
    bouteilles: 15,
    color: "#9CA3AF",
  },
];

/* ─── Methodology steps ─── */

const methodologySteps = [
  {
    step: 1,
    title: "Collecte des donn\u00e9es",
    description:
      "Agr\u00e9gation continue des prix issus des maisons d\u2019ench\u00e8res, n\u00e9gociants professionnels et plateformes sp\u00e9cialis\u00e9es.",
    icon: Database,
  },
  {
    step: 2,
    title: "Identification",
    description:
      "Matching pr\u00e9cis de chaque bouteille par appellation, domaine, mill\u00e9sime et format pour garantir la pertinence des comparables.",
    icon: Search,
  },
  {
    step: 3,
    title: "Calcul",
    description:
      "M\u00e9diane pond\u00e9r\u00e9e des transactions r\u00e9elles sur les 12 derniers mois, ajust\u00e9e par la fra\u00eecheur des donn\u00e9es.",
    icon: BarChart3,
  },
  {
    step: 4,
    title: "Scoring",
    description:
      "Attribution d\u2019un Score de Confiance (fiabilit\u00e9 de l\u2019estimation) et d\u2019un Score de Liquidit\u00e9 (facilit\u00e9 de revente).",
    icon: Target,
  },
  {
    step: 5,
    title: "Certification",
    description:
      "G\u00e9n\u00e9ration d\u2019un rapport PDF horodat\u00e9, sign\u00e9 num\u00e9riquement, utilisable dans un contexte juridique ou assurantiel.",
    icon: FileText,
  },
];

/* ─── Data sources ─── */

const dataSources = [
  {
    name: "Christie\u2019s",
    type: "Ench\u00e8res",
    transactions: "12 400+",
    initial: "CH",
  },
  {
    name: "Sotheby\u2019s",
    type: "Ench\u00e8res",
    transactions: "9 800+",
    initial: "SO",
  },
  {
    name: "iDealwine",
    type: "Plateforme",
    transactions: "24 600+",
    initial: "iD",
  },
  {
    name: "Liv-ex",
    type: "Index",
    transactions: "18 200+",
    initial: "LX",
  },
  {
    name: "Wine-Searcher",
    type: "Plateforme",
    transactions: "15 700+",
    initial: "WS",
  },
  {
    name: "Baghera Wines",
    type: "Ench\u00e8res",
    transactions: "6 300+",
    initial: "BW",
  },
];

/* ─── Custom tooltip ─── */

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
}) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white border border-surface-border rounded-lg p-3 shadow-lg">
        <p className="text-xs text-slate mb-1">{label}</p>
        <p className="text-sm font-bold text-charcoal">
          {payload[0].value.toLocaleString("fr-FR")} &euro;
        </p>
      </div>
    );
  }
  return null;
}

/* ─── Custom bar chart tooltip ─── */

function BarTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: (typeof regionData)[number] }>;
}) {
  if (active && payload && payload.length) {
    const d = payload[0].payload;
    return (
      <div className="bg-white border border-surface-border rounded-lg p-3 shadow-lg">
        <p className="text-xs font-semibold text-charcoal mb-1">{d.region}</p>
        <p className="text-sm font-bold text-charcoal">
          {d.valeur.toLocaleString("fr-FR")} &euro;
        </p>
        <p className="text-xs text-slate">
          {d.pourcentage} % &middot; {d.bouteilles} btl
        </p>
      </div>
    );
  }
  return null;
}

/* ─── Main page component ─── */

export default function ValorisationPage() {
  const [timeRange, setTimeRange] = useState<"6m" | "1a" | "2a" | "5a">("1a");

  const chartData =
    timeRange === "6m"
      ? valuationData6m
      : timeRange === "1a"
      ? valuationData12m
      : timeRange === "2a"
      ? valuationData24m
      : valuationData5y;

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-7xl mx-auto space-y-8">
          {/* ── Back link ── */}
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-slate hover:text-wine transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour au tableau de bord
          </Link>

          {/* ── Page header ── */}
          <div>
            <h2 className="text-2xl font-bold text-charcoal">Valorisation</h2>
            <p className="text-slate text-sm mt-1">
              M&eacute;thodologie et performance de votre cave
            </p>
          </div>

          {/* ═══════════════════════════════════════════
              Section 1 — Valuation Summary
          ═══════════════════════════════════════════ */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-col lg:flex-row lg:items-center gap-6">
              {/* Left — main valuation */}
              <div className="lg:flex-1 space-y-2">
                <p className="text-xs text-slate uppercase tracking-wider font-medium">
                  Valeur estim&eacute;e totale
                </p>
                <span className="text-4xl font-bold text-charcoal font-mono">
                  48 750 &euro;
                </span>
                <div className="flex items-center gap-1.5 mt-2">
                  <TrendingUp className="w-4 h-4 text-green-600" />
                  <span className="text-sm font-medium text-green-600">
                    +6,4 %
                  </span>
                  <span className="text-xs text-slate">sur 12 mois</span>
                </div>
                <p className="text-xs text-slate mt-3 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Derni&egrave;re mise &agrave; jour : 15 f&eacute;v. 2025
                </p>
              </div>

              {/* Right — mini KPIs */}
              <div className="grid grid-cols-3 gap-4">
                <div className="p-4 bg-surface-bg rounded-xl border border-surface-border text-center">
                  <p className="text-xs text-slate mb-1">Fourchette basse</p>
                  <span className="text-lg font-bold text-charcoal font-mono">
                    42 800 &euro;
                  </span>
                </div>
                <div className="p-4 bg-wine/5 rounded-xl border border-wine/15 text-center">
                  <p className="text-xs text-wine font-medium mb-1">
                    Valorisation m&eacute;diane
                  </p>
                  <span className="text-lg font-bold text-wine font-mono">
                    48 750 &euro;
                  </span>
                </div>
                <div className="p-4 bg-surface-bg rounded-xl border border-surface-border text-center">
                  <p className="text-xs text-slate mb-1">Fourchette haute</p>
                  <span className="text-lg font-bold text-charcoal font-mono">
                    54 200 &euro;
                  </span>
                </div>
              </div>
            </div>
          </Card>

          {/* ═══════════════════════════════════════════
              Section 2 — Performance Chart
          ═══════════════════════════════════════════ */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">
                  &Eacute;volution de la valorisation
                </h3>
                <p className="text-xs text-slate mt-0.5">
                  Performance historique de votre cave
                </p>
              </div>
              <div className="flex gap-1 bg-surface-bg rounded-lg p-0.5 border border-surface-border">
                {(
                  [
                    { key: "6m", label: "6 mois" },
                    { key: "1a", label: "1 an" },
                    { key: "2a", label: "2 ans" },
                    { key: "5a", label: "5 ans" },
                  ] as const
                ).map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => setTimeRange(key)}
                    className={cn(
                      "px-3 py-1.5 text-xs font-medium rounded-md transition-all",
                      timeRange === key
                        ? "bg-wine text-white shadow-sm"
                        : "text-slate hover:text-charcoal"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient
                    id="valorisationGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="5%"
                      stopColor="#722F37"
                      stopOpacity={0.2}
                    />
                    <stop
                      offset="95%"
                      stopColor="#722F37"
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#E8E2D9"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: "#78716C" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#78716C" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                  domain={["dataMin - 2000", "dataMax + 2000"]}
                />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#722F37"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#valorisationGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          {/* ═══════════════════════════════════════════
              Section 3 — Breakdown by Region
          ═══════════════════════════════════════════ */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">
                  R&eacute;partition par r&eacute;gion
                </h3>
                <p className="text-xs text-slate mt-0.5">
                  Ventilation de la valeur estim&eacute;e de votre cave
                </p>
              </div>
              <Badge className="bg-surface-bg text-slate border-surface-border text-xs">
                <Layers className="w-3 h-3 mr-1" />
                5 r&eacute;gions
              </Badge>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Bar chart */}
              <div>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart
                    data={regionData}
                    layout="vertical"
                    margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#E8E2D9"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: "#78716C" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                    />
                    <YAxis
                      type="category"
                      dataKey="region"
                      tick={{ fontSize: 12, fill: "#1C1917" }}
                      axisLine={false}
                      tickLine={false}
                      width={110}
                    />
                    <Tooltip content={<BarTooltip />} cursor={{ fill: "#FAFAF7" }} />
                    <Bar
                      dataKey="valeur"
                      radius={[0, 6, 6, 0]}
                      barSize={28}
                    >
                      {regionData.map((entry, index) => (
                        <Cell key={`bar-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Detail table */}
              <div className="space-y-3">
                {regionData.map((region) => (
                  <div
                    key={region.region}
                    className="flex items-center gap-4 p-3 rounded-xl hover:bg-surface-bg transition-colors"
                  >
                    <div
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: region.color }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-sm font-medium text-charcoal">
                          {region.region}
                        </span>
                        <span className="text-sm font-bold text-charcoal font-mono">
                          {region.valeur.toLocaleString("fr-FR")} &euro;
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex-1 mr-4">
                          <div className="w-full h-1.5 bg-surface-bg rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${region.pourcentage}%`,
                                backgroundColor: region.color,
                              }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs font-medium text-slate">
                            {region.pourcentage} %
                          </span>
                          <span className="text-xs text-slate">
                            {region.bouteilles} btl
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          {/* ═══════════════════════════════════════════
              Section 4 — Methodology Stepper
          ═══════════════════════════════════════════ */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-charcoal">
                M&eacute;thodologie de valorisation
              </h3>
              <p className="text-xs text-slate mt-0.5">
                Notre processus en 5 &eacute;tapes pour estimer la valeur de
                chaque bouteille
              </p>
            </div>

            <div className="relative">
              {methodologySteps.map((step, index) => {
                const Icon = step.icon;
                const isLast = index === methodologySteps.length - 1;

                return (
                  <div key={step.step} className="flex gap-4">
                    {/* Stepper rail */}
                    <div className="flex flex-col items-center">
                      <div className="w-10 h-10 rounded-full bg-wine flex items-center justify-center shrink-0 shadow-sm shadow-wine/20">
                        <Icon className="w-4.5 h-4.5 text-white" />
                      </div>
                      {!isLast && (
                        <div className="w-px flex-1 bg-surface-border my-1" />
                      )}
                    </div>

                    {/* Step content */}
                    <div className={cn("pb-8", isLast && "pb-0")}>
                      <div className="flex items-center gap-2 mb-1">
                        <Badge className="bg-wine/5 text-wine border-wine/15 text-[10px] px-1.5 py-0">
                          &Eacute;tape {step.step}
                        </Badge>
                      </div>
                      <h4 className="text-sm font-semibold text-charcoal mb-1">
                        {step.title}
                      </h4>
                      <p className="text-xs text-slate leading-relaxed max-w-xl">
                        {step.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* ═══════════════════════════════════════════
              Section 5 — Data Sources
          ═══════════════════════════════════════════ */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">
                  Sources de donn&eacute;es
                </h3>
                <p className="text-xs text-slate mt-0.5">
                  Nos donn&eacute;es proviennent des acteurs de r&eacute;f&eacute;rence
                  du march&eacute; vinicole
                </p>
              </div>
              <Badge className="bg-green-50 text-green-700 border-green-200 text-xs">
                <Check className="w-3 h-3 mr-1" />
                Sources v&eacute;rifi&eacute;es
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {dataSources.map((source) => (
                <div
                  key={source.name}
                  className="flex items-center gap-4 p-4 rounded-xl border border-surface-border hover:border-wine/20 transition-all hover:bg-wine/[0.02]"
                >
                  <div className="w-11 h-11 rounded-lg bg-charcoal flex items-center justify-center shrink-0">
                    <span className="text-white text-xs font-bold tracking-tight">
                      {source.initial}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-charcoal truncate">
                      {source.name}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <Badge className="bg-surface-bg text-slate border-surface-border text-[10px] px-1.5 py-0">
                        {source.type}
                      </Badge>
                      <span className="text-[11px] text-slate">
                        {source.transactions} transactions
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* ═══════════════════════════════════════════
              Section 6 — Trust Badges
          ═══════════════════════════════════════════ */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex items-center gap-4 p-5 bg-white rounded-xl border border-surface-border">
              <div className="w-10 h-10 rounded-full bg-wine/5 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5 text-wine" />
              </div>
              <div>
                <p className="text-sm font-bold text-charcoal">
                  87 000+ r&eacute;f&eacute;rences index&eacute;es
                </p>
                <p className="text-xs text-slate mt-0.5">
                  Base de donn&eacute;es enrichie en continu
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-5 bg-white rounded-xl border border-surface-border">
              <div className="w-10 h-10 rounded-full bg-gold/10 flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5 text-gold" />
              </div>
              <div>
                <p className="text-sm font-bold text-charcoal">
                  Mis &agrave; jour quotidiennement
                </p>
                <p className="text-xs text-slate mt-0.5">
                  Prix rafra&icirc;chis chaque jour ouvr&eacute;
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-5 bg-white rounded-xl border border-surface-border">
              <div className="w-10 h-10 rounded-full bg-green-50 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm font-bold text-charcoal">
                  M&eacute;thodologie document&eacute;e
                </p>
                <p className="text-xs text-slate mt-0.5">
                  Transparence totale sur nos calculs
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
