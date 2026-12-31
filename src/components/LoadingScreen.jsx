import React, { useEffect, useState } from 'react';

const STAGES = [
  { min: 0, img: '/loading-0.jpg', pwaImg: '/loading-pwa-0.jpg', label: 'LOADING DOODLES...', sub: 'Think Quick. Draw Quicker.' },
  { min: 25, img: '/loading-25.jpg', pwaImg: '/loading-pwa-25.jpg', label: 'SKETCHING THE BLITZ...', sub: 'Gathering ideas & 3,093+ words...' },
  { min: 50, img: '/loading-50.jpg', pwaImg: '/loading-pwa-50.jpg', label: 'COLORING THE CANVAS...', sub: 'Warming up brushes & palettes...' },
  { min: 95, img: '/loading-100.jpg', pwaImg: '/loading-pwa-100.jpg', label: 'LOADING COMPLETED!', sub: 'Draw Fast. Guess Faster.' },
];

export function LoadingScreen({ text = '' }) {
  const [progress, setProgress] = useState(0);
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 700 || window.innerHeight > window.innerWidth : false
  );

  useEffect(() => {
    const onResize = () => {
      setIsPortrait(window.innerWidth < 700 || window.innerHeight > window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setProgress(0);
    const start = Date.now();
    const duration = 1200;
    const timer = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setProgress(pct);
      if (pct >= 100) clearInterval(timer);
    }, 35);
    return () => clearInterval(timer);
  }, [text]);

  const stage =
    progress >= 95
      ? STAGES[3]
      : progress >= 50
      ? STAGES[2]
      : progress >= 25
      ? STAGES[1]
      : STAGES[0];

  return (
    <div className="db-loading-backdrop" role="status" aria-live="polite">
      <div className="db-loading-stage-card">
        <div className={`db-loading-art-wrap ${isPortrait ? 'pwa-portrait' : ''}`}>
          <img
            src={isPortrait ? stage.pwaImg : stage.img}
            alt={stage.label}
            className="db-loading-art"
          />
        </div>

        <div className="db-loading-bar-wrap">
          <div className="db-loading-pct-badge">{progress}%</div>
          <div className="db-loading-bar-track">
            <div
              className={`db-loading-bar-fill ${progress >= 95 ? 'done' : ''}`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <p className="db-loading-text">{text || stage.label}</p>
        <span className="db-loading-sub">{stage.sub}</span>
      </div>
    </div>
  );
}
