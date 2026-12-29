// 3D buildings from OpenStreetMap footprints (17,758 on the Kander map, see tools/buildings.py).
// Round Lake Thun the real houses stand (houses.js); what follows is for the few sheds missing there, for Crater Lake, and if that file cannot be had.
// Each footprint is extruded to its type's height and given a roof: a gable over the
// footprint's oriented box for the usual rectangular chalets and barns, a low hip for
// irregular shapes, flat for halls. Roofs take their real colour from the swisstopo photo.
// Walls are drawn in the shader: plaster ground floor and dark timber above for chalets,
// weathered boards for barns, plaster with window rows for village blocks, white churches
// with a tower and dark spire. Windows light up at night. Built per 500 m cell near the camera.
import { marksTex } from './marks.js';
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, BOUNCE, BNC } from './glsl.js';
import { CHAPTER } from './chapter.js';
import { loadHouses, buildHouse } from './houses.js';
import { groundTex } from './ground.js';

const DIR = `data/${CHAPTER === 'crater' ? 'crater' : 'kander'}/`;
const CELL = 500;
// wall material codes (aM.x): 0 roof, 1 plaster block, 2 chalet, 3 barn boards, 4 church white,
// 5 spire/dark metal, 6 hall cladding, 7 glass, 8 stone, 9 timber posts
const WALL = { 0: 2, 1: 3, 2: 3, 3: 1, 4: 6, 5: 4, 6: 9, 7: 7, 8: 8, 9: 11 };   // 9: US national-park rustic
const lin = (c) => Math.pow(c / 255, 2.2);
const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true;

export class Buildings {
  constructor(scene, uniforms, height, { isMobile = false } = {}) {
    Object.assign(this, { scene, u: uniforms, height });
    this.R = isMobile ? 1800 : 3200;
    this.cells = new Map(); this.built = new Map(); this.list = []; this.poi = [];
    this.group = new THREE.Group(); this.group.name = 'buildings'; scene.add(this.group);
    this.mat = this._material();
    this.ready = this._load();
  }

  async _load() {
    try {
      const r = await fetch(new URL(DIR + 'buildings.json', document.baseURI));
      if (!r.ok) { this.off = true; return false; }
      const d = await r.json();
      this.list = d.b; this.poi = d.poi || [];
      const put = (x, z, id) => { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; (this.cells.get(k) || this.cells.set(k, []).get(k)).push(id); };
      const D = this.real = DIR.includes('kander') ? await loadHouses(DIR + 'houses.bin').catch((e) => { console.warn('houses', e); return null; }) : null;
      if (D) { for (const i of D.keep) put(d.b[i][0], d.b[i][1], i); for (let i = 0; i < D.n; i++) put(D.g(i, 0) / 10, D.g(i, 1) / 10, -1 - i); }      // (below zero: a real one)
      else for (let i = 0; i < d.b.length; i++) put(d.b[i][0], d.b[i][1], i);
      return true;
    } catch (e) { this.off = true; console.warn('buildings', e); return false; }
  }

  update(cam) {
    if (!this.cells.size) return;
    this.mat.uniforms.uDraw.value = this.R;
    const R = this.R, ci = Math.floor(cam.x / CELL), cj = Math.floor(cam.z / CELL), n = Math.ceil(R / CELL) + 1;
    const want = [];
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
      const k = `${i},${j}`;
      if (!this.cells.has(k)) continue;
      const d = Math.hypot((i + 0.5) * CELL - cam.x, (j + 0.5) * CELL - cam.z);
      if (d < R + 250) want.push([d, k]);
    }
    want.sort((a, b) => a[0] - b[0]);
    // a dense half kilometre of village is 300 houses: they are put up a few milliseconds a frame, nearest first (faster while the map loads)
    const t0 = performance.now(), lim = this.loading ? 24 : want.length && want[0][0] < 500 && !this.built.has(want[0][1]) ? 8 : 2.5;
    while (performance.now() - t0 < lim) {
      if (!this.job) { const w = want.find(([, k]) => !this.built.has(k)); if (!w) break; this.job = { k: w[1], it: this._cell(this.cells.get(w[1])) }; }
      const { done, value: m } = this.job.it.next(); if (!done) continue;
      const k = this.job.k, [i, j] = k.split(',').map(Number); m.userData.at = [(i + 0.5) * CELL, (j + 0.5) * CELL];
      m.onBeforeRender = () => this._photo(m); this.group.add(m); this.built.set(k, m); this.job = null; if (!this.loading) break;
    }
    for (const [k, m] of this.built) {
      const [i, j] = k.split(',').map(Number);
      const d = Math.hypot((i + 0.5) * CELL - cam.x, (j + 0.5) * CELL - cam.z);
      if (d > R + 700) { this.group.remove(m); m.geometry.dispose(); this.built.delete(k); }
      else m.geometry.setDrawRange(0, d > 950 ? m.userData.main : Infinity);      // (balconies, chimneys and roof edges only where they can be seen)
    }
  }

  readyNear(p) {
    if (!this.cells.size) return this.off === true; const n = Math.ceil(this.R / CELL) + 1, ci = Math.floor(p.x / CELL), cj = Math.floor(p.z / CELL);
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) { const k = `${i},${j}`; if (this.cells.has(k) && !this.built.has(k) && Math.hypot((i + 0.5) * CELL - p.x, (j + 0.5) * CELL - p.z) < this.R + 200) return false; }
    return true;
  }
  // the aerial photo of this square kilometre, laid on its roofs: solar panels, skylights, moss and patched tiles are where they really are
  _photo(m) {
    const u = this.mat.uniforms, [x, z] = m.userData.at, q = this.photoOf && this.photoOf(x, z), t = q && q.uHasDetail.value > 0.5 ? q.uDetail.value : null, on = t ? 1 : 0;
    u.tPhoto.value = t || blank; if (t) u.uPhotoAt.value.copy(q.uDetailRect.value); u.uPhotoOn.value = on; this.mat.uniformsNeedUpdate = true;
  }

  // ------------------------------------------------------------------ geometry
  _buildCell(ids) { const it = this._cell(ids); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  *_cell(ids) {
    const big = { P: [], N: [], C: [], M: [] }, small = { P: [], N: [], C: [], M: [] }; let { P, N, C, M } = big;
    const H = this.height;
    const tri = (a, b, c, col, mat, ua, ub, uc) => {
      // flat-shaded triangle; normal from the winding, flipped to face up/out as asked
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      let k = 0; for (const [p, uv] of [[a, ua], [b, ub], [c, uc]]) { const q = col[0].length ? col[k++] : col; P.push(p[0], p[1], p[2]); N.push(nx * 127, ny * 127, nz * 127, 0); C.push(q[0], q[1], q[2]); M.push(mat[0], uv[0], uv[1], mat[1]); }
    };
    // quad a-b-c-d (counter-clockwise seen from outside)
    const quad = (a, b, c, d, col, mat, ua, ub, uc, ud) => { tri(a, b, c, col, mat, ua, ub, uc); tri(a, c, d, col, mat, ua, uc, ud); };

    const main = (...a) => { ({ P, N, C, M } = big); tri(...a); }, fine = (...a) => { ({ P, N, C, M } = small); tri(...a); };
    let c = 0;
    for (const id of ids) {
      if (++c % 4 === 0) yield;
      if (id < 0) { buildHouse(this.real, -1 - id, H, main, fine); continue; }
      ({ P, N, C, M } = big);
      const b = this.list[id];
      const [cx, cz, kind, eave, pitch, style, ang, ocx, ocz, hl, hw, r, g, bl, ring] = b;
      const seed = (id * 0.6180339) % 1;
      const pts = []; for (let i = 0; i < ring.length; i += 2) pts.push([cx + ring[i] / 10, cz + ring[i + 1] / 10]);
      let gMin = Infinity, gMax = -Infinity;
      for (const p of pts) { const h = H(p[0], p[1]); gMin = Math.min(gMin, h); gMax = Math.max(gMax, h); }
      const base = gMin - 1.5;
      const eY = Math.max(gMin + eave, gMax + eave * 0.55);
      const wm = WALL[kind] ?? 2;
      const roofCol = [lin(r), lin(g), lin(bl)];
      const tanP = Math.tan(pitch * Math.PI / 180);
      const uX = Math.cos(ang), uZ = Math.sin(ang), vX = -uZ, vZ = uX;
      const oc = [cx + ocx, cz + ocz];
      const wallCol = [eY - gMin, 1, 0];      // (walls: x = eave height above the ground, for the shade under the eaves)
      const at = (u, v, y) => [oc[0] + uX * u + vX * v, y, oc[1] + uZ * u + vZ * v];

      // walls (open roofs stand on posts instead)
      if (kind !== 6) {
        let s = 0;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], c = pts[(i + 1) % pts.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
          quad([a[0], base, a[1]], [c[0], base, c[1]], [c[0], eY, c[1]], [a[0], eY, a[1]], wallCol, [wm, seed],
            [s, base - gMin], [s + L, base - gMin], [s + L, eY - gMin], [s, eY - gMin]);
          s += L + 0.7;
        }
      } else {
        for (const [su, sv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const u0 = su * (hl - 0.3), v0 = sv * (hw - 0.3), t = 0.14;
          const q = [at(u0 - t, v0 - t, 0), at(u0 + t, v0 - t, 0), at(u0 + t, v0 + t, 0), at(u0 - t, v0 + t, 0)];
          for (let k = 0; k < 4; k++) { const A = q[k], B = q[(k + 1) % 4]; quad([A[0], base, A[2]], [B[0], base, B[2]], [B[0], eY, B[2]], [A[0], eY, A[2]], wallCol, [9, seed], [0, 0], [0.3, 0], [0.3, 3], [0, 3]); }
        }
      }

      // roof
      if (style === 0) {
        const big = kind === 0 || kind === 1;
        const ovS = big ? 1.1 : 0.5, ovE = big ? 1.4 : 0.5;
        const rh = hw * tanP, ridge = eY + rh, low = eY - ovS * tanP;
        const L = hl + ovE, W = hw + ovS, slope = Math.hypot(W, rh + ovS * tanP);
        // two slopes (u along the ridge, v down the slope in metres)
        quad(at(-L, -W, low), at(L, -W, low), at(L, 0, ridge), at(-L, 0, ridge), roofCol, [0, seed], [0, slope], [2 * L, slope], [2 * L, 0], [0, 0]);
        quad(at(L, W, low), at(-L, W, low), at(-L, 0, ridge), at(L, 0, ridge), roofCol, [0, seed], [0, slope], [2 * L, slope], [2 * L, 0], [0, 0]);
        // gable triangles in the wall material
        if (kind !== 6) {
          tri(at(hl, -hw, eY), at(hl, hw, eY), at(hl, 0, ridge), wallCol, [wm, seed], [0, eY - gMin], [2 * hw, eY - gMin], [hw, ridge - gMin]);
          tri(at(-hl, hw, eY), at(-hl, -hw, eY), at(-hl, 0, ridge), wallCol, [wm, seed], [0, eY - gMin], [2 * hw, eY - gMin], [hw, ridge - gMin]);
        }
        // verge boards along the sloping gable edges: the roof has thickness
        const vb = 0.28, vm = big ? [9, seed] : [5, seed];
        for (const su of [-1, 1]) for (const sv of [-1, 1]) {
          const A = at(su * L, sv * W, low), B = at(su * L, 0, ridge);
          quad([A[0], A[1] - vb, A[2]], [B[0], B[1] - vb, B[2]], B, A, roofCol, vm, [0, 0], [1, 0], [1, 1], [0, 1]);
        }
        // Bernese chalets: a wooden balcony across the gable front (two on taller houses), and a chimney
        if (kind === 0 && hw > 2.6 && hl > 3) {
          const decks = eave > 5.5 ? [2.7, 5.3] : [2.7];
          for (const dyk of decks) {
            const y0 = gMin + dyk, dep = 1.2, half = Math.min(hw - 0.2, hw * (dyk > 4 ? 0.7 : 1));
            if (y0 + 1.0 > eY + (dyk > 4 ? rh * 0.6 : 0)) continue;
            const u0 = hl, u1 = hl + dep;
            quad(at(u0, -half, y0), at(u1, -half, y0), at(u1, half, y0), at(u0, half, y0), wallCol, [9, seed], [0, 0], [1, 0], [1, 1], [0, 1]);           // floor
            quad(at(u0, half, y0 - 0.2), at(u1, half, y0 - 0.2), at(u1, -half, y0 - 0.2), at(u0, -half, y0 - 0.2), wallCol, [9, seed], [0, 0], [1, 0], [1, 1], [0, 1]);
            quad(at(u1, -half, y0 - 0.2), at(u1, half, y0 - 0.2), at(u1, half, y0), at(u1, -half, y0), wallCol, [9, seed], [0, 0], [1, 0], [1, 1], [0, 1]);
            // railing: carved boards (drawn as slats in the shader), front and sides
            quad(at(u1, -half, y0), at(u1, half, y0), at(u1, half, y0 + 1.05), at(u1, -half, y0 + 1.05), wallCol, [10, seed], [0, 0], [2 * half, 0], [2 * half, 1.05], [0, 1.05]);
            for (const sv of [-1, 1]) quad(at(u0, sv * half, y0), at(u1, sv * half, y0), at(u1, sv * half, y0 + 1.05), at(u0, sv * half, y0 + 1.05), wallCol, [10, seed], [0, 0], [dep, 0], [dep, 1.05], [0, 1.05]);
          }
        }
        if ((kind === 0 || kind === 3) && hl > 3 && seed > 0.25) {
          const cu = hl * 0.35 * (seed > 0.6 ? 1 : -1), cv = -hw * 0.45, cs = 0.32;
          const yr = ridge - Math.abs(cv) * tanP - 0.4, top = ridge + 0.7;
          const c4 = [at(cu - cs, cv - cs, 0), at(cu + cs, cv - cs, 0), at(cu + cs, cv + cs, 0), at(cu - cs, cv + cs, 0)];
          for (let k = 0; k < 4; k++) { const A = c4[k], B = c4[(k + 1) % 4]; quad([A[0], yr, A[2]], [B[0], yr, B[2]], [B[0], top, B[2]], [A[0], top, A[2]], [99, 0, 0], [8, seed], [0, 0], [0.64, 0], [0.64, top - yr], [0, top - yr]); }
          quad(at(cu - cs - 0.08, cv + cs + 0.08, top), at(cu + cs + 0.08, cv + cs + 0.08, top), at(cu + cs + 0.08, cv - cs - 0.08, top), at(cu - cs - 0.08, cv - cs - 0.08, top), roofCol, [5, seed], [0, 0], [1, 0], [1, 1], [0, 1]);
        }
        // a thin fascia under the eaves so the roof doesn't read as paper
        const fy = 0.22;
        quad(at(-L, -W, low - fy), at(L, -W, low - fy), at(L, -W, low), at(-L, -W, low), roofCol, [5, seed], [0, 0], [1, 0], [1, 1], [0, 1]);
        quad(at(L, W, low - fy), at(-L, W, low - fy), at(-L, W, low), at(L, W, low), roofCol, [5, seed], [0, 0], [1, 0], [1, 1], [0, 1]);
      } else if (style === 1) {
        // low hip from the (slightly widened) footprint to an apex over its centre
        const apex = [cx, eY + Math.min(hw, 7) * tanP * 0.9, cz];
        const ex = pts.map((p, i) => {
          const a = pts[(i + pts.length - 1) % pts.length], c = pts[(i + 1) % pts.length];
          let nx = (p[1] - a[1]) + (c[1] - p[1]), nz = -((p[0] - a[0]) + (c[0] - p[0])); const l = Math.hypot(nx, nz) || 1;
          return [p[0] + nx / l * 0.6, eY - 0.6 * tanP, p[1] + nz / l * 0.6];
        });
        for (let i = 0; i < ex.length; i++) {
          const A = ex[i], B = ex[(i + 1) % ex.length], L = Math.hypot(B[0] - A[0], B[2] - A[2]);
          tri(B, A, apex, roofCol, [0, seed], [L, 4], [0, 4], [L / 2, 0]);
        }
      } else {
        // flat roof
        const shape = pts.map((p) => new THREE.Vector2(p[0], p[1]));
        const tris = THREE.ShapeUtils.triangulateShape(shape, []);
        for (const [a, c, d] of tris) tri([pts[a][0], eY, pts[a][1]], [pts[d][0], eY, pts[d][1]], [pts[c][0], eY, pts[c][1]], roofCol, [0, seed], [pts[a][0], pts[a][1]], [pts[d][0], pts[d][1]], [pts[c][0], pts[c][1]]);
      }

      // church tower with a dark pointed spire at one end
      if (kind === 5) {
        const church = eave > 8;
        const s = church ? Math.min(hw * 1.1, 7.5) : Math.min(hw * 0.8, 3.2);
        const tu = hl - s / 2 - (church ? 0.3 : 0.1), top = eY + (church ? 15 : 4.5), sh = church ? 15 : 6;
        const c4 = [at(tu - s / 2, -s / 2, 0), at(tu + s / 2, -s / 2, 0), at(tu + s / 2, s / 2, 0), at(tu - s / 2, s / 2, 0)];
        for (let k = 0; k < 4; k++) {
          const A = c4[k], B = c4[(k + 1) % 4];
          quad([A[0], base, A[2]], [B[0], base, B[2]], [B[0], top, B[2]], [A[0], top, A[2]], [top - gMin, 1, 0], [4, seed], [0, base - gMin], [s, base - gMin], [s, top - gMin], [0, top - gMin]);
          const sp = at(tu, 0, top + sh);
          tri([A[0], top - 0.4, A[2]], [B[0], top - 0.4, B[2]], sp, wallCol, [5, seed], [0, 0], [s, 0], [s / 2, sh]);
        }
      }
    }
    yield;
    const g = new THREE.BufferGeometry(), all = (k, T) => { const A = big[k], B = small[k], t = new T(A.length + B.length); t.set(A); t.set(B, A.length); return t; };
    g.setAttribute('position', new THREE.BufferAttribute(all('P', Float32Array), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(all('N', Int8Array), 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(all('C', Float32Array), 3));
    g.setAttribute('aM', new THREE.BufferAttribute(all('M', Float32Array), 4));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = true; m.userData.main = big.P.length / 3;
    return m;
  }

  // ------------------------------------------------------------------ shading
  _material() {
    const u = this.u;
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uSunDir: u.uSunDir, uSunColor: u.uSunColor, uSkyColor: u.uSkyColor, uHaze: u.uHaze, uWallTex: u.uWallTex, uWallRect: u.uWallRect, uWallOn: u.uWallOn, uGold: u.uGold, uMistTex: u.uMistTex, uMistRect: u.uMistRect, uMistOn: u.uMistOn, uFogDensity: u.uFogDensity, uDamp: u.uDamp, uLandTex: u.uLandTex, uLandRect: u.uLandRect, uLandOn: u.uLandOn, uBncTex: u.uBncTex, uBncRect: u.uBncRect, uBncOn: u.uBncOn,
        uTime: u.uTime, uNoiseTex: u.uNoiseTex, uCloudWind: u.uCloudWind, uCloudCover: u.uCloudCover, uPhotoLight: u.uPhotoLight, uNight: u.uNight,
        uSeason: u.uSeason, uWet: u.uWet, uSnowLine: u.uSnowLine, uFlash: u.uFlash,
        uDraw: { value: this.R }, tSkin: { value: groundTex(4, 'house') }, tMarks: { value: marksTex() }, tPhoto: { value: blank }, uPhotoAt: { value: new THREE.Vector4(0, 0, 1, 1) }, uPhotoOn: { value: 0 },
      },
      vertexShader: /* glsl */`
        attribute vec3 aCol; attribute vec4 aM;
        ${BOUNCE}
        varying vec4 vB; varying vec3 vW; varying vec3 vN; varying vec3 vCol; varying vec4 vM;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0); vB = bounceAt(w.xz);
          vW = w.xyz; vN = normal; vCol = aCol; vM = aM;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        ${NOISE}
        ${ATMOS}
        uniform vec3 uPhotoLight; uniform float uNight; uniform vec4 uSeason; uniform float uWet; uniform float uSnowLine; uniform float uFlash; uniform float uDraw; uniform sampler2D tSkin, tPhoto, tMarks; uniform vec4 uPhotoAt; uniform float uPhotoOn;
        varying vec3 vW; varying vec3 vN; varying vec3 vCol; varying vec4 vM;
        varying vec4 vB;
        ${BNC}
        vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
        // a window grid: returns (glass mask, frame mask, window id)
        float gPane = 0.0; vec2 gF; float gSill;                                        // inside a pane: place on the glass; below a sill: how much runs down there
        vec3 windows(vec2 uv, float per, float floorH, float w, float h, float y0) {
          vec2 cell = vec2(uv.x / per, (uv.y - y0) / floorH);
          vec2 f = fract(cell), id = floor(cell);
          vec2 aa = fwidth(cell) * 1.2;
          float hx = smoothstep(0.5 - w * 0.5 - aa.x, 0.5 - w * 0.5, f.x) * (1.0 - smoothstep(0.5 + w * 0.5, 0.5 + w * 0.5 + aa.x, f.x));
          float hy = smoothstep(0.25 - aa.y, 0.25, f.y) * (1.0 - smoothstep(0.25 + h, 0.25 + h + aa.y, f.y));
          float fx = smoothstep(0.5 - w * 0.5 - 0.06 - aa.x, 0.5 - w * 0.5 - 0.06, f.x) * (1.0 - smoothstep(0.5 + w * 0.5 + 0.06, 0.5 + w * 0.5 + 0.06 + aa.x, f.x));
          float fy = smoothstep(0.2 - aa.y, 0.2, f.y) * (1.0 - smoothstep(0.3 + h, 0.3 + h + aa.y, f.y));
          float g = hx * hy * step(0.0, cell.y);
          gF = vec2((f.x - 0.5) / w, (f.y - 0.25) / h); gSill = fx * smoothstep(0.0, 0.2, f.y) * step(f.y, 0.2) * step(0.0, cell.y);
          return vec3(g, fx * fy * step(0.0, cell.y) - g, hash12(id + 7.0));
        }
        // a pane: the frame's shade along its top and side, a cross bar, curtains in some
        vec3 glass(float id) { float sh = smoothstep(1.0, 0.72, gF.y) * smoothstep(-0.5, -0.36, gF.x), bar = max(1.0 - smoothstep(0.03, 0.05, abs(gF.x)), 1.0 - smoothstep(0.02, 0.035, abs(gF.y - 0.62))), cur = step(0.55, fract(id * 7.3)) * smoothstep(0.16, 0.22, abs(gF.x)) * (0.75 + 0.25 * sin(gF.x * 60.0)); return mix(mix(lin(vec3(0.07, 0.09, 0.11)), lin(vec3(0.62, 0.60, 0.55)), cur * 0.6) * (0.35 + 0.65 * sh), lin(vec3(0.88)), bar); }
        // the marks of the years (marks.js): a wall is dealt out in squares of three metres, and some of them carry one: runs, rust, bare bricks, damp, soot, a crack
        vec4 marks(vec2 uv, float seed, float under, float fw) {
          vec2 p = (uv + vec2(seed * 71.0, 0.35)) / vec2(3.1, 2.9), id = floor(p), f = fract(p); float h = hash12(id + seed * 57.0), k = hash12(id + 13.0 + seed * 31.0); if (h > 0.34) return vec4(0.0);
          float hi = smoothstep(2.6, 0.8, under), lo = step(id.y, 0.5), c = hi > 0.5 ? (k < 0.6 ? 0.0 : k < 0.85 ? 1.0 : 6.0) : lo > 0.5 ? (k < 0.14 ? 2.0 : k < 0.75 ? 3.0 : 7.0) : (k < 0.4 ? 1.0 : k < 0.45 ? 2.0 : k < 0.75 ? 3.0 : 7.0); if (h > 0.17) f.x = 1.0 - f.x;
          vec2 t = (vec2(mod(c, 4.0), floor(c / 4.0)) + clamp(vec2(f.x, 1.0 - f.y), 0.02, 0.98)) / 4.0; t.y *= 1.0; vec4 m = textureLod(tMarks, vec2(t.x, t.y), clamp(log2(max(fw * 86.0, 1.0)), 0.0, 5.0)); m.rgb = pow(m.rgb, vec3(2.2)); m.a *= 0.55 + 0.45 * fract(k * 9.0); return m;
        }
        void main() {
          // the draw distance: buildings dissolve in over the last 300 m (a stable dither, no popping)
          float dd = length(vW.xz - cameraPosition.xz);
          float vis = 1.0 - smoothstep(uDraw - 300.0, uDraw, dd);
          vec2 q = floor(gl_FragCoord.xy);
          float dth = fract(52.9829189 * fract(dot(q, vec2(0.06711056, 0.00583715))));
          if (vis < 0.999 && dth > vis) discard;
          float mat = floor(vM.x + 0.5), seed = vM.w;
          vec2 uv = vM.yz;
          vec3 n = normalize(vN);
          if (!gl_FrontFacing) n = -n;
          float far = clamp(length(fwidth(uv)) * 2.0, 0.0, 1.0);     // pattern detail fades out with distance
          vec3 col; float glow = 0.0; float spec = 0.0;
          // scanned tiles, plaster, boards and stone (Poly Haven, CC0): one read, whatever the part is made of
          vec4 sk = texture2D(tSkin, mat < 0.5 ? vec2(uv.x, -uv.y) / 2.6 + seed : (mat > 2.5 && mat < 3.5) || (mat > 9.5 && mat < 11.5) ? uv.yx / 1.9 + seed : uv / 2.1 + seed) - 0.5;
          bool real = vCol.b > 0.5 && mat > 0.5; float under = real ? vCol.r : vCol.r - uv.y, win = vCol.g;      // under: metres below the roof
          float run = vnoise(vec2(uv.x * 2.3 + seed * 31.0, uv.y * 0.16)), blot = vnoise(uv * 0.42 + seed * 23.0);      // water runs down in streaks; dirt sits in patches
          float splash = 1.0 - smoothstep(0.1, 1.0 + 0.9 * blot, uv.y), eaves = 1.0 - smoothstep(0.0, 0.9 + 1.2 * run, under); gSill = 0.0; gF = vec2(0.0);
          if (mat < 0.5) {
            // roof: the photo's colour, with rows of tiles / shingles and a darker eave
            col = vCol;
            if (uPhotoOn > 0.5) {      // the photo's own marks, but not a tree's crown or the yard beside the house
              vec3 ph = pow(texture2D(tPhoto, clamp((vW.xz - uPhotoAt.xy) / uPhotoAt.zw, 0.0, 1.0)).rgb, vec3(2.2)); const vec3 LU = vec3(0.3, 0.55, 0.15); float lp = dot(ph, LU), lc = max(dot(col, LU), 0.004);
              vec3 hue = ph / max(lp, 0.004) - col / lc; float same = 1.0 - smoothstep(0.35, 0.9, length(hue)), leafy = smoothstep(0.0, 0.06, ph.g - max(ph.r, ph.b)); same *= 1.0 - leafy;
              col = mix(col * mix(1.0, clamp(lp / lc, 0.62, 1.45), 0.75 * (1.0 - leafy)), ph * clamp(lc / max(lp, 0.004), 0.75, 1.6), same * 0.7); }
            col *= exp(sk.r * 1.7) * (0.92 + 0.16 * vnoise(vec2(floor(uv.x / 0.3), floor(uv.y / 0.33)) + seed * 40.0) * (1.0 - far) + 0.08 * far);
            float wash = vnoise(vec2(uv.x * 1.1 + seed * 9.0, uv.y * 0.10)), moss = smoothstep(0.52, 0.8, vnoise(uv * 0.55 + seed * 17.0) * 0.6 + wash * 0.4) * smoothstep(-0.25, 0.55, -n.z + 0.25 * seed) * step(0.3, n.y);
            col *= 0.84 + 0.3 * wash; col = mix(col, vec3(0.050, 0.058, 0.026) * (1.0 + sk.r * 2.0), moss * 0.5);
            spec = 0.04;
          } else if (mat < 1.5 || mat > 3.5 && mat < 4.5) {
            // plaster: village blocks (light cream / pale tones), churches pure white
            float hs = fract(seed * 13.7); vec3 tone = mat > 3.5 ? vec3(0.86, 0.85, 0.81) : hs < 0.35 ? mix(vec3(0.82, 0.79, 0.72), vec3(0.76, 0.73, 0.67), seed) : hs < 0.6 ? vec3(0.80, 0.80, 0.78) : hs < 0.78 ? vec3(0.83, 0.75, 0.58) : hs < 0.9 ? vec3(0.72, 0.71, 0.68) : vec3(0.80, 0.67, 0.58);
            col = lin(tone) * exp(sk.g * 0.7) * (0.93 + 0.1 * blot);
            vec3 wd = mat > 3.5 ? windows(uv, 5.0, 7.0, 0.22, 0.45, 0.0) : windows(uv, 2.7, 2.85, 0.42, 0.42, 0.3);
            wd.xy *= (1.0 - far) * win * smoothstep(0.25, 0.4, under); gSill *= win * (1.0 - far); gPane = clamp(wd.x + wd.y, 0.0, 1.0);
            if (mat < 1.5 && vCol.b > 0.5 && hs < 0.8) { vec2 cl = vec2(uv.x / 2.7, (uv.y - 0.3) / 2.85), f = fract(cl); float sh = (step(0.085, f.x) - step(0.225, f.x) + step(0.775, f.x) - step(0.915, f.x)) * step(0.22, f.y) * (1.0 - step(0.7, f.y)) * step(0.0, cl.y) * (1.0 - far) * win * smoothstep(0.25, 0.4, under);
              vec3 sc = hs < 0.2 ? vec3(0.17, 0.29, 0.17) : hs < 0.45 ? vec3(0.40, 0.14, 0.10) : hs < 0.62 ? vec3(0.34, 0.37, 0.38) : vec3(0.33, 0.22, 0.14); col = mix(col, lin(sc) * (0.8 + 0.4 * step(0.5, fract(uv.y / 0.09))), sh); gPane = max(gPane, sh); }
            col = mix(col, lin(vec3(0.95)), wd.y * 0.8);
            col = mix(col, glass(wd.z), wd.x);
            glow = mix(wd.x * step(0.45, wd.z), 0.035 * win, far);
            spec = wd.x * 0.25;
          } else if (mat < 2.5) {
            // Bernese chalet: whitewashed ground floor, dark timber above with plank lines,
            // white-framed windows with painted shutters
            float tb = vCol.b > 0.5 && fract(seed * 37.3) < 0.3 ? 5.1 : 2.5, timber = smoothstep(tb, tb + 0.1, uv.y);
            vec3 plaster = lin(vec3(0.8, 0.78, 0.72)) * exp(sk.g * 0.7) * (0.92 + 0.1 * blot);
            // larch and spruce: burnt nearly black by the sun on the south side, warm brown where the roof protects it, silver-grey where rain beats on it
            float south = smoothstep(-0.2, 0.8, n.z), beaten = smoothstep(0.8, 3.6, under + run * 1.6) * (0.35 + 0.45 * fract(seed * 5.3));
            vec3 wood = lin(mix(vec3(0.44, 0.28, 0.16), vec3(0.50, 0.35, 0.21), fract(seed * 3.1))); wood = mix(wood, lin(vec3(0.27, 0.165, 0.10)), south * (0.35 + 0.5 * fract(seed * 7.7))); wood = mix(wood, lin(vec3(0.46, 0.42, 0.37)), beaten * (1.0 - 0.6 * south));
            wood *= exp(sk.b * 1.9) * (0.88 + 0.22 * run);
            col = mix(plaster, wood, timber);
            vec3 wd = windows(uv, 2.4, 2.6, 0.36, 0.42, 0.25); wd.xy *= (1.0 - far) * win * smoothstep(0.25, 0.4, under); gSill *= win * (1.0 - far) * (1.0 - timber); gPane = clamp(wd.x + wd.y, 0.0, 1.0);
            vec2 cell = vec2(uv.x / 2.4, (uv.y - 0.25) / 2.6);
            float fx = fract(cell.x);
            float shut = (step(0.12, fx) - step(0.29, fx) + step(0.71, fx) - step(0.88, fx)) * smoothstep(0.2, 0.22, fract(cell.y)) * (1.0 - smoothstep(0.66, 0.68, fract(cell.y))) * step(0.0, cell.y) * (1.0 - far) * win * smoothstep(0.25, 0.4, under);
            vec3 shutC = (seed > 0.62 ? lin(vec3(0.17, 0.29, 0.17)) : seed > 0.34 ? lin(vec3(0.45, 0.13, 0.09)) : lin(vec3(0.33, 0.22, 0.14))) * (0.8 + 0.4 * step(0.5, fract(uv.y / 0.09))) * exp(sk.b * 0.8); gPane = max(gPane, shut * step(0.35, wd.z));
            col = mix(col, shutC, shut * step(0.35, wd.z));
            col = mix(col, lin(vec3(0.92)), wd.y);
            col = mix(col, glass(wd.z), wd.x);
            glow = mix(wd.x * step(0.5, wd.z), 0.03 * timber * win, far);
            spec = wd.x * 0.25;
          } else if (mat < 3.5) {
            // barn: vertical weathered boards, a few small windows
            col = lin(mix(vec3(0.33, 0.235, 0.16), vec3(0.42, 0.33, 0.24), seed)) * (0.8 + 0.3 * vnoise(vec2(floor(uv.x / 0.17), uv.y * 0.3) + seed * 9.0));
            col = mix(col, lin(vec3(0.47, 0.44, 0.40)), smoothstep(0.5, 3.2, under + run * 1.5) * (0.25 + 0.55 * fract(seed * 5.3))) * exp(sk.b * 1.9);
            vec3 wd = windows(uv, 4.5, 3.0, 0.16, 0.25, 0.5); wd.xy *= (1.0 - far) * win * step(0.6, fract(seed * 7.0)) * step(0.62, wd.z); gSill = 0.0;
            col = mix(col, lin(vec3(0.06)), wd.x);
            glow = wd.x * step(0.75, wd.z);
          } else if (mat < 5.5) {
            col = lin(vec3(0.17, 0.18, 0.2)) * (0.9 + 0.1 * vnoise(uv * 3.0)); spec = 0.15;   // spire / metal
          } else if (mat < 6.5) {
            // hall cladding: corrugated panels, a band of windows
            col = lin(mix(vec3(0.62, 0.63, 0.62), vec3(0.72, 0.68, 0.6), seed)) * mix(0.88 + 0.12 * sin(uv.x * 12.0), 1.0, far) * (0.86 + 0.2 * run);
            float band = smoothstep(3.6, 3.7, uv.y) * (1.0 - smoothstep(4.8, 4.9, uv.y)) * (1.0 - far) * win;
            col = mix(col, lin(vec3(0.12, 0.15, 0.18)), band * 0.85);
            glow = band * step(0.6, seed) * 0.6; spec = band * 0.2;
          } else if (mat < 7.5) {
            col = lin(vec3(0.55, 0.65, 0.62)); spec = 0.5;                                     // greenhouse glass
          } else if (mat < 8.5) {
            col = lin(vec3(0.5, 0.48, 0.44)) * exp(sk.a * 2.0) * (0.85 + 0.25 * blot);                 // stone hut
          } else if (mat > 12.5) {
            // a board over the door, or ivy on the wall (seed: which)
            float k = floor(seed * 16.0 + 0.5); vec2 t = clamp(uv, 0.01, 0.99); t.y = 1.0 - t.y; bool ivy = mat > 13.5; vec4 m = texture2D(tMarks, ivy ? (vec2(k, 1.0) + t) / 4.0 * vec2(1.0, 1.0) : vec2((mod(k, 2.0) + t.x) * 0.5, 0.5 + (floor(k / 2.0) + t.y) * 0.125));
            if (ivy && m.a < 0.4) discard; col = pow(m.rgb, vec3(2.2)); if (ivy) { col *= 1.15 * mix(vec3(1.0), vec3(1.5, 0.75, 0.4), uSeason.x * 0.8); if (uSeason.y > 0.5) discard; n = normalize(n + (vec3(vnoise(uv * 40.0), vnoise(uv * 37.0 + 4.0), vnoise(uv * 43.0 + 9.0)) - 0.5) * 1.1); }
          } else if (mat > 11.5) {
            // silo, tank or stack: painted steel rings, rust at the seams
            col = lin(mix(vec3(0.60, 0.61, 0.58), vec3(0.40, 0.46, 0.42), seed)) * (0.82 + 0.25 * run) * mix(1.0 - 0.25 * step(0.95, fract(uv.y / 1.5)), 0.98, far); col = mix(col, lin(vec3(0.42, 0.26, 0.16)), 0.25 * smoothstep(0.6, 0.8, run) * smoothstep(0.4, 0.7, blot)); spec = 0.05;
          } else if (mat > 10.5) {
            // National Park rustic: dark stained board-and-batten, white-trimmed window rows,
            // a heavy stone footing
            col = lin(mix(vec3(0.30, 0.21, 0.14), vec3(0.38, 0.27, 0.17), seed)) * (0.82 + 0.25 * vnoise(vec2(floor(uv.x / 0.3), uv.y * 0.4) + seed * 5.0));
            col *= mix(0.82 + 0.18 * smoothstep(0.0, 0.1, fract(uv.x / 0.3)), 0.92, far);
            vec3 wd = windows(uv, 2.9, 3.1, 0.38, 0.5, 1.2); wd.xy *= 1.0 - far;
            col = mix(col, lin(vec3(0.88, 0.86, 0.8)), wd.y);
            col = mix(col, lin(vec3(0.07, 0.09, 0.11)), wd.x);
            float foot = 1.0 - smoothstep(1.1, 1.18, uv.y);
            col = mix(col, lin(vec3(0.5, 0.48, 0.45)) * (0.7 + 0.45 * vnoise(uv * vec2(1.6, 3.0))), foot);
            glow = mix(wd.x * step(0.45, wd.z), 0.03, far); spec = wd.x * 0.25;
          } else if (mat < 9.5) {
            col = lin(vec3(0.33, 0.24, 0.155)) * exp(sk.b * 1.2) * (0.85 + 0.2 * blot);         // posts, balcony boards
          } else {
            // balcony railing: vertical cut-out boards with a top rail
            float slat = fract(uv.x / 0.16);
            float rail = step(0.9, uv.y) + step(uv.y, 0.12);
            if (far < 0.6 && rail < 0.5 && (slat < 0.28 || slat > 0.78)) discard;
            col = lin(mix(vec3(0.34, 0.22, 0.12), vec3(0.42, 0.28, 0.16), seed)) * (0.85 + 0.2 * vnoise(vec2(floor(uv.x / 0.16), uv.y * 4.0)));
          }
          // stone footing along the bottom of plaster and chalet walls
          if ((mat > 0.5 && mat < 2.5) || (mat > 3.5 && mat < 4.5)) {
            float plinth = 1.0 - smoothstep(0.55, 0.62, uv.y);
            col = mix(col, lin(vec3(0.52, 0.5, 0.46)) * exp(sk.a * 1.7), plinth * (1.0 - far * 0.5));
            // years of weather: soot-grey runs under the eaves and the sills, earth splashed up from the ground, green where it stays damp
            float pale = mat > 1.5 && mat < 2.5 ? 1.0 - smoothstep(0.0, 0.1, uv.y - (vCol.b > 0.5 && fract(seed * 37.3) < 0.3 ? 5.1 : 2.5)) : 1.0;
            col *= 1.0 - pale * (0.30 * eaves * smoothstep(0.35, 0.75, run) + 0.26 * gSill * (0.4 + 0.9 * run) + 0.10 * smoothstep(0.55, 0.85, blot));
            if (far < 0.95 && pale > 0.01) { vec4 mk = marks(uv, seed, under, length(fwidth(uv))); col = mix(col, mk.rgb, mk.a * pale * (1.0 - gPane) * (1.0 - far)); }
            col = mix(col, col * mix(vec3(0.62, 0.54, 0.44), vec3(0.50, 0.56, 0.38), smoothstep(0.1, 0.9, -n.z)), pale * splash * 0.75);
          }
          // snow on roofs in winter and after snowfall (only on the sloped/flat tops)
          if (mat < 0.5) {
            float up = smoothstep(0.35, 0.6, n.y);
            float fresh = uSeason.w * smoothstep(uSnowLine - 120.0, uSnowLine + 120.0, vW.y);
            float snow = max(uSeason.y * 0.92, fresh) * up * (0.85 + 0.15 * vnoise(uv * 0.7));
            col = mix(col, lin(vec3(0.8, 0.83, 0.88)), clamp(snow, 0.0, 1.0));
          }
          col *= 1.0 - 0.2 * uWet;
          float sun = max(dot(n, uSunDir), 0.0);
          float cs = cloudShadow(vW.xz), lnd = landSun(vW.xz);
          float sky = 0.5 + 0.5 * n.y;
          vec3 light = uPhotoLight * ((0.3 + 0.16 * sky) * bncSky(vB, n) + 0.78 * sun * lnd * (1.0 - 0.6 * cs)) * (1.0 - 0.15 * cs) * mix(vec3(0.72, 0.8, 0.95), vec3(1.0), lnd) + uPhotoLight * bncLight(vB, n);
          // darker where walls meet the ground (contact shadow), and in the shade under the eaves
          if (mat > 0.5 && mat < 12.5) light *= mix(0.62, 1.0, smoothstep(-0.5, 1.6, uv.y));
          if (mat > 0.5 && (mat < 6.5 || mat > 10.5 && mat < 12.5) && vCol.r > 0.01) light *= mix(0.5, 1.0, smoothstep(0.0, 1.5, under));
          light += vec3(1.5, 1.6, 2.0) * uFlash;
          vec3 c = col * light;
          // a glint of sky on glass and wet roofs
          vec3 V = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
          c += (uSkyColor * 1.2 + uSunColor * 0.25 * pow(max(dot(reflect(-V, n), uSunDir), 0.0), 40.0) * (1.0 - cs)) * (spec + uWet * (mat < 0.5 ? 0.34 : 0.10)) * (0.3 + fres);
          // lit windows after dusk
          c += vec3(1.0, 0.62, 0.3) * glow * uNight * 1.6;
          c = applyHaze(c, vW);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }
}
