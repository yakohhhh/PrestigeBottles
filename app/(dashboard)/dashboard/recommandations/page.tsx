"use client";

import Link from "next/link";
import { IconArrowRight, IconBulb, IconGlassFull } from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

export default function RecommandationsPage() {
  const { data, error, loading, status, updatedAt, refresh } = useRecommendations();

  const summary = data?.summary ?? null;
  const items = data?.items ?? [];

  return (
    <div className="flex flex-col gap-6 p-2 md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconBulb className="h-7 w-7 text-wine" aria-hidden="true" />
          <div>
            <h1 className="text-2xl font-semibold text-charcoal">Actions recommandées</h1>
            <p className="text-sm text-neutral-500">
              Conseils par bouteille : boire, garder ou vendre — avec justification
            </p>
          </div>
        </div>
        <RealtimeIndicator status={status} updatedAt={updatedAt} />
      </div>

      {error && <DataNotice kind="error" onRetry={() => void refresh()} />}

      {loading && !data && !error ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-neutral-500 uppercase tracking-wider">
                  À vendre ce trimestre
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-status-sell">{summary ? summary.vendre : PLACEHOLDER}</div>
                <p className="mt-1 text-xs text-neutral-500">
                  Produit estimé à la cote :{" "}
                  {formatEur(summary && summary.vendre > 0 ? summary.produitVenteEstime : null)}
                </p>
                {summary && summary.ventesSansCote > 0 && (
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {summary.ventesSansCote} référence{summary.ventesSansCote > 1 ? "s" : ""} sans cote (données
                    insuffisantes)
                  </p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-neutral-500 uppercase tracking-wider">
                  À boire
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-status-amber">{summary ? summary.boire : PLACEHOLDER}</div>
                <p className="mt-1 text-xs text-neutral-500">À leur apogée</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-neutral-500 uppercase tracking-wider">
                  À garder
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-charcoal">{summary ? summary.garder : PLACEHOLDER}</div>
                <p className="mt-1 text-xs text-neutral-500">Potentiel de valorisation</p>
              </CardContent>
            </Card>
          </div>

          {items.length === 0 ? (
            <Card>
              <EmptyState
                icon={IconBulb}
                title={error ? "Recommandations indisponibles" : "Aucune recommandation pour le moment"}
                description={
                  error
                    ? "Les recommandations s'afficheront dès que le service répondra à nouveau."
                    : "Les conseils boire / garder / vendre sont calculés à partir des bouteilles de votre cave et des cotes de marché. Ajoutez des bouteilles pour les obtenir."
                }
                action={{ label: "Gérer ma cave", href: "/dashboard/cave" }}
              />
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              {items.map((item) => (
                <Card key={item.bottleId}>
                  <CardContent className="pt-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge variant={ACTION_BADGES[item.action]}>{ACTION_LABELS[item.action]}</Badge>
                          <span className="text-xs text-neutral-500">
                            {HORIZON_LABELS[item.horizon] ?? item.horizon}
                          </span>
                        </div>
                        <p className="mt-2 font-medium text-charcoal">
                          {item.nom} {item.millesime !== "NV" ? item.millesime : ""}
                          <span className="ml-2 text-sm font-normal text-neutral-500">
                            {item.region} · {item.quantite} bt ·{" "}
                            {item.marketMidEur !== null
                              ? `cote ${formatEur(item.marketMidEur)}/bt`
                              : "cote : données insuffisantes"}
                            {item.valeurUnitaire > 0 && ` · valeur déclarée ${formatEur(item.valeurUnitaire)}/bt`}
                          </span>
                        </p>
                        {item.drinkWindow && (
                          <p className="mt-1 flex items-center gap-1 text-xs text-neutral-500">
                            <IconGlassFull className="h-3.5 w-3.5 text-wine" aria-hidden="true" />
                            {item.drinkWindow.label}
                          </p>
                        )}
                        <ul className="mt-2 list-disc pl-5 text-sm text-neutral-600">
                          {item.reasons.map((reason, i) => (
                            <li key={i}>{reason}</li>
                          ))}
                        </ul>
                      </div>
                      {item.action === "vendre" && isFeatureEnabled("marketplace") && (
                        <Link
                          href={item.marketplacePath ?? "/dashboard/marketplace"}
                          className="inline-flex items-center gap-1 text-sm font-medium text-wine hover:underline"
                        >
                          Mettre en vente
                          <IconArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
