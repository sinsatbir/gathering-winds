// What stands on the ground close to the bird: tufts of grass that take their colour from the photo under them, flowers in drifts, ferns under the
// trees, stones where the land is bare. Nothing is stored: the land is a grid of places, each place's number decides what (and whether anything)
// grows there, and the graphics chip reads the photo to see if it is meadow, rock, road or water. So the same tuft is always in the same
// spot, all the way across the map, and it costs no download. The grids lie over one another, coarser and wider: the closer, the denser.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, WIND, SHADOW, BOUNCE, BNC } from './glsl.js';

const WIN = 72;      // the heights round the bird: this many corners of the land's own mesh each way, so everything stands exactly on it
// per map: the drifts' colours (a share of each), how thick the meadows are, whether stones lie about
const LANDS = {
  kander: { flowers: [[0.95, 0.72, 0.05], [0.92, 0.92, 0.88], [0.30, 0.27, 0.80], [0.85, 0.36, 0.62]], tall: 1.0 },
  crater: { flowers: [[0.38, 0.30, 0.80], [0.86, 0.24, 0.12], [0.93, 0.92, 0.84], [0.94, 0.74, 0.10]], tall: 0.8 },
  normandy: { flowers: [[0.78, 0.055, 0.03], [0.92, 0.92, 0.88], [0.92, 0.74, 0.07], [0.42, 0.38, 0.82]], tall: 1.15 },
};
LANDS.school = LANDS.kander;
// kind: [spacing in metres, cells each way] for every grid; `light` for built-in graphics and phones
const SIZES = {
  full: { grass: [[0.42, 144], [0.95, 136], [2.1, 128]], flower: [[0.85, 104], [2.2, 88]], stone: [[1.5, 80], [3.6, 84]] },
  light: { grass: [[0.50, 88], [1.05, 92], [2.3, 88]], flower: [[0.95, 92]], stone: [[2.0, 84]] },
};

const COMMON = /* glsl */ `
  attribute vec2 iC; uniform float uSp, uN, uSeed; uniform vec2 uMid; uniform vec4 uWin; uniform sampler2D tLand, uDetail, uPhoto, uWood, uRiver; uniform vec4 uDetailRect, uPhotoRect; uniform float uHasDetail, uHasRiver, uPx; uniform vec3 uPhotoLight; uniform vec4 uSeason; uniform float uSnowLine, uWet, uFlash;
  varying vec3 vC; varying vec4 vHz;
  vec4 h4(vec2 c){ vec4 p = fract(vec4(c.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); p += dot(p, p.wzxy + 33.33); return fract((p.xxyz + p.yzzw) * p.zywx); }
  const vec4 GONE = vec4(2.0, 2.0, 2.0, 1.0);
  vec4 r0, r1; vec3 P, N, base, lit; float dist, green, wood, bare, slope, snow;
  // the place, its light and what the photo shows there. false: nothing here
  bool place(float tall){
    vec2 cell = uMid + iC - floor(uN * 0.5), id = mod(cell, 4096.0) + uSeed; r0 = h4(id); r1 = h4(id + 171.7); vec2 xz = (cell + 0.1 + 0.8 * r0.xy) * uSp;
    vec2 q = (xz - uDetailRect.xy) / uDetailRect.zw; if (q.x < 0.0 || q.y < 0.0 || q.x >= 1.0 || q.y >= 1.0) return false;      // (each square kilometre draws its own)
    vec2 g = (xz - uWin.xy) / uWin.z, f = fract(g); ivec2 k = ivec2(floor(g)); if (k.x < 0 || k.y < 0 || k.x > ${WIN - 2} || k.y > ${WIN - 2}) return false;
    vec2 a = texelFetch(tLand, k, 0).rg, b = texelFetch(tLand, k + ivec2(1, 0), 0).rg, c = texelFetch(tLand, k + ivec2(0, 1), 0).rg, d = texelFetch(tLand, k + ivec2(1, 1), 0).rg; if (max(max(a.g, b.g), max(c.g, d.g)) > 0.02) return false;      // water
    float y; vec2 s; if (f.x + f.y <= 1.0) { s = vec2(b.r - a.r, c.r - a.r); y = a.r + dot(s, f); } else { s = vec2(d.r - c.r, d.r - b.r); y = d.r - dot(s, 1.0 - f); }
    P = vec3(xz.x, y, xz.y); N = normalize(vec3(-s.x, uWin.z, -s.y)); slope = 1.0 - N.y; dist = length(P - cameraPosition);
    vec4 pc = projectionMatrix * viewMatrix * vec4(P + vec3(0.0, tall * 0.5, 0.0), 1.0); if (pc.w < 0.5 || abs(pc.x) > pc.w + 1.6 || abs(pc.y) > pc.w + 2.0) return false;
    vec2 u = (xz - uPhotoRect.xy) / uPhotoRect.zw; if (uHasRiver > 0.5 && textureLod(uRiver, u, 0.0).b > 0.02) return false;
    vec3 wide = pow(textureLod(uPhoto, u, 2.6).rgb, vec3(2.2)), p = uHasDetail > 0.5 ? textureLod(uDetail, q, 1.0).rgb : textureLod(uPhoto, u, 0.0).rgb; wood = textureLod(uWood, u, 0.0).r;
    green = smoothstep(-0.004, 0.035, p.g - max(p.r, p.b)); vec3 l = pow(p, vec3(2.2)); const vec3 LU = vec3(0.3, 0.55, 0.15); float lw = dot(wide, LU), lp = dot(l, LU);
    bare = 1.0 - green; base = l; if (lp < lw * 0.72) base = mix(l, wide, 0.75);      // (a shadow painted into the photo is no colour of the ground)
    base = mix(base, wide, 0.2); float fresh = uSeason.w * smoothstep(uSnowLine - 120.0, uSnowLine + 120.0, y); snow = max(uSeason.y * 0.8, fresh);
    // the same light the land beside it gets (terrain.js)
    float cs = cloudShadow(xz); vec4 bn = bounceAt(xz); float sun = max(dot(N, uSunDir), 0.0);
    lit = uPhotoLight * (0.68 + 0.5 * sun) * (1.0 - 0.38 * cs) * inShade(landSun(xz)) * mix(1.0, bncSky(bn, N), 0.7) * mix(0.42, 1.0, sunShadow(P + vec3(0.0, 0.8, 0.0), 0.0004)) + uPhotoLight * bncLight(bn, N) * 0.9 + vec3(1.5, 1.6, 2.0) * uFlash;
    return true; }
  float reach(){ float R = uSp * uN * 0.5; return 1.0 - smoothstep(R * 0.62, R * 0.94, dist); }      // it grows in at the edge of its grid
  void put(vec3 w){ vHz = hazeAt(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`;
const HEAD = `${NOISE}\n${ATMOS}\n${SHADOW}\n${WIND}\n${BOUNCE}\n${BNC}\n${COMMON}`;
const FRAG = /* glsl */ `varying vec3 vC; varying vec4 vHz; void main(){ gl_FragColor = vec4(vC * vHz.a + vHz.rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`;

const KINDS = {
  grass: { side: THREE.DoubleSide, vert: /* glsl */ `
    void main(){
      gl_Position = GONE; vC = vec3(0.0); vHz = vec4(0.0); if (!place(0.6)) return; float sz = reach(); if (sz < 0.02) return;
      float patch_ = vnoise(P.xz * 0.045) * 0.6 + vnoise(P.xz * 0.21 + 9.0) * 0.4, under = smoothstep(0.35, 0.7, wood), want = green * mix(0.45 + 0.75 * smoothstep(0.25, 0.65, patch_), 0.42, under) * smoothstep(0.42, 0.26, slope) * (1.0 - 0.9 * snow);
      if (r0.z > want) return;
      float b = position.z, y = position.y; vec4 q = h4(vec2(b * 7.3, 3.1) + r1.xy * 311.0);
      // meadow: long and thin, some stalks high above the rest. Under trees: low, broad, dark (ferns and bilberry)
      float coarse = clamp(uSp * 0.42, 0.24, 0.9), H = mix((0.24 + 0.42 * q.x * q.x + 0.34 * patch_) * (0.72 + 0.6 * coarse) * uTall, 0.34 + 0.25 * q.x, under) * mix(1.0, 0.55, uSeason.y) * sz;
      float a = q.y * 6.2832, lean = (0.18 + 0.75 * q.z * q.z) * mix(1.0, 1.5, under), wide = mix(0.014 + 0.018 * q.w, 0.05 + 0.05 * q.w, under) * (0.62 + 1.15 * coarse); wide = max(wide, uPx * dist * 0.62);      // (never thinner than a dot can show)
      vec2 dir = vec2(cos(a), sin(a)), side = vec2(-dir.y, dir.x), root = (h4(r1.zw * 97.0 + b).xy - 0.5) * min(uSp * 0.95, 0.55 + uSp * 0.22); float gu = gust(P.xz), t = uTime * (2.2 + q.x) + q.y * 40.0 + P.x * 0.35;
      vec3 w = P + vec3(root.x, -(N.x * root.x + N.z * root.y) / N.y - 0.02, root.y); vec2 bend = dir * lean + WDIR * (0.10 + 0.95 * gu + (0.05 + 0.13 * gu) * sin(t)); float bl = length(bend); bend *= min(1.0, 1.25 / max(bl, 0.01));
      w.xz += bend * H * y * y * 0.75 + side * position.x * wide * (1.0 - y * 0.75); w.y += H * (y - 0.32 * min(bl, 1.25) * y * y);
      float lum = dot(base, vec3(0.3, 0.55, 0.15)); vec3 leaf = mix(base * vec3(1.04, 1.10, 0.80), lum * vec3(0.95, 1.18, 0.38), 0.35); leaf = mix(leaf, lum * vec3(1.45, 1.32, 0.66), step(0.86, q.w) * (0.6 - 0.35 * under) + uSeason.x * 0.35 + uSeason.y * 0.6);
      leaf = mix(leaf, mix(vec3(0.040, 0.062, 0.020), vec3(0.070, 0.090, 0.030), q.z), under * 0.75);
      vec3 v = normalize(cameraPosition - w); float thru = pow(max(dot(-v, uSunDir), 0.0), 3.0) * y;      // the sun through the blades
      vC = leaf * lit * (mix(0.50, 1.42 + 0.34 * (gu - 0.3), y) * mix(0.82, 1.18, r1.x)) + leaf * uSunColor * thru * 0.30 * vec3(1.0, 1.1, 0.5) * landSun(P.xz); put(w);
    }` },
  flower: { side: THREE.DoubleSide, vert: /* glsl */ `
    varying vec3 vQ;
    void main(){
      gl_Position = GONE; vC = vec3(0.0); vHz = vec4(0.0); vQ = vec3(0.0); if (!place(0.6)) return; float sz = reach(); if (sz < 0.02) return;
      // drifts: each colour keeps to its own patches of meadow, a few strays between
      float d1 = vnoise(P.xz * 0.019 + 41.0), d2 = vnoise(P.xz * 0.034 + 87.0), d3 = vnoise(P.xz * 0.027 + 13.0), d4 = vnoise(P.xz * 0.041 + 59.0), m = max(max(d1, d2), max(d3, d4)); int k = r1.w > 0.93 ? int(r1.x * 3.99) : m == d1 ? 0 : m == d2 ? 1 : m == d3 ? 2 : 3;
      float want = smoothstep(0.35, 0.9, green) * smoothstep(0.60, 0.86, m) * (1.0 - smoothstep(0.25, 0.5, wood)) * smoothstep(0.36, 0.2, slope) * (1.0 - min(1.0, uSeason.x * 0.85 + uSeason.y + snow)); if (r0.z > want * 0.95 + 0.012 * green * (1.0 - uSeason.y)) return;
      float b = floor(position.z), head = fract(position.z) * 2.0; vec4 q = h4(vec2(b * 5.9, 8.7) + r1.yz * 271.0); float a = q.y * 6.2832, H = (0.38 + 0.40 * q.x) * uTall * sz, gu = gust(P.xz); vec2 root = (q.zw - 0.5) * uSp * 0.95;
      vec3 w = P + vec3(root.x, -(N.x * root.x + N.z * root.y) / N.y, root.y); vec2 bend = vec2(cos(a), sin(a)) * 0.16 + WDIR * (0.08 + 0.5 * gu + 0.1 * gu * sin(uTime * 3.1 + q.x * 30.0)); vec3 v = normalize(cameraPosition - w), rt = normalize(vec3(v.z, 0.0, -v.x) + vec3(1e-4, 0.0, 0.0));
      if (head < 0.5) { float y = position.y; w.xz += bend * H * y * y + rt.xz * position.x * max(0.006, uPx * dist * 0.4); w.y += H * y; vC = base * vec3(0.8, 1.0, 0.55) * lit * mix(0.5, 1.0, y); }
      else { w.xz += bend * H; w.y += H; float s = max(0.030 + 0.030 * q.w, uPx * dist * 0.95) * sz; vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), v, 0.55) + vec3(bend.x, 0.0, bend.y) * 0.4), sd = normalize(cross(up, rt)); w += (rt * position.x + sd * position.y) * s;      // the face, turned half to the sky
        vC = uFl[k] * mix(0.75, 1.12, q.x) * lit * 0.50; vQ = vec3(position.xy, float(k == 1 || k == 0) + 1.0); }
      put(w);
    }`, frag: /* glsl */ `varying vec3 vC, vQ; varying vec4 vHz; void main(){ vec3 c = vC; if (vQ.z > 0.5) { float r = length(vQ.xy), p = 0.74 + 0.26 * cos(5.0 * atan(vQ.y, vQ.x)); if (r > p && fwidth(r) < 0.5) discard; c = mix(vec3(0.75, 0.48, 0.03) * dot(vC, vec3(0.5)), c, smoothstep(0.2, 0.34, r)) * (0.78 + 0.3 * r); } gl_FragColor = vec4(c * vHz.a + vHz.rgb, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` },
  stone: { side: THREE.FrontSide, vert: /* glsl */ `
    void main(){
      gl_Position = GONE; vC = vec3(0.0); vHz = vec4(0.0); if (!place(0.5)) return; float sz = reach(); if (sz < 0.02) return;
      // broken rock on the slopes, a gravel of it on bare ground, here and there one in the grass
      float drift = smoothstep(0.42, 0.75, vnoise(P.xz * 0.05 + 71.0) * 0.6 + vnoise(P.xz * 0.23) * 0.4), want = bare * smoothstep(0.07, 0.24, slope) * smoothstep(0.62, 0.40, slope) * (0.12 + 0.75 * drift) + green * 0.05 * drift * smoothstep(0.02, 0.12, slope) + wood * 0.05; if (r0.z > want) return;
      float S = uSp * (0.045 + 0.24 * r0.w * r0.w * r0.w) * mix(1.0, 0.7, green) * sz; // one broken block, turned every way and stretched: no two look the same
      vec3 ax = normalize(r1.xyz - 0.5 + 1e-3), e1 = normalize(cross(ax, vec3(0.31, 0.9, 0.27))), e2 = cross(ax, e1), sc = vec3(1.25 + 0.5 * r1.w, 0.72 + 0.35 * r1.x, 1.0); mat3 R = mat3(e1, ax, e2); vec3 p = R * position * sc, nn = normalize(R * normal / sc); vec4 q = r1.wzyx;
      vec3 w = P + p * S - N * S * 0.04; vec3 al = mix(base, vec3(dot(base, vec3(0.333))) * vec3(1.03, 1.0, 0.95), 0.6); float l = dot(al, vec3(0.333)); al *= clamp(l, 0.10, 0.34) / max(l, 0.001) * mix(0.72, 1.25, r1.y) * (0.85 + 0.3 * q.y);
      al = mix(al, vec3(0.080, 0.092, 0.040), smoothstep(0.45, 0.9, nn.y) * 0.55 * green); al = mix(al, vec3(0.62, 0.66, 0.72), snow * smoothstep(0.2, 0.7, nn.y));      // moss, or snow, on top
      float sun = max(dot(nn, uSunDir), 0.0), foot = smoothstep(-0.15, 0.6, dot(p, N)); vC = al * (lit * (0.58 + 0.24 * nn.y) + uPhotoLight * 0.72 * sun * landSun(P.xz) * (1.0 - 0.6 * cloudShadow(P.xz))) * mix(0.62, 1.0, foot) * (1.0 - 0.3 * uWet); put(w);
    }` },
};

const grid = (geo, N) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', geo.attributes.position); if (geo.attributes.normal) g.setAttribute('normal', geo.attributes.normal); if (geo.index) g.setIndex(geo.index); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Int16Array(N * N * 2), 2).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g; };
// a block broken off a cliff: a ball cut by a dozen planes, every face flat
function rock(detail) {
  let q = 5; const R = () => ((q = (q * 16807) % 2147483647) / 2147483647) * 2 - 1, C = []; for (let i = 0; i < 11; i++) { const v = new THREE.Vector3(R(), R(), R()).normalize(); C.push([v, 0.52 + 0.3 * Math.abs(R())]); }
  const g = new THREE.IcosahedronGeometry(1, detail), A = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i); let r = 1; for (const [n, d] of C) { const t = v.dot(n); if (t > 0.05) r = Math.min(r, d / t); } v.multiplyScalar(r * 1.25); A.setXYZ(i, v.x, v.y, v.z); }
  const o = g.index ? g.toNonIndexed() : g; o.computeVertexNormals(); return o;
}
const verts = (P) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g; };
// a tuft: near ones have blades that curve (two pieces), further off a blade is one sliver
function tuft(blades, two) { const P = [], I = []; for (let b = 0; b < blades; b++) { const o = P.length / 3; if (two) { P.push(-1, 0, b, 1, 0, b, -1, 0.5, b, 1, 0.5, b, 0, 1, b); for (const i of [0, 1, 2, 1, 3, 2, 2, 3, 4]) I.push(o + i); } else { P.push(-1, 0, b, 1, 0, b, 0, 1, b); I.push(o, o + 1, o + 2); } } const g = verts(P); g.setIndex(I); return g; }
function posy(n) { const P = []; for (let b = 0; b < n; b++) { P.push(-1, 0, b, 1, 0, b, 0, 1, b); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) P.push(x, y, b + 0.5); } return verts(P); }

export class Cover {
  constructor(scene, uniforms, built, chapter, size) {
    this.u = uniforms; this.built = built; this.G = built.grid; this.land = LANDS[chapter]; this.group = new THREE.Group(); this.group.name = 'cover'; scene.add(this.group); this.k = null;
    const t = this.tex = new THREE.DataTexture(new Float32Array(WIN * WIN * 2), WIN, WIN, THREE.RGFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; this.at = [1e9, 1e9]; this.dir = new THREE.Vector3(); this.uPx = { value: 0.001 }; this.win = { value: new THREE.Vector4() };
    this.set(size);
  }
  static has(chapter) { return !!LANDS[chapter]; }
  set(size) {
    if (size === this.size) return; this.size = size; for (const l of this.levels || []) { l.geo.dispose(); for (const m of l.meshes) { this.group.remove(m); m.material.dispose(); } } this.levels = []; const S = SIZES[size]; if (!S) return;
    const near = size === 'full'; let seed = 0;
    for (const kind of ['grass', 'flower', 'stone']) S[kind].forEach(([sp, N], i) => {
      const geo = grid(kind === 'grass' ? tuft(near ? 9 - i * 2 : 7, i < (near ? 2 : 1)) : kind === 'flower' ? posy(4) : rock(near && !i ? 2 : 1), N); this.levels.push({ kind, sp, N, geo, R: sp * N / 2, seed: (seed += 531), mid: { value: new THREE.Vector2() }, meshes: [] }); });
  }
  // which places of a grid can be seen at all: only those go to the graphics chip
  _seen(l, cam) {
    const G = this.G, A = l.geo.attributes.iC, a = A.array, F = this.planes, N = l.N, h = N >> 1, sp = l.sp, R2 = (l.R * 0.95) ** 2, mx = l.mid.value.x - h, mz = l.mid.value.y - h, H = G.H, k = 1 / G.sx; let n = 0;
    for (let j = 0; j < N; j++) {
      const z = (mz + j + 0.5) * sp, dz = z - cam.z, zz = Math.max(0, Math.min(G.nz - 1, Math.round((z - G.z0) * k))) * G.nx;
      for (let i = 0; i < N; i++) {
        const x = (mx + i + 0.5) * sp, dx = x - cam.x; if (dx * dx + dz * dz > R2) continue; const y = H[zz + Math.max(0, Math.min(G.nx - 1, Math.round((x - G.x0) * k)))] - cam.y; let o = true;
        for (let q = 0; q < 12; q += 3) if (F[q] * dx + F[q + 1] * y + F[q + 2] * dz < -5.5) { o = false; break; }
        if (o) { a[n++] = i; a[n++] = j; } } }
    l.geo.instanceCount = n >> 1; A.clearUpdateRanges(); A.addUpdateRange(0, Math.max(2, n)); A.needsUpdate = true; return n > 0;
  }
  // one mesh per grid and per square kilometre of photo it lies on
  _mesh(l) {
    const K = KINDS[l.kind], m = new THREE.Mesh(l.geo, new THREE.ShaderMaterial({ side: K.side,
      uniforms: { ...this.u, tLand: { value: this.tex }, uWin: this.win, uPx: this.uPx, uSp: { value: l.sp }, uN: { value: l.N }, uSeed: { value: l.seed }, uMid: l.mid, uTall: { value: this.land.tall }, uFl: { value: this.land.flowers.map((c) => new THREE.Vector3(...c.map((x) => x ** 1.3))) }, uDetail: { value: null }, uHasDetail: { value: 0 }, uDetailRect: { value: new THREE.Vector4() }, uPhoto: { value: null }, uPhotoRect: { value: null }, uWood: { value: null } },
      vertexShader: `uniform float uTall; uniform vec3 uFl[4];\n${HEAD}\n${K.vert}`, fragmentShader: K.frag || FRAG })); m.frustumCulled = false; m.visible = false; this.group.add(m); l.meshes.push(m); return m;
  }
  update(cam, camera, height) {
    if (!this.levels.length || !this.group.visible) return; const G = this.G, i = Math.floor((cam.x - G.x0) / G.sx), j = Math.floor((cam.z - G.z0) / G.sx);
    if (Math.max(Math.abs(i - this.at[0]), Math.abs(j - this.at[1])) > 5) {      // the land's corners round the bird, read afresh every forty metres
      this.at = [i, j]; const o = i - WIN / 2, p = j - WIN / 2, D = this.tex.image.data; let k = 0; for (let b = 0; b < WIN; b++) for (let a = 0; a < WIN; a++, k += 2) { const x = Math.max(0, Math.min(G.nx - 1, o + a)), z = Math.max(0, Math.min(G.nz - 1, p + b)); D[k] = G.H[z * G.nx + x]; D[k + 1] = G.wet(x, z); }
      this.tex.needsUpdate = true; this.win.value.set(G.x0 + o * G.sx, G.z0 + p * G.sx, G.sx, 0); }
    const up = cam.y - G.H[Math.max(0, Math.min(G.nz - 1, j)) * G.nx + Math.max(0, Math.min(G.nx - 1, i))]; camera.getWorldDirection(this.dir); const h = Math.hypot(this.dir.x, this.dir.z) || 1; this.uPx.value = 2 / (camera.projectionMatrix.elements[5] * height);
    // the four sides of the view, as planes through the eye
    { const F = this.planes || (this.planes = new Float32Array(12)), e = camera.matrixWorld.elements, t = 1 / camera.projectionMatrix.elements[5], s = 1 / camera.projectionMatrix.elements[0], put = (o, r, u, f) => { const l = Math.hypot(r, u, f); for (let c = 0; c < 3; c++) F[o + c] = (e[c] * r + e[4 + c] * u - e[8 + c] * f) / l; }; put(0, 1, 0, s); put(3, -1, 0, s); put(6, 0, 1, t); put(9, 0, -1, t); }
    for (const l of this.levels) {
      const on = up < l.R * 1.05, x = cam.x + this.dir.x / h * l.R * 0.5, z = cam.z + this.dir.z / h * l.R * 0.5; let n = 0;      // (the grid lies mostly ahead of you)
      if (on) { l.mid.value.set(Math.round(x / l.sp), Math.round(z / l.sp)); const c = !this._seen(l, cam) ? [] : this.built.chunksIn(x - l.R, z - l.R, x + l.R, z + l.R); for (const [U, x0, z0, T] of c) { const m = l.meshes[n] || this._mesh(l), M = m.material.uniforms; n++; m.visible = true; M.uDetail.value = U.uDetail.value; M.uHasDetail.value = U.uHasDetail.value; M.uDetailRect.value.set(x0, z0, T, T); M.uPhoto.value = U.uPhoto.value; M.uPhotoRect.value = U.uPhotoRect.value; M.uWood.value = U.uWood.value; } }
      for (; n < l.meshes.length; n++) l.meshes[n].visible = false;
    }
  }
}
