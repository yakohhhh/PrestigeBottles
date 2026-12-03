"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  ArrowDownRight,
  ArrowUpRight,
  Wine,
  FileDown,
  Search,
  Bell,
  AlertTriangle,
  Plus,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { useAlerts, useCellar, useLiveQuery, usePortfolioAnalytics } from "@/lib/realtime";
import type { AlertSeverity, Bottle, CellarAlert } from "@/lib/api";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { ChartPlaceholder, DataNotice, EmptyState } from "@/components/dashboard/template-state";
import {
  PLACEHOLDER,
  regionColor,
  formatDate,
  formatEur,
  formatEurCompact,
  formatNumber,
  formatPct,
  formatRelativeTime,
  formatScore,
  regionLabel,
} from "@/components/dashboard/format";
import {
  aggregateByRegion,
  cellarTotals,
  filterHistoryByMonths,
  historyTickFormatter,
  useNow,
  usePortfolioHistory,
} from "@/components/dashboard/portfolio-history";

/* ------------------------------------------------------------------ */
/*  SESSION                                                            */
/* ------------------------------------------------------------------ */

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

async function fetchSessionUser(): Promise<SessionUser | null> {
  const res = await fetch("/api/auth/session", { cache: "no-store" });
  if (!res.ok) return null;
  const body = (await res.json()) as { user?: SessionUser | null };
  return body.user ?? null;
}

function initials(user: SessionUser): string {
  const source = user.name?.trim() || user.email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return (parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?").slice(0, 2);
}

/* ------------------------------------------------------------------ */
/*  SUB-COMPONENTS                                                     */
/* ------------------------------------------------------------------ */

/** Score 0-100 ; 0 ou absent = inconnu, affiché « — » (jamais une barre vide trompeuse). */
function ScoreBar({ score, label }: { score: number | null | undefined; label: string }) {
  if (typeof score !== "number" || !Number.isFinite(score) || score <= 0) {
    return (
      <span className="font-mono text-xs text-slate" aria-label={`${label} : non renseigné`}>
        {PLACEHOLDER}
      </span>
    );
  }
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const color =
    clamped >= 90 ? "bg-status-good" : clamped >= 80 ? "bg-gold" : clamped >= 70 ? "bg-status-amber" : "bg-status-sell";

  return (
    <div className="flex items-center justify-end gap-2.5">
      <div
        className="h-1 w-14 overflow-hidden rounded-full bg-paper-deep"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${clamped}%` }} />
      </div>
      <span className="w-12 text-right font-mono text-xs tabular-nums text-ink">{clamped}/100</span>
    </div>
  );
}

function HistoryTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ value: number; payload: { date: string } }>;
}) {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-md border border-line bg-card px-3 py-2.5 shadow-[0_18px_40px_-12px_rgb(23_18_15/0.22)]">
        <p className="label mb-1.5 text-slate">{formatDate(payload[0].payload.date)}</p>
        <p className="text-sm font-semibold tabular-nums text-ink">{formatEur(payload[0].value)}</p>
      </div>
    );
  }
  return null;
}

/** En-tête de panneau : titre, sous-titre en étiquette, contrôle à droite. */
function PanelHeader({
  title,
  note,
  noteTitle,
  children,
}: {
  title: string;
  note?: React.ReactNode;
  /** Explication complète, en infobulle. */
  noteTitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {note && (
          <p className="label mt-1.5 text-slate" title={noteTitle}>
            {note}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  KPI                                                                */
/* ------------------------------------------------------------------ */

interface KpiTileProps {
  label: string;
  value: string;
  /** Une ou plusieurs lignes d'explication sous la valeur. */
  hint?: string | string[];
  busy?: boolean;
}

/** Tuile secondaire : étiquette, valeur, note. Séparée par des filets, sans boîte. */
function KpiTile({ label, value, hint, busy = false }: KpiTileProps) {
  return (
    <div className="flex flex-col gap-2 py-5 first:pt-0 last:pb-0 sm:py-0" aria-busy={busy}>
      <p className="label text-slate">{label}</p>
      <p className={cn("text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink", busy && "text-slate/60")}>
        {value}
      </p>
      {hint && (
        <div className="space-y-0.5">
          {(Array.isArray(hint) ? hint : [hint]).map((line) => (
            <p key={line} className="text-[13px] leading-snug text-slate">
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Variation : sa couleur sur une teinte à 10 % d'elle-même. */
function TrendPill({ value }: { value: number | null }) {
  const positive = value !== null && value > 0;
  const negative = value !== null && value < 0;
  const Icon = negative ? ArrowDownRight : ArrowUpRight;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium tabular-nums",
        positive
          ? "bg-status-good/10 text-status-good"
          : negative
            ? "bg-status-sell/10 text-status-sell"
            : "bg-status-stable/10 text-slate",
      )}
    >
      {value !== null && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
      {formatPct(value)}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  ACTIVITY                                                           */
/* ------------------------------------------------------------------ */

const SEVERITY_ORDER: Record<AlertSeverity, number> = { critique: 0, attention: 1, opportunite: 2, info: 3 };

const SEVERITY_STYLES: Record<AlertSeverity, { label: string; icon: string; badge: string }> = {
  critique: { label: "Critique", icon: "text-status-sell", badge: "bg-status-sell/10 text-status-sell" },
  attention: { label: "Attention", icon: "text-status-amber", badge: "bg-status-amber/10 text-status-amber" },
  opportunite: { label: "Opportunité", icon: "text-status-good", badge: "bg-status-good/10 text-status-good" },
  info: { label: "Info", icon: "text-slate", badge: "bg-status-stable/10 text-slate" },
};

type ActivityItem =
  | { kind: "alerte"; id: string; alert: CellarAlert; time: number | null }
  | { kind: "ajout"; id: string; bottle: Bottle; time: number | null };

const RECENT_ADDITIONS = 5;
const MAX_ALERTS_IN_FEED = 6;

const TIME_RANGES = [
  { key: "6m", label: "6 mois", months: 6 },
  { key: "1a", label: "1 an", months: 12 },
  { key: "5a", label: "5 ans", months: 60 },
] as const;

type TimeRange = (typeof TIME_RANGES)[number]["key"];

/* ------------------------------------------------------------------ */
/*  MAIN DASHBOARD                                                     */
/* ------------------------------------------------------------------ */

export default function Dashboard() {
  const router = useRouter();
  const now = useNow();
  const [timeRange, setTimeRange] = useState<TimeRange>("1a");
  const [query, setQuery] = useState("");

  const cellar = useCellar();
  const analytics = usePortfolioAnalytics();
  const alerts = useAlerts();
  const session = useLiveQuery({
    key: "session",
    fetcher: fetchSessionUser,
    privateData: true,
    pollMs: 0,
  });

  const bottles = cellar.data;
  const history = usePortfolioHistory(bottles);

  const isEmpty = bottles !== null && bottles.length === 0;
  const hasBottles = bottles !== null && bottles.length > 0;
  const totals = useMemo(() => (bottles ? cellarTotals(bottles) : null), [bottles]);
  const regions = useMemo(() => (bottles ? aggregateByRegion(bottles) : []), [bottles]);
  const topBottles = useMemo(
    () => (bottles ? [...bottles].sort((a, b) => b.valeurUnitaire - a.valeurUnitaire).slice(0, 5) : []),
    [bottles],
  );

  const pieData = useMemo(
    () =>
      regions
        .filter((region) => region.pct > 0)
        .map((region) => ({
          name: regionLabel(region.region),
          value: Math.round(region.pct * 10) / 10,
          color: regionColor(region.region),
        })),
    [regions],
  );

  const alertsData = alerts.data;
  const alertCount = alertsData?.items.length ?? 0;

  const activity = useMemo<ActivityItem[]>(() => {
    const asOf = alertsData?.asOf ? Date.parse(alertsData.asOf) : NaN;
    const alertEntries: ActivityItem[] = [...(alertsData?.items ?? [])]
      .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
      .slice(0, MAX_ALERTS_IN_FEED)
      .map((alert) => ({ kind: "alerte", id: `alerte-${alert.id}`, alert, time: Number.isFinite(asOf) ? asOf : null }));
    const additions: ActivityItem[] = (bottles ?? [])
      .map((bottle) => ({ bottle, time: Date.parse(bottle.addedAt) }))
      .filter((entry) => Number.isFinite(entry.time))
      .sort((a, b) => b.time - a.time)
      .slice(0, RECENT_ADDITIONS)
      .map(({ bottle, time }) => ({ kind: "ajout", id: `ajout-${bottle.id}`, bottle, time }));
    return [...alertEntries, ...additions];
  }, [alertsData, bottles]);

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

  const portfolio = hasBottles ? analytics.data : undefined;
  const roi = portfolio?.roi;
  const coverage = portfolio?.coverage;
  // Liquidité : uniquement renseignée ; jamais complétée par une valeur par défaut.
  const liquidityScore = portfolio ? portfolio.liquidity.weightedScore : null;
  const marketValueHints: string[] = [];
  if (hasBottles && totals) {
    marketValueHints.push(
      totals.value > 0 ? `Valeur déclarée : ${formatEur(totals.value)}` : "Valeur déclarée non renseignée",
    );
  }
  if (coverage && coverage.bottlesWithoutMarketValue > 0) {
    const n = coverage.bottlesWithoutMarketValue;
    marketValueHints.push(`${formatNumber(n)} bouteille${n > 1 ? "s" : ""} sans cote (données insuffisantes)`);
  }
  if (coverage && coverage.bottlesToConfirm > 0) {
    // Rapprochement incertain (#254) : hors valeur de marché tant que le membre ne l'a pas confirmé.
    const n = coverage.bottlesToConfirm;
    marketValueHints.push(`${formatNumber(n)} bouteille${n > 1 ? "s" : ""} à confirmer (hors valeur de marché)`);
  }
  const confidenceHint = !portfolio
    ? undefined
    : portfolio.coverage.referencesWithMarketValue === 0
      ? "Aucune vente comparable : confiance faible"
      : "Fondée sur les ventes comparables";
  const withoutLiquidity = portfolio?.liquidity.referencesWithoutLiquidity ?? 0;
  const liquidityHint = !portfolio
    ? undefined
    : liquidityScore === null
      ? "Non renseignée (aucune donnée de liquidité)"
      : withoutLiquidity > 0
        ? `Hors ${withoutLiquidity} référence${withoutLiquidity > 1 ? "s" : ""} non renseignée${withoutLiquidity > 1 ? "s" : ""}`
        : "Moyenne pondérée par la valeur";
  const user = session.data;

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = query.trim();
    router.push(q ? `/dashboard/cave?q=${encodeURIComponent(q)}` : "/dashboard/cave");
  }

  const loadingCellar = cellar.loading && bottles === null;

  const analyticsBusy = loadingCellar || (hasBottles && analytics.loading);
  const marketTrend =
    roi && roi.latentGainPct !== null
      ? {
          value: roi.latentGainPct,
          label:
            coverage && (coverage.bottlesWithoutMarketValue > 0 || coverage.bottlesToConfirm > 0)
              ? "plus-value latente (bouteilles cotées)"
              : "plus-value latente",
        }
      : undefined;
  const axisTick = { fontSize: 11, fill: "var(--muted-foreground)", fontFamily: "var(--font-mono)" };

  return (
    <div className="flex flex-col">
      {/* ── Barre d'outils ─────────────────────────────────────────── */}
      <header className="flex items-center justify-between gap-2 sm:gap-4">
        <form role="search" onSubmit={handleSearch} className="relative min-w-0 flex-1 sm:w-80 sm:flex-none">
          <label htmlFor="dashboard-search" className="sr-only">
            Rechercher une bouteille dans ma cave
          </label>
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" aria-hidden="true" />
          <Input
            id="dashboard-search"
            type="search"
            name="q"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher dans ma cave…"
            className="pl-10"
          />
        </form>

        <div className="flex shrink-0 items-center gap-1 sm:ml-auto sm:gap-2">
          <RealtimeIndicator status={cellar.status} updatedAt={cellar.updatedAt} className="mr-2 hidden md:inline-flex" />

          <Button asChild variant="ghost" size="icon" className="relative">
            <a
              href="#activite"
              aria-label={alertCount === 0 ? "Aucune alerte" : `${alertCount} alerte${alertCount > 1 ? "s" : ""}`}
            >
              <Bell className="h-[18px] w-[18px] text-ink" strokeWidth={1.5} aria-hidden="true" />
              {alertCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-0.5 top-0.5 h-4 min-w-4 rounded-full bg-wine px-1 text-center text-[10px] font-semibold leading-4 text-paper-hi"
                >
                  {alertCount > 99 ? "99+" : alertCount}
                </span>
              )}
            </a>
          </Button>

          <Button asChild variant="outline" className="px-3 sm:px-4">
            <Link href="/dashboard/reports">
              <FileDown className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Exporter PDF</span>
            </Link>
          </Button>

          {user ? (
            <Button asChild variant="ghost" className="hidden items-center gap-2 px-2 sm:flex">
              <Link href="/dashboard/profil" aria-label={`Mon profil : ${user.name || user.email}`}>
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-ink text-xs font-medium text-paper-hi">{initials(user)}</AvatarFallback>
                </Avatar>
                <span className="max-w-40 truncate text-sm font-medium text-ink">{user.name || user.email}</span>
              </Link>
            </Button>
          ) : (
            !session.loading && (
              <Button asChild variant="ghost" className="hidden sm:flex">
                <Link href="/login">Se connecter</Link>
              </Button>
            )
          )}
        </div>
      </header>

      <main className="mt-10 space-y-10 md:mt-14 md:space-y-12">
        {/* ── Titre + chiffre clé ──────────────────────────────────── */}
        <section className="grid grid-cols-1 gap-x-12 gap-y-10 border-b border-line pb-10 lg:grid-cols-12 md:pb-12">
          <div className="lg:col-span-7" aria-busy={analyticsBusy}>
            <p className="label text-slate">Vue d&apos;ensemble</p>
            <h1 className="display mt-3 text-[clamp(2rem,1.4rem+1.6vw,3rem)] text-ink">Tableau de bord</h1>

            <p className="label mt-10 text-slate md:mt-14">Valeur de marché estimée</p>
            <p
              className={cn(
                "figure mt-3 text-[clamp(3.25rem,1.6rem+6.4vw,7.25rem)] font-normal text-ink",
                analyticsBusy && "text-slate/60",
              )}
            >
              {roi ? formatEur(roi.marketValueEur) : PLACEHOLDER}
            </p>
            {marketTrend && (
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <TrendPill value={marketTrend.value} />
                <span className="label text-slate">{marketTrend.label}</span>
              </div>
            )}
            {marketValueHints.length > 0 && (
              <ul className="mt-5 space-y-1 border-l border-line pl-4">
                {marketValueHints.map((line) => (
                  <li key={line} className="text-[13px] leading-snug text-slate">
                    {line}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-col justify-end divide-y divide-line sm:grid sm:grid-cols-3 sm:gap-x-8 sm:divide-y-0 lg:col-span-5 lg:flex lg:flex-col lg:gap-0 lg:divide-y lg:border-l lg:border-line lg:pl-12 [&>div]:lg:py-6">
            <KpiTile
              label="Bouteilles"
              value={hasBottles && totals ? formatNumber(totals.bottles) : PLACEHOLDER}
              hint={
                hasBottles && totals
                  ? `${formatNumber(totals.references)} référence${totals.references > 1 ? "s" : ""}`
                  : undefined
              }
              busy={loadingCellar}
            />
            <KpiTile
              label="Confiance des cotes"
              value={portfolio ? formatScore(portfolio.confidence.averageScore) : PLACEHOLDER}
              hint={confidenceHint}
              busy={analyticsBusy}
            />
            <KpiTile label="Liquidité" value={formatScore(liquidityScore)} hint={liquidityHint} busy={analyticsBusy} />
          </div>
        </section>

        {cellar.error && <DataNotice kind="error" onRetry={() => void cellar.refresh()} />}

        {isEmpty && (
          <Card className="gap-0 py-0">
            <EmptyState
              icon={Wine}
              title="Votre cave est vide"
              description="Scannez ou saisissez vos premières bouteilles : valeur, scores et historique s'affichent ici."
              action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
              compact
            />
          </Card>
        )}

        {hasBottles && analytics.error && (
          <DataNotice
            kind="error"
            title="Analyse de marché indisponible"
            description="La valeur de marché et la plus-value latente ne peuvent pas être calculées pour le moment."
            onRetry={() => void analytics.refresh()}
          />
        )}

        {/* ── Courbe de valorisation ───────────────────────────────── */}
        <Card className="gap-0 p-5 md:p-7">
          <PanelHeader
            title="Évolution de la valorisation"
            note={
              <>
                Cotes de marché · quantités actuelles
                {history.totalCount > history.includedCount &&
                  ` · ${history.includedCount} références les plus valorisées sur ${history.totalCount}`}
              </>
            }
            noteTitle="Somme des cotes de marché enregistrées (ventes comparables), aux quantités actuelles"
          >
            <div className="flex rounded-md border border-line p-0.5" role="group" aria-label="Période affichée">
              {TIME_RANGES.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTimeRange(key)}
                  aria-pressed={timeRange === key}
                  className={cn(
                    "h-8 rounded-[4px] px-3 text-xs font-medium transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
                    timeRange === key ? "bg-wine text-paper-hi" : "text-slate hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </PanelHeader>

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
              description="La courbe se construit à partir des cotes de vos bouteilles."
              action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
            />
          ) : loadingCellar || history.loading ? (
            <ChartPlaceholder height={300} title="Chargement de l'historique…" />
          ) : history.points.length < 2 ? (
            <ChartPlaceholder
              height={300}
              title="Historique en cours de constitution"
              description="La courbe apparaît dès que deux dates de cote sont disponibles."
            />
          ) : chartData.length < 2 ? (
            <ChartPlaceholder
              height={300}
              title="Pas assez de points sur cette période"
              description={`Votre historique débute le ${formatDate(history.points[0].date)}. Choisissez une période plus longue.`}
            />
          ) : (
            <div role="img" aria-label={`Évolution de la valeur de la cave du ${formatDate(chartData[0].date)} au ${formatDate(chartData[chartData.length - 1].date)} : de ${formatEur(chartData[0].value)} à ${formatEur(chartData[chartData.length - 1].value)}`}>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={chartData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.16} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={tickFormatter}
                    minTickGap={24}
                    tickMargin={10}
                  />
                  <YAxis
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => formatEurCompact(v)}
                    width={56}
                  />
                  <Tooltip content={<HistoryTooltip />} cursor={{ stroke: "var(--foreground)", strokeWidth: 1, strokeDasharray: "2 3" }} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="var(--chart-1)"
                    strokeWidth={1.75}
                    fillOpacity={1}
                    fill="url(#colorValue)"
                    dot={chartData.length <= 12 ? { r: 2.5, fill: "var(--card)", stroke: "var(--chart-1)", strokeWidth: 1.5 } : false}
                    activeDot={{ r: 4, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* ── Répartition + activité ───────────────────────────────── */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="gap-0 p-5 md:p-7 lg:col-span-5 lg:self-start">
            <PanelHeader
              title="Répartition du portefeuille"
              note={
                <>
                  Par région ·{" "}
                  {totals && totals.value > 0 ? "part de la valeur déclarée" : "part du nombre de bouteilles"}
                </>
              }
            />
            {pieData.length > 0 ? (
              <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center lg:flex-col xl:flex-row">
                <div
                  className="w-full max-w-[200px] shrink-0"
                  role="img"
                  aria-label={`Répartition par région : ${pieData.map((d) => `${d.name} ${formatPct(d.value, { signed: false })}`).join(", ")}`}
                >
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={68}
                        outerRadius={96}
                        paddingAngle={pieData.length > 1 ? 1.5 : 0}
                        dataKey="value"
                        stroke="var(--card)"
                        strokeWidth={pieData.length > 1 ? 2 : 0}
                      >
                        {pieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => [formatPct(Number(value), { signed: false }), "Part"]}
                        contentStyle={{
                          borderRadius: "6px",
                          border: "1px solid var(--border)",
                          background: "var(--card)",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="w-full min-w-0 divide-y divide-line" aria-hidden="true">
                  {pieData.map((entry) => (
                    <li key={entry.name} className="flex items-center gap-3 py-2.5 text-sm">
                      <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: entry.color }} />
                      <span className="min-w-0 flex-1 truncate text-ink">{entry.name}</span>
                      <span className="font-mono text-xs tabular-nums text-slate">
                        {formatPct(entry.value, { signed: false })}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <ChartPlaceholder
                height={220}
                title={loadingCellar ? "Chargement…" : "Aucune répartition à afficher"}
                description={loadingCellar ? undefined : "Visible dès l'ajout de bouteilles."}
              />
            )}
          </Card>

          <Card id="activite" className="scroll-mt-6 gap-0 p-5 md:p-7 lg:col-span-7">
            <PanelHeader title="Activité récente" note="Alertes · derniers ajouts">
              <RealtimeIndicator status={alerts.status} updatedAt={alerts.updatedAt} />
            </PanelHeader>

            {alerts.error && (
              <DataNotice
                kind="error"
                title="Alertes indisponibles"
                description="Les alertes de votre cave n'ont pas pu être chargées."
                onRetry={() => void alerts.refresh()}
                className="mb-3"
              />
            )}

            {activity.length > 0 ? (
              <ul className="-mx-2 divide-y divide-line/70">
                {activity.map((item) => {
                  if (item.kind === "alerte") {
                    const style = SEVERITY_STYLES[item.alert.severity];
                    return (
                      <li key={item.id}>
                        <Link
                          href={`/dashboard/bottle/${item.alert.bottleId}`}
                          className="flex items-start gap-3 rounded-md px-2 py-3.5 transition-colors duration-300 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
                        >
                          <AlertTriangle
                            className={cn("mt-0.5 h-4 w-4 shrink-0", style.icon)}
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">
                              {item.alert.nom} {item.alert.millesime}
                            </p>
                            <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-slate">{item.alert.message}</p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <Badge className={cn("border-transparent", style.badge)}>{style.label}</Badge>
                            {item.time !== null && (
                              <p className="label text-slate">Analyse {formatRelativeTime(item.time, now)}</p>
                            )}
                          </div>
                        </Link>
                      </li>
                    );
                  }
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/dashboard/bottle/${item.bottle.id}`}
                        className="flex items-start gap-3 rounded-md px-2 py-3.5 transition-colors duration-300 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
                      >
                        <Plus className="mt-0.5 h-4 w-4 shrink-0 text-wine" strokeWidth={1.5} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink">
                            {item.bottle.nom} {item.bottle.millesime}
                          </p>
                          <p className="mt-0.5 text-[13px] leading-snug text-slate">
                            Ajoutée à la cave · {item.bottle.quantite} bouteille{item.bottle.quantite > 1 ? "s" : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <p className="text-sm font-medium tabular-nums text-ink" title="Valeur déclarée par bouteille">
                            {item.bottle.valeurUnitaire > 0 ? formatEur(item.bottle.valeurUnitaire) : PLACEHOLDER}
                          </p>
                          {item.time !== null && <p className="label text-slate">{formatRelativeTime(item.time, now)}</p>}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                icon={Sparkles}
                title={loadingCellar || alerts.loading ? "Chargement de l'activité…" : "Aucune activité pour le moment"}
                description={loadingCellar || alerts.loading ? undefined : "Alertes et ajouts récents s'affichent ici."}
                compact
              />
            )}
          </Card>
        </div>

        {/* ── Cinq premières bouteilles ────────────────────────────── */}
        <Card className="gap-0 overflow-hidden p-0">
          <div className="px-5 pt-5 md:px-7 md:pt-7">
            <PanelHeader
              title="Top 5 bouteilles par valeur déclarée"
              note="Valeur unitaire déclarée"
              noteTitle="Classement par valeur unitaire déclarée (prix d'achat ou estimation personnelle)"
            >
              {hasBottles && (
                <Link
                  href="/dashboard/cave"
                  className="label inline-flex items-center gap-1.5 text-wine underline-offset-4 hover:underline"
                >
                  Voir toute la cave
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </PanelHeader>
          </div>

          {topBottles.length > 0 ? (
            <div className="relative overflow-x-auto">
              <table className="w-full">
                <caption className="sr-only">Les cinq bouteilles de votre cave à la plus forte valeur unitaire déclarée</caption>
                <thead>
                  <tr className="border-y border-line bg-paper/60 text-slate [&>th]:h-10 [&>th]:px-3 [&>th]:font-normal [&>th:first-child]:pl-5 md:[&>th:first-child]:pl-7 [&>th:last-child]:pr-5 md:[&>th:last-child]:pr-7">
                    <th scope="col" className="label text-left">
                      Vin
                    </th>
                    <th scope="col" className="label hidden text-left sm:table-cell">
                      Appellation
                    </th>
                    <th scope="col" className="label hidden text-right sm:table-cell">
                      Millésime
                    </th>
                    <th scope="col" className="label text-right">
                      Valeur déclarée
                    </th>
                    <th scope="col" className="label hidden text-right md:table-cell">
                      Confiance
                    </th>
                    <th scope="col" className="label hidden text-right md:table-cell">
                      Liquidité
                    </th>
                    <th scope="col" className="label text-right">
                      Détail
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {topBottles.map((bottle, index) => (
                    <tr
                      key={bottle.id}
                      className="h-[52px] transition-colors duration-300 hover:bg-paper [&>td]:px-3 [&>td:first-child]:pl-5 md:[&>td:first-child]:pl-7 [&>td:last-child]:pr-5 md:[&>td:last-child]:pr-7"
                    >
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="w-4 font-mono text-[11px] tabular-nums text-slate" aria-hidden="true">
                            {index + 1}
                          </span>
                          <span className="py-2 text-sm font-medium text-ink">
                            {bottle.nom}
                            {bottle.millesime && <span className="font-mono text-xs font-normal text-slate sm:hidden"> · {bottle.millesime}</span>}
                          </span>
                        </div>
                      </td>
                      <td className="hidden text-sm text-slate sm:table-cell">{bottle.appellation || PLACEHOLDER}</td>
                      <td className="hidden text-right font-mono text-[13px] tabular-nums text-ink sm:table-cell">{bottle.millesime || PLACEHOLDER}</td>
                      <td className="text-right">
                        <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-ink">
                          {bottle.valeurUnitaire > 0 ? formatEur(bottle.valeurUnitaire) : PLACEHOLDER}
                        </span>
                      </td>
                      <td className="hidden text-right md:table-cell">
                        <ScoreBar score={bottle.confiance} label={`Confiance ${bottle.nom}`} />
                      </td>
                      <td className="hidden text-right md:table-cell">
                        <ScoreBar score={bottle.liquidite} label={`Liquidité ${bottle.nom}`} />
                      </td>
                      <td className="text-right">
                        <Button asChild variant="ghost" size="icon" className="-mr-2 h-9 w-9 text-wine hover:bg-wine/10">
                          <Link href={`/dashboard/bottle/${bottle.id}`} aria-label={`Voir le détail de ${bottle.nom} ${bottle.millesime}`}>
                            <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="border-t border-line">
              <EmptyState
                icon={Wine}
                title={loadingCellar ? "Chargement de la cave…" : "Aucune bouteille en cave"}
                description={loadingCellar ? undefined : "Vos bouteilles les mieux valorisées s'affichent ici."}
                compact
              />
            </div>
          )}
        </Card>

        {/* ── Notes de bas de page ─────────────────────────────────── */}
        <ul className="label flex flex-col gap-x-6 gap-y-2 text-slate sm:flex-row sm:flex-wrap sm:items-center">
          <li>Cotes fondées sur des ventes conclues quand elles existent</li>
          <li aria-hidden="true" className="hidden h-3 w-px bg-line sm:block" />
          <li>
            Données actualisées automatiquement
            {cellar.updatedAt ? ` · ${formatRelativeTime(cellar.updatedAt, now)}` : ""}
          </li>
          <li aria-hidden="true" className="hidden h-3 w-px bg-line sm:block" />
          <li>Conforme RGPD</li>
        </ul>
      </main>
    </div>
  );
}
