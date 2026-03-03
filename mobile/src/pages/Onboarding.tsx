import React, { useState, useRef } from 'react';
import { IonContent, IonPage } from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { saveOnboardingComplete } from '../services/StorageService';

const slides = [
  {
    title: 'Votre cave est un actif patrimonial',
    subtitle: 'Chaque bouteille a une valeur marchande reelle, au-dela de sa valeur sentimentale.',
    detail: 'Succession, assurance, investissement : votre cave merite une valorisation serieuse.',
    gradient: 'linear-gradient(165deg, #722F37 0%, #3D1820 40%, #1C1917 100%)',
    accent: 'var(--pb-gold-light)',
  },
  {
    title: 'Scannez, estimez, certifiez',
    subtitle: 'Notre technologie analyse vos etiquettes et estime la valeur de chaque bouteille.',
    detail: 'Algorithmes de marche, donnees d\'encheres, indices de rarete.',
    gradient: 'linear-gradient(165deg, #1C1917 0%, #2A1A1D 50%, #722F37 100%)',
    accent: 'var(--pb-gold)',
  },
  {
    title: 'Un score de confiance unique',
    subtitle: 'Le Trust Score Prestige Bottles : 4 criteres pour une estimation fiable.',
    detail: 'Rarete · Millesime · Coherence · Indice marche',
    gradient: 'linear-gradient(165deg, #2A1F10 0%, #1C1917 40%, #722F37 100%)',
    accent: 'var(--pb-success)',
  },
];

const Onboarding: React.FC = () => {
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const history = useHistory();
  const containerRef = useRef<HTMLDivElement>(null);

  const handleNext = async () => {
    if (current < slides.length - 1) {
      setDirection('next');
      setCurrent(current + 1);
    } else {
      await saveOnboardingComplete();
      history.replace('/tabs/dashboard');
    }
  };

  const handleSkip = async () => {
    await saveOnboardingComplete();
    history.replace('/tabs/dashboard');
  };

  const s = slides[current];

  return (
    <IonPage>
      <IonContent fullscreen scrollY={false}>
        <div
          ref={containerRef}
          style={{
            display: 'flex', flexDirection: 'column', height: '100%',
            padding: '0 24px', justifyContent: 'space-between',
            background: s.gradient,
            transition: 'background 0.6s ease',
            paddingTop: 'max(60px, env(safe-area-inset-top, 60px))',
            paddingBottom: 'max(40px, env(safe-area-inset-bottom, 40px))',
          }}
        >
          {/* Skip */}
          <div style={{ textAlign: 'right', minHeight: 32 }}>
            {current < slides.length - 1 && (
              <button onClick={handleSkip} style={{
                background: 'rgba(255,255,255,0.08)', border: 'none',
                color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: 500,
                cursor: 'pointer', padding: '6px 14px', borderRadius: 20,
                backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
              }}>
                Passer
              </button>
            )}
          </div>

          {/* Content */}
          <div
            key={current}
            style={{
              textAlign: 'center', flex: 1,
              display: 'flex', flexDirection: 'column', justifyContent: 'center',
              animation: 'fadeInUp 0.5s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards',
            }}
          >
            {/* Score visual for slide 3 */}
            {current === 2 && (
              <div style={{
                width: 100, height: 100, borderRadius: 50, margin: '0 auto 28px',
                border: '3px solid rgba(34, 197, 94, 0.3)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'rgba(34, 197, 94, 0.06)',
              }}>
                <span style={{ fontSize: 32, fontWeight: 800, color: 'var(--pb-success)', fontFamily: 'Inter' }}>94</span>
              </div>
            )}

            {/* Scanner visual for slide 2 */}
            {current === 1 && (
              <div style={{
                width: 120, height: 80, margin: '0 auto 28px',
                border: '1.5px solid rgba(var(--pb-gold-rgb), 0.3)',
                borderRadius: 12, position: 'relative',
                background: 'rgba(255,255,255,0.02)',
              }}>
                <div style={{
                  position: 'absolute', width: 16, height: 16,
                  top: -1.5, left: -1.5, borderTop: '3px solid var(--pb-gold)', borderLeft: '3px solid var(--pb-gold)',
                  borderRadius: '12px 0 0 0',
                }} />
                <div style={{
                  position: 'absolute', width: 16, height: 16,
                  top: -1.5, right: -1.5, borderTop: '3px solid var(--pb-gold)', borderRight: '3px solid var(--pb-gold)',
                  borderRadius: '0 12px 0 0',
                }} />
                <div style={{
                  position: 'absolute', width: 16, height: 16,
                  bottom: -1.5, left: -1.5, borderBottom: '3px solid var(--pb-gold)', borderLeft: '3px solid var(--pb-gold)',
                  borderRadius: '0 0 0 12px',
                }} />
                <div style={{
                  position: 'absolute', width: 16, height: 16,
                  bottom: -1.5, right: -1.5, borderBottom: '3px solid var(--pb-gold)', borderRight: '3px solid var(--pb-gold)',
                  borderRadius: '0 0 12px 0',
                }} />
                <div style={{
                  position: 'absolute', left: 8, right: 8, top: '50%', height: 2,
                  background: 'linear-gradient(90deg, transparent, var(--pb-gold), transparent)',
                  animation: 'scan-line 2.5s ease-in-out infinite',
                }} />
              </div>
            )}

            {/* Patrimony visual for slide 1 */}
            {current === 0 && (
              <div style={{
                width: 80, height: 80, borderRadius: 20, margin: '0 auto 28px',
                background: 'rgba(var(--pb-gold-rgb), 0.1)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '1px solid rgba(var(--pb-gold-rgb), 0.2)',
              }}>
                <span style={{ fontSize: 36 }}>🏛️</span>
              </div>
            )}

            <h1 style={{
              fontSize: 26, fontWeight: 800, color: '#FFFFFF',
              lineHeight: 1.2, marginBottom: 14, letterSpacing: -0.5,
            }}>
              {s.title}
            </h1>
            <p style={{
              fontSize: 15, color: 'rgba(255,255,255,0.6)',
              lineHeight: 1.6, marginBottom: 20, maxWidth: 320, margin: '0 auto 20px',
            }}>
              {s.subtitle}
            </p>
            <div style={{
              fontSize: 13, color: 'rgba(255,255,255,0.85)', fontWeight: 500,
              background: 'rgba(255,255,255,0.06)',
              backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
              padding: '12px 20px', borderRadius: 14,
              display: 'inline-block', margin: '0 auto',
              border: '1px solid rgba(255,255,255,0.08)',
            }}>
              {s.detail}
            </div>
          </div>

          {/* Bottom */}
          <div>
            {/* Dots */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 24 }}>
              {slides.map((_, i) => (
                <div key={i} style={{
                  width: i === current ? 24 : 8, height: 8, borderRadius: 4,
                  background: i === current ? 'var(--pb-gold)' : 'rgba(255,255,255,0.15)',
                  transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                }} />
              ))}
            </div>

            <button
              onClick={handleNext}
              style={{
                width: '100%',
                padding: '16px 24px',
                background: current === slides.length - 1
                  ? 'var(--pb-gold)'
                  : 'rgba(255,255,255,0.1)',
                color: current === slides.length - 1 ? '#1C1917' : '#FFFFFF',
                border: current === slides.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.15)',
                borderRadius: 14,
                fontSize: 16,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.3s ease',
                letterSpacing: -0.2,
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
              }}
            >
              {current < slides.length - 1 ? 'Suivant' : 'Commencer'}
            </button>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Onboarding;
