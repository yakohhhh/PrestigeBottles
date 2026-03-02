import React, { useState } from 'react';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent,
  IonCard, IonCardContent, IonItem, IonLabel, IonToggle,
  IonButton, IonList,
} from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { PLANS, PlanTier } from '../models/Subscription';
import { getCurrentPlanTier, upgradePlan } from '../services/SubscriptionService';

const Profile: React.FC = () => {
  const history = useHistory();
  const [darkMode, setDarkMode] = useState(
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
  const currentPlan = getCurrentPlanTier();

  const toggleDarkMode = (checked: boolean) => {
    setDarkMode(checked);
    document.body.classList.toggle('dark', checked);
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
            <IonCardContent style={{ padding: 20, textAlign: 'center' }}>
              <div style={{
                width: 72, height: 72, borderRadius: 36, margin: '0 auto 12px',
                background: 'rgba(var(--pb-wine-rgb), 0.08)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 28, fontWeight: 700, color: 'var(--pb-wine)',
              }}>
                PB
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--pb-charcoal)', margin: '0 0 4px' }}>
                Utilisateur Demo
              </h2>
              <p style={{ fontSize: 13, color: 'var(--pb-slate)' }}>demo@prestigebottles.com</p>
              <span className="pb-badge pb-badge-wine" style={{ marginTop: 8, display: 'inline-flex' }}>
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
                <IonCardContent style={{ padding: 12, textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--pb-charcoal)' }}>{s.value}</div>
                  <div style={{ fontSize: 11, color: 'var(--pb-slate)' }}>{s.label}</div>
                </IonCardContent>
              </IonCard>
            ))}
          </div>

          {/* Settings */}
          <div className="pb-section-title">Parametres</div>
          <IonCard className="pb-card" style={{ margin: '0 0 12px' }}>
            <IonList lines="full" style={{ background: 'transparent' }}>
              <IonItem style={{ '--background': 'transparent' }}>
                <IonLabel>
                  <h3 style={{ fontSize: 14, fontWeight: 500, color: 'var(--pb-charcoal)' }}>Mode sombre</h3>
                </IonLabel>
                <IonToggle
                  checked={darkMode}
                  onIonChange={(e) => toggleDarkMode(e.detail.checked)}
                  style={{ '--track-background-checked': 'var(--pb-wine)' } as any}
                />
              </IonItem>
              <IonItem button detail style={{ '--background': 'transparent' }}>
                <IonLabel>
                  <h3 style={{ fontSize: 14, fontWeight: 500, color: 'var(--pb-charcoal)' }}>Notifications</h3>
                  <p style={{ fontSize: 12, color: 'var(--pb-slate)' }}>Alertes marche et valorisation</p>
                </IonLabel>
              </IonItem>
              <IonItem button detail style={{ '--background': 'transparent' }}>
                <IonLabel>
                  <h3 style={{ fontSize: 14, fontWeight: 500, color: 'var(--pb-charcoal)' }}>Confidentialite</h3>
                </IonLabel>
              </IonItem>
              <IonItem button detail style={{ '--background': 'transparent' }} lines="none">
                <IonLabel>
                  <h3 style={{ fontSize: 14, fontWeight: 500, color: 'var(--pb-charcoal)' }}>A propos</h3>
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
                  border: isCurrent ? '2px solid var(--pb-wine)' : '1px solid var(--pb-border)',
                }}
              >
                <IonCardContent style={{ padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <div>
                      <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--pb-charcoal)' }}>{plan.name}</span>
                      {isCurrent && <span className="pb-badge pb-badge-wine" style={{ marginLeft: 8 }}>Actuel</span>}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--pb-charcoal)' }}>
                        {plan.price === 0 ? 'Gratuit' : `${plan.price} €`}
                      </div>
                      {plan.price > 0 && <div style={{ fontSize: 11, color: 'var(--pb-slate)' }}>/mois</div>}
                    </div>
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    {plan.features.map((f, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <span style={{ color: 'var(--pb-success)', fontSize: 12 }}>✓</span>
                        <span style={{ fontSize: 12, color: 'var(--pb-charcoal)' }}>{f}</span>
                      </div>
                    ))}
                  </div>
                  {!isCurrent && plan.price > 0 && (
                    <IonButton
                      expand="block"
                      onClick={() => handleUpgrade(plan.id)}
                      style={{
                        '--background': plan.id === 'pro' ? 'var(--pb-gold)' : 'var(--pb-wine)',
                        '--border-radius': '10px',
                        fontWeight: 600,
                      } as any}
                    >
                      Passer a {plan.name}
                    </IonButton>
                  )}
                </IonCardContent>
              </IonCard>
            );
          })}

          {/* Logout */}
          <IonButton
            expand="block"
            fill="outline"
            color="danger"
            style={{ '--border-radius': '12px', marginTop: 16, marginBottom: 24, fontWeight: 600 } as any}
          >
            Se deconnecter
          </IonButton>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Profile;
