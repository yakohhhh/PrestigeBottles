import React, { useEffect, useState } from 'react';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent,
  IonButton, IonButtons, IonBackButton, IonCard, IonCardContent,
} from '@ionic/react';
import { useHistory, useLocation } from 'react-router-dom';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Bottle } from '../models/Bottle';
import { TrustScoreResult, getScoreBreakdown } from '../services/TrustScoreService';
import ScoreGauge from '../components/ui/ScoreGauge';
import ScoreBar from '../components/ui/ScoreBar';
import TrendBadge from '../components/ui/TrendBadge';
import { saveBottles, loadBottles } from '../services/StorageService';

interface LocationState {
  bottle: Bottle;
  trustBreakdown: TrustScoreResult;
}

const ScanResult: React.FC = () => {
  const history = useHistory();
  const location = useLocation<LocationState>();
  const [added, setAdded] = useState(false);

  const bottle = location.state?.bottle;
  const trustBreakdown = location.state?.trustBreakdown;

  useEffect(() => {
    try { Haptics.impact({ style: ImpactStyle.Medium }); } catch {}
  }, []);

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
            <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--pb-charcoal)', marginBottom: 4 }}>
              Aucun resultat
            </p>
            <p style={{ fontSize: 13, color: 'var(--pb-slate)', marginBottom: 20 }}>
              Lancez un scan pour obtenir une estimation.
            </p>
            <IonButton onClick={() => history.replace('/tabs/scanner')}
              style={{ '--background': 'var(--pb-wine)', '--border-radius': '12px', fontWeight: 600 } as any}>
              Retour au scanner
            </IonButton>
          </div>
        </IonContent>
      </IonPage>
    );
  }

  const breakdown = trustBreakdown ? getScoreBreakdown(trustBreakdown) : [];

  const handleAddToCave = async () => {
    const existing = await loadBottles();
    const all = [...existing, bottle];
    await saveBottles(all);
    setAdded(true);
    try { Haptics.impact({ style: ImpactStyle.Heavy }); } catch {}
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/tabs/scanner" text="Scanner" />
          </IonButtons>
          <IonTitle>Resultat</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div style={{ padding: '8px 16px' }}>
          {/* Main Result Card */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px', overflow: 'visible' }}>
            <IonCardContent style={{ padding: '24px 20px', textAlign: 'center' }}>
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '3px 10px', borderRadius: 6,
                background: 'var(--pb-success-bg)', color: 'var(--pb-success)',
                fontSize: 11, fontWeight: 600, marginBottom: 12,
              }}>
                ✓ Analyse terminee
              </div>
              <h2 style={{
                fontSize: 22, fontWeight: 800, color: 'var(--pb-charcoal)',
                marginBottom: 4, letterSpacing: -0.3,
              }}>
                {bottle.domain}
              </h2>
              <div style={{
                fontSize: 14, color: 'var(--pb-slate)', marginBottom: 24,
              }}>
                {bottle.vintage} · {bottle.appellation}
              </div>
              <ScoreGauge score={bottle.trustScore} size={150} label="Trust Score" />
            </IonCardContent>
          </IonCard>

          {/* Valuation Card */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 18 }}>
              <div className="pb-section-title" style={{ marginBottom: 14 }}>Estimation de valeur</div>
              <div style={{ textAlign: 'center', marginBottom: 18 }}>
                <div style={{
                  fontSize: 32, fontWeight: 800, color: 'var(--pb-charcoal)',
                  fontVariantNumeric: 'tabular-nums', letterSpacing: -0.5,
                }}>
                  {bottle.estimatedMid.toLocaleString('fr-FR')} €
                </div>
                <div style={{ fontSize: 13, color: 'var(--pb-slate)', marginTop: 6 }}>
                  Fourchette : {bottle.estimatedLow.toLocaleString('fr-FR')} € — {bottle.estimatedHigh.toLocaleString('fr-FR')} €
                </div>
              </div>

              {/* Range bar */}
              <div style={{
                position: 'relative', height: 6, borderRadius: 3,
                background: 'var(--pb-border)', marginBottom: 20,
              }}>
                <div style={{
                  position: 'absolute', left: '18%', right: '18%',
                  height: '100%', borderRadius: 3,
                  background: 'linear-gradient(90deg, var(--pb-wine), var(--pb-gold))',
                }} />
                <div style={{
                  position: 'absolute', left: '50%', top: -5,
                  transform: 'translateX(-50%)',
                  width: 16, height: 16, borderRadius: 8,
                  background: 'var(--pb-wine)', border: '3px solid var(--pb-surface)',
                  boxShadow: '0 1px 4px rgba(0,0,0,0.15)',
                }} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <div style={{ textAlign: 'center' }}>
                  <div className="pb-label">Liquidite</div>
                  <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--pb-charcoal)', marginTop: 2 }}>
                    {bottle.liquidityScore}
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div className="pb-label">Qualite</div>
                  <div style={{ fontWeight: 600, fontSize: 12, color: 'var(--pb-charcoal)', marginTop: 4 }}>
                    {bottle.qualityTier}
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div className="pb-label">Tendance</div>
                  <div style={{ marginTop: 4, display: 'flex', justifyContent: 'center' }}>
                    <TrendBadge trend={bottle.marketTrend} size="md" />
                  </div>
                </div>
              </div>
            </IonCardContent>
          </IonCard>

          {/* Trust Score Breakdown */}
          {breakdown.length > 0 && (
            <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
              <IonCardContent style={{ padding: 18 }}>
                <div className="pb-section-title">Detail du score</div>
                {breakdown.map((item, i) => (
                  <div key={i} style={{ marginBottom: i < breakdown.length - 1 ? 14 : 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--pb-charcoal)' }}>{item.label}</span>
                      <span style={{
                        fontSize: 13, fontWeight: 700, color: 'var(--pb-charcoal)',
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                        {item.score}/{item.maxScore}
                      </span>
                    </div>
                    <ScoreBar score={item.score} maxScore={item.maxScore} height={5} />
                    <div style={{ fontSize: 11, color: 'var(--pb-slate)', marginTop: 4 }}>{item.description}</div>
                  </div>
                ))}
              </IonCardContent>
            </IonCard>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 24 }}>
            <button
              disabled={added}
              onClick={handleAddToCave}
              style={{
                width: '100%', padding: '16px 24px', border: 'none',
                borderRadius: 14, fontSize: 15, fontWeight: 700,
                cursor: added ? 'default' : 'pointer',
                background: added ? 'var(--pb-success)' : 'var(--pb-wine)',
                color: 'var(--pb-on-wine)',
                boxShadow: added ? 'none' : '0 4px 16px rgba(var(--pb-wine-rgb), 0.3)',
                transition: 'all 0.3s ease',
              }}
            >
              {added ? '✓ Ajoutee a ma cave' : 'Ajouter a ma cave'}
            </button>
            <button
              onClick={() => history.replace('/tabs/scanner')}
              style={{
                width: '100%', padding: '14px 24px',
                background: 'transparent', border: '1px solid var(--pb-border)',
                borderRadius: 14, fontSize: 15, fontWeight: 600,
                color: 'var(--pb-charcoal)', cursor: 'pointer',
              }}
            >
              Scanner une autre bouteille
            </button>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default ScanResult;
