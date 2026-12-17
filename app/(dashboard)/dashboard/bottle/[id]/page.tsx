"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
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
import {
  OBSERVATION_KIND_LABELS,
  PLACEHOLDER,
  formatDate,
  formatEur,
  formatEurCompact,
  formatNumber,
  formatPct,
  formatScore,
  regionLabel,
} from "@/components/dashboard/format";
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

const LIQUIDITY_VIEW: Record<LiquidityLevel, { label: string; className: string }> = {
  haute: { label: "Élevée", className: "text-status-good" },
  moyenne: { label: "Moyenne", className: "text-gold-ink" },
  basse: { label: "Faible", className: "text-status-sell" },
};

/** Liquidité calculée sur les ventes du vin (#258) : niveau, score et explication. */
function liquidityView(liquidity: MarketLiquidity | null): { label: string; className: string; description: string } {
  const level = liquidityLevel(liquidity?.score);
  if (!liquidity || !level) {
    return {
      label: PLACEHOLDER,
      className: "text-slate",
      description: liquidity?.explanation ?? "Liquidité inconnue tant que la cuvée n'est pas identifiée.",
    };
  }
  return { ...LIQUIDITY_VIEW[level], description: liquidity.explanation };
}

const CONFIDENCE_LEVELS: Record<BottleInsight["confidence"]["level"], { label: string; ring: string; bar: string }> = {
  eleve: { label: "Élevée", ring: "border-status-good", bar: "bg-status-good" },
  moyen: { label: "Moyenne", ring: "border-gold", bar: "bg-gold" },
  faible: { label: "Faible", ring: "border-status-sell", bar: "bg-status-sell" },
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
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-md border border-line bg-card px-3 py-2.5 shadow-[0_18px_40px_-12px_rgb(23_18_15/0.22)]">
      <p className="label mb-1.5 text-slate">{formatDate(label)}</p>
      <p className="text-sm font-semibold tabular-nums text-ink">{formatEur(payload[0].value)}</p>
    </div>
  );
}

function PriceChart({ points, label }: { points: PricePoint[]; label: string }) {
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <figure>
      <figcaption className="sr-only">
        {label} : {formatEur(first.price)} au {formatDate(first.date)}, {formatEur(last.price)} au {formatDate(last.date)}.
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
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[680px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-y border-line bg-paper/60">
            <th scope="col" className={cn(thClass, "text-left")}>Date</th>
            <th scope="col" className={cn(thClass, "text-left")}>Maison / source</th>
            <th scope="col" className={cn(thClass, "text-left")}>Nature</th>
            <th scope="col" className={cn(thClass, "text-right")}>{priceLabel}</th>
            <th scope="col" className={cn(thClass, "text-left")}>Format / lot</th>
            <th scope="col" className={cn(thClass, "text-right")}>Lien</th>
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
                    {[observation.saleName, observation.country].filter(Boolean).join(" · ")}
                  </span>
                )}
              </th>
              <td className={cn(tdClass, "text-[13px] text-slate")}>
                {OBSERVATION_KIND_LABELS[observation.kind] ?? observation.kind}
                {observation.includesBuyerPremium === true && observation.kind === "enchere_marteau" && (
                  <span className="block text-xs">frais inclus</span>
                )}
              </td>
              <td className={cn(tdClass, "whitespace-nowrap text-right")}>
                <span className="block text-sm font-semibold tabular-nums text-ink">
                  {formatEur(observation.priceEur75cl)}
                  <span className="text-xs font-normal text-slate"> / 75 cl</span>
                </span>
                {observation.priceEur !== observation.priceEur75cl && (
                  <span className="mt-0.5 block text-xs tabular-nums text-slate">
                    {formatEur(observation.priceEur)} au total
                    {observation.currency !== "EUR"
                      ? ` (${observation.price.toLocaleString("fr-FR")} ${observation.currency})`
                      : ""}
                  </span>
                )}
              </td>
              <td className={cn(tdClass, "whitespace-nowrap text-[13px] text-slate")}>
                {observation.lotQuantity > 1 ? `${observation.format} × ${observation.lotQuantity}` : observation.format}
                {observation.lotNumber && <span className="block text-xs">Lot {observation.lotNumber}</span>}
              </td>
              <td className={cn(tdClass, "text-right text-[13px]")}>
                {observation.url ? (
                  <a
                    href={observation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-wine underline-offset-4 hover:underline"
                  >
                    Voir
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    <span className="sr-only">
                      {" "}
                      {observation.venue ?? observation.sourceName} du {formatDate(observation.observedAt)} (nouvel onglet)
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

const ESTIMATE_BASIS: Record<ExplainableEstimate["basis"], { label: string; className: string }> = {
  "ventes-conclues": { label: "Cote · ventes conclues", className: "border-transparent bg-status-good/10 text-status-good" },
  "prix-de-detail": { label: "Prix de détail · pas une valeur de revente", className: "border-transparent bg-gold/10 text-gold-ink" },
  "donnees-insuffisantes": { label: "Données insuffisantes", className: "border-transparent bg-status-stable/10 text-slate" },
};

const ESTIMATE_LEVEL: Record<ExplainableEstimate["confidence"]["level"], string> = {
  faible: "faible",
  moyen: "moyenne",
  eleve: "élevée",
};

/**
 * Estimation simple et explicable (backend/src/market/explainable-estimate.ts) :
 * base, fourchette, observations, sources, fraîcheur, confiance et calcul pas à pas.
 */
function ExplainableEstimateCard({ estimate }: { estimate: ExplainableEstimate }) {
  const basis = ESTIMATE_BASIS[estimate.basis] ?? ESTIMATE_BASIS["donnees-insuffisantes"];
  const hasRange = estimate.mid !== null;
  return (
    <Card className="gap-0 p-5 md:p-7">
      <SectionHeader title="Estimation explicable" note="Base, fourchette, calcul">
        <Badge className={basis.className}>{basis.label}</Badge>
      </SectionHeader>

      <p className="mb-5 text-[22px] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-ink">
        {hasRange
          ? `${formatEur(estimate.low, { precise: true })} – ${formatEur(estimate.mid, { precise: true })} – ${formatEur(estimate.high, { precise: true })}`
          : PLACEHOLDER}
        <span className="label mt-2 block font-normal text-slate">
          {hasRange ? "P25 – médiane – P75, € TTC pour 75 cl" : "aucun chiffre publié"}
        </span>
      </p>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line/70 py-4 text-sm md:grid-cols-4 [&_dd]:mt-1 [&_dd]:tabular-nums [&_dt]:text-[13px]">
        <div>
          <dt className="text-slate">Observations</dt>
          <dd className="font-medium text-ink">{formatNumber(estimate.observationsCount)}</dd>
        </div>
        <div>
          <dt className="text-slate">Sources · lieux</dt>
          <dd className="font-medium text-ink">
            {formatNumber(estimate.sourcesCount)} · {formatNumber(estimate.venuesCount)}
          </dd>
        </div>
        <div>
          <dt className="text-slate">Mis à jour le</dt>
          <dd className="font-medium text-ink">
            {estimate.updatedAt ? <time dateTime={estimate.updatedAt}>{formatDate(estimate.updatedAt)}</time> : PLACEHOLDER}
          </dd>
        </div>
        <div>
          <dt className="text-slate">Confiance</dt>
          <dd className="font-medium text-ink">
            {estimate.confidence.score}/100 · {ESTIMATE_LEVEL[estimate.confidence.level] ?? estimate.confidence.level}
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
        <summary className="label cursor-pointer text-ink transition-colors hover:text-wine">Comment ce chiffre est calculé</summary>
        <ol className="mt-3 list-decimal space-y-1 pl-4 text-[13px] leading-relaxed text-slate">
          {estimate.explanation.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ol>
      </details>
    </Card>
  );
}

const LOOKUP_STATUS: Record<string, { label: string; className: string }> = {
  consultee: { label: "Consultée", className: "border-transparent bg-status-good/10 text-status-good" },
  "non-configuree": { label: "Non configurée", className: "border-transparent bg-status-stable/10 text-slate" },
  indisponible: { label: "Indisponible", className: "border-transparent bg-status-sell/10 text-status-sell" },
};

/**
 * Interroge à la demande toutes les sources pour CETTE bouteille (référentiel
 * du marché, prix relevés pour son code-barres) et dit clairement ce qui a été
 * consulté et pourquoi aucune vente n'apparaît : jamais de prix inventé.
 */
function BottleLookupCard({ bottle, wineVintageId }: { bottle: Bottle; wineVintageId: string | null | undefined }) {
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
        title="Recherche de ventes et de prix"
        note={
          <>
            Toutes les sources connectées
            {bottle.barcode ? ` · code-barres ${bottle.barcode}` : ""}
          </>
        }
        noteTitle={`Toutes les sources connectées sont interrogées pour « ${bottle.nom} ${bottle.millesime} »`}
      >
        <button
          type="button"
          onClick={() => void run()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-3 text-[13px] font-medium text-ink transition-colors duration-300 hover:border-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden="true" />
          {loading ? "Recherche…" : "Relancer la recherche"}
        </button>
      </SectionHeader>

      {error && <DataNotice kind="error" description={error} onRetry={() => void run()} />}

      {!result && !error && (
        <EmptyState compact icon={Search} title="Recherche en cours dans les sources…" />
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
                Prix relevés en magasin pour ce code-barres
              </h4>
              <ul className="divide-y divide-line/70 rounded-md border border-line">
                {result.shelfPrices.map((price) => (
                  <li key={price.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span className="text-ink">
                      {[price.venue, price.city].filter(Boolean).join(", ") || "Magasin non précisé"}
                      <span className="ml-2 text-xs text-slate">
                        <time dateTime={price.date}>{formatDate(price.date)}</time>
                        {price.discounted ? " · prix remisé" : ""}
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
                        Source <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        <span className="sr-only">(nouvel onglet)</span>
                      </a>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h4 className="label mb-2.5 text-slate">Sources consultées</h4>
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {result.sources.map((source) => {
                const status = LOOKUP_STATUS[source.status] ?? LOOKUP_STATUS.consultee;
                return (
                  <li key={source.id} className="rounded-md border border-line px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-ink">{source.name}</span>
                      <Badge className={cn("shrink-0", status.className)}>{status.label}</Badge>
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
      setDecisionError(error instanceof Error ? error.message : "Décision non enregistrée");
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
      return { points: marketPoints, label: "Cote de marché (ventes comparables, 75 cl)" };
    }
    // Historique des cotes de la bouteille : masqué tant que le rapprochement est à confirmer.
    const bottlePoints: PricePoint[] = (matchPending ? [] : (historyQuery.data ?? []))
      .map((version) => ({ date: version.recordedAt, price: version.estimatedMid }))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (bottlePoints.length >= 2) {
      return { points: bottlePoints, label: "Historique de valorisation de votre bouteille" };
    }
    return null;
  }, [market, historyQuery.data, matchPending]);

  // ─── États globaux ───────────────────────────────────────────────────────

  const backLink = (
    <Link
      href="/dashboard/cave"
      className="label inline-flex h-10 items-center gap-2 text-slate transition-colors duration-300 hover:text-wine focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      Retour à ma cave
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
              title="Bouteille introuvable"
              description="Cette bouteille n'existe pas ou ne fait plus partie de votre cave."
              action={{ label: "Retour à ma cave", href: "/dashboard/cave" }}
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
  const trendExplanation = valuation?.trend12m.explanation ?? "Tendance inconnue tant que la cuvée n'est pas identifiée.";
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
      ? "Rapprochement à confirmer : les ventes de la référence proposée ne sont affichées qu'après votre confirmation."
      : !wineVintageId
        ? "Cette bouteille n'est pas encore rapprochée d'une référence du marché : aucune vente comparable n'a été trouvée pour ce vin et ce millésime."
        : "Aucune vente conclue n'a encore été relevée pour cette référence.";

  const indicator = wineVintageId ? marketQuery : bottleQuery;

  const sectionCount = (count: number, singular: string) =>
    count > 0 ? (
      <span className="label inline-flex h-6 items-center rounded-full bg-paper-deep px-2.5 text-ink">
        {count} {singular}
        {count > 1 ? "s" : ""}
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
              Modifier la bouteille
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
              {bottle ? regionLabel(bottle.region) : "Fiche bouteille"}
            </p>
            <h1 className="display mt-4 text-[clamp(2.125rem,1.3rem+2.6vw,3.75rem)] text-paper">
              {bottle?.nom ?? (bottleQuery.loading ? "Chargement…" : PLACEHOLDER)}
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
                          `Millésime ${bottle.millesime}`,
                        ].filter(Boolean),
                      ),
                    ].join(" · ")
                  : PLACEHOLDER}
              </p>
              {bottle && (
                <p className="label mt-2.5 leading-relaxed text-paper/50">
                  {bottle.quantite} bouteille{bottle.quantite > 1 ? "s" : ""} en cave
                  {" · "}
                  {bottle.valeurUnitaire > 0
                    ? `Valeur déclarée ${formatEur(bottle.valeurUnitaire)} / bouteille`
                    : "Valeur déclarée non renseignée"}
                  {wine && (wine.drinkFrom || wine.drinkTo)
                    ? ` · À boire ${wine.drinkFrom ?? "?"}–${wine.drinkTo ?? "?"}`
                    : ""}
                </p>
              )}
            </div>
          </div>

          <div
            className="flex flex-col justify-end border-t border-sidebar-border pt-8 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0"
            aria-busy={insightQuery.loading}
          >
            <p className="label text-paper/50">Cote de marché (75 cl)</p>
            <p className="figure mt-3 text-[clamp(3.25rem,2rem+4.4vw,5.75rem)] font-normal text-paper">
              {formatEur(estimateMid)}
            </p>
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
                12 mois · ventes
              </span>
              <span className="sr-only">{trendExplanation}</span>
              {valuation?.asOf && !insufficient && (
                <span className="label text-paper/50">· Au {formatDate(valuation.asOf)}</span>
              )}
            </div>
          </div>
        </section>

        {/* Licence CC BY 4.0 : mention obligatoire dès qu'une donnée LWIN est montrée (#274) */}
        {wine?.lwin7 && <SourceAttribution attribution={LWIN_ATTRIBUTION} />}

        {insightQuery.error && !insight && (
          <DataNotice
            kind="error"
            title="Estimation indisponible"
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
        {decisionError && <DataNotice kind="error" title="Décision non enregistrée" description={decisionError} />}
        {insufficient && (
          <DataNotice
            kind="insufficient"
            description={
              insufficientReason ||
              "Aucune vente conclue récente ne permet d'établir une cote fiable pour cette référence. Nous ne publions pas d'estimation sans comparables."
            }
          />
        )}

        {/* Repères : fourchette, liquidité, confiance */}
        <div
          className="grid grid-cols-1 divide-y divide-line rounded-md border border-line bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0"
          aria-busy={insightQuery.loading}
        >
          <div className="p-5 md:p-6">
            <p className="label text-slate">Fourchette estimée</p>
            <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-[24px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink">
              {estimateLow === null && estimateHigh === null ? (
                <span>{PLACEHOLDER}</span>
              ) : (
                <>
                  <span>{formatEur(estimateLow)}</span>
                  <span className="text-base font-normal text-slate" aria-hidden="true">–</span>
                  <span className="sr-only">à</span>
                  <span>{formatEur(estimateHigh)}</span>
                </>
              )}
            </p>
            <p className="mt-2.5 text-[13px] text-slate">
              {comparablesCount > 0
                ? `Basé sur ${formatNumber(comparablesCount)} vente${comparablesCount > 1 ? "s" : ""} comparable${comparablesCount > 1 ? "s" : ""}`
                : "Aucune vente comparable"}
            </p>
          </div>
          <div className="p-5 md:p-6">
            <p className="label text-slate">Liquidité (ventes sur 36 mois)</p>
            <p className="mt-3 flex items-baseline gap-2.5">
              <span className={cn("text-[24px] font-semibold leading-none tracking-[-0.03em]", liquidity.className)}>{liquidity.label}</span>
              {liquidityScore !== null && (
                <span className="font-mono text-xs tabular-nums text-slate">{formatScore(liquidityScore)}</span>
              )}
            </p>
            <p className="mt-2.5 text-[13px] text-slate">{liquidity.description}</p>
          </div>
          <div className="p-5 md:p-6">
            <p className="label text-slate">Score de confiance</p>
            <p className="mt-3 flex items-baseline gap-2.5">
              <span className="text-[24px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink">
                {confidence ? Math.round(confidence.score) : PLACEHOLDER}
              </span>
              <span className="font-mono text-xs text-slate">
                sur 100{confidenceLevel ? ` · confiance ${confidenceLevel.label.toLowerCase()}` : ""}
              </span>
            </p>
            <div
              className="mt-4 h-1 w-full overflow-hidden rounded-full bg-paper-deep"
              role="progressbar"
              aria-label="Score de confiance"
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
            <SectionHeader title="Évolution du prix" note={pricePoints?.label} />
            {pricePoints ? (
              <PriceChart points={pricePoints.points} label={pricePoints.label} />
            ) : (
              <ChartPlaceholder
                height={260}
                title={
                  marketLoading || historyQuery.loading ? "Chargement de l'historique…" : "Historique en cours de constitution"
                }
                description={
                  marketLoading || historyQuery.loading
                    ? undefined
                    : "La courbe s'affiche dès que deux cotes successives sont disponibles."
                }
              />
            )}
          </Card>

          {/* Ce qui fonde la confiance */}
          <Card className="gap-0 p-5 md:p-7 lg:col-span-4">
            <SectionHeader title="Score de confiance" note="Ce qui le fonde" />
            <dl className="divide-y divide-line/70 border-y border-line/70 text-sm">
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="text-slate">Ventes comparables</dt>
                <dd className="font-medium tabular-nums text-ink">{formatNumber(comparablesCount)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="text-slate">Sources de données</dt>
                <dd className="font-medium tabular-nums text-ink">
                  {valuationSources.length > 0
                    ? `${valuationSources.length} source${valuationSources.length > 1 ? "s" : ""}`
                    : PLACEHOLDER}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="text-slate">Score</dt>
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
                ? `Sources : ${valuationSources.join(", ")}`
                : insightQuery.loading
                  ? "Chargement des sources…"
                  : "Aucune source de marché pour cette estimation."}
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
              title="Historique des ventes aux enchères"
              note="Ventes conclues · prix ramenés à 75 cl"
              noteTitle="Ventes conclues (enchères, bourses, plateformes), prix ramenés à 75 cl"
            >
              {sectionCount(sales.length, "vente")}
            </SectionHeader>
          </div>
          {sales.length > 0 ? (
            <ObservationsTable caption="Ventes conclues pour cette référence" observations={sales} priceLabel="Prix réalisé" />
          ) : (
            <div className="border-t border-line">
              <EmptyState
                compact
                icon={Gavel}
                title={
                  marketLoading || matching || bottleQuery.loading
                    ? "Chargement des ventes…"
                    : "Aucune vente comparable : données insuffisantes"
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
              title="Offres et prix marchands"
              note="Un contexte, pas des ventes conclues"
              noteTitle="Prix affichés par des cavistes et offres de bourse : un contexte, pas des ventes conclues"
            >
              {sectionCount(offers.length, "offre")}
            </SectionHeader>
          </div>
          {offers.length > 0 ? (
            <ObservationsTable caption="Offres et prix marchands pour cette référence" observations={offers} priceLabel="Prix affiché" />
          ) : (
            <div className="border-t border-line">
              <EmptyState
                compact
                icon={Store}
                title={marketLoading || matching ? "Chargement des offres…" : "Aucune offre relevée"}
                description={
                  marketLoading || matching
                    ? undefined
                    : "Aucun prix marchand ni offre de bourse n'a été relevé pour cette référence."
                }
              />
            </div>
          )}
        </Card>

        {/* Annonces en cours */}
        <Card className="gap-0 overflow-hidden p-0">
          <div className="px-5 pt-5 md:px-7 md:pt-7">
            <SectionHeader title="Annonces en cours" note="Relevées sur d'autres plateformes">
              {sectionCount(listings.length, "annonce")}
            </SectionHeader>
          </div>
          {listings.length > 0 ? (
            <ObservationsTable caption="Annonces en cours pour cette référence" observations={listings} priceLabel="Prix demandé" />
          ) : (
            <div className="border-t border-line">
              <EmptyState
                compact
                icon={ShoppingBag}
                title={marketLoading || matching ? "Chargement des annonces…" : "Aucune annonce en cours"}
                description={
                  marketLoading || matching ? undefined : "Aucune annonce active n'a été relevée pour cette référence."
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
