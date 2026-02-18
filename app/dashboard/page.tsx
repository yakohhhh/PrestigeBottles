"use client";

import React from "react";
import { cn } from "@/lib/utils";
import {
  TrendingUp,
  DollarSign,
  Wine,
  Activity,
  Bell,
  Search,
  ChevronDown,
  ShoppingCart,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
} from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

interface StatCardProps {
  title: string;
  value: string;
  change: string;
  icon: React.ReactNode;
  trend: "up" | "down";
}

const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  change,
  icon,
  trend,
}) => {
  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <h3 className="text-2xl font-bold mt-2">{value}</h3>
          <p
            className={cn(
              "text-sm mt-2 flex items-center gap-1",
              trend === "up" ? "text-green-600" : "text-red-600"
            )}
          >
            <TrendingUp className="w-4 h-4" />
            {change}
          </p>
        </div>
        <div className="p-3 bg-primary/10 rounded-full">{icon}</div>
      </div>
    </Card>
  );
};

export default function Dashboard() {
  const stats: StatCardProps[] = [
    {
      title: "Total Portfolio Value",
      value: "€45,231",
      change: "+20.1% from last month",
      icon: <DollarSign className="w-6 h-6 text-primary" />,
      trend: "up",
    },
    {
      title: "Total Bottles",
      value: "124",
      change: "+4 new this month",
      icon: <Wine className="w-6 h-6 text-primary" />,
      trend: "up",
    },
    {
      title: "Market Performance",
      value: "+12.5%",
      change: "Outperforming Liv-ex 100",
      icon: <TrendingUp className="w-6 h-6 text-primary" />,
      trend: "up",
    },
    {
      title: "Active Auctions",
      value: "3",
      change: "Ending in 2 days",
      icon: <Activity className="w-6 h-6 text-primary" />,
      trend: "up",
    },
  ];

  const recentActivity = [
    {
      id: 1,
      user: "Price Update",
      action: "Château Margaux 2015 +5%",
      time: "2 min ago",
      amount: "+€240",
    },
    {
      id: 2,
      user: "New Addition",
      action: "Sassicaia 2018 added",
      time: "5 min ago",
      amount: "€380",
    },
    {
      id: 3,
      user: "Valuation",
      action: "Pétrus 2010 revalued",
      time: "10 min ago",
      amount: "+€1,200",
    },
    {
      id: 4,
      user: "Market Alert",
      action: "Burgundy index +2.3%",
      time: "15 min ago",
      amount: "",
    },
  ];

  return (
    <div className="flex flex-col overflow-hidden h-full">
      {/* Header */}
      <header className="bg-card border-b border-border p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="relative hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Search bottles..." className="pl-10 w-64" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="relative">
              <Bell size={20} />
              <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
            </Button>
            <Button
              variant="ghost"
              className="hidden sm:flex items-center gap-2"
            >
              <Avatar className="w-8 h-8">
                <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                  PB
                </AvatarFallback>
              </Avatar>
              <span className="text-sm font-medium">Prestige User</span>
              <ChevronDown size={16} />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Page Title */}
          <div>
            <h2 className="text-3xl font-bold text-foreground">
              Welcome back
            </h2>
            <p className="text-muted-foreground mt-1">
              Here&apos;s what&apos;s happening with your wine portfolio today.
            </p>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {stats.map((stat, index) => (
              <StatCard key={index} {...stat} />
            ))}
          </div>

          {/* Charts and Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Chart Area */}
            <Card className="lg:col-span-2 p-6">
              <h3 className="text-lg font-semibold mb-4">Portfolio Growth</h3>
              <div className="h-64 flex items-end justify-between gap-2">
                {[65, 45, 75, 55, 85, 70, 90, 60, 80, 70, 95, 85].map(
                  (height, i) => (
                    <div
                      key={i}
                      className="flex-1 bg-primary/20 rounded-t-md relative group cursor-pointer hover:bg-primary/30 transition-colors"
                      style={{ height: `${height}%` }}
                    >
                      <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-popover border border-border px-2 py-1 rounded text-xs whitespace-nowrap">
                        €{(height * 100).toFixed(0)}
                      </div>
                    </div>
                  )
                )}
              </div>
              <div className="flex justify-between mt-4 text-xs text-muted-foreground">
                {[
                  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
                  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
                ].map((month) => (
                  <span key={month}>{month}</span>
                ))}
              </div>
            </Card>

            {/* Recent Activity */}
            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-4">Recent Activity</h3>
              <div className="space-y-4">
                {recentActivity.map((activity) => (
                  <div key={activity.id} className="flex items-start gap-3">
                    <Avatar className="w-8 h-8">
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                        {activity.user.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {activity.user}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {activity.action}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {activity.time}
                      </p>
                    </div>
                    {activity.amount && (
                      <span className="text-sm font-semibold text-green-600">
                        {activity.amount}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Additional Content */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">Top Bottles</h3>
                <Badge variant="secondary">This Month</Badge>
              </div>
              <div className="space-y-3">
                {[
                  { name: "Château Margaux 2015", region: "Bordeaux", value: "€12,450" },
                  { name: "Pétrus 2010", region: "Pomerol", value: "€9,870" },
                  { name: "Sassicaia 2018", region: "Tuscany", value: "€8,230" },
                  { name: "Romanée-Conti 2016", region: "Burgundy", value: "€7,560" },
                ].map((bottle, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-3 rounded-lg bg-accent/10"
                  >
                    <div>
                      <p className="font-medium">{bottle.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {bottle.region}
                      </p>
                    </div>
                    <p className="font-semibold">{bottle.value}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">Quick Actions</h3>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" className="h-20 flex-col gap-2">
                  <Wine size={20} />
                  <span className="text-sm">Add Bottle</span>
                </Button>
                <Button variant="outline" className="h-20 flex-col gap-2">
                  <ShoppingCart size={20} />
                  <span className="text-sm">New Auction</span>
                </Button>
                <Button variant="outline" className="h-20 flex-col gap-2">
                  <Activity size={20} />
                  <span className="text-sm">View Reports</span>
                </Button>
                <Button variant="outline" className="h-20 flex-col gap-2">
                  <Settings size={20} />
                  <span className="text-sm">Settings</span>
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
