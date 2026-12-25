// Stage 3 of the Normandy map (data/<map>/scene.json, see tools/normandy_scene.py): the towns and
// villages (IGN footprints; many of Carentan's houses roofless shells), the churches of Carentan and
// Sainte-Marie-du-Mont, Bailey bridges on the N13 causeway, American columns and burnt-out German
// armour along the roads, landed tanks at Utah, the invasion fleet offshore, and landing craft
// shuttling between the ships and the beach. All code-built from simple parts (kit.js).
// Static pieces are merged per 2 km block (one draw call each); ships and craft are instanced.
import * as THREE from 'three';
import { part, merge, beam, log, box, cyl, ellip, prism, hull, kitMaterial, instances, BURNT, DEAD_N } from './kit.js';

// ---- colours (linear); the 4th entry is the surface kind (kit.js): 2 armour, 3 ship's side, 4 glass, 5 canvas/wood
const OD = [0.115, 0.11, 0.06, 2], OD2 = [0.085, 0.08, 0.045, 2], TRACK = [0.05, 0.045, 0.04, 2], RUBBER = [0.03, 0.03, 0.03, 0];
const WHITE = [0.6, 0.6, 0.58, 0], GER = [0.2, 0.17, 0.1, 2], GER2 = [0.14, 0.12, 0.08, 2], GERG = [0.09, 0.1, 0.06, 2], CANVAS = [0.15, 0.14, 0.09, 5];
const NAVY = [0.075, 0.09, 0.11], HAZE = [0.17, 0.18, 0.19, 0], HAZE2 = [0.13, 0.14, 0.15, 0], DECK = [0.12, 0.11, 0.09], RUST = [0.12, 0.07, 0.045];
const GLASS = [0.03, 0.035, 0.04, 4], STEEL = [0.06, 0.06, 0.06, 2], WOOD = [0.14, 0.1, 0.06, 5];
const STONE = [[0.33, 0.3, 0.25], [0.3, 0.28, 0.24], [0.36, 0.33, 0.27], [0.27, 0.26, 0.23]], SLATE = [0.1, 0.105, 0.12], SOOT = [0.05, 0.045, 0.04];
const RUBBLE = [0.24, 0.22, 0.19];

// ---- vehicles (local +z forward, ground at y = 0)
// a tyre with its hub, axle across x
function tyre(L, x, y, z, r, w, hub = OD2) { cyl(L, [x, y, z], r, r, w, RUBBER, 12, 0, Math.PI / 2); cyl(L, [x + Math.sign(x) * (w / 2 + 0.01), y, z], r * 0.55, r * 0.55, 0.04, hub, 10, 0, Math.PI / 2); }
function wheels(L, xs, zs, r, w) { for (const x of xs) for (const z of zs) tyre(L, x, r, z, r, w); }
// a track run: the belt (top and bottom runs, wrapped ends), road wheels, sprocket at the front, idler behind, return rollers
function running(L, x, len, h, nWheels, rw, col = OD2, bogies = false) {
  const w = 0.42, z0 = -len / 2, z1 = len / 2;
  box(L, [x, 0.08, 0], [w, 0.12, len - 0.9], TRACK); box(L, [x, h - 0.06, 0], [w, 0.1, len - 0.5], TRACK);
  for (const [z, s] of [[z1 - 0.35, 1], [z0 + 0.35, -1]]) { box(L, [x, h * 0.55, z + s * 0.08], [w, 0.12, 0.5], TRACK, 0, s * 0.9); box(L, [x, h * 0.25, z - s * 0.12], [w, 0.12, 0.45], TRACK, 0, -s * 0.8); }
  cyl(L, [x, h * 0.62, z1 - 0.35], 0.33, 0.33, w + 0.04, col, 12, 0, Math.PI / 2);      // sprocket
  cyl(L, [x, h * 0.5, z0 + 0.35], 0.28, 0.28, w, col, 12, 0, Math.PI / 2);             // idler
  for (let i = 0; i < nWheels; i++) { const z = z0 + 0.85 + i * (len - 1.7) / Math.max(1, nWheels - 1); cyl(L, [x, rw + 0.04, z], rw, rw, w * 0.8, col, 12, 0, Math.PI / 2); cyl(L, [x + Math.sign(x) * w * 0.42, rw + 0.04, z], rw * 0.4, rw * 0.4, 0.04, RUBBER, 8, 0, Math.PI / 2); }
  if (bogies) for (let i = 0; i < nWheels; i += 2) { const z = z0 + 0.85 + (i + 0.5) * (len - 1.7) / Math.max(1, nWheels - 1); box(L, [x - Math.sign(x) * 0.05, rw + 0.32, z], [0.25, 0.45, 0.55], col); }
  for (let i = 0; i < 3; i++) cyl(L, [x, h - 0.2, z0 + 1.3 + i * (len - 2.6) / 2], 0.1, 0.1, w * 0.6, col, 8, 0, Math.PI / 2);   // return rollers
}
function sherman(wreck, dd = false) {   // M4 Sherman: cast rounded turret, sloped glacis, VVSS bogies, 75 mm gun
  const L = [];
  for (const s of [-1, 1]) running(L, s * 1.07, 5.9, 0.95, 6, 0.3, OD2, true);
  box(L, [0, 0.95, -0.25], [1.75, 0.8, 4.6], OD);                                   // lower hull between the tracks
  box(L, [0, 1.62, -0.45], [2.62, 0.55, 4.2], OD);                                  // upper hull and sponsons
  box(L, [0, 1.27, 2.2], [2.5, 1.2, 0.25], OD, 0, -1.0);                            // glacis, 56 degrees
  cyl(L, [0, 0.85, 2.55], 0.55, 0.55, 2.3, OD2, 10, 0, Math.PI / 2);                // rounded transmission cover
  box(L, [0, 1.75, -2.45], [2.3, 0.3, 0.8], OD2); box(L, [0, 1.55, -2.85], [2.2, 0.6, 0.15], OD2);   // engine deck and rear plate
  for (const s of [-1, 1]) { box(L, [s * 1.33, 1.88, -0.4], [0.06, 0.04, 4.6], OD2); box(L, [s * 0.55, 1.4, 2.95], [0.18, 0.14, 0.2], OD2); }   // fender edges, headlight guards
  const tr = wreck ? 0.7 : 0, tx = wreck ? 0.25 : 0, tz = -0.35;
  const T = [];
  ellip(T, [0, 1.9, 0], [0.98, 0.62, 1.25], OD, true, 14);                            // cast turret
  cyl(T, [0, 1.92, 0], 1.0, 1.0, 0.18, OD2, 14);
  box(T, [0, 2.15, 1.25], [0.95, 0.55, 0.3], OD);                                     // mantlet
  log(T, [0, 2.15, 1.35], [0, wreck ? 1.95 : 2.18, 4.1], 0.075, OD2, 8);            // 75 mm gun
  cyl(T, [0.35, 2.5, -0.3], 0.32, 0.32, 0.14, OD2, 10); cyl(T, [-0.35, 2.48, -0.15], 0.25, 0.25, 0.1, OD2, 10);   // hatches
  log(T, [0.35, 2.62, -0.15], [0.35, 2.75, 0.7], 0.03, STEEL, 5); log(T, [-0.6, 2.4, -0.8], [-0.62, 4.5, -0.85], 0.01, STEEL, 3);   // .50 cal, aerial
  for (const g of T) { g.rotateY(tr); g.translate(tx, 0, tz); L.push(g); }
  if (!wreck) for (const s of [-1, 1]) cyl(L, [s * 1.33, 1.6, -0.5], 0.3, 0.3, 0.02, [0.42, 0.42, 0.4, 0], 5, 0, Math.PI / 2);   // white stars
  box(L, [0, 1.95, -1.9], [1.3, 0.25, 0.6], CANVAS);                                // stowage on the deck
  if (dd) { for (const s of [-1, 1]) box(L, [s * 1.45, 2.0, -0.2], [0.1, 0.8, 5.6], CANVAS); for (const e of [-1, 1]) box(L, [0, 2.0, e * 2.8 - 0.2], [2.9, 0.8, 0.1], CANVAS); }
  return L;
}
function stug(wreck) {   // StuG III G: low hull, sloped casemate, long 75 mm with its 'Saukopf' mantlet, skirts
  const L = [];
  for (const s of [-1, 1]) running(L, s * 1.15, 5.6, 0.85, 6, 0.3, GER2);
  box(L, [0, 1.0, 0.1], [2.3, 0.7, 5.3], GER); box(L, [0, 1.05, 2.65], [2.2, 0.6, 0.2], GER, 0, -0.5);
  box(L, [0, 1.7, -0.2], [2.25, 0.7, 2.8], GER); box(L, [0, 1.75, 1.15], [2.0, 0.55, 0.4], GER, 0, -0.9);    // casemate and its sloped front
  ellip(L, [0.3, 1.75, 1.45], [0.45, 0.4, 0.5], GER2, false, 10);                   // Saukopf
  log(L, [0.3, 1.75, 1.6], [0.3, wreck ? 1.45 : 1.78, 5.8], 0.07, GER2, 8); cyl(L, [0.3, wreck ? 1.45 : 1.78, 5.8], 0.12, 0.12, 0.35, GER2, 8, Math.PI / 2);
  box(L, [0, 2.12, -0.5], [1.6, 0.12, 1.4], GERG); box(L, [-0.5, 2.25, 0.2], [0.5, 0.2, 0.5], GER2);
  for (const s of [-1, 1]) box(L, [s * 1.6, 1.15, 0], [0.04, 0.85, 4.6], GERG, wreck && s > 0 ? 0.25 : 0);
  return L;
}
function panzer4(wreck) {   // Panzer IV H: boxy hull, turret with skirt plates, long 75 mm with a muzzle brake
  const L = [];
  for (const s of [-1, 1]) running(L, s * 1.2, 5.9, 0.85, 8, 0.25, GER2, true);
  box(L, [0, 1.15, 0], [2.4, 0.8, 5.8], GER); box(L, [0, 1.15, 2.95], [2.3, 0.7, 0.3], GER, 0, -0.35);
  box(L, [0, 1.72, 0.1], [2.85, 0.35, 4.4], GER);
  const tr = wreck ? -0.9 : 0, T = [];
  box(T, [0, 2.3, 0], [1.75, 0.8, 2.3], GER); box(T, [0, 2.3, 1.2], [1.6, 0.7, 0.2], GER, 0, -0.25);
  for (const s of [-1, 1]) box(T, [s * 1.25, 2.35, -0.1], [0.04, 0.75, 2.7], GERG); box(T, [0, 2.35, -1.45], [2.5, 0.75, 0.04], GERG);
  log(T, [0, 2.3, 1.3], [0, wreck ? 2.0 : 2.33, 5.1], 0.065, GER2, 8); cyl(T, [0, wreck ? 2.0 : 2.33, 5.15], 0.11, 0.11, 0.3, GER2, 8, Math.PI / 2);
  cyl(T, [0, 2.85, -0.6], 0.38, 0.4, 0.35, GER2, 10);
  for (const g of T) { g.rotateY(tr); g.translate(0, 0, -0.3); L.push(g); }
  for (const s of [-1, 1]) box(L, [s * 1.62, 1.15, 0], [0.04, 0.8, 5.0], GERG);
  return L;
}
function truck(german, wreck) {   // GMC CCKW 2.5-ton (US) or Opel Blitz (German): bonnet, cab, bed under a canvas tilt
  const L = [], C = german ? [0.2, 0.17, 0.1, 0] : [0.115, 0.11, 0.06, 0], C2 = german ? [0.14, 0.12, 0.08, 0] : [0.085, 0.08, 0.045, 0];
  for (const z of german ? [2.0, -1.4] : [2.2, -0.9, -2.2]) for (const s of [-1, 1]) tyre(L, s * 0.98, 0.5, z, 0.5, 0.32, C2);
  box(L, [0, 0.95, 0.3], [1.9, 0.22, 6.2], C2);
  box(L, [0, 1.3, 2.75], [1.6, 0.75, 1.5], C); box(L, [0, 1.15, 3.55], [1.65, 0.85, 0.12], C2);     // bonnet and grille
  for (const s of [-1, 1]) { box(L, [s * 0.95, 1.18, 2.75], [0.5, 0.12, 1.6], C, 0, 0, s * 0.35); cyl(L, [s * 0.6, 1.5, 3.55], 0.12, 0.12, 0.1, GLASS, 8, Math.PI / 2); }   // wings, headlamps
  box(L, [0, 1.75, 1.55], [2.0, 1.25, 1.3], C); box(L, [0, 2.1, 2.22], [1.8, 0.5, 0.05], GLASS);       // cab, windscreen
  box(L, [0, 1.35, -1.25], [2.3, 0.7, 3.9], german ? C : WOOD);
  if (!wreck) { box(L, [0, 2.1, -1.25], [2.25, 0.8, 3.8], CANVAS); cyl(L, [0, 2.5, -1.25], 1.12, 1.12, 3.8, CANVAS, 12, Math.PI / 2); }
  else for (let i = 0; i < 4; i++) box(L, [0, 2.3, -2.8 + i * 1.1], [2.2, 0.08, 0.08], SOOT);
  box(L, [0, 0.75, 3.75], [2.1, 0.15, 0.15], C2);                                   // bumper
  return L;
}
function jeep() {   // Willys MB: flat bonnet, folded screen, spare on the back
  const L = [], C = [0.115, 0.11, 0.06, 0];
  for (const z of [1.05, -1.0]) for (const s of [-1, 1]) tyre(L, s * 0.66, 0.36, z, 0.36, 0.26);
  box(L, [0, 0.72, 0], [1.4, 0.45, 3.2], C); box(L, [0, 1.0, 1.0], [1.2, 0.18, 1.2], C);
  for (const s of [-1, 1]) box(L, [s * 0.68, 0.95, 1.05], [0.22, 0.08, 1.0], C, 0, 0, s * 0.3);
  box(L, [0, 1.25, 0.42], [1.25, 0.45, 0.04], GLASS, 0, -0.15);
  box(L, [0, 1.0, -0.4], [1.1, 0.35, 0.5], CANVAS); box(L, [0, 1.0, -1.1], [1.1, 0.35, 0.5], CANVAS);
  cyl(L, [0, 0.95, -1.7], 0.33, 0.33, 0.22, RUBBER, 12, Math.PI / 2);
  log(L, [0.45, 1.0, -1.3], [0.45, 3.0, -1.35], 0.01, STEEL, 3);
  return L;
}
function halftrack() {   // M3 half-track: wheels at the front, tracks behind, an open armoured body and a .50 on its ring
  const L = [];
  for (const s of [-1, 1]) { tyre(L, s * 0.95, 0.48, 2.0, 0.48, 0.32); running(L, s * 0.95, 3.2, 0.9, 4, 0.25); }
  box(L, [0, 1.15, 0.1], [2.15, 1.05, 5.4], OD); box(L, [0, 1.1, 2.65], [1.7, 0.75, 1.3], OD); box(L, [0, 1.15, 3.35], [1.8, 0.9, 0.12], OD2);
  box(L, [0, 1.9, -0.6], [2.15, 0.55, 3.9], OD); box(L, [0, 1.45, -0.6], [1.9, 0.05, 3.7], OD2);     // open body
  box(L, [0, 1.85, 1.7], [2.0, 0.5, 0.05], GLASS, 0, -0.1);
  cyl(L, [0, 2.25, 0.9], 0.45, 0.45, 0.12, OD2, 10); log(L, [0, 2.45, 0.9], [0, 2.55, 2.2], 0.04, STEEL, 5);
  cyl(L, [0, 1.15, 3.55], 0.2, 0.2, 1.4, OD2, 10, 0, Math.PI / 2);                 // winch roller
  return L;
}
export const VEH = { halftrack: () => halftrack(), sherman: (w) => sherman(w), dd: (w) => sherman(w, true), stug, panzer4, truck: (w) => truck(false, w), truck_de: (w) => truck(true, w), jeep: () => jeep() };

// ---- ships (local +z = bow, waterline y = 0)
function turret(L, z, y, n, gl, r, col, back = false) {
  const d = back ? -1 : 1;
  box(L, [0, y + 1.0, z], [r * 2.2, 2.0, r * 2.4], col); box(L, [0, y + 2.15, z - d * 0.2], [r * 2.0, 0.35, r * 2.0], col, 0, 0);
  box(L, [0, y + 1.3, z + d * r * 1.25], [r * 1.6, 1.3, 0.4], col, 0, d * 0.35);     // sloped face
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.95; log(L, [x, y + 1.3, z + d * r * 1.3], [x, y + 1.55, z + d * (r * 1.3 + gl)], 0.26, HAZE2, 8, 0.2); }
  log(L, [r * 0.9, y + 2.3, z], [r * 0.9 + 0.01, y + 2.9, z], 0.35, col, 8);         // rangefinder hood
}
function aa(L, x, y, z, n = 2) { box(L, [x, y + 0.5, z], [2.4, 1.0, 2.4], HAZE2); for (let i = 0; i < n; i++) log(L, [x + (i - (n - 1) / 2) * 0.4, y + 1.1, z], [x + (i - (n - 1) / 2) * 0.4, y + 2.6, z + 2.0], 0.06, STEEL, 5); }
function boat(L, x, y, z) { box(L, [x, y, z], [1.9, 1.0, 7.5], [0.2, 0.21, 0.21, 0]); box(L, [x, y + 0.55, z], [1.6, 0.12, 7.0], [0.12, 0.1, 0.08, 5]); }
function yards(L, x, y, z, w) { log(L, [x - w / 2, y, z], [x + w / 2, y, z], 0.12, HAZE, 5); }
function battleship() {   // Nevada-class: two triple and two twin 14-inch turrets, tripod masts, one funnel, casemate 5-inch guns
  const L = [];
  const deck = hull(L, 177, 29, 7, 8.5, NAVY, DECK, 2.2);
  turret(L, 55, deck(55), 3, 15, 4.6, HAZE); turret(L, 40, deck(40) + 2.6, 2, 15, 4.1, HAZE);
  turret(L, -46, deck(-46) + 2.6, 2, 15, 4.1, HAZE, true); turret(L, -61, deck(-61), 3, 15, 4.6, HAZE, true);
  box(L, [0, 7 + 3.5, 12], [18, 7, 26], HAZE); box(L, [0, 7 + 8.5, 18], [13, 3.5, 13], HAZE); box(L, [0, 7 + 11.5, 22], [9, 2.5, 7], HAZE);
  box(L, [0, 7 + 12.2, 25.4], [8.6, 0.9, 0.1], GLASS);                               // bridge windows
  cyl(L, [0, 7 + 15, 2], 3.3, 3.8, 14, HAZE, 14); cyl(L, [0, 7 + 22.2, 2], 3.4, 3.4, 0.6, [0.04, 0.04, 0.04, 0], 14);
  for (const a of [0, 2.1, 4.2]) beam(L, [Math.sin(a) * 2.6, 7 + 12, 26 + Math.cos(a) * 2.6], [0, 7 + 36, 26], 0.75, HAZE);
  box(L, [0, 7 + 37, 26], [6.5, 3.2, 6.5], HAZE); yards(L, 0, 7 + 33, 26, 12); log(L, [0, 7 + 38, 26], [0, 7 + 48, 26], 0.2, HAZE, 5);
  for (const a of [0, 2.1, 4.2]) beam(L, [Math.sin(a) * 2, 7 + 7, -24 + Math.cos(a) * 2], [0, 7 + 28, -24], 0.6, HAZE);
  box(L, [0, 7 + 29, -24], [5, 2.5, 5], HAZE); yards(L, 0, 7 + 26, -24, 10);
  for (let i = 0; i < 6; i++) { const z = -16 + i * 7; for (const s of [-1, 1]) { cyl(L, [s * 13.5, 7 + 2.5, z], 1.0, 1.0, 1.2, HAZE2, 8); log(L, [s * 14, 7 + 2.6, z], [s * 17, 7 + 2.7, z + 1], 0.1, HAZE2, 5); } }
  for (const [x, z] of [[-8, 30], [8, 30], [-9, -10], [9, -10], [-7, -32], [7, -32]]) aa(L, x, 7 + 1, z, 4);
  for (const s of [-1, 1]) for (const z of [-4, 6]) boat(L, s * 7, 7 + 7.6, z);
  return L;
}
function cruiser() {   // heavy cruiser: three triple 8-inch turrets, two funnels, tower bridge, light masts
  const L = [];
  const deck = hull(L, 180, 20, 7.5, 6.5, NAVY, DECK, 2.6);
  turret(L, 58, deck(58), 3, 12, 3.4, HAZE); turret(L, 44, deck(44) + 2.5, 3, 12, 3.4, HAZE); turret(L, -56, deck(-56), 3, 12, 3.4, HAZE, true);
  box(L, [0, 7.5 + 3.5, 24], [12, 7, 18], HAZE); box(L, [0, 7.5 + 9, 28], [9, 4, 9], HAZE); box(L, [0, 7.5 + 12.5, 30], [6.5, 3, 5], HAZE);
  box(L, [0, 7.5 + 13, 32.6], [6.3, 0.8, 0.1], GLASS);
  for (const z of [8, -6]) { cyl(L, [0, 7.5 + 9, z], 2.3, 2.7, 12, HAZE, 12, -0.08); cyl(L, [0, 7.5 + 15.2, z - 0.5], 2.4, 2.4, 0.5, [0.04, 0.04, 0.04, 0], 12, -0.08); }
  log(L, [0, 7.5 + 14, 22], [0, 7.5 + 36, 21], 0.5, HAZE, 6); yards(L, 0, 7.5 + 30, 21.2, 9); log(L, [0, 7.5 + 6, -28], [0, 7.5 + 28, -28], 0.4, HAZE, 6);
  box(L, [0, 7.5 + 2.5, -22], [10, 5, 10], HAZE);
  for (const [x, z] of [[-6, 16], [6, 16], [-6, -16], [6, -16], [-5, -36], [5, -36]]) aa(L, x, 7.5 + 1, z, 4);
  for (const s of [-1, 1]) boat(L, s * 6, 7.5 + 5.5, 0);
  return L;
}
function destroyer() {   // Fletcher class: five single 5-inch mounts, two raked funnels, torpedo tubes, 40 mm twins
  const L = [];
  const deck = hull(L, 114, 12, 5, 4, NAVY, DECK, 3.0);
  for (const [z, lift] of [[40, 0], [31, 2.2], [-34, 2.2], [-41, 0], [-48, 0]]) {
    const b = z < 0, y = deck(z) + lift;
    box(L, [0, y + 1.2, z], [3.2, 2.4, 4.2], HAZE); box(L, [0, y + 2.5, z + (b ? 0.6 : -0.6)], [2.9, 0.3, 3.2], HAZE);
    log(L, [0, y + 1.5, z + (b ? -2 : 2)], [0, y + 1.65, z + (b ? -7.5 : 7.5)], 0.13, HAZE2, 6);
  }
  box(L, [0, 5 + 3.5, 21], [7, 7, 10], HAZE); box(L, [0, 5 + 8.2, 23], [5.6, 2.5, 5], HAZE); box(L, [0, 5 + 8.6, 25.6], [5.4, 0.7, 0.1], GLASS);
  cyl(L, [0, 5 + 6, 8], 1.4, 1.7, 9, HAZE, 10, -0.14); cyl(L, [0, 5 + 6, -4], 1.4, 1.7, 9, HAZE, 10, -0.14);
  log(L, [0, 5 + 10, 17], [0, 5 + 26, 15], 0.3, HAZE, 6); yards(L, 0, 5 + 22, 15.5, 7);
  for (const z of [-14, 1.5]) { cyl(L, [0, 5 + 0.6, z], 1.4, 1.4, 0.4, HAZE2, 10); for (let i = 0; i < 5; i++) log(L, [(i - 2) * 0.35, 5 + 1.1, z - 2.6], [(i - 2) * 0.35, 5 + 1.1, z + 3.6], 0.16, HAZE2, 6); }
  for (const [x, z] of [[-3.5, 14], [3.5, 14], [0, -24]]) aa(L, x, 5 + 0.5, z, 2);
  return L;
}
function liberty() {   // EC2 Liberty ship: midship house and funnel, kingposts and derricks, hatches, deck cargo
  const L = [];
  const deck = hull(L, 135, 17, 6, 8, [0.11, 0.115, 0.12], [0.1, 0.09, 0.075], 1.8);
  box(L, [0, 6 + 4, -2], [14, 8, 16], [0.2, 0.2, 0.19, 0]); box(L, [0, 6 + 9, 1], [10, 3, 7], [0.2, 0.2, 0.19, 0]); box(L, [0, 6 + 9.6, 4.6], [9.6, 0.8, 0.1], GLASS);
  cyl(L, [0, 6 + 13, -6], 1.8, 2.0, 7, [0.07, 0.07, 0.07, 0], 10);
  box(L, [0, 6 + 2, -54], [10, 4, 9], [0.2, 0.2, 0.19, 0]);                         // poop house
  for (const [z, h] of [[40, 22], [20, 24], [-30, 22], [-48, 18]]) {
    log(L, [0, deck(z), z], [0, deck(z) + h, z], 0.45, [0.16, 0.16, 0.15, 0], 6);
    for (const s of [-1, 1]) beam(L, [s * 0.6, deck(z) + 2, z], [s * 2.5, deck(z) + h * 0.55, z + (z > 0 ? 11 : -11)], 0.25, [0.16, 0.16, 0.15, 0]);
    box(L, [0, deck(z) + 0.7, z + (z > 0 ? 6 : -6)], [8, 1.4, 9], [0.11, 0.105, 0.09, 5]);
    box(L, [0, deck(z) + 2.0, z + (z > 0 ? 6 : -6)], [6, 1.2, 4], [0.1, 0.1, 0.06, 2]);   // deck cargo: crated vehicles
  }
  aa(L, 0, 6 + 4, -56, 1); aa(L, 0, deck(60) + 0.5, 60, 1);
  return L;
}
function lst() {   // LST: a long flat-bottomed ship with bow doors, its bridge and stacks aft, an LCT carried on deck
  const L = [], G = [0.12, 0.135, 0.15];
  const deck = hull(L, 100, 15, 5.5, 3, G, DECK, 0.7);
  box(L, [0, 5.5 + 4.5, -38], [13, 9, 16], HAZE); box(L, [0, 5.5 + 10, -34], [9, 3, 7], HAZE); box(L, [0, 5.5 + 10.6, -30.6], [8.6, 0.7, 0.1], GLASS);
  for (const s of [-1, 1]) cyl(L, [s * 4.5, 5.5 + 11, -43], 0.9, 1.0, 5, [0.05, 0.05, 0.05, 0], 8);
  log(L, [0, 5.5 + 9, -36], [0, 5.5 + 22, -36], 0.25, HAZE, 6); yards(L, 0, 5.5 + 19, -36, 7);
  for (const g of lct(false)) { g.scale(0.85, 0.85, 0.85); g.translate(0, 5.5 + 0.2, 8); L.push(g); }
  for (const [x, z] of [[-5, 40], [5, 40], [-6, -24], [6, -24]]) aa(L, x, 5.5 + 0.5, z, 2);
  return L;
}
function lci() {   // LCI(L): a slim infantry landing ship, round conning tower, gangway ramps either side of the bow
  const L = [], G = [0.14, 0.16, 0.17];
  hull(L, 48, 7, 3, 1.6, G, DECK, 1.8);
  cyl(L, [0, 3 + 2.0, -4], 2.2, 2.4, 4, HAZE, 12); box(L, [0, 3 + 4.3, -4], [3.6, 0.8, 3.2], HAZE); box(L, [0, 3 + 4.4, -2.3], [3.0, 0.5, 0.08], GLASS);
  log(L, [0, 3 + 4.6, -4], [0, 3 + 12, -4.5], 0.15, HAZE, 5);
  for (const s of [-1, 1]) { beam(L, [s * 2.4, 3.6, 9], [s * 3.1, 1.4, 25], 0.8, STEEL); }
  box(L, [0, 3 + 1.0, -16], [5, 2, 6], HAZE); aa(L, 0, 3 + 0.2, 10, 1); aa(L, 0, 3 + 2.1, -16, 1);
  return L;
}
function apa() {   // attack transport: a big cargo-liner hull with landing craft stacked in davits along both sides
  const L = [], G = [0.12, 0.13, 0.145];
  const deck = hull(L, 140, 19, 8, 8, G, DECK, 1.6);
  box(L, [0, 8 + 5, -4], [16, 10, 30], HAZE); box(L, [0, 8 + 11.5, 4], [12, 3, 10], HAZE); box(L, [0, 8 + 12.2, 9.1], [11.6, 0.8, 0.1], GLASS);
  cyl(L, [0, 8 + 15, -8], 2.6, 3.0, 8, HAZE, 12); cyl(L, [0, 8 + 19.2, -8], 2.6, 2.6, 0.5, [0.04, 0.04, 0.04, 0], 12);
  for (const [z, h] of [[42, 20], [-46, 18]]) { log(L, [0, deck(z), z], [0, deck(z) + h, z], 0.4, HAZE, 6); for (const s of [-1, 1]) beam(L, [s * 0.5, deck(z) + 2, z], [s * 2, deck(z) + h * 0.55, z + (z > 0 ? 10 : -10)], 0.2, HAZE); }
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {        // LCVPs in their davits
    const z = -22 + i * 7.5; for (const g of lcvp(false)) { g.rotateY(Math.PI / 2 * 0); g.scale(0.95, 0.95, 0.95); g.translate(s * 10.4, 8 + 4.5, z); L.push(g); }
    beam(L, [s * 8.2, 8 + 1, z - 2.5], [s * 10.6, 8 + 7.5, z - 2.5], 0.25, HAZE); beam(L, [s * 8.2, 8 + 1, z + 2.5], [s * 10.6, 8 + 7.5, z + 2.5], 0.25, HAZE);
  }
  for (const [x, z] of [[-6, 30], [6, 30], [0, -60]]) aa(L, x, 8 + 0.5, z, 2);
  return L;
}
function lctr() {   // LCT(R): a tank landing craft decked over with a bed of rocket launchers aimed at the beach
  const L = [], G = [0.15, 0.17, 0.18, 3];
  box(L, [0, 0.6, 0], [9.5, 2.2, 34], G); box(L, [0, 1.75, 0], [9.3, 0.1, 30], [0.1, 0.1, 0.09, 5]);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) box(L, [(j - 2.5) * 1.35, 2.6, 13 - i * 2.1], [1.15, 0.5, 1.9], [0.1, 0.11, 0.09, 2], 0, -0.7);   // the rocket racks, tilted up
  box(L, [0, 2.8, -14.5], [4.5, 3.0, 4.0], [0.15, 0.17, 0.18, 0]); box(L, [0, 3.6, -12.4], [4.2, 0.6, 0.1], GLASS); log(L, [0, 4.3, -14.5], [0, 9.5, -14.5], 0.12, G, 6);
  return L;
}
function pc() {    // a patrol craft / minesweeper: slim hull, small bridge, a 3-inch gun forward, a funnel
  const L = [], G = [0.12, 0.135, 0.15];
  const deck = hull(L, 54, 7, 3.2, 2.2, G, DECK, 2.4);
  box(L, [0, 3.2 + 2, 4], [5, 4, 8], HAZE); box(L, [0, 3.2 + 4.4, 6], [4, 1.2, 4], HAZE); box(L, [0, 3.2 + 4.6, 8.05], [3.8, 0.5, 0.08], GLASS);
  cyl(L, [0, 3.2 + 5, -4], 0.9, 1.0, 4, HAZE, 8, -0.1); log(L, [0, 3.2 + 6, 5], [0, 3.2 + 15, 4.5], 0.15, HAZE, 5);
  box(L, [0, deck(17) + 0.7, 17], [1.6, 1.4, 1.8], HAZE); log(L, [0, deck(17) + 1.0, 17.5], [0, deck(17) + 1.2, 21.5], 0.09, HAZE2, 6);
  aa(L, 0, 3.2 + 0.3, -14, 2);
  return L;
}
const SHIP = { battleship, cruiser, destroyer, liberty, lst, lci, apa, lctr, pc, lctA: () => lct(false) };
// landing craft
function lcvp(damaged = false) {   // Higgins boat: plywood hull, steel bow ramp (down when beached), two gunner's tubs aft
  const L = [], G = [0.16, 0.19, 0.2, 5], R = [0.13, 0.15, 0.16, 2];
  box(L, [0, 0.4, -0.3], [3.2, 1.6, 9.0], G); box(L, [0, -0.2, 0], [2.6, 0.6, 10.0], G);
  if (damaged) box(L, [0, 0.0, 5.6], [2.9, 0.25, 2.2], R, 0, 0.12); else box(L, [0, 1.0, 4.4], [3.0, 1.9, 0.25], R, 0, 0.08);
  box(L, [0, 1.35, -3.4], [2.4, 0.5, 2.0], G); for (const s of [-1, 1]) { cyl(L, [s * 1.1, 1.55, -4.2], 0.38, 0.38, 0.6, R, 10); log(L, [s * 1.1, 1.9, -4.2], [s * 1.1, 2.1, -3.0], 0.03, STEEL, 4); }
  box(L, [0, 1.22, 0.9], [2.6, 0.06, 6.5], [0.06, 0.06, 0.05, 0]);
  return L;
}
function lct(damaged = false) {   // LCT Mk 5/6: open tank deck, bow ramp, wheelhouse aft, Shermans aboard
  const L = [], G = [0.15, 0.17, 0.18, 3];
  box(L, [0, 0.6, 0], [9.5, 2.2, 34], G); box(L, [0, 1.0, 17.4], [8.5, damaged ? 0.3 : 2.4, damaged ? 4 : 0.4], [0.12, 0.13, 0.14, 2], 0, damaged ? 0.15 : 0.12);
  box(L, [0, 2.8, -14], [4.5, 3.0, 4.5], [0.15, 0.17, 0.18, 0]); box(L, [0, 3.6, -11.7], [4.2, 0.6, 0.1], GLASS); log(L, [0, 4.3, -14], [0, 9.5, -14], 0.12, G, 6);
  for (const s of [-1, 1]) box(L, [s * 4.6, 2.0, 0], [0.3, 0.8, 30], G);
  for (const z of damaged ? [3] : [7, -1, -8]) for (const g of sherman(false)) { g.translate(0, 1.7, z); L.push(g); }
  return L;
}
function dukw() {   // the "Duck": a 2.5-ton truck in a boat hull
  const L = [], C = [0.115, 0.11, 0.06, 0];
  box(L, [0, 0.5, 0], [2.5, 1.4, 9.0], C); box(L, [0, 0.6, 4.6], [2.3, 1.0, 0.8], C, 0, -0.6);
  box(L, [0, 1.5, 2.0], [2.0, 0.6, 1.2], C); box(L, [0, 1.75, 2.55], [1.9, 0.45, 0.05], GLASS); box(L, [0, 1.6, -1.6], [2.3, 0.9, 3.6], CANVAS);
  for (const z of [2.6, -0.8, -2.2]) for (const s of [-1, 1]) tyre(L, s * 1.15, -0.2, z, 0.5, 0.3);
  return L;
}
const CRAFT = { lcvp: [lcvp, 4.0, 0.55], lct: [lct, 2.6, 0.9], dukw: [dukw, 2.2, 0.75], lci: [lci, 4.6, 0.8] };   // [model, m/s, sink]

// ---- buildings
const rand = (s) => { const v = Math.sin(s * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
function building(L, b, groundAt, seed) {
  const pts = b.p, n = pts.length;
  let y0 = Infinity; for (const [x, z] of pts) y0 = Math.min(y0, groundAt(x, z));
  y0 -= 0.4;
  const wall = Math.max(3, b.h * (b.r ? 0.62 : 0.66)), col = STONE[Math.floor(rand(seed) * STONE.length)];
  const P = [], C = [];
  const push = (x, y, z, c) => { P.push(x, y, z); C.push(...c); };
  for (let i = 0; i < n; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n], len = Math.hypot(bx - ax, bz - az), m = b.r ? Math.max(1, Math.round(len / 2.5)) : 1;
    for (let k = 0; k < m; k++) {
      const t0 = k / m, t1 = (k + 1) / m;
      const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
      const h0 = b.r ? wall * (0.25 + 0.75 * rand(seed + x0 * 0.37 + z0)) : wall, h1 = b.r ? wall * (0.25 + 0.75 * rand(seed + x1 * 0.37 + z1)) : wall;
      const top0 = b.r ? SOOT.map((v, j) => v * 0.6 + col[j] * 0.4) : col;
      push(x0, y0, z0, col); push(x1, y0, z1, col); push(x1, y0 + h1, z1, top0);
      push(x0, y0, z0, col); push(x1, y0 + h1, z1, top0); push(x0, y0 + h0, z0, top0);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 3)); L.push(g);
  // roof (or rubble) on the footprint's long axis
  let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x / n; cz += z / n; }
  let sxx = 0, szz = 0, sxz = 0; for (const [x, z] of pts) { sxx += (x - cx) ** 2; szz += (z - cz) ** 2; sxz += (x - cx) * (z - cz); }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
  let a0 = Infinity, a1 = -Infinity, c0 = Infinity, c1 = -Infinity;
  for (const [x, z] of pts) { const u = (x - cx) * ux + (z - cz) * uz, v = -(x - cx) * uz + (z - cz) * ux; a0 = Math.min(a0, u); a1 = Math.max(a1, u); c0 = Math.min(c0, v); c1 = Math.max(c1, v); }
  const mx = cx + ux * (a0 + a1) / 2 - uz * (c0 + c1) / 2, mz = cz + uz * (a0 + a1) / 2 + ux * (c0 + c1) / 2;
  const lu = Math.max(2, a1 - a0), lv = Math.max(2, c1 - c0);
  const rr = rand(seed + 9.1), roof = rr < 0.6 ? [0.065, 0.07, 0.08] : rr < 0.85 ? [0.09, 0.088, 0.085] : [0.13, 0.08, 0.06];   // slate, weathered slate, a few tile roofs
  if (!b.r) prism(L, [mx, y0 + wall, mz], lu, Math.min(7, lv * 0.55), lv, roof, -ang);
  else { box(L, [mx, y0 + 0.6, mz], [lu * 0.7, 1.4, lv * 0.7], RUBBLE, -ang); box(L, [mx + 0.8, y0 + 1.2, mz - 0.5], [lu * 0.35, 1.2, lv * 0.4], SOOT, -ang + 0.3); }
}
// ---- German military sites by the route (each piece can be destroyed): 88 mm flak batteries,
// supply and ammunition dumps, barracks huts. Each builder writes the standing piece and its ruin.
const SANDBAG = [0.24, 0.21, 0.15, 5], CRATE = [0.16, 0.12, 0.07, 5], DRUM = [0.1, 0.11, 0.07, 2], HUT = [0.16, 0.14, 0.1, 5], HUTR = [0.08, 0.075, 0.07, 0];
const CHAR = [0.05, 0.045, 0.04, 0], ASH = [0.12, 0.11, 0.1, 0];
function ring(L, x, y, z, r, h, col) { for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; box(L, [x + Math.cos(a) * r, y + h / 2, z + Math.sin(a) * r], [1.0, h, r * 0.5], col, -a); } }
const MIL = {
  flak(L, R, x, y, z, rot) {     // an 88 in its sandbagged pit, barrel up at the sky
    ring(L, x, y, z, 5.5, 1.1, SANDBAG); ring(R, x, y, z, 5.5, 0.6, SANDBAG);
    const s = Math.sin(rot), c = Math.cos(rot);
    for (const a of [0, Math.PI / 2]) box(L, [x, y + 0.35, z], [0.5, 0.35, 7.5], GER, rot + a);
    cyl(L, [x, y + 1.1, z], 0.6, 0.8, 1.4, GER, 10); box(L, [x, y + 1.9, z], [2.0, 0.9, 2.6], GER, rot);
    box(L, [x + s * 0.9, y + 2.3, z + c * 0.9], [2.2, 1.4, 0.1], GER, rot);                     // shield
    log(L, [x, y + 2.1, z], [x + s * 5.6, y + 5.8, z + c * 5.6], 0.12, GER2, 8);              // the barrel
    box(R, [x, y + 0.4, z], [2.4, 0.8, 3.2], CHAR, rot + 0.4); log(R, [x, y + 0.9, z], [x + s * 5, y + 0.3, z + c * 5], 0.12, CHAR, 6);
  },
  crates(L, R, x, y, z, rot) {   // stacked ammunition and ration crates under a camouflage net
    for (let i = 0; i < 6; i++) { const dx = (i % 3 - 1) * 2.4, dz = (Math.floor(i / 3) - 0.5) * 2.0, h = 1 + (i * 7 % 3) * 0.6;
      box(L, [x + Math.cos(rot) * dx + Math.sin(rot) * dz, y + h / 2, z - Math.sin(rot) * dx + Math.cos(rot) * dz], [2.2, h, 1.8], CRATE, rot); }
    box(L, [x, y + 2.4, z], [9, 0.15, 6.5], [0.11, 0.12, 0.07, 5], rot);
    box(R, [x, y + 0.3, z], [9, 0.6, 6.5], CHAR, rot); box(R, [x + 1, y + 0.6, z - 1], [3, 0.5, 2], ASH, rot + 0.5);
  },
  drums(L, R, x, y, z, rot) {    // fuel drums in rows
    for (let i = 0; i < 12; i++) cyl(L, [x + (i % 4 - 1.5) * 0.75, y + 0.45, z + (Math.floor(i / 4) - 1) * 0.75], 0.3, 0.3, 0.9, DRUM, 8);
    for (let i = 0; i < 5; i++) cyl(R, [x + (i - 2) * 1.6, y + 0.3, z + (i % 2) * 1.2], 0.3, 0.3, 0.9, CHAR, 8, 1.57, i);
  },
  tent(L, R, x, y, z, rot) { prism(L, [x, y, z], 8, 2.8, 5, [0.13, 0.13, 0.085, 5], rot); box(R, [x, y + 0.15, z], [7, 0.3, 4.5], CHAR, rot); },
  hut(L, R, x, y, z, rot) {      // a long timber barracks hut
    box(L, [x, y + 1.4, z], [6, 2.8, 22], HUT, rot); prism(L, [x, y + 2.8, z], 22, 1.6, 6.6, HUTR, rot + Math.PI / 2);
    for (let i = -4; i <= 4; i++) for (const sd of [-1, 1]) { const o = sd * 3.02; box(L, [x + Math.cos(rot) * o + Math.sin(rot) * i * 2.3, y + 1.7, z - Math.sin(rot) * o + Math.cos(rot) * i * 2.3], [0.05, 0.8, 1.0], [0.03, 0.035, 0.04, 4], rot); }
    box(R, [x, y + 0.5, z], [6, 1.0, 22], CHAR, rot); for (let i = -3; i <= 3; i += 2) box(R, [x + Math.sin(rot) * i * 3, y + 1.3, z + Math.cos(rot) * i * 3], [0.4, 2.2, 0.4], CHAR, rot);
  },
  post(L, R, x, y, z, rot) {     // a concrete command bunker with its radio mast
    box(L, [x, y + 1.0, z], [8, 2.6, 6], [0.28, 0.27, 0.24, 0], rot); box(L, [x, y + 2.45, z], [8.8, 0.4, 6.8], [0.2, 0.19, 0.17, 0], rot);
    log(L, [x + 2, y + 2.6, z], [x + 2, y + 14, z], 0.06, [0.08, 0.08, 0.08, 2], 4);
    box(R, [x, y + 0.7, z], [8, 1.6, 6], [0.12, 0.11, 0.1, 0], rot); box(R, [x + 1, y + 1.7, z], [5, 0.5, 4], CHAR, rot + 0.3);
  },
};
const SITES = {
  flak: [['flak', -20, 0], ['flak', 20, 0], ['flak', 0, -20], ['flak', 0, 20], ['crates', 34, 30], ['post', -36, 28]],
  dump: [['crates', 0, 0], ['crates', 14, 4], ['drums', -12, 6], ['drums', 4, 18], ['tent', -14, -12], ['tent', 8, -16], ['crates', 24, -10]],
  camp: [['hut', -16, 0], ['hut', 0, 2], ['hut', 16, 0], ['tent', 30, 18], ['post', -30, 22], ['drums', 26, -16]],
};
const AMMO = { crates: 1, drums: 1, flak: 0.5 };
function church(L, c, groundAt, tall) {
  const [x, z] = c.c, y0 = groundAt(x, z) - 0.5, rot = c.rot;
  const g = []; const W = Math.max(10, Math.min(c.w, 20)), len = Math.max(30, c.len);
  const towerAt = Math.sin(rot) > 0 ? -1 : 1;                      // the tower at the west end
  const zt = towerAt * (len / 2 - 6), zn = -towerAt * 6;
  box(g, [0, 7, zn], [W, 14, len - 12], STONE[0]); prism(g, [0, 14, zn], len - 12, 8, W, SLATE, Math.PI / 2);
  box(g, [0, 6, zn - towerAt * (len - 12) / 2 + towerAt * 0], [W * 0.75, 12, 6], STONE[2]);   // choir
  if (tall) {   // Carentan: square tower and octagonal stone spire
    box(g, [0, 15, zt], [10, 30, 10], STONE[2]); box(g, [0, 30.5, zt], [11, 1.2, 11], STONE[3]);
    cyl(g, [0, 42, zt], 5.2, 0.4, 22, STONE[3], 8);
    for (const [px, pz] of [[-4.6, -4.6], [4.6, -4.6], [-4.6, 4.6], [4.6, 4.6]]) cyl(g, [px, 34, zt + pz], 0.7, 0.1, 6, STONE[3], 6);
  } else {      // Sainte-Marie-du-Mont: the tall square tower with its lantern top
    box(g, [0, 17, zt], [9, 34, 9], STONE[2]); box(g, [0, 36, zt], [7, 4, 7], STONE[3]); cyl(g, [0, 40, zt], 3.5, 1.5, 4, STONE[3], 8);
  }
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0)), new THREE.Vector3(1, 1, 1));
  for (const p of g) { p.applyMatrix4(m); L.push(p); }
}
function bailey(L, b, groundAt) {   // a Bailey bridge: steel deck and two trusses of 3 m panels
  const g = [], len = b.len, n = Math.ceil(len / 3.05), STEEL = [0.1, 0.1, 0.065];
  const [x, z] = b.c, d = [Math.sin(b.rot), Math.cos(b.rot)];
  const y = Math.max(groundAt(x + d[0] * len / 2, z + d[1] * len / 2), groundAt(x - d[0] * len / 2, z - d[1] * len / 2)) + 0.25;
  box(g, [0, 0, 0], [4.2, 0.35, n * 3.05], [0.08, 0.075, 0.06]);
  for (const s of [-2.3, 2.3]) {
    beam(g, [s, 0.1, -n * 1.525], [s, 0.1, n * 1.525], 0.18, STEEL); beam(g, [s, 1.55, -n * 1.525], [s, 1.55, n * 1.525], 0.18, STEEL);
    for (let i = 0; i <= n; i++) { const zz = -n * 1.525 + i * 3.05; beam(g, [s, 0.1, zz], [s, 1.55, zz], 0.12, STEEL); if (i < n) beam(g, [s, 0.1, zz], [s, 1.55, zz + 3.05], 0.08, STEEL); }
  }
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.rot, 0)), new THREE.Vector3(1, 1, 1));
  for (const p of g) { p.applyMatrix4(m); L.push(p); }
}

export class WW2 {
  constructor(scene, uniforms, groundAt, url, seaLevel) {
    Object.assign(this, { scene, groundAt, seaLevel, craft: [] });
    this.group = new THREE.Group(); this.group.name = 'ww2'; scene.add(this.group);
    this.mat = kitMaterial(uniforms, true);
    // which buildings and military pieces have been destroyed (64 x 64 ids); static blocks use dmat
    this.deadData = new Uint8Array(DEAD_N * 4); this.deadTex = new THREE.DataTexture(this.deadData, 64, 64, THREE.RGBAFormat); this.deadTex.needsUpdate = true;
    this.dmat = kitMaterial(uniforms, true, this.deadTex);
    this.targets = []; this.tgrid = new Map();
    this.wakeMat = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 uSkyColor; uniform vec3 uSunColor; varying vec2 vUv; varying vec3 vW;
        void main() { float a = (1.0 - vUv.y) * smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.0, 0.08, vUv.y);
          float v = abs(vUv.x - 0.5) * 2.0; a *= 0.35 + 0.65 * smoothstep(0.55 - vUv.y * 0.4, 0.95 - vUv.y * 0.4, v) + (1.0 - v) * 0.25 * (1.0 - vUv.y);
          gl_FragColor = vec4((uSkyColor * 1.1 + uSunColor * 0.15) * 0.9, a * 0.55); }`,
    });
    this.ready = false;
    fetch(url).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) this._build(d); this.ready = true; }).catch(() => { this.ready = true; });
  }
  // a shell or bomb burst at (x, z): what stands close enough is destroyed (and the caller sets it burning)
  hitAt(x, z, big) {
    const out = [], R = 8 + 16 * big;
    for (let gx = Math.floor((x - 60) / 200); gx <= Math.floor((x + 60) / 200); gx++) for (let gz = Math.floor((z - 60) / 200); gz <= Math.floor((z + 60) / 200); gz++) {
      for (const t of this.tgrid.get(`${gx},${gz}`) || []) if (!t.dead && Math.hypot(t.x - x, t.z - z) < t.r + R) { this.destroy(t); out.push(t); }
    }
    return out;
  }
  destroy(t) { t.dead = true; this.deadData[t.id * 4] = 255; this.deadTex.needsUpdate = true; if (this.onDestroyed) this.onDestroyed(t); }
  // something still standing near the flock's path to aim at (military sites first), not too near the camera
  nearTarget(F, cam, safe) {
    const sx = -F.tz, sz = F.tx, pick = [];
    for (let gx = Math.floor((F.x - 2200) / 200); gx <= Math.floor((F.x + 2200) / 200); gx++) for (let gz = Math.floor((F.z - 2200) / 200); gz <= Math.floor((F.z + 2200) / 200); gz++) {
      for (const t of this.tgrid.get(`${gx},${gz}`) || []) {
        if (t.dead) continue;
        const u = (t.x - F.x) * F.tx + (t.z - F.z) * F.tz, v = (t.x - F.x) * sx + (t.z - F.z) * sz;
        if (u > -400 && u < 2000 && Math.abs(v) < 1600 && Math.hypot(t.x - cam.x, t.z - cam.z) > safe) pick.push(t);
      }
    }
    if (!pick.length) return null;
    const mil = pick.filter((t) => t.mil), L = mil.length && Math.random() < 0.6 ? mil : pick;
    return L[Math.floor(Math.random() * L.length)];
  }
  _build(d) {
    const ga = this.groundAt;
    // ---- static pieces, merged per 2 km block
    const blocks = new Map();
    const add = (x, z, geos) => { const k = `${Math.floor(x / 2000)},${Math.floor(z / 2000)}`; (blocks.get(k) || blocks.set(k, []).get(k)).push(...geos); };
    const tag = (L, from, id, ruin) => { for (let k = from; k < L.length; k++) L[k].userData = { b: [id, ruin] }; };
    const target = (o) => { o.id = this.targets.length + 1; this.targets.push(o); const k = `${Math.floor(o.x / 200)},${Math.floor(o.z / 200)}`; (this.tgrid.get(k) || this.tgrid.set(k, []).get(k)).push(o); return o.id; };
    d.buildings.forEach((b, i) => {
      const L = [];
      if (b.r) { building(L, b, ga, i * 1.37 + 0.5); add(b.p[0][0], b.p[0][1], L); return; }
      let cx = 0, cz = 0, r = 0; for (const [x, z] of b.p) { cx += x / b.p.length; cz += z / b.p.length; } for (const [x, z] of b.p) r = Math.max(r, Math.hypot(x - cx, z - cz));
      const id = target({ x: cx, z: cz, r, y: ga(cx, cz), h: b.h, kind: 'house' });
      building(L, b, ga, i * 1.37 + 0.5); tag(L, 0, id, 0);
      const n0 = L.length; building(L, { ...b, r: 1 }, ga, i * 1.37 + 0.5); tag(L, n0, id, 1);
      add(b.p[0][0], b.p[0][1], L);
    });
    // German military sites beside the route (flak batteries, dumps, camps), every ~1.1 km
    if (this.route) {
      const { AT, L: RL, waterMask } = this.route, kinds = ['flak', 'dump', 'camp', 'dump', 'flak', 'camp'];
      let n = 0;
      for (let s = 1400; s < RL - 600; s += 1050 + rand(s) * 300) {
        const a = AT(s), side = n % 2 ? 1 : -1;
        for (let tr = 0; tr < 6; tr++) {
          const off = side * (280 + rand(s + tr) * 380), x0 = a.x - a.tz * off + a.tx * (tr * 60), z0 = a.z + a.tx * off + a.tz * (tr * 60);
          const near = this.targets.some((t) => t.kind === 'house' && Math.hypot(t.x - x0, t.z - z0) < 70);
          if (near || [[0, 0], [40, 40], [-40, 40], [40, -40], [-40, -40]].some(([dx, dz]) => waterMask(x0 + dx, z0 + dz))) continue;
          const kind = kinds[n % kinds.length], rot = rand(s * 0.7) * Math.PI;
          for (const [piece, dx, dz] of SITES[kind]) {
            const x = x0 + Math.cos(rot) * dx + Math.sin(rot) * dz, z = z0 - Math.sin(rot) * dx + Math.cos(rot) * dz, y = ga(x, z) - 0.15;
            const S = [], Rr = []; MIL[piece](S, Rr, x, y, z, rot + (piece === 'flak' ? rand(x) * 6 : 0));
            const id = target({ x, z, r: piece === 'hut' ? 11 : 6, y, h: 3, kind: piece, mil: true, ammo: AMMO[piece] || 0 });
            for (const g of S) g.userData = { b: [id, 0] }; for (const g of Rr) g.userData = { b: [id, 1] };
            add(x, z, [...S, ...Rr]);
          }
          n++; break;
        }
      }
    }
    for (const c of d.churches) { if (c.len < 30) continue; const L = []; church(L, c, ga, c.name === 'Carentan'); add(c.c[0], c.c[1], L); }
    for (const b of d.bridges) { const L = []; bailey(L, b, ga); add(b.c[0], b.c[1], L); }
    const vgeo = {};
    for (const [kind, x, z, rot, wreck] of d.vehicles) {
      const key = kind + wreck;
      if (!vgeo[key]) { const L = VEH[kind](!!wreck); vgeo[key] = merge(L, wreck ? BURNT : null); }
      const g = vgeo[key].clone();
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, ga(x, z) - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(wreck ? 0.04 : 0, rot, wreck ? -0.05 : 0)), new THREE.Vector3(1, 1, 1)));
      add(x, z, [g]);
    }
    // ---- craft already ashore: Higgins boats, LCTs and DUKWs run up on the sand along Utah Beach with
    // their ramps down; some knocked about by German fire (holed, burnt out, slewed round)
    const shore = [], cgeo = {};
    for (let z = -7700; z < -4350; z += 32) {
      let x = 2600; while (x < 6500 && ga(x, z) > this.seaLevel + 0.12) x += 6;
      if (x < 6500 && x > 2700) shore.push([x, z]);
    }
    this.beached = [];
    shore.forEach(([x, z], i) => {
      const r = rand(i * 3.7 + 1); if (r < 0.32) return;
      const kind = r < 0.55 ? 'lcvp' : r < 0.85 ? 'lcvp' : r < 0.94 ? 'lct' : 'dukw', damaged = rand(i * 1.3) < 0.2 && kind !== 'dukw';
      const off = kind === 'lct' ? 14 : kind === 'dukw' ? -10 : 2, px = x + off + (rand(i) - 0.5) * 6, pz = z + (rand(i + 9) - 0.5) * 10;
      const y = Math.max(ga(px, pz) + (kind === 'lct' ? 0.5 : 0.25), this.seaLevel - (kind === 'lct' ? 0.9 : 0.5));
      const rot = -Math.PI / 2 + (rand(i + 4) - 0.5) * (damaged ? 1.4 : 0.35);
      const key = kind + (damaged ? 'D' : '');
      if (!cgeo[key]) cgeo[key] = merge(kind === 'lct' ? lct(damaged) : kind === 'dukw' ? dukw() : lcvp(damaged), damaged ? BURNT : null);
      const g = cgeo[key].clone();
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(px, y - (damaged ? 0.3 : 0), pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(damaged ? 0.06 : 0.02, rot, damaged ? 0.1 : 0.02)), new THREE.Vector3(1, 1, 1)));
      add(px, pz, [g]);
      if (damaged) this.beached.push([px, y + 1.5, pz]);
    });
    if (this.onBeached) this.onBeached(this.beached);
    for (const [, geos] of blocks) { const m = new THREE.Mesh(merge(geos), this.dmat); this.group.add(m); }
    // ---- ships at anchor, instanced by kind
    const byKind = {};
    // the rest of Force U off Utah: fire-support ships, LSTs and transports in bands out from the
    // beach, and close in the LCIs, rocket craft and LCTs waiting their turn (placed on the sea, apart)
    const fleet = d.ships.slice(), wm = this.route && this.route.waterMask;
    if (wm) {
      const shoreX = (z) => { let x = 2600; while (x < 7000 && ga(x, z) > this.seaLevel + 0.12) x += 10; return x; };
      const sea = (x, z, r) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => wm(x + a, z + b) === 1) && x < 9000;
      let seed = 11; const sr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const place = (kind, n, d0, d1, gap, rot0, rotJ, z0 = -9000, z1 = -4300) => {
        for (let k = 0, tries = 0; k < n && tries < n * 40; tries++) {
          const z = z0 + sr() * (z1 - z0), x = shoreX(z) + d0 + sr() * (d1 - d0);
          if (!sea(x, z, gap * 0.4) || fleet.some((s) => Math.hypot(s[1] - x, s[2] - z) < gap)) continue;
          fleet.push([kind, x, z, rot0 + (sr() - 0.5) * rotJ]); k++;
        }
      };
      place('lci', 12, 300, 1100, 70, -Math.PI / 2, 0.6); place('lctr', 6, 450, 1000, 80, -Math.PI / 2, 0.3); place('lctA', 10, 250, 1200, 70, -Math.PI / 2, 0.8);
      place('pc', 5, 700, 1800, 120, -0.4, 1.2); place('destroyer', 6, 1200, 2600, 220, -0.3, 0.6); place('lst', 12, 1300, 2800, 150, -0.6, 0.8);
      place('apa', 10, 2800, 4600, 260, -0.4, 0.5); place('liberty', 6, 3000, 4800, 240, -0.4, 0.5); place('cruiser', 1, 3600, 4600, 400, -0.3, 0.3);
      this.fleetExtra = fleet.slice(d.ships.length);
      if (this.onShips) this.onShips(this.fleetExtra);
    }
    const LEN = { battleship: 177, cruiser: 180, destroyer: 114, liberty: 135, lst: 100, lci: 48, apa: 140, lctr: 34, pc: 54, lctA: 34 };
    this.radarShips = fleet.map(([kind, x, z, rot]) => ({ x, z, len: LEN[kind] || 60, heading: Math.atan2(Math.sin(rot), -Math.cos(rot)) }));
    for (const [kind, x, z, rot] of fleet) (byKind[kind] = byKind[kind] || []).push([x, this.seaLevel - (kind === 'lctA' || kind === 'lctr' ? 0.9 : 0), z, rot]);
    for (const k in byKind) this.group.add(instances(merge(SHIP[k]()), this.mat, byKind[k]));
    // ---- landing craft: each runs between the ship line and the beach, waits, and goes back
    this.craftMesh = {};
    const byC = {};
    const craftList = d.craft.slice();
    if (wm) {
      let seed = 29; const sr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0, tries = 0; i < 34 && tries < 400; tries++) {
        const z = -8600 + sr() * 4300; let x1 = 2600; while (x1 < 7000 && ga(x1, z) > this.seaLevel + 0.12) x1 += 10;
        const x0 = x1 + 900 + sr() * 1900; if (wm(x0, z) !== 1 || x0 > 9000) continue;
        craftList.push([i < 26 ? 'lcvp' : 'lci', x0, z, x1 + (i < 26 ? 25 : 45), z + (sr() - 0.5) * 60]); i++;
      }
    }
    craftList.forEach((c, i) => {
      const [kind, x0, z0, x1, z1] = c, L = Math.hypot(x1 - x0, z1 - z0);
      (byC[kind] = byC[kind] || []).push(i);
      this.craft.push({ kind, x0, z0, x1, z1, L, phase: rand(i + 3) * 1000, idx: byC[kind].length - 1 });
    });
    for (const k in byC) { const m = new THREE.InstancedMesh(merge(CRAFT[k][0]()), this.mat, byC[k].length); m.frustumCulled = false; this.craftMesh[k] = m; this.group.add(m); }
    const wg = new THREE.PlaneGeometry(1, 1); wg.rotateX(-Math.PI / 2); wg.translate(0, 0, -0.5);
    this.wake = new THREE.InstancedMesh(wg, this.wakeMat, craftList.length); this.wake.frustumCulled = false; this.wake.renderOrder = 2; this.group.add(this.wake);

    this._o = new THREE.Object3D();
  }
  update(t) {
    if (!this.wake) return;
    const o = this._o;
    this.craft.forEach((c, i) => {
      const sp = CRAFT[c.kind][1], run = c.L / sp, wait = 50, cyc = 2 * (run + wait);
      const u = (t + c.phase) % cyc;
      let f, dir, moving = true;
      if (u < run) { f = u / run; dir = 1; } else if (u < run + wait) { f = 1; dir = 1; moving = false; } else if (u < 2 * run + wait) { f = 1 - (u - run - wait) / run; dir = -1; } else { f = 0; dir = -1; moving = false; }
      const x = c.x0 + (c.x1 - c.x0) * f, z = c.z0 + (c.z1 - c.z0) * f;
      const hd = Math.atan2((c.x1 - c.x0) * dir, (c.z1 - c.z0) * dir);
      const bob = Math.sin(t * 1.3 + i) * 0.12;
      o.position.set(x, this.seaLevel - CRAFT[c.kind][2] + bob, z); o.rotation.set(Math.sin(t * 0.9 + i) * 0.025, hd, Math.sin(t * 1.1 + i * 2) * 0.03); o.scale.set(1, 1, 1); o.updateMatrix();
      this.craftMesh[c.kind].setMatrixAt(c.idx, o.matrix);
      const big = c.kind === 'lct' || c.kind === 'lci', len = big ? 60 : 32, wid = big ? 14 : 6;
      o.position.set(x, this.seaLevel + 0.05, z); o.rotation.set(0, hd, 0); o.scale.set(moving ? wid : 0.001, 1, moving ? len : 0.001);
      o.translateZ(c.kind === 'lct' ? -16 : c.kind === 'lci' ? -22 : -4); o.updateMatrix();
      this.wake.setMatrixAt(i, o.matrix);
    });
    for (const k in this.craftMesh) this.craftMesh[k].instanceMatrix.needsUpdate = true;
    this.wake.instanceMatrix.needsUpdate = true;
  }
}
