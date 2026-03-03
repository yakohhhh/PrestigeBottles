import React, { useState } from 'react';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent,
  IonCard, IonCardContent, IonItem, IonLabel, IonToggle,
  IonButton, IonList,
} from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { PLANS, PlanTier } from '../models/Subscription';
import { getCurrentPlanTier, upgradePlan } from '../services/SubscriptionService';
import { applyTheme, getStoredTheme } from '../App';

const Profile: React.FC = () => {
  const history = useHistory();
  const [darkMode, setDarkMode] = useState(getStoredTheme());
  const currentPlan = getCurrentPlanTier();

  const toggleDarkMode = (checked: boolean) => {
    setDarkMode(checked);
    localStorage.setItem('pb-dark-mode', String(checked));
    applyTheme(checked);
  };

  const handleUpgrade = async (plan: PlanTier) => {
    await upgradePlan(plan);
  };

  const planDetail = PLANS.find(p => p.id === currentPlan) || PLANS[0];

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Profil</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div style={{ padding: '8px 16px' }}>
          {/* User Info */}
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonCardContent style={{ padding: '24px 20px', textAlign: 'center' }}>
              <div style={{
                width: 72, height: 72, borderRadius: 18, margin: '0 auto 14px',
                background: 'linear-gradient(135deg, rgba(var(--pb-wine-rgb), 0.12), rgba(var(--pb-gold-rgb), 0.08))',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 26, fontWeight: 800, color: 'var(--pb-wine)',
                border: '1px solid rgba(var(--pb-wine-rgb), 0.08)',
              }}>
                PB
              </div>
              <h2 style={{
                fontSize: 20, fontWeight: 800, color: 'var(--pb-charcoal)',
                margin: '0 0 4px', letterSpacing: -0.3,
              }}>
                Utilisateur Demo
              </h2>
              <p style={{ fontSize: 13, color: 'var(--pb-slate)' }}>demo@prestigebottles.com</p>
              <span className="pb-badge pb-badge-wine" style={{ marginTop: 10, display: 'inline-flex' }}>
                {planDetail.name}
              </span>
            </IonCardContent>
          </IonCard>

          {/* Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 16 }}>
            {[
              { label: 'Bouteilles', value: '28' },
              { label: 'Scans', value: '42' },
              { label: 'Rapports', value: '7' },
            ].map((s, i) => (
              <IonCard key={i} className="pb-card" style={{ margin: 0 }}>
                <IonCardContent style={{ padding: '12px 10px', textAlign: 'center' }}>
                  <div style={{
                    fontSize: 22, fontWeight: 800, color: 'var(--pb-charcoal)',
                    fontVariantNumeric: 'tabular-nums', lineHeight: 1.1,
                  }}>
                    {s.value}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--pb-slate)', marginTop: 4, fontWeight: 500 }}>
                    {s.label}
                  </div>
                </IonCardContent>
              </IonCard>
            ))}
          </div>

          {/* Settings */}
          <div className="pb-section-title">Parametres</div>
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonList lines="none" style={{ background: 'transparent' }}>
              <IonItem style={{ '--background': 'transparent', '--padding-start': '16px' }}>
                <IonLabel>
                  <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--pb-charcoal)' }}>Mode sombre</h3>
                </IonLabel>
                <IonToggle
                  checked={darkMode}
                  onIonChange={(e) => toggleDarkMode(e.detail.checked)}
                  style={{ '--track-background-checked': 'var(--pb-wine)' } as any}
                />
              </IonItem>
              <div style={{ height: 0.5, background: 'var(--pb-border)', margin: '0 16px' }} />
              <IonItem button detail style={{ '--background': 'transparent', '--padding-start': '16px' }}>
                <IonLabel>
                  <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--pb-charcoal)' }}>Notifications</h3>
                  <p style={{ fontSize: 12, color: 'var(--pb-slate)' }}>Alertes marche et valorisation</p>
                </IonLabel>
              </IonItem>
              <div style={{ height: 0.5, background: 'var(--pb-border)', margin: '0 16px' }} />
              <IonItem button detail style={{ '--background': 'transparent', '--padding-start': '16px' }}>
                <IonLabel>
                  <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--pb-charcoal)' }}>Confidentialite</h3>
                </IonLabel>
              </IonItem>
              <div style={{ height: 0.5, background: 'var(--pb-border)', margin: '0 16px' }} />
              <IonItem button detail style={{ '--background': 'transparent', '--padding-start': '16px' }}>
                <IonLabel>
                  <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--pb-charcoal)' }}>A propos</h3>
                  <p style={{ fontSize: 12, color: 'var(--pb-slate)' }}>Version 1.0.0</p>
                </IonLabel>
              </IonItem>
            </IonList>
          </IonCard>

          {/* Subscription Plans */}
          <div className="pb-section-title" style={{ marginTop: 8 }}>Abonnement</div>
          {PLANS.map(plan => {
            const isCurrent = plan.id === currentPlan;
            return (
              <IonCard
                key={plan.id}
                className="pb-card"
                style={{
                  margin: '0 0 8px',
                  border: isCurrent ? '1.5px solid var(--pb-wine)' : '0.5px solid var(--pb-border)',
                  background: isCurrent ? 'rgba(var(--pb-wine-rgb), 0.02)' : 'var(--pb-surface)',
                }}
              >
                <IonCardContent style={{ padding: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--pb-charcoal)', letterSpacing: -0.2 }}>
                        {plan.name}
                      </span>
                      {isCurrent && <span className="pb-badge pb-badge-wine">Actuel</span>}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{
                        fontSize: 22, fontWeight: 800, color: 'var(--pb-charcoal)',
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                        {plan.price === 0 ? 'Gratuit' : `${plan.price} €`}
                      </div>
                      {plan.price > 0 && <div style={{ fontSize: 11, color: 'var(--pb-slate)' }}>/mois</div>}
                    </div>
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    {plan.features.map((f, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                        <div style={{
                          width: 16, height: 16, borderRadius: 4,
                          background: 'var(--pb-success-bg)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          <span style={{ color: 'var(--pb-success)', fontSize: 10, fontWeight: 700 }}>✓</span>
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--pb-charcoal)' }}>{f}</span>
                      </div>
                    ))}
                  </div>
                  {!isCurrent && plan.price > 0 && (
                    <button
                      onClick={() => handleUpgrade(plan.id)}
                      style={{
                        width: '100%', padding: '12px 16px', border: 'none',
                        borderRadius: 10, fontSize: 14, fontWeight: 700,
                        cursor: 'pointer',
                        background: plan.id === 'pro' ? 'var(--pb-gold)' : 'var(--pb-wine)',
                        color: plan.id === 'pro' ? 'var(--pb-on-gold)' : 'var(--pb-on-wine)',
                      }}
                    >
                      Passer a {plan.name}
                    </button>
                  )}
                </IonCardContent>
              </IonCard>
            );
          })}

          {/* Logout */}
          <button
            style={{
              width: '100%', padding: '14px 24px',
              background: 'transparent', border: '1px solid var(--pb-danger)',
              borderRadius: 12, fontSize: 15, fontWeight: 600,
              color: 'var(--pb-danger)', cursor: 'pointer',
              marginTop: 16, marginBottom: 24,
            }}
          >
            Se deconnecter
          </button>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Profile;
