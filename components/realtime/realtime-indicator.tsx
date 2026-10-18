"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { RealtimeStatus } from "@/lib/realtime/types";
import { formatRelativeTime } from "@/components/dashboard/format";

const CONFIG: Record<RealtimeStatus, { label: string; description: string; dot: string; className: string }> = {
  live: {
    label: "Temps réel",
    description: "Les changements s'affichent dès qu'ils sont publiés.",
    dot: "bg-green-500",
    className: "bg-green-50 text-green-700 border-green-200",
  },
  polling: {
    label: "Actualisation auto",
    description: "Les données sont rechargées régulièrement et à chaque retour sur la page.",
    dot: "bg-gold",
    className: "bg-gold/10 text-gold-muted border-gold/20",
  },
  offline: {
    label: "Hors ligne",
    description: "Connexion interrompue : les données affichées peuvent ne plus être à jour.",
    dot: "bg-red-500",
    className: "bg-red-50 text-red-700 border-red-200",
  },
};

/** Relit l'heure toutes les 30 s pour que « il y a … » reste exact. */
function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/**
 * Pastille de fraîcheur des données : temps réel, actualisation périodique
 * ou hors ligne, avec l'heure de la dernière mise à jour.
 */
export function RealtimeIndicator({
  status,
  updatedAt,
  className,
}: {
  status: RealtimeStatus;
  updatedAt?: number | null;
  className?: string;
}) {
  const now = useNow();
  const config = CONFIG[status];
  const since = updatedAt ? formatRelativeTime(updatedAt, now) : null;

  return (
    <span
      role="status"
      aria-live="polite"
      title={config.description}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        config.className,
        className,
      )}
    >
      <span className="relative flex h-2 w-2" aria-hidden="true">
        {status === "live" && (
          <span className={cn("absolute inline-flex h-full w-full rounded-full opacity-75 motion-safe:animate-ping", config.dot)} />
        )}
        <span className={cn("relative inline-flex h-2 w-2 rounded-full", config.dot)} />
      </span>
      {config.label}
      {since && <span className="font-normal opacity-75">· {since}</span>}
      <span className="sr-only">. {config.description}</span>
    </span>
  );
}
