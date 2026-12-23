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
    for (let k = 0; k < n; k++) o[k] = (q[A + k] * (1 - u) + q[B + k] * u) / 32767;
    for (let k = 0; k < 3; k++) this.h[k] = c.H[i * 3 + k] * (1 - u) + c.H[j * 3 + k] * u;
    return this;
  }
  copy(p) { this.q.set(p.q); this.h.set(p.h); return this; }
  mix(p, w) { // normalised lerp toward p
    if (w <= 0) return this; if (w >= 1) return this.copy(p);
    const a = this.q, b = p.q;
    for (let i = 0; i < a.length; i += 4) {
      const s = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3] < 0 ? -w : w;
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
    this.pose = new Pose(); this.tmp = new Pose(); this.loco = new Pose(); this.from = new Pose();
    this.pos = V(); this.target = V(); this.vel = V(); this.yaw = Math.PI; this.mode = 'dribble'; this.t = 0; this.fade = 1; this.fadeDur = 0.2;
    this.phase = 0; this.idleT = Math.random() * 9; this.holdBall = true; this.look = V().set(0, 3, -5.25); this.lookW = 0.7; this.lookCur = V().copy(this.look); this.blink = 2; this.aim = 0;
    this.ball = V(); this.released = false; this.shotName = this.def.shot; this.speed = 0; this.runSpeed = 3.4; this.wantYaw = null; this.wF = this.wB = this.wS = 0;
    scene.updateMatrixWorld(true);
    // forward axis of the head in its own space
    const hq = B.Head.getWorldQuaternion(Q()); this.headFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(hq.invert());
    this.track = {}; for (const n of ['dribble', 'walkF', 'walkB', 'sideA', 'sideB']) this.track[n] = this._bakeHand(n);
    this.apply(this.loco.sample(this.clips.dribble, 0)); this.pose.copy(this.loco);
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
  floorHit() { const tr = this.track[this.mainLoop || 'dribble']; const u = (((this.phase - tr.leave) % 1) + 1) % 1; return u >= (tr.meet - tr.leave) / 2 && u < (tr.meet - tr.leave) / 2 + 0.3; }

  setMode(m, fade = 0.2) { if (this.mode === m) return; this.from.copy(this.pose); this.fade = 0; this.fadeDur = fade; this.mode = m; this.t = 0; }
  faceYaw(x, z) { return Math.atan2(x - this.pos.x, z - this.pos.z); }

  startCharge(clip) { this.shotName = clip || this.def.shot; this.setMode('charge', 0.16); this.released = false; this.t = this.shotName === 'shotB' ? 0 : this.clips[this.shotName].ev.set * 0.35; }
  release() { this.setModeKeep('release'); }
  setModeKeep(m) { const t = this.t; this.mode = m; this.t = t; }
  get atSpot() { return this.pos.distanceTo(this.target) < 0.12; }
  play(clip, fade = 0.3, dur = 2.6) { this.actClip = clip; this.actFor = dur; this.setMode('act', fade); }

  update(dt, hoop) {
    // --- locomotion ---
    const free = this.mode === 'dribble' || this.mode === 'idle';
    _v.copy(this.target).sub(this.pos); _v.y = 0; const dist = _v.length(); let v = 0;
    if (free && dist > 0.02) v = Math.min(this.runSpeed, dist * 5, this.speed + 9 * dt); this.speed = v;
    if (dist > 0.001 && v > 0) { _v.multiplyScalar(1 / dist); this.vel.copy(_v).multiplyScalar(v); this.pos.addScaledVector(this.vel, Math.min(dt, dist / v)); } else this.vel.set(0, 0, 0);
    let yawT = this.wantYaw !== null ? this.wantYaw : this.faceYaw(hoop.x, hoop.z) + this.aim;
    if (dist > 1.1 && v > 1.5) yawT = Math.atan2(this.vel.x, this.vel.z);
    const dy = wrap(yawT - this.yaw); this.yaw += dy * (1 - Math.exp(-dt * (this.mode === 'charge' ? 14 : 8)));
    // --- pick pose ---
    const C = this.clips, P = this.tmp; this.t += dt; this.idleT += dt;
    if (this.mode === 'dribble') {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), f = this.vel.x * s + this.vel.z * c, r = this.vel.x * c - this.vel.z * s, k = 1 - Math.exp(-dt * 9);
      const mv = clamp(this.speed / 0.9, 0, 1), fa = Math.abs(f), ra = Math.abs(r), sum = fa + ra + 1e-4;
      this.wF += ((f > 0 ? fa / sum * mv : 0) - this.wF) * k; this.wB += ((f < 0 ? fa / sum * mv : 0) - this.wB) * k; this.wS += (ra / sum * mv - this.wS) * k; if (ra > 0.2) this.sideN = r > 0 ? 'sideA' : 'sideB';
      const side = this.sideN || 'sideA', still = clamp(1 - this.wF - this.wB - this.wS, 0, 1), L = [['dribble', still], ['walkF', this.wF], ['walkB', this.wB], [side, this.wS]];
      let rate = 0, best = 0; for (const [n, w] of L) { rate += w * (RATE[n] ? Math.max(0.7, this.speed / this.def.h / RATE[n]) : 1) / C[n].dur; if (w > best) { best = w; this.mainLoop = n; } }
      const prev = this.phase; this.phase = (this.phase + dt * Math.min(rate, 2.3)) % 1; this.wrapped = this.phase < prev;
      let acc = 0; this.ball.set(0, 0, 0); const bl = _b;
      for (const [n, w] of L) { if (w < 0.01) continue; acc += w; P.sample(C[n], this.phase * C[n].dur); if (acc === w) this.loco.copy(P); else this.loco.mix(P, w / acc); this._dribbleBall(n, this.phase, bl); this.ball.addScaledVector(bl, w); }
      this.ball.multiplyScalar(1 / acc); this.pose.copy(this.loco);
    } else if (this.mode === 'charge' || this.mode === 'release') {
      const c = C[this.shotName], ev = c.ev; let t = this.t - dt;
      if (this.mode === 'charge') {
        if (this.drive !== undefined && this.drive !== null) { const g = ev.set * 0.35 + (ev.dip - ev.set * 0.35) * clamp(this.drive, 0, 1); t += clamp(g - t, -dt * 5, dt * 5); }
        else t = t < ev.dip ? Math.min(ev.dip, t + dt * 1.75) : ev.dip;
        this.t = t; this.pose.sample(c, t + (t >= ev.dip ? Math.sin(this.idleT * 5) * 0.012 : 0));
      } else {
        if (t < ev.dip) t = Math.min(ev.dip, t + dt * 4.5); else t += dt * (t < ev.rel ? 1.15 : 1);
        this.t = t; this.pose.sample(c, t); if (t >= ev.rel && !this.released) { this.released = true; this.justReleased = true; }
        if (t >= c.dur - 0.12) this.setMode(this.after || 'idle', 0.35);
      }
    } else if (this.mode === 'act') { const c = C[this.actClip]; this.pose.sample(c, this.t); if (this.t > (c.loop ? this.actFor || 2.6 : c.dur - 0.3) || (this.t > 0.7 && dist > 0.3)) this.setMode('idle', 0.4); }
    else { // idle, still able to jog without the ball
      const mv = clamp(this.speed / 0.9, 0, 1); this.wF += (mv - this.wF) * (1 - Math.exp(-dt * 9)); this.phase = (this.phase + dt * Math.min(2.3, Math.max(0.7, this.speed / 1.327) / C.walkF.dur)) % 1;
      this.pose.sample(C[this.idleClip || 'idle'], this.idleT); if (this.wF > 0.01) this.pose.mix(P.sample(C.walkF, this.phase * C.walkF.dur), this.wF);
    }
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeDur); const w = this.fade * this.fade * (3 - 2 * this.fade); P.copy(this.from).mix(this.pose, w); this.pose.copy(P); }
    this.apply(this.pose); this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true);
    this._gaze(dt); this._blink(dt);
    if (this.mode === 'dribble') { this.root.localToWorld(this.ball); }
    else if (this.mode === 'charge' || (this.mode === 'release' && !this.released) || this.justReleased) this._shotBall(this.ball);
  }
  _shotBall(out) {
    const c = this.clips[this.shotName], ev = c.ev; this.root.updateMatrixWorld(true);
    const l = this._palm('L', _a), r = this._palm('R', _c), k = smooth(this.t, ev.dip, ev.rel);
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
    this.lookCur.lerp(this.look, 1 - Math.exp(-dt * 7)); const H = this.B.Head, N = this.B.Neck; H.getWorldPosition(_v); H.getWorldQuaternion(_q);
    const f = _a.copy(this.headFwd).applyQuaternion(_q), to = _c.copy(this.lookCur).sub(_v).normalize(), bf = _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    let w = this.lookW * smooth(to.dot(bf), -0.35, 0.3); if (this.mode === 'act') w *= 0.35; if (w < 0.01) return;
    const ang = f.angleTo(to), lim = Math.min(1, 0.95 / (ang + 1e-4)) * w; const ax = _e.copy(f).cross(to); if (ax.lengthSq() < 1e-8) return; ax.normalize();
    this._rotWorld(N, _q.setFromAxisAngle(ax, ang * lim * 0.4)); this._rotWorld(H, _q.setFromAxisAngle(ax, ang * lim * 0.6));
  }
  _blink(dt) {
    this.blink -= dt; if (this.blink < -0.16) this.blink = 1.5 + Math.random() * 4; const k = this.blink < 0 ? Math.sin(clamp(-this.blink / 0.16, 0, 1) * Math.PI) : 0;
    for (const [n, s] of [['REyeBlinkTop', 1], ['LEyeBlinkTop', 1]]) { const b = this.B[n]; if (!b) continue; if (!b.userData.p) b.userData.p = b.position.clone(); b.position.copy(b.userData.p); if (k > 0) { b.updateMatrixWorld(); b.getWorldPosition(_v); _v.y -= 0.0095 * k; b.position.copy(b.parent.worldToLocal(_v)); } }
  }
  dispose() { this.root.parent && this.root.parent.remove(this.root); this.meshes.forEach(m => { m.geometry.dispose(); m.skeleton && m.skeleton.dispose(); }); this.mats.forEach(m => { for (const k of ['map', 'normalMap']) { const t = m[k]; if (t && !/\/[mf]_/.test(t.image && t.image.src || '')) { t.dispose(); for (const [u, p] of texCache) p.then(x => { if (x === t) texCache.delete(u); }); } } m.dispose(); }); }
}
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _g = V(), _i = Q();
