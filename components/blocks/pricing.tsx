"use client";

import { buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { Check, Star } from "lucide-react";
import Link from "next/link";
import { useState, useRef } from "react";
import confetti from "canvas-confetti";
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
  const switchRef = useRef<HTMLButtonElement>(null);

  const handleToggle = (checked: boolean) => {
    setIsMonthly(!checked);
    if (checked && switchRef.current) {
      const rect = switchRef.current.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;

      confetti({
        particleCount: 50,
        spread: 60,
        origin: {
          x: x / window.innerWidth,
          y: y / window.innerHeight,
        },
        colors: [
          "hsl(var(--primary))",
          "hsl(var(--accent))",
          "hsl(var(--secondary))",
          "hsl(var(--muted))",
        ],
        ticks: 200,
        gravity: 1.2,
        decay: 0.94,
        startVelocity: 30,
        shapes: ["circle"],
      });
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
      <div className="text-center space-y-4 mb-12">
        <p className="text-xs uppercase tracking-[0.25em] text-wine font-medium">
          Tarifs
        </p>
        <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-charcoal">
          {title}
        </h2>
        <p className="text-slate text-base sm:text-lg whitespace-pre-line max-w-xl mx-auto">
          {description}
        </p>
      </div>

      <div className="flex items-center justify-center gap-3 mb-12">
        <span 
          className={cn("text-sm font-medium transition-colors cursor-pointer", isMonthly ? "text-charcoal" : "text-slate")}
          onClick={() => handleToggle(false)}
        >
          Mensuel
        </span>
        <Switch
          ref={switchRef}
          checked={!isMonthly}
          onCheckedChange={handleToggle}
          className="relative"
        />
        <span 
          className={cn("text-sm font-medium transition-colors cursor-pointer", !isMonthly ? "text-charcoal" : "text-slate")}
          onClick={() => handleToggle(true)}
        >
          Annuel <span className="text-wine font-semibold">&ndash;20%</span>
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8 items-start">
        {plans.map((plan, index) => (
          <motion.div
            key={index}
            initial={{ y: 30, opacity: 0 }}
            whileInView={{ y: 0, opacity: 1 }}
            viewport={{ once: true }}
            transition={{
              duration: 0.5,
              delay: index * 0.1,
              ease: "easeOut",
            }}
            className={cn(
              "rounded-2xl border p-7 sm:p-8 bg-white text-center flex flex-col relative transition-shadow duration-300",
              plan.isPopular
                ? "border-wine border-2 shadow-xl shadow-wine/10 md:-mt-4 md:mb-0"
                : "border-surface-border hover:border-wine/20 hover:shadow-lg",
            )}
          >
            {plan.isPopular && (
              <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-wine py-1 px-4 rounded-full flex items-center gap-1.5">
                <Star className="text-white h-3.5 w-3.5 fill-current" />
                <span className="text-white text-xs font-semibold tracking-wide">
                  Populaire
                </span>
              </div>
            )}
            <div className="flex-1 flex flex-col">
              <p className="text-sm font-semibold text-slate uppercase tracking-wider mt-2">
                {plan.name}
              </p>
              <div className="mt-6 flex items-baseline justify-center gap-x-1">
                <span className="text-5xl font-bold tracking-tight text-charcoal">
                  <NumberFlow
                    value={
                      isMonthly ? Number(plan.price) : Number(plan.yearlyPrice)
                    }
                    format={{ style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 }}
                    transformTiming={{
                      duration: 500,
                      easing: "ease-out",
                    }}
                    willChange
                    className="tabular-nums"
                  />
                </span>
                <span className="text-sm font-medium text-slate">
                  / {isMonthly ? (plan.monthlyPeriod || "mois") : (plan.yearlyPeriod || "an")}
                </span>
              </div>

              <p className="text-xs text-slate mt-1 h-4">
                {isMonthly 
                  ? (plan.monthlySubtitle || "facturé mensuellement") 
                  : (plan.yearlySubtitle || "facturé annuellement")}
              </p>

              <ul className="mt-6 gap-3 flex flex-col text-sm">
                {plan.features.map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <div className={cn(
                      "w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5",
                      plan.isPopular ? "bg-wine/10" : "bg-surface-bg"
                    )}>
                      <Check className={cn("h-3 w-3", plan.isPopular ? "text-wine" : "text-charcoal/60")} />
                    </div>
                    <span className="text-left text-charcoal/80">{feature}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto pt-6">
                <Link
                  href={plan.href}
                  className={cn(
                    buttonVariants({
                      variant: "outline",
                    }),
                    "group relative w-full gap-2 overflow-hidden text-base font-semibold tracking-tight h-12 rounded-xl",
                    "transition-all duration-300 ease-out",
                    plan.isPopular
                      ? "bg-wine text-white border-wine hover:bg-wine-hover hover:border-wine-hover shadow-md shadow-wine/20"
                      : "bg-white text-charcoal border-surface-border hover:border-wine hover:text-wine"
                  )}
                >
                  {plan.buttonText}
                </Link>
                <p className="mt-4 text-xs leading-5 text-slate">
                  {plan.description}
                </p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
