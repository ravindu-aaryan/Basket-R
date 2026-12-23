// Everything is synthesised, so there are no sound files to load.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; }
  init() {
    if (!this.ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; this.ctx = new A(); const c = this.ctx; this.out = c.createDynamicsCompressor(); this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9; this.out.connect(this.master); this.master.connect(c.destination); this._noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this._noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this._crowd(); }
    if (this.ctx.state === 'suspended') this.ctx.resume(); return true;
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.9; }
  _crowd() { // three drifting vowel-like bands of noise make a believable murmur
    const c = this.ctx; this.crowdG = c.createGain(); this.crowdG.gain.value = 0.05; this.crowdG.connect(this.out);
    for (const [f, q, g, r] of [[430, 0.7, 0.9, 0.83], [950, 0.9, 0.55, 1], [2100, 0.8, 0.2, 1.13]]) { const s = c.createBufferSource(); s.buffer = this._noise; s.loop = true; s.playbackRate.value = r; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const a = c.createGain(); a.gain.value = g; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.13 + r * 0.21; lg.gain.value = g * 0.3; l.connect(lg); lg.connect(a.gain); l.start(); s.connect(b); b.connect(a); a.connect(this.crowdG); s.start(0, r); }
  }
  // outdoors: soft wind and a few birds instead of a crowd
  outdoors(on) { this.park = on; if (!this.ctx || !on || this.windG) { if (this.windG) this.windG.gain.setTargetAtTime(on ? 0.05 : 0, this.ctx.currentTime, 0.4); return; } const c = this.ctx, s = c.createBufferSource(); s.buffer = this._noise; s.loop = true; const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 420; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.11; lg.gain.value = 160; l.connect(lg); lg.connect(b.frequency); l.start(); this.windG = c.createGain(); this.windG.gain.value = 0.05; s.connect(b); b.connect(this.windG); this.windG.connect(this.out); s.start(); }
  birds(dt) { if (!this.park || !this.ctx || this.muted) return; this.bt = (this.bt || 1) - dt; if (this.bt > 0) return; this.bt = 1.2 + Math.random() * 4.5; const f = 2600 + Math.random() * 1900, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) this._t('sine', f * (1 + Math.random() * 0.2), f * (0.8 + Math.random() * 0.5), 0.07 + Math.random() * 0.06, 0.012 + Math.random() * 0.012, i * (0.11 + Math.random() * 0.05)); }
  clap() { for (let i = 0; i < 5; i++) this._n(0.05, 'bandpass', 1500 + Math.random() * 500, 900, 0.12, 1.2, 0.25 + i * 0.19); }
  crowd(level) { if (this.park) level = -0.14; if (this.crowdG) this.crowdG.gain.setTargetAtTime(Math.max(0, 0.045 + level * 0.32), this.ctx.currentTime, 0.18); }
  _n(dur, type, f0, f1, g, q = 1, at = 0) { if (!this.init()) return; const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(); s.buffer = this._noise; const b = c.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); const a = c.createGain(); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(b); b.connect(a); a.connect(this.out); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02); }
  _t(type, f0, f1, dur, g, at = 0) { if (!this.init()) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(a); a.connect(this.out); o.start(t); o.stop(t + dur + 0.02); }
  bounce(v) { const k = Math.min(1, v); this._t('sine', 150 + 40 * k, 62, 0.13, 0.5 * k); this._t('triangle', 410, 190, 0.05, 0.12 * k); this._n(0.045, 'lowpass', 1500, 300, 0.25 * k); }
  whoosh() { this._n(0.24, 'bandpass', 700, 250, 0.16); }
  squeak() { const f = 1500 + Math.random() * 900; this._t('sawtooth', f, f * 1.35, 0.05 + Math.random() * 0.05, 0.022); }
  rim(v) { const k = Math.min(1, v); for (const [f, g] of [[372, 0.2], [691, 0.13], [1180, 0.09], [2060, 0.05]]) this._t('triangle', f, f * 0.97, 0.38, g * k); this._n(0.04, 'highpass', 1800, 900, 0.2 * k); }
  board(v) { const k = Math.min(1, v); this._t('sine', 205, 118, 0.16, 0.42 * k); this._n(0.06, 'lowpass', 900, 200, 0.3 * k); }
  swish(clean) { this._n(0.3, 'bandpass', 5200, 1700, clean ? 0.6 : 0.35, 0.8); this._n(0.14, 'highpass', 3000, 6000, 0.16, 1, 0.04); }
  green() { [659, 988, 1319].forEach((f, i) => this._t('sine', f, f, 0.2, 0.07, i * 0.05)); }
  ui() { this._t('sine', 620, 760, 0.06, 0.06); }
  groan() { this._n(0.9, 'bandpass', 620, 260, 0.16, 2.2); }
  buzzer() { this._t('sawtooth', 208, 204, 1.1, 0.24); this._t('square', 311, 306, 1.1, 0.09); }
  horn() { [262, 330, 392, 523].forEach((f, i) => { this._t('sawtooth', f, f, 0.16, 0.08, i * 0.13); }); }
}
