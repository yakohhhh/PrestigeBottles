import React, { useState } from 'react';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent,
  IonCard, IonCardContent, IonButton, IonAlert,
} from '@ionic/react';
import { MOCK_BOTTLES } from '../data/mock-bottles';
import { Bottle } from '../models/Bottle';
import { listBottle, getSuggestedPrice, calculateCommission, getMyListings } from '../services/MarketplaceService';
import TrendBadge from '../components/ui/TrendBadge';
import ScoreBar from '../components/ui/ScoreBar';

const Marketplace: React.FC = () => {
  const [listings, setListings] = useState(getMyListings());
  const [showAlert, setShowAlert] = useState(false);
  const [selectedBottle, setSelectedBottle] = useState<Bottle | null>(null);

  const eligibleBottles = MOCK_BOTTLES.filter(b => b.trustScore >= 70);

  const handleList = (bottle: Bottle) => {
    setSelectedBottle(bottle);
    setShowAlert(true);
  };

  const confirmListing = () => {
    if (!selectedBottle) return;
    const price = getSuggestedPrice(selectedBottle);
    listBottle(selectedBottle, price);
    setListings(getMyListings());
    setShowAlert(false);
  };

  const getStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; color: string; label: string }> = {
      disponible: { bg: 'var(--pb-success-bg)', color: 'var(--pb-success)', label: 'Disponible' },
      en_vente: { bg: 'rgba(var(--pb-gold-rgb), 0.1)', color: 'var(--pb-gold)', label: 'En vente' },
      en_attente: { bg: 'var(--pb-warning-bg)', color: 'var(--pb-warning)', label: 'En attente' },
      vendue: { bg: 'var(--pb-success-bg)', color: 'var(--pb-success)', label: 'Vendue' },
    };
    const c = config[status] || config.disponible;
    return <span className="pb-badge" style={{ background: c.bg, color: c.color }}>{c.label}</span>;
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Marketplace</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div style={{ padding: '8px 16px' }}>
          {/* Beta banner */}
          <IonCard className="pb-card" style={{
            margin: '0 0 16px',
            background: 'linear-gradient(135deg, rgba(var(--pb-gold-rgb), 0.06), rgba(var(--pb-wine-rgb), 0.04))',
            border: '1px solid rgba(var(--pb-gold-rgb), 0.12)',
          }}>
            <IonCardContent style={{ padding: '20px 18px', textAlign: 'center' }}>
              <div style={{
                width: 48, height: 48, borderRadius: 14, margin: '0 auto 12px',
                background: 'rgba(var(--pb-gold-rgb), 0.1)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '1px solid rgba(var(--pb-gold-rgb), 0.15)',
              }}>
                <span style={{ fontSize: 22 }}>🏪</span>
              </div>
              <div style={{
                fontSize: 16, fontWeight: 700, color: 'var(--pb-charcoal)',
                marginBottom: 6, letterSpacing: -0.2,
              }}>
                Marketplace Prestige Bottles
              </div>
              <div style={{ fontSize: 13, color: 'var(--pb-slate)', lineHeight: 1.5, marginBottom: 10 }}>
                Vendez vos bouteilles a des collectionneurs et investisseurs verifies. Commission de 5%.
              </div>
              <span className="pb-badge pb-badge-gold">Beta</span>
            </IonCardContent>
          </IonCard>

          {/* My Listings */}
          {listings.length > 0 && (
            <>
              <div className="pb-section-title">Mes annonces</div>
              {listings.map(l => (
                <IonCard key={l.id} className="pb-card" style={{ margin: '0 0 8px' }}>
                  <IonCardContent style={{ padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--pb-charcoal)', letterSpacing: -0.2 }}>{l.bottleName}</div>
                        <div style={{ fontSize: 12, color: 'var(--pb-slate)', marginTop: 2 }}>{l.appellation}</div>
                      </div>
                      {getStatusBadge(l.status)}
                    </div>
                    <div style={{
                      display: 'flex', justifyContent: 'space-between', marginTop: 12,
                      padding: '10px 12px', borderRadius: 10,
                      background: 'var(--pb-surface-alt)',
                    }}>
                      <div>
                        <div className="pb-label">Prix demande</div>
                        <div style={{ fontWeight: 700, color: 'var(--pb-charcoal)', fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>
                          {l.askingPrice.toLocaleString('fr-FR')} €
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="pb-label">Commission (5%)</div>
                        <div style={{ fontWeight: 600, color: 'var(--pb-wine)', fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>
                          {l.commission.toLocaleString('fr-FR')} €
                        </div>
                      </div>
                    </div>
                  </IonCardContent>
                </IonCard>
              ))}
            </>
          )}

          {/* Eligible Bottles */}
          <div className="pb-section-title" style={{ marginTop: listings.length > 0 ? 16 : 0 }}>
            Bouteilles eligibles
          </div>
          {eligibleBottles.map(bottle => {
            const isListed = listings.some(l => l.bottleId === bottle.id);
            const suggested = getSuggestedPrice(bottle);
            const commission = calculateCommission(suggested);

            return (
              <IonCard key={bottle.id} className="pb-card" style={{ margin: '0 0 8px' }}>
                <IonCardContent style={{ padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: 14, fontWeight: 700, color: 'var(--pb-charcoal)',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        letterSpacing: -0.2,
                      }}>
                        {bottle.domain}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--pb-slate)', marginTop: 2 }}>
                        {bottle.vintage} · {bottle.appellation}
                      </div>
                    </div>
                    <TrendBadge trend={bottle.marketTrend} size="sm" />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <ScoreBar score={bottle.trustScore} height={4} />
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--pb-charcoal)', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                      {bottle.trustScore}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div className="pb-label">Prix conseille</div>
                      <div style={{ fontWeight: 700, fontSize: 17, color: 'var(--pb-charcoal)', fontVariantNumeric: 'tabular-nums' }}>
                        {suggested.toLocaleString('fr-FR')} €
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--pb-slate)', marginTop: 1 }}>
                        Commission : {commission.toLocaleString('fr-FR')} €
                      </div>
                    </div>
                    <button
                      disabled={isListed}
                      onClick={() => handleList(bottle)}
                      style={{
                        padding: '10px 20px', border: 'none', borderRadius: 10,
                        background: isListed ? 'var(--pb-surface-alt)' : 'var(--pb-wine)',
                        color: isListed ? 'var(--pb-slate)' : 'var(--pb-on-wine)',
                        fontSize: 13, fontWeight: 700, cursor: isListed ? 'default' : 'pointer',
                      }}
                    >
                      {isListed ? 'Listee' : 'Vendre'}
                    </button>
                  </div>
                </IonCardContent>
              </IonCard>
            );
          })}
        </div>

        <IonAlert
          isOpen={showAlert}
          onDidDismiss={() => setShowAlert(false)}
          header="Confirmer la mise en vente"
          message={`Voulez-vous mettre en vente "${selectedBottle?.domain}" au prix conseille de ${selectedBottle ? getSuggestedPrice(selectedBottle).toLocaleString('fr-FR') : 0} € ?`}
          buttons={[
            { text: 'Annuler', role: 'cancel' },
            { text: 'Confirmer', handler: confirmListing },
          ]}
        />
      </IonContent>
    </IonPage>
  );
};

export default Marketplace;
