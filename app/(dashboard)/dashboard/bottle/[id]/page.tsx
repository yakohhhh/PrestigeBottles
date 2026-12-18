"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  RefreshCw,
  Search,
  ExternalLink,
  Gavel,
  Pencil,
  ShoppingBag,
  Store,
  Wine,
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
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { ChartPlaceholder, DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { WineProfileCard } from "@/components/dashboard/wine-profile-card";
import { SourceAttribution } from "@/components/source-attribution";
import { RetailBenchmarks } from "@/components/dashboard/retail-benchmarks";
import { MarketMatchNotice, marketMatchView, type MarketMatchDecision } from "@/components/dashboard/market-match-notice";
import { EditBottleDialog } from "@/components/dashboard/edit-bottle-dialog";
import { useFormatLabel } from "@/components/dashboard/bottle-fields";
import { PLACEHOLDER, useFormat } from "@/components/dashboard/format";
import { QuoteMeaning } from "@/components/dashboard/quote-meaning";
import {
  useBottle,
  useBottleInsight,
  useLiveQuery,
  useMarketWine,
  useValuationHistory,
} from "@/lib/realtime";
import {
  ApiError,
  LWIN_ATTRIBUTION,
  decideMarketMatch,
  lookupBottleMarket,
  type Bottle,
  type BottleMarketLookup,
  type BottleInsight,
  type ExplainableEstimate,
  type MarketLiquidity,
  type MarketObservation,
} from "@/lib/api";
import { liquidityLevel, type LiquidityLevel } from "@/backend/src/shared/liquidity-levels";

// ─── Utilitaires ─────────────────────────────────────────────────────────────

function isNotFound(error: Error | null): boolean {
  return error instanceof ApiError && error.status === 404;
}

/** Niveaux de liquidité partagés (#258) → clé de l'espace `bottle.liquidity` (#203). */
const LIQUIDITY_VIEW: Record<LiquidityLevel, { key: "high" | "medium" | "low"; className: string }> = {
  haute: { key: "high", className: "text-status-good" },
  moyenne: { key: "medium", className: "text-gold-ink" },
  basse: { key: "low", className: "text-status-sell" },
};

/**
 * Liquidité calculée sur les ventes du vin (#258) : niveau et explication du
 * serveur (dans la langue de la requête) ; `description` null si la cuvée
 * n'est pas identifiée.
 */
function liquidityView(liquidity: MarketLiquidity | null): {
  key: "high" | "medium" | "low" | null;
  className: string;
  description: string | null;
} {
  const level = liquidityLevel(liquidity?.score);
  if (!liquidity || !level) {
    return { key: null, className: "text-slate", description: liquidity?.explanation ?? null };
  }
  return { ...LIQUIDITY_VIEW[level], description: liquidity.explanation };
}

const CONFIDENCE_LEVELS: Record<BottleInsight["confidence"]["level"], { ring: string; bar: string }> = {
  eleve: { ring: "border-status-good", bar: "bg-status-good" },
  moyen: { ring: "border-gold", bar: "bg-gold" },
  faible: { ring: "border-status-sell", bar: "bg-status-sell" },
};

const thClass = "label h-10 px-3 font-normal text-slate first:pl-5 last:pr-5 md:first:pl-7 md:last:pr-7";
const tdClass = "px-3 py-3.5 first:pl-5 last:pr-5 md:first:pl-7 md:last:pr-7";

/** En-tête de carte : titre, sous-titre en étiquette (explication complète en infobulle), contrôle à droite. */
function SectionHeader({
  title,
  note,
  noteTitle,
  children,
}: {
  title: string;
  note?: React.ReactNode;
  noteTitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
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

// ─── Graphique ───────────────────────────────────────────────────────────────

interface PricePoint {
  date: string;
  price: number;
}

function PriceTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
}) {
  const { formatDate, formatEur } = useFormat();
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-md border border-line bg-card px-3 py-2.5 shadow-[0_18px_40px_-12px_rgb(23_18_15/0.22)]">
      <p className="label mb-1.5 text-slate">{formatDate(label)}</p>
      <p className="text-sm font-semibold tabular-nums text-ink">{formatEur(payload[0].value)}</p>
    </div>
  );
}

function PriceChart({ points, label }: { points: PricePoint[]; label: string }) {
  const t = useTranslations("bottle");
  const { formatDate, formatEur, formatEurCompact } = useFormat();
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <figure>
      <figcaption className="sr-only">
        {t("chartSummary", { label, firstPrice: formatEur(first.price), firstDate: formatDate(first.date), lastPrice: formatEur(last.price), lastDate: formatDate(last.date) })}
      </figcaption>
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="bottlePriceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.16} />
                <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: "var(--muted-foreground)", fontFamily: "var(--font-mono)" }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
              tickFormatter={(value: string) => formatDate(value, { day: undefined, month: "short", year: "2-digit" })}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "var(--muted-foreground)", fontFamily: "var(--font-mono)" }}
              axisLine={false}
              tickLine={false}
              width={56}
              tickFormatter={(value: number) => formatEurCompact(value)}
              domain={["auto", "auto"]}
            />
            <Tooltip content={<PriceTooltip />} cursor={{ stroke: "var(--foreground)", strokeWidth: 1, strokeDasharray: "2 3" }} />
            <Area
              type="monotone"
              dataKey="price"
              stroke="var(--chart-1)"
              strokeWidth={1.75}
              activeDot={{ r: 4, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }}
              fillOpacity={1}
              fill="url(#bottlePriceFill)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

// ─── Tableau d'observations de marché ────────────────────────────────────────

function ObservationsTable({
  caption,
  observations,
  priceLabel,
}: {
  caption: string;
  observations: MarketObservation[];
  priceLabel: string;
}) {
  const t = useTranslations("bottle.obs");
  const { formatDate, formatEur, observationKind, countryName, intl } = useFormat();
  const formatLabel = useFormatLabel();
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[680px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-y border-line bg-paper/60">
            <th scope="col" className={cn(thClass, "text-left")}>{t("date")}</th>
            <th scope="col" className={cn(thClass, "text-left")}>{t("venue")}</th>
            <th scope="col" className={cn(thClass, "text-left")}>{t("kind")}</th>
            <th scope="col" className={cn(thClass, "text-right")}>{priceLabel}</th>
            <th scope="col" className={cn(thClass, "text-left")}>{t("format")}</th>
            <th scope="col" className={cn(thClass, "text-right")}>{t("link")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {observations.map((observation) => (
            <tr key={observation.id} className="transition-colors duration-300 hover:bg-paper">
              <td className={cn(tdClass, "whitespace-nowrap font-mono text-xs text-ink")}>
                <time dateTime={observation.observedAt}>{formatDate(observation.observedAt)}</time>
              </td>
              <th scope="row" className={cn(tdClass, "text-left font-normal")}>
                <span className="block text-sm font-medium text-ink">
                  {observation.venue ?? observation.sourceName}
                </span>
                {(observation.saleName || observation.country) && (
                  <span className="mt-0.5 block text-[13px] text-slate">
                    {[observation.saleName, observation.country && countryName(observation.country)].filter(Boolean).join(" · ")}
                  </span>
                )}
              </th>
              <td className={cn(tdClass, "text-[13px] text-slate")}>
                {observationKind(observation.kind)}
                {observation.includesBuyerPremium === true && observation.kind === "enchere_marteau" && (
                  <span className="block text-xs">{t("premiumIncluded")}</span>
                )}
              </td>
              <td className={cn(tdClass, "whitespace-nowrap text-right")}>
                <span className="block text-sm font-semibold tabular-nums text-ink">
                  {formatEur(observation.priceEur75cl)}
                  <span className="text-xs font-normal text-slate">{t("per75cl")}</span>
                </span>
                {observation.priceEur !== observation.priceEur75cl && (
                  <span className="mt-0.5 block text-xs tabular-nums text-slate">
                    {t("total", { price: formatEur(observation.priceEur) })}
                    {observation.currency !== "EUR"
                      ? ` (${observation.price.toLocaleString(intl)} ${observation.currency})`
                      : ""}
                  </span>
                )}
              </td>
              <td className={cn(tdClass, "whitespace-nowrap text-[13px] text-slate")}>
                {observation.lotQuantity > 1 ? `${formatLabel(observation.format)} × ${observation.lotQuantity}` : formatLabel(observation.format)}
                {observation.lotNumber && <span className="block text-xs">{t("lot", { number: observation.lotNumber })}</span>}
              </td>
              <td className={cn(tdClass, "text-right text-[13px]")}>
                {observation.url ? (
                  <a
                    href={observation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-wine underline-offset-4 hover:underline"
                  >
                    {t("view")}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    <span className="sr-only">
                      {" "}
                      {t("viewLabel", { venue: observation.venue ?? observation.sourceName, date: formatDate(observation.observedAt) })}
                    </span>
                  </a>
                ) : (
                  <span className="text-slate">{PLACEHOLDER}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Recherche de ventes et de prix pour la bouteille ───────────────────────

const ESTIMATE_BASIS: Record<ExplainableEstimate["basis"], string> = {
  "ventes-conclues": "border-transparent bg-status-good/10 text-status-good",
  "prix-de-detail": "border-transparent bg-gold/10 text-gold-ink",
  "donnees-insuffisantes": "border-transparent bg-status-stable/10 text-slate",
};

/**
 * Estimation simple et explicable (backend/src/market/explainable-estimate.ts) :
 * base, fourchette, observations, sources, fraîcheur, confiance et calcul pas à pas.
 */
function ExplainableEstimateCard({ estimate }: { estimate: ExplainableEstimate }) {
  const t = useTranslations("bottle");
  const { formatDate, formatEur, formatNumber } = useFormat();
  const basis = estimate.basis in ESTIMATE_BASIS ? estimate.basis : "donnees-insuffisantes";
  const hasRange = estimate.mid !== null;
  return (
    <Card className="gap-0 p-5 md:p-7">
      <SectionHeader title={t("estimate.title")} note={t("estimate.note")}>
        <Badge className={ESTIMATE_BASIS[basis]}>{t(`basis.${basis}`)}</Badge>
      </SectionHeader>

      <p className="mb-5 text-[22px] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-ink">
        {hasRange
          ? `${formatEur(estimate.low, { precise: true })} – ${formatEur(estimate.mid, { precise: true })} – ${formatEur(estimate.high, { precise: true })}`
          : PLACEHOLDER}
        <span className="label mt-2 block font-normal text-slate">
          {hasRange ? t("estimate.rangeNote") : t("estimate.noFigure")}
        </span>
      </p>
      {/* Un repère de prix de détail n'est pas une cote : sa base est dite au-dessus. */}
      {basis === "ventes-conclues" && hasRange && <QuoteMeaning className="-mt-3 mb-5" />}

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line/70 py-4 text-sm md:grid-cols-4 [&_dd]:mt-1 [&_dd]:tabular-nums [&_dt]:text-[13px]">
        <div>
          <dt className="text-slate">{t("estimate.observations")}</dt>
          <dd className="font-medium text-ink">{formatNumber(estimate.observationsCount)}</dd>
        </div>
        <div>
          <dt className="text-slate">{t("estimate.sources")}</dt>
          <dd className="font-medium text-ink">
            {formatNumber(estimate.sourcesCount)} · {formatNumber(estimate.venuesCount)}
          </dd>
        </div>
        <div>
          <dt className="text-slate">{t("estimate.updated")}</dt>
          <dd className="font-medium text-ink">
            {estimate.updatedAt ? <time dateTime={estimate.updatedAt}>{formatDate(estimate.updatedAt)}</time> : PLACEHOLDER}
          </dd>
        </div>
        <div>
          <dt className="text-slate">{t("estimate.confidence")}</dt>
          <dd className="font-medium text-ink">
            {estimate.confidence.score}/100 · {t.has(`level.${estimate.confidence.level}`) ? t(`level.${estimate.confidence.level}`) : estimate.confidence.level}
          </dd>
        </div>
      </dl>

      <RetailBenchmarks benchmarks={estimate.benchmarks} />

      {estimate.confidence.reasons.length > 0 && (
        <ul className="mt-4 list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-slate marker:text-gold">
          {estimate.confidence.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}

      <details className="mt-5 border-t border-line pt-4">
        <summary className="label cursor-pointer text-ink transition-colors hover:text-wine">{t("estimate.howComputed")}</summary>
        <ol className="mt-3 list-decimal space-y-1 pl-4 text-[13px] leading-relaxed text-slate">
          {estimate.explanation.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ol>
      </details>
    </Card>
  );
}

const LOOKUP_STATUS = {
  consultee: "border-transparent bg-status-good/10 text-status-good",
  "non-configuree": "border-transparent bg-status-stable/10 text-slate",
  indisponible: "border-transparent bg-status-sell/10 text-status-sell",
} as const;

/**
 * Interroge à la demande toutes les sources pour CETTE bouteille (référentiel
 * du marché, prix relevés pour son code-barres) et dit clairement ce qui a été
 * consulté et pourquoi aucune vente n'apparaît : jamais de prix inventé.
 */
function BottleLookupCard({ bottle, wineVintageId }: { bottle: Bottle; wineVintageId: string | null | undefined }) {
  const t = useTranslations("bottle.lookup");
  const tStatus = useTranslations("bottle.lookupStatus");
  const { formatDate, formatEur, formatNumber, sourceName } = useFormat();
  // Appels sortants (Open Prices) : pas de rechargement au focus, toutes les 10 min au plus.
  // Le millésime retenu par le moteur est transmis (null : aucun vin sûr) : même vin que
  // la cote, sans second rapprochement par nom. Absent (moteur injoignable) : par nom.
  const lookup = useLiveQuery<BottleMarketLookup>({
    key: `lookup:${bottle.nom}:${bottle.millesime}:${bottle.barcode ?? ""}:${String(wineVintageId)}`,
    fetcher: () =>
      lookupBottleMarket({
        name: bottle.nom,
        vintage: bottle.millesime,
        ...(bottle.barcode ? { barcode: bottle.barcode } : {}),
        ...(wineVintageId !== undefined ? { wineVintageId } : {}),
      }),
    topics: ["market-sync"],
    pollMs: 600_000,
    refetchOnFocus: false,
  });
  const result = lookup.data;
  const loading = lookup.loading;
  const error = lookup.error && !result ? lookup.error.message : null;
  const run = lookup.refresh;

  return (
    <Card className="gap-0 p-5 md:p-7" aria-busy={loading}>
      <SectionHeader
        title={t("title")}
        note={
          <>
            {t("note")}
            {bottle.barcode ? t("barcode", { barcode: bottle.barcode }) : ""}
          </>
        }
        noteTitle={t("noteTitle", { name: `${bottle.nom} ${bottle.millesime}` })}
      >
        <button
          type="button"
          onClick={() => void run()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-3 text-[13px] font-medium text-ink transition-colors duration-300 hover:border-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden="true" />
          {loading ? t("searching") : t("rerun")}
        </button>
      </SectionHeader>

      {error && <DataNotice kind="error" description={error} onRetry={() => void run()} />}

      {!result && !error && (
        <EmptyState compact icon={Search} title={t("inProgress")} />
      )}

      {result && (
        <div className="space-y-5">
          <p
            role="status"
            className={cn(
              "rounded-md px-4 py-3 text-sm",
              result.salesCount > 0 ? "bg-status-good/10 text-status-good" : "bg-paper-deep/60 text-ink",
            )}
          >
            {result.summary}
          </p>

          {result.shelfPrices.length > 0 && (
            <div>
              <h4 className="label mb-2.5 text-slate">
                {t("shelfPrices")}
              </h4>
              <ul className="divide-y divide-line/70 rounded-md border border-line">
                {result.shelfPrices.map((price) => (
                  <li key={price.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span className="text-ink">
                      {[price.venue, price.city].filter(Boolean).join(", ") || t("unknownStore")}
                      <span className="ml-2 text-xs text-slate">
                        <time dateTime={price.date}>{formatDate(price.date)}</time>
                        {price.discounted ? t("discounted") : ""}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="font-semibold tabular-nums text-ink">
                        {price.currency === "EUR" ? formatEur(price.price) : `${formatNumber(price.price)} ${price.currency}`}
                      </span>
                      <a
                        href={price.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-wine hover:underline"
                      >
                        {t("source")} <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        <span className="sr-only">{t("newTab")}</span>
                      </a>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h4 className="label mb-2.5 text-slate">{t("consulted")}</h4>
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {result.sources.map((source) => {
                const status = source.status in LOOKUP_STATUS ? (source.status as keyof typeof LOOKUP_STATUS) : "consultee";
                return (
                  <li key={source.id} className="rounded-md border border-line px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-ink">{sourceName(source)}</span>
                      <Badge className={cn("shrink-0", LOOKUP_STATUS[status])}>{tStatus(status)}</Badge>
                    </div>
                    <p className="mt-1 text-[13px] text-slate">{source.note}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </Card>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function BottleDetailPage() {
  const t = useTranslations("bottle");
  const { formatDate, formatEur, formatNumber, formatPct, formatScore, regionLabel, locale } = useFormat();
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : undefined;

  const bottleQuery = useBottle(id);
  const bottle = bottleQuery.data && bottleQuery.data.id === id ? bottleQuery.data : null;
  // Un seul appariement pour toute la fiche (#220) : le millésime retenu par le
  // moteur de valorisation (celui dont les ventes font la cote) porte aussi la
  // section marché. Aucune seconde recherche par nom : jamais la fiche d'un vin voisin.
  // Décision du membre sur un rapprochement approché : enregistrée côté serveur (#254).
  const [decided, setDecided] = useState<{ insight: BottleInsight; fetchedAt: number | null } | null>(null);
  const [deciding, setDeciding] = useState(false);
  // Écran « Modifier la bouteille » (#256).
  const [editOpen, setEditOpen] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const insightQuery = useBottleInsight(id, null);
  const historyQuery = useValuationHistory(id);
  const fetchedInsight = insightQuery.data && insightQuery.data.bottle.id === id ? insightQuery.data : null;
  // Réponse de la décision affichée tout de suite, jusqu'au prochain rechargement de la valorisation.
  const insight =
    decided && decided.insight.bottle.id === id && (!fetchedInsight || insightQuery.updatedAt === decided.fetchedAt)
      ? decided.insight
      : fetchedInsight;
  const marketMatch = insight?.marketMatch ?? null;
  const { wineVintageId, pending: matchPending } = marketMatchView(marketMatch);

  const decideMatch = async (decision: MarketMatchDecision) => {
    if (!id || !marketMatch || deciding) return;
    setDeciding(true);
    setDecisionError(null);
    try {
      const fetchedAt = insightQuery.updatedAt;
      setDecided({ insight: await decideMarketMatch(id, marketMatch.wineVintageId, decision), fetchedAt });
      void insightQuery.refresh();
      void historyQuery.refresh();
    } catch (error) {
      setDecisionError(error instanceof Error ? error.message : t("decisionFailed"));
    } finally {
      setDeciding(false);
    }
  };

  const marketQuery = useMarketWine(wineVintageId);
  const market = wineVintageId && marketQuery.data?.wine.wineVintageId === wineVintageId ? marketQuery.data : null;
  const wine = market?.wine ?? null;
  // Rapprochement à confirmer : aucune cote n'est présentée comme celle de la bouteille.
  const valuation = insight && !matchPending ? insight.valuation : null;

  const pricePoints = useMemo(() => {
    const marketPoints: PricePoint[] = (market?.valuationHistory ?? [])
      .filter((point) => typeof point.mid === "number")
      .map((point) => ({ date: point.asOf, price: point.mid as number }))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (marketPoints.length >= 2) {
      return { points: marketPoints, label: t("chartMarket") };
    }
    // Historique des cotes de la bouteille : masqué tant que le rapprochement est à confirmer.
    const bottlePoints: PricePoint[] = (matchPending ? [] : (historyQuery.data ?? []))
      .map((version) => ({ date: version.recordedAt, price: version.estimatedMid }))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (bottlePoints.length >= 2) {
      return { points: bottlePoints, label: t("chartBottle") };
    }
    return null;
  }, [market, historyQuery.data, matchPending, t]);

  // ─── États globaux ───────────────────────────────────────────────────────

  const backLink = (
    <Link
      href="/dashboard/cave"
      className="label inline-flex h-10 items-center gap-2 text-slate transition-colors duration-300 hover:text-wine focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      {t("back")}
    </Link>
  );

  if (!bottle && isNotFound(bottleQuery.error)) {
    return (
      <div className="mx-auto flex w-full max-w-[1120px] flex-col">
        {backLink}
        <main className="mt-6 space-y-6">
          <Card className="gap-0 p-6">
            <EmptyState
              icon={Wine}
              title={t("notFoundTitle")}
              description={t("notFoundDescription")}
              action={{ label: t("back"), href: "/dashboard/cave" }}
            />
          </Card>
          <AlcoholLegalNotice />
        </main>
      </div>
    );
  }

  const insufficient =
    valuation !== null &&
    (valuation.status !== "valide" ||
      valuation.basis === "donnees-insuffisantes" ||
      valuation.estimatedMid === null ||
      wine?.basis === "donnees-insuffisantes");
  const estimateMid = insufficient ? null : valuation?.estimatedMid ?? null;
  const estimateLow = insufficient ? null : valuation?.estimatedLow ?? null;
  const estimateHigh = insufficient ? null : valuation?.estimatedHigh ?? null;
  // Tendance et liquidité des ventes du vin (#258), jamais une saisie : « — » si inconnues.
  const trend = valuation?.trend12m.pct ?? null;
  const trendExplanation = valuation?.trend12m.explanation ?? t("trendUnidentified");
  const comparablesCount = valuation?.comparablesUsed.length || wine?.comparablesCount || 0;
  const liquidityScore = valuation?.liquidity.score ?? null;
  const liquidity = liquidityView(valuation?.liquidity ?? null);
  const confidence = matchPending ? null : (insight?.confidence ?? null);
  const confidenceLevel = confidence ? CONFIDENCE_LEVELS[confidence.level] : null;
  const valuationSources = valuation?.sources ?? [];
  const insufficientReason = valuation?.statusReason ?? valuation?.insufficientReason ?? "";

  const sales = market?.sales ?? [];
  const offers = market?.offers ?? [];
  const listings = market?.listings ?? [];
  const marketLoading = Boolean(wineVintageId) && marketQuery.loading;
  const matching = Boolean(bottle) && !wineVintageId && insightQuery.loading;
  const noMarketDescription = !bottle
    ? undefined
    : matchPending
      ? t("noMarketPending")
      : !wineVintageId
        ? t("noMarketUnmatched")
        : t("noMarketNoSales");

  const indicator = wineVintageId ? marketQuery : bottleQuery;

  const sectionCount = (count: number, kind: "sale" | "offer" | "listing") =>
    count > 0 ? (
      <span className="label inline-flex h-6 items-center rounded-full bg-paper-deep px-2.5 text-ink">
        {t(`count.${kind}`, { count })}
      </span>
    ) : null;

  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {backLink}
        <div className="flex items-center gap-3">
          <RealtimeIndicator status={indicator.status} updatedAt={indicator.updatedAt} className="hidden sm:inline-flex" />
          {bottle && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-line px-4 text-[13px] font-medium text-ink transition-colors duration-300 hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              {t("edit")}
            </button>
          )}
        </div>
      </div>
      {bottle && editOpen && (
        <EditBottleDialog
          bottle={bottle}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            void bottleQuery.refresh();
            void insightQuery.refresh();
          }}
        />
      )}

      <main className="mt-6 space-y-6 md:mt-8">
        {bottleQuery.error && !bottle && (
          <DataNotice kind="error" description={bottleQuery.error.message} onRetry={() => void bottleQuery.refresh()} />
        )}

        {/* En-tête : la bouteille dans le noir de la cave, sa cote éclairée */}
        <section className="grid grid-cols-1 gap-x-12 gap-y-10 rounded-md bg-night px-6 py-8 text-paper md:px-10 md:py-11 lg:grid-cols-12">
          <div className="flex flex-col lg:col-span-7" aria-busy={bottleQuery.loading}>
            <p className="label text-gold">
              {bottle ? regionLabel(bottle.region) : t("sheet")}
            </p>
            <h1 className="display mt-4 text-[clamp(2.125rem,1.3rem+2.6vw,3.75rem)] text-paper">
              {bottle?.nom ?? (bottleQuery.loading ? t("loading") : PLACEHOLDER)}
            </h1>
            {bottle && (
              <p className="mt-3 font-display text-[clamp(1.25rem,1rem+0.8vw,1.75rem)] italic leading-none text-paper/70">
                {bottle.millesime}
              </p>
            )}
            {wine?.classification && (
              <p className="mt-5">
                <span className="label inline-flex h-6 items-center rounded-full border border-gold/40 px-2.5 text-gold">
                  {wine.classification}
                </span>
              </p>
            )}
            <div className="mt-8 lg:mt-auto lg:pt-10">
              <p className="text-sm text-paper/70">
                {bottle
                  ? [
                      ...new Set(
                        [
                          wine?.producerName,
                          bottle.appellation || wine?.appellationName,
                          regionLabel(bottle.region),
                          t("vintage", { vintage: bottle.millesime }),
                        ].filter(Boolean),
                      ),
                    ].join(" · ")
                  : PLACEHOLDER}
              </p>
              {bottle && (
                <p className="label mt-2.5 leading-relaxed text-paper/50">
                  {t("inCellar", { count: bottle.quantite })}
                  {" · "}
                  {bottle.valeurUnitaire > 0
                    ? t("declaredValue", { value: formatEur(bottle.valeurUnitaire) })
                    : t("declaredValueMissing")}
                  {wine && (wine.drinkFrom || wine.drinkTo)
                    ? t("drinkWindow", { from: wine.drinkFrom ?? "?", to: wine.drinkTo ?? "?" })
                    : ""}
                </p>
              )}
            </div>
          </div>

          <div
            className="flex flex-col justify-end border-t border-sidebar-border pt-8 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0"
            aria-busy={insightQuery.loading}
          >
            <p className="label text-paper/50">{t("marketQuote")}</p>
            <p className="figure mt-3 text-[clamp(3.25rem,2rem+4.4vw,5.75rem)] font-normal text-paper">
              {formatEur(estimateMid)}
            </p>
            {estimateMid !== null && <QuoteMeaning className="mt-3 text-paper/60" />}
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <span
                className={cn(
                  "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium tabular-nums",
                  typeof trend === "number" && trend !== 0 ? "bg-paper/10 text-paper" : "bg-paper/5 text-paper/60",
                )}
              >
                {typeof trend === "number" && trend !== 0 &&
                  (trend > 0 ? (
                    <ArrowUpRight className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                  ))}
                {formatPct(trend)}
              </span>
              <span className="label text-paper/50" title={trendExplanation}>
                {t("months12Sales")}
              </span>
              <span className="sr-only">{trendExplanation}</span>
              {valuation?.asOf && !insufficient && (
                <span className="label text-paper/50">{t("asOf", { date: formatDate(valuation.asOf) })}</span>
              )}
            </div>
          </div>
        </section>

        {/* Licence CC BY 4.0 : mention obligatoire dès qu'une donnée LWIN est montrée (#274) */}
        {wine?.lwin7 && <SourceAttribution attribution={LWIN_ATTRIBUTION} lang={locale} />}

        {insightQuery.error && !insight && (
          <DataNotice
            kind="error"
            title={t("estimateUnavailable")}
            description={insightQuery.error.message}
            onRetry={() => void insightQuery.refresh()}
          />
        )}
        {bottle && (
          <MarketMatchNotice
            match={marketMatch}
            bottleName={bottle.nom}
            onDecide={(decision) => void decideMatch(decision)}
            deciding={deciding}
          />
        )}
        {decisionError && <DataNotice kind="error" title={t("decisionFailed")} description={decisionError} />}
        {insufficient && (
          <DataNotice
            kind="insufficient"
            description={insufficientReason || undefined}
          />
        )}

        {/* Repères : fourchette, liquidité, confiance */}
        <div
          className="grid grid-cols-1 divide-y divide-line rounded-md border border-line bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0"
          aria-busy={insightQuery.loading}
        >
          <div className="p-5 md:p-6">
            <p className="label text-slate">{t("range")}</p>
            <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-[24px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink">
              {estimateLow === null && estimateHigh === null ? (
                <span>{PLACEHOLDER}</span>
              ) : (
                <>
                  <span>{formatEur(estimateLow)}</span>
                  <span className="text-base font-normal text-slate" aria-hidden="true">–</span>
                  <span className="sr-only">{t("to")}</span>
                  <span>{formatEur(estimateHigh)}</span>
                </>
              )}
            </p>
            <p className="mt-2.5 text-[13px] text-slate">
              {comparablesCount > 0
                ? t("basedOn", { count: comparablesCount })
                : t("noComparable")}
            </p>
          </div>
          <div className="p-5 md:p-6">
            <p className="label text-slate">{t("liquiditySales")}</p>
            <p className="mt-3 flex items-baseline gap-2.5">
              <span className={cn("text-[24px] font-semibold leading-none tracking-[-0.03em]", liquidity.className)}>{liquidity.key ? t(`liquidity.${liquidity.key}`) : PLACEHOLDER}</span>
              {liquidityScore !== null && (
                <span className="font-mono text-xs tabular-nums text-slate">{formatScore(liquidityScore)}</span>
              )}
            </p>
            <p className="mt-2.5 text-[13px] text-slate">{liquidity.description ?? t("liquidity.unidentified")}</p>
          </div>
          <div className="p-5 md:p-6">
            <p className="label text-slate">{t("confidenceScore")}</p>
            <p className="mt-3 flex items-baseline gap-2.5">
              <span className="text-[24px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink">
                {confidence ? Math.round(confidence.score) : PLACEHOLDER}
              </span>
              <span className="font-mono text-xs text-slate">
                {t("outOf100")}{confidence ? t("confidenceLevel", { level: t(`level.${confidence.level}`) }) : ""}
              </span>
            </p>
            <div
              className="mt-4 h-1 w-full overflow-hidden rounded-full bg-paper-deep"
              role="progressbar"
              aria-label={t("confidenceScore")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={confidence ? Math.round(confidence.score) : undefined}
            >
              <div
                className={cn("h-full rounded-full", confidenceLevel?.bar ?? "bg-line")}
                style={{ width: `${confidence ? Math.max(0, Math.min(100, confidence.score)) : 0}%` }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Évolution du prix */}
          <Card className="gap-0 p-5 md:p-7 lg:col-span-8">
            <SectionHeader title={t("priceTitle")} note={pricePoints?.label} />
            {pricePoints ? (
              <PriceChart points={pricePoints.points} label={pricePoints.label} />
            ) : (
              <ChartPlaceholder
                height={260}
                title={
                  marketLoading || historyQuery.loading ? t("historyLoading") : t("historyBuilding")
                }
                description={
                  marketLoading || historyQuery.loading
                    ? undefined
                    : t("historyBuildingDescription")
                }
              />
            )}
          </Card>

          {/* Ce qui fonde la confiance */}
          <Card className="gap-0 p-5 md:p-7 lg:col-span-4">
            <SectionHeader title={t("confidenceScore")} note={t("confidenceBasis")} />
            <dl className="divide-y divide-line/70 border-y border-line/70 text-sm">
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="text-slate">{t("comparableSales")}</dt>
                <dd className="font-medium tabular-nums text-ink">{formatNumber(comparablesCount)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="text-slate">{t("dataSources")}</dt>
                <dd className="font-medium tabular-nums text-ink">
                  {valuationSources.length > 0
                    ? t("sourcesCount", { count: valuationSources.length })
                    : PLACEHOLDER}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="text-slate">{t("score")}</dt>
                <dd className="font-medium tabular-nums text-ink">{formatScore(confidence?.score)}</dd>
              </div>
            </dl>

            {confidence && confidence.reasons.length > 0 && (
              <ul className="mt-4 space-y-1.5 text-[13px] leading-relaxed text-slate">
                {confidence.reasons.map((reason) => (
                  <li key={reason} className="relative pl-4 before:absolute before:left-0 before:top-[0.6em] before:h-px before:w-2 before:bg-gold">
                    {reason}
                  </li>
                ))}
              </ul>
            )}

            <p className="label mt-5 leading-relaxed text-slate">
              {valuationSources.length > 0
                ? t("sourcesList", { sources: valuationSources.join(", ") })
                : insightQuery.loading
                  ? t("sourcesLoading")
                  : t("noSources")}
            </p>
          </Card>
        </div>

        {/* Estimation explicable (ventes conclues, sinon repère prix de détail) */}
        {market?.explainableEstimate && <ExplainableEstimateCard estimate={market.explainableEstimate} />}

        {/* Fiche du vin (grapeminds, à la demande) : fenêtre sourcée, la fenêtre par région n'est qu'une estimation générique */}
        {bottle && (
          <WineProfileCard
            key={`fiche:${bottle.id}`}
            bottle={bottle}
            genericWindow={insight?.recommendation.drinkWindow ?? null}
            lang={locale}
          />
        )}

        {/* Recherche à la demande dans toutes les sources */}
        {/* Lancée une fois l'appariement du moteur connu, pour chercher le même vin */}
        {bottle && (insight || insightQuery.error) && (
          <BottleLookupCard key={bottle.id} bottle={bottle} wineVintageId={insight ? wineVintageId : undefined} />
        )}

        {/* Ventes conclues */}
        <Card className="gap-0 overflow-hidden p-0">
          <div className="px-5 pt-5 md:px-7 md:pt-7">
            <SectionHeader
              title={t("salesTitle")}
              note={t("salesNote")}
              noteTitle={t("salesNoteTitle")}
            >
              {sectionCount(sales.length, "sale")}
            </SectionHeader>
          </div>
          {sales.length > 0 ? (
            <ObservationsTable caption={t("salesCaption")} observations={sales} priceLabel={t("salesPrice")} />
          ) : (
            <div className="border-t border-line">
              <EmptyState
                compact
                icon={Gavel}
                title={
                  marketLoading || matching || bottleQuery.loading
                    ? t("salesLoading")
                    : t("salesEmpty")
                }
                description={marketLoading || matching || bottleQuery.loading ? undefined : noMarketDescription}
              />
            </div>
          )}
        </Card>

        {/* Offres et prix marchands */}
        <Card className="gap-0 overflow-hidden p-0">
          <div className="px-5 pt-5 md:px-7 md:pt-7">
            <SectionHeader
              title={t("offersTitle")}
              note={t("offersNote")}
              noteTitle={t("offersNoteTitle")}
            >
              {sectionCount(offers.length, "offer")}
            </SectionHeader>
          </div>
          {offers.length > 0 ? (
            <ObservationsTable caption={t("offersCaption")} observations={offers} priceLabel={t("offersPrice")} />
          ) : (
            <div className="border-t border-line">
              <EmptyState
                compact
                icon={Store}
                title={marketLoading || matching ? t("offersLoading") : t("offersEmpty")}
                description={
                  marketLoading || matching
                    ? undefined
                    : t("offersEmptyDescription")
                }
              />
            </div>
          )}
        </Card>

        {/* Annonces en cours */}
        <Card className="gap-0 overflow-hidden p-0">
          <div className="px-5 pt-5 md:px-7 md:pt-7">
            <SectionHeader title={t("listingsTitle")} note={t("listingsNote")}>
              {sectionCount(listings.length, "listing")}
            </SectionHeader>
          </div>
          {listings.length > 0 ? (
            <ObservationsTable caption={t("listingsCaption")} observations={listings} priceLabel={t("listingsPrice")} />
          ) : (
            <div className="border-t border-line">
              <EmptyState
                compact
                icon={ShoppingBag}
                title={marketLoading || matching ? t("listingsLoading") : t("listingsEmpty")}
                description={
                  marketLoading || matching ? undefined : t("listingsEmptyDescription")
                }
              />
            </div>
          )}
        </Card>

        <AlcoholLegalNotice />
      </main>
    </div>
  );
}
