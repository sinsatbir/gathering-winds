// Living landscape for the real-terrain chapter, built from swisstopo vector data
// (swissTLM3D railway and main roads, VEC25 rivers):
//   - rivers: flowing water ribbons along the Kander, Engstligen and Simme
//   - waterfalls: cascades off the cirque walls around Oeschinensee
//   - trains on the Lötschberg line (hidden inside its tunnels) and cars on the main roads
//   - village street lights and vehicle lights that come on at dusk
import * as THREE from 'three';
import { NOISE, ATMOS } from './glsl.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DATA_CHAPTER as CHAPTER } from './chapter.js';
import { isWater } from './world.js';

const DIR = 'data/kander/';
async function fetchJSON(name) {
  if (globalThis.__gwLoad) return globalThis.__gwLoad(name, 'json');
  const r = await fetch(new URL(DIR + name, document.baseURI));
  if (!r.ok) throw new Error(`Could not load ${name}`);
  return r.json();
}

// a path with arc length lookup: position, heading and tunnel flag at distance s
// Traffic stays on land: a road or line is cut where it runs over water for longer than a bridge
// would (maxWet points, 10 m apart); the dry pieces long enough to drive are kept. This also
// catches mapping slips where a road was joined straight across a river or a harbour.
function dryPieces(rec, maxWet, minLen = 20) {
  const p = rec.p, t = rec.t || '', out = [];
  let start = 0, wetRun = 0;
  const push = (a, b) => {
    while (a < b && isWater(p[a][0], p[a][1])) a++;                 // no piece starts or ends in the water
    while (b > a && isWater(p[b - 1][0], p[b - 1][1])) b--;
    if (b - a >= minLen) out.push(Object.assign({}, rec, { p: p.slice(a, b), t: t ? t.slice(a, b) : t }));
  };
  for (let i = 0; i < p.length; i++) {
    if (isWater(p[i][0], p[i][1])) {
      wetRun++;
      if (wetRun === maxWet + 1) push(start, i - maxWet);          // too long to be a bridge: end the piece before the water
    } else {
      if (wetRun > maxWet) start = i;                                // dry again after a long wet stretch: start a new piece
      wetRun = 0;
    }
  }
  if (wetRun <= maxWet) push(start, p.length);
  return out;
}

function makePath(rec, step = 10) {
  const p = rec.p, tun = rec.t || '';
  const L = (p.length - 1) * step;
  return {
    L, p,
    at(s, out) {
      s = Math.max(0, Math.min(L - 0.01, s));
      const f = s / step, i = Math.floor(f), u = f - i, a = p[i], b = p[Math.min(p.length - 1, i + 1)];
      out.x = a[0] + (b[0] - a[0]) * u; out.z = a[1] + (b[1] - a[1]) * u; out.y = a[2] + (b[2] - a[2]) * u;
      out.dx = b[0] - a[0]; out.dz = b[1] - a[1];
      out.tunnel = tun[i] === '1' || tun[Math.min(tun.length - 1, i + 1)] === '1';
      return out;
    },
  };
}

const PALETTE = [0xf2f2f0, 0x1c1d22, 0x8e9399, 0xb3201f, 0x234a8a, 0xd7d9db, 0x3c4a3a, 0x50565c, 0xe0c060, 0x6b1f2c];

export class Living {
  constructor(scene, uniforms, groundAt, rng) {
    Object.assign(this, { scene, u: uniforms, groundAt, rng, ready: false });
    this.tmp = {}; this.tmp2 = {};
  }

  async load() {
    let V;
    try { V = await fetchJSON('vectors.json'); } catch (e) { console.warn(e); return; }
    this.rivers = V.rivers || [];
    // rivers are animated in the terrain shader itself (the photo's river flows)
    // the generated waterfalls were placed from cliff drops, not real falls, and could cross
    // gorges as fake streams, so none are drawn; real rivers flow in the terrain shader
    this._falls([]);
    this.city = !!V.bridges || !!V.trams;            // Chicago: the 'L', bascule bridges, street lights; Melbourne: trams
    this.tramCity = !!V.trams;
    this.carEvery = V.carEvery || 420;
    this._trains(V.rail);
    this._cars(V.roads);
    this._lights(V.lights);
    if (V.bridges) this._bridges(V.bridges);
    if (this.city) this._viaducts(V.rail);
    this.ready = true;
  }

  // ------------------------------------------------------------------ rivers
  _rivers(rivers) {
    const pos = [], uv = [], idx = [];
    for (const r of rivers) {
      const p = r.p, base = pos.length / 3;
      let s = 0;
      for (let i = 0; i < p.length; i++) {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
        let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        if (i > 0) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        const steep = i > 0 ? Math.max(0, p[i - 1][2] - p[i][2]) / 12 : 0;
        const w = r.w * 0.5;
        for (const side of [-1, 1]) {
          const x = p[i][0] - dz * w * side, z = p[i][1] + dx * w * side;
          const y = Math.max(p[i][2], Math.min(this.groundAt(x, z), p[i][2] + 3)) + 1.2;
          pos.push(x, y, z); uv.push(side * 0.5 + 0.5, s, steep);
        }
        if (i > 0) { const k = base + i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(uv, 3));
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: this.u,
      vertexShader: `attribute vec3 aFlow; varying vec3 vF; varying vec3 vW; void main(){ vF = aFlow; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vF; varying vec3 vW;
        uniform vec3 uPhotoLight; uniform float uNight; uniform vec4 uSeason;
        ${NOISE}
        ${ATMOS}
        void main(){
          float across = vF.x, along = vF.y, steep = clamp(vF.z * 6.0, 0.0, 1.0);
          float edge = smoothstep(0.0, 0.22, across) * smoothstep(1.0, 0.78, across);
          float speed = 2.2 + steep * 6.0;
          // flow streaks advected downstream, broken whitewater where the river is steep
          vec2 q = vec2(across * 6.0, along * 0.05 - uTime * speed * 0.05);
          float s1 = vnoise(q * vec2(1.0, 3.0)) * 0.6 + vnoise(q * vec2(2.3, 7.0) + 4.0) * 0.4;
          float s2 = vnoise(vec2(across * 14.0, along * 0.18 - uTime * speed * 0.18));
          float white = smoothstep(0.55 - steep * 0.25, 0.85, s1 * 0.6 + s2 * 0.4) * (0.25 + steep * 0.75);
          // glacial milk: pale turquoise-grey (the Kander carries glacier flour)
          vec3 water = pow(vec3(0.42, 0.6, 0.6), vec3(2.2)) * (0.85 + 0.3 * s1);
          vec3 lit = uPhotoLight * 0.55 + uSunColor * 0.12;
          vec3 c = mix(water, vec3(0.92, 0.95, 0.96), white) * lit;
          c += uSkyColor * pow(s2, 6.0) * 0.6;
          c = applyHaze(c, vW);
          float a = edge * mix(0.42, 0.9, white) * (1.0 - uSeason.y * 0.55 * (1.0 - steep));
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 1; m.frustumCulled = false;
    this.scene.add(m);
    this.riverMesh = m;
  }

  // ------------------------------------------------------------------ waterfalls
  _falls(falls) {
    this.fallMist = [];
    for (const f of falls) {
      // a ribbon that clings to the cliff from the lip down to the foot
      const N = 24, pos = [], uv = [], idx = [];
      const dx = f.x2 - f.x, dz = f.z2 - f.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const x = f.x + dx * t, z = f.z + dz * t;
        const y = Math.max(this.groundAt(x, z) + 3, f.top + (f.bottom - f.top) * t);
        const w = 2.5 + t * 6;
        pos.push(x - nx * w, y, z - nz * w, x + nx * w, y, z + nz * w);
        uv.push(0, t, 1, t);
        if (i > 0) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: Object.assign({ uH: { value: f.top - f.bottom } }, this.u),
        vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec2 vUv; varying vec3 vW; uniform float uH; uniform vec3 uPhotoLight; uniform vec4 uSeason;
          ${NOISE}
          ${ATMOS}
          void main(){
            float y = vUv.y * uH;
            float s = vnoise(vec2(vUv.x * 9.0, y * 0.05 - uTime * 2.2)) * 0.6 + vnoise(vec2(vUv.x * 23.0, y * 0.12 - uTime * 4.0)) * 0.4;
            float core = 1.0 - abs(vUv.x - 0.5) * 2.0;
            // broken falling streaks with gaps, thicker spray toward the foot
            float streak = smoothstep(0.5, 0.85, vnoise(vec2(vUv.x * 6.0 + 3.0, y * 0.02 - uTime * 1.4)) * 0.5 + s * 0.5);
            float a = streak * smoothstep(0.0, 0.6, core) * (0.35 + 0.65 * smoothstep(0.0, 0.06, vUv.y)) * (0.6 + 0.4 * vUv.y);
            vec3 c = vec3(0.9, 0.93, 0.95) * (uPhotoLight * 0.5 + uSunColor * 0.1);
            c = applyHaze(c, vW);
            gl_FragColor = vec4(c, a * 0.7 * (1.0 - uSeason.y * 0.7));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = 4;
      this.scene.add(m);
      // spray at the foot
      this.fallMist.push({ x: f.x2, y: f.bottom + 12, z: f.z2 });
    }
    const n = this.fallMist.length * 30;
    this.mistP = new Float32Array(n * 3); this.mistS = [];
    for (const f of this.fallMist) for (let k = 0; k < 30; k++) this.mistS.push({ f, a: this.rng() * 6.28, r: this.rng() * 30, h: this.rng() * 60, sp: 0.5 + this.rng() });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.mistP, 3).setUsage(THREE.DynamicDrawUsage));
    this.mistMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uScale: { value: 400 }, uLight: { value: new THREE.Vector3(1, 1, 1) } },
      vertexShader: `uniform float uScale; varying float vNear; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vNear = smoothstep(25.0, 80.0, -mv.z); gl_PointSize = min(28.0 * uScale / max(-mv.z, 1.0), 90.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uLight; varying float vNear; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * 0.18 * vNear; gl_FragColor = vec4(uLight, a); }`,
    });
    this.mist = new THREE.Points(g, this.mistMat);
    this.mist.frustumCulled = false; this.mist.renderOrder = 5;
    this.scene.add(this.mist);
  }

  // ------------------------------------------------------------------ vehicles
  // Shaped low-poly vehicles (body + cabin / roof, glass and window bands) in realistic
  // colours, lit like the aerial photo so they sit in it, each with a soft contact shadow.
  // Beyond ~1 km they fade out rather than shimmer as stray pixels.
  // parts: [sx, sy, sz, x, y, z, part, front, back, narrow] boxes (front/back pull the top face
  // in to slope a windscreen or tailgate, narrow pinches the top inward), or wheels:
  // ['w', radius, width, x, y, z]. Part ids: 0 body, 1 glass cabin, 2 tyre, 3 headlight,
  // 4 tail light, 5 dark trim
  _shape(parts) {
    const tag = (g, part) => { g.deleteAttribute('uv'); g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1)); return g; };
    const geos = parts.flatMap((P) => {
      if (P[0] === 'w') {
        // a tyre with a lighter rim on its outer face
        const [, r, w, x, y, z] = P;
        const tyre = tag(new THREE.CylinderGeometry(r, r, w, 14, 1).rotateZ(Math.PI / 2).translate(x, y + r, z).toNonIndexed(), 2);
        const rim = tag(new THREE.CylinderGeometry(r * 0.58, r * 0.58, w + 0.02, 10, 1).rotateZ(Math.PI / 2).translate(x, y + r, z).toNonIndexed(), 6);
        return [tyre, rim];
      }
      if (P[0] === 'p') {
        // a side profile ([along, up] points, front at +along) extruded across the vehicle's width,
        // with rounded (bevelled) edges: real car silhouettes instead of stacked boxes
        const [, pts, width, bevel, part, dx = 0] = P;
        const sh = new THREE.Shape(pts.map(([zz, yy]) => new THREE.Vector2(zz, yy)));
        const g = new THREE.ExtrudeGeometry(sh, { depth: width - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
        g.translate(0, 0, -(width - 2 * bevel) / 2);
        g.rotateY(-Math.PI / 2);
        g.translate(dx, 0, 0);
        const ng = g.index ? g.toNonIndexed() : g;
        if (ng !== g) g.dispose();
        ng.computeVertexNormals();
        return [tag(ng, part)];
      }
      const [sx, sy, sz, x, y, z, part, front = 0, back = 0, narrow = 0] = P;
      const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed(); g.deleteAttribute('uv');
      const pp = g.attributes.position;
      for (let i = 0; i < pp.count; i++) {
        if (pp.getY(i) > 0) {
          if (pp.getZ(i) > 0) pp.setZ(i, pp.getZ(i) - front);
          else pp.setZ(i, pp.getZ(i) + back);
          pp.setX(i, pp.getX(i) * (1 - narrow));
        }
      }
      g.computeVertexNormals();
      g.translate(x, y + sy / 2, z);
      const n = g.attributes.position.count; g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
      return [g];
    });
    const merged = mergeGeometries(geos);
    geos.forEach((g) => g.dispose());
    return merged;
  }
  _vehicleMaterial(kind) {
    return new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute float aPart; attribute float aFade;
        varying vec3 vN; varying vec3 vC; varying vec3 vW; varying vec3 vL; varying float vPart; varying float vFade;
        void main(){
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vC = instanceColor; vPart = aPart; vFade = aFade;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vN; varying vec3 vC; varying vec3 vW; varying vec3 vL; varying float vPart; varying float vFade;
        uniform vec3 uPhotoLight; uniform float uNight;
        ${NOISE}
        ${ATMOS}
        void main(){
          if (vFade < 0.02) discard;
          vec3 n = normalize(vN);
          float up = step(0.6, n.y);
          vec3 alb = vC;
          ${kind === 'tram' ? `
          // low-floor tram: white body, the line's colour (green) along the skirt and a thin stripe,
          // a dark window band with pillars, a grey roof with its equipment
          alb = vec3(0.92, 0.92, 0.9);
          alb = mix(alb, vC, step(vL.y, 0.75) + step(2.72, vL.y) * step(vL.y, 2.86));
          float band = (1.0 - up) * step(1.0, vL.y) * step(vL.y, 2.55) * step(0.18, abs(fract(vL.z / 1.75) - 0.5) * 2.0);
          band = max(band, (1.0 - up) * step(6.0, abs(vL.z)) * step(1.0, vL.y) * step(vL.y, 2.75));   // the cab's windscreen
          alb = mix(alb, vec3(0.1, 0.13, 0.16), band);
          alb = mix(alb, vec3(0.5, 0.51, 0.52), up * step(3.0, vL.y));
          if (vPart > 4.5) alb = vec3(0.12);` : kind === 'train' ? `
          // train: grey roof, dark window band along the sides, darker skirts
          alb = mix(alb, vec3(0.42, 0.43, 0.44), up);
          float band = (1.0 - up) * step(1.75, vL.y) * step(vL.y, 2.75) * step(0.3, abs(fract(vL.z / 2.6) - 0.5) * 2.0 + 0.3);
          alb = mix(alb, vec3(0.05, 0.06, 0.07), band);
          alb *= mix(0.65, 1.0, step(0.7, vL.y));` : `
          // cars: tinted glass round the cabin (roof in body colour), black tyres and trim,
          // light clusters; the lower body a shade darker
          float glass = step(0.5, vPart) * step(vPart, 1.5) * (1.0 - up);
          alb = mix(alb, vec3(0.07, 0.09, 0.11), glass);
          if (vPart > 1.5 && vPart < 2.5) alb = vec3(0.05);
          if (vPart > 2.5 && vPart < 3.5) alb = vec3(0.95, 0.95, 0.9);
          if (vPart > 3.5 && vPart < 4.5) alb = vec3(0.7, 0.06, 0.05);
          if (vPart > 4.5 && vPart < 5.5) alb = vec3(0.1);
          if (vPart > 5.5) alb = vec3(0.72, 0.73, 0.75);                 // wheel rims
          ${kind === 'bus' ? `// bus: a long band of windows down each side, the roof pale
          float bw = (1.0 - up) * step(1.25, vL.y) * step(vL.y, 2.55) * step(0.08, abs(fract(vL.z / 1.4) - 0.5) * 2.0) * step(vPart, 0.5);
          alb = mix(alb, vec3(0.06, 0.08, 0.1), bw); glass = max(glass, bw);` : ''}
          alb *= mix(0.8, 1.0, step(0.4, vL.y));`}
          // lit like the aerial photo (which carries the day's light) plus a soft sun term
          float sun = max(dot(n, uSunDir), 0.0);
          vec3 lit = uPhotoLight * (0.5 + 0.42 * sun + 0.16 * up);
          vec3 c = pow(alb, vec3(2.2)) * lit;
          vec3 v = normalize(cameraPosition - vW);
          c += uSunColor * pow(max(dot(reflect(-uSunDir, n), v), 0.0), 40.0) * 0.12 * (0.3 + up);
          ${kind === 'train' || kind === 'tram' ? 'c = mix(c, uSkyColor * 0.85 + vec3(0.02), band * (0.2 + 0.5 * pow(1.0 - max(dot(n, v), 0.0), 3.0))); c += vec3(1.0, 0.8, 0.5) * band * uNight * 0.9;' : `
          // glass reflects the sky; lights glow at dusk and night
          float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
          c = mix(c, uSkyColor * 0.9 + vec3(0.02), glass * (0.25 + 0.5 * fr));
          // glossy paint: the sky in the body panels at a glancing angle
          c = mix(c, uSkyColor * 0.8 + vec3(0.03), step(vPart, 0.5) * (0.06 + 0.3 * fr));
          c += vec3(1.0, 0.93, 0.8) * step(2.5, vPart) * step(vPart, 3.5) * (0.15 + uNight * 2.5);
          c += vec3(1.0, 0.08, 0.05) * step(3.5, vPart) * step(vPart, 4.5) * (0.05 + uNight * 1.6);`}
          c = applyHaze(c, vW);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }
  _instanced(geo, mat, count) {
    geo.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(count).fill(1), 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(geo, mat, count);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.visible = this.trafficOn !== false;
    this.scene.add(m);
    (this.trafficMeshes || (this.trafficMeshes = [])).push(m);   // cars, buses, trucks, trains
    return m;
  }

  _trains(rail) {
    // one train on each long stretch of line: BLS red/white and green/white units
    // Chicago: CTA 'L' trains (stainless steel, the line's colour at the ends) and Metra
    // double-deckers; elsewhere BLS red/white and green/white units
    const LINES = [[0.78, 0.12, 0.15], [0.0, 0.42, 0.75], [0.38, 0.22, 0.12], [0.0, 0.6, 0.25], [0.95, 0.45, 0.1], [0.9, 0.45, 0.65], [0.4, 0.2, 0.55]];
    rail = rail.flatMap((r) => dryPieces(r, 25));
    let paths = rail.map((r) => Object.assign(makePath(r), { kind: r.k })).filter((p) => p.L > (this.city ? 1200 : 2500)).sort((a, b) => b.L - a.L).slice(0, this.city ? 14 : 7);
    // Melbourne's trams: three-section low-floor trams (about 33 m), white with a green band,
    // one or two on every line, stopping now and then
    if (this.tramCity) {
      const lines = rail.map((r) => Object.assign(makePath(r), { kind: 'T' })).filter((p) => p.L > 600);
      paths = [];
      for (const p of lines) for (let n = Math.min(3, Math.max(1, Math.round(p.L / 1400))); n > 0; n--) paths.push(p);
    }
    this.trains = paths.map((path, i) => {
      const L = path.kind === 'L';
      if (path.kind === 'T') return { path, s: 0, dir: this.rng() < 0.5 ? 1 : -1, v: 0, vmax: 10 + this.rng() * 5, wait: this.rng() * 10, cars: 3, tram: true,
        livery: [0.2, 0.55, 0.3], body: [0.93, 0.93, 0.91], stopIn: 150 + this.rng() * 350 };
      return {
        path, s: 0, dir: this.rng() < 0.5 ? 1 : -1, v: 0, vmax: (L ? 16 : 22) + this.rng() * 8, wait: this.rng() * 10,
        cars: L ? 4 + 2 * Math.floor(this.rng() * 3) : 3 + Math.floor(this.rng() * 4),
        livery: this.city ? (L ? LINES[i % LINES.length] : [0.55, 0.57, 0.6]) : i % 3 === 2 ? [0.2, 0.42, 0.28] : [0.72, 0.13, 0.12],
        body: this.city ? [0.74, 0.75, 0.77] : [0.86, 0.86, 0.84],
      };
    });
    for (const tr of this.trains) { const cl = tr.tram ? 12.6 : 26; tr.s = tr.cars * cl + 10 + this.rng() * Math.max(1, tr.path.L - tr.cars * cl * 2 - 20); }
    const nCars = this.trains.reduce((a, t) => a + t.cars, 0);
    // a coach: lower body, upper body with windows, rounded-off roof
    const coach = this.tramCity
      // a tram section, 12.4 m (drawn at full length: tram instances are not stretched): rounded
      // ends and roof edges, a roof pod and a pantograph
      ? this._shape([
        ['p', [[-6.2, 0.3], [6.2, 0.3], [6.25, 0.9], [6.1, 2.9], [5.75, 3.25], [-5.75, 3.25], [-6.1, 2.9], [-6.25, 0.9]], 2.65, 0.14, 0],
        [1.5, 0.35, 3.6, 0, 3.25, -2.2, 0], [0.08, 0.9, 1.4, 0, 3.6, 2.0, 5, 0.5, 0.5], [1.4, 0.05, 0.08, 0, 4.48, 2.0, 5],
      ])
      : this._shape([[2.9, 1.0, 24.4, 0, 0.35, 0, 0], [2.95, 2.1, 24.4, 0, 1.35, 0, 0], [2.4, 0.4, 23.6, 0, 3.45, 0, 0]]);
    this.trainMesh = this._instanced(coach, this._vehicleMaterial(this.tramCity ? 'tram' : 'train'), nCars);
    let k = 0;
    const c = new THREE.Color();
    for (const t of this.trains) for (let j = 0; j < t.cars; j++) {
      const end = j === 0 || j === t.cars - 1;
      this.trainMesh.setColorAt(k++, end || t.tram ? c.setRGB(...t.livery) : c.setRGB(...t.body));
    }
    this.trainMesh.instanceColor.needsUpdate = true;
  }

  _cars(roads) {
    const paths = roads.flatMap((r) => dryPieces(r, 12)).map((r) => makePath(r)).filter((p) => p.L > 500);
    // curvature along each road so traffic slows on bends and hairpins
    for (const p of paths) {
      p.curv = new Float32Array(p.p.length);
      for (let i = 1; i < p.p.length - 1; i++) {
        const a = Math.atan2(p.p[i][1] - p.p[i - 1][1], p.p[i][0] - p.p[i - 1][0]), b = Math.atan2(p.p[i + 1][1] - p.p[i][1], p.p[i + 1][0] - p.p[i][0]);
        let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        p.curv[i] = Math.abs(d) / 10;
      }
    }
    // Swiss traffic colours: mostly white, grey, black and silver, a few muted colours
    const PAL = [[0.9, 0.9, 0.88], [0.92, 0.92, 0.9], [0.62, 0.63, 0.64], [0.48, 0.49, 0.5], [0.72, 0.73, 0.74], [0.1, 0.1, 0.11], [0.14, 0.14, 0.15],
      [0.2, 0.25, 0.36], [0.5, 0.14, 0.12], [0.25, 0.3, 0.26], [0.55, 0.5, 0.42], [0.36, 0.38, 0.42]];
    this.cars = [];
    for (const path of paths) {
      const n = Math.max(1, Math.round(path.L / this.carEvery));
      for (let i = 0; i < n; i++) {
        const r = this.rng();
        const type = r < 0.06 ? 'truck' : r < 0.14 ? 'van' : (this.city && r < 0.19) ? 'bus' : r < 0.45 ? 'suv' : 'car';
        // city taxis: yellow (Chicago and Melbourne both)
        const taxi = this.city && type === 'car' && this.rng() < 0.12;
        const col = type === 'truck' ? [0.88, 0.88, 0.86] : type === 'bus' ? (this.tramCity ? [0.85, 0.42, 0.12] : [0.82, 0.82, 0.84]) : taxi ? [0.95, 0.75, 0.12] : PAL[Math.floor(this.rng() * PAL.length)];
        this.cars.push({ path, s: this.rng() * path.L, dir: this.rng() < 0.5 ? 1 : -1, v: 12, vmax: (type === 'truck' || type === 'bus' ? 15 : 20) + this.rng() * 7, type, col, stopT: 0 });
      }
    }
    // vehicles from real side profiles (sedan, SUV, van, city bus, box truck), with glass, wheels and
    // rims, bumpers and lights
    const wheels = (r, w, xs, zs) => zs.flatMap((z) => xs.map((x) => ['w', r, w, x, 0, z]));
    const lights = (w, y, zf, zb, hw = 0.36) => [[hw, 0.13, 0.05, w, y, zf, 3], [hw, 0.13, 0.05, -w, y, zf, 3], [hw * 0.9, 0.12, 0.05, w, y + 0.02, zb, 4], [hw * 0.9, 0.12, 0.05, -w, y + 0.02, zb, 4]];
    const car = this._shape([
      ['p', [[-2.3, 0.3], [2.2, 0.3], [2.32, 0.5], [2.25, 0.72], [1.35, 0.92], [-1.55, 0.98], [-2.25, 0.92], [-2.34, 0.6]], 1.8, 0.07, 0],          // body
      ['p', [[-1.5, 0.92], [1.25, 0.92], [0.45, 1.42], [-0.85, 1.44], [-1.25, 1.2]], 1.6, 0.05, 1],                                               // glasshouse
      [1.82, 0.16, 0.16, 0, 0.26, 2.25, 5], [1.82, 0.16, 0.16, 0, 0.26, -2.3, 5],
      ...lights(0.6, 0.62, 2.29, -2.36), ...wheels(0.33, 0.22, [0.8, -0.8], [1.42, -1.38]),
    ]);
    const suv = this._shape([
      ['p', [[-2.35, 0.38], [2.3, 0.38], [2.4, 0.62], [2.3, 0.98], [1.45, 1.12], [-2.25, 1.14], [-2.4, 0.9]], 1.9, 0.08, 0],
      ['p', [[-2.2, 1.1], [1.35, 1.1], [0.65, 1.72], [-2.05, 1.74], [-2.25, 1.45]], 1.74, 0.06, 1],
      [1.94, 0.2, 0.18, 0, 0.32, 2.33, 5], [1.94, 0.2, 0.18, 0, 0.32, -2.38, 5],
      ...lights(0.66, 0.78, 2.37, -2.42), ...wheels(0.38, 0.26, [0.84, -0.84], [1.45, -1.42]),
    ]);
    const van = this._shape([
      ['p', [[-2.6, 0.32], [2.5, 0.32], [2.62, 0.6], [2.55, 0.95], [1.9, 1.15], [1.25, 2.1], [-2.55, 2.15], [-2.62, 1.9]], 1.98, 0.08, 0],
      ['p', [[1.0, 1.2], [1.95, 1.18], [1.28, 2.02], [1.0, 2.02]], 2.0, 0.02, 1],                                                                  // windscreen
      [2.0, 0.2, 0.18, 0, 0.26, 2.58, 5], [2.0, 0.2, 0.18, 0, 0.26, -2.62, 5],
      ...lights(0.7, 0.78, 2.6, -2.66), ...wheels(0.36, 0.24, [0.88, -0.88], [1.75, -1.7]),
    ]);
    const bus = this._shape([
      ['p', [[-6.1, 0.35], [6.1, 0.35], [6.2, 0.6], [6.15, 2.9], [5.9, 3.15], [-6.05, 3.15], [-6.2, 2.9], [-6.2, 0.6]], 2.5, 0.12, 0],
      ['p', [[5.75, 1.0], [6.18, 1.0], [6.12, 2.75], [5.75, 2.75]], 2.36, 0.02, 1],                                                               // windscreen
      [1.6, 0.35, 2.6, 0, 3.1, -3.5, 5],                                                                                                          // air-con pod
      ...lights(0.85, 0.65, 6.2, -6.22, 0.3), ...wheels(0.5, 0.3, [1.05, -1.05], [4.0, -3.4]),
    ]);
    const truck = this._shape([
      ['p', [[3.6, 0.5], [5.75, 0.5], [5.8, 1.1], [5.7, 2.6], [5.35, 2.95], [3.6, 2.95]], 2.45, 0.1, 0],                                         // cab
      ['p', [[5.2, 1.85], [5.74, 1.85], [5.6, 2.62], [5.2, 2.62]], 2.4, 0.02, 1],                                                                 // windscreen
      [2.5, 2.9, 8.2, 0, 0.95, -1.0, 0, 0, 0],                                                                                                    // box body
      [2.3, 0.3, 11.0, 0, 0.55, 0.2, 5],                                                                                                          // chassis
      [0.3, 0.2, 0.05, 0.95, 0.95, 5.8, 3], [0.3, 0.2, 0.05, -0.95, 0.95, 5.8, 3],
      [0.25, 0.25, 0.05, 1.05, 0.7, -5.12, 4], [0.25, 0.25, 0.05, -1.05, 0.7, -5.12, 4],
      ...wheels(0.5, 0.36, [1.05, -1.05], [4.5, -2.4, -3.7]),
    ]);
    this.carTypes = { car, suv, van, bus, truck };
    this.carMeshes = {};
    const c = new THREE.Color();
    for (const type of ['car', 'suv', 'van', 'bus', 'truck']) {
      const list = this.cars.filter((v) => v.type === type);
      const m = this._instanced(this.carTypes[type], this._vehicleMaterial(type), Math.max(1, list.length));
      m.setColorAt(0, c.setRGB(1, 1, 1));                 // every type has instance colours, even with no vehicles of it
      list.forEach((v, i) => { v.mesh = m; v.idx = i; m.setColorAt(i, c.setRGB(...v.col)); });
      m.count = list.length;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      this.carMeshes[type] = m;
    }
    // soft contact shadows under every vehicle
    const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2);
    const nShadows = this.cars.length + this.trains.reduce((a, t) => a + t.cars, 0);
    const smat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
      uniforms: this.u,
      vertexShader: `attribute float aFade; varying vec2 vUv; varying float vFade; void main(){ vUv = uv; vFade = aFade; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; varying float vFade; uniform float uNight; void main(){ vec2 d = abs(vUv - 0.5) * 2.0; float a = (1.0 - smoothstep(0.55, 1.0, max(d.x, d.y))) * 0.42 * vFade * (1.0 - uNight * 0.6); gl_FragColor = vec4(0.0, 0.0, 0.0, a); }`,
    });
    this.shadowMesh = this._instanced(sg, smat, nShadows);
    this.shadowMesh.renderOrder = 1;
    // head and tail lights (2 points per vehicle) for dusk and night
    this.vlP = new Float32Array(this.cars.length * 2 * 3);
    this.vlC = new Float32Array(this.cars.length * 2 * 3);
    this.cars.forEach((_, i) => { this.vlC.set([1, 0.92, 0.75], i * 6); this.vlC.set([1, 0.12, 0.08], i * 6 + 3); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.vlP, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.vlC, 3));
    this.vlMat = this._glowMaterial(5);
    this.vehicleLights = new THREE.Points(g, this.vlMat);
    this.vehicleLights.frustumCulled = false; this.vehicleLights.renderOrder = 6;
    this.vehicleLights.visible = this.trafficOn !== false;
    this.scene.add(this.vehicleLights);
  }

  // the river's bascule bridges: a deck with sidewalks and the steel truss rails along both sides
  _bridges(list) {
    const parts = [];
    for (const b of list) {
      for (let k = 0; k < b.p.length - 1; k++) {
        const [x0, z0] = b.p[k], [x1, z1] = b.p[k + 1];
        const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1) continue;
        const ang = Math.atan2(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = b.y;
        const box = (w, h, l, ox, oy, part) => {
          const g = new THREE.BoxGeometry(w, h, l);
          const m = new THREE.Matrix4().makeRotationY(ang).setPosition(cx + Math.cos(ang) * ox, y + oy, cz - Math.sin(ang) * ox);
          g.applyMatrix4(m);
          g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
          parts.push(g);
        };
        box(b.w, 1.1, L + 0.5, 0, -0.75, 0);                            // deck and its steel underside
        for (const sd of [-1, 1]) {
          box(0.5, 1.9, L + 0.5, sd * (b.w / 2 - 0.2), 0.75, 1);        // truss rails
          box(1.6, 0.25, L + 0.5, sd * (b.w / 2 - 1.2), -0.05, 2);       // sidewalks
        }
      }
    }
    if (!parts.length) return;
    const geo = mergeGeometries(parts.map((g) => g.toNonIndexed()));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `attribute float aPart; varying vec3 vN; varying vec3 vW; varying float vP; void main(){ vN = normal; vP = aPart; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${NOISE}\n${ATMOS}\nuniform vec3 uPhotoLight; varying vec3 vN; varying vec3 vW; varying float vP;
        void main(){ vec3 n = normalize(vN);
          vec3 c = vP < 0.5 ? (n.y > 0.5 ? vec3(0.2, 0.2, 0.21) : vec3(0.26, 0.24, 0.22)) : vP < 1.5 ? vec3(0.34, 0.27, 0.22) : vec3(0.45, 0.44, 0.42);
          if (vP > 0.5 && vP < 1.5) c *= 0.7 + 0.3 * step(0.5, fract(dot(vW.xz, vec2(0.7)) * 0.4));
          c *= 0.9 + 0.1 * vnoise(vW.xz * 0.5);
          vec3 L = uPhotoLight * (0.35 + 0.15 * n.y + 0.7 * max(dot(n, uSunDir), 0.0));
          gl_FragColor = vec4(applyHaze(pow(c, vec3(2.2)) * L, vW), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.bridgeMesh = new THREE.Mesh(geo, mat); this.bridgeMesh.name = 'bridges';
    this.scene.add(this.bridgeMesh);
  }

  // the elevated 'L': twin plate girders on steel columns every 15 m, where the track is in the air
  _viaducts(rail) {
    const parts = [];
    const box = (w, h, l, x, y, z, ang) => { const g = new THREE.BoxGeometry(w, h, l); g.applyMatrix4(new THREE.Matrix4().makeRotationY(ang).setPosition(x, y, z)); parts.push(g.toNonIndexed()); };
    for (const r of rail) {
      if (r.k !== 'L') continue;
      const p = r.p;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1];
        const ga = this.groundAt(a[0], a[1]);
        if (a[2] - ga < 3 || (r.t && r.t[i] === '1')) continue;
        const ang = Math.atan2(b[0] - a[0], b[1] - a[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, y = (a[2] + b[2]) / 2;
        box(3.6, 1.4, L + 0.3, cx, y - 1.1, cz, ang);                    // girders and ties under the track
        if (i % 2 === 0) {
          const h = a[2] - 1.8 - ga;
          for (const sd of [-1, 1]) box(0.45, h, 0.45, a[0] + Math.cos(ang) * sd * 1.6, ga + h / 2, a[1] - Math.sin(ang) * sd * 1.6, ang);
        }
      }
    }
    if (!parts.length) return;
    const geo = mergeGeometries(parts);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${NOISE}\n${ATMOS}\nuniform vec3 uPhotoLight; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 n = normalize(vN); vec3 c = vec3(0.2, 0.22, 0.2) * (0.85 + 0.15 * vnoise(vW.xz * 0.7 + vW.y));
          vec3 L = uPhotoLight * (0.35 + 0.15 * n.y + 0.7 * max(dot(n, uSunDir), 0.0));
          gl_FragColor = vec4(applyHaze(pow(c, vec3(2.2)) * L, vW), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.viaductMesh = new THREE.Mesh(geo, mat); this.viaductMesh.name = 'L-structure';
    this.scene.add(this.viaductMesh);
  }

  _glowMaterial(size) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 400 }, uA: { value: 0 }, uSize: { value: size } },
      vertexShader: `attribute vec3 color; uniform float uScale; uniform float uSize; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = clamp(uSize * uScale / -mv.z, 1.5, 14.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = (smoothstep(0.5, 0.0, d) * 0.7 + smoothstep(0.18, 0.0, d)) * uA; gl_FragColor = vec4(vC * a, a); }`,
    });
  }

  _lights(lights) {
    const n = lights.length;
    const p = new Float32Array(n * 3), c = new Float32Array(n * 3);
    lights.forEach((l, i) => {
      const j = this.city ? 0 : 18;
      p.set([l[0] + (this.rng() - 0.5) * j, l[2] - 2, l[1] + (this.rng() - 0.5) * j], i * 3);
      const warm = this.rng();
      c.set(warm < 0.75 ? [1, 0.72, 0.38] : [1, 0.86, 0.66], i * 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.lightMat = this._glowMaterial(9);
    this.townLights = new THREE.Points(g, this.lightMat);
    this.townLights.frustumCulled = false; this.townLights.renderOrder = 6;
    this.scene.add(this.townLights);
  }

  // ------------------------------------------------------------------ per frame
  // road and rail traffic on or off (Settings); waterfalls, mist and town lights stay
  setTraffic(on) {
    this.trafficOn = on;
    for (const m of this.trafficMeshes || []) m.visible = on;
    if (this.vehicleLights) this.vehicleLights.visible = on;
  }

  update(dt, t, scale, night, camPos) {
    if (!this.ready) return;
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
    const Z = new THREE.Vector3(0, 0, 0);
    const lightsOn = THREE.MathUtils.smoothstep(night, 0.15, 0.55);
    this.lightMat.uniforms.uScale.value = this.vlMat.uniforms.uScale.value = this.mistMat.uniforms.uScale.value = scale;
    this.lightMat.uniforms.uA.value = lightsOn;
    this.vlMat.uniforms.uA.value = lightsOn * 0.9;
    this.mistMat.uniforms.uLight.value.copy(this.u.uPhotoLight.value).multiplyScalar(0.45);
    const a = this.tmp, cx = camPos ? camPos.x : 0, cz = camPos ? camPos.z : 0;
    // visible up close, faded out between 700 m and 1.1 km so distant vehicles don't twinkle
    const fadeAt = (x, z) => 1 - THREE.MathUtils.smoothstep(Math.hypot(x - cx, z - cz), 700, 1100);
    const groundY = (o) => (o.tunnel ? o.y - 50 : Math.max(o.y, this.groundAt(o.x, o.z)));
    let si = 0;
    const shadowF = this.shadowMesh.geometry.attributes.aFade;
    const sun = this.u.uSunDir.value, sx = -sun.x / Math.max(0.25, sun.y) * 0.8, sz = -sun.z / Math.max(0.25, sun.y) * 0.8;
    const putShadow = (x, y, z, yaw, w, l, h, f) => {
      q.setFromAxisAngle(up, yaw);
      M.compose(P.set(x + sx * h * 0.5, y + 0.15, z + sz * h * 0.5), q, S.set(w + 0.8, 1, l + 0.8));
      this.shadowMesh.setMatrixAt(si, M); shadowF.setX(si, f); si++;
    };

    // trains: accelerate out of the ends of the line, brake into them, pause, come back
    let k = 0;
    const trainF = this.trainMesh.geometry.attributes.aFade;
    for (const tr of this.trains) {
      const cl = tr.tram ? 12.6 : 26, span = tr.cars * cl;
      if (tr.wait > 0) { tr.wait -= dt; tr.v = 0; }
      else {
        const endAhead = tr.dir > 0 ? tr.path.L - span - 5 - tr.s : tr.s - span - 5;
        let ahead = endAhead;
        if (tr.tram) {   // tram stops every few hundred metres: brake, wait for passengers, go on
          tr.stopIn -= tr.v * dt;
          if (tr.stopIn < ahead) ahead = Math.max(0, tr.stopIn);
          if (tr.stopIn <= 0.5 && tr.v < 0.6) { tr.wait = 12 + this.rng() * 14; tr.stopIn = 250 + this.rng() * 300; }
        }
        const vT = Math.min(tr.vmax, Math.sqrt(Math.max(0, ahead) * 2 * 0.6) + 1);
        tr.v += Math.max(-1.2, Math.min(0.5, vT - tr.v)) * dt * 2;
        tr.s += tr.dir * tr.v * dt;
        if (endAhead <= 1) { tr.dir *= -1; tr.wait = 8 + this.rng() * 12; }
      }
      for (let j = 0; j < tr.cars; j++) {
        tr.path.at(tr.s - tr.dir * j * cl, a);
        const f = a.tunnel ? 0 : fadeAt(a.x, a.z);
        const y = groundY(a), yaw = Math.atan2(a.dx, a.dz);
        if (f <= 0) M.compose(P.set(a.x, y, a.z), q.identity(), Z);
        else { q.setFromAxisAngle(up, yaw); M.compose(P.set(a.x, y + (tr.tram ? 0.05 : 0.3), a.z), q, S.set(1, 1, 1)); }
        this.trainMesh.setMatrixAt(k, M); trainF.setX(k, f); k++;
        putShadow(a.x, y, a.z, yaw, 3, tr.tram ? 12 : 24, 4, f);
      }
    }
    this.trainMesh.instanceMatrix.needsUpdate = true; trainF.needsUpdate = true;

    // road traffic: slow for bends, keep a gap to the vehicle ahead, the odd stop
    const byLane = new Map();
    for (const c of this.cars) { const key = c.path; if (!byLane.has(key)) byLane.set(key, []); byLane.get(key).push(c); }
    for (const list of byLane.values()) {
      for (const c of list) {
        let gap = 1e9;
        for (const o of list) if (o !== c && o.dir === c.dir) { let d = (o.s - c.s) * c.dir; if (d < 0) d += c.path.L; if (d < gap) gap = d; }
        const ci = Math.max(0, Math.min(c.path.curv.length - 1, Math.round(c.s / 10)));
        let curv = 0; for (let j = -3; j <= 3; j++) curv = Math.max(curv, c.path.curv[Math.max(0, Math.min(c.path.curv.length - 1, ci + j * c.dir))] || 0);
        let vT = c.vmax * Math.max(0.3, 1 - curv * 9);
        if (gap < 60) vT = Math.min(vT, Math.max(0, (gap - 12) * 0.5));
        if (c.stopT > 0) { c.stopT -= dt; vT = 0; } else if (this.rng() < dt / 400) c.stopT = 3 + this.rng() * 8;
        c.v += Math.max(-4, Math.min(1.8, vT - c.v)) * dt;
        c.s += c.dir * c.v * dt;
        if (c.s > c.path.L) c.s -= c.path.L; else if (c.s < 0) c.s += c.path.L;
      }
    }
    const dims = { car: [1.8, 4.6, 1.5], suv: [1.9, 4.8, 1.8], van: [2, 5.2, 2.2], bus: [2.5, 12.4, 3.2], truck: [2.5, 11.5, 3.5] };
    this.cars.forEach((c, i) => {
      c.path.at(c.s, a);
      const l = Math.hypot(a.dx, a.dz) || 1, fx = a.dx / l * c.dir, fz = a.dz / l * c.dir;
      const ox = -fz * 1.9, oz = fx * 1.9; // right-hand lane
      const f = a.tunnel ? 0 : fadeAt(a.x, a.z);
      const y = groundY(a), yaw = Math.atan2(fx, fz);
      const m = c.mesh, fade = m.geometry.attributes.aFade;
      if (f <= 0) { M.compose(P.set(a.x, y, a.z), q.identity(), Z); this.vlP.fill(-1e5, i * 6, i * 6 + 6); }
      else {
        q.setFromAxisAngle(up, yaw);
        M.compose(P.set(a.x + ox, y + 0.05, a.z + oz), q, S.set(1, 1, 1));
        const half = dims[c.type][1] / 2;
        this.vlP.set([a.x + ox + fx * half, y + 0.8, a.z + oz + fz * half, a.x + ox - fx * half, y + 0.9, a.z + oz - fz * half], i * 6);
      }
      m.setMatrixAt(c.idx, M); fade.setX(c.idx, f);
      putShadow(a.x + ox, y, a.z + oz, yaw, dims[c.type][0], dims[c.type][1], dims[c.type][2], f);
    });
    for (const m of Object.values(this.carMeshes)) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aFade.needsUpdate = true; }
    this.shadowMesh.instanceMatrix.needsUpdate = true; shadowF.needsUpdate = true;
    this.vehicleLights.geometry.attributes.position.needsUpdate = true;

    // waterfall spray
    this.mistS.forEach((m, i) => {
      m.h = (m.h + dt * 8 * m.sp) % 60; m.a += dt * 0.3;
      this.mistP.set([m.f.x + Math.cos(m.a) * m.r * (1 + m.h / 40), m.f.y + m.h - 10, m.f.z + Math.sin(m.a) * m.r * (1 + m.h / 40)], i * 3);
    });
    this.mist.geometry.attributes.position.needsUpdate = true;
  }
}
