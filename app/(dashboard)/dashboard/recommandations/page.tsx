"use client";

import Link from "next/link";
import { IconArrowRight, IconBulb, IconGlassFull } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { RecommendationAction } from "@/lib/api";
import { useRecommendations } from "@/lib/realtime";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { formatEur, PLACEHOLDER } from "@/components/dashboard/format";
import { isFeatureEnabled } from "@/lib/features";

const ACTION_LABELS: Record<RecommendationAction, string> = {
  vendre: "Vendre",
  boire: "Boire",
  garder: "Garder",
};

const ACTION_BADGES: Record<RecommendationAction, "sell" | "amber" | "stable"> = {
  vendre: "sell",
  boire: "amber",
  garder: "stable",
};

const HORIZON_LABELS: Record<string, string> = {
  "ce-trimestre": "ce trimestre",
  "12-mois": "sous 12 mois",
  "long-terme": "long terme",
};

const ACTION_RAILS: Record<RecommendationAction, string> = {
  vendre: "bg-status-sell",
  boire: "bg-status-amber",
  garder: "bg-status-stable",
};

const PANEL = "gap-0 rounded-md border-line bg-card p-0 shadow-none";

export default function RecommandationsPage() {
  const { data, error, loading, status, updatedAt, refresh } = useRecommendations();

  const summary = data?.summary ?? null;
  const items = data?.items ?? [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="label text-gold-ink">Conseils · par bouteille</p>
          <h1 className="display mt-3 text-4xl text-ink sm:text-5xl">Actions recommandées</h1>
          <p className="mt-3 text-sm text-slate">Boire, garder ou vendre — chaque conseil est justifié.</p>
        </div>
        <RealtimeIndicator status={status} updatedAt={updatedAt} />
      </header>

      {error && <DataNotice kind="error" onRetry={() => void refresh()} />}

      {loading && !data && !error ? (
        <div className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-card p-6">
              <Skeleton className="h-28 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Synthèse : le chiffre clé est ce qu'il y a à vendre ce trimestre */}
          <Card className={PANEL}>
            <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] md:divide-x md:divide-y-0">
              <div className="px-5 py-6 sm:px-8 sm:py-8">
                <p className="label flex items-center gap-2 text-slate">
                  <span className="h-2 w-2 rounded-full bg-status-sell" aria-hidden="true" />
                  À vendre ce trimestre
                </p>
                <div className="figure mt-4 text-[clamp(4rem,9vw,6.5rem)] text-status-sell">
                  {summary ? summary.vendre : PLACEHOLDER}
                </div>
                <p className="mt-4 text-sm text-ink">
                  Produit estimé à la cote :{" "}
                  <span className="font-semibold tabular-nums">
                    {formatEur(summary && summary.vendre > 0 ? summary.produitVenteEstime : null)}
                  </span>
                </p>
                {summary && summary.ventesSansCote > 0 && (
                  <p className="mt-1 text-xs text-slate">
                    {summary.ventesSansCote} référence{summary.ventesSansCote > 1 ? "s" : ""} sans cote (données
                    insuffisantes)
                  </p>
                )}
              </div>
              <div className="flex flex-col justify-between px-5 py-6 sm:px-8 sm:py-8">
                <p className="label flex items-center gap-2 text-slate">
                  <span className="h-2 w-2 rounded-full bg-status-amber" aria-hidden="true" />
                  À boire
                </p>
                <div>
                  <div className="mt-4 text-4xl font-semibold tabular-nums tracking-tight text-status-amber">
                    {summary ? summary.boire : PLACEHOLDER}
                  </div>
                  <p className="mt-2 text-xs text-slate">À leur apogée</p>
                </div>
              </div>
              <div className="flex flex-col justify-between px-5 py-6 sm:px-8 sm:py-8">
                <p className="label flex items-center gap-2 text-slate">
                  <span className="h-2 w-2 rounded-full bg-status-stable" aria-hidden="true" />
                  À garder
                </p>
                <div>
                  <div className="mt-4 text-4xl font-semibold tabular-nums tracking-tight text-ink">
                    {summary ? summary.garder : PLACEHOLDER}
                  </div>
                  <p className="mt-2 text-xs text-slate">Potentiel de valorisation</p>
                </div>
              </div>
            </div>
          </Card>

          {items.length === 0 ? (
            <Card className={PANEL}>
              <EmptyState
                icon={IconBulb}
                title={error ? "Recommandations indisponibles" : "Aucune recommandation pour le moment"}
                description={
                  error
                    ? "Les recommandations s'afficheront dès que le service répondra à nouveau."
                    : "Les conseils se calculent à partir de vos bouteilles et des cotes de marché. Ajoutez des bouteilles pour les obtenir."
                }
                action={{ label: "Gérer ma cave", href: "/dashboard/cave" }}
              />
            </Card>
          ) : (
            <Card className={PANEL}>
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">Par bouteille</h2>
                  <p className="label mt-1 text-slate">Action · horizon · raisons</p>
                </div>
                <span className="label whitespace-nowrap tabular-nums text-slate">
                  {items.length} conseil{items.length > 1 ? "s" : ""}
                </span>
              </div>
              <ul className="divide-y divide-line">
                {items.map((item) => (
                  <li key={item.bottleId} className="relative px-5 py-5 pl-6 sm:px-6 sm:pl-8">
                    <span
                      className={cn("absolute inset-y-0 left-0 w-[3px]", ACTION_RAILS[item.action])}
                      aria-hidden="true"
                    />
                    <div className="grid grid-cols-1 gap-x-8 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9.5rem] lg:items-start">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <Badge variant={ACTION_BADGES[item.action]} className="rounded-full">
                            {ACTION_LABELS[item.action]}
                          </Badge>
                          <span className="label text-slate">{HORIZON_LABELS[item.horizon] ?? item.horizon}</span>
                        </div>
                        <p className="mt-2.5 text-base font-medium text-ink">
                          {item.nom} {item.millesime !== "NV" ? item.millesime : ""}
                          <span className="mt-1 block text-xs font-normal leading-relaxed text-slate">
                            {item.region} · {item.quantite} bt ·{" "}
                            {item.marketMidEur !== null
                              ? `cote ${formatEur(item.marketMidEur)}/bt`
                              : "cote : données insuffisantes"}
                            {item.valeurUnitaire > 0 && ` · valeur déclarée ${formatEur(item.valeurUnitaire)}/bt`}
                          </span>
                        </p>
                        {item.drinkWindow && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs text-slate">
                            <IconGlassFull className="h-3.5 w-3.5 shrink-0 text-wine" aria-hidden="true" />
                            {item.drinkWindow.label}
                          </p>
                        )}
                      </div>
                      <ul className="space-y-1.5 text-sm leading-relaxed text-ink">
                        {item.reasons.map((reason, i) => (
                          <li key={i} className="flex gap-2.5">
                            <span className="mt-[0.6em] h-px w-3 shrink-0 bg-gold" aria-hidden="true" />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                      {item.action === "vendre" && isFeatureEnabled("marketplace") && (
                        <Link
                          href={item.marketplacePath ?? "/dashboard/marketplace"}
                          className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium text-wine underline-offset-2 hover:underline lg:justify-self-end"
                        >
                          Mettre en vente
                          <IconArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
