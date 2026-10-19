"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  Droplets,
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Minus,
  Info,
  ShoppingCart,
  Clock,
  AlertTriangle,
  Check,
  Wine,
  BarChart3,
  Scale,
  Lightbulb,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import type { Bottle } from "@/lib/api";
import { useCellar, usePortfolioAnalytics } from "@/lib/realtime";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { ChartPlaceholder, DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { PLACEHOLDER, formatEur, formatNumber, formatPct, regionLabel } from "@/components/dashboard/format";
import { aggregateByRegion, bottleValue, cellarTotals } from "@/components/dashboard/portfolio-history";

/* ─── Liquidity level definitions (méthodologie) ─── */

type LevelId = "haute" | "moyenne" | "basse";

const liquidityLevels: {
  id: LevelId;
  label: string;
  range: string;
  delay: string;
  color: string;
  bg: string;
  icon: React.ReactNode;
  description: string;
  exemple: string;
}[] = [
  {
    id: "haute",
    label: "Haute",
    range: "80 – 100",
    delay: "< 30 j",
    color: "text-green-600",
    bg: "bg-green-50",
    icon: <ShoppingCart className="w-5 h-5" aria-hidden="true" />,
    description:
      "Revente rapide possible (moins de 30 jours). Forte demande sur le marché secondaire, transactions récentes nombreuses, présence régulière en enchères.",
    exemple: "grands crus classés de Bordeaux, cuvées de prestige de Champagne, premiers et grands crus de Bourgogne",
  },
  {
    id: "moyenne",
    label: "Moyenne",
    range: "50 – 79",
    delay: "1 – 3 mois",
    color: "text-amber-600",
    bg: "bg-amber-50",
    icon: <Clock className="w-5 h-5" aria-hidden="true" />,
    description:
      "Revente en 1 à 3 mois. Demande existante mais moins fréquente, cotes disponibles mais volume modéré.",
    exemple: "crus bourgeois, Rhône haut de gamme, vins de niche reconnus",
  },
  {
    id: "basse",
    label: "Basse",
    range: "0 – 49",
    delay: "> 3 mois",
    color: "text-red-600",
    bg: "bg-red-50",
    icon: <AlertTriangle className="w-5 h-5" aria-hidden="true" />,
    description:
      "Revente incertaine (plus de 3 mois). Peu de transactions récentes, marché étroit, prix de référence limités.",
    exemple: "appellations peu commercialisées, millésimes faibles, domaines confidentiels",
  },
];

function levelOf(score: number): LevelId {
  if (score >= 80) return "haute";
  if (score >= 50) return "moyenne";
  return "basse";
}

const LEVEL_BADGE: Record<LevelId, string> = {
  haute: "bg-green-50 text-green-700 border-green-200",
  moyenne: "bg-amber-50 text-amber-700 border-amber-200",
  basse: "bg-red-50 text-red-700 border-red-200",
};

/* ─── Distribution (6 tranches de score) ─── */

const DISTRIBUTION_RANGES = [
  { range: "0-19", min: 0, max: 19 },
  { range: "20-39", min: 20, max: 39 },
  { range: "40-59", min: 40, max: 59 },
  { range: "60-79", min: 60, max: 79 },
  { range: "80-89", min: 80, max: 89 },
  { range: "90-100", min: 90, max: 100 },
];

/** Variation 12 mois considérée comme stable (en points de %). */
const STABLE_TREND_PCT = 0.5;
const RANKING_PREVIEW = 20;

function ScoreBar({ score, label }: { score: number; label?: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const color = clamped >= 80 ? "bg-green-500" : clamped >= 50 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <div
        className="w-16 h-1.5 bg-surface-bg rounded-full overflow-hidden"
        role="meter"
        aria-label={label ?? "Score de liquidité"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div className={cn("h-full rounded-full", color)} style={{ width: `${clamped}%` }} />
      </div>
      <span className="text-xs font-mono font-medium text-charcoal w-6 text-right">{clamped}</span>
    </div>
  );
}

function getBarColor(score: number) {
  if (score >= 80) return "#16a34a";
  if (score >= 50) return "#d97706";
  return "#dc2626";
}

const TOOLTIP_STYLE = {
  backgroundColor: "#1C1917",
  border: "none",
  borderRadius: 8,
  fontSize: 12,
  color: "#fff",
};

function TrendCell({ value }: { value: number }) {
  if (!Number.isFinite(value)) return <span className="text-xs text-slate">{PLACEHOLDER}</span>;
  if (value > STABLE_TREND_PCT) {
    return (
      <div className="inline-flex items-center gap-1 text-green-600">
        <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="text-xs font-medium">Hausse {formatPct(value)}</span>
      </div>
    );
  }
  if (value < -STABLE_TREND_PCT) {
    return (
      <div className="inline-flex items-center gap-1 text-red-600">
        <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="text-xs font-medium">Baisse {formatPct(value)}</span>
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-1 text-slate">
      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
      <span className="text-xs font-medium">Stable</span>
    </div>
  );
}

export default function LiquiditePage() {
  const [selectedLevel, setSelectedLevel] = useState<LevelId | null>(null);
  const [showAll, setShowAll] = useState(false);

  const cellar = useCellar();
  const analytics = usePortfolioAnalytics();
  const bottles = cellar.data;

  const isEmpty = bottles !== null && bottles.length === 0;
  const hasBottles = bottles !== null && bottles.length > 0;
  const loadingCellar = cellar.loading && bottles === null;

  /* Liquidité 0 = non renseignée (ex. bouteille scannée) : exclue des calculs. */
  const rated = useMemo(() => (bottles ?? []).filter((bottle) => bottle.liquidite > 0), [bottles]);
  const unratedCount = (bottles?.length ?? 0) - rated.length;
  const totals = useMemo(() => cellarTotals(rated), [rated]);
  const globalScore = hasBottles
    ? (analytics.data ? analytics.data.liquidity.weightedScore : totals.weightedLiquidity)
    : null;
  const globalLevel = globalScore !== null ? levelOf(globalScore) : null;
  const globalLevelDef = liquidityLevels.find((level) => level.id === globalLevel) ?? null;

  /* Comptes par niveau (en bouteilles) et parts de valeur. */
  const levelStats = useMemo(() => {
    const stats: Record<LevelId, { bottles: number; value: number }> = {
      haute: { bottles: 0, value: 0 },
      moyenne: { bottles: 0, value: 0 },
      basse: { bottles: 0, value: 0 },
    };
    for (const bottle of rated) {
      const level = levelOf(bottle.liquidite);
      stats[level].bottles += bottle.quantite;
      stats[level].value += bottleValue(bottle);
    }
    return stats;
  }, [rated]);
  const totalValue = totals.value;
  const valueShare = (level: LevelId) => (totalValue > 0 ? (levelStats[level].value / totalValue) * 100 : null);

  /* Histogramme. */
  const distributionData = useMemo(
    () =>
      DISTRIBUTION_RANGES.map(({ range, min, max }) => ({
        range,
        min,
        count: rated
          .filter((bottle) => {
            const score = Math.round(bottle.liquidite);
            return score >= min && score <= max;
          })
          .reduce((sum, bottle) => sum + bottle.quantite, 0),
      })),
    [rated],
  );

  /* Liquidité par région. */
  const regionData = useMemo(
    () =>
      (bottles ? aggregateByRegion(bottles) : [])
        .filter((region) => region.liquidity !== null)
        .map((region) => ({
          region: region.region,
          name: regionLabel(region.region),
          score: Math.round(region.liquidity ?? 0),
          bottles: region.bottles,
          value: region.value,
        }))
        .sort((a, b) => b.score - a.score),
    [bottles],
  );

  /* Classement. */
  const ranking = useMemo(
    () =>
      [...rated]
        .filter((bottle) => selectedLevel === null || levelOf(bottle.liquidite) === selectedLevel)
        .sort((a, b) => b.liquidite - a.liquidite || bottleValue(b) - bottleValue(a)),
    [rated, selectedLevel],
  );
  const visibleRanking: Bottle[] = showAll ? ranking : ranking.slice(0, RANKING_PREVIEW);

  const lowShare = valueShare("basse");
  const highShare = valueShare("haute");

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-5xl mx-auto space-y-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-slate hover:text-wine transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Retour au tableau de bord
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-charcoal">Indice de liquidité</h2>
              <p className="text-slate text-sm mt-1">
                Évaluez la facilité de revente de chaque bouteille et de votre cave globale
              </p>
            </div>
            <RealtimeIndicator status={cellar.status} updatedAt={cellar.updatedAt} />
          </div>

          {cellar.error && <DataNotice kind="error" onRetry={() => void cellar.refresh()} />}

          {hasBottles && unratedCount > 0 && (
            <DataNotice
              kind="insufficient"
              title={`${unratedCount} référence${unratedCount > 1 ? "s" : ""} sans liquidité renseignée`}
              description="Aucune donnée de liquidité n'est connue pour ces bouteilles : elles sont exclues du score, de la distribution et du classement plutôt que comptées comme « basse »."
            />
          )}

          {isEmpty && (
            <Card className="border-surface-border bg-white">
              <EmptyState
                icon={Wine}
                title="Votre cave est vide"
                description="Le score de liquidité, sa distribution et le classement se calculent à partir de vos bouteilles."
                action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
                compact
              />
            </Card>
          )}

          {/* ─── Global Score + Summary KPIs ─── */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card
              className="p-6 border-surface-border bg-white md:col-span-1 flex flex-col items-center justify-center"
              aria-busy={loadingCellar}
            >
              <div className="relative mb-3">
                <svg className="w-28 h-28" viewBox="0 0 120 120" aria-hidden="true">
                  <circle cx="60" cy="60" r="52" fill="none" stroke="#E8E2D9" strokeWidth="8" />
                  {globalScore !== null && (
                    <circle
                      cx="60"
                      cy="60"
                      r="52"
                      fill="none"
                      stroke={getBarColor(globalScore)}
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={`${(Math.max(0, Math.min(100, globalScore)) / 100) * 327} 327`}
                      transform="rotate(-90 60 60)"
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold text-charcoal">
                    {globalScore !== null ? Math.round(globalScore) : PLACEHOLDER}
                  </span>
                  <span className="text-[10px] text-slate uppercase tracking-wider">/ 100</span>
                </div>
              </div>
              <p className="text-xs text-slate text-center">Score global de liquidité</p>
              <p className="text-[10px] text-slate/80 text-center">pondéré par la valeur</p>
              {globalLevelDef && (
                <Badge className={cn("mt-2 text-xs", LEVEL_BADGE[globalLevelDef.id])}>{globalLevelDef.label}</Badge>
              )}
            </Card>

            <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {liquidityLevels.map((level) => {
                const share = valueShare(level.id);
                return (
                  <Card key={level.id} className="p-4 border-surface-border bg-white">
                    <div className="flex items-center gap-2 mb-2">
                      <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", level.bg, level.color)}>
                        {level.icon}
                      </div>
                      <p className="text-xs text-slate">Liquidité {level.label.toLowerCase()}</p>
                    </div>
                    <p className="text-2xl font-bold text-charcoal">
                      {hasBottles ? formatNumber(levelStats[level.id].bottles) : PLACEHOLDER}{" "}
                      <span className="text-sm font-normal text-slate">
                        bouteille{hasBottles && levelStats[level.id].bottles > 1 ? "s" : ""}
                      </span>
                    </p>
                    <p className={cn("text-xs mt-1", level.color)}>
                      {level.id === "haute"
                        ? "Revente rapide (< 30 j)"
                        : level.id === "moyenne"
                          ? "Revente en 1 – 3 mois"
                          : "Revente incertaine (> 3 mois)"}
                    </p>
                    {hasBottles && share !== null && (
                      <p className="text-[11px] text-slate mt-1">
                        {formatPct(share, { signed: false })} de la valeur
                      </p>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>

          {/* ─── Liquidity Level Explainer ─── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-4">
              <Info className="w-4 h-4 text-wine" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-charcoal">Comprendre le score de liquidité</h3>
            </div>
            <p className="text-xs text-slate mb-5 max-w-2xl">
              Le score de liquidité mesure la facilité et la rapidité avec laquelle une bouteille peut être revendue
              au prix du marché. Il tient compte du volume de transactions récentes, de la demande active et de la
              profondeur des cotations disponibles. Sélectionnez un niveau pour filtrer le classement ci-dessous.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {liquidityLevels.map((level) => (
                <button
                  key={level.id}
                  type="button"
                  aria-pressed={selectedLevel === level.id}
                  onClick={() => setSelectedLevel(selectedLevel === level.id ? null : level.id)}
                  className={cn(
                    "p-4 rounded-xl border-2 text-left transition-all",
                    selectedLevel === level.id ? cn("border-wine/40", level.bg) : "border-surface-border hover:border-wine/20",
                  )}
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center", level.bg, level.color)}>
                      {level.icon}
                    </div>
                    <div>
                      <h4 className="font-semibold text-charcoal text-sm">{level.label}</h4>
                      <p className={cn("text-xs font-mono", level.color)}>{level.range}</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate leading-relaxed mb-2">{level.description}</p>
                  <p className="text-[10px] text-charcoal/50 italic">Typiquement : {level.exemple}</p>
                </button>
              ))}
            </div>
          </Card>

          {/* ─── Distribution Histogram ─── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-wine" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-charcoal">Distribution de votre cave par score de liquidité</h3>
            </div>
            {hasBottles ? (
              <div
                className="h-56"
                role="img"
                aria-label={`Nombre de bouteilles par tranche de score : ${distributionData.map((d) => `${d.range} : ${d.count}`).join(", ")}`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={distributionData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8E2D9" vertical={false} />
                    <XAxis dataKey="range" tick={{ fontSize: 11, fill: "#78716C" }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#78716C" }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(value) => [`${formatNumber(Number(value))} bouteilles`, "Quantité"]}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {distributionData.map((entry) => (
                        <Cell key={entry.range} fill={getBarColor(entry.min + 10)} opacity={0.85} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <ChartPlaceholder
                height={224}
                title={loadingCellar ? "Chargement…" : "Aucune bouteille à répartir"}
                description={loadingCellar ? undefined : "La distribution apparaîtra dès l'ajout de bouteilles."}
                action={isEmpty ? { label: "Ajouter une bouteille", href: "/dashboard/cave" } : undefined}
              />
            )}
          </Card>

          {/* ─── Liquidity by Region ─── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-1">
              <Wine className="w-4 h-4 text-wine" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-charcoal">Liquidité par région</h3>
            </div>
            <p className="text-xs text-slate mb-4">Score moyen pondéré par la valeur des bouteilles de chaque région</p>

            {regionData.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Chart */}
                <div
                  style={{ height: Math.max(160, regionData.length * 36) }}
                  role="img"
                  aria-label={`Score de liquidité par région : ${regionData.map((r) => `${r.name} ${r.score}/100`).join(", ")}`}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={regionData} layout="vertical" margin={{ left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E8E2D9" horizontal={false} />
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
                        width={100}
                      />
                      <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [`${value}/100`, "Liquidité"]} />
                      <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={18}>
                        {regionData.map((entry) => (
                          <Cell key={entry.region} fill={getBarColor(entry.score)} opacity={0.85} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Detail list */}
                <ul className="space-y-2">
                  {regionData.map((r) => (
                    <li key={r.region} className="flex items-center justify-between p-3 rounded-xl bg-surface-bg">
                      <div className="flex items-center gap-3">
                        <ScoreBar score={r.score} label={`Liquidité ${r.name}`} />
                        <span className="text-sm font-medium text-charcoal">{r.name}</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-xs text-slate">{formatNumber(r.bottles)} btl</span>
                        <span className="text-xs font-mono font-medium text-charcoal">{formatEur(r.value)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <ChartPlaceholder
                height={224}
                title={loadingCellar ? "Chargement…" : "Aucune région à afficher"}
                description={loadingCellar ? undefined : "La liquidité par région apparaîtra dès l'ajout de bouteilles."}
              />
            )}
          </Card>

          {/* ─── Ranking by Liquidity ─── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-wine" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-charcoal">Classement par liquidité</h3>
              </div>
              <div className="flex items-center gap-2">
                {selectedLevel && (
                  <button
                    type="button"
                    onClick={() => setSelectedLevel(null)}
                    className="text-xs text-wine hover:text-wine-hover font-medium"
                  >
                    Retirer le filtre « {liquidityLevels.find((l) => l.id === selectedLevel)?.label} »
                  </button>
                )}
                <Badge className="bg-surface-bg text-slate border-surface-border text-xs">
                  {hasBottles ? `${ranking.length} référence${ranking.length > 1 ? "s" : ""}` : PLACEHOLDER}
                </Badge>
              </div>
            </div>

            {visibleRanking.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <caption className="sr-only">
                      Bouteilles de votre cave classées par score de liquidité décroissant
                    </caption>
                    <thead>
                      <tr className="border-b border-surface-border">
                        <th scope="col" className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                          Bouteille
                        </th>
                        <th scope="col" className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                          Score
                        </th>
                        <th scope="col" className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                          Tendance 12 m
                        </th>
                        <th scope="col" className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                          Délai estimé
                        </th>
                        <th scope="col" className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                          Valeur déclarée
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-border">
                      {visibleRanking.map((bottle) => {
                        const level = liquidityLevels.find((l) => l.id === levelOf(bottle.liquidite));
                        return (
                          <tr key={bottle.id} className="hover:bg-surface-bg/50 transition-colors">
                            <td className="p-3">
                              <Link href={`/dashboard/bottle/${bottle.id}`} className="group block">
                                <span className="font-medium text-charcoal text-sm group-hover:text-wine">
                                  {bottle.nom} {bottle.millesime}
                                </span>
                                <span className="block text-xs text-slate">
                                  {bottle.appellation || regionLabel(bottle.region)}
                                  {bottle.quantite > 1 ? ` · ${bottle.quantite} bouteilles` : ""}
                                </span>
                              </Link>
                            </td>
                            <td className="p-3">
                              <div className="flex justify-center">
                                <ScoreBar score={bottle.liquidite} label={`Liquidité ${bottle.nom}`} />
                              </div>
                            </td>
                            <td className="p-3 text-center">
                              <TrendCell value={bottle.tendance12m} />
                            </td>
                            <td className="p-3 text-center">
                              <span className={cn("text-xs", level?.color ?? "text-charcoal")}>
                                {level?.delay ?? PLACEHOLDER}
                              </span>
                            </td>
                            <td className="p-3 text-right">
                              <span className="text-sm font-bold text-charcoal font-mono">{formatEur(bottleValue(bottle))}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {ranking.length > RANKING_PREVIEW && (
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setShowAll((value) => !value)}
                      aria-expanded={showAll}
                      className="text-xs font-medium text-wine hover:text-wine-hover"
                    >
                      {showAll ? "Afficher moins" : `Afficher les ${ranking.length} références`}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                icon={Droplets}
                title={
                  loadingCellar
                    ? "Chargement de la cave…"
                    : hasBottles
                      ? "Aucune bouteille à ce niveau de liquidité"
                      : "Aucune bouteille à classer"
                }
                action={
                  isEmpty
                    ? { label: "Ajouter une bouteille", href: "/dashboard/cave" }
                    : hasBottles && selectedLevel
                      ? { label: "Retirer le filtre", onClick: () => setSelectedLevel(null) }
                      : undefined
                }
                compact
              />
            )}
          </Card>

          {/* ─── Conseil Patrimonial ─── */}
          <Card className="p-6 border-wine/20 bg-wine/3">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 bg-wine rounded-lg flex items-center justify-center shrink-0" aria-hidden="true">
                <Lightbulb className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-charcoal mb-1">Conseil patrimonial</h3>
                {globalScore !== null && globalLevel ? (
                  <p className="text-xs text-slate leading-relaxed mb-3">
                    Votre cave présente un score de liquidité global de{" "}
                    <strong className="text-charcoal">{Math.round(globalScore)}/100</strong> (niveau{" "}
                    {globalLevelDef?.label.toLowerCase()}).{" "}
                    {globalLevel === "haute" &&
                      "Une large part de votre portefeuille peut être revendue rapidement au prix du marché."}
                    {globalLevel === "moyenne" &&
                      "La revente d'une partie de votre portefeuille peut demander de 1 à 3 mois."}
                    {globalLevel === "basse" &&
                      "La revente d'une part importante de votre portefeuille pourrait prendre plus de 3 mois."}{" "}
                    {highShare !== null && (
                      <>
                        {formatPct(highShare, { signed: false })} de la valeur est en liquidité haute
                        {lowShare !== null && lowShare > 0 && <>, {formatPct(lowShare, { signed: false })} en liquidité basse</>}
                        .{" "}
                      </>
                    )}
                    Pour améliorer ce score, privilégiez les millésimes recherchés des appellations majeures et évitez
                    la sur-représentation de références confidentielles à faible volume de transactions.
                  </p>
                ) : (
                  <p className="text-xs text-slate leading-relaxed mb-3">
                    {loadingCellar
                      ? "Calcul en cours…"
                      : "Le conseil patrimonial s'appuie sur le score de liquidité de vos bouteilles. Ajoutez des bouteilles à votre cave pour l'obtenir."}
                  </p>
                )}
                <ul className="flex flex-wrap gap-3">
                  {[
                    "Diversifiez vers des appellations très liquides",
                    "Privilégiez les millésimes cotés",
                    "Suivez le volume de transactions avant d'acheter",
                  ].map((tip) => (
                    <li key={tip} className="flex items-center gap-1.5 text-[10px] text-wine">
                      <Check className="w-3 h-3" aria-hidden="true" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>

          {/* ─── Trust Badges ─── */}
          <div className="flex flex-wrap items-center justify-center gap-6 py-4">
            <div className="flex items-center gap-2 text-xs text-slate">
              <Scale className="w-4 h-4 text-wine" aria-hidden="true" />
              <span>Score pondéré par la valeur de vos bouteilles</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate">
              <BarChart3 className="w-4 h-4 text-wine" aria-hidden="true" />
              <span>Recalculé à chaque modification de votre cave</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate">
              <Droplets className="w-4 h-4 text-wine" aria-hidden="true" />
              <span>Exclusif Prestige Bottles</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
