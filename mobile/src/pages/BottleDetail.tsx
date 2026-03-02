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
import ChartCard from '../components/ui/ChartCard';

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
          <div style={{ padding: 32, textAlign: 'center' }}>
            <p>Bouteille introuvable.</p>
            <IonButton onClick={() => history.goBack()}>Retour</IonButton>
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
            <IonCardContent style={{ padding: 20, textAlign: 'center' }}>
              <div style={{
                width: 80, height: 80, borderRadius: 20, margin: '0 auto 16px',
                background: 'rgba(var(--pb-wine-rgb), 0.08)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 36,
              }}>
                🍷
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--pb-charcoal)', margin: '0 0 4px' }}>
                {bottle.domain}
              </h2>
              <div style={{ fontSize: 14, color: 'var(--pb-slate)', marginBottom: 4 }}>
                {bottle.vintage} · {bottle.appellation}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 4 }}>
                <span className="pb-badge pb-badge-wine">{bottle.region}</span>
                <span className="pb-badge pb-badge-gold">{bottle.qualityTier}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--pb-slate)' }}>
                {bottle.quantity} bouteille{bottle.quantity > 1 ? 's' : ''}
              </div>
            </IonCardContent>
          </IonCard>

          {/* Valuation */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div>
                  <div className="pb-label">Estimation unitaire</div>
                  <div className="pb-value-large">{bottle.estimatedMid.toLocaleString('fr-FR')} €</div>
                  <div style={{ fontSize: 12, color: 'var(--pb-slate)', marginTop: 2 }}>
                    {bottle.estimatedLow.toLocaleString('fr-FR')} € — {bottle.estimatedHigh.toLocaleString('fr-FR')} €
                  </div>
                </div>
                <TrendBadge trend={bottle.marketTrend} size="md" />
              </div>
              {bottle.quantity > 1 && (
                <div style={{
                  padding: '10px 14px', borderRadius: 12,
                  background: 'rgba(var(--pb-gold-rgb), 0.08)',
                  display: 'flex', justifyContent: 'space-between',
                }}>
                  <span style={{ fontSize: 13, color: 'var(--pb-slate)' }}>Valeur totale du lot</span>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--pb-charcoal)' }}>
                    {(bottle.estimatedMid * bottle.quantity).toLocaleString('fr-FR')} €
                  </span>
                </div>
              )}
            </IonCardContent>
          </IonCard>

          {/* Trust Score */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16, textAlign: 'center' }}>
              <ScoreGauge score={bottle.trustScore} size={120} label="Score de confiance" />
              <div style={{ marginTop: 16, display: 'flex', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div className="pb-label">Liquidite</div>
                  <ScoreBar score={bottle.liquidityScore} height={6} showLabel />
                </div>
              </div>
            </IonCardContent>
          </IonCard>

          {/* Price Evolution */}
          <ChartCard title="Evolution du prix">
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={priceHistory}>
                <defs>
                  <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#722F37" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#722F37" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#78716C' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#78716C' }} axisLine={false} tickLine={false} width={40}
                  tickFormatter={(v: number) => `${v}`} />
                <Tooltip
                  contentStyle={{ background: 'var(--pb-surface)', border: '1px solid var(--pb-border)', borderRadius: 10, fontSize: 12 }}
                  formatter={(v: number) => [`${v.toLocaleString('fr-FR')} €`, 'Prix']}
                />
                <Area type="monotone" dataKey="value" stroke="#722F37" strokeWidth={2} fill="url(#colorPrice)" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Auction History */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16 }}>
              <div className="pb-section-title">Historique encheres</div>
              {auctionHistory.map((a, i) => (
                <div key={i} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '8px 0',
                  borderBottom: i < auctionHistory.length - 1 ? '1px solid var(--pb-border)' : 'none',
                }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--pb-charcoal)' }}>{a.house}</div>
                    <div style={{ fontSize: 11, color: 'var(--pb-slate)' }}>{a.date}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--pb-charcoal)' }}>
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
            <IonButton expand="block" style={{ flex: 1, '--background': 'var(--pb-wine)', '--border-radius': '12px', fontWeight: 600 } as any}>
              Rapport
            </IonButton>
            <IonButton expand="block" fill="outline" style={{ flex: 1, '--border-radius': '12px', fontWeight: 600 } as any}>
              Vendre
            </IonButton>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default BottleDetail;
