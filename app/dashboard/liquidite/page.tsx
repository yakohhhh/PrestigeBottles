"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import {
  Droplets,
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Info,
  ShoppingCart,
  Clock,
  AlertTriangle,
  Check,
  Wine,
  BarChart3,
  Shield,
  Lightbulb,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

/* ─── Liquidity level definitions ─── */

const liquidityLevels = [
  {
    id: "haute",
    label: "Haute",
    range: "80 – 100",
    color: "text-green-600",
    bg: "bg-green-50",
    border: "border-green-200",
    barColor: "#16a34a",
    icon: <ShoppingCart className="w-5 h-5" />,
    description:
      "Revente rapide possible (< 30 jours). Forte demande sur le marche secondaire, nombreuses transactions recentes, presence reguliere en encheres.",
    exemple: "Grands crus classes de Bordeaux, Champagnes prestige, Bourgogne premiers & grands crus",
  },
  {
    id: "moyenne",
    label: "Moyenne",
    range: "50 – 79",
    color: "text-amber-600",
    bg: "bg-amber-50",
    border: "border-amber-200",
    barColor: "#d97706",
    icon: <Clock className="w-5 h-5" />,
    description:
      "Revente en 1 a 3 mois. Demande existante mais moins frequente, cours disponibles mais volume modere.",
    exemple: "Crus bourgeois, Rhone premium, Super Toscans, vins de niche reconnus",
  },
  {
    id: "basse",
    label: "Basse",
    range: "0 – 49",
    color: "text-red-600",
    bg: "bg-red-50",
    border: "border-red-200",
    barColor: "#dc2626",
    icon: <AlertTriangle className="w-5 h-5" />,
    description:
      "Revente incertaine (> 3 mois). Peu de transactions recentes, marche etroit, prix de reference limites.",
    exemple: "Appellations peu commercialisees, millesimes faibles, vins de domaines confidentiel",
  },
];

/* ─── Liquidity by region data ─── */

const regionData = [
  { region: "Bordeaux", score: 88, bottles: 94, value: "18 200 EUR" },
  { region: "Bourgogne", score: 91, bottles: 52, value: "14 650 EUR" },
  { region: "Champagne", score: 85, bottles: 38, value: "5 800 EUR" },
  { region: "Rhone", score: 72, bottles: 46, value: "4 100 EUR" },
  { region: "Italie", score: 68, bottles: 34, value: "2 900 EUR" },
  { region: "Napa Valley", score: 65, bottles: 22, value: "1 800 EUR" },
  { region: "Loire", score: 45, bottles: 18, value: "680 EUR" },
  { region: "Alsace", score: 38, bottles: 22, value: "620 EUR" },
];

const regionChartData = regionData.map((r) => ({
  name: r.region,
  score: r.score,
}));

/* ─── Top bottles by liquidity ─── */

const topBottles = [
  {
    name: "Romanee-Conti 2016",
    appellation: "Vosne-Romanee",
    score: 96,
    trend: "up" as const,
    delai: "< 7 jours",
    transactions: 48,
    valeur: "12 800 EUR",
  },
  {
    name: "Petrus 2010",
    appellation: "Pomerol",
    score: 95,
    trend: "up" as const,
    delai: "< 7 jours",
    transactions: 42,
    valeur: "3 450 EUR",
  },
  {
    name: "Chateau Margaux 2015",
    appellation: "Margaux",
    score: 94,
    trend: "stable" as const,
    delai: "< 14 jours",
    transactions: 56,
    valeur: "890 EUR",
  },
  {
    name: "Dom Perignon 2012",
    appellation: "Champagne",
    score: 91,
    trend: "up" as const,
    delai: "< 14 jours",
    transactions: 38,
    valeur: "220 EUR",
  },
  {
    name: "Opus One 2018",
    appellation: "Napa Valley",
    score: 88,
    trend: "down" as const,
    delai: "< 21 jours",
    transactions: 24,
    valeur: "420 EUR",
  },
  {
    name: "Sassicaia 2017",
    appellation: "Bolgheri",
    score: 82,
    trend: "stable" as const,
    delai: "< 30 jours",
    transactions: 18,
    valeur: "280 EUR",
  },
  {
    name: "Chateauneuf-du-Pape Rayas 2016",
    appellation: "Rhone",
    score: 74,
    trend: "up" as const,
    delai: "1 – 2 mois",
    transactions: 12,
    valeur: "350 EUR",
  },
  {
    name: "Vouvray Huet Moelleux 2005",
    appellation: "Loire",
    score: 42,
    trend: "down" as const,
    delai: "> 3 mois",
    transactions: 4,
    valeur: "85 EUR",
  },
];

/* ─── Distribution histogram data ─── */

const distributionData = [
  { range: "0-19", count: 12 },
  { range: "20-39", count: 28 },
  { range: "40-59", count: 45 },
  { range: "60-79", count: 98 },
  { range: "80-89", count: 86 },
  { range: "90-100", count: 57 },
];

function ScoreBar({ score }: { score: number }) {
  const color =
    score >= 80
      ? "bg-green-500"
      : score >= 50
        ? "bg-amber-500"
        : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 bg-surface-bg rounded-full overflow-hidden">
        <div
          className={cn("h-full rounded-full", color)}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className="text-xs font-mono font-medium text-charcoal w-6 text-right">
        {score}
      </span>
    </div>
  );
}

function getBarColor(score: number) {
  if (score >= 80) return "#16a34a";
  if (score >= 50) return "#d97706";
  return "#dc2626";
}

export default function LiquiditePage() {
  const [selectedLevel, setSelectedLevel] = useState<string | null>(null);

  const globalScore = 78;
  const highCount = topBottles.filter((b) => b.score >= 80).length;
  const midCount = topBottles.filter(
    (b) => b.score >= 50 && b.score < 80
  ).length;
  const lowCount = topBottles.filter((b) => b.score < 50).length;

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-5xl mx-auto space-y-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-slate hover:text-wine transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour au tableau de bord
          </Link>

          <div>
            <h2 className="text-2xl font-bold text-charcoal">
              Indice de Liquidite
            </h2>
            <p className="text-slate text-sm mt-1">
              Evaluez la facilite de revente de chaque bouteille et de votre cave
              globale
            </p>
          </div>

          {/* ─── Global Score + Summary KPIs ─── */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="p-6 border-surface-border bg-white md:col-span-1 flex flex-col items-center justify-center">
              <div className="relative mb-3">
                <svg className="w-28 h-28" viewBox="0 0 120 120">
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#E8E2D9"
                    strokeWidth="8"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke={
                      globalScore >= 80
                        ? "#16a34a"
                        : globalScore >= 50
                          ? "#d97706"
                          : "#dc2626"
                    }
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={`${(globalScore / 100) * 327} 327`}
                    transform="rotate(-90 60 60)"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold text-charcoal">
                    {globalScore}
                  </span>
                  <span className="text-[10px] text-slate uppercase tracking-wider">
                    / 100
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate text-center">
                Score global de liquidite
              </p>
              <Badge className="mt-2 bg-amber-50 text-amber-700 border-amber-200 text-xs">
                Moyenne
              </Badge>
            </Card>

            <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card className="p-4 border-surface-border bg-white">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-green-50 rounded-lg flex items-center justify-center">
                    <ShoppingCart className="w-4 h-4 text-green-600" />
                  </div>
                  <p className="text-xs text-slate">Liquidite haute</p>
                </div>
                <p className="text-2xl font-bold text-charcoal">
                  {highCount}{" "}
                  <span className="text-sm font-normal text-slate">
                    bouteilles
                  </span>
                </p>
                <p className="text-xs text-green-600 mt-1">
                  Revente rapide (&lt; 30 j)
                </p>
              </Card>
              <Card className="p-4 border-surface-border bg-white">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-amber-50 rounded-lg flex items-center justify-center">
                    <Clock className="w-4 h-4 text-amber-600" />
                  </div>
                  <p className="text-xs text-slate">Liquidite moyenne</p>
                </div>
                <p className="text-2xl font-bold text-charcoal">
                  {midCount}{" "}
                  <span className="text-sm font-normal text-slate">
                    bouteilles
                  </span>
                </p>
                <p className="text-xs text-amber-600 mt-1">
                  Revente en 1 – 3 mois
                </p>
              </Card>
              <Card className="p-4 border-surface-border bg-white">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-red-50 rounded-lg flex items-center justify-center">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                  </div>
                  <p className="text-xs text-slate">Liquidite basse</p>
                </div>
                <p className="text-2xl font-bold text-charcoal">
                  {lowCount}{" "}
                  <span className="text-sm font-normal text-slate">
                    bouteilles
                  </span>
                </p>
                <p className="text-xs text-red-600 mt-1">
                  Revente incertaine (&gt; 3 mois)
                </p>
              </Card>
            </div>
          </div>

          {/* ─── Liquidity Level Explainer ─── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-4">
              <Info className="w-4 h-4 text-wine" />
              <h3 className="text-sm font-semibold text-charcoal">
                Comprendre le Score de Liquidite
              </h3>
            </div>
            <p className="text-xs text-slate mb-5 max-w-2xl">
              Le Score de Liquidite mesure la facilite et la rapidite avec
              laquelle une bouteille peut etre revendue au prix du marche. Il est
              calcule a partir du volume de transactions recentes, de la demande
              active et de la profondeur des cotations disponibles.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {liquidityLevels.map((level) => (
                <button
                  key={level.id}
                  onClick={() =>
                    setSelectedLevel(
                      selectedLevel === level.id ? null : level.id
                    )
                  }
                  className={cn(
                    "p-4 rounded-xl border-2 text-left transition-all",
                    selectedLevel === level.id
                      ? cn("border-wine/40", level.bg)
                      : cn("border-surface-border hover:border-wine/20")
                  )}
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div
                      className={cn(
                        "w-10 h-10 rounded-lg flex items-center justify-center",
                        level.bg,
                        level.color
                      )}
                    >
                      {level.icon}
                    </div>
                    <div>
                      <h4 className="font-semibold text-charcoal text-sm">
                        {level.label}
                      </h4>
                      <p className={cn("text-xs font-mono", level.color)}>
                        {level.range}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-slate leading-relaxed mb-2">
                    {level.description}
                  </p>
                  <p className="text-[10px] text-charcoal/50 italic">
                    Ex. : {level.exemple}
                  </p>
                </button>
              ))}
            </div>
          </Card>

          {/* ─── Distribution Histogram ─── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-wine" />
              <h3 className="text-sm font-semibold text-charcoal">
                Distribution de votre cave par score de liquidite
              </h3>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distributionData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E8E2D9"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="range"
                    tick={{ fontSize: 11, fill: "#78716C" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#78716C" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1C1917",
                      border: "none",
                      borderRadius: 8,
                      fontSize: 12,
                      color: "#fff",
                    }}
                    formatter={(value) => [
                      `${value} bouteilles`,
                      "Quantite",
                    ]}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {distributionData.map((entry, index) => {
                      const midpoint = parseInt(entry.range.split("-")[0]) + 10;
                      return (
                        <Cell
                          key={`cell-${index}`}
                          fill={getBarColor(midpoint)}
                          opacity={0.85}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* ─── Liquidity by Region ─── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-4">
              <Wine className="w-4 h-4 text-wine" />
              <h3 className="text-sm font-semibold text-charcoal">
                Liquidite par region
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Chart */}
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={regionChartData}
                    layout="vertical"
                    margin={{ left: 10 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#E8E2D9"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: "#78716C" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      dataKey="name"
                      type="category"
                      tick={{ fontSize: 11, fill: "#78716C" }}
                      axisLine={false}
                      tickLine={false}
                      width={80}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#1C1917",
                        border: "none",
                        borderRadius: 8,
                        fontSize: 12,
                        color: "#fff",
                      }}
                      formatter={(value) => [
                        `${value}/100`,
                        "Liquidite",
                      ]}
                    />
                    <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={18}>
                      {regionChartData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={getBarColor(entry.score)}
                          opacity={0.85}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Detail list */}
              <div className="space-y-2">
                {regionData.map((r, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-3 rounded-xl bg-surface-bg"
                  >
                    <div className="flex items-center gap-3">
                      <ScoreBar score={r.score} />
                      <span className="text-sm font-medium text-charcoal">
                        {r.region}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-slate">
                        {r.bottles} btl
                      </span>
                      <span className="text-xs font-mono font-medium text-charcoal">
                        {r.value}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          {/* ─── Top Bottles by Liquidity ─── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-wine" />
                <h3 className="text-sm font-semibold text-charcoal">
                  Classement par liquidite
                </h3>
              </div>
              <Badge className="bg-surface-bg text-slate border-surface-border text-xs">
                {topBottles.length} bouteilles
              </Badge>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-border">
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Bouteille
                    </th>
                    <th className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Score
                    </th>
                    <th className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Tendance
                    </th>
                    <th className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Delai estime
                    </th>
                    <th className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Transactions 12m
                    </th>
                    <th className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Valeur
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {topBottles.map((bottle, i) => (
                    <tr
                      key={i}
                      className="hover:bg-surface-bg/50 transition-colors"
                    >
                      <td className="p-3">
                        <div>
                          <span className="font-medium text-charcoal text-sm">
                            {bottle.name}
                          </span>
                          <p className="text-xs text-slate">
                            {bottle.appellation}
                          </p>
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        <ScoreBar score={bottle.score} />
                      </td>
                      <td className="p-3 text-center">
                        {bottle.trend === "up" ? (
                          <div className="inline-flex items-center gap-1 text-green-600">
                            <TrendingUp className="w-3.5 h-3.5" />
                            <span className="text-xs font-medium">Hausse</span>
                          </div>
                        ) : bottle.trend === "down" ? (
                          <div className="inline-flex items-center gap-1 text-red-600">
                            <TrendingDown className="w-3.5 h-3.5" />
                            <span className="text-xs font-medium">Baisse</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate font-medium">
                            Stable
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <span className="text-xs text-charcoal">
                          {bottle.delai}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <span className="text-xs font-mono text-slate">
                          {bottle.transactions}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <span className="text-sm font-bold text-charcoal font-mono">
                          {bottle.valeur}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* ─── Conseil Patrimonial ─── */}
          <Card className="p-6 border-wine/20 bg-wine/[0.03]">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 bg-wine rounded-lg flex items-center justify-center shrink-0">
                <Lightbulb className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-charcoal mb-1">
                  Conseil patrimonial
                </h3>
                <p className="text-xs text-slate leading-relaxed mb-3">
                  Votre cave presente un score de liquidite global de{" "}
                  <strong className="text-charcoal">78/100</strong>, ce qui
                  signifie qu&apos;une part significative de votre portefeuille
                  peut etre convertie en liquidites dans un delai raisonnable.
                  Pour ameliorer ce score, privilegiez les millesimes
                  recherches des appellations majeures (Bordeaux premiers crus,
                  Bourgogne grands crus) et evitez la sur-representation de
                  references confidentielles a faible volume de transactions.
                </p>
                <div className="flex flex-wrap gap-3">
                  {[
                    "Diversifiez vers des appellations tres liquides",
                    "Privilegiez les millesimes cotes",
                    "Suivez le volume de transactions avant d'acheter",
                  ].map((tip, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-1.5 text-[10px] text-wine"
                    >
                      <Check className="w-3 h-3" />
                      <span>{tip}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          {/* ─── Trust Badges ─── */}
          <div className="flex flex-wrap items-center justify-center gap-6 py-4">
            {[
              {
                icon: <Shield className="w-4 h-4" />,
                text: "Donnees marche reel",
              },
              {
                icon: <BarChart3 className="w-4 h-4" />,
                text: "Calcul quotidien",
              },
              {
                icon: <Droplets className="w-4 h-4" />,
                text: "Exclusif Prestige Bottles",
              },
            ].map((badge, i) => (
              <div
                key={i}
                className="flex items-center gap-2 text-xs text-slate"
              >
                <div className="text-wine">{badge.icon}</div>
                <span>{badge.text}</span>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
