import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BALL_R, clamp, smooth } from './config.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _v = V(), _v2 = V(), _v3 = V(), _q = Q(), _q2 = Q(), _m = new THREE.Matrix4();
const TAU = Math.PI * 2;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- motion capture library ----------
let ANIM = null, BIN = null;
export async function loadAnim(base) {
  const [j, b] = await Promise.all([fetch(base + 'anim.json').then(r => r.json()), fetch(base + 'anim.bin').then(r => r.arrayBuffer())]);
  ANIM = j; BIN = b;
  for (const s of ['m', 'f']) for (const c of Object.values(ANIM[s])) {
    c.Q = new Int16Array(BIN, c.q, c.n * ANIM.bones.length * 4);
    c.H = new Float32Array(BIN, c.h, c.n * 3);
    c.dur = (c.loop ? c.n : c.n - 1) / ANIM.fps;
  }
}
const NB = () => ANIM.bones.length;
class Pose {
  constructor() { this.q = new Float32Array(NB() * 4); this.h = new Float32Array(3); }
  sample(c, t) {
    let f = t * ANIM.fps, i, j, u;
    if (c.loop) { f = ((f % c.n) + c.n) % c.n; i = Math.floor(f); j = (i + 1) % c.n; } else { f = clamp(f, 0, c.n - 1); i = Math.floor(f); j = Math.min(c.n - 1, i + 1); }
    u = f - i; const n = NB() * 4, A = i * n, B = j * n, q = c.Q, o = this.q;
    if (j < i) for (let k = 0; k < n; k += 4) { // the seam of a loop: take the short way round
      const g = q[A + k] * q[B + k] + q[A + k + 1] * q[B + k + 1] + q[A + k + 2] * q[B + k + 2] + q[A + k + 3] * q[B + k + 3] < 0 ? -u : u; for (let m = 0; m < 4; m++) o[k + m] = (q[A + k + m] * (1 - u) + q[B + k + m] * g) / 32767;
    } else for (let k = 0; k < n; k++) o[k] = (q[A + k] * (1 - u) + q[B + k] * u) / 32767;
    for (let k = 0; k < 3; k++) this.h[k] = c.H[i * 3 + k] * (1 - u) + c.H[j * 3 + k] * u;
    return this;
  }
  copy(p) { this.q.set(p.q); this.h.set(p.h); return this; }
  // sg remembers which way round each joint blends, so a joint near the half-way point cannot flip back and forth
  mix(p, w, sg) {
    this.flip = false; if (w <= 0) return this; if (w >= 1) return this.copy(p);
    const a = this.q, b = p.q;
    for (let i = 0; i < a.length; i += 4) {
      const d = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3]; let s = d < 0 ? -w : w;
      if (sg) { const g = i >> 2; if (!sg[g]) sg[g] = d < 0 ? -1 : 1; else if (sg[g] * d < -0.3) { sg[g] = -sg[g]; if (w > 0.03 && w < 0.97) this.flip = true; } s = w * sg[g]; }
      for (let k = 0; k < 4; k++) a[i + k] = a[i + k] * (1 - w) + b[i + k] * s;
    }
    for (let k = 0; k < 3; k++) this.h[k] = this.h[k] * (1 - w) + p.h[k] * w;
    return this;
  }
}

// ---------- assets ----------
const gltf = new GLTFLoader(), TL = new THREE.TextureLoader(), texCache = new Map();
export function tex(url, srgb, flip = false) {
  const k = url + srgb;
  if (!texCache.has(k)) texCache.set(k, TL.loadAsync(url).then(t => { t.flipY = flip; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }).catch(e => { texCache.delete(k); throw e; }));
  return texCache.get(k);
}
// Skin gets a soft subsurface-style wrap; dark hair painted on the scalp must not shine like plastic.
function skinShader(mat, isHead) {
  mat.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      ${isHead ? `float lumH = dot(diffuseColor.rgb, vec3(.3,.6,.1)); roughnessFactor = mix(.95, roughnessFactor, smoothstep(.010,.034,lumH));` : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float fr = pow(1. - saturate(dot(normal, geometryViewDir)), 3.); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.42,.16,.09) * fr * ${isHead ? '.55' : '.35'}; }`);
  };
  mat.customProgramCacheKey = () => 'skin' + isHead;
}

const RATE = { walkF: 1.327, walkB: 1.053, sideA: 1.145, sideB: 1.4 };

export class Actor {
  static async load(def, base) {
    const a = new Actor(); a.def = def; const m = base + def.id, sx = def.sex;
    const need = [gltf.loadAsync(m + '.glb'), tex(m + '_head.jpg', true), tex(m + '_head_n.jpg', false), tex(m + '_body.jpg', true), tex(base + sx + '_body_n.jpg', false), tex(base + sx + '_body_r.jpg', false)];
    if (def.hair) need.push(tex(m + '_hair.webp', true)); else need.push(null);
    need.push(def.id === 'mei' ? null : tex(m + '_chest.jpg', true));
    if (sx === 'f') need.push(tex(m + '_low.jpg', true), tex(base + 'f_low_n.jpg', false), tex(base + 'f_low_r.jpg', false));
    const [g, hd, hn, bd, bn, br, hr, ch, lw, ln, lr] = await Promise.all(need);
    const M = {
      head: new THREE.MeshStandardMaterial({ map: hd, normalMap: hn, roughness: 0.6 }),
      body: new THREE.MeshStandardMaterial({ map: bd, normalMap: bn, roughnessMap: br, roughness: 1 })
    };
    skinShader(M.head, true); skinShader(M.body, false);
    if (ch) { M.chest = new THREE.MeshStandardMaterial({ map: ch, roughness: 0.6 }); skinShader(M.chest, false); }
    if (hr) M.hair = new THREE.MeshStandardMaterial({ map: hr, alphaTest: 0.2, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.12 });
    if (lw) { M.low = new THREE.MeshStandardMaterial({ map: lw, normalMap: ln, roughnessMap: lr, roughness: 1 }); skinShader(M.low, false); }
    a.root = new THREE.Group(); a.root.add(g.scene); g.scene.scale.setScalar(def.h); a.meshes = [];
    g.scene.traverse(o => {
      if (!o.isMesh) return; o.material = M[o.material.name.split('.')[0]]; o.frustumCulled = false; o.castShadow = true; o.receiveShadow = false; a.meshes.push(o);
    });
    a.mats = Object.values(M); a._setup(g.scene); return a;
  }
  _setup(scene) {
    this.scene = scene; const B = this.B = {};
    scene.traverse(o => { if (o.isBone) B[o.name.replace('Bip01_', '')] = o; });
    this.bones = ANIM.bones.map(n => B[n.replace('Bip01 ', '').replace(/ /g, '_')]);
    this.clips = ANIM[this.def.sex]; this.rest = {};
    for (const k in B) this.rest[k] = B[k].quaternion.clone();
    this.pose = new Pose(); this.tmp = new Pose(); this.out = new Pose(); this.prev = new Pose(); const nn = NB() * 4 + 3; this.off = new Float32Array(nn); this.offV = new Float32Array(nn); this.last = new Float32Array(nn); this.tr = 0; this.sgn = new Int8Array(NB()); this.pdt = 1 / 60; this.omega = 12; this.dirV = V(); this.gz = V(); this.yawV = 0; this.tv = 1; this.wT = 0; this.mixL = [['dribble', 1], ['walkF', 0], ['walkB', 0], ['sideA', 0], ['sideB', 0]];
    this.ik = {}; for (const s of ['L', 'R']) this.ik[s] = { w: 0, v: 0, t: 0, p: V(), g: V() };
    this.pos = V(); this.target = V(); this.vel = V(); this.yaw = Math.PI; this.mode = 'dribble'; this.t = 0; this.fade = 1; this.fadeDur = 0.2;
    this.phase = 0; this.idleT = Math.random() * 9; this.holdBall = true; this.look = V().set(0, 3, -5.25); this.lookW = 0.7; this.lookCur = V().copy(this.look); this.blink = 2; this.aim = 0;
    this.ball = V(); this.released = false; this.shotName = this.def.shot; this.speed = 0; this.runSpeed = 3.7; this.wantYaw = null; this.wF = this.wB = this.wS = 0;
    scene.updateMatrixWorld(true);
    // forward axis of the head in its own space
    const hq = B.Head.getWorldQuaternion(Q()); this.headFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(hq.invert());
    this.track = {}; for (const n of ['dribble', 'walkF', 'walkB', 'sideA', 'sideB']) this.track[n] = this._bakeHand(n);
    this.pose.sample(this.clips.dribble, 0); this.out.copy(this.pose); this.prev.copy(this.pose); this.apply(this.out);
  }
  apply(p) {
    const q = p.q; for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    this.B.Pelvis.position.set(p.h[0], p.h[1], p.h[2]);
  }
  _palm(side, out) { // centre of the palm in world space
    const h = this.B[side + '_Hand'], k = this.B[side + '_Finger2']; h.getWorldPosition(out); k.getWorldPosition(_v3); return out.lerp(_v3, 0.85);
  }
  // Right-hand path over a loop -> where the ball leaves and meets the hand
  _bakeHand(name) {
    const c = this.clips[name], N = 40, pts = []; const s0 = this.root.position.clone(), r0 = this.root.rotation.y; this.root.position.set(0, 0, 0); this.root.rotation.y = 0;
    for (let i = 0; i < N; i++) { this.apply(this.tmp.sample(c, i / N * c.dur)); this.root.updateMatrixWorld(true); pts.push(this._palm('R', V())); }
    this.root.position.copy(s0); this.root.rotation.y = r0;
    let lo = 0, hi = 0; pts.forEach((p, i) => { if (p.y < pts[lo].y) lo = i; if (p.y > pts[hi].y) hi = i; });
    const leave = lo / N, up = ((hi - lo + N) % N) / N, meet = leave + clamp(up * 0.82, 0.36, 0.6);
    return { pts, leave, meet, N };
  }
  _handAt(tr, ph, out) { const f = (((ph % 1) + 1) % 1) * tr.N, i = Math.floor(f), j = (i + 1) % tr.N; return out.copy(tr.pts[i % tr.N]).lerp(tr.pts[j], f - i); }
  _dribbleBall(name, ph, out) { // local space
    const tr = this.track[name], u = (((ph - tr.leave) % 1) + 1) % 1, fl = tr.meet - tr.leave;
    if (u >= fl) { this._handAt(tr, ph, out); out.y -= BALL_R + 0.03; return out; }
    const a = this._handAt(tr, tr.leave, _v), b = this._handAt(tr, tr.meet, _v2), k = u / fl; out.copy(a).lerp(b, k);
    const ya = a.y - BALL_R - 0.03, yb = b.y - BALL_R - 0.03;
    if (k < 0.5) { const s = k * 2; out.y = ya + (BALL_R - ya) * (0.72 * s + 0.28 * s * s); } else { const s = (1 - k) * 2; out.y = yb + (BALL_R - yb) * (0.72 * s + 0.28 * s * s); }
    return out;
  }

  // Transitions are inertial: the old motion's position AND velocity decay into the new one, so nothing ever snaps.
  setMode(m, fade = 0.25) { if (this.mode === m) return; this.fade = 0; this.fadeDur = fade; this.omega = clamp(3.4 / fade, 7.5, 17); this.mode = m; this.t = 0; if (this.busy) this.trNext = true; else this.tr = 1; }
  faceYaw(x, z) { return Math.atan2(x - this.pos.x, z - this.pos.z); }
  startCharge(clip) { this.shotName = clip || this.def.shot; this.setMode('charge', 0.24); this.released = false; this.t = this.shotName === 'shotB' ? 0 : this.clips[this.shotName].ev.set * 0.35; }
  release() { this.mode = 'release'; }
  get atSpot() { return this.pos.distanceTo(this.target) < 0.12; }
  play(clip, fade = 0.4, dur = 2.6) { this.actClip = clip; this.actFor = dur; this.setMode('act', fade); }
  startDribble() { this.phase = (this.track.dribble.meet + 0.06) % 1; this.setMode('dribble', 0.32); }

  update(dt, hoop) {
    this.busy = true; // --- locomotion: accelerate, cruise, brake ---
    const free = this.mode === 'dribble' || this.mode === 'idle' || this.mode === 'catch';
    _v.copy(this.target).sub(this.pos); _v.y = 0; const dist = _v.length(), top = this.mode === 'dribble' ? 2.5 : this.runSpeed; let v = 0;
    if (free && dist > 0.012) v = Math.min(top + Math.max(0, this.speed - top) * Math.exp(-dt * 5), Math.sqrt(11 * dist), dist * 7 + 0.04, this.speed + 8.5 * dt); else if (this.speed > 0.05) v = this.speed * Math.exp(-dt * 13);
    if (free && dist > 0.001 && v > 0) { this.dirV.lerp(_v.multiplyScalar(1 / dist), 1 - Math.exp(-dt * 14)); if (dist < 0.3) this.dirV.copy(_v); this.vel.copy(_v).multiplyScalar(v); this.pos.addScaledVector(this.vel, Math.min(dt, dist / v)); } else if (v > 0.05) { this.vel.setLength(Math.max(v, 1e-4)); this.pos.addScaledVector(this.vel, dt); } else { v = 0; this.vel.set(0, 0, 0); }
    this.speed = v;
    if (dist > 1.25 && v > 1.3 && free) this.runTurn = true; else if (dist < 1.0 || !free) this.runTurn = false;
    const yawT = this.runTurn ? Math.atan2(this.vel.x, this.vel.z) : this.wantYaw !== null ? this.wantYaw : this.faceYaw(hoop.x, hoop.z) + this.aim;
    { const w = this.mode === 'charge' ? 11 : 8.5, x = wrap(this.yaw - yawT), c = (this.yawV + w * x) * dt, e = Math.exp(-w * dt); this.yawV = clamp((this.yawV - w * c) * e, -7.5, 7.5); const nx = (x + c) * e; this.yaw += clamp(wrap(yawT + nx - this.yaw), -7.5 * dt, 7.5 * dt); }
    // --- pick the target pose ---
    const C = this.clips, P = this.tmp; this.t += dt; this.idleT += dt; this.fade = Math.min(1, this.fade + dt / this.fadeDur);
    if (this.mode === 'dribble') {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), f = this.vel.x * s + this.vel.z * c, r = this.vel.x * c - this.vel.z * s, k = 1 - Math.exp(-dt * 7);
      const mv = smooth(this.speed, 0.1, 1.0), fa = Math.abs(f), ra = Math.abs(r), sum = fa + ra + 1e-4;
      this.wF += ((f > 0 ? fa / sum * mv : 0) - this.wF) * k; this.wB += ((f < 0 ? fa / sum * mv : 0) - this.wB) * k; const sa = r > 0 ? ra / sum * mv : 0, sb = r < 0 ? ra / sum * mv : 0; this.wS += (sa - this.wS) * k; this.wT += (sb - this.wT) * k;
      const still = clamp(1 - this.wF - this.wB - this.wS - this.wT, 0, 1), L = this.mixL; L[0][1] = still; L[1][1] = this.wF; L[2][1] = this.wB; L[3][1] = this.wS; L[4][1] = this.wT;
      let rate = 0, tot = 0; for (const [n, w] of L) { rate += w * (RATE[n] ? Math.max(0.75, this.speed / this.def.h / RATE[n]) : 1) / C[n].dur; tot += w; }
      this.phase = (this.phase + dt * Math.min(rate / tot, 2)) % 1;
      let acc = 0; this.ball.set(0, 0, 0); const bl = _b;
      for (const [n, w] of L) { if (w < 0.005) continue; acc += w; P.sample(C[n], this.phase * C[n].dur); if (acc === w) this.pose.copy(P); else this.pose.mix(P, w / acc); this._dribbleBall(n, this.phase, bl); this.ball.addScaledVector(bl, w); }
      this.ball.multiplyScalar(1 / acc);
    } else if (this.mode === 'charge' || this.mode === 'release') {
      const c = C[this.shotName], ev = c.ev; let t = this.t - dt;
      if (this.mode === 'charge') {
        if (this.drive !== undefined && this.drive !== null) { const g = ev.set * 0.35 + (ev.dip - ev.set * 0.35) * clamp(this.drive, 0, 1); this.dv = (this.dv || 0) + ((g - t) * 9 - (this.dv || 0)) * (1 - Math.exp(-dt * 14)); t += clamp(this.dv, -3, 3) * dt; }
        else t += (ev.dip - t > 0.18 ? 1.7 : Math.max(0.02, (ev.dip - t) * 9.4)) * dt; // ease into the dip instead of stopping dead
        t = Math.min(t, ev.dip); this.t = t; this.tv = 1; this.pose.sample(c, t);
      } else {
        const want = t < ev.dip - 0.02 ? 3 : 1.12; this.tv += (want - this.tv) * (1 - Math.exp(-dt * 16)); if (t >= ev.dip) this.tv = Math.min(this.tv, 1.5); t += dt * this.tv;
        this.t = t; this.pose.sample(c, t); if (t >= ev.rel && !this.released) { this.released = true; this.justReleased = true; }
        if (t >= c.dur - 0.25) this.setMode(this.after || 'idle', 0.5);
      }
    } else if (this.mode === 'act') { const c = C[this.actClip]; this.pose.sample(c, this.t); if (this.t > (c.loop ? this.actFor || 2.6 : c.dur - 0.4) || (this.t > 0.7 && dist > 0.3)) this.setMode('idle', 0.5); }
    else { // idle or waiting for the pass, both able to run
      const mv = smooth(this.speed, 0.15, 1.7); this.wF += (mv - this.wF) * (1 - Math.exp(-dt * 8)); this.wB *= 0.9; this.wS *= 0.9; this.wT *= 0.9;
      this.phase = (this.phase + dt * clamp(this.speed / this.def.h / C.run.v[1], 0.62, 1.5) / C.run.dur) % 1;
      if (this.mode === 'catch') { this.pose.sample(C.shotA, C.shotA.ev.set * 0.42 + Math.sin(this.idleT * 2) * 0.01); } else this.pose.sample(C[this.idleClip || 'idle'], this.idleT);
      if (this.wF > 0.004) { this.pose.mix(P.sample(C.run, this.phase * C.run.dur), this.wF, this.sgn); if (this.pose.flip) this.trNext = true; } else this.sgn.fill(0);
    }
    this._inertia(dt); this.busy = false; if (this.trNext) { this.trNext = false; this.tr = 1; } this.apply(this.out); this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true);
    this._gaze(dt); this._blink(dt);
    if (this.mode === 'dribble') { this.root.localToWorld(this.ball); }
    else if (this.mode === 'charge' || this.mode === 'catch' || (this.mode === 'release' && !this.released) || this.justReleased) this._shotBall(this.ball);
  }
  _inertia(dt) {
    const q = this.pose.q, h = this.pose.h, o = this.out.q, p = this.prev.q, F = this.off, W = this.offV, S = this.last, n = q.length, w = this.omega, id = 1 / Math.max(dt, 1e-4), pd = 1 / Math.max(this.pdt, 1e-4);
    for (let i = 0; i < n; i += 4) if (q[i] * o[i] + q[i + 1] * o[i + 1] + q[i + 2] * o[i + 2] + q[i + 3] * o[i + 3] < 0) for (let k = 0; k < 4; k++) q[i + k] = -q[i + k];
    const e = Math.exp(-w * dt), lim = 9;
    for (let i = 0; i < n + 3; i++) {
      const H = i >= n, j = H ? i - n : i, N = H ? h[j] : q[j], O = H ? this.out.h : o, B = H ? this.prev.h : p; let x = F[i], v = W[i];
      if (this.tr === 1) { const ov = clamp((O[j] - B[j]) * pd, -lim, lim); x = O[j] + ov * dt - N; v = ov; } // carry on along the old path for this frame
      else if (this.tr === 2) { v -= clamp((N - S[i]) * id, -lim, lim); const c = (v + w * x) * dt; v = (v - w * c) * e; x = (x + c) * e; }
      else if (x !== 0 || v !== 0) { const c = (v + w * x) * dt; v = (v - w * c) * e; x = (x + c) * e; if (Math.abs(x) < 1e-5 && Math.abs(v) < 1e-4) x = v = 0; }
      F[i] = x; W[i] = v; S[i] = N; B[j] = O[j]; O[j] = N + x;
    }
    this.tr = this.tr === 1 ? 2 : 0; this.pdt = dt;
    for (let i = 0; i < n; i += 4) { const l = 1 / Math.hypot(o[i], o[i + 1], o[i + 2], o[i + 3]); for (let k = 0; k < 4; k++) o[i + k] *= l; }
  }
  // Hands are asked to touch something; the request fades in and out so arms never jump.
  hand(side, p, w) { const k = this.ik[side]; k.t = Math.max(k.t, w); if (p) { this.root.worldToLocal(_v.copy(p)); if (k.w < 0.03) k.p.copy(_v); else k.n = true; k.g.copy(_v); } }
  solveHands(dt) { for (const s of ['L', 'R']) { const k = this.ik[s]; k.v += ((k.t - k.w) * 150 - k.v * 24) * dt; k.w = clamp(k.w + k.v * dt, 0, 1); if (k.t > 0) k.p.lerp(k.g, 1 - Math.exp(-dt * 26)); k.t = 0; if (k.w > 0.004) this.reach(s, this.root.localToWorld(_h.copy(k.p)), k.w); } }
  _shotBall(out) {
    const ev = this.clips[this.shotName].ev; const l = this._palm('L', _a), r = this._palm('R', _c), k = this.mode === 'catch' ? 0 : smooth(this.t, ev.dip, ev.rel);
    out.copy(l).lerp(r, 0.5); // between the palms ...
    const up = _v2.set(0, 1, 0), f = _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); const gap = l.distanceTo(r), sink = Math.sqrt(Math.max(0, BALL_R * BALL_R - gap * gap * 0.25));
    const palmF = _v3.copy(out); out.addScaledVector(f, 0.045 + sink * 0.5 * (1 - k)).addScaledVector(up, 0.03 + 0.4 * sink);
    palmF.copy(r).addScaledVector(up, BALL_R * 0.8).addScaledVector(f, BALL_R * 0.55); out.lerp(palmF, k * 0.6); // ... rolling onto the shooting hand
    return out;
  }
  // Bring one hand onto the surface of the ball (two-bone IK), so grips and catches always touch.
  reach(side, target, w) {
    if (w <= 0.001) return; const U = this.B[side + '_UpperArm'], F = this.B[side + '_Forearm'], H = this.B[side + '_Hand'];
    const a = U.getWorldPosition(_a), b = F.getWorldPosition(_c), palm = this._palm(side, _d), h = H.getWorldPosition(_e);
    const tgt = _f.copy(target).sub(_v.copy(palm).sub(h)); tgt.lerp(h, 1 - w);
    const s = this.def.h, l1 = a.distanceTo(b), l2 = b.distanceTo(h), d = clamp(a.distanceTo(tgt), 0.05, (l1 + l2) * 0.995);
    const cur = Math.acos(clamp((l1 * l1 + l2 * l2 - a.distanceToSquared(h)) / (2 * l1 * l2), -1, 1)), want = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
    const ax = _g.copy(a).sub(b).cross(_v2.copy(h).sub(b)); if (ax.lengthSq() < 1e-8) return; ax.normalize();
    this._rotWorld(F, _q.setFromAxisAngle(ax, want - cur)); H.getWorldPosition(h);
    this._rotWorld(U, _q.setFromUnitVectors(_v.copy(h).sub(a).normalize(), _v2.copy(tgt).sub(a).normalize()));
  }
  _rotWorld(bone, q) { bone.parent.getWorldQuaternion(_q2); const inv = _i.copy(_q2).invert(); bone.quaternion.premultiply(_q2).premultiply(q).premultiply(inv); bone.updateMatrixWorld(true); }
  _gaze(dt) {
    this.lookCur.lerp(this.look, 1 - Math.exp(-dt * 7)); const H = this.B.Head; H.getWorldPosition(_v); H.getWorldQuaternion(_q);
    const f = _a.copy(this.headFwd).applyQuaternion(_q), to = _c.copy(this.lookCur).sub(_v).normalize(), bf = _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const gw = this.lookW * smooth(to.dot(bf), -0.2, 0.5) * (this.mode === 'act' ? 0.35 : 1);
    // Only the head turns: on this skeleton the shoulders are attached to the neck and would swing along with it.
    const ax = _e.copy(f).cross(to), len = ax.length(), ang = Math.atan2(len, f.dot(to)); if (len > 1e-5) ax.multiplyScalar(Math.min(ang, 0.85) * gw / len); else ax.set(0, 0, 0);
    const r = this.gz, c = Math.cos(this.yaw), s = Math.sin(this.yaw), lx = ax.x * c - ax.z * s, lz = ax.x * s + ax.z * c, k = 1 - Math.exp(-dt * 9); r.x += (lx - r.x) * k; r.y += (ax.y - r.y) * k; r.z += (lz - r.z) * k; // smoothed relative to the body
    const n = r.length(); if (n < 1e-3) return; ax.set(r.x * c + r.z * s, r.y, -r.x * s + r.z * c).multiplyScalar(1 / n); this._rotWorld(H, _q.setFromAxisAngle(ax, n));
  }
  _blink(dt) {
    this.blink -= dt; if (this.blink < -0.16) this.blink = 1.5 + Math.random() * 4; const k = this.blink < 0 ? Math.sin(clamp(-this.blink / 0.16, 0, 1) * Math.PI) : 0;
    for (const [n, s] of [['REyeBlinkTop', 1], ['LEyeBlinkTop', 1]]) { const b = this.B[n]; if (!b) continue; if (!b.userData.p) b.userData.p = b.position.clone(); b.position.copy(b.userData.p); if (k > 0) { b.updateMatrixWorld(); b.getWorldPosition(_v); _v.y -= 0.0095 * k; b.position.copy(b.parent.worldToLocal(_v)); } }
  }
  dispose() { this.root.parent && this.root.parent.remove(this.root); this.meshes.forEach(m => { m.geometry.dispose(); m.skeleton && m.skeleton.dispose(); }); this.mats.forEach(m => { for (const k of ['map', 'normalMap']) { const t = m[k]; if (t && !/\/[mf]_/.test(t.image && t.image.src || '')) { t.dispose(); for (const [u, p] of texCache) p.then(x => { if (x === t) texCache.delete(u); }); } } m.dispose(); }); }
}
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _g = V(), _h = V(), _i = Q();
