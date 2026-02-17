import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { MoreHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"

const bottles = [
  {
    id: "INV001",
    name: "Château Lafite Rothschild",
    vintage: "2010",
    score: "100 WA",
    price: "€1,450.00",
    liquidity: "High",
    trend: "+5.2%",
    status: "In Bond",
  },
  {
    id: "INV002",
    name: "Domaine de la Romanée-Conti",
    vintage: "2015",
    score: "98 BH",
    price: "€22,000.00",
    liquidity: "Very High",
    trend: "+15.8%",
    status: "Duty Paid", 
  },
  {
    id: "INV003",
    name: "Screaming Eagle Cabernet",
    vintage: "2018",
    score: "99 JD",
    price: "€3,800.00",
    liquidity: "Moderate",
    trend: "+2.1%",
    status: "In Bond",
  },
  {
    id: "INV004",
    name: "Petrus",
    vintage: "2000",
    score: "100 WA",
    price: "€5,200.00",
    liquidity: "High",
    trend: "+8.4%",
    status: "In Bond",
  },
  {
      id: "INV005",
      name: "Château Margaux",
      vintage: "2015",
      score: "99 JS",
      price: "€1,200.00",
      liquidity: "High",
      trend: "+12.2%",
      status: "In Bond",
  }
]

export function BottlesTable() {
  return (
    <div className="rounded-xl border border-white/5 bg-white/5 backdrop-blur-sm overflow-hidden">
      <div className="p-6 border-b border-white/5">
          <h3 className="text-lg font-semibold text-white">Recent Valuation Updates</h3>
          <p className="text-sm text-gray-400">Latest market movements in your collection.</p>
      </div>
      <Table>
        <TableHeader className="bg-white/5">
          <TableRow className="border-white/5 hover:bg-transparent">
            <TableHead className="w-75 text-gray-400">Wine Name</TableHead>
            <TableHead className="text-gray-400">Vintage</TableHead>
            <TableHead className="text-gray-400">Score</TableHead>
            <TableHead className="text-right text-gray-400">Market Value</TableHead>
            <TableHead className="text-gray-400">Liquidity</TableHead>
            <TableHead className="text-right text-gray-400">Trend (YTD)</TableHead>
            <TableHead className="text-right text-gray-400">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {bottles.map((bottle) => (
            <TableRow key={bottle.id} className="border-white/5 hover:bg-white/5 transition-colors">
              <TableCell className="font-medium text-white">{bottle.name}</TableCell>
              <TableCell className="text-gray-300">{bottle.vintage}</TableCell>
              <TableCell>
                  <Badge variant="score" className="bg-prestige-gold/20 text-prestige-gold border-prestige-gold/20">
                    {bottle.score}
                  </Badge>
              </TableCell>
              <TableCell className="text-right font-mono text-white">{bottle.price}</TableCell>
              <TableCell className="text-gray-300">
                <div className="flex items-center gap-2">
                    <div className={`h-2 w-2 rounded-full ${bottle.liquidity.includes("High") ? "bg-emerald-500" : "bg-amber-500"}`} />
                    {bottle.liquidity}
                </div>
              </TableCell>
              <TableCell className="text-right text-emerald-400 font-medium">{bottle.trend}</TableCell>
              <TableCell className="text-right">
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-400 hover:text-white">
                      <MoreHorizontal className="h-4 w-4" />
                  </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
