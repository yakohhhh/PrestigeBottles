import React from 'react';
import { IonCard, IonCardContent } from '@ionic/react';

interface KpiCardProps {
  label: string;
  value: string;
  trend?: string;
  trendPositive?: boolean;
  icon: React.ReactNode;
}

const KpiCard: React.FC<KpiCardProps> = ({ label, value, trend, trendPositive, icon }) => {
  return (
    <IonCard className="pb-card" style={{ margin: 0, flex: '1 1 0', minWidth: 0 }}>
      <IonCardContent style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="pb-label" style={{ marginBottom: 4, fontSize: 11 }}>{label}</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--pb-charcoal)', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>
              {value}
            </div>
            {trend && (
              <div style={{
                fontSize: 11, fontWeight: 600, marginTop: 4,
                color: trendPositive ? 'var(--pb-success)' : trendPositive === false ? 'var(--pb-danger)' : 'var(--pb-slate)',
              }}>
                {trendPositive ? '▲' : trendPositive === false ? '▼' : '●'} {trend}
              </div>
            )}
          </div>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: 'rgba(var(--pb-wine-rgb), 0.08)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0, marginLeft: 8, color: 'var(--pb-wine)',
          }}>
            {icon}
          </div>
        </div>
      </IonCardContent>
    </IonCard>
  );
};

export default KpiCard;
