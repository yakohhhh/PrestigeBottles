"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  User,
  CreditCard,
  FileText,
  Shield,
  Check,
  Mail,
  Phone,
  Building,
  Eye,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { useAccessibility } from "@/context/accessibility-context";
import type { FontSize } from "@/context/accessibility-context";

const userTypes = [
  { id: "particulier", label: "Particulier" },
  { id: "notaire", label: "Notaire" },
  { id: "gestionnaire", label: "Gestionnaire de patrimoine" },
];

const plans = [
  {
    id: "gratuit",
    name: "Gratuit",
    price: "0 €",
    features: ["Import cave CSV", "Estimation de base", "Score de confiance"],
    current: false,
  },
  {
    id: "premium",
    name: "Premium",
    price: "29 €/mois",
    features: [
      "Historique des prix",
      "Indice de liquidité",
      "1 rapport PDF/mois",
      "Support prioritaire",
    ],
    current: true,
  },
  {
    id: "pro",
    name: "Professionnel",
    price: "89 €/mois",
    features: [
      "Rapports illimités",
      "Marketplace",
      "API & export",
      "Multi-utilisateurs",
    ],
    current: false,
  },
];

const invoiceHistory = [
  { date: "1 Fév 2025", montant: "29,00 €", statut: "Payée" },
  { date: "1 Jan 2025", montant: "29,00 €", statut: "Payée" },
  { date: "1 Déc 2024", montant: "29,00 €", statut: "Payée" },
];

export default function SettingsPage() {
  const [selectedUserType, setSelectedUserType] = useState("particulier");
  const { mode, setMode, fontSize, setFontSize } = useAccessibility();

  const fontSizeOptions: { value: FontSize; label: string; description: string }[] = [
    { value: "normal", label: "Normal", description: "18px" },
    { value: "large", label: "Grand", description: "20px" },
    { value: "xlarge", label: "Très grand", description: "22px" },
  ];

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-4xl mx-auto space-y-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-slate hover:text-wine transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour au tableau de bord
          </Link>

          <div>
            <h2 className="text-2xl font-bold text-charcoal">
              Profil & Paramètres
            </h2>
            <p className="text-slate text-sm mt-1">
              Gérez votre compte, abonnement et facturation
            </p>
          </div>

          {/* Profile info */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-6">
              <User className="w-4 h-4 text-wine" />
              <h3 className="text-sm font-semibold text-charcoal">
                Informations personnelles
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="text-xs text-slate block mb-1.5">
                  Nom complet
                </label>
                <Input
                  defaultValue="Jean Dupont"
                  className="border-surface-border"
                />
              </div>
              <div>
                <label className="text-xs text-slate block mb-1.5">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
                  <Input
                    defaultValue="jean.dupont@email.fr"
                    className="pl-10 border-surface-border"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate block mb-1.5">
                  Téléphone
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
                  <Input
                    defaultValue="+33 6 12 34 56 78"
                    className="pl-10 border-surface-border"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate block mb-1.5">
                  Entreprise (optionnel)
                </label>
                <div className="relative">
                  <Building className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
                  <Input
                    placeholder="Nom de l'entreprise"
                    className="pl-10 border-surface-border"
                  />
                </div>
              </div>
            </div>

            {/* User type */}
            <div className="mb-6">
              <label className="text-xs text-slate block mb-3">
                Type d&apos;utilisateur
              </label>
              <div className="flex gap-3">
                {userTypes.map((type) => (
                  <button
                    key={type.id}
                    onClick={() => setSelectedUserType(type.id)}
                    className={cn(
                      "px-4 py-2 rounded-full text-sm font-medium border transition-all",
                      selectedUserType === type.id
                        ? "border-wine bg-wine/5 text-wine"
                        : "border-surface-border text-slate hover:border-wine/20"
                    )}
                  >
                    {type.label}
                  </button>
                ))}
              </div>
            </div>

            <Button className="bg-wine hover:bg-wine-hover text-white text-sm">
              Enregistrer les modifications
            </Button>
          </Card>

          {/* Subscription */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-6">
              <CreditCard className="w-4 h-4 text-wine" />
              <h3 className="text-sm font-semibold text-charcoal">
                Abonnement
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className={cn(
                    "p-5 rounded-xl border-2 transition-all",
                    plan.current
                      ? "border-wine bg-wine/5"
                      : "border-surface-border"
                  )}
                >
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-semibold text-charcoal">
                      {plan.name}
                    </h4>
                    {plan.current && (
                      <Badge className="bg-wine text-white text-xs">
                        Actuel
                      </Badge>
                    )}
                  </div>
                  <p className="text-2xl font-bold text-charcoal mb-4">
                    {plan.price}
                  </p>
                  <ul className="space-y-2 mb-4">
                    {plan.features.map((feature, i) => (
                      <li
                        key={i}
                        className="flex items-center gap-2 text-xs text-slate"
                      >
                        <Check className="w-3 h-3 text-wine shrink-0" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  {!plan.current && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full text-xs border-surface-border"
                    >
                      Changer de plan
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Card>

          {/* Report history */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-4">
              <FileText className="w-4 h-4 text-wine" />
              <h3 className="text-sm font-semibold text-charcoal">
                Historique des rapports générés
              </h3>
            </div>
            <p className="text-xs text-slate mb-4">
              3 rapports générés ce mois-ci
            </p>
            <div className="space-y-2">
              {[
                {
                  type: "Succession",
                  date: "15 Jan 2025",
                  dest: "Me Dupont",
                },
                {
                  type: "Assurance",
                  date: "3 Déc 2024",
                  dest: "AXA Patrimoine",
                },
                {
                  type: "Investissement",
                  date: "20 Oct 2024",
                  dest: "Usage personnel",
                },
              ].map((report, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-3 rounded-xl bg-surface-bg"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-wine/5 rounded-lg flex items-center justify-center">
                      <FileText className="w-4 h-4 text-wine" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-charcoal">
                        Rapport {report.type}
                      </p>
                      <p className="text-xs text-slate">
                        {report.date} · {report.dest}
                      </p>
                    </div>
                  </div>
                  <Badge className="bg-green-50 text-green-700 border-green-200 text-xs">
                    Certifié
                  </Badge>
                </div>
              ))}
            </div>
          </Card>

          {/* Billing */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-4">
              <CreditCard className="w-4 h-4 text-wine" />
              <h3 className="text-sm font-semibold text-charcoal">
                Facturation
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-border">
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Date
                    </th>
                    <th className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Montant
                    </th>
                    <th className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Statut
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {invoiceHistory.map((invoice, i) => (
                    <tr
                      key={i}
                      className="hover:bg-surface-bg/50 transition-colors"
                    >
                      <td className="p-3 text-sm text-charcoal">
                        {invoice.date}
                      </td>
                      <td className="p-3 text-right text-sm font-medium text-charcoal">
                        {invoice.montant}
                      </td>
                      <td className="p-3 text-center">
                        <Badge className="bg-green-50 text-green-700 border-green-200 text-xs">
                          {invoice.statut}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Accessibility */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center gap-2 mb-2">
              <Eye className="w-4 h-4 text-wine" />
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
