import React, { useEffect, useState } from 'react';

interface ScoreGaugeProps {
  score: number;
  size?: number;
  label?: string;
  animated?: boolean;
}

const ScoreGauge: React.FC<ScoreGaugeProps> = ({ score, size = 120, label, animated = true }) => {
  const [displayScore, setDisplayScore] = useState(animated ? 0 : score);
  const radius = (size - 12) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = (displayScore / 100) * circumference;

  useEffect(() => {
    if (!animated) { setDisplayScore(score); return; }
    let current = 0;
    const step = Math.max(score / 40, 1);
    const timer = setInterval(() => {
      current += step;
      if (current >= score) {
        setDisplayScore(score);
        clearInterval(timer);
      } else {
        setDisplayScore(Math.round(current));
      }
    }, 25);
    return () => clearInterval(timer);
  }, [score, animated]);

  const getColor = (s: number) => {
    if (s >= 90) return 'var(--pb-success)';
    if (s >= 70) return 'var(--pb-gold)';
    if (s >= 50) return 'var(--pb-warning)';
    return 'var(--pb-danger)';
  };

  const getLabel = (s: number) => {
    if (s >= 90) return 'Excellent';
    if (s >= 70) return 'Bon';
    if (s >= 50) return 'Moyen';
    return 'Faible';
  };

  const color = getColor(displayScore);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size/2} cy={size/2} r={radius} fill="none" stroke="var(--pb-border)" strokeWidth="8" />
        <circle
          cx={size/2} cy={size/2} r={radius} fill="none"
          stroke={color} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={`${progress} ${circumference - progress}`}
          transform={`rotate(-90 ${size/2} ${size/2})`}
          style={{ transition: 'stroke-dasharray 0.3s ease' }}
        />
        <text x="50%" y="46%" textAnchor="middle" dominantBaseline="middle"
          style={{ fontSize: size * 0.28, fontWeight: 800, fill: 'var(--pb-charcoal)', fontFamily: 'Inter' }}>
          {displayScore}
        </text>
        <text x="50%" y="64%" textAnchor="middle" dominantBaseline="middle"
          style={{ fontSize: size * 0.1, fontWeight: 600, fill: color }}>
          {getLabel(displayScore)}
        </text>
      </svg>
      {label && <span style={{ fontSize: 13, color: 'var(--pb-slate)', fontWeight: 500 }}>{label}</span>}
    </div>
  );
};

export default ScoreGauge;
