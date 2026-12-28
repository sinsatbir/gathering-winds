// 3D rivers: a real water surface over the flowing rivers (the Kander, Engstligen and Simme and
// their side streams), in place of the water painted onto the ground. Built per 1 km terrain
// chunk near the camera from the river map (rivers.png: flow direction, steepness, river
// corridor, 4 m cells), sitting ~0.6 m above the bed, and shown only where the 0.5 m aerial photo
// itself shows water, so braided channels and gravel bars come out right.
//
// The surface moves: its vertices are lifted by waves carried along the local current (gentle
// swell where it glides, faster, heavier chop where the river drops steeply) plus standing waves
// over rapids, which stay put while the water runs through them, as real ones do. Shading:
// foam lines drawn out along the current, churned white water, wave caps and bank foam, the
// photo's own glacial colour, sky reflection and sun glints. An approximation of river flow,
// not a fluid simulation, but everything moves continuously, at a speed set by the gradient.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';
import { ORIGIN } from './world.js';
import { TA, TB } from './waves.js';

const T = 1000, PX = 4;          // chunk size, river-map cell size (m)

export class River3D {
  // waves: the shared wave tile (waves.js); dir: where river/ lies, the water's true outline kilometre by kilometre (tools/water/river.py)
  constructor(scene, uniforms, terrain, groundAt, waves = null, dir = null) {
    this.waves = waves; if (waves && dir) { this.dir = dir; this.masks = new Map(); fetch(dir + 'list.json').then((r) => (r.ok ? r.json() : null)).then((l) => { this.keys = l ? new Set(l) : null; this.dir = l ? dir : null; }).catch(() => { this.dir = null; }); }
    this.first = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: waves && dir ? FS2 : FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });      // (kept for good, so the program outlives the stretches of river that come and go)
    Object.assign(this, { scene, u: uniforms, terrain, groundAt });
    this.group = new THREE.Group(); this.group.name = 'river3d'; scene.add(this.group);
    this.chunks = new Map(); this.t = 0; this.enabled = true;
    this.vs = VS; this.fs = FS;
  }

  setEnabled(on) {
    this.enabled = on;
    this.group.visible = on;
    this.u.u3DRiver.value = on && this.chunks.size ? 1 : 0;
  }

  // the river map, read once into memory (its image is already loaded for the terrain shader)
  _map() {
    if (this.px) return this.px;
    const img = this.u.uRiver.value && this.u.uRiver.value.image;
    if (!img || !img.width || img.width < 16) return null;
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    this.W = img.width; this.H = img.height;
    this.px = g.getImageData(0, 0, img.width, img.height).data;
    return this.px;
  }

  update(dt, cam) {
    if (!this.enabled) return;
    this.t -= dt;
    // keep each water chunk's photo in step with its terrain chunk (sharp tiles stream in and out)
    for (const w of this.chunks.values()) {
      if (!w.mesh) continue;
      const tu = this.terrain.chunkUniforms(w.cx, w.cz);
      if (tu) { const mu = w.mesh.material.uniforms; mu.uDetail.value = tu.uDetail.value; mu.uHasDetail.value = tu.uHasDetail.value; mu.uDetailRect.value = tu.uDetailRect.value; }
    }
    if (this.t > 0) return;
    this.t = 0.5;
    if (!this._map() || this.dir && !this.keys) return;
    const list = this.terrain.chunkList();
    let built = 0;
    for (const c of list) {
      const d = Math.hypot(c.cx - cam.x, c.cz - cam.z), k = `${c.cx},${c.cz}`;
      if (d < 1700 && !this.chunks.has(k) && built < 1) {
        if (this.dir) {      // its outline first
          const key = `${Math.round((c.cx - T / 2 + ORIGIN[0]) / T)}-${Math.round((ORIGIN[1] - c.cz - T / 2) / T)}`, q = this.masks.get(key); if (!this.keys.has(key)) { this.chunks.set(k, { mesh: null, cx: c.cx, cz: c.cz, empty: true }); continue; }
          if (!q) { this.masks.set(key, 1); fetch(`${this.dir}${key}.webp`).then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none' })).then((b) => { const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); const p = g.getImageData(0, 0, 512, 512).data, a = new Uint8Array(512 * 512); for (let i = 0; i < a.length; i++) a[i] = p[i * 4]; const t = new THREE.DataTexture(a, 512, 512, THREE.RedFormat); t.generateMipmaps = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; this.masks.set(key, t); }).catch(() => this.masks.delete(key)); continue; }
          if (q === 1) continue; this.mask = q;
        }
        const m = this._build(c.cx, c.cz);
        this.chunks.set(k, m ? { mesh: m, cx: c.cx, cz: c.cz } : { mesh: null, cx: c.cx, cz: c.cz, empty: true });
        if (m) this.group.add(m);
        built++;
      } else if (d > 2300 && this.chunks.has(k)) {
        const w = this.chunks.get(k);
        if (w.mesh) { this.group.remove(w.mesh); w.mesh.geometry.dispose(); w.mesh.material.dispose(); }
        this.chunks.delete(k);
      }
    }
    for (const w of this.chunks.values()) if (w.mesh) w.mesh.visible = Math.hypot(w.cx - cam.x, w.cz - cam.z) < 2000;
    this.u.u3DRiver.value = this.enabled ? 1 : 0;
  }

  _build(cx, cz) {
    const tu = this.terrain.chunkUniforms(cx, cz);
    if (!tu || !tu.uPhotoRect) return null;
    const R = tu.uPhotoRect.value;
    const px = this.px, W = this.W, H = this.H;
    const x0 = cx - T / 2, z0 = cz - T / 2;
    // river-map pixels covering this chunk
    const i0 = Math.max(0, Math.floor((x0 - R.x) / R.z * W)), i1 = Math.min(W - 1, Math.ceil((x0 + T - R.x) / R.z * W));
    const j0 = Math.max(0, Math.floor((z0 - R.y) / R.w * H)), j1 = Math.min(H - 1, Math.ceil((z0 + T - R.y) / R.w * H));
    const nx = i1 - i0 + 1, nz = j1 - j0 + 1;
    if (nx < 2 || nz < 2) return null;
    const at = (i, j) => (j * W + i) * 4;
    // flowing water cells (lakes and ponds keep their painted water), grown by one cell
    const mk = this.dir ? this.mask.image.data : null;
    const inMask = (x, z) => mk[Math.max(0, Math.min(511, Math.floor((z - z0) / T * 512))) * 512 + Math.max(0, Math.min(511, Math.floor((x - x0) / T * 512)))];
    const wet = new Uint8Array(nx * nz);
    let any = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const o = at(i0 + i, j0 + j);
      if (mk ? inMask((i0 + i + 0.5) * R.z / W + R.x, (j0 + j + 0.5) * R.w / H + R.y) > 12 : px[o + 2] > 30 && px[o + 1] >= 6) { wet[j * nx + i] = 1; any++; }
    }
    if (!any) return null;
    const grown = wet.slice();
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) if (!wet[j * nx + i] && (wet[j * nx + i - 1] || wet[j * nx + i + 1] || wet[(j - 1) * nx + i] || wet[(j + 1) * nx + i])) grown[j * nx + i] = 2;
    // corner grid: one vertex per pixel corner used by a wet cell
    const vid = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
    const P = [], F = [], S = [], idx = [];
    const cw = R.z / W, ch = R.w / H;
    const vert = (ci, cj) => {
      const k = cj * (nx + 1) + ci;
      if (vid[k] >= 0) return vid[k];
      const x = R.x + (i0 + ci) * cw, z = R.y + (j0 + cj) * ch;
      // flow and steepness: averaged over the (up to four) cells sharing this corner
      let fx = 0, fz = 0, st = 0, n = 0;
      for (const [di, dj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= nx || j >= nz || !grown[j * nx + i]) continue;
        const o = at(i0 + i, j0 + j), a = (px[o] / 255 - 0.5) * 6.2832 - 1.5708;
        if (px[o + 1] >= 6) { fx += Math.cos(a); fz += Math.sin(a); } st += px[o + 1] / 255; n++;
      }
      const l = Math.hypot(fx, fz) || 1;
      vid[k] = P.length / 3;
      P.push(x, this.groundAt(x, z) + 0.6, z);      // (redone below where the outline is known)
      F.push(fx / l, fz / l, fx || fz ? Math.min(1, l / Math.max(1, n)) : 0);  // direction + how well the cells agree
      S.push(Math.max(0, st / Math.max(1, n) - 0.02) / 0.98);
      return vid[k];
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (!grown[j * nx + i]) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
      idx.push(a, d, b, b, d, c);
    }
    // smooth the surface height a little (the ground model is 8 m; water should be level-ish)
    const Y = P.filter((_, k) => k % 3 === 1);
    const nb = new Map();
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; (nb.get(a) || nb.set(a, new Set()).get(a)).add(b); (nb.get(b) || nb.set(b, new Set()).get(b)).add(a); }
    for (let pass = 0; pass < 2; pass++) {
      const Y2 = Y.slice();
      for (const [v, s] of nb) { let sum = Y[v], n = 1; for (const w of s) { sum += Y[w]; n++; } Y2[v] = Math.max(Y[v] - 0.4, sum / n); }
      for (let v = 0; v < Y.length; v++) Y[v] = Y2[v];
    }
    if (this.dir) {
      // level from bank to bank: the height is taken over the water itself (the bed lies 0.55 to 1 m below it, tools/water/bed.py) and carried out flat into the banks
      const n = Y.length, ok = new Uint8Array(n); for (let v = 0; v < n; v++) { ok[v] = inMask(P[v * 3], P[v * 3 + 2]) > 150 ? 1 : 0; Y[v] = this.groundAt(P[v * 3], P[v * 3 + 2]) + 0.62; }
      for (let pass = 0; pass < 7; pass++) { const add = []; for (const [v, q] of nb) { if (ok[v]) continue; let sum = 0, k = 0; for (const w of q) if (ok[w]) { sum += Y[w]; k++; } if (k) add.push(v, sum / k); } if (!add.length) break; for (let i = 0; i < add.length; i += 2) { Y[add[i]] = add[i + 1]; ok[add[i]] = 1; } }
      for (let pass = 0; pass < 3; pass++) { const Y2 = Y.slice(); for (const [v, q] of nb) { let sum = Y[v], k = 1; for (const w of q) { sum += Y[w]; k++; } Y2[v] = sum / k; } for (let v = 0; v < n; v++) Y[v] = Y2[v]; }
    }
    for (let v = 0; v < Y.length; v++) P[v * 3 + 1] = Y[v];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(F, 3));
    g.setAttribute('aSteep', new THREE.Float32BufferAttribute(S, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const U = this.u;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: U.uTime, uSunDir: U.uSunDir, uSunColor: U.uSunColor, uSkyColor: U.uSkyColor, uHaze: U.uHaze, uWallTex: U.uWallTex, uWallRect: U.uWallRect, uWallOn: U.uWallOn, uGold: U.uGold, uMistTex: U.uMistTex, uMistRect: U.uMistRect, uMistOn: U.uMistOn, uFogDensity: U.uFogDensity, uDamp: U.uDamp,
        uNoiseTex: U.uNoiseTex, uCloudWind: U.uCloudWind, uCloudCover: U.uCloudCover, uPhotoLight: U.uPhotoLight, uFlash: U.uFlash, uRiver: U.uRiver,
        uPhoto: tu.uPhoto, uPhotoRect: tu.uPhotoRect,
        uDetail: { value: tu.uDetail.value }, uHasDetail: { value: tu.uHasDetail.value }, uDetailRect: { value: tu.uDetailRect.value },
      },
      vertexShader: VS, fragmentShader: this.dir ? FS2 : FS,
      transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    if (this.dir) Object.assign(mat.uniforms, { tWave: { value: this.waves.tex }, uMask: { value: this.mask }, uMaskRect: { value: new THREE.Vector3(x0, z0, T) } });
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 1;
    return m;
  }
}

// waves carried by the current (flow-map technique: two staggered phases that cross-fade)
const FLOW = /* glsl */`
  const float PER = 5.0;
  void flowPhases(vec2 xz, vec2 fd, float sp, float tm, out vec2 P0, out vec2 P1, out float k0, out float k1, float seed) {
    float tc = tm / PER, ph0 = fract(tc), ph1 = fract(tc + 0.5);
    k0 = 1.0 - abs(2.0 * ph0 - 1.0); k1 = 1.0 - k0;
    P0 = xz - fd * sp * ph0 * PER + vec2(37.1, 17.3) * floor(tc) + seed;
    P1 = xz - fd * sp * ph1 * PER + vec2(37.1, 17.3) * floor(tc + 0.5) + 11.0 + seed;
  }`;

const VS = /* glsl */`
  attribute vec3 aFlow; attribute float aSteep;
  uniform float uTime;
  varying vec3 vW; varying vec2 vFlow; varying float vSteep; varying float vCoh;
  ${NOISE}
  ${FLOW}
  void main() {
    vec3 p = position;
    vec2 fd = normalize(aFlow.xy + 1e-4);
    float coh = smoothstep(0.4, 0.9, aFlow.z);
    float wB = smoothstep(0.06, 0.42, aSteep);
    vec2 P0, P1, B0, B1; float k0, k1;
    flowPhases(p.xz, fd, 1.9 * coh, uTime, P0, P1, k0, k1, 0.0);
    flowPhases(p.xz, fd, 4.8 * coh, uTime, B0, B1, k0, k1, 50.0);
    // swell carried by the current (bigger and quicker where it is steep) ...
    float hA = (vnoise(P0 * 0.16) * 0.6 + vnoise(P0 * 0.45 + 4.0) * 0.4) * k0 + (vnoise(P1 * 0.16) * 0.6 + vnoise(P1 * 0.45 + 4.0) * 0.4) * k1;
    float hB = (vnoise(B0 * 0.22) * 0.6 + vnoise(B0 * 0.6 + 4.0) * 0.4) * k0 + (vnoise(B1 * 0.22) * 0.6 + vnoise(B1 * 0.6 + 4.0) * 0.4) * k1;
    float amp = 0.06 + 0.4 * aSteep;
    p.y += (mix(hA, hB, wB) - 0.5) * 2.0 * amp;
    // ... and standing waves over rapids, which stay put while the water runs through them
    float sw = smoothstep(0.12, 0.55, aSteep);
    float ridge = 1.0 - abs(2.0 * (vnoise(p.xz * 0.38 + 3.0) * 0.65 + vnoise(p.xz * 0.95 + 7.0) * 0.35) - 1.0);
    p.y += (ridge - 0.45) * 0.7 * sw * (0.85 + 0.15 * sin(uTime * 2.3 + p.x * 0.3));
    vW = p; vFlow = fd; vSteep = aSteep; vCoh = coh;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const FS = /* glsl */`
  precision highp float;
  uniform sampler2D uPhoto; uniform vec4 uPhotoRect;
  uniform sampler2D uDetail; uniform vec4 uDetailRect; uniform float uHasDetail;
  uniform sampler2D uRiver;
  uniform vec3 uPhotoLight; uniform float uFlash;
  varying vec3 vW; varying vec2 vFlow; varying float vSteep; varying float vCoh;
  ${NOISE}
  ${ATMOS}
  ${FLOW}
  vec3 photoAt(vec2 xz) {
    vec3 c = pow(texture2D(uPhoto, (xz - uPhotoRect.xy) / uPhotoRect.zw).rgb, vec3(2.2));
    if (uHasDetail > 0.5) c = pow(texture2D(uDetail, clamp((xz - uDetailRect.xy) / uDetailRect.zw, 0.0, 1.0)).rgb, vec3(2.2));
    return c;
  }
  void main() {
    vec3 col = photoAt(vW.xz);
    vec3 rf = texture2D(uRiver, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw).rgb;
    vec3 pw = pow(max(col, 0.0), vec3(1.0 / 2.2));
    float lumP = dot(pw, vec3(0.3, 0.5, 0.2));
    // where the photo shows water (the same test as the painted rivers): grey-turquoise water
    // or white water, not green banks, dry gravel, roads or deep forest shadow
    float veg = smoothstep(0.015, 0.05, pw.g - max(pw.r, pw.b) * 0.98);
    float darkForest = (1.0 - smoothstep(0.1, 0.2, lumP)) * smoothstep(-0.01, 0.02, pw.g - pw.b);
    float bigR = step(0.5, rf.b);
    float turq = (pw.b - pw.r) + 0.6 * (pw.g - pw.r);
    float wet = smoothstep(0.005, 0.045, turq) * (1.0 - smoothstep(0.7, 0.86, lumP));
    float white = smoothstep(0.7, 0.85, lumP) * smoothstep(-0.01, 0.02, pw.b - pw.r);
    float evidence = smoothstep(0.012, 0.045, pw.b - pw.r) * smoothstep(0.15, 0.3, lumP);
    float m = mix(smoothstep(0.2, 0.46, rf.b) * evidence, smoothstep(0.5, 0.8, rf.b) * max(wet, white * 0.9), bigR);
    m *= (1.0 - veg) * (1.0 - darkForest * 0.8);
    if (m < 0.01) discard;
    vec2 fd = vFlow, fs = vec2(-fd.y, fd.x);
    float steepR = vSteep;
    float footG = length(fwidth(vW.xz));
    float fineK = 1.0 - smoothstep(0.12, 0.55, footG);
    // banks: shallow, lighter water and a line of foam where the water ends to either side
    vec3 pL = pow(max(photoAt(vW.xz + fs * 3.0), 0.0), vec3(1.0 / 2.2));
    vec3 pR = pow(max(photoAt(vW.xz - fs * 3.0), 0.0), vec3(1.0 / 2.2));
    float wL = smoothstep(0.0, 0.04, (pL.b - pL.r) + 0.6 * (pL.g - pL.r)) * (1.0 - smoothstep(0.015, 0.05, pL.g - max(pL.r, pL.b) * 0.98));
    float wR = smoothstep(0.0, 0.04, (pR.b - pR.r) + 0.6 * (pR.g - pR.r)) * (1.0 - smoothstep(0.015, 0.05, pR.g - max(pR.r, pR.b) * 0.98));
    float bank = clamp(1.0 - min(wL, wR) * 1.2, 0.0, 1.0) * (1.0 - smoothstep(0.75, 1.0, m) * 0.4);
    float wB = smoothstep(0.06, 0.42, steepR);
    vec2 P0, P1, B0, B1; float k0, k1;
    flowPhases(vW.xz, fd, 1.9 * vCoh, uTime, P0, P1, k0, k1, 0.0);
    flowPhases(vW.xz, fd, 4.8 * vCoh, uTime, B0, B1, k0, k1, 50.0);
    #define RH(P) (vnoise(P * 0.16) * 0.42 + vnoise(P * 0.45 + 4.0) * 0.33 + vnoise(P * 1.2 + 9.0) * 0.17 * mix(0.4, 1.0, fineK) + vnoise(P * 3.2 + 2.0) * 0.08 * fineK)
    #define RG(P) (vec2(RH((P + vec2(0.5, 0.0))) - RH(P), RH((P + vec2(0.0, 0.5))) - RH(P)) / 0.5)
    vec2 gA = RG(P0) * k0 + RG(P1) * k1;
    vec2 gB = wB > 0.01 ? RG(B0) * k0 + RG(B1) * k1 : vec2(0.0);
    vec2 gq = mix(gA, gB * 1.1, wB) * (0.8 + steepR * 0.5);
    // the surface's own tilt (from the displaced mesh) on top of the ripples
    vec3 geoN = normalize(cross(dFdx(vW), dFdy(vW)));
    if (geoN.y < 0.0) geoN = -geoN;
    float swAmp = smoothstep(0.12, 0.55, steepR) * (1.0 - bank * 0.6);
    float ridge = 1.0 - abs(2.0 * (vnoise(vW.xz * 0.38 + 3.0) * 0.65 + vnoise(vW.xz * 0.95 + 7.0) * 0.35) - 1.0);
    vec3 wn = normalize(vec3(-gq.x, 1.0, -gq.y) + vec3(geoN.x, 0.0, geoN.z) * 1.2);
    vec3 vv = normalize(cameraPosition - vW);
    vec3 base = mix(col, col * vec3(0.92, 1.0, 1.04), 0.6);
    base = mix(base, base * 1.12 + vec3(0.01, 0.015, 0.02), 0.5);
    vec3 deep = base * vec3(0.8, 0.95, 1.0) * 0.86;
    float pebbles = vnoise(vW.xz * 1.3) * 0.6 + vnoise(vW.xz * 3.1) * 0.4;
    vec3 shallow = (base * 1.1 + vec3(0.02, 0.022, 0.018)) * mix(1.0, 0.88 + 0.2 * pebbles, fineK);
    base = mix(deep, shallow, bank * 0.8);
    vec2 sunXZ = normalize(uSunDir.xz + 1e-4);
    base *= 0.84 + 0.36 * clamp(dot(vec2(wn.x, wn.z), sunXZ) * 2.4 + 0.45, 0.0, 1.0);
    float fres = 0.03 + 0.97 * pow(1.0 - max(dot(wn, vv), 0.0), 5.0);
    vec3 water = mix(base, uSkyColor * 1.25 + vec3(0.04), clamp(fres, 0.0, 0.4));
    #define STREAK(P) (vnoise((P) * 0.5) * 0.65 + vnoise((P) * 1.3 + 5.0) * 0.35)
    float sA0 = (STREAK(P0) + STREAK(P0 - fd * 1.6) + STREAK(P0 - fd * 3.2) + STREAK(P0 - fd * 4.8)) * 0.25;
    float sA1 = (STREAK(P1) + STREAK(P1 - fd * 1.6) + STREAK(P1 - fd * 3.2) + STREAK(P1 - fd * 4.8)) * 0.25;
    float st = sA0 * k0 + sA1 * k1;
    if (wB > 0.01) {
      float sB0 = (STREAK(B0) + STREAK(B0 - fd * 2.0) + STREAK(B0 - fd * 4.0)) / 3.0;
      float sB1 = (STREAK(B1) + STREAK(B1 - fd * 2.0) + STREAK(B1 - fd * 4.0)) / 3.0;
      st = mix(st, sB0 * k0 + sB1 * k1, wB);
    }
    float streaks = smoothstep(0.6, 0.78, st) * 0.55;
    float rough = smoothstep(0.1, 0.5, steepR) + white;
    float chop = rough > 0.01 ? (vnoise(B0 * 0.6 + 2.0) * 0.6 + vnoise(B0 * 1.5) * 0.4) * k0 + (vnoise(B1 * 0.6 + 2.0) * 0.6 + vnoise(B1 * 1.5) * 0.4) * k1 : 0.0;
    // white caps on the standing waves: on their crests, flickering as the water tumbles
    float caps = swAmp * smoothstep(0.72, 0.96, ridge + (vnoise(vW.xz * 0.8 + uTime * vec2(0.9, 1.3)) - 0.5) * 0.35);
    float bankFoam = bank * smoothstep(0.5, 0.78, st + (vnoise(vW.xz * 0.6 + uTime * 0.2) - 0.5) * 0.3) * 0.7;
    float foam = clamp(max(max(streaks, smoothstep(0.55, 0.8, chop) * clamp(rough, 0.0, 1.0) * 0.85), max(caps, bankFoam)), 0.0, 1.0);
    water = mix(water, vec3(0.88, 0.92, 0.94) * (0.78 + 0.22 * lumP), foam);
    float sun = max(dot(wn, uSunDir), 0.0);
    float cs = cloudShadow(vW.xz);
    vec3 c = water * uPhotoLight * (0.7 + 0.45 * sun) * (1.0 - 0.38 * cs);
    float sparkle = pow(vnoise(P0 * 1.4) * k0 + vnoise(P1 * 1.4) * k1, 10.0) * 1.2 * fineK * fineK;
    float rs = max(dot(reflect(-uSunDir, wn), vv), 0.0);
    c += uSunColor * (pow(rs, 220.0) * 1.4 + sparkle * pow(rs, 8.0)) * (1.0 - foam) * mix(0.5, 1.0, fineK) * 0.9 * (1.0 - cs);
    c += vec3(1.5, 1.6, 2.0) * uFlash * 0.3;
    c = applyHaze(c, vW);
    gl_FragColor = vec4(c, clamp(m * 1.15, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;


// The river as it looks from a bird's height: milky, blue-grey glacial water whose outline is known (river.py), carrying the shared waves down the current.
// The waves are read from their tile in the river's own direction, so a dozen texture reads do what sixty rounds of noise did before.
const FS2 = /* glsl */`
  precision highp float;
  uniform sampler2D uPhoto; uniform vec4 uPhotoRect; uniform sampler2D uDetail; uniform vec4 uDetailRect; uniform float uHasDetail;
  uniform sampler2D tWave, uMask; uniform vec3 uMaskRect; uniform vec3 uPhotoLight; uniform float uFlash;
  varying vec3 vW; varying vec2 vFlow; varying float vSteep; varying float vCoh;
  ${NOISE}
  ${ATMOS}
  ${FLOW}
  float maskAt(vec2 p) { return texture2D(uMask, (p - uMaskRect.xy) / uMaskRect.z).r; }
  void main() {
    float m = maskAt(vW.xz); if (m < 0.06) discard;
    vec2 fd = normalize(vFlow + vec2(1e-4, 0.0)), fs = vec2(-fd.y, fd.x); float foot = length(fwidth(vW.xz)), camD = length(cameraPosition - vW), fine = 1.0 - smoothstep(0.15, 0.9, foot);
    // how far off the bank is, to either side: shallow and quieter there
    float side = min(maskAt(vW.xz + fs * 3.5), maskAt(vW.xz - fs * 3.5)), bank = 1.0 - smoothstep(0.1, 0.95, side) * smoothstep(0.35, 0.95, m);
    // the photo's own light and dark, broad: where it is white the river tumbles there every day of the year
    vec2 duv = (vW.xz - uDetailRect.xy) / uDetailRect.zw; vec3 ph = uHasDetail > 0.5 ? texture2D(uDetail, clamp(duv, 0.0, 1.0), 2.0).rgb : texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw).rgb;
    float lum = dot(ph, vec3(0.3, 0.5, 0.2)), white = smoothstep(0.66, 0.84, lum), rapid = clamp(smoothstep(0.10, 0.45, vSteep) * 0.8 + white * 0.7, 0.0, 1.0), go = vCoh;
    // waves that ride the current: two staggered copies that cross-fade, stretched along the flow where it runs fast
    const mat2 RT = mat2(0.78, 0.626, -0.626, 0.78); vec2 P0, P1; float k0, k1; flowPhases(vW.xz, fd, mix(1.6, 4.4, rapid) * go, uTime, P0, P1, k0, k1, 0.0);
    vec2 sl = (texture2D(tWave, P0 / ${TB.toFixed(1)}).zw + (texture2D(tWave, RT * P0 / 23.7).zw * RT) * 0.8) * k0 + (texture2D(tWave, P1 / ${TB.toFixed(1)}).zw + (texture2D(tWave, RT * P1 / 23.7).zw * RT) * 0.8) * k1;
    // and the bed's own: standing waves over boulders, which hold their place while the water runs through them
    vec2 bed = texture2D(tWave, vW.xz / 17.3, 1.0).xy * 2.4; sl = sl * mix(0.35 + 0.45 * go, 1.6, rapid) + bed * rapid * 1.6; sl *= 1.0 - bank * 0.35;
    vec3 gN = normalize(cross(dFdx(vW), dFdy(vW))); if (gN.y < 0.0) gN = -gN; vec3 n = normalize(vec3(-sl.x, 1.0, -sl.y) + vec3(gN.x, 0.0, gN.z) * 0.8), v = normalize(cameraPosition - vW);
    // the water: glacial flour hangs in it, so it is pale and hardly clear; over the shallows the stones show through
    vec3 pc = pow(ph, vec3(2.2)); float pl = dot(pc, vec3(0.3, 0.5, 0.2)); vec3 body = mix(pc, vec3(0.62, 1.06, 1.16) * clamp(pl, 0.06, 0.30), 0.72) * mix(0.78, 0.52, smoothstep(0.1, 0.45, pl)); float still = 1.0 - go; body = mix(body, pc * vec3(0.8, 1.0, 1.1), still * 0.7);
    float pebb = vnoise(vW.xz * 1.7) * 0.6 + vnoise(vW.xz * 4.1) * 0.4; body = mix(body, body * (0.72 + 0.6 * pebb) * vec3(1.12, 1.04, 0.92), bank * fine * 0.8);
    body *= 0.92 + 1.25 * dot(sl, normalize(uSunDir.xz + 1e-4));
    float cs = cloudShadow(vW.xz), sun = max(dot(n, uSunDir), 0.0); vec3 lit = uPhotoLight * (0.7 + 0.45 * sun) * (1.0 - 0.38 * cs);
    vec3 c = body * lit;
    // what it mirrors: the sky, and near the banks the dark of the trees and the bank itself
    float nv = max(dot(n, v), 0.0), fr = 0.02 + 0.98 * pow(1.0 - nv, 4.4) / 1.55; vec3 rd = reflect(-v, n); vec3 sky = mix(mix(uHaze, uSkyColor * 1.2, 0.35), uSkyColor * 0.8, pow(clamp(rd.y, 0.0, 1.0), 0.6)); float up = smoothstep(0.05, 0.55, rd.y);
    sky *= mix(mix(0.30, 0.62, side), 1.0, up); c = mix(c, sky, fr * 0.86);
    // foam: drawn out in threads along the current, whole sheets of it in the rapids, a lace of it caught along the bank
    float th = (vnoise(P0 * 0.55) * 0.5 + vnoise(P0 * 0.55 - fd * 0.8) * 0.5) * k0 + (vnoise(P1 * 0.55) * 0.5 + vnoise(P1 * 0.55 - fd * 0.8) * 0.5) * k1; float lace = fine > 0.0 ? (vnoise(P0 * 2.7) * k0 + vnoise(P1 * 2.7) * k1) : 0.5; th = th * 0.68 + lace * 0.32 + dot(bed, bed) * 2.5 * rapid;
    float foam = smoothstep(mix(0.74, 0.47, rapid), mix(0.92, 0.72, rapid), th) * mix(0.5, 0.95, rapid) * go; foam = max(foam, bank * smoothstep(0.62, 0.85, th) * 0.45 * go);
    foam = mix(foam, rapid * 0.5 + 0.03 * go, smoothstep(2.0, 6.0, foot)); c = mix(c, vec3(0.80, 0.85, 0.87) * lit, foam);
    vec3 h = normalize(uSunDir + v); float c2 = max(dot(n, h), 0.0); c2 *= c2; float m2 = 0.012 + 0.02 * smoothstep(0.2, 3.0, foot); c += uSunColor * min(exp((c2 - 1.0) / (max(c2, 0.02) * m2)) / (3.14159 * m2) * 0.02 * 0.25 / max(nv, 0.15), 2.5) * (1.0 - cs) * (1.0 - foam);
    c += vec3(1.5, 1.6, 2.0) * uFlash * 0.2; c = applyHaze(c, vW);
    gl_FragColor = vec4(c, smoothstep(0.10, 0.62, m));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
