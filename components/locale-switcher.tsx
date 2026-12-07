"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { LOCALES, rememberLocale, type Locale } from "@/i18n/locale";

/**
 * Choix explicite de la langue (#203) : seul geste qui pose le cookie `pb_locale`.
 * Le compte connecté la garde aussi (user_metadata) pour ses e-mails.
 */
export function LocaleSwitcher({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const locale = useLocale();
  const t = useTranslations("locale");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(next: Locale) {
    if (next === locale) return;
    rememberLocale(next);
    startTransition(async () => {
      // Au mieux : sans session ou hors ligne, seul le cookie change.
      await fetch("/api/auth/locale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next }),
      }).catch(() => undefined);
      router.refresh();
    });
  }

  return (
    <div role="group" aria-label={t("label")} aria-busy={pending} className={cn("label font-mono flex items-center gap-1", className)}>
      {LOCALES.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          aria-pressed={option === locale}
          disabled={pending}
          onClick={() => choose(option)}
          className={cn(
            "rounded-sm px-1.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:opacity-60",
            tone === "dark"
              ? option === locale ? "text-paper" : "text-paper/50 hover:text-paper"
              : option === locale ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t(option)}
        </button>
      ))}
    </div>
  );
}
