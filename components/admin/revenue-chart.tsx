"use client";

import { useMemo, useRef, useState } from "react";

export interface RevenuePoint {
  date: string;
  revenue: number;
  orders: number;
}

// Série unique : première couleur de la gamme (DIRECTION.md).
const SERIES = "var(--chart-1)";
const WIDTH = 800;
const HEIGHT = 260;
const PAD = { top: 16, right: 16, bottom: 28, left: 56 };

const euro = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/**
 * Courbe des revenus (30 jours) — série unique en couleur wine, grille
 * discrète, survol crosshair + tooltip, et table accessible en repli.
 */
export function RevenueChart({ data }: { data: RevenuePoint[] }) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const { points, ticks, max } = useMemo(() => {
    const maxRevenue = Math.max(1, ...data.map((d) => d.revenue));
    // Échelle y arrondie à un pas lisible.
    const rawStep = maxRevenue / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const step = Math.ceil(rawStep / magnitude) * magnitude;
    const yMax = step * 4;

    const innerW = WIDTH - PAD.left - PAD.right;
    const innerH = HEIGHT - PAD.top - PAD.bottom;
    const pts = data.map((d, i) => ({
      ...d,
      x: PAD.left + (data.length > 1 ? (i / (data.length - 1)) * innerW : innerW / 2),
      y: PAD.top + innerH - (d.revenue / yMax) * innerH,
    }));
    const tickValues = [0, step, step * 2, step * 3, step * 4].map((value) => ({
      value,
      y: PAD.top + innerH - (value / yMax) * innerH,
    }));
    return { points: pts, ticks: tickValues, max: yMax };
  }, [data]);

  if (data.length === 0) {
    return <p className="text-sm text-muted-foreground">Aucune donnée de revenus.</p>;
  }

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const baseline = HEIGHT - PAD.bottom;
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${baseline} L${points[0].x.toFixed(1)},${baseline} Z`;
  const hovered = hoverIndex !== null ? points[hoverIndex] : null;
  const last = points[points.length - 1];

  function handleMove(event: React.MouseEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * WIDTH;
    let nearest = 0;
    let best = Infinity;
    points.forEach((p, i) => {
      const dist = Math.abs(p.x - x);
      if (dist < best) {
        best = dist;
        nearest = i;
      }
    });
    setHoverIndex(nearest);
  }

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full h-auto"
        role="img"
        aria-label={`Revenus des 30 derniers jours, maximum ${euro.format(max)}`}
        onMouseMove={handleMove}
        onMouseLeave={() => setHoverIndex(null)}
      >
        {/* Grille horizontale discrète */}
        {ticks.map((tick) => (
          <g key={tick.value}>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={tick.y}
              y2={tick.y}
              stroke="var(--border)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={tick.y + 4}
              textAnchor="end"
              className="fill-muted-foreground font-mono tabular-nums"
              fontSize={10}
            >
              {euro.format(tick.value)}
            </text>
          </g>
        ))}
        {/* Repères temporels : début / milieu / fin */}
        {[0, Math.floor((points.length - 1) / 2), points.length - 1].map((i) => (
          <text
            key={i}
            x={points[i].x}
            y={HEIGHT - 8}
            textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
            className="fill-muted-foreground font-mono"
            fontSize={10}
          >
            {shortDate(points[i].date)}
          </text>
        ))}

        <path d={areaPath} fill={SERIES} fillOpacity={0.08} />
        <path d={linePath} fill="none" stroke={SERIES} strokeWidth={1.5} strokeLinejoin="round" />

        {/* Étiquette directe sur le dernier point */}
        <circle cx={last.x} cy={last.y} r={4} fill={SERIES} stroke="var(--card)" strokeWidth={2} />
        <text
          x={last.x - 6}
          y={last.y - 10}
          textAnchor="end"
          className="fill-foreground tabular-nums"
          fontSize={11}
          fontWeight={600}
        >
          {euro.format(last.revenue)}
        </text>

        {hovered && (
          <g>
            <line
              x1={hovered.x}
              x2={hovered.x}
              y1={PAD.top}
              y2={baseline}
              stroke="var(--muted-foreground)"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            <circle cx={hovered.x} cy={hovered.y} r={5} fill={SERIES} stroke="var(--card)" strokeWidth={2} />
          </g>
        )}
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-md border border-line bg-popover px-3 py-2 text-xs shadow-[0_8px_24px_-12px_rgb(0_0_0/0.35)]"
          style={{
            left: `${(hovered.x / WIDTH) * 100}%`,
            top: `${(hovered.y / HEIGHT) * 100}%`,
          }}
        >
          <div className="label font-mono text-muted-foreground">{shortDate(hovered.date)}</div>
          <div className="mt-1 whitespace-nowrap tabular-nums text-ink">
            {euro.format(hovered.revenue)} · {hovered.orders} commande{hovered.orders > 1 ? "s" : ""}
          </div>
        </div>
      )}

      {/* Repli accessible : les mêmes données en table */}
      <table className="sr-only">
        <caption>Revenus et commandes des 30 derniers jours</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Revenus</th>
            <th scope="col">Commandes</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td>{euro.format(d.revenue)}</td>
              <td>{d.orders}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
