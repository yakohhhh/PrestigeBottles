import React from 'react';
import { IonItem } from '@ionic/react';
import { Bottle } from '../../models/Bottle';
import TrendBadge from './TrendBadge';
import ScoreBar from './ScoreBar';

interface BottleCardProps {
  bottle: Bottle;
  onClick?: () => void;
}

const BottleCard: React.FC<BottleCardProps> = ({ bottle, onClick }) => {
  return (
    <IonItem
      button
      detail={true}
      onClick={onClick}
      lines="full"
      style={{ '--padding-start': '16px', '--padding-end': '12px', '--inner-padding-end': '0' }}
    >
      <div style={{ display: 'flex', width: '100%', padding: '12px 0', gap: 12 }}>
        {/* Left: Wine icon */}
        <div style={{
          width: 44, height: 44, borderRadius: 12,
          background: 'rgba(var(--pb-wine-rgb), 0.08)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, fontSize: 20,
        }}>
          🍷
        </div>

        {/* Center: Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontSize: 15, fontWeight: 600, color: 'var(--pb-charcoal)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {bottle.domain}
          </div>
          <div style={{ fontSize: 12, color: 'var(--pb-slate)', marginTop: 2 }}>
            {bottle.vintage} · {bottle.appellation}
          </div>
          <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
            <ScoreBar score={bottle.trustScore} height={4} showLabel={false} />
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--pb-slate)', flexShrink: 0 }}>
              {bottle.trustScore}
            </span>
          </div>
        </div>

        {/* Right: Value + Trend */}
        <div style={{ textAlign: 'right', flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--pb-charcoal)', fontVariantNumeric: 'tabular-nums' }}>
            {bottle.estimatedMid.toLocaleString('fr-FR')} €
          </div>
          <TrendBadge trend={bottle.marketTrend} size="sm" />
        </div>
      </div>
    </IonItem>
  );
};

export default BottleCard;
