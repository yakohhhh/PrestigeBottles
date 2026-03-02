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
  BarChart3,
  Droplets,
  RefreshCw,
  Lock,
  Clock,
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

/* ------------------------------------------------------------------ */
/*  DATA                                                               */
/* ------------------------------------------------------------------ */

const valuationData6m = [
  { month: "Sep", value: 44200 },
  { month: "Oct", value: 44800 },
  { month: "Nov", value: 45100 },
  { month: "Dec", value: 45900 },
  { month: "Jan", value: 47200 },
  { month: "Fev", value: 48750 },
];

const valuationData12m = [
  { month: "Mar", value: 42100 },
  { month: "Avr", value: 42500 },
  { month: "Mai", value: 42800 },
  { month: "Jun", value: 43200 },
  { month: "Jul", value: 43600 },
  { month: "Aou", value: 43900 },
  { month: "Sep", value: 44200 },
  { month: "Oct", value: 44800 },
  { month: "Nov", value: 45100 },
  { month: "Dec", value: 45900 },
  { month: "Jan", value: 47200 },
  { month: "Fev", value: 48750 },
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
  { name: "Vallee du Rhone", value: 10, color: "#B23A48" },
  { name: "Autres", value: 5, color: "#9CA3AF" },
];

const topBottles = [
  {
    id: "chateau-margaux-2015",
    name: "Chateau Margaux",
    appellation: "Margaux",
    millesime: 2015,
    valeur: 890,
    scoreConfiance: 94,
    scoreLiquidite: 91,
  },
  {
    id: "dom-perignon-2012",
    name: "Dom Perignon",
    appellation: "Champagne",
    millesime: 2012,
    valeur: 220,
    scoreConfiance: 91,
    scoreLiquidite: 85,
  },
  {
    id: "petrus-2010",
    name: "Petrus",
    appellation: "Pomerol",
    millesime: 2010,
    valeur: 3450,
    scoreConfiance: 96,
    scoreLiquidite: 93,
  },
  {
    id: "romanee-conti-2016",
    name: "Romanee-Conti",
    appellation: "Vosne-Romanee",
    millesime: 2016,
    valeur: 12800,
    scoreConfiance: 89,
    scoreLiquidite: 72,
  },
  {
    id: "opus-one-2018",
    name: "Opus One",
    appellation: "Napa Valley",
    millesime: 2018,
    valeur: 420,
    scoreConfiance: 92,
    scoreLiquidite: 78,
  },
];

const activityFeed = [
  {
    type: "hausse" as const,
    label: "Chateau Margaux 2015",
    detail: "+5 % sur le marche secondaire",
    amount: "+240 EUR",
    time: "Il y a 2 min",
  },
  {
    type: "ajout" as const,
    label: "Sassicaia 2018",
    detail: "Ajoutee a la cave",
    amount: "380 EUR",
    time: "Il y a 5 min",
  },
  {
    type: "valorisation" as const,
    label: "Petrus 2010",
    detail: "Reevaluation automatique",
    amount: "+1 200 EUR",
    time: "Il y a 10 min",
  },
  {
    type: "alerte" as const,
    label: "Indice Bourgogne",
    detail: "+2,3 % cette semaine",
    amount: "",
    time: "Il y a 15 min",
  },
];

/* ------------------------------------------------------------------ */
/*  SUB-COMPONENTS                                                     */
/* ------------------------------------------------------------------ */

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
          className={cn("h-full rounded-full transition-all", color)}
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
        <p className="text-sm font-bold text-charcoal font-mono">
          {payload[0].value.toLocaleString("fr-FR")} EUR
        </p>
      </div>
    );
  }
  return null;
}

/* ------------------------------------------------------------------ */
/*  KPI CARD                                                           */
/* ------------------------------------------------------------------ */

interface KpiCardProps {
  label: string;
  value: string;
  trend?: string;
  trendLabel?: string;
  icon: React.ReactNode;
  mono?: boolean;
}

function KpiCard({ label, value, trend, trendLabel, icon, mono = true }: KpiCardProps) {
  return (
    <Card className="p-5 border-surface-border bg-white hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-3">
        <p className="text-xs text-slate uppercase tracking-wider font-medium">
          {label}
        </p>
        <div className="w-8 h-8 rounded-lg bg-surface-bg border border-surface-border flex items-center justify-center">
          {icon}
        </div>
      </div>
      <p
        className={cn(
          "text-3xl font-bold text-charcoal",
          mono && "font-mono"
        )}
      >
        {value}
      </p>
      {trend && (
        <div className="flex items-center gap-1.5 mt-2">
          <TrendingUp className="w-3.5 h-3.5 text-green-600" />
          <span className="text-sm font-medium text-green-600">{trend}</span>
          {trendLabel && (
            <span className="text-xs text-slate">{trendLabel}</span>
          )}
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/*  MAIN DASHBOARD                                                     */
/* ------------------------------------------------------------------ */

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
      {/* ── Header ─────────────────────────────────────────────────── */}
      <header className="bg-white border-b border-surface-border px-6 py-3">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          {/* Left -- search */}
          <div className="flex items-center gap-4">
            <div className="relative hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate" />
              <Input
                placeholder="Rechercher une bouteille..."
                className="pl-10 w-72 border-surface-border bg-surface-bg/50 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Right -- actions */}
          <div className="flex items-center gap-3">
            {/* Global score pill */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-wine/5 border border-wine/15 rounded-full">
              <Shield className="w-4 h-4 text-wine" />
              <span className="text-xs font-semibold text-wine font-mono">
                Score global : 87/100
              </span>
            </div>

            {/* Export button */}
            <Link href="/dashboard/reports">
              <Button
                size="sm"
                className="bg-wine hover:bg-wine-hover text-white rounded-full text-xs font-medium px-4 shadow-sm"
              >
                <FileDown className="w-3.5 h-3.5 mr-1.5" />
                Exporter PDF
              </Button>
            </Link>

            {/* Notifications */}
            <Button variant="ghost" size="icon" className="relative">
              <Bell size={18} className="text-slate" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-wine rounded-full animate-pulse" />
            </Button>

            {/* User avatar */}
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

      {/* ── Main content ───────────────────────────────────────────── */}
      <main className="flex-1 overflow-y-auto p-6 bg-surface-bg">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Title */}
          <div>
            <h1 className="text-2xl font-bold text-charcoal tracking-tight">
              Tableau de bord
            </h1>
            <p className="text-slate text-sm mt-1">
              Vue d&apos;ensemble de la valorisation de votre cave
            </p>
          </div>

          {/* ── KPI Row ──────────────────────────────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Valeur totale"
              value="48 750 EUR"
              trend="+6,4 %"
              trendLabel="sur 12 mois"
              icon={<TrendingUp className="w-4 h-4 text-wine" />}
            />
            <KpiCard
              label="Bouteilles"
              value="326"
              icon={<Wine className="w-4 h-4 text-wine" />}
            />
            <KpiCard
              label="Score Confiance moyen"
              value="87/100"
              icon={<Shield className="w-4 h-4 text-gold" />}
            />
            <KpiCard
              label="Score Liquidite moyen"
              value="78/100"
              icon={<Droplets className="w-4 h-4 text-gold" />}
            />
          </div>

          {/* ── Valuation Chart (full width) ─────────────────────── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-3">
              <div>
                <h2 className="text-sm font-semibold text-charcoal">
                  Evolution de la valorisation
                </h2>
                <p className="text-xs text-slate mt-0.5">
                  Valeur estimee de votre portefeuille dans le temps
                </p>
              </div>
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
                      "px-3 py-1.5 text-xs font-medium rounded-md transition-all",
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

            <ResponsiveContainer width="100%" height={280}>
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
                      stopOpacity={0.2}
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
                  width={40}
                />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#7A1E2C"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorValue)"
                  dot={false}
                  activeDot={{
                    r: 5,
                    fill: "#7A1E2C",
                    stroke: "#fff",
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          {/* ── Portfolio distribution + Activity feed ────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Pie chart -- 1/3 */}
            <Card className="p-6 border-surface-border bg-white">
              <h3 className="text-sm font-semibold text-charcoal mb-1">
                Repartition du portefeuille
              </h3>
              <p className="text-xs text-slate mb-4">Par region viticole</p>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={portfolioData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                    strokeWidth={0}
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
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #E0DDD9",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </Card>

            {/* Activity feed -- 2/3 */}
            <Card className="p-6 border-surface-border bg-white lg:col-span-2">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-sm font-semibold text-charcoal">
                    Activite recente
                  </h3>
                  <p className="text-xs text-slate mt-0.5">
                    Derniers mouvements et alertes
                  </p>
                </div>
                <Badge className="bg-green-50 text-green-700 border-green-200 text-xs gap-1.5">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                  </span>
                  Temps reel
                </Badge>
              </div>

              <div className="space-y-2">
                {activityFeed.map((activity, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 p-3 rounded-xl hover:bg-surface-bg transition-colors group"
                  >
                    <div
                      className={cn(
                        "w-9 h-9 rounded-full flex items-center justify-center shrink-0",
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
                        <BarChart3 className="w-4 h-4 text-gold" />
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
                        <p
                          className={cn(
                            "text-sm font-semibold font-mono",
                            activity.amount.startsWith("+")
                              ? "text-green-600"
                              : "text-charcoal"
                          )}
                        >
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

          {/* ── Top 5 Bottles Table ───────────────────────────────── */}
          <Card className="p-6 border-surface-border bg-white">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">
                  Top 5 bouteilles valorisees
                </h3>
                <p className="text-xs text-slate mt-1">
                  Classement par valeur unitaire estimee
                </p>
              </div>
              <Badge className="bg-surface-bg text-slate border-surface-border text-xs">
                Donnees marche secondaire
              </Badge>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-surface-border">
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Vin
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider hidden sm:table-cell">
                      Appellation
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Millesime
                    </th>
                    <th className="text-right p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Valeur unitaire
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider hidden md:table-cell">
                      Confiance
                    </th>
                    <th className="text-left p-3 text-xs text-slate font-medium uppercase tracking-wider hidden md:table-cell">
                      Liquidite
                    </th>
                    <th className="text-center p-3 text-xs text-slate font-medium uppercase tracking-wider">
                      Detail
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
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-wine/5 flex items-center justify-center shrink-0">
                            <Wine className="w-3.5 h-3.5 text-wine" />
                          </div>
                          <span className="font-medium text-charcoal text-sm">
                            {bottle.name}
                          </span>
                        </div>
                      </td>
                      <td className="p-3 text-sm text-slate hidden sm:table-cell">
                        {bottle.appellation}
                      </td>
                      <td className="p-3 text-sm text-charcoal font-mono">
                        {bottle.millesime}
                      </td>
                      <td className="p-3 text-right">
                        <span className="text-sm font-bold text-charcoal font-mono">
                          {bottle.valeur.toLocaleString("fr-FR")} EUR
                        </span>
                      </td>
                      <td className="p-3 hidden md:table-cell">
                        <ScoreBar score={bottle.scoreConfiance} />
                      </td>
                      <td className="p-3 hidden md:table-cell">
                        <ScoreBar score={bottle.scoreLiquidite} />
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

          {/* ── Trust Badges ──────────────────────────────────────── */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-4">
            <div className="flex items-center gap-2 text-slate">
              <RefreshCw className="w-4 h-4" />
              <span className="text-xs font-medium">
                Donnees marche secondaire reel
              </span>
            </div>
            <div className="hidden sm:block w-px h-4 bg-surface-border" />
            <div className="flex items-center gap-2 text-slate">
              <Clock className="w-4 h-4" />
              <span className="text-xs font-medium">
                Mis a jour quotidiennement
              </span>
            </div>
            <div className="hidden sm:block w-px h-4 bg-surface-border" />
            <div className="flex items-center gap-2 text-slate">
              <Lock className="w-4 h-4" />
              <span className="text-xs font-medium">Conforme RGPD</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
