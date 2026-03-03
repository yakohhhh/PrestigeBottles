import React from 'react';
import { IonCard, IonCardContent } from '@ionic/react';

interface ChartCardProps {
  title: string;
  children: React.ReactNode;
  periods?: string[];
  activePeriod?: string;
  onPeriodChange?: (period: string) => void;
}

const ChartCard: React.FC<ChartCardProps> = ({ title, children, periods, activePeriod, onPeriodChange }) => {
  return (
    <IonCard className="pb-card" style={{ margin: '8px 0' }}>
      <IonCardContent style={{ padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--pb-charcoal)' }}>{title}</span>
          {periods && (
            <div style={{ display: 'flex', gap: 4 }}>
              {periods.map(p => (
                <button
                  key={p}
                  onClick={() => onPeriodChange?.(p)}
                  className={`pb-chip ${activePeriod === p ? 'active' : ''}`}
                  style={{
                    padding: '4px 10px', fontSize: 11, border: 'none', cursor: 'pointer',
                    background: activePeriod === p ? 'rgba(var(--pb-wine-rgb), 0.1)' : 'var(--pb-surface-alt)',
                    color: activePeriod === p ? 'var(--pb-wine)' : 'var(--pb-slate)',
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
        {children}
      </IonCardContent>
    </IonCard>
  );
};

export default ChartCard;
