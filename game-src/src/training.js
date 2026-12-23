import { DRILLS, HOOP } from './config.js';
// Playground sessions: what to shoot next, how each shot went, and what to work on.
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
export class Training {
  constructor(store) { this.store = store; this.id = store.get('drill', 'form'); if (!DRILLS.some(d => d.id === this.id)) this.id = 'form'; this.log = []; }
  get d() { return DRILLS.find(d => d.id === this.id); }
  pick(id) { this.id = id; this.store.set('drill', id); }
  start() { this.log = []; return this.at(0); }
  at(i) { const d = this.d, n = d.from.length; return d.from[Math.floor(i / (d.rep || 1)) % n]; }
  next() { return this.at(this.log.length); }
  get done() { return this.d.n > 0 && this.log.length >= this.d.n; }
  get made() { return this.log.filter(s => s.made).length; }
  // off: how far the release was from perfect, in ms (minus = early). arc: entry angle at the rim.
  add(s) { this.log.push(s); const run = this.log.slice(-3); let tip;
    if (s.made && s.clean) tip = run.length === 3 && run.every(x => x.made) ? 'Three in a row. That is your rhythm.' : 'Pure. Do exactly that again.'; else if (s.made && s.board) tip = 'Off the glass. It counts!'; else if (s.made) tip = 'Good bounce. A touch cleaner next time.';
    else if (run.length === 3 && run.every(x => x.off < -s.win)) tip = 'You keep letting go early. Wait for the top of the jump.'; else if (run.length === 3 && run.every(x => x.off > s.win)) tip = 'Always late. Release before you start coming down.'; else if (s.off < -s.win) tip = s.touch ? 'Early. Let it go at the top of the jump.' : 'Way early. Slow down and rise with the ball.'; else if (s.off > s.win) tip = s.touch ? 'Late. Let go a moment sooner.' : 'Too late. Do not hold it at the top.'; else if (Math.abs(s.aim) > 0.02) tip = 'Good timing, but it drifted sideways. Square up.'; else tip = 'Good shot. The rim said no.'; return s.tip = tip; }
  summary() {
    const L = this.log, d = this.d, m = this.made, pct = L.length ? m / L.length : 0, off = L.map(s => s.off), mean = avg(off), sd = Math.sqrt(avg(off.map(o => (o - mean) ** 2))), good = L.filter(s => Math.abs(s.off) <= s.win).length; const stars = !d.goal ? 0 : m >= d.goal + Math.ceil((d.n - d.goal) * 0.6) ? 3 : m >= d.goal ? 2 : m >= d.goal * 0.6 ? 1 : 0; const by = {}; L.forEach(s => { const k = s.x.toFixed(1) + ',' + s.z.toFixed(1); (by[k] = by[k] || { x: s.x, z: s.z, n: 0, m: 0 }).n++; if (s.made) by[k].m++; });
    let note = 'Consistent release. Take it further out.'; if (mean < -45) note = 'You release about ' + Math.round(-mean) + ' ms early on average. Rise first, then shoot.'; else if (mean > 45) note = 'You release about ' + Math.round(mean) + ' ms late on average. Let go sooner.'; else if (sd > 90) note = 'Your timing moves around a lot. Use the same rhythm on every shot.'; else if (pct < 0.5) note = 'Timing is close. Watch the green window and repeat.'; const w = Object.values(by).filter(b => b.n > 1).sort((a, b) => a.m / a.n - b.m / b.n)[0]; if (w && w.m / w.n < 0.4 && Object.keys(by).length > 2) note += ' Weakest side: ' + (w.x < -0.5 ? 'left.' : w.x > 0.5 ? 'right.' : 'middle.');
    const key = 'drill_' + d.id, best = +this.store.get(key, 0), rec = m > best; if (rec) this.store.set(key, m); return { m, n: L.length, pct, mean, sd, good, stars, by: Object.values(by), note, best: Math.max(best, m), rec: rec && best > 0 };
  }
  chart(c) { // half-court shot chart
    const x = c.getContext('2d'), W = c.width, H = c.height, k = W / 15.6, X = v => W / 2 + v * k, Y = v => (v + 7.2) * k; x.clearRect(0, 0, W, H); x.fillStyle = '#275c74'; x.fillRect(0, 0, W, H); x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.beginPath(); x.moveTo(X(-6.6), Y(-6.825)); x.lineTo(X(-6.6), Y(-3.835)); x.arc(X(0), Y(HOOP.z), 6.75 * k, Math.PI - 0.211, 0.211, true); x.lineTo(X(6.6), Y(-6.825)); x.fillStyle = '#c4623c'; x.fill(); x.strokeStyle = '#efece2'; x.lineWidth = 2; x.stroke(); x.fillStyle = '#26425c'; x.fillRect(X(-2.45), Y(-6.825), 4.9 * k, 5.8 * k); x.strokeRect(X(-2.45), Y(-6.825), 4.9 * k, 5.8 * k); x.beginPath(); x.arc(X(0), Y(-1.025), 1.8 * k, 0, Math.PI); x.stroke(); x.strokeRect(X(-7.5), Y(-6.825), 15 * k, 20 * k); x.beginPath(); x.arc(X(0), Y(HOOP.z), 0.3 * k, 0, 7); x.stroke(); x.restore();
    const S = this.summary0(); x.textAlign = 'center'; x.textBaseline = 'middle'; for (const b of S) { const p = b.m / b.n, r = 0.62 * k; x.beginPath(); x.arc(X(b.x), Y(b.z), r, 0, 7); x.fillStyle = p >= 0.6 ? '#1fae5f' : p >= 0.35 ? '#e0a020' : '#c93a3a'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); x.fillStyle = '#fff'; x.font = `700 ${Math.round(k * 0.78)}px Teko, sans-serif`; x.fillText(b.m + '/' + b.n, X(b.x), Y(b.z) + 1); }
  }
  summary0() { const by = {}; for (const s of this.log) { const k = Math.round(s.x) + ',' + Math.round(s.z); const b = by[k] = by[k] || { x: s.x, z: s.z, n: 0, m: 0 }; b.n++; if (s.made) b.m++; } return Object.values(by); }
}
export { DRILLS };
