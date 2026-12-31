import React from 'react';

export function Avatar({
  color = '#2dd4bf',
  eyes = 'happy',
  mouth = 'smile',
  hat = 'none',
  size = 48,
  isCrown = false,
  isDrawing = false,
  className = '',
}) {
  return (
    <div
      className={`db-avatar ${isDrawing ? 'db-avatar-drawing' : ''} ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 64 64" width={size} height={size}>
        {/* Hat / Top Accessory */}
        {hat === 'crown' && (
          <path d="M16 20 L20 7 L28 15 L32 5 L36 15 L44 7 L48 20 Z" fill="#facc15" stroke="#1e293b" strokeWidth="2.5" strokeLinejoin="round" />
        )}
        {hat === 'halo' && (
          <ellipse cx="32" cy="9" rx="14" ry="4" fill="none" stroke="#fde047" strokeWidth="3.5" />
        )}
        {hat === 'cap' && (
          <g>
            <path d="M16 22 C16 10, 48 10, 48 22 Z" fill="#ef4444" stroke="#1e293b" strokeWidth="2.5" />
            <path d="M14 22 L54 22 L50 26 L14 24 Z" fill="#dc2626" stroke="#1e293b" strokeWidth="2" />
          </g>
        )}
        {hat === 'beanie' && (
          <g>
            <circle cx="32" cy="8" r="4" fill="#f8fafc" stroke="#1e293b" strokeWidth="2" />
            <path d="M16 24 C16 11, 48 11, 48 24 Z" fill="#6366f1" stroke="#1e293b" strokeWidth="2.5" />
            <rect x="15" y="20" width="34" height="6" rx="3" fill="#4f46e5" stroke="#1e293b" strokeWidth="2" />
          </g>
        )}
        {hat === 'horns' && (
          <g>
            <path d="M18 20 Q10 10 16 5 Q22 12 24 18 Z" fill="#f43f5e" stroke="#1e293b" strokeWidth="2" />
            <path d="M46 20 Q54 10 48 5 Q42 12 40 18 Z" fill="#f43f5e" stroke="#1e293b" strokeWidth="2" />
          </g>
        )}
        {hat === 'antenna' && (
          <g>
            <line x1="32" y1="18" x2="32" y2="7" stroke="#1e293b" strokeWidth="2.5" />
            <circle cx="32" cy="6" r="4" fill="#38bdf8" stroke="#1e293b" strokeWidth="2" />
          </g>
        )}
        {hat === 'bow' && (
          <g>
            <polygon points="32,16 21,9 21,23" fill="#ec4899" stroke="#1e293b" strokeWidth="2" />
            <polygon points="32,16 43,9 43,23" fill="#ec4899" stroke="#1e293b" strokeWidth="2" />
            <circle cx="32" cy="16" r="3.5" fill="#fbcfe8" stroke="#1e293b" strokeWidth="2" />
          </g>
        )}

        {/* Head */}
        <circle cx="32" cy="36" r="20" fill={color} stroke="#1e293b" strokeWidth="3" />
        {/* Highlight */}
        <ellipse cx="24" cy="26" rx="5" ry="2.5" fill="#ffffff" opacity="0.35" transform="rotate(-25 24 26)" />

        {/* Eyes */}
        {eyes === 'happy' && (
          <>
            <circle cx="25" cy="33" r="3" fill="#1e293b" />
            <circle cx="39" cy="33" r="3" fill="#1e293b" />
            <circle cx="26" cy="32" r="1" fill="#fff" />
            <circle cx="40" cy="32" r="1" fill="#fff" />
          </>
        )}
        {eyes === 'wink' && (
          <>
            <circle cx="25" cy="33" r="3" fill="#1e293b" />
            <path d="M35 33 Q39 29 43 33" fill="none" stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" />
          </>
        )}
        {eyes === 'cool' && (
          <g>
            <rect x="17" y="28" width="13" height="9" rx="2.5" fill="#0f172a" />
            <rect x="34" y="28" width="13" height="9" rx="2.5" fill="#0f172a" />
            <line x1="30" y1="32" x2="34" y2="32" stroke="#0f172a" strokeWidth="2.5" />
            <line x1="19" y1="31" x2="23" y2="31" stroke="#38bdf8" strokeWidth="1.5" />
            <line x1="36" y1="31" x2="40" y2="31" stroke="#38bdf8" strokeWidth="1.5" />
          </g>
        )}
        {eyes === 'wide' && (
          <>
            <circle cx="25" cy="33" r="4.5" fill="#fff" stroke="#1e293b" strokeWidth="2" />
            <circle cx="39" cy="33" r="4.5" fill="#fff" stroke="#1e293b" strokeWidth="2" />
            <circle cx="25" cy="33" r="2" fill="#1e293b" />
            <circle cx="39" cy="33" r="2" fill="#1e293b" />
          </>
        )}
        {eyes === 'sleepy' && (
          <>
            <path d="M21 33 Q25 36 29 33" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M35 33 Q39 36 43 33" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
          </>
        )}
        {eyes === 'star' && (
          <>
            <text x="20" y="37" fontSize="11" fill="#fde047" stroke="#1e293b" strokeWidth="0.6">★</text>
            <text x="34" y="37" fontSize="11" fill="#fde047" stroke="#1e293b" strokeWidth="0.6">★</text>
          </>
        )}
        {eyes === 'angry' && (
          <>
            <line x1="20" y1="28" x2="29" y2="31" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="44" y1="28" x2="35" y2="31" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="25" cy="34" r="2.5" fill="#1e293b" />
            <circle cx="39" cy="34" r="2.5" fill="#1e293b" />
          </>
        )}
        {eyes === 'dizzy' && (
          <>
            <text x="21" y="36" fontSize="10" fontWeight="bold" fill="#1e293b">×</text>
            <text x="36" y="36" fontSize="10" fontWeight="bold" fill="#1e293b">×</text>
          </>
        )}

        {/* Mouth */}
        {mouth === 'smile' && (
          <path d="M25 43 Q32 49 39 43" fill="none" stroke="#1e293b" strokeWidth="2.6" strokeLinecap="round" />
        )}
        {mouth === 'grin' && (
          <path d="M23 42 Q32 51 41 42 Z" fill="#fff" stroke="#1e293b" strokeWidth="2.2" strokeLinejoin="round" />
        )}
        {mouth === 'tongue' && (
          <>
            <path d="M24 42 Q32 48 40 42" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M29 44 Q32 53 35 44 Z" fill="#fb7185" stroke="#1e293b" strokeWidth="1.8" />
          </>
        )}
        {mouth === 'smirk' && (
          <path d="M26 44 Q34 45 40 41" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
        )}
        {mouth === 'oh' && (
          <ellipse cx="32" cy="44" rx="4" ry="5" fill="#1e293b" />
        )}
        {mouth === 'cat' && (
          <path d="M25 43 Q28.5 47 32 43 Q35.5 47 39 43" fill="none" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" />
        )}
        {mouth === 'mustache' && (
          <path d="M21 44 Q26 40 32 43 Q38 40 43 44 Q38 47 32 45 Q26 47 21 44 Z" fill="#1e293b" />
        )}
        {mouth === 'flat' && (
          <line x1="26" y1="44" x2="38" y2="44" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
        )}
      </svg>

      {isCrown && <span className="db-avatar-badge db-badge-crown" title="Room Leader">👑</span>}
      {isDrawing && <span className="db-avatar-badge db-badge-pen" title="Drawing Now">✏️</span>}
    </div>
  );
}
