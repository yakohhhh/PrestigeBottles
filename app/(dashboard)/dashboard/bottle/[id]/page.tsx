"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calculator,
  Droplets,
  RefreshCw,
  Search,
  ExternalLink,
  Gavel,
  Pencil,
  Shield,
  ShoppingBag,
  Store,
  TrendingDown,
  TrendingUp,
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
  type MarketObservation,
} from "@/lib/api";

// ─── Utilitaires ─────────────────────────────────────────────────────────────

function isNotFound(error: Error | null): boolean {
  return error instanceof ApiError && error.status === 404;
}

function liquidityLevel(score: number | null | undefined): { label: string; className: string; description: string } {
  if (typeof score !== "number" || !Number.isFinite(score)) {
    return { label: PLACEHOLDER, className: "text-slate", description: "Score de liquidité indisponible." };
  }
  if (score >= 75) {
    return { label: "Élevée", className: "text-green-600", description: "Revente généralement rapide sur le marché secondaire." };
  }
  if (score >= 50) {
    return { label: "Moyenne", className: "text-gold-muted", description: "Revente possible dans un délai de quelques semaines à quelques mois." };
  }
  return { label: "Faible", className: "text-red-500", description: "Peu de transactions observées : revente plus lente." };
}

const CONFIDENCE_LEVELS: Record<BottleInsight["confidence"]["level"], { label: string; ring: string; bar: string }> = {
  eleve: { label: "Élevée", ring: "border-green-500", bar: "bg-green-500" },
  moyen: { label: "Moyenne", ring: "border-gold", bar: "bg-gold" },
  faible: { label: "Faible", ring: "border-red-400", bar: "bg-red-400" },
};

const thClass = "p-3 text-xs font-medium uppercase tracking-wider text-slate";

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
    <div className="rounded-lg border border-surface-border bg-white p-3 shadow-lg">
      <p className="mb-1 text-xs text-slate">{formatDate(label)}</p>
      <p className="text-sm font-bold text-charcoal">{formatEur(payload[0].value)}</p>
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
        <ResponsiveContainer width="100%" height={250}>
          <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="bottlePriceFill" x1="0" y1="0" x2="0" y2="1">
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
              minTickGap={24}
              tickFormatter={(value: string) => formatDate(value, { day: undefined, month: "short", year: "2-digit" })}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#6B7280" }}
              axisLine={false}
              tickLine={false}
              width={56}
              tickFormatter={(value: number) => formatEurCompact(value)}
              domain={["auto", "auto"]}
            />
            <Tooltip content={<PriceTooltip />} />
            <Area
              type="monotone"
              dataKey="price"
              stroke="#7A1E2C"
              strokeWidth={2}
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
    <div className="overflow-x-auto">
      <table className="w-full">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-surface-border">
            <th scope="col" className={cn(thClass, "text-left")}>Date</th>
            <th scope="col" className={cn(thClass, "text-left")}>Maison / source</th>
            <th scope="col" className={cn(thClass, "text-left")}>Nature</th>
            <th scope="col" className={cn(thClass, "text-right")}>{priceLabel}</th>
            <th scope="col" className={cn(thClass, "text-left")}>Format / lot</th>
            <th scope="col" className={cn(thClass, "text-left")}>Lien</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-border">
          {observations.map((observation) => (
            <tr key={observation.id} className="transition-colors hover:bg-surface-bg/50">
              <td className="whitespace-nowrap p-3 text-sm text-charcoal">
                <time dateTime={observation.observedAt}>{formatDate(observation.observedAt)}</time>
              </td>
              <th scope="row" className="p-3 text-left font-normal">
                <span className="block text-sm font-medium text-charcoal">
                  {observation.venue ?? observation.sourceName}
                </span>
                {(observation.saleName || observation.country) && (
                  <span className="block text-xs text-slate">
                    {[observation.saleName, observation.country].filter(Boolean).join(" · ")}
                  </span>
                )}
              </th>
              <td className="p-3 text-sm text-slate">
                {OBSERVATION_KIND_LABELS[observation.kind] ?? observation.kind}
                {observation.includesBuyerPremium === true && observation.kind === "enchere_marteau" && (
                  <span className="block text-xs">frais inclus</span>
                )}
              </td>
              <td className="whitespace-nowrap p-3 text-right">
                <span className="block font-mono text-sm font-bold text-charcoal">
                  {formatEur(observation.priceEur75cl)}
                  <span className="font-sans text-xs font-normal text-slate"> / 75 cl</span>
                </span>
                {observation.priceEur !== observation.priceEur75cl && (
                  <span className="block text-xs text-slate">
                    {formatEur(observation.priceEur)} au total
                    {observation.currency !== "EUR"
                      ? ` (${observation.price.toLocaleString("fr-FR")} ${observation.currency})`
                      : ""}
                  </span>
                )}
              </td>
              <td className="whitespace-nowrap p-3 text-sm text-slate">
                {observation.lotQuantity > 1 ? `${observation.format} × ${observation.lotQuantity}` : observation.format}
                {observation.lotNumber && <span className="block text-xs">Lot {observation.lotNumber}</span>}
              </td>
              <td className="p-3 text-sm">
                {observation.url ? (
                  <a
                    href={observation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-wine hover:underline"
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
  "ventes-conclues": { label: "Cote · ventes conclues", className: "border-green-200 bg-green-50 text-green-700" },
  "prix-de-detail": { label: "Prix de détail · pas une valeur de revente", className: "border-gold/20 bg-gold/10 text-gold-muted" },
  "donnees-insuffisantes": { label: "Données insuffisantes", className: "border-surface-border bg-surface-bg text-slate" },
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
    <Card className="gap-0 border-surface-border bg-white p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-wine" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-charcoal">Estimation explicable</h3>
        </div>
        <Badge className={cn("text-xs", basis.className)}>{basis.label}</Badge>
      </div>

      <p className="mb-4 font-mono text-lg font-semibold text-charcoal">
        {hasRange
          ? `${formatEur(estimate.low, { precise: true })} – ${formatEur(estimate.mid, { precise: true })} – ${formatEur(estimate.high, { precise: true })}`
          : PLACEHOLDER}
        <span className="ml-2 font-sans text-xs font-normal text-slate">
          {hasRange ? "P25 – médiane – P75, € TTC pour 75 cl" : "aucun chiffre publié"}
        </span>
      </p>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs md:grid-cols-4">
        <div>
          <dt className="text-slate">Observations</dt>
          <dd className="font-medium text-charcoal">{formatNumber(estimate.observationsCount)}</dd>
        </div>
        <div>
          <dt className="text-slate">Sources · lieux</dt>
          <dd className="font-medium text-charcoal">
            {formatNumber(estimate.sourcesCount)} · {formatNumber(estimate.venuesCount)}
          </dd>
        </div>
        <div>
          <dt className="text-slate">Mis à jour le</dt>
          <dd className="font-medium text-charcoal">
            {estimate.updatedAt ? <time dateTime={estimate.updatedAt}>{formatDate(estimate.updatedAt)}</time> : PLACEHOLDER}
          </dd>
        </div>
        <div>
          <dt className="text-slate">Confiance</dt>
          <dd className="font-medium text-charcoal">
            {estimate.confidence.score}/100 · {ESTIMATE_LEVEL[estimate.confidence.level] ?? estimate.confidence.level}
          </dd>
        </div>
      </dl>

      <RetailBenchmarks benchmarks={estimate.benchmarks} />

      {estimate.confidence.reasons.length > 0 && (
        <ul className="mt-4 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate">
          {estimate.confidence.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}

      <details className="mt-4 border-t border-surface-border pt-4">
        <summary className="cursor-pointer text-xs font-medium text-charcoal">Comment ce chiffre est calculé</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate">
          {estimate.explanation.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ol>
      </details>
    </Card>
  );
}

const LOOKUP_STATUS: Record<string, { label: string; className: string }> = {
  consultee: { label: "Consultée", className: "border-green-200 bg-green-50 text-green-700" },
  "non-configuree": { label: "Non configurée", className: "border-surface-border bg-surface-bg text-slate" },
  indisponible: { label: "Indisponible", className: "border-red-200 bg-red-50 text-red-700" },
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
    <Card className="gap-0 border-surface-border bg-white p-6" aria-busy={loading}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-charcoal">Recherche de ventes et de prix</h3>
          <p className="mt-1 text-xs text-slate">
            Toutes les sources connectées sont interrogées pour « {bottle.nom} {bottle.millesime} »
            {bottle.barcode ? ` (code-barres ${bottle.barcode})` : ""}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void run()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border px-3 py-1.5 text-xs font-medium text-charcoal hover:bg-surface-bg disabled:opacity-60"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden="true" />
          {loading ? "Recherche…" : "Relancer la recherche"}
        </button>
      </div>

      {error && <DataNotice kind="error" description={error} onRetry={() => void run()} />}

      {!result && !error && (
        <EmptyState compact icon={Search} title="Recherche en cours dans les sources…" />
      )}

      {result && (
        <div className="space-y-5">
          <p
            role="status"
            className={cn(
              "rounded-lg px-4 py-3 text-sm",
              result.salesCount > 0 ? "bg-green-50 text-green-800" : "bg-surface-bg text-charcoal",
            )}
          >
            {result.summary}
          </p>

          {result.shelfPrices.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate">
                Prix relevés en magasin pour ce code-barres
              </h4>
              <ul className="divide-y divide-surface-border rounded-lg border border-surface-border">
                {result.shelfPrices.map((price) => (
                  <li key={price.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span className="text-charcoal">
                      {[price.venue, price.city].filter(Boolean).join(", ") || "Magasin non précisé"}
                      <span className="ml-2 text-xs text-slate">
                        <time dateTime={price.date}>{formatDate(price.date)}</time>
                        {price.discounted ? " · prix remisé" : ""}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="font-mono font-semibold text-charcoal">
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
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate">Sources consultées</h4>
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {result.sources.map((source) => {
                const status = LOOKUP_STATUS[source.status] ?? LOOKUP_STATUS.consultee;
                return (
                  <li key={source.id} className="rounded-lg border border-surface-border px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-charcoal">{source.name}</span>
                      <Badge className={cn("shrink-0 text-[10px]", status.className)}>{status.label}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate">{source.note}</p>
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
      className="inline-flex items-center gap-2 text-sm text-slate transition-colors hover:text-wine"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Retour à ma cave
    </Link>
  );

  if (!bottle && isNotFound(bottleQuery.error)) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto bg-surface-bg p-6">
          <div className="mx-auto max-w-5xl space-y-6">
            {backLink}
            <Card className="gap-0 border-surface-border bg-white p-6">
              <EmptyState
                icon={Wine}
                title="Bouteille introuvable"
                description="Cette bouteille n'existe pas ou ne fait plus partie de votre cave."
                action={{ label: "Retour à ma cave", href: "/dashboard/cave" }}
              />
            </Card>
            <AlcoholLegalNotice />
          </div>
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
  // 0 en cave = tendance non renseignée : jamais affichée comme « 0 % ».
  const trend = wine?.trend12mPct ?? (bottle && bottle.tendance12m !== 0 ? bottle.tendance12m : null);
  const comparablesCount = valuation?.comparablesUsed.length || wine?.comparablesCount || 0;
  const liquidityScore = wine?.liquidityScore ?? (bottle && bottle.liquidite > 0 ? bottle.liquidite : null);
  const liquidity = liquidityLevel(liquidityScore);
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

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <main className="flex-1 overflow-y-auto bg-surface-bg p-6">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {backLink}
            <div className="flex items-center gap-3">
              {bottle && (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-surface-border bg-white px-3 text-xs font-medium text-charcoal transition-colors hover:border-wine/30"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Modifier la bouteille
                </button>
              )}
              <RealtimeIndicator status={indicator.status} updatedAt={indicator.updatedAt} />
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

          {bottleQuery.error && !bottle && (
            <DataNotice kind="error" description={bottleQuery.error.message} onRetry={() => void bottleQuery.refresh()} />
          )}

          {/* En-tête */}
          <div className="flex flex-col gap-6 md:flex-row">
            <div
              className="flex h-64 w-full shrink-0 items-center justify-center rounded-2xl border border-surface-border bg-linear-to-b from-wine/5 to-wine/10 md:w-48"
              aria-hidden="true"
            >
              <div className="text-center">
                <div className="mx-auto mb-2 h-32 w-12 rounded-full bg-wine/20" />
                <p className="text-xs text-slate">Photo bouteille</p>
              </div>
            </div>

            <div className="flex-1 space-y-4">
              <div aria-busy={bottleQuery.loading}>
                <div className="mb-2 flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl font-bold text-charcoal">
                    {bottle?.nom ?? (bottleQuery.loading ? "Chargement…" : PLACEHOLDER)}
                  </h1>
                  {wine?.classification && (
                    <Badge className="border-wine/15 bg-wine/5 text-xs text-wine">{wine.classification}</Badge>
                  )}
                </div>
                <p className="text-sm text-slate">
                  {bottle
                    ? [
                        wine?.producerName,
                        bottle.appellation || wine?.appellationName,
                        regionLabel(bottle.region),
                        `Millésime ${bottle.millesime}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : PLACEHOLDER}
                </p>
                {bottle && (
                  <p className="mt-1 text-xs text-slate">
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
                {/* Licence CC BY 4.0 : mention obligatoire dès qu'une donnée LWIN est montrée (#274) */}
                {wine?.lwin7 && <SourceAttribution attribution={LWIN_ATTRIBUTION} className="mt-2" />}
              </div>

              {/* Estimation */}
              <Card className="gap-0 border-surface-border bg-white p-5">
                {insightQuery.error && !insight && (
                  <DataNotice
                    kind="error"
                    className="mb-4"
                    title="Estimation indisponible"
                    description={insightQuery.error.message}
                    onRetry={() => void insightQuery.refresh()}
                  />
                )}
                {bottle && (
                  <MarketMatchNotice
                    className="mb-4"
                    match={marketMatch}
                    bottleName={bottle.nom}
                    onDecide={(decision) => void decideMatch(decision)}
                    deciding={deciding}
                  />
                )}
                {decisionError && (
                  <DataNotice kind="error" className="mb-4" title="Décision non enregistrée" description={decisionError} />
                )}
                {insufficient && (
                  <DataNotice
                    kind="insufficient"
                    className="mb-4"
                    description={
                      insufficientReason ||
                      "Aucune vente conclue récente ne permet d'établir une cote fiable pour cette référence. Nous ne publions pas d'estimation sans comparables."
                    }
                  />
                )}
                <div className="grid grid-cols-1 gap-6 md:grid-cols-3" aria-busy={insightQuery.loading}>
                  <div>
                    <p className="mb-1 text-xs font-medium uppercase tracking-wider text-slate">Cote de marché (75 cl)</p>
                    <span className="font-mono text-3xl font-bold text-charcoal">{formatEur(estimateMid)}</span>
                    <div className="mt-1 flex items-center gap-1.5">
                      {typeof trend === "number" && trend !== 0 && (
                        trend > 0 ? (
                          <TrendingUp className="h-3.5 w-3.5 text-green-600" aria-hidden="true" />
                        ) : (
                          <TrendingDown className="h-3.5 w-3.5 text-red-500" aria-hidden="true" />
                        )
                      )}
                      <span
                        className={cn(
                          "text-xs font-medium",
                          typeof trend === "number" && trend > 0
                            ? "text-green-600"
                            : typeof trend === "number" && trend < 0
                              ? "text-red-500"
                              : "text-slate",
                        )}
                      >
                        {formatPct(trend)}
                      </span>
                      <span className="text-xs text-slate">12 mois</span>
                    </div>
                    {valuation?.asOf && !insufficient && (
                      <p className="mt-1 text-xs text-slate">Au {formatDate(valuation.asOf)}</p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium uppercase tracking-wider text-slate">Fourchette estimée</p>
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-lg font-bold text-charcoal">{formatEur(estimateLow)}</span>
                      <span className="text-sm text-slate" aria-hidden="true">–</span>
                      <span className="sr-only">à</span>
                      <span className="font-mono text-lg font-bold text-charcoal">{formatEur(estimateHigh)}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate">
                      {comparablesCount > 0
                        ? `Basé sur ${formatNumber(comparablesCount)} vente${comparablesCount > 1 ? "s" : ""} comparable${comparablesCount > 1 ? "s" : ""}`
                        : "Aucune vente comparable"}
                    </p>
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium uppercase tracking-wider text-slate">Indice de liquidité</p>
                    <div className="flex items-center gap-2">
                      <Droplets className={cn("h-5 w-5", liquidity.className)} aria-hidden="true" />
                      <span className={cn("text-lg font-bold", liquidity.className)}>{liquidity.label}</span>
                      <span className="font-mono text-xs text-slate">{formatScore(liquidityScore)}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate">{liquidity.description}</p>
                  </div>
                </div>
              </Card>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Évolution du prix */}
            <Card className="gap-0 border-surface-border bg-white p-6 lg:col-span-2">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-charcoal">Évolution du prix</h3>
                {pricePoints && <p className="mt-1 text-xs text-slate">{pricePoints.label}</p>}
              </div>
              {pricePoints ? (
                <PriceChart points={pricePoints.points} label={pricePoints.label} />
              ) : (
                <ChartPlaceholder
                  height={250}
                  title={
                    marketLoading || historyQuery.loading ? "Chargement de l'historique…" : "Historique en cours de constitution"
                  }
                  description={
                    marketLoading || historyQuery.loading
                      ? undefined
                      : "La courbe s'affiche dès que deux cotes successives sont disponibles pour cette bouteille."
                  }
                />
              )}
            </Card>

            {/* Score de confiance */}
            <Card className="gap-0 border-surface-border bg-white p-6">
              <div className="mb-4 flex items-center gap-2">
                <Shield className="h-4 w-4 text-wine" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-charcoal">Score de confiance</h3>
              </div>

              <div className="mb-6 text-center">
                <div
                  className={cn(
                    "mx-auto mb-2 flex h-20 w-20 items-center justify-center rounded-full border-4",
                    confidenceLevel?.ring ?? "border-surface-border",
                  )}
                >
                  <span className="text-2xl font-bold text-charcoal">
                    {confidence ? Math.round(confidence.score) : PLACEHOLDER}
                  </span>
                </div>
                <p className="text-xs text-slate">
                  sur 100{confidenceLevel ? ` · confiance ${confidenceLevel.label.toLowerCase()}` : ""}
                </p>
              </div>

              <dl className="space-y-4">
                <div>
                  <div className="mb-1 flex justify-between text-xs">
                    <dt className="text-slate">Ventes comparables</dt>
                    <dd className="font-medium text-charcoal">{formatNumber(comparablesCount)}</dd>
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs">
                    <dt className="text-slate">Sources de données</dt>
                    <dd className="font-medium text-charcoal">
                      {valuationSources.length > 0
                        ? `${valuationSources.length} source${valuationSources.length > 1 ? "s" : ""}`
                        : PLACEHOLDER}
                    </dd>
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs">
                    <dt className="text-slate">Score</dt>
                    <dd className="font-medium text-charcoal">{formatScore(confidence?.score)}</dd>
                  </div>
                  <div
                    className="h-1.5 w-full rounded-full bg-surface-bg"
                    role="progressbar"
                    aria-label="Score de confiance"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={confidence ? Math.round(confidence.score) : undefined}
                  >
                    <div
                      className={cn("h-full rounded-full", confidenceLevel?.bar ?? "bg-surface-border")}
                      style={{ width: `${confidence ? Math.max(0, Math.min(100, confidence.score)) : 0}%` }}
                    />
                  </div>
                </div>
              </dl>

              {confidence && confidence.reasons.length > 0 && (
                <ul className="mt-4 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate">
                  {confidence.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              )}

              <div className="mt-4 border-t border-surface-border pt-4">
                <p className="text-xs leading-relaxed text-slate">
                  {valuationSources.length > 0
                    ? `Sources : ${valuationSources.join(", ")}`
                    : insightQuery.loading
                      ? "Chargement des sources…"
                      : "Aucune source de marché pour cette estimation."}
                </p>
              </div>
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
          <Card className="gap-0 border-surface-border bg-white p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Historique des ventes aux enchères</h3>
                <p className="mt-1 text-xs text-slate">Ventes conclues (enchères, bourses, plateformes), prix ramenés à 75 cl</p>
              </div>
              {sales.length > 0 && (
                <Badge className="border-surface-border bg-surface-bg text-xs text-slate">
                  {sales.length} vente{sales.length > 1 ? "s" : ""}
                </Badge>
              )}
            </div>
            {sales.length > 0 ? (
              <ObservationsTable caption="Ventes conclues pour cette référence" observations={sales} priceLabel="Prix réalisé" />
            ) : (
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
            )}
          </Card>

          {/* Offres et prix marchands */}
          <Card className="gap-0 border-surface-border bg-white p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Offres et prix marchands</h3>
                <p className="mt-1 text-xs text-slate">
                  Prix affichés par des cavistes et offres de bourse : un contexte, pas des ventes conclues
                </p>
              </div>
              {offers.length > 0 && (
                <Badge className="border-surface-border bg-surface-bg text-xs text-slate">
                  {offers.length} offre{offers.length > 1 ? "s" : ""}
                </Badge>
              )}
            </div>
            {offers.length > 0 ? (
              <ObservationsTable caption="Offres et prix marchands pour cette référence" observations={offers} priceLabel="Prix affiché" />
            ) : (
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
            )}
          </Card>

          {/* Annonces en cours */}
          <Card className="gap-0 border-surface-border bg-white p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">Annonces en cours</h3>
                <p className="mt-1 text-xs text-slate">Annonces actives relevées sur d&apos;autres plateformes</p>
              </div>
              {listings.length > 0 && (
                <Badge className="border-surface-border bg-surface-bg text-xs text-slate">
                  {listings.length} annonce{listings.length > 1 ? "s" : ""}
                </Badge>
              )}
            </div>
            {listings.length > 0 ? (
              <ObservationsTable caption="Annonces en cours pour cette référence" observations={listings} priceLabel="Prix demandé" />
            ) : (
              <EmptyState
                compact
                icon={ShoppingBag}
                title={marketLoading || matching ? "Chargement des annonces…" : "Aucune annonce en cours"}
                description={
                  marketLoading || matching ? undefined : "Aucune annonce active n'a été relevée pour cette référence."
                }
              />
            )}
          </Card>

          <AlcoholLegalNotice />
        </div>
      </main>
    </div>
  );
}
