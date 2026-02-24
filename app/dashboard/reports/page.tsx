"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import {
  FileText,
  Download,
  Eye,
  Shield,
  User,
  Mail,
  Check,
  ArrowLeft,
  Scale,
  Landmark,
  TrendingUp,
  Wine,
  Droplets,
  Calendar,
  Hash,
  BadgeCheck,
  BookOpen,
  Database,
  Building,
  Phone,
  Briefcase,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

const reportTypes = [
  {
    id: "succession",
    label: "Succession",
    desc: "Rapport de valorisation pour succession notariale. Inclut la repartition detaillee, les scores de confiance et la methodologie complete.",
    icon: <Scale className="w-5 h-5" />,
    features: ["Valorisation detaillee par reference", "Score de confiance par bouteille", "Methodologie documentee", "Horodatage certifie"],
  },
  {
    id: "assurance",
    label: "Assurance",
    desc: "Attestation de valeur pour couverture assurantielle. Fourchette de valorisation et indice de remplacement.",
    icon: <Shield className="w-5 h-5" />,
    features: ["Valeur de remplacement", "Fourchette haute/basse", "Indice de rarete", "Photos et conditions"],
  },
  {
    id: "patrimoine",
    label: "Gestion patrimoniale",
    desc: "Rapport de performance pour integration dans un bilan patrimonial. Evolution, rendement et projection.",
    icon: <Landmark className="w-5 h-5" />,
    features: ["Performance historique", "Score de liquidite", "Projection a 12 mois", "Repartition par classe"],
  },
  {
    id: "investissement",
    label: "Investissement",
    desc: "Analyse detaillee du portefeuille avec indicateurs de marche et recommandations strategiques.",
    icon: <TrendingUp className="w-5 h-5" />,
    features: ["Tendances de marche", "Analyse par millesime", "Potentiel de plus-value", "Comparaison indices"],
  },
];

const previousReports = [
  {
    id: 1,
    type: "Succession",
    ref: "PB-2025-00347",
    date: "15 Jan 2025",
    destinataire: "Me Dupont",
    valeur: "48 750 EUR",
    statut: "Certifie",
  },
  {
    id: 2,
    type: "Assurance",
    ref: "PB-2024-00289",
    date: "3 Dec 2024",
    destinataire: "AXA Patrimoine",
    valeur: "46 200 EUR",
    statut: "Certifie",
  },
  {
    id: 3,
    type: "Patrimoine",
    ref: "PB-2024-00234",
    date: "20 Oct 2024",
    destinataire: "Cabinet Rothschild & Cie",
    valeur: "45 800 EUR",
    statut: "Certifie",
  },
  {
    id: 4,
    type: "Succession",
    ref: "PB-2024-00198",
    date: "5 Sep 2024",
    destinataire: "Me Laurent",
    valeur: "44 100 EUR",
    statut: "Certifie",
  },
];

export default function ReportsPage() {
  const [selectedType, setSelectedType] = useState("succession");
  const [mode, setMode] = useState<"standard" | "notaire">("standard");

  const selectedReport = reportTypes.find((t) => t.id === selectedType);

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-5xl mx-auto space-y-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-slate hover:text-wine transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour au tableau de bord
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-charcoal">
                Rapports certifies
              </h2>
              <p className="text-slate text-sm mt-1">
                Generez un rapport de valorisation officiel, horodate et certifie
              </p>
            </div>
            {/* Mode toggle: Standard / Notaire */}
            <div className="flex gap-1 bg-surface-bg rounded-lg p-0.5 border border-surface-border">
              {(
                [
                  { key: "standard" as const, label: "Standard" },
                  { key: "notaire" as const, label: "Mode Notaire" },
                ] as const
              ).map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setMode(key)}
                  className={cn(
                    "px-4 py-1.5 text-xs font-medium rounded-md transition-all",
                    mode === key
                      ? "bg-wine text-white shadow-sm"
                      : "text-slate hover:text-charcoal"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Notaire mode banner */}
          {mode === "notaire" && (
            <Card className="p-5 border-wine/20 bg-wine/[0.03]">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 bg-wine rounded-lg flex items-center justify-center shrink-0">
                  <Scale className="w-5 h-5 text-white" />
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-charcoal mb-1">
                    Mode Dossier Succession
                  </h3>
                  <p className="text-xs text-slate leading-relaxed mb-3">
                    Ce mode genere un rapport specifiquement structure pour les besoins notariaux : valorisation detaillee par reference, methodologie citee, sources documentees, horodatage certifie. Le rapport est directement integrable dans un acte de succession ou de donation.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {["Conforme aux exigences legales", "Methodologie transparente", "Validite 6 mois", "Signature numerique"].map((item, i) => (
                      <div key={i} className="flex items-center gap-1.5 text-[10px] text-wine">
                        <Check className="w-3 h-3" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Notaire mode: additional fields */}
          {mode === "notaire" && (
            <Card className="p-6 border-surface-border bg-white">
              <div className="flex items-center gap-2 mb-4">
                <Briefcase className="w-4 h-4 text-wine" />
                <h3 className="text-sm font-semibold text-charcoal">
                  Informations du dossier
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate block mb-1.5">
                    Reference du dossier
                  </label>
                  <Input
                    placeholder="N° dossier succession"
                    className="border-surface-border"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate block mb-1.5">
                    Nom de l&apos;etude notariale
                  </label>
                  <div className="relative">
                    <Building className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
                    <Input
                      placeholder="Etude Me Martin & Associes"
                      className="pl-10 border-surface-border"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate block mb-1.5">
                    Nom du notaire
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
                    <Input
                      placeholder="Me Martin"
                      className="pl-10 border-surface-border"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate block mb-1.5">
                    Date de reference (deces / donation)
                  </label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
                    <Input
                      type="date"
                      className="pl-10 border-surface-border"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate block mb-1.5">
                    Nom du defunt / donateur
                  </label>
                  <Input
                    placeholder="Nom complet"
                    className="border-surface-border"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate block mb-1.5">
                    Telephone de l&apos;etude
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
                    <Input
                      placeholder="+33 1 XX XX XX XX"
                      className="pl-10 border-surface-border"
                    />
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Report type selection */}
          <Card className="p-6 border-surface-border bg-white">
            <h3 className="text-sm font-semibold text-charcoal mb-4">
              Type de rapport
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {reportTypes.map((type) => (
                <button
                  key={type.id}
                  onClick={() => setSelectedType(type.id)}
                  className={cn(
                    "p-4 rounded-xl border-2 text-left transition-all",
                    selectedType === type.id
                      ? "border-wine bg-wine/5"
                      : "border-surface-border hover:border-wine/20"
                  )}
                >
                  <div
                    className={cn(
                      "w-10 h-10 rounded-lg flex items-center justify-center mb-3",
                      selectedType === type.id
                        ? "bg-wine text-white"
                        : "bg-surface-bg text-charcoal"
                    )}
                  >
                    {type.icon}
                  </div>
                  <h4 className="font-semibold text-charcoal text-sm mb-1">
                    {type.label}
                  </h4>
                  <p className="text-xs text-slate leading-relaxed">{type.desc}</p>
                </button>
              ))}
            </div>
          </Card>

          {/* Recipient info (standard mode) */}
          {mode === "standard" && (
            <Card className="p-6 border-surface-border bg-white">
              <h3 className="text-sm font-semibold text-charcoal mb-4">
                Destinataire
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate block mb-1.5">
                    Nom du destinataire
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
                    <Input
                      placeholder="Me Martin, AXA Patrimoine..."
                      className="pl-10 border-surface-border"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate block mb-1.5">
                    Email (optionnel)
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
                    <Input
                      placeholder="notaire@cabinet.fr"
                      className="pl-10 border-surface-border"
                    />
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Preview & mentions */}
          <Card className="p-6 border-surface-border bg-white">
            <h3 className="text-sm font-semibold text-charcoal mb-4">
              Apercu du rapport
            </h3>

            {/* PDF preview */}
            <div className="bg-charcoal rounded-xl p-6 sm:p-8 mb-6">
              <div className="max-w-lg mx-auto space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-wine rounded-lg flex items-center justify-center">
                      <Wine className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <div className="text-white font-semibold text-sm">Prestige Bottles</div>
                      <div className="text-white/40 text-[10px] uppercase tracking-wider">Rapport de valorisation certifie</div>
                    </div>
                  </div>
                  <div className="text-right hidden sm:block">
                    <div className="text-white/40 text-[10px] uppercase tracking-wider">Reference</div>
                    <div className="text-white text-sm font-mono">PB-2025-00348</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <div className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Type</div>
                    <div className="text-white text-sm font-medium">{selectedReport?.label}</div>
                  </div>
                  <div>
                    <div className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Date</div>
                    <div className="text-white text-sm font-medium">{new Date().toLocaleDateString("fr-FR")}</div>
                  </div>
                  <div>
                    <div className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Confiance</div>
                    <div className="text-gold text-sm font-semibold">87/100</div>
                  </div>
                  <div>
                    <div className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Liquidite</div>
                    <div className="text-gold text-sm font-semibold">78/100</div>
                  </div>
                </div>

                <div className="border-t border-white/10 pt-4">
                  <div className="text-[10px] text-wine uppercase tracking-widest font-semibold mb-1">
                    Valorisation totale estimee
                  </div>
                  <div className="text-3xl font-bold text-white">48 750 EUR</div>
                  <div className="text-xs text-white/40 mt-1">326 bouteilles - 87 references - 12 regions</div>
                </div>

                <div className="border-t border-white/10 pt-4 space-y-2">
                  {["Chateau Margaux 2015", "Petrus 2010", "Romanee-Conti 2016"].map((name, i) => (
                    <div key={i} className="flex items-center justify-between text-xs">
                      <span className="text-white/60">{name}</span>
                      <span className="text-white font-mono font-medium">{[890, 3450, 12800][i]} EUR</span>
                    </div>
                  ))}
                  <div className="text-[10px] text-white/30 text-center pt-1">... et 84 autres references</div>
                </div>

                <div className="border-t border-white/10 pt-4 flex flex-wrap gap-3">
                  <div className="flex items-center gap-1.5 text-[10px] text-white/40">
                    <BadgeCheck className="w-3 h-3" />
                    <span>Horodatage certifie</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-white/40">
                    <BookOpen className="w-3 h-3" />
                    <span>Methodologie incluse</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-white/40">
                    <Database className="w-3 h-3" />
                    <span>Sources referenciees</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Selected report features */}
            <div className="bg-wine/5 rounded-xl p-4 border border-wine/10 mb-6">
              <h4 className="text-xs font-medium text-wine mb-3">
                Contenu du rapport {selectedReport?.label}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {selectedReport?.features.map((feature, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 text-xs text-charcoal/70"
                  >
                    <Check className="w-3 h-3 text-wine shrink-0" />
                    {feature}
                  </div>
                ))}
              </div>
            </div>

            {/* Legal mentions */}
            <div className="bg-surface-bg rounded-xl p-4 border border-surface-border mb-6">
              <h4 className="text-xs font-medium text-charcoal mb-2">
                Mentions legales incluses
              </h4>
              <ul className="space-y-1.5">
                {[
                  "Methodologie d'estimation basee sur le marche secondaire reel",
                  "Donnees issues de sources verifiees (encheres, negociants)",
                  "Score de confiance et score de liquidite par reference",
                  "Signature numerique certifiee et horodatage",
                  "Validite du rapport : 6 mois a compter de la date d'emission",
                ].map((item, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-xs text-charcoal/60"
                  >
                    <Check className="w-3 h-3 text-slate mt-0.5 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <Button
                variant="outline"
                className="border-surface-border text-charcoal w-full sm:w-auto"
              >
                <Eye className="w-4 h-4 mr-2" />
                Apercu complet
              </Button>
              <Button className="bg-wine hover:bg-wine-hover text-white font-semibold px-6 shadow-lg shadow-wine/20 w-full sm:w-auto">
                Generer rapport certifie
              </Button>
            </div>
          </Card>

          {/* Previous reports */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-charcoal">
                Historique des rapports
              </h3>
              <Badge className="bg-surface-bg text-slate border-surface-border text-xs">
                {previousReports.length} rapports
              </Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-border">
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Reference
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Type
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Date
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Destinataire
                    </th>
                    <th className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Valeur
                    </th>
                    <th className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Statut
                    </th>
                    <th className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {previousReports.map((report) => (
                    <tr
                      key={report.id}
                      className="hover:bg-surface-bg/50 transition-colors"
                    >
                      <td className="p-3 text-xs font-mono text-slate">
                        {report.ref}
                      </td>
                      <td className="p-3 text-sm font-medium text-charcoal">
                        {report.type}
                      </td>
                      <td className="p-3 text-sm text-slate">{report.date}</td>
                      <td className="p-3 text-sm text-slate">
                        {report.destinataire}
                      </td>
                      <td className="p-3 text-sm text-right font-mono font-medium text-charcoal">
                        {report.valeur}
                      </td>
                      <td className="p-3 text-center">
                        <Badge className="bg-green-50 text-green-700 border-green-200 text-xs">
                          {report.statut}
                        </Badge>
                      </td>
                      <td className="p-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-wine hover:text-wine-hover hover:bg-wine/5"
                        >
                          <Download className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
