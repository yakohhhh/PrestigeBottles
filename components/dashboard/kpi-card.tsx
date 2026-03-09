import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowUpRight, ArrowDownRight, TrendingUp, Activity } from "lucide-react"
import type { LucideIcon } from "lucide-react"

interface KPICardProps {
  title: string
  value: string | number
  change?: string | number
  trend?: "up" | "down"
  subtext?: string
  icon?: LucideIcon
}

export function KPICard({ title, value, change, trend = "up", subtext, icon: Icon }: KPICardProps) {
  return (
    <Card className="bg-prestige-dark-green/40 border-prestige-gold/20 backdrop-blur-md shadow-xl">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-prestige-gray uppercase tracking-wider">
          {title}
        </CardTitle>
        {Icon ? <Icon className="h-4 w-4 text-prestige-gold/70" /> : <Activity className="h-4 w-4 text-prestige-gold/70" />}
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold text-white font-mono">{value}</div>
        <div className="flex items-center text-xs text-prestige-gray mt-2">
            {change && (
                trend === "up" ? (
                    <span className="text-emerald-400 flex items-center mr-2 bg-emerald-400/10 px-1.5 py-0.5 rounded">
                        <ArrowUpRight className="h-3 w-3 mr-1" /> {change}
                    </span>
                ) : (
                    <span className="text-rose-400 flex items-center mr-2 bg-rose-400/10 px-1.5 py-0.5 rounded">
                        <ArrowDownRight className="h-3 w-3 mr-1" /> {change}
                    </span>
                )
            )}
            {subtext && <span className="opacity-70">{subtext}</span>}
        </div>
      </CardContent>
    </Card>
  )
}
