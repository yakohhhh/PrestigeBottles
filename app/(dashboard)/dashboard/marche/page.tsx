"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Calendar,
  ExternalLink,
  Gavel,
  Globe,
  Lock,
  Search,
  Shield,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { ChartPlaceholder, DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { SourceAttribution } from "@/components/source-attribution";
import {
  PLACEHOLDER,
  formatDate,
  formatDateTime,
  formatEur,
  formatNumber,
  formatPct,
  formatRelativeTime,
  formatScore,
  regionLabel,
} from "@/components/dashboard/format";
import { useAuctions, useMarketOverview, useMarketWines } from "@/lib/realtime";
import type {
  AuctionResult,
  MarketIndexSeries,
  MarketIndexUnavailable,
  MarketSourceStatus,
  MarketWine,
  SyncStatus,
} from "@/lib/api";

// ─── Constantes d'affichage (libellés, pas de données) ───────────────────────

const REGION_TABS: { key: string; label: string }[] = [
  { key: "all", label: "Toutes" },
  { key: "Bordeaux", label: "Bordeaux" },
  { key: "Bourgogne", label: "Bourgogne" },
  { key: "Champagne", label: "Champagne" },
];

/** Gabarit des cartes d'indice tant qu'aucune série n'est publiée. */
const INDEX_TEMPLATE_LABELS = ["Indice Bordeaux", "Indice Bourgogne", "Indice Champagne", "Indice global"];

const AUCTIONS_PAGE_SIZE = 20;

const SOURCE_KIND_LABELS: Record<string, string> = {
  maison_encheres: "Maison de ventes",
  bourse: "Bourse",
  agregateur_prix: "Agrégateur de prix",
  marketplace: "Marketplace",
  referentiel: "Référentiel",
  notes_critiques: "Notes de critiques",
  change: "Taux de change",
  interne: "Interne",
};

const SYNC_STATUS: Record<SyncStatus, { label: string; className: string }> = {
  succes: { label: "Synchronisée", className: "bg-green-50 text-green-700 border-green-200" },
  partiel: { label: "Partielle", className: "bg-gold/10 text-gold-muted border-gold/20" },
  echec: { label: "En échec", className: "bg-red-50 text-red-600 border-red-200" },
  en_cours: { label: "En cours", className: "bg-blue-50 text-blue-700 border-blue-200" },
  ignore: { label: "Ignorée", className: "bg-surface-bg text-slate border-surface-border" },
};

const premiumFeatures = [
  { label: "Historique complet", icon: Calendar },
  { label: "Alertes de prix", icon: Zap },
  { label: "Export des données", icon: ArrowRight },
  { label: "API", icon: ExternalLink },
];

// ─── Utilitaires ─────────────────────────────────────────────────────────────

/** Horloge pour les durées relatives (« il y a 2 h »), relue toutes les 30 s. */
function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Valeur différée : évite une requête par frappe dans la recherche. */
function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** « Indice indisponible : 2 vins cotés, 3 requis » (#252). */
function unavailableIndexMessage(index: MarketIndexUnavailable): string {
  const rated = `${formatNumber(index.constituents)} vin${index.constituents > 1 ? "s" : ""} coté${index.constituents > 1 ? "s" : ""}`;
  return `Indice indisponible : ${rated}, ${formatNumber(index.required)} requis`;
}

function formatIndexValue(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return PLACEHOLDER;
  return value.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function trendClass(value: number | null | undefined): string {
  if (typeof value !== "number" || value === 0) return "text-slate";
  return value > 0 ? "text-green-600" : "text-red-500";
}

function TrendIcon({ value, className }: { value: number | null | undefined; className?: string }) {
  if (typeof value !== "number" || value === 0) return null;
  const Icon = value > 0 ? TrendingUp : TrendingDown;
  return <Icon className={cn("h-4 w-4", className)} aria-hidden="true" />;
}

function lotLabel(format: string, lotQuantity: number): string {
  return lotQuantity > 1 ? `${format} × ${lotQuantity}` : format;
}

function wineTitle(wine: Pick<MarketWine, "wineName" | "vintage">): string {
  return `${wine.wineName} ${wine.vintage}`;
}

const thClass = "p-3 text-xs font-medium uppercase tracking-wider text-slate";

// ─── Graphique d'indice ──────────────────────────────────────────────────────

function IndexTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number; payload?: { constituents?: number } }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const constituents = payload[0].payload?.constituents;
  return (
    <div className="rounded-lg border border-surface-border bg-white p-3 shadow-lg">
      <p className="mb-1 text-xs text-slate">{formatDate(label)}</p>
      <p className="font-mono text-sm font-bold text-charcoal">{formatIndexValue(payload[0].value)} pts</p>
      {typeof constituents === "number" && (
        <p className="mt-0.5 text-xs text-slate">{formatNumber(constituents)} références</p>
      )}
    </div>
  );
}

function IndexChart({ index }: { index: MarketIndexSeries | null }) {
  if (!index || index.points.length < 2) {
    return (
      <ChartPlaceholder
        height={260}
        title="Historique de l'indice en cours de constitution"
        description="Au moins deux relevés sont nécessaires pour tracer l'évolution. Les points s'ajoutent à chaque synchronisation des sources."
      />
    );
  }
  const first = index.points[0];
  const last = index.points[index.points.length - 1];
  return (
    <figure>
      <figcaption className="sr-only">
        Évolution de {index.label} du {formatDate(first.date)} au {formatDate(last.date)} : de{" "}
        {formatIndexValue(first.value)} à {formatIndexValue(last.value)} points.
      </figcaption>
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={index.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="marketIndexFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#7A1E2C" stopOpacity={0.15} />
                <stop offset="95%" stopColor="#7A1E2C" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#E0DDD9" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: "#6B7280" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value: string) => formatDate(value, { day: undefined, month: "short", year: "2-digit" })}
              minTickGap={24}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#6B7280" }}
              axisLine={false}
              tickLine={false}
              width={48}
              domain={["auto", "auto"]}
              tickFormatter={(value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 0 })}
            />
            <Tooltip content={<IndexTooltip />} />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#7A1E2C"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#marketIndexFill)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function MarchePage() {
  const now = useNow();
  const overview = useMarketOverview();
  const data = overview.data;

  const [selectedIndexCode, setSelectedIndexCode] = useState<string | null>(null);
  const [region, setRegion] = useState("all");
  const [auctionsPage, setAuctionsPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput.trim());

  const auctionsParams = useMemo(
    () => ({
      page: auctionsPage,
      pageSize: AUCTIONS_PAGE_SIZE,
      ...(region === "all" ? {} : { region }),
    }),
    [auctionsPage, region],
  );
  const auctions = useAuctions(auctionsParams);

  const winesParams = useMemo(() => ({ pageSize: 10, ...(search ? { search } : {}) }), [search]);
  const wines = useMarketWines(winesParams);

  // Sans Supabase, le serveur peut collecter les sources publiques en mémoire.
  const inMemory = data?.storage === "memoire";
  const notConfigured = data?.databaseConfigured === false && !inMemory;
  const awaitingSync = Boolean(data && (data.databaseConfigured || inMemory) && data.totals.observations === 0);

  const indices = data?.indices ?? [];
  const unavailable = data?.unavailableIndices ?? [];
  const selectedIndex = indices.find((index) => index.code === selectedIndexCode) ?? indices[0] ?? null;

  const sources = useMemo(() => data?.sources ?? [], [data]);
  const sourceNames = useMemo(() => new Map(sources.map((source) => [source.id, source.name])), [sources]);
  const activeSources = sources.filter((source) => source.configured && source.enabled).length;

  const latestAuctions = (data?.latestAuctions ?? []).slice(0, 6);
  const moversUp = data?.topMovers.up.slice(0, 3) ?? [];
  const moversDown = data?.topMovers.down.slice(0, 3) ?? [];

  const venueOf = (result: Pick<AuctionResult, "venue" | "sourceId">) =>
    result.venue ?? sourceNames.get(result.sourceId) ?? result.sourceId;

  const auctionItems = auctions.data?.items ?? [];
  const auctionsTotalPages = auctions.data?.totalPages ?? 1;
  const wineItems = wines.data?.items ?? [];

  const selectRegion = (key: string) => {
    setRegion(key);
    setAuctionsPage(1);
  };

  const indicesSection = (
    <>
          {/* Indices */}
          <section aria-labelledby="indices-title" className="space-y-4">
            <h3 id="indices-title" className="sr-only">
              Indices de marché
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {indices.length > 0
                ? indices.map((index) => {
                    const selected = selectedIndex?.code === index.code;
                    return (
                      <button
                        key={index.code}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedIndexCode(index.code)}
                        className={cn(
                          "rounded-xl border border-surface-border bg-white p-5 text-left shadow-sm transition-all hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
                          selected && "border-wine/30 ring-2 ring-wine/20",
                        )}
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs font-medium uppercase tracking-wider text-slate">{index.label}</span>
                          <BarChart3 className="h-4 w-4 text-slate/50" aria-hidden="true" />
                        </div>
                        <div className="flex items-end justify-between gap-2">
                          <div>
                            <span className="font-mono text-2xl font-bold text-charcoal">
                              {formatIndexValue(index.latest)}
                            </span>
                            {index.latest !== null && <span className="ml-1 text-sm text-slate">pts</span>}
                          </div>
                          <div className="text-right">
                            <div className={cn("flex items-center justify-end gap-1", trendClass(index.change30dPct))}>
                              <TrendIcon value={index.change30dPct} />
                              <span className="text-sm font-semibold">{formatPct(index.change30dPct)}</span>
                            </div>
                            <span className="text-xs text-slate">30 jours</span>
                          </div>
                        </div>
                        <p className="mt-2 text-xs text-slate">
                          12 mois :{" "}
                          <span className={cn("font-medium", trendClass(index.change12mPct))}>
                            {formatPct(index.change12mPct)}
                          </span>
                        </p>
                      </button>
                    );
                  })
                : unavailable.length > 0
                  ? unavailable.slice(0, 4).map((index) => (
                      <Card key={index.code} className="gap-0 border-surface-border bg-white p-5">
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs font-medium uppercase tracking-wider text-slate">{index.label}</span>
                          <BarChart3 className="h-4 w-4 text-slate/50" aria-hidden="true" />
                        </div>
                        <span className="font-mono text-2xl font-bold text-slate/60">{PLACEHOLDER}</span>
                        <p className="mt-2 text-xs text-slate">{unavailableIndexMessage(index)}</p>
                      </Card>
                    ))
                : INDEX_TEMPLATE_LABELS.map((label) => (
                    <Card key={label} className="gap-0 border-surface-border bg-white p-5" aria-busy={overview.loading}>
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-medium uppercase tracking-wider text-slate">{label}</span>
                        <BarChart3 className="h-4 w-4 text-slate/50" aria-hidden="true" />
                      </div>
                      <div className="flex items-end justify-between">
                        <span className="font-mono text-2xl font-bold text-slate/60">{PLACEHOLDER}</span>
                        <div className="text-right">
                          <span className="text-sm font-semibold text-slate/60">{PLACEHOLDER}</span>
                          <p className="text-xs text-slate">30 jours</p>
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-slate">
                        {overview.loading ? "Chargement…" : "En attente de données"}
                      </p>
                    </Card>
                  ))}
            </div>

            {indices.length > 0 && unavailable.length > 0 && (
              <p className="text-xs text-slate">
                {unavailable.map((index) => `${index.label} : ${unavailableIndexMessage(index)}`).join(" · ")}
              </p>
            )}

            <Card className="gap-0 border-surface-border bg-white p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-charcoal">
                    {selectedIndex ? selectedIndex.label : "Évolution des indices"}
                  </h3>
                  <p className="mt-1 text-xs text-slate">
                    {selectedIndex
                      ? `${formatNumber(selectedIndex.points.length)} relevé(s) · sélectionnez un indice ci-dessus pour changer de série`
                      : "Indices calculés à partir des ventes conclues des références suivies"}
                  </p>
                </div>
              </div>
              <IndexChart index={selectedIndex} />
            </Card>
          </section>
    </>
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <main className="flex-1 overflow-y-auto bg-surface-bg p-6">
        <div className="mx-auto max-w-7xl space-y-6">
          {/* En-tête */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-bold text-charcoal">Données de marché</h2>
                <RealtimeIndicator status={overview.status} updatedAt={overview.updatedAt} />
              </div>
              <p className="mt-1 text-sm text-slate">
                Indices, cotes et ventes conclues du marché secondaire des vins et champagnes (références ≥ 50 €)
              </p>
            </div>
            {data && (
              <p className="text-xs text-slate">
                Données au <time dateTime={data.asOf}>{formatDateTime(data.asOf)}</time>
              </p>
            )}
          </div>

          {/* Bandeaux d'état */}
          {overview.error && !data && (
            <DataNotice kind="error" description={overview.error.message} onRetry={() => void overview.refresh()} />
          )}
          {notConfigured && <DataNotice kind="database" />}
          {inMemory && (
            <DataNotice
              kind="database"
              title="Données en mémoire (Supabase non configuré) : perdues au redémarrage"
              description="Prix publics collectés par le serveur (Open Prices, taux BCE) : configurez Supabase pour les conserver."
            />
          )}
          {awaitingSync && (
            <DataNotice
              kind="sync"
              description={`Aucune observation de marché n'a encore été importée (${formatNumber(
                data?.totals.sourcesConfigured,
              )} source(s) configurée(s) sur ${formatNumber(data?.totals.sourcesTotal)}). Les indices, cotes et ventes apparaîtront dès la première synchronisation.`}
            />
          )}

          {/* Derniers prix observés : les données réelles d'abord */}
          <LatestPrices prices={data?.latestPrices ?? []} loading={overview.loading} venueOf={venueOf} />

          {/* Indices : en tête dès qu'ils existent, sinon après les cotes */}
          {indices.length > 0 && indicesSection}

          {/* Mouvements récents */}
          <Card className="gap-0 border-surface-border bg-white p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Mouvements récents du marché</h3>
                <p className="mt-1 text-xs text-slate">
                  Dernières ventes conclues et plus fortes variations de cote sur 12 mois
                </p>
              </div>
              <RealtimeIndicator status={overview.status} updatedAt={overview.updatedAt} />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h4 className="mb-2 text-xs font-medium uppercase tracking-wider text-slate">Dernières ventes</h4>
                {latestAuctions.length > 0 ? (
                  <ul className="space-y-1">
                    {latestAuctions.map((result) => (
                      <li key={result.id} className="flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-surface-bg">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-wine/5">
                          <Gavel className="h-4 w-4 text-wine" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-charcoal">
                            {result.wineName} {result.vintage}
                          </p>
                          <p className="truncate text-xs text-slate">
                            {formatEur(result.priceEur)}
                            {result.includesBuyerPremium ? " frais inclus" : ""} · {venueOf(result)} ·{" "}
                            {lotLabel(result.format, result.lotQuantity)}
                          </p>
                        </div>
                        <time
                          dateTime={result.observedAt}
                          title={formatDateTime(result.observedAt)}
                          className="shrink-0 whitespace-nowrap text-xs text-slate"
                        >
                          {formatRelativeTime(result.observedAt, now)}
                        </time>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    compact
                    icon={Gavel}
                    title={overview.loading ? "Chargement des ventes…" : "Aucune vente récente"}
                    description={
                      overview.loading
                        ? undefined
                        : notConfigured
                          ? "Configurez Supabase pour afficher les ventes conclues."
                          : "En attente de la première synchronisation des sources."
                    }
                  />
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-medium uppercase tracking-wider text-slate">Variations sur 12 mois</h4>
                {moversUp.length + moversDown.length > 0 ? (
                  <ul className="space-y-1">
                    {[
                      ...moversUp.map((wine) => ({ wine, up: true })),
                      ...moversDown.map((wine) => ({ wine, up: false })),
                    ].map(({ wine, up }) => {
                      return (
                        <li
                          key={`${up ? "up" : "down"}-${wine.wineVintageId}`}
                          className="flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-surface-bg"
                        >
                          <div
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                              up ? "bg-green-50" : "bg-red-50",
                            )}
                          >
                            {up ? (
                              <TrendingUp className="h-4 w-4 text-green-600" aria-hidden="true" />
                            ) : (
                              <TrendingDown className="h-4 w-4 text-red-500" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-charcoal">{wineTitle(wine)}</p>
                            <p className="truncate text-xs text-slate">
                              Cote {formatEur(wine.estimateMid)} · {regionLabel(wine.region)}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-0.5">
                            <Badge
                              className={cn(
                                "text-xs",
                                up
                                  ? "border-green-200 bg-green-50 text-green-700"
                                  : "border-red-200 bg-red-50 text-red-600",
                              )}
                            >
                              <span className="sr-only">{up ? "Hausse de " : "Baisse de "}</span>
                              {formatPct(wine.trend12mPct)}
                            </Badge>
                            {wine.computedAt && (
                              <time
                                dateTime={wine.computedAt}
                                title={formatDateTime(wine.computedAt)}
                                className="whitespace-nowrap text-xs text-slate"
                              >
                                {formatRelativeTime(wine.computedAt, now)}
                              </time>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <EmptyState
                    compact
                    icon={BarChart3}
                    title={overview.loading ? "Chargement des variations…" : "Aucune variation calculée"}
                    description={
                      overview.loading
                        ? undefined
                        : "Une variation sur 12 mois nécessite des ventes comparables sur au moins deux périodes."
                    }
                  />
                )}
              </div>
            </div>
          </Card>

          {/* Cotes : recherche dans le référentiel */}
          <Card className="gap-0 border-surface-border bg-white p-6">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Cotes et prix relevés</h3>
                <p className="mt-1 text-xs text-slate">
                  Cote issue des ventes conclues ; prix relevés chez les marchands et en magasin à titre de repère, pour 75 cl
                  {wines.data ? ` · ${formatNumber(wines.data.total)} référence(s)` : ""}
                </p>
              </div>
              <div className="relative">
                <label htmlFor="market-search" className="sr-only">
                  Rechercher un vin dans les cotes
                </label>
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" aria-hidden="true" />
                <Input
                  id="market-search"
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Rechercher un vin, un domaine…"
                  className="w-full border-surface-border pl-10 sm:w-72"
                />
              </div>
            </div>

            {wines.error && !wines.data && (
              <DataNotice
                kind="error"
                className="mb-4"
                description={wines.error.message}
                onRetry={() => void wines.refresh()}
              />
            )}

            <div className="overflow-x-auto">
              <table className="w-full">
                <caption className="sr-only">Cotes des références suivies</caption>
                <thead>
                  <tr className="border-b border-surface-border">
                    <th scope="col" className={cn(thClass, "text-left")}>Vin</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Millésime</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Région</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Cote (ventes)</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Prix relevés</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Dernière vente</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Tendance 12 mois</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Liquidité</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Comparables</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Base</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border" aria-busy={wines.loading}>
                  {wineItems.map((wine) => (
                    <tr key={wine.wineVintageId} className="transition-colors hover:bg-surface-bg/50">
                      <th scope="row" className="p-3 text-left font-normal">
                        <span className="block text-sm font-medium text-charcoal">{wine.wineName}</span>
                        <span className="block text-xs text-slate">{wine.producerName}</span>
                      </th>
                      <td className="p-3 font-mono text-sm text-charcoal">{wine.vintage}</td>
                      <td className="p-3 text-sm text-slate">{regionLabel(wine.region)}</td>
                      <td className="whitespace-nowrap p-3 text-right font-mono text-sm text-charcoal">
                        {wine.estimateLow !== null && wine.estimateHigh !== null
                          ? `${formatEur(wine.estimateLow)} – ${formatEur(wine.estimateHigh)}`
                          : PLACEHOLDER}
                      </td>
                      <td className="whitespace-nowrap p-3 text-right">
                        <span className="block font-mono text-sm text-charcoal">{formatEur(wine.retailAvgEur)}</span>
                        {wine.retailMinEur !== null && wine.retailMaxEur !== null && wine.retailMinEur !== wine.retailMaxEur && (
                          <span className="block text-xs text-slate">
                            {formatEur(wine.retailMinEur)} – {formatEur(wine.retailMaxEur)}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap p-3 text-right">
                        <span className="block font-mono text-sm text-charcoal">{formatEur(wine.lastSaleEur)}</span>
                        {wine.lastSaleAt && (
                          <span className="block text-xs text-slate">{formatDate(wine.lastSaleAt)}</span>
                        )}
                      </td>
                      <td className={cn("whitespace-nowrap p-3 text-right font-mono text-sm font-semibold", trendClass(wine.trend12mPct))}>
                        {formatPct(wine.trend12mPct)}
                      </td>
                      <td className="whitespace-nowrap p-3 text-right font-mono text-sm text-charcoal">
                        {formatScore(wine.liquidityScore)}
                      </td>
                      <td className="p-3 text-right font-mono text-sm text-charcoal">
                        {formatNumber(wine.comparablesCount)}
                      </td>
                      <td className="p-3">
                        {wine.basis === "donnees-insuffisantes" ? (
                          <Badge
                            className="border-surface-border bg-surface-bg text-xs text-slate"
                            title="Moins de 3 ventes conclues comparables : aucune cote publiée. Les prix relevés ne sont pas des ventes."
                          >
                            Données insuffisantes
                          </Badge>
                        ) : (
                          <Badge className="border-green-200 bg-green-50 text-xs text-green-700">
                            Ventes comparables
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                  {wineItems.length === 0 && (
                    <tr>
                      <td colSpan={10}>
                        <EmptyState
                          compact
                          icon={Search}
                          title={
                            wines.loading
                              ? "Chargement des cotes…"
                              : search
                                ? `Aucune référence ne correspond à « ${search} »`
                                : "Aucune cote publiée"
                          }
                          description={
                            wines.loading
                              ? undefined
                              : notConfigured
                                ? "Configurez Supabase pour activer le référentiel et les cotes."
                                : search
                                  ? "Vérifiez l'orthographe ou élargissez la recherche. Seules les références ≥ 50 € sont listées."
                                  : "En attente de la première synchronisation des sources."
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {indices.length === 0 && indicesSection}

          {/* Ventes aux enchères */}
          <Card className="gap-0 border-surface-border bg-white p-6">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Ventes aux enchères récentes</h3>
                <p className="mt-1 text-xs text-slate">
                  Résultats des dernières adjudications sur le marché secondaire
                  {auctions.data ? ` · ${formatNumber(auctions.data.total)} résultat(s)` : ""}
                </p>
              </div>
              <div
                role="group"
                aria-label="Filtrer par région"
                className="flex gap-1 rounded-lg border border-surface-border bg-surface-bg p-0.5"
              >
                {REGION_TABS.map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={region === key}
                    onClick={() => selectRegion(key)}
                    className={cn(
                      "rounded-md px-3 py-1 text-xs font-medium transition-all",
                      region === key ? "bg-wine text-white shadow-sm" : "text-slate hover:text-charcoal",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {auctions.error && !auctions.data && (
              <DataNotice
                kind="error"
                className="mb-4"
                description={auctions.error.message}
                onRetry={() => void auctions.refresh()}
              />
            )}

            <div className="overflow-x-auto">
              <table className="w-full">
                <caption className="sr-only">Résultats des ventes aux enchères</caption>
                <thead>
                  <tr className="border-b border-surface-border">
                    <th scope="col" className={cn(thClass, "text-left")}>Date</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Maison / source</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Vin</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Millésime</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Prix réalisé</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Format / lot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border" aria-busy={auctions.loading}>
                  {auctionItems.map((result) => (
                    <tr key={result.id} className="transition-colors hover:bg-surface-bg/50">
                      <td className="whitespace-nowrap p-3 text-sm text-slate">
                        <time dateTime={result.observedAt}>{formatDate(result.observedAt)}</time>
                      </td>
                      <td className="p-3">
                        <span className="text-sm font-medium text-charcoal">{venueOf(result)}</span>
                        {result.saleName && <span className="block text-xs text-slate">{result.saleName}</span>}
                      </td>
                      <th scope="row" className="p-3 text-left font-normal">
                        {result.url ? (
                          <a
                            href={result.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sm font-medium text-charcoal hover:text-wine"
                          >
                            {result.wineName}
                            <ExternalLink className="h-3 w-3 text-slate" aria-hidden="true" />
                            <span className="sr-only">(nouvel onglet)</span>
                          </a>
                        ) : (
                          <span className="text-sm font-medium text-charcoal">{result.wineName}</span>
                        )}
                      </th>
                      <td className="p-3 font-mono text-sm text-charcoal">{result.vintage}</td>
                      <td className="whitespace-nowrap p-3 text-right">
                        <span className="block font-mono text-sm font-bold text-charcoal">{formatEur(result.priceEur)}</span>
                        <span className="block text-xs text-slate">
                          {result.includesBuyerPremium === true
                            ? "frais inclus"
                            : result.includesBuyerPremium === false
                              ? "prix marteau"
                              : ""}
                          {result.lotQuantity > 1 || result.priceEur75cl !== result.priceEur
                            ? `${result.includesBuyerPremium === null ? "" : " · "}${formatEur(result.priceEur75cl)} / 75 cl`
                            : ""}
                        </span>
                      </td>
                      <td className="whitespace-nowrap p-3 text-sm text-slate">
                        {lotLabel(result.format, result.lotQuantity)}
                        {result.lotNumber && <span className="block text-xs">Lot {result.lotNumber}</span>}
                      </td>
                    </tr>
                  ))}
                  {auctionItems.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState
                          compact
                          icon={Gavel}
                          title={auctions.loading ? "Chargement des adjudications…" : "Aucune adjudication enregistrée"}
                          description={
                            auctions.loading
                              ? undefined
                              : notConfigured
                                ? "Configurez Supabase pour afficher les résultats d'enchères."
                                : region !== "all"
                                  ? `Aucune vente aux enchères en ${regionLabel(region)} pour le moment.`
                                  : "En attente de la première synchronisation des sources."
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {auctionsTotalPages > 1 && (
              <nav aria-label="Pagination des ventes aux enchères" className="mt-4 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setAuctionsPage((page) => Math.max(1, page - 1))}
                  disabled={auctionsPage <= 1}
                  className="rounded-full border border-surface-border px-3 py-1 text-xs font-medium text-charcoal transition-colors hover:border-wine/30 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Précédent
                </button>
                <span className="text-xs text-slate">
                  Page {auctionsPage} sur {auctionsTotalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setAuctionsPage((page) => Math.min(auctionsTotalPages, page + 1))}
                  disabled={auctionsPage >= auctionsTotalPages}
                  className="rounded-full border border-surface-border px-3 py-1 text-xs font-medium text-charcoal transition-colors hover:border-wine/30 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Suivant
                </button>
              </nav>
            )}
          </Card>

          {/* Sources de données */}
          <Card className="gap-0 border-surface-border bg-white p-6">
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Sources de données</h3>
                <p className="mt-1 text-xs text-slate">
                  Flux intégrés au calcul des cotes : seules les sources configurées et actives sont synchronisées
                </p>
              </div>
              <div
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3 py-1.5",
                  activeSources > 0 ? "border-green-200 bg-green-50" : "border-surface-border bg-surface-bg",
                )}
              >
                <Shield
                  className={cn("h-3.5 w-3.5", activeSources > 0 ? "text-green-600" : "text-slate")}
                  aria-hidden="true"
                />
                <span className={cn("text-xs font-medium", activeSources > 0 ? "text-green-700" : "text-slate")}>
                  {data ? `${activeSources} source${activeSources > 1 ? "s" : ""} active${activeSources > 1 ? "s" : ""}` : PLACEHOLDER}
                </span>
              </div>
            </div>

            {sources.length > 0 ? (
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {sources.map((source) => (
                  <SourceCard key={source.id} source={source} now={now} />
                ))}
              </ul>
            ) : (
              <EmptyState
                compact
                icon={Globe}
                title={overview.loading ? "Chargement des sources…" : "Aucune source déclarée"}
                description={
                  overview.loading
                    ? undefined
                    : notConfigured
                      ? "Configurez Supabase pour suivre l'état des sources de données."
                      : "Les sources apparaissent ici dès qu'elles sont déclarées côté serveur."
                }
              />
            )}
          </Card>

          {/* Offre Premium */}
          <Card className="gap-0 overflow-hidden border-surface-border bg-white p-0">
            <div className="relative">
              <div className="absolute inset-0 bg-linear-to-r from-wine/5 via-gold/5 to-wine/5" aria-hidden="true" />
              <div className="relative p-8 md:p-10">
                <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
                  <div className="lg:max-w-xl">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-wine">
                        <Lock className="h-6 w-6 text-white" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-charcoal">Accès Premium</h3>
                        <p className="text-sm text-slate">Débloquez l&apos;accès complet aux données de marché</p>
                      </div>
                    </div>
                    <ul className="mt-6 grid grid-cols-2 gap-3">
                      {premiumFeatures.map((feature) => {
                        const FeatureIcon = feature.icon;
                        return (
                          <li
                            key={feature.label}
                            className="flex items-center gap-2.5 rounded-lg border border-surface-border bg-white p-3"
                          >
                            <FeatureIcon className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                            <span className="text-sm font-medium text-charcoal">{feature.label}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  <div className="flex flex-col items-center gap-4 lg:items-end">
                    <div className="text-center lg:text-right">
                      <p className="mb-1 text-xs font-medium uppercase tracking-wider text-slate">À partir de</p>
                      <div className="flex items-baseline gap-1">
                        <span className="font-mono text-3xl font-bold text-charcoal">29</span>
                        <span className="text-lg text-slate">&euro;/mois</span>
                      </div>
                    </div>
                    <Button
                      asChild
                      className="h-auto rounded-xl bg-wine px-8 py-3 text-sm font-bold text-white shadow-lg shadow-wine/20 hover:bg-wine-hover"
                    >
                      <Link href="/dashboard/settings">
                        Passer au plan Premium
                        <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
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

// Ce que représente chaque prix : seule une vente conclue fonde une cote.
const PRICE_KIND_LABELS: Record<string, { label: string; realized: boolean }> = {
  enchere_marteau: { label: "Adjudication (hors frais)", realized: true },
  enchere_frais_inclus: { label: "Adjudication (frais inclus)", realized: true },
  transaction_bourse: { label: "Transaction de bourse", realized: true },
  vente_marketplace: { label: "Vente sur plateforme", realized: true },
  vente_plateforme: { label: "Vente Prestige Bottles", realized: true },
  offre_bourse: { label: "Offre de bourse", realized: false },
  demande_bourse: { label: "Demande de bourse", realized: false },
  prix_marchand: { label: "Prix relevé en magasin", realized: false },
  annonce_marketplace: { label: "Annonce en ligne", realized: false },
};

function LatestPrices({
  prices,
  loading,
  venueOf,
}: {
  prices: AuctionResult[];
  loading: boolean;
  venueOf: (result: Pick<AuctionResult, "venue" | "sourceId">) => string;
}) {
  return (
    <Card className="gap-0 border-surface-border bg-white p-6">
      <div className="mb-5">
        <h3 className="text-sm font-semibold text-charcoal">Derniers prix observés</h3>
        <p className="mt-1 text-xs text-slate">
          Chaque prix est daté et sourcé. Les prix relevés en magasin et les annonces servent de repère, ils ne comptent pas
          comme des ventes.
        </p>
      </div>
      {prices.length === 0 ? (
        <EmptyState
          compact
          icon={Calendar}
          title={loading ? "Chargement des prix…" : "Aucun prix observé pour l'instant"}
          description={loading ? undefined : "Les prix apparaîtront dès la première synchronisation des sources."}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-busy={loading}>
          {prices.map((price) => {
            const kind = PRICE_KIND_LABELS[price.kind] ?? { label: price.kind, realized: false };
            return (
              <li key={price.id} className="rounded-lg border border-surface-border bg-surface-bg/40 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-charcoal" title={wineTitle(price)}>
                      {wineTitle(price)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate">{regionLabel(price.region)}</p>
                  </div>
                  <span className="shrink-0 font-mono text-base font-bold text-charcoal">{formatEur(price.priceEur75cl)}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate">
                  <Badge
                    className={cn(
                      "text-[10px]",
                      kind.realized ? "border-green-200 bg-green-50 text-green-700" : "border-surface-border bg-white text-slate",
                    )}
                  >
                    {kind.label}
                  </Badge>
                  <span>{venueOf(price)}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={price.observedAt}>{formatDate(price.observedAt)}</time>
                  {price.currency !== "EUR" && <span>({formatNumber(price.price)} {price.currency})</span>}
                  {price.url && (
                    <a
                      href={price.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto inline-flex items-center gap-1 text-wine hover:underline"
                    >
                      Source <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span className="sr-only">(nouvel onglet)</span>
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function SourceCard({ source, now }: { source: MarketSourceStatus; now: number }) {
  const active = source.configured && source.enabled;
  const status = source.lastStatus ? SYNC_STATUS[source.lastStatus] : null;
  return (
    <li className="rounded-xl border border-surface-border p-4 transition-all hover:border-wine/20 hover:shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-surface-border bg-surface-bg">
            <Globe className="h-5 w-5 text-wine" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h4 className="truncate text-sm font-semibold text-charcoal">{source.name}</h4>
            <span className="text-xs text-slate">{SOURCE_KIND_LABELS[source.kind] ?? source.kind}</span>
          </div>
        </div>
        <Badge
          className={cn(
            "text-xs",
            active
              ? "border-green-200 bg-green-50 text-green-700"
              : "border-surface-border bg-surface-bg text-slate",
          )}
        >
          {active ? "Connectée" : !source.configured ? "Non configurée" : "Désactivée"}
        </Badge>
      </div>
      <dl className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate">Observations</dt>
          <dd className="font-mono font-medium text-charcoal">{formatNumber(source.observationsCount)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate">Dernière synchronisation</dt>
          <dd className="text-charcoal">
            {source.lastSyncAt ? (
              <time dateTime={source.lastSyncAt} title={formatDateTime(source.lastSyncAt)}>
                {formatRelativeTime(source.lastSyncAt, now)}
              </time>
            ) : (
              "Jamais"
            )}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate">Statut</dt>
          <dd>
            {status ? <Badge className={cn("text-xs", status.className)}>{status.label}</Badge> : PLACEHOLDER}
          </dd>
        </div>
      </dl>
      {source.attribution && (
        <SourceAttribution attribution={source.attribution} className="mt-3 border-t border-surface-border pt-3" />
      )}
    </li>
  );
}
