"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { ArrowLeft, ArrowDownRight, ArrowUpRight, Droplets, Minus, Wine } from "lucide-react";
import { Card } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import type { Bottle } from "@/lib/api";
import { useCellar, usePortfolioAnalytics } from "@/lib/realtime";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { ChartPlaceholder, DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { PLACEHOLDER, formatEur, formatNumber, formatPct, regionLabel } from "@/components/dashboard/format";
import { aggregateByRegion, bottleValue, cellarTotals } from "@/components/dashboard/portfolio-history";

/* ─── Niveaux de liquidité (méthode) ─── */

type LevelId = "haute" | "moyenne" | "basse";

const liquidityLevels: {
  id: LevelId;
  label: string;
  range: string;
  delay: string;
  resale: string;
  text: string;
  bar: string;
  fill: string;
  pill: string;
  description: string;
  exemple: string;
}[] = [
  {
    id: "haute",
    label: "Haute",
    range: "80 – 100",
    delay: "< 30 j",
    resale: "Revente rapide (< 30 j)",
    text: "text-status-good",
    bar: "bg-status-good",
    fill: "fill-status-good",
    pill: "bg-status-good/10 text-status-good",
    description: "Forte demande, ventes récentes nombreuses, présence régulière aux enchères.",
    exemple: "grands crus classés de Bordeaux, cuvées de prestige de Champagne, premiers et grands crus de Bourgogne",
  },
  {
    id: "moyenne",
    label: "Moyenne",
    range: "50 – 79",
    delay: "1 – 3 mois",
    resale: "Revente en 1 – 3 mois",
    text: "text-status-amber",
    bar: "bg-status-amber",
    fill: "fill-status-amber",
    pill: "bg-status-amber/10 text-status-amber",
    description: "Demande réelle mais moins fréquente, cotes disponibles, volume modéré.",
    exemple: "crus bourgeois, Rhône haut de gamme, vins de niche reconnus",
  },
  {
    id: "basse",
    label: "Basse",
    range: "0 – 49",
    delay: "> 3 mois",
    resale: "Revente incertaine (> 3 mois)",
    text: "text-status-sell",
    bar: "bg-status-sell",
    fill: "fill-status-sell",
    pill: "bg-status-sell/10 text-status-sell",
    description: "Peu de ventes récentes, marché étroit, prix de référence limités.",
    exemple: "appellations peu commercialisées, millésimes faibles, domaines confidentiels",
  },
];

function levelOf(score: number): LevelId {
  if (score >= 80) return "haute";
  if (score >= 50) return "moyenne";
  return "basse";
}

function levelDef(score: number) {
  const id = levelOf(score);
  return liquidityLevels.find((level) => level.id === id) ?? liquidityLevels[2];
}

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

const PANEL = "gap-0 rounded-md border-line bg-card p-0 shadow-none";
const AXIS_TICK = { fontSize: 10, fill: "var(--muted-foreground)", fontFamily: "var(--font-mono)" };
const TH = "label px-4 py-3 font-normal text-slate first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6";
const TD = "px-4 py-3.5 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6";

function PanelHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        {subtitle && <p className="label mt-1 text-slate">{subtitle}</p>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-3">{children}</div>}
    </div>
  );
}

function ScoreBar({ score, label, wide = false }: { score: number; label?: string; wide?: boolean }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  return (
    <div className="flex items-center gap-3">
      <div
        className={cn("h-1 overflow-hidden rounded-full bg-paper-deep", wide ? "flex-1" : "w-20")}
        role="meter"
        aria-label={label ?? "Score de liquidité"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div className={cn("h-full rounded-full", levelDef(clamped).bar)} style={{ width: `${clamped}%` }} />
      </div>
      <span className="w-7 text-right text-sm font-semibold tabular-nums text-ink">{clamped}</span>
    </div>
  );
}

function DistributionTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: { range: string; count: number } }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const { range, count } = payload[0].payload;
  return (
    <div className="rounded-md border border-line bg-card px-3 py-2 shadow-[0_12px_26px_-12px_rgba(16,12,11,0.45)]">
      <p className="label text-slate">Score {range}</p>
      <p className="mt-1 text-sm font-semibold tabular-nums text-ink">
        {formatNumber(count)} bouteille{count > 1 ? "s" : ""}
      </p>
    </div>
  );
}

function TrendCell({ value }: { value: number }) {
  if (!Number.isFinite(value)) return <span className="text-xs text-slate">{PLACEHOLDER}</span>;
  if (value > STABLE_TREND_PCT) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-status-good/10 px-2 py-0.5 text-xs font-medium tabular-nums text-status-good">
        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        <span>Hausse {formatPct(value)}</span>
      </span>
    );
  }
  if (value < -STABLE_TREND_PCT) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-status-sell/10 px-2 py-0.5 text-xs font-medium tabular-nums text-status-sell">
        <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
        <span>Baisse {formatPct(value)}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-status-stable/10 px-2 py-0.5 text-xs font-medium text-status-stable">
      <Minus className="h-3 w-3" aria-hidden="true" />
      <span>Stable</span>
    </span>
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

  const scoreValue = globalScore !== null ? Math.max(0, Math.min(100, globalScore)) : null;

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto bg-background px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl space-y-6">
          <header className="space-y-5">
            <Link
              href="/dashboard"
              className="label inline-flex items-center gap-2 text-slate transition-colors hover:text-wine"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Retour au tableau de bord
            </Link>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="label text-gold-ink">Analyse · cave</p>
                <h2 className="display mt-3 text-4xl text-ink sm:text-5xl">Indice de liquidité</h2>
                <p className="mt-3 text-sm text-slate">La facilité de revente de votre cave, bouteille par bouteille.</p>
              </div>
              <RealtimeIndicator status={cellar.status} updatedAt={cellar.updatedAt} />
            </div>
          </header>

          {cellar.error && <DataNotice kind="error" onRetry={() => void cellar.refresh()} />}

          {hasBottles && unratedCount > 0 && (
            <DataNotice
              kind="insufficient"
              title={`${unratedCount} référence${unratedCount > 1 ? "s" : ""} sans liquidité renseignée`}
              description="Exclues du score, de la distribution et du classement, plutôt que comptées comme « basse »."
            />
          )}

          {isEmpty && (
            <Card className={PANEL}>
              <EmptyState
                icon={Wine}
                title="Votre cave est vide"
                description="Le score de liquidité se calcule à partir de vos bouteilles."
                action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
                compact
              />
            </Card>
          )}

          {/* ─── Score global + niveaux ─── */}
          <Card className={PANEL} aria-busy={loadingCellar}>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
              <div className="px-5 py-7 sm:px-8 sm:py-9">
                <p className="label text-slate">Score global de liquidité</p>
                <p className="mt-4 flex items-baseline gap-2">
                  <span className="figure text-[clamp(4rem,10vw,7rem)] text-ink">
                    {globalScore !== null ? Math.round(globalScore) : PLACEHOLDER}
                  </span>
                  <span className="label text-slate">/ 100</span>
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  {globalLevelDef && (
                    <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", globalLevelDef.pill)}>
                      {globalLevelDef.label}
                    </span>
                  )}
                  <span className="label text-slate">pondéré par la valeur</span>
                </div>
              </div>

              {/* Échelle 0 – 100 : la cave située dans les trois zones */}
              <div className="flex flex-col justify-center border-t border-line px-5 py-7 sm:px-8 lg:border-l lg:border-t-0">
                <div className="relative pt-6" aria-hidden="true">
                  {scoreValue !== null && (
                    <span
                      className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
                      style={{ left: `${scoreValue}%` }}
                    >
                      <span className="h-0 w-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-ink" />
                      <span className="h-4 w-px bg-ink" />
                    </span>
                  )}
                  <div className="flex h-2 gap-px overflow-hidden rounded-full">
                    <span className="basis-1/2 bg-status-sell/70" />
                    <span className="basis-[30%] bg-status-amber/70" />
                    <span className="basis-[20%] bg-status-good/70" />
                  </div>
                </div>
                <div className="label mt-3 flex text-slate" aria-hidden="true">
                  <span className="basis-1/2">
                    0<span className="mt-1 block">Basse</span>
                  </span>
                  <span className="basis-[30%]">
                    50<span className="mt-1 block">Moyenne</span>
                  </span>
                  <span className="basis-[20%]">
                    80<span className="mt-1 block">Haute</span>
                  </span>
                </div>
                <p className="mt-6 max-w-md text-xs leading-relaxed text-slate">
                  Le score mesure la rapidité de revente au prix du marché : volume de ventes récentes, demande
                  active, profondeur des cotations.
                </p>
              </div>
            </div>

            {/* Trois niveaux : chiffres de la cave et filtre du classement */}
            <div className="grid grid-cols-1 divide-y divide-line border-t border-line md:grid-cols-3 md:divide-x md:divide-y-0">
              {liquidityLevels.map((level) => {
                const share = valueShare(level.id);
                const selected = selectedLevel === level.id;
                return (
                  <button
                    key={level.id}
                    type="button"
                    aria-pressed={selected}
                    title={`${level.description} Typiquement : ${level.exemple}.`}
                    onClick={() => setSelectedLevel(selected ? null : level.id)}
                    className={cn(
                      "group relative px-5 py-5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-wine sm:px-8",
                      selected ? "bg-paper" : "hover:bg-paper/60",
                    )}
                  >
                    {selected && <span className="absolute inset-x-0 top-0 h-0.5 bg-wine" aria-hidden="true" />}
                    <div className="flex items-center justify-between gap-3">
                      <p className="label flex items-center gap-2 text-slate">
                        <span className={cn("h-2 w-2 rounded-full", level.bar)} aria-hidden="true" />
                        Liquidité {level.label.toLowerCase()}
                      </p>
                      <span className="label tabular-nums text-slate">{level.range}</span>
                    </div>
                    <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-ink">
                      {hasBottles ? formatNumber(levelStats[level.id].bottles) : PLACEHOLDER}{" "}
                      <span className="text-sm font-normal tracking-normal text-slate">
                        bouteille{hasBottles && levelStats[level.id].bottles > 1 ? "s" : ""}
                      </span>
                    </p>
                    <p className={cn("mt-1.5 text-xs font-medium", level.text)}>{level.resale}</p>
                    <p className="mt-1 text-xs text-slate">
                      {hasBottles && share !== null
                        ? `${formatPct(share, { signed: false })} de la valeur`
                        : level.description}
                    </p>
                  </button>
                );
              })}
            </div>
            <p className="label border-t border-line px-5 py-3 text-slate sm:px-8">
              Sélectionnez un niveau pour filtrer le classement
            </p>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
            {/* ─── Distribution ─── */}
            <Card className={PANEL}>
              <PanelHeader title="Distribution par score" subtitle="Bouteilles par tranche" />
              <div className="p-5 sm:p-6">
                {hasBottles ? (
                  <div
                    className="h-64"
                    role="img"
                    aria-label={`Nombre de bouteilles par tranche de score : ${distributionData.map((d) => `${d.range} : ${d.count}`).join(", ")}`}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={distributionData} margin={{ top: 8, right: 4, bottom: 0, left: -16 }}>
                        <CartesianGrid stroke="var(--border)" vertical={false} />
                        <XAxis dataKey="range" tick={AXIS_TICK} axisLine={false} tickLine={false} tickMargin={8} />
                        <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} allowDecimals={false} />
                        <Tooltip content={<DistributionTooltip />} cursor={{ fill: "var(--muted)", fillOpacity: 0.5 }} />
                        <Bar dataKey="count" radius={[2, 2, 0, 0]} maxBarSize={56}>
                          {distributionData.map((entry) => (
                            <Cell key={entry.range} className={levelDef(entry.min + 10).fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <ChartPlaceholder
                    height={256}
                    title={loadingCellar ? "Chargement…" : "Aucune bouteille à répartir"}
                    description={loadingCellar ? undefined : "La distribution apparaît dès l'ajout de bouteilles."}
                    action={isEmpty ? { label: "Ajouter une bouteille", href: "/dashboard/cave" } : undefined}
                  />
                )}
              </div>
            </Card>

            {/* ─── Liquidité par région ─── */}
            <Card className={PANEL}>
              <PanelHeader title="Liquidité par région" subtitle="Score moyen pondéré par la valeur" />
              {regionData.length > 0 ? (
                <ul
                  className="divide-y divide-line"
                  aria-label={`Score de liquidité par région : ${regionData.map((r) => `${r.name} ${r.score}/100`).join(", ")}`}
                >
                  {regionData.map((r) => (
                    <li key={r.region} className="px-5 py-3.5 sm:px-6">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium text-ink">{r.name}</span>
                        <span className="label shrink-0 tabular-nums text-slate">
                          {formatNumber(r.bottles)} btl · {formatEur(r.value)}
                        </span>
                      </div>
                      <div className="mt-2">
                        <ScoreBar score={r.score} label={`Liquidité ${r.name}`} wide />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-5 sm:p-6">
                  <ChartPlaceholder
                    height={256}
                    title={loadingCellar ? "Chargement…" : "Aucune région à afficher"}
                    description={loadingCellar ? undefined : "La liquidité par région apparaît dès l'ajout de bouteilles."}
                  />
                </div>
              )}
            </Card>
          </div>

          {/* ─── Classement ─── */}
          <Card className={PANEL}>
            <PanelHeader title="Classement par liquidité" subtitle="Score décroissant">
              {selectedLevel && (
                <button
                  type="button"
                  onClick={() => setSelectedLevel(null)}
                  className="text-xs font-medium text-wine underline-offset-2 hover:underline"
                >
                  Retirer le filtre « {liquidityLevels.find((l) => l.id === selectedLevel)?.label} »
                </button>
              )}
              <span className="label text-slate">
                {hasBottles ? `${ranking.length} référence${ranking.length > 1 ? "s" : ""}` : PLACEHOLDER}
              </span>
            </PanelHeader>

            {visibleRanking.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px]">
                    <caption className="sr-only">
                      Bouteilles de votre cave classées par score de liquidité décroissant
                    </caption>
                    <thead>
                      <tr className="border-b border-line">
                        <th scope="col" className={cn(TH, "text-left")}>
                          Bouteille
                        </th>
                        <th scope="col" className={cn(TH, "text-left")}>
                          Score
                        </th>
                        <th scope="col" className={cn(TH, "text-left")}>
                          Tendance 12 m
                        </th>
                        <th scope="col" className={cn(TH, "text-right")}>
                          Délai estimé
                        </th>
                        <th scope="col" className={cn(TH, "text-right")}>
                          Valeur déclarée
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {visibleRanking.map((bottle) => {
                        const level = liquidityLevels.find((l) => l.id === levelOf(bottle.liquidite));
                        return (
                          <tr key={bottle.id} className="transition-colors hover:bg-paper/70">
                            <td className={cn(TD, "min-w-[14rem]")}>
                              <Link href={`/dashboard/bottle/${bottle.id}`} className="group block">
                                <span className="text-sm font-medium text-ink group-hover:text-wine">
                                  {bottle.nom} {bottle.millesime}
                                </span>
                                <span className="mt-0.5 block text-xs text-slate">
                                  {bottle.appellation || regionLabel(bottle.region)}
                                  {bottle.quantite > 1 ? ` · ${bottle.quantite} bouteilles` : ""}
                                </span>
                              </Link>
                            </td>
                            <td className={TD}>
                              <ScoreBar score={bottle.liquidite} label={`Liquidité ${bottle.nom}`} />
                            </td>
                            <td className={TD}>
                              <TrendCell value={bottle.tendance12m} />
                            </td>
                            <td className={cn(TD, "whitespace-nowrap text-right")}>
                              <span className={cn("text-xs font-medium tabular-nums", level?.text ?? "text-ink")}>
                                {level?.delay ?? PLACEHOLDER}
                              </span>
                            </td>
                            <td className={cn(TD, "whitespace-nowrap text-right")}>
                              <span className="text-sm font-semibold tabular-nums text-ink">
                                {formatEur(bottleValue(bottle))}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {ranking.length > RANKING_PREVIEW && (
                  <div className="flex justify-center border-t border-line py-3">
                    <button
                      type="button"
                      onClick={() => setShowAll((value) => !value)}
                      aria-expanded={showAll}
                      className="text-xs font-medium text-wine underline-offset-2 hover:underline"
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

          {/* ─── Conseil patrimonial ─── */}
          <section className="rounded-md bg-oxblood px-5 py-7 text-paper sm:px-8 sm:py-8">
            <h3 className="label text-gold">Conseil patrimonial</h3>
            {globalScore !== null && globalLevel ? (
              <p className="display mt-4 max-w-3xl text-2xl leading-[1.15] sm:text-3xl">
                Votre cave présente un score de liquidité global de{" "}
                <strong className="font-normal text-gold">{Math.round(globalScore)}/100</strong> (niveau{" "}
                {globalLevelDef?.label.toLowerCase()}).{" "}
                <em>
                  {globalLevel === "haute" && "Une large part peut être revendue rapidement au prix du marché."}
                  {globalLevel === "moyenne" && "La revente d'une partie peut demander de 1 à 3 mois."}
                  {globalLevel === "basse" && "La revente d'une part importante pourrait prendre plus de 3 mois."}
                </em>
              </p>
            ) : (
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-paper/75">
                {loadingCellar
                  ? "Calcul en cours…"
                  : "Le conseil s'appuie sur le score de liquidité de vos bouteilles. Ajoutez des bouteilles à votre cave pour l'obtenir."}
              </p>
            )}
            {globalScore !== null && globalLevel && highShare !== null && (
              <p className="mt-4 text-sm text-paper/75">
                {formatPct(highShare, { signed: false })} de la valeur est en liquidité haute
                {lowShare !== null && lowShare > 0 && <>, {formatPct(lowShare, { signed: false })} en liquidité basse</>}.
              </p>
            )}
            <ul className="mt-6 grid gap-x-8 gap-y-3 border-t border-paper/15 pt-5 sm:grid-cols-3">
              {[
                "Diversifiez vers des appellations très liquides",
                "Privilégiez les millésimes cotés",
                "Suivez le volume de transactions avant d'acheter",
              ].map((tip, index) => (
                <li key={tip} className="flex gap-3 text-sm text-paper/85">
                  <span className="label mt-0.5 text-gold" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>

          <p className="label pb-2 text-center text-slate">
            Score pondéré par la valeur · recalculé à chaque modification de votre cave
          </p>
        </div>
      </main>
    </div>
  );
}
