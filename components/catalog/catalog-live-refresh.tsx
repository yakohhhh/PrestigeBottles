"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { CATALOGUE_SIGNAL } from "@/lib/realtime/hooks";
import { useRealtimeTables } from "@/lib/realtime/use-realtime-table";

/** Regroupe une rafale de changements (import, réassort) en un seul rendu. */
const REFRESH_DELAY_MS = 1_500;
/** Réconciliation indépendante du temps réel (Realtime absent ou coupé). */
const RECONCILE_MS = 5 * 60_000;

/**
 * Catalogue public en temps réel : à chaque changement de la table
 * `products` (prix, stock, nouvelle référence), la page serveur est
 * re-rendue — mêmes données, même balisage SEO, sans rechargement complet.
 *
 * Une désactivation n'est pas diffusée aux visiteurs (la ligne devient
 * invisible pour la RLS anonyme) : le signal public `catalogue`, mis à jour
 * par trigger, la couvre ; un rafraîchissement au retour sur l'onglet et
 * toutes les 5 minutes rattrape aussi un événement manqué.
 *
 * `productId` restreint l'écoute des lignes à une fiche produit.
 */
export function CatalogLiveRefresh({ productId }: { productId?: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleRefresh = useRef(() => {});
  useEffect(() => {
    scheduleRefresh.current = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        router.refresh();
      }, REFRESH_DELAY_MS);
    };
  });

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") scheduleRefresh.current();
    };
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") scheduleRefresh.current();
    }, RECONCILE_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  useRealtimeTables(
    [{ table: "products", filter: productId ? `id=eq.${productId}` : undefined }, CATALOGUE_SIGNAL],
    () => scheduleRefresh.current(),
  );

  return null;
}
