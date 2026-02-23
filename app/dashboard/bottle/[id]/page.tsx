"use client";

import React from "react";
import { cn } from "@/lib/utils";
import {
  TrendingUp,
  TrendingDown,
  ArrowLeft,
  Shield,
  BarChart3,
  ExternalLink,
  Droplets,
  Calendar,
  Hash,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const priceHistory = [
  { date: "Jan 23", price: 780 },
  { date: "Avr 23", price: 810 },
  { date: "Jul 23", price: 795 },
  { date: "Oct 23", price: 830 },
  { date: "Jan 24", price: 850 },
  { date: "Avr 24", price: 840 },
  { date: "Jul 24", price: 860 },
  { date: "Oct 24", price: 875 },
  { date: "Jan 25", price: 890 },
];

const auctionHistory = [
  {
    date: "12 Jan 2025",
    maison: "Christie's",
    prix: 920,
    lieu: "Londres",
  },
  {
    date: "3 Nov 2024",
    maison: "Sotheby's",
    prix: 885,
    lieu: "Paris",
  },
  {
    date: "18 Sep 2024",
    maison: "iDealwine",
    prix: 870,
    lieu: "En ligne",
  },
  {
    date: "5 Jun 2024",
    maison: "Acker Merrall",
    prix: 855,
    lieu: "New York",
  },
  {
    date: "22 Mar 2024",
    maison: "Baghera Wines",
    prix: 840,
    lieu: "Genève",
  },
];

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
}) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white border border-surface-border rounded-lg p-3 shadow-lg">
        <p className="text-xs text-slate mb-1">{label}</p>
        <p className="text-sm font-bold text-charcoal">
          {payload[0].value.toLocaleString("fr-FR")} €
        </p>
      </div>
    );
  }
  return null;
}

export default function BottleDetailPage() {
  return (
    <div className="flex flex-col overflow-hidden h-full">
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Back nav */}
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-slate hover:text-wine transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour au tableau de bord
          </Link>

          {/* Header */}
          <div className="flex flex-col md:flex-row gap-6">
            {/* Bottle image placeholder */}
            <div className="w-full md:w-48 h-64 bg-linear-to-b from-wine/5 to-wine/10 rounded-2xl border border-surface-border flex items-center justify-center shrink-0">
              <div className="text-center">
                <div className="w-12 h-32 mx-auto bg-wine/20 rounded-full mb-2" />
                <p className="text-xs text-slate">Photo bouteille</p>
              </div>
            </div>

            {/* Details */}
            <div className="flex-1 space-y-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-2xl font-bold text-charcoal">
                    Château Margaux
                  </h1>
                  <Badge className="bg-wine/5 text-wine border-wine/15 text-xs">
                    Premier Grand Cru Classé
                  </Badge>
                </div>
                <p className="text-slate text-sm">
                  Margaux · Bordeaux · Millésime 2015
                </p>
              </div>

              {/* Estimation */}
              <Card className="p-5 border-surface-border bg-white">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <p className="text-xs text-slate uppercase tracking-wider font-medium mb-1">
                      Estimation liquidation
                    </p>
                    <span className="text-3xl font-bold text-charcoal font-mono">
                      890 €
                    </span>
                    <div className="flex items-center gap-1.5 mt-1">
                      <TrendingUp className="w-3.5 h-3.5 text-green-600" />
                      <span className="text-xs font-medium text-green-600">
                        +7,2 %
                      </span>
                      <span className="text-xs text-slate">12 mois</span>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-slate uppercase tracking-wider font-medium mb-1">
                      Fourchette estimée
                    </p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold text-charcoal font-mono">
                        820 €
                      </span>
                      <span className="text-slate text-sm">—</span>
                      <span className="text-lg font-bold text-charcoal font-mono">
                        960 €
                      </span>
                    </div>
                    <p className="text-xs text-slate mt-1">
                      Basé sur 47 transactions observées
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate uppercase tracking-wider font-medium mb-1">
                      Indice de liquidité
                    </p>
                    <div className="flex items-center gap-2">
                      <Droplets className="w-5 h-5 text-green-600" />
                      <span className="text-lg font-bold text-green-600">
                        Élevé
                      </span>
                    </div>
                    <p className="text-xs text-slate mt-1">
                      Forte demande sur le marché secondaire
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Price chart */}
            <Card className="p-6 border-surface-border bg-white lg:col-span-2">
              <h3 className="text-sm font-semibold text-charcoal mb-4">
                Évolution du prix
              </h3>
              <ResponsiveContainer width="100%" height={250}>
                <AreaChart data={priceHistory}>
                  <defs>
                    <linearGradient
                      id="colorPrice"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#7A1E2C"
                        stopOpacity={0.15}
                      />
                      <stop
                        offset="95%"
                        stopColor="#7A1E2C"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E0DDD9"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "#6B7280" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#6B7280" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v} €`}
                    domain={["dataMin - 50", "dataMax + 50"]}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="price"
                    stroke="#7A1E2C"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorPrice)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </Card>

            {/* Confidence score detail */}
            <Card className="p-6 border-surface-border bg-white">
              <div className="flex items-center gap-2 mb-4">
                <Shield className="w-4 h-4 text-wine" />
                <h3 className="text-sm font-semibold text-charcoal">
                  Score de confiance
                </h3>
              </div>

              <div className="text-center mb-6">
                <div className="w-20 h-20 mx-auto rounded-full border-4 border-green-500 flex items-center justify-center mb-2">
                  <span className="text-2xl font-bold text-charcoal">94</span>
                </div>
                <p className="text-xs text-slate">sur 100</p>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate">Transactions observées</span>
                    <span className="font-medium text-charcoal">47</span>
                  </div>
                  <div className="w-full h-1.5 bg-surface-bg rounded-full">
                    <div
                      className="h-full bg-green-500 rounded-full"
                      style={{ width: "94%" }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate">Sources de données</span>
                    <span className="font-medium text-charcoal">
                      6 sources
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-surface-bg rounded-full">
                    <div
                      className="h-full bg-gold rounded-full"
                      style={{ width: "85%" }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate">Fiabilité statistique</span>
                    <span className="font-medium text-charcoal">Haute</span>
                  </div>
                  <div className="w-full h-1.5 bg-surface-bg rounded-full">
                    <div
                      className="h-full bg-wine rounded-full"
                      style={{ width: "92%" }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-surface-border">
                <p className="text-xs text-slate leading-relaxed">
                  Sources : Liv-ex, Wine-Searcher, Christie&apos;s,
                  Sotheby&apos;s, iDealwine, Baghera
                </p>
              </div>
            </Card>
          </div>

          {/* Auction history */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-charcoal">
                Historique des ventes aux enchères
              </h3>
              <Badge className="bg-surface-bg text-slate border-surface-border text-xs">
                5 dernières ventes
              </Badge>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-border">
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Date
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Maison de vente
                    </th>
                    <th className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Prix réalisé
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Lieu
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {auctionHistory.map((auction, i) => (
                    <tr
                      key={i}
                      className="hover:bg-surface-bg/50 transition-colors"
                    >
                      <td className="p-3 text-sm text-charcoal">
                        {auction.date}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-charcoal">
                            {auction.maison}
                          </span>
                          <ExternalLink className="w-3 h-3 text-slate" />
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        <span className="text-sm font-bold text-charcoal font-mono">
                          {auction.prix.toLocaleString("fr-FR")} €
                        </span>
                      </td>
                      <td className="p-3 text-sm text-slate">{auction.lieu}</td>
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
