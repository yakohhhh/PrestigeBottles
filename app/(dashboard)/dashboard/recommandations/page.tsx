"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { IconArrowRight, IconBulb } from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CellarRecommendations,
  RecommendationAction,
  fetchRecommendations,
} from "@/lib/api";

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

const euro = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

export default function RecommandationsPage() {
  const [data, setData] = useState<CellarRecommendations | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchRecommendations()
      .then(setData)
      .catch(() => setError("Impossible de charger les recommandations."));
  }, []);

  return (
    <div className="flex flex-col gap-6 p-2 md:p-4">
      <div className="flex items-center gap-3">
        <IconBulb className="h-7 w-7 text-wine" />
        <div>
          <h1 className="text-2xl font-semibold text-charcoal">Actions recommandées</h1>
          <p className="text-sm text-neutral-500">
            Conseils par bouteille : boire, garder ou vendre — avec justification
          </p>
        </div>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {!data && !error && (
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-neutral-500 uppercase tracking-wider">
                  À vendre ce trimestre
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-status-sell">{data.summary.vendre}</div>
                <p className="mt-1 text-xs text-neutral-500">
                  Produit estimé : {euro.format(data.summary.produitVenteEstime)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-neutral-500 uppercase tracking-wider">
                  À boire
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-status-amber">{data.summary.boire}</div>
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
                <div className="text-3xl font-bold text-charcoal">{data.summary.garder}</div>
                <p className="mt-1 text-xs text-neutral-500">Potentiel de valorisation</p>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col gap-3">
            {data.items.map((item) => (
              <Card key={item.bottleId}>
                <CardContent className="pt-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant={ACTION_BADGES[item.action]}>
                          {ACTION_LABELS[item.action]}
                        </Badge>
                        <span className="text-xs text-neutral-500">
                          {HORIZON_LABELS[item.horizon] ?? item.horizon}
                        </span>
                      </div>
                      <p className="mt-2 font-medium text-charcoal">
                        {item.nom} {item.millesime !== "NV" ? item.millesime : ""}
                        <span className="ml-2 text-sm font-normal text-neutral-500">
                          {item.region} · {item.quantite} bt · {euro.format(item.valeurUnitaire)}/bt
                        </span>
                      </p>
                      {item.drinkWindow && (
                        <p className="mt-1 text-xs text-neutral-500">
                          🍷 {item.drinkWindow.label}
                        </p>
                      )}
                      <ul className="mt-2 list-disc pl-5 text-sm text-neutral-600">
                        {item.reasons.map((reason, i) => (
                          <li key={i}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                    {item.action === "vendre" && (
                      <Link
                        href={item.marketplacePath ?? "/dashboard/marketplace"}
                        className="inline-flex items-center gap-1 text-sm font-medium text-wine hover:underline"
                      >
                        Mettre en vente
                        <IconArrowRight className="h-4 w-4" />
                      </Link>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
