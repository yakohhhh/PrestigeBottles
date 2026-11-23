import React from "react";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatEur } from "@/components/dashboard/format";
import type { RetailBenchmark } from "@/backend/src/market-data/contract";

/**
 * Repères « prix de détail » d'une estimation explicable (#199) : chaque
 * repère dit son lieu, son pays et son régime fiscal ; un repère étranger est
 * signalé (TVA, accises et marges d'un autre pays : jamais un prix français).
 */
export function RetailBenchmarks({ benchmarks }: { benchmarks: RetailBenchmark[] | undefined }) {
  if (!benchmarks?.length) return null;
  return (
    <div className="mt-4">
      <h4 className="mb-2 text-xs font-medium text-charcoal">Repères de prix de détail</h4>
      <ul className="space-y-1 text-xs text-slate">
        {benchmarks.map((benchmark, index) => (
          <li key={`${benchmark.url ?? benchmark.venue ?? benchmark.sourceId}-${index}`} className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-charcoal">{benchmark.venue ?? benchmark.sourceId}</span>
            <span>{benchmark.regimeLabel}</span>
            <span className="font-mono">{formatEur(benchmark.priceEur75cl, { precise: true })}</span>
            <time dateTime={benchmark.observedAt}>{formatDate(benchmark.observedAt)}</time>
            {benchmark.foreign && (
              <Badge
                className="border-amber-200 bg-amber-50 text-[10px] text-amber-800"
                title="Prix de détail hors de France : fiscalité, accises et marges d'un autre pays"
              >
                Repère étranger
              </Badge>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
