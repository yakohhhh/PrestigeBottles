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
    desc: "Rapport de valorisation pour succession notariale",
    icon: "S",
  },
  {
    id: "assurance",
    label: "Assurance",
    desc: "Attestation de valeur pour couverture assurantielle",
    icon: "A",
  },
  {
    id: "investissement",
    label: "Investissement",
    desc: "Rapport d'analyse patrimoniale et perspectives",
    icon: "I",
  },
];

const previousReports = [
  {
    id: 1,
    type: "Succession",
    date: "15 Jan 2025",
    destinataire: "Me Dupont",
    statut: "Certifié",
  },
  {
    id: 2,
    type: "Assurance",
    date: "3 Déc 2024",
    destinataire: "AXA Patrimoine",
    statut: "Certifié",
  },
  {
    id: 3,
    type: "Investissement",
    date: "20 Oct 2024",
    destinataire: "—",
    statut: "Certifié",
  },
];

export default function ReportsPage() {
  const [selectedType, setSelectedType] = useState("succession");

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
              Génération de rapport PDF certifié
            </h2>
            <p className="text-slate text-sm mt-1">
              Créez un rapport de valorisation officiel pour un contexte juridique ou patrimonial
            </p>
          </div>

          {/* Report type selection */}
          <Card className="p-6 border-surface-border bg-white">
            <h3 className="text-sm font-semibold text-charcoal mb-4">
              Type de rapport
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                      "w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm mb-3",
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
                  <p className="text-xs text-slate">{type.desc}</p>
                </button>
              ))}
            </div>
          </Card>

          {/* Recipient info */}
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

          {/* Preview & mentions */}
          <Card className="p-6 border-surface-border bg-white">
            <h3 className="text-sm font-semibold text-charcoal mb-4">
              Aperçu du rapport
            </h3>

            {/* Fake PDF preview */}
            <div className="bg-surface-bg rounded-xl border border-surface-border p-8 mb-6">
              <div className="max-w-md mx-auto space-y-4">
                <div className="text-center">
                  <div className="w-10 h-10 mx-auto bg-wine rounded-lg flex items-center justify-center mb-3">
                    <FileText className="w-5 h-5 text-white" />
                  </div>
                  <h4 className="font-bold text-charcoal text-lg">
                    Rapport de Valorisation
                  </h4>
                  <p className="text-xs text-slate">{reportTypes.find(t => t.id === selectedType)?.label}</p>
                </div>
                <div className="border-t border-surface-border pt-4 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate">Valeur estimée totale</span>
                    <span className="font-bold text-charcoal">48 750 €</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate">Nombre de bouteilles</span>
                    <span className="font-bold text-charcoal">326</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate">Score de confiance</span>
                    <span className="font-bold text-wine">87/100</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate">Date du rapport</span>
                    <span className="font-bold text-charcoal">
                      {new Date().toLocaleDateString("fr-FR")}
                    </span>
                  </div>
                </div>
                <div className="border-t border-surface-border pt-4">
                  <div className="flex items-center gap-2 text-xs text-slate">
                    <Shield className="w-3.5 h-3.5 text-wine" />
                    <span>Signé numériquement · Prestige Bottles SAS</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Legal mentions */}
            <div className="bg-wine/5 rounded-xl p-4 border border-wine/10 mb-6">
              <h4 className="text-xs font-medium text-wine mb-2">
                Mentions légales incluses
              </h4>
              <ul className="space-y-1.5">
                {[
                  "Méthodologie d'estimation basée sur le marché secondaire réel",
                  "Données issues de sources vérifiées (enchères, négociants)",
                  "Score de confiance calculé par bouteille",
                  "Signature numérique certifiée",
                  "Validité du rapport : 6 mois à compter de la date d'émission",
                ].map((item, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-xs text-charcoal/70"
                  >
                    <Check className="w-3 h-3 text-wine mt-0.5 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-between">
              <Button
                variant="outline"
                className="border-surface-border text-charcoal"
              >
                <Eye className="w-4 h-4 mr-2" />
                Aperçu complet
              </Button>
              <Button className="bg-wine hover:bg-wine-hover text-white font-bold px-6 shadow-lg shadow-wine/20">
                Générer rapport certifié — 29 €
              </Button>
            </div>
          </Card>

          {/* Previous reports */}
          <Card className="p-6 border-surface-border bg-white">
            <h3 className="text-sm font-semibold text-charcoal mb-4">
              Historique des rapports
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-border">
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Type
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Date
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Destinataire
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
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
                      <td className="p-3 text-sm font-medium text-charcoal">
                        {report.type}
                      </td>
                      <td className="p-3 text-sm text-slate">{report.date}</td>
                      <td className="p-3 text-sm text-slate">
                        {report.destinataire}
                      </td>
                      <td className="p-3">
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
