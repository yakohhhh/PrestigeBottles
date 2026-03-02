import React, { useState } from 'react';
import { IonContent, IonPage, IonButton } from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { saveOnboardingComplete } from '../services/StorageService';

const slides = [
  {
    title: 'Votre cave est un actif patrimonial',
    subtitle: 'Chaque bouteille a une valeur marchande reelle, au-dela de sa valeur sentimentale.',
    icon: '🏛️',
    detail: 'Succession, assurance, investissement : votre cave merite une valorisation serieuse.',
  },
  {
    title: 'Scannez, estimez, certifiez',
    subtitle: 'Notre technologie analyse vos etiquettes et estime la valeur de chaque bouteille.',
    icon: '📸',
    detail: 'Algorithmes de marche, donnees d\'encheres, indices de rarete.',
  },
  {
    title: 'Un score de confiance unique',
    subtitle: 'Le Trust Score Prestige Bottles : 4 criteres pour une estimation fiable.',
    icon: '🛡️',
    detail: 'Rarete · Millesime · Coherence · Indice marche',
  },
];

const Onboarding: React.FC = () => {
  const [current, setCurrent] = useState(0);
  const history = useHistory();

  const handleNext = async () => {
    if (current < slides.length - 1) {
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
      <IonContent fullscreen style={{ '--background': 'var(--pb-beige)' }}>
        <div style={{
          display: 'flex', flexDirection: 'column', height: '100%',
          padding: '60px 24px 40px', justifyContent: 'space-between',
        }}>
          {/* Skip */}
          <div style={{ textAlign: 'right' }}>
            {current < slides.length - 1 && (
              <button onClick={handleSkip} style={{
                background: 'none', border: 'none', color: 'var(--pb-slate)',
                fontSize: 14, fontWeight: 500, cursor: 'pointer',
              }}>
                Passer
              </button>
            )}
          </div>

          {/* Content */}
          <div style={{ textAlign: 'center', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontSize: 64, marginBottom: 24 }}>{s.icon}</div>
            <h1 style={{
              fontSize: 24, fontWeight: 800, color: 'var(--pb-charcoal)',
              lineHeight: 1.2, marginBottom: 12,
            }}>
              {s.title}
            </h1>
            <p style={{ fontSize: 16, color: 'var(--pb-slate)', lineHeight: 1.5, marginBottom: 16 }}>
              {s.subtitle}
            </p>
            <p style={{
              fontSize: 13, color: 'var(--pb-wine)', fontWeight: 500,
              background: 'rgba(var(--pb-wine-rgb), 0.06)',
              padding: '10px 16px', borderRadius: 12, display: 'inline-block',
              margin: '0 auto',
            }}>
              {s.detail}
            </p>
          </div>

          {/* Bottom */}
          <div>
            {/* Dots */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 24 }}>
              {slides.map((_, i) => (
                <div key={i} style={{
                  width: i === current ? 24 : 8, height: 8, borderRadius: 4,
                  background: i === current ? 'var(--pb-wine)' : 'var(--pb-border)',
                  transition: 'all 0.3s ease',
                }} />
              ))}
            </div>

            <IonButton
              expand="block"
              onClick={handleNext}
              style={{
                '--background': 'var(--pb-wine)',
                '--border-radius': '14px',
                '--padding-top': '16px',
                '--padding-bottom': '16px',
                fontWeight: 700, fontSize: 16,
              } as any}
            >
              {current < slides.length - 1 ? 'Suivant' : 'Commencer'}
            </IonButton>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Onboarding;
