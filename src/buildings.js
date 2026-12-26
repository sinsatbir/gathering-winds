// 3D buildings from OpenStreetMap footprints (17,758 on the Kander map, see tools/buildings.py).
// Each footprint is extruded to its type's height and given a roof: a gable over the
// footprint's oriented box for the usual rectangular chalets and barns, a low hip for
// irregular shapes, flat for halls. Roofs take their real colour from the swisstopo photo.
// Walls are drawn in the shader: plaster ground floor and dark timber above for chalets,
// weathered boards for barns, plaster with window rows for village blocks, white churches
// with a tower and dark spire. Windows light up at night. Built per 500 m cell near the camera.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';
import { CHAPTER } from './chapter.js';

const DIR = `data/${CHAPTER === 'crater' ? 'crater' : 'kander'}/`;
const CELL = 500;
// wall material codes (aM.x): 0 roof, 1 plaster block, 2 chalet, 3 barn boards, 4 church white,
// 5 spire/dark metal, 6 hall cladding, 7 glass, 8 stone, 9 timber posts
const WALL = { 0: 2, 1: 3, 2: 3, 3: 1, 4: 6, 5: 4, 6: 9, 7: 7, 8: 8, 9: 11 };   // 9: US national-park rustic
const lin = (c) => Math.pow(c / 255, 2.2);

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
      if (!r.ok) return false;
      const d = await r.json();
      this.list = d.b; this.poi = d.poi || [];
      for (let i = 0; i < d.b.length; i++) {
        const b = d.b[i], k = `${Math.floor(b[0] / CELL)},${Math.floor(b[1] / CELL)}`;
        (this.cells.get(k) || this.cells.set(k, []).get(k)).push(i);
      }
      return true;
    } catch (e) { console.warn('buildings', e); return false; }
  }

  update(cam) {
    if (!this.cells.size) return;
    this.mat.uniforms.uDraw.value = this.R;
    const R = this.R, ci = Math.floor(cam.x / CELL), cj = Math.floor(cam.z / CELL), n = Math.ceil(R / CELL) + 1;
    let budget = 2;                                  // cells built per frame (keeps frames smooth)
    const want = [];
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
      const k = `${i},${j}`;
      if (!this.cells.has(k)) continue;
      const d = Math.hypot((i + 0.5) * CELL - cam.x, (j + 0.5) * CELL - cam.z);
      if (d < R + 250) want.push([d, k]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, k] of want) {
      if (this.built.has(k)) continue;
      if (budget-- <= 0) break;
      const m = this._buildCell(this.cells.get(k));
      this.group.add(m); this.built.set(k, m);
    }
    for (const [k, m] of this.built) {
      const [i, j] = k.split(',').map(Number);
      if (Math.hypot((i + 0.5) * CELL - cam.x, (j + 0.5) * CELL - cam.z) > R + 700) {
        this.group.remove(m); m.geometry.dispose(); this.built.delete(k);
      }
    }
  }

  // ------------------------------------------------------------------ geometry
  _buildCell(ids) {
    const P = [], N = [], C = [], M = [];
    const H = this.height;
    const tri = (a, b, c, col, mat, ua, ub, uc) => {
      // flat-shaded triangle; normal from the winding, flipped to face up/out as asked
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      for (const [p, uv] of [[a, ua], [b, ub], [c, uc]]) { P.push(p[0], p[1], p[2]); N.push(nx, ny, nz); C.push(col[0], col[1], col[2]); M.push(mat[0], uv[0], uv[1], mat[1]); }
    };
    // quad a-b-c-d (counter-clockwise seen from outside)
    const quad = (a, b, c, d, col, mat, ua, ub, uc, ud) => { tri(a, b, c, col, mat, ua, ub, uc); tri(a, c, d, col, mat, ua, uc, ud); };

    for (const id of ids) {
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
      const wallCol = [eY - gMin, 0, 0];      // (walls: x = eave height above the ground, for the shade under the eaves)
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
          quad([A[0], base, A[2]], [B[0], base, B[2]], [B[0], top, B[2]], [A[0], top, A[2]], [top - gMin, 0, 0], [4, seed], [0, base - gMin], [s, base - gMin], [s, top - gMin], [0, top - gMin]);
          const sp = at(tu, 0, top + sh);
          tri([A[0], top - 0.4, A[2]], [B[0], top - 0.4, B[2]], sp, wallCol, [5, seed], [0, 0], [s, 0], [s / 2, sh]);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 4));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = true;
    return m;
  }

  // ------------------------------------------------------------------ shading
  _material() {
    const u = this.u;
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uSunDir: u.uSunDir, uSunColor: u.uSunColor, uSkyColor: u.uSkyColor, uHaze: u.uHaze, uWallTex: u.uWallTex, uWallRect: u.uWallRect, uWallOn: u.uWallOn, uGold: u.uGold, uMistTex: u.uMistTex, uMistRect: u.uMistRect, uMistOn: u.uMistOn, uFogDensity: u.uFogDensity, uLandTex: u.uLandTex, uLandRect: u.uLandRect, uLandOn: u.uLandOn,
        uTime: u.uTime, uNoiseTex: u.uNoiseTex, uCloudWind: u.uCloudWind, uCloudCover: u.uCloudCover, uPhotoLight: u.uPhotoLight, uNight: u.uNight,
        uSeason: u.uSeason, uWet: u.uWet, uSnowLine: u.uSnowLine, uFlash: u.uFlash,
        uDraw: { value: this.R },
      },
      vertexShader: /* glsl */`
        attribute vec3 aCol; attribute vec4 aM;
        varying vec3 vW; varying vec3 vN; varying vec3 vCol; varying vec4 vM;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz; vN = normal; vCol = aCol; vM = aM;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        ${NOISE}
        ${ATMOS}
        uniform vec3 uPhotoLight; uniform float uNight; uniform vec4 uSeason; uniform float uWet; uniform float uSnowLine; uniform float uFlash; uniform float uDraw;
        varying vec3 vW; varying vec3 vN; varying vec3 vCol; varying vec4 vM;
        vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
        // a window grid: returns (glass mask, frame mask, window id)
        vec3 windows(vec2 uv, float per, float floorH, float w, float h, float y0) {
          vec2 cell = vec2(uv.x / per, (uv.y - y0) / floorH);
          vec2 f = fract(cell), id = floor(cell);
          vec2 aa = fwidth(cell) * 1.2;
          float hx = smoothstep(0.5 - w * 0.5 - aa.x, 0.5 - w * 0.5, f.x) * (1.0 - smoothstep(0.5 + w * 0.5, 0.5 + w * 0.5 + aa.x, f.x));
          float hy = smoothstep(0.25 - aa.y, 0.25, f.y) * (1.0 - smoothstep(0.25 + h, 0.25 + h + aa.y, f.y));
          float fx = smoothstep(0.5 - w * 0.5 - 0.06 - aa.x, 0.5 - w * 0.5 - 0.06, f.x) * (1.0 - smoothstep(0.5 + w * 0.5 + 0.06, 0.5 + w * 0.5 + 0.06 + aa.x, f.x));
          float fy = smoothstep(0.2 - aa.y, 0.2, f.y) * (1.0 - smoothstep(0.3 + h, 0.3 + h + aa.y, f.y));
          float g = hx * hy * step(0.0, cell.y);
          return vec3(g, fx * fy * step(0.0, cell.y) - g, hash12(id + 7.0));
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
          if (mat < 0.5) {
            // roof: the photo's colour, with rows of tiles / shingles and a darker eave
            col = vCol;
            float rows = smoothstep(0.0, 0.18, fract(uv.y / 0.36)) * 0.18 + 0.82;
            float tiles = vnoise(vec2(uv.x * 1.6, floor(uv.y / 0.36)) + seed * 40.0);
            col *= mix(rows * (0.92 + 0.16 * tiles), 0.97, far);
            col *= 0.9 + 0.2 * vnoise(uv * 0.3 + seed * 17.0);
            spec = 0.04;
          } else if (mat < 1.5 || mat > 3.5 && mat < 4.5) {
            // plaster: village blocks (light cream / pale tones), churches pure white
            vec3 tone = mat > 3.5 ? vec3(0.86, 0.85, 0.81) : mix(vec3(0.8, 0.77, 0.7), vec3(0.74, 0.7, 0.63), seed);
            col = lin(tone) * (0.93 + 0.07 * vnoise(uv * 2.0));
            vec3 wd = mat > 3.5 ? windows(uv, 5.0, 7.0, 0.22, 0.45, 0.0) : windows(uv, 2.7, 2.85, 0.42, 0.42, 0.3);
            wd.xy *= 1.0 - far;
            col = mix(col, lin(vec3(0.95)), wd.y * 0.8);
            col = mix(col, lin(vec3(0.1, 0.12, 0.14)), wd.x);
            glow = mix(wd.x * step(0.45, wd.z), 0.035, far);
            spec = wd.x * 0.25;
          } else if (mat < 2.5) {
            // Bernese chalet: whitewashed ground floor, dark timber above with plank lines,
            // white-framed windows with painted shutters
            float timber = smoothstep(2.5, 2.6, uv.y);
            vec3 plaster = lin(vec3(0.8, 0.78, 0.72));
            vec3 wood = lin(mix(vec3(0.36, 0.22, 0.12), vec3(0.45, 0.3, 0.17), seed)) * (0.85 + 0.25 * vnoise(vec2(uv.x * 0.4, floor(uv.y / 0.22)) * 3.0));
            wood *= mix(0.78 + 0.22 * smoothstep(0.0, 0.25, fract(uv.y / 0.22)), 0.9, far);
            col = mix(plaster, wood, timber);
            vec3 wd = windows(uv, 2.4, 2.6, 0.36, 0.42, 0.25); wd.xy *= 1.0 - far;
            vec2 cell = vec2(uv.x / 2.4, (uv.y - 0.25) / 2.6);
            float fx = fract(cell.x);
            float shut = (step(0.12, fx) - step(0.29, fx) + step(0.71, fx) - step(0.88, fx)) * smoothstep(0.2, 0.22, fract(cell.y)) * (1.0 - smoothstep(0.66, 0.68, fract(cell.y))) * step(0.0, cell.y) * (1.0 - far);
            vec3 shutC = seed > 0.5 ? lin(vec3(0.18, 0.32, 0.17)) : lin(vec3(0.55, 0.12, 0.08));
            col = mix(col, shutC, shut * step(0.35, wd.z));
            col = mix(col, lin(vec3(0.92)), wd.y);
            col = mix(col, lin(vec3(0.08, 0.1, 0.12)), wd.x);
            glow = mix(wd.x * step(0.5, wd.z), 0.03 * timber, far);
            spec = wd.x * 0.25;
          } else if (mat < 3.5) {
            // barn: vertical weathered boards, a few small windows
            col = lin(mix(vec3(0.32, 0.24, 0.17), vec3(0.42, 0.34, 0.25), seed)) * (0.8 + 0.3 * vnoise(vec2(floor(uv.x / 0.25), uv.y * 0.3) + seed * 9.0));
            col *= mix(0.8 + 0.2 * smoothstep(0.0, 0.12, fract(uv.x / 0.25)), 0.92, far);
            vec3 wd = windows(uv, 4.5, 3.0, 0.16, 0.25, 0.5); wd.xy *= (1.0 - far) * step(0.6, fract(seed * 7.0));
            col = mix(col, lin(vec3(0.06)), wd.x);
            glow = wd.x * step(0.75, wd.z);
          } else if (mat < 5.5) {
            col = lin(vec3(0.17, 0.18, 0.2)) * (0.9 + 0.1 * vnoise(uv * 3.0)); spec = 0.15;   // spire / metal
          } else if (mat < 6.5) {
            // hall cladding: corrugated panels, a band of windows
            col = lin(mix(vec3(0.62, 0.63, 0.62), vec3(0.72, 0.68, 0.6), seed)) * mix(0.88 + 0.12 * sin(uv.x * 12.0), 1.0, far);
            float band = smoothstep(3.6, 3.7, uv.y) * (1.0 - smoothstep(4.8, 4.9, uv.y)) * (1.0 - far);
            col = mix(col, lin(vec3(0.12, 0.15, 0.18)), band * 0.85);
            glow = band * step(0.6, seed) * 0.6; spec = band * 0.2;
          } else if (mat < 7.5) {
            col = lin(vec3(0.55, 0.65, 0.62)); spec = 0.5;                                     // greenhouse glass
          } else if (mat < 8.5) {
            col = lin(vec3(0.5, 0.49, 0.46)) * (0.75 + 0.4 * vnoise(uv * 2.5));                 // stone hut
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
            col = lin(vec3(0.3, 0.22, 0.14)) * (0.85 + 0.2 * vnoise(uv * vec2(1.0, 6.0)));         // posts, balcony boards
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
            col = mix(col, lin(vec3(0.52, 0.5, 0.46)) * (0.8 + 0.35 * vnoise(uv * vec2(2.0, 4.0))), plinth * (1.0 - far * 0.5));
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
          vec3 light = uPhotoLight * (0.3 + 0.16 * sky + 0.78 * sun * lnd * (1.0 - 0.6 * cs)) * (1.0 - 0.15 * cs) * mix(vec3(0.72, 0.8, 0.95), vec3(1.0), lnd);
          // darker where walls meet the ground (contact shadow), and in the shade under the eaves
          if (mat > 0.5) light *= mix(0.62, 1.0, smoothstep(-0.5, 1.6, uv.y));
          if (mat > 0.5 && (mat < 6.5 || mat > 10.5) && vCol.r > 0.5) light *= mix(0.55, 1.0, smoothstep(0.0, 1.6, vCol.r - uv.y));
          light += vec3(1.5, 1.6, 2.0) * uFlash;
          vec3 c = col * light;
          // a glint of sky on glass and wet roofs
          vec3 V = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
          c += (uSkyColor * 1.2 + uSunColor * 0.25 * pow(max(dot(reflect(-V, n), uSunDir), 0.0), 40.0) * (1.0 - cs)) * (spec + uWet * 0.15) * (0.3 + fres);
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
