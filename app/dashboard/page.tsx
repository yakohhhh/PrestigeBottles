"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import {
  TrendingUp,
  Wine,
  FileDown,
  Search,
  Bell,
  ChevronDown,
  Eye,
  Shield,
  Package,
  Hash,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

const valuationData6m = [
  { month: "Sep", value: 44200 },
  { month: "Oct", value: 44800 },
  { month: "Nov", value: 45100 },
  { month: "Déc", value: 45900 },
  { month: "Jan", value: 47200 },
  { month: "Fév", value: 48750 },
];

const valuationData12m = [
  { month: "Mar", value: 42100 },
  { month: "Avr", value: 42500 },
  { month: "Mai", value: 42800 },
  { month: "Jun", value: 43200 },
  { month: "Jul", value: 43600 },
  { month: "Aoû", value: 43900 },
  { month: "Sep", value: 44200 },
  { month: "Oct", value: 44800 },
  { month: "Nov", value: 45100 },
  { month: "Déc", value: 45900 },
  { month: "Jan", value: 47200 },
  { month: "Fév", value: 48750 },
];

const valuationData5y = [
  { month: "2021", value: 32000 },
  { month: "2022", value: 35500 },
  { month: "2023", value: 39200 },
  { month: "2024", value: 43800 },
  { month: "2025", value: 48750 },
];

const portfolioData = [
  { name: "Bordeaux", value: 45, color: "#7A1E2C" },
  { name: "Bourgogne", value: 25, color: "#C9A86A" },
  { name: "Champagne", value: 15, color: "#6F7D4E" },
  { name: "Vallée du Rhône", value: 10, color: "#B23A48" },
  { name: "Autres", value: 5, color: "#9CA3AF" },
];

const topBottles = [
  {
    id: "chateau-margaux-2015",
    name: "Château Margaux",
    appellation: "Margaux",
    millesime: 2015,
    valeur: 890,
    scoreConfiance: 94,
  },
  {
    id: "dom-perignon-2012",
    name: "Dom Pérignon",
    appellation: "Champagne",
    millesime: 2012,
    valeur: 220,
    scoreConfiance: 91,
  },
  {
    id: "petrus-2010",
    name: "Pétrus",
    appellation: "Pomerol",
    millesime: 2010,
    valeur: 3450,
    scoreConfiance: 96,
  },
  {
    id: "romanee-conti-2016",
    name: "Romanée-Conti",
    appellation: "Vosne-Romanée",
    millesime: 2016,
    valeur: 12800,
    scoreConfiance: 89,
  },
  {
    id: "opus-one-2018",
    name: "Opus One",
    appellation: "Napa Valley",
    millesime: 2018,
    valeur: 420,
    scoreConfiance: 92,
  },
  {
    id: "sassicaia-2017",
    name: "Sassicaia",
    appellation: "Bolgheri",
    millesime: 2017,
    valeur: 280,
    scoreConfiance: 88,
  },
];

function ScoreBar({ score }: { score: number }) {
  const color =
    score >= 90
      ? "bg-green-500"
      : score >= 80
      ? "bg-gold"
      : score >= 70
      ? "bg-amber-500"
      : "bg-red-500";

  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 bg-surface-bg rounded-full overflow-hidden">
        <div
          className={cn("h-full rounded-full", color)}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className="text-xs font-mono font-medium text-charcoal">
        {score}/100
      </span>
    </div>
  );
}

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

export default function Dashboard() {
  const [timeRange, setTimeRange] = useState<"6m" | "1a" | "5a">("1a");

  const chartData =
    timeRange === "6m"
      ? valuationData6m
      : timeRange === "1a"
      ? valuationData12m
      : valuationData5y;

  return (
    <div className="flex flex-col overflow-hidden h-full">
      {/* Header */}
      <header className="bg-white border-b border-surface-border p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="relative hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
              <Input
                placeholder="Rechercher une bouteille..."
                className="pl-10 w-72 border-surface-border"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-wine/5 border border-wine/15 rounded-full">
              <Shield className="w-4 h-4 text-wine" />
              <span className="text-xs font-medium text-wine">
                Score global : 87/100
              </span>
            </div>

            <Link href="/dashboard/reports">
              <Button
                size="sm"
                className="bg-wine hover:bg-wine-hover text-white rounded-full text-xs font-medium px-4 shadow-sm"
              >
                <FileDown className="w-3.5 h-3.5 mr-1.5" />
                Exporter PDF certifié
              </Button>
            </Link>

            <Button variant="ghost" size="icon" className="relative">
              <Bell size={18} className="text-slate" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-wine rounded-full" />
            </Button>

            <Button
              variant="ghost"
              className="hidden sm:flex items-center gap-2"
            >
              <Avatar className="w-8 h-8">
                <AvatarFallback className="bg-wine text-white text-xs font-semibold">
                  JD
                </AvatarFallback>
              </Avatar>
              <span className="text-sm font-medium text-charcoal">
                Jean Dupont
              </span>
              <ChevronDown size={14} className="text-slate" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-7xl mx-auto space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-charcoal">
              Tableau de bord
            </h2>
            <p className="text-slate text-sm mt-1">
              Vue d&apos;ensemble de la valorisation de votre cave
            </p>
          </div>

          {/* Bloc 1 - Valorisation globale */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-col lg:flex-row gap-6">
              <div className="lg:w-1/3 space-y-6">
                <div>
                  <p className="text-xs text-slate uppercase tracking-wider font-medium mb-1">
                    Valeur estimée totale
                  </p>
                  <span className="text-4xl font-bold text-charcoal font-mono">
                    48 750 €
                  </span>
                  <div className="flex items-center gap-1.5 mt-2">
                    <TrendingUp className="w-4 h-4 text-green-600" />
                    <span className="text-sm font-medium text-green-600">
                      +6,4 %
                    </span>
                    <span className="text-xs text-slate">sur 12 mois</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3 bg-surface-bg rounded-xl border border-surface-border">
                    <div className="flex items-center gap-2 mb-1">
                      <Wine className="w-4 h-4 text-wine" />
                      <span className="text-xs text-slate">Bouteilles</span>
                    </div>
                    <span className="text-xl font-bold text-charcoal">326</span>
                  </div>
                  <div className="p-3 bg-surface-bg rounded-xl border border-surface-border">
                    <div className="flex items-center gap-2 mb-1">
                      <Hash className="w-4 h-4 text-gold" />
                      <span className="text-xs text-slate">Références</span>
                    </div>
                    <span className="text-xl font-bold text-charcoal">87</span>
                  </div>
                </div>
              </div>

              <div className="lg:w-2/3">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold text-charcoal">
                    Évolution de la valeur
                  </h3>
                  <div className="flex gap-1 bg-surface-bg rounded-lg p-0.5 border border-surface-border">
                    {(
                      [
                        { key: "6m", label: "6 mois" },
                        { key: "1a", label: "1 an" },
                        { key: "5a", label: "5 ans" },
                      ] as const
                    ).map(({ key, label }) => (
                      <button
                        key={key}
                        onClick={() => setTimeRange(key)}
                        className={cn(
                          "px-3 py-1 text-xs font-medium rounded-md transition-all",
                          timeRange === key
                            ? "bg-wine text-white shadow-sm"
                            : "text-slate hover:text-charcoal"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient
                        id="colorValue"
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
                      dataKey="month"
                      tick={{ fontSize: 11, fill: "#6B7280" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#6B7280" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#7A1E2C"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorValue)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Bloc 2 - Répartition */}
            <Card className="p-6 border-surface-border bg-white">
              <h3 className="text-sm font-semibold text-charcoal mb-4">
                Répartition du portefeuille
              </h3>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={portfolioData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {portfolioData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Legend
                    verticalAlign="bottom"
                    height={36}
                    formatter={(value: string) => (
                      <span className="text-xs text-charcoal">{value}</span>
                    )}
                  />
                  <Tooltip
                    formatter={(value) => [`${value} %`, "Part"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </Card>

            {/* Activité récente */}
            <Card className="p-6 border-surface-border bg-white lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-charcoal">
                  Activité récente
                </h3>
                <Badge className="bg-wine/5 text-wine border-wine/15 text-xs">
                  Temps réel
                </Badge>
              </div>
              <div className="space-y-3">
                {[
                  {
                    type: "hausse",
                    label: "Château Margaux 2015",
                    detail: "+5 % sur le marché secondaire",
                    amount: "+240 €",
                    time: "Il y a 2 min",
                  },
                  {
                    type: "ajout",
                    label: "Sassicaia 2018",
                    detail: "Ajoutée à la cave",
                    amount: "380 €",
                    time: "Il y a 5 min",
                  },
                  {
                    type: "valorisation",
                    label: "Pétrus 2010",
                    detail: "Réévaluation automatique",
                    amount: "+1 200 €",
                    time: "Il y a 10 min",
                  },
                  {
                    type: "alerte",
                    label: "Indice Bourgogne",
                    detail: "+2,3 % cette semaine",
                    amount: "",
                    time: "Il y a 15 min",
                  },
                ].map((activity, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 p-3 rounded-xl hover:bg-surface-bg transition-colors"
                  >
                    <div
                      className={cn(
                        "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                        activity.type === "hausse" && "bg-green-50",
                        activity.type === "ajout" && "bg-wine/5",
                        activity.type === "valorisation" && "bg-gold/10",
                        activity.type === "alerte" && "bg-blue-50"
                      )}
                    >
                      {activity.type === "hausse" && (
                        <TrendingUp className="w-4 h-4 text-green-600" />
                      )}
                      {activity.type === "ajout" && (
                        <Wine className="w-4 h-4 text-wine" />
                      )}
                      {activity.type === "valorisation" && (
                        <Package className="w-4 h-4 text-gold" />
                      )}
                      {activity.type === "alerte" && (
                        <TrendingUp className="w-4 h-4 text-blue-600" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-charcoal truncate">
                        {activity.label}
                      </p>
                      <p className="text-xs text-slate">{activity.detail}</p>
                    </div>
                    <div className="text-right shrink-0">
                      {activity.amount && (
                        <p className="text-sm font-semibold text-green-600">
                          {activity.amount}
                        </p>
                      )}
                      <p className="text-xs text-slate">{activity.time}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Bloc 3 - Top bouteilles */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">
                  Top bouteilles valorisées
                </h3>
                <p className="text-xs text-slate mt-1">
                  Classement par valeur unitaire estimée
                </p>
              </div>
              <Badge className="bg-surface-bg text-slate border-surface-border text-xs">
                Données marché secondaire
              </Badge>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-border">
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Vin
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Appellation
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Millésime
                    </th>
                    <th className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Valeur unitaire
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Score confiance
                    </th>
                    <th className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Détail
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {topBottles.map((bottle) => (
                    <tr
                      key={bottle.id}
                      className="hover:bg-surface-bg/50 transition-colors"
                    >
                      <td className="p-3">
                        <span className="font-medium text-charcoal text-sm">
                          {bottle.name}
                        </span>
                      </td>
                      <td className="p-3 text-sm text-slate">
                        {bottle.appellation}
                      </td>
                      <td className="p-3 text-sm text-charcoal font-mono">
                        {bottle.millesime}
                      </td>
                      <td className="p-3 text-right">
                        <span className="text-sm font-bold text-charcoal font-mono">
                          {bottle.valeur.toLocaleString("fr-FR")} €
                        </span>
                      </td>
                      <td className="p-3">
                        <ScoreBar score={bottle.scoreConfiance} />
                      </td>
                      <td className="p-3 text-center">
                        <Link href={`/dashboard/bottle/${bottle.id}`}>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-wine hover:text-wine-hover hover:bg-wine/5"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                        </Link>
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
