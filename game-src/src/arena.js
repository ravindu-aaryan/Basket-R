import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HOOP, RIM_R, RIM_TUBE, BALL_R, BOARD, BASELINE_Z, HALF_Z } from './config.js';
import { tex } from './actor.js';

export const box = (w, h, d, x, y, z, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// Light environment used for reflections on skin, glass and hardwood: dark bowl, rows of bright panels.
function envMap(renderer) {
  const s = new THREE.Scene(), add = (w, h, d, x, y, z, c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
  s.background = new THREE.Color(0x1a1d28); add(60, 0.2, 60, 0, -3, 0, 0xa87848, 0.42);
  for (const x of [-9, -3, 3, 9]) for (const z of [-12, -4, 4, 12]) add(3.4, 0.3, 1.6, x, 13, z, 0xfff4e4, 15);
  for (const [x, z, w, d] of [[-24, 0, 1, 48], [24, 0, 1, 48], [0, -24, 48, 1], [0, 24, 48, 1]]) { add(w, 7, d, x, 3, z, 0x2a2838, 0.9); add(w, 0.7, d, x * 0.98, 7.4, z * 0.98, 0xff7a30, 3.2); }
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.02).texture; p.dispose(); return t;
}

export class Net { // small verlet cloth hanging from the rim
  constructor(parent, cx, cy, cz) {
    this.c = new THREE.Vector3(cx, cy, cz); const N = this.N = 16, M = this.M = 8; this.p = new Float32Array(N * M * 3); this.o = new Float32Array(N * M * 3); this.rest = new Float32Array(N * M * 3); this.sleep = 0;
    const prof = [1, 0.93, 0.83, 0.74, 0.67, 0.62, 0.60, 0.62];
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, r = RIM_R * prof[j] * 0.985, k = (j * N + i) * 3; this.p[k] = cx + Math.cos(a) * r; this.p[k + 1] = cy - j * 0.063; this.p[k + 2] = cz + Math.sin(a) * r; }
    this.o.set(this.p); this.rest.set(this.p); this.L = [];
    const link = (a, b, s) => { const d = Math.hypot(this.p[a * 3] - this.p[b * 3], this.p[a * 3 + 1] - this.p[b * 3 + 1], this.p[a * 3 + 2] - this.p[b * 3 + 2]); this.L.push([a, b, d, s]); };
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * N + i, r = j * N + (i + 1) % N; if (j) link(a, r, 0.35); if (j < M - 1) { link(a, a + N, 1); link(a, (j + 1) * N + (i + 1) % N, 0.6); } }
    const g = this.g = new THREE.BufferGeometry(), pos = new Float32Array((N + 1) * M * 3), uv = new Float32Array((N + 1) * M * 2), ix = [];
    for (let j = 0; j < M; j++) for (let i = 0; i <= N; i++) { uv[(j * (N + 1) + i) * 2] = i / N * 12; uv[(j * (N + 1) + i) * 2 + 1] = j / (M - 1) * 6; if (j < M - 1 && i < N) { const a = j * (N + 1) + i; ix.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
    const c = canvas(128, 128), x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 15; x.lineCap = 'round';
    for (const o of [-128, 0, 128]) { x.beginPath(); x.moveTo(o, 0); x.lineTo(o + 128, 128); x.moveTo(o + 128, 0); x.lineTo(o, 128); x.stroke(); } x.fillStyle = '#fff'; for (const [a, b] of [[64, 64], [0, 0], [128, 0], [0, 128], [128, 128]]) { x.beginPath(); x.arc(a, b, 13, 0, 7); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    const m = this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf6f4ee, map: t, alphaMap: null, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 }));
    m.frustumCulled = false; parent.add(m); this.sync();
  }
  sync() { const { N, M, p } = this, a = this.g.attributes.position.array; for (let j = 0; j < M; j++) for (let i = 0; i <= N; i++) { const s = (j * N + i % N) * 3, d = (j * (N + 1) + i) * 3; a[d] = p[s]; a[d + 1] = p[s + 1]; a[d + 2] = p[s + 2]; } this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals(); }
  update(dt, ball) {
    const near = ball && Math.abs(ball.x - this.c.x) < 0.6 && Math.abs(ball.z - this.c.z) < 0.6 && ball.y > this.c.y - 0.85 && ball.y < this.c.y + 0.3; if (near) this.sleep = 1.6; if (this.sleep <= 0) return; this.sleep -= dt;
    const { N, p, o } = this, n = p.length / 3, h = Math.min(dt, 0.022), R = BALL_R + 0.006;
    for (let i = N; i < n; i++) { const k = i * 3; for (let c = 0; c < 3; c++) { const v = (p[k + c] - o[k + c]) * 0.965; o[k + c] = p[k + c]; p[k + c] += v + (this.rest[k + c] - p[k + c]) * 0.012; } p[k + 1] -= 9.8 * h * h * 0.8; }
    for (let it = 0; it < 5; it++) {
      for (const [a, b, d, s] of this.L) { const i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], l = Math.hypot(dx, dy, dz) + 1e-6; if (l < d && s < 1) continue; const f = (l - d) / l * 0.5 * s, A = a < N ? 0 : b < N ? 2 : 1, B = b < N ? 0 : a < N ? 2 : 1; p[i] += dx * f * A; p[i + 1] += dy * f * A; p[i + 2] += dz * f * A; p[j] -= dx * f * B; p[j + 1] -= dy * f * B; p[j + 2] -= dz * f * B; }
      if (near) for (let i = N; i < n; i++) { const k = i * 3, dx = p[k] - ball.x, dy = p[k + 1] - ball.y, dz = p[k + 2] - ball.z, l = Math.hypot(dx, dy, dz); if (l < R && l > 1e-5) { const f = R / l; p[k] = ball.x + dx * f; p[k + 1] = ball.y + dy * f; p[k + 2] = ball.z + dz * f; } }
    }
    this.sync();
  }
}

export class Arena {
  constructor(renderer, scene, base) { this.r = renderer; this.scene = scene; this.base = base; this.excite = 0; this.exciteT = 0; this.time = 0; this.u = { time: { value: 0 }, ex: { value: 0 }, light: { value: 1 } }; }
  async build(progress) {
    const s = this.scene, b = this.base; s.background = new THREE.Color(0x07080d); s.fog = new THREE.Fog(0x07080d, 26, 75);
    s.environment = envMap(this.r); s.environmentIntensity = 0.42;
    const [court, crowd] = await Promise.all([tex(b + 'court.jpg', true, true), tex(b + 'crowd.webp', true, true)]); progress && progress();
    this.group = new THREE.Group(); s.add(this.group);
    this._lights(); this._floor(court); this.net = this._hoop(1); this._hoop(-1); this._stands(crowd); this._boards(); this._rig(); this._party();
  }
  _lights() {
    const s = this.scene; this.hemi = new THREE.HemisphereLight(0xe8eeff, 0x9a6a3c, 0.55); s.add(this.hemi); this.kd = [4.5, 14, 3.5];
    const k = this.key = new THREE.DirectionalLight(0xfff3e0, 2.5); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.02; k.shadow.radius = 5; const c = k.shadow.camera; c.left = c.bottom = -5; c.right = c.top = 5; c.near = 2; c.far = 30; s.add(k, k.target);
    const f = new THREE.DirectionalLight(0xdfe8ff, 1.15); f.position.set(-9, 11, 9); s.add(f); const r = new THREE.DirectionalLight(0xffe2c0, 0.9); r.position.set(-5, 9, -13); s.add(r); this.fill = f; this.back = r;
  }
  focusShadow(x, z) { x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2; if (x === this.sx && z === this.sz) return; this.sx = x; this.sz = z; this.key.target.position.set(x, 0, z); this.key.position.set(x + this.kd[0], this.kd[1], z + this.kd[2]); }
  _floor(court) {
    const rt = this.rt = new THREE.WebGLRenderTarget(512, 288, { samples: 0, type: THREE.HalfFloatType }); rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter; this.mirrorCam = new THREE.PerspectiveCamera(); this.reflM = { value: new THREE.Matrix4() }; this.reflOn = { value: 0 };
    court.anisotropy = 8; const m = this.floorMat = new THREE.MeshStandardMaterial({ map: court, roughness: 0.32, metalness: 0, envMapIntensity: 0.75 });
    m.onBeforeCompile = sh => {
      sh.uniforms.tR = { value: rt.texture }; sh.uniforms.rM = this.reflM; sh.uniforms.rOn = this.reflOn;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 rM; varying vec4 vR;').replace('#include <project_vertex>', '#include <project_vertex>\nvR = rM * modelMatrix * vec4(transformed,1.);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tR; uniform float rOn; varying vec4 vR;').replace('#include <opaque_fragment>', `
        if (rOn > .5) { vec2 q = vR.xy / vR.w; vec3 c = vec3(0.); float gr = (diffuseColor.r-.45)*.012; for (int i=-2;i<=2;i++) { float f=float(i); c += texture2D(tR, q+vec2(gr+f*.0016, f*.0050)).rgb*(3.-abs(f)); c += texture2D(tR, q+vec2(gr-f*.0022, f*.0105)).rgb*(3.-abs(f))*.5; } c/=13.5;
          float fr = .10 + .55*pow(1.-saturate(dot(normalize(vViewPosition), normal)),3.2); outgoingLight = outgoingLight*(1.-fr*.55) + c*fr; }
        #include <opaque_fragment>`);
    };
    const mk = (z, r) => { const g = new THREE.PlaneGeometry(19, 16); const p = new THREE.Mesh(g, m); p.rotation.set(-Math.PI / 2, 0, r); p.position.set(0, 0, z); p.receiveShadow = true; this.group.add(p); return p; };
    this.floors = [mk(-0.825, 0), mk(HALF_Z * 2 + 0.825, Math.PI)];
    const o = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0x0c0e15, roughness: 0.7 })); o.rotation.x = -Math.PI / 2; o.position.set(0, -0.02, HALF_Z); this.group.add(o); this.floors.push(o);
  }
  renderReflection(cam) {
    if (!this.reflOn.value) return; const c = this.mirrorCam, r = this.r; const p = cam.getWorldPosition(new THREE.Vector3()), d = cam.getWorldDirection(new THREE.Vector3()); // reflect the view through y = 0
    c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = 60; c.position.set(p.x, -p.y, p.z); c.up.set(0, 1, 0); c.lookAt(p.x + d.x, -p.y - d.y, p.z + d.z); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    this.reflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const sh = r.shadowMap.autoUpdate, tm = r.toneMapping; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; this.floors.forEach(f => f.visible = false); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, c); r.setRenderTarget(null); this.floors.forEach(f => f.visible = true); r.shadowMap.autoUpdate = sh; r.toneMapping = tm;
  }
  _hoop(dir) {
    const g = new THREE.Group(); if (dir < 0) { g.rotation.y = Math.PI; g.position.z = HALF_Z * 2; } this.group.add(g);
    const pad = new THREE.MeshStandardMaterial({ color: 0x1c2f63, roughness: 0.75 }), steel = new THREE.MeshStandardMaterial({ color: 0x23262e, metalness: 0.8, roughness: 0.35 }), rimM = new THREE.MeshStandardMaterial({ color: 0xff4a12, metalness: 0.35, roughness: 0.35, emissive: 0x551200 }), white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0x333333 });
    const add = (geo, mat, sh = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = sh; g.add(m); return m; };
    const zb = BOARD.z, yc = BOARD.y0 + BOARD.h / 2;
    const arm = (a, b2, t) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b2), l = A.distanceTo(B), q = new THREE.BoxGeometry(t, t, l); q.applyMatrix4(new THREE.Matrix4().lookAt(A, B, new THREE.Vector3(0, 1, 0)).setPosition(A.clone().add(B).multiplyScalar(0.5))); return q; };
    add(mergeGeometries([box(1.5, 0.55, 1.7, 0, 0.32, -9.1), box(0.55, 1.55, 0.35, 0, 1.2, -8.35)]), pad);
    add(mergeGeometries([arm([0, 0.5, -9.2], [0, 3.1, -8.05], 0.24), arm([0, 3.1, -8.05], [0, 3.42, -5.8], 0.17), arm([0, 0.6, -9.7], [0, 2.9, -8.1], 0.12), arm([-0.5, 3.12, -5.75], [0, 3.2, -6.7], 0.07), arm([0.5, 3.12, -5.75], [0, 3.2, -6.7], 0.07)]), steel);
    const glass = add(new THREE.BoxGeometry(BOARD.w, BOARD.h, 0.03), new THREE.MeshStandardMaterial({ color: 0xcfe0ee, transparent: true, opacity: 0.17, roughness: 0.03, metalness: 0.1, envMapIntensity: 2.2, depthWrite: false }), false); glass.position.set(0, yc, zb); glass.renderOrder = 2;
    const w = BOARD.w / 2, h = BOARD.h / 2, zf = zb + 0.018, F = [];
    F.push(box(BOARD.w, 0.045, 0.012, 0, yc + h - 0.022, zf), box(BOARD.w, 0.045, 0.012, 0, yc - h + 0.022, zf), box(0.045, BOARD.h, 0.012, -w + 0.022, yc, zf), box(0.045, BOARD.h, 0.012, w - 0.022, yc, zf));
    const y1 = HOOP.y + 0.02, y2 = y1 + 0.45; F.push(box(0.59, 0.05, 0.012, 0, y1, zf), box(0.59, 0.05, 0.012, 0, y2, zf), box(0.05, 0.5, 0.012, -0.27, (y1 + y2) / 2, zf), box(0.05, 0.5, 0.012, 0.27, (y1 + y2) / 2, zf)); add(mergeGeometries(F), white, false);
    add(mergeGeometries([box(BOARD.w + 0.06, 0.09, 0.07, 0, BOARD.y0 - 0.02, zb), box(0.07, 0.42, 0.07, -w, BOARD.y0 + 0.17, zb), box(0.07, 0.42, 0.07, w, BOARD.y0 + 0.17, zb)]), new THREE.MeshStandardMaterial({ color: 0xc43c10, roughness: 0.7 }));
    const ring = new THREE.TorusGeometry(RIM_R + RIM_TUBE, RIM_TUBE, 12, 48); ring.rotateX(Math.PI / 2); ring.translate(HOOP.x, HOOP.y, HOOP.z);
    add(mergeGeometries([ring, box(0.16, 0.12, 0.02, 0, HOOP.y - 0.05, zb + 0.026), box(0.11, 0.016, 0.16, 0, HOOP.y - 0.012, zb + 0.09)].map(q => q.toNonIndexed())), rimM);
    // shot clock on top of the board
    const c = canvas(256, 128), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; add(box(0.72, 0.4, 0.2, 0, BOARD.y0 + BOARD.h + 0.32, zb - 0.16), steel);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.34), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); face.position.set(0, BOARD.y0 + BOARD.h + 0.32, zb - 0.055); g.add(face);
    if (dir > 0) { this.clock = { c, t, last: '' }; this.setClock('24'); const led = this.led = new THREE.Mesh(mergeGeometries([box(BOARD.w - 0.04, 0.018, 0.01, 0, yc + h - 0.055, zf + 0.004), box(0.018, BOARD.h - 0.06, 0.01, -w + 0.055, yc, zf + 0.004), box(0.018, BOARD.h - 0.06, 0.01, w - 0.055, yc, zf + 0.004)]), new THREE.MeshBasicMaterial({ color: 0x2bff88, toneMapped: false })); led.visible = false; g.add(led); return new Net(g, HOOP.x, HOOP.y - 0.012, HOOP.z); }
    new Net(g, HOOP.x, HOOP.y - 0.012, HOOP.z);
  }
  setClock(s) { const k = this.clock; if (!k || k.last === s) return; k.last = s; const x = k.c.getContext('2d'); x.fillStyle = '#080404'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#ff3b1e'; x.shadowColor = '#ff3b1e'; x.shadowBlur = 14; x.font = '700 128px Teko, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 128, 74); k.t.needsUpdate = true; }
  flashBoard(col) { this.led.material.color.set(col); this.ledT = 1.4; }
  _stands(crowd) {
    const conc = [], seat = [], P = []; const cx = 0, cz = HALF_Z, R = (n => () => (n = (n * 16807) % 2147483647) / 2147483647)(77);
    // four banks: [normal direction, half length, distance from centre to first row]
    for (const [ang, half, d0] of [[0, 12.6, 18.6], [Math.PI, 12.6, 18.6], [Math.PI / 2, 18.6, 12.6], [-Math.PI / 2, 18.6, 12.6]]) {
      const tier = (rows, d, y, run, rise, extra) => { for (let i = 0; i < rows; i++) {
        const L = (half + extra + i * run) * 2, dist = d + i * run, yy = y + i * rise, q = box(L, rise + 0.02, run, 0, yy - rise / 2, dist + run / 2, 0); q.rotateY(ang); q.translate(cx, 0, cz); conc.push(q);
        const s = box(L, 0.42, 0.07, 0, yy + 0.23, dist + run - 0.05); s.rotateY(ang); s.translate(cx, 0, cz); seat.push(s);
        for (let x = -L / 2 + 0.3; x < L / 2 - 0.2; x += 0.6) { const aisle = Math.abs(((x + 60) % 6.2) - 3.1) < 0.42; if (aisle || R() < 0.07) continue; const lx = x + (R() - 0.5) * 0.12, lz = dist + run * 0.5; P.push([cx + lx * Math.cos(ang) + lz * Math.sin(ang), yy, cz - lx * Math.sin(ang) + lz * Math.cos(ang), ang]); }
      } };
      tier(11, d0, 0.55, 0.92, 0.42, 0); tier(11, d0 + 12.2, 6.9, 0.92, 0.62, 12.2);
    }
    const cm = new THREE.Mesh(mergeGeometries(conc), new THREE.MeshStandardMaterial({ color: 0x1a1c26, roughness: 0.95 })), sm = new THREE.Mesh(mergeGeometries(seat), new THREE.MeshStandardMaterial({ color: 0x2c1512, roughness: 0.8 })); this.group.add(cm, sm);
    for (let i = P.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [P[i], P[j]] = [P[j], P[i]]; }
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1.5, 2.25); q.translate(0, 0.62, 0); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv; const n = this.crowdMax = P.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4);
    P.forEach((p, i) => { A.set(p, i * 4); B.set([Math.floor(R() * 16), R(), R(), 0.92 + R() * 0.16], i * 4); }); g.setAttribute('ip', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('ir', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n;
    crowd.minFilter = THREE.LinearMipmapLinearFilter; const m = new THREE.ShaderMaterial({ uniforms: { map: { value: crowd }, time: this.u.time, ex: this.u.ex, fogC: { value: this.scene.fog.color } }, vertexShader: `
      attribute vec4 ip, ir; uniform float time, ex; varying vec2 vU; varying float vL, vF;
      void main(){ float h=ir.y, e=smoothstep(h*.85, h*.85+.12, ex); float beat=time*(1.5+h*1.2)+ir.z*20.; float row = e>.5 ? (fract(beat*.5)>.5?0.:1.) : (ex>.12&&ir.z>.35 ? (fract(beat)>.5?2.:3.) : (fract(time*.07+ir.z)>.93?2.:3.));
        vec3 p=position*vec3(ir.w*(mod(floor(ir.z*8.),2.)>.5?-1.:1.),ir.w,1.); p.x*=1.; float jump = e*abs(sin(beat*3.14))*.22; float sway=sin(time*.9+ir.z*30.)*.02; p.x+=sway*p.y; p.y+=jump-(1.-e)*.30; float a=ip.w+3.14159265; float c=cos(a), s=sin(a);
        vec4 w=vec4(p.x*c+p.z*s+ip.x, p.y+ip.y, -p.x*s+p.z*c+ip.z, 1.); vec4 mv=viewMatrix*w; gl_Position=projectionMatrix*mv; vU=vec2((ir.x+uv.x)/16., (row+uv.y)/4.); vF=clamp((-mv.z-24.)/56.,0.,1.); vL=mix(.40,.09,smoothstep(.5,14.,ip.y))*(.75+.5*ir.z); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 fogC; uniform float ex; varying vec2 vU; varying float vL, vF; void main(){ vec4 t=texture2D(map,vU,-.6); if(t.a<.42) discard; vec3 c=mix(vec3(dot(t.rgb,vec3(.3,.59,.11))),t.rgb,.78)*vL*(1.+ex*.35)*vec3(.94,.97,1.08); gl_FragColor=vec4(mix(c,fogC,vF*.9),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`, side: THREE.DoubleSide });
    this.crowd = new THREE.Mesh(g, m); this.crowd.frustumCulled = false; this.group.add(this.crowd);
  }
  setCrowd(f) { this.crowd.geometry.instanceCount = Math.floor(this.crowdMax * f); }
  _boards() {
    // LED ribbons: one long texture scrolled round the bowl
    const mk = (w, h, draw) => { const c = canvas(w, h); draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
    const words = (bg, L, fs) => (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); bg.forEach((c, i) => g.addColorStop(i / (bg.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'center'; x.font = `700 ${fs}px Teko, sans-serif`; L.forEach(([s, c], i) => { x.fillStyle = c; x.fillText(s, w * (i + 0.5) / L.length, h * 0.56); }); };
    this.ribbonA = mk(2048, 64, words(['#7a1b04', '#d9480f', '#7a1b04'], [['SKYHOOPS', '#fff'], ['MAKE SOME NOISE', '#ffd98a'], ['BASKET-R', '#fff'], ['LET\'S GO!', '#ffd98a']], 62)); this.ribbonB = mk(2048, 128, words(['#0b1b48', '#1b3f9c', '#0b1b48'], [['SKYHOOPS', '#fff'], ['BASKET-R LEAGUE', '#ff9a56'], ['SHOOT YOUR SHOT', '#fff']], 88)); this.ribbonHot = mk(2048, 64, words(['#ff2a00', '#ffc400', '#ff2a00'], [['ON FIRE', '#fff'], ['ON FIRE', '#200'], ['ON FIRE', '#fff'], ['ON FIRE', '#200'], ['ON FIRE', '#fff']], 62));
    const strip = (t, hx, hz, y, h, k, dim) => { const m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(dim, dim, dim) }), G = []; for (const [a, half, d] of [[0, hx, hz], [Math.PI, hx, hz], [Math.PI / 2, hz, hx], [-Math.PI / 2, hz, hx]]) { const g = new THREE.PlaneGeometry(half * 2, h); g.attributes.uv.array.forEach((v, i, A) => { if (i % 2 === 0) A[i] = v * half * 2 / k; }); g.rotateY(Math.PI); g.translate(0, y, d); g.rotateY(a); g.translate(0, 0, HALF_Z); G.push(g); } const q = new THREE.Mesh(mergeGeometries(G), m); this.group.add(q); return q; };
    this.stripUp = strip(this.ribbonA, 24.55, 30.6, 6.35, 0.72, 22, 0.85); this.stripLow = strip(this.ribbonB, 11.9, 17.6, 0.52, 0.84, 13.5, 0.62);
    // big screen above the far stand, plus a centre-hung cube
    const c = canvas(384, 192), t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; this.screen = { c, t }; const sm = new THREE.MeshBasicMaterial({ map: t }), fr = new THREE.MeshStandardMaterial({ color: 0x101218, roughness: 0.5, metalness: 0.5 });
    const scr = (x, y, z, ry, w) => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, w / 2 + 0.5, 0.4), fr), f = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2), sm); f.position.z = 0.22; g.add(b, f); g.position.set(x, y, z); g.rotation.y = ry; this.group.add(g); };
    scr(0, 15.2, -22, 0, 13); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; scr(Math.sin(a) * 2.6, 9.6, HALF_Z + Math.cos(a) * 2.6, a, 4.9); }
  }
  setScreen(d) { // {title, a:{name,score,img}, b?, sub}
    const { c, t } = this.screen, x = c.getContext('2d'), W = 768, H = 384; x.setTransform(0.5, 0, 0, 0.5, 0, 0); const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0d1533'); g.addColorStop(1, d.hot ? '#8a1c00' : '#25124a'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.textBaseline = 'middle';
    const face = (p, X, al) => { if (!p) return; x.fillStyle = p.color; x.globalAlpha = 0.28; x.fillRect(X, 74, 236, 236); x.globalAlpha = 1; if (p.img && p.img.complete) x.drawImage(p.img, X, 74, 236, 236); x.fillStyle = '#fff'; x.font = '700 58px Teko, sans-serif'; x.textAlign = 'center'; x.fillText(p.name.toUpperCase(), X + 118, 346); };
    x.fillStyle = '#ff8a3c'; x.font = '700 50px Teko, sans-serif'; x.textAlign = 'center'; x.fillText(d.title, W / 2, 40); face(d.a, 30); if (d.b) face(d.b, W - 266);
    x.fillStyle = '#fff'; x.textAlign = 'center'; if (d.b) { x.font = '700 120px Teko, sans-serif'; x.fillText(`${d.a.score}`, W / 2 - 62, 190); x.fillText(`${d.b.score}`, W / 2 + 62, 190); x.font = '700 60px Teko, sans-serif'; x.fillText('-', W / 2, 186); } else { x.font = '700 210px Teko, sans-serif'; x.fillText(`${d.a.score}`, 520, 196); } x.fillStyle = '#ffd98a'; x.font = '700 48px Teko, sans-serif'; x.fillText(d.sub, d.b ? W / 2 : 520, d.b ? 282 : 318); t.needsUpdate = true;
  }
  _rig() {
    const lampG = [], tr = [], sp = []; for (const x of [-10, -3.6, 3.6, 10]) { tr.push(box(0.35, 0.35, 44, x, 15.2, HALF_Z)); for (let z = -12; z <= 26; z += 4.2) { lampG.push(box(0.75, 0.16, 0.42, x, 14.92, z)); sp.push(x, 14.7, z); } } for (const z of [-12, 0, 14, 27]) tr.push(box(30, 0.3, 0.3, 0, 15.5, z));
    this.group.add(new THREE.Mesh(mergeGeometries(tr), new THREE.MeshStandardMaterial({ color: 0x15171e, roughness: 0.8 })), new THREE.Mesh(mergeGeometries(lampG), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.9, 2.7) })));
    const c = canvas(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 32); g.addColorStop(0, 'rgba(255,246,228,1)'); g.addColorStop(0.18, 'rgba(255,238,210,.5)'); g.addColorStop(1, 'rgba(255,230,200,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); this.glowTex = new THREE.CanvasTexture(c);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); this.glows = new THREE.Points(pg, new THREE.PointsMaterial({ map: this.glowTex, size: 3.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.75, fog: false })); this.group.add(this.glows);
  }
  // the arena and the playground share one set of lights
  show(on) {
    this.group.visible = on; this.sx = undefined; if (!on) return; const s = this.scene; s.background = this.bg || (this.bg = new THREE.Color(0x07080d)); s.fog = this.fog || (this.fog = s.fog); s.environment = this.env || (this.env = s.environment); s.environmentIntensity = 0.42;
    this.kd = [4.5, 14, 3.5]; this.key.color.set(0xfff3e0); this.key.intensity = 2.5; this.hemi.color.set(0xe8eeff); this.hemi.groundColor.set(0x9a6a3c); this.hemi.intensity = 0.55; this.fill.intensity = 1.15; this.fill.color.set(0xdfe8ff); this.back.intensity = 0.9;
  }
  _party() { // confetti cannon and camera flashes
    const n = 260, g = new THREE.PlaneGeometry(0.075, 0.05), m = this.conf = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n); m.frustumCulled = false; m.visible = false; const C = [0xff7a2f, 0xffd24a, 0xffffff, 0x3f7dff, 0x2bd97c, 0xff4d6a], c = new THREE.Color(); for (let i = 0; i < n; i++) m.setColorAt(i, c.set(C[i % C.length])); this.cp = Array.from({ length: n }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), a: new THREE.Euler(), w: 0, l: 0 })); this.scene.add(m);
    const k = 46, p = new Float32Array(k * 3); this.fl = new Float32Array(k); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(k * 3), 3)); this.flash = new THREE.Points(q, new THREE.PointsMaterial({ map: this.glowTex, size: 1.5, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.flash.frustumCulled = false; this.flash.visible = false; this.group.add(this.flash);
  }
  confetti(x, z) { for (const o of this.cp) { const a = Math.random() * 6.28, s = 0.4 + Math.random() * 3.4; o.p.set(x + Math.cos(a) * s, 4.2 + Math.random() * 3.2, z + Math.sin(a) * s); o.v.set((Math.random() - 0.5) * 1.2, -0.7 - Math.random() * 0.8, (Math.random() - 0.5) * 1.2); o.a.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); o.w = 2 + Math.random() * 7; o.l = 5 + Math.random() * 1.5; } this.conf.visible = true; }
  party(dt) {
    if (this.conf.visible) { const M = _M, Qn = _Q, S = _S; let any = false; this.cp.forEach((o, i) => { if (o.l > 0) { any = true; o.l -= dt; if (o.p.y > 0.015) { o.p.addScaledVector(o.v, dt); o.p.x += Math.sin(o.l * 3 + i) * 0.5 * dt; o.a.x += o.w * dt; o.a.y += o.w * 0.6 * dt; } else { o.p.y = 0.012; o.a.set(-Math.PI / 2, 0, o.a.z); } } const s = Math.max(0, Math.min(1, o.l * 1.4)); M.compose(o.p, Qn.setFromEuler(o.a), S.set(s, s, s)); this.conf.setMatrixAt(i, M); }); this.conf.instanceMatrix.needsUpdate = true; this.conf.visible = any; }
    const on = this.excite > 0.45 && this.group.visible; if (on || this.flash.visible) { const P = this.flash.geometry.attributes.position, C = this.flash.geometry.attributes.color; let any = false; for (let i = 0; i < this.fl.length; i++) { if (this.fl[i] <= 0 && on && Math.random() < dt * 1.6) { this.fl[i] = 1; const a = Math.random() * 6.28, r = 17 + Math.random() * 9; P.setXYZ(i, Math.cos(a) * r * 0.86, 1.6 + (r - 17) * 0.48 + Math.random(), HALF_Z + Math.sin(a) * r * 1.3); } const f = this.fl[i] = Math.max(0, this.fl[i] - dt * 9); if (f > 0) any = true; C.setXYZ(i, f * 1.6, f * 1.7, f * 1.9); } P.needsUpdate = C.needsUpdate = true; this.flash.visible = any || on; }
  }
  cheer(v) { this.exciteT = Math.max(this.exciteT, v); }
  update(dt, ball) {
    this.party(dt); if (!this.group.visible) { this.excite *= 1 - dt; return; }
    this.time += dt; this.u.time.value = this.time; this.exciteT = Math.max(this.base0 || 0.04, this.exciteT - dt * 0.33); this.excite += (this.exciteT - this.excite) * (1 - Math.exp(-dt * (this.exciteT > this.excite ? 9 : 2.5))); this.u.ex.value = this.excite;
    this.ribbonA.offset.x = this.ribbonHot.offset.x = this.time * 0.03; this.ribbonB.offset.x = -this.time * 0.02; this.net.update(dt, ball);
    if (this.ledT > 0) { this.ledT -= dt; this.led.visible = this.ledT > 0 && (this.ledT * 9 % 1) > 0.25; }
  }
  setHot(h) { if (this.hot === h) return; this.hot = h; this.base0 = h ? 0.3 : 0.04; this.stripUp.material.map = h ? this.ribbonHot : this.ribbonA; }
}
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _S = new THREE.Vector3();
