"use client";

import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ArrowLeft, User, FileText, Check, Mail, Eye, Layers, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { useAccessibility } from "@/context/accessibility-context";
import type { FontSize } from "@/context/accessibility-context";
import type { ReportStatus } from "@/lib/api";
import { useReports } from "@/lib/realtime";
import { DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { PLACEHOLDER, useFormat } from "@/components/dashboard/format";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
}

type SessionState =
  | { status: "loading" }
  | { status: "ready"; user: SessionUser | null }
  | { status: "error" };

/** Offres commerciales (aucune facturation en ligne pour l'instant) ; textes dans `account.settings.plans`. */
const PLANS = ["gratuit", "premium", "pro"] as const;

const REPORT_STATUS_CLASS: Record<ReportStatus, string> = {
  auto: "bg-status-stable/10 text-status-stable",
  "en-attente-expert": "bg-status-amber/10 text-status-amber",
  "certifie-expert": "bg-status-good/10 text-status-good",
  "rejete-expert": "bg-status-sell/10 text-status-sell",
};

function reportReference(id: string) {
  return `PB-${id.slice(0, 8).toUpperCase()}`;
}

function ReadOnlyField({ id, label, value, icon: Icon }: { id: string; label: string; value: string; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div>
      <label htmlFor={id} className="label mb-2 block font-mono text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        {Icon && <Icon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />}
        <input
          id={id}
          readOnly
          value={value}
          className={cn(
            "flex h-10 w-full rounded-md border border-line bg-paper-deep/50 px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
            Icon && "pl-10",
          )}
        />
      </div>
    </div>
  );
}

/** Section : numéro et titre à gauche, contenu à droite, filet au-dessus. */
function Section({
  index,
  title,
  note,
  action,
  children,
}: {
  index: string;
  title: string;
  note?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-x-10 gap-y-5 border-t border-line py-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div>
        <p className="label font-mono text-muted-foreground">{index}</p>
        <h3 className="mt-2 text-[15px] font-semibold text-ink">{title}</h3>
        {note && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{note}</p>}
        {action && <div className="mt-3">{action}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

const quietLink =
  "label font-mono text-wine underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine";

const choiceBase =
  "group flex flex-col items-start gap-3 rounded-md border p-4 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-wine focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const choiceOn = "border-wine bg-wine/5";
const choiceOff = "border-line hover:border-ink";

export default function SettingsPage() {
  const t = useTranslations("account");
  const { formatDate, formatEur } = useFormat();
  const { mode, setMode, fontSize, setFontSize } = useAccessibility();
  const [session, setSession] = useState<SessionState>({ status: "loading" });
  const reports = useReports();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { user?: SessionUser | null }) => {
        if (!cancelled) setSession({ status: "ready", user: data.user ?? null });
      })
      .catch(() => {
        if (!cancelled) setSession({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fontSizeOptions: { value: FontSize; label: string; description: string }[] = [
    { value: "normal", label: t("settings.fontSize.normal"), description: "18px" },
    { value: "large", label: t("settings.fontSize.large"), description: "20px" },
    { value: "xlarge", label: t("settings.fontSize.xlarge"), description: "22px" },
  ];

  const user = session.status === "ready" ? session.user : null;
  const sessionValue = (value: string | undefined) =>
    session.status === "loading" ? t("loading") : value || PLACEHOLDER;

  const recentReports = (reports.data ?? [])
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <main className="flex-1 overflow-y-auto bg-background p-4 sm:p-6">
        <div className="mx-auto max-w-4xl">
          <Link
            href="/dashboard"
            className="label inline-flex items-center gap-2 font-mono text-muted-foreground transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {t("settings.back")}
          </Link>

          <header className="pb-8 pt-6">
            <p className="label font-mono text-wine">{t("eyebrow")}</p>
            <h2 className="display mt-3 font-display text-4xl text-ink sm:text-5xl">
              {t.rich("settings.title", { em: (chunks) => <span className="italic">{chunks}</span> })}
            </h2>
          </header>

          {/* Profile info */}
          <Section
            index="01"
            title={t("settings.personalInfo")}
            action={
              <Link href="/dashboard/profil" className={quietLink}>
                {t("settings.editProfile")}
              </Link>
            }
          >
            {session.status === "error" && (
              <DataNotice
                kind="error"
                title={t("settings.profileErrorTitle")}
                description={t("settings.profileErrorDescription")}
                className="mb-4"
              />
            )}
            {session.status === "ready" && !user && (
              <DataNotice
                kind="error"
                title={t("settings.signedOutTitle")}
                description={t("settings.signedOutDescription")}
                action={{ label: t("settings.signIn"), href: "/login" }}
                className="mb-4"
              />
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <ReadOnlyField id="settings-name" label={t("settings.fullName")} value={sessionValue(user?.name)} icon={User} />
              <ReadOnlyField id="settings-email" label={t("settings.email")} value={sessionValue(user?.email)} icon={Mail} />
            </div>
          </Section>

          {/* Subscription */}
          <Section index="02" title={t("settings.subscription")} note={t("settings.subscriptionNote")}>
            <div className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-md border border-line bg-card md:grid-cols-3 md:divide-x md:divide-y-0">
              {PLANS.map((plan) => (
                <div key={plan} className="flex flex-col p-5">
                  <h4 className="label font-mono text-muted-foreground">{t(`settings.plans.${plan}.name`)}</h4>
                  <p className="figure mt-3 font-display text-3xl text-ink">{t(`settings.plans.${plan}.price`)}</p>
                  <ul className="mb-5 mt-5 flex-1 space-y-2 border-t border-line pt-4">
                    {(t.raw(`settings.plans.${plan}.features`) as string[]).map((feature) => (
                      <li key={feature} className="flex items-center gap-2 text-[13px] text-ink">
                        <Check className="h-3 w-3 shrink-0 text-wine" aria-hidden="true" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Button type="button" variant="outline" size="sm" disabled className="w-full">
                    {t("settings.comingSoon")}
                  </Button>
                </div>
              ))}
            </div>
          </Section>

          {/* Report history */}
          <Section
            index="03"
            title={t("settings.reportsTitle")}
            action={
              <Link href="/dashboard/reports" className={quietLink}>
                {t("settings.allReports")}
              </Link>
            }
          >
            {reports.error && <DataNotice kind="error" onRetry={() => void reports.refresh()} className="mb-4" />}

            {reports.loading && !reports.data ? (
              <p className="label py-6 font-mono text-muted-foreground">{t("settings.reportsLoading")}</p>
            ) : recentReports.length === 0 ? (
              !reports.error && (
                <div className="rounded-md border border-line bg-card">
                  <EmptyState
                    compact
                    icon={FileText}
                    title={t("settings.reportsEmptyTitle")}
                    description={t("settings.reportsEmptyDescription")}
                    action={{ label: t("settings.generateReport"), href: "/dashboard/reports" }}
                  />
                </div>
              )
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-card">
                {recentReports.map((report) => {
                  return (
                    <li key={report.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[13px] font-medium text-ink">{reportReference(report.id)}</p>
                        <p className="label mt-1 font-mono text-muted-foreground">{formatDate(report.createdAt)}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-sm tabular-nums text-ink">{formatEur(report.totalMarketValue)}</span>
                        <Badge variant="outline" className={cn("rounded-full border-transparent text-xs", REPORT_STATUS_CLASS[report.status])}>
                          {t(`settings.reportStatus.${report.status}`)}
                        </Badge>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          {/* Billing */}
          <Section index="04" title={t("settings.billing")}>
            <div className="rounded-md border border-line bg-card">
              <EmptyState
                compact
                icon={Receipt}
                title={t("settings.invoicesEmptyTitle")}
                description={t("settings.invoicesEmptyDescription")}
              />
            </div>
          </Section>

          {/* Accessibility */}
          <Section index="05" title={t("settings.accessibility")} note={t("settings.accessibilityNote")}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Version normale */}
              <button
                type="button"
                onClick={() => setMode("normal")}
                aria-pressed={mode === "normal"}
                className={cn(choiceBase, mode === "normal" ? choiceOn : choiceOff)}
              >
                <div className="flex w-full items-center justify-between">
                  <Layers
                    className={cn("h-5 w-5 transition-colors", mode === "normal" ? "text-wine" : "text-muted-foreground")}
                    aria-hidden="true"
                  />
                  {mode === "normal" && (
                    <span className="label rounded-full bg-wine/10 px-2 py-0.5 font-mono text-wine">{t("settings.active")}</span>
                  )}
                </div>
                <div>
                  <p className="text-[15px] font-semibold text-ink">{t("settings.classic")}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("settings.classicDescription")}</p>
                </div>
              </button>

              {/* Version accessible */}
              <button
                type="button"
                onClick={() => setMode("accessible")}
                aria-pressed={mode === "accessible"}
                className={cn(choiceBase, mode === "accessible" ? choiceOn : choiceOff)}
              >
                <div className="flex w-full items-center justify-between">
                  <Eye
                    className={cn("h-5 w-5 transition-colors", mode === "accessible" ? "text-wine" : "text-muted-foreground")}
                    aria-hidden="true"
                  />
                  {mode === "accessible" && (
                    <span className="label rounded-full bg-wine/10 px-2 py-0.5 font-mono text-wine">{t("settings.active")}</span>
                  )}
                </div>
                <div>
                  <p className="text-[15px] font-semibold text-ink">{t("settings.accessible")}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("settings.accessibleDescription")}</p>
                </div>
              </button>
            </div>

            {/* Taille de police — visible uniquement en mode accessible */}
            {mode === "accessible" && (
              <div className="mt-6 border-t border-line pt-6">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-[15px] font-semibold text-ink">{t("settings.textSize")}</p>
                  <span className="label rounded-full bg-wine/10 px-2.5 py-1 font-mono text-wine">
                    {fontSizeOptions.find((o) => o.value === fontSize)?.label}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {fontSizeOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setFontSize(option.value)}
                      aria-pressed={fontSize === option.value}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-md border p-4 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-wine focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        fontSize === option.value ? choiceOn : choiceOff,
                      )}
                    >
                      <span
                        className={cn(
                          "font-display text-ink",
                          option.value === "normal" && "text-xl",
                          option.value === "large" && "text-2xl",
                          option.value === "xlarge" && "text-3xl",
                        )}
                      >
                        Aa
                      </span>
                      <span className="text-xs font-medium text-ink">{option.label}</span>
                      <span className="label font-mono text-muted-foreground">{option.description}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Section>
        </div>
      </main>
    </div>
  );
}
