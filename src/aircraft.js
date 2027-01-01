// Air traffic, now and then (every few minutes, one at a time): an airliner climbing out or
// coming down, a pair of military jets running low along the valley, a rescue helicopter, a
// glider. They cross between the camera and the flock (or below it), so a plane passing over
// covers the birds on screen until it has gone. They never hit the flock; close behind a jet
// the air is rough for a moment (wake turbulence).
import { shockBurn, vapourCone, setCone, mist } from './jetfx.js';
import { bearing } from './space.js';
import * as THREE from 'three';
import { CITY, groundAt as land, solidAt } from './world.js';
// (in the city the ground an aircraft keeps clear of includes the towers: with a little less room over a roof than over a hill)
const groundAt = CITY ? (x, z) => Math.max(land(x, z), solidAt(x, z) - 45, solidAt(x + 28, z) - 45, solidAt(x - 28, z) - 45, solidAt(x, z + 28) - 45, solidAt(x, z - 28) - 45) : land;
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const K = 2.4;   // drawn bigger than life, like the birds

import * as TX from './craft-textures.js';

// a wing panel: root chord at x=0, tip at x=span, swept back, thin (UVs: metres in the panel)
// a wing panel lofted from a real airfoil (NACA 4-digit symmetric section, thickness tapering to
// the tip): root chord at x = 0, tip at x = span, leading edge swept back along +z.
// Smooth-shaded; UVs are metres (x along the span, z along the chord) for the panel textures.
export function wing(span, root, tip, sweep, thick, dihedral = 0) {
  const NS = 8, NC = 14, tr = Math.min(0.15, Math.max(0.07, (thick / root) * 1.5));
  const ring = 2 * NC + 1, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NS; i++) {
    const t = i / NS, x = span * t, le = sweep * t, c = root + (tip - root) * t, th = tr * (1 - 0.25 * t);
    for (let k = 0; k < ring; k++) {
      // around the section: trailing edge (top) -> leading edge -> trailing edge (bottom)
      const j = k <= NC ? NC - k : k - NC, f = (1 - Math.cos(Math.PI * j / NC)) / 2, up = k <= NC ? 1 : -1;
      const yt = 5 * th * c * (0.2969 * Math.sqrt(f) - 0.126 * f - 0.3516 * f * f + 0.2843 * f ** 3 - 0.1036 * f ** 4);
      const z = le + f * c;
      pos.push(x, up * yt, z); uv.push(x, z);
    }
  }
  for (let i = 0; i < NS; i++) for (let k = 0; k < ring - 1; k++) {
    const a = i * ring + k, b = a + 1, c = a + ring, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // close the tip
  const tip0 = NS * ring;
  for (let k = 1; k < NC; k++) { idx.push(tip0 + k, tip0 + ring - 1 - k, tip0 + k + 1); idx.push(tip0 + k + 1, tip0 + ring - 1 - k, tip0 + ring - 2 - k); }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  g = g.toNonIndexed();
  if (dihedral) g.rotateZ(dihedral);
  return g;
}
const mirror = (g) => { const m = g.clone(); m.scale(-1, 1, 1); const P = m.attributes.position, U = m.attributes.uv, N = m.attributes.normal;
  // flip the winding back after the mirror (non-indexed: swap two corners of every triangle)
  for (let i = 0; i < P.count; i += 3) for (const A of [P, U, N]) { if (!A) continue; for (let a = 0; a < A.itemSize; a++) { const t = A.getComponent(i + 1, a); A.setComponent(i + 1, a, A.getComponent(i + 2, a)); A.setComponent(i + 2, a, t); } }
  m.computeVertexNormals(); return m; };
function body(len, r, noseK = 0.18, tailK = 0.3, tailUp = 0) {
  const pts = [];
  for (let i = 0; i <= 56; i++) {
    const u = i / 56; let rr = r;
    if (u < noseK) rr = r * Math.sqrt(Math.sin((u / noseK) * Math.PI / 2));
    else if (u > 1 - tailK) rr = r * (1 - 0.82 * Math.pow((u - (1 - tailK)) / tailK, 1.4));
    pts.push(new THREE.Vector2(Math.max(0.01, rr), u * len));
  }
  const g = new THREE.LatheGeometry(pts, 40); g.rotateX(Math.PI / 2); g.translate(0, 0, -len * 0.5);   // nose to -z
  if (tailUp) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > len * 0.2) p.setY(i, p.getY(i) + (z - len * 0.2) * tailUp); } g.computeVertexNormals(); }
  return g;
}
// a body lofted through cross-sections (z, width, height, centre height, squareness): smooth
// Catmull-Rom between them, superellipse sections (2 = round, 3+ = boxy). Nose towards -z.
// UVs: u around from the belly (0) up the right side, v nose (0) to tail (1).
function loft(S, seg = 40, sub = 6) {
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const rows = [];
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < (i === S.length - 2 ? sub + 1 : sub); k++) {
    const t = k / sub, a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(S.length - 1, i + 2)];
    rows.push([0, 1, 2, 3, 4].map((j) => cr(a[j], b[j], c[j], d[j], t)));
  }
  const z0 = S[0][0], z1 = S[S.length - 1][0], pos = [], uv = [], idx = [];
  for (const [z, w, h, yc, e] of rows) for (let k = 0; k <= seg; k++) {
    const th = (k / seg) * Math.PI * 2, sn = Math.sin(th), cs = Math.cos(th), q = 2 / Math.max(2, e);
    pos.push(Math.sign(sn) * Math.pow(Math.abs(sn), q) * Math.max(0.005, w) / 2, yc - Math.sign(cs) * Math.pow(Math.abs(cs), q) * Math.max(0.005, h) / 2, z);
    uv.push(k / seg, (z - z0) / (z1 - z0));
  }
  for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < seg; k++) {
    const a = r * (seg + 1) + k, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// shared materials (textures painted once)
let M = null;
function mats() {
  if (M) return M;
  // paint with a clear coat that mirrors the sky, bare or painted metal, glossy dark glazing
  const std = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0.2, envMapIntensity: 0.55, ...o });
  M = {
    airBody: std({ map: TX.airlinerBody(), roughness: 0.3, metalness: 0.08, clearcoat: 0.9, clearcoatRoughness: 0.12 }),
    airWing: std({ map: TX.wingTex(), roughness: 0.38, metalness: 0.35, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    fin: std({ map: TX.finTex(), roughness: 0.3, metalness: 0.08, clearcoat: 0.9, clearcoatRoughness: 0.12 }),
    engine: std({ map: TX.engineTex(), roughness: 0.28, metalness: 0.6, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
    glass: std({ color: 0x0d151d, roughness: 0.04, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4 }),
    jetBody: std({ map: TX.jetBody(), roughness: 0.62, metalness: 0.3, clearcoat: 0.08 }), jetWing: std({ map: TX.wingTex('#7a838b', 'rgba(40,46,52,0.4)'), roughness: 0.6, metalness: 0.3 }),
    heliBody: std({ map: TX.heliBody(), roughness: 0.3, metalness: 0.05, clearcoat: 0.85, clearcoatRoughness: 0.1 }),
    heliSkin: std({ map: TX.heliLoft(), roughness: 0.26, metalness: 0.05, clearcoat: 0.9, clearcoatRoughness: 0.08 }),
    jetSkin: std({ map: TX.jetLoft(), roughness: 0.58, metalness: 0.25, clearcoat: 0.12, clearcoatRoughness: 0.4 }),
    nozzle: std({ map: TX.nozzleTex(), roughness: 0.45, metalness: 0.85, side: THREE.DoubleSide }),
    rotor: std({ color: 0x1d2024, roughness: 0.55, metalness: 0.3 }),
    steel: std({ color: 0x8c9196, roughness: 0.35, metalness: 0.8 }),
    white: std({ color: 0xf2f2f2, roughness: 0.3, clearcoat: 0.7 }), red: std({ color: 0xd62a2a, roughness: 0.3, clearcoat: 0.7 }), dark: std({ color: 0x23262b, roughness: 0.5, metalness: 0.5 }),
    gliderBody: std({ map: TX.gliderBody(), roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }),
    gliderWing: std({ map: TX.gliderWing(), roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }),
  };
  M.gliderWing.map.repeat.set(1 / 8.5, 1);
  return M;
}
// sky reflections for the aircraft: a small environment map painted from the current sky colours
let ENV = null, ENVK = null;
// everything an aircraft is made of, painted and sent to the graphics chip ahead of time; the group is only for making the programs ready
export function warmAircraft(renderer, A) {
  for (const m of Object.values(mats())) if (m.map) renderer.initTexture(m.map);
  const g = new THREE.Group(); for (const t of Object.keys(TYPES)) g.add(A._make(t).grp); return g;
}
export function updateAircraftEnv(renderer, top, horizon, ground) {
  if (!M) mats();
  // the sky sphere, its material and the generator are made once and kept: rebuilding them every
  // update recompiled their programs (a regular hitch). Only the colours and the target change.
  if (!ENVK) {
    const sc = new THREE.Scene();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { t: { value: new THREE.Color() }, h: { value: new THREE.Color() }, g: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 t; uniform vec3 h; uniform vec3 g; varying vec3 vP; void main(){ float y = normalize(vP).y; vec3 c = y > 0.0 ? mix(h, t, pow(y, 0.6)) : mix(h * 0.8, g, pow(-y, 0.4)); gl_FragColor = vec4(c, 1.0); }',
    });
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
    ENVK = { sc, mat, pm: new THREE.PMREMGenerator(renderer) };
  }
  mist.value.copy(horizon).lerp(top, 0.25); const u = ENVK.mat.uniforms; u.t.value.copy(top); u.h.value.copy(horizon); u.g.value.copy(ground);
  const rt = ENVK.pm.fromScene(ENVK.sc, 0.02);
  const first = !ENV;
  if (ENV) ENV.dispose();
  ENV = rt;
  // same kind and size of map each time, so the materials need compiling only the first time
  for (const k in M) { M[k].envMap = rt.texture; if (first) M[k].needsUpdate = true; }
}
function G(...parts) { const g = new THREE.Group(); for (const [geo, mat] of parts) g.add(new THREE.Mesh(geo, mat)); return g; }

function airliner() {
  const m = mats(), P = [];
  P.push([body(38, 2.0, 0.12, 0.3, 0.06), m.airBody]);
  const w = wing(17, 7, 2, 9, 0.5, 0.08); w.translate(1.6, -0.8, -4); P.push([w, m.airWing], [mirror(w), m.airWing]);
  const h = wing(6.5, 4, 1.6, 3.5, 0.3, 0.05); h.translate(0.8, 0.6, 13); P.push([h, m.airWing], [mirror(h), m.airWing]);
  const fin = wing(7, 5.5, 2.2, 5, 0.35); fin.rotateZ(Math.PI / 2); fin.translate(0.17, 1.6, 11.5); P.push([fin, m.fin]);
  for (const x of [5.6, -5.6]) {
    const e = new THREE.CylinderGeometry(1.15, 1.0, 4.4, 20, 1, true); e.rotateX(-Math.PI / 2); e.translate(x, -1.9, -4.2); P.push([e, m.engine]);
    const fan = new THREE.CircleGeometry(1.1, 20); fan.rotateY(Math.PI); fan.translate(x, -1.9, -6.3); P.push([fan, m.dark]);
    const py = new THREE.BoxGeometry(0.3, 1.0, 3); py.translate(x, -1.2, -4); P.push([py, m.airWing]);
    const sp = new THREE.ConeGeometry(0.42, 0.9, 20); sp.rotateX(-Math.PI / 2); sp.translate(x, -1.9, -6.6); P.push([sp, m.dark]);       // fan spinner
    const ex = new THREE.ConeGeometry(0.55, 1.6, 20); ex.rotateX(Math.PI / 2); ex.translate(x, -1.9, -1.3); P.push([ex, m.engine]);       // exhaust cone
  }
  // blended winglets and the flap-track fairings under the wing
  for (const sgn of [1, -1]) {
    const wl = wing(2.2, 1.9, 0.7, 1.4, 0.15); wl.rotateZ(Math.PI / 2 - 0.25); wl.translate(sgn * 18.4, 0.6, 5.2);
    P.push([sgn > 0 ? wl : mirror(wl), m.fin]);
    for (const fx of [5.5, 9.5, 13]) { const t = (fx - 1.6) / 17, f = new THREE.CapsuleGeometry(0.22, 2.2, 4, 10); f.rotateX(Math.PI / 2); f.translate(sgn * fx, -0.8 + (fx - 1.6) * 0.08 - 0.3, -4 + 9 * t + (7 - 5 * t) - 0.7); P.push([f, m.airWing]); }
  }
  return G(...P);
}
// a light single-engine delta-wing fighter with canards (fictional, low-visibility grey)
function fighter() {
  const m = mats(), P = [];
  // fuselage: pitot, radome, cockpit, blended intakes, spine, engine and nozzle
  const f = loft([[-7.6, 0.04, 0.04, 0.05, 2], [-7.0, 0.3, 0.3, 0.05, 2], [-5.8, 0.82, 0.86, 0.08, 2.1], [-4.4, 1.02, 1.2, 0.2, 2.3],
    [-3.0, 1.3, 1.3, 0.24, 2.6], [-1.4, 1.95, 1.22, 0.16, 3.2], [1.0, 1.85, 1.18, 0.12, 3.2], [3.4, 1.35, 1.08, 0.08, 2.6],
    [5.2, 1.02, 0.98, 0.04, 2.1], [6.1, 0.94, 0.94, 0.03, 2]], 40, 6);
  P.push([f, m.jetSkin]);
  // bubble canopy and its frame
  const can = new THREE.SphereGeometry(0.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); can.scale(1.12, 1.15, 3.4); can.translate(0, 0.74, -3.7); P.push([can, m.glass]);
  const fr = new THREE.TorusGeometry(0.55, 0.035, 6, 20, Math.PI); fr.translate(0, 0.72, -3.0); P.push([fr, m.dark]);
  // intake lips (dark openings) either side of the cockpit
  for (const x of [0.86, -0.86]) {
    const lip = new THREE.CylinderGeometry(0.36, 0.4, 1.4, 18, 1, true); lip.rotateX(Math.PI / 2); lip.scale(0.75, 1.15, 1); lip.translate(x, 0.0, -2.3); P.push([lip, m.jetSkin]);
    const hole = new THREE.CircleGeometry(0.33, 18); hole.scale(0.72, 1.12, 1); hole.translate(x, 0.0, -2.99); P.push([hole, m.dark]);
  }
  // delta wing with a cranked leading edge, canards just behind the intakes, one tall fin
  const w = wing(3.7, 5.6, 0.9, 4.1, 0.22, -0.02); w.translate(0.75, -0.08, -0.9); P.push([w, m.jetWing], [mirror(w), m.jetWing]);
  const cn = wing(1.25, 1.35, 0.55, 0.95, 0.12, 0.08); cn.translate(0.85, 0.22, -2.9); P.push([cn, m.jetWing], [mirror(cn), m.jetWing]);
  const fin = wing(2.7, 3.3, 1.0, 2.6, 0.16); fin.rotateZ(Math.PI / 2); fin.translate(0, 0.55, 2.5); P.push([fin, m.jetWing]);
  // nozzle: petals and a dark throat
  const nz = new THREE.CylinderGeometry(0.47, 0.42, 0.9, 24, 1, true); nz.rotateX(Math.PI / 2); nz.translate(0, 0.03, 6.5); P.push([nz, m.nozzle]);
  const th = new THREE.CircleGeometry(0.4, 24); th.translate(0, 0.03, 6.6); P.push([th, m.dark]);
  // wingtip missiles on their rails
  for (const x of [4.45, -4.45]) {
    const ms = new THREE.CylinderGeometry(0.075, 0.075, 2.9, 10); ms.rotateX(Math.PI / 2); ms.translate(x, -0.06, 2.0); P.push([ms, m.white]);
    const ns = new THREE.ConeGeometry(0.075, 0.3, 10); ns.rotateX(-Math.PI / 2); ns.translate(x, -0.06, 0.4); P.push([ns, m.dark]);
    for (const a of [0, Math.PI / 2]) { const fn = new THREE.BoxGeometry(0.34, 0.012, 0.22); fn.rotateZ(a); fn.translate(x, -0.06, 3.3); P.push([fn, m.white]); }
  }
  return G(...P);
}
// ---- the two fighters seen over Hong Kong (no markings): a big twin-engine stealth type, and a light single-engine delta; both with canards.
const burn = shockBurn;
let KIT = null; const kit = () => { if (KIT) return KIT; const m = mats(), s = (a, col) => { const q = a.clone(); q.color = new THREE.Color(col).multiplyScalar(1.35); return q; }; return (KIT = { dark: s(m.jetSkin, 0xaab2ba), darkWing: s(m.jetWing, 0xa2aab3), pale: s(m.jetSkin, 0xe2ecf4), paleWing: s(m.jetWing, 0xe0eaf2), gold: new THREE.MeshPhysicalMaterial({ color: 0x3a2c12, roughness: 0.05, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5 }), burn: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.4, 2.6), vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }) }); };
const slab = (P, q, mat) => { const pos = [], idx = []; for (const p of q) pos.push(...p); idx.push(0, 1, 2, 0, 2, 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex(idx.concat([0, 2, 1, 0, 3, 2])); const N = new THREE.Vector3(...q[1]).sub(new THREE.Vector3(...q[0])).cross(new THREE.Vector3(...q[2]).sub(new THREE.Vector3(...q[0]))).normalize(); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [N.x, N.y, N.z]), 3)); P.push([g, mat]); };
function stealth() {
  const m = mats(), k = kit(), P = [], both = (g, mat) => P.push([g, mat], [mirror(g), mat]);
  // long chined nose, flat broad body, two engines side by side
  P.push([loft([[-10.6, 0.03, 0.03, 0.0, 2], [-9.8, 0.36, 0.24, 0.02, 1.7], [-8.4, 0.80, 0.55, 0.08, 1.5], [-6.8, 1.10, 0.84, 0.14, 1.5], [-5.2, 1.34, 0.98, 0.17, 1.7], [-3.6, 1.72, 0.96, 0.14, 2.1], [-1.6, 2.20, 0.92, 0.08, 2.8], [1.4, 2.30, 0.90, 0.04, 3.0], [4.6, 2.10, 0.82, 0.02, 2.8], [7.2, 1.66, 0.66, 0.02, 2.6], [8.7, 1.42, 0.52, 0.02, 2.6]], 48, 6), k.dark]);
  { const c = new THREE.SphereGeometry(0.5, 28, 14, 0, TAU2, 0, Math.PI / 2); c.scale(1.12, 1.24, 4.4); c.translate(0, 0.66, -6.2); P.push([c, k.gold]); }
  // intakes: a cheek either side with a bump before a slanted mouth
  for (const e of [1, -1]) { const c = loft([[-4.7, 0.46, 0.56, 0.0, 3.4], [-3.6, 0.52, 0.64, 0.0, 3.6], [-1.6, 0.48, 0.64, 0.0, 3.6], [1.2, 0.30, 0.50, 0.02, 3.2]], 28, 5); c.translate(e * 1.62, -0.10, 0); P.push([c, k.dark]); slab(P, [[e * 1.20, 0.36, -4.86], [e * 2.02, 0.28, -4.70], [e * 1.98, -0.52, -4.72], [e * 1.26, -0.58, -4.80]], m.dark); }
  const w = wing(4.5, 7.6, 1.5, 5.6, 0.20, -0.03); w.translate(1.95, 0.02, -1.9); both(w, k.darkWing); const lx = wing(0.9, 4.2, 1.2, 2.7, 0.12, 0); lx.translate(1.55, 0.18, -3.4); both(lx, k.darkWing);
  const cn = wing(2.3, 2.3, 0.75, 1.8, 0.10, 0.12); cn.translate(1.55, 0.36, -4.4); both(cn, k.darkWing); const fin = wing(2.35, 2.7, 1.25, 1.75, 0.12); fin.rotateZ(Math.PI / 2 - 0.44); fin.translate(1.72, 0.50, 5.2); both(fin, k.darkWing); const vf = wing(0.95, 1.9, 0.9, 0.95, 0.10); vf.rotateZ(-(Math.PI / 2 - 0.40)); vf.translate(1.62, -0.42, 5.9); both(vf, k.darkWing);
  for (const e of [1, -1]) { const boom = new THREE.BoxGeometry(0.34, 0.42, 4.2); boom.translate(e * 1.86, 0.10, 6.4); P.push([boom, k.dark]); const nz = new THREE.CylinderGeometry(0.58, 0.47, 1.25, 26, 1, true); nz.rotateX(-Math.PI / 2); nz.translate(e * 0.70, 0.03, 9.1); P.push([nz, m.nozzle]); const th = new THREE.CircleGeometry(0.46, 24); th.translate(e * 0.70, 0.03, 9.0); P.push([th, m.dark]); const f = burn(0.42, 5.2); f.translate(e * 0.70, 0.03, 9.3); P.push([f, k.burn]); }
  return G(...P);
}
function delta() {
  const m = mats(), k = kit(), P = [], both = (g, mat) => P.push([g, mat], [mirror(g), mat]);
  P.push([loft([[-8.4, 0.03, 0.03, -0.02, 2], [-7.7, 0.26, 0.26, 0.0, 2], [-6.4, 0.60, 0.62, 0.08, 2], [-5.0, 0.80, 0.90, 0.18, 2.1], [-3.4, 0.94, 1.04, 0.22, 2.2], [-1.2, 1.12, 1.02, 0.14, 2.4], [2.0, 1.12, 0.98, 0.08, 2.4], [4.8, 0.92, 0.90, 0.04, 2.1], [6.6, 0.74, 0.74, 0.03, 2]], 40, 6), k.pale]);
  { const pt = new THREE.CylinderGeometry(0.025, 0.04, 1.3, 8); pt.rotateX(Math.PI / 2); pt.translate(0, -0.02, -8.9); P.push([pt, m.steel]); const c = new THREE.SphereGeometry(0.5, 26, 14, 0, TAU2, 0, Math.PI / 2); c.scale(1.02, 1.22, 3.9); c.translate(0, 0.74, -4.4); P.push([c, m.glass]); const fr = new THREE.TorusGeometry(0.54, 0.035, 6, 20, Math.PI); fr.translate(0, 0.74, -4.9); P.push([fr, m.dark]); }
  // the intake under the chin
  { const c = loft([[-4.5, 0.66, 0.42, 0.0, 3.6], [-3.2, 0.72, 0.48, 0.02, 3.6], [0.0, 0.70, 0.44, 0.10, 3.4], [3.0, 0.46, 0.30, 0.30, 3.0]], 32, 5); c.translate(0, -1.02, 0); P.push([c, k.pale]); slab(P, [[-0.58, -0.70, -4.72], [0.58, -0.70, -4.72], [0.56, -1.36, -4.54], [-0.56, -1.36, -4.54]], m.dark); }
  const w = wing(4.1, 6.6, 0.9, 5.2, 0.20, -0.04); w.translate(0.82, -0.18, -1.5); both(w, k.paleWing); const cn = wing(1.95, 2.1, 0.5, 1.75, 0.10, 0.14); cn.translate(0.80, 0.34, -4.2); both(cn, k.paleWing); const fin = wing(2.95, 3.9, 1.25, 2.7, 0.15); fin.rotateZ(Math.PI / 2); fin.translate(0, 0.72, 2.9); P.push([fin, k.paleWing]); const vf = wing(0.85, 1.6, 0.9, 0.7, 0.08); vf.rotateZ(-(Math.PI / 2 - 0.55)); vf.translate(0.62, -0.55, 4.6); both(vf, k.paleWing);
  const nz = new THREE.CylinderGeometry(0.62, 0.52, 1.2, 28, 1, true); nz.rotateX(-Math.PI / 2); nz.translate(0, 0.03, 7.1); P.push([nz, m.nozzle]); const th = new THREE.CircleGeometry(0.5, 24); th.translate(0, 0.03, 7.0); P.push([th, m.dark]); const f = burn(0.46, 4.6); f.translate(0, 0.03, 7.4); P.push([f, k.burn]);
  { const tank = loft([[-2.9, 0.03, 0.03, 0, 2], [-2.0, 0.26, 0.26, 0, 2], [0.6, 0.31, 0.31, 0, 2], [2.4, 0.14, 0.14, 0, 2], [2.9, 0.03, 0.03, 0, 2]], 18, 4); tank.translate(0, -1.75, 0.6); P.push([tank, k.pale]); }
  for (const x of [3.3, -3.3]) { const ms = new THREE.CylinderGeometry(0.075, 0.075, 2.7, 10); ms.rotateX(Math.PI / 2); ms.translate(x, -0.52, 2.9); P.push([ms, m.white]); const ns = new THREE.ConeGeometry(0.075, 0.3, 10); ns.rotateX(-Math.PI / 2); ns.translate(x, -0.52, 1.4); P.push([ns, m.dark]); const py = new THREE.BoxGeometry(0.06, 0.30, 1.1); py.translate(x, -0.34, 2.9); P.push([py, k.paleWing]); }
  return G(...P);
}
const TAU2 = Math.PI * 2, OWN = { stealth, delta }, OWNK = { stealth: 0.78, delta: 0.88 };
// a twin-engine air-rescue helicopter (fictional livery): cabin pod, tail boom, ducted tail rotor
function helicopter() {
  const m = mats(), P = [];
  const f = loft([[-5.0, 0.2, 0.3, 0.35, 2], [-4.65, 1.15, 1.25, 0.2, 2.3], [-4.0, 1.62, 1.86, 0.32, 2.6], [-2.8, 1.76, 2.02, 0.38, 2.9],
    [-1.2, 1.76, 2.06, 0.42, 3], [0.2, 1.64, 1.96, 0.46, 2.9], [1.1, 1.08, 1.3, 0.78, 2.5], [2.0, 0.6, 0.72, 0.98, 2.2],
    [4.5, 0.42, 0.5, 1.02, 2.1], [6.6, 0.3, 0.38, 1.06, 2], [7.5, 0.16, 0.24, 1.1, 2]], 40, 6);
  P.push([f, m.heliSkin]);
  // engine cowling on the cabin roof and the rotor mast
  const cow = loft([[-2.4, 0.3, 0.2, 1.38, 2], [-1.8, 1.05, 0.55, 1.5, 3], [0.6, 1.1, 0.6, 1.5, 3], [1.6, 0.6, 0.4, 1.38, 2.4], [2.2, 0.2, 0.15, 1.3, 2]], 24, 4);
  P.push([cow, m.heliSkin]);
  const mast = new THREE.CylinderGeometry(0.14, 0.18, 0.55, 12); mast.translate(0, 1.95, -0.6); P.push([mast, m.steel]);
  // tail: fin with the ducted tail rotor (fenestron), horizontal stabiliser with end plates
  const fin = wing(1.55, 1.25, 0.7, 0.75, 0.16); fin.rotateZ(Math.PI / 2); fin.translate(0, 0.9, 6.6); P.push([fin, m.heliSkin]);
  const duct = new THREE.TorusGeometry(0.42, 0.11, 10, 28); duct.rotateY(Math.PI / 2); duct.translate(0, 1.22, 7.05); P.push([duct, m.heliSkin]);
  const fan = new THREE.CircleGeometry(0.4, 20); fan.rotateY(Math.PI / 2); fan.translate(0.01, 1.22, 7.05); P.push([fan, m.dark]);
  const stab = wing(1.15, 0.62, 0.5, 0.12, 0.08); stab.translate(0.18, 1.0, 5.6); P.push([stab, m.heliSkin], [mirror(stab), m.heliSkin]);
  for (const x of [1.33, -1.33]) { const ep = wing(0.55, 0.55, 0.42, 0.1, 0.06); ep.rotateZ(Math.PI / 2); ep.translate(x, 0.78, 5.6); P.push([ep, m.heliSkin]); }
  // skids: two tubes with upturned toes on bowed cross tubes
  for (const x of [1.02, -1.02]) {
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(x, -0.98, -3.5), new THREE.Vector3(x, -1.16, -3.0), new THREE.Vector3(x, -1.2, -1.0), new THREE.Vector3(x, -1.2, 1.3)]);
    P.push([new THREE.TubeGeometry(path, 16, 0.055, 8), m.steel]);
  }
  for (const z of [-2.3, 0.4]) {
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.02, -1.18, z), new THREE.Vector3(-0.8, -0.7, z), new THREE.Vector3(0, -0.6, z), new THREE.Vector3(0.8, -0.7, z), new THREE.Vector3(1.02, -1.18, z)]);
    P.push([new THREE.TubeGeometry(path, 16, 0.05, 8), m.steel]);
  }
  // searchlight and hoist under/along the cabin, as on rescue machines
  const sl = new THREE.CylinderGeometry(0.16, 0.2, 0.22, 14); sl.translate(0.3, -0.72, -3.2); P.push([sl, m.dark]);
  const hoist = new THREE.BoxGeometry(0.22, 0.22, 0.9); hoist.translate(0.95, 1.2, -1.9); P.push([hoist, m.steel]);
  return G(...P);
}
function glider() {
  const m = mats(), P = [];
  P.push([body(8, 0.45, 0.25, 0.55), m.gliderBody]);
  const w = wing(8.5, 1.1, 0.45, 0.3, 0.12, 0.04); w.translate(0.3, 0.2, -1.2); P.push([w, m.gliderWing], [mirror(w), m.gliderWing]);
  const fin = wing(1.4, 1.1, 0.6, 0.5, 0.08); fin.rotateZ(Math.PI / 2); fin.translate(0, 0.2, 3.1); P.push([fin, m.white]);
  const h = wing(1.4, 0.6, 0.35, 0.2, 0.06); h.translate(0, 1.6, 3.4); P.push([h, m.white], [mirror(h), m.white]);
  const can = new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); can.scale(1, 0.9, 3.4); can.translate(0, 0.32, -2.2); P.push([can, m.glass]);
  return G(...P);
}


// Real aircraft lights, in model units. nav: steady, red on the left wingtip, green on the right, white at the tail,
// each seen only from its own side (as the real lenses are shielded). strobe: white double flash at the wingtips.
// beacon: red anti-collision flash on top and underneath. Gliders carry none.
const LIGHTS = {
  airliner: [['nav', -18.6, 0.6, 5.6, 'red'], ['nav', 18.6, 0.6, 5.6, 'green'], ['nav', 0, 0.75, 19.2, 'white'],
    ['strobe', -18.7, 0.6, 6.8], ['strobe', 18.7, 0.6, 6.8], ['strobe', 0, 0.75, 19.4],
    ['beacon', 0, 2.05, -1, 0], ['beacon', 0, -2.05, 1, 0.5]],
  jets: [['nav', -0.98, 0.05, -2.0, 'red'], ['nav', 0.98, 0.05, -2.0, 'green'], ['nav', 0, 3.2, 5.0, 'white'],
    ['strobe', 0, 0.75, 1.6], ['beacon', 0, -0.62, 0.5, 0.3]],
  heli: [['nav', -1.36, 1.02, 5.85, 'red'], ['nav', 1.36, 1.02, 5.85, 'green'], ['nav', 0, 1.2, 7.55, 'white'],
    ['beacon', 0, 2.15, 1.4, 0], ['beacon', 0, -0.62, -0.5, 0.5]],
  glider: [],
  stealth: [['nav', -6.4, 0.0, 4.4, 'red'], ['nav', 6.4, 0.0, 4.4, 'green'], ['nav', 0, 0.25, 8.6, 'white'], ['strobe', 0, 0.95, 2.6], ['beacon', 0, -0.90, 0.5, 0.3]],
  delta: [['nav', -4.9, -0.30, 4.0, 'red'], ['nav', 4.9, -0.30, 4.0, 'green'], ['nav', 0, 3.5, 6.6, 'white'], ['strobe', 0, 1.1, 1.2], ['beacon', 0, -1.5, 0.5, 0.3]],
};
const NAVCOL = { red: 0xff2a1a, green: 0x2aff6a, white: 0xffffff };
const NAVDIR = { red: [-1, 0, -0.25], green: [1, 0, -0.25], white: [0, 0, 1] };   // facing outward; -z is ahead
let GLOW = null;
export function glowTex() {
  if (GLOW) return GLOW;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.08, 'rgba(255,255,255,0.9)'); r.addColorStop(0.25, 'rgba(255,255,255,0.3)'); r.addColorStop(0.6, 'rgba(255,255,255,0.06)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  // faint cross-shaped glint, as bright points of light show through a lens
  g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, 62, 128, 4); g.fillRect(62, 0, 4, 128);
  GLOW = new THREE.CanvasTexture(c); GLOW.colorSpace = THREE.SRGBColorSpace; return GLOW;
}
const LENS = new THREE.SphereGeometry(1, 10, 6);
function addLights(m, type) {
  const out = [];
  for (const [kind, x, y, z, a] of LIGHTS[type]) {
    const col = kind === 'nav' ? NAVCOL[a] : kind === 'beacon' ? 0xff2010 : 0xf4f8ff;
    const lens = new THREE.Mesh(LENS, new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    lens.scale.setScalar(kind === 'beacon' ? 0.13 : 0.1); lens.position.set(x, y, z);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    glow.position.set(x, y, z);
    m.add(lens, glow);
    out.push({ kind, lens, glow, col: new THREE.Color(col), dir: kind === 'nav' ? new THREE.Vector3(...NAVDIR[a]).normalize() : null, ph: kind === 'beacon' ? a : 0, pos: new THREE.Vector3(x, y, z) });
  }
  m.userData.lights = out;
}
const CITY_LOOK = Array.from({ length: 19 }, (_, i) => i * 50);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
// what a bird can hit, in model units: half-width (wingspan), half-height and half-length
const HIT = { airliner: [19, 2.6, 20], jets: [4.6, 1.6, 7.6], heli: [5.4, 2.2, 7.6], glider: [9, 1, 4] };
// flash patterns: airliner strobes double-flash every second, the beacon blinks about once a second
function flash(kind, type, t, ph) {
  if (kind === 'strobe') { const p = (t + 0.37) % (type === 'jets' ? 1.3 : 1.0); return (p < 0.05 || (type === 'airliner' && p > 0.14 && p < 0.19)) ? 1 : 0; }
  const p = (t / (type === 'heli' ? 1.15 : 1.0) + ph) % 1; return p < 0.12 ? 1 - p / 0.12 * 0.4 : 0;
}

// how high above the ground each keeps (m) and how fast it can climb (m/s)
const CLEAR = { airliner: 260, jets: 110, heli: 70, glider: 60 };
const CLIMB = { airliner: 12, jets: 60, heli: 9, glider: 3 };
const TYPES = {
  airliner: { geo: airliner, speed: 90, w: 0.45, alt: [0.18, 0.38], sound: 'jet', span: 34 },
  jets: { geo: fighter, speed: 160, w: 0.2, alt: [0.15, 0.35], sound: 'fighter', span: 12, pair: true },
  heli: { geo: helicopter, speed: 42, w: 0.17, alt: [0.15, 0.35], sound: 'heli', span: 11 },
  glider: { geo: glider, speed: 30, w: 0.18, alt: [0.15, 0.3], sound: 'glider', span: 17 },
};

// seen from low behind the birds: how far ahead of them it crosses, and how much higher (m)
const LOW = { airliner: [520, 150], jets: [330, 55], heli: [190, 38], glider: [170, 34] };
// one of Hong Kong's two fighters by itself, lights and all, nose to -z (flypast.js)
export const hkJet = (kind = 'delta') => { const g = new THREE.Group(), m = OWN[kind](); m.scale.setScalar(K * (OWNK[kind] || 1)); addLights(m, kind); g.add(m); g.cone = vapourCone(); m.add(g.cone); g.traverse((o) => { o.frustumCulled = false; }); return g; };
export class Aircraft {
  constructor(scene, rng) {
    this.scene = scene; this.rng = rng; this.enabled = true;
    this.wait = 70 + rng() * 60;        // the first one comes after a minute or two
    this.cur = null;
    this.geos = {};
    // main rotor: four blades on a hub, with a faint blur disc (at full speed the eye sees both)
    const rotor = new THREE.CircleGeometry(5.1, 40); rotor.rotateX(-Math.PI / 2);
    this.rotorMat = new THREE.MeshBasicMaterial({ color: 0x1a1c20, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
    this.rotorGeo = rotor;
    const bl = []; for (let i = 0; i < 4; i++) { const b = new THREE.BoxGeometry(0.3, 0.05, 5.0); b.translate(0, 0, 2.6); b.rotateY(i * Math.PI / 2 + 0.02); bl.push(b); }
    const hub = new THREE.CylinderGeometry(0.32, 0.36, 0.22, 14); bl.push(hub);
    this.bladeGeo = mergeGeometries(bl.map((g) => g.toNonIndexed()));
    this.bladeMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.6, metalness: 0.2, transparent: true, opacity: 0.55, depthWrite: false });
  }

  _make(type) {
    const T = TYPES[type];
    // Hong Kong's jets are its own two types, turn about
    let kind = type; if (type === 'jets' && CITY) { this.nj = !this.nj; kind = this.jet || (this.nj ? 'stealth' : 'delta'); this.jet = null; }
    if (!this.geos[kind]) this.geos[kind] = (OWN[kind] || T.geo)();
    const grp = new THREE.Group();
    const n = T.pair ? 2 : 1, craft = [];
    for (let i = 0; i < n; i++) {
      const m = this.geos[kind].clone(); m.scale.setScalar(K * (OWNK[kind] || 1));
      if (T.pair) m.position.set(i ? 34 * K : 0, i ? -6 : 0, i ? 26 * K : 0);
      if (type === 'heli') { const r = new THREE.Mesh(this.rotorGeo, this.rotorMat); r.position.set(0, 2.24, -0.6); r.userData.rotor = true; r.add(new THREE.Mesh(this.bladeGeo, this.bladeMat)); m.add(r); }
      addLights(m, kind); if (type === 'jets') { m.cone = vapourCone(kind === 'stealth' ? 5.2 : 4.3); m.add(m.cone); }
      grp.add(m); craft.push(m);
    }
    grp.traverse((o) => { o.frustumCulled = false; });
    return { grp, craft };
  }

  // pick a type, a line across the flock's surroundings and a height between the flock and the camera
  // call one in now (testing shortcuts): replaces any aircraft already about
  summon(type) { if (!TYPES[type]) return false; this.want = type; if (this.cur) this._end(); this.wait = 0; return true; }
  // one of the flight's planned crossings (programme.js): true if there is room for it here
  send(type, A, cam) { if (this.cur || !this.enabled) return false; const w = this.want; this.want = type; for (let i = 0; i < 12; i++) if (this._launch(A, cam, 1 + 0.35 * Math.max(0, i - 3))) { this.want = null; return true; } this.want = w; return false; }
  _launch(A, cam, high = 1) {
    const r = this.rng();
    let acc = 0, type = 'airliner';
    for (const [k, T] of Object.entries(TYPES)) { acc += T.w; if (r < acc) { type = k; break; } }
    if (this.want) type = this.want;
    const T = TYPES[type];
    const camH = Math.max(120, cam.position.y - A.pos.y);
    const under = A.pos.y - groundAt(A.pos.x, A.pos.z) > 320 && this.rng() < 0.3 && type !== 'heli';   // sometimes underneath
    const frac = T.alt[0] + this.rng() * (T.alt[1] - T.alt[0]), drop = 90 + this.rng() * 110;
    let y = under ? A.pos.y - drop : A.pos.y + Math.max(60, camH * frac) * high;
    // across the flock's path, at some angle, passing close to (over) it
    const hd = A.heading + (this.rng() < 0.5 ? 1 : -1) * (0.6 + this.rng() * 1.9);
    const dx = Math.sin(hd), dz = -Math.cos(hd);
    const sp = T.speed, lead = 9;                 // the flock moves on meanwhile: aim where it will be
    // the crossing point lies on the line of sight from the camera down to the flock (where the
    // flock will be by then), at the plane's height: so it passes right across the birds on screen
    const sF = under ? 0 : Math.min(0.85, Math.max(0, (y - A.pos.y) / Math.max(1, cam.position.y - A.pos.y)));
    // low behind the birds, or through their eyes: it crosses in front of you, a little higher than the flock
    const low = cam.position.y - A.pos.y < 110, vl = Math.hypot(A.vel.x, A.vel.z) || 1, fx = A.vel.x / vl, fz = A.vel.z / vl, D = LOW[type], up = low ? D[1] * (0.8 + 0.5 * this.rng()) * high : 0; if (low) y = A.pos.y + up;
    const cx = low ? A.pos.x + A.vel.x * lead + fx * D[0] : A.pos.x + A.vel.x * lead + (cam.position.x - A.pos.x) * sF + (this.rng() - 0.5) * 60;
    const cz = low ? A.pos.z + A.vel.z * lead + fz * D[0] : A.pos.z + A.vel.z * lead + (cam.position.z - A.pos.z) * sF + (this.rng() - 0.5) * 60;
    const L = sp * lead;
    const x0 = cx - dx * L, z0 = cz - dz * L;
    const g0 = Math.max(groundAt(cx, cz), groundAt(cx - dx * 300, cz - dz * 300), groundAt(cx + dx * 300, cz + dz * 300)) + 90;
    if (y < g0) y = g0;
    // the whole line must be flyable: no ridge along it higher than this aircraft could climb
    // over in time (it climbs to clear ground ahead, but it does not fly through mountains)
    {
      const clr = CLEAR[type], climb = CLIMB[type];
      for (let s = 0; s <= 2 * L + 600; s += CITY ? 60 : 120) {
        const gx = x0 + dx * s, gz = z0 + dz * s, need = groundAt(gx, gz) + clr;
        if (need > y + climb * (s / sp) * 0.7) return null;
      }
    }
    if (!low && high === 1 && y > cam.position.y - 40) return null;          // the ground's too high here to pass under the camera: try again soon
    const { grp, craft } = this._make(type);
    grp.position.set(x0, y, z0);
    grp.rotation.set(0, -hd, 0, 'YXZ');
    this.scene.add(grp);
    this.cur = { type, T, grp, craft, dx, dz, sp, t: 0, life: (2 * L + 1500) / sp, snd: null, jolted: false, frac, under, drop, low, up, ahead: D[0] };
    return this.cur;
  }

  update(dt, t, A, cam, audio, flock) {
    if (!this.enabled) { if (this.cur) this._end(); return; }
    if (!this.cur) {
      this.wait -= dt;
      if (this.wait <= 0) {
        let ok = null; for (let i = 0; i < 6 && !ok; i++) ok = this._launch(A, cam);
        if (ok) this.want = null;
        this.wait = ok ? 180 + this.rng() * 150 : (this.want ? 0.5 : 20);
      }
      return;
    }
    const c = this.cur;
    c.t += dt;
    c.grp.position.x += c.dx * c.sp * dt; c.grp.position.z += c.dz * c.sp * dt;
    // keep its height between the flock and the camera (the camera can move in and out), clear of the ground
    {
      const P = c.grp.position, camY = cam.position.y;
      const ch = Math.max(60, camY - A.pos.y);
      let ty = c.low ? A.pos.y + c.up : c.under ? A.pos.y - c.drop : A.pos.y + Math.max(35, ch * c.frac);
      if (!c.under && !c.low) ty = Math.min(ty, A.pos.y + ch * 0.45);
      // once it is close it simply flies on: no more steering towards the flock or the camera's view
      // (an aircraft does not follow a bird; earlier it could jump when the flock moved)
      if (!c.commit && Math.hypot(P.x - A.pos.x, P.z - A.pos.z) < 1100) c.commit = true;
      if (!c.commit) P.y += (ty - P.y) * Math.min(1, dt * 0.6);
      // terrain clearance always wins: look ahead along the line and climb (at this aircraft's
      // real rate) to stay clear of the ground; the nose pitches up while it climbs
      const clr = CLEAR[c.type], look = CITY ? CITY_LOOK : [0, 150, 350, 600, 900];
      let need = -1e9;
      for (const a of look) { const gx = P.x + c.dx * a, gz = P.z + c.dz * a; need = Math.max(need, groundAt(gx, gz) + clr * (a ? 1 : 0.8)); }
      const vy = P.y < need ? Math.min(CLIMB[c.type], (need - P.y) * 0.8 + 2) : 0;
      P.y += vy * dt;
      { const lo = groundAt(P.x, P.z) + clr * 0.5; if (P.y < lo) P.y = CITY ? Math.min(lo, P.y + 130 * dt) : lo; }   // never into the ground
      c.pitch = (c.pitch || 0) + (Math.min(0.25, vy / Math.max(1, c.sp) * 1.2) - (c.pitch || 0)) * Math.min(1, dt * 1.5);
      c.grp.rotation.x = c.pitch;
      // and keep its line crossing the camera's view of the flock (the camera moves with the flock)
      const sF = c.under ? 0 : Math.min(0.9, Math.max(0, (P.y - A.pos.y) / Math.max(1, camY - A.pos.y)));
      const vl = Math.hypot(A.vel.x, A.vel.z) || 1, qx = c.low ? A.pos.x + A.vel.x / vl * c.ahead : A.pos.x + (cam.position.x - A.pos.x) * sF, qz = c.low ? A.pos.z + A.vel.z / vl * c.ahead : A.pos.z + (cam.position.z - A.pos.z) * sF;
      const along = (qx - P.x) * c.dx + (qz - P.z) * c.dz;
      if (along > 0 && !c.commit) {
        if (c.off === undefined) c.off = (this.rng() - 0.5) * 40;
        const e = (P.x - qx) * -c.dz + (P.z - qz) * c.dx;
        // a gentle sideways correction, at most a few metres a second, as a pilot would hold a line
        const step = Math.max(-6 * dt, Math.min(6 * dt, (e - c.off) * Math.min(1, dt * 0.8)));
        P.x -= -c.dz * step; P.z -= c.dx * step;
      }
    }
    // a gentle bank and drift so it looks flown, not slid
    c.grp.rotation.z = Math.sin(c.t * 0.3) * (c.type === 'glider' ? 0.12 : 0.04);
    for (const m of c.craft) {
      if (m.cone) { const q = Math.hypot(c.grp.position.x - cam.position.x, c.grp.position.z - cam.position.z), k = Math.max(0, 1 - Math.abs(q - 330) / 210) * Math.min(1, c.t); setCone(m.cone, Math.min(1, k * 1.6) * (0.55 + 0.45 * Math.sin(t * 5.1 + m.position.x) * Math.sin(t * 8.3)), t + m.position.x); }      // (a skirt of mist, for a moment or two as it goes by)
      this._lights(m, c.type, t, cam);
      const r = m.children.find((o) => o.userData.rotor); if (r) r.rotation.y += dt * 40;
    }
    // sound: rises and falls with distance, pitch shifts as it passes
    const p = c.grp.position, dx = p.x - cam.position.x, dy = p.y - cam.position.y, dz = p.z - cam.position.z, d = Math.hypot(dx, dy, dz);
    if (audio && audio.ctx && !audio.muted) {
      if (!c.snd) c.snd = engineSound(audio.ctx, audio.fx, c.T.sound, audio.fxRing);
      const closing = -(dx * c.dx + dz * c.dz) / Math.max(1, Math.hypot(dx, dz));          // +1 coming, -1 going
      const loud = c.T.sound === 'glider' ? 0.015 : c.T.sound === 'fighter' ? 0.5 : c.T.sound === 'heli' ? 0.12 : 0.18;
      c.snd.set(Math.min(1, 400 / Math.max(60, d)) ** 1.3 * loud * Math.min(1, c.t / 2, (c.life - c.t) / 2), 1 + closing * c.sp / 340 * 0.5,
        Math.max(-1, Math.min(1, ((p.x - cam.position.x) * Math.cos(-c.grp.rotation.y) + (p.z - cam.position.z) * Math.sin(-c.grp.rotation.y)) / 600)), audio.fxRing && bearing(cam, p.x, p.y, p.z));
    }
    // a bird flying into the aircraft (a wing, the fuselage, the glider's long wing): the aircraft
    // flies on unmoved; the bird is knocked out of its line, stalls and flaps to recover
    if (flock) {
      const H = HIT[c.type];
      for (const m of c.craft) for (const b of flock.birds) {
        if (b.kind !== 'flock' || (b._hitT && c.t - b._hitT < 1.5)) continue;
        if (Math.abs(b.pos.x - m.getWorldPosition(_v).x) > 80 || Math.abs(b.pos.z - _v.z) > 80) continue;
        const L = m.worldToLocal(_w.copy(b.pos));
        if (Math.abs(L.x) < H[0] && Math.abs(L.y) < H[1] && Math.abs(L.z) < H[2]) {
          b._hitT = c.t;
          b.pos.y += (L.y >= 0 ? 1 : -1) * (H[1] - Math.abs(L.y) + 1.5) * K;   // pushed clear, over or under
          flock.stall(b, 1);
          this.onHit && this.onHit(c.type);
        }
      }
    }
    // close behind a jet or the helicopter's downwash: the flock is jolted once
    if (!c.jolted && flock && c.type !== 'glider') {
      const ax = A.pos.x - p.x, az = A.pos.z - p.z;
      const along = ax * c.dx + az * c.dz, across = Math.abs(ax * c.dz - az * c.dx), vy = Math.abs(A.pos.y - p.y);
      if (along < 0 && along > -500 && across < c.T.span * K * 1.5 && vy < 160 && !(CITY && flock.anchor && (flock.anchor.agl || 0) < 60)) { c.jolted = true; flock.jolt && flock.jolt(c.type === 'jets' ? 1 : 0.6); this.onWake && this.onWake(); }
    }
    if (c.t > c.life) this._end();
  }

  // nav lights glow steadily (only towards their own side), strobes and beacons flash
  _lights(m, type, t, cam) {
    const loc = m.worldToLocal(_v.copy(cam.position)), camL = loc.clone();
    for (const L of m.userData.lights) {
      if (L.kind === 'nav') {
        const d = _v.copy(camL).sub(L.pos).normalize().dot(L.dir);
        const f = Math.min(1, Math.max(0, (d + 0.3) / 0.45));          // fades out past the lens's shielded edge
        L.glow.material.opacity = 0.75 * f; L.glow.scale.setScalar(2.6);
        L.lens.material.color.copy(L.col).multiplyScalar(0.35 + 0.65 * f);
      } else {
        const on = flash(L.kind, type, t, L.ph);
        L.glow.material.opacity = on; L.glow.visible = on > 0;
        L.glow.scale.setScalar(L.kind === 'strobe' ? 11 : 6);
        L.lens.material.color.copy(L.col).multiplyScalar(on ? 1 : 0.25);
      }
    }
  }

  _end() {
    const c = this.cur; if (!c) return;
    this.scene.remove(c.grp);
    c.grp.traverse((o) => { if (o.isSprite || (o.geometry === LENS)) o.material.dispose(); });
    if (c.snd) c.snd.stop();
    this.cur = null;
  }

  // for the radar: what's flying near now
  near(A, range) {
    const c = this.cur; if (!c) return null;
    const p = c.grp.position; if (Math.hypot(p.x - A.pos.x, p.z - A.pos.z) > range) return null;
    return { x: p.x, z: p.z, heading: Math.atan2(c.dx, -c.dz) };
  }
}

// engines, synthesised: a jet's broadband roar and whine, the helicopter's rotor chop, a glider's hiss
// (ring: the six places round the listener, for a map or a machine that says which way it is; see space.js)
export function engineSound(ctx, out, kind, ring = null) {
  const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  let lp = 0; for (let i = 0; i < len; i++) { lp = lp * 0.9 + (Math.random() * 2 - 1) * 0.1; d[i] = kind === 'glider' ? Math.random() * 2 - 1 : lp * 6; }
  const src = ctx.createBufferSource(); src.buffer = b; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = kind === 'glider' ? 'bandpass' : 'lowpass'; f.frequency.value = kind === 'fighter' ? 1800 : kind === 'heli' ? 500 : kind === 'glider' ? 900 : 900;
  const g = ctx.createGain(); g.gain.value = 0;
  const pan = !ring && ctx.createStereoPanner ? ctx.createStereoPanner() : null, to = ring && ring.map((r) => { const k = ctx.createGain(); k.gain.value = 0; g.connect(k).connect(r); return k; });
  let node = src.connect(f).connect(g); if (pan) node = node.connect(pan); if (!ring) node.connect(out);
  let whine = null, chop = null;
  if (kind === 'jet' || kind === 'fighter') {
    whine = ctx.createOscillator(); whine.type = 'sawtooth'; whine.frequency.value = kind === 'fighter' ? 1400 : 2200;
    const wg = ctx.createGain(); wg.gain.value = kind === 'fighter' ? 0.02 : 0.012; const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 2400; wf.Q.value = 4;
    whine.connect(wf).connect(wg).connect(g); whine.start();
  }
  if (kind === 'heli') {          // blade slap: the gain beats at the rotor rate
    chop = ctx.createOscillator(); chop.frequency.value = 18; const cg = ctx.createGain(); cg.gain.value = 0.6;
    const bias = ctx.createGain(); bias.gain.value = 0.5; g.gain.value = 0;
    const am = ctx.createGain(); am.gain.value = 0.5; f.disconnect(); f.connect(am).connect(g); chop.connect(cg).connect(am.gain); chop.start();
  }
  src.start();
  return {
    set(v, rate, p, S) { if (to && S) for (let i = 0; i < 6; i++) to[i].gain.setTargetAtTime(S[i], ctx.currentTime, 0.15); const t = ctx.currentTime; g.gain.setTargetAtTime(v, t, 0.15); src.playbackRate.setTargetAtTime(Math.max(0.5, rate), t, 0.2); if (whine) whine.detune.setTargetAtTime((rate - 1) * 1200, t, 0.2); if (pan) pan.pan.setTargetAtTime(p, t, 0.2); },
    stop() { const t = ctx.currentTime; g.gain.setTargetAtTime(0, t, 0.2); setTimeout(() => { try { src.stop(); whine && whine.stop(); chop && chop.stop(); } catch (e) { /* already stopped */ } }, 900); },
  };
}
