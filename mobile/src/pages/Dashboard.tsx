import React, { useState, useMemo } from 'react';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent,
  IonRefresher, IonRefresherContent, IonCard, IonCardContent,
} from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from 'recharts';
import KpiCard from '../components/ui/KpiCard';
import ChartCard from '../components/ui/ChartCard';
import TrendBadge from '../components/ui/TrendBadge';
import { Bottle, BottleSummary } from '../models/Bottle';
import { MOCK_BOTTLES, VALUATION_HISTORY_6M, VALUATION_HISTORY_1Y, VALUATION_HISTORY_5Y, PORTFOLIO_DISTRIBUTION, ACTIVITY_FEED } from '../data/mock-bottles';

const Dashboard: React.FC = () => {
  const history = useHistory();
  const [period, setPeriod] = useState('6M');
  const bottles: Bottle[] = MOCK_BOTTLES;

  const summary: BottleSummary = useMemo(() => {
    const totalBottles = bottles.reduce((s, b) => s + b.quantity, 0);
    const totalValue = bottles.reduce((s, b) => s + b.estimatedMid * b.quantity, 0);
    const avgTrustScore = Math.round(bottles.reduce((s, b) => s + b.trustScore, 0) / bottles.length);
    const avgLiquidityScore = Math.round(bottles.reduce((s, b) => s + b.liquidityScore, 0) / bottles.length);
    return { totalBottles, totalValue, avgTrustScore, avgLiquidityScore, regionBreakdown: [] };
  }, [bottles]);

  const chartData = period === '6M' ? VALUATION_HISTORY_6M : period === '1A' ? VALUATION_HISTORY_1Y : VALUATION_HISTORY_5Y;

  const topBottles = [...bottles].sort((a, b) => b.estimatedMid - a.estimatedMid).slice(0, 5);

  const handleRefresh = (e: any) => {
    setTimeout(() => e.detail.complete(), 1000);
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Prestige Bottles</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent />
        </IonRefresher>

        <div style={{ padding: '8px 16px' }}>
          {/* KPI Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
            <KpiCard
              label="Valeur totale"
              value={`${summary.totalValue.toLocaleString('fr-FR')} €`}
              trend="+3.8%"
              trendPositive={true}
              icon={<span style={{ fontSize: 18 }}>💰</span>}
            />
            <KpiCard
              label="Bouteilles"
              value={`${summary.totalBottles}`}
              trend={`${bottles.length} refs`}
              icon={<span style={{ fontSize: 18 }}>🍷</span>}
            />
            <KpiCard
              label="Score confiance"
              value={`${summary.avgTrustScore}/100`}
              trend="Bon"
              trendPositive={true}
              icon={<span style={{ fontSize: 18 }}>🛡️</span>}
            />
            <KpiCard
              label="Liquidite"
              value={`${summary.avgLiquidityScore}/100`}
              trend="Elevee"
              trendPositive={true}
              icon={<span style={{ fontSize: 18 }}>📊</span>}
            />
          </div>

          {/* Valuation Chart */}
          <ChartCard
            title="Valorisation"
            periods={['6M', '1A', '5A']}
            activePeriod={period}
            onPeriodChange={setPeriod}
          >
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorVal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#722F37" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#722F37" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#78716C' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#78716C' }} axisLine={false} tickLine={false}
                  tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} width={35} />
                <Tooltip
                  contentStyle={{ background: 'var(--pb-surface)', border: '1px solid var(--pb-border)', borderRadius: 12, fontSize: 12 }}
                  formatter={(v: number) => [`${v.toLocaleString('fr-FR')} €`, 'Valeur']}
                />
                <Area type="monotone" dataKey="value" stroke="#722F37" strokeWidth={2} fill="url(#colorVal)" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Portfolio Distribution */}
          <ChartCard title="Distribution">
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <ResponsiveContainer width="50%" height={140}>
                <PieChart>
                  <Pie data={PORTFOLIO_DISTRIBUTION} cx="50%" cy="50%" innerRadius={35} outerRadius={55}
                    paddingAngle={3} dataKey="value">
                    {PORTFOLIO_DISTRIBUTION.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div style={{ flex: 1 }}>
                {PORTFOLIO_DISTRIBUTION.map((d, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <div style={{ width: 10, height: 10, borderRadius: 3, background: d.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 12, color: 'var(--pb-charcoal)', flex: 1 }}>{d.name}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--pb-charcoal)' }}>{d.value}%</span>
                  </div>
                ))}
              </div>
            </div>
          </ChartCard>

          {/* Top Bottles */}
          <div className="pb-section-title" style={{ marginTop: 16 }}>Top bouteilles</div>
          <div className="pb-horizontal-scroll">
            {topBottles.map(b => (
              <IonCard key={b.id} className="pb-card" button
                onClick={() => history.push(`/tabs/cave/bottle/${b.id}`)}
                style={{ minWidth: 200, margin: 0, flexShrink: 0 }}>
                <IonCardContent style={{ padding: 14 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--pb-charcoal)', marginBottom: 4,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {b.domain}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--pb-slate)', marginBottom: 8 }}>
                    {b.vintage} · {b.appellation}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--pb-charcoal)' }}>
                      {b.estimatedMid.toLocaleString('fr-FR')} €
                    </span>
                    <TrendBadge trend={b.marketTrend} size="sm" />
                  </div>
                </IonCardContent>
              </IonCard>
            ))}
          </div>

          {/* Activity Feed */}
          <div className="pb-section-title" style={{ marginTop: 16 }}>Activite recente</div>
          <IonCard className="pb-card" style={{ margin: '0 0 16px' }}>
            <IonCardContent style={{ padding: 0 }}>
              {ACTIVITY_FEED.map((a, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '12px 16px',
                  borderBottom: i < ACTIVITY_FEED.length - 1 ? '1px solid var(--pb-border)' : 'none',
                }}>
                  <div style={{
                    width: 8, height: 8, borderRadius: 4, flexShrink: 0,
                    background: a.type === 'hausse' ? 'var(--pb-success)'
                      : a.type === 'alerte' ? 'var(--pb-warning)'
                      : a.type === 'valorisation' ? 'var(--pb-gold)'
                      : 'var(--pb-info)',
                  }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--pb-charcoal)' }}>{a.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--pb-slate)' }}>{a.detail}</div>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--pb-slate)', flexShrink: 0 }}>{a.time}</span>
                </div>
              ))}
            </IonCardContent>
          </IonCard>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Dashboard;
