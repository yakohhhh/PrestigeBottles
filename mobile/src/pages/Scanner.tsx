import React, { useState } from 'react';
import {
  IonPage, IonContent, IonFab, IonFabButton, IonIcon, IonButton,
} from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { Camera, CameraResultType } from '@capacitor/camera';
import { simulateCameraCapture, analyzeWineLabel } from '../services/OcrService';
import { estimateValue } from '../services/ValuationService';
import { calculateTrustScore } from '../services/TrustScoreService';
import { Bottle, ScanData } from '../models/Bottle';
import { APPELLATIONS } from '../data/wine-database';
import { KNOWN_DOMAINS } from '../data/wine-database';

const Scanner: React.FC = () => {
  const history = useHistory();
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');

  const performScan = async () => {
    setScanning(true);
    setProgress(0);

    // Step 1: Capture
    setStatusText('Capture en cours...');
    setProgress(10);

    let rawText: string;
    try {
      await Camera.getPhoto({
        quality: 80,
        resultType: CameraResultType.Base64,
        promptLabelHeader: 'Scanner une etiquette',
        promptLabelPhoto: 'Depuis la galerie',
        promptLabelPicture: 'Prendre une photo',
      });
      rawText = simulateCameraCapture();
    } catch {
      rawText = simulateCameraCapture();
    }

    // Step 2: OCR Analysis
    setStatusText('Analyse IA de l\'etiquette...');
    setProgress(30);

    const progressInterval = setInterval(() => {
      setProgress(p => Math.min(p + 5, 85));
    }, 300);

    const scanData = await analyzeWineLabel(rawText);

    clearInterval(progressInterval);
    setProgress(90);
    setStatusText('Valorisation en cours...');

    // Step 3: Valuation
    const valuation = estimateValue(scanData);

    setProgress(95);
    setStatusText('Calcul du score de confiance...');
    await new Promise(r => setTimeout(r, 500));

    // Step 4: Trust Score
    const trustResult = calculateTrustScore(scanData, valuation);

    setProgress(100);
    setStatusText('Analyse terminee !');

    const appData = APPELLATIONS[scanData.detectedAppellation];
    const knownDomain = Object.entries(KNOWN_DOMAINS).find(
      ([name]) => name.toLowerCase() === scanData.detectedDomain.toLowerCase()
    );

    // Build result bottle
    const resultBottle: Bottle = {
      id: `scan-${Date.now()}`,
      domain: scanData.detectedDomain,
      appellation: scanData.detectedAppellation,
      region: knownDomain ? knownDomain[1].region : (appData?.region || 'Autre'),
      vintage: scanData.detectedVintage || new Date().getFullYear(),
      color: 'Rouge',
      qualityTier: scanData.detectedQuality,
      quantity: 1,
      estimatedLow: valuation.estimatedLow,
      estimatedHigh: valuation.estimatedHigh,
      estimatedMid: valuation.estimatedMid,
      trustScore: trustResult.totalScore,
      liquidityScore: valuation.liquidityScore,
      marketTrend: valuation.marketTrend,
      addedAt: new Date().toISOString(),
      scanData,
    };

    // Navigate to result page
    setTimeout(() => {
      setScanning(false);
      history.push('/tabs/scanner/result', {
        bottle: resultBottle,
        trustBreakdown: trustResult,
      });
    }, 600);
  };

  return (
    <IonPage>
      <IonContent fullscreen style={{ '--background': '#0A0A0A' }}>
        <div style={{
          display: 'flex', flexDirection: 'column', height: '100%',
          alignItems: 'center', justifyContent: 'center', position: 'relative',
        }}>
          {!scanning ? (
            /* Ready state */
            <div style={{ textAlign: 'center', padding: '0 32px' }}>
              <div style={{
                width: 280, height: 180, margin: '0 auto 32px',
                position: 'relative',
              }}>
                <div className="scanner-frame">
                  <div className="scanner-corner scanner-corner-tl" />
                  <div className="scanner-corner scanner-corner-tr" />
                  <div className="scanner-corner scanner-corner-bl" />
                  <div className="scanner-corner scanner-corner-br" />
                </div>
                <div style={{
                  position: 'absolute', top: '50%', left: '50%',
                  transform: 'translate(-50%, -50%)',
                  fontSize: 40, opacity: 0.3,
                }}>
                  🍷
                </div>
              </div>

              <h2 style={{ color: '#fff', fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
                Scanner une etiquette
              </h2>
              <p style={{ color: '#9CA3AF', fontSize: 14, marginBottom: 32, lineHeight: 1.5 }}>
                Placez l'etiquette de la bouteille dans le cadre pour une analyse automatique.
              </p>

              <IonButton
                onClick={performScan}
                style={{
                  '--background': 'var(--pb-wine)',
                  '--border-radius': '14px',
                  '--padding-top': '14px',
                  '--padding-bottom': '14px',
                  width: '100%', maxWidth: 300,
                  fontWeight: 700, fontSize: 16,
                } as any}
              >
                Lancer le scan
              </IonButton>

              <div style={{ marginTop: 16 }}>
                <button
                  onClick={performScan}
                  style={{
                    background: 'none', border: 'none', color: '#9CA3AF',
                    fontSize: 13, cursor: 'pointer',
                  }}
                >
                  ou simuler un scan demo
                </button>
              </div>
            </div>
          ) : (
            /* Scanning state */
            <div style={{ textAlign: 'center', padding: '0 32px' }}>
              <div style={{
                width: 280, height: 180, margin: '0 auto 32px',
                position: 'relative',
              }}>
                <div className="scanner-frame">
                  <div className="scanner-corner scanner-corner-tl" />
                  <div className="scanner-corner scanner-corner-tr" />
                  <div className="scanner-corner scanner-corner-bl" />
                  <div className="scanner-corner scanner-corner-br" />
                  <div className="scan-line-anim" />
                </div>
              </div>

              <div style={{
                width: '100%', maxWidth: 280, height: 4, borderRadius: 2,
                background: '#333', margin: '0 auto 16px', overflow: 'hidden',
              }}>
                <div style={{
                  width: `${progress}%`, height: '100%', borderRadius: 2,
                  background: 'linear-gradient(90deg, var(--pb-wine), var(--pb-gold))',
                  transition: 'width 0.3s ease',
                }} />
              </div>

              <p style={{ color: 'var(--pb-gold)', fontSize: 14, fontWeight: 500 }}>
                {statusText}
              </p>
              <p style={{ color: '#666', fontSize: 12, marginTop: 8 }}>
                {progress}%
              </p>
            </div>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Scanner;
