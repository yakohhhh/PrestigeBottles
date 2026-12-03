"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { ArrowLeft, ArrowDownRight, ArrowUpRight, Database, Wine } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { type MarketSourceStatus } from "@/lib/api";
import { useCellar, useCellarInsights, useMarketOverview, useMarketSources } from "@/lib/realtime";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { ChartPlaceholder, DataNotice, EmptyState } from "@/components/dashboard/template-state";
import {
  PLACEHOLDER,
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
  useNow,
  usePortfolioHistory,
} from "@/components/dashboard/portfolio-history";

/* ─── Constantes ─── */

const TIME_RANGES = [
  { key: "6m", label: "6 mois", months: 6 },
  { key: "1a", label: "1 an", months: 12 },
  { key: "2a", label: "2 ans", months: 24 },
  { key: "5a", label: "5 ans", months: 60 },
] as const;

type TimeRange = (typeof TIME_RANGES)[number]["key"];

/* ─── Méthode (explication statique du calcul) ─── */

const methodologySteps = [
  {
    title: "Collecte",
    description:
      "Ventes conclues (enchères, bourses, plateformes) et prix marchands des sources ci-dessous, convertis en euros et ramenés au format 75 cl.",
  },
  {
    title: "Identification",
    description:
      "Rapprochement par domaine, appellation, millésime et format : seuls les comparables pertinents sont retenus.",
  },
  {
    title: "Calcul",
    description:
      "Médiane pondérée par la récence (demi-vie de 12 mois) et le format ; la fourchette correspond aux quartiles pondérés. Sans comparable, aucune cote n’est publiée.",
  },
  {
    title: "Scores",
    description: "Score de confiance (fiabilité de l’estimation) et score de liquidité (facilité de revente).",
  },
  {
    title: "Rapport",
    description:
      "Rapport de valorisation horodaté ; au-delà d’un seuil de valeur, revue et signature d’un expert.",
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
  if (!source.configured) return { label: "Non configurée", className: "bg-status-stable/10 text-status-stable" };
  if (!source.enabled) return { label: "Désactivée", className: "bg-status-stable/10 text-status-stable" };
  if (source.lastStatus === "echec") return { label: "Échec", className: "bg-status-sell/10 text-status-sell" };
  if (source.lastStatus === "partiel") return { label: "Partielle", className: "bg-status-amber/10 text-status-amber" };
  return { label: "Configurée", className: "bg-status-good/10 text-status-good" };
}

/* ─── Gabarits locaux ─── */

const PANEL = "gap-0 rounded-md border-line bg-card p-0 shadow-none";
const AXIS_TICK = { fontSize: 10, fill: "var(--muted-foreground)", fontFamily: "var(--font-mono)" };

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
    <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        {subtitle && <p className="label mt-1 text-slate">{subtitle}</p>}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="px-5 py-4 sm:px-6">
      <p className="label text-slate">{label}</p>
      <p className="mt-2 text-xl font-semibold tabular-nums tracking-tight text-ink">{value}</p>
      {note && <p className="mt-1 text-xs text-slate">{note}</p>}
    </div>
  );
}

/* ─── Infobulle ─── */

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ value: number; payload: { date: string } }>;
}) {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-md border border-line bg-card px-3 py-2 shadow-[0_12px_26px_-12px_rgba(16,12,11,0.45)]">
        <p className="label text-slate">{formatDate(payload[0].payload.date)}</p>
        <p className="mt-1 text-sm font-semibold tabular-nums text-ink">{formatEur(payload[0].value)}</p>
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
}

/* ─── Main page component ─── */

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

  /*
   * Valorisations détaillées (fourchettes) de toute la cave, calculées côté
   * serveur et lues page par page (#257) : plus une requête par référence.
   */
  const cellarKey = useMemo(
    () => (bottles ? bottles.map((bottle) => `${bottle.id}:${bottle.quantite}`).sort().join(",") : ""),
    [bottles],
  );
  const insights = useCellarInsights(cellarKey, hasBottles);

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
    let toConfirm = 0;
    let rejected = 0;
    for (const insight of insights.data.items) {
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
      } else if (valuation.status === "rapprochement-a-confirmer") {
        // Rapprochement écarté par le membre (#254) : sans cote, il n'attend plus de décision.
        if (insight.marketMatch?.status === "infirme") rejected += 1;
        else toConfirm += 1;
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
      toConfirm,
      rejected,
      loaded: insights.data.items.length,
      total: insights.data.total,
      complete: insights.data.complete,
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

  const exclusions = hasBottles && summary ? summary.toConfirm + summary.rejected + summary.insufficient + summary.suspended : 0;
  const maxRegionValue = regionData.reduce((max, region) => Math.max(max, region.valeur), 0);
  /* Position de la médiane dans la fourchette (0 – 100 %). */
  const midPosition =
    hasValuation && summary.high > summary.low
      ? Math.max(0, Math.min(100, ((summary.mid - summary.low) / (summary.high - summary.low)) * 100))
      : 50;

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto bg-background px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl space-y-6">
          {/* ── En-tête ── */}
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
                <h2 className="display mt-3 text-4xl text-ink sm:text-5xl">Valorisation</h2>
                <p className="mt-3 text-sm text-slate">Estimation fondée sur des ventes conclues.</p>
              </div>
              <RealtimeIndicator status={insights.status} updatedAt={insights.updatedAt ?? cellar.updatedAt} />
            </div>
          </header>

          {cellar.error && <DataNotice kind="error" onRetry={() => void cellar.refresh()} />}

          {isEmpty && (
            <Card className={PANEL}>
              <EmptyState
                icon={Wine}
                title="Votre cave est vide"
                description="La valorisation se calcule à partir de vos bouteilles."
                action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
                compact
              />
            </Card>
          )}

          {/* ═══ Chiffre clé ═══ */}
          <Card className={PANEL} aria-busy={loadingCellar || insights.loading}>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <div className="px-5 py-7 sm:px-8 sm:py-9">
                <p className="label text-slate">Valeur de marché estimée (bouteilles cotées)</p>
                <p className="figure mt-4 text-[clamp(3rem,8vw,5.75rem)] text-ink">
                  {hasValuation ? formatEur(summary.mid) : PLACEHOLDER}
                </p>
                {hasValuation && changePct !== null && history.points.length > 0 && (
                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums",
                        changePct < 0 ? "bg-status-sell/10 text-status-sell" : "bg-status-good/10 text-status-good",
                      )}
                    >
                      {changePct < 0 ? (
                        <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {formatPct(changePct)}
                    </span>
                    <span className="label text-slate">depuis le {formatDate(history.points[0].date)}</span>
                  </div>
                )}
                {hasBottles && summary && summary.valid === 0 && (
                  <DataNotice
                    kind="insufficient"
                    className="mt-5"
                    description="Aucune référence n'a encore de cote fondée sur des ventes comparables. Le total s'affichera dès la première cote."
                  />
                )}
                {hasBottles && insights.error && (
                  <DataNotice
                    kind="error"
                    className="mt-5"
                    title="Valorisations indisponibles"
                    onRetry={() => void insights.refresh()}
                  />
                )}
              </div>

              {/* Fourchette */}
              <div className="flex flex-col justify-center border-t border-line px-5 py-7 sm:px-8 lg:border-l lg:border-t-0">
                <p className="label text-slate">Fourchette</p>
                <div className="relative mt-7 h-px bg-input" aria-hidden="true">
                  <span className="absolute -top-1.5 left-0 h-3 w-px bg-ink" />
                  <span className="absolute -top-1.5 right-0 h-3 w-px bg-ink" />
                  {hasValuation && (
                    <span
                      className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-wine"
                      style={{ left: `${midPosition}%` }}
                    />
                  )}
                </div>
                <dl className="mt-5 grid grid-cols-3 gap-3">
                  <div>
                    <dt className="label text-slate">Basse</dt>
                    <dd className="mt-1.5 text-base font-semibold tabular-nums text-ink sm:text-lg">
                      {hasValuation ? formatEur(summary.low) : PLACEHOLDER}
                    </dd>
                  </div>
                  <div className="text-center">
                    <dt className="label text-wine">Médiane</dt>
                    <dd className="mt-1.5 text-base font-semibold tabular-nums text-wine sm:text-lg">
                      {hasValuation ? formatEur(summary.mid) : PLACEHOLDER}
                    </dd>
                  </div>
                  <div className="text-right">
                    <dt className="label text-slate">Haute</dt>
                    <dd className="mt-1.5 text-base font-semibold tabular-nums text-ink sm:text-lg">
                      {hasValuation ? formatEur(summary.high) : PLACEHOLDER}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Couverture : ce qui entre dans le total, ce qui en est exclu */}
            <div className="grid grid-cols-1 border-t border-line md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:divide-x md:divide-line">
              <div className="px-5 py-4 sm:px-8">
                <p className="label text-slate">Dernière mise à jour</p>
                <p className="mt-1.5 text-sm tabular-nums text-ink">
                  {summary?.asOf ? formatDateTime(summary.asOf) : PLACEHOLDER}
                </p>
              </div>
              <div className="border-t border-line px-5 py-4 sm:px-8 md:border-t-0">
                <p className="label text-slate">Couverture</p>
                {hasBottles && summary ? (
                  <div className="mt-1.5 space-y-1 text-sm text-ink">
                    <p>
                      {summary.valid} référence{summary.valid > 1 ? "s" : ""} valorisée
                      {summary.valid > 1 ? "s" : ""} sur {summary.total}
                      {summary.loaded < summary.total &&
                        ` (${formatNumber(summary.loaded)} chargée${summary.loaded > 1 ? "s" : ""} sur ${formatNumber(summary.total)}${summary.complete ? "" : ", chargement des suivantes…"})`}
                      .
                    </p>
                    {exclusions > 0 && (
                      <div className="space-y-1 border-l-2 border-status-amber pl-3 text-xs leading-relaxed text-slate">
                        {summary.toConfirm > 0 && (
                          <p>
                            {summary.toConfirm} référence{summary.toConfirm > 1 ? "s" : ""} à confirmer (rapprochement
                            incertain, à valider sur sa fiche), exclue{summary.toConfirm > 1 ? "s" : ""} du total.
                          </p>
                        )}
                        {summary.rejected > 0 && (
                          <p>
                            {summary.rejected} référence{summary.rejected > 1 ? "s" : ""} sans cote (rapprochement écarté
                            sur sa fiche), exclue{summary.rejected > 1 ? "s" : ""} du total.
                          </p>
                        )}
                        {summary.insufficient > 0 && (
                          <p>
                            {summary.insufficient} référence{summary.insufficient > 1 ? "s" : ""} sans cote (données
                            insuffisantes : moins de 3 ventes comparables), exclue{summary.insufficient > 1 ? "s" : ""} du
                            total.
                          </p>
                        )}
                        {summary.suspended > 0 && (
                          <p>
                            {summary.suspended} référence{summary.suspended > 1 ? "s" : ""} à valorisation suspendue
                            (incohérences à vérifier), exclue{summary.suspended > 1 ? "s" : ""} du total.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="mt-1.5 text-sm text-slate">{PLACEHOLDER}</p>
                )}
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:items-start">
            {/* ═══ Évolution ═══ */}
            <Card className={PANEL}>
              <PanelHeader
                title="Évolution de la valorisation"
                subtitle={
                  <>
                    Médianes enregistrées · quantités actuelles
                    {history.totalCount > history.includedCount &&
                      ` · ${history.includedCount} références les plus valorisées sur ${history.totalCount}`}
                  </>
                }
              >
                <div
                  className="inline-flex rounded-md border border-line p-0.5"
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
                        "label h-8 rounded-[4px] px-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
                        timeRange === key ? "bg-ink text-paper-hi" : "text-slate hover:text-ink",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </PanelHeader>
              <div className="p-5 sm:p-6">
                {history.error && history.points.length === 0 ? (
                  <ChartPlaceholder
                    height={340}
                    title="Historique indisponible"
                    description="Les versions de valorisation n'ont pas pu être chargées."
                    action={{ label: "Réessayer", onClick: () => void history.refresh() }}
                  />
                ) : isEmpty ? (
                  <ChartPlaceholder
                    height={340}
                    title="Aucune bouteille à valoriser"
                    description="La courbe se construira à partir de vos bouteilles."
                    action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
                  />
                ) : loadingCellar || history.loading ? (
                  <ChartPlaceholder height={340} title="Chargement de l'historique…" />
                ) : history.points.length < 2 ? (
                  <ChartPlaceholder
                    height={340}
                    title="Historique en cours de constitution"
                    description="Un point est enregistré à chaque réévaluation. La courbe apparaît dès deux dates de valorisation."
                  />
                ) : chartData.length < 2 ? (
                  <ChartPlaceholder
                    height={340}
                    title="Pas assez de points sur cette période"
                    description={`Votre historique débute le ${formatDate(history.points[0].date)}. Choisissez une période plus longue.`}
                  />
                ) : (
                  <div
                    role="img"
                    aria-label={`Évolution de la valeur de la cave du ${formatDate(chartData[0].date)} au ${formatDate(chartData[chartData.length - 1].date)} : de ${formatEur(chartData[0].value)} à ${formatEur(chartData[chartData.length - 1].value)}`}
                  >
                    <ResponsiveContainer width="100%" height={340}>
                      <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                        <defs>
                          <linearGradient id="valorisationGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
                            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="var(--border)" vertical={false} />
                        <XAxis
                          dataKey="date"
                          tick={AXIS_TICK}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={tickFormatter}
                          minTickGap={24}
                          tickMargin={8}
                        />
                        <YAxis
                          tick={AXIS_TICK}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v: number) => (Math.abs(v) < 100_000 ? formatEur(v) : formatEurCompact(v))}
                          width={64}
                          domain={["auto", "auto"]}
                        />
                        <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--foreground)", strokeOpacity: 0.4 }} />
                        <Area
                          type="monotone"
                          dataKey="value"
                          stroke="var(--chart-1)"
                          strokeWidth={1.75}
                          fillOpacity={1}
                          fill="url(#valorisationGradient)"
                          dot={chartData.length <= 12 ? { r: 2.5, fill: "var(--card)", stroke: "var(--chart-1)", strokeWidth: 1.5 } : false}
                          activeDot={{ r: 4, fill: "var(--card)", stroke: "var(--chart-1)", strokeWidth: 1.5 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </Card>

            {/* ═══ Répartition par région ═══ */}
            <Card className={PANEL}>
              <PanelHeader title="Répartition par région" subtitle="Valeur unitaire × quantité">
                <span className="label text-slate">
                  {regionData.length > 0
                    ? `${regionData.length} région${regionData.length > 1 ? "s" : ""}`
                    : `${PLACEHOLDER} région`}
                </span>
              </PanelHeader>
              {regionData.length > 0 ? (
                <ul
                  className="divide-y divide-line"
                  aria-label={`Valeur par région : ${regionData.map((r) => `${r.label} ${formatEur(r.valeur)}`).join(", ")}`}
                >
                  {regionData.map((region) => (
                    <li key={region.region} className="px-5 py-3.5 sm:px-6">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium text-ink">{region.label}</span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                          {formatEur(region.valeur)}
                        </span>
                      </div>
                      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-paper-deep" aria-hidden="true">
                        <div
                          className="h-full rounded-full bg-wine"
                          style={{ width: `${maxRegionValue > 0 ? (region.valeur / maxRegionValue) * 100 : 0}%` }}
                        />
                      </div>
                      <div className="label mt-2 flex justify-between text-slate">
                        <span>{formatNumber(region.bouteilles)} btl</span>
                        <span className="tabular-nums">{formatPct(region.pourcentage, { signed: false })}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-5 sm:p-6">
                  <ChartPlaceholder
                    height={260}
                    title={loadingCellar ? "Chargement…" : "Aucune région à afficher"}
                    description={loadingCellar ? undefined : "La répartition apparaît dès l'ajout de bouteilles."}
                    action={isEmpty ? { label: "Ajouter une bouteille", href: "/dashboard/cave" } : undefined}
                  />
                </div>
              )}
            </Card>
          </div>

          {/* ═══ Méthode ═══ */}
          <Card className={PANEL}>
            <PanelHeader title="Méthode de valorisation" subtitle="Cinq étapes, de la vente conclue au rapport" />
            <ol className="grid grid-cols-1 divide-y divide-line md:grid-cols-5 md:divide-x md:divide-y-0">
              {methodologySteps.map((step, index) => (
                <li key={step.title} className="grid grid-cols-[3rem_1fr] gap-x-3 px-5 py-5 sm:px-6 md:block">
                  <span className="figure text-3xl text-wine" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h4 className="text-sm font-semibold text-ink md:mt-3">{step.title}</h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          {/* ═══ Sources de données ═══ */}
          <Card className={PANEL}>
            <PanelHeader title="Sources de données" subtitle="Configuration · synchronisation · volume importé">
              <RealtimeIndicator status={sources.status} updatedAt={sources.updatedAt} />
            </PanelHeader>

            <div className="grid grid-cols-2 divide-x divide-line border-b border-line lg:grid-cols-4 [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(-n+2)]:border-line lg:[&>*:nth-child(-n+2)]:border-b-0 [&>*:nth-child(3)]:border-l-0 lg:[&>*:nth-child(3)]:border-l">
              <Tile
                label="Vins au référentiel"
                value={hasMarketStore ? formatNumber(marketOverview?.totals.wines) : PLACEHOLDER}
              />
              <Tile
                label="Millésimes observés"
                value={hasMarketStore && marketOverview ? formatNumber(marketOverview.totals.vintages) : PLACEHOLDER}
              />
              <Tile
                label="Observations importées"
                value={hasMarketStore && marketOverview ? formatNumber(marketOverview.totals.observations) : PLACEHOLDER}
              />
              <Tile
                label="Dernier import"
                value={lastSync ? formatRelativeTime(lastSync, now) : PLACEHOLDER}
                note={lastSync ? formatDateTime(lastSync) : "Aucune synchronisation"}
              />
            </div>

            {(databaseConfigured === false && !hasMarketStore) ||
            marketOverview?.storage === "memoire" ||
            noMarketData ||
            (sources.error && sourceList.length === 0) ? (
              <div className="space-y-3 border-b border-line p-5 sm:p-6">
                {databaseConfigured === false && !hasMarketStore && <DataNotice kind="database" />}
                {marketOverview?.storage === "memoire" && (
                  <DataNotice
                    kind="database"
                    title="Données en mémoire (Supabase non configuré) : perdues au redémarrage"
                    description="Les sources publiques sont collectées par le serveur ; configurez Supabase pour les conserver."
                  />
                )}
                {noMarketData && <DataNotice kind="sync" />}
                {sources.error && sourceList.length === 0 && (
                  <DataNotice kind="error" title="Sources indisponibles" onRetry={() => void sources.refresh()} />
                )}
              </div>
            ) : null}

            {sourceList.length > 0 ? (
              <ul className="grid grid-cols-1 divide-y divide-line md:grid-cols-2 md:divide-y-0 md:[&>li]:border-b md:[&>li]:border-line md:[&>li:nth-child(odd)]:border-r">
                {sourceList.map((source) => {
                  const state = sourceState(source);
                  return (
                    <li key={source.id} className="flex items-start gap-4 px-5 py-4 sm:px-6">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-paper"
                        aria-hidden="true"
                      >
                        <span className="font-mono text-[11px] font-medium text-ink">{sourceInitials(source.name)}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <p className="truncate text-sm font-medium text-ink">{source.name}</p>
                          <Badge variant="outline" className={cn("rounded-full border-transparent", state.className)}>
                            {state.label}
                          </Badge>
                        </div>
                        <p className="label mt-1.5 text-slate">
                          {SOURCE_KIND_LABELS[source.kind] ?? source.kind} ·{" "}
                          {source.lastSyncAt
                            ? `Synchronisée ${formatRelativeTime(source.lastSyncAt, now)}`
                            : "Jamais synchronisée"}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums text-ink">
                          {formatNumber(source.observationsCount)}
                        </p>
                        <p className="label mt-1.5 text-slate">obs.</p>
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
        </div>
      </main>
    </div>
  );
}
