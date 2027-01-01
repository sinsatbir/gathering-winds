// The trees. Close by, each is a real 3D model; from about a hundred metres on, a photograph of that same model: each species was pictured once
// from four sides and three heights (tools/trees), and the picture that fits the view is stood up where the tree grows. Stored are the leaves' and
// bark's own colours, how much sky reaches each spot and which way it faces, so the sun, the season, clouds, haze and the mountains' shadow fall on
// it as on everything else. Two triangles a tree: a whole valley of forest costs less than a handful of close ones.
import * as THREE from 'three';
import { outOfSight } from './horizon.js';
import { CITY } from './world.js';
import { NOISE_TEX as NOISE, ATMOS, WIND, BOUNCE, BNC } from './glsl.js';

const COLS = 12, Q = 500, BASE = 'data/trees/';
// what is the same for a tree close by and far off: its own shade of green (nudged towards its crown in the photo), the seasons, the light at its foot
const TREE = /* glsl */`
  vec3 gainOf(vec3 tint0, float fall, vec4 col, float far) {
    vec3 tint = pow(tint0, vec3(2.2)), photo = pow(clamp(col.rgb * 1.05, 0.0, 1.0), vec3(2.2)); float seed = col.a, green = smoothstep(0.005, 0.04, col.g - max(col.r, col.b) * 0.97), pl = dot(photo, vec3(0.3, 0.59, 0.11)), tl = dot(tint, vec3(0.3, 0.59, 0.11));
    vec3 b = mix(tint, photo * clamp(tl / max(pl, 1e-4), 0.6, 2.2), green * 0.5) * (0.78 + 0.44 * fract(seed * 7.7)); b = mix(b, photo * 0.9, 0.75 * far);      // (towards the edge of the drawn wood it takes on the photograph's own colours, so no line shows)
float bl = dot(b, vec3(0.3, 0.59, 0.11)) / max(tl, 1e-4); b = clamp(b, tint * bl * vec3(0.8, 0.85, 0.5), tint * bl * vec3(mix(1.5, 1.8, far), 1.2, mix(1.05, 1.6, far)));      // (the photo makes a tree lighter, darker or more olive, but its shadows make none purple)
    if (fall > 1.5) b = mix(b, pow(vec3(0.78, 0.55, 0.16), vec3(2.2)), uSeason.x * 0.9); else if (fall > 0.5) b = mix(b, seed > 0.6 ? vec3(0.302, 0.029, 0.002) : vec3(0.401, 0.133, 0.006), uSeason.x * 0.85);
    if (fall > 0.5) b = mix(b, vec3(0.106, 0.076, 0.056), uSeason.y); return b / tint * (1.0 - 0.15 * uWet);
  }
  // in a gust the leaves turn up their pale undersides (a beech or maple far more than a spruce): a shimmer that runs through the wood
  vec3 turned(float g, float fall) { return 1.0 + (g - 0.28) * mix(vec3(0.10, 0.10, 0.09), vec3(0.24, 0.21, 0.22), step(0.5, fall) * (1.0 - uSeason.y)); }
  varying vec4 vB;
  void lightAt(vec2 xz, out vec3 l0, out vec3 l1) {
    vB = bounceAt(xz); vB.rgb *= uPhotoLight;
    float cs = cloudShadow(xz), ls = landSun(xz); vec3 sh = mix(vec3(0.72, 0.8, 0.95), vec3(1.0), ls);
    l0 = uPhotoLight * (1.0 - 0.15 * cs) * sh; l1 = uPhotoLight * ls * (1.0 - 0.6 * cs) * (1.0 - 0.15 * cs) * sh; l0 += vec3(1.5, 1.6, 2.0) * uFlash;
  }`;
const SHADE = /* glsl */`
  float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  varying vec4 vB;
  ${BNC}
  vec3 shade(vec3 alb, vec3 n, float sky, float leaf, vec3 l0, vec3 l1) {
    float sk = smoothstep(0.12, 0.95, sky), fresh = max(uSeason.y * 0.55, uSeason.w * 0.75), sn = fresh * smoothstep(0.35, 0.8, n.y + sky * 0.35 - 0.1) * leaf;
    vec3 c = mix(alb, vec3(0.579, 0.629, 0.736), clamp(sn, 0.0, 1.0)); float s = dot(n, uSunDir);
    return c * (l0 * (0.10 + 0.52 * sk) * (0.85 + 0.3 * n.y) * bncSky(vB, n) + bncLight(vB, n) * (0.35 + 0.65 * sk) + l1 * (1.3 * max(s, 0.0) + 0.22 * leaf * max(-s, 0.0)) * (0.12 + 1.05 * sk));      // (a little sunlight comes through the leaves from behind)
  }`;

export class FarWood {
  constructor(group, u, species, map, phone) {
    this.group = group; this.ready = false; this.failed = false; const K = this.kinds = Object.keys(species); this.n = K.length; this.species = species; this.models = {}; this.nearMat = {};
    const all = { uSunDir: u.uSunDir, uSunColor: u.uSunColor, uSkyColor: u.uSkyColor, uHaze: u.uHaze, uWallTex: u.uWallTex, uWallRect: u.uWallRect, uWallOn: u.uWallOn, uGold: u.uGold, uMistTex: u.uMistTex, uMistRect: u.uMistRect, uMistOn: u.uMistOn, uFogDensity: u.uFogDensity, uDamp: u.uDamp, uLandTex: u.uLandTex, uLandRect: u.uLandRect, uLandOn: u.uLandOn, uBncTex: u.uBncTex, uBncRect: u.uBncRect, uBncOn: u.uBncOn,
      uNoiseTex: u.uNoiseTex, uTime: u.uTime, uCloudWind: u.uCloudWind, uCloudCover: u.uCloudCover, uPhotoLight: u.uPhotoLight, uSeason: u.uSeason, uWet: u.uWet, uFlash: u.uFlash, uNight: u.uNight, uNear: { value: 100 }, tLeaf: { value: null } };
    this.all = all; this.uni = { ...all, uReach: { value: 1500 }, tColour: { value: null }, tForm: { value: null }, uCell: { value: new THREE.Vector2(160, 256) }, uRows: { value: 1 }, uHalf: { value: K.map(() => 0.3) }, uRow: { value: K.map(() => 0) }, uTint: { value: K.map((k) => new THREE.Vector3(...species[k].tint)) }, uFall: { value: K.map((k) => species[k].fall || 0) } };
    this.quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
    this.mat = this._material(); this._load(map, phone).then(() => { this.ready = true; }).catch((e) => { this.failed = true; console.warn('trees: ' + e.message); });      // (without the pictures the plain trees simply reach further)
  }
  async _load(map, phone) {
    const get = (f) => fetch(BASE + map + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r; }), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    const tex = async (f, srgb, w, h) => {
      const b = await get(f).then((r) => r.blob()); let bmp = null; if (phone) try { bmp = await createImageBitmap(b, { ...o, resizeWidth: w >> 1, resizeHeight: h >> 1, resizeQuality: 'high' }); } catch (e) { bmp = null; } if (!bmp) bmp = await createImageBitmap(b, o);
      const t = new THREE.Texture(bmp); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; t.needsUpdate = true; return t;
    };
    const buf = await get('-near.bin').then((r) => r.arrayBuffer()), hl = new DataView(buf).getUint32(0, true), M = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), [cw, ch] = M.cell, at = 4 + hl, names = Object.keys(M.kinds);
    const [c, f, l] = await Promise.all([tex('-colour.webp', true, cw * COLS, ch * M.rows), tex('-form.webp', false, cw * COLS, ch * M.rows), tex('-leaf.webp', true, 1536, 512 * Math.ceil(names.length / 3))]);
    this.uni.tColour.value = c; this.uni.tForm.value = f; this.all.tLeaf.value = l; this.uni.uCell.value.set(c.image.width / COLS, c.image.height / M.rows); this.uni.uRows.value = M.rows;
    for (const k of names) {
      const m = M.kinds[k], i = this.kinds.indexOf(k), g = new THREE.BufferGeometry(), A = (T, n, j, w, norm) => new THREE.BufferAttribute(new T(buf, at + m.off[j], n * w), w, norm); this.uni.uHalf.value[i] = m.hw; this.uni.uRow.value[i] = m.row;
      g.setAttribute('position', A(Int16Array, m.nv, 0, 4, true)); g.setAttribute('aNS', A(Int8Array, m.nv, 1, 4, true)); g.setAttribute('uv', A(Uint16Array, m.nv, 2, 2, true)); g.setAttribute('aCol', A(Uint8Array, m.nv, 3, 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at + m.off[4], m.ni), 1)); this.models[k] = g; this.nearMat[k] = this._near(k);
    }
  }
  settled() { return this.ready || this.failed; }
  // the close models: only the nearest few (most), gathered afresh as the bird moves or looks about. Each is turned to show the very side its picture
  // showed when it takes over, so nothing changes shape. How near is near follows from how many there are, and drifts, it never jumps
  close(cam, dir, near, most, tiles) {
    if (!this.ready) return; const S = this.pool || (this.pool = {}), at = this.at || (this.at = new THREE.Vector3(1e9, 0, 0)), look = this.look || (this.look = new THREE.Vector3()), N = this.all.uNear, D = this.span || 1; this.tick = (this.tick || 0) + 1;
    N.value += Math.max(-0.6, Math.min(0.6, (D - N.value) * 0.04)); if (N.value > (this.most || near)) N.value = this.most || near;
    if (this.tick % 3 || (at.distanceToSquared(cam) < 9 && look.dot(dir) > 0.996 && this.tick % 30)) return; at.copy(cam); look.copy(dir); const L = [], R = Math.min(near, N.value + 25);
    for (const t of tiles.values()) for (const m of t.blocks) {
      const u = m.userData; if (cam.y - u.top > R || Math.hypot(u.c[0] - cam.x, u.c[1] - cam.z) > R + u.B * 0.75) continue; const P = u.places.iPos.array;
      for (let k = 0, n = u.n; k < n; k++) { const x = P[k * 4] - cam.x, z = P[k * 4 + 2] - cam.z; if (x * x + z * z > R * R) continue; const y = P[k * 4 + 1] + P[k * 4 + 3] * 0.5 - cam.y, d = Math.sqrt(x * x + y * y + z * z); if (d < R && (d < 45 || !outOfSight(P[k * 4], P[k * 4 + 1], P[k * 4 + 2], P[k * 4 + 3] * 0.6, P[k * 4 + 3])) && (d < 45 || x * dir.x + y * dir.y + z * dir.z > d * 0.1)) L.push([d, u, k, Math.atan2(-x, -z), Math.asin(-y / d) * 57.3]); }
    }
    L.sort((a, b) => a[0] - b[0]); const cap = Math.round(most * 1.7); this.span = L.length > most ? L[most][0] : R + 5 < near ? N.value + 25 : near; this.most = L.length > cap ? L[cap][0] : near; if (L.length > cap) L.length = cap;
    const by = {}; for (const e of L) (by[e[1].kind] || (by[e[1].kind] = [])).push(e); const was = this.turns || new Map(), now = this.turns = new Map();
    for (const k in this.models) {
      const l = by[k], q = S[k]; if (!l) { if (q) q.visible = false; continue; }
      const m = q || (S[k] = this._pool(k)), g = m.geometry, A = g.attributes; let n = 0;
      for (const [, u, i, b, pitch] of l) {
        if (n >= 700) break; for (let c = 0; c < 4; c++) { A.iPos.array[n * 4 + c] = u.places.iPos.array[i * 4 + c]; A.iCol.array[n * 4 + c] = u.places.iCol.array[i * 4 + c]; }
        const id = u.id * 65536 + i; let th = was.get(id); if (th === undefined) { const s = Math.floor(u.places.iCol.array[i * 4 + 3] * 255) / 255, fr = (v) => v - Math.floor(v), f = fr(s * 5.3) < 0.5 ? -1 : 1, row = pitch < 25 ? 0 : pitch < 57 ? 1 : 2; th = f * (10 + ((b - f * (Math.floor(fr(s * 31) * 3.999) * 1.570796 + 0.4 + row * 0.2)) % 6.2831853 + 6.2831853) % 6.2831853); }
        now.set(id, th); A.iTurn.array[n] = th; n++;
      }
      for (const a of [A.iPos, A.iCol, A.iTurn]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } g.instanceCount = n; m.visible = true;
    }
  }
  _pool(kind) {
    const b = this.models[kind], g = new THREE.InstancedBufferGeometry(); for (const a of ['position', 'aNS', 'uv', 'aCol']) g.setAttribute(a, b.attributes[a]); g.setIndex(b.index);
    for (const a of ['iPos', 'iCol']) g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(2800), 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iTurn', new THREE.InstancedBufferAttribute(new Float32Array(700), 1).setUsage(THREE.DynamicDrawUsage)); const m = new THREE.Mesh(g, this.nearMat[kind]); m.frustumCulled = false; this.group.add(m); return m;
  }
  // L: flat list of x, y, z, height, r, g, b (0..1), seed, kind, rank (0..1: which trees go first when the wood is thinned with distance)
  *add(L, out) {
    const M = new Map(); for (let i = 0; i < L.length; i += 10) { const k = `${Math.floor(L[i] / Q)},${Math.floor(L[i + 2] / Q)}`; (M.get(k) || M.set(k, []).get(k)).push(i); }
    for (const [key, I] of M) {
      yield; I.sort((a, b) => L[a + 9] - L[b + 9]); const n = I.length, P = new Float32Array(n * 4), C = new Uint8Array(n * 4), A = new Uint8Array(n * 4); let lo = Infinity, hi = -Infinity;
      I.forEach((i, j) => { P.set([L[i], L[i + 1], L[i + 2], L[i + 3]], j * 4); C.set([L[i + 4] * 255, L[i + 5] * 255, L[i + 6] * 255, L[i + 7] * 255], j * 4); A.set([L[i + 8], L[i + 9] * 255, 0, 0], j * 4); lo = Math.min(lo, L[i + 1]); hi = Math.max(hi, L[i + 1] + L[i + 3]); });
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', this.quad); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iCol', new THREE.InstancedBufferAttribute(C, 4, true)); g.setAttribute('iKind', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
      const [a, b] = key.split(',').map(Number), c = new THREE.Vector3((a + 0.5) * Q, (lo + hi) / 2, (b + 0.5) * Q); g.boundingSphere = new THREE.Sphere(c, Math.hypot(Q * 0.72, (hi - lo) / 2 + 12));
      const m = new THREE.Mesh(g, this.mat); m.userData = { c, n, crown: true }; m.visible = false; this.group.add(m); out.push(m);
    }
  }
  drop(list) { for (const m of list) { this.group.remove(m); m.geometry.dispose(); } }
  update(cam, reach, list) { this.uni.uReach.value = reach;      // every tree within the set distance is drawn, however far: thinned out with distance, they grew in as the bird came closer
    for (const m of list) { const U = m.userData, d = Math.hypot(U.c.x - cam.x, U.c.z - cam.z), d0 = Math.max(0, d - Q * 0.72); m.visible = this.ready && d0 < reach; }
  }
  _near(kind) {
    const s = this.species[kind];
    return new THREE.ShaderMaterial({ uniforms: { ...this.all, uTint1: { value: new THREE.Vector3(...s.tint) }, uFall1: { value: s.fall || 0 } }, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        attribute vec4 iPos; attribute vec4 iCol; attribute float iTurn; attribute vec4 aCol; attribute vec4 aNS;
        uniform float uNear, uWet, uFall1, uFlash, uNight; uniform vec3 uTint1, uPhotoLight; uniform vec4 uSeason;
        ${NOISE}
        ${ATMOS}
        ${BOUNCE}
        ${WIND}
        ${TREE}
        varying vec2 vUv; varying vec4 vA; varying vec3 vN, vGain, vL0, vL1; varying vec4 vHz; varying vec3 vF;
        void main() {
          float h = iPos.w, seed = iCol.a, d = length(iPos.xyz + vec3(0.0, 0.5 * h, 0.0) - cameraPosition), fade = 1.0 - smoothstep(uNear * 0.7, uNear, d + seed * uNear * 0.3);
          if (fade <= 0.004) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
          float flip = sign(iTurn), a = abs(iTurn) - 10.0, wide = 0.88 + 0.24 * seed; mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a)); vec3 p = position * (32767.0 / 16384.0); p.x *= flip; p.xz = R * p.xz * wide; vec4 n4 = aNS; vec3 n = n4.xyz; n.x *= flip; n.xz = R * n.xz;
          // the whole tree leans with the gust, its outer boughs swing on their own, and the leaves flutter
          float leafy = uFall1 > 0.5 ? 1.0 : 0.6, gu = gust(iPos.xz), t = uTime * (1.7 + seed * 0.5) + seed * 40.0, bend = p.y * p.y, out_ = min(length(p.xz) * 4.0, 1.0);
          vec2 push = treeWind(iPos.xz, h, seed, gu, leafy) * bend; float k = min(1.0, 9.0 / h);
          p += vec3(sin(t + p.z * 7.0 + p.y * 5.0), 0.7 * sin(t * 1.3 + p.x * 9.0 + 2.0), sin(t * 0.9 + p.x * 8.0 + 1.0)) * (0.0016 + 0.0062 * gu) * out_ * leafy;
          p += vec3(sin(t * 5.3 + p.z * 61.0 + p.y * 47.0), sin(t * 6.1 + p.x * 53.0), 0.0) * aCol.a * (0.0008 + 0.0028 * gu) * k * leafy;
          vec3 w = iPos.xyz + p * h; w.xz += push; w.y -= dot(push, push) / max(h, 3.0) * 0.5; vUv = uv; vA = vec4(aCol.a > 0.5 ? aCol.rgb * 2.0 : aCol.rgb * aCol.rgb, aCol.a); vN = n; vGain = gainOf(uTint1, uFall1, iCol, 0.0) * turned(gu, uFall1); lightAt(iPos.xz, vL0, vL1);${CITY ? ` vL0 = vL0 * 1.5 + vec3(1.0, 0.70, 0.40) * uNight;` : ''} vHz = hazeAt(w); vF = vec3(fade, max(n4.w, 0.0), uFall1 > 0.5 ? uSeason.y : 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tLeaf; uniform vec3 uSunDir; uniform vec4 uSeason;
        varying vec2 vUv; varying vec4 vA; varying vec3 vN, vGain, vL0, vL1; varying vec4 vHz; varying vec3 vF;
        ${SHADE}
        void main() {
          if (vF.x < 0.999 && grain(gl_FragCoord.xy) > vF.x) discard; vec3 alb = vA.rgb;
          if (vA.a > 0.5) { vec4 t = texture2D(tLeaf, vUv); float lod = log2(max(max(fwidth(vUv.x), fwidth(vUv.y)) * 1536.0, 1.0)); if (t.a * (1.0 + lod * 0.32) * (1.0 - 0.85 * vF.z) < 0.45) discard; alb = t.rgb * vA.rgb * vGain; }
          vec3 n = normalize(vN); if (!gl_FrontFacing && vA.a > 0.5) n = normalize(mix(n, -n, 0.25)); vec3 c = shade(alb, n, vF.y, vA.a, vL0, vL1);
          gl_FragColor = vec4(c * vHz.a + vHz.rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
  }
  _material() {
    const N = this.n;
    return new THREE.ShaderMaterial({ uniforms: this.uni, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        attribute vec4 iPos; attribute vec4 iCol; attribute vec4 iKind;
        uniform float uNear, uReach, uHalf[${N}], uRow[${N}], uFall[${N}], uWet, uFlash, uNight; uniform vec3 uTint[${N}]; uniform vec3 uPhotoLight; uniform vec4 uSeason;
        ${NOISE}
        ${ATMOS}
        ${BOUNCE}
        ${WIND}
        ${TREE}
        varying vec2 vC, vY; varying vec3 vCell; varying float vMix; varying vec3 vGain, vL0, vL1, vR, vU, vD; varying vec4 vHz; varying vec3 vF;
        void main() {
          float h = iPos.w, seed = iCol.a, d = length(iPos.xz - cameraPosition.xz); vec3 c = iPos.xyz + vec3(0.0, 0.5 * h, 0.0);
          float inn = smoothstep(uNear * 0.7, uNear, length(c - cameraPosition) + seed * uNear * 0.3);                            // takes over tree by tree from the close ones
          float outer = 1.0 - smoothstep(uReach * 0.9, uReach, d + seed * uReach * 0.05);
          if (inn * outer <= 0.004) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
          int k = int(iKind.x + 0.5); float hw = uHalf[k];
          vec3 D = normalize(cameraPosition - c), R = normalize(vec3(D.z, 0.0, -D.x) + vec3(1e-4, 0.0, 0.0)), U = cross(D, R);
          float pitch = degrees(asin(clamp(D.y, -1.0, 1.0))), row = pitch < 25.0 ? 0.0 : pitch < 57.0 ? 1.0 : 2.0, flip = fract(seed * 5.3) < 0.5 ? -1.0 : 1.0, wide = 0.88 + 0.24 * seed, col = floor(fract(seed * 31.0) * 3.999);
          float e1 = 25.0, e2 = 57.0, go = row < 0.5 ? smoothstep(e1 - 9.0, e1 + 9.0, pitch) : row < 1.5 ? (pitch < 41.0 ? smoothstep(e1 - 9.0, e1 + 9.0, pitch) - 1.0 : smoothstep(e2 - 9.0, e2 + 9.0, pitch)) : smoothstep(e2 - 9.0, e2 + 9.0, pitch) - 1.0;      // above 0: towards the next higher view, below 0: towards the lower one
          float other = clamp(row + sign(go), 0.0, 2.0); vMix = abs(go); vCell = vec3(row * 4.0 + col, uRow[k], other * 4.0 + col);
          // how tall the tree stands in the view, and in each picture: the pictures are stretched to agree
          float pr = radians(max(pitch, 0.0)), tall = cos(pr) + sin(pr) * hw * 1.6; vec2 p0 = radians(vec2(row, other) * 32.0 + 10.0), ti = cos(p0) + sin(p0) * hw * 1.6; float yy = position.y * max(1.0, tall / min(ti.x, ti.y));
          vC = vec2(position.x * flip * 0.5 + 0.5, 0.0); vY = vec2(-yy * ti / tall) * 0.5 + 0.5;
          vec3 w = c + R * position.x * hw * h * wide + U * yy * 0.62 * h + D * min(hw * h * 0.6, 5.0); float gu = gust(iPos.xz);
          if (d < 1300.0) { vec2 push = treeWind(iPos.xz, h, seed, gu, uFall[k] > 0.5 ? 1.0 : 0.62); float t01 = clamp((w.y - iPos.y) / h, 0.0, 1.2); w.xz += push * (row > 1.5 ? 0.8 : t01 * mix(1.0, t01, 0.5)); }      // (the same gust that moves the close ones)
          vR = R * flip; vU = U; vD = D;
          vGain = gainOf(uTint[k], uFall[k], iCol, smoothstep(0.45, 1.0, d / uReach)) * turned(gu, uFall[k]); lightAt(iPos.xz, vL0, vL1);${CITY ? ` vL0 = vL0 * 1.5 + vec3(1.0, 0.70, 0.40) * uNight;` : ''}
          vHz = hazeAt(c); vF = vec3(1.0 - inn, outer, uFall[k] > 0.5 ? uSeason.y : 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tColour, tForm; uniform vec2 uCell; uniform float uRows; uniform vec3 uSunDir; uniform vec4 uSeason;
        varying vec2 vC, vY; varying vec3 vCell; varying float vMix; varying vec3 vGain, vL0, vL1, vR, vU, vD; varying vec4 vHz; varying vec3 vF;
        ${SHADE}
        void main() {
          float dt = grain(gl_FragCoord.xy); if (dt < vF.x || dt > vF.y) discard;
          float g2 = fract(dt * 5.77 + 0.31); bool alt = g2 < vMix; vec2 q0 = vec2(vC.x, alt ? vY.y : vY.x), fw = vec2(fwidth(vC.x), fwidth(vY.x)) * uCell; if (q0.y < 0.005 || q0.y > 0.995) discard; vec2 uv = (floor(vec2(alt ? vCell.z : vCell.x, vCell.y) + 0.5) + clamp(q0, 0.015, 0.985)) / vec2(${COLS}.0, uRows); float lod = clamp(log2(max(max(fw.x, fw.y), 1.0)) - 0.4, 0.0, 4.2);
          vec4 t = textureLod(tColour, uv, lod); if (t.a * (1.0 + lod * 0.14) * (1.0 - 0.45 * vF.z) < 0.36 + 0.2 * fract(dt * 7.31)) discard;
          vec4 f = textureLod(tForm, uv, lod); vec2 q = f.gb * 2.0 - 1.0; vec3 n = normalize(vR * q.x + vU * q.y + vD * sqrt(max(0.05, 1.0 - dot(q, q))));
          vec3 c = shade(t.rgb * mix(vec3(1.0), vGain, f.a), n, f.r, f.a, vL0, vL1);
          gl_FragColor = vec4(c * vHz.a + vHz.rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
  }
}
