import React, { useEffect, useState } from 'react';
import { AlertTriangle, Volume2, VolumeX, X, Keyboard, Sparkles, RotateCcw, Maximize2, Minimize2, Copy, Check, Link2 } from 'lucide-react';

export const DEFAULT_HOTKEYS = {
  brush: 'b',
  marker: 'm',
  fill: 'f',
  eraser: 'e',
  undo: 'u',
  clear: 'c',
};

const HOTKEY_LABELS = [
  { key: 'brush', label: 'Brush' },
  { key: 'marker', label: 'Marker' },
  { key: 'fill', label: 'Bucket Fill' },
  { key: 'eraser', label: 'Eraser' },
  { key: 'undo', label: 'Undo' },
  { key: 'clear', label: 'Clear' },
];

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
  hotkeys = DEFAULT_HOTKEYS,
  onChangeHotkeys,
  isFullscreen = false,
  onToggleFullscreen,
  roomCode = '',
  roomName = '',
  isPrivate = true,
  isMatchmaking = false,
  onCopyInviteLink,
  copiedInvite = false,
}) {
  const [listeningAction, setListeningAction] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setListeningAction(null);
      return;
    }
    if (!listeningAction) return;

    const onKeyDown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setListeningAction(null);
        return;
      }
      const k = e.key.toLowerCase();
      if (k.length !== 1 || !/^[a-z0-9]$/.test(k)) return;

      const updated = { ...hotkeys };
      const prevKey = updated[listeningAction];
      // Swap if another action already uses this key
      for (const action of Object.keys(updated)) {
        if (action !== listeningAction && updated[action] === k) {
          updated[action] = prevKey;
        }
      }
      updated[listeningAction] = k;
      onChangeHotkeys?.(updated);
      setListeningAction(null);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, listeningAction, hotkeys, onChangeHotkeys]);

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

          {onToggleFullscreen && (
            <div className="db-setting-row">
              <div className="db-setting-label">
                {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                <span>Display Mode</span>
              </div>
              <button
                type="button"
                className={`db-toggle-pill ${isFullscreen ? 'on' : 'off'}`}
                onClick={onToggleFullscreen}
              >
                {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              </button>
            </div>
          )}

          {roomCode && !isMatchmaking && (
            <div className="db-setting-row">
              <div className="db-setting-label">
                <Link2 size={18} />
                <span>{isPrivate ? `Private Room (${roomCode})` : roomName || 'Public Room'}</span>
              </div>
              <button type="button" className="db-btn-sm" onClick={onCopyInviteLink}>
                {copiedInvite ? <Check size={13} /> : <Copy size={13} />}
                {copiedInvite ? 'Copied!' : 'Copy Link'}
              </button>
            </div>
          )}

          <div className="db-hotkeys-box">
            <div className="db-hotkeys-head">
              <div className="db-hotkeys-title" style={{ marginBottom: 0 }}>
                <Keyboard size={16} /> Drawing Hotkeys (Click to Customize)
              </div>
              <button
                type="button"
                className="db-btn-sm"
                onClick={() => {
                  setListeningAction(null);
                  onChangeHotkeys?.({ ...DEFAULT_HOTKEYS });
                }}
                title="Reset hotkeys to default"
              >
                <RotateCcw size={12} /> Reset
              </button>
            </div>
            <div className="db-hotkeys-grid">
              {HOTKEY_LABELS.map(({ key, label }) => {
                const isListening = listeningAction === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`db-hotkey-btn ${isListening ? 'listening' : ''}`}
                    onClick={() => setListeningAction(isListening ? null : key)}
                    title={`Click to rebind ${label}`}
                  >
                    <kbd>{isListening ? '...' : (hotkeys[key] || '').toUpperCase()}</kbd>
                    <span>{isListening ? 'Press key' : label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
