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
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { ChartPlaceholder, DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { SourceAttribution } from "@/components/source-attribution";
import { useFormatLabel } from "@/components/dashboard/bottle-fields";
import { PLACEHOLDER, useFormat } from "@/components/dashboard/format";
import { QuoteMeaning } from "@/components/dashboard/quote-meaning";
import {
  COUNTRY_LABELS,
  REGION_COUNTRIES,
  REGIONS,
  regionsOfCountry,
  type RegionCountry,
} from "@/backend/src/shared/regions";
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
const INDEX_TEMPLATE_REGIONS = ["Bordeaux", "Bourgogne", "Champagne"];

/** Codes d'indice régionaux (`PB-BORDEAUX`…) : le libellé suit la langue de l'interface (#203). */
const INDEX_REGIONS = new Map<string, string>(REGIONS.map((region) => [`PB-${region.toUpperCase()}`, region]));

const AUCTIONS_PAGE_SIZE = 20;
const WINES_PAGE_SIZE = 20;

const SYNC_STATUS_CLASS: Record<SyncStatus, string> = {
  succes: "bg-status-good/10 text-status-good",
  partiel: "bg-status-amber/10 text-status-amber",
  echec: "bg-status-sell/10 text-status-sell",
  en_cours: "bg-wine/10 text-wine",
  ignore: "bg-status-stable/10 text-status-stable",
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

function formatIndexValue(value: number | null | undefined, intl: string): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return PLACEHOLDER;
  return value.toLocaleString(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function trendClass(value: number | null | undefined): string {
  if (typeof value !== "number" || value === 0) return "text-slate";
  return value > 0 ? "text-status-good" : "text-status-sell";
}

/** Pastille de variation : couleur d'état sur sa teinte à 10 %. */
function DeltaPill({ value, className }: { value: number | null | undefined; className?: string }) {
  const { formatPct } = useFormat();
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

/** « Impériale (6 L) × 2 » : libellé du format déjà traduit (`useFormatLabel`), suivi de la quantité du lot. */
function lotLabel(formatLabel: string, lotQuantity: number): string {
  return lotQuantity > 1 ? `${formatLabel} × ${lotQuantity}` : formatLabel;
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
  const t = useTranslations("market");
  const { formatNumber } = useFormat();
  if (totalPages <= 1) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 sm:px-6">
      <Button type="button" variant="outline" size="sm" onClick={() => onPage(Math.max(1, page - 1))} disabled={page <= 1}>
        {t("previous")}
      </Button>
      <span className="label text-center tabular-nums text-slate">
        {t("pageRange", { first: formatNumber(first), last: formatNumber(last), total: formatNumber(total) })}
        <span className="hidden sm:inline">
          {" "}
          · {t("pageOf", { page: formatNumber(page), total: formatNumber(totalPages) })}
        </span>
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onPage(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages}
      >
        {t("next")}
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
  const t = useTranslations("market.auctionFilter");
  const { formatNumber } = useFormat();
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={count === null ? label : t("chip", { label, count })}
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
  const t = useTranslations("market.auctionFilter");
  const { regionLabel, locale } = useFormat();
  const countOf = (regions: readonly string[]): number | null =>
    counts ? regions.reduce((sum, region) => sum + (counts[region] ?? 0), 0) : null;
  const total = counts ? Object.values(counts).reduce((sum, value) => sum + value, 0) : null;
  const activeCountry = filter.country;
  const others = countOf(["Autre"]);
  return (
    <div className="flex flex-col gap-2.5 border-b border-line px-5 py-3 sm:px-6">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("byCountry")}>
        <span className="label mr-2 text-slate">{t("country")}</span>
        <CountChip active={!filter.country && !filter.region} count={total} label={t("all")} onClick={() => onChange(ALL_AUCTIONS)} />
        {REGION_COUNTRIES.map((country) => (
          <CountChip
            key={country}
            active={activeCountry === country}
            count={countOf(regionsOfCountry(country))}
            label={COUNTRY_LABELS[country][locale]}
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
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("byRegion")}>
          <span className="label mr-2 text-slate">{t("region")}</span>
          <CountChip
            active={!filter.region}
            count={countOf(regionsOfCountry(activeCountry))}
            label={t("all")}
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
  const t = useTranslations("market");
  const { formatDate, formatNumber, intl } = useFormat();
  if (!active || !payload || payload.length === 0) return null;
  const constituents = payload[0].payload?.constituents;
  return (
    <div className="rounded-md border border-line bg-card px-3 py-2 shadow-[0_12px_26px_-12px_rgba(16,12,11,0.45)]">
      <p className="label text-slate">{formatDate(label)}</p>
      <p className="mt-1 text-sm font-semibold tabular-nums text-ink">{t("points", { value: formatIndexValue(payload[0].value, intl) })}</p>
      {typeof constituents === "number" && (
        <p className="mt-0.5 text-xs text-slate">{t("references", { count: constituents })}</p>
      )}
    </div>
  );
}

function IndexChart({ index, label }: { index: MarketIndexSeries | null; label: string }) {
  const t = useTranslations("market");
  const { formatDate, intl } = useFormat();
  if (!index || index.points.length < 2) {
    return (
      <ChartPlaceholder
        height={260}
        title={t("chartBuildingTitle")}
        description={t("chartBuildingDescription")}
      />
    );
  }
  const first = index.points[0];
  const last = index.points[index.points.length - 1];
  return (
    <figure>
      <figcaption className="sr-only">
        {t("chartLabel", {
          label,
          from: formatDate(first.date),
          to: formatDate(last.date),
          fromValue: formatIndexValue(first.value, intl),
          toValue: formatIndexValue(last.value, intl),
        })}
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
              tickFormatter={(value: number) => value.toLocaleString(intl, { maximumFractionDigits: 0 })}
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
  const t = useTranslations("market");
  const { formatDateTime, formatEur, formatNumber, formatPct, formatRelativeTime, formatScore, formatDate, regionLabel, sourceName, intl, locale } =
    useFormat();
  const formatLabel = useFormatLabel();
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
  const sourceNames = useMemo(() => new Map(sources.map((source) => [source.id, sourceName(source)])), [sources, sourceName]);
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
      ? COUNTRY_LABELS[auctionFilter.country][locale]
      : null;

  const indexLabel = (index: { code: string; label: string }) => {
    if (index.code === "PB-ALL") return t("indexAll");
    if (index.code === "PB-ES") return COUNTRY_LABELS.ES[locale];
    const region = INDEX_REGIONS.get(index.code);
    return region ? regionLabel(region) : index.label;
  };
  /** « Indice indisponible : 2 vins cotés, 3 requis » (#252). */
  const unavailableMessage = (index: MarketIndexUnavailable) =>
    t("unavailableIndex", { rated: index.constituents, required: formatNumber(index.required) });

  const selectAuctionFilter = (filter: AuctionFilter) => {
    setAuctionFilter(filter);
    setAuctionsPage(1);
  };

  const indicesSection = (
    <section aria-labelledby="indices-title">
      <h3 id="indices-title" className="sr-only">
        {t("indicesTitle")}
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
                    <span className="label block text-slate">{indexLabel(index)}</span>
                    <span className="mt-2 flex items-baseline justify-between gap-3">
                      <span>
                        <span className="text-xl font-semibold tabular-nums tracking-tight text-ink">
                          {formatIndexValue(index.latest, intl)}
                        </span>
                        {index.latest !== null && <span className="label ml-1.5 text-slate">{t("pts")}</span>}
                      </span>
                      <span className="flex items-center gap-2">
                        <DeltaPill value={index.change30dPct} />
                        <span className="label text-slate">{t("days30")}</span>
                      </span>
                    </span>
                    <span className="label mt-2 block text-slate">
                      {t("months12")}{" "}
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
                  <p className="label text-slate">{selectedIndex ? indexLabel(selectedIndex) : t("indicesTrend")}</p>
                  <p className="mt-3 flex items-baseline gap-2">
                    <span className="figure text-[clamp(3rem,6vw,4.5rem)] text-ink">
                      {formatIndexValue(selectedIndex?.latest, intl)}
                    </span>
                    <span className="label text-slate">{t("pts")}</span>
                  </p>
                </div>
                {selectedIndex && (
                  <p className="label text-slate">{t("readings", { count: selectedIndex.points.length })}</p>
                )}
              </div>
              <div className="mt-5">
                <IndexChart index={selectedIndex} label={selectedIndex ? indexLabel(selectedIndex) : ""} />
              </div>
            </div>
          </div>
          {unavailable.length > 0 && (
            <p className="border-t border-line px-5 py-3 text-xs text-slate sm:px-6">
              {unavailable
                .map((index) => t("unavailableLine", { label: indexLabel(index), message: unavailableMessage(index) }))
                .join(" · ")}
            </p>
          )}
        </Card>
      ) : (
        <Card className={PANEL}>
          <PanelHeader title={t("indicesTitle")} subtitle={t("indicesSubtitle")} />
          <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 sm:[&>*:nth-child(n+3)]:border-t sm:[&>*:nth-child(n+3)]:border-line lg:[&>*:nth-child(n+3)]:border-t-0 sm:[&>*:nth-child(3)]:border-l-0 lg:[&>*:nth-child(3)]:border-l">
            {unavailable.length > 0
              ? unavailable.slice(0, 4).map((index) => (
                  <div key={index.code} className="px-5 py-5 sm:px-6">
                    <p className="label text-slate">{indexLabel(index)}</p>
                    <p className="mt-3 text-2xl font-semibold text-slate/50">{PLACEHOLDER}</p>
                    <p className="mt-2 text-xs text-slate">{unavailableMessage(index)}</p>
                  </div>
                ))
              : [...INDEX_TEMPLATE_REGIONS.map((region) => t("indexOf", { region: regionLabel(region) })), t("indexGlobal")].map((label) => (
                  <div key={label} className="px-5 py-5 sm:px-6" aria-busy={overview.loading}>
                    <p className="label text-slate">{label}</p>
                    <p className="mt-3 flex items-baseline justify-between gap-3">
                      <span className="text-2xl font-semibold text-slate/50">{PLACEHOLDER}</span>
                      <span className="label text-slate">
                        <span className="mr-2 text-slate/60">{PLACEHOLDER}</span>{t("days30")}
                      </span>
                    </p>
                    <p className="mt-2 text-xs text-slate">
                      {overview.loading ? t("loading") : t("awaitingData")}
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
              <p className="label text-gold-ink">{t("eyebrow")}</p>
              <h2 className="display mt-3 text-4xl text-ink sm:text-5xl">{t("title")}</h2>
              <p className="mt-3 text-sm text-slate">{t("intro")}</p>
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              <RealtimeIndicator status={overview.status} updatedAt={overview.updatedAt} />
              {data && (
                <p className="label text-slate">
                  {t("asOf")} <time dateTime={data.asOf}>{formatDateTime(data.asOf)}</time>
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
              title={t("inMemoryTitle")}
              description={t("inMemoryDescription")}
            />
          )}
          {awaitingSync && (
            <DataNotice
              kind="sync"
              description={t("awaitingSync", {
                configured: data?.totals.sourcesConfigured ?? 0,
                total: formatNumber(data?.totals.sourcesTotal),
              })}
            />
          )}

          {/* Indices : en tête dès qu'ils existent, sinon après les cotes */}
          {indices.length > 0 && indicesSection}

          {/* Derniers prix observés : les données réelles d'abord */}
          <LatestPrices prices={data?.latestPrices ?? []} loading={overview.loading} venueOf={venueOf} />

          {/* Mouvements récents */}
          <Card className={PANEL}>
            <PanelHeader title={t("moversTitle")} subtitle={t("moversSubtitle")} />

            <div className="grid grid-cols-1 divide-y divide-line lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              <div>
                <h4 className="label border-b border-line px-5 py-3 text-slate sm:px-6">{t("latestSales")}</h4>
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
                            {result.includesBuyerPremium ? ` ${t("premiumIncluded")}` : ""} · {venueOf(result)} ·{" "}
                            {lotLabel(formatLabel(result.format), result.lotQuantity)}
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
                    title={overview.loading ? t("salesLoading") : t("salesEmptyTitle")}
                    description={
                      overview.loading
                        ? undefined
                        : notConfigured
                          ? t("salesNotConfigured")
                          : t("awaitingFirstSync")
                    }
                  />
                )}
              </div>

              <div>
                <h4 className="label border-b border-line px-5 py-3 text-slate sm:px-6">{t("changes12m")}</h4>
                {moversUp.length + moversDown.length > 0 && <QuoteMeaning className="border-b border-line px-5 py-2.5 sm:px-6" />}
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
                              {t("quote", { value: formatEur(wine.estimateMid) })} · {regionLabel(wine.region)}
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
                              <span className="sr-only">{t(up ? "rise" : "fall")} </span>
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
                    title={overview.loading ? t("changesLoading") : t("changesEmptyTitle")}
                    description={overview.loading ? undefined : t("changesEmptyDescription")}
                  />
                )}
              </div>
            </div>
          </Card>

          {/* Cotes : recherche dans le référentiel */}
          <Card ref={winesRef} className={cn(PANEL, "scroll-mt-4")}>
            <PanelHeader
              title={t("winesTitle")}
              subtitle={
                <>
                  {t("per75cl")}
                  {wines.data ? ` · ${t("references", { count: wines.data.total })}` : ""}
                  {search && wines.data && wines.data.total > 0 ? ` · ${t("byRelevance")}` : ""}
                </>
              }
            >
              <div className="relative">
                <label htmlFor="market-search" className="sr-only">
                  {t("searchLabel")}
                </label>
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" aria-hidden="true" />
                <Input
                  id="market-search"
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  aria-describedby="market-search-hint"
                  placeholder={t("searchPlaceholder")}
                  className="w-full pl-10 sm:w-72"
                />
              </div>
            </PanelHeader>
            <p id="market-search-hint" className="sr-only">
              {t("searchHint")}
            </p>

            {wines.error && !wines.data && (
              <div className="border-b border-line p-5 sm:p-6">
                <DataNotice kind="error" description={wines.error.message} onRetry={() => void wines.refresh()} />
              </div>
            )}

            <div
              className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              role="region"
              aria-label={t("winesCaption")}
              tabIndex={0}
            >
              {/* Largeur minimale seulement avec des lignes : pas de barre de défilement sous un message vide. */}
              <table className={cn("w-full", wineItems.length > 0 && "min-w-[1040px]")}>
                <caption className="sr-only">{t("winesCaption")}</caption>
                <thead>
                  <tr className="border-b border-line">
                    <th scope="col" className={cn(thClass, "text-left")}>{t("col.wine")}</th>
                    <th scope="col" className={cn(thClass, "text-left")}>{t("col.vintage")}</th>
                    <th scope="col" className={cn(thClass, "text-left")}>{t("col.region")}</th>
                    <th scope="col" className={cn(thClass, "text-right")}>{t("col.quote")}</th>
                    <th scope="col" className={cn(thClass, "text-right")}>{t("col.observedPrices")}</th>
                    <th scope="col" className={cn(thClass, "text-right")}>{t("col.lastSale")}</th>
                    <th scope="col" className={cn(thClass, "text-right")}>{t("col.trend12m")}</th>
                    <th scope="col" className={cn(thClass, "text-right")}>{t("col.liquidity")}</th>
                    <th scope="col" className={cn(thClass, "text-right")}>{t("col.comparables")}</th>
                    <th scope="col" className={cn(thClass, "text-left")}>{t("col.basis")}</th>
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
                            title={t("insufficientHint")}
                          >
                            {t("insufficient")}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="rounded-full border-transparent bg-status-good/10 text-status-good">
                            {t("comparableSales")}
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
                              ? t("winesLoading")
                              : search
                                ? t("winesNoMatch", { search })
                                : t("winesEmptyTitle")
                          }
                          description={
                            wines.loading
                              ? undefined
                              : notConfigured
                                ? t("winesNotConfigured")
                                : search
                                  ? t("winesNoMatchDescription")
                                  : t("awaitingFirstSync")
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
                label={t("winesPagination")}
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
              {t("winesFootnote")}
            </p>
            <QuoteMeaning className="px-5 pb-3 sm:px-6" />
          </Card>

          {indices.length === 0 && indicesSection}

          {/* Ventes aux enchères */}
          <Card ref={auctionsRef} className={cn(PANEL, "scroll-mt-4")}>
            <PanelHeader
              title={t("auctionsTitle")}
              subtitle={
                <>
                  {t("auctionsSubtitle")}
                  {filterLabel ? ` · ${filterLabel}` : ""}
                  {auctions.data ? ` · ${t("results", { count: auctions.data.total })}` : ""}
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

            <div
              className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              role="region"
              aria-label={t("auctionsCaption")}
              tabIndex={0}
            >
              <table className={cn("w-full", auctionItems.length > 0 && "min-w-[760px]")}>
                <caption className="sr-only">{t("auctionsCaption")}</caption>
                <thead>
                  <tr className="border-b border-line">
                    <th scope="col" className={cn(thClass, "text-left")}>{t("col.date")}</th>
                    <th scope="col" className={cn(thClass, "text-left")}>{t("col.venue")}</th>
                    <th scope="col" className={cn(thClass, "text-left")}>{t("col.wine")}</th>
                    <th scope="col" className={cn(thClass, "text-left")}>{t("col.vintage")}</th>
                    <th scope="col" className={cn(thClass, "text-right")}>{t("col.realizedPrice")}</th>
                    <th scope="col" className={cn(thClass, "text-left")}>{t("col.formatLot")}</th>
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
                            <span className="sr-only">{t("newTab")}</span>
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
                            ? t("premiumIncluded")
                            : result.includesBuyerPremium === false
                              ? t("hammerPrice")
                              : ""}
                          {result.lotQuantity > 1 || result.priceEur75cl !== result.priceEur
                            ? `${result.includesBuyerPremium === null ? "" : " · "}${formatEur(result.priceEur75cl)} / 75 cl`
                            : ""}
                        </span>
                      </td>
                      <td className={cn(tdClass, "whitespace-nowrap text-sm text-slate")}>
                        {lotLabel(formatLabel(result.format), result.lotQuantity)}
                        {result.lotNumber && <span className="mt-0.5 block text-xs">{t("lot", { number: result.lotNumber })}</span>}
                      </td>
                    </tr>
                  ))}
                  {auctionItems.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState
                          compact
                          icon={Gavel}
                          title={auctions.loading ? t("auctionsLoading") : t("auctionsEmptyTitle")}
                          description={
                            auctions.loading
                              ? undefined
                              : notConfigured
                                ? t("auctionsNotConfigured")
                                : filterLabel
                                  ? t("auctionsNoneFor", { filter: filterLabel })
                                  : t("awaitingFirstSync")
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
                label={t("auctionsPagination")}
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
            <PanelHeader title={t("sourcesTitle")} subtitle={t("sourcesSubtitle")}>
              <span
                className={cn(
                  PILL,
                  "gap-1.5 py-1",
                  activeSources > 0 ? "bg-status-good/10 text-status-good" : "bg-status-stable/10 text-status-stable",
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                {data ? t("activeSources", { count: activeSources }) : PLACEHOLDER}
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
                title={overview.loading ? t("sourcesLoading") : t("sourcesEmptyTitle")}
                description={
                  overview.loading
                    ? undefined
                    : notConfigured
                      ? t("sourcesNotConfigured")
                      : t("sourcesEmptyDescription")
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
const PRICE_KIND_REALIZED = {
  enchere_marteau: true,
  enchere_frais_inclus: true,
  transaction_bourse: true,
  vente_marketplace: true,
  vente_plateforme: true,
  offre_bourse: false,
  demande_bourse: false,
  prix_marchand: false,
  annonce_marketplace: false,
} as const;
type PriceKind = keyof typeof PRICE_KIND_REALIZED;

function LatestPrices({
  prices,
  loading,
  venueOf,
}: {
  prices: AuctionResult[];
  loading: boolean;
  venueOf: (result: Pick<AuctionResult, "venue" | "sourceId">) => string;
}) {
  const t = useTranslations("market");
  const { formatDate, formatEur, formatNumber, regionLabel } = useFormat();
  return (
    <Card className={PANEL}>
      <PanelHeader title={t("latestPricesTitle")} subtitle={t("latestPricesSubtitle")} />
      {prices.length === 0 ? (
        <EmptyState
          compact
          icon={Calendar}
          title={loading ? t("pricesLoading") : t("pricesEmptyTitle")}
          description={loading ? undefined : t("pricesEmptyDescription")}
        />
      ) : (
        <div className="overflow-hidden">
        <ul className="-mb-px -mr-px grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3" aria-busy={loading}>
          {prices.map((price) => {
            const known = price.kind in PRICE_KIND_REALIZED;
            const kind = {
              label: known ? t(`priceKind.${price.kind as PriceKind}`) : price.kind,
              realized: known && PRICE_KIND_REALIZED[price.kind as PriceKind],
            };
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
                      {t("source")} <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span className="sr-only">{t("newTab")}</span>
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
        {t("pricesFootnote")}
      </p>
    </Card>
  );
}

function SourceCard({ source, now }: { source: MarketSourceStatus; now: number }) {
  const t = useTranslations("market");
  const { formatDateTime, formatNumber, formatRelativeTime, sourceKind, sourceName, locale } = useFormat();
  const active = source.configured && source.enabled;
  const status = source.lastStatus;
  return (
    <li className="border-b border-r border-line px-5 py-4 sm:px-6">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="break-words text-sm font-medium text-ink">{sourceName(source)}</h4>
          <span className="label mt-1 block text-slate">{sourceKind(source.kind)}</span>
        </div>
        <span
          className={cn(PILL, "shrink-0", active ? "bg-status-good/10 text-status-good" : "bg-status-stable/10 text-status-stable")}
        >
          {active ? t("connected") : !source.configured ? t("notConfigured") : t("disabled")}
        </span>
      </div>
      <dl className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate">{t("observations")}</dt>
          <dd className="font-semibold tabular-nums text-ink">{formatNumber(source.observationsCount)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate">{t("lastSync")}</dt>
          <dd className="tabular-nums text-ink">
            {source.lastSyncAt ? (
              <time dateTime={source.lastSyncAt} title={formatDateTime(source.lastSyncAt)}>
                {formatRelativeTime(source.lastSyncAt, now)}
              </time>
            ) : (
              t("never")
            )}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate">{t("status")}</dt>
          <dd>
            {status ? <span className={cn(PILL, SYNC_STATUS_CLASS[status])}>{t(`syncStatus.${status}`)}</span> : PLACEHOLDER}
          </dd>
        </div>
      </dl>
      {source.attribution && (
        <SourceAttribution attribution={source.attribution} lang={locale} className="mt-3 border-t border-line pt-3" />
      )}
    </li>
  );
}
