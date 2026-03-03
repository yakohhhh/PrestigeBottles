import React, { useState, useMemo } from 'react';
import {
  IonPage, IonContent, IonRefresher, IonRefresherContent,
  IonCard, IonCardContent, IonFab, IonFabButton, IonIcon,
} from '@ionic/react';
import { scanOutline } from 'ionicons/icons';
import { useHistory } from 'react-router-dom';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from 'recharts';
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

  const activityIcons: Record<string, string> = {
    hausse: '↗', alerte: '⚠', valorisation: '◆', scan: '◎',
  };

  return (
    <IonPage>
      <IonContent>
        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent />
        </IonRefresher>

        <div style={{ padding: '0 16px 24px' }}>
          {/* Header / Greeting */}
          <div style={{
            paddingTop: 'max(16px, calc(env(safe-area-inset-top) + 12px))',
            paddingBottom: 12,
          }}>
            <div style={{ fontSize: 13, color: 'var(--pb-slate)', fontWeight: 500, marginBottom: 2 }}>
              Bonjour
            </div>
            <div style={{
              fontSize: 24, fontWeight: 800, color: 'var(--pb-charcoal)',
              letterSpacing: -0.5, lineHeight: 1.2,
            }}>
              Prestige Bottles
            </div>
          </div>

          {/* Hero KPI — Total Value */}
          <IonCard className="pb-card" style={{
            margin: '0 0 10px',
            background: 'linear-gradient(135deg, var(--pb-wine) 0%, var(--pb-wine-hover) 100%)',
            border: 'none',
          }}>
            <IonCardContent style={{ padding: '20px 18px' }}>
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
              }}>
                <div>
                  <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', fontWeight: 500, marginBottom: 6, letterSpacing: 0.3, textTransform: 'uppercase' }}>
                    Valeur totale estimee
                  </div>
                  <div style={{
                    fontSize: 30, fontWeight: 800, color: 'var(--pb-on-wine)',
                    fontVariantNumeric: 'tabular-nums', letterSpacing: -0.5, lineHeight: 1.1,
                  }}>
                    {summary.totalValue.toLocaleString('fr-FR')} €
                  </div>
                  <div style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    marginTop: 8, padding: '3px 8px', borderRadius: 6,
                    background: 'rgba(34, 197, 94, 0.15)', color: 'var(--pb-success)',
                    fontSize: 12, fontWeight: 600,
                  }}>
                    ▲ +3.8% ce mois
                  </div>
                </div>
                <div style={{
                  width: 48, height: 48, borderRadius: 14,
                  background: 'rgba(255,255,255,0.1)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  backdropFilter: 'blur(8px)',
                }}>
                  <span style={{ fontSize: 22 }}>💰</span>
                </div>
              </div>
            </IonCardContent>
          </IonCard>

          {/* Secondary KPIs */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 12 }}>
            {[
              { label: 'Bouteilles', value: `${summary.totalBottles}`, sub: `${bottles.length} refs` },
              { label: 'Confiance', value: `${summary.avgTrustScore}`, sub: 'Score moyen' },
              { label: 'Liquidite', value: `${summary.avgLiquidityScore}`, sub: 'Indice' },
            ].map((kpi, i) => (
              <IonCard key={i} className="pb-card" style={{ margin: 0 }}>
                <IonCardContent style={{ padding: '12px 10px', textAlign: 'center' }}>
                  <div style={{
                    fontSize: 22, fontWeight: 800, color: 'var(--pb-charcoal)',
                    fontVariantNumeric: 'tabular-nums', lineHeight: 1.1,
                  }}>
                    {kpi.value}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--pb-slate)', marginTop: 4, fontWeight: 500 }}>
                    {kpi.label}
                  </div>
                </IonCardContent>
              </IonCard>
            ))}
          </div>

          {/* Valuation Chart */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--pb-charcoal)', letterSpacing: -0.2 }}>Valorisation</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  {['6M', '1A', '5A'].map(p => (
                    <button
                      key={p}
                      onClick={() => setPeriod(p)}
                      style={{
                        padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 600,
                        border: 'none', cursor: 'pointer',
                        background: period === p ? 'rgba(var(--pb-wine-rgb), 0.1)' : 'transparent',
                        color: period === p ? 'var(--pb-wine)' : 'var(--pb-slate)',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={170}>
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorVal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--pb-chart-stroke)" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="var(--pb-chart-stroke)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'var(--pb-chart-axis)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--pb-chart-axis)' }} axisLine={false} tickLine={false}
                    tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} width={35} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--pb-surface)', border: '1px solid var(--pb-border)',
                      borderRadius: 12, fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                    }}
                    formatter={(v: number) => [`${v.toLocaleString('fr-FR')} €`, 'Valeur']}
                  />
                  <Area type="monotone" dataKey="value" stroke="var(--pb-chart-stroke)" strokeWidth={2.5} fill="url(#colorVal)" />
                </AreaChart>
              </ResponsiveContainer>
            </IonCardContent>
          </IonCard>

          {/* Portfolio Distribution */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--pb-charcoal)', marginBottom: 12, letterSpacing: -0.2 }}>
                Distribution
              </div>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <ResponsiveContainer width="45%" height={130}>
                  <PieChart>
                    <Pie data={PORTFOLIO_DISTRIBUTION} cx="50%" cy="50%" innerRadius={32} outerRadius={52}
                      paddingAngle={3} dataKey="value" strokeWidth={0}>
                      {PORTFOLIO_DISTRIBUTION.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ flex: 1, paddingLeft: 4 }}>
                  {PORTFOLIO_DISTRIBUTION.map((d, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <div style={{ width: 8, height: 8, borderRadius: 2, background: d.color, flexShrink: 0 }} />
                      <span style={{ fontSize: 12, color: 'var(--pb-charcoal)', flex: 1 }}>{d.name}</span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--pb-charcoal)', fontVariantNumeric: 'tabular-nums' }}>{d.value}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </IonCardContent>
          </IonCard>

          {/* Top Bottles */}
          <div className="pb-section-title" style={{ marginTop: 4 }}>Top bouteilles</div>
          <div className="pb-horizontal-scroll">
            {topBottles.map((b, idx) => (
              <IonCard
                key={b.id}
                className="pb-card"
                button
                onClick={() => history.push(`/tabs/cave/bottle/${b.id}`)}
                style={{ minWidth: 190, margin: 0, flexShrink: 0 }}
              >
                <IonCardContent style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <div style={{
                      width: 32, height: 32, borderRadius: 8,
                      background: 'rgba(var(--pb-wine-rgb), 0.08)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 14, color: 'var(--pb-wine)', fontWeight: 800,
                    }}>
                      {idx + 1}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: 13, fontWeight: 600, color: 'var(--pb-charcoal)',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}>
                        {b.domain}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--pb-slate)' }}>
                        {b.vintage}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--pb-charcoal)', fontVariantNumeric: 'tabular-nums' }}>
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
                  borderBottom: i < ACTIVITY_FEED.length - 1 ? '0.5px solid var(--pb-border)' : 'none',
                }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 14, fontWeight: 700,
                    background: a.type === 'hausse' ? 'var(--pb-success-bg)'
                      : a.type === 'alerte' ? 'var(--pb-warning-bg)'
                      : a.type === 'valorisation' ? 'rgba(var(--pb-gold-rgb), 0.1)'
                      : 'rgba(var(--pb-wine-rgb), 0.08)',
                    color: a.type === 'hausse' ? 'var(--pb-success)'
                      : a.type === 'alerte' ? 'var(--pb-warning)'
                      : a.type === 'valorisation' ? 'var(--pb-gold)'
                      : 'var(--pb-wine)',
                  }}>
                    {activityIcons[a.type] || '●'}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--pb-charcoal)' }}>{a.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--pb-slate)', marginTop: 1 }}>{a.detail}</div>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--pb-slate)', flexShrink: 0 }}>{a.time}</span>
                </div>
              ))}
            </IonCardContent>
          </IonCard>
        </div>

        {/* FAB scanner shortcut */}
        <IonFab vertical="bottom" horizontal="end" slot="fixed" style={{ marginBottom: 8, marginRight: 4 }}>
          <IonFabButton
            onClick={() => history.push('/tabs/scanner')}
            style={{
              '--background': 'var(--pb-wine)',
              '--box-shadow': '0 4px 16px rgba(var(--pb-wine-rgb), 0.35)',
            } as any}
          >
            <IonIcon icon={scanOutline} />
          </IonFabButton>
        </IonFab>
      </IonContent>
    </IonPage>
  );
};

export default Dashboard;
