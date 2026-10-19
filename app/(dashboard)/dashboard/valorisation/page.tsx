"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  Shield,
  Database,
  BarChart3,
  TrendingUp,
  TrendingDown,
  ArrowLeft,
  Calendar,
  FileText,
  Target,
  Search,
  Layers,
  RefreshCw,
  Wine,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import { fetchBottleInsight, type BottleInsight, type MarketSourceStatus } from "@/lib/api";
import { useCellar, useLiveQuery, useMarketOverview, useMarketSources } from "@/lib/realtime";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { ChartPlaceholder, DataNotice, EmptyState } from "@/components/dashboard/template-state";
import {
  PLACEHOLDER,
  REGION_COLORS,
  formatDate,
  formatDateTime,
  formatEur,
  formatEurCompact,
  formatNumber,
  formatPct,
  formatRelativeTime,
  regionLabel,
} from "@/components/dashboard/format";
import {
  aggregateByRegion,
  filterHistoryByMonths,
  historyChangePct,
  historyTickFormatter,
  settleWithConcurrency,
  topBottlesByValue,
  useNow,
  usePortfolioHistory,
} from "@/components/dashboard/portfolio-history";

/* ─── Constantes ─── */

/** Nombre maximal de références dont on charge la valorisation détaillée. */
const INSIGHTS_MAX_BOTTLES = 100;

const TIME_RANGES = [
  { key: "6m", label: "6 mois", months: 6 },
  { key: "1a", label: "1 an", months: 12 },
  { key: "2a", label: "2 ans", months: 24 },
  { key: "5a", label: "5 ans", months: 60 },
] as const;

type TimeRange = (typeof TIME_RANGES)[number]["key"];

/* ─── Methodology steps (explication statique du calcul) ─── */

const methodologySteps = [
  {
    step: 1,
    title: "Collecte des données",
    description:
      "Import des ventes conclues (enchères, bourses, plateformes) et des prix marchands depuis les sources configurées ci-dessous, convertis en euros et ramenés au format 75 cl.",
    icon: Database,
  },
  {
    step: 2,
    title: "Identification",
    description:
      "Rapprochement de chaque bouteille avec le référentiel par domaine, appellation, millésime et format, pour ne retenir que des comparables pertinents.",
    icon: Search,
  },
  {
    step: 3,
    title: "Calcul",
    description:
      "Médiane pondérée des ventes comparables, chaque vente étant pondérée par sa récence (demi-vie de 12 mois) et son format ; la fourchette correspond aux quartiles pondérés. Sans comparable, aucune cote n'est publiée.",
    icon: BarChart3,
  },
  {
    step: 4,
    title: "Scoring",
    description:
      "Attribution d’un Score de Confiance (fiabilité de l’estimation) et d’un Score de Liquidité (facilité de revente).",
    icon: Target,
  },
  {
    step: 5,
    title: "Rapport",
    description:
      "Génération d’un rapport de valorisation horodaté ; au-delà d’un seuil de valeur, le rapport peut être soumis à la revue et à la signature d’un expert.",
    icon: FileText,
  },
];

/* ─── Libellés des sources ─── */

const SOURCE_KIND_LABELS: Record<string, string> = {
  maison_encheres: "Enchères",
  bourse: "Bourse",
  agregateur_prix: "Agrégateur de prix",
  marketplace: "Marketplace",
  referentiel: "Référentiel",
  notes_critiques: "Notes de critiques",
  change: "Taux de change",
  interne: "Interne",
};

function sourceInitials(name: string): string {
  const words = name.replace(/[’']/g, "").split(/[\s-]+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2);
}

function sourceState(source: MarketSourceStatus): { label: string; className: string } {
  if (!source.configured) return { label: "Non configurée", className: "bg-surface-bg text-slate border-surface-border" };
  if (!source.enabled) return { label: "Désactivée", className: "bg-surface-bg text-slate border-surface-border" };
  if (source.lastStatus === "echec") return { label: "Échec", className: "bg-red-50 text-red-700 border-red-200" };
  if (source.lastStatus === "partiel") return { label: "Partielle", className: "bg-amber-50 text-amber-700 border-amber-200" };
  return { label: "Configurée", className: "bg-green-50 text-green-700 border-green-200" };
}

/* ─── Tooltips ─── */

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ value: number; payload: { date: string } }>;
}) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white border border-surface-border rounded-lg p-3 shadow-lg">
        <p className="text-xs text-slate mb-1">{formatDate(payload[0].payload.date)}</p>
        <p className="text-sm font-bold text-charcoal">{formatEur(payload[0].value)}</p>
      </div>
    );
  }
  return null;
}

interface RegionRow {
  region: string;
  label: string;
  valeur: number;
  pourcentage: number;
  bouteilles: number;
  color: string;
}

function BarTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: RegionRow }> }) {
  if (active && payload && payload.length) {
    const d = payload[0].payload;
    return (
      <div className="bg-white border border-surface-border rounded-lg p-3 shadow-lg">
        <p className="text-xs font-semibold text-charcoal mb-1">{d.label}</p>
        <p className="text-sm font-bold text-charcoal">{formatEur(d.valeur)}</p>
        <p className="text-xs text-slate">
          {formatPct(d.pourcentage, { signed: false })} &middot; {formatNumber(d.bouteilles)} btl
        </p>
      </div>
    );
  }
  return null;
}

/* ─── Main page component ─── */

interface InsightsResult {
  insights: BottleInsight[];
  failed: number;
}

export default function ValorisationPage() {
  const [timeRange, setTimeRange] = useState<TimeRange>("1a");
  const now = useNow();

  const cellar = useCellar();
  const overview = useMarketOverview();
  const sources = useMarketSources();
  const bottles = cellar.data;
  const history = usePortfolioHistory(bottles);

  const isEmpty = bottles !== null && bottles.length === 0;
  const hasBottles = bottles !== null && bottles.length > 0;
  const loadingCellar = cellar.loading && bottles === null;

  /* Valorisations détaillées (fourchettes) des références les plus valorisées. */
  const insightBottles = useMemo(
    () => (bottles ? topBottlesByValue(bottles, INSIGHTS_MAX_BOTTLES) : []),
    [bottles],
  );
  const insightIds = useMemo(() => insightBottles.map((bottle) => bottle.id).sort(), [insightBottles]);
  const insights = useLiveQuery<InsightsResult>({
    privateData: true,
    key: `insights:${insightIds.join(",")}`,
    fetcher: async () => {
      const settled = await settleWithConcurrency(insightIds, (id) => fetchBottleInsight(id));
      const fulfilled = settled.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
      if (insightIds.length > 0 && fulfilled.length === 0) {
        const first = settled[0];
        throw first.status === "rejected" && first.reason instanceof Error
          ? first.reason
          : new Error("Valorisations indisponibles");
      }
      return { insights: fulfilled, failed: settled.length - fulfilled.length };
    },
    topics: ["cellar"],
    tables: [{ table: "wine_market_summary" }],
    pollMs: 60_000,
    debounceMs: 3_000,
    enabled: insightIds.length > 0,
  });

  const summary = useMemo(() => {
    if (!insights.data || !bottles) return null;
    const quantities = new Map(bottles.map((bottle) => [bottle.id, bottle.quantite]));
    let low = 0;
    let mid = 0;
    let high = 0;
    let valid = 0;
    let insufficient = 0;
    let suspended = 0;
    let latestAsOf = NaN;
    for (const insight of insights.data.insights) {
      const valuation = insight.valuation;
      const quantity = quantities.get(insight.bottle.id) ?? insight.bottle.quantite;
      const asOf = Date.parse(valuation.asOf);
      if (Number.isFinite(asOf) && !(asOf <= latestAsOf)) latestAsOf = asOf;
      if (valuation.status === "valide" && valuation.estimatedMid !== null) {
        const m = valuation.estimatedMid;
        low += (valuation.estimatedLow ?? m) * quantity;
        mid += m * quantity;
        high += (valuation.estimatedHigh ?? m) * quantity;
        valid += 1;
      } else if (valuation.status === "suspendue") {
        suspended += 1;
      } else {
        insufficient += 1;
      }
    }
    return {
      low,
      mid,
      high,
      valid,
      insufficient,
      suspended,
      failed: insights.data.failed,
      asOf: Number.isFinite(latestAsOf) ? latestAsOf : null,
    };
  }, [insights.data, bottles]);

  const hasValuation = hasBottles && summary !== null && summary.valid > 0;
  const changePct = historyChangePct(history.points);

  /* Historique filtré par période. */
  const referenceTime = useMemo(() => {
    const last = history.points[history.points.length - 1];
    return history.updatedAt ?? (last ? Date.parse(last.date) : 0);
  }, [history.points, history.updatedAt]);
  const months = TIME_RANGES.find((range) => range.key === timeRange)?.months ?? 12;
  const chartData = useMemo(
    () => filterHistoryByMonths(history.points, months, referenceTime),
    [history.points, months, referenceTime],
  );
  const tickFormatter = useMemo(() => historyTickFormatter(chartData), [chartData]);

  /* Répartition par région (valeur en cave). */
  const regionData = useMemo<RegionRow[]>(
    () =>
      (bottles ? aggregateByRegion(bottles) : []).map((region) => ({
        region: region.region,
        label: regionLabel(region.region),
        valeur: region.value,
        pourcentage: region.pct,
        bouteilles: region.bottles,
        color: REGION_COLORS[region.region] ?? REGION_COLORS.Autre,
      })),
    [bottles],
  );

  /* Sources et totaux de marché. */
  const marketOverview = overview.data;
  const databaseConfigured = marketOverview?.databaseConfigured ?? null;
  // Sans Supabase, le serveur collecte les sources publiques en mémoire : des données existent.
  const hasMarketStore = Boolean(marketOverview && (marketOverview.databaseConfigured || marketOverview.storage === "memoire"));
  const sourceList = useMemo(() => sources.data ?? marketOverview?.sources ?? [], [sources.data, marketOverview]);
  const lastSync = useMemo(() => {
    const times = sourceList
      .map((source) => (source.lastSyncAt ? Date.parse(source.lastSyncAt) : NaN))
      .filter((time) => Number.isFinite(time));
    return times.length > 0 ? Math.max(...times) : null;
  }, [sourceList]);
  const noMarketData =
    hasMarketStore &&
    marketOverview !== null &&
    // Des indices vides ne veulent pas dire « rien d'importé » : ils exigent des ventes conclues.
    marketOverview.totals.observations === 0;

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-7xl mx-auto space-y-8">
          {/* ── Back link ── */}
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-slate hover:text-wine transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Retour au tableau de bord
          </Link>

          {/* ── Page header ── */}
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-charcoal">Valorisation</h2>
              <p className="text-slate text-sm mt-1">Méthodologie et performance de votre cave</p>
            </div>
            <RealtimeIndicator status={insights.status} updatedAt={insights.updatedAt ?? cellar.updatedAt} />
          </div>

          {cellar.error && <DataNotice kind="error" onRetry={() => void cellar.refresh()} />}

          {isEmpty && (
            <Card className="border-surface-border bg-white">
              <EmptyState
                icon={Wine}
                title="Votre cave est vide"
                description="La valorisation, son historique et la répartition par région se calculent à partir de vos bouteilles."
                action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
                compact
              />
            </Card>
          )}

          {/* ═══════════════════════════════════════════
              Section 1 — Valuation Summary
          ═══════════════════════════════════════════ */}
          <Card className="p-6 border-surface-border bg-white" aria-busy={loadingCellar || insights.loading}>
            <div className="flex flex-col lg:flex-row lg:items-center gap-6">
              {/* Left — main valuation */}
              <div className="lg:flex-1 space-y-2">
                <p className="text-xs text-slate uppercase tracking-wider font-medium">
                  Valeur de marché estimée (bouteilles cotées)
                </p>
                <span className="text-4xl font-bold text-charcoal font-mono">
                  {hasValuation ? formatEur(summary.mid) : PLACEHOLDER}
                </span>
                {hasValuation && changePct !== null && history.points.length > 0 && (
                  <div className="flex items-center gap-1.5 mt-2">
                    {changePct < 0 ? (
                      <TrendingDown className="w-4 h-4 text-red-600" aria-hidden="true" />
                    ) : (
                      <TrendingUp className="w-4 h-4 text-green-600" aria-hidden="true" />
                    )}
                    <span className={cn("text-sm font-medium", changePct < 0 ? "text-red-600" : "text-green-600")}>
                      {formatPct(changePct)}
                    </span>
                    <span className="text-xs text-slate">depuis le {formatDate(history.points[0].date)}</span>
                  </div>
                )}
                {hasBottles && summary && (
                  <div className="text-xs text-slate space-y-1 mt-2">
                    <p>
                      {summary.valid} référence{summary.valid > 1 ? "s" : ""} valorisée
                      {summary.valid > 1 ? "s" : ""} sur {bottles.length}
                      {bottles.length > INSIGHTS_MAX_BOTTLES &&
                        ` (calcul limité aux ${INSIGHTS_MAX_BOTTLES} références les plus valorisées)`}
                      .
                    </p>
                    {summary.insufficient > 0 && (
                      <p className="text-amber-700">
                        {summary.insufficient} référence{summary.insufficient > 1 ? "s" : ""} sans cote (données
                        insuffisantes : moins de 3 ventes comparables), exclue{summary.insufficient > 1 ? "s" : ""} du
                        total.
                      </p>
                    )}
                    {summary.suspended > 0 && (
                      <p className="text-amber-700">
                        {summary.suspended} référence{summary.suspended > 1 ? "s" : ""} à valorisation suspendue
                        (incohérences à vérifier), exclue{summary.suspended > 1 ? "s" : ""} du total.
                      </p>
                    )}
                    {summary.failed > 0 && (
                      <p className="text-red-600">
                        {summary.failed} valorisation{summary.failed > 1 ? "s" : ""} n&apos;a pas pu être chargée
                        {summary.failed > 1 ? "s" : ""}.
                      </p>
                    )}
                  </div>
                )}
                {hasBottles && summary && summary.valid === 0 && (
                  <DataNotice kind="insufficient" description="Aucune de vos références ne dispose encore d'une cote fondée sur des ventes comparables. Le total s'affichera dès qu'une cote sera disponible." />
                )}
                {hasBottles && insights.error && (
                  <DataNotice
                    kind="error"
                    title="Valorisations indisponibles"
                    onRetry={() => void insights.refresh()}
                  />
                )}
                <p className="text-xs text-slate mt-3 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  Dernière mise à jour : {summary?.asOf ? formatDateTime(summary.asOf) : PLACEHOLDER}
                </p>
              </div>

              {/* Right — mini KPIs */}
              <div className="grid grid-cols-3 gap-4">
                <div className="p-4 bg-surface-bg rounded-xl border border-surface-border text-center">
                  <p className="text-xs text-slate mb-1">Fourchette basse</p>
                  <span className="text-lg font-bold text-charcoal font-mono">
                    {hasValuation ? formatEur(summary.low) : PLACEHOLDER}
                  </span>
                </div>
                <div className="p-4 bg-wine/5 rounded-xl border border-wine/15 text-center">
                  <p className="text-xs text-wine font-medium mb-1">Valorisation médiane</p>
                  <span className="text-lg font-bold text-wine font-mono">
                    {hasValuation ? formatEur(summary.mid) : PLACEHOLDER}
                  </span>
                </div>
                <div className="p-4 bg-surface-bg rounded-xl border border-surface-border text-center">
                  <p className="text-xs text-slate mb-1">Fourchette haute</p>
                  <span className="text-lg font-bold text-charcoal font-mono">
                    {hasValuation ? formatEur(summary.high) : PLACEHOLDER}
                  </span>
                </div>
              </div>
            </div>
          </Card>

          {/* ═══════════════════════════════════════════
              Section 2 — Performance Chart
          ═══════════════════════════════════════════ */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Évolution de la valorisation</h3>
                <p className="text-xs text-slate mt-0.5">
                  Somme des valorisations médianes enregistrées, aux quantités actuelles
                  {history.totalCount > history.includedCount &&
                    ` (${history.includedCount} références les plus valorisées sur ${history.totalCount})`}
                </p>
              </div>
              <div
                className="flex gap-1 bg-surface-bg rounded-lg p-0.5 border border-surface-border"
                role="group"
                aria-label="Période affichée"
              >
                {TIME_RANGES.map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTimeRange(key)}
                    aria-pressed={timeRange === key}
                    className={cn(
                      "px-3 py-1.5 text-xs font-medium rounded-md transition-all",
                      timeRange === key ? "bg-wine text-white shadow-sm" : "text-slate hover:text-charcoal",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {history.error && history.points.length === 0 ? (
              <ChartPlaceholder
                height={300}
                title="Historique indisponible"
                description="Les versions de valorisation n'ont pas pu être chargées."
                action={{ label: "Réessayer", onClick: () => void history.refresh() }}
              />
            ) : isEmpty ? (
              <ChartPlaceholder
                height={300}
                title="Aucune bouteille à valoriser"
                description="La courbe se construira à partir des valorisations de vos bouteilles."
                action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
              />
            ) : loadingCellar || history.loading ? (
              <ChartPlaceholder height={300} title="Chargement de l'historique…" />
            ) : history.points.length < 2 ? (
              <ChartPlaceholder
                height={300}
                title="Historique en cours de constitution"
                description="Un point est enregistré à chaque réévaluation de vos bouteilles. La courbe apparaîtra dès que deux dates de valorisation seront disponibles."
              />
            ) : chartData.length < 2 ? (
              <ChartPlaceholder
                height={300}
                title="Pas assez de points sur cette période"
                description={`Votre historique débute le ${formatDate(history.points[0].date)}. Choisissez une période plus longue.`}
              />
            ) : (
              <div
                role="img"
                aria-label={`Évolution de la valeur de la cave du ${formatDate(chartData[0].date)} au ${formatDate(chartData[chartData.length - 1].date)} : de ${formatEur(chartData[0].value)} à ${formatEur(chartData[chartData.length - 1].value)}`}
              >
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="valorisationGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#722F37" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#722F37" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8E2D9" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: "#78716C" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={tickFormatter}
                      minTickGap={24}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#78716C" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatEurCompact(v)}
                      width={56}
                      domain={["auto", "auto"]}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#722F37"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#valorisationGradient)"
                      dot={chartData.length <= 12}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {/* ═══════════════════════════════════════════
              Section 3 — Breakdown by Region
          ═══════════════════════════════════════════ */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-6 gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Répartition par région</h3>
                <p className="text-xs text-slate mt-0.5">Ventilation de la valeur en cave (valeur unitaire × quantité)</p>
              </div>
              <Badge className="bg-surface-bg text-slate border-surface-border text-xs">
                <Layers className="w-3 h-3 mr-1" aria-hidden="true" />
                {regionData.length > 0
                  ? `${regionData.length} région${regionData.length > 1 ? "s" : ""}`
                  : `${PLACEHOLDER} région`}
              </Badge>
            </div>

            {regionData.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Bar chart */}
                <div
                  role="img"
                  aria-label={`Valeur par région : ${regionData.map((r) => `${r.label} ${formatEur(r.valeur)}`).join(", ")}`}
                >
                  <ResponsiveContainer width="100%" height={Math.max(160, regionData.length * 52)}>
                    <BarChart data={regionData} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E8E2D9" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11, fill: "#78716C" }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => formatEurCompact(v)}
                      />
                      <YAxis
                        type="category"
                        dataKey="label"
                        tick={{ fontSize: 12, fill: "#1C1917" }}
                        axisLine={false}
                        tickLine={false}
                        width={110}
                      />
                      <Tooltip content={<BarTooltip />} cursor={{ fill: "#FAFAF7" }} />
                      <Bar dataKey="valeur" radius={[0, 6, 6, 0]} barSize={28}>
                        {regionData.map((entry) => (
                          <Cell key={entry.region} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Detail table */}
                <ul className="space-y-3">
                  {regionData.map((region) => (
                    <li
                      key={region.region}
                      className="flex items-center gap-4 p-3 rounded-xl hover:bg-surface-bg transition-colors"
                    >
                      <div
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: region.color }}
                        aria-hidden="true"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-sm font-medium text-charcoal">{region.label}</span>
                          <span className="text-sm font-bold text-charcoal font-mono">{formatEur(region.valeur)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex-1 mr-4">
                            <div className="w-full h-1.5 bg-surface-bg rounded-full overflow-hidden" aria-hidden="true">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${region.pourcentage}%`, backgroundColor: region.color }}
                              />
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-xs font-medium text-slate">
                              {formatPct(region.pourcentage, { signed: false })}
                            </span>
                            <span className="text-xs text-slate">{formatNumber(region.bouteilles)} btl</span>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <ChartPlaceholder
                height={260}
                title={loadingCellar ? "Chargement…" : "Aucune région à afficher"}
                description={loadingCellar ? undefined : "La répartition apparaîtra dès l'ajout de bouteilles à votre cave."}
                action={isEmpty ? { label: "Ajouter une bouteille", href: "/dashboard/cave" } : undefined}
              />
            )}
          </Card>

          {/* ═══════════════════════════════════════════
              Section 4 — Methodology Stepper
          ═══════════════════════════════════════════ */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-charcoal">Méthodologie de valorisation</h3>
              <p className="text-xs text-slate mt-0.5">
                Notre processus en 5 étapes pour estimer la valeur de chaque bouteille
              </p>
            </div>

            <ol className="relative">
              {methodologySteps.map((step, index) => {
                const Icon = step.icon;
                const isLast = index === methodologySteps.length - 1;

                return (
                  <li key={step.step} className="flex gap-4">
                    {/* Stepper rail */}
                    <div className="flex flex-col items-center" aria-hidden="true">
                      <div className="w-10 h-10 rounded-full bg-wine flex items-center justify-center shrink-0 shadow-sm shadow-wine/20">
                        <Icon className="w-4.5 h-4.5 text-white" />
                      </div>
                      {!isLast && <div className="w-px flex-1 bg-surface-border my-1" />}
                    </div>

                    {/* Step content */}
                    <div className={cn("pb-8", isLast && "pb-0")}>
                      <div className="flex items-center gap-2 mb-1">
                        <Badge className="bg-wine/5 text-wine border-wine/15 text-[10px] px-1.5 py-0">
                          Étape {step.step}
                        </Badge>
                      </div>
                      <h4 className="text-sm font-semibold text-charcoal mb-1">{step.title}</h4>
                      <p className="text-xs text-slate leading-relaxed max-w-xl">{step.description}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>

          {/* ═══════════════════════════════════════════
              Section 5 — Data Sources
          ═══════════════════════════════════════════ */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Sources de données</h3>
                <p className="text-xs text-slate mt-0.5">
                  État des sources de marché utilisées pour les cotes : configuration, dernière synchronisation et
                  volume d&apos;observations importées
                </p>
              </div>
              <RealtimeIndicator status={sources.status} updatedAt={sources.updatedAt} />
            </div>

            {databaseConfigured === false && !hasMarketStore && <DataNotice kind="database" className="mb-4" />}
            {marketOverview?.storage === "memoire" && (
              <DataNotice
                kind="database"
                className="mb-4"
                title="Données en mémoire (Supabase non configuré) : perdues au redémarrage"
                description="Les sources publiques sont collectées par le serveur ; configurez Supabase pour les conserver."
              />
            )}
            {noMarketData && <DataNotice kind="sync" className="mb-4" />}
            {sources.error && sourceList.length === 0 && (
              <DataNotice
                kind="error"
                title="Sources indisponibles"
                onRetry={() => void sources.refresh()}
                className="mb-4"
              />
            )}

            {sourceList.length > 0 ? (
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sourceList.map((source) => {
                  const state = sourceState(source);
                  return (
                    <li
                      key={source.id}
                      className="flex items-center gap-4 p-4 rounded-xl border border-surface-border hover:border-wine/20 transition-all hover:bg-wine/2"
                    >
                      <div
                        className="w-11 h-11 rounded-lg bg-charcoal flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        <span className="text-white text-xs font-bold tracking-tight">{sourceInitials(source.name)}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-charcoal truncate">{source.name}</p>
                          <Badge className={cn("text-[10px] px-1.5 py-0", state.className)}>{state.label}</Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <Badge className="bg-surface-bg text-slate border-surface-border text-[10px] px-1.5 py-0">
                            {SOURCE_KIND_LABELS[source.kind] ?? source.kind}
                          </Badge>
                          <span className="text-[11px] text-slate">
                            {formatNumber(source.observationsCount)} observation
                            {source.observationsCount > 1 ? "s" : ""}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate mt-0.5">
                          {source.lastSyncAt
                            ? `Synchronisée ${formatRelativeTime(source.lastSyncAt, now)}`
                            : "Jamais synchronisée"}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              !sources.error && (
                <EmptyState
                  icon={Database}
                  title={sources.loading ? "Chargement des sources…" : "Aucune source de marché déclarée"}
                  compact
                />
              )
            )}
          </Card>

          {/* ═══════════════════════════════════════════
              Section 6 — Trust Badges (chiffres réels)
          ═══════════════════════════════════════════ */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex items-center gap-4 p-5 bg-white rounded-xl border border-surface-border">
              <div className="w-10 h-10 rounded-full bg-wine/5 flex items-center justify-center shrink-0" aria-hidden="true">
                <Database className="w-5 h-5 text-wine" />
              </div>
              <div>
                <p className="text-sm font-bold text-charcoal">
                  {hasMarketStore ? formatNumber(marketOverview?.totals.wines) : PLACEHOLDER}{" "}
                  vins au référentiel
                </p>
                <p className="text-xs text-slate mt-0.5">
                  {hasMarketStore && marketOverview
                    ? `${formatNumber(marketOverview.totals.vintages)} millésime(s) observé(s) · ${formatNumber(marketOverview.totals.observations)} observations de marché importées`
                    : "Référentiel disponible après configuration de la base"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-5 bg-white rounded-xl border border-surface-border">
              <div className="w-10 h-10 rounded-full bg-gold/10 flex items-center justify-center shrink-0" aria-hidden="true">
                <RefreshCw className="w-5 h-5 text-gold" />
              </div>
              <div>
                <p className="text-sm font-bold text-charcoal">
                  {lastSync ? `Synchronisé ${formatRelativeTime(lastSync, now)}` : "Aucune synchronisation"}
                </p>
                <p className="text-xs text-slate mt-0.5">
                  {lastSync ? `Dernier import de marché : ${formatDateTime(lastSync)}` : "Les cotes apparaîtront après le premier import"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-5 bg-white rounded-xl border border-surface-border">
              <div className="w-10 h-10 rounded-full bg-green-50 flex items-center justify-center shrink-0" aria-hidden="true">
                <Shield className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm font-bold text-charcoal">Méthodologie documentée</p>
                <p className="text-xs text-slate mt-0.5">Étapes de calcul détaillées ci-dessus</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
