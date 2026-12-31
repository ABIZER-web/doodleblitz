import React from 'react';

export function Logo({ size = 'md' }) {
  const isLarge = size === 'lg';
  return (
    <div className={`db-logo ${isLarge ? 'db-logo-lg' : 'db-logo-sm'}`}>
      <svg
        className="db-logo-icon"
        viewBox="0 0 64 64"
        width={isLarge ? 56 : 34}
        height={isLarge ? 56 : 34}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="dbGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#f97316" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="16" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="2.5" />
        <path
          d="M35 10 L19 35 L31 35 L27 54 L46 27 L34 27 Z"
          fill="url(#dbGrad)"
          stroke="#ffffff"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
      <div className="db-logo-text">
        <span className="db-logo-doodle">Doodle</span>
        <span className="db-logo-blitz">Blitz</span>
      </div>
    </div>
  );
}
