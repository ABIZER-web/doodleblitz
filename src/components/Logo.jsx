import React from 'react';

export function Logo({ size = 'md' }) {
  const isLarge = size === 'lg';
  if (isLarge) {
    return (
      <div className="db-logo db-logo-lg db-logo-emblem">
        <img
          src="/logo.jpg?v=3"
          alt="DoodleBlitz"
          className="db-logo-hero-img"
        />
        <div className="db-logo-text" style={{ marginTop: 4 }}>
          <span className="db-logo-doodle">Doodle</span>
          <span className="db-logo-blitz">Blitz</span>
        </div>
      </div>
    );
  }
  return (
    <div className="db-logo db-logo-sm">
      <img
        src="/logo.jpg?v=3"
        alt="DoodleBlitz"
        className="db-logo-mini-img"
      />
      <div className="db-logo-text">
        <span className="db-logo-doodle">Doodle</span>
        <span className="db-logo-blitz">Blitz</span>
      </div>
    </div>
  );
}
