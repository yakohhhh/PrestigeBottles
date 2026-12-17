import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { useFormat } from "@/components/dashboard/format";
import type { RetailBenchmark } from "@/backend/src/market-data/contract";

/**
 * Repères « prix de détail » d'une estimation explicable (#199) : chaque
 * repère dit son lieu, son pays et son régime fiscal ; un repère étranger est
 * signalé (TVA, accises et marges d'un autre pays : jamais un prix français).
 */
export function RetailBenchmarks({ benchmarks }: { benchmarks: RetailBenchmark[] | undefined }) {
  const t = useTranslations("shared.retail");
  const { formatDate, formatEur } = useFormat();
  if (!benchmarks?.length) return null;
  return (
    <div className="mt-4 border-t border-line pt-3">
      <h4 className="label mb-1 text-slate">{t("title")}</h4>
      <ul className="divide-y divide-line text-xs text-slate">
        {benchmarks.map((benchmark, index) => (
          <li key={`${benchmark.url ?? benchmark.venue ?? benchmark.sourceId}-${index}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <span className="text-sm font-medium text-ink">{benchmark.venue ?? benchmark.sourceId}</span>
            <span>{benchmark.regimeLabel}</span>
            <span className="ml-auto font-mono text-sm tabular-nums text-ink">{formatEur(benchmark.priceEur75cl, { precise: true })}</span>
            <time dateTime={benchmark.observedAt} className="font-mono tabular-nums">{formatDate(benchmark.observedAt)}</time>
            {benchmark.foreign && (
              <Badge
                variant="amber"
                className="rounded-full text-[10px]"
                title={t("foreignHint")}
              >
                {t("foreign")}
              </Badge>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
