import React from 'react';

const LETTERS = [
  { ch: 'D', color: '#ef4444' },
  { ch: 'o', color: '#f97316' },
  { ch: 'o', color: '#facc15' },
  { ch: 'd', color: '#4ade80' },
  { ch: 'l', color: '#22d3ee' },
  { ch: 'e', color: '#3b82f6' },
  { ch: 'B', color: '#a855f7' },
  { ch: 'l', color: '#ec4899' },
  { ch: 'i', color: '#fde047' },
  { ch: 't', color: '#ffffff' },
  { ch: 'z', color: '#4ade80' },
];

export function Logo({ size = 'md' }) {
  const isLarge = size === 'lg';
  return (
    <div className={`db-logo ${isLarge ? 'db-logo-lg' : 'db-logo-sm'}`}>
      <div className="db-rainbow-wordmark" aria-label="DoodleBlitz">
        {LETTERS.map((item, i) => (
          <span
            key={i}
            className="db-rainbow-letter"
            style={{ color: item.color }}
          >
            {item.ch}
          </span>
        ))}
      </div>
      <img
        src="/logo-nobg.png?v=5"
        alt=""
        aria-hidden="true"
        className={isLarge ? 'db-logo-nobg-lg' : 'db-logo-nobg-sm'}
      />
    </div>
  );
}
