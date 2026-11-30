"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  TrendingUp,
  TrendingDown,
  Wine,
  FileDown,
  Search,
  Bell,
  Eye,
  Shield,
  Droplets,
  AlertTriangle,
  Lock,
  Plus,
  Sparkles,
  Info,
  LineChart,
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
  Legend,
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
      <span className="text-xs font-mono text-slate" aria-label={`${label} : non renseigné`}>
        {PLACEHOLDER}
      </span>
    );
  }
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const color =
    clamped >= 90 ? "bg-green-500" : clamped >= 80 ? "bg-gold" : clamped >= 70 ? "bg-amber-500" : "bg-red-500";

  return (
    <div className="flex items-center gap-2">
      <div
        className="w-16 h-1.5 bg-surface-bg rounded-full overflow-hidden"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${clamped}%` }} />
      </div>
      <span className="text-xs font-mono font-medium text-charcoal">{clamped}/100</span>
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
      <div className="bg-white border border-surface-border rounded-lg p-3 shadow-lg">
        <p className="text-xs text-slate mb-1">{formatDate(payload[0].payload.date)}</p>
        <p className="text-sm font-bold text-charcoal font-mono">{formatEur(payload[0].value)}</p>
      </div>
    );
  }
  return null;
}

/* ------------------------------------------------------------------ */
/*  KPI CARD                                                           */
/* ------------------------------------------------------------------ */

interface KpiCardProps {
  label: string;
  value: string;
  /** Une ou plusieurs lignes d'explication sous la valeur. */
  hint?: string | string[];
  trend?: { value: number | null; label: string };
  icon: React.ReactNode;
  mono?: boolean;
  busy?: boolean;
}

function KpiCard({ label, value, hint, trend, icon, mono = true, busy = false }: KpiCardProps) {
  const trendValue = trend?.value ?? null;
  const positive = trendValue !== null && trendValue > 0;
  const negative = trendValue !== null && trendValue < 0;
  const TrendIcon = negative ? TrendingDown : TrendingUp;
  return (
    <Card className="p-5 border-surface-border bg-white hover:shadow-md transition-shadow" aria-busy={busy}>
      <div className="flex items-start justify-between mb-3">
        <p className="text-xs text-slate uppercase tracking-wider font-medium">{label}</p>
        <div
          className="w-8 h-8 rounded-lg bg-surface-bg border border-surface-border flex items-center justify-center"
          aria-hidden="true"
        >
          {icon}
        </div>
      </div>
      <p className={cn("text-3xl font-bold text-charcoal", mono && "font-mono", busy && "text-slate/60")}>{value}</p>
      {trend && (
        <div className="flex items-center gap-1.5 mt-2">
          {trendValue !== null && (
            <TrendIcon
              className={cn("w-3.5 h-3.5", positive ? "text-green-600" : negative ? "text-red-600" : "text-slate")}
              aria-hidden="true"
            />
          )}
          <span
            className={cn(
              "text-sm font-medium",
              positive ? "text-green-600" : negative ? "text-red-600" : "text-slate",
            )}
          >
            {formatPct(trendValue)}
          </span>
          <span className="text-xs text-slate">{trend.label}</span>
        </div>
      )}
      {hint && (
        <div className="mt-2 space-y-0.5">
          {(Array.isArray(hint) ? hint : [hint]).map((line) => (
            <p key={line} className="text-xs text-slate">
              {line}
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/*  ACTIVITY                                                           */
/* ------------------------------------------------------------------ */

const SEVERITY_ORDER: Record<AlertSeverity, number> = { critique: 0, attention: 1, opportunite: 2, info: 3 };

const SEVERITY_STYLES: Record<AlertSeverity, { label: string; bubble: string; icon: string; badge: string }> = {
  critique: { label: "Critique", bubble: "bg-red-50", icon: "text-red-600", badge: "bg-red-50 text-red-700 border-red-200" },
  attention: {
    label: "Attention",
    bubble: "bg-amber-50",
    icon: "text-amber-600",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
  },
  opportunite: {
    label: "Opportunité",
    bubble: "bg-green-50",
    icon: "text-green-600",
    badge: "bg-green-50 text-green-700 border-green-200",
  },
  info: { label: "Info", bubble: "bg-blue-50", icon: "text-blue-600", badge: "bg-blue-50 text-blue-700 border-blue-200" },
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

  return (
    <div className="flex flex-col overflow-hidden h-full">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <header className="bg-white border-b border-surface-border px-6 py-3">
        <div className="flex items-center justify-between max-w-7xl mx-auto gap-4">
          {/* Left -- search */}
          <form role="search" onSubmit={handleSearch} className="relative hidden sm:block">
            <label htmlFor="dashboard-search" className="sr-only">
              Rechercher une bouteille dans ma cave
            </label>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" aria-hidden="true" />
            <Input
              id="dashboard-search"
              type="search"
              name="q"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher dans ma cave…"
              className="pl-10 w-72 border-surface-border bg-surface-bg/50 focus:bg-white transition-colors"
            />
          </form>

          {/* Right -- actions */}
          <div className="flex items-center gap-3 ml-auto">
            <RealtimeIndicator status={cellar.status} updatedAt={cellar.updatedAt} className="hidden md:inline-flex" />

            <Button
              asChild
              size="sm"
              className="bg-wine hover:bg-wine-hover text-white rounded-full text-xs font-medium px-4 shadow-sm"
            >
              <Link href="/dashboard/reports">
                <FileDown className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                Exporter PDF
              </Link>
            </Button>

            {/* Alerts */}
            <Button asChild variant="ghost" size="icon" className="relative">
              <a
                href="#activite"
                aria-label={
                  alertCount === 0 ? "Aucune alerte" : `${alertCount} alerte${alertCount > 1 ? "s" : ""}`
                }
              >
                <Bell size={18} className="text-slate" aria-hidden="true" />
                {alertCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-wine text-white text-[10px] font-semibold leading-4 text-center"
                  >
                    {alertCount > 99 ? "99+" : alertCount}
                  </span>
                )}
              </a>
            </Button>

            {/* User */}
            {user ? (
              <Button asChild variant="ghost" className="hidden sm:flex items-center gap-2">
                <Link href="/dashboard/profil" aria-label={`Mon profil : ${user.name || user.email}`}>
                  <Avatar className="w-8 h-8">
                    <AvatarFallback className="bg-wine text-white text-xs font-semibold">{initials(user)}</AvatarFallback>
                  </Avatar>
                  <span className="text-sm font-medium text-charcoal max-w-40 truncate">{user.name || user.email}</span>
                </Link>
              </Button>
            ) : (
              !session.loading && (
                <Button asChild variant="ghost" className="hidden sm:flex text-sm text-charcoal">
                  <Link href="/login">Se connecter</Link>
                </Button>
              )
            )}
          </div>
        </div>
      </header>

      {/* ── Main content ───────────────────────────────────────────── */}
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Title */}
          <div>
            <h1 className="text-2xl font-bold text-charcoal tracking-tight">Tableau de bord</h1>
            <p className="text-slate text-sm mt-1">Vue d&apos;ensemble de la valorisation de votre cave</p>
          </div>

          {cellar.error && <DataNotice kind="error" onRetry={() => void cellar.refresh()} />}

          {isEmpty && (
            <Card className="border-surface-border bg-white">
              <EmptyState
                icon={Wine}
                title="Votre cave est vide"
                description="Ajoutez vos premières bouteilles (scan d'étiquette ou saisie) : valeur, scores et historique s'afficheront ici à partir de vos données."
                action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
                compact
              />
            </Card>
          )}

          {/* ── KPI Row ──────────────────────────────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Valeur de marché estimée"
              value={roi ? formatEur(roi.marketValueEur) : PLACEHOLDER}
              trend={
                roi && roi.latentGainPct !== null
                  ? {
                      value: roi.latentGainPct,
                      label:
                        coverage && (coverage.bottlesWithoutMarketValue > 0 || coverage.bottlesToConfirm > 0)
                          ? "plus-value latente (bouteilles cotées)"
                          : "plus-value latente",
                    }
                  : undefined
              }
              hint={marketValueHints.length > 0 ? marketValueHints : undefined}
              icon={<TrendingUp className="w-4 h-4 text-wine" />}
              busy={loadingCellar || (hasBottles && analytics.loading)}
            />
            <KpiCard
              label="Bouteilles"
              value={hasBottles && totals ? formatNumber(totals.bottles) : PLACEHOLDER}
              hint={
                hasBottles && totals
                  ? `${formatNumber(totals.references)} référence${totals.references > 1 ? "s" : ""}`
                  : undefined
              }
              icon={<Wine className="w-4 h-4 text-wine" />}
              busy={loadingCellar}
            />
            <KpiCard
              label="Confiance des cotes"
              value={portfolio ? formatScore(portfolio.confidence.averageScore) : PLACEHOLDER}
              hint={confidenceHint}
              icon={<Shield className="w-4 h-4 text-gold" />}
              busy={loadingCellar || (hasBottles && analytics.loading)}
            />
            <KpiCard
              label="Liquidité"
              value={formatScore(liquidityScore)}
              hint={liquidityHint}
              icon={<Droplets className="w-4 h-4 text-gold" />}
              busy={loadingCellar || (hasBottles && analytics.loading)}
            />
          </div>

          {hasBottles && analytics.error && (
            <DataNotice
              kind="error"
              title="Analyse de marché indisponible"
              description="La valeur de marché et la plus-value latente ne peuvent pas être calculées pour le moment."
              onRetry={() => void analytics.refresh()}
            />
          )}

          {/* ── Valuation Chart (full width) ─────────────────────── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-3">
              <div>
                <h2 className="text-sm font-semibold text-charcoal">Évolution de la valorisation</h2>
                <p className="text-xs text-slate mt-0.5">
                  Somme des cotes de marché enregistrées (ventes comparables), aux quantités actuelles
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
                height={280}
                title="Historique indisponible"
                description="Les versions de valorisation n'ont pas pu être chargées."
                action={{ label: "Réessayer", onClick: () => void history.refresh() }}
              />
            ) : isEmpty ? (
              <ChartPlaceholder
                height={280}
                title="Aucune bouteille à valoriser"
                description="La courbe se construira à partir des valorisations de vos bouteilles."
                action={{ label: "Ajouter une bouteille", href: "/dashboard/cave" }}
              />
            ) : loadingCellar || history.loading ? (
              <ChartPlaceholder height={280} title="Chargement de l'historique…" />
            ) : history.points.length < 2 ? (
              <ChartPlaceholder
                height={280}
                title="Historique en cours de constitution"
                description="Un point est enregistré à chaque cote de marché établie sur des ventes comparables. La courbe apparaîtra dès que deux dates de cote seront disponibles."
              />
            ) : chartData.length < 2 ? (
              <ChartPlaceholder
                height={280}
                title="Pas assez de points sur cette période"
                description={`Votre historique débute le ${formatDate(history.points[0].date)}. Choisissez une période plus longue.`}
              />
            ) : (
              <div role="img" aria-label={`Évolution de la valeur de la cave du ${formatDate(chartData[0].date)} au ${formatDate(chartData[chartData.length - 1].date)} : de ${formatEur(chartData[0].value)} à ${formatEur(chartData[chartData.length - 1].value)}`}>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#7A1E2C" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#7A1E2C" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E0DDD9" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: "#6B7280" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={tickFormatter}
                      minTickGap={24}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#6B7280" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatEurCompact(v)}
                      width={56}
                    />
                    <Tooltip content={<HistoryTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#7A1E2C"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#colorValue)"
                      dot={chartData.length <= 12}
                      activeDot={{ r: 5, fill: "#7A1E2C", stroke: "#fff", strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {/* ── Portfolio distribution + Activity feed ────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Pie chart -- 1/3 */}
            <Card className="p-6 border-surface-border bg-white">
              <h3 className="text-sm font-semibold text-charcoal mb-1">Répartition du portefeuille</h3>
              <p className="text-xs text-slate mb-4">
                Par région viticole,{" "}
                {totals && totals.value > 0 ? "en part de la valeur déclarée" : "en part du nombre de bouteilles"}
              </p>
              {pieData.length > 0 ? (
                <div
                  role="img"
                  aria-label={`Répartition par région : ${pieData.map((d) => `${d.name} ${formatPct(d.value, { signed: false })}`).join(", ")}`}
                >
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={pieData.length > 1 ? 3 : 0}
                        dataKey="value"
                        strokeWidth={0}
                      >
                        {pieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Legend
                        verticalAlign="bottom"
                        height={36}
                        formatter={(value: string) => <span className="text-xs text-charcoal">{value}</span>}
                      />
                      <Tooltip
                        formatter={(value) => [formatPct(Number(value), { signed: false }), "Part"]}
                        contentStyle={{ borderRadius: "8px", border: "1px solid #E0DDD9", fontSize: "12px" }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <ChartPlaceholder
                  height={260}
                  title={loadingCellar ? "Chargement…" : "Aucune répartition à afficher"}
                  description={
                    loadingCellar ? undefined : "La répartition par région apparaîtra dès l'ajout de bouteilles."
                  }
                />
              )}
            </Card>

            {/* Activity feed -- 2/3 */}
            <Card id="activite" className="p-6 border-surface-border bg-white lg:col-span-2 scroll-mt-6">
              <div className="flex items-center justify-between mb-5 gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-charcoal">Activité récente</h3>
                  <p className="text-xs text-slate mt-0.5">Alertes de votre cave et derniers ajouts</p>
                </div>
                <RealtimeIndicator status={alerts.status} updatedAt={alerts.updatedAt} />
              </div>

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
                <ul className="space-y-2">
                  {activity.map((item) => {
                    if (item.kind === "alerte") {
                      const style = SEVERITY_STYLES[item.alert.severity];
                      return (
                        <li key={item.id}>
                          <Link
                            href={`/dashboard/bottle/${item.alert.bottleId}`}
                            className="flex items-center gap-3 p-3 rounded-xl hover:bg-surface-bg transition-colors"
                          >
                            <div
                              className={cn("w-9 h-9 rounded-full flex items-center justify-center shrink-0", style.bubble)}
                              aria-hidden="true"
                            >
                              <AlertTriangle className={cn("w-4 h-4", style.icon)} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-charcoal truncate">
                                {item.alert.nom} {item.alert.millesime}
                              </p>
                              <p className="text-xs text-slate line-clamp-2">{item.alert.message}</p>
                            </div>
                            <div className="text-right shrink-0 space-y-1">
                              <Badge className={cn("text-[10px]", style.badge)}>{style.label}</Badge>
                              {item.time !== null && (
                                <p className="text-xs text-slate">Analyse {formatRelativeTime(item.time, now)}</p>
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
                          className="flex items-center gap-3 p-3 rounded-xl hover:bg-surface-bg transition-colors"
                        >
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-wine/5"
                            aria-hidden="true"
                          >
                            <Plus className="w-4 h-4 text-wine" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-charcoal truncate">
                              {item.bottle.nom} {item.bottle.millesime}
                            </p>
                            <p className="text-xs text-slate">
                              Ajoutée à la cave · {item.bottle.quantite} bouteille{item.bottle.quantite > 1 ? "s" : ""}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p
                              className="text-sm font-semibold font-mono text-charcoal"
                              title="Valeur déclarée par bouteille"
                            >
                              {item.bottle.valeurUnitaire > 0 ? formatEur(item.bottle.valeurUnitaire) : PLACEHOLDER}
                            </p>
                            {item.time !== null && <p className="text-xs text-slate">{formatRelativeTime(item.time, now)}</p>}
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
                  description={
                    loadingCellar || alerts.loading
                      ? undefined
                      : "Les alertes (apogée indicative, pic de valeur sur cote réelle, tendance) et vos ajouts récents apparaîtront ici."
                  }
                  action={isEmpty ? { label: "Ajouter une bouteille", href: "/dashboard/cave" } : undefined}
                  compact
                />
              )}
            </Card>
          </div>

          {/* ── Top 5 Bottles Table ───────────────────────────────── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Top 5 bouteilles par valeur déclarée</h3>
                <p className="text-xs text-slate mt-1">
                  Classement par valeur unitaire déclarée (prix d&apos;achat ou estimation personnelle)
                </p>
              </div>
              {hasBottles && (
                <Link href="/dashboard/cave" className="text-xs font-medium text-wine hover:text-wine-hover">
                  Voir toute la cave
                </Link>
              )}
            </div>

            {topBottles.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <caption className="sr-only">Les cinq bouteilles de votre cave à la plus forte valeur unitaire déclarée</caption>
                  <thead>
                    <tr className="border-b border-surface-border">
                      <th scope="col" className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                        Vin
                      </th>
                      <th
                        scope="col"
                        className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider hidden sm:table-cell"
                      >
                        Appellation
                      </th>
                      <th scope="col" className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                        Millésime
                      </th>
                      <th scope="col" className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                        Valeur déclarée
                      </th>
                      <th
                        scope="col"
                        className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider hidden md:table-cell"
                      >
                        Confiance
                      </th>
                      <th
                        scope="col"
                        className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider hidden md:table-cell"
                      >
                        Liquidité
                      </th>
                      <th scope="col" className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                        Détail
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border">
                    {topBottles.map((bottle) => (
                      <tr key={bottle.id} className="hover:bg-surface-bg/50 transition-colors">
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-7 h-7 rounded-lg bg-wine/5 flex items-center justify-center shrink-0"
                              aria-hidden="true"
                            >
                              <Wine className="w-3.5 h-3.5 text-wine" />
                            </div>
                            <span className="font-medium text-charcoal text-sm">{bottle.nom}</span>
                          </div>
                        </td>
                        <td className="p-3 text-sm text-slate hidden sm:table-cell">{bottle.appellation || PLACEHOLDER}</td>
                        <td className="p-3 text-sm text-charcoal font-mono">{bottle.millesime || PLACEHOLDER}</td>
                        <td className="p-3 text-right">
                          <span className="text-sm font-bold text-charcoal font-mono">
                            {bottle.valeurUnitaire > 0 ? formatEur(bottle.valeurUnitaire) : PLACEHOLDER}
                          </span>
                        </td>
                        <td className="p-3 hidden md:table-cell">
                          <ScoreBar score={bottle.confiance} label={`Confiance ${bottle.nom}`} />
                        </td>
                        <td className="p-3 hidden md:table-cell">
                          <ScoreBar score={bottle.liquidite} label={`Liquidité ${bottle.nom}`} />
                        </td>
                        <td className="p-3 text-center">
                          <Button
                            asChild
                            variant="ghost"
                            size="sm"
                            className="text-wine hover:text-wine-hover hover:bg-wine/5"
                          >
                            <Link href={`/dashboard/bottle/${bottle.id}`} aria-label={`Voir le détail de ${bottle.nom} ${bottle.millesime}`}>
                              <Eye className="w-4 h-4" aria-hidden="true" />
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={Wine}
                title={loadingCellar ? "Chargement de la cave…" : "Aucune bouteille en cave"}
                description={loadingCellar ? undefined : "Vos bouteilles les mieux valorisées s'afficheront ici."}
                action={isEmpty ? { label: "Ajouter une bouteille", href: "/dashboard/cave" } : undefined}
                compact
              />
            )}
          </Card>

          {/* ── Trust Badges ──────────────────────────────────────── */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-4">
            <div className="flex items-center gap-2 text-slate">
              <LineChart className="w-4 h-4" aria-hidden="true" />
              <span className="text-xs font-medium">Cotes fondées sur des ventes conclues quand elles existent</span>
            </div>
            <div className="hidden sm:block w-px h-4 bg-surface-border" />
            <div className="flex items-center gap-2 text-slate">
              <Info className="w-4 h-4" aria-hidden="true" />
              <span className="text-xs font-medium">
                Données actualisées automatiquement
                {cellar.updatedAt ? ` · ${formatRelativeTime(cellar.updatedAt, now)}` : ""}
              </span>
            </div>
            <div className="hidden sm:block w-px h-4 bg-surface-border" />
            <div className="flex items-center gap-2 text-slate">
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span className="text-xs font-medium">Conforme RGPD</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
