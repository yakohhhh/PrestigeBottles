import React, { useState } from 'react';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent,
  IonCard, IonCardContent, IonButton, IonInput,
  IonToggle, IonItem, IonLabel,
} from '@ionic/react';
import { Bottle } from '../models/Bottle';
import { ReportType, REPORT_CONFIGS } from '../models/Report';
import { MOCK_BOTTLES } from '../data/mock-bottles';
import { generateReport, shareReport } from '../services/PdfService';

const Reports: React.FC = () => {
  const [selectedType, setSelectedType] = useState<ReportType>('succession');
  const [notaryMode, setNotaryMode] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);

  const config = REPORT_CONFIGS.find(c => c.type === selectedType)!;

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const blob = await generateReport(MOCK_BOTTLES, selectedType, {
        recipient: recipient || undefined,
        notaryMode,
      });
      const filename = `rapport-${selectedType}-${Date.now()}.pdf`;
      await shareReport(blob, filename);
      setGenerated(true);
    } catch (e) {
      console.error('Report generation failed:', e);
    }
    setGenerating(false);
  };

  const totalBottles = MOCK_BOTTLES.reduce((s, b) => s + b.quantity, 0);
  const totalValue = MOCK_BOTTLES.reduce((s, b) => s + b.estimatedMid * b.quantity, 0);
  const avgScore = Math.round(MOCK_BOTTLES.reduce((s, b) => s + b.trustScore, 0) / MOCK_BOTTLES.length);

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Rapports</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div style={{ padding: '8px 16px' }}>
          {/* Report Type Selection */}
          <div className="pb-section-title">Type de rapport</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
            {REPORT_CONFIGS.map(rc => {
              const isSelected = selectedType === rc.type;
              return (
                <IonCard
                  key={rc.type}
                  className="pb-card"
                  button
                  onClick={() => { setSelectedType(rc.type); setGenerated(false); }}
                  style={{
                    margin: 0,
                    border: isSelected ? '1.5px solid var(--pb-wine)' : '0.5px solid var(--pb-border)',
                    background: isSelected ? 'rgba(var(--pb-wine-rgb), 0.03)' : 'var(--pb-surface)',
                  }}
                >
                  <IonCardContent style={{ padding: 14 }}>
                    <div style={{
                      fontSize: 14, fontWeight: 700,
                      color: isSelected ? 'var(--pb-wine)' : 'var(--pb-charcoal)',
                      marginBottom: 4, letterSpacing: -0.2,
                    }}>
                      {rc.label.replace('Rapport ', '')}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--pb-slate)', lineHeight: 1.4 }}>
                      {rc.description.substring(0, 60)}...
                    </div>
                    {rc.requiresPremium && (
                      <span className="pb-badge pb-badge-gold" style={{ marginTop: 8, fontSize: 10 }}>
                        Premium
                      </span>
                    )}
                  </IonCardContent>
                </IonCard>
              );
            })}
          </div>

          {/* Selected Report Detail */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 18 }}>
              <h3 style={{
                fontSize: 16, fontWeight: 700, color: 'var(--pb-charcoal)',
                marginBottom: 8, letterSpacing: -0.2,
              }}>
                {config.label}
              </h3>
              <p style={{ fontSize: 13, color: 'var(--pb-slate)', lineHeight: 1.5, marginBottom: 14 }}>
                {config.description}
              </p>
              <div>
                {config.features.map((f, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <div style={{
                      width: 18, height: 18, borderRadius: 5,
                      background: 'var(--pb-success-bg)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <span style={{ color: 'var(--pb-success)', fontSize: 11, fontWeight: 700 }}>✓</span>
                    </div>
                    <span style={{ fontSize: 13, color: 'var(--pb-charcoal)' }}>{f}</span>
                  </div>
                ))}
              </div>
            </IonCardContent>
          </IonCard>

          {/* Notary Mode */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16 }}>
              <IonItem lines="none" style={{ '--padding-start': '0', '--inner-padding-end': '0', '--background': 'transparent' }}>
                <IonLabel>
                  <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--pb-charcoal)' }}>Mode Notaire</h3>
                  <p style={{ fontSize: 12, color: 'var(--pb-slate)' }}>Rapport adapte aux successions</p>
                </IonLabel>
                <IonToggle
                  checked={notaryMode}
                  onIonChange={(e) => setNotaryMode(e.detail.checked)}
                  style={{ '--track-background-checked': 'var(--pb-wine)' } as any}
                />
              </IonItem>

              {notaryMode && (
                <div style={{ marginTop: 12 }}>
                  <IonInput
                    value={recipient}
                    onIonInput={(e) => setRecipient(e.detail.value || '')}
                    placeholder="Nom du destinataire (notaire, heritier...)"
                    fill="outline"
                    style={{ '--border-radius': '10px', fontSize: 14 } as any}
                  />
                </div>
              )}
            </IonCardContent>
          </IonCard>

          {/* Preview summary */}
          <IonCard className="pb-card" style={{ margin: '0 0 16px' }}>
            <IonCardContent style={{ padding: 18 }}>
              <div className="pb-section-title" style={{ marginBottom: 10 }}>Apercu</div>
              {[
                { label: 'Bouteilles incluses', value: `${totalBottles}` },
                { label: 'Valorisation totale', value: `${totalValue.toLocaleString('fr-FR')} €` },
                { label: 'Score moyen', value: `${avgScore}/100` },
              ].map((item, i) => (
                <div key={i} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '8px 0',
                  borderBottom: i < 2 ? '0.5px solid var(--pb-border)' : 'none',
                }}>
                  <span className="pb-label">{item.label}</span>
                  <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--pb-charcoal)', fontVariantNumeric: 'tabular-nums' }}>
                    {item.value}
                  </span>
                </div>
              ))}
            </IonCardContent>
          </IonCard>

          {/* Generate Button */}
          <button
            onClick={handleGenerate}
            disabled={generating}
            style={{
              width: '100%', padding: '16px 24px', border: 'none',
              borderRadius: 14, fontSize: 16, fontWeight: 700,
              cursor: generating ? 'wait' : 'pointer',
              background: generated ? 'var(--pb-success)' : 'var(--pb-wine)',
              color: 'var(--pb-on-wine)',
              boxShadow: generated ? 'none' : '0 4px 16px rgba(var(--pb-wine-rgb), 0.3)',
              marginBottom: 24,
              transition: 'all 0.3s ease',
              opacity: generating ? 0.7 : 1,
            }}
          >
            {generating ? 'Generation en cours...' : generated ? '✓ Rapport genere' : 'Generer le rapport PDF'}
          </button>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Reports;
