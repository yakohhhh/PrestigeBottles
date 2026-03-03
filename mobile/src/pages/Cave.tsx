import React, { useState, useMemo, useEffect } from 'react';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent,
  IonSearchbar, IonRefresher, IonRefresherContent, IonList,
  IonItemSliding, IonItemOptions, IonItemOption, IonCard, IonCardContent,
} from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { Bottle, Region } from '../models/Bottle';
import { MOCK_BOTTLES } from '../data/mock-bottles';
import { loadBottles } from '../services/StorageService';
import BottleCard from '../components/ui/BottleCard';

const REGIONS: (Region | 'Toutes')[] = ['Toutes', 'Bordeaux', 'Bourgogne', 'Champagne', 'Rhone', 'Autre'];

const Cave: React.FC = () => {
  const history = useHistory();
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState<Region | 'Toutes'>('Toutes');
  const [bottles, setBottles] = useState<Bottle[]>(MOCK_BOTTLES);

  useEffect(() => {
    (async () => {
      const saved = await loadBottles();
      if (saved.length > 0) {
        const merged = [...MOCK_BOTTLES];
        saved.forEach(s => {
          if (!merged.find(m => m.id === s.id)) merged.push(s);
        });
        setBottles(merged);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    let result = bottles;
    if (region !== 'Toutes') {
      result = result.filter(b => b.region === region);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(b =>
        b.domain.toLowerCase().includes(q) ||
        b.appellation.toLowerCase().includes(q) ||
        String(b.vintage).includes(q)
      );
    }
    return result.sort((a, b) => b.estimatedMid - a.estimatedMid);
  }, [bottles, region, search]);

  const totalValue = useMemo(
    () => filtered.reduce((s, b) => s + b.estimatedMid * b.quantity, 0),
    [filtered]
  );

  const handleRefresh = (e: any) => setTimeout(() => e.detail.complete(), 800);

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Ma Cave</IonTitle>
        </IonToolbar>
        <IonToolbar style={{ '--background': 'var(--ion-toolbar-background)', '--border-width': '0' }}>
          <IonSearchbar
            value={search}
            onIonInput={(e) => setSearch(e.detail.value || '')}
            placeholder="Rechercher un vin..."
            debounce={200}
          />
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent />
        </IonRefresher>

        {/* Region filters */}
        <div style={{ padding: '8px 16px 4px' }}>
          <div className="pb-horizontal-scroll" style={{ gap: 8, paddingBottom: 8 }}>
            {REGIONS.map(r => (
              <button
                key={r}
                onClick={() => setRegion(r)}
                className={`pb-chip ${region === r ? 'active' : ''}`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Summary bar */}
        <div style={{
          padding: '0 16px 10px',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <span style={{ fontSize: 13, color: 'var(--pb-slate)', fontWeight: 500 }}>
            {filtered.length} ref{filtered.length > 1 ? 's' : ''} · {filtered.reduce((s, b) => s + b.quantity, 0)} bouteilles
          </span>
          <span style={{
            fontSize: 15, fontWeight: 700, color: 'var(--pb-charcoal)',
            fontVariantNumeric: 'tabular-nums',
          }}>
            {totalValue.toLocaleString('fr-FR')} €
          </span>
        </div>

        {/* Bottle list */}
        <IonList lines="none" style={{ padding: '0 16px', background: 'transparent' }}>
          {filtered.map(bottle => (
            <IonItemSliding key={bottle.id}>
              <BottleCard
                bottle={bottle}
                onClick={() => history.push(`/tabs/cave/bottle/${bottle.id}`)}
              />
              <IonItemOptions side="end">
                <IonItemOption color="danger" style={{ borderRadius: '0 12px 12px 0' }}>
                  Supprimer
                </IonItemOption>
              </IonItemOptions>
            </IonItemSliding>
          ))}
        </IonList>

        {filtered.length === 0 && (
          <div style={{
            textAlign: 'center', padding: '80px 32px', color: 'var(--pb-slate)',
          }}>
            <div style={{
              width: 72, height: 72, borderRadius: 20, margin: '0 auto 16px',
              background: 'rgba(var(--pb-wine-rgb), 0.06)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '1px solid rgba(var(--pb-wine-rgb), 0.08)',
            }}>
              <span style={{ fontSize: 32 }}>🍷</span>
            </div>
            <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--pb-charcoal)', marginBottom: 4 }}>
              Aucune bouteille trouvee
            </p>
            <p style={{ fontSize: 13, marginTop: 4, lineHeight: 1.4 }}>
              Scannez votre premiere bouteille pour commencer a construire votre cave.
            </p>
          </div>
        )}
      </IonContent>
    </IonPage>
  );
};

export default Cave;
