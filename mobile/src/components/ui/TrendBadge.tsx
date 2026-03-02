import React from 'react';
import { MarketTrend } from '../../models/Bottle';

interface TrendBadgeProps {
  trend: MarketTrend;
  value?: string;
  size?: 'sm' | 'md';
}

const TrendBadge: React.FC<TrendBadgeProps> = ({ trend, value, size = 'sm' }) => {
  const config = {
    up: { arrow: '▲', color: 'var(--pb-success)', bg: 'var(--pb-success-bg)', label: 'Hausse' },
    down: { arrow: '▼', color: 'var(--pb-danger)', bg: 'var(--pb-danger-bg)', label: 'Baisse' },
    stable: { arrow: '●', color: 'var(--pb-slate)', bg: 'var(--pb-surface-alt)', label: 'Stable' },
  };
  const c = config[trend];
  const isSmall = size === 'sm';

  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 3,
      padding: isSmall ? '2px 6px' : '4px 10px',
      borderRadius: 12,
      fontSize: isSmall ? 10 : 12,
      fontWeight: 600,
      background: c.bg, color: c.color,
    }}>
      {c.arrow} {value || c.label}
    </span>
  );
};

export default TrendBadge;
