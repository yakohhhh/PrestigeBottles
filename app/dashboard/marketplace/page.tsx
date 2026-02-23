"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  ShoppingCart,
  TrendingUp,
  Tag,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

const bottles = [
  {
    id: "chateau-margaux-2015",
    name: "Château Margaux 2015",
    appellation: "Margaux",
    prixConseille: 890,
    statut: "disponible" as const,
    commission: 44.5,
    scoreConfiance: 94,
  },
  {
    id: "dom-perignon-2012",
    name: "Dom Pérignon 2012",
    appellation: "Champagne",
    prixConseille: 220,
    statut: "en_vente" as const,
    commission: 11,
    scoreConfiance: 91,
  },
  {
    id: "petrus-2010",
    name: "Pétrus 2010",
    appellation: "Pomerol",
    prixConseille: 3450,
    statut: "vendue" as const,
    commission: 172.5,
    scoreConfiance: 96,
  },
  {
    id: "opus-one-2018",
    name: "Opus One 2018",
    appellation: "Napa Valley",
    prixConseille: 420,
    statut: "disponible" as const,
    commission: 21,
    scoreConfiance: 92,
  },
  {
    id: "sassicaia-2017",
    name: "Sassicaia 2017",
    appellation: "Bolgheri",
    prixConseille: 280,
    statut: "en_attente" as const,
    commission: 14,
    scoreConfiance: 88,
  },
  {
    id: "romanee-conti-2016",
    name: "Romanée-Conti 2016",
    appellation: "Vosne-Romanée",
    prixConseille: 12800,
    statut: "disponible" as const,
    commission: 640,
    scoreConfiance: 89,
  },
];

const statusConfig = {
  disponible: {
    label: "Disponible",
    className: "bg-green-50 text-green-700 border-green-200",
  },
  en_vente: {
    label: "En vente",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  vendue: {
    label: "Vendue",
    className: "bg-slate/10 text-slate border-slate/20",
  },
  en_attente: {
    label: "En attente",
    className: "bg-amber-50 text-amber-700 border-amber-200",
  },
};

export default function MarketplacePage() {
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

          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-charcoal">Marketplace</h2>
              <p className="text-slate text-sm mt-1">
                Mettez en vente vos bouteilles au prix conseillé par le marché
              </p>
            </div>
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-gold/10 border border-gold/20 rounded-full">
              <Tag className="w-4 h-4 text-gold" />
              <span className="text-xs font-medium text-charcoal">
                Commission plateforme : 5 %
              </span>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-4 border-surface-border bg-white">
              <p className="text-xs text-slate mb-1">
                Bouteilles éligibles à la vente
              </p>
              <span className="text-2xl font-bold text-charcoal">4</span>
            </Card>
            <Card className="p-4 border-surface-border bg-white">
              <p className="text-xs text-slate mb-1">En vente actuellement</p>
              <span className="text-2xl font-bold text-charcoal">1</span>
            </Card>
            <Card className="p-4 border-surface-border bg-white">
              <p className="text-xs text-slate mb-1">Vendues ce mois</p>
              <span className="text-2xl font-bold text-green-600">1</span>
            </Card>
          </div>

          {/* Bottles list */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-border">
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Bouteille
                    </th>
                    <th className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Prix conseillé
                    </th>
                    <th className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Commission (5%)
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
                  {bottles.map((bottle) => {
                    const status = statusConfig[bottle.statut];
                    return (
                      <tr
                        key={bottle.id}
                        className="hover:bg-surface-bg/50 transition-colors"
                      >
                        <td className="p-3">
                          <div>
                            <span className="font-medium text-charcoal text-sm">
                              {bottle.name}
                            </span>
                            <p className="text-xs text-slate">
                              {bottle.appellation}
                            </p>
                          </div>
                        </td>
                        <td className="p-3 text-right">
                          <span className="text-sm font-bold text-charcoal font-mono">
                            {bottle.prixConseille.toLocaleString("fr-FR")} €
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <span className="text-sm text-slate font-mono">
                            {bottle.commission.toLocaleString("fr-FR")} €
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <Badge
                            className={cn("text-xs", status.className)}
                          >
                            {status.label}
                          </Badge>
                        </td>
                        <td className="p-3 text-center">
                          {bottle.statut === "disponible" ? (
                            <Button
                              size="sm"
                              className="bg-wine hover:bg-wine-hover text-white text-xs rounded-full px-4"
                            >
                              <ShoppingCart className="w-3.5 h-3.5 mr-1" />
                              Mettre en vente
                            </Button>
                          ) : (
                            <Link href={`/dashboard/bottle/${bottle.id}`}>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-wine hover:text-wine-hover hover:bg-wine/5"
                              >
                                <Eye className="w-4 h-4" />
                              </Button>
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
