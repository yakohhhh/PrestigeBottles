"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { RealtimeStatus } from "@/lib/realtime/types";
import { useFormat } from "@/components/dashboard/format";

// Libellés : `shared.realtime` des catalogues (#203).
const CONFIG: Record<RealtimeStatus, { dot: string; className: string }> = {
  live: { dot: "bg-status-good", className: "bg-status-good/10 text-status-good" },
  polling: { dot: "bg-gold", className: "bg-gold/10 text-gold-ink" },
  offline: { dot: "bg-status-sell", className: "bg-status-sell/10 text-status-sell" },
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
  const t = useTranslations("shared.realtime");
  const { formatRelativeTime } = useFormat();
  const now = useNow();
  const config = CONFIG[status];
  const description = t(`${status}.description`);
  const since = updatedAt ? formatRelativeTime(updatedAt, now) : null;

  return (
    <span
      role="status"
      aria-live="polite"
      title={description}
      className={cn(
        "label inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 whitespace-nowrap",
        config.className,
        className,
      )}
    >
      <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
        {status === "live" && (
          <span className={cn("absolute inline-flex h-full w-full rounded-full opacity-75 motion-safe:animate-ping", config.dot)} />
        )}
        <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", config.dot)} />
      </span>
      {t(`${status}.label`)}
      {since && <span className="opacity-70">· {since}</span>}
      <span className="sr-only">. {description}</span>
    </span>
  );
}
