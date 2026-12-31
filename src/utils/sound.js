class SoundEngine {
  constructor() {
    this.ctx = null;
    this.volume = 0.7;
    this.muted = false;
  }

  _ensureCtx() {
    if (this.muted || this.volume <= 0) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
  }

  setMuted(m) {
    this.muted = Boolean(m);
  }

  _tone(freq, duration, type = 'sine', gainScale = 0.15, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, this.volume * gainScale), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  tick(urgent = false) {
    this._tone(urgent ? 880 : 520, urgent ? 0.08 : 0.04, urgent ? 'triangle' : 'sine', urgent ? 0.14 : 0.06);
  }

  hint() {
    this._tone(660, 0.12, 'sine', 0.12, 0);
    this._tone(880, 0.16, 'sine', 0.12, 0.09);
  }

  correct() {
    this._tone(523.25, 0.12, 'triangle', 0.18, 0);
    this._tone(659.25, 0.12, 'triangle', 0.18, 0.09);
    this._tone(783.99, 0.18, 'triangle', 0.2, 0.18);
    this._tone(1046.5, 0.28, 'triangle', 0.22, 0.28);
  }

  close() {
    this._tone(440, 0.09, 'sine', 0.12, 0);
    this._tone(554.37, 0.12, 'sine', 0.12, 0.08);
  }

  roundEnd() {
    this._tone(392, 0.15, 'sine', 0.15, 0);
    this._tone(349.23, 0.22, 'sine', 0.15, 0.14);
  }

  victory() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._tone(f, 0.22, 'triangle', 0.2, i * 0.1);
    });
  }
}

export const sound = new SoundEngine();
