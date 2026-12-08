"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, BarChart3, Calendar, ExternalLink, Gavel, Globe, Search } from "lucide-react";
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
import { FORMAT_LABELS } from "@/components/dashboard/bottle-fields";
import { COUNTRY_LABELS, REGION_COUNTRIES, regionsOfCountry, type RegionCountry } from "@/backend/src/shared/regions";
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

/**
 * Filtre des enchères « pays, puis région » tiré de la taxonomie
 * (`shared/regions.ts`, #260) : `country` seul = toutes ses régions ;
 * `region` seul = une région (dont `Autre`, sans pays).
 */
type AuctionFilter = { country: RegionCountry | null; region: string | null };
const ALL_AUCTIONS: AuctionFilter = { country: null, region: null };

/** Gabarit des cartes d'indice tant qu'aucune série n'est publiée. */
const INDEX_TEMPLATE_LABELS = ["Indice Bordeaux", "Indice Bourgogne", "Indice Champagne", "Indice global"];

const AUCTIONS_PAGE_SIZE = 20;
const WINES_PAGE_SIZE = 20;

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
  succes: { label: "Synchronisée", className: "bg-status-good/10 text-status-good" },
  partiel: { label: "Partielle", className: "bg-status-amber/10 text-status-amber" },
  echec: { label: "En échec", className: "bg-status-sell/10 text-status-sell" },
  en_cours: { label: "En cours", className: "bg-wine/10 text-wine" },
  ignore: { label: "Ignorée", className: "bg-status-stable/10 text-status-stable" },
};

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
  return value > 0 ? "text-status-good" : "text-status-sell";
}

/** Pastille de variation : couleur d'état sur sa teinte à 10 %. */
function DeltaPill({ value, className }: { value: number | null | undefined; className?: string }) {
  const known = typeof value === "number" && Number.isFinite(value);
  const Icon = !known || value === 0 ? null : value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
        !known || value === 0
          ? "bg-status-stable/10 text-status-stable"
          : value > 0
            ? "bg-status-good/10 text-status-good"
            : "bg-status-sell/10 text-status-sell",
        className,
      )}
    >
      {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
      {formatPct(value)}
    </span>
  );
}

/** « Impériale (6 L) × 2 » : libellé français du format, code brut s'il est inconnu. */
function lotLabel(format: string, lotQuantity: number): string {
  const label = (FORMAT_LABELS as Record<string, string>)[format] ?? format;
  return lotQuantity > 1 ? `${label} × ${lotQuantity}` : label;
}

/** Ramène le haut d'un tableau à l'écran après un changement de page. */
function scrollToTop(element: HTMLElement | null) {
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  element?.scrollIntoView?.({ block: "start", behavior: reduce ? "auto" : "smooth" });
}

function wineTitle(wine: Pick<MarketWine, "wineName" | "vintage">): string {
  return `${wine.wineName} ${wine.vintage}`;
}

const PANEL = "gap-0 rounded-md border-line bg-card p-0 shadow-none";
const AXIS_TICK = { fontSize: 10, fill: "var(--muted-foreground)", fontFamily: "var(--font-mono)" };
const thClass = "label whitespace-nowrap px-3 py-3 font-normal text-slate first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6";
const tdClass = "px-3 py-3.5 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6";
const PILL = "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium";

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

/** Précédent / Suivant, avec la position dans la liste (« 21–40 sur 152 »). */
function Pagination({
  label,
  page,
  totalPages,
  total,
  pageSize,
  onPage,
}: {
  label: string;
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 sm:px-6">
      <Button type="button" variant="outline" size="sm" onClick={() => onPage(Math.max(1, page - 1))} disabled={page <= 1}>
        Précédent
      </Button>
      <span className="label text-center tabular-nums text-slate">
        {formatNumber(first)}–{formatNumber(last)} sur {formatNumber(total)}
        <span className="hidden sm:inline">
          {" "}
          · page {formatNumber(page)} sur {formatNumber(totalPages)}
        </span>
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onPage(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages}
      >
        Suivant
      </Button>
    </nav>
  );
}

/** Puce de filtre avec son compteur (masqué tant que le décompte est inconnu). */
function CountChip({
  active,
  count,
  label,
  onClick,
}: {
  active: boolean;
  count: number | null;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={count === null ? label : `${label} (${formatNumber(count)} vente${count > 1 ? "s" : ""})`}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
        active
          ? "border-wine bg-wine text-paper-hi"
          : count === 0
            ? "border-line text-slate/70 hover:border-ink hover:text-ink"
            : "border-line text-slate hover:border-ink hover:text-ink",
      )}
    >
      {label}
      {count !== null && (
        <span aria-hidden="true" className={cn("tabular-nums", active ? "text-paper-hi/75" : "text-slate/80")}>
          {formatNumber(count)}
        </span>
      )}
    </button>
  );
}

/** Onglets des enchères : pays, puis régions du pays choisi, chacun avec son compteur. */
function AuctionRegionFilter({
  filter,
  counts,
  onChange,
}: {
  filter: AuctionFilter;
  counts: Record<string, number> | null;
  onChange: (filter: AuctionFilter) => void;
}) {
  const countOf = (regions: readonly string[]): number | null =>
    counts ? regions.reduce((sum, region) => sum + (counts[region] ?? 0), 0) : null;
  const total = counts ? Object.values(counts).reduce((sum, value) => sum + value, 0) : null;
  const activeCountry = filter.country;
  const others = countOf(["Autre"]);
  return (
    <div className="flex flex-col gap-2.5 border-b border-line px-5 py-3 sm:px-6">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer les enchères par pays">
        <span className="label mr-2 text-slate">Pays</span>
        <CountChip active={!filter.country && !filter.region} count={total} label="Toutes" onClick={() => onChange(ALL_AUCTIONS)} />
        {REGION_COUNTRIES.map((country) => (
          <CountChip
            key={country}
            active={activeCountry === country}
            count={countOf(regionsOfCountry(country))}
            label={COUNTRY_LABELS[country].fr}
            onClick={() => onChange({ country, region: null })}
          />
        ))}
        {(others === null || others > 0) && (
          <CountChip
            active={filter.region === "Autre"}
            count={others}
            label={regionLabel("Autre")}
            onClick={() => onChange({ country: null, region: "Autre" })}
          />
        )}
      </div>
      {activeCountry && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer les enchères par région">
          <span className="label mr-2 text-slate">Région</span>
          <CountChip
            active={!filter.region}
            count={countOf(regionsOfCountry(activeCountry))}
            label="Toutes"
            onClick={() => onChange({ country: activeCountry, region: null })}
          />
          {regionsOfCountry(activeCountry).map((region) => (
            <CountChip
              key={region}
              active={filter.region === region}
              count={counts ? counts[region] ?? 0 : null}
              label={regionLabel(region)}
              onClick={() => onChange({ country: activeCountry, region })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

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
    <div className="rounded-md border border-line bg-card px-3 py-2 shadow-[0_12px_26px_-12px_rgba(16,12,11,0.45)]">
      <p className="label text-slate">{formatDate(label)}</p>
      <p className="mt-1 text-sm font-semibold tabular-nums text-ink">{formatIndexValue(payload[0].value)} pts</p>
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
        description="Deux relevés au moins sont nécessaires. Un point s'ajoute à chaque synchronisation."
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
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.2} />
                <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="date"
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              tickMargin={8}
              tickFormatter={(value: string) => formatDate(value, { day: undefined, month: "short", year: "2-digit" })}
              minTickGap={24}
            />
            <YAxis
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              width={44}
              domain={["auto", "auto"]}
              tickFormatter={(value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 0 })}
            />
            <Tooltip content={<IndexTooltip />} cursor={{ stroke: "var(--foreground)", strokeOpacity: 0.4 }} />
            <Area
              type="monotone"
              dataKey="value"
              stroke="var(--chart-1)"
              strokeWidth={1.75}
              fillOpacity={1}
              fill="url(#marketIndexFill)"
              activeDot={{ r: 4, fill: "var(--card)", stroke: "var(--chart-1)", strokeWidth: 1.5 }}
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
  const [auctionFilter, setAuctionFilter] = useState<AuctionFilter>(ALL_AUCTIONS);
  const [auctionsPage, setAuctionsPage] = useState(1);
  const winesRef = useRef<HTMLDivElement>(null);
  const auctionsRef = useRef<HTMLDivElement>(null);
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput.trim());
  // Page des cotes rattachée à sa recherche : une nouvelle recherche repart de la page 1.
  const [winesPaging, setWinesPaging] = useState({ search: "", page: 1 });
  const winesPage = winesPaging.search === search ? winesPaging.page : 1;

  const auctionsParams = useMemo(
    () => ({
      page: auctionsPage,
      pageSize: AUCTIONS_PAGE_SIZE,
      ...(auctionFilter.region
        ? { region: auctionFilter.region }
        : auctionFilter.country
          ? { country: auctionFilter.country }
          : {}),
    }),
    [auctionsPage, auctionFilter],
  );
  const auctions = useAuctions(auctionsParams);

  // Avec une recherche, le serveur classe par pertinence (nom exact ou alias d'abord).
  const winesParams = useMemo(
    () => ({ page: winesPage, pageSize: WINES_PAGE_SIZE, ...(search ? { search } : {}) }),
    [search, winesPage],
  );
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
  const wineItems = wines.data?.items ?? [];
  const filterLabel = auctionFilter.region
    ? regionLabel(auctionFilter.region)
    : auctionFilter.country
      ? COUNTRY_LABELS[auctionFilter.country].fr
      : null;

  const selectAuctionFilter = (filter: AuctionFilter) => {
    setAuctionFilter(filter);
    setAuctionsPage(1);
  };

  const indicesSection = (
    <section aria-labelledby="indices-title">
      <h3 id="indices-title" className="sr-only">
        Indices de marché
      </h3>
      {indices.length > 0 ? (
        <Card className={PANEL}>
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            {/* Séries : la sélection pilote le graphique */}
            <div className="grid grid-cols-1 divide-y divide-line border-b border-line sm:grid-cols-2 sm:divide-y-0 lg:block lg:divide-y lg:border-b-0 lg:border-r">
              {indices.map((index) => {
                const selected = selectedIndex?.code === index.code;
                return (
                  <button
                    key={index.code}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedIndexCode(index.code)}
                    className={cn(
                      "relative block w-full px-5 py-4 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-wine sm:border-b sm:border-line sm:px-6 lg:border-b-0",
                      selected ? "bg-paper" : "hover:bg-paper/60",
                    )}
                  >
                    {selected && <span className="absolute inset-y-0 left-0 w-0.5 bg-wine" aria-hidden="true" />}
                    <span className="label block text-slate">{index.label}</span>
                    <span className="mt-2 flex items-baseline justify-between gap-3">
                      <span>
                        <span className="text-xl font-semibold tabular-nums tracking-tight text-ink">
                          {formatIndexValue(index.latest)}
                        </span>
                        {index.latest !== null && <span className="label ml-1.5 text-slate">pts</span>}
                      </span>
                      <span className="flex items-center gap-2">
                        <DeltaPill value={index.change30dPct} />
                        <span className="label text-slate">30 jours</span>
                      </span>
                    </span>
                    <span className="label mt-2 block text-slate">
                      12 mois :{" "}
                      <span className={cn("tabular-nums", trendClass(index.change12mPct))}>
                        {formatPct(index.change12mPct)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="px-5 py-6 sm:px-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="label text-slate">{selectedIndex ? selectedIndex.label : "Évolution des indices"}</p>
                  <p className="mt-3 flex items-baseline gap-2">
                    <span className="figure text-[clamp(3rem,6vw,4.5rem)] text-ink">
                      {formatIndexValue(selectedIndex?.latest)}
                    </span>
                    <span className="label text-slate">pts</span>
                  </p>
                </div>
                {selectedIndex && (
                  <p className="label text-slate">{formatNumber(selectedIndex.points.length)} relevé(s)</p>
                )}
              </div>
              <div className="mt-5">
                <IndexChart index={selectedIndex} />
              </div>
            </div>
          </div>
          {unavailable.length > 0 && (
            <p className="border-t border-line px-5 py-3 text-xs text-slate sm:px-6">
              {unavailable.map((index) => `${index.label} : ${unavailableIndexMessage(index)}`).join(" · ")}
            </p>
          )}
        </Card>
      ) : (
        <Card className={PANEL}>
          <PanelHeader
            title="Indices de marché"
            subtitle="Calculés à partir des ventes conclues des références suivies"
          />
          <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 sm:[&>*:nth-child(n+3)]:border-t sm:[&>*:nth-child(n+3)]:border-line lg:[&>*:nth-child(n+3)]:border-t-0 sm:[&>*:nth-child(3)]:border-l-0 lg:[&>*:nth-child(3)]:border-l">
            {unavailable.length > 0
              ? unavailable.slice(0, 4).map((index) => (
                  <div key={index.code} className="px-5 py-5 sm:px-6">
                    <p className="label text-slate">{index.label}</p>
                    <p className="mt-3 text-2xl font-semibold text-slate/50">{PLACEHOLDER}</p>
                    <p className="mt-2 text-xs text-slate">{unavailableIndexMessage(index)}</p>
                  </div>
                ))
              : INDEX_TEMPLATE_LABELS.map((label) => (
                  <div key={label} className="px-5 py-5 sm:px-6" aria-busy={overview.loading}>
                    <p className="label text-slate">{label}</p>
                    <p className="mt-3 flex items-baseline justify-between gap-3">
                      <span className="text-2xl font-semibold text-slate/50">{PLACEHOLDER}</span>
                      <span className="label text-slate">
                        <span className="mr-2 text-slate/60">{PLACEHOLDER}</span>30 jours
                      </span>
                    </p>
                    <p className="mt-2 text-xs text-slate">
                      {overview.loading ? "Chargement…" : "En attente de données"}
                    </p>
                  </div>
                ))}
          </div>
        </Card>
      )}
    </section>
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <main className="flex-1 overflow-y-auto bg-background px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl space-y-6">
          {/* En-tête */}
          <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="label text-gold-ink">Marché secondaire · références ≥ 50 €</p>
              <h2 className="display mt-3 text-4xl text-ink sm:text-5xl">Données de marché</h2>
              <p className="mt-3 text-sm text-slate">Indices, cotes et ventes conclues des vins et champagnes.</p>
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              <RealtimeIndicator status={overview.status} updatedAt={overview.updatedAt} />
              {data && (
                <p className="label text-slate">
                  Données au <time dateTime={data.asOf}>{formatDateTime(data.asOf)}</time>
                </p>
              )}
            </div>
          </header>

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

          {/* Indices : en tête dès qu'ils existent, sinon après les cotes */}
          {indices.length > 0 && indicesSection}

          {/* Derniers prix observés : les données réelles d'abord */}
          <LatestPrices prices={data?.latestPrices ?? []} loading={overview.loading} venueOf={venueOf} />

          {/* Mouvements récents */}
          <Card className={PANEL}>
            <PanelHeader title="Mouvements récents" subtitle="Ventes conclues · variations de cote sur 12 mois" />

            <div className="grid grid-cols-1 divide-y divide-line lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              <div>
                <h4 className="label border-b border-line px-5 py-3 text-slate sm:px-6">Dernières ventes</h4>
                {latestAuctions.length > 0 ? (
                  <ul className="divide-y divide-line">
                    {latestAuctions.map((result) => (
                      <li key={result.id} className="flex items-center gap-4 px-5 py-3.5 sm:px-6">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink">
                            {result.wineName} {result.vintage}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate">
                            {formatEur(result.priceEur)}
                            {result.includesBuyerPremium ? " frais inclus" : ""} · {venueOf(result)} ·{" "}
                            {lotLabel(result.format, result.lotQuantity)}
                          </p>
                        </div>
                        <time
                          dateTime={result.observedAt}
                          title={formatDateTime(result.observedAt)}
                          className="label shrink-0 whitespace-nowrap text-slate"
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
                <h4 className="label border-b border-line px-5 py-3 text-slate sm:px-6">Variations sur 12 mois</h4>
                {moversUp.length + moversDown.length > 0 ? (
                  <ul className="divide-y divide-line">
                    {[
                      ...moversUp.map((wine) => ({ wine, up: true })),
                      ...moversDown.map((wine) => ({ wine, up: false })),
                    ].map(({ wine, up }) => {
                      return (
                        <li
                          key={`${up ? "up" : "down"}-${wine.wineVintageId}`}
                          className="flex items-center gap-4 px-5 py-3.5 sm:px-6"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">{wineTitle(wine)}</p>
                            <p className="mt-0.5 truncate text-xs text-slate">
                              Cote {formatEur(wine.estimateMid)} · {regionLabel(wine.region)}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span
                              className={cn(
                                PILL,
                                "gap-1 tabular-nums",
                                up ? "bg-status-good/10 text-status-good" : "bg-status-sell/10 text-status-sell",
                              )}
                            >
                              {up ? (
                                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span className="sr-only">{up ? "Hausse de " : "Baisse de "}</span>
                              {formatPct(wine.trend12mPct)}
                            </span>
                            {wine.computedAt && (
                              <time
                                dateTime={wine.computedAt}
                                title={formatDateTime(wine.computedAt)}
                                className="label whitespace-nowrap text-slate"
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
                        : "Une variation sur 12 mois exige des ventes comparables sur deux périodes au moins."
                    }
                  />
                )}
              </div>
            </div>
          </Card>

          {/* Cotes : recherche dans le référentiel */}
          <Card ref={winesRef} className={cn(PANEL, "scroll-mt-4")}>
            <PanelHeader
              title="Cotes et prix relevés"
              subtitle={
                <>
                  Pour 75 cl{wines.data ? ` · ${formatNumber(wines.data.total)} référence(s)` : ""}
                  {search && wines.data && wines.data.total > 0 ? " · par pertinence" : ""}
                </>
              }
            >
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
                  aria-describedby="market-search-hint"
                  placeholder="Rechercher un vin, un domaine…"
                  className="w-full pl-10 sm:w-72"
                />
              </div>
            </PanelHeader>
            <p id="market-search-hint" className="sr-only">
              Les résultats d&apos;une recherche sont classés par pertinence : nom exact ou alias d&apos;abord.
            </p>

            {wines.error && !wines.data && (
              <div className="border-b border-line p-5 sm:p-6">
                <DataNotice kind="error" description={wines.error.message} onRetry={() => void wines.refresh()} />
              </div>
            )}

            <div className="overflow-x-auto">
              {/* Largeur minimale seulement avec des lignes : pas de barre de défilement sous un message vide. */}
              <table className={cn("w-full", wineItems.length > 0 && "min-w-[1040px]")}>
                <caption className="sr-only">Cotes des références suivies</caption>
                <thead>
                  <tr className="border-b border-line">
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
                <tbody className="divide-y divide-line" aria-busy={wines.loading}>
                  {wineItems.map((wine) => (
                    <tr key={wine.wineVintageId} className="transition-colors hover:bg-paper/70">
                      <th scope="row" className={cn(tdClass, "min-w-[13rem] text-left font-normal")}>
                        <span className="block text-sm font-medium text-ink">{wine.wineName}</span>
                        <span className="mt-0.5 block text-xs text-slate">{wine.producerName}</span>
                      </th>
                      <td className={cn(tdClass, "font-mono text-sm tabular-nums text-ink")}>{wine.vintage}</td>
                      <td className={cn(tdClass, "text-sm text-slate")}>{regionLabel(wine.region)}</td>
                      <td className={cn(tdClass, "whitespace-nowrap text-right text-sm font-semibold tabular-nums text-ink")}>
                        {wine.estimateLow !== null && wine.estimateHigh !== null
                          ? `${formatEur(wine.estimateLow)} – ${formatEur(wine.estimateHigh)}`
                          : PLACEHOLDER}
                      </td>
                      <td className={cn(tdClass, "whitespace-nowrap text-right")}>
                        <span className="block text-sm tabular-nums text-ink">{formatEur(wine.retailAvgEur)}</span>
                        {wine.retailMinEur !== null && wine.retailMaxEur !== null && wine.retailMinEur !== wine.retailMaxEur && (
                          <span className="mt-0.5 block text-xs tabular-nums text-slate">
                            {formatEur(wine.retailMinEur)} – {formatEur(wine.retailMaxEur)}
                          </span>
                        )}
                      </td>
                      <td className={cn(tdClass, "whitespace-nowrap text-right")}>
                        <span className="block text-sm tabular-nums text-ink">{formatEur(wine.lastSaleEur)}</span>
                        {wine.lastSaleAt && (
                          <span className="mt-0.5 block text-xs tabular-nums text-slate">{formatDate(wine.lastSaleAt)}</span>
                        )}
                      </td>
                      <td className={cn(tdClass, "whitespace-nowrap text-right text-sm font-medium tabular-nums", trendClass(wine.trend12mPct))}>
                        {formatPct(wine.trend12mPct)}
                      </td>
                      <td className={cn(tdClass, "whitespace-nowrap text-right text-sm tabular-nums text-ink")}>
                        {formatScore(wine.liquidityScore)}
                      </td>
                      <td className={cn(tdClass, "text-right text-sm tabular-nums text-ink")}>
                        {formatNumber(wine.comparablesCount)}
                      </td>
                      <td className={tdClass}>
                        {wine.basis === "donnees-insuffisantes" ? (
                          <Badge
                            variant="stable"
                            className="rounded-full"
                            title="Moins de 3 ventes conclues comparables : aucune cote publiée. Les prix relevés ne sont pas des ventes."
                          >
                            Données insuffisantes
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="rounded-full border-transparent bg-status-good/10 text-status-good">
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
            {wines.data && (
              <Pagination
                label="Pagination des cotes"
                page={wines.data.page}
                totalPages={wines.data.totalPages}
                total={wines.data.total}
                pageSize={wines.data.pageSize}
                onPage={(page) => {
                  setWinesPaging({ search, page });
                  scrollToTop(winesRef.current);
                }}
              />
            )}
            <p className="border-t border-line px-5 py-3 text-xs text-slate sm:px-6">
              La cote vient des seules ventes conclues. Les prix relevés chez les marchands et en magasin sont un repère.
            </p>
          </Card>

          {indices.length === 0 && indicesSection}

          {/* Ventes aux enchères */}
          <Card ref={auctionsRef} className={cn(PANEL, "scroll-mt-4")}>
            <PanelHeader
              title="Ventes aux enchères récentes"
              subtitle={
                <>
                  Adjudications{filterLabel ? ` · ${filterLabel}` : ""}
                  {auctions.data ? ` · ${formatNumber(auctions.data.total)} résultat(s)` : ""}
                </>
              }
            />
            <AuctionRegionFilter
              filter={auctionFilter}
              counts={auctions.data?.regionCounts ?? null}
              onChange={selectAuctionFilter}
            />

            {auctions.error && !auctions.data && (
              <div className="border-b border-line p-5 sm:p-6">
                <DataNotice kind="error" description={auctions.error.message} onRetry={() => void auctions.refresh()} />
              </div>
            )}

            <div className="overflow-x-auto">
              <table className={cn("w-full", auctionItems.length > 0 && "min-w-[760px]")}>
                <caption className="sr-only">Résultats des ventes aux enchères</caption>
                <thead>
                  <tr className="border-b border-line">
                    <th scope="col" className={cn(thClass, "text-left")}>Date</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Maison / source</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Vin</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Millésime</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Prix réalisé</th>
                    <th scope="col" className={cn(thClass, "text-left")}>Format / lot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line" aria-busy={auctions.loading}>
                  {auctionItems.map((result) => (
                    <tr key={result.id} className="transition-colors hover:bg-paper/70">
                      <td className={cn(tdClass, "whitespace-nowrap font-mono text-xs tabular-nums text-slate")}>
                        <time dateTime={result.observedAt}>{formatDate(result.observedAt)}</time>
                      </td>
                      <td className={tdClass}>
                        <span className="text-sm text-ink">{venueOf(result)}</span>
                        {result.saleName && <span className="mt-0.5 block text-xs text-slate">{result.saleName}</span>}
                      </td>
                      <th scope="row" className={cn(tdClass, "min-w-[12rem] text-left font-normal")}>
                        {result.url ? (
                          <a
                            href={result.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sm font-medium text-ink hover:text-wine"
                          >
                            {result.wineName}
                            <ExternalLink className="h-3 w-3 text-slate" aria-hidden="true" />
                            <span className="sr-only">(nouvel onglet)</span>
                          </a>
                        ) : (
                          <span className="text-sm font-medium text-ink">{result.wineName}</span>
                        )}
                      </th>
                      <td className={cn(tdClass, "font-mono text-sm tabular-nums text-ink")}>{result.vintage}</td>
                      <td className={cn(tdClass, "whitespace-nowrap text-right")}>
                        <span className="block text-sm font-semibold tabular-nums text-ink">{formatEur(result.priceEur)}</span>
                        <span className="mt-0.5 block text-xs tabular-nums text-slate">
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
                      <td className={cn(tdClass, "whitespace-nowrap text-sm text-slate")}>
                        {lotLabel(result.format, result.lotQuantity)}
                        {result.lotNumber && <span className="mt-0.5 block text-xs">Lot {result.lotNumber}</span>}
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
                                : filterLabel
                                  ? `Aucune vente aux enchères pour ${filterLabel} pour le moment.`
                                  : "En attente de la première synchronisation des sources."
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {auctions.data && (
              <Pagination
                label="Pagination des ventes aux enchères"
                page={auctions.data.page}
                totalPages={auctions.data.totalPages}
                total={auctions.data.total}
                pageSize={auctions.data.pageSize}
                onPage={(page) => {
                  setAuctionsPage(page);
                  scrollToTop(auctionsRef.current);
                }}
              />
            )}
          </Card>

          {/* Sources de données */}
          <Card className={PANEL}>
            <PanelHeader title="Sources de données" subtitle="Seules les sources configurées et actives sont synchronisées">
              <span
                className={cn(
                  PILL,
                  "gap-1.5 py-1",
                  activeSources > 0 ? "bg-status-good/10 text-status-good" : "bg-status-stable/10 text-status-stable",
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                {data ? `${activeSources} source${activeSources > 1 ? "s" : ""} active${activeSources > 1 ? "s" : ""}` : PLACEHOLDER}
              </span>
            </PanelHeader>

            {sources.length > 0 ? (
              <div className="overflow-hidden">
                <ul className="-mb-px -mr-px grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                  {sources.map((source) => (
                    <SourceCard key={source.id} source={source} now={now} />
                  ))}
                </ul>
              </div>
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
    <Card className={PANEL}>
      <PanelHeader title="Derniers prix observés" subtitle="Chaque prix est daté et sourcé · pour 75 cl" />
      {prices.length === 0 ? (
        <EmptyState
          compact
          icon={Calendar}
          title={loading ? "Chargement des prix…" : "Aucun prix observé pour l'instant"}
          description={loading ? undefined : "Les prix apparaîtront dès la première synchronisation des sources."}
        />
      ) : (
        <div className="overflow-hidden">
        <ul className="-mb-px -mr-px grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3" aria-busy={loading}>
          {prices.map((price) => {
            const kind = PRICE_KIND_LABELS[price.kind] ?? { label: price.kind, realized: false };
            return (
              <li key={price.id} className="border-b border-r border-line px-5 py-4 sm:px-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink" title={wineTitle(price)}>
                      {wineTitle(price)}
                    </p>
                    <p className="label mt-1 text-slate">{regionLabel(price.region)}</p>
                  </div>
                  <span className="shrink-0 text-lg font-semibold tabular-nums tracking-tight text-ink">
                    {formatEur(price.priceEur75cl)}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-slate">
                  <span
                    className={cn(
                      PILL,
                      kind.realized ? "bg-status-good/10 text-status-good" : "bg-status-stable/10 text-status-stable",
                    )}
                  >
                    {kind.label}
                  </span>
                  <span>{venueOf(price)}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={price.observedAt} className="tabular-nums">
                    {formatDate(price.observedAt)}
                  </time>
                  {price.currency !== "EUR" && (
                    <span className="tabular-nums">
                      ({formatNumber(price.price)} {price.currency})
                    </span>
                  )}
                  {price.url && (
                    <a
                      href={price.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto inline-flex items-center gap-1 font-medium text-wine underline-offset-2 hover:underline"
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
        </div>
      )}
      <p className="border-t border-line px-5 py-3 text-xs text-slate sm:px-6">
        Les prix relevés en magasin et les annonces servent de repère : ils ne comptent pas comme des ventes.
      </p>
    </Card>
  );
}

function SourceCard({ source, now }: { source: MarketSourceStatus; now: number }) {
  const active = source.configured && source.enabled;
  const status = source.lastStatus ? SYNC_STATUS[source.lastStatus] : null;
  return (
    <li className="border-b border-r border-line px-5 py-4 sm:px-6">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="break-words text-sm font-medium text-ink">{source.name}</h4>
          <span className="label mt-1 block text-slate">{SOURCE_KIND_LABELS[source.kind] ?? source.kind}</span>
        </div>
        <span
          className={cn(PILL, "shrink-0", active ? "bg-status-good/10 text-status-good" : "bg-status-stable/10 text-status-stable")}
        >
          {active ? "Connectée" : !source.configured ? "Non configurée" : "Désactivée"}
        </span>
      </div>
      <dl className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate">Observations</dt>
          <dd className="font-semibold tabular-nums text-ink">{formatNumber(source.observationsCount)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate">Dernière synchronisation</dt>
          <dd className="tabular-nums text-ink">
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
          <dd>{status ? <span className={cn(PILL, status.className)}>{status.label}</span> : PLACEHOLDER}</dd>
        </div>
      </dl>
      {source.attribution && (
        <SourceAttribution attribution={source.attribution} className="mt-3 border-t border-line pt-3" />
      )}
    </li>
  );
}
