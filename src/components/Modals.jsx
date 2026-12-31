import React from 'react';
import { AlertTriangle, Volume2, VolumeX, X, Keyboard, Sparkles } from 'lucide-react';
import { ALL_WORDS } from '../data/words';

export function BackWarningModal({ isOpen, onStay, onLeave, contextLabel = 'the game' }) {
  if (!isOpen) return null;
  return (
    <div className="db-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="back-warn-title">
      <div className="db-modal db-modal-warn">
        <div className="db-warn-icon">
          <AlertTriangle size={34} />
        </div>
        <h2 id="back-warn-title" className="db-modal-title">Leave {contextLabel}?</h2>
        <p className="db-modal-desc">
          You pressed Back. If you leave now, your current round progress and scores will be lost.
        </p>
        <div className="db-modal-actions">
          <button type="button" className="db-btn db-btn-green" onClick={onStay}>
            Stay Here
          </button>
          <button type="button" className="db-btn db-btn-red" onClick={onLeave}>
            Go Back
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  isOpen,
  onClose,
  volume,
  onVolumeChange,
  muted,
  onToggleMute,
  showHintLetters,
  onToggleHintLetters,
}) {
  if (!isOpen) return null;
  return (
    <div className="db-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div className="db-modal db-modal-settings">
        <div className="db-modal-header">
          <h2 id="settings-title" className="db-modal-title">Settings</h2>
          <button type="button" className="db-icon-close" onClick={onClose} aria-label="Close settings">
            <X size={20} />
          </button>
        </div>

        <div className="db-settings-body">
          <div className="db-setting-row">
            <div className="db-setting-label">
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              <span>Sound Effects ({muted ? 'Muted' : `${Math.round(volume * 100)}%`})</span>
            </div>
            <div className="db-setting-controls">
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={muted ? 0 : volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              />
              <button type="button" className="db-btn-sm" onClick={onToggleMute}>
                {muted ? 'Unmute' : 'Mute'}
              </button>
            </div>
          </div>

          <div className="db-setting-row">
            <div className="db-setting-label">
              <Sparkles size={18} />
              <span>Show Revealed Hint Letters</span>
            </div>
            <button
              type="button"
              className={`db-toggle-pill ${showHintLetters ? 'on' : 'off'}`}
              onClick={onToggleHintLetters}
            >
              {showHintLetters ? 'Visible' : 'Hidden'}
            </button>
          </div>

          <div className="db-hotkeys-box">
            <div className="db-hotkeys-title">
              <Keyboard size={16} /> Drawing Hotkeys
            </div>
            <div className="db-hotkeys-grid">
              <span><kbd>B</kbd> Brush</span>
              <span><kbd>M</kbd> Marker</span>
              <span><kbd>F</kbd> Bucket Fill</span>
              <span><kbd>E</kbd> Eraser</span>
              <span><kbd>U</kbd> Undo</span>
              <span><kbd>C</kbd> Clear</span>
            </div>
          </div>

          <div className="db-wordbank-badge">
            Word Bank Loaded: <strong>{ALL_WORDS.length.toLocaleString()}+</strong> random words
          </div>
        </div>
      </div>
    </div>
  );
}
