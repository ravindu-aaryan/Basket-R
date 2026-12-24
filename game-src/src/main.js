import * as THREE from 'three';
import { HOOP, RIM_R, RIM_TUBE, BALL_R, BOARD, G, THREE_R, SPOTS, CAST, castById, clamp, smooth } from './config.js';
import { Actor, loadAnim, tex } from './actor.js';
import { Arena } from './arena.js';
import { Sound } from './audio.js';
import { Vision } from './vision.js';
import { Park } from './park.js';
import { Training, DRILLS } from './training.js';

const $ = id => document.getElementById(id), BASE = 'models/', V3 = (x, y, z) => new THREE.Vector3(x, y, z), hoop = V3(HOOP.x, HOOP.y, HOOP.z);
const qs = new URLSearchParams(location.search), store = { get(k, d) { try { return localStorage.getItem('skyhoops_' + k) || d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('skyhoops_' + k, v); } catch (e) { /* private mode */ } } };
const snd = new Sound(); const SWEET = 0.78, GREEN = 0.048;
const LEVELS = { rookie: { n: 'Rookie', s: 0.125 }, pro: { n: 'Pro', s: 0.075 }, legend: { n: 'Legend', s: 0.045 } };
const MODES = { world: 'Around the World', contest: '60s Shootout', versus: 'Versus', free: 'Free Shoot', training: 'Training' };

const g = { phase: 'load', mode: store.get('mode', 'world'), view: store.get('view', 'shoulder'), level: store.get('level', 'pro'), score: 0, opp: 0, streak: 0, best: 0, makes: 0, shots: 0, spot: 0, time: 60, clock: false, charging: false, input: null, meter: 0, dir: 1, aim: 0, slow: 1, slowT: 0, turn: 'me', t: 0, queued: false, keys: {}, power: SWEET, orb: 0, cel: 0, venue: store.get('venue', 'arena') }, train = new Training(store);
if (!MODES[g.mode]) g.mode = 'world';
let park = null, renderer, scene, camera, arena, me = null, opp = null, vision, mates = [];
const faces = {}; CAST.forEach(c => { const i = new Image(); i.src = BASE + c.id + '_face.webp'; faces[c.id] = i; });

// ------------------------------------------------------------------ quality
const TIER = { low: { pr: 0.85, h: 620, refl: 0, sh: 1024, crowd: 0.42, mates: 0 }, med: { pr: 1.3, h: 800, refl: 256, sh: 1024, crowd: 0.7, mates: 2 }, high: { pr: 2, h: 1150, refl: 448, sh: 2048, crowd: 1, mates: 3 } };
const Qy = { pick: qs.get('q') || store.get('quality', 'auto'), cur: 'med', acc: 0, n: 0, upTried: false };
function applyQuality(n, soft) {
  Qy.cur = n; const q = TIER[n]; const pr = Math.min(window.devicePixelRatio || 1, q.pr) * Math.min(1, q.h / (window.innerHeight * Math.min(window.devicePixelRatio || 1, q.pr))); renderer.setPixelRatio(Math.max(0.5, pr)); resize();
  arena.reflOn.value = q.refl && !inPark() ? 1 : 0; if (q.refl) arena.rt.setSize(Math.round(q.refl * camera.aspect), q.refl);
  if (soft) return; Qy.scene = n; const s = arena.key.shadow; if (s.mapSize.x !== q.sh) { s.mapSize.set(q.sh, q.sh); if (s.map) { s.map.dispose(); s.map = null; } } arena.setCrowd(q.crowd); if (park) park.quality(n); if (me) showMates();
}
const inPark = () => !!(park && park.group && park.group.visible), wantVenue = () => g.mode === 'training' ? 'park' : g.venue;
async function setVenue(v) {
  const p = v === 'park'; if (p && !park) { document.body.classList.add('busy'); try { const k = new Park(renderer, scene, BASE); await k.build(); k.group.visible = false; k.addBalls(balls[0].m.geometry, balls[0].m.material); park = k; park.quality(Qy.scene || Qy.cur); k.loadPeople(prep).then(() => park.quality(Qy.scene || Qy.cur)).catch(() => {}); } catch (e) { console.error(e); toast('PLAYGROUND FAILED TO LOAD', 'red'); return; } finally { document.body.classList.remove('busy'); } }
  if (p === inPark()) return; arena.show(!p); if (park) park.show(p, arena); renderer.toneMappingExposure = p ? 0.92 : 1.02; snd.outdoors(p); arena.reflOn.value = TIER[Qy.cur].refl && !p ? 1 : 0; showMates(); cam.cut = true;
}
function autoQuality(raw) {
  if (Qy.pick !== 'auto' || document.hidden || raw > 0.4 || overlay()) return; Qy.acc += raw; Qy.n++; if (Qy.acc < 3) return; const ms = Qy.acc / Qy.n * 1000; Qy.acc = Qy.n = 0;
  Qy.bad = ms > 21.5 ? (Qy.bad || 0) + 1 : 0; if (Qy.bad >= 2 && Qy.cur !== 'low') { Qy.bad = 0; applyQuality(Qy.cur === 'high' ? 'med' : 'low', true); Qy.upTried = true; store.set('tier', Qy.cur); } else if (ms < 17.4 && !Qy.upTried && Qy.cur !== 'high') { applyQuality(Qy.cur === 'low' ? 'med' : 'high', true); store.set('tier', Qy.cur); }
}
function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }

// ------------------------------------------------------------------ balls
class Ball {
  constructor(geo, mat) { this.m = new THREE.Mesh(geo, mat); this.m.castShadow = true; scene.add(this.m); this.p = V3(0, -5, 0); this.v = V3(); this.w = V3(); this.off = V3(); this.offV = V3(); this.old = V3(); this.state = 'off'; this.m.visible = false; }
  launch(p, v, by) { this.p.copy(p); this.v.copy(v); this.state = 'air'; this.t = 0; this.idle = 0; this.m.scale.setScalar(1); this.rim = this.board = this.through = this.scored = this.done = false; this.by = by; const s = _x.set(v.z, 0, -v.x).normalize(); this.w.copy(s).multiplyScalar(-11); }
  spin(dt) { const l = this.w.length(); if (l > 0.01) this.m.quaternion.premultiply(_q.setFromAxisAngle(_x.copy(this.w).multiplyScalar(1 / l), l * dt)); }
  step(dt) {
    this.t += dt; const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n, p = this.p, v = this.v;
    for (let i = 0; i < n; i++) {
      const py = p.y, pz = p.z; v.y += G * h; p.addScaledVector(v, h);
      if (p.y < BALL_R) { p.y = BALL_R; if (v.y < -0.5) { snd.bounce(-v.y / 7); v.y *= -0.74; } else v.y = 0; v.x *= 0.985; v.z *= 0.985; this.w.set(v.z / BALL_R, 0, -v.x / BALL_R).multiplyScalar(0.7); this.floor = (this.floor || 0) + 1; }
      // glass
      const y1 = BOARD.y0 + BOARD.h, f = BOARD.z + 0.015 + BALL_R, bk = BOARD.z - 0.015 - BALL_R;
      if (Math.abs(p.x) < BOARD.w / 2 + 0.05 && p.y > BOARD.y0 - 0.05 && p.y < y1 + 0.05) { if (pz >= f && p.z < f && v.z < 0) { p.z = f; snd.board(-v.z / 5); v.z *= -0.68; v.x *= 0.9; v.y *= 0.94; this.board = true; this.w.multiplyScalar(0.5); } else if (pz <= bk && p.z > bk && v.z > 0) { p.z = bk; v.z *= -0.6; snd.board(0.4); } }
      // rim: nearest point on the exact ring
      const dx = p.x - hoop.x, dz = p.z - hoop.z, r = Math.hypot(dx, dz) || 1e-6, rr = RIM_R + RIM_TUBE, cx = hoop.x + dx / r * rr, cz = hoop.z + dz / r * rr, ex = p.x - cx, ey = p.y - hoop.y, ez = p.z - cz, d = Math.hypot(ex, ey, ez), R = BALL_R + RIM_TUBE;
      if (d < R && d > 1e-6) { const nx = ex / d, ny = ey / d, nz = ez / d, vn = v.x * nx + v.y * ny + v.z * nz; p.x += nx * (R - d); p.y += ny * (R - d); p.z += nz * (R - d); if (vn < 0) { const e = 1.5; v.x -= e * vn * nx; v.y -= e * vn * ny; v.z -= e * vn * nz; if (vn < -0.5) snd.rim(-vn / 5); if (vn < -0.35) this.rim = true; this.w.multiplyScalar(0.8); } }
      if (this.state === 'air' && !this.scored && v.y < 0) { if (py >= hoop.y && p.y < hoop.y && r < RIM_R) this.through = true; if (this.through && p.y < hoop.y - 0.13) { if (r < RIM_R + 0.02) { this.scored = true; onScore(this); } else this.through = false; } }
      if (this.scored && p.y > hoop.y - 0.55 && p.y < hoop.y) { v.x *= 1 - 7 * h; v.z *= 1 - 7 * h; v.y *= 1 - 4.6 * h; } // drag from the net
    }
    // stanchion and stands keep loose balls in the arena
    if (p.z < -7.9 && Math.abs(p.x) < 1) { p.z = -7.9; v.z = Math.abs(v.z) * 0.4; } if (Math.abs(p.x) > 11.4) { p.x = Math.sign(p.x) * 11.4; v.x *= -0.5; } if (p.z < -9.8) { p.z = -9.8; v.z *= -0.5; }
    this.spin(dt); this.m.position.copy(p); if (this.state === 'free') { this.idle = (this.idle || 0) + dt; const s = 1 - smooth(this.idle, 2.2, 2.7); this.m.scale.setScalar(Math.max(0.001, s)); if (s <= 0) { this.state = 'off'; this.m.visible = false; } }
    if (this.state === 'air' && !this.done) { const past = !this.scored && ((p.y < 2.3 && v.y < 0 && this.t > 0.5) || this.t > 3.2); if (past) { this.done = true; onMiss(this); } else if (this.scored && p.y < 1.9) { this.done = true; afterShot(true); } if (this.done) this.state = 'free'; }
  }
}
const _x = V3(), _y = V3(), _z = V3(), _q = new THREE.Quaternion(); let balls = [], ball = null;
function nextBall() { return balls.find(b => b.state === 'off') || balls.filter(b => b !== ball && b.state === 'free').sort((a, b) => b.t - a.t)[0] || balls.find(b => b !== ball); }
function passTo(a) { // feed the shooter from outside the picture
  const b = nextBall(); ball = b; b.state = 'pass'; b.t = 0; b.dur = 0.6; const y = a.faceYawAt(a.target), s = Math.sin(y), c = Math.cos(y); b.from = V3(clamp(a.target.x - c * 5.6 + s * 0.4, -12, 12), 1.5, a.target.z + s * 5.6 + c * 0.4); b.to = a; b.floor = 0; b.w.set(9, 2, 0); b.m.visible = true; b.m.scale.setScalar(0.001); a.setMode('catch', 0.4);
}
const shooter = () => g.turn === 'opp' && opp ? opp : me;
function solve(a, from, power, aim) { // exact ballistic arc; the sweet spot drops dead centre
  const dx = hoop.x - from.x, dz = hoop.z - from.z, d = Math.hypot(dx, dz), pd = power - SWEET, green = Math.abs(pd) <= GREEN, h = Math.atan2(dx, dz) + aim, lay = a.shotName === 'layup', y = hoop.y + 0.02;
  const k = lay ? d + (green ? pd * 0.12 : pd * 1.9) : d * (1 + (green ? pd * 0.14 : clamp(pd, -0.2, 0.2) * 0.72)), T = lay ? clamp(0.5 + d * 0.14, 0.56, 0.8) : clamp(0.8 + d * 0.078, 0.9, 1.42), vy = (y - from.y - 0.5 * G * T * T) / T;
  return { v: V3(Math.sin(h) * k / T, vy, Math.cos(h) * k / T), green, T, arc: Math.atan2(-(vy + G * T), k / T) * 57.3 };
}

// ------------------------------------------------------------------ shooting
function canCharge() { return g.phase === 'play' && g.turn === 'me' && me && !g.charging && ball && me.atSpot2(); }
function pickShot() { const T = g.mode === 'training', d = Math.hypot(me.pos.x - hoop.x, me.pos.z - hoop.z); if (T && train.d.clip) return train.d.clip; if ((g.mode === 'free' || (T && train.id === 'open')) && d < 4.6 && d > 2.2 && g.keys.up) return 'layup'; if (Math.abs(me.pos.x) < 0.6 && Math.abs(me.pos.z - SPOTS[0].z) < 0.5) return 'shotFT'; if (T && train.id === 'form') return 'shotFT'; return null; }
function begin(method) {
  if (g.phase !== 'play' || g.turn !== 'me' || g.charging || !me) return false; snd.init(); if (pending && method !== 'vision') pending.t = Math.min(pending.t, 0); // shoot during a celebration = skip it
  if (!ball || ball.state === 'pass' || ball.state !== 'held') { if (method !== 'vision') g.queued = method; return false; } if (me.speed > 0.6) { me.target.copy(me.pos); }
  g.charging = true; g.input = method; g.meter = 0.08; g.dir = 1; g.aim = 0; g.queued = false; me.drive = me.driveT = null; me.aim = 0; me.wantYaw = null; g.home = [me.target.x, me.target.z]; me.startCharge(pickShot(), method === 'meter', hoop); trace.n = 0; trace.live = false; me.look.copy(hoop); me.lookW = 0.9; document.body.classList.add('charging');
  if (g.mode === 'contest') g.clock = true; return true;
}
function release(power) {
  if (!g.charging) return; if (power === undefined && g.input === 'meter' && g.meter < 0.26) { cancel(); toast('PUMP FAKE', 'dim'); return; } g.charging = false; g.queued = false; g.power = power === undefined ? g.meter : power; g.meter = g.power; drawMeter(); me.after = 'idle'; me.drive = null; me.release(); document.body.classList.remove('charging'); dots.visible = false; }
function cancel() { if (!g.charging) return; g.charging = false; document.body.classList.remove('charging'); dots.visible = false; me.drive = me.driveT = null; me.setMode('dribble', 0.3); }
function onRelease(a) {
  const mine = a === me, r = solve(a, a.ball, mine ? g.power : a.power, (mine ? g.aim : a.aimErr || 0) + (Math.abs((mine ? g.power : a.power) - SWEET) > GREEN ? (Math.random() - 0.5) * 0.09 : 0)); ball.launch(a.ball, r.v, a); ball.arc = r.arc; ball.green = r.green && Math.abs(mine ? g.aim : a.aimErr || 0) < 0.03; ball.lay = a.shotName === 'layup'; ball.dist = Math.hypot(hoop.x - a.pos.x, hoop.z - a.pos.z); ball.three = ball.dist > THREE_R - 0.12 || Math.abs(a.pos.x) > 6.5; snd.whoosh(); snd.squeak(); a.aim = 0; if (mine) { g.shots++; ball.ms = Math.round((g.power - SWEET) / 0.78 * a.dur * 1000); ball.win = Math.round(GREEN / 0.78 * a.dur * 1000); ball.aim = g.aim; ball.from = [a.pos.x, a.pos.z]; trace.n = 0; trace.live = true; trace.t = 0; if (ball.green) { snd.green(); toast('GREEN!', 'green'); $('meter').classList.add('hit'); setTimeout(() => $('meter').classList.remove('hit'), 700); } }
  g.lastPower = mine ? g.power : null;
}
function onScore(b) {
  const mine = b.by === me, clean = !b.rim && !b.board; snd.swish(clean); arena.flashBoard(clean ? '#2bff88' : '#ffb02b'); let pts = b.three ? 3 : 2, tag = '';
  if (g.mode === 'versus') { if (mine) g.score += pts; else g.opp += pts; } if (mine && g.mode === 'training') { g.makes++; g.streak++; g.best = Math.max(g.best, g.streak); g.score = g.makes; pts = 0; tag = g.streak >= 3 ? g.streak + ' IN A ROW' : ''; } else if (mine) { g.makes++; g.streak++; g.best = Math.max(g.best, g.streak); if (g.mode !== 'versus') { if (clean) { pts++; tag = 'SWISH +1'; } else if (b.board) { pts++; tag = 'BANK +1'; } if (g.streak >= 3) { pts *= 2; tag += (tag ? '  +  ' : '') + 'ON FIRE x2'; } g.score += pts; } }
  toast((mine ? '' : opp.def.name.toUpperCase() + ' ') + (clean ? 'SWISH!' : b.three ? 'THREE!' : b.lay ? 'FINISH!' : 'BUCKET!') + (pts ? ' +' + pts : ''), mine ? (g.streak >= 3 ? 'fire' : 'gold') : 'red', tag); arena.cheer(mine ? (b.three ? 1 : 0.8) : 0.45); burst(); if (mine && g.streak % 3 === 0) snd.horn();
  if (mine) { g.cel = celebrate(b); mates.forEach((m, i) => { if (m.root.visible) setTimeout(() => m.play(g.streak >= 3 ? ['c_roar', 'c_dance', 'c_arms'][i % 3] : i % 2 ? 'cheer2' : 'clap', 0.35, 2.4), 120 + i * 170); }); if (inPark() && park.coach && (g.streak > 1 || b.three)) { park.coach.play(g.streak >= 3 ? 'c_pump' : 'clap', 0.35, 1.8, 0.2); snd.clap(); } } else { g.cel = 0; opp.play('c_pump', 0.35, 1.4, 0.1); } hud();
}
function onMiss(b) {
  const mine = b.by === me; if (mine) { if (g.streak >= 3) toast('STREAK OVER', 'red'); else { const v = g.input === 'vision' || g.input === 'drag'; toast(g.lastPower > SWEET + GREEN ? (v ? 'TOO HARD' : 'LATE') : g.lastPower < SWEET - GREEN ? (v ? 'TOO SOFT' : 'EARLY') : 'RIMMED OUT', 'dim', b.rim || b.board ? '' : 'AIRBALL'); } g.cel = 0; if (g.mode !== 'contest' && me.mode !== 'release') me.play(Math.random() < 0.5 ? 'c_hips' : 'miss', 0.5, 1.5); g.streak = 0; snd.groan(); } hud(); afterShot(false);
}
// Bigger shots earn bigger celebrations; the contest clock never waits for one.
const CEL = { pump: ['c_pump', 1.6, 0.05], roar: ['c_roar', 2.3, 0.2], arms: ['c_arms', 2.0, 0.1], shrug: ['c_shrug', 1.75, 0], dance: ['c_dance', 3.6, 0.2], dance2: ['c_dance2', 3.3, 0.2], clap: ['clap', 1.3, 0.2] }; let lastCel = '';
function celebrate(b) {
  me.mood = 1; const n = g.streak, m = g.mode; let L; if (m === 'contest') { if (n % 3) return 0; L = ['pump']; } else if (m === 'training') { if (n % 5 === 0) L = ['roar', 'arms', 'dance']; else if (n % 3 === 0) L = ['pump', 'shrug']; else return 0.25; } else if (n % 5 === 0) L = ['dance', 'dance2']; else if (n % 3 === 0) L = ['roar', 'arms']; else if (b.three) L = ['pump', 'shrug', 'arms']; else L = ['pump', 'clap'];
  L = L.filter(k => k !== lastCel).length ? L.filter(k => k !== lastCel) : L; const k = lastCel = L[Math.floor(Math.random() * L.length)], [clip, dur, from] = CEL[k]; me.play(clip, 0.38, dur, from); const big = /roar|arms|dance/.test(k); g.orb = big && m !== 'contest' ? 1 : 0; if (n % 5 === 0 && !inPark()) arena.confetti(me.at.x, me.at.z); return m === 'contest' ? 0.75 : dur - 0.15;
}
function afterShot(made) {
  if (g.phase !== 'play') return; const s = shooter(), rest = made && s === me ? g.cel : made ? 1.1 : 0.55; let go = null, t = rest;
  if (g.mode === 'world') { if (made && g.spot >= SPOTS.length - 1) return finish('Around the World!', `All ${SPOTS.length} spots cleared in ${g.shots} shots.`); const n = made ? g.spot + 1 : g.spot; go = () => goSpot(n); }
  else if (g.mode === 'contest') { const n = made ? g.spot % 5 + 1 : g.spot; go = () => goSpot(n); t = made ? g.cel : 0.05; }
  else if (g.mode === 'versus') {
    if (g.turn === 'me') { g.turn = 'wait'; go = () => { g.turn = 'opp'; swapSides(); toast(opp.def.name.toUpperCase() + "'S SHOT", 'dim'); opp.think = 0; hud(); }; }
    else { if (g.spot >= SPOTS.length - 1) { const w = g.score > g.opp, e = g.score === g.opp; return finish(e ? 'All Square!' : w ? 'You Win!' : opp.def.name + ' Wins', `${me.def.name} ${g.score} - ${g.opp} ${opp.def.name}`, w); } g.turn = 'wait'; const n = g.spot + 1; go = () => { g.turn = 'me'; goSpot(n); toast('YOUR SHOT', 'gold'); }; }
  } else if (g.mode === 'training') {
    const b = ball, tip = train.add({ x: b.from[0], z: b.from[1], made, off: b.ms, win: b.win, arc: b.arc, aim: b.aim || 0, clean: !b.rim && !b.board, board: b.board, touch: b.rim || b.board }); card(b, made, tip); if (train.done) { t = Math.max(t, 1.2); go = () => finishDrill(); } else if (train.d.n) { const [x, z] = train.next(); go = () => goTo(x, z); } else go = () => goTo(...g.home);
  } else { const h = g.home; go = () => goTo(...h); }
  hud(); pending = { a: s, t, go };
}
function goTo(x, z) { me.target.set(x, 0, z); }
// ------------------------------------------------------------------ training
function card(b, made, tip) {
  const v = g.input === 'vision' || g.input === 'drag', ok = Math.abs(b.ms) <= b.win, w = ok ? 'Perfect' : v ? (b.ms < 0 ? 'Too soft' : 'Too hard') : b.ms < 0 ? 'Early' : 'Late'; $('fb').className = 'show ' + (made ? 'in' : 'out'); $('fb-res').textContent = made ? 'Made' : 'Missed'; $('fb-time').textContent = v || ok ? w : `${w} ${Math.abs(b.ms)} ms`; $('fb-arc').textContent = Math.round(b.arc) + '\u00b0'; $('fb-dist').textContent = b.dist.toFixed(1) + ' m'; $('fb-mark').style.left = clamp(50 + b.ms / b.win * 11, 2, 98) + '%'; $('fb-tip').textContent = tip; trace.col = made ? 0x35e07f : 0xff5a4a;
}
function finishDrill() {
  const r = train.summary(), d = train.d; finish(r.stars >= 3 ? 'Outstanding!' : r.stars === 2 ? 'Drill Passed' : 'Keep Working', `${d.name}: ${r.m} of ${r.n} made.`, r.stars >= 2); $('o-score').textContent = `${r.m}/${r.n}`; $('o-best').textContent = r.rec ? 'NEW PERSONAL BEST' : 'Goal ' + d.goal + '. Your best ' + r.best; $('o-stars').hidden = false; $('o-stars').textContent = '\u2605'.repeat(r.stars) + '\u2606'.repeat(3 - r.stars); $('o-note').hidden = false; $('o-note').textContent = r.note; $('chart').hidden = false; train.chart($('chart'));
}
let pending = null;
function sidePos(i) { const s = SPOTS[i], x = s.x + (s.x > 3 ? -2.3 : 2.3), z = s.z + 1.5; return [clamp(x, -7, 7), clamp(z, -4, 6)]; }
function swapSides() { const s = SPOTS[g.spot], [x, z] = sidePos(g.spot), on = shooter(), off = on === me ? opp : me; on.target.set(s.x, 0, s.z); off.target.set(x, 0, z); off.after = 'idle'; if (off.mode === 'dribble') off.setMode('idle', 0.3); off.lookW = 0.8; }
function goSpot(i) {
  g.spot = i; const s = SPOTS[i]; g.home = [s.x, s.z]; if (opp && g.mode === 'versus') swapSides(); else me.target.set(s.x, 0, s.z); document.querySelectorAll('[data-spot]').forEach(b => b.classList.toggle('on', +b.dataset.spot === i)); hud();
}
function aiTurn(dt) { // the opponent plays by the same rules, timing and physics
  const a = opp; if (!a || g.turn !== 'opp' || !ball || ball.state !== 'held' || !a.atSpot) return; a.think += dt;
  if ((a.mode === 'dribble' || a.mode === 'catch') && a.think > a.wait) { const e = LEVELS[g.level].s, n = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.87; a.power = clamp(SWEET + n() * e, 0.5, 0.95); a.aimErr = n() * e * 0.22; a.drive = a.driveT = null; a.startCharge(g.spot === 0 ? 'shotFT' : null, true, hoop); a.look.copy(hoop); a.lookW = 0.9; a.after = 'idle'; }
  else if (a.mode === 'charge' && a.prog >= a.power) a.release();
}

// ------------------------------------------------------------------ flow
async function setPlayer(id) {
  if (g.loading) return; g.loading = true; g.pickId = id; markCards(); try { const old = me, n = await Actor.load(castById(id), BASE, true); prep(n); if (old) { n.pos.copy(old.pos); n.target.copy(old.target); n.yaw = old.yaw; n.idleT = old.idleT; n.wantYaw = old.wantYaw; old.dispose(); } else { n.pos.set(0, 0, SPOTS[0].z); n.target.copy(n.pos); } scene.add(n.root); me = n; store.set('character', id); if (ball && ball.state === 'held') ball.attach = undefined; } finally { g.loading = false; markCards(); }
  if (g.pickId !== me.def.id) return setPlayer(g.pickId); showMates(); hud();
}
function prep(a) { a.name = a.def.id; a.faceYawAt = p => Math.atan2(hoop.x - p.x, hoop.z - p.z); a.atSpot2 = () => a.pos.distanceTo(a.target) < 0.6; a.wait = 0.9; a.think = 0; }
function showMates() { mates.forEach((m, i) => { m.root.visible = !inPark() && i < TIER[Qy.scene || Qy.cur].mates && m.def.id !== me.def.id && !(g.mode === 'versus' && opp && opp.def.id === m.def.id); }); }
async function ensureOpp() { if (opp && opp.def.id !== me.def.id) return; if (opp) { opp.dispose(); opp = null; } const L = CAST.filter(c => c.id !== me.def.id), d = L[Math.floor(Math.random() * L.length)]; opp = await Actor.load(d, BASE); prep(opp); scene.add(opp.root); opp.mode = 'idle'; }
async function loadMates() { // bench players on the sideline who react to your shots
  const n = TIER[Qy.cur].mates || (Qy.pick === 'auto' ? 2 : 0); const L = CAST.filter(c => c.id !== me.def.id && (!opp || c.id !== opp.def.id)).slice(-n).reverse(); const S = [[-3.7, -8.0], [-4.75, -7.85], [3.9, -8.0]];
  for (let i = 0; i < L.length && i < 3; i++) { const a = await Actor.load(L[i], BASE); prep(a); a.mode = 'idle'; a.idleClip = i % 2 ? 'idle' : 'idle2'; a.idleT = i * 3.1; a.pos.set(S[i][0], 0, S[i][1]); a.target.copy(a.pos); a.lookW = 0.8; scene.add(a.root); mates.push(a); showMates(); await new Promise(r => setTimeout(r, 60)); }
}
async function startGame(mode) {
  if (mode) { g.mode = mode; store.set('mode', mode); } if (Qy.scene !== Qy.cur) applyQuality(Qy.cur); snd.init(); closeAll(); g.charging = false; document.body.classList.remove('charging', 'menu', 'select', 'over'); balls.forEach(b => { b.state = 'off'; b.m.visible = false; }); ball = null; pending = null; $('fb').className = ''; $('chart').hidden = $('o-stars').hidden = $('o-note').hidden = true; trace.n = 0; await setVenue(wantVenue()); me.sweat = 0.15; Object.assign(g, { orb: 0, cel: 0, score: 0, opp: 0, streak: 0, best: 0, makes: 0, shots: 0, time: 60, clock: false, turn: 'me', slow: 1, slowT: 0, queued: false });
  if (g.mode === 'versus') { document.body.classList.add('busy'); await ensureOpp(); document.body.classList.remove('busy'); opp.root.visible = true; } else if (opp) opp.root.visible = false; showMates();
  g.phase = 'play'; const s = g.mode === 'contest' ? 1 : g.mode === 'free' ? 3 : 0; me.wantYaw = null; me.setMode('dribble', 0.3); if (me.pos.distanceTo(V3(SPOTS[s].x, 0, SPOTS[s].z)) > 3) { me.pos.set(SPOTS[s].x * 0.8, 0, SPOTS[s].z + 1.2); } if (g.mode === 'training') { const [x, z] = train.start(); me.pos.set(x * 0.9, 0, z + 0.7); goTo(x, z); g.home = [x, z]; const c = []; train.d.from.forEach(([a, b]) => c.push([a + (Math.abs(a) > 0.5 ? Math.sign(a) * 0.75 : 1.1), b + 0.55])); park && park.setCones(train.d.n ? c : []); } else { park && park.setCones([]); goSpot(s); } if (opp && g.mode === 'versus') opp.pos.copy(opp.target); ball = balls[0]; ball.state = 'held'; ball.m.visible = true; ball.m.scale.setScalar(1); ball.attach = undefined; me.look.copy(hoop); toast((g.mode === 'training' ? train.d.name : MODES[g.mode]).toUpperCase(), 'gold'); arena.cheer(0.7); arena.setHot(false); markUI(); hud(); if (vision.on) vision.show(true);
}
function finish(title, sub, won = true) {
  if (g.phase !== 'play') return; g.phase = 'over'; cancel(); snd.buzzer(); if (won) { arena.cheer(1.4); setTimeout(() => snd.horn(), 700); } me.wantYaw = null; g.orb = 0; me.play(won ? (Math.random() < 0.5 ? 'c_dance' : 'c_roar') : 'c_hips', 0.4, 60); if (won && !inPark()) arena.confetti(me.at.x, me.at.z); $('fb').className = ''; if (opp && g.mode === 'versus') { opp.play(won ? 'c_hips' : 'c_dance2', 0.4, 60); } g.t0 = g.t;
  if (g.mode === 'training') { $('o-title').textContent = title; $('o-sub').textContent = sub; $('o-streak').textContent = g.best; $('o-acc').textContent = Math.round(g.makes / Math.max(1, g.shots) * 100) + '%'; setTimeout(() => { if (g.phase === 'over') { document.body.classList.add('over'); focusFirst($('over')); } }, 1700); return; } const key = 'best_' + g.mode, prev = +store.get(key, 0), val = g.mode === 'world' ? g.score : g.score; const rec = g.mode !== 'versus' && val > prev; if (rec) store.set(key, val); $('o-title').textContent = title; $('o-sub').textContent = sub; $('o-score').textContent = g.score; $('o-streak').textContent = g.best; $('o-acc').textContent = g.shots ? Math.round(g.makes / g.shots * 100) + '%' : '-'; $('o-best').textContent = g.mode === 'versus' ? '' : rec ? 'NEW PERSONAL BEST' : prev ? 'Personal best ' + prev : ''; setTimeout(() => { if (g.phase === 'over') { document.body.classList.add('over'); focusFirst($('over')); } }, 1700);
}
function toSelect() { closeAll(); $('fb').className = ''; trace.n = 0; g.orb = 0; cancel(); g.phase = 'select'; document.body.classList.add('select'); document.body.classList.remove('over', 'menu'); balls.forEach(b => { b.state = 'off'; b.m.visible = false; }); pending = null; if (opp) opp.root.visible = false; me.pos.set(0, 0, SPOTS[0].z + 1.5); me.target.copy(me.pos); me.setMode('dribble', 0.3); me.wantYaw = 0.25; ball = balls[0]; ball.state = 'held'; ball.m.visible = true; ball.m.scale.setScalar(1); ball.attach = undefined; markCards(); markUI(); vision.show(false); focusFirst($('select')); }

// ------------------------------------------------------------------ HUD
let formT, toastT; function toast(t, cls = '', sub = '') { const e = $('toast'); e.className = ''; void e.offsetWidth; e.innerHTML = ''; const b = document.createElement('b'); b.textContent = t; e.append(b); if (sub) { const s = document.createElement('span'); s.textContent = sub; e.append(s); } e.className = 'show ' + cls; clearTimeout(toastT); toastT = setTimeout(() => { e.className = ''; }, 1500); }
function hud() {
  if (!me) return; const vs = g.mode === 'versus'; $('h-face').src = faces[me.def.id].src; $('h-name').textContent = me.def.name; $('h-score').textContent = g.score; $('h-opp').hidden = !vs; if (vs && opp) { $('h-oface').src = faces[opp.def.id].src; $('h-oname').textContent = opp.def.name; $('h-oscore').textContent = g.opp; }
  $('h-mid').textContent = g.mode === 'contest' ? g.time.toFixed(g.time < 10 ? 1 : 0) : g.mode === 'free' ? g.makes : g.mode === 'training' ? (train.d.n ? `${Math.min(train.d.n, train.log.length + (train.done ? 0 : 1))}/${train.d.n}` : g.shots) : `${g.spot + 1}/${SPOTS.length}`; $('h-lab').textContent = g.mode === 'contest' ? 'TIME' : g.mode === 'free' ? 'MADE' : g.mode === 'training' ? train.d.short : SPOTS[g.spot].short; $('h-streak').textContent = g.streak > 1 ? '\u{1F525} ' + g.streak : ''; document.body.classList.toggle('fire', g.streak >= 3); arena.setHot(g.streak >= 3); $('bug').classList.toggle('oturn', g.turn === 'opp');
  const p = (a, s) => ({ name: a.def.name, color: a.def.color, img: faces[a.def.id], score: s }); screenJob = { t: 0.45, d: { title: MODES[g.mode].toUpperCase(), a: p(me, g.score), b: vs && opp ? p(opp, g.opp) : null, sub: g.streak >= 3 ? 'ON FIRE' : vs ? `SPOT ${g.spot + 1} OF 7` : g.streak > 1 ? g.streak + ' IN A ROW' : SPOTS[g.spot].name.toUpperCase(), hot: g.streak >= 3 } };
}
let screenJob = null;
function drawMeter() { const f = $('m-fill'), ok = Math.abs(g.meter - SWEET) <= GREEN; f.style.transform = `scaleY(${g.meter})`; $('meter').classList.toggle('ok', ok); }
let dots; function buildDots() { const n = 26, ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); dots = new THREE.Points(ge, new THREE.PointsMaterial({ map: arena.glowTex, size: 0.17, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x7fd4ff })); dots.frustumCulled = false; dots.visible = false; scene.add(dots); }
function preview() { const show = g.charging && g.input !== 'meter'; dots.visible = show; if (!show) return; const p = _y.copy(me.ball); p.y = Math.max(p.y, 2.05 * me.def.h); const r = solve(me, p, g.meter, g.aim), a = dots.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const t = (i + 2) / a.count * r.T * 0.8; a.setXYZ(i, p.x + r.v.x * t, p.y + r.v.y * t + 0.5 * G * t * t, p.z + r.v.z * t); } a.needsUpdate = true; dots.material.color.setHex(r.green ? 0x4dff9a : 0x7fd4ff); }
// flight path of the last practice shot
const trace = { n: 0, live: false, t: 0, col: 0xffffff }; function buildTrace() { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 3), 3)); trace.m = new THREE.Points(ge, new THREE.PointsMaterial({ map: arena.glowTex, size: 0.13, transparent: true, depthWrite: false, opacity: 0.9, fog: false })); trace.m.frustumCulled = false; scene.add(trace.m); }
function traceTick(dt) { trace.m.visible = g.mode === 'training' && g.phase === 'play' && trace.n > 1; if (trace.live && ball) { if (ball.state !== 'air' || (ball.v.y < 0 && ball.p.y < hoop.y - 0.05)) trace.live = false; else if ((trace.t += dt) > 0.022 && trace.n < 90) { trace.t = 0; trace.m.geometry.attributes.position.setXYZ(trace.n++, ball.p.x, ball.p.y, ball.p.z); trace.m.geometry.attributes.position.needsUpdate = true; trace.col = ball.green ? 0x35e07f : 0xffc46b; } } trace.m.geometry.setDrawRange(0, trace.n); trace.m.material.color.setHex(trace.col); }
// confetti / spark burst at the rim, one pooled buffer
const SP = { n: 160, i: 0 }; function buildSparks() { const ge = new THREE.BufferGeometry(); SP.p = new Float32Array(SP.n * 3).fill(-9); SP.c = new Float32Array(SP.n * 3); SP.v = new Float32Array(SP.n * 3); SP.l = new Float32Array(SP.n); ge.setAttribute('position', new THREE.BufferAttribute(SP.p, 3)); ge.setAttribute('color', new THREE.BufferAttribute(SP.c, 3)); SP.m = new THREE.Points(ge, new THREE.PointsMaterial({ map: arena.glowTex, size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); SP.m.frustumCulled = false; scene.add(SP.m); }
function spark(x, y, z, vx, vy, vz, r, gg, b, l) { const i = SP.i = (SP.i + 1) % SP.n, k = i * 3; SP.p[k] = x; SP.p[k + 1] = y; SP.p[k + 2] = z; SP.v[k] = vx; SP.v[k + 1] = vy; SP.v[k + 2] = vz; SP.c[k] = r; SP.c[k + 1] = gg; SP.c[k + 2] = b; SP.l[i] = l; }
function burst() { const hot = g.streak >= 3; for (let i = 0; i < (hot ? 60 : 26); i++) { const a = Math.random() * 6.28, s = 0.6 + Math.random() * 2; spark(hoop.x + Math.cos(a) * 0.23, hoop.y, hoop.z + Math.sin(a) * 0.23, Math.cos(a) * s, 0.8 + Math.random() * 2, Math.sin(a) * s, 1, hot ? 0.35 : 0.8, hot ? 0.05 : 0.45, 0.5 + Math.random() * 0.6); } }
function sparks(dt) { let any = false; for (let i = 0; i < SP.n; i++) if (SP.l[i] > 0) { any = true; const k = i * 3; SP.l[i] -= dt; if (SP.l[i] <= 0) { SP.p[k + 1] = -9; continue; } SP.v[k + 1] -= 4 * dt; for (let c = 0; c < 3; c++) { SP.p[k + c] += SP.v[k + c] * dt; SP.c[k + c] *= 1 - 1.6 * dt; } } SP.m.visible = any; if (any) { SP.m.geometry.attributes.position.needsUpdate = SP.m.geometry.attributes.color.needsUpdate = true; } }

// ------------------------------------------------------------------ cameras
const cam = { p: V3(0, 2.4, 4), l: V3(0, 2, -5), pv: V3(), lv: V3(), k: 4, f: 46, phi: 0, an: 0, who: null, cut: true }, _dc = V3();
function damp(x, v, to, w, dt) { const e = Math.exp(-w * dt); x.sub(to); _dc.copy(x).multiplyScalar(w).add(v).multiplyScalar(dt); v.addScaledVector(_dc, -w).multiplyScalar(e); x.add(_dc).multiplyScalar(e).add(to); }
function cameraUpdate(dt) {
  const a = shooter(), P = _x, L = _y; let f = 46, k = 4.5; const air = ball && ball.state === 'air'; if (!a) return;
  if (g.phase === 'select') { const wide = camera.aspect > 1.35, t = Math.sin(g.t * 0.22) * 0.35; P.set(a.pos.x + Math.sin(0.22 + t) * 4.3, 1.4, a.pos.z + Math.cos(0.22 + t) * 4.3); L.set(a.pos.x + (wide ? 0.78 : 0), wide ? 0.72 : 0.6, a.pos.z); f = 34; }
  else if (g.phase === 'over') { const t = 0.5 + (g.t - g.t0) * 0.14, b = { pos: me.at, yaw: me.yaw }; P.set(b.pos.x + Math.sin(b.yaw + t - 0.4) * 3.1, 1.5, b.pos.z + Math.cos(b.yaw + t - 0.4) * 3.1); const o2 = g.mode === 'training' ? 0.12 : 0.95; L.set(b.pos.x - Math.cos(b.yaw + t - 0.4) * o2, 1.12, b.pos.z + Math.sin(b.yaw + t - 0.4) * o2); f = 44; k = 2.6; }
  else {
    const y = a.faceYaw(hoop.x, hoop.z), s = Math.sin(y), c = Math.cos(y); // facing the hoop
    if (g.view === 'broadcast') { P.set(9.4, 4.6, a.pos.z * 0.35 + 2.4); L.set(a.pos.x * 0.35, 1.75, -2.9 + a.pos.z * 0.25); f = 40; k = 3; }
    else if (g.view === 'follow' && air) { P.set(ball.p.x * 0.75 - c * 0.5 - s * 2.4, Math.max(1.7, ball.p.y + 0.35), ball.p.z * 0.92 - c * 2.4); L.copy(hoop); f = 50; k = 5; }
    else { // over the shoulder; swings smoothly round to the player's face for a big celebration, never cutting
      const ch = a.mode === 'charge' ? 1 : 0; cam.phi += ((g.orb && a === me ? 2.3 : 0) - cam.phi) * (1 - Math.exp(-dt * 2.6)); const w2 = cam.phi / 2.3, tgt = y + Math.PI + cam.phi, q = a.at, an = cam.an = cam.cut || cam.who !== a ? tgt : cam.an + clamp(Math.atan2(Math.sin(tgt - cam.an), Math.cos(tgt - cam.an)) * (1 - Math.exp(-dt * 6)), -2.4 * dt, 2.4 * dt), rx = Math.cos(an - cam.phi), rz = -Math.sin(an - cam.phi), d = 4.5 - ch * 0.3 - w2 * 1.35, o = 0.82 * (1 - w2); P.set(q.x + Math.sin(an) * d + rx * o, 2.1 - w2 * 0.62, q.z + Math.cos(an) * d + rz * o); const w = air ? 0.8 : 0.62; L.set(q.x + (hoop.x - q.x) * w, air ? 1.9 : 1.66, q.z + (hoop.z - q.z) * w); _z.set(q.x, 1.22, q.z); L.lerp(_z, w2); f = (air ? 44 : 46 - ch * 2) - w2 * 4; k = air ? 3 : 5; P.x = clamp(P.x, -10.6, 10.6); P.z = Math.max(P.z, -10.6); }
    if (g.slowT > 0) { L.lerp(hoop, 0.55); f *= 0.8; k = 5; }
  }
  if (camera.aspect < 1.2) f *= 1.35; if (cam.cut) { cam.p.copy(P); cam.l.copy(L); cam.f = f; cam.pv.set(0, 0, 0); cam.lv.set(0, 0, 0); cam.cut = false; } cam.who = a; cam.k += (k - cam.k) * (1 - Math.exp(-dt * 4)); damp(cam.p, cam.pv, P, cam.k * 1.7, dt); damp(cam.l, cam.lv, L, cam.k * 1.7, dt); cam.f += (f - cam.f) * (1 - Math.exp(-dt * cam.k * 0.7)); if (g.phase === 'play') for (const c of [me, opp, ...mates, ...(inPark() ? park.people : [])]) if (c && c.root.visible) { const x = cam.p.x - c.at.x, z = cam.p.z - c.at.z, d = Math.hypot(x, z), R = 2.1; if (d < R && d > 0.01) { const m = (R - d) / d * (1 - Math.exp(-dt * 14)); cam.p.x += x * m; cam.p.z += z * m; cam.p.y += (R - d) * 0.8 * dt; } }
  camera.position.copy(cam.p); camera.lookAt(cam.l); if (Math.abs(camera.fov - cam.f) > 0.01) { camera.fov = cam.f; camera.updateProjectionMatrix(); }
}

// ------------------------------------------------------------------ frame
function tick(dt) {
  g.t += dt; const a = shooter(); if (screenJob && (screenJob.t -= dt) <= 0) { arena.setScreen(screenJob.d); screenJob = null; }
  if (g.phase === 'play') {
    if (g.mode === 'contest' && g.clock) { g.time -= dt; if (g.time <= 0) { g.time = 0; if (!(ball && ball.state === 'air')) { hud(); finish("Time's Up!", `${g.makes} of ${g.shots} shots made.`); } } $('h-mid').textContent = g.time.toFixed(g.time < 10 ? 1 : 0); arena.setClock(String(Math.ceil(g.time))); }
    if (g.charging) { if (g.input === 'meter') { g.meter = clamp(me.prog, 0, 1); if (g.meter >= 0.985) release(); } me.aim += (g.aim - me.aim) * (1 - Math.exp(-dt * 12)); drawMeter(); }
    if (!g.charging && g.turn === 'me' && me.mode === 'dribble') { const K = g.keys, mx = (K.right ? 1 : 0) - (K.left ? 1 : 0), mz = (K.up ? 1 : 0) - (K.down ? 1 : 0); if (mx || mz) { const y = me.faceYaw(hoop.x, hoop.z), s = Math.sin(y), c = Math.cos(y), l = Math.hypot(mx, mz), nx = g.view === 'broadcast' ? -mz : -c * mx + s * mz, nz = g.view === 'broadcast' ? -mx : s * mx + c * mz; me.target.set(clamp(me.pos.x + nx / l * 0.75, -7.2, 7.2), 0, clamp(me.pos.z + nz / l * 0.75, -6.2, 6.4)); if (Math.hypot(me.target.x, me.target.z - hoop.z) < 1.4) me.target.copy(me.pos); } }
    if (pending) {
      pending.t -= dt; if (pending.t < 0.45) g.orb = 0;
      if (pending.t <= 0) { if (pending.go) { const go = pending.go; pending.go = null; g.orb = 0; go(); if (pending) pending.a = shooter(); }
        if (pending && g.phase === 'play') { const a = pending.a, d = a.pos.distanceTo(a.target); if (a.mode === 'act') a.setMode('idle', 0.4); if (d < a.speed * 0.42 + 0.15 && (a.mode === 'idle' || a.mode === 'dribble')) { passTo(a); pending = null; } } else pending = null; }
    }
    aiTurn(dt);
  }
  for (const c of [me, opp, ...mates]) if (c && c.root.visible) { if (ball && ball.state !== 'held' && c !== a) c.look.copy(ball.p); else if (c !== a) c.look.set(a.pos.x, 1.7, a.pos.z); c.update(dt, hoop); }
  if (me.justReleased) { me.justReleased = false; onRelease(me); } if (opp && opp.justReleased) { opp.justReleased = false; onRelease(opp); }
  if (a) { if (ball && ball.state === 'air' && ball.by === a) a.look.copy(ball.p).lerp(hoop, 0.4); else if (ball && ball.state === 'pass') a.look.copy(ball.p); else if (g.phase === 'select') a.look.copy(camera.position); else a.look.copy(hoop); }
  for (const b of balls) {
    if (b.state === 'air' || b.state === 'free') b.step(dt);
    else if (b.state === 'pass') { b.t += dt; if (b.t < 0) continue; b.m.visible = true; const c = b.to, k = Math.min(1, b.t / b.dur), l = c._palm('L', _x), r = c._palm('R', _z); _y.copy(c.ball); b.old.copy(b.p); b.p.copy(b.from).lerp(_y, k); b.p.y += Math.sin(k * Math.PI) * 0.35; b.v.copy(b.p).sub(b.old).multiplyScalar(1 / Math.max(dt, 1e-3)); b.spin(dt); b.m.position.copy(b.p); b.m.scale.setScalar(Math.max(0.001, smooth(b.t, 0, 0.12))); if (k > 0.72) grip(c, b.p, 0.9 * smooth(k, 0.72, 1)); if (k >= 1) { b.state = 'held'; b.m.scale.setScalar(1); b.attach = ''; b.caught = 0; c.think = 0; c.wait = 0.7 + Math.random() * 0.8; c.look.copy(hoop); snd.bounce(0.25); if (g.queued && c === me && !vision.driving) { const m = g.queued; begin(m); } } }
    else if (b.state === 'held' && a) {
      // the ball keeps its own momentum when the way it is held changes, then settles into the hands
      const kind = a.name + (a.mode === 'dribble' ? 'd' : 'h'); if (b.attach !== kind) { b.off.copy(b.p).sub(a.ball); if (b.attach === undefined) b.off.set(0, 0, 0); b.offV.copy(b.v).clampLength(0, 5); b.attach = kind; }
      { const w = 17, e = Math.exp(-w * dt); _x.copy(b.offV).addScaledVector(b.off, w).multiplyScalar(dt); b.offV.addScaledVector(_x, -w).multiplyScalar(e); b.off.add(_x).multiplyScalar(e); } b.old.copy(b.p); b.p.copy(a.ball).add(b.off); if (b.p.y < BALL_R) b.p.y = BALL_R; b.v.copy(b.p).sub(b.old).multiplyScalar(1 / Math.max(dt, 1e-3));
      if (a.mode === 'catch') { b.caught = (b.caught || 0) + dt; if (b.caught > 0.24 && a.speed < 1.2) a.startDribble(); }
      if (a.mode !== 'dribble') { const E = a.clips[a.shotName].ev, w = a.mode === 'release' ? 1 - smooth(a.t, E.rel - 0.16, E.rel - 0.02) : 1; if (w > 0.02) grip(a, b.p, w * 0.92); } else { b.w.set(Math.cos(a.yaw) * 5, 0, -Math.sin(a.yaw) * 5); b.spin(dt); const hit = b.p.y < BALL_R + 0.09; if (hit && !b.hit) snd.bounce(0.42); b.hit = hit; } b.m.position.copy(b.p); }
  }
  for (const c of [me, opp]) if (c && c.root.visible) c.solveHands(dt);
  const hot = g.streak >= 3 && ball && ball.state === 'air' && ball.by === me; if (hot) for (let i = 0; i < 2; i++) spark(ball.p.x + (Math.random() - 0.5) * 0.12, ball.p.y + (Math.random() - 0.5) * 0.12, ball.p.z + (Math.random() - 0.5) * 0.12, 0, 0.4, 0, 1, 0.32, 0.04, 0.5);
  // slow-motion rim camera when a streak shot is about to drop
  if (ball && ball.state === 'air' && ball.by === me && !ball.slowed && g.streak > 0 && g.streak % 3 === 2 && ball.v.y < 0 && ball.p.y < hoop.y + 1.15 && ball.p.y > hoop.y && Math.hypot(ball.p.x - hoop.x, ball.p.z - hoop.z) < 1.6) { ball.slowed = true; g.slowT = 0.9; } if (g.slowT > 0) g.slowT -= dt / Math.max(0.25, g.slow);
  const nr = nearRim(); arena.update(dt, inPark() ? null : nr); if (inPark()) { park.update(dt, nr); snd.birds(dt); for (const c of park.people) if (c.root.visible) { c.look.copy(ball && ball.state !== 'off' ? ball.p : a.at); if (ball && ball.state === 'held') c.look.set(a.at.x, 1.6, a.at.z); c.update(dt, hoop); } } snd.crowd(arena.excite); me.sweat = Math.min(1, me.sweat + dt * (g.phase === 'play' ? 0.006 : 0)); sparks(dt); traceTick(dt); preview(); arena.focusShadow(a ? a.at.x : 0, a ? a.at.z - 0.6 : 0); cameraUpdate(dt);
}
const _gr = V3(); function grip(a, p, w) { if (w <= 0) return; for (const s of ['L', 'R']) { const h = a._palm(s, _gr); h.sub(p); const l = h.length(); if (l < 1e-4) continue; h.multiplyScalar((BALL_R + 0.012) / l).add(p); a.hand(s, h, w); } }
function nearRim() { for (const b of balls) if (b.state !== 'off' && b.p.y > 2 && Math.abs(b.p.x) < 0.7 && Math.abs(b.p.z - hoop.z) < 0.7) return b.p; return null; }
const pace = { d: 1 / 60, e: 0 }; let last = 0; function frame(now) { if (!window.__manual) requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (g.phase === 'load' || document.hidden) return; autoQuality(raw); pace.d += (clamp(raw, 0.004, 0.05) - pace.d) * 0.12; pace.e = clamp(pace.e + raw - pace.d, -0.05, 0.05); const fix = pace.e * 0.08; pace.e -= fix; step(clamp(pace.d + fix, 0.004, 0.05)); draw(); }
function step(dt) { g.slow += ((g.slowT > 0 ? 0.42 : 1) - g.slow) * (1 - Math.exp(-dt * 9)); if (document.body.classList.contains('menu')) return; tick(dt * g.slow); }
function draw() { arena.renderReflection(camera); renderer.render(scene, camera); }

// ------------------------------------------------------------------ input
const overlay = () => document.body.classList.contains('menu') ? $('menu') : g.phase === 'select' ? $('select') : document.body.classList.contains('over') ? $('over') : null;
const visible = e => e.offsetParent !== null && !e.disabled;
function focusFirst(r) { if (!r || !document.body.classList.contains('keys')) return; const e = r.querySelector('[data-first]') || [...r.querySelectorAll('button')].find(visible); if (e) e.focus(); }
function moveFocus(dir) { // spatial navigation for TV remotes and gamepads
  const r = overlay(); if (!r) return; document.body.classList.add('keys'); const L = [...r.querySelectorAll('button')].filter(visible), c = document.activeElement; if (!L.includes(c)) return focusFirst(r); const A = c.getBoundingClientRect(), ax = A.left + A.width / 2, ay = A.top + A.height / 2; let best = null, bs = 1e9;
  for (const e of L) { if (e === c) continue; const B = e.getBoundingClientRect(), dx = B.left + B.width / 2 - ax, dy = B.top + B.height / 2 - ay, m = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy, o = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx); if (m < 4) continue; const s = m + o * 2.6; if (s < bs) { bs = s; best = e; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
const KEY = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
window.addEventListener('keydown', e => { const k = e.key.toLowerCase(), d = KEY[k]; if (k === 'm' || k === 'contextmenu') { e.preventDefault(); if (!e.repeat) toggleMenu(); return; } if (k === 'escape') { back(); return; } if (overlay()) { if (d) { e.preventDefault(); moveFocus(d); } else if ((k === ' ' || k === 'enter') && document.activeElement === document.body) { e.preventDefault(); document.body.classList.add('keys'); focusFirst(overlay()); } return; } if (d) { e.preventDefault(); g.keys[d] = true; } if ((k === ' ' || k === 'enter') && !e.repeat) { e.preventDefault(); document.activeElement && document.activeElement.blur(); begin('meter'); } });
window.addEventListener('keyup', e => { const k = e.key.toLowerCase(), d = KEY[k]; if (d) g.keys[d] = false; if ((k === ' ' || k === 'enter') && !overlay()) { e.preventDefault(); if (g.input === 'meter' && g.charging) release(); g.queued = false; } });
function pointer() {
  const el = $('gl'); let id = null, x0 = 0, y0 = 0;
  const down = e => { if (id !== null || overlay()) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; document.body.classList.remove('keys'); begin('meter'); };
  const move = e => { if (e.pointerId !== id || !g.charging) return; const dx = e.clientX - x0, dy = y0 - e.clientY; if (g.input === 'meter' && Math.hypot(dx, dy) > 34 && me.t < me.clips[me.shotName].ev.rel) { g.input = 'drag'; me.flow = 0; } if (g.input === 'drag') { g.meter = clamp(0.62 + Math.abs(dy) / window.innerHeight * 0.75, 0.25, 1); g.aim = clamp(-dx / window.innerWidth * 0.5, -0.22, 0.22); } };
  const up = e => { if (e.pointerId !== id) return; id = null; g.queued = false; if (g.charging && g.input !== 'vision') release(); }; el.addEventListener('pointerdown', down); $('shoot').addEventListener('pointerdown', e => { e.preventDefault(); down(e); }); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('contextmenu', e => e.preventDefault());
}
function toggleMenu(o) { if (g.phase === 'load' || g.phase === 'select') return; const on = o === undefined ? !document.body.classList.contains('menu') : o; document.body.classList.toggle('menu', on); if (on) { cancel(); g.keys = {}; markUI(); focusFirst($('menu')); } }
function closeAll() { document.body.classList.remove('menu', 'over'); }
function back() { if (document.body.classList.contains('menu')) { toggleMenu(false); return true; } if (g.phase === 'play' || g.phase === 'over') { toSelect(); return true; } return false; }
window.onBackKey = back; window.toggleMenu = () => { document.body.classList.add('keys'); toggleMenu(); };
let padPrev = {}; function gamepad() { const p = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); if (!p) return; const b = i => !!(p.buttons[i] && p.buttons[i].pressed), s = { a: b(0) || b(2), b: b(1), st: b(9), up: b(12) || p.axes[1] < -0.5, down: b(13) || p.axes[1] > 0.5, left: b(14) || p.axes[0] < -0.5, right: b(15) || p.axes[0] > 0.5 }, hit = k => s[k] && !padPrev[k]; if (overlay()) { for (const d of ['up', 'down', 'left', 'right']) if (hit(d)) moveFocus(d); if (hit('a') && document.activeElement !== document.body) document.activeElement.click(); if (hit('b')) back(); } else { for (const d of ['up', 'down', 'left', 'right']) if (s[d] !== !!padPrev[d]) g.keys[d] = s[d]; if (hit('a')) begin('meter'); if (!s.a && padPrev.a) { g.queued = false; if (g.charging && g.input === 'meter') release(); } } if (hit('st')) toggleMenu(); padPrev = s; }

// ------------------------------------------------------------------ menus
function markCards() { document.querySelectorAll('[data-char]').forEach(b => { b.classList.toggle('on', b.dataset.char === g.pickId); b.classList.toggle('wait', !!g.loading && b.dataset.char === g.pickId); }); const c = castById(g.pickId); $('s-name').textContent = c.name; $('s-role').textContent = `#${c.num}  ${c.role}`; $('s-style').textContent = c.style; $('select').style.setProperty('--c', c.color); }
function markUI() { const on = (a, v) => document.querySelectorAll(`[data-${a}]`).forEach(b => b.classList.toggle('on', b.dataset[a] === v)); on('mode', g.mode); on('venue', wantVenue()); on('drill', train.id); document.querySelectorAll('[data-drills]').forEach(e => { e.hidden = g.mode !== 'training'; }); document.querySelectorAll('[data-venues]').forEach(e => { e.hidden = g.mode === 'training'; }); on('view', g.view); on('level', g.level); on('quality', Qy.pick); on('style', vision.style); document.querySelectorAll('[data-act=camera]').forEach(b => { b.classList.toggle('on', vision.on); b.querySelector('i').textContent = vision.on ? 'On' : 'Off'; }); document.querySelectorAll('[data-act=sound]').forEach(b => { b.classList.toggle('on', !snd.muted); b.querySelector('i').textContent = snd.muted ? 'Off' : 'On'; }); $('spots').hidden = g.mode !== 'free'; document.querySelectorAll('[data-levels]').forEach(e => { e.hidden = g.mode !== 'versus'; }); $('tip').textContent = vision.tip(); }
function wire() {
  document.querySelectorAll('[data-drills]').forEach(h => DRILLS.forEach(d => { const b = document.createElement('button'); b.dataset.drill = d.id; b.textContent = d.name; h.append(b); }));
  const cs = $('cards'); CAST.forEach(c => { const b = document.createElement('button'); b.dataset.char = c.id; b.style.setProperty('--c', c.color); const i = new Image(); i.src = faces[c.id].src; i.alt = ''; const s = document.createElement('span'); s.textContent = c.name; b.append(i, s); cs.append(b); }); const sp = $('spotrow'); SPOTS.forEach((s, i) => { const b = document.createElement('button'); b.dataset.spot = i; b.textContent = s.name; sp.append(b); });
  document.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; snd.init(); snd.ui(); const d = b.dataset;
    if (d.char) setPlayer(d.char); else if (d.mode) { if (g.phase === 'select') { g.mode = d.mode; store.set('mode', g.mode); markUI(); await setVenue(wantVenue()); } else startGame(d.mode); } else if (d.view) { g.view = d.view; store.set('view', g.view); cam.cut = true; markUI(); } else if (d.drill) { train.pick(d.drill); if (g.phase !== 'select') startGame('training'); else markUI(); } else if (d.venue) { g.venue = d.venue; store.set('venue', g.venue); markUI(); if (g.mode !== 'training') { const w = document.body.classList.contains('menu'); await setVenue(wantVenue()); if (w) toggleMenu(false); } } else if (d.level) { g.level = d.level; store.set('level', g.level); markUI(); } else if (d.quality) { Qy.pick = d.quality; store.set('quality', Qy.pick); Qy.upTried = false; applyQuality(Qy.pick === 'auto' ? 'med' : Qy.pick); markUI(); } else if (d.style) { vision.setStyle(d.style); markUI(); } else if (d.spot) { toggleMenu(false); if (ball && ball.state === 'held') goSpot(+d.spot); }
    else switch (d.act) { case 'play': startGame(); break; case 'playcam': startGame(); if (!vision.on) await vision.toggle(); markUI(); break; case 'menu': toggleMenu(); break; case 'resume': toggleMenu(false); break; case 'again': startGame(); break; case 'players': toSelect(); break; case 'camera': await vision.toggle(); markUI(); break; case 'camoff': if (vision.on) await vision.toggle(); markUI(); break; case 'sound': snd.setMuted(!snd.muted); markUI(); break; } });
}

// ------------------------------------------------------------------ boot
async function boot() {
  const bar = $('bar'); let done = 0; const prog = () => { done++; bar.style.transform = `scaleX(${done / 5})`; };
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!qs.get('shot') }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; $('gl').append(renderer.domElement); renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => location.reload(), 400); });
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 210); arena = new Arena(renderer, scene, BASE); if (document.fonts) await Promise.race([document.fonts.load('700 40px Teko'), new Promise(r => setTimeout(r, 1500))]);
    vision = new Vision({ begin: () => begin('vision'), release, cancel, game: g, shooter: () => me, ready: () => g.phase === 'play' && g.turn === 'me' && ball && ball.state === 'held' && !overlay(), changed: () => markUI(), note: toast, store, form: f => { const L = [['Legs', f.legs], ['High finish', f.high], ['Follow-through', f.hold]], e = $('form'); e.innerHTML = ''; for (const [t, ok] of L) { if (ok === null) continue; const i = document.createElement('i'); i.className = ok ? 'ok' : ''; i.textContent = t; e.append(i); } e.className = 'show'; clearTimeout(formT); formT = setTimeout(() => { e.className = ''; }, 2600); document.body.classList.add('shown'); store.set('camguide', 1); if (g.mode === 'training') setTimeout(() => { if (!f.high) $('fb-tip').textContent = 'Finish higher. Straighten your arms above your head.'; else if (f.legs === false) $('fb-tip').textContent = 'Use your legs. Bend your knees as you bring the ball up.'; else if (!f.hold) $('fb-tip').textContent = 'Hold your follow-through until the ball lands.'; }, 900); } }); if (store.get('camguide')) document.body.classList.add('shown');
    await Promise.all([loadAnim(BASE).then(prog), arena.build(prog)]); arena.show(true); prog(); const [bm, bn] = await Promise.all([tex(BASE + 'ball.jpg', true, true), tex(BASE + 'ball_n.jpg', false, true)]); const geo = new THREE.SphereGeometry(BALL_R, 40, 28), mat = new THREE.MeshStandardMaterial({ map: bm, normalMap: bn, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.62, envMapIntensity: 0.7 }); balls = [0, 1, 2, 3, 4].map(() => new Ball(geo, mat)); buildDots(); buildSparks(); buildTrace(); prog();
    wire(); pointer(); window.addEventListener('resize', () => { resize(); applyQuality(Qy.cur); }); g.pickId = castById(store.get('character', 'jay')).id; await setPlayer(g.pickId); dots.visible = SP.m.visible = arena.led.visible = balls[0].m.visible = true; renderer.compile(scene, camera); dots.visible = arena.led.visible = false; prog(); applyQuality(TIER[Qy.pick] ? Qy.pick : TIER[store.get('tier')] ? store.get('tier') : 'med'); toSelect(); hud(); if (wantVenue() === 'park') await setVenue('park'); setInterval(gamepad, 16); document.body.classList.remove('loading'); last = performance.now(); if (!window.__manual) requestAnimationFrame(frame); if (!qs.get('nomates')) setTimeout(() => loadMates().catch(() => {}), 900);
  } catch (e) { console.error(e); $('loadmsg').textContent = 'This device could not start 3D graphics. Update your browser (or "Android System WebView" in the app) and try again. (' + e.message + ')'; }
}
window.__g = { g, step, draw, begin, release, startGame, setPlayer, toSelect, cam, get me() { return me; }, get opp() { return opp; }, get ball() { return ball; }, get balls() { return balls; }, get arena() { return arena; }, get park() { return park; }, train, setVenue, celebrate, get pending() { return pending; }, get camera() { return camera; }, get vision() { return vision; }, get mates() { return mates; }, get renderer() { return renderer; }, applyQuality, THREE };
boot();
