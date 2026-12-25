// The living valley of the Canyon of Wonders: lakes in the ground's natural hollows, herds of long-necked
// dinosaurs drinking along their shores, and plants that light up where the flock has just passed.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_TEX as NOISE, ATMOS, SHADOW, LIT, TRAIL } from './glsl.js';
import { groundAt, waterMask, RIVERS, AT, ROUTE_LENGTH } from './world.js';
import { loadTex, stamped } from './teximg.js';

const V3 = THREE.Vector3, sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ lakes: [a point in the hollow, water level]
const SEEDS = [[-3680, -3520, 384], [-2088, -2320, 236], [-3368, -1936, 311.2], [-3216, -2168, 311], [-3912, -400, 358.3], [-3728, 992, 353], [-3848, 1896, 262], [-2904, 2584, 367.6], [2256, -3560, 488], [1704, -3520, 569]];
const CELL = 8, CLIP = 900;
export class Lakes {
  constructor(scene, uniforms) {
    this.cells = new Map(); this.list = []; const P = [], D = [], I = [];
    for (const [sx, sz, lv] of SEEDS) {
      const seen = new Set(), i0 = Math.round(sx / CELL), j0 = Math.round(sz / CELL), Q = [[i0, j0]], wet = []; seen.add(i0 + ',' + j0);
      while (Q.length) { const [i, j] = Q.pop(), x = i * CELL, z = j * CELL; if (groundAt(x, z) >= lv || waterMask(x, z) || Math.hypot(x - sx, z - sz) > CLIP) continue; wet.push([i, j]); this.cells.set(i * 4096 + j, lv);
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (i + a) + ',' + (j + b); if (!seen.has(k)) { seen.add(k); Q.push([i + a, j + b]); } } }
      if (wet.length < 40) continue;
      // squares over the wet cells and one ring more, so the shoreline is where the ground really meets the water
      const V = new Map(), vert = (i, j) => { const k = i + ',' + j; let v = V.get(k); if (v === undefined) { v = P.length / 3; V.set(k, v); P.push(i * CELL, lv, j * CELL); D.push(lv - groundAt(i * CELL, j * CELL)); } return v; }, done = new Set();
      for (const [i, j] of wet) for (let a = -2; a <= 1; a++) for (let b = -2; b <= 1; b++) { const k = (i + a) + ',' + (j + b); if (done.has(k)) continue; done.add(k); const p = vert(i + a, j + b), q = vert(i + a + 1, j + b), r = vert(i + a + 1, j + b + 1), s = vert(i + a, j + b + 1); I.push(p, s, q, q, s, r); }
      this.list.push({ lv, wet, x: sx, z: sz });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I);
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...uniforms }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'attribute float aD; varying float vD; varying vec3 vW; void main(){ vD = aD; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        ${SHADOW}
        ${LIT}
        uniform vec3 uPhotoLight; varying float vD; varying vec3 vW;
        float rip(vec2 p){ return vnoise(p * 0.05 + uTime * vec2(0.10, 0.06)) * 0.5 + vnoise(p * 0.13 - uTime * vec2(0.09, 0.15)) * 0.3 + vnoise(p * 0.41 + uTime * vec2(0.3, -0.2)) * 0.2; }
        void main(){
          if (vD < -1.5) discard; vec3 e = cameraPosition - vW, v = normalize(e); float dist = length(e), k = 1.0 / (1.0 + dist * 0.0022), h = rip(vW.xz), hx = rip(vW.xz + vec2(1.2, 0.0)), hz = rip(vW.xz + vec2(0.0, 1.2));
          vec3 n = normalize(vec3((h - hx) * 0.55 * k, 1.0, (h - hz) * 0.55 * k)), r = reflect(-v, n); r.y = abs(r.y);
          float f = 0.05 + 0.95 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.6), wood = smoothstep(0.24, 0.05, r.y + 0.09 * (vnoise(r.xz / (r.y + 0.12) * 2.4) - 0.5));
          vec3 sky = mix(uHaze * 1.35 + uGold * (0.4 + 2.4 * pow(max(dot(normalize(vec3(r.x, 0.0, r.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 3.0)), uSkyColor * 1.5, smoothstep(0.0, 0.55, r.y)); sky = mix(sky, uHaze * vec3(0.32, 0.38, 0.24) + uGold * 0.1, wood * 0.6);
          float deep = clamp(vD / 2.6, 0.0, 1.0), sh = sunShadow(vW, 0.001); vec3 light = uSkyColor * 1.3 + uSunColor * 0.5 * sh, body = mix(vec3(0.07, 0.115, 0.07), vec3(0.008, 0.045, 0.05), deep) * light;
          vec3 c = mix(body, sky, f) + uSunColor * sh * (pow(max(dot(r, uSunDir), 0.0), 380.0) * 7.0 + pow(max(dot(r, uSunDir), 0.0), 40.0) * 0.22);
          float edge = smoothstep(1.1, 0.15, vD + 0.5 * (vnoise(vW.xz * 0.22 + uTime * 0.12) - 0.5)) * smoothstep(0.35, 0.7, vnoise(vW.xz * 0.5 - uTime * 0.2)); c += edge * 0.16 * light;
          { float sw = smoothstep(0.52, 0.78, vnoise(vW.xz * 0.16 + uTime * vec2(0.12, -0.09)) * 0.6 + vnoise(vW.xz * 0.47 - uTime * 0.17) * 0.4) * smoothstep(4.5, 0.3, vD); if (sw > 0.01 && uGlowK > 0.3) c += vec3(0.03, 0.34, 0.42) * sw * lit(vW, 0.3) * (uGlowK - 0.3); }
          gl_FragColor = vec4(applyHaze(c, vW), clamp(smoothstep(-0.35, 0.9, vD) * mix(0.66, 0.98, max(deep, f)) + edge * 0.1, 0.0, 1.0));
        }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.renderOrder = 1; this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  // the water level here, or -1e9
  at(x, z) { const v = this.cells.get(Math.round(x / CELL) * 4096 + Math.round(z / CELL)); return v === undefined ? -1e9 : v; }
  near(x, z) { return this.at(x, z) > -1e8 || this.at(x + 9, z) > -1e8 || this.at(x - 9, z) > -1e8 || this.at(x, z + 9) > -1e8 || this.at(x, z - 9) > -1e8; }
}

// ------------------------------------------------------------------ a long-necked dinosaur, 100 m from nose to tail
// (as large beside your bird as the old flyers are). nose at -z, feet at y 0; aN: how far along the neck, 0…1
const SPINE = [[60, 17, 0.35], [52, 16.2, 0.8], [42, 16, 1.5], [32, 17.2, 2.6], [23, 19.5, 4.4], [15, 21.8, 7.0, 8.0], [7, 23, 8.6, 10], [-1, 23.6, 9.2, 10.6], [-9, 24.4, 8.6, 9.8], [-15.5, 26.4, 6.6, 7.6], [-21, 29.6, 4.6, 5.4], [-26.5, 34, 3.4, 4.0], [-31.5, 39.4, 2.8, 3.2], [-35.8, 45.4, 2.4, 2.7], [-39.4, 51.6, 2.1, 2.35], [-42.4, 57, 1.95, 2.1], [-45, 60.2, 2.1, 2.2], [-48.2, 61.2, 2.35, 2.1], [-51.4, 60.4, 2.0, 1.55], [-54.4, 59, 1.7, 1.1], [-56, 58.2, 0.9, 0.55]];
// skin stretched over rings [z, y, half breadth, half height] along a spine
const loft = (S, seg, sub, along) => {
    const P = [], I = [], U = [], T = []; let rows = 0, run = 0, last = null; const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), n = S.length;
    const at = (u) => { const i = Math.min(n - 2, Math.floor(u)), t = u - i, a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(n - 1, i + 2)]; return [0, 1, 2, 3].map((k) => cr(a[k] ?? a[2], b[k] ?? b[2], c[k] ?? c[2], d[k] ?? d[2], t)); };
    for (let r = 0; r <= (n - 1) * sub; r++) { const u = r / sub, [z, y, rx, ry] = at(Math.min(u, n - 1.0001)), q = at(Math.min(u + 0.02, n - 1.0001)), p = at(Math.max(0, u - 0.02)), tz = q[0] - p[0], ty = q[1] - p[1], L = Math.hypot(tz, ty) || 1, uy = -tz / L, uz = ty / L; if (last) run += Math.hypot(z - last[0], y - last[1]); last = [z, y];
      for (let k = 0; k <= seg; k++) { const a = k / seg * 6.28318, c = Math.sin(a), s = -Math.cos(a), belly = s < 0 ? 1 : 0.94; P.push(c * Math.max(0.05, rx), y + s * uy * ry * belly, z + s * uz * ry * belly); U.push(k / seg * 3, run / 14); T.push(along ? along(r / ((n - 1) * sub)) : 0); } rows++; }
    for (let r = 0; r < rows - 1; r++) for (let k = 0; k < seg; k++) { const a = r * (seg + 1) + k, b = a + seg + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); g.userData.t = T; return g;
  };
function sauropod() {
  const parts = [], K = (g, f) => { const P = g.attributes.position, n = P.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = f(P.getX(i), P.getY(i), P.getZ(i)); a[i * 2] = q[0]; a[i * 2 + 1] = q[1]; } g.setAttribute('aN', new THREE.BufferAttribute(a, 2)); return g; };
  const body = loft(SPINE, 18, 3), nk = (z) => Math.max(0, Math.min(1, (-z - 15) / 29)); parts.push(K(body, (x, y, z) => [nk(z), 0]).toNonIndexed());
  for (const s of [1, -1]) for (const [z, y, r, f] of [[11, 22, 4.6, 0.9], [-9, 23, 3.9, 1]]) {      // legs like pillars, elbows and knees just showing
    const g = new THREE.CylinderGeometry(1, 1, 1, 12, 8), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const t = 0.5 - P.getY(i), w = r * (t < 0.55 ? 1 - 0.55 * t : 0.7 - 0.12 * Math.sin((t - 0.55) * 5)) * (t > 0.93 ? 1.22 : 1); P.setXYZ(i, s * (5.6 - 0.4 * t) + P.getX(i) * w * 0.86, y - t * (y + 5), z + P.getZ(i) * w + Math.sin(t * 3.4) * 1.6 * (z > 0 ? -1 : 1)); }
    g.computeVertexNormals(); parts.push(K(g, () => [0, 1]).toNonIndexed());
  }
  for (const s of [1, -1]) { const g = new THREE.SphereGeometry(0.42, 8, 6); g.translate(s * 2.05, 61.9, -48.6); parts.push(K(g, () => [1, 2]).toNonIndexed()); }
  return mergeGeometries(parts.map((g) => { const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'aN']) o.setAttribute(k, g.attributes[k]); return o; }));
}

export class Herds {
  constructor(scene, uniforms, base, lakes) {
    this.scene = scene; this.herds = []; const geo = sauropod(), r = rng(77);
    const skin = { value: loadTex(stamped(`${base}textures/skin.jpg`), { neutral: [110, 128, 128], flipY: false, wrap: true, aniso: 4 }) };
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...uniforms, tSkin: skin },
      vertexShader: /* glsl */ `attribute vec2 aN; attribute vec4 iP, iQ; attribute vec3 iN; uniform float uTime; varying vec3 vW, vN, vO; varying vec2 vU; varying vec3 vK;
        void rx(inout vec3 p, inout vec3 n, vec3 o, float a){ float c = cos(a), s = sin(a); vec2 d = p.yz - o.yz; p.yz = o.yz + vec2(d.x * c - d.y * s, d.x * s + d.y * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }
        void ry(inout vec3 p, inout vec3 n, vec3 o, float a){ float c = cos(a), s = sin(a); vec2 d = p.xz - o.xz; p.xz = o.xz + vec2(d.x * c - d.y * s, d.x * s + d.y * c); n.xz = vec2(n.x * c - n.z * s, n.x * s + n.z * c); }
        void main(){
          vec3 p = position, n = normal; vO = p; float t = aN.x, sd = iQ.y * 40.0;
          // the neck bends at six joints, worked from the head down to the shoulders; low to drink, high to look about
          #define J(Z, Y, A, DN, SIDE) { float w = smoothstep(A - 0.09, A + 0.09, t); if (w > 0.0) { rx(p, n, vec3(0.0, Y, Z), w * (iN.x * DN + 0.03 * sin(uTime * 0.6 + sd + A * 4.0))); ry(p, n, vec3(0.0, Y, Z), w * (iN.y * SIDE + 0.035 * sin(uTime * 0.37 + sd * 1.7 + A * 3.0))); } }
          J(-44.0, 59.5, 0.96, -0.8, 0.25)
          J(-39.4, 51.6, 0.82, 0.12, 0.2)
          J(-33.5, 42.2, 0.62, 0.3, 0.2)
          J(-27.5, 35.0, 0.42, 0.5, 0.2)
          J(-21.5, 30.0, 0.24, 0.62, 0.18)
          J(-15.0, 26.0, 0.09, 0.55, 0.12)
          float tl = max(0.0, position.z - 16.0); p.x += tl * tl * 0.0055 * sin(uTime * 0.7 + sd - tl * 0.05) * (0.7 + 0.5 * iQ.w); p.y += tl * tl * 0.0016 * sin(uTime * 0.43 + sd * 1.3 - tl * 0.04);
          p.y += 0.16 * sin(uTime * 0.9 + sd) * step(aN.y, 0.5) * (1.0 - t);                                 // breathing
          if (aN.y > 0.5 && aN.y < 1.5) { float lg = sign(position.x) * sign(position.z - 1.0), k = clamp((24.0 - position.y) / 24.0, 0.0, 1.0); p.z += lg * k * (iQ.z * 5.0); }      // feet planted a step apart
          float c = cos(iQ.x), s = sin(iQ.x); vec3 q = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c) * iP.w; vW = iP.xyz + q; vN = vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c); vU = uv; vK = vec3(aN, iQ.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        ${SHADOW}
        uniform vec3 uPhotoLight; uniform sampler2D tSkin; varying vec3 vW, vN, vO; varying vec2 vU; varying vec3 vK;
        void main(){
          vec3 n = normalize(vN), v = normalize(cameraPosition - vW); vec3 s1 = texture2D(tSkin, vU).rgb, s2 = texture2D(tSkin, vU * 3.7 + 0.3).rgb; float sc = s1.r * 0.6 + s2.r * 0.4;
          vec3 dx = dFdx(vW), dy = dFdy(vW); float hx = dFdx(sc), hy = dFdy(sc); vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 nb = abs(det) * n - sign(det) * (hx * r1 + hy * r2) * 0.9; if (dot(nb, nb) > 1e-12) n = normalize(mix(n, normalize(nb), exp(-length(cameraPosition - vW) / 420.0)));
          float back = smoothstep(-0.25, 0.75, normalize(vN).y), m = vnoise(vO.zy * vec2(0.16, 0.1) + vK.z * 30.0), stripe = smoothstep(0.45, 0.7, vnoise(vec2(vO.z * 0.42 + vO.y * 0.2, vK.z * 50.0)) * 0.75 + 0.3 * vnoise(vO.zy * 0.6));
          vec3 hide = mix(vec3(0.30, 0.25, 0.175), vec3(0.135, 0.13, 0.095), back); hide = mix(hide, vec3(0.075, 0.07, 0.05), stripe * 0.6 * back); hide = mix(hide, vec3(0.16, 0.17, 0.09), 0.35 * smoothstep(0.55, 0.8, m) * back); hide *= mix(vec3(1.05, 0.94, 0.82), vec3(0.88, 1.0, 1.0), vK.z) * (0.62 + 0.68 * sc);
          hide = mix(hide, vec3(0.19, 0.1, 0.055), 0.5 * smoothstep(0.55, 0.95, vK.x) * (0.4 + sc)); if (vK.y > 1.5) hide = vec3(0.02);
          float wet = vK.y > 0.5 && vK.y < 1.5 ? smoothstep(6.0, 1.0, vO.y) : 0.0; hide *= 1.0 - 0.45 * wet;
          float sh = sunShadow(vW + normalize(vN) * 4.0, 0.0012), nl = dot(n, uSunDir), w = clamp((nl + 0.12) / 1.12, 0.0, 1.0), ao = 0.55 + 0.45 * smoothstep(-0.8, 0.5, n.y); float under = vK.y < 0.5 ? 1.0 : smoothstep(26.0, 10.0, vO.y) * 0.4 + 0.6;
          vec3 light = (mix(uHaze * vec3(0.6, 0.6, 0.5) + uGold * 0.35, uSkyColor * 1.6, 0.5 + 0.5 * n.y)) * ao * under + uSunColor * sh * 0.95 * w; vec3 c = hide * light;
          float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0); c += (uSunColor * sh * (0.08 + 0.2 * pow(max(dot(-v, uSunDir), 0.0), 2.0)) + uSkyColor * 0.12) * rim * rim * 0.6 * (0.4 + sc) + uSunColor * sh * pow(max(dot(reflect(-uSunDir, n), v), 0.0), 18.0) * 0.07 * (0.4 + wet * 2.0);
          gl_FragColor = vec4(applyHaze(c * (uPhotoLight.g / 1.55), vW), 1.0);
        }` });
    // ---- shores to drink at: dry, gentle ground with water the length of a neck in front
    const lvAt = (x, z) => { const l = lakes.at(x, z); if (l > -1e8) return l; const m = waterMask(x, z); return m ? groundAt(x, z) : -1e9; };
    const herd = (cx, cz, R, n) => {
      const L = []; for (let t = 0; t < 9000 && L.length < n; t++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (lvAt(x, z) > -1e8) continue; const sc = L.length > n * 0.7 ? 0.42 + r() * 0.16 : 0.86 + r() * 0.3, y = groundAt(x, z);
        const h = r() * 6.283, fx = Math.sin(h), fz = -Math.cos(h), wl = lvAt(x + fx * 48 * sc, z + fz * 48 * sc); if (wl < -1e8 || y - wl > 9 * sc || lvAt(x + fx * 12 * sc, z + fz * 12 * sc) > -1e8 && r() < 0.7) continue;
        if (Math.abs(groundAt(x - fx * 22 * sc, z - fz * 22 * sc) - y) > 7 * sc || Math.abs(groundAt(x - fz * 14 * sc, z + fx * 14 * sc) - y) > 5 * sc || Math.abs(groundAt(x + fz * 14 * sc, z - fx * 14 * sc) - y) > 5 * sc) continue;
        if (L.some((q) => Math.hypot(q.x - x, q.z - z) < 34 * (q.sc + sc))) continue;
        L.push({ x, y: Math.min(y, groundAt(x + fx * 9 * sc, z + fz * 9 * sc), groundAt(x - fx * 11 * sc, z - fz * 11 * sc)), z, sc, h, sd: r(), dn: r() < 0.6 ? 1 : 0, turn: 0, down: 1, side: 0, next: 3 + r() * 20, low: (y - wl) / sc });
      }
      if (!L.length) return; const N = L.length, g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv', 'aN']) g.setAttribute(k, geo.attributes[k]);
      const iP = new Float32Array(N * 4), iQ = new Float32Array(N * 4), iN = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), c = new V3(); L.forEach((q, i) => { iP.set([q.x, q.y, q.z, q.sc], i * 4); iQ.set([q.h, q.sd, r() - 0.5, r()], i * 4); c.x += q.x / N; c.y += q.y / N; c.z += q.z / N; });
      g.setAttribute('iP', new THREE.InstancedBufferAttribute(iP, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(iQ, 4)); g.setAttribute('iN', iN); g.instanceCount = N;
      const m = new THREE.Mesh(g, this.mat); m.frustumCulled = true; g.boundingSphere = new THREE.Sphere(c, Math.max(...L.map((q) => Math.hypot(q.x - c.x, q.z - c.z))) + 90); scene.add(m); this.herds.push({ L, m, iN, c, call: 4 + r() * 6, seen: false });
    };
    herd(-420, 1080, 260, 5); herd(180, 880, 260, 6); for (const [i, cx, cz, R, n] of [[2, -3368, -1936, 260, 8], [3, -3216, -2168, 200, 4], [4, -3912, -400, 150, 5], [5, -3760, 760, 420, 9], [5, -3700, 1150, 380, 6], [7, -2904, 2584, 190, 6], [1, -2350, -2350, 500, 6]]) if (lakes.list.length > i) herd(cx, cz, R, n);
    this.count = this.herds.reduce((s, h) => s + h.L.length, 0);
  }
  // a low, hollow call that carries across the valley
  _call(audio, d, pan) {
    const ctx = audio && audio.ctx; if (!ctx || audio.muted) return; const t = ctx.currentTime + 0.02, g = ctx.createGain(), lp = ctx.createBiquadFilter(), f0 = 62 + Math.random() * 34, len = 2.2 + Math.random() * 1.6; lp.type = 'lowpass'; lp.frequency.value = 900 * Math.exp(-d / 1400) + 180; lp.Q.value = 2.2;
    const v = 0.32 * Math.min(1, 260 / Math.max(120, d)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.5); g.gain.setValueAtTime(v, t + len * 0.55); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    for (const [m, w, a] of [[1, 'sawtooth', 0.5], [1.503, 'triangle', 0.35], [2.01, 'sine', 0.3]]) { const o = ctx.createOscillator(), k = ctx.createGain(), vb = ctx.createOscillator(), vg = ctx.createGain(); k.gain.value = a; o.type = w; o.frequency.setValueAtTime(f0 * m * 0.82, t); o.frequency.linearRampToValueAtTime(f0 * m * 1.12, t + len * 0.35); o.frequency.exponentialRampToValueAtTime(f0 * m * 0.7, t + len); vb.frequency.value = 5.2; vg.gain.value = f0 * m * 0.018; vb.connect(vg).connect(o.frequency); o.connect(k).connect(lp); o.start(t); vb.start(t); o.stop(t + len + 0.1); vb.stop(t + len + 0.1); }
    lp.connect(g); if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p).connect(audio.fx); } else g.connect(audio.fx);
  }
  update(dt, A, cam, audio) {
    let news = null;
    for (const H of this.herds) {
      const d = Math.hypot(H.c.x - A.pos.x, H.c.z - A.pos.z); H.m.visible = Math.hypot(H.c.x - cam.position.x, H.c.z - cam.position.z) < 3000; if (d > 1500) continue;
      if (d < 700 && !H.seen) { H.seen = true; news = 'A herd at the water'; }
      H.L.forEach((q, i) => {
        const dx = A.pos.x - q.x, dz = A.pos.z - q.z, dd = Math.hypot(dx, dz, (A.pos.y - q.y) * 0.6), look = Math.max(0, Math.min(1, (620 - dd) / 170)) * (q.sd > 0.12 ? 1 : 0); q.next -= dt; if (q.next < 0) { q.next = 6 + Math.random() * 22; q.dn = Math.random() < 0.62 ? 1 : Math.random() * 0.4; q.gaze = (Math.random() - 0.5) * 1.6; }
        // seeing you, one after another they lift their heads and turn them after you
        let a = Math.atan2(dx, -dz) - q.h; a = Math.atan2(Math.sin(a), Math.cos(a)); a = Math.max(-1.5, Math.min(1.5, a)); const dn = q.dn * (1 - look), sd = look * a + (1 - look) * (1 - dn) * (q.gaze || 0), sp = dt * (0.55 + 0.6 * q.sd);
        q.down += (dn - q.down) * Math.min(1, sp * 1.5); q.side += (sd - q.side) * Math.min(1, sp * 2); const reach = q.down * Math.min(1.05, 0.79 + Math.max(0, q.low) * 0.0165); H.iN.setXYZ(i, -reach, q.side, 0);
      }); H.iN.needsUpdate = true;
      H.call -= dt; if (H.call < 0 && d < 1300) { H.call = 7 + Math.random() * 12; const dx = H.c.x - cam.position.x, dz = H.c.z - cam.position.z, e = cam.matrixWorld.elements; this._call(audio, d, (dx * e[0] + dz * e[2]) / Math.max(200, d)); }
    }
    return news;
  }
}

// ------------------------------------------------------------------ Tyrannosaurus: 66 m from nose to tail, nose at -z,
// feet at y 0. aN: part (0 body, 1 and 2 legs, 3 lower jaw, 4 inside of the mouth, 5 tooth, 6 eye, 7 claw), how far
// along the neck (0…1), 1 if it moves with the lower jaw
// Tyrannosaurus: one continuous skin sculpted by tools/creatures/trex.py, unpacked here (see pack() there)
async function tyrannosaur(url) {
  const J = await (await fetch(stamped(url))).json(), raw = Uint8Array.from(atob(J.d), (c) => c.charCodeAt(0)), B = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const n = J.v, m = J.f * 3, pos = new Float32Array(n * 3), aN = new Float32Array(n * 3); let o = 0;
  for (let i = 0; i < 3; i++) { let v = 0; for (let k = 0; k < n; k++) { const z = B[o + k] | (B[o + n + k] << 8); v += z & 1 ? -((z + 1) >> 1) : z >> 1; pos[k * 3 + i] = J.o[i] + v * J.s; } o += n * 2; }
  for (let i = 0; i < 3; i++) { for (let k = 0; k < n; k++) aN[k * 3 + i] = i < 2 ? B[o + k] / 255 : B[o + k]; o += n; }
  const I = new Uint32Array(m); let hw = 0; for (let k = 0; k < m; k++) { const c = B[o + k] | (B[o + m + k] << 8); I[k] = c ? hw - c : hw++; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(aN, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeVertexNormals(); return g;
}
// where they walk: open, gentle ground a little off the route. Found before the trees are planted, which keep clear of it
export function rexSites(lakes) {
  const out = [], r = rng(515); for (const s of [2700, 9300, 16800, 20600, 22400]) {
    let best = null; for (let k = 0; k < 500; k++) { const c = AT(s + (r() - 0.5) * 1100), a = r() * 6.283, d = 130 + r() * 210, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (waterMask(x, z) || lakes.near(x, z)) continue; const g = groundAt(x, z); let bad = Math.abs(c.y !== undefined ? 0 : 0); for (let q = 0; q < 10; q++) for (const R of [30, 65]) { const X = x + Math.cos(q * 0.628) * R, Z = z + Math.sin(q * 0.628) * R; if (waterMask(X, Z) || lakes.near(X, Z)) bad += 30; bad += Math.pow(Math.abs(groundAt(X, Z) - g) / R * 2.4, 2); } bad += Math.abs(d - 200) * 0.006; if (!best || bad < best.bad) best = { bad, x, z, R: 78 }; }
    if (best && best.bad < 26) out.push(best);
  } return out;
}
export class Tyrants {
  constructor(scene, uniforms, base, sites) {
    const skin = { value: loadTex(stamped(`${base}textures/skin.jpg`), { neutral: [110, 128, 128], flipY: false, wrap: true, aniso: 4 }) }; this.L = [];
    // aN: how far a point belongs to the leg, how open it lies to the light, what it is (0 skin, 1 jaw, 2 upper tooth, 3 lower tooth, 4 toe claw, 5 eye, 6 finger claw)
    // uP place, size; uQ heading, stride, how much it walks, jaw; uR head turn, head lift, pitch of the ground, seed
    const RIG = /* glsl */ `attribute vec3 aN; uniform vec4 uP, uQ, uR; uniform float uTime;
        void rx(inout vec3 p, inout vec3 n, vec3 o, float a){ float c = cos(a), s = sin(a); vec2 d = p.yz - o.yz; p.yz = o.yz + vec2(d.x * c - d.y * s, d.x * s + d.y * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }
        void ry(inout vec3 p, inout vec3 n, vec3 o, float a){ float c = cos(a), s = sin(a); vec2 d = p.xz - o.xz; p.xz = o.xz + vec2(d.x * c - d.y * s, d.x * s + d.y * c); n.xz = vec2(n.x * c - n.z * s, n.x * s + n.z * c); }
        void pose(out vec3 w, out vec3 nn){ vec3 p = position, n = normal, q = p, m = n; float k = aN.z, ph = uQ.y, go = uQ.z, L = aN.x; bool head = k > 0.5 && k < 3.5 || k > 4.5 && k < 5.5;
          if (k > 0.5 && k < 1.5 || k > 2.5 && k < 3.5) rx(p, n, vec3(0.0, 26.1, -18.3), -uQ.w * 0.58);                                       // the jaw drops
          float t = head ? 1.0 : clamp(((p.y - 21.0) * 0.668 - (p.z + 10.4) * 0.744) / 9.6, 0.0, 1.0) * step(p.z, -8.0) * smoothstep(17.0, 19.5, p.y), br = sin(uTime * 1.1 + uR.w * 9.0), rib = exp(-pow((p.z + 5.0) / 6.0, 2.0)) * smoothstep(23.0, 17.0, p.y);
          p.x *= 1.0 + 0.022 * br * rib;
          for (int i = 0; i < 3; i++) { float A = 0.12 + float(i) * 0.33, f = smoothstep(A - 0.12, A + 0.22, t); vec3 o = i == 0 ? vec3(0.0, 21.0, -10.5) : i == 1 ? vec3(0.0, 23.9, -13.8) : vec3(0.0, 27.0, -17.0); rx(p, n, o, f * uR.y * 0.33); ry(p, n, o, f * (uR.x * 0.33 + 0.02 * sin(ph + float(i)) * go)); }
          float tl = max(0.0, position.z - 6.0); p.x += tl * tl * 0.0066 * (sin(ph - tl * 0.05) * go + 0.35 * sin(uTime * 0.6 + uR.w * 20.0 - tl * 0.05)); p.y += tl * tl * 0.0012 * sin(ph * 2.0 - tl * 0.06) * go; rx(p, n, vec3(0.0, 20.0, 1.0), 0.02 * sin(ph * 2.0 + 0.6) * go);
          p.x += 0.35 * sin(ph) * go * smoothstep(30.0, 10.0, position.z);                                                                      // its weight goes over the standing leg
          if (L > 0.0) { float sd = position.x > 0.0 ? 0.0 : 3.14159, f = ph + sd, hip = 0.42 * sin(f) * go, sw = max(0.0, cos(f)) * go, knee = 0.66 * sw, h = position.y, wk = smoothstep(14.2, 11.4, h), wa = smoothstep(6.8, 4.4, h), wt = smoothstep(2.4, 1.1, h);
            rx(q, m, vec3(0.0, 1.3, -0.4), wt * (hip + 0.4 * sw)); rx(q, m, vec3(0.0, 5.4, 3.3), wa * knee * 0.6); rx(q, m, vec3(0.0, 12.8, -3.1), -wk * knee); rx(q, m, vec3(0.0, 20.4, 2.4), -hip); p = mix(p, q, L); n = normalize(mix(n, m, L)); }
          p.y += 0.3 * sin(ph * 2.0) * go * (1.0 - L * smoothstep(14.0, 2.0, position.y));
          rx(p, n, vec3(0.0), uR.z); float c = cos(uQ.x), s = sin(uQ.x); w = uP.xyz + vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c) * uP.w; nn = vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c); }`;
    const mk = () => new THREE.ShaderMaterial({ uniforms: { ...uniforms, tSkin: skin, uP: { value: new THREE.Vector4() }, uQ: { value: new THREE.Vector4() }, uR: { value: new THREE.Vector4() }, uG: { value: new THREE.Vector4() } },
      vertexShader: RIG + /* glsl */ `varying vec3 vW, vN, vO, vR; varying vec2 vK; void main(){ pose(vW, vN); vO = position; vR = normal; vK = aN.yz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        ${SHADOW}
        uniform vec3 uPhotoLight; uniform vec4 uR; uniform sampler2D tSkin; varying vec3 vW, vN, vO, vR; varying vec2 vK;
        // hide: read from the side and from above, and mixed where the two meet
        float hide(float s, vec3 w){ return texture2D(tSkin, vO.zy * s).r * w.x + texture2D(tSkin, vO.zx * s + 0.37).r * w.y + texture2D(tSkin, vO.xy * s + 0.71).r * w.z; }
        void main(){
          float k = floor(vK.y + 0.5), side = vO.x > 0.0 ? 1.0 : -1.0, ld = length(cameraPosition - vW); vec3 n = normalize(vN), n0 = n, v = (cameraPosition - vW) / ld, r0 = normalize(vR), w3 = pow(abs(r0), vec3(3.0)); w3 /= w3.x + w3.y + w3.z;
          bool flesh = (k < 0.5 && vO.z < -19.4 && vO.y < 26.75 && r0.x * side < 0.25 && r0.y < 0.35) || (k > 0.5 && k < 1.5 && vO.z < -19.3 && vO.y > 24.05 && r0.x * side < 0.35 && r0.y > -0.25);
          float s1 = hide(0.06, w3), s2 = hide(0.19, w3), sc = s1 * 0.6 + s2 * 0.4, hd = smoothstep(-16.5, -20.0, vO.z);
          // pebbled scales up close, and folds and wrinkles that still show from afar
          float fold = vnoise(vec2(vO.z * 0.9 + vO.y * 0.75, (vO.y - vO.z) * 0.22 + vO.x * 0.3)) * 0.6 + vnoise(vO.zy * vec2(2.3, 0.8) + vO.x) * 0.3, bp = sc * 0.3 * exp(-ld / 160.0) + fold * 0.55;
          vec3 dx = dFdx(vW), dy = dFdy(vW), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 nb = abs(det) * n - sign(det) * (dFdx(bp) * r1 + dFdy(bp) * r2); if (k < 1.5 && dot(nb, nb) > 1e-12) n = normalize(mix(n, normalize(nb), 0.8 * exp(-ld / 520.0)));
          // colour: dark umber above, dun below, broken by soft uneven bars and old dust; darker and rougher on the face
          float up = smoothstep(-0.35, 0.75, r0.y + 0.28 * (vnoise(vO.zy * 0.4) - 0.5)), m1 = vnoise(vO.zy * 0.16 + uR.w * 30.0), m2 = vnoise(vO.zy * 0.62 + 7.0), m3 = vnoise(vO.zx * 1.7 + 3.0), bar = smoothstep(0.46, 0.7, vnoise(vec2(vO.z * 0.3 + (vO.y - 20.0) * 0.1 + m2 * 0.9, uR.w * 9.0)) * 0.75 + m2 * 0.3) * smoothstep(-0.55, 0.3, r0.y) * smoothstep(8.0, 15.0, vO.y);
          vec3 a = mix(vec3(0.23, 0.195, 0.145), vec3(0.094, 0.083, 0.062), up); a = mix(a, vec3(0.036, 0.031, 0.026), bar * 0.66); a = mix(a, vec3(0.13, 0.098, 0.062), 0.45 * smoothstep(0.45, 0.8, m1) * up); a = mix(a, vec3(0.094, 0.077, 0.058), 0.55 * hd); a = mix(a, vec3(0.13, 0.108, 0.08), 0.5 * smoothstep(7.0, 1.0, vO.y) * m3); a *= 0.7 + 0.62 * sc; a *= 0.84 + 0.32 * m3;
          float ao = pow(vK.x, 1.5), gl = 0.04 + 0.1 * s2 * s2, ro = 12.0;
          if (flesh) { a = mix(vec3(0.105, 0.036, 0.032), vec3(0.03, 0.01, 0.011), smoothstep(-22.5, -19.6, vO.z)) * (0.7 + 0.6 * s2); gl = 0.3; ro = 40.0; ao *= 0.6; }
          else if (k > 1.5 && k < 3.5) { float l = k < 2.5 ? smoothstep(26.0, 24.6, vO.y) : smoothstep(24.6, 25.8, vO.y); a = mix(vec3(0.2, 0.13, 0.07), vec3(0.46, 0.4, 0.29), l) * (0.7 + 0.4 * m3); gl = 0.45; ro = 40.0; }
          else if (k > 4.5 && k < 5.5) { vec2 e = vec2(vO.z + 20.97, vO.y - 29.2); float r = length(e), pu = smoothstep(0.075, 0.05, abs(e.x)) * step(r, 0.3); a = mix(vec3(0.42, 0.2, 0.03), vec3(0.16, 0.06, 0.012), smoothstep(0.08, 0.3, r)) * (0.8 + 0.5 * vnoise(vec2(atan(e.y, e.x) * 9.0, r * 8.0))); a = mix(a, vec3(0.004), max(pu, smoothstep(0.27, 0.33, r))); gl = 1.3; ro = 120.0; }
          else if (k > 3.5) { a = vec3(0.034, 0.029, 0.025) * (0.7 + 0.6 * s2); gl = 0.22; ro = 30.0; }
          float sh = sunShadow(vW + n0 * 4.0, 0.0012), nl = dot(n, uSunDir), wr = clamp((nl + 0.1) / 1.1, 0.0, 1.0) * smoothstep(-0.25, 0.1, dot(n0, uSunDir)); sh *= mix(0.45, 1.0, smoothstep(0.1, 0.6, ao));
          vec3 amb = mix(uHaze * vec3(0.95, 0.88, 0.62) + uGold * 0.5 + uSunColor * 0.035, uSkyColor * 2.3, 0.5 + 0.5 * n.y) * (0.16 + 0.84 * ao);
          vec3 c = a * (amb + uSunColor * sh * wr); float fr = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0), hl = max(dot(normalize(uSunDir + v), n), 0.0);
          c += uSunColor * sh * step(0.0, nl) * pow(hl, ro * 2.0) * gl + (uSkyColor * 0.35 * ao + uSunColor * sh * 0.1 * max(dot(-v, uSunDir), 0.0)) * fr * (0.35 + 0.8 * s2);
          gl_FragColor = vec4(applyHaze(c * (uPhotoLight.g / 1.55), vW), 1.0);
        }` });
    // its shadow: the same body pressed flat on the ground along the sunlight
    const mkS = (u) => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 64, stencilFuncMask: 64, stencilWriteMask: 64, stencilZPass: THREE.ReplaceStencilOp, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8,
      vertexShader: RIG + /* glsl */ `uniform vec3 uSunDir; uniform vec4 uG; varying vec3 vW; varying float vF; void main(){ vec3 w, n; pose(w, n); vec3 L = normalize(vec3(uSunDir.x, max(uSunDir.y, 0.3), uSunDir.z)); float hh = w.y - (uG.w + dot(w.xz - uP.xz, uG.xy)); w -= L * hh / max(0.12, L.y - dot(L.xz, uG.xy)); w.y += 0.35; vW = w; vF = clamp(hh / 40.0, 0.0, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        ${SHADOW}
        varying vec3 vW; varying float vF; void main(){ float s = sunShadow(vW + vec3(0.0, 4.0, 0.0), 0.0012), a = 0.62 * (0.25 + 0.75 * s) * (1.0 - 0.35 * vF) * hazeAt(vW).a; gl_FragColor = vec4(0.012, 0.014, 0.022, a); }` });
    const empty = new THREE.BufferGeometry(); tyrannosaur(`${base}trex.json`).then((g) => { for (const q of this.L) { q.m.geometry = g; q.m2.geometry = g; } this.ready = true; }).catch(() => {});
    for (const s of sites || []) { const mat = mk(), m = new THREE.Mesh(empty, mat), m2 = new THREE.Mesh(empty, mkS(mat.uniforms)); m.frustumCulled = m2.frustumCulled = false; m.visible = m2.visible = false; m2.renderOrder = 0.5; scene.add(m, m2); const a = Math.random() * 6.28; this.L.push({ s, m, m2, u: mat.uniforms, x: s.x, z: s.z, y: groundAt(s.x, s.z), h: a, ph: 0, go: 0, jaw: 0, hx: 0, hy: 0, tx: s.x, tz: s.z, wait: 1, roar: 99, next: 2, seed: Math.random(), size: 1.12 + 0.2 * Math.random(), seen: false }); }
  }
  // it paces its ground; when you come near it stops, swings round, and lets you know
  update(dt, t, A, cam, say) {
    let news = null, shake = 0; for (const q of this.L) {
      const dc = Math.hypot(q.x - cam.position.x, q.z - cam.position.z), dx = A.pos.x - q.x, dz = A.pos.z - q.z, d = Math.hypot(dx, dz, (A.pos.y - q.y) * 0.5); q.m.visible = !!this.ready && dc < 2600; q.m2.visible = q.m.visible && dc < 1100; if (dc > 2700) continue;
      const hunt = d < 560, bear = Math.atan2(dx, -dz), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); let want = q.h, sp = 0; q.next -= dt; q.wait -= dt;
      if (hunt) { want = bear; const off = Math.abs(wrap(want - q.h)); sp = off > 0.5 ? 5 : d > 300 && q.roar > 5 ? 13 : 0; if (Math.hypot(q.x - q.s.x, q.z - q.s.z) > 48 && Math.cos(q.h - Math.atan2(q.x - q.s.x, -(q.z - q.s.z))) > 0) sp = Math.min(sp, 3); if (q.next < 0) { q.next = 13 + Math.random() * 9; q.roar = 0; const k = 1 + Math.floor(Math.random() * 2); q.len = k === 1 ? 3.6 : 2.7; say('rex' + k, new V3(q.x, q.y + 34, q.z), 1.35, 0.95 + Math.random() * 0.08, 480); if (!q.seen) { q.seen = true; news = 'Tyrannosaurus!'; } } }
      else { const ex = q.tx - q.x, ez = q.tz - q.z; if (Math.hypot(ex, ez) < 14) { if (q.wait < 0) { const a = Math.random() * 6.28, R = 18 + Math.random() * 30; q.tx = q.s.x + Math.cos(a) * R; q.tz = q.s.z + Math.sin(a) * R; q.wait = 5 + Math.random() * 7; } } else { want = Math.atan2(ex, -ez); sp = 8; } }
      const tn = Math.max(-0.5, Math.min(0.5, wrap(want - q.h))); q.h += tn * dt * (sp > 0 ? 0.9 : 0.35); q.v = (q.v || 0) + (sp * Math.max(0.15, Math.cos(wrap(want - q.h))) - (q.v || 0)) * Math.min(1, dt * 1.5); q.x += Math.sin(q.h) * q.v * dt; q.z -= Math.cos(q.h) * q.v * dt; q.go += (Math.min(1, (q.v + Math.abs(tn) * 6) / 7) - q.go) * Math.min(1, dt * 2.5); const st = Math.floor(q.ph / Math.PI); q.ph += dt * (0.5 + q.v * 0.2) * Math.min(1, q.go * 3);
      if (Math.floor(q.ph / Math.PI) !== st && q.go > 0.4) shake = Math.max(shake, 0.55 * Math.exp(-dc / 170));                        // you feel its tread
      const f = 14 * q.size, g1 = groundAt(q.x + Math.sin(q.h) * f, q.z - Math.cos(q.h) * f), g2 = groundAt(q.x - Math.sin(q.h) * f, q.z + Math.cos(q.h) * f), gy = groundAt(q.x, q.z); q.y += (Math.min(gy, (g1 + g2) / 2 + 1) - 0.6 - q.y) * Math.min(1, dt * 5); const pit = Math.max(-0.3, Math.min(0.3, Math.atan2(g1 - g2, 2 * f)));
      q.roar += dt; const j = q.roar < (q.len || 3) ? sst(0, 0.22, q.roar) * (1 - sst((q.len || 3) * 0.7, q.len || 3, q.roar)) * (0.9 + 0.1 * Math.sin(q.roar * 31)) : 0.07 + 0.05 * Math.sin(t * 0.9 + q.seed * 9); q.jaw += (j - q.jaw) * Math.min(1, dt * 12); if (j > 0.5) shake = Math.max(shake, 0.9 * j * Math.exp(-dc / 330));
      const el = Math.atan2(A.pos.y - q.y - 34, Math.hypot(dx, dz)); q.hx += ((hunt ? Math.max(-1.1, Math.min(1.1, wrap(bear - q.h))) : 0.35 * Math.sin(t * 0.31 + q.seed * 20)) - q.hx) * Math.min(1, dt * 2.2); q.hy += ((hunt ? Math.max(-0.2, Math.min(0.75, el * 0.8)) : -0.1 + 0.1 * Math.sin(t * 0.4 + q.seed * 7)) + 0.2 * (j > 0.5 ? j : 0) - q.hy) * Math.min(1, dt * 2.2);
      if (q.m2.visible) { const e = 22; q.u.uG.value.set((groundAt(q.x + e, q.z) - groundAt(q.x - e, q.z)) / (2 * e), (groundAt(q.x, q.z + e) - groundAt(q.x, q.z - e)) / (2 * e), 0, gy); }
      q.u.uP.value.set(q.x, q.y, q.z, q.size); q.u.uQ.value.set(q.h, q.ph, q.go, q.jaw); q.u.uR.value.set(q.hx, q.hy, pit, q.seed);
    }
    this.shake = shake; return news;
  }
}

// ------------------------------------------------------------------ plants that glow where the flock has passed
export class Glow {
  constructor(scene, uniforms, lakes, wonders) {
    this.trail = uniforms.uTrail.value; this.k = 0; this.gap = 0; const r = rng(4242), P = [], S = [], K = [], shroom = [];
    const u = { ...uniforms, uPt: { value: 400 } }; this.uPt = u.uPt; this.uK = uniforms.uGlowK;
    const water = (x, z) => waterMask(x, z) || lakes.at(x, z) > -1e8, N = Math.floor(ROUTE_LENGTH / 9);
    for (let i = 0; i < N; i++) for (let k = 0; k < 11; k++) {
      const c = AT((i + r()) * 9), a = r() * 6.283, d = Math.pow(r(), 0.7) * 300, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (water(x, z)) { // along the water's edge
        continue; }
      const y = groundAt(x, z), sl = Math.hypot(groundAt(x + 6, z) - y, groundAt(x, z + 6) - y) / 6; if (sl > 1.4) continue; const cl = Math.sin(x * 0.021) * Math.cos(z * 0.024) + 0.6 * Math.sin(x * 0.007 + z * 0.009); if (r() > 0.35 + 0.6 * cl) continue;
      if (shroom.length < 900 && sl < 0.75 && r() < 0.16 && wonders && wonders.canopyAt && wonders.canopyAt(x, z) > 0.25) { const n = 1 + Math.floor(r() * 4), s0 = 0.9 + r() * r() * 1.7, hue = r(); for (let q = 0; q < n; q++) { const X = x + (r() - 0.5) * s0 * 5, Z = z + (r() - 0.5) * s0 * 5; shroom.push([X, groundAt(X, Z) - 0.2, Z, s0 * (0.4 + 0.7 * r()), r(), hue]); } }
      if (r() < 0.3) { P.push(x, y + 1 + r() * 7, z); S.push(r()); K.push(0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); this.count = P.length / 3; this.shrooms = shroom.length;
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute float aS, aK; uniform float uTime, uPt; varying float vA; ${LIT}
        void main(){ vec3 p = position; float d = length(p - cameraPosition), on = max(0.0, uGlowK - 0.35) / 0.65; if (d > 520.0 || on <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float t = uTime * (0.22 + 0.2 * aS) + aS * 60.0; p += vec3(sin(t * 1.3) * 3.0 + sin(t * 2.9) * 0.9, sin(t * 1.9) * 1.3, cos(t * 1.1) * 3.0); float bl = pow(max(0.0, sin(uTime * (0.7 + 0.5 * aS) + aS * 80.0)), 5.0);      // each flashes in its own time
          vA = bl * on * (0.4 + 0.6 * lit(position, aS)) * smoothstep(520.0, 260.0, d); gl_PointSize = clamp(1.3 * uPt / d, 1.0, 5.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'varying float vA; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float a = max(0.0, 1.0 - dot(q, q)); gl_FragColor = vec4(vec3(0.95, 1.0, 0.42) * a * vA * 1.3, 1.0); }' }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 4; scene.add(this.pts);
    // ---- toadstools as tall as a tree's first branches, lit from inside
    const prof = (n, f) => Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(...f(i / n))), st = new THREE.LatheGeometry(prof(3, (t) => [0.16 - 0.06 * t + 0.03 * (1 - t) * (1 - t), t * 1.05]), 7), cap = new THREE.LatheGeometry([[0.1, 0.86], [0.62, 0.8], [0.74, 0.82], [0.66, 1.0], [0.42, 1.18], [0.0, 1.27]].map((q) => new THREE.Vector2(...q)), 10);
    for (const [q, k] of [[st, 0], [cap, 1]]) { q.deleteAttribute('uv'); q.setAttribute('aCap', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count).fill(k), 1)); } const geo = mergeGeometries([st.toNonIndexed(), cap.toNonIndexed()]);
    const mat = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute float aCap; attribute vec4 iP; attribute vec2 iS; uniform float uTime; varying vec3 vW, vN, vP; varying vec3 vK; ${LIT}
        void main(){ vec3 p = position; p.x += sin(iS.x * 40.0) * 0.16 * p.y * p.y; p.z += cos(iS.x * 23.0) * 0.16 * p.y * p.y; p.xz *= 0.8 + 0.5 * iS.x; vP = position; vW = iP.xyz + p * iP.w * vec3(1.0, 1.15, 1.0); vN = normal; vK = vec3(aCap, iS.y, lit(iP.xyz, iS.x)); gl_Position = length(iP.xyz - cameraPosition) > 260.0 + iP.w * 130.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        uniform float uGlowK; varying vec3 vW, vN, vP; varying vec3 vK;
        void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 v = normalize(cameraPosition - vW), hue = mix(vec3(0.16, 0.78, 0.5), vec3(0.24, 0.55, 0.8), smoothstep(0.4, 0.7, vK.y)); vec3 skin = mix(vec3(0.2, 0.115, 0.07), vec3(0.27, 0.2, 0.125), smoothstep(0.3, 0.7, vK.y)); float an = atan(vP.z, vP.x), under = step(0.5, vK.x) * smoothstep(0.86, 0.8, vP.y - length(vP.xz) * 0.0), gill = 0.6 + 0.4 * sin(an * 34.0), spot = smoothstep(0.62, 0.72, vnoise(vec2(an * 2.4, vP.y * 9.0) + vK.y * 20.0));
          vec3 alb = mix(vec3(0.42, 0.38, 0.32), mix(skin, vec3(0.4, 0.34, 0.26), spot * 0.35), vK.x); vec3 c = alb * (uSkyColor * (1.0 + 0.4 * n.y) + uHaze * 0.3 + uSunColor * mix(0.16, 0.5, smoothstep(0.05, 0.24, uSkyColor.g)) * max(dot(n, uSunDir), 0.0)); float e = (0.05 + 0.6 * vK.z) * uGlowK;
          c += hue * e * (vK.x > 0.5 ? mix(0.1 + 0.3 * spot + 0.35 * pow(1.0 - abs(dot(n, v)), 2.0), 1.3 * gill, under) : 0.5 * smoothstep(0.3, 1.0, vP.y)); gl_FragColor = vec4(applyHaze(c, vW), 1.0); }` });
    const B = new Map(); for (const q of shroom) { const k = Math.floor(q[0] / 1000) + ',' + Math.floor(q[2] / 1000); (B.get(k) || B.set(k, []).get(k)).push(q); }
    for (const L of B.values()) { const q = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'aCap']) q.setAttribute(k, geo.attributes[k]); q.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((m) => m.slice(0, 4))), 4)); q.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((m) => [m[4], m[5]])), 2)); q.instanceCount = L.length;
      const b = new THREE.Box3(); for (const m of L) b.expandByPoint(new V3(m[0], m[1], m[2])); b.expandByScalar(12); q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(q, mat); scene.add(m); (this.tiles || (this.tiles = [])).push([m, q.boundingSphere]); }
  }
  update(dt, t, A, cam, pt) {
    this.uPt.value = pt; this.gap -= dt; if (this.gap <= 0) { this.gap = 1.6; this.trail[this.k = (this.k + 1) % TRAIL].set(A.pos.x, Math.min(A.pos.y, groundAt(A.pos.x, A.pos.z) + 190), A.pos.z, t); }
    for (const [m, s] of this.tiles) m.visible = s.center.distanceTo(cam.position) < s.radius + 1200;
  }
}
