"use client";

import { useTranslations } from "next-intl";
import { isFeatureEnabled } from "@/lib/features";
import { cn } from "@/lib/utils";

/**
 * Étapes de la méthode de valorisation (page Valorisation). Le rapport signé
 * par un expert n'est décrit que si les rapports ne sont pas gelés (#189, #321).
 */
export function ValuationMethodSteps() {
  const t = useTranslations("valuation");
  const withReport = isFeatureEnabled("reports");
  const steps = ["collect", "identify", "compute", "scores", ...(withReport ? (["report"] as const) : [])] as const;
  return (
    <ol
      className={cn(
        "grid grid-cols-1 divide-y divide-line md:divide-x md:divide-y-0",
        withReport ? "md:grid-cols-5" : "md:grid-cols-4",
      )}
    >
      {steps.map((step, index) => (
        <li key={step} className="grid grid-cols-[3rem_1fr] gap-x-3 px-5 py-5 sm:px-6 md:block">
          <span className="figure text-3xl text-wine" aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          <div>
            <h4 className="text-sm font-semibold text-ink md:mt-3">{t(`steps.${step}`)}</h4>
            <p className="mt-1.5 text-xs leading-relaxed text-slate">{t(`steps.${step}Description`)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
