import React, { useEffect, useState } from 'react';

export function LoadingScreen({ text = '' }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    setProgress(0);
    const start = Date.now();
    const duration = 2000;
    const timer = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setProgress(pct);
      if (pct >= 100) clearInterval(timer);
    }, 25);
    return () => clearInterval(timer);
  }, [text]);

  const phaseLabel =
    progress >= 96
      ? 'LOADING COMPLETED!'
      : progress >= 50
      ? 'COLORING THE CANVAS...'
      : progress >= 25
      ? 'SKETCHING THE BLITZ...'
      : 'LOADING DOODLES...';

  const subLabel =
    progress >= 96
      ? 'Draw Fast. Guess Faster.'
      : 'Think Quick. Draw Quicker.';

  // Continuous drawing progress for SVG stroke-dashoffset
  const boltDraw = Math.min(1, progress / 38);
  const doodleDraw = Math.max(0, Math.min(1, (progress - 20) / 30));
  const colorSweep = Math.max(0, Math.min(1, (progress - 45) / 35));
  const isComplete = progress >= 92;

  return (
    <div className="db-loading-backdrop" role="status" aria-live="polite">
      <div className="db-loading-stage-card">
        {/* Animated Title */}
        <div className="db-anim-title">
          <span className="db-anim-title-doodle">Doodle</span>
          <span className="db-anim-title-blitz">Blitz</span>
          <span className="db-anim-rays" aria-hidden="true">✦</span>
        </div>

        {/* Live Animated Sketchpad Canvas (Video-like Drawing Sequence) */}
        <div className={`db-sketchpad ${isComplete ? 'db-sketchpad-done' : ''}`}>
          <svg viewBox="0 0 360 240" className="db-sketchpad-svg" aria-hidden="true">
            <defs>
              <linearGradient id="boltFill" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fde047" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
              <clipPath id="colorClip">
                <rect x="0" y="0" width={360 * colorSweep} height="240" />
              </clipPath>
            </defs>

            {/* Spiral notebook rings (appear as it completes) */}
            <g opacity={progress > 75 ? 1 : 0} style={{ transition: 'opacity 0.3s ease' }}>
              {[50, 82, 114, 146, 178, 210, 242, 274, 306].map((x) => (
                <rect key={x} x={x} y="4" width="8" height="16" rx="4" fill="#64748b" stroke="#1e293b" strokeWidth="1.5" />
              ))}
            </g>

            {/* Phase 0%: Dashed Lightning Guide */}
            <path
              d="M196 36 L140 124 L182 124 L164 204 L224 110 L180 110 Z"
              fill="none"
              stroke="#cbd5e1"
              strokeWidth="3"
              strokeDasharray="6 6"
              strokeLinejoin="round"
            />

            {/* Phase 25%+: Sketched Stars & Smiley */}
            <g opacity={doodleDraw} stroke="#475569" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
              {/* Left Star */}
              <path
                d="M78 65 L84 78 L98 80 L88 90 L90 104 L78 97 L66 104 L68 90 L58 80 L72 78 Z"
                strokeDasharray="160"
                strokeDashoffset={160 * (1 - doodleDraw)}
              />
              {/* Right Star */}
              <path
                d="M278 60 L283 70 L294 72 L286 80 L288 91 L278 86 L268 91 L270 80 L262 72 L273 70 Z"
                strokeDasharray="140"
                strokeDashoffset={140 * (1 - doodleDraw)}
              />
              {/* Smiley */}
              <circle cx="84" cy="172" r="22" strokeDasharray="140" strokeDashoffset={140 * (1 - doodleDraw)} />
              <circle cx="77" cy="167" r="2" fill="#475569" />
              <circle cx="91" cy="167" r="2" fill="#475569" />
              <path d="M75 176 Q84 185 93 176" />
            </g>

            {/* Phase 50%+: Color Splash Sweep */}
            <g clipPath="url(#colorClip)">
              <circle cx="155" cy="95" r="46" fill="#38bdf8" opacity="0.28" />
              <circle cx="195" cy="145" r="44" fill="#4ade80" opacity="0.28" />
              <circle cx="215" cy="85" r="32" fill="#facc15" opacity="0.32" />
              <circle cx="84" cy="172" r="22" fill="#fde047" />
              <circle cx="77" cy="167" r="2.2" fill="#1e293b" />
              <circle cx="91" cy="167" r="2.2" fill="#1e293b" />
              <path d="M75 176 Q84 185 93 176" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M78 65 L84 78 L98 80 L88 90 L90 104 L78 97 L66 104 L68 90 L58 80 L72 78 Z" fill="#3b82f6" stroke="#1e293b" strokeWidth="2" />
              <path d="M278 60 L283 70 L294 72 L286 80 L288 91 L278 86 L268 91 L270 80 L262 72 L273 70 Z" fill="#fde047" stroke="#1e293b" strokeWidth="2" />
              <path
                d="M196 36 L140 124 L182 124 L164 204 L224 110 L180 110 Z"
                fill="url(#boltFill)"
                stroke="#1e293b"
                strokeWidth="4"
                strokeLinejoin="round"
              />
            </g>

            {/* Live Drawn Lightning Outline */}
            <path
              d="M196 36 L140 124 L182 124 L164 204 L224 110 L180 110 Z"
              fill="none"
              stroke="#1e293b"
              strokeWidth="4"
              strokeLinejoin="round"
              strokeDasharray="480"
              strokeDashoffset={480 * (1 - boltDraw)}
            />

            {/* Phase 100%: Celebration Rocket & Paint Brush */}
            {isComplete && (
              <g className="db-celebration-pop">
                <g transform="translate(278, 152) rotate(-30)">
                  <path d="M0 -24 C10 -10 10 12 0 22 C-10 12 -10 -10 0 -24 Z" fill="#f8fafc" stroke="#1e293b" strokeWidth="2.5" />
                  <path d="M0 -24 C5 -16 6 -10 6 -6 L-6 -6 C-6 -10 -5 -16 0 -24 Z" fill="#ef4444" stroke="#1e293b" strokeWidth="2" />
                  <circle cx="0" cy="4" r="4.5" fill="#38bdf8" stroke="#1e293b" strokeWidth="2" />
                  <path d="M-5 22 L0 34 L5 22 Z" fill="#f97316" />
                </g>
                <circle cx="252" cy="46" r="4" fill="#ec4899" />
                <circle cx="112" cy="46" r="4" fill="#22c55e" />
                <circle cx="305" cy="120" r="3.5" fill="#fde047" />
              </g>
            )}

            {/* Animated Drawing Pencil (glides while drawing, exits at 100%) */}
            {!isComplete && (
              <g
                className="db-animated-pencil"
                style={{
                  transform: `translate(${150 + Math.sin(progress * 0.14) * 42}px, ${70 + Math.cos(progress * 0.11) * 32}px) rotate(-35deg)`,
                }}
              >
                <rect x="-9" y="-42" width="18" height="44" rx="4" fill="#f59e0b" stroke="#1e293b" strokeWidth="2.5" />
                <rect x="-9" y="-48" width="18" height="10" rx="3" fill="#fb7185" stroke="#1e293b" strokeWidth="2.5" />
                <polygon points="-9,2 9,2 0,18" fill="#fde68a" stroke="#1e293b" strokeWidth="2.5" strokeLinejoin="round" />
                <polygon points="-3,12 3,12 0,18" fill="#1e293b" />
              </g>
            )}
          </svg>
        </div>

        {/* Animated Progress Bar */}
        <div className="db-loading-bar-wrap">
          <div className={`db-loading-pct-badge ${isComplete ? 'done' : ''}`}>{progress}%</div>
          <div className="db-loading-bar-track">
            <div
              className={`db-loading-bar-fill ${isComplete ? 'done' : ''}`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <p className="db-loading-text">{text || phaseLabel}</p>
        <span className="db-loading-sub">{subLabel}</span>
      </div>
    </div>
  );
}
