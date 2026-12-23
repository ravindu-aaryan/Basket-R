import { clamp } from './config.js';
// Turns camera tracking into shots. tracker.html owns the camera and the MediaPipe model and posts landmarks here.
const SWEET = 0.78;
const TIPS = { shot: 'Stand 2-3 m back. Hold the ball (real or imaginary) in both hands at your chest, bend your knees, then push up and release above your head.', motion: 'Hold one hand low to load the ball, then flick it up past the line to shoot.', pinch: 'Make a fist to grab the ball. Raise it to add power, then open your hand to shoot.' };
export class Vision {
  constructor(h) { this.h = h; this.on = false; this.style = h.store.get('camstyle', 'shot'); if (!TIPS[this.style]) this.style = 'shot'; this.reset(); this.ref = { shot: 0, motion: 0 }; document.body.classList.toggle('twohand', this.style === 'shot'); window.addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.sky) this._msg(e.data); }); setInterval(() => { if (this.on && this.loaded && performance.now() - this.seen > 1200) { this.loaded = false; this._ball(false); this.h.cancel(); this._pill('Step back into view'); } }, 400); }
  tip() { return TIPS[this.style]; }
  reset() { this.loaded = false; this.y = null; this.v = 0; this.peak = 0; this.cool = 0; this.grab = false; this.lt = 0; this.gap = this.el = this.stand = undefined; this.kn = undefined; this.vm = this.dip = this.after = this.pre = this.apart = 0; this.st = -1; }
  get driving() { return this.on; }
  kind() { return this.style === 'shot' ? 'body' : 'hand'; }
  async toggle() { if (this.on) return this.stop(); this.on = true; this._frame(); this.show(true); this.h.changed(); }
  stop(msg) { this.on = false; if (this.loaded) this.h.cancel(); this.reset(); if (this.f) { this.f.remove(); this.f = null; } this.show(false); if (msg) this.h.note(msg, 'red'); this.h.changed(); }
  _frame() { if (this.f) this.f.remove(); const f = this.f = document.createElement('iframe'); f.allow = 'camera'; f.src = 'tracker.html?mode=' + this.kind(); f.title = 'Camera preview'; document.getElementById('pipview').prepend(f); this._pill('Starting camera...'); this.running = this.kind(); }
  show(v) { document.body.classList.toggle('cam', !!(v && this.on)); }
  setStyle(s) { this.style = s; this.h.store.set('camstyle', s); document.body.classList.toggle('twohand', s === 'shot'); if (this.loaded) this.h.cancel(); this.reset(); if (this.on && this.running !== this.kind()) this._frame(); }
  _pill(t, c = '') { const e = document.getElementById('pill'); if (e.textContent !== t) e.textContent = t; e.className = c; }
  _msg(d) {
    if (d.sky === 'error') return this.stop(d.text); if (d.sky === 'status') return this._pill(d.text); if (!this.on) return;
    const now = performance.now(), dt = clamp((now - (this.lt || now - 33)) / 1000, 0.008, 0.2); this.lt = now; this.cool -= dt; if (!d.lm) { if (!this.loaded) this._pill(this.style === 'shot' ? 'Step into view' : 'Show your hand'); return; } this.seen = now;
    if (d.sky === 'body') this._shot(d.lm, dt); else if (d.sky === 'hand') this._hand(d.lm, dt);
  }
  _track(y, x, dt) { // smoothed height (up = positive) and speed per second
    if (this.y === null || dt >= 0.2) { this.y = y; this.x = x; this.v = 0; return; } const a = 1 - Math.exp(-dt * 22), py = this.y; this.y += (y - this.y) * a; this.x += (x - this.x) * a; this.v += ((this.y - py) / dt - this.v) * (1 - Math.exp(-dt * 26)); if (this.loaded) this.peak = Math.max(this.peak, this.v);
  }
  _load() { if (!this.h.ready() || this.cool > 0) return false; if (!this.h.begin()) return false; this.loaded = true; this.peak = 0; this.x0 = this.x; this.top = this.y; return true; }
  _fire(kind) { // rewards a repeatable motion: your own average flick speed is the perfect one
    const r = this.ref[kind] || this.peak, p = SWEET + clamp((this.peak / r - 1) * 0.15, -0.14, 0.14); this.ref[kind] = r * 0.8 + this.peak * 0.2; this._go(p);
  }
  _go(p) { const dx = this.x - this.x0; this.h.game.aim = clamp(-(Math.abs(dx) < 0.09 ? 0 : dx - Math.sign(dx) * 0.09) * 0.4, -0.13, 0.13); this.loaded = false; this.cool = 0.5; this._pill('SHOT!', 'go'); this.h.release(p); }
  _drive(k) { const g = this.h.game, s = this.h.shooter(); s.driveT = null; s.drive = clamp(k * 1.25, 0, 1); g.meter = clamp(0.3 + k * 0.5, 0.1, 0.8); }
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
  // A real two-hand jump shot: hold the ball in both hands, rise, release with the arms extended, hold the follow-through.
  // Heights are in torso lengths above the shoulders and hand spacing is in metres, so distance from the camera does not matter.
  _shot(lm, dt) {
    const P = i => lm[i], ls = P(11), rs = P(12), lh = P(23), rh = P(24), lw = P(15), rw = P(16), sy = (ls[1] + rs[1]) / 2, sw = Math.max(Math.abs(ls[0] - rs[0]), 0.03), hy = (lh[1] + rh[1]) / 2; if (Math.min(ls[2], rs[2]) < 0.4) { if (!this.loaded) this._pill('Step back a little'); return; }
    let torso = hy - sy; const hips = Math.min(lh[2], rh[2]) > 0.4 && torso > sw * 0.7; if (!hips) torso = sw * 1.35; torso = Math.max(torso, 0.06); const vis = [lw, rw].filter(p => p[2] > 0.25); if (!vis.length) { if (!this.loaded) this._pill('Show both hands'); return; }
    const h = (sy - vis.reduce((a, p) => a + p[1], 0) / vis.length) / torso, mx = 1 - (ls[0] + rs[0]) / 2, x = ((1 - vis.reduce((a, p) => a + p[0], 0) / vis.length) - mx) * 0.22 / sw; this._track(h, x, dt);
    const world = lw.length > 5 && Math.abs(ls[3] - rs[3]) + Math.abs(ls[5] - rs[5]) > 0.05, gap = world ? Math.hypot(lw[3] - rw[3], lw[4] - rw[4], lw[5] - rw[5]) : Math.hypot((lw[0] - rw[0]) * 1.33, lw[1] - rw[1]) / (sw * 1.33) * 0.33; const g = 1 - Math.exp(-dt * 16); this.gap = this.gap === undefined ? gap : this.gap + (gap - this.gap) * g;
    const el = world ? (bend(ls, P(13), lw) + bend(rs, P(14), rw)) / 2 : 90 + clamp((h - 0.2) / 0.5, 0, 1) * 60; this.el = this.el === undefined ? el : this.el + (el - this.el) * g; this.vm = Math.max(this.v, (this.vm || 0) * Math.exp(-dt * 3.2));
    const kv = world && Math.min(P(25)[2], P(26)[2]) > 0.5 && Math.max(P(27)[2], P(28)[2]) > 0.4; if (kv) { const k = Math.min(bend(lh, P(25), P(27)), bend(rh, P(26), P(28))); this.kn = this.kn === undefined ? k : this.kn + (k - this.kn) * g; this.stand = Math.max(this.kn, (this.stand || 150) - dt * 2); this.dip = this.stand - this.kn; } this.knees = kv;
    if (this.after > 0) { this.after -= dt; if (this.y > 0.3) this.held += dt; this.high = Math.max(this.high, this.y); this.ext = Math.max(this.ext, this.el); if (this.after <= 0) this._form(); }
    if (!this.loaded) {
      const ok = vis.length === 2 && this.gap < 0.35 && this.y < 0.32 && Math.abs(this.v) < 2.5; this.pre = ok ? (this.pre || 0) + dt : 0; this._step(0);
      if (this.pre > 0.16) { if (this._load()) { this.legs = 0; this.apart = 0; this.vm = 0; this._ball(true); this._step(1); } else this._pill('Get ready...'); } else this._pill(this.y > 0.32 ? 'Bring hands down' : 'Hands together');
      return;
    }
    this.legs = Math.max(this.legs, this.dip); const s = this.h.shooter(); s.driveT = s.timeForHands(this.y + clamp(this.v, 0, 4) * 0.075); this.h.game.meter = clamp(0.12 + (s.prog = s.driveK) * 0.62, 0.1, 0.77); this._step(this.y > 0.12 ? 2 : 1); this._pill(this.y > 0.12 ? 'Push up!' : 'Holding ball', 'hot');
    this.apart = this.gap > 0.46 && this.y < 0.35 ? this.apart + dt : 0; if (this.apart > 0.3) { this.loaded = false; this._ball(false); this.h.cancel(); this.cool = 0.25; this._pill('Hands together'); return; }
    // the ball leaves when the arms straighten above the head; a fake or a pause at the set point keeps the elbows bent
    if (this.y > 0.42 && (this.el > 127 || (this.gap > 0.36 && this.el > 118))) this._release();
  }
  _release() { this.high = Math.max(this.y, 0); this.ext = this.el; this.held = 0; this.after = 0.5; this._ball(false); this._step(3); this.made = this.peak; this._fire('shot'); }
  _form() { // what a coach would notice first
    const legs = this.knees ? this.legs > 7 : null, high = this.ext > 138 && this.high > 0.55, hold = this.held > 0.25; this.lastForm = { legs, high, hold }; this.h.form && this.h.form(this.lastForm); }
  _ball(on) { this.hasBall = on; if (this.f && this.f.contentWindow) this.f.contentWindow.postMessage({ ball: on }, location.origin); }
  _step(n) { if (this.st === n) return; if (n === 0 && this.after > 0) return; this.st = n; document.querySelectorAll('#steps [data-s]').forEach(e => { const k = +e.dataset.s; e.className = k < n ? 'done' : k === n ? 'now' : ''; }); }
}
function bend(a, b, c) { const u = [a[3] - b[3], a[4] - b[4], a[5] - b[5]], v = [c[3] - b[3], c[4] - b[4], c[5] - b[5]]; return Math.acos(clamp((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) + 1e-6), -1, 1)) * 57.3; }
function closed(lm, was) { const d = (a, b) => Math.hypot(lm[a][0] - lm[b][0], lm[a][1] - lm[b][1]), k = was ? 1.2 : 1.08, s = d(9, 0) + 1e-3; const curl = d(8, 0) < d(6, 0) * k && d(12, 0) < d(10, 0) * k && d(16, 0) < d(14, 0) * k; return curl || d(4, 8) / s < (was ? 0.52 : 0.36); }
