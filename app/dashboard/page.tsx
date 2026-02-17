import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DollarSign, Wine, TrendingUp, Activity } from "lucide-react";

export default function Dashboard() {
  const kpiData = [
    {
      title: "Total Portfolio Value",
      value: "€45,231.89",
      change: "+20.1% from last month",
      icon: DollarSign,
    },
    {
      title: "Total Bottles",
      value: "124",
      change: "+4 new this month",
      icon: Wine,
    },
    {
      title: "Market Performance",
      value: "+12.5%",
      change: "Outperforming Liv-ex 100",
      icon: TrendingUp,
    },
    {
      title: "Active Auctions",
      value: "3",
      change: "Ending in 2 days",
      icon: Activity,
    },
  ];

  return (
    <div className="flex flex-col gap-6 p-4 md:p-8">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {kpiData.map((kpi, index) => (
          <Card key={index} className="bg-white/5 border-white/10 text-white">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-400">
                {kpi.title}
              </CardTitle>
              <kpi.icon className="h-4 w-4 text-prestige-gold" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{kpi.value}</div>
              <p className="text-xs text-gray-500 mt-1">{kpi.change}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7 h-full">
        <Card className="col-span-4 bg-white/5 border-white/10 text-white min-h-75">
          <CardHeader>
            <CardTitle>Portfolio Growth</CardTitle>
          </CardHeader>
          <CardContent className="pl-2">
             <div className="h-50 flex items-center justify-center text-gray-500">
                Chart Placeholder
             </div>
          </CardContent>
        </Card>
        <Card className="col-span-3 bg-white/5 border-white/10 text-white min-h-75">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
           <CardContent>
             <div className="space-y-4">
                <div className="flex items-center">
                    <div className="ml-4 space-y-1">
                      <p className="text-sm font-medium leading-none">Price Update</p>
                      <p className="text-sm text-gray-400">Château Margaux 2015 +5%</p>
                    </div>
                    <div className="ml-auto font-medium text-green-500">+$240</div>
                </div>
                 <div className="flex items-center">
                    <div className="ml-4 space-y-1">
                      <p className="text-sm font-medium leading-none">New Addition</p>
                      <p className="text-sm text-gray-400">Sassicaia 2018</p>
                    </div>
                </div>
             </div>
           </CardContent>
        </Card>
      </div>
    </div>
  );
}
