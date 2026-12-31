import React, { useEffect, useState } from 'react';
import { HelpCircle, Newspaper, Pencil } from 'lucide-react';

const HOW_TO_PLAY_SLIDES = [
  {
    title: 'CHOOSE A WORD!',
    caption: 'When it is your turn, pick 1 of the random words within 15 seconds!',
    svg: (
      <svg viewBox="0 0 220 110" className="db-htp-svg">
        <rect x="14" y="38" width="52" height="28" rx="6" fill="none" stroke="#ffffff" strokeWidth="2.5" />
        <rect x="82" y="34" width="56" height="34" rx="6" fill="#2563eb" stroke="#fde047" strokeWidth="2.5" />
        <rect x="154" y="38" width="52" height="28" rx="6" fill="none" stroke="#ffffff" strokeWidth="2.5" />
        <text x="110" y="55" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="bold">HOUSE</text>
        <circle cx="110" cy="84" r="9" fill="#fde047" />
        <path d="M110 68 L110 80" stroke="#fde047" strokeWidth="3" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    title: 'DRAW IT FAST!',
    caption: 'Use the brush, rainbow ink, bucket fill, and custom hotkeys to sketch clues!',
    svg: (
      <svg viewBox="0 0 220 110" className="db-htp-svg">
        <path d="M55 82 L110 30 L165 82 Z" fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinejoin="round" />
        <rect x="96" y="56" width="28" height="26" fill="none" stroke="#fde047" strokeWidth="2.5" />
        <circle cx="168" cy="30" r="14" fill="#fde047" opacity="0.85" />
      </svg>
    ),
  },
  {
    title: 'GUESS & SCORE!',
    caption: 'Type your guess in chat. Faster guesses and great drawings earn bonus points!',
    svg: (
      <svg viewBox="0 0 220 110" className="db-htp-svg">
        <rect x="24" y="20" width="172" height="24" rx="7" fill="rgba(255,255,255,0.12)" stroke="#93c5fd" strokeWidth="1.5" />
        <text x="36" y="36" fill="#ffffff" fontSize="11" fontWeight="bold">PixelFox: house?</text>
        <rect x="24" y="54" width="172" height="28" rx="7" fill="#16a34a" />
        <text x="110" y="72" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="bold">You guessed it! +245 pts</text>
      </svg>
    ),
  },
  {
    title: 'WATCH HINTS!',
    caption: 'Underscores and letter counts show word length, with progressive hint reveals!',
    svg: (
      <svg viewBox="0 0 220 110" className="db-htp-svg">
        <text x="110" y="56" textAnchor="middle" fill="#fde047" fontSize="22" fontFamily="monospace" fontWeight="bold">H _ U _ E</text>
        <rect x="95" y="68" width="30" height="20" rx="6" fill="#2563eb" />
        <text x="110" y="82" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="bold">5</text>
      </svg>
    ),
  },
  {
    title: 'WIN THE CROWN!',
    caption: 'Climb the live scoreboard and claim 1st, 2nd, or 3rd prize on the podium!',
    svg: (
      <svg viewBox="0 0 220 110" className="db-htp-svg">
        <rect x="35" y="58" width="44" height="36" rx="5" fill="#94a3b8" />
        <rect x="88" y="40" width="44" height="54" rx="5" fill="#facc15" />
        <rect x="141" y="66" width="44" height="28" rx="5" fill="#fb923c" />
        <text x="110" y="30" textAnchor="middle" fontSize="20">👑</text>
        <text x="110" y="70" textAnchor="middle" fill="#0f172a" fontSize="14" fontWeight="bold">#1</text>
      </svg>
    ),
  },
];

export function HomeInfoSection() {
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setSlide((s) => (s + 1) % HOW_TO_PLAY_SLIDES.length);
    }, 3600);
    return () => clearInterval(t);
  }, []);

  const current = HOW_TO_PLAY_SLIDES[slide];

  return (
    <section className="db-info-grid" aria-label="About and How to Play">
      <div className="db-card db-info-card">
        <h3 className="db-info-heading">
          <HelpCircle size={18} /> About
        </h3>
        <p className="db-info-p">
          <strong>DoodleBlitz</strong> is a free, ad-free multiplayer drawing and guessing party game for Web and Mobile PWA.
        </p>
        <p className="db-info-p">
          Each round, one player draws a secret word while others race to guess it in chat. The faster you guess, the more points you earn — whoever finishes #1 claims the crown!
        </p>
      </div>

      <div className="db-card db-info-card">
        <h3 className="db-info-heading">
          <Newspaper size={18} /> What&apos;s New
        </h3>
        <ul className="db-news-list">
          <li><strong>4 Game Modes:</strong> Classic, Blitz (35s), Blind (No Hints), and Chill Studio.</li>
          <li><strong>Live Rooms Browser:</strong> Search &amp; paginate Public (Unlocked) and Private (Locked) rooms up to 30 players.</li>
          <li><strong>Rainbow Ink &amp; Custom Hotkeys:</strong> Rebind Brush, Marker, Fill, Eraser, Undo &amp; Clear in Settings.</li>
          <li><strong>Leaderboards:</strong> Daily, Weekly &amp; Monthly top high scores + rounds played.</li>
          <li><strong>Auto-Reconnect:</strong> Disconnect grace period preserves your score &amp; rank.</li>
        </ul>
      </div>

      <div className="db-card db-info-card db-htp-card">
        <h3 className="db-info-heading">
          <Pencil size={18} /> How to play
        </h3>
        <div className="db-htp-stage">
          <div className="db-htp-title">{current.title}</div>
          {current.svg}
          <p className="db-htp-caption">{current.caption}</p>
        </div>
        <div className="db-htp-dots">
          {HOW_TO_PLAY_SLIDES.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              className={`db-htp-dot ${idx === slide ? 'active' : ''}`}
              onClick={() => setSlide(idx)}
              aria-label={`Slide ${idx + 1}: ${s.title}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
