import React, { useMemo } from 'react';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent,
  IonButtons, IonBackButton, IonButton, IonCard, IonCardContent,
} from '@ionic/react';
import { useParams, useHistory } from 'react-router-dom';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';
import { MOCK_BOTTLES } from '../data/mock-bottles';
import ScoreGauge from '../components/ui/ScoreGauge';
import ScoreBar from '../components/ui/ScoreBar';
import TrendBadge from '../components/ui/TrendBadge';

const BottleDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const history = useHistory();
  const bottle = MOCK_BOTTLES.find(b => b.id === id);

  const priceHistory = useMemo(() => {
    if (!bottle) return [];
    const base = bottle.estimatedMid;
    return ['Jun', 'Jul', 'Aou', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Fev'].map((m, i) => ({
      month: m,
      value: Math.round(base * (0.92 + (i * 0.01) + (Math.sin(i) * 0.02))),
    }));
  }, [bottle]);

  const auctionHistory = useMemo(() => {
    if (!bottle) return [];
    const base = bottle.estimatedMid;
    return [
      { date: '15/02/2025', house: 'Christie\'s', price: Math.round(base * 1.05), variance: '+5%' },
      { date: '20/01/2025', house: 'Sotheby\'s', price: Math.round(base * 0.98), variance: '-2%' },
      { date: '05/12/2024', house: 'iDealwine', price: Math.round(base * 1.02), variance: '+2%' },
      { date: '18/10/2024', house: 'Artcurial', price: Math.round(base * 0.95), variance: '-5%' },
      { date: '02/09/2024', house: 'Christie\'s', price: Math.round(base * 0.93), variance: '-7%' },
    ];
  }, [bottle]);

  if (!bottle) {
    return (
      <IonPage>
        <IonContent>
          <div style={{
            padding: 40, textAlign: 'center',
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', height: '100%',
          }}>
            <div style={{
              width: 64, height: 64, borderRadius: 16,
              background: 'rgba(var(--pb-wine-rgb), 0.08)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              marginBottom: 16,
            }}>
              <span style={{ fontSize: 28 }}>🍷</span>
            </div>
            <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--pb-charcoal)' }}>Bouteille introuvable.</p>
            <IonButton onClick={() => history.goBack()}
              style={{ '--background': 'var(--pb-wine)', '--border-radius': '12px', fontWeight: 600, marginTop: 12 } as any}>
              Retour
            </IonButton>
          </div>
        </IonContent>
      </IonPage>
    );
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/tabs/cave" text="" />
          </IonButtons>
          <IonTitle>{bottle.domain}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div style={{ padding: '8px 16px' }}>
          {/* Hero Card */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: '24px 20px', textAlign: 'center' }}>
              <div style={{
                width: 72, height: 72, borderRadius: 18, margin: '0 auto 16px',
                background: 'linear-gradient(135deg, rgba(var(--pb-wine-rgb), 0.12), rgba(var(--pb-gold-rgb), 0.08))',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 32, border: '1px solid rgba(var(--pb-wine-rgb), 0.08)',
              }}>
                🍷
              </div>
              <h2 style={{
                fontSize: 22, fontWeight: 800, color: 'var(--pb-charcoal)',
                margin: '0 0 4px', letterSpacing: -0.3,
              }}>
                {bottle.domain}
              </h2>
              <div style={{ fontSize: 14, color: 'var(--pb-slate)', marginBottom: 10 }}>
                {bottle.vintage} · {bottle.appellation}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginBottom: 4 }}>
                <span className="pb-badge pb-badge-wine">{bottle.region}</span>
                <span className="pb-badge pb-badge-gold">{bottle.qualityTier}</span>
              </div>
              {bottle.quantity > 1 && (
                <div style={{ fontSize: 12, color: 'var(--pb-slate)', marginTop: 6 }}>
                  {bottle.quantity} bouteilles
                </div>
              )}
            </IonCardContent>
          </IonCard>

          {/* Valuation */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div>
                  <div className="pb-label">Estimation unitaire</div>
                  <div style={{
                    fontSize: 28, fontWeight: 800, color: 'var(--pb-charcoal)',
                    fontVariantNumeric: 'tabular-nums', letterSpacing: -0.5, lineHeight: 1.1, marginTop: 2,
                  }}>
                    {bottle.estimatedMid.toLocaleString('fr-FR')} €
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--pb-slate)', marginTop: 4 }}>
                    {bottle.estimatedLow.toLocaleString('fr-FR')} € — {bottle.estimatedHigh.toLocaleString('fr-FR')} €
                  </div>
                </div>
                <TrendBadge trend={bottle.marketTrend} size="md" />
              </div>
              {bottle.quantity > 1 && (
                <div style={{
                  padding: '10px 14px', borderRadius: 12,
                  background: 'rgba(var(--pb-gold-rgb), 0.06)',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  border: '1px solid rgba(var(--pb-gold-rgb), 0.08)',
                }}>
                  <span style={{ fontSize: 13, color: 'var(--pb-slate)', fontWeight: 500 }}>Valeur totale du lot</span>
                  <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--pb-charcoal)', fontVariantNumeric: 'tabular-nums' }}>
                    {(bottle.estimatedMid * bottle.quantity).toLocaleString('fr-FR')} €
                  </span>
                </div>
              )}
            </IonCardContent>
          </IonCard>

          {/* Trust Score */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: '18px 18px 14px', textAlign: 'center' }}>
              <ScoreGauge score={bottle.trustScore} size={120} label="Score de confiance" />
              <div style={{ marginTop: 14 }}>
                <div className="pb-label" style={{ marginBottom: 6 }}>Liquidite</div>
                <ScoreBar score={bottle.liquidityScore} height={5} showLabel />
              </div>
            </IonCardContent>
          </IonCard>

          {/* Price Evolution */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--pb-charcoal)', marginBottom: 12, letterSpacing: -0.2 }}>
                Evolution du prix
              </div>
              <ResponsiveContainer width="100%" height={150}>
                <AreaChart data={priceHistory}>
                  <defs>
                    <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--pb-chart-stroke)" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="var(--pb-chart-stroke)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'var(--pb-chart-axis)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--pb-chart-axis)' }} axisLine={false} tickLine={false} width={40}
                    tickFormatter={(v: number) => `${v}`} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--pb-surface)', border: '1px solid var(--pb-border)',
                      borderRadius: 10, fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                    }}
                    formatter={(v: number) => [`${v.toLocaleString('fr-FR')} €`, 'Prix']}
                  />
                  <Area type="monotone" dataKey="value" stroke="var(--pb-chart-stroke)" strokeWidth={2.5} fill="url(#colorPrice)" />
                </AreaChart>
              </ResponsiveContainer>
            </IonCardContent>
          </IonCard>

          {/* Auction History */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 18 }}>
              <div className="pb-section-title">Historique encheres</div>
              {auctionHistory.map((a, i) => (
                <div key={i} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '10px 0',
                  borderBottom: i < auctionHistory.length - 1 ? '0.5px solid var(--pb-border)' : 'none',
                }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--pb-charcoal)' }}>{a.house}</div>
                    <div style={{ fontSize: 11, color: 'var(--pb-slate)', marginTop: 1 }}>{a.date}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{
                      fontSize: 14, fontWeight: 700, color: 'var(--pb-charcoal)',
                      fontVariantNumeric: 'tabular-nums',
                    }}>
                      {a.price.toLocaleString('fr-FR')} €
                    </div>
                    <div style={{
                      fontSize: 11, fontWeight: 600,
                      color: a.variance.startsWith('+') ? 'var(--pb-success)' : 'var(--pb-danger)',
                    }}>
                      {a.variance} vs estimation
                    </div>
                  </div>
                </div>
              ))}
            </IonCardContent>
          </IonCard>

          {/* Actions */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
            <button style={{
              flex: 1, padding: '14px 16px', border: 'none', borderRadius: 12,
              background: 'var(--pb-wine)', color: 'var(--pb-on-wine)',
              fontSize: 14, fontWeight: 700, cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(var(--pb-wine-rgb), 0.25)',
            }}>
              Rapport
            </button>
            <button style={{
              flex: 1, padding: '14px 16px',
              background: 'transparent', border: '1px solid var(--pb-border)',
              borderRadius: 12, fontSize: 14, fontWeight: 600,
              color: 'var(--pb-charcoal)', cursor: 'pointer',
            }}>
              Vendre
            </button>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default BottleDetail;
