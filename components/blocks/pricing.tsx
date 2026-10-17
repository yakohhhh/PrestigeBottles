"use client";

import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import NumberFlow from "@number-flow/react";

interface PricingPlan {
  name: string;
  price: string;
  yearlyPrice: string;
  monthlyPeriod?: string;
  yearlyPeriod?: string;
  monthlySubtitle?: string;
  yearlySubtitle?: string;
  features: string[];
  description: string;
  buttonText: string;
  href: string;
  isPopular: boolean;
}

interface PricingProps {
  plans: PricingPlan[];
  title?: string;
  description?: string;
}

export function Pricing({
  plans,
  title = "Simple, Transparent Pricing",
  description = "Choose the plan that works for you\nAll plans include access to our platform, lead generation tools, and dedicated support.",
}: PricingProps) {
  const [isMonthly, setIsMonthly] = useState(true);

  const periodButton = (active: boolean) =>
    cn(
      "pb-1.5 border-b text-[0.7rem] uppercase tracking-[0.26em] transition-colors duration-300",
      active ? "border-ink text-ink" : "border-transparent text-ink/45 hover:text-ink"
    );

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8">
      <div className="grid lg:grid-cols-12 gap-8 lg:items-end mb-14">
        <div className="lg:col-span-7">
          <p className="flex items-center gap-4 text-[0.68rem] font-medium uppercase tracking-[0.3em] text-wine">
            <span aria-hidden className="h-px w-10 bg-gold" />
            Tarifs
          </p>
          <h2 className="mt-8 font-display font-light text-4xl sm:text-5xl lg:text-6xl leading-[1.04] tracking-[-0.01em] text-balance text-ink">
            {title}
          </h2>
        </div>
        <p className="lg:col-span-4 lg:col-start-9 text-ink/65 font-light leading-relaxed whitespace-pre-line">
          {description}
        </p>
      </div>

      <div className="flex items-center gap-8 mb-10" role="group" aria-label="Période de facturation">
        <button type="button" aria-pressed={isMonthly} onClick={() => setIsMonthly(true)} className={periodButton(isMonthly)}>
          Mensuel
        </button>
        <button type="button" aria-pressed={!isMonthly} onClick={() => setIsMonthly(false)} className={periodButton(!isMonthly)}>
          Annuel <span className="text-wine">&ndash;20%</span>
        </button>
      </div>

      {/* Colonnes séparées par des filets, comme une grille tarifaire imprimée ; l'offre conseillée passe en encre. */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-y border-ink/15">
        {plans.map((plan, index) => (
          <motion.div
            key={plan.name}
            data-reveal=""
            initial={{ opacity: 0, transform: "translateY(24px)" }}
            whileInView={{ opacity: 1, transform: "translateY(0px)" }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: index * 0.08, ease: [0.23, 1, 0.32, 1] }}
            className={cn(
              "relative flex flex-col p-8 lg:p-9",
              index > 0 && "border-t md:border-t-0 border-ink/15",
              index % 2 === 1 && "md:border-l",
              index === 2 && "md:border-t lg:border-t-0 lg:border-l",
              plan.isPopular ? "bg-ink text-paper" : "text-ink"
            )}
          >
            {plan.isPopular && (
              <div className="absolute top-0 inset-x-0 flex items-center justify-center gap-2 -translate-y-1/2">
                <span className="flex items-center gap-2 bg-gold px-4 py-1.5 text-[0.6rem] font-medium uppercase tracking-[0.26em] text-ink">
                  <Star className="size-3 fill-current" strokeWidth={0} />
                  Populaire
                </span>
              </div>
            )}
            <p className={cn("text-[0.68rem] font-medium uppercase tracking-[0.28em]", plan.isPopular ? "text-gold" : "text-wine")}>
              {plan.name}
            </p>
            <div className="mt-8 flex items-baseline gap-x-2">
              <span className="font-display font-light text-5xl xl:text-6xl tracking-tight leading-none">
                <NumberFlow
                  value={isMonthly ? Number(plan.price) : Number(plan.yearlyPrice)}
                  locales="fr-FR"
                  format={{ style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2, trailingZeroDisplay: "stripIfInteger" }}
                  transformTiming={{ duration: 500, easing: "ease-out" }}
                  willChange
                  className="tabular-nums"
                />
              </span>
              <span className={cn("text-sm font-light", plan.isPopular ? "text-paper/60" : "text-ink/55")}>
                / {isMonthly ? (plan.monthlyPeriod || "mois") : (plan.yearlyPeriod || "an")}
              </span>
            </div>

            <p className={cn("text-xs font-light mt-3 min-h-8", plan.isPopular ? "text-paper/55" : "text-ink/55")}>
              {isMonthly
                ? (plan.monthlySubtitle || "facturé mensuellement")
                : (plan.yearlySubtitle || "facturé annuellement")}
            </p>

            <ul className={cn("mt-6 pt-6 border-t flex flex-col gap-3 text-sm font-light", plan.isPopular ? "border-paper/15" : "border-ink/12")}>
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-start gap-3">
                  <span aria-hidden className="mt-[0.6em] h-px w-3 shrink-0 bg-gold" />
                  <span className={plan.isPopular ? "text-paper/85" : "text-ink/80"}>{feature}</span>
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-10">
              <Link
                href={plan.href}
                className={cn(
                  "flex h-12 w-full items-center justify-center px-3 text-center text-[0.66rem] font-medium uppercase tracking-[0.18em]",
                  "transition-[color,background-color,border-color,scale] duration-300 ease-out-strong active:scale-[0.98]",
                  "focus-visible:outline-2 focus-visible:outline-offset-4",
                  plan.isPopular
                    ? "bg-paper text-ink hover:bg-gold focus-visible:outline-gold"
                    : "border border-ink/25 text-ink hover:bg-ink hover:text-paper hover:border-ink focus-visible:outline-wine"
                )}
              >
                {plan.buttonText}
              </Link>
              <p className={cn("mt-5 text-xs font-light leading-5", plan.isPopular ? "text-paper/55" : "text-ink/55")}>
                {plan.description}
              </p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
