// The bocage: Normandy's hedgerows, from data/<map>/hedges.bin (traced from the 1950-1965 aerial
// survey, see tools/normandy_hedges.py). Each hedge is an earth bank with a thick wall of hedge
// shrubs on top, 3-5 m high, its crest rising and falling along its length; the hedge trees grown
// from the photo's crowns (trees.js) stand in it. Built per 2 km block when the camera comes within
// reach (one merged mesh and one draw call a block), dropped again behind. Near the camera the hedge
// also wears its leaves: sprays of them standing out of the green all along it, so its outline is ragged
// and the light catches it as it does a bush (planted cell by cell, 64 m each, and let go again behind).
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, BOUNCE, BNC, BNC_SUN } from './glsl.js';

const REACH = 2400, DROP = 3400, STEP = 5, CELL = 64;           // metres: build / forget distance, slice spacing, a cell of leaves
const PROF = [[-1.95, -0.3], [-1.75, 0.34], [-1.3, 0.78], [-0.45, 1.0], [0.45, 1.0], [1.3, 0.78], [1.75, 0.34], [1.95, -0.3]], NP = PROF.length;      // a rounded bank of green: across (m), up (share of its height)
const hash = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
const vn = (x, z) => {            // smooth value noise for the crest height
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), w = zf * zf * (3 - 2 * zf);
  return (hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u) * (1 - w) + (hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u) * w;
};

// what the body and its leaves share: hedge to hedge the green changes (hawthorn, hazel, holly, bramble), and how light falls on it
const LEAF = /* glsl */`
  ${BOUNCE}
  ${BNC}
  ${BNC_SUN}
  vec3 leafTone(vec2 p) { float t = vnoise(p * 0.012), u = vnoise(p * 0.11 + 5.0); return mix(mix(vec3(0.050, 0.080, 0.030), vec3(0.088, 0.118, 0.042), t), vec3(0.108, 0.106, 0.046), smoothstep(0.62, 0.9, u) * 0.6); }
  vec3 leafLight(vec3 n, float ao) { float sun = max(dot(n, uSunDir), 0.0); vec4 b = bounceAt(vW.xz); return (uSkyColor * (2.0 + 0.8 * n.y) * bncSky(b, n) + bncSun(b, n) + uSunColor * 0.52 * sun * (1.0 - 0.5 * cloudShadow(vW.xz))) * ao * (uPhotoLight.g / 2.05); }`;

// a spray of leaves, drawn once: brightness in the colour, its outline in the alpha
function sprays() {
  const S = 256, cv = document.createElement('canvas'); cv.width = S * 2; cv.height = S; const g = cv.getContext('2d'); let q = 7; const R = () => ((q = (q * 16807) % 2147483647) - 1) / 2147483646;
  for (let k = 0; k < 2; k++) {
    g.save(); g.translate(k * S, 0); g.beginPath(); g.rect(2, 0, S - 4, S - 2); g.clip();
    g.strokeStyle = 'rgb(70,70,70)'; g.lineWidth = 3; const tips = [];
    for (let i = 0; i < 11; i++) { const a = (R() - 0.5) * 2.5, l = S * (0.45 + R() * 0.45), x = S / 2 + Math.sin(a) * l * 0.62, y = S - Math.cos(a * 0.75) * l; g.beginPath(); g.moveTo(S / 2, S); g.quadraticCurveTo(S / 2 + Math.sin(a) * l * 0.2, S - l * 0.55, x, y); g.stroke(); for (let j = 0; j < 9; j++) { const t = 0.25 + 0.75 * j / 8, u = 1 - t; tips.push([u * u * S / 2 + 2 * u * t * (S / 2 + Math.sin(a) * l * 0.2) + t * t * x, u * u * S + 2 * u * t * (S - l * 0.55) + t * t * y, a, t]); } }
    // the body of the spray: leaves upon leaves, the ones underneath in shade, ragged round the edge
    for (let i = 0; i < 190; i++) { const a = R() * 6.2832, d = Math.sqrt(R()) * (0.74 + 0.2 * Math.sin(a * 5 + k * 2) + 0.12 * R()); tips.push([S / 2 + Math.cos(a) * d * S * 0.42, S * 0.56 + Math.sin(a) * d * S * 0.42, (R() - 0.5) * 3, 0.15 + 0.7 * R()]); }
    tips.sort((a, b) => a[3] - b[3]);
    for (const [x, y, a, t] of tips) for (const sd of t > 0.8 ? [-1, 1] : [R() < 0.5 ? -1 : 1]) { const l = 13 + R() * 13, an = a + sd * (0.7 + R() * 0.7), v = Math.round(60 + 125 * t + R() * 60); g.save(); g.translate(x + (R() - 0.5) * 8, y); g.rotate(an); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -l * 0.5, 0, -l * 1.2); g.quadraticCurveTo(-l * 0.5, -l * 0.5, 0, 0); g.fill(); g.strokeStyle = 'rgba(20,20,20,0.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l * 1.05); g.stroke(); g.restore(); }
    g.restore();
  }
  // (the empty places carry a middle grey, so no dark rim creeps in with the smaller copies)
  const d = g.getImageData(0, 0, S * 2, S); for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] < 8) d.data[i] = d.data[i + 1] = d.data[i + 2] = 130; const t = new THREE.DataTexture(new Uint8Array(d.data.buffer), S * 2, S, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.flipY = false; t.anisotropy = 2; t.needsUpdate = true; return t;
}

export class Hedges {
  // near: how far out the leaves go (m), thick: sprays for each slice
  constructor(scene, uniforms, groundAt, url, { near = 240, thick = 40 } = {}) {
    Object.assign(this, { near, thick, slices: new Map(), cells: new Map(), scene, groundAt, blocks: [], built: new Map(), queue: [] });
    this.group = new THREE.Group(); this.group.name = 'hedges'; scene.add(this.group);
    this.mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute float aH; attribute float aSide;
        varying vec3 vW; varying vec3 vN; varying float vH; varying float vSide;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; vH = aH; vSide = aSide;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        ${NOISE}
        ${ATMOS}
        uniform vec3 uPhotoLight;
        varying vec3 vW; varying vec3 vN; varying float vH; varying float vSide;
        ${LEAF}
        void main() {
          // clumps of leaves at two scales, along the hedge and up it, with dark gaps between
          vec2 p = vec2(vW.x + vW.z, vW.y * 1.6);
          float clump = vnoise(p * 0.45) * 0.6 + vnoise(p * 1.7 + 3.0) * 0.4, fine = vnoise(vec2(vW.x - vW.z, vW.y) * 4.3), gap = smoothstep(0.25, 0.05, clump * 0.7 + fine * 0.3);
          vec3 leaf = leafTone(vW.xz) * (0.45 + 0.9 * clump * (0.75 + 0.5 * fine)) * (1.0 - 0.6 * gap);
          // the earth bank shows at the foot, in shade under the overhang
          vec3 alb = mix(leaf, vec3(0.05, 0.04, 0.03) * (0.7 + 0.5 * fine), (1.0 - smoothstep(0.08, 0.2, vH + (fine - 0.5) * 0.08)) * 0.8);
          vec3 n = normalize(vN + vec3(fine - 0.5, clump - 0.4, vnoise(p * 0.9 + 7.0) - 0.5) * 0.9);
          vec3 c = alb * leafLight(n, mix(0.45, 1.0, smoothstep(0.0, 0.8, vH)) * (0.7 + 0.3 * clump));
          gl_FragColor = vec4(applyHaze(c, vW), 1.0);
        }`,
    });
    this.leaf = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: Object.assign({ tSpray: { value: sprays() }, uNear: { value: near } }, uniforms),
      vertexShader: /* glsl */ `
        attribute vec4 aPos; attribute vec4 aDir; uniform float uNear, uTime; varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying float vH;      // place and size; which way it leans, its turn
        void main() {
          vec3 n = normalize(aDir.xyz); float size = aPos.w, d = length(cameraPosition - aPos.xyz); size *= smoothstep(uNear, uNear * 0.72, d);      // (they shrink into the green at the edge of their reach)
          vec3 side = normalize(cross(n, vec3(0.13, 1.0, 0.07))), up = normalize(cross(side, n)); float a = aDir.w * 6.2832; vec3 grow = normalize(n * 0.75 + up * 0.65), s2 = normalize(side * cos(a) + cross(grow, side) * sin(a));
          vec2 q = vec2(position.x, position.y + 0.5); vec3 w = aPos.xyz + (s2 * q.x + grow * q.y) * size; float gust = sin(uTime * 1.7 + aPos.x * 0.11 + aPos.z * 0.07) * 0.6 + sin(uTime * 3.9 + aPos.x * 0.9) * 0.4; w.xz += vec2(-0.49, 0.87) * gust * 0.05 * q.y * size;
          vUv = vec2((position.x + 0.5) * 0.5 + (fract(aDir.w * 7.0) > 0.5 ? 0.5 : 0.0), 1.0 - q.y); vW = w; vN = normalize(n + up * 0.35); vH = q.y; gl_Position = size < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSpray; varying vec2 vUv; varying float vH;
        ${NOISE}
        ${ATMOS}
        uniform vec3 uPhotoLight; varying vec3 vW; varying vec3 vN;
        ${LEAF}
        void main() {
          vec4 t = texture2D(tSpray, vUv); if (t.a < 0.42) discard;
          vec3 v = normalize(cameraPosition - vW); float thru = pow(max(dot(-v, uSunDir), 0.0), 3.0);      // the sun through the leaves
          vec3 c = leafTone(vW.xz) * (0.35 + 1.75 * t.r * t.r) * (leafLight(normalize(vN), 0.55 + 0.45 * vH) + uSunColor * vec3(0.55, 0.75, 0.2) * thru * 0.35 * uPhotoLight.g / 2.05);
          gl_FragColor = vec4(applyHaze(c, vW), 1.0);
        }`,
    });
    this.quad = new THREE.PlaneGeometry(1, 1); this.failed = false;
    fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((buf) => { if (buf) this._parse(buf); else this.failed = true; }).catch(() => { this.failed = true; });
  }
  _parse(buf) {
    const dv = new DataView(buf); let o = 0;
    const n = dv.getInt32(o, true); o += 4;
    const heads = [];
    for (let i = 0; i < n; i++) { heads.push([dv.getInt32(o, true), dv.getInt32(o + 4, true), dv.getInt32(o + 8, true), dv.getInt32(o + 12, true)]); o += 16; }
    for (const [bx, bz, nl, np] of heads) {
      const counts = new Uint16Array(buf.slice(o, o + nl * 2)); o += nl * 2;
      const pts = new Int16Array(buf.slice(o, o + np * 4)); o += np * 4;
      this.blocks.push({ bx, bz, cx: bx + 1000, cz: bz + 1000, counts, pts });
    }
  }
  // the hedges of one block as one mesh: a rounded profile swept along each hedge every 5 m, following the ground, every
  // point of it pushed in or out a little
  _build(b) {
    const P = [], N = [], H = [], S = [], I = []; b.cells = new Map();
    let k = 0;
    for (let li = 0; li < b.counts.length; li++) {
      const c = b.counts[li];
      // resample the line every STEP metres
      const line = [];
      for (let j = 0; j < c; j++) line.push([b.bx + b.pts[(k + j) * 2] / 10, b.bz + b.pts[(k + j) * 2 + 1] / 10]);
      k += c;
      const s = [];
      for (let j = 0; j < line.length - 1; j++) {
        const [ax, az] = line[j], [bx, bz] = line[j + 1], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(L / STEP));
        for (let t = 0; t < m; t++) s.push([ax + (bx - ax) * t / m, az + (bz - az) * t / m]);
      }
      s.push(line[line.length - 1]);
      if (s.length < 2) continue;
      // stretch the ends a little: the traced lines stop short of the junctions
      const ext = (a, bb) => { const dx = a[0] - bb[0], dz = a[1] - bb[1], l = Math.hypot(dx, dz) || 1; return [a[0] + dx / l * 2.5, a[1] + dz / l * 2.5]; };
      s[0] = ext(s[0], s[1]); s[s.length - 1] = ext(s[s.length - 1], s[s.length - 2]);
      const base = P.length / 3;
      for (let j = 0; j < s.length; j++) {
        const [x, z] = s[j], [px, pz] = s[Math.max(0, j - 1)], [nx, nz] = s[Math.min(s.length - 1, j + 1)];
        let tx = nx - px, tz = nz - pz; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        const ox = -tz, oz = tx;                                    // across the hedge
        const g = this.groundAt(x, z);
        // lumpy crest: a slow swell along the hedge, bushes of a few metres, and each slice its own
        const h = 2.4 + 2.3 * vn(x / 23, z / 23) + 1.1 * vn(x / 5.5 + 9, z / 5.5) + 0.5 * hash(x, z) - (j === 0 || j === s.length - 1 ? 1.4 : 0);
        const end = j === 0 || j === s.length - 1 ? 0.35 : 1, w = (0.75 + 0.5 * vn(x / 7 + 4, z / 7)) * end, hh = Math.max(0.6, h * (end < 1 ? 0.45 : 1));
        for (let q = 0; q < NP; q++) {
          const [px_, py] = PROF[q], j1 = hash(x + q * 3.1, z), j2 = hash(z + q * 1.7, x), inner = q > 0 && q < NP - 1 ? 1 : 0, across = px_ * w + (j1 - 0.5) * 0.7 * inner, y = py < 0 ? py : py * hh * (1 + (j2 - 0.5) * 0.28 * inner);
          P.push(x + ox * across + tx * (j2 - 0.5) * 1.4 * inner, g + y, z + oz * across + tz * (j2 - 0.5) * 1.4 * inner);
          const a = (q / (NP - 1) - 0.5) * 2.7, nx_ = Math.sin(a), ny_ = Math.cos(a) + 0.25; N.push(ox * nx_, ny_, oz * nx_); H.push(Math.max(0, py)); S.push(q * 2 < NP ? -1 : 1);
        }
        { const k_ = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let c_ = b.cells.get(k_); if (!c_) b.cells.set(k_, (c_ = [])); c_.push(x, g, z, tx, tz, hh, w); }
        if (j > 0) {
          const a = base + (j - 1) * NP, bq = base + j * NP;
          for (let q = 0; q < NP - 1; q++) I.push(a + q, bq + q, a + q + 1, a + q + 1, bq + q, bq + q + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1));
    geo.setAttribute('aSide', new THREE.Float32BufferAttribute(S, 1));
    geo.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
    geo.computeBoundingSphere();
    for (const [k_, v] of b.cells) { const o = this.slices.get(k_), m_ = this.cells.get(k_); this.slices.set(k_, o ? o.concat(v) : v); if (m_) { this.group.remove(m_); m_.geometry.dispose(); this.cells.delete(k_); } }      // (a cell can straddle two blocks)
    const m = new THREE.Mesh(geo, this.mat);
    this.group.add(m);
    return m;
  }
  // the leaves of one cell: sprays set all over the rounded green, thicker toward the crest, where they break the outline
  _leaves(key) {
    const L = this.slices.get(key), n = L.length / 7 * this.thick, A = new Float32Array(n * 4), D = new Float32Array(n * 4); let o = 0; const [cx, cz] = key.split(',').map((v) => (+v + 0.5) * CELL); let q = (Math.abs(cx * 73 + cz * 911) | 0) + 1; const R = () => ((q = (q * 16807) % 2147483647) - 1) / 2147483646; let y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < L.length; i += 7) { const [x, g, z, tx, tz, h, w] = L.slice(i, i + 7); y0 = Math.min(y0, g); y1 = Math.max(y1, g + h);
      for (let k = 0; k < this.thick; k++) { const u = R() * 2 - 1, f = (Math.sign(u) * Math.pow(Math.abs(u), 0.85) + 1) / 2 * (NP - 3) + 1, a = Math.min(NP - 2, Math.floor(f)), t = f - a, across = (PROF[a][0] * (1 - t) + PROF[a + 1][0] * t) * w * 0.9, up = Math.max(0.05, PROF[a][1] * (1 - t) + PROF[a + 1][1] * t) * h * (0.86 + 0.16 * R()), al = (R() - 0.5) * STEP * 1.15, an = (f / (NP - 1) - 0.5) * 2.7 + (R() - 0.5) * 0.9, ox = -tz, oz = tx, nx = Math.sin(an), ny = Math.cos(an), jt = (R() - 0.5) * 0.9;
        A[o] = x + ox * across + tx * al; A[o + 1] = g + up - 0.15; A[o + 2] = z + oz * across + tz * al; A[o + 3] = (1.3 + 1.1 * R()) * (0.72 + 0.28 * up / Math.max(1, h)); D[o] = ox * nx + tx * jt; D[o + 1] = Math.max(-0.2, ny); D[o + 2] = oz * nx + tz * jt; D[o + 3] = R(); o += 4; } }
    const g = new THREE.InstancedBufferGeometry(); g.index = this.quad.index; g.setAttribute('position', this.quad.attributes.position); g.setAttribute('aPos', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aDir', new THREE.InstancedBufferAttribute(D, 4)); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (y0 + y1) / 2, cz), CELL * 0.8 + (y1 - y0) / 2); const m = new THREE.Mesh(g, this.leaf); m.cx = cx; m.cz = cz; this.group.add(m); return m;
  }
  _near(cam) {
    if (!this.near) return; const R = this.near + CELL * 0.72, c0 = Math.floor(cam.x / CELL), d0 = Math.floor(cam.z / CELL), k = Math.ceil(R / CELL); let best = null, bd = 1e9;
    for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) { const key = (c0 + i) + ',' + (d0 + j); if (this.cells.has(key) || !this.slices.has(key)) continue; const d = Math.hypot((c0 + i + 0.5) * CELL - cam.x, (d0 + j + 0.5) * CELL - cam.z); if (d < R && d < bd) { bd = d; best = key; } }
    if (best) this.cells.set(best, this._leaves(best));
    for (const [key, m] of this.cells) { const d = Math.hypot(m.cx - cam.x, m.cz - cam.z); if (d > R + CELL * 1.5) { this.group.remove(m); m.geometry.dispose(); this.cells.delete(key); } }
  }
  // every few frames: build the nearest missing block (one per call), drop far ones
  update(cam) {
    if (!this.blocks.length) return; this._near(cam);
    let best = null, bd = 1e9;
    for (const b of this.blocks) {
      const d = Math.max(Math.abs(cam.x - b.cx), Math.abs(cam.z - b.cz)) - 1000;
      const has = this.built.has(b);
      if (!has && d < REACH && d < bd) { bd = d; best = b; }
      if (has && d > DROP) { const m = this.built.get(b); this.group.remove(m); m.geometry.dispose(); this.built.delete(b); for (const k_ of b.cells.keys()) this.slices.delete(k_); }
    }
    if (best) this.built.set(best, this._build(best));
  }
  // all blocks around a point built (the loading screen waits for the start's)
  readyNear(p) { return this.failed ? true : !this.blocks.length ? false : this.blocks.every((b) => Math.max(Math.abs(p.x - b.cx), Math.abs(p.z - b.cz)) - 1000 > REACH || this.built.has(b)); }
}
