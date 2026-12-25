// The bocage: Normandy's hedgerows, from data/<map>/hedges.bin (traced from the 1950-1965 aerial
// survey, see tools/normandy_hedges.py). Each hedge is an earth bank with a thick wall of hedge
// shrubs on top, 3-5 m high, its crest rising and falling along its length; the hedge trees grown
// from the photo's crowns (trees.js) stand in it. Built per 2 km block when the camera comes within
// reach (one merged mesh and one draw call a block), dropped again behind.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';

const REACH = 2400, DROP = 3400, STEP = 6;           // metres: build / forget distance, slice spacing
const hash = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
const vn = (x, z) => {            // smooth value noise for the crest height
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), w = zf * zf * (3 - 2 * zf);
  return (hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u) * (1 - w) + (hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u) * w;
};

export class Hedges {
  constructor(scene, uniforms, groundAt, url) {
    Object.assign(this, { scene, groundAt, blocks: [], built: new Map(), queue: [] });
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
        void main() {
          // leaves: clumps of light and shadow at two scales, along the hedge and up it
          vec2 p = vec2(vW.x + vW.z, vW.y * 1.6) ;
          float clump = vnoise(p * 0.45) * 0.6 + vnoise(p * 1.7 + 3.0) * 0.4;
          float fine = vnoise(vec2(vW.x - vW.z, vW.y) * 4.3);
          float tone = vnoise(vW.xz * 0.012);                       // hedge to hedge: hawthorn, hazel, holly
          vec3 leaf = mix(vec3(0.050, 0.066, 0.036), vec3(0.075, 0.088, 0.044), tone);
          // clumps of leaves: bright where a clump bulges toward the light, dark gaps between
          float gap = smoothstep(0.25, 0.05, clump * 0.7 + fine * 0.3);
          leaf *= (0.5 + 0.9 * clump * (0.75 + 0.5 * fine)) * (1.0 - 0.55 * gap);
          // the earth bank shows at the foot, in shade under the overhang
          vec3 earth = vec3(0.05, 0.04, 0.03) * (0.7 + 0.5 * fine);
          float bank = 1.0 - smoothstep(0.08, 0.2, vH + (fine - 0.5) * 0.08);
          vec3 alb = mix(leaf, earth, bank * 0.8);
          vec3 n = normalize(vN + vec3(fine - 0.5, clump - 0.4, vnoise(p * 0.9 + 7.0) - 0.5) * 0.9);
          float sun = max(dot(n, uSunDir), 0.0);
          float ao = mix(0.45, 1.0, smoothstep(0.0, 0.8, vH)) * (0.7 + 0.3 * clump);
          vec3 light = (uSkyColor * 1.9 + uSunColor * 0.32 * sun) * ao;
          vec3 c = alb * light * (uPhotoLight.g / 2.05);
          gl_FragColor = vec4(applyHaze(c, vW), 1.0);
        }`,
    });
    this.failed = false;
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
  // the hedges of one block as one mesh: a profile of four points (bank foot, crest shoulders,
  // other foot) swept along each hedge every ~9 m, following the ground
  _build(b) {
    const P = [], N = [], H = [], S = [], I = [];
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
        const wb = 1.9, wt = 0.9 + 0.7 * vn(x / 7 + 4, z / 7) + 0.25 * hash(z, x);
        // foot, shoulder, shoulder, foot
        const prof = [[-wb, -0.3, 0], [-wt, h, 0.92], [wt, h, 0.92], [wb, -0.3, 0]];
        const nrm = [[-0.85, 0.5], [-0.35, 0.94], [0.35, 0.94], [0.85, 0.5]];
        for (let q = 0; q < 4; q++) {
          const [w, y, hh] = prof[q];
          P.push(x + ox * w, g + y, z + oz * w);
          N.push(ox * nrm[q][0], nrm[q][1], oz * nrm[q][0]);
          H.push(q === 0 || q === 3 ? 0 : 1); S.push(q < 2 ? -1 : 1);
          void hh;
        }
        if (j > 0) {
          const a = base + (j - 1) * 4, bq = base + j * 4;
          for (let q = 0; q < 3; q++) I.push(a + q, bq + q, a + q + 1, a + q + 1, bq + q, bq + q + 1);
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
    const m = new THREE.Mesh(geo, this.mat);
    this.group.add(m);
    return m;
  }
  // every few frames: build the nearest missing block (one per call), drop far ones
  update(cam) {
    if (!this.blocks.length) return;
    let best = null, bd = 1e9;
    for (const b of this.blocks) {
      const d = Math.max(Math.abs(cam.x - b.cx), Math.abs(cam.z - b.cz)) - 1000;
      const has = this.built.has(b);
      if (!has && d < REACH && d < bd) { bd = d; best = b; }
      if (has && d > DROP) { const m = this.built.get(b); this.group.remove(m); m.geometry.dispose(); this.built.delete(b); }
    }
    if (best) this.built.set(best, this._build(best));
  }
  // all blocks around a point built (the loading screen waits for the start's)
  readyNear(p) { return this.failed ? true : !this.blocks.length ? false : this.blocks.every((b) => Math.max(Math.abs(p.x - b.cx), Math.abs(p.z - b.cz)) - 1000 > REACH || this.built.has(b)); }
}
