// A small kit for code-built models: parts (boxes, beams, logs, cylinders, lathed bodies, tapered
// wings, lofted hulls) with a per-vertex colour and a surface kind, merged into one geometry and
// drawn with one shared lit material that takes the map's haze and light (and instancing).
// Surface kinds (the 4th entry of a colour, default 0):
//   0 plain painted   1 riveted aircraft skin (panel lines, light sheen)   2 armour (cast and rolled
//   plate, mud and dust low down)   3 ship's side (plating seams, black boot-topping at the waterline,
//   rust streaks)   4 glass (dark, glinting)   5 canvas and wood   6 olive drab aircraft (grey
//   underside)   7 German aircraft (mottled grey-green top, pale blue-grey underside)
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, BOUNCE, BNC, BNC_SUN } from './glsl.js';

export function part(list, geo, col, m) {
  geo = geo.index ? geo.toNonIndexed() : geo.clone();
  if (m) geo.applyMatrix4(m);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.position.count;
  if (!geo.attributes.aCol) {
    const c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { c[i * 4] = col[0]; c[i * 4 + 1] = col[1]; c[i * 4 + 2] = col[2]; c[i * 4 + 3] = col[3] || 0; }
    geo.setAttribute('aCol', new THREE.BufferAttribute(c, 4));
  }
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'aCol'].includes(k)) geo.deleteAttribute(k);
  geo.userData = {};
  list.push(geo);
}
export function merge(list, tint = null) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 4);
  let o = 0;
  for (const g of list) {
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
    const a = g.attributes.aCol, m = g.attributes.position.count;
    if (a.itemSize === 4) C.set(a.array, o * 4); else for (let i = 0; i < m; i++) { C[(o + i) * 4] = a.array[i * 3]; C[(o + i) * 4 + 1] = a.array[i * 3 + 1]; C[(o + i) * 4 + 2] = a.array[i * 3 + 2]; }
    o += m;
  }
  // destructible pieces: geo.userData.b = [id, 0 standing | 1 ruin] -> attribute aB
  let B = null;
  if (list.some((g) => g.userData && g.userData.b)) {
    B = new Float32Array(n * 2); o = 0;
    for (const g of list) { const m = g.attributes.position.count, b = g.userData && g.userData.b; if (b) for (let i = 0; i < m; i++) { B[(o + i) * 2] = b[0]; B[(o + i) * 2 + 1] = b[1]; } o += m; }
  }
  if (tint) for (let i = 0; i < n; i++) { const l = (C[i * 4] + C[i * 4 + 1] + C[i * 4 + 2]) / 3; for (let k = 0; k < 3; k++) C[i * 4 + k] = (C[i * 4 + k] * tint[3] + l * (1 - tint[3])) * tint[k]; if (C[i * 4 + 3] !== 4) C[i * 4 + 3] = 8; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('aCol', new THREE.BufferAttribute(C, 4));
  if (B) geo.setAttribute('aB', new THREE.BufferAttribute(B, 2));
  geo.computeBoundingSphere();
  return geo;
}
// burnt-out: colours pulled to black and rust (surface kind 8: scorched, flaking)
export const BURNT = [0.42, 0.33, 0.27, 0.25];
const V = (a) => new THREE.Vector3(...a);
const Q = (a, b) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
const Mx = (p, q, s = [1, 1, 1]) => new THREE.Matrix4().compose(p, q, V(s));
export function beam(list, a, b, s, col) { const A = V(a), B = V(b); part(list, new THREE.BoxGeometry(s, A.distanceTo(B), s), col, Mx(A.clone().add(B).multiplyScalar(0.5), Q(A, B))); }
export function log(list, a, b, r, col, seg = 6, r1 = null) { const A = V(a), B = V(b); part(list, new THREE.CylinderGeometry(r1 ?? r * 0.9, r, A.distanceTo(B), seg, 1, false), col, Mx(A.clone().add(B).multiplyScalar(0.5), Q(A, B))); }
export function box(list, c, s, col, ry = 0, rx = 0, rz = 0) { part(list, new THREE.BoxGeometry(...s), col, Mx(V(c), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)))); }
export function cyl(list, c, r0, r1, h, col, seg = 10, rx = 0, rz = 0) { part(list, new THREE.CylinderGeometry(r1, r0, h, seg), col, Mx(V(c), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)))); }
// an ellipsoid (or its upper half), centre c, radii r
export function ellip(list, c, r, col, half = false, seg = 12) {
  const g = new THREE.SphereGeometry(1, seg, Math.max(4, seg >> 1), 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI);
  part(list, g, col, Mx(V(c), new THREE.Quaternion(), r));
}
export function prism(list, c, w, h, d, col, ry = 0) {   // gable roof: ridge along x
  const g = new THREE.BufferGeometry();
  const x = w / 2, z = d / 2;
  const P = [-x, 0, -z, x, 0, -z, x, h, 0, -x, 0, -z, x, h, 0, -x, h, 0, x, 0, z, -x, 0, z, -x, h, 0, x, 0, z, -x, h, 0, x, h, 0, -x, 0, -z, -x, h, 0, -x, 0, z, x, 0, -z, x, 0, z, x, h, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  part(list, g, col, Mx(V(c), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0))));
}
// a body of revolution along z: stations [[z, r]] (r may be [rx, ry] for an oval section), the
// colour of each band from colAt(zMid); yc: centre height at each station (optional function)
export function lathe(list, stations, colAt, seg = 12, yc = null) {
  const P = [], C = [];
  const ring = (k) => { const [z, r] = stations[k], rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r, y0 = yc ? yc(z) : 0;
    const out = []; for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2; out.push([Math.cos(a) * rx, y0 + Math.sin(a) * ry, z]); } return out; };
  for (let k = 0; k < stations.length - 1; k++) {
    const A = ring(k), B = ring(k + 1), col = typeof colAt === 'function' ? colAt((stations[k][0] + stations[k + 1][0]) / 2) : colAt;
    for (let j = 0; j < seg; j++) for (const p of [A[j], B[j], A[j + 1], A[j + 1], B[j], B[j + 1]]) { P.push(...p); C.push(col[0], col[1], col[2], col[3] || 0); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 4)); part(list, g);
}
// a tapered wing (both sides, or one fin): root chord at x = x0, tip at x0 + half-span, leading edge
// swept back by `sweep` m at the tip, lifted by `dihedral` m; a slim airfoil section with a rounded
// tip; colours per span band from colAt(|x|) (invasion stripes, roundels, crosses)
export function wing(list, { x0 = 0, half, root, tip, thick = 0.12, sweep = 0, dihedral = 0, y = 0, z = 0, colAt, both = true }) {
  const st = [0]; for (let k = 1; k <= 10; k++) st.push(k / 10);
  const extra = colAt && colAt.edges ? colAt.edges.map((e) => (e - x0) / half).filter((u) => u > 0 && u < 1) : [];
  const us = [...new Set([...st, ...extra, 0.97])].sort((a, b) => a - b);
  const sec = (u) => { const c = root + (tip - root) * u, rnd = u > 0.97 ? Math.sqrt(Math.max(0, 1 - ((u - 0.97) / 0.03) ** 2)) : 1, cc = c * (0.35 + 0.65 * rnd), t = c * thick * rnd;
    const le = z - sweep * u - (c - cc) * 0.3; return { x: x0 + half * u, yy: y + dihedral * u, le, c: cc, t }; };
  const pts = (s) => [[s.le, 0], [s.le - s.c * 0.3, s.t / 2], [s.le - s.c, 0], [s.le - s.c * 0.3, -s.t / 2]];
  const P = [], C = [];
  const sides = both ? [1, -1] : [1];
  for (const sg of sides) {
    for (let k = 0; k < us.length - 1; k++) {
      const A = sec(us[k]), B = sec(us[k + 1]), pa = pts(A), pb = pts(B), col = colAt ? colAt((A.x + B.x) / 2) : [0.1, 0.1, 0.1, 0];
      for (let q = 0; q < 4; q++) {
        const q1 = (q + 1) % 4;
        const v = [[A.x, A.yy + pa[q][1], pa[q][0]], [B.x, B.yy + pb[q][1], pb[q][0]], [A.x, A.yy + pa[q1][1], pa[q1][0]], [A.x, A.yy + pa[q1][1], pa[q1][0]], [B.x, B.yy + pb[q][1], pb[q][0]], [B.x, B.yy + pb[q1][1], pb[q1][0]]];
        for (const p of v) { let [x, yv, zv] = p; if (sg < 0) x = -x; P.push(x, yv, zv); C.push(col[0], col[1], col[2], col[3] || 0); }
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 4)); part(list, g);
}
// a fin: a one-sided wing stood upright on the centreline, its root at height y
export function fin(list, opts) {
  const t = []; wing(t, { ...opts, x0: 0, y: 0, both: false });
  for (const g of t) { g.rotateZ(Math.PI / 2); g.translate(0, opts.y || 0, 0); g.computeVertexNormals(); list.push(g); }
}
// a ship's hull along z (bow at +z): flared bow, flat sheer, keel depth below 0
export function hull(list, len, beam, free, depth, col, deckCol, bowSharp = 1.6) {
  const NS = 28, NR = 10, P = [], I = [];
  for (let i = 0; i <= NS; i++) {
    const t = i / NS, z = (t - 0.5) * len;
    const w = beam / 2 * (t < 0.3 ? 0.82 + 0.18 * Math.sin(t / 0.3 * Math.PI / 2) : Math.pow(Math.max(0, 1 - Math.max(0, t - 0.55) / 0.45), 1 / bowSharp)) + 0.05;
    const sheer = free + Math.pow(t, 3) * free * 0.4, flare = 1 + Math.max(0, t - 0.7) * 0.5;
    for (let j = 0; j <= NR; j++) {
      const a = j / NR * Math.PI, sa = Math.sin(a), up = Math.cos(a) * 0;
      const yy = sheer + (-depth - sheer) * Math.pow(sa, 0.5), fl = yy > 0 ? 1 + (flare - 1) * (yy / sheer) : 1;
      P.push(-Math.cos(a) * w * (1 - 0.15 * sa) * fl + up, yy, z);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  part(list, g, [col[0], col[1], col[2], 3]);
  const D = [], DI = [];
  for (let i = 0; i <= NS; i++) { const k0 = i * (NR + 1) * 3, k1 = (i * (NR + 1) + NR) * 3; D.push(P[k0], P[k0 + 1] - 0.05, P[k0 + 2], P[k1], P[k1 + 1] - 0.05, P[k1 + 2]); }
  for (let i = 0; i < NS; i++) { const a = i * 2; DI.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(D, 3)); dg.setIndex(DI); dg.computeVertexNormals();
  part(list, dg, [deckCol[0], deckCol[1], deckCol[2], 5]);
  return (z) => { const t = z / len + 0.5; return free + Math.pow(Math.max(0, Math.min(1, t)), 3) * free * 0.4; };
}

// destruct: a texture of destroyed ids (R = 1). A piece tagged aB = (id, 0) stands until its id is
// destroyed; one tagged (id, 1) is its ruin, hidden until then (pieces of id 0 never change)
export const DEAD_N = 4096;
export function kitMaterial(uniforms, doubleSide = false, dead = null) {
  return new THREE.ShaderMaterial({
    uniforms: dead ? { ...uniforms, tDead: { value: dead } } : uniforms, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    defines: dead ? { DESTRUCT: 1 } : {},
    vertexShader: /* glsl */ `
      attribute vec4 aCol;
      #ifdef DESTRUCT
      attribute vec2 aB; uniform sampler2D tDead;
      #endif
      varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vL; varying vec3 vLN; varying float vMat;
      void main() {
        vec4 w = vec4(position, 1.0); vec3 n = normal;
        vL = position; vLN = normal;
        #ifdef USE_INSTANCING
        w = instanceMatrix * w; n = mat3(instanceMatrix) * n;
        #endif
        w = modelMatrix * w; vW = w.xyz; vN = mat3(modelMatrix) * n; vC = aCol.rgb; vMat = aCol.a;
        #ifdef USE_INSTANCING_COLOR
        vC *= instanceColor;
        #endif
        gl_Position = projectionMatrix * viewMatrix * w;
        #ifdef DESTRUCT
        if (aB.x > 0.5) {
          float id = aB.x, d = texture2D(tDead, vec2((mod(id, 64.0) + 0.5) / 64.0, (floor(id / 64.0) + 0.5) / 64.0)).r;
          if ((aB.y < 0.5) == (d > 0.5)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);    // outside the view: not drawn
        }
        #endif
      }`,
    fragmentShader: /* glsl */ `
      ${NOISE}
      ${ATMOS}
      ${BOUNCE}
      ${BNC}
      ${BNC_SUN}
      uniform vec3 uPhotoLight;
      varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vL; varying vec3 vLN; varying float vMat;
      // thin seams on a grid of s metres across the two axes the surface runs along
      float seams(vec3 p, vec3 ln, float s) {
        vec3 g = abs(fract(p / s) - 0.5), fw = fwidth(p / s) * 1.3, an = abs(ln);
        vec3 l = 1.0 - smoothstep(fw * 0.4, fw * 1.4 + 0.02, 0.5 - g);
        l *= 1.0 - smoothstep(0.25, 0.6, fw);                      // gone once too fine to draw
        return max(max(l.x * (1.0 - an.x), l.y * (1.0 - an.y)), l.z * (1.0 - an.z));
      }
      void main() {
        vec3 n = normalize(vN);
        if (!gl_FrontFacing) n = -n;
        int m = int(vMat + 0.5);
        float st = vnoise(vW.xz * 1.7 + vW.y * 2.3) * 0.6 + vnoise(vec2(vW.x + vW.z, vW.y * 6.0)) * 0.4;
        vec3 alb = vC * (0.82 + 0.36 * st);
        float spec = 0.04, shin = 24.0;
        if (m == 1 || m == 6 || m == 7) {                          // aircraft skin
          if (m == 6 && n.y < -0.15) alb = mix(alb, vec3(0.16, 0.16, 0.16), smoothstep(-0.15, -0.5, n.y));
          if (m == 7) { float mot = vnoise(vL.xz * 0.9) * 0.6 + vnoise(vL.xz * 2.3 + 4.0) * 0.4; alb = n.y < -0.2 ? vec3(0.26, 0.29, 0.31) : alb * mix(0.7, 1.25, step(0.5, mot)); }
          alb *= 1.0 - 0.45 * seams(vL, vLN, 1.15);
          spec = m == 1 ? 0.45 : 0.12; shin = m == 1 ? 60.0 : 30.0;
        } else if (m == 2) {                                       // armour: dust on top, mud low down, worn edges
          float mud = smoothstep(1.05, 0.35, vL.y + (vnoise(vL.xz * 3.0) - 0.5) * 0.5);
          alb = mix(alb, vec3(0.075, 0.062, 0.045), mud * 0.85);
          alb = mix(alb, vec3(0.17, 0.155, 0.12), smoothstep(0.6, 0.95, n.y) * 0.35 * vnoise(vL.xz * 5.0));
          alb *= 1.0 - 0.25 * seams(vL, vLN, 1.6);
          spec = 0.08;
        } else if (m == 3) {                                       // ship's side
          float boot = smoothstep(-1.4, -1.1, vL.y) * (1.0 - smoothstep(0.35, 0.6, vL.y));
          alb = mix(alb, vec3(0.025, 0.025, 0.028), boot);
          float streak = smoothstep(0.62, 0.9, vnoise(vec2(vL.z * 1.4, vL.y * 0.08))) * smoothstep(0.6, 3.0, vL.y);
          alb = mix(alb, vec3(0.11, 0.065, 0.04), streak * 0.5);
          alb *= 1.0 - 0.3 * seams(vL, vLN, 2.4);
          spec = 0.1;
        } else if (m == 4) { alb = vec3(0.02, 0.025, 0.03); spec = 1.2; shin = 90.0; }
        else if (m == 5) { alb *= 0.85 + 0.3 * vnoise(vL.xz * 9.0 + vL.y * 7.0); }
        else if (m == 8) { alb *= 0.6 + 0.8 * vnoise(vL.xz * 4.0 + vL.y * 3.0); alb = mix(alb, vec3(0.1, 0.05, 0.025), smoothstep(0.55, 0.8, vnoise(vL.xy * 2.0))); }
        // a little darker low down and in the hollows
        alb *= mix(0.78, 1.0, smoothstep(0.0, 1.4, vL.y + 0.5));
        float sun = max(dot(n, uSunDir), 0.0);
        vec3 v = normalize(cameraPosition - vW), h = normalize(uSunDir + v);
        float sp = pow(max(dot(n, h), 0.0), shin) * spec * sun;
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0) * (m == 4 ? 0.6 : 0.1);
        vec4 bn = bounceAt(vW.xz); vec3 light = uSkyColor * (1.45 + 0.55 * n.y) * bncSky(bn, n) + bncSun(bn, n) + uSunColor * 0.34 * sun;
        vec3 c = alb * light * (uPhotoLight.g / 2.05) + (uSunColor * sp * 0.5 + uSkyColor * fres) * (uPhotoLight.g / 2.05);
        gl_FragColor = vec4(applyHaze(c, vW), 1.0);
      }`,
  });
}
// an instanced mesh of one model at a list of [x, y, z, rotY, scale] placements
export function instances(geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); m.count = list.length;
  const o = new THREE.Object3D();
  list.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.rotation.set(p[5] || 0, p[3] || 0, p[6] || 0); const s = p[4] || 1; o.scale.set(s, s, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.instanceMatrix.needsUpdate = true; if (list.length) m.computeBoundingSphere();
  return m;
}
