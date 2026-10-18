"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useRealtimeTable } from "@/lib/realtime/use-realtime-table";

/** Regroupe une rafale de changements (import, réassort) en un seul rendu. */
const REFRESH_DELAY_MS = 1_500;

/**
 * Catalogue public en temps réel : à chaque changement de la table
 * `products` (prix, stock, nouvelle référence), la page serveur est
 * re-rendue — mêmes données, même balisage SEO, sans rechargement complet.
 *
 * `productId` restreint l'écoute à une fiche produit. Sans Supabase configuré,
 * le composant ne fait rien.
 */
export function CatalogLiveRefresh({ productId }: { productId?: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  useRealtimeTable({
    table: "products",
    filter: productId ? `id=eq.${productId}` : undefined,
    onChange: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        router.refresh();
      }, REFRESH_DELAY_MS);
    },
  });

  return null;
}
