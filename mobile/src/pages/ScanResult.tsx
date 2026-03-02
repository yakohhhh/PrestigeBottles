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
import { MOCK_BOTTLES } from '../data/mock-bottles';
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
          <div style={{ padding: 32, textAlign: 'center' }}>
            <p>Aucun resultat. Lancez un scan.</p>
            <IonButton onClick={() => history.replace('/tabs/scanner')}>Retour au scanner</IonButton>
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
            <IonCardContent style={{ padding: 20, textAlign: 'center' }}>
              <div style={{ fontSize: 13, color: 'var(--pb-slate)', fontWeight: 500, marginBottom: 4 }}>
                Analyse terminee
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--pb-charcoal)', marginBottom: 4 }}>
                {bottle.domain}
              </h2>
              <div style={{ fontSize: 14, color: 'var(--pb-slate)', marginBottom: 20 }}>
                {bottle.vintage} · {bottle.appellation}
              </div>
              <ScoreGauge score={bottle.trustScore} size={140} label="Trust Score" />
            </IonCardContent>
          </IonCard>

          {/* Valuation Card */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16 }}>
              <div className="pb-section-title" style={{ marginBottom: 12 }}>Estimation de valeur</div>
              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--pb-charcoal)' }}>
                  {bottle.estimatedMid.toLocaleString('fr-FR')} €
                </div>
                <div style={{ fontSize: 13, color: 'var(--pb-slate)', marginTop: 4 }}>
                  Fourchette : {bottle.estimatedLow.toLocaleString('fr-FR')} € — {bottle.estimatedHigh.toLocaleString('fr-FR')} €
                </div>
              </div>

              {/* Range bar */}
              <div style={{ position: 'relative', height: 8, borderRadius: 4, background: 'var(--pb-border)', marginBottom: 16 }}>
                <div style={{
                  position: 'absolute', left: '18%', right: '18%',
                  height: '100%', borderRadius: 4,
                  background: 'linear-gradient(90deg, var(--pb-wine), var(--pb-gold))',
                }} />
                <div style={{
                  position: 'absolute', left: '50%', top: -4,
                  transform: 'translateX(-50%)',
                  width: 16, height: 16, borderRadius: 8,
                  background: 'var(--pb-wine)', border: '3px solid var(--pb-surface)',
                }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <div>
                  <div className="pb-label">Liquidite</div>
                  <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--pb-charcoal)' }}>{bottle.liquidityScore}/100</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div className="pb-label">Qualite</div>
                  <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--pb-charcoal)' }}>{bottle.qualityTier}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="pb-label">Tendance</div>
                  <TrendBadge trend={bottle.marketTrend} size="md" />
                </div>
              </div>
            </IonCardContent>
          </IonCard>

          {/* Trust Score Breakdown */}
          {breakdown.length > 0 && (
            <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
              <IonCardContent style={{ padding: 16 }}>
                <div className="pb-section-title">Detail du score</div>
                {breakdown.map((item, i) => (
                  <div key={i} style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--pb-charcoal)' }}>{item.label}</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--pb-charcoal)' }}>
                        {item.score}/{item.maxScore}
                      </span>
                    </div>
                    <ScoreBar score={item.score} maxScore={item.maxScore} height={6} />
                    <div style={{ fontSize: 11, color: 'var(--pb-slate)', marginTop: 2 }}>{item.description}</div>
                  </div>
                ))}
              </IonCardContent>
            </IonCard>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 24 }}>
            <IonButton
              expand="block"
              disabled={added}
              onClick={handleAddToCave}
              style={{
                '--background': added ? 'var(--pb-success)' : 'var(--pb-wine)',
                '--border-radius': '14px',
                fontWeight: 700,
              } as any}
            >
              {added ? '✓ Ajoutee a ma cave' : 'Ajouter a ma cave'}
            </IonButton>
            <IonButton
              expand="block"
              fill="outline"
              onClick={() => history.replace('/tabs/scanner')}
              style={{ '--border-radius': '14px', '--border-color': 'var(--pb-border)', fontWeight: 600 } as any}
            >
              Scanner une autre bouteille
            </IonButton>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default ScanResult;
