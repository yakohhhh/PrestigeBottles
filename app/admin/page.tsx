import { Euro, Package, ShoppingCart, Users } from "lucide-react";
import { RevenueChart, type RevenuePoint } from "@/components/admin/revenue-chart";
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
  pilotWeekly?: { week: string; counts: Record<string, number> }[];
}

const PILOT_COLUMNS: [string, string][] = [
  ["scan", "Scans"],
  ["lecture_code_barres", "Lus par code-barres"],
  ["lecture_etiquette", "Lus à l'étiquette"],
  ["cote", "Cotes"],
  ["abstention", "Abstentions"],
  ["a_valider", "À valider"],
  ["correction", "Corrections"],
];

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
  lead = false,
}: {
  title: string;
  value: string;
  subtext?: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Le chiffre clé de l'écran : seul à parler en Fraunces. */
  lead?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="label font-mono text-muted-foreground">{title}</p>
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </div>
      <div
        className={
          lead
            ? "figure font-display text-[2.75rem] text-ink"
            : "text-[1.75rem] font-medium leading-none tracking-tight tabular-nums text-ink"
        }
      >
        {value}
      </div>
      {subtext && <p className="label mt-auto font-mono text-muted-foreground">{subtext}</p>}
    </div>
  );
}

function PageHeader() {
  return (
    <header className="pb-6">
      <p className="label font-mono text-wine">Administration</p>
      <h1 className="display mt-3 font-display text-4xl text-ink sm:text-5xl">
        Vue <span className="italic">d&apos;ensemble</span>
      </h1>
    </header>
  );
}

export default async function AdminOverviewPage() {
  const stats = await fetchAdminStats();

  if (!stats) {
    return (
      <div>
        <PageHeader />
        <p role="status" className="rounded-md border border-status-amber/30 bg-status-amber/10 px-4 py-3 text-sm text-ink">
          Impossible de charger les indicateurs (backend indisponible).
        </p>
      </div>
    );
  }

  const { kpis, revenueSeries, criticalStock } = stats;
  const pilotWeekly = stats.pilotWeekly ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader />

      <div className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          lead
          title="Chiffre d'affaires (30j)"
          value={kpis.revenue30d === null ? "Indisponible" : euro.format(kpis.revenue30d)}
          subtext={`Valeur déclarée des caves : ${euro.format(kpis.totalValue)}`}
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

      <section className="rounded-md border border-line bg-card">
        <header className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-semibold text-ink">Revenus</h2>
          <p className="label font-mono text-muted-foreground">30 derniers jours</p>
        </header>
        <div className="p-5">
          {kpis.revenue30d === null ? (
            <p className="text-sm text-muted-foreground">Les données de commandes ne sont pas encore disponibles.</p>
          ) : null}
          {revenueSeries.length > 0 && <RevenueChart data={revenueSeries} />}
        </div>
      </section>

      <section className="rounded-md border border-line bg-card">
        <header className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-semibold text-ink">Indicateurs du pilote, par semaine</h2>
          <p className="label font-mono text-muted-foreground">Semaine du lundi, UTC</p>
        </header>
        {pilotWeekly.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground">Aucun événement compté (base non configurée ou migration non appliquée).</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left">
                  <th scope="col" className="label px-5 py-3 font-mono font-normal text-muted-foreground">Semaine</th>
                  {PILOT_COLUMNS.map(([key, label]) => (
                    <th key={key} scope="col" className="label px-5 py-3 text-right font-mono font-normal text-muted-foreground">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pilotWeekly.map((row) => (
                  <tr key={row.week} className="border-b border-line last:border-0">
                    <td className="px-5 py-3 tabular-nums text-ink">{row.week}</td>
                    {PILOT_COLUMNS.map(([key]) => (
                      <td key={key} className="px-5 py-3 text-right tabular-nums text-muted-foreground">{row.counts[key] ?? 0}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-md border border-line bg-card">
        <header className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-semibold text-ink">Références en stock critique</h2>
          <p className="label font-mono tabular-nums text-muted-foreground">{criticalStock.length}</p>
        </header>
        {criticalStock.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground">Aucune référence en stock critique.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left">
                  <th scope="col" className="label px-5 py-3 font-mono font-normal text-muted-foreground">Bouteille</th>
                  <th scope="col" className="label px-5 py-3 font-mono font-normal text-muted-foreground">Millésime</th>
                  <th scope="col" className="label px-5 py-3 text-right font-mono font-normal text-muted-foreground">Quantité</th>
                </tr>
              </thead>
              <tbody>
                {criticalStock.map((item) => (
                  <tr key={item.id} className="border-b border-line last:border-0">
                    <td className="px-5 py-3 text-ink">{item.nom}</td>
                    <td className="px-5 py-3 tabular-nums text-muted-foreground">{item.millesime}</td>
                    <td className="px-5 py-3 text-right font-medium tabular-nums text-status-sell">
                      {item.quantite}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
