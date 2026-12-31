import React from 'react';
import { Eye, EyeOff, Sparkles } from 'lucide-react';
import { buildMaskedChars, getWordLengths } from '../data/words';

export function WordHintBar({
  word,
  isDrawer,
  revealedIndices,
  maxHints,
  hintsUsed,
  showHintLetters,
  onToggleHintLetters,
  phase,
}) {
  if (!word) {
    return (
      <div className="db-word-bar">
        <span className="db-word-label">{phase === 'choosing' ? 'CHOOSING WORD' : 'WAITING'}</span>
        <span className="db-word-waiting">...</span>
      </div>
    );
  }

  const lengths = getWordLengths(word);
  const maskedChars = buildMaskedChars(word, showHintLetters ? revealedIndices : new Set());

  return (
    <div className="db-word-bar">
      <div className="db-word-top-row">
        <span className="db-word-label">{isDrawer ? 'DRAW THIS' : 'GUESS THIS'}</span>
        {!isDrawer && (
          <div className="db-hint-meta">
            <span className="db-hint-pill" title="Hints revealed / Total hints">
              <Sparkles size={12} />
              Hints {hintsUsed}/{maxHints}
            </span>
            <button
              type="button"
              className="db-hint-toggle"
              onClick={onToggleHintLetters}
              title={showHintLetters ? 'Hide revealed hint letters' : 'Show revealed hint letters'}
            >
              {showHintLetters ? <Eye size={13} /> : <EyeOff size={13} />}
            </button>
          </div>
        )}
      </div>

      {isDrawer ? (
        <div className="db-word-drawer">{word}</div>
      ) : (
        <div className="db-word-masked-wrap">
          <div className="db-word-chars">
            {maskedChars.map((ch, idx) => {
              if (ch === ' ') {
                return <span key={idx} className="db-char-space" />;
              }
              const isRevealed = ch !== '_';
              return (
                <span
                  key={idx}
                  className={`db-char-slot ${isRevealed ? 'db-char-revealed' : 'db-char-hidden'}`}
                >
                  {ch}
                </span>
              );
            })}
          </div>
          <span className="db-word-lengths" title="Letters per word">
            {lengths.join(' ')}
          </span>
        </div>
      )}
    </div>
  );
}
