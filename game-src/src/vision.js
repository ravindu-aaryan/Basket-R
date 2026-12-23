import { clamp } from './config.js';
// Turns camera tracking into shots. tracker.html owns the camera and the MediaPipe model and posts landmarks here.
const SWEET = 0.78;
const TIPS = { body: 'Stand 2-3 m back so your head and hips are visible. Bring both hands to your chest, then shoot up over your head.', motion: 'Hold one hand low to load the ball, then flick it up past the line to shoot.', pinch: 'Make a fist to grab the ball. Raise it to add power, then open your hand to shoot.' };
export class Vision {
  constructor(h) { this.h = h; this.on = false; this.style = h.store.get('style', 'body'); if (!TIPS[this.style]) this.style = 'body'; this.reset(); this.ref = { body: 0, motion: 0 }; window.addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.sky) this._msg(e.data); }); setInterval(() => { if (this.on && this.loaded && performance.now() - this.seen > 1200) { this.loaded = false; this.h.cancel(); this._pill('Step back into view'); } }, 400); }
  tip() { return TIPS[this.style]; }
  reset() { this.loaded = false; this.y = null; this.v = 0; this.peak = 0; this.cool = 0; this.grab = false; this.lt = 0; }
  get driving() { return this.on; }
  kind() { return this.style === 'body' ? 'body' : 'hand'; }
  async toggle() { if (this.on) return this.stop(); this.on = true; this._frame(); this.show(true); this.h.changed(); }
  stop(msg) { this.on = false; if (this.loaded) this.h.cancel(); this.reset(); if (this.f) { this.f.remove(); this.f = null; } this.show(false); if (msg) this.h.note(msg, 'red'); this.h.changed(); }
  _frame() { if (this.f) this.f.remove(); const f = this.f = document.createElement('iframe'); f.allow = 'camera'; f.src = 'tracker.html?mode=' + this.kind(); f.title = 'Camera preview'; document.getElementById('pipview').prepend(f); this._pill('Starting camera...'); this.running = this.kind(); }
  show(v) { document.body.classList.toggle('cam', !!(v && this.on)); }
  setStyle(s) { this.style = s; this.h.store.set('style', s); if (this.loaded) this.h.cancel(); this.reset(); if (this.on && this.running !== this.kind()) this._frame(); }
  _pill(t, c = '') { const e = document.getElementById('pill'); if (e.textContent !== t) e.textContent = t; e.className = c; }
  _msg(d) {
    if (d.sky === 'error') return this.stop(d.text); if (d.sky === 'status') return this._pill(d.text); if (!this.on) return;
    const now = performance.now(), dt = clamp((now - (this.lt || now - 33)) / 1000, 0.008, 0.2); this.lt = now; this.cool -= dt; if (!d.lm) { if (!this.loaded) this._pill(this.style === 'body' ? 'Step into view' : 'Show your hand'); return; } this.seen = now;
    if (d.sky === 'body') this._body(d.lm, dt); else if (d.sky === 'hand') this._hand(d.lm, dt);
  }
  _track(y, x, dt) { // smoothed height (up = positive) and speed per second
    if (this.y === null || dt >= 0.2) { this.y = y; this.x = x; this.v = 0; return; } const a = 1 - Math.exp(-dt * 22), py = this.y; this.y += (y - this.y) * a; this.x += (x - this.x) * a; this.v += ((this.y - py) / dt - this.v) * (1 - Math.exp(-dt * 26)); if (this.loaded) this.peak = Math.max(this.peak, this.v);
  }
  _load() { if (!this.h.ready() || this.cool > 0) return false; if (!this.h.begin()) return false; this.loaded = true; this.peak = 0; this.x0 = this.x; this.top = this.y; return true; }
  _fire(kind) { // rewards a repeatable motion: your own average flick speed is the perfect one
    const r = this.ref[kind] || this.peak, p = SWEET + clamp((this.peak / r - 1) * 0.15, -0.14, 0.14); this.ref[kind] = r * 0.8 + this.peak * 0.2; this._go(p);
  }
  _go(p) { const dx = this.x - this.x0; this.h.game.aim = clamp(-(Math.abs(dx) < 0.09 ? 0 : dx - Math.sign(dx) * 0.09) * 0.4, -0.13, 0.13); this.loaded = false; this.cool = 0.5; this._pill('SHOT!', 'go'); this.h.release(p); }
  _drive(k) { const g = this.h.game, s = this.h.shooter(); s.drive = clamp(k * 1.25, 0, 1); g.meter = clamp(0.3 + k * 0.5, 0.1, 0.8); }
  _hand(lm, dt) {
    const c = lm[9], y = 1 - c[1], x = 1 - c[0]; this._track(y, x, dt); const was = this.grab; this.grab = closed(lm, was);
    if (this.style === 'motion') {
      if (!this.loaded) { if (this.y < 0.58) { if (!this._load()) this._pill('Get ready...'); } else this._pill('Lower your hand'); }
      if (this.loaded) { this._pill('Flick up to shoot!', 'hot'); this._drive(clamp((this.y - 0.2) / 0.5, 0, 1)); const flick = this.y > 0.52 && this.peak > 1.1 && this.v < this.peak * 0.5; if ((this.y >= 0.7 && this.peak > 0.25) || flick) this._fire('motion'); }
    } else {
      if (!this.loaded) { if (this.grab) { if (!this._load()) this._pill('Get ready...'); } else this._pill('Make a fist to grab'); }
      if (this.loaded) { const m = clamp(0.45 + (this.y - 0.25) * 0.72, 0.2, 0.95); this._drive(clamp((this.y - 0.2) / 0.5, 0, 1)); this.h.game.meter = m; this._pill('Open hand to shoot', Math.abs(m - SWEET) < 0.085 ? 'go' : 'hot'); if (!this.grab && was) this._go(Math.abs(m - SWEET) < 0.085 ? SWEET : m); }
    }
  }
  _body(lm, dt) { // heights are measured in torso lengths, so distance from the camera does not matter
    const P = i => lm[i], ls = P(11), rs = P(12), lh = P(23), rh = P(24), sy = (ls[1] + rs[1]) / 2, sw = Math.abs(ls[0] - rs[0]); let torso = (lh[1] + rh[1]) / 2 - sy; if (Math.min(lh[2], rh[2]) < 0.4 || torso < sw * 0.7) torso = sw * 1.35; torso = Math.max(torso, 0.06);
    const w = [P(15), P(16)].filter(p => p[2] > 0.35); if (!w.length) { if (!this.loaded) this._pill('Show your hands'); return; } const top = w.reduce((a, b) => a[1] < b[1] ? a : b), h = (sy - top[1]) / torso, mx = 1 - (ls[0] + rs[0]) / 2, x = ((1 - w.reduce((a, b) => a + b[0], 0) / w.length) - mx) * 0.22 / Math.max(sw, 0.05); this._track(h, x, dt);
    if (!this.loaded) { if (this.y < 0.12) { if (!this._load()) this._pill('Get ready...'); } else this._pill(this.y >= 0.12 ? 'Bring your hands down' : 'Bring your hands down'); }
    if (this.loaded) { this._pill('Shoot up!', 'hot'); this._drive(clamp((this.y + 0.45) / 0.9, 0, 1)); if ((this.y > 0.72 && this.peak > 1) || (this.y > 0.42 && this.peak > 2.4 && this.v < this.peak * 0.45)) this._fire('body'); }
  }
}
function closed(lm, was) { const d = (a, b) => Math.hypot(lm[a][0] - lm[b][0], lm[a][1] - lm[b][1]), k = was ? 1.2 : 1.08, s = d(9, 0) + 1e-3; const curl = d(8, 0) < d(6, 0) * k && d(12, 0) < d(10, 0) * k && d(16, 0) < d(14, 0) * k; return curl || d(4, 8) / s < (was ? 0.52 : 0.36); }
