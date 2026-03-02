import React from 'react';

interface ScoreBarProps {
  score: number;
  maxScore?: number;
  height?: number;
  showLabel?: boolean;
}

const ScoreBar: React.FC<ScoreBarProps> = ({ score, maxScore = 100, height = 6, showLabel = false }) => {
  const pct = Math.min((score / maxScore) * 100, 100);

  const getColor = (s: number) => {
    const normalized = (s / maxScore) * 100;
    if (normalized >= 90) return 'var(--pb-success)';
    if (normalized >= 70) return 'var(--pb-gold)';
    if (normalized >= 50) return 'var(--pb-warning)';
    return 'var(--pb-danger)';
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}>
      <div style={{
        flex: 1, height, borderRadius: height / 2,
        background: 'var(--pb-border)', overflow: 'hidden',
      }}>
        <div style={{
          width: `${pct}%`, height: '100%', borderRadius: height / 2,
          background: getColor(score),
          transition: 'width 0.6s ease',
        }} />
      </div>
      {showLabel && (
        <span style={{ fontSize: 12, fontWeight: 600, color: getColor(score), minWidth: 28, textAlign: 'right' }}>
          {score}
        </span>
      )}
    </div>
  );
};

export default ScoreBar;
