"use client";

import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  User,
  CreditCard,
  FileText,
  Check,
  Mail,
  Eye,
  Layers,
  Receipt,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { useAccessibility } from "@/context/accessibility-context";
import type { FontSize } from "@/context/accessibility-context";
import type { ReportStatus } from "@/lib/api";
import { useReports } from "@/lib/realtime";
import { DataNotice, EmptyState } from "@/components/dashboard/template-state";
import { formatDate, formatEur, PLACEHOLDER } from "@/components/dashboard/format";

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

/** Offres commerciales (aucune facturation en ligne pour l'instant). */
const plans = [
  {
    id: "gratuit",
    name: "Gratuit",
    price: "0 €",
    features: ["Import cave CSV", "Estimation de base", "Score de confiance"],
  },
  {
    id: "premium",
    name: "Premium",
    price: "29 €/mois",
    features: ["Historique des prix", "Indice de liquidité", "1 rapport PDF/mois", "Support prioritaire"],
  },
  {
    id: "pro",
    name: "Professionnel",
    price: "89 €/mois",
    features: ["Rapports illimités", "Marketplace", "API & export", "Multi-utilisateurs"],
  },
];

const REPORT_STATUS: Record<ReportStatus, { label: string; className: string }> = {
  auto: { label: "Automatique", className: "bg-surface-bg text-slate border-surface-border" },
  "en-attente-expert": { label: "En attente d'expert", className: "bg-gold/10 text-gold-muted border-gold/20" },
  "certifie-expert": { label: "Certifié expert", className: "bg-green-50 text-green-700 border-green-200" },
  "rejete-expert": { label: "Rejeté", className: "bg-red-50 text-red-700 border-red-200" },
};

function reportReference(id: string) {
  return `PB-${id.slice(0, 8).toUpperCase()}`;
}

function ReadOnlyField({ id, label, value, icon: Icon }: { id: string; label: string; value: string; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div>
      <label htmlFor={id} className="text-xs text-slate block mb-1.5">
        {label}
      </label>
      <div className="relative">
        {Icon && <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" aria-hidden="true" />}
        <input
          id={id}
          readOnly
          value={value}
          className={cn(
            "flex h-10 w-full rounded-md border border-surface-border bg-surface-bg/60 px-3 py-2 text-sm text-charcoal",
            Icon && "pl-10",
          )}
        />
      </div>
    </div>
  );
}

export default function SettingsPage() {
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
    { value: "normal", label: "Normal", description: "18px" },
    { value: "large", label: "Grand", description: "20px" },
    { value: "xlarge", label: "Très grand", description: "22px" },
  ];

  const user = session.status === "ready" ? session.user : null;
  const sessionValue = (value: string | undefined) =>
    session.status === "loading" ? "Chargement…" : value || PLACEHOLDER;

  const recentReports = (reports.data ?? [])
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5);

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-4xl mx-auto space-y-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-slate hover:text-wine transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Retour au tableau de bord
          </Link>

          <div>
            <h2 className="text-2xl font-bold text-charcoal">Profil & Paramètres</h2>
            <p className="text-slate text-sm mt-1">Gérez votre compte, abonnement et facturation</p>
          </div>

          {/* Profile info */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-wine" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-charcoal">Informations personnelles</h3>
              </div>
              <Link
                href="/dashboard/profil"
                className="inline-flex min-h-9 items-center rounded-full border border-surface-border px-4 text-xs font-medium text-charcoal transition-colors hover:border-wine/30 hover:text-wine"
              >
                Modifier mon profil
              </Link>
            </div>

            {session.status === "error" && (
              <DataNotice
                kind="error"
                title="Impossible de charger votre profil"
                description="La session n'a pas pu être lue. Rechargez la page ou reconnectez-vous."
                className="mb-4"
              />
            )}
            {session.status === "ready" && !user && (
              <DataNotice
                kind="error"
                title="Vous n'êtes pas connecté"
                description="Connectez-vous pour afficher les informations de votre compte."
                action={{ label: "Se connecter", href: "/login" }}
                className="mb-4"
              />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ReadOnlyField id="settings-name" label="Nom complet" value={sessionValue(user?.name)} icon={User} />
              <ReadOnlyField id="settings-email" label="Email" value={sessionValue(user?.email)} icon={Mail} />
            </div>
            <p className="mt-4 text-xs text-slate">
              Le nom et le mot de passe se modifient depuis la page{" "}
              <Link href="/dashboard/profil" className="font-medium text-wine hover:underline">
                Mon profil
              </Link>
              .
            </p>
          </Card>

          {/* Subscription */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-2">
              <CreditCard className="w-4 h-4 text-wine" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-charcoal">Abonnement</h3>
            </div>
            <p className="text-xs text-slate mb-6">
              La souscription en ligne n&apos;est pas encore ouverte : les offres ci-dessous seront disponibles
              prochainement.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {plans.map((plan) => (
                <div key={plan.id} className="p-5 rounded-xl border-2 border-surface-border flex flex-col">
                  <h4 className="font-semibold text-charcoal mb-3">{plan.name}</h4>
                  <p className="text-2xl font-bold text-charcoal mb-4">{plan.price}</p>
                  <ul className="space-y-2 mb-4 flex-1">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-center gap-2 text-xs text-slate">
                        <Check className="w-3 h-3 text-wine shrink-0" aria-hidden="true" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Button type="button" variant="outline" size="sm" disabled className="w-full text-xs border-surface-border">
                    Bientôt disponible
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          {/* Report history */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-wine" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-charcoal">Historique des rapports générés</h3>
              </div>
              <Link href="/dashboard/reports" className="text-xs font-medium text-wine hover:underline">
                Voir tous les rapports
              </Link>
            </div>

            {reports.error && <DataNotice kind="error" onRetry={() => void reports.refresh()} className="mb-4" />}

            {reports.loading && !reports.data ? (
              <p className="text-xs text-slate py-6 text-center">Chargement des rapports…</p>
            ) : recentReports.length === 0 ? (
              !reports.error && (
                <EmptyState
                  compact
                  icon={FileText}
                  title="Aucun rapport généré"
                  description="Générez un rapport de valorisation de votre cave depuis la page Rapports."
                  action={{ label: "Générer un rapport", href: "/dashboard/reports" }}
                />
              )
            ) : (
              <ul className="space-y-2">
                {recentReports.map((report) => {
                  const statusInfo = REPORT_STATUS[report.status];
                  return (
                    <li key={report.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-bg">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 bg-wine/5 rounded-lg flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4 text-wine" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-charcoal font-mono">{reportReference(report.id)}</p>
                          <p className="text-xs text-slate">
                            {formatDate(report.createdAt)} · {formatEur(report.totalMarketValue)}
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className={cn("text-xs", statusInfo.className)}>
                        {statusInfo.label}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Billing */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-4">
              <Receipt className="w-4 h-4 text-wine" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-charcoal">Facturation</h3>
            </div>
            <EmptyState
              compact
              icon={Receipt}
              title="Aucune facture"
              description="Vos factures apparaîtront ici lorsque la souscription en ligne sera ouverte."
            />
          </Card>

          {/* Accessibility */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-2">
              <Eye className="w-4 h-4 text-wine" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-charcoal">
                Accessibilité
              </h3>
            </div>
            <p className="text-xs text-slate mb-6">
              Choisissez la version du site adaptée à vos besoins. Le mode
              accessible offre des textes plus grands, un contraste élevé et
              une navigation simplifiée.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Version normale */}
              <button
                type="button"
                onClick={() => setMode("normal")}
                className={cn(
                  "group flex flex-col items-start gap-3 p-5 rounded-xl border-2 transition-all text-left focus:outline-none focus:ring-2 focus:ring-wine focus:ring-offset-2",
                  mode === "normal"
                    ? "border-wine bg-wine/5"
                    : "border-surface-border hover:border-wine/30"
                )}
              >
                <div className="flex items-center justify-between w-full">
                  <div
                    className={cn(
                      "w-9 h-9 rounded-lg flex items-center justify-center transition-colors",
                      mode === "normal" ? "bg-wine/10" : "bg-surface-bg"
                    )}
                  >
                    <Layers
                      className={cn(
                        "w-4 h-4 transition-colors",
                        mode === "normal" ? "text-wine" : "text-slate"
                      )}
                    />
                  </div>
                  {mode === "normal" && (
                    <Badge className="bg-wine text-white text-xs">Actif</Badge>
                  )}
                </div>
                <div>
                  <p className="font-semibold text-charcoal text-sm">
                    Version classique
                  </p>
                  <p className="text-xs text-slate mt-1 leading-relaxed">
                    Interface complète avec toutes les fonctionnalités.
                  </p>
                </div>
              </button>

              {/* Version accessible */}
              <button
                type="button"
                onClick={() => setMode("accessible")}
                className={cn(
                  "group flex flex-col items-start gap-3 p-5 rounded-xl border-2 transition-all text-left focus:outline-none focus:ring-2 focus:ring-wine focus:ring-offset-2",
                  mode === "accessible"
                    ? "border-wine bg-wine/5"
                    : "border-surface-border hover:border-wine/30"
                )}
              >
                <div className="flex items-center justify-between w-full">
                  <div
                    className={cn(
                      "w-9 h-9 rounded-lg flex items-center justify-center transition-colors",
                      mode === "accessible" ? "bg-wine/10" : "bg-surface-bg"
                    )}
                  >
                    <Eye
                      className={cn(
                        "w-4 h-4 transition-colors",
                        mode === "accessible" ? "text-wine" : "text-slate"
                      )}
                    />
                  </div>
                  {mode === "accessible" && (
                    <Badge className="bg-wine text-white text-xs">Actif</Badge>
                  )}
                </div>
                <div>
                  <p className="font-semibold text-charcoal text-sm">
                    Version accessible
                  </p>
                  <p className="text-xs text-slate mt-1 leading-relaxed">
                    Textes plus grands, contraste élevé, navigation simplifiée.
                  </p>
                </div>
              </button>
            </div>

            {/* Taille de police — visible uniquement en mode accessible */}
            {mode === "accessible" && (
              <div className="mt-6 pt-6 border-t border-surface-border">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-sm font-semibold text-charcoal">
                      Taille des textes
                    </p>
                    <p className="text-xs text-slate mt-0.5">
                      Ajustez la taille de police selon vos besoins
                    </p>
                  </div>
                  <span className="text-xs font-medium text-wine bg-wine/5 border border-wine/20 px-2.5 py-1 rounded-full">
                    {fontSizeOptions.find((o) => o.value === fontSize)?.label}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {fontSizeOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setFontSize(option.value)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 p-4 rounded-xl border-2 transition-all focus:outline-none focus:ring-2 focus:ring-wine focus:ring-offset-2",
                        fontSize === option.value
                          ? "border-wine bg-wine/5"
                          : "border-surface-border hover:border-wine/30"
                      )}
                    >
                      <span
                        className={cn(
                          "font-bold text-charcoal transition-all",
                          option.value === "normal" && "text-base",
                          option.value === "large" && "text-lg",
                          option.value === "xlarge" && "text-xl"
                        )}
                      >
                        Aa
                      </span>
                      <span className="text-xs font-medium text-charcoal">
                        {option.label}
                      </span>
                      <span className="text-[10px] text-slate">
                        {option.description}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}
