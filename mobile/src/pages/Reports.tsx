import React, { useState } from 'react';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent,
  IonCard, IonCardContent, IonButton, IonInput, IonSelect,
  IonSelectOption, IonToggle, IonItem, IonLabel,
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
            {REPORT_CONFIGS.map(rc => (
              <IonCard
                key={rc.type}
                className="pb-card"
                button
                onClick={() => { setSelectedType(rc.type); setGenerated(false); }}
                style={{
                  margin: 0,
                  border: selectedType === rc.type ? '2px solid var(--pb-wine)' : '1px solid var(--pb-border)',
                }}
              >
                <IonCardContent style={{ padding: 14 }}>
                  <div style={{
                    fontSize: 14, fontWeight: 600,
                    color: selectedType === rc.type ? 'var(--pb-wine)' : 'var(--pb-charcoal)',
                    marginBottom: 4,
                  }}>
                    {rc.label.replace('Rapport ', '')}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--pb-slate)', lineHeight: 1.4 }}>
                    {rc.description.substring(0, 60)}...
                  </div>
                  {rc.requiresPremium && (
                    <span className="pb-badge pb-badge-gold" style={{ marginTop: 6, fontSize: 10 }}>
                      Premium
                    </span>
                  )}
                </IonCardContent>
              </IonCard>
            ))}
          </div>

          {/* Selected Report Detail */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--pb-charcoal)', marginBottom: 8 }}>
                {config.label}
              </h3>
              <p style={{ fontSize: 13, color: 'var(--pb-slate)', lineHeight: 1.5, marginBottom: 12 }}>
                {config.description}
              </p>
              <div>
                {config.features.map((f, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ color: 'var(--pb-success)', fontSize: 14 }}>✓</span>
                    <span style={{ fontSize: 13, color: 'var(--pb-charcoal)' }}>{f}</span>
                  </div>
                ))}
              </div>
            </IonCardContent>
          </IonCard>

          {/* Notary Mode */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16 }}>
              <IonItem lines="none" style={{ '--padding-start': '0', '--inner-padding-end': '0' }}>
                <IonLabel>
                  <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--pb-charcoal)' }}>Mode Notaire</h3>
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
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: 16 }}>
              <div className="pb-section-title">Apercu</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="pb-label">Bouteilles incluses</span>
                <span style={{ fontWeight: 600, color: 'var(--pb-charcoal)' }}>
                  {MOCK_BOTTLES.reduce((s, b) => s + b.quantity, 0)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="pb-label">Valorisation totale</span>
                <span style={{ fontWeight: 600, color: 'var(--pb-charcoal)' }}>
                  {MOCK_BOTTLES.reduce((s, b) => s + b.estimatedMid * b.quantity, 0).toLocaleString('fr-FR')} €
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="pb-label">Score moyen</span>
                <span style={{ fontWeight: 600, color: 'var(--pb-charcoal)' }}>
                  {Math.round(MOCK_BOTTLES.reduce((s, b) => s + b.trustScore, 0) / MOCK_BOTTLES.length)}/100
                </span>
              </div>
            </IonCardContent>
          </IonCard>

          {/* Generate Button */}
          <IonButton
            expand="block"
            onClick={handleGenerate}
            disabled={generating}
            style={{
              '--background': generated ? 'var(--pb-success)' : 'var(--pb-wine)',
              '--border-radius': '14px',
              '--padding-top': '14px',
              '--padding-bottom': '14px',
              fontWeight: 700, fontSize: 16,
              marginBottom: 24,
            } as any}
          >
            {generating ? 'Generation en cours...' : generated ? '✓ Rapport genere' : 'Generer le rapport PDF'}
          </IonButton>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Reports;
