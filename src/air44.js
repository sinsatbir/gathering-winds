// Stage 4 of the Normandy map: the air over the beachhead, June 1944.
//   C-47 serials in vics of three crossing the drop zones, paratroopers and supply bundles under
//   their canopies; B-26 Marauder boxes heading south toward Carentan through black flak; P-47s
//   patrolling the beachhead; two P-51s chasing an Fw 190 round the marshes with tracer (no aircraft
//   is ever shot down); light flak tracer rising from the German lines toward the transports;
//   barrage balloons on cables over the beach and the ships; Horsa and Waco gliders in the fields
//   and parachutes caught in the hedgerow trees. All aircraft carry invasion stripes.
// Everything is code-built (kit.js) and instanced: one draw call per aircraft type, plus the
// propeller discs, canopies, puffs, tracers, balloons and cables.
import * as THREE from 'three';
import { part, merge, log, box, cyl, ellip, lathe, wing, fin, kitMaterial } from './kit.js';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';

const OD = [0.1, 0.1, 0.06, 6], OD2 = [0.075, 0.075, 0.05, 6], METAL = [0.33, 0.34, 0.35, 1], GLASS = [0.03, 0.035, 0.04, 4];
const WHT = [0.62, 0.62, 0.6, 6], BLK = [0.02, 0.02, 0.02, 6], GER = [0.17, 0.18, 0.16, 7], GERU = [0.32, 0.34, 0.36, 7], YEL = [0.5, 0.4, 0.05, 0];
const JETS = { me262: 1, ho229: 1, ju287: 1 };
const rand = (s) => { const v = Math.sin(s * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
// invasion stripes: five black and white bands from x0 outward (wings) or along z (fuselage)
const striped = (base, x0, w) => { const f = (x) => { const k = Math.floor((Math.abs(x) - x0) / w); return k >= 0 && k < 5 ? (k % 2 ? WHT : BLK) : base; }; f.edges = [0, 1, 2, 3, 4, 5].map((i) => x0 + i * w); return f; };
const bandsZ = (base, z0, w) => (z) => { const k = Math.floor((z0 - z) / w); return k >= 0 && k < 5 ? (k % 2 ? WHT : BLK) : base; };
const moved = (L, build, x, y, z) => { const t = []; build(t); for (const g of t) { g.translate(x, y, z); L.push(g); } };
// stations [z, r] with the stripe-band edges added, so the colours change exactly there
const withEdges = (st, z0, w) => { const zs = [0, 1, 2, 3, 4, 5].map((i) => z0 - i * w); const all = [...st];
  for (const z of zs) { for (let k = 0; k < st.length - 1; k++) if (st[k][0] < z && st[k + 1][0] > z) { const u = (z - st[k][0]) / (st[k + 1][0] - st[k][0]), ra = st[k][1], rb = st[k + 1][1];
    const r = Array.isArray(ra) ? [ra[0] + (rb[0] - ra[0]) * u, ra[1] + (rb[1] - ra[1]) * u] : ra + (rb - ra) * u; all.push([z, r]); } }
  return all.sort((a, b) => a[0] - b[0]); };
const nacelle = (L, x, y, zf, len, r, col) => moved(L, (t) => lathe(t, [[zf - len, r * 0.35], [zf - len * 0.6, r * 0.85], [zf - 0.6, r], [zf - 0.1, r * 0.98], [zf, r * 0.6]], col, 12), x, y, 0);
function c47() {
  const L = [];
  lathe(L, withEdges([[-9.8, [0.2, 0.3]], [-8, [0.55, 0.7]], [-5, [1.05, 1.25]], [-2, [1.3, 1.45]], [3, [1.35, 1.45]], [5.5, [1.25, 1.3]], [7.3, [0.95, 0.95]], [8.4, [0.45, 0.42]], [8.8, [0.08, 0.08]]], -4.2, 0.6), bandsZ(OD, -4.2, 0.6), 14, (z) => (z < -3 ? (-(z + 3)) * 0.07 : 0));
  box(L, [0, 0.72, 6.6], [1.5, 0.45, 1.2], GLASS, 0, -0.35);
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) box(L, [s * 1.33, 0.3, 3.2 - k * 1.1], [0.05, 0.38, 0.45], GLASS);   // cabin windows
  wing(L, { x0: 1.2, half: 13.3, root: 4.6, tip: 1.5, thick: 0.13, sweep: 1.3, dihedral: 1.0, y: -0.75, z: 2.9, colAt: striped(OD, 4.6, 0.6) });
  for (const s of [-1, 1]) nacelle(L, s * 3.6, -0.55, 4.3, 5.6, 0.8, OD2);
  wing(L, { x0: 0.3, half: 5.0, root: 2.4, tip: 1.2, thick: 0.1, sweep: 0.6, y: 0.55, z: -7.3, colAt: () => OD });
  fin(L, { half: 3.3, root: 3.0, tip: 1.2, thick: 0.1, sweep: 1.7, y: 0.9, z: -7.0, colAt: () => OD });
  return { L, props: [[3.6, -0.55, 4.45, 1.75], [-3.6, -0.55, 4.45, 1.75]] };
}
function b26() {   // Marauder: cigar fuselage, shoulder wing, two big radial nacelles, tall fin, glazed nose
  const L = [];
  lathe(L, withEdges([[-8.9, [0.25, 0.35]], [-6.5, [0.7, 0.8]], [-3, [1.0, 1.05]], [4, [1.0, 1.05]], [7, [0.85, 0.85]], [8.4, [0.5, 0.5]]], -3.5, 0.55), bandsZ(OD, -3.5, 0.55), 14);
  ellip(L, [0, 0, 8.4], [0.5, 0.5, 0.6], GLASS); box(L, [0, 0.85, 5.4], [0.9, 0.45, 1.6], GLASS, 0, -0.2);
  wing(L, { x0: 1.0, half: 9.8, root: 3.6, tip: 1.6, thick: 0.13, sweep: 0.6, dihedral: 0.45, y: 0.6, z: 2.8, colAt: striped(OD, 4.2, 0.55) });
  for (const s of [-1, 1]) nacelle(L, s * 3.3, 0.25, 4.6, 7.8, 0.95, OD2);
  wing(L, { x0: 0.3, half: 3.6, root: 2.2, tip: 1.1, thick: 0.1, sweep: 0.5, dihedral: 0.6, y: 0.9, z: -6.6, colAt: () => OD });
  fin(L, { half: 4.2, root: 2.8, tip: 1.3, thick: 0.1, sweep: 1.5, y: 1.0, z: -6.3, colAt: () => OD });
  return { L, props: [[3.3, 0.25, 4.75, 1.95], [-3.3, 0.25, 4.75, 1.95]] };
}
function fighter(kind) {   // P-47 Thunderbolt (olive drab), P-51 Mustang (natural metal), Fw 190 (grey mottle)
  const L = [], ger = kind === 'fw190', p51 = kind === 'p51';
  const C = ger ? GER : p51 ? METAL : OD;
  const st = p51 ? [[-4.9, [0.22, 0.4]], [-3, [0.42, 0.6]], [-0.5, [0.55, 0.75]], [1.5, [0.55, 0.68]], [3.3, [0.5, 0.55]], [4.3, [0.33, 0.33]], [4.7, [0.05, 0.05]]]
    : ger ? [[-4.5, [0.22, 0.35]], [-2.5, [0.5, 0.6]], [0, [0.6, 0.68]], [2.8, [0.62, 0.64]], [3.6, [0.62, 0.62]], [3.9, [0.25, 0.25]], [4.2, [0.05, 0.05]]]
      : [[-5.3, [0.28, 0.45]], [-3, [0.6, 0.8]], [0, [0.76, 1.0]], [2.6, [0.8, 0.86]], [4.1, [0.8, 0.8]], [4.45, [0.3, 0.3]], [4.7, [0.05, 0.05]]];
  const z0 = p51 ? -2.2 : -2.6, len = st[st.length - 1][0];
  lathe(L, ger ? st : withEdges(st, z0, 0.4), ger ? C : bandsZ(C, z0, 0.4), 14);
  if (!p51) lathe(L, [[len - 0.95, ger ? 0.64 : 0.82], [len - 0.7, ger ? 0.66 : 0.84], [len - 0.45, ger ? 0.63 : 0.8]], ger ? [0.12, 0.13, 0.11, 7] : OD2, 14);   // the radial's cowl ring
  if (p51) box(L, [0, -0.85, -0.7], [0.62, 0.5, 2.2], METAL);              // belly scoop
  ellip(L, [0, p51 ? 0.6 : ger ? 0.62 : 0.8, p51 ? 0.1 : 0.3], [0.36, 0.42, 1.05], GLASS, true);
  const W = p51 ? { half: 5.2, root: 2.6, tip: 1.15, sweep: 0.15, y: -0.45, z: 1.5 } : ger ? { half: 4.9, root: 2.4, tip: 1.05, sweep: 0.5, y: -0.4, z: 1.4 } : { half: 5.9, root: 2.9, tip: 1.0, sweep: 0.6, y: -0.55, z: 1.7 };
  const cross = (base) => { const f = (x) => { const a = Math.abs(x); return a > 3.35 && a < 4.15 ? (a < 3.5 || a > 4.0 ? [0.6, 0.6, 0.6, 7] : BLK) : base; }; f.edges = [3.35, 3.5, 4.0, 4.15]; return f; };
  wing(L, { x0: 0.5, half: W.half, root: W.root, tip: W.tip, thick: 0.14, sweep: W.sweep, dihedral: 0.45, y: W.y, z: W.z, colAt: ger ? cross(C) : striped(C, 1.6, 0.46) });
  wing(L, { x0: 0.2, half: 2.0, root: 1.3, tip: 0.7, thick: 0.1, sweep: 0.35, y: 0.15, z: -st[0][0] * -1 + 1.3, colAt: () => C });
  fin(L, { half: 1.45, root: 1.5, tip: 0.7, thick: 0.1, sweep: 0.6, y: 0.3, z: st[0][0] + 1.4, colAt: () => (ger ? [0.17, 0.18, 0.16, 7] : C) });
  if (ger) box(L, [0, 0.9, st[0][0] + 0.9], [0.14, 0.3, 0.3], YEL);
  return { L, props: [[0, 0, len + 0.05, p51 ? 1.7 : 1.9]] };
}
function horsa(broken) {   // Airspeed Horsa: round plywood fuselage, high wing, stripes
  const L = [];
  lathe(L, withEdges([[-10, [0.4, 0.5]], [-6, [1.0, 1.1]], [0, [1.45, 1.5]], [6, [1.45, 1.5]], [8.5, [1.0, 1.05]], [9.4, [0.3, 0.3]], [9.6, [0.05, 0.05]]], -2.5, 0.6), bandsZ(OD, -2.5, 0.6), 12, (z) => 1.4 + (z < -6 ? (-(z + 6)) * 0.08 : 0));
  box(L, [0, 1.9, 8.4], [1.4, 0.6, 1.0], GLASS, 0, -0.4);
  if (!broken) wing(L, { x0: 1.2, half: 12.2, root: 3.8, tip: 1.8, thick: 0.12, sweep: 0.3, y: 2.9, z: 3.4, colAt: striped(OD, 2.5, 0.6) });
  else { const t = []; wing(t, { x0: 1.2, half: 7, root: 3.8, tip: 3.0, thick: 0.12, y: 2.9, z: 3.4, colAt: striped(OD, 2.5, 0.6), both: false }); for (const g of t) { g.rotateZ(0.25); L.push(g); }
    box(L, [8.5, 0.5, -1.5], [9, 0.35, 3.0], OD, 0.6, 0.25); }
  wing(L, { x0: 0.3, half: 4, root: 1.8, tip: 1.1, thick: 0.1, y: 2.1, z: -8.6, colAt: () => OD }); fin(L, { half: 2.8, root: 2.2, tip: 1.2, sweep: 0.8, y: 2.3, z: -8.4, colAt: () => OD });
  return L;
}
function waco(broken) {   // Waco CG-4A: boxy fabric fuselage, glazed nose, high wing
  const L = [], C = [0.11, 0.11, 0.065, 5];
  box(L, [0, 1.3, 1.0], [1.8, 2.0, 7.0], C); lathe(L, [[-9, [0.25, 0.3]], [-2.5, [0.9, 1.0]]], C, 8, () => 1.8);
  box(L, [0, 1.5, 4.9], [1.7, 1.6, 1.2], GLASS);
  if (!broken) wing(L, { x0: 0.9, half: 11.8, root: 2.6, tip: 1.6, thick: 0.12, y: 2.65, z: 2.9, colAt: striped(C, 2.2, 0.55) });
  else box(L, [3, 1.4, 1.8], [14, 0.35, 2.6], C, 0.4, 0.35);
  wing(L, { x0: 0.2, half: 3.2, root: 1.6, tip: 1.0, thick: 0.1, y: 2.0, z: -7.8, colAt: () => C }); fin(L, { half: 2.2, root: 1.8, tip: 1.0, sweep: 0.6, y: 2.1, z: -7.8, colAt: () => C });
  return L;
}
// ---- the German experimental jets, glimpsed now and then (RLM 81/82 greens over RLM 76 pale blue)
const JG = [0.13, 0.15, 0.1, 7], JDK = [0.05, 0.05, 0.05, 2], JMET = [0.24, 0.24, 0.23, 1];
const kreuz = (base, a0, a1) => { const f = (x) => { const a = Math.abs(x); return a > a0 && a < a1 ? (a < a0 + 0.18 || a > a1 - 0.18 ? [0.6, 0.6, 0.6, 7] : BLK) : base; }; f.edges = [a0, a0 + 0.18, a1 - 0.18, a1]; return f; };
const jetPod = (L, x, y, zf, len, r) => {        // a Jumo 004 nacelle: intake ring, cowl, exhaust cone
  moved(L, (t) => { lathe(t, [[zf - len, r * 0.55], [zf - len * 0.8, r * 0.9], [zf - 0.5, r], [zf - 0.08, r * 0.95], [zf, r * 0.75]], JG, 12);
    lathe(t, [[zf - 0.02, r * 0.72], [zf + 0.01, r * 0.5]], JDK, 12); lathe(t, [[zf - len - 0.35, r * 0.25], [zf - len, r * 0.5]], JMET, 10); }, x, y, 0);
};
function me262() {   // Messerschmitt Me 262 Schwalbe: shark-section fuselage, swept wings, two pods
  const L = [];
  lathe(L, [[-5.3, [0.1, 0.22]], [-3.6, [0.38, 0.5]], [-1, [0.6, 0.72]], [1.5, [0.62, 0.7]], [3.4, [0.52, 0.55]], [4.7, [0.32, 0.3]], [5.3, [0.05, 0.05]]], JG, 14, (z) => (z > 3 ? -(z - 3) * 0.08 : 0));
  ellip(L, [0, 0.62, 0.7], [0.36, 0.38, 1.25], GLASS, true);
  for (const s of [-1, 1]) for (const y of [0.05, 0.25]) log(L, [s * 0.18, y, 4.7], [s * 0.18, y, 5.1], 0.03, JDK, 4);   // the four 30 mm cannon
  wing(L, { x0: 0.55, half: 5.75, root: 3.0, tip: 1.25, thick: 0.12, sweep: 1.9, dihedral: 0.35, y: -0.35, z: 1.4, colAt: kreuz(JG, 3.6, 4.5) });
  for (const s of [-1, 1]) jetPod(L, s * 2.35, -0.72, 2.3, 3.6, 0.45);
  wing(L, { x0: 0.15, half: 2.4, root: 1.3, tip: 0.6, thick: 0.1, sweep: 0.6, y: 0.5, z: -3.9, colAt: () => JG });
  fin(L, { half: 1.7, root: 1.6, tip: 0.8, thick: 0.1, sweep: 0.9, y: 0.35, z: -3.7, colAt: () => JG });
  return { L, props: [], jets: [[2.35, -0.72, -1.6], [-2.35, -0.72, -1.6]] };
}
function ho229() {   // Horten Ho 229: a tailless flying wing, the jets buried either side of the pilot
  const L = [];
  lathe(L, [[-3.4, [0.35, 0.18]], [-1.5, [1.25, 0.55]], [1, [1.15, 0.62]], [2.6, [0.75, 0.45]], [3.4, [0.08, 0.06]]], JG, 14);
  ellip(L, [0, 0.52, 1.2], [0.42, 0.42, 0.95], GLASS, true);
  wing(L, { x0: 0.9, half: 7.5, root: 6.2, tip: 0.9, thick: 0.09, sweep: 5.1, dihedral: 0.35, y: 0, z: 2.6, colAt: kreuz(JG, 4.6, 5.6) });
  for (const s of [-1, 1]) { ellip(L, [s * 0.95, -0.02, 2.65], [0.42, 0.22, 0.2], JDK); ellip(L, [s * 0.95, 0.18, -2.6], [0.36, 0.14, 0.5], JDK); }   // intakes, exhausts on top
  return { L, props: [], jets: [[0.95, 0.2, -3.0], [-0.95, 0.2, -3.0]] };
}
function ju287() {   // Junkers Ju 287: forward-swept wing, four jets (two by the nose, two under the wings), spatted gear
  const L = [];
  lathe(L, [[-9.1, [0.25, 0.42]], [-6, [0.9, 1.1]], [2, [1.12, 1.28]], [6.5, [1.0, 1.1]], [8.4, [0.72, 0.75]], [9.1, [0.12, 0.12]]], JG, 16);
  ellip(L, [0, 0.1, 8.7], [0.72, 0.75, 0.75], GLASS); box(L, [0, 1.0, 6.9], [0.9, 0.4, 1.2], GLASS, 0, -0.2);
  wing(L, { x0: 1.0, half: 9.1, root: 4.0, tip: 1.8, thick: 0.12, sweep: -3.4, dihedral: 0.2, y: -0.35, z: 1.0, colAt: kreuz(JG, 6.2, 7.4) });
  for (const s of [-1, 1]) { jetPod(L, s * 1.55, -0.25, 6.0, 3.2, 0.5); jetPod(L, s * 4.6, -1.05, 3.6, 3.4, 0.5); }
  for (const s of [-1, 1]) { box(L, [s * 1.0, -1.5, 1.2], [0.18, 1.0, 0.4], JG); ellip(L, [s * 1.0, -2.0, 1.2], [0.28, 0.55, 0.9], JG); }
  ellip(L, [0, -1.6, 7.2], [0.22, 0.5, 0.7], JG);                                    // the nosewheel spat
  wing(L, { x0: 0.3, half: 4.2, root: 2.4, tip: 1.2, thick: 0.1, sweep: 0.8, dihedral: 0.3, y: 0.7, z: -6.8, colAt: () => JG });
  fin(L, { half: 3.6, root: 3.0, tip: 1.4, thick: 0.1, sweep: 1.6, y: 0.9, z: -6.5, colAt: () => JG });
  return { L, props: [], jets: [[1.55, -0.25, 2.4], [-1.55, -0.25, 2.4], [4.6, -1.05, -0.2], [-4.6, -1.05, -0.2]] };
}
function wacoFly() { return { L: waco(false), props: [] }; }
function canopy() {   // a parachute: dome, rigging lines and the jumper or bundle below (no faces)
  const L = [];
  const dome = new THREE.SphereGeometry(3.6, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 0.55, 1);
  part(L, dome, [0.6, 0.6, 0.55]);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; log(L, [Math.cos(a) * 3.4, 0, Math.sin(a) * 3.4], [0, -6.3, 0], 0.02, [0.3, 0.3, 0.28], 3); }
  box(L, [0, -7.0, 0], [0.5, 1.5, 0.4], [0.08, 0.08, 0.05]);
  return L;
}
// a paratrooper on the ground: body (torso, arms, pack, helmet, carbine) and each leg separately, so
// he can walk and run; the legs hang from the hip (local +z = facing)
const JUMP = [0.13, 0.12, 0.075, 5], JUMP2 = [0.1, 0.095, 0.06, 5], SKIN = [0.32, 0.22, 0.17, 0], HELM = [0.09, 0.09, 0.06, 2], BOOT = [0.05, 0.04, 0.03, 0];
function trooperBody() {
  const L = [];
  box(L, [0, 1.28, 0], [0.42, 0.6, 0.26], JUMP); box(L, [0, 1.02, 0], [0.38, 0.16, 0.24], JUMP2);   // jump smock, belt
  box(L, [0, 1.3, -0.2], [0.34, 0.4, 0.16], JUMP2);                                                  // pack
  box(L, [0, 1.65, 0.01], [0.14, 0.12, 0.14], SKIN); ellip(L, [0, 1.75, 0], [0.15, 0.11, 0.17], HELM, true, 8);
  for (const s of [-1, 1]) box(L, [s * 0.26, 1.27, 0.08], [0.11, 0.52, 0.12], JUMP, 0, -0.6);        // arms forward, holding the carbine
  log(L, [-0.05, 1.18, -0.25], [0.12, 1.38, 0.55], 0.025, [0.06, 0.045, 0.03, 5], 4);
  return L;
}
function trooperLeg() { const L = []; box(L, [0, -0.42, 0], [0.15, 0.84, 0.17], JUMP2); box(L, [0, -0.88, 0.05], [0.15, 0.1, 0.27], BOOT); return L; }
function groundChute() {   // a canopy collapsed on the grass: a flat, rumpled sheet trailing downwind
  const L = [], g = new THREE.CircleGeometry(3.2, 14, 0, Math.PI * 1.25); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * 1.3, 0.12 + Math.abs(Math.sin(x * 1.9 + z * 1.3)) * 0.35 * Math.min(1, Math.hypot(x, z) / 2), z * 0.6); }
  g.computeVertexNormals(); part(L, g, [0.58, 0.58, 0.52]);
  return L;
}
function container() { const L = []; box(L, [0, 0.25, 0], [0.5, 0.5, 1.6], [0.12, 0.115, 0.07, 2]); box(L, [0, 0.52, 0], [0.4, 0.06, 1.5], [0.09, 0.09, 0.06, 0]); return L; }
// a 500 lb bomb (nose forward along +z)
export function bombGeo() { const L = [], C = [0.06, 0.065, 0.05, 2]; cyl(L, [0, 0, 0], 0.18, 0.18, 1.0, C, 8, Math.PI / 2); ellip(L, [0, 0, 0.5], [0.18, 0.18, 0.32], C, false, 8); cyl(L, [0, 0, -0.7], 0.06, 0.18, 0.4, C, 8, Math.PI / 2);
  box(L, [0, 0, -0.85], [0.6, 0.03, 0.3], C); box(L, [0, 0, -0.85], [0.03, 0.6, 0.3], C); return L; }
function draped() {   // a canopy hung up in a hedgerow tree: a slumped, folded sheet
  const L = [];
  const g = new THREE.SphereGeometry(3.4, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) * 0.4 - Math.abs(x) * 0.35 + Math.sin(z * 1.7) * 0.25); }
  g.computeVertexNormals(); part(L, g, [0.58, 0.58, 0.52]);
  return L;
}
function balloon() {   // VLA barrage balloon: fat envelope, three tail fins
  const L = [];
  const env = new THREE.SphereGeometry(4.2, 14, 10); env.scale(1, 1, 2.2); part(L, env, [0.42, 0.43, 0.42]);
  for (const a of [0, 2.1, 4.2]) { const g = new THREE.BoxGeometry(0.2, 3.6, 4.5); g.translate(0, 3.4, 0); g.rotateZ(a); g.translate(0, 0, -7.5); part(L, g, [0.38, 0.39, 0.38]); }
  return L;
}

// ---- a soft billboard system (flak puffs) and stretched streaks (tracer)
export function billboards(uniforms, n, frag, additive = false) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const P = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), D = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  P.setUsage(THREE.DynamicDrawUsage); D.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aP', P); g.setAttribute('aD', D); g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aP; attribute vec4 aD; varying vec2 vUv; varying vec4 vD; varying vec3 vW; varying float vSz;
      void main() {
        vUv = position.xy; vD = aD; vSz = aP.w;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 w = aP.xyz;
        if (aD.w > 0.5) {               // a streak along its direction aD.xyz, aP.w long, 0.6 m wide
          vec3 dir = normalize(aD.xyz); vec3 side = normalize(cross(dir, cameraPosition - w));
          w += dir * position.y * aP.w * 0.5 + side * position.x * 0.35;
        } else w += (right * position.x + up * position.y) * aP.w;
        vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `${NOISE}\n${ATMOS}\nvarying vec2 vUv; varying vec4 vD; varying vec3 vW; varying float vSz;\n${frag}`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 4;
  return { mesh, P, D, n, i: 0 };
}

export class Air44 {
  constructor(scene, uniforms, groundAt, { sceneUrl, defencesUrl, hedges, seaLevel, waterMask }) {
    Object.assign(this, { scene, groundAt, hedges, seaLevel, waterMask: waterMask || (() => 0) });
    this.group = new THREE.Group(); this.group.name = 'air44'; scene.add(this.group);
    this.mat = kitMaterial(uniforms, true);
    this.propMat = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vUv; void main() { vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
        float a = atan(p.y, p.x); float blade = 0.5 + 0.5 * cos(a * 3.0 + uTime * 9.0);
        gl_FragColor = vec4(vec3(0.05), (0.1 + 0.12 * blade) * smoothstep(1.0, 0.85, r) * smoothstep(0.05, 0.2, r)); }`,
    });
    this.types = {};
    const mk = (name, model, count) => {
      const { L, props } = model;
      const body = new THREE.InstancedMesh(merge(L), this.mat, count); body.frustumCulled = false; body.count = 0;
      const pg = []; for (const [x, y, z, r] of props) { const c = new THREE.CircleGeometry(r, 16); c.translate(x, y, z); pg.push(c); }
      const discs = new THREE.InstancedMesh(mergeDiscs(pg), this.propMat, count); discs.frustumCulled = false; discs.count = 0; discs.renderOrder = 3;
      this.group.add(body, discs); this.types[name] = { body, discs, n: 0 };
    };
    mk('c47', c47(), 40); mk('b26', b26(), 24); mk('p47', fighter('p47'), 12); mk('p51', fighter('p51'), 8); mk('fw190', fighter('fw190'), 4);
    mk('waco', wacoFly(), 6); mk('me262', me262(), 4); mk('ho229', ho229(), 2); mk('ju287', ju287(), 2);
    this.jetPts = { me262: me262().jets, ho229: ho229().jets, ju287: ju287().jets };
    // tow ropes for the gliders
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6 * 2 * 3), 3));
    this.ropes = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x2a2a26, transparent: true, opacity: 0.7 })); this.ropes.frustumCulled = false; this.ropes.visible = false;
    // paratroopers on the ground (body and two legs), their canopies, and the supply containers
    const NT = 600, im = (L, n, col = false) => { const m = new THREE.InstancedMesh(merge(L), this.mat, n); m.frustumCulled = false; m.count = 0; m.visible = false;
      if (col) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); this.group.add(m); return m; };
    this.tBody = im(trooperBody(), NT); this.tLegL = im(trooperLeg(), NT); this.tLegR = im(trooperLeg(), NT);
    this.gChutes = im(groundChute(), 420, true); this.boxes2 = im(container(), 90);
    this.troops = []; this.gch = []; this.crates = [];
    this.chutes = new THREE.InstancedMesh(merge(canopy()), this.mat, 320); this.chutes.frustumCulled = false; this.chutes.count = 0;
    this.chutes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(320 * 3).fill(1), 3);
    this.group.add(this.chutes, this.ropes); this.drops = [];
    this.puffs = billboards(uniforms, 160, /* glsl */ `void main() { float r = length(vUv); if (r > 1.0) discard;
      float n = vnoise(vUv * 2.3 + vD.x * 7.0) * 0.5 + vnoise(vUv * 5.1 - vD.x * 3.0) * 0.5;
      float a = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.6) * vD.y; vec3 c = mix(vec3(0.02), uHaze * 0.25, vD.z);
      gl_FragColor = vec4(applyHaze(c, vW), a); }`);
    this.tracers = billboards(uniforms, 700, /* glsl */ `void main() { float a = (1.0 - abs(vUv.x)) * smoothstep(1.0, 0.3, abs(vUv.y)) * vD.w; vec3 c = vec3(1.0, 0.55, 0.15) * 3.0;
      gl_FragColor = vec4(c * a, a); }`, true);
    this.group.add(this.puffs.mesh, this.tracers.mesh);
    this.puffList = []; this.tracerList = [];
    for (const s of [this.puffs, this.tracers]) for (let i = 0; i < s.n; i++) s.P.setXYZW(i, 0, -1e5, 0, 0);
    this.o = new THREE.Object3D(); this.v = new THREE.Vector3(); this.t0 = null;
    this.balloons = []; this.statics = false;
    Promise.all([fetch(sceneUrl).then((r) => r.json()), fetch(defencesUrl).then((r) => r.json())]).then(([sc, df]) => this._ground(sc, df)).catch(() => {});
  }
  // ---- things on the ground and tethered: gliders, hung-up parachutes, barrage balloons
  _ground(sc, df) {
    const geos = [], ga = this.groundAt;
    // gliders: in open fields of the landing zones (the anti-glider pole fields), well apart
    const fields = df.pole.filter((p, i) => i % 7 === 3), used = [];
    for (const [x, z] of fields) {
      if (used.length >= 16 || used.some(([ux, uz]) => Math.hypot(ux - x, uz - z) < 260)) continue;
      used.push([x, z]);
      const k = used.length, broken = k % 3 === 0, L = k % 2 ? horsa(broken) : waco(broken);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x + 12, ga(x + 12, z) - 0.6, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.02, rand(k) * 6.28, broken ? 0.12 : 0.03)), new THREE.Vector3(1, 1, 1));
      for (const g of L) { g.applyMatrix4(m); geos.push(g); }
    }
    // parachutes caught in hedgerow trees around the drop zones (from the poles' field edges)
    let k = 0;
    for (const [x, z] of df.pole) {
      if (k >= 40 || rand(x * 0.13 + z) > 0.03) continue; k++;
      const px = x + 26, pz = z + 18, L = draped();
      const m = new THREE.Matrix4().compose(new THREE.Vector3(px, ga(px, pz) + 6 + rand(x) * 4, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, rand(z) * 6.28, -0.15)), new THREE.Vector3(1, 1, 1));
      for (const g of L) { g.applyMatrix4(m); geos.push(g); }
    }
    if (geos.length) this.group.add(new THREE.Mesh(merge(geos), this.mat));
    // barrage balloons: over the beach (from the sea wall line) and over the Liberty ships
    const anchors = [];
    df.wall.forEach((p, i) => { if (i % 30 === 10) anchors.push([p[0] - 40, ga(p[0] - 40, p[1]), p[1]]); });
    for (const s of sc.ships) if (s[0] === 'liberty') anchors.push([s[1], this.seaLevel + 8, s[2]]);
    this.balloonMesh = new THREE.InstancedMesh(merge(balloon()), this.mat, anchors.length); this.balloonMesh.frustumCulled = false;
    this.balloons = anchors.map((a, i) => ({ a, h: 200 + rand(i * 3.1) * 140, ph: rand(i) * 10 }));
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(anchors.length * 6 * 10), 3));
    this.cables = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0x1c1c1c, transparent: true, opacity: 0.32 })); this.cables.frustumCulled = false;
    this.group.add(this.balloonMesh, this.cables);
    this.statics = true;
  }
  _place(type, i, p, f, bank) {   // aircraft i of a type at p flying along f, banked
    const o = this.o; o.position.copy(p); o.up.set(0, 1, 0); o.lookAt(p.x + f.x, p.y + f.y, p.z + f.z); o.rotateZ(bank); o.updateMatrix();
    const d = this.cam ? p.distanceTo(this.cam) : 1e9, cls = type === 'c47' || type === 'b26' ? 'heavy' : JETS[type] ? 'jet' : type === 'waco' ? null : 'fighter';
    if (this.radar && this.radar.length < 60) this.radar.push({ x: p.x, z: p.z, heading: Math.atan2(f.x, -f.z), side: type === 'fw190' || JETS[type] ? 'axis' : 'ally', big: cls === 'heavy' || type === 'ju287' });
    if (JETS[type] && d < 2500 && Math.random() < 0.4) for (const [jx, jy, jz] of this.jetPts[type]) { const q = new THREE.Vector3(jx, jy, jz).applyMatrix4(o.matrix); (this.onEvent || (() => {}))('jettrail', q); }
    if (!cls) { const T = this.types[type]; T.body.setMatrixAt(i, o.matrix); T.discs.setMatrixAt(i, o.matrix); T.n = Math.max(T.n, i + 1); return; }
    if (!this.near[cls] || d < this.near[cls].d) this.near[cls] = { d, x: p.x, y: p.y, z: p.z };
    const T = this.types[type]; T.body.setMatrixAt(i, o.matrix); T.discs.setMatrixAt(i, o.matrix); T.n = Math.max(T.n, i + 1);
  }
  _puff(x, y, z, size, dark) { const s = this.puffs, i = s.i = (s.i + 1) % s.n; this.puffList[i] = { x, y, z, size, t: 0, life: 7 + rand(i) * 3, dark }; }
  _tracer(p, v, life = 1.4) { const s = this.tracers, i = s.i = (s.i + 1) % s.n; this.tracerList[i] = { p: p.clone(), v: v.clone(), t: 0, life }; }
  // the battle follows the flock: transports, bombers and fighters are sent across its path
  // (focus: a point ~600 m ahead of the flock on the route, the route's direction there, its height)
  // as the flight begins: a box of Marauders low along the coast ahead, laying sticks on the dunes
  // (they come in from over the sea, low enough to be seen ahead of the flock, cross the coast and
  // lay their sticks along the dunes and the causeway exits; a second box follows ~25 s later)
  opening(F, again = true) {
    if (again) { this.flyT0 = this.t || 0; this.nextPass = 0; }
    this.boxes = this.boxes || [];
    const rf = new THREE.Vector3(F.tx, 0, F.tz).normalize(), side = new THREE.Vector3(-rf.z, 0, rf.x);
    const P0 = new THREE.Vector3(F.x, 0, F.z).addScaledVector(rf, again ? 900 : 1300);
    let sg = 0;
    for (const k of [1, -1]) if (!sg && this.waterMask(P0.x + side.x * k * 1700, P0.z + side.z * k * 1700) === 1) sg = k;
    sg = sg || (rand((this.t || 0) + 0.3) < 0.5 ? 1 : -1);
    const f = side.clone().multiplyScalar(-sg).addScaledVector(rf, 0.35).normalize();       // from the sea side, slanting inland
    const alt = Math.max(200, (this.groundAt(P0.x, P0.z) || 0) + 230, F.y + 110);
    const start = P0.clone().addScaledVector(f, -1900).setY(alt);
    this.boxes.push({ start, f, born: null, windows: [1100, 3600], every: 2.6, next: [], id: (this.boxId = (this.boxId || 0) + 1), done: new Set() });
    this.lastBox = this.t || 0;
    this.openAgain = again ? (this.t || 0) + 25 : 0;
  }
  // called in by the player: 'glider' (C-47s towing Wacos), 'para' (a C-47 serial dropping ahead),
  // 'fighters', 'bombers', 'secret' (one of the German jets)
  call(kind) {
    const F = this.lastF; if (!F || !F.AT) return false;
    if (kind === 'glider') this._pass('glider', F);
    else if (kind === 'fighters') this._pass(Math.random() < 0.5 ? 'fHead' : 'fBehind', F);
    else if (kind === 'bombers') this._pass(Math.random() < 0.5 ? 'bHead' : 'bBehind', F);
    else if (kind === 'secret') return this.secret(F);
    else if (kind === 'para') { this._serial(F, true); }
    return true;
  }
  // one of the flight's planned passes (programme.js)
  send(kind) { const F = this.lastF; if (!F || !F.AT) return false; if (kind === 'para') this._serial(F, true); else if (['me262', 'ho229', 'ju287'].includes(kind)) this.secret(F, kind); else this._pass(kind, F); return true; }
  secret(F, which) {
    const k = which || ['me262', 'me262', 'ho229', 'ju287'][Math.floor(Math.random() * 4)], on = Math.random() < 0.6;
    this._pass(k + (on ? 'Head' : ''), F);
    (this.onEvent || (() => {}))('rare', { me262: 'Messerschmitt Me 262 jets', ho229: 'Horten Ho 229 flying wing', ju287: 'Junkers Ju 287 jet bomber' }[k]);
    return k;
  }
  // a point on the route at distance s (carried on straight beyond either end)
  _routeAt(F, s) {
    const L = F.L, c = Math.max(0, Math.min(L, s)), r = F.AT(c);
    return c === s ? r : { x: r.x + r.tx * (s - c), z: r.z + r.tz * (s - c), tx: r.tx, tz: r.tz };
  }
  _pass(kind, F) {
    const head = kind[0] === 'b' ? 'b' : kind[0] === 'f' ? 'f' : kind.replace('Head', ''), on = kind.endsWith('Head');
    // head-on: start ~3 km ahead along the route coming back down it; overtaking: start behind
    const P = { born: this.t, dir: on ? -1 : 1, alt: F.y + (head === 'b' ? 44 : head === 'f' ? 22 : 38), members: [] };
    // flying free, away from the route: the pass runs along the flock's own heading instead
    const r0 = F.AT(Math.max(0, Math.min(F.L, F.s)));
    if (Math.hypot(r0.x - F.bx, r0.z - F.bz) > 400 && this.bh) P.line = { x: F.bx, z: F.bz, tx: this.bh.x, tz: this.bh.z, s: F.s };
    const mm = (type, lat, back, up, o = {}) => P.members.push({ type, lat, back, up, ph: Math.random() * 6, wf: o.wf || 0.5, weave: o.weave || 0, guns: o.guns, roll: o.roll, tow: o.tow });
    if (head === 'glider') {   // C-47s towing Waco gliders on long ropes, overtaking low and slow
      P.dir = 1; P.speed = 60; P.s0 = F.s - 650; P.alt = F.y + 40;
      for (let k = 0; k < 3; k++) { const lat = (k - 1) * 70, back = k * 70; mm('c47', lat, back, k * 6); mm('waco', lat, back + 72, k * 6 - 6, { tow: 1 }); }
    } else if (head === 'me262') {   // a pair of Me 262s, very fast: there and gone
      P.speed = 215; P.s0 = F.s + (on ? 4200 : -1200); P.alt = F.y + 30;
      mm('me262', 18, 0, 0, { roll: 1 }); mm('me262', -30, 45, 8);
    } else if (head === 'ho229') {   // the Horten flying wing, alone
      P.speed = 200; P.s0 = F.s + (on ? 4200 : -1100); P.alt = F.y + 26;
      mm('ho229', 14, 0, 0, { weave: 10, wf: 0.4 });
    } else if (head === 'ju287') {   // the forward-swept Ju 287 with two Me 262s riding escort
      P.speed = 150; P.s0 = F.s + (on ? 3800 : -1000); P.alt = F.y + 48;
      mm('ju287', 20, 0, 0); mm('me262', -40, 40, 14); mm('me262', 80, 60, 20);
    } else if (head === 'b') {
      P.speed = on ? 85 : 88; P.s0 = F.s + (on ? 3300 : -700);
      mm('b26', 16, 0, 0); mm('b26', -24, 30, 8); mm('b26', 52, 32, -6);
      if (!on) { mm('b26', -10, 110, 22); mm('b26', -46, 140, 28); mm('b26', 26, 142, 16); }
    } else if (on) {           // four Thunderbolts in finger-four, low and fast, straight down the route
      P.speed = 130; P.s0 = F.s + 3500;
      mm('p47', 14, 0, 0, { roll: 1 }); mm('p47', -22, 25, -4); mm('p47', 46, 30, 5); mm('p47', 76, 55, 8);
    } else {                   // an Fw 190 jinking, two Mustangs on its tail, overtaking the flock just above it
      P.speed = 125; P.s0 = F.s - 900;
      mm('fw190', 10, 0, 0, { weave: 28, wf: 0.9, roll: 1 }); mm('p51', -6, 90, 6, { weave: 22, wf: 0.9, guns: 1 }); mm('p51', 30, 150, 14, { weave: 18, wf: 0.8, guns: 1 });
    }
    P.life = (4200 + 3300) / P.speed;
    this.passes = this.passes || []; this.passes.push(P);
  }
  _box(F, back, opening = false) {
    const f = new THREE.Vector3(F.tx, 0, F.tz).normalize(), side = new THREE.Vector3(-f.z, 0, f.x), sgn = rand((this.t || 0) * 3.1) < 0.5 ? -1 : 1;
    const lat = sgn * (620 + rand((this.t || 0) + 7) * 250), alt = Math.max(480, F.y + 380);
    const start = new THREE.Vector3(F.x, alt, F.z).addScaledVector(f, back - 600).addScaledVector(side, lat);
    const fall = 88 * Math.sqrt(2 * Math.max(200, alt - (F.y - 60)) / 9.8);
    this.boxes.push({ start, f, born: this.t, release: (600 - back + (opening ? 1300 : 1500) - fall), id: (this.boxId = (this.boxId || 0) + 1), done: new Set() });
  }
  _serial(F, close = false) {
    const rf = new THREE.Vector3(F.tx, 0, F.tz).normalize(), a = (rand((this.t || 0) * 1.7) - 0.5) * 1.0 + (rand((this.t || 0) + 3) < 0.5 ? Math.PI / 2 : -Math.PI / 2);
    const f = rf.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a), cross = new THREE.Vector3(F.x, 0, F.z).addScaledVector(rf, close ? 300 : 700);
    const alt = close ? Math.max(170, F.y + 70) : Math.max(260, F.y + 140 + rand(this.t || 0) * 80);
    // a called serial comes in close: 2.4 km out, jumping over the 1.2 km either side of the flock's path
    this.serials.push({ start: cross.clone().addScaledVector(f, close ? -2400 : -6000).setY(alt), f, born: this.t, id: (this.serId = (this.serId || 0) + 1), win: close ? [1300, 3600] : [5300, 7400] });
  }
  update(t, dt, cam, F) {
    if (dt <= 0 || dt > 0.25) dt = 0.016;
    this.t = t;
    for (const k in this.types) this.types[k].n = 0;
    this.cam = cam; this.near = { heavy: null, fighter: null, jet: null }; this.radar = []; this.lastF = F;
    const ev = this.onEvent || (() => {});
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    F = F || { x: cam.x, y: cam.y, z: cam.z, tx: 1, tz: 0 };
    this.serials = this.serials || []; this.boxes = this.boxes || [];
    if (this.lastSer === undefined) { this.lastSer = t - 60; this.lastBox = t - 20; }
    if (t - this.lastSer > 70 && this.serials.length < 4) { this._serial(F); this.lastSer = t; }
    if (t - this.lastBox > 55 && this.boxes.length < 2) { this._box(F, -2600); this.lastBox = t; }
    // ---- C-47 serials crossing the flock's path ahead, dropping paratroopers and bundles as they pass
    let c = 0;
    for (const S of this.serials) {
      const age = t - S.born, along = age * 62;
      if (along > 12500) { S.dead = true; continue; }
      const lead = S.start.clone().addScaledVector(S.f, along), side = V(-S.f.z, 0, S.f.x);
      for (let v = 0; v < 9 && c < 36; v++) {
        const vic = Math.floor(v / 3), pos = v % 3, back = vic * 120 + (pos ? 35 : 0), lat = (vic - 1) * 70 + (pos === 1 ? -40 : pos === 2 ? 40 : 0);
        const p = lead.clone().addScaledVector(S.f, -back).addScaledVector(side, lat); p.y += Math.sin(t * 0.4 + v) * 2 - vic * 15;
        this._place('c47', c++, p, S.f, Math.sin(t * 0.3 + v) * 0.03);
        const sAlong = along - back;
        if (sAlong > S.win[0] && sAlong < S.win[1] && rand(S.id * 9 + v) < 0.85 && Math.random() < dt * 1.6) this._drop(p, S.f, rand(v + S.id) < 0.25);
        // light flak rising toward the transports (only while they are in sight)
        if (sAlong > 4500 && sAlong < 8000 && p.distanceTo(cam) < 3000 && Math.random() < dt * 0.25) {
          const a = Math.random() * 6.28, r = 1200 + Math.random() * 800, gx = p.x + Math.cos(a) * r, gz = p.z + Math.sin(a) * r;
          const dc = Math.hypot(gx - cam.x, gz - cam.z);
          if (dc > 450 && dc < 1800) {
            const g = V(gx, this.groundAt(gx, gz) + 2, gz), aim = p.clone().addScaledVector(S.f, 50 + (Math.random() - 0.6) * 160); aim.y += (Math.random() - 0.5) * 80;
            const dir = aim.clone().sub(g).normalize(); ev('lightflak', g);
            for (let k = 0; k < 4; k++) this._tracer(g.clone().addScaledVector(dir, k * 8), dir.clone().multiplyScalar(620), 1.7);
          }
        }
      }
    }
    this.serials = this.serials.filter((S) => !S.dead);
    // ---- B-26 boxes overtaking the flock, laying bomb sticks on the ground beside its path
    let b = 0;
    if (this.openAgain && t > this.openAgain && F) { this.openAgain = 0; this.opening(F, false); }
    for (const B of this.boxes) {
      if (B.born == null) B.born = t;
      const along = (t - B.born) * 88;
      if (along > 11000) { B.dead = true; continue; }
      const lead = B.start.clone().addScaledVector(B.f, along), side = V(-B.f.z, 0, B.f.x);
      for (let v = 0; v < 6 && b < 12; v++) {
        const p = lead.clone().addScaledVector(B.f, -(v >> 1) * 45).addScaledVector(side, (v & 1 ? 30 : -30) + (v >> 1) * 8); p.y -= (v >> 1) * 20;
        this._place('b26', b++, p, B.f, 0);
        const a2 = along - (v >> 1) * 45;
        if (B.windows) { if (a2 > B.windows[0] && a2 < B.windows[1] && t >= (B.next[v] || 0)) { B.next[v] = t + B.every * 1.8 + Math.random(); ev('bombs', { p: p.clone(), v: B.f.clone().multiplyScalar(88), n: 3 }); } }
        else if (a2 > B.release && !B.done.has(v)) { B.done.add(v); ev('bombs', { p: p.clone(), v: B.f.clone().multiplyScalar(88) }); }
      }
      if (lead.distanceTo(cam) < 4000 && Math.random() < dt * 1.2) {
        const q = lead.clone().addScaledVector(B.f, 60 + Math.random() * 250).add(V((Math.random() - 0.5) * 300, (Math.random() - 0.5) * 160, (Math.random() - 0.5) * 300));
        this._puff(q.x, q.y, q.z, 7, 1); ev('flak', q);
      }
    }
    this.boxes = this.boxes.filter((B) => !B.dead);
    // the fighters' area follows the flock smoothly
    const fs = this.fc || (this.fc = V(F.x, F.y, F.z));
    fs.x += (F.x - fs.x) * Math.min(1, dt * 0.25); fs.z += (F.z - fs.z) * Math.min(1, dt * 0.25); fs.y += (F.y - fs.y) * Math.min(1, dt * 0.25);
    const rside = V(-F.tz, 0, F.tx);
    // ---- a flight of four P-47s circling over the flock's path
    for (let v = 0; v < 4; v++) {
      const R = 1100, w = 95 / R, a = t * w - v * 0.07, cx = fs.x + rside.x * 700, cz = fs.z + rside.z * 700;
      const p = V(cx + Math.cos(a) * (R + (v & 1) * 40), Math.max(420, fs.y + 320) + v * 10, cz + Math.sin(a) * (R + (v & 1) * 40)), f = V(-Math.sin(a), 0, Math.cos(a));
      this._place('p47', v, p, f, -0.5);
    }
    // ---- the dogfight right by the flock's route: two P-51s chasing an Fw 190; the German always gets away
    const path = (tt) => { const w = 2 * Math.PI / 26, c0 = V(fs.x + F.tx * 250 - rside.x * 200, Math.max(220, fs.y + 110), fs.z + F.tz * 250 - rside.z * 200);
      return c0.add(V(Math.cos(w * tt) * 340 + Math.cos(3 * w * tt + 1) * 90, Math.sin(2 * w * tt) * 60, Math.sin(w * tt) * 270 + Math.sin(2 * w * tt + 2) * 70)); };
    const fly = (type, i, tt) => { const p = path(tt), q = path(tt + 0.25), r = path(tt + 0.5); const f = q.clone().sub(p).normalize(), f2 = r.clone().sub(q).normalize();
      const turn = f.x * f2.z - f.z * f2.x; this._place(type, i, p, f, -Math.max(-1.2, Math.min(1.2, turn * 60))); return { p, f }; };
    fly('fw190', 0, t);
    const ch = [fly('p51', 0, t - 1.3), fly('p51', 1, t - 2.9)];
    ch.forEach((cc, k) => { const ph = (t + k * 1.7) % 4.5; if (ph < dt * 1.01) ev('mg', cc.p); if (ph < 1.1 && rand(Math.floor(t * 14) + k) < 0.6 && cc.p.distanceTo(cam) < 900) {
      const nose = cc.p.clone().addScaledVector(cc.f, 6); const side = V(-cc.f.z, 0, cc.f.x);
      this._tracer(nose.clone().addScaledVector(side, 2.5), cc.f.clone().multiplyScalar(880), 1.1); this._tracer(nose.clone().addScaledVector(side, -2.5), cc.f.clone().multiplyScalar(880), 1.1); } });
    // ---- close passes: bombers and fighters coming straight at the flock, or overtaking it, low
    // overhead, so they are seen big and clear (they follow the route, so they meet the flock)
    if (F.bx !== undefined) {                                                  // the flock's heading, smoothed
      if (this.pb) { const dx = F.bx - this.pb.x, dz = F.bz - this.pb.z, L = Math.hypot(dx, dz);
        if (L > 0.05) { this.bh = this.bh || V(dx / L, 0, dz / L); this.bh.x += (dx / L - this.bh.x) * Math.min(1, dt); this.bh.z += (dz / L - this.bh.z) * Math.min(1, dt); this.bh.normalize(); } }
      this.pb = { x: F.bx, z: F.bz };
    }
    if (this.flyT0 != null && F.AT && !this.planned) {
      const since = t - this.flyT0, plan = [[38, 'bHead'], [72, 'fBehind'], [108, 'bBehind'], [140, 'fHead']];
      this.nextPass = this.nextPass || 0;
      const [due, kind] = plan[this.nextPass % plan.length], cyc = Math.floor(this.nextPass / plan.length) * 150;
      if (since > due + cyc) { this.nextPass++; this._pass(kind, F); }
    }
    this.passes = (this.passes || []).filter((P) => t - P.born < P.life);
    for (const P of this.passes) {
      const el = t - P.born;
      for (const m of P.members) {
        const s = P.s0 + P.dir * P.speed * el - P.dir * m.back, sw = Math.sin(el * m.wf + m.ph) * m.weave;
        const r = P.line ? { x: P.line.x + P.line.tx * (s - P.line.s), z: P.line.z + P.line.tz * (s - P.line.s), tx: P.line.tx, tz: P.line.tz } : this._routeAt(F, s), side = V(-r.tz, 0, r.tx);
        const p = V(r.x, 0, r.z).addScaledVector(side, m.lat + sw);
        const live = F.y + m.up * 0.6;                                         // stays above the flock if it climbs
        p.y = Math.max(P.alt + m.up, live, this.groundAt(p.x, p.z) + 45) + Math.sin(el * 0.7 + m.ph) * 1.5;
        const f = V(r.tx * P.dir, 0, r.tz * P.dir), bank = -Math.cos(el * m.wf + m.ph) * m.weave * m.wf * 0.04 * P.dir;
        const T = this.types[m.type]; this._place(m.type, T.n, p, f, bank + (m.roll ? Math.sin(el * 0.9) * 0.25 : 0));
        m.p = p; m.f = f;
        if (m.type === 'b26' && !m.dropped) {
          const rel = ((p.x - F.bx) * f.x + (p.z - F.bz) * f.z) * P.dir;          // how far ahead of the flock
          if ((P.dir < 0 && rel < 1750 && rel > 1150) || (P.dir > 0 && rel > 380 && rel < 1500)) {
            if (t >= (m.nextDrop || 0)) { m.nextDrop = t + 0.9 + Math.random() * 0.6; m.sticks = (m.sticks || 0) + 1; if (m.sticks >= 4) m.dropped = true;
              ev('bombs', { p: p.clone().add(V(0, -2, 0)), v: f.clone().multiplyScalar(P.speed), n: 2 }); }
          }
        }
        // the chasers fire only once they are past the flock, away from it
        if (m.guns && Math.random() < dt * 2.2) {
          const ahead = (p.x - F.bx) * f.x + (p.z - F.bz) * f.z;
          if (ahead > 180) { const nose = p.clone().addScaledVector(f, 6); for (const sg of [-1, 1]) this._tracer(nose.clone().addScaledVector(side, sg * 2.5), f.clone().multiplyScalar(880), 1.0); if (Math.random() < 0.3) ev('mg', p); }
        }
      }
    }
    // the gliders' tow ropes: from the tug's tail to the glider's nose
    { const rp = this.ropes.geometry.attributes.position; let r = 0;
      for (const P of this.passes) P.members.forEach((m, k) => { if (!m.tow || r >= 6) return; const tug = P.members[k - 1]; if (!tug || !tug.p || !m.p) return;
        const a = tug.p.clone().addScaledVector(tug.f, -9.5), b = m.p.clone().addScaledVector(m.f, 4.5);
        rp.setXYZ(r * 2, a.x, a.y, a.z); rp.setXYZ(r * 2 + 1, b.x, b.y + 0.5, b.z); r++; });
      this.ropes.geometry.setDrawRange(0, r * 2); this.ropes.visible = r > 0; rp.needsUpdate = true; }
    // ---- now and then, a glimpse of the Luftwaffe's secret jets
    if (this.flyT0 != null && F.AT && !this.planned) {
      if (this.rareAt === undefined) this.rareAt = t + 120 + Math.random() * 120;
      if (t > this.rareAt) { this.rareAt = t + 160 + Math.random() * 200; if (Math.random() < 0.55) this.secret(F); }
    }
    for (const k in this.types) { const T = this.types[k]; T.body.count = T.discs.count = T.n; T.body.visible = T.discs.visible = T.n > 0; T.body.instanceMatrix.needsUpdate = T.discs.instanceMatrix.needsUpdate = true; }
    this._updateDrops(t, dt); this._updateFx(dt);
    // balloons ride their cables, swaying in the wind
    if (this.statics && this.balloons.length) {
      const pos = this.cables.geometry.attributes.position;
      this.balloons.forEach((B, i) => {
        const [ax, ay, az] = B.a, x = ax + 25 + Math.sin(t * 0.07 + B.ph) * 12, y = ay + B.h + Math.sin(t * 0.11 + B.ph) * 4, z = az + Math.cos(t * 0.05 + B.ph) * 10;
        this.o.position.set(x, y, z); this.o.rotation.set(Math.sin(t * 0.13 + B.ph) * 0.05, -1.6 + Math.sin(t * 0.04 + B.ph) * 0.2, 0); this.o.updateMatrix(); this.balloonMesh.setMatrixAt(i, this.o.matrix);
        // the cable: a thin steel line bowing out downwind
        for (let k = 0; k < 10; k++) for (const [j, u] of [[0, k / 10], [1, (k + 1) / 10]]) {
          const bow = Math.sin(Math.PI * u) * B.h * 0.08;
          pos.setXYZ(i * 20 + k * 2 + j, ax + (x - ax) * u + bow, ay + (y - 4 - ay) * u, az + (z - az) * u + bow * 0.3);
        }
      });
      this.balloonMesh.instanceMatrix.needsUpdate = true; pos.needsUpdate = true;
    }
  }
  _drop(p, f, bundle) {
    // only over land: where it would come down (carried ~40 m on, then drifting east) must be dry
    const lx = p.x + f.x * 40 + 120, lz = p.z + f.z * 40 + 30;
    if (this.waterMask(p.x, p.z) || this.waterMask(lx, lz) || this.waterMask((p.x + lx) / 2, (p.z + lz) / 2)) return;
    const i = this.drops.length < 320 ? this.drops.length : (this._di = ((this._di || 0) + 1) % 320);
    this.drops[i] = { x: p.x - f.x * 6, y: p.y - 2, z: p.z - f.z * 6, vx: f.x * 30, vz: f.z * 30, t: 0, ph: Math.random() * 6, land: 0, bundle,
      col: bundle ? [[1.4, 0.4, 0.3], [1.3, 1.1, 0.3], [0.5, 0.7, 1.4]][Math.floor(Math.random() * 3)] : Math.random() < 0.6 ? [0.55, 0.55, 0.4] : [1.15, 1.15, 1.1] };
  }
  _updateDrops(t, dt) {
    const o = this.o, ch = this.chutes;
    this.drops.forEach((d, i) => {
      d.t += dt;
      const open = Math.min(1, Math.max(0, (d.t - 1.2) / 1.5)), sz = d.bundle ? 0.62 : 1;      // cargo chutes are smaller
      d.vx *= 1 - dt * 0.6; d.vz *= 1 - dt * 0.6;
      d.x += (d.vx + 2.5 * open) * dt; d.z += d.vz * dt;
      const g = this.groundAt(d.x, d.z);
      if (d.y > g + 0.5) d.y -= (open > 0.5 ? (d.bundle ? 7 : 5.5) : 25) * dt;
      else if (!d.land) { d.land = 1e-3; if (!this.waterMask(d.x, d.z)) this._landed(d, g); }
      if (d.land) d.land += dt;
      const s = d.land ? Math.max(0.001, 1 - d.land / 1.2) : 1;                                   // the canopy collapses onto the grass
      o.position.set(d.x, Math.max(d.y, g + 0.5) + 7 * open * sz, d.z); o.rotation.set(Math.sin(t * 1.1 + d.ph) * 0.12, d.ph, Math.cos(t * 0.9 + d.ph) * 0.12);
      const k = Math.max(0.05, open) * sz * s; o.scale.set(k, k * (d.land ? s : 1), k); o.updateMatrix();
      ch.setMatrixAt(i, o.matrix); ch.instanceColor.setXYZ(i, ...d.col);
      if (d.land > 1.2) d.t = -1e9;
    });
    this.drops = this.drops.filter((d) => d.t > -1e8);   // (slots after a removal are rewritten next frame)
    ch.count = this.drops.length; ch.visible = ch.count > 0; ch.instanceMatrix.needsUpdate = true; ch.instanceColor.needsUpdate = true;
    this._updateTroops(t, dt);
  }
  // a jumper or a bundle reaches the ground: the canopy lies on the grass; a jumper gets up and
  // makes for his stick's rally point, then the stick works forward toward Carentan, hedge by hedge
  _landed(d, g) {
    const now = this.t;
    this.gch.push({ x: d.x + 2.5, y: g, z: d.z + 0.8, r: d.ph, col: d.col, born: now });
    if (this.gch.length > 420) this.gch.shift();
    if (d.bundle) { this.crates.push({ x: d.x, y: g, z: d.z, r: d.ph, born: now }); if (this.crates.length > 90) this.crates.shift(); return; }
    // rally points: one per 300 m cell of the drop zone, a little toward the objective
    const cx = Math.floor(d.x / 300), cz = Math.floor(d.z / 300), key = cx + ',' + cz;
    this.rally = this.rally || new Map();
    if (!this.rally.has(key)) {
      const ox = -2500 - d.x, oz = 4400 - d.z, L = Math.hypot(ox, oz) || 1;
      this.rally.set(key, { x: (cx + 0.5) * 300 + ox / L * 90, z: (cz + 0.5) * 300 + oz / L * 90, dx: ox / L, dz: oz / L });
    }
    const R = this.rally.get(key);
    this.troops.push({ x: d.x, z: d.z, h: d.ph, st: 0, wait: 3 + Math.random() * 4, R, tx: R.x + (Math.random() - 0.5) * 30, tz: R.z + (Math.random() - 0.5) * 30, sp: 2.4 + Math.random() * 1.4, ph: Math.random() * 6, born: now });
    if (this.troops.length > 600) this.troops.shift();
  }
  // a soldier put down by the battle elsewhere (off a landing craft): runs to (rx, rz), then bounds on along (dx, dz)
  addTroop(x, z, rx, rz, dx, dz) {
    this.troops.push({ x, z, h: Math.atan2(rx - x, rz - z), st: 1, wait: 0, R: { x: rx, z: rz, dx, dz }, tx: rx, tz: rz, sp: 2.6 + Math.random() * 1.6, ph: Math.random() * 6, born: this.t || 0 });
    if (this.troops.length > 600) this.troops.shift();
  }
  _updateTroops(t, dt) {
    const o = this.o, ga = this.groundAt, cam = this.cam, ev = this.onEvent || (() => {});
    const B = this.tBody, LL = this.tLegL, LR = this.tLegR;
    let n = 0;
    for (const q of this.troops) {
      q.wait -= dt;
      let moving = false;
      if (q.st === 0 && q.wait <= 0) q.st = 1;                                // out of the harness: off to the rally point
      if (q.st === 1) {
        const dx = q.tx - q.x, dz = q.tz - q.z, L = Math.hypot(dx, dz);
        if (L < 3) { q.st = 2; q.wait = 12 + Math.random() * 25; }
        else {
          const nx = q.x + dx / L * q.sp * dt, nz = q.z + dz / L * q.sp * dt;
          if (this.waterMask(nx, nz)) { q.st = 2; q.wait = 8 + Math.random() * 10; }
          else { q.x = nx; q.z = nz; q.h = Math.atan2(dx, dz); moving = true; }
        }
      } else if (q.st === 2) {                                                 // down behind the hedge, firing now and then
        if (Math.random() < dt * 0.3) { const fx = q.x + Math.sin(q.h) * 0.8, fz = q.z + Math.cos(q.h) * 0.8;
          ev('rifle', { x: fx, y: ga(q.x, q.z) + 0.9, z: fz, near: Math.hypot(q.x - cam.x, q.z - cam.z) < 500 }); }
        if (q.wait <= 0) {                                                     // the next bound forward
          const a = (Math.random() - 0.5) * 0.9, c = Math.cos(a), s = Math.sin(a), dx = q.R.dx * c - q.R.dz * s, dz = q.R.dx * s + q.R.dz * c, step = 60 + Math.random() * 80;
          q.tx = q.x + dx * step; q.tz = q.z + dz * step; q.st = 1; q.h = Math.atan2(dx, dz);
        }
      }
      if (Math.hypot(q.x - cam.x, q.z - cam.z) > 2200) continue;
      const y = ga(q.x, q.z), kneel = q.st !== 1, sw = moving ? Math.sin(t * q.sp * 3.1 + q.ph) * 0.65 : 0;
      o.rotation.order = 'XYZ';
      o.position.set(q.x, y + (kneel ? -0.42 : Math.abs(sw) * 0.05), q.z); o.rotation.set(0, q.h, 0); o.scale.set(1.1, 1.1, 1.1); o.updateMatrix();
      B.setMatrixAt(n, o.matrix);
      o.rotation.order = 'YXZ';
      for (const [M, sgn] of [[LL, 1], [LR, -1]]) {
        o.position.set(q.x + Math.cos(q.h) * 0.11 * sgn, y + (kneel ? 0.62 : 1.04), q.z - Math.sin(q.h) * 0.11 * sgn);
        o.rotation.set(kneel ? (sgn > 0 ? -0.75 : 1.25) : sw * sgn, q.h, 0); o.updateMatrix(); M.setMatrixAt(n, o.matrix);
      }
      o.rotation.order = 'XYZ';
      n++;
    }
    for (const M of [B, LL, LR]) { M.count = n; M.visible = n > 0; M.instanceMatrix.needsUpdate = true; }
    // canopies on the grass and containers (they go after a few minutes, when nobody is near)
    const keep = (a, life) => a.filter((c) => t - c.born < life || Math.hypot(c.x - cam.x, c.z - cam.z) < 900);
    this.gch = keep(this.gch, 300); this.crates = keep(this.crates, 300);
    o.scale.set(1, 1, 1);
    this.gch.forEach((c, i) => { o.position.set(c.x, c.y, c.z); o.rotation.set(0, c.r, 0); o.updateMatrix(); this.gChutes.setMatrixAt(i, o.matrix); this.gChutes.instanceColor.setXYZ(i, c.col[0] * 0.9, c.col[1] * 0.9, c.col[2] * 0.9); });
    this.crates.forEach((c, i) => { o.position.set(c.x, c.y, c.z); o.rotation.set(0.05, c.r, 0.08); o.updateMatrix(); this.boxes2.setMatrixAt(i, o.matrix); });
    for (const [M, a] of [[this.gChutes, this.gch], [this.boxes2, this.crates]]) { M.count = a.length; M.visible = a.length > 0; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true; }
    this.troops = this.troops.filter((q) => t - q.born < 420 || Math.hypot(q.x - cam.x, q.z - cam.z) < 1500);
  }
  _updateFx(dt) {
    const P = this.puffs, T = this.tracers;
    for (let i = 0; i < P.n; i++) {
      const q = this.puffList[i];
      if (!q || q.t > q.life) { P.P.setXYZW(i, 0, -1e5, 0, 0); continue; }
      q.t += dt; const k = q.t / q.life;
      P.P.setXYZW(i, q.x, q.y + q.t * 1.5, q.z, q.size * (0.4 + 2.4 * Math.sqrt(k)));
      P.D.setXYZW(i, (i * 0.37) % 1, (k < 0.05 ? k / 0.05 : 1 - k) * 0.85, k, 0);
      if (q.t < 0.15) P.D.setY(i, 1.5);
    }
    for (let i = 0; i < T.n; i++) {
      const q = this.tracerList[i];
      if (!q || q.t > q.life) { T.P.setXYZW(i, 0, -1e5, 0, 0); continue; }
      q.t += dt; q.p.addScaledVector(q.v, dt); q.v.y -= 9.8 * dt * 0.3;
      T.P.setXYZW(i, q.p.x, q.p.y, q.p.z, 14); T.D.setXYZW(i, q.v.x, q.v.y, q.v.z, 1);
    }
    P.P.needsUpdate = P.D.needsUpdate = T.P.needsUpdate = T.D.needsUpdate = true;
  }
}
function mergeDiscs(list) {
  let n = 0; for (const g of list) n += g.index ? g.index.count : g.attributes.position.count;
  const P = [], U = [];
  for (const g of list) { const ng = g.index ? g.toNonIndexed() : g; P.push(...ng.attributes.position.array); U.push(...ng.attributes.uv.array); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  void n; return geo;
}
