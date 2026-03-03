import React, { useState } from 'react';
import {
  IonPage, IonContent,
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

  const runAnalysis = async (rawText: string) => {
    setStatusText('Analyse IA de l\'etiquette...');
    setProgress(30);

    const progressInterval = setInterval(() => {
      setProgress(p => Math.min(p + 5, 85));
    }, 300);

    const scanData = await analyzeWineLabel(rawText);

    clearInterval(progressInterval);
    setProgress(90);
    setStatusText('Valorisation en cours...');

    const valuation = estimateValue(scanData);

    setProgress(95);
    setStatusText('Calcul du score de confiance...');
    await new Promise(r => setTimeout(r, 500));

    const trustResult = calculateTrustScore(scanData, valuation);

    setProgress(100);
    setStatusText('Analyse terminee !');

    const appData = APPELLATIONS[scanData.detectedAppellation];
    const knownDomain = Object.entries(KNOWN_DOMAINS).find(
      ([name]) => name.toLowerCase() === scanData.detectedDomain.toLowerCase()
    );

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

    setTimeout(() => {
      setScanning(false);
      history.push('/tabs/scanner/result', {
        bottle: resultBottle,
        trustBreakdown: trustResult,
      });
    }, 600);
  };

  const performRealScan = async () => {
    setScanning(true);
    setProgress(0);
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
      // Prototype: real OCR not yet integrated, simulating text extraction from captured image
      rawText = simulateCameraCapture();
    } catch {
      setScanning(false);
      return;
    }

    await runAnalysis(rawText);
  };

  const performDemoScan = async () => {
    setScanning(true);
    setProgress(0);
    setStatusText('Simulation en cours...');
    setProgress(10);

    const rawText = simulateCameraCapture();
    await runAnalysis(rawText);
  };

  const steps = [
    { label: 'Capture', threshold: 10 },
    { label: 'Analyse IA', threshold: 30 },
    { label: 'Valorisation', threshold: 90 },
    { label: 'Score', threshold: 95 },
  ];

  return (
    <IonPage>
      <IonContent fullscreen scrollY={false} style={{ '--background': 'var(--pb-scanner-bg)' }}>
        <div style={{
          display: 'flex', flexDirection: 'column', height: '100%',
          alignItems: 'center', justifyContent: 'center', position: 'relative',
        }}>
          {!scanning ? (
            <div style={{ textAlign: 'center', padding: '0 32px', width: '100%', maxWidth: 360 }}>
              {/* Scanner frame */}
              <div style={{
                width: 260, height: 170, margin: '0 auto 40px',
                position: 'relative',
              }}>
                <div style={{
                  position: 'absolute', inset: 0,
                  border: '1.5px solid rgba(var(--pb-gold-rgb), 0.2)',
                  borderRadius: 16,
                }}>
                  <div style={{ position: 'absolute', width: 28, height: 28, top: -1.5, left: -1.5, borderTop: '3px solid var(--pb-gold)', borderLeft: '3px solid var(--pb-gold)', borderRadius: '16px 0 0 0' }} />
                  <div style={{ position: 'absolute', width: 28, height: 28, top: -1.5, right: -1.5, borderTop: '3px solid var(--pb-gold)', borderRight: '3px solid var(--pb-gold)', borderRadius: '0 16px 0 0' }} />
                  <div style={{ position: 'absolute', width: 28, height: 28, bottom: -1.5, left: -1.5, borderBottom: '3px solid var(--pb-gold)', borderLeft: '3px solid var(--pb-gold)', borderRadius: '0 0 0 16px' }} />
                  <div style={{ position: 'absolute', width: 28, height: 28, bottom: -1.5, right: -1.5, borderBottom: '3px solid var(--pb-gold)', borderRight: '3px solid var(--pb-gold)', borderRadius: '0 0 16px 0' }} />
                </div>

                <div style={{
                  position: 'absolute', top: '50%', left: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: 60, height: 60, borderRadius: 16,
                  background: 'rgba(var(--pb-gold-rgb), 0.06)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: '1px solid rgba(var(--pb-gold-rgb), 0.1)',
                }}>
                  <span style={{ fontSize: 28, opacity: 0.4 }}>🍷</span>
                </div>
              </div>

              <h2 style={{
                color: 'var(--pb-on-wine)', fontSize: 22, fontWeight: 700,
                marginBottom: 8, letterSpacing: -0.3,
              }}>
                Scanner une etiquette
              </h2>
              <p style={{
                color: 'rgba(255,255,255,0.4)', fontSize: 14,
                marginBottom: 36, lineHeight: 1.5,
              }}>
                Placez l'etiquette de la bouteille dans le cadre pour une analyse automatique.
              </p>

              <button
                onClick={performRealScan}
                style={{
                  width: '100%', padding: '16px 24px',
                  background: 'var(--pb-wine)', color: 'var(--pb-on-wine)',
                  border: 'none', borderRadius: 14,
                  fontSize: 16, fontWeight: 700, cursor: 'pointer',
                  boxShadow: '0 4px 20px rgba(var(--pb-wine-rgb), 0.4)',
                  letterSpacing: -0.2,
                }}
              >
                Lancer le scan
              </button>

              <button
                onClick={performDemoScan}
                style={{
                  marginTop: 16, background: 'none', border: 'none',
                  color: 'rgba(255,255,255,0.3)', fontSize: 13,
                  cursor: 'pointer', padding: '8px 16px',
                }}
              >
                ou simuler un scan demo
              </button>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '0 32px', width: '100%', maxWidth: 360 }}>
              {/* Animated scanner frame */}
              <div style={{
                width: 260, height: 170, margin: '0 auto 40px',
                position: 'relative',
              }}>
                <div style={{
                  position: 'absolute', inset: 0,
                  border: '1.5px solid rgba(var(--pb-gold-rgb), 0.3)',
                  borderRadius: 16,
                }}>
                  <div style={{ position: 'absolute', width: 28, height: 28, top: -1.5, left: -1.5, borderTop: '3px solid var(--pb-gold)', borderLeft: '3px solid var(--pb-gold)', borderRadius: '16px 0 0 0' }} />
                  <div style={{ position: 'absolute', width: 28, height: 28, top: -1.5, right: -1.5, borderTop: '3px solid var(--pb-gold)', borderRight: '3px solid var(--pb-gold)', borderRadius: '0 16px 0 0' }} />
                  <div style={{ position: 'absolute', width: 28, height: 28, bottom: -1.5, left: -1.5, borderBottom: '3px solid var(--pb-gold)', borderLeft: '3px solid var(--pb-gold)', borderRadius: '0 0 0 16px' }} />
                  <div style={{ position: 'absolute', width: 28, height: 28, bottom: -1.5, right: -1.5, borderBottom: '3px solid var(--pb-gold)', borderRight: '3px solid var(--pb-gold)', borderRadius: '0 0 16px 0' }} />
                  <div className="scan-line-anim" />
                </div>
              </div>

              {/* Progress bar */}
              <div style={{
                width: '100%', height: 4, borderRadius: 2,
                background: 'rgba(255,255,255,0.08)', marginBottom: 20, overflow: 'hidden',
              }}>
                <div style={{
                  width: `${progress}%`, height: '100%', borderRadius: 2,
                  background: 'linear-gradient(90deg, var(--pb-wine), var(--pb-gold))',
                  transition: 'width 0.3s ease',
                }} />
              </div>

              <p style={{
                color: 'var(--pb-gold)', fontSize: 15, fontWeight: 600,
                letterSpacing: -0.2, marginBottom: 8,
              }}>
                {statusText}
              </p>

              {/* Step indicators */}
              <div style={{
                display: 'flex', justifyContent: 'center', gap: 16, marginTop: 16,
              }}>
                {steps.map((step, i) => {
                  const isActive = progress >= step.threshold;
                  const isCurrent = isActive && (i === steps.length - 1 || progress < steps[i + 1].threshold);
                  return (
                    <div key={i} style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                    }}>
                      <div style={{
                        width: 8, height: 8, borderRadius: 4,
                        background: isActive ? 'var(--pb-gold)' : 'rgba(255,255,255,0.1)',
                        transition: 'all 0.3s ease',
                        boxShadow: isCurrent ? '0 0 8px rgba(var(--pb-gold-rgb), 0.5)' : 'none',
                      }} />
                      <span style={{
                        fontSize: 10, fontWeight: 500,
                        color: isActive ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.2)',
                        transition: 'color 0.3s ease',
                      }}>
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Scanner;
