import { Euro, Package, ShoppingCart, Users } from "lucide-react";
import { RevenueChart, type RevenuePoint } from "@/components/admin/revenue-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionToken } from "@/lib/auth/server";
import { headers } from "next/headers";
import { bridgeAdminStats } from "@/lib/server/backend-bridge";
import { getTrustedClientIp } from "@/lib/auth/client-ip";

export const dynamic = "force-dynamic";

interface AdminStats {
  kpis: {
    revenue30d: number | null;
    orders30d: number | null;
    usersCount: number | null;
    criticalStockCount: number;
    totalValue: number;
    totalBottles: number;
  };
  revenueSeries: RevenuePoint[];
  criticalStock: { id: string; nom: string; millesime: string; quantite: number }[];
}

const euro = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

async function fetchAdminStats(): Promise<AdminStats | null> {
  const token = await getSessionToken();
  if (!token) return null;

  try {
    const result = await bridgeAdminStats(token, getTrustedClientIp({ headers: await headers() }));
    if (result.status >= 400) return null;
    return result.data as unknown as AdminStats;
  } catch {
    return null;
  }
}

function Kpi({
  title,
  value,
  subtext,
  icon: Icon,
}: {
  title: string;
  value: string;
  subtext?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-neutral-500 uppercase tracking-wider">
          {title}
        </CardTitle>
        <Icon className="h-4 w-4 text-wine" />
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold text-charcoal">{value}</div>
        {subtext && <p className="mt-1 text-xs text-neutral-500">{subtext}</p>}
      </CardContent>
    </Card>
  );
}

export default async function AdminOverviewPage() {
  const stats = await fetchAdminStats();

  if (!stats) {
    return (
      <div className="p-4">
        <h1 className="text-2xl font-semibold text-charcoal">Administration</h1>
        <p className="mt-4 text-sm text-neutral-500">
          Impossible de charger les indicateurs (backend indisponible).
        </p>
      </div>
    );
  }

  const { kpis, revenueSeries, criticalStock } = stats;

  return (
    <div className="flex flex-col gap-6 p-2 md:p-4">
      <div>
        <h1 className="text-2xl font-semibold text-charcoal">Administration</h1>
        <p className="text-sm text-neutral-500">Vue d&apos;ensemble de l&apos;activité</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          title="Chiffre d'affaires (30j)"
          value={kpis.revenue30d === null ? "Indisponible" : euro.format(kpis.revenue30d)}
          subtext={`Valeur déclarée totale des caves : ${euro.format(kpis.totalValue)}`}
          icon={Euro}
        />
        <Kpi
          title="Commandes (30j)"
          value={kpis.orders30d === null ? "Indisponible" : String(kpis.orders30d)}
          icon={ShoppingCart}
        />
        <Kpi title="Utilisateurs" value={kpis.usersCount === null ? '—' : String(kpis.usersCount)} icon={Users} />
        <Kpi
          title="Stock critique"
          value={String(kpis.criticalStockCount)}
          subtext={`${kpis.totalBottles} bouteilles en cave`}
          icon={Package}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Revenus — 30 derniers jours</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-neutral-500">{kpis.revenue30d === null ? "Les données de commandes ne sont pas encore disponibles." : null}</p>
          {revenueSeries.length > 0 && <RevenueChart data={revenueSeries} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Références en stock critique</CardTitle>
        </CardHeader>
        <CardContent>
          {criticalStock.length === 0 ? (
            <p className="text-sm text-neutral-500">Aucune référence en stock critique.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-border text-left text-neutral-500">
                  <th scope="col" className="py-2 font-medium">Bouteille</th>
                  <th scope="col" className="py-2 font-medium">Millésime</th>
                  <th scope="col" className="py-2 text-right font-medium">Quantité</th>
                </tr>
              </thead>
              <tbody>
                {criticalStock.map((item) => (
                  <tr key={item.id} className="border-b border-surface-border/60 last:border-0">
                    <td className="py-2 text-charcoal">{item.nom}</td>
                    <td className="py-2 text-neutral-600">{item.millesime}</td>
                    <td className="py-2 text-right font-medium text-status-sell">
                      {item.quantite}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
