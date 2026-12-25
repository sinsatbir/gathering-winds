// Boats on the lakes. Each lake gets a fleet that fits it:
//   - small mountain lakes (Oeschinensee): rowing boats only, drifting slowly (no motors allowed there)
//   - big lakes (Lake Thun): jet skis, motorboats, sailboats and large white passenger ships
// Boats wander between random points on their own lake, keep clear of the shore, bob on the
// water and leave curved foam wakes that spread and fade behind them.
import * as THREE from 'three';
import { NOISE, ATMOS } from './glsl.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WATERS, waterMask, height, inArea } from './world.js';

// parts: 0 hull (instance colour), 1 white superstructure/deck, 2 windows, 3 sail, 4 people/dark, 5 wood, 6 funnel
function box(sx, sy, sz, x, y, z, part) {
  const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y + sy / 2, z);
  return tag(g, part);
}
function tag(g, part) {
  g = g.index ? g.toNonIndexed() : g;
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}
// a hull: tapered to a bow at +z, narrower at the keel, sitting with its deck at y = h - draft
function hull(len, w, h, draft, part = 0, sharp = 0.45) {
  const g = new THREE.BoxGeometry(w, h, len, 1, 1, 6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i); const y = p.getY(i), z = p.getZ(i);
    const t = z / len + 0.5;                                   // 0 stern .. 1 bow
    if (t > 1 - sharp) x *= Math.max(0.03, 1 - Math.pow((t - (1 - sharp)) / sharp, 1.6));
    if (y < 0) x *= 0.62;                                      // V-shaped underside
    p.setXYZ(i, x, y + h / 2 - draft, z);
  }
  return tag(g, part);
}
function sail(foot, luff, x0, z0, part = 3) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, 1.4, z0, x0, 1.4 + luff, z0, x0, 1.4, z0 - foot], 3));
  return tag(g, part);
}
const merge = (parts) => mergeGeometries(parts);

const TYPES = {
  rowboat: {
    geo: () => merge([hull(4.2, 1.4, 0.55, 0.2, 5, 0.35), box(1.3, 0.05, 0.4, 0, 0.3, 0.3, 5), box(0.45, 0.75, 0.4, 0, 0.3, 0.2, 4), box(0.4, 0.6, 0.35, 0, 0.3, -1.2, 4)]),
    len: 4.2, w: 1.4, speed: [0.6, 1.3], turn: 0.35, margin: 25, look: 25, fade: [1800, 2800], pause: 0.35, scale: 3.2,
    cols: [[0.78, 0.5, 0.26], [0.85, 0.58, 0.3], [0.82, 0.2, 0.14], [0.95, 0.94, 0.9], [0.9, 0.72, 0.22]],
  },
  jetski: {
    geo: () => merge([hull(3.1, 1.15, 0.65, 0.25, 0, 0.5), box(0.7, 0.12, 1.4, 0, 0.4, -0.3, 1), box(0.42, 0.95, 0.38, 0, 0.45, -0.45, 4)]),
    len: 3.1, w: 1.15, speed: [13, 19], turn: 1.4, margin: 60, look: 60, fade: [1600, 2600], pause: 0, scale: 2.2,
    cols: [[0.9, 0.9, 0.88], [0.85, 0.75, 0.1], [0.15, 0.35, 0.75], [0.8, 0.15, 0.12], [0.1, 0.1, 0.12]],
  },
  motorboat: {
    geo: () => merge([hull(7.4, 2.5, 1.1, 0.4, 0, 0.42), box(2.1, 0.12, 4.6, 0, 0.7, -0.9, 1), box(1.9, 0.6, 1.6, 0, 0.82, 0.6, 2), box(0.45, 0.8, 0.4, 0.4, 0.8, -1.4, 4), box(0.45, 0.8, 0.4, -0.5, 0.8, -2.4, 4)]),
    len: 7.4, w: 2.5, speed: [8, 14], turn: 0.55, margin: 90, look: 110, fade: [1800, 2800], pause: 0.1, scale: 1.7,
    cols: [[0.93, 0.93, 0.91], [0.95, 0.95, 0.93], [0.13, 0.2, 0.35], [0.62, 0.64, 0.66], [0.9, 0.9, 0.88]],
  },
  sailboat: {
    geo: () => merge([hull(9, 2.9, 1.2, 0.45, 0, 0.45), box(1.8, 0.5, 2.6, 0, 0.75, -0.6, 1), box(0.16, 12.5, 0.16, 0, 0.75, 0.9, 4),
      sail(3.9, 11, 0, 0.75, 3), sail(2.8, 9.5, 0, 4.2, 3), box(0.4, 0.8, 0.4, 0.5, 0.75, -3.2, 4)]),
    len: 9, w: 2.9, speed: [2.8, 5], turn: 0.25, margin: 120, look: 150, fade: [2200, 3300], pause: 0, heel: 0.16, scale: 1.4,
    cols: [[0.95, 0.95, 0.93], [0.93, 0.93, 0.9], [0.2, 0.26, 0.42], [0.92, 0.92, 0.9]],
  },
  tour: {
    // Crater Lake's tour boat: a ~13 m white launch with a fabric canopy on posts over rows of
    // passengers, the pilot's station forward
    geo: () => merge([hull(13, 3.8, 1.4, 0.55, 0, 0.38), box(3.4, 0.15, 10.5, 0, 0.85, -0.6, 1), box(3.6, 0.55, 11, 0, 0.85, -0.6, 0),
      ...[-4.4, -1.6, 1.2, 3.6].map((z) => box(3.0, 0.8, 0.5, 0, 1.0, z - 0.6, 4)),
      ...[[-1.6, -5.6], [1.6, -5.6], [-1.6, 4.4], [1.6, 4.4]].map(([x, z]) => box(0.12, 2.1, 0.12, x, 1.0, z, 1)),
      box(3.7, 0.12, 10.6, 0, 3.1, -0.6, 3), box(1.4, 1.2, 1.3, 0, 1.0, 4.8, 2)]),
    len: 13, w: 3.8, speed: [4.5, 6.5], turn: 0.12, margin: 160, look: 260, fade: [2400, 3800], pause: 0.05, far: 1500,
    cols: [[0.94, 0.94, 0.92]],
  },
  ship: {
    // a lake steamer: white hull with a dark waterline, two passenger decks with window bands,
    // a wheelhouse and a funnel
    geo: () => merge([hull(56, 9, 3.6, 1.6, 0, 0.3), box(7.6, 2.5, 40, 0, 2.0, -3, 1), box(7.7, 0.9, 39, 0, 2.6, -3, 2),
      box(6.2, 2.3, 26, 0, 4.5, -5, 1), box(6.3, 0.8, 25, 0, 5.1, -5, 2), box(4.6, 1.8, 5, 0, 6.8, 7, 1), box(4.7, 0.6, 4.6, 0, 7.6, 7.2, 2),
      box(2.2, 3.4, 2.6, 0, 6.8, -3, 6), box(8.4, 0.25, 44, 0, 4.4, -3, 1)]),
    len: 56, w: 9, speed: [5.5, 7], turn: 0.06, margin: 220, look: 420, fade: [2600, 4200], pause: 0, far: 1800,
    cols: [[0.94, 0.94, 0.92]],
  },
};

// Port of Melbourne and the bay: container ships, a big passenger ferry, tugs, river cruisers on
// the Yarra and the container cranes along the docks (parts 7: stacked containers, 8: crane steel)
const bays = (n, len, w, h, z0, part = 7) => Array.from({ length: n }, (_, i) => box(w, h, len, 0, 0, z0 + i * (len + 1.6), part));
Object.assign(TYPES, {
  container: {
    // a ~200 m container ship: dark hull, twelve bays of containers six high above the deck,
    // the accommodation block and bridge aft, the funnel behind it
    geo: () => {
      const deckY = 8;
      const g = [hull(200, 32, 19, 11, 0, 0.22), box(31, 0.6, 180, 0, deckY - 0.3, 2, 5)];
      for (const p of bays(12, 11.2, 30, 13 + 0, -64)) { p.translate(0, deckY, 0); g.push(p); }
      g.push(box(30, 4, 10, 0, deckY, 85, 0));                                    // forecastle
      g.push(box(30, 20, 15, 0, deckY, -80, 1), box(30.4, 1.6, 15.4, 0, deckY + 16.5, -80, 2), box(30.4, 1.4, 15.4, 0, deckY + 12.5, -80, 2));
      g.push(box(38, 1.2, 5, 0, deckY + 19, -74.5, 1));                           // bridge wings
      g.push(box(6, 9, 6, 0, deckY + 20, -90, 6));                                // funnel
      return merge(g);
    },
    len: 200, w: 32, speed: [4.5, 6.5], turn: 0.03, margin: 320, look: 700, fade: [6000, 8500], pause: 0, far: 2500,
    cols: [[0.12, 0.17, 0.3], [0.45, 0.1, 0.1], [0.1, 0.1, 0.11], [0.15, 0.3, 0.25], [0.18, 0.28, 0.45]],
  },
  ferry: {
    // a big ro-pax ferry: white, a long superstructure of cabin decks with window bands, a dark
    // band along the hull, two funnels aft
    geo: () => merge([hull(185, 28, 16, 6.5, 0, 0.25), box(27, 4, 150, 0, 9.5, -8, 0),
      box(26, 3, 110, 0, 13.5, -8, 1), box(26.2, 1.1, 108, 0, 14.4, -8, 2), box(25, 3, 100, 0, 16.5, -12, 1), box(25.2, 1.1, 98, 0, 17.4, -12, 2),
      box(23, 3, 60, 0, 19.5, 10, 1), box(23.2, 1.2, 58, 0, 20.3, 10, 2), box(30, 2.2, 8, 0, 22.5, 38, 1), box(30.2, 1.0, 8.2, 0, 23.2, 38, 2),
      box(4, 8, 5, 6, 19.5, -40, 6), box(4, 8, 5, -6, 19.5, -40, 6)]),
    len: 185, w: 28, speed: [6, 8], turn: 0.035, margin: 300, look: 650, fade: [6000, 8500], pause: 0, far: 2500,
    cols: [[0.94, 0.94, 0.93]],
  },
  tug: {
    geo: () => merge([hull(28, 10.5, 5, 2.8, 0, 0.35), box(9.5, 0.4, 24, 0, 2.2, -1, 5), box(7, 3, 9, 0, 2.4, 3, 1),
      box(5.5, 2.4, 4.5, 0, 5.4, 4.2, 1), box(5.7, 1.1, 4.7, 0, 6.5, 4.2, 2), box(1.4, 3.2, 1.4, 1.2, 5.4, -0.5, 6), box(1.4, 3.2, 1.4, -1.2, 5.4, -0.5, 6)]),
    len: 28, w: 10.5, speed: [3, 7], turn: 0.2, margin: 140, look: 220, fade: [3500, 5000], pause: 0.2,
    cols: [[0.62, 0.1, 0.08], [0.1, 0.1, 0.12], [0.85, 0.42, 0.08]],
  },
  rivercruise: {
    // the Yarra's river cruisers and water taxis: a long low hull with a glazed cabin and an open
    // deck on top
    geo: () => merge([hull(22, 5.5, 1.8, 0.7, 0, 0.32), box(4.8, 1.9, 15, 0, 1.1, -1, 1), box(4.9, 1.0, 14.6, 0, 1.6, -1, 2),
      box(5.0, 0.15, 15.4, 0, 3.0, -1, 1), ...[-5, -1.5, 2, 5].map((z) => box(4.2, 0.6, 0.5, 0, 3.15, z - 1, 4))]),
    len: 22, w: 5.5, speed: [3, 5], turn: 0.2, margin: 20, look: 40, fade: [3000, 4500], pause: 0.15,
    cols: [[0.95, 0.95, 0.94], [0.18, 0.32, 0.52], [0.86, 0.86, 0.83]],
  },
  crane: {
    // a ship-to-shore container crane on the quay: four legs on rails, the portal beam, the boom
    // reaching out over the water (local +x) and the back-reach over the quay, the machinery house
    geo: () => {
      const g = [];
      for (const x of [-14, 14]) for (const z of [-9, 9]) g.push(box(1.6, 44, 1.6, x, 0, z, 8));
      g.push(box(30, 2.4, 2.2, 0, 13, -9, 8), box(30, 2.4, 2.2, 0, 13, 9, 8), box(32, 3, 22, 0, 44, 0, 8));
      g.push(box(62, 2.6, 2, 31 + 16, 44, -6, 8), box(62, 2.6, 2, 31 + 16, 44, 6, 8), box(62, 0.6, 14, 31 + 16, 46.6, 0, 8));   // boom
      g.push(box(26, 2.6, 2, -26, 44, -6, 8), box(26, 2.6, 2, -26, 44, 6, 8));                                           // back-reach
      g.push(box(10, 6, 10, -30, 47, 0, 1), box(2, 22, 2, 0, 47, -5, 8), box(2, 22, 2, 0, 47, 5, 8));                     // house, A-frame
      g.push(box(4, 3, 4, 20, 40, 0, 2));                                                                              // the driver's cab
      return merge(g);
    },
    len: 60, w: 30, speed: [0, 0], turn: 0, margin: 0, look: 0, fade: [6000, 8500], pause: 0, noBob: true, scale: 1,
    cols: [[0.78, 0.8, 0.82], [0.2, 0.4, 0.65]],
  },
});

// ---- lofted hulls and cambered sails (the bay's yachts, dinghies, catamarans, cruisers, kites)
// a smooth hull from cross-sections: round-bilged, a fine bow rising with the sheer, a transom stern
function loft(len, beam, depth, free, part = 0, opt = {}) {
  const NS = 22, NR = 12, P = [], I = [];
  const bowFine = opt.bow || 1.6, flat = opt.flat || 0;
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;                                         // 0 stern .. 1 bow
    const z = (t - 0.5) * len;
    // half-beam: full aft (a transom ~85% wide), widest a little aft of the middle, fining to the stem
    const w = beam / 2 * (t < 0.45 ? 0.86 + 0.14 * Math.sin(t / 0.45 * Math.PI / 2) : Math.pow(Math.max(0, 1 - (t - 0.45) / 0.55), 1 / bowFine)) + 0.02;
    const sheer = free + Math.pow(t, 2.5) * free * 0.45;     // the deck line rises toward the bow
    const keel = -depth * (t > 0.8 ? Math.max(0.15, 1 - (t - 0.8) / 0.2) : 1) * (t < 0.06 ? 0.7 : 1);
    for (let j = 0; j <= NR; j++) {
      const a = j / NR * Math.PI, sa = Math.sin(a);
      const x = -Math.cos(a) * w * (1 - (0.12 + 0.2 * flat) * sa);
      const y = sheer + (keel - sheer) * Math.pow(sa, flat ? 0.35 : 0.75);
      P.push(x, y, z);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) {
    const a = i * (NR + 1) + j, b = a + NR + 1;
    I.push(a, a + 1, b, a + 1, b + 1, b);
  }
  // deck: a lid along the sheer, and the transom
  const o = P.length / 3;
  for (let i = 0; i <= NS; i++) { const k0 = (i * (NR + 1)) * 3, k1 = (i * (NR + 1) + NR) * 3; P.push(P[k0], P[k0 + 1], P[k0 + 2], P[k1], P[k1 + 1], P[k1 + 2]); }
  for (let i = 0; i < NS; i++) { const a = o + i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  for (let j = 1; j < NR - 1; j++) I.push(0, j, j + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  return tag(g, part);
}
// a sail as a curved sheet: tack at (x0, y0, z0), luff up the mast, foot aft along the boom; `camber`
// is the depth of the belly (to one side, +x), the leech curves out a little (roach)
function csail(foot, luff, z0, y0, camber, part = 3, opt = {}) {
  const NU = 6, NV = 8, P = [], I = [];
  for (let v = 0; v <= NV; v++) for (let u = 0; u <= NU; u++) {
    const fv = v / NV, fu = u / NU;
    const width = foot * (1 - fv) * (1 + (opt.roach || 0.08) * Math.sin(fv * Math.PI));
    const z = z0 - fu * width + (opt.rake || 0) * fv * luff;
    const y = y0 + fv * luff;
    const belly = camber * width * 4 * fu * (1 - fu) * (0.6 + 0.4 * Math.sin((1 - fv) * Math.PI / 2));
    P.push(belly, y, z);
  }
  for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const a = v * (NU + 1) + u, b = a + NU + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  return tag(g, part);
}
// a spinnaker: a big balloon of cloth ahead of the bow (part 10: striped in the boat's two colours)
function spinnaker(h, w, z0, y0) {
  const NU = 8, NV = 10, P = [], I = [];
  for (let v = 0; v <= NV; v++) for (let u = 0; u <= NU; u++) {
    const fv = v / NV, fu = u / NU - 0.5;
    const ww = w * Math.sin(Math.min(1, fv * 1.15) * Math.PI * 0.95 + 0.1) * (1 - fv * 0.35);
    P.push(fu * ww, y0 + fv * h, z0 + Math.cos(fu * Math.PI) * ww * 0.45 + Math.sin(fv * Math.PI) * 1.2);
  }
  for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const a = v * (NU + 1) + u, b = a + NU + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  return tag(g, 10);
}
const rod = (x0, y0, z0, x1, y1, z1, r, part = 11) => {
  const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  const g = new THREE.CylinderGeometry(r, r, L, 5, 1, true);
  g.translate(0, L / 2, 0);
  const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
  g.translate(x0, y0, z0);
  return tag(g, part);
};
// sail colours: mostly white and cream Dacron, some tan, grey laminate and black racing sails;
// spinnakers in bright pairs
const SAILS = [[0.96, 0.95, 0.92], [0.97, 0.96, 0.93], [0.93, 0.9, 0.82], [0.95, 0.94, 0.9], [0.78, 0.62, 0.45], [0.55, 0.56, 0.58], [0.16, 0.16, 0.18], [0.96, 0.95, 0.92]];
const BRIGHT = [[0.85, 0.12, 0.12], [0.1, 0.25, 0.7], [0.95, 0.75, 0.1], [0.1, 0.55, 0.3], [0.9, 0.4, 0.1], [0.55, 0.15, 0.6], [0.95, 0.95, 0.95], [0.05, 0.6, 0.75]];
Object.assign(TYPES, {
  yacht: {
    // a ~11 m cruising sloop: white or navy hull, cabin top with windows, 15 m mast, boom, mainsail and genoa
    geo: () => merge([loft(11, 3.6, 1.0, 1.0, 0, { bow: 1.4 }), box(2.2, 0.6, 3.8, 0, 1.0, 0.2, 1), box(2.25, 0.22, 3.6, 0, 1.25, 0.2, 2),
      rod(0, 1.0, 1.6, 0, 16.5, 1.6, 0.09), rod(0, 2.6, 1.6, 0, 2.6, -3.6, 0.07), rod(0, 16.4, 1.6, 0, 1.2, 5.4, 0.015), rod(0, 16.4, 1.6, 0, 1.2, -5.2, 0.015),
      csail(5.1, 13.4, 1.45, 2.7, 0.1, 3), csail(4.3, 14.0, 5.35, 1.3, 0.12, 9, { roach: -0.05, rake: -0.27 }),
      box(0.5, 0.9, 0.4, 0.4, 1.0, -3.6, 4), box(0.45, 0.85, 0.4, -0.5, 1.0, -2.6, 4)]),
    len: 11, w: 3.6, speed: [2.6, 4.6], turn: 0.22, margin: 120, look: 160, fade: [2600, 3800], pause: 0, heel: 0.2, scale: 1.15,
    cols: [[0.95, 0.95, 0.93], [0.95, 0.95, 0.93], [0.93, 0.93, 0.9], [0.12, 0.17, 0.32], [0.5, 0.1, 0.1], [0.2, 0.32, 0.3]], sails: SAILS,
  },
  spinyacht: {
    // a yacht running downwind under a spinnaker
    geo: () => merge([loft(12, 3.7, 1.1, 1.05, 0, { bow: 1.5 }), box(2.2, 0.55, 3.8, 0, 1.05, 0.4, 1), box(2.25, 0.2, 3.6, 0, 1.3, 0.4, 2),
      rod(0, 1.0, 1.8, 0, 17.5, 1.8, 0.09), rod(0, 2.6, 1.8, 0, 2.6, -3.8, 0.07), rod(0, 2.0, 1.8, 0, 2.0, 7.4, 0.05),
      csail(5.4, 14.3, 1.65, 2.7, 0.14, 3), spinnaker(14.5, 9.5, 8.2, 2.6),
      box(0.5, 0.9, 0.4, 0.4, 1.05, -4.0, 4), box(0.45, 0.85, 0.4, -0.5, 1.05, -2.8, 4), box(0.45, 0.85, 0.4, 0.2, 1.05, 3.4, 4)]),
    len: 12, w: 3.7, speed: [3.5, 5.5], turn: 0.18, margin: 140, look: 180, fade: [2800, 4000], pause: 0, heel: 0.08, scale: 1.15,
    cols: [[0.95, 0.95, 0.93], [0.1, 0.12, 0.2], [0.95, 0.95, 0.93], [0.6, 0.62, 0.64]], sails: SAILS.slice(0, 4), jibs: BRIGHT,
  },
  dinghy: {
    // a single-handed racing dinghy: a 4.2 m hull, one sail on a bendy mast, the sailor hiking out
    geo: () => merge([loft(4.2, 1.4, 0.25, 0.35, 0, { bow: 1.2, flat: 1 }), rod(0, 0.3, 0.9, 0, 6.6, 0.9, 0.04), rod(0, 1.0, 0.9, 0, 1.0, -1.8, 0.03),
      csail(2.7, 5.3, 0.85, 1.1, 0.13, 3), box(0.42, 0.42, 0.9, -0.95, 0.35, -0.9, 4), box(0.3, 0.5, 0.3, -1.25, 0.55, -0.6, 4)]),
    len: 4.2, w: 1.4, speed: [2.5, 4.5], turn: 0.5, margin: 60, look: 70, fade: [1600, 2500], pause: 0, heel: 0.28, scale: 1.5,
    cols: [[0.95, 0.95, 0.93], [0.9, 0.9, 0.88], [0.85, 0.75, 0.2], [0.2, 0.4, 0.7]], sails: [...SAILS.slice(0, 3), ...BRIGHT], zoneStrong: true,
  },
  catamaran: {
    // a sports catamaran: two slim hulls, a trampoline between, mainsail and jib
    geo: () => {
      const a = loft(6, 0.8, 0.45, 0.45, 0, { bow: 2.2 }), b = loft(6, 0.8, 0.45, 0.45, 0, { bow: 2.2 });
      a.translate(-1.25, 0, 0); b.translate(1.25, 0, 0);
      return merge([a, b, box(2.6, 0.06, 3.2, 0, 0.42, -0.4, 4), rod(-1.3, 0.5, 1.1, 1.3, 0.5, 1.1, 0.05), rod(-1.3, 0.5, -2.0, 1.3, 0.5, -2.0, 0.05),
        rod(0, 0.5, 1.1, 0, 9.4, 1.1, 0.06), csail(2.9, 8.2, 1.05, 0.9, 0.12, 3, { roach: 0.25 }), csail(2.4, 6.6, 2.9, 0.6, 0.1, 9, { rake: -0.27 }),
        box(0.4, 0.4, 0.8, 1.6, 0.5, -1.0, 4)]);
    },
    len: 6, w: 3.4, speed: [4.5, 8], turn: 0.4, margin: 80, look: 110, fade: [2000, 3000], pause: 0, heel: 0.06, scale: 1.4,
    cols: [[0.95, 0.95, 0.93], [0.15, 0.3, 0.6], [0.8, 0.15, 0.1]], sails: [[0.96, 0.95, 0.92], ...BRIGHT], jibs: [[0.96, 0.95, 0.92], ...BRIGHT],
  },
  cruiser: {
    // a motor cruiser: a deep-vee hull, a long glazed saloon, the flybridge on top with its
    // windscreen and bimini, a swim platform at the stern
    geo: () => merge([loft(14, 4.4, 1.1, 1.6, 0, { bow: 1.2 }), box(3.8, 1.9, 7.2, 0, 1.6, -0.9, 1), box(3.85, 0.85, 7.0, 0, 2.3, -0.9, 2),
      box(3.2, 0.9, 4.6, 0, 3.5, -1.4, 1), box(3.0, 0.5, 0.2, 0, 4.4, 0.8, 2), box(3.1, 0.12, 3.0, 0, 5.8, -1.8, 1),
      rod(-1.4, 4.4, -0.4, -1.4, 5.8, -0.4, 0.04), rod(1.4, 4.4, -0.4, 1.4, 5.8, -0.4, 0.04), rod(-1.4, 4.4, -3.2, -1.4, 5.8, -3.2, 0.04), rod(1.4, 4.4, -3.2, 1.4, 5.8, -3.2, 0.04),
      box(4.0, 0.2, 1.4, 0, 0.35, -7.4, 5), rod(0, 5.8, -1.0, 0, 7.4, -1.6, 0.04)]),
    len: 14, w: 4.4, speed: [7, 13], turn: 0.4, margin: 110, look: 160, fade: [2400, 3600], pause: 0.1, scale: 1.1,
    cols: [[0.96, 0.96, 0.94], [0.95, 0.95, 0.93], [0.1, 0.12, 0.18], [0.55, 0.58, 0.62]],
  },
  kitesurf: {
    // a kitesurfer: board, rider leaning back on the bar, the lines up to an arc-shaped kite ~20 m downwind and up
    geo: () => {
      const g = [box(0.45, 0.06, 1.5, 0, 0.0, 0, 0), box(0.32, 1.1, 0.25, 0, 0.06, -0.1, 4), box(0.25, 0.3, 0.25, 0, 1.16, -0.18, 4),
        rod(0, 1.0, 0.2, -0.3, 14.5, 9.0, 0.012), rod(0, 1.0, 0.2, 0.3, 14.5, 9.0, 0.012)];
      // the kite: a curved arc of cloth
      const NU = 12, P = [], I = [];
      for (let v = 0; v <= 1; v++) for (let u = 0; u <= NU; u++) {
        const a = (u / NU - 0.5) * 2.4, r = 4.2;
        P.push(Math.sin(a) * r, 14.5 + Math.cos(a) * r * 0.85 - (v ? 0 : 0.0), 9.0 + v * 2.2 + Math.abs(Math.sin(a)) * 0.6);
      }
      for (let u = 0; u < NU; u++) I.push(u, u + NU + 1, u + 1, u + 1, u + NU + 1, u + NU + 2);
      const k = new THREE.BufferGeometry(); k.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); k.setIndex(I);
      g.push(tag(k, 12));
      return merge(g);
    },
    len: 1.5, w: 0.5, speed: [7, 11], turn: 0.9, margin: 30, look: 50, fade: [1500, 2400], pause: 0, heel: 0.15, scale: 1.6,
    cols: [[0.1, 0.1, 0.12], [0.85, 0.75, 0.2], [0.2, 0.45, 0.8]], sails: BRIGHT, jibs: BRIGHT,
    zone: [400, 4550, 700],
  },
});

const TRAIL = 28, TRAIL_DT = 0.22;

export class Boats {
  constructor(scene, uniforms, rng) {
    this.scene = scene; this.u = uniforms; this.rng = rng;
    this.boats = []; this.meshes = {};
    for (const W of WATERS) {
      const area = W.lake.rx * W.lake.rz * 4;
      // a lake may say what sails on it (Crater Lake: only the park's tour boats and a work boat)
      const fleet = W.fleet || (area > 4e6
        ? { ship: 2, sailboat: 5, motorboat: 6, jetski: 5 }
        : area > 2e5 ? { rowboat: 6 } : {});
      for (const [type, n] of Object.entries(fleet)) for (let i = 0; i < n; i++) this._spawn(W, type);
      for (const B of W.berths || []) {
        const T = TYPES[B.type]; if (!T) continue;
        this.boats.push({ type: B.type, W, T, x: B.x, z: B.z, yaw: B.yaw, v: 0, vmax: 0, berth: true, col: B.col || T.cols[Math.floor(this.rng() * T.cols.length)],
          ph: this.rng() * 6.28, wait: 0, target: null, trail: [], trailT: 0 });
      }
    }
    if (!this.boats.length) return;
    for (const type of Object.keys(TYPES)) {
      const list = this.boats.filter((b) => b.type === type);
      if (!list.length) continue;
      const geo = TYPES[type].geo();
      geo.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(list.length).fill(1), 1).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.InstancedMesh(geo, this._material(), list.length);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false;
      const c = new THREE.Color();
      // sail and second-sail colours per boat (white for the types without their own palette)
      const sa = new Float32Array(list.length * 3), ja = new Float32Array(list.length * 3);
      list.forEach((b, i) => {
        const T = TYPES[type], s1 = T.sails ? T.sails[Math.floor(this.rng() * T.sails.length)] : [0.96, 0.95, 0.92];
        const s2 = T.jibs ? T.jibs[Math.floor(this.rng() * T.jibs.length)] : this.rng() < 0.8 ? s1 : [0.96, 0.95, 0.92];
        sa.set(s1, i * 3); ja.set(s2, i * 3);
      });
      geo.setAttribute('aSail', new THREE.InstancedBufferAttribute(sa, 3));
      geo.setAttribute('aJib', new THREE.InstancedBufferAttribute(ja, 3));
      list.forEach((b, i) => { b.mesh = m; b.idx = i; m.setColorAt(i, c.setRGB(...b.col)); });
      m.instanceColor.needsUpdate = true;
      m.visible = this.enabled !== false;
      this.scene.add(m); this.meshes[type] = m;
    }
    this._wakes();
  }

  // a point well inside lake W: on its water, deep enough, and with water all round within `margin`
  _ok(W, x, z, margin) {
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
      const px = x + dx * margin, pz = z + dz * margin;
      if (waterMask(px, pz) !== W.id || height(px, pz) > W.level - 0.2) return false;
    }
    return true;
  }
  _randomPoint(W, margin, from, minD = 0, zone = null) {
    for (let k = 0; k < 200; k++) {
      let x = W.lake.x + (this.rng() * 2 - 1) * W.lake.rx, z = W.lake.z + (this.rng() * 2 - 1) * W.lake.rz;
      if (zone) { const a = this.rng() * 6.283, r = Math.sqrt(this.rng()) * zone[2]; x = zone[0] + Math.cos(a) * r; z = zone[1] + Math.sin(a) * r; if (from && minD) minD = Math.min(minD, zone[2] * 0.6); }
      if (from && Math.hypot(x - from.x, z - from.z) < minD) continue;
      if (!inArea(x, z)) continue;                         // (a map's flying area: boats sail where they can be seen)
      if (this._ok(W, x, z, margin)) return { x, z };
    }
    return null;
  }
  _spawn(W, type) {
    const T = TYPES[type];
    const p = W.path ? (() => { const q = W.path[Math.floor(this.rng() * W.path.length)]; return { x: q[0], z: q[1] }; })() : this._randomPoint(W, T.margin, null, 0, T.zone);
    if (!p) return;
    const b = {
      type, W, T, x: p.x, z: p.z, yaw: this.rng() * 6.28, v: 0, vmax: T.speed[0] + this.rng() * (T.speed[1] - T.speed[0]),
      col: T.cols[Math.floor(this.rng() * T.cols.length)], ph: this.rng() * 6.28, wait: 0, target: null, trail: [], trailT: 0,
    };
    b.target = this._randomPoint(W, T.margin, b, T.far || T.look * 2, T.zone);
    b.v = b.vmax * (0.6 + this.rng() * 0.3);   // already under way
    this.boats.push(b);
  }

  _material() {
    return new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute float aPart; attribute float aFade; attribute vec3 aSail; attribute vec3 aJib;
        varying vec3 vN; varying vec3 vC; varying vec3 vW; varying vec3 vL; varying float vPart; varying float vFade; varying vec3 vS; varying vec3 vJ;
        void main(){
          vS = aSail; vJ = aJib;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vC = instanceColor; vPart = aPart; vFade = aFade;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vN; varying vec3 vC; varying vec3 vW; varying vec3 vL; varying float vPart; varying float vFade; varying vec3 vS; varying vec3 vJ;
        uniform vec3 uPhotoLight; uniform float uNight;
        ${NOISE}
        ${ATMOS}
        void main(){
          if (vFade < 0.02) discard;
          vec3 n = normalize(vN);
          if (!gl_FrontFacing) n = -n;
          float up = step(0.6, n.y);
          vec3 alb = vC;
          float glow = 0.0;
          if (vPart < 0.5) {
            // hull: a dark band at the waterline and below, a lighter deck on top
            alb = mix(alb, vec3(0.12, 0.16, 0.22), 1.0 - step(0.08, vL.y + 0.0));
            alb = mix(alb, vec3(0.8, 0.78, 0.74), up * 0.6);
          }
          else if (vPart < 1.5) alb = vec3(0.93, 0.93, 0.91);
          else if (vPart < 2.5) { alb = mix(vec3(0.06, 0.08, 0.1), vec3(0.85), up); glow = 1.0 - up; }
          else if (vPart < 3.5) {
            // mainsail: its own colour, horizontal panel seams, a darker band of battens, light through it
            alb = (length(vS) > 0.01 ? vS : vec3(0.96, 0.95, 0.92)) * (0.94 + 0.06 * step(0.12, fract(vL.y / 1.1)));
          }
          else if (vPart < 4.5) alb = vec3(0.12, 0.11, 0.12);
          else if (vPart < 5.5) alb = mix(vec3(0.62, 0.42, 0.24), vC, 0.75);
          else if (vPart < 6.5) alb = mix(vec3(0.85, 0.7, 0.12), vec3(0.08), step(2.0, vL.y - 6.8));
          else if (vPart < 7.5) {
            // stacked containers: 2.44 m wide, 2.6 m high, 12.2 m long boxes, each its owner's colour,
            // the corrugated sides showing as fine ribs, dark gaps between them
            vec3 cell = floor(vec3(vL.x / 2.44, vL.y / 2.6, vL.z / 6.1));
            float h = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            vec3 pal = h < 0.16 ? vec3(0.62, 0.12, 0.1) : h < 0.3 ? vec3(0.1, 0.25, 0.55) : h < 0.42 ? vec3(0.15, 0.42, 0.28) : h < 0.54 ? vec3(0.82, 0.42, 0.1)
                     : h < 0.66 ? vec3(0.55, 0.56, 0.58) : h < 0.76 ? vec3(0.88, 0.88, 0.86) : h < 0.86 ? vec3(0.35, 0.12, 0.14) : h < 0.93 ? vec3(0.86, 0.72, 0.2) : vec3(0.06, 0.42, 0.55);
            vec3 f = fract(vec3(vL.x / 2.44, vL.y / 2.6, vL.z / 6.1));
            float gap = step(0.97, max(f.y, max(f.x, f.z)) ) ;
            float rib = 0.9 + 0.1 * step(0.5, fract(vL.z * 3.3 + vL.x * 3.3));
            alb = mix(pal * rib, vec3(0.05), gap * 0.8);
          }
          else if (vPart < 8.5) alb = vC;                   // crane steel
          else if (vPart < 9.5) alb = (length(vJ) > 0.01 ? vJ : vec3(0.96)) * (0.94 + 0.06 * step(0.12, fract(vL.y / 0.9)));   // headsail
          else if (vPart < 10.5) {
            // spinnaker: broad horizontal stripes in its two colours
            alb = mix(vS, vJ, step(0.5, fract(vL.y / 3.2)));
            alb = length(vJ) > 0.01 ? alb : vec3(0.9, 0.2, 0.15);
          }
          else if (vPart < 11.5) alb = vec3(0.72, 0.74, 0.76);   // mast, boom, rails, stays
          else alb = mix(vJ, vS, step(0.5, fract(vL.x * 0.35 + 0.5)));          // kite: two-tone panels
          float sun = max(dot(n, uSunDir), 0.0);
          vec3 lit = uPhotoLight * (0.5 + 0.42 * sun + 0.16 * up);
          bool cloth = (vPart > 2.5 && vPart < 3.5) || (vPart > 8.5 && vPart < 10.5) || vPart > 11.5;
          if (cloth) lit = uPhotoLight * (0.62 + 0.38 * abs(dot(n, uSunDir)) + 0.1);    // sails: lit from either side, the sun glowing through
          vec3 c = pow(alb, vec3(2.2)) * lit;
          vec3 v = normalize(cameraPosition - vW);
          c += uSunColor * pow(max(dot(reflect(-uSunDir, n), v), 0.0), 40.0) * 0.15 * (0.3 + up);
          c += vec3(1.0, 0.82, 0.55) * glow * uNight * 0.8;
          c = applyHaze(c, vW);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }

  // foam wakes: a ribbon through each boat's recent track, widening and fading with age
  _wakes() {
    const n = this.boats.length * TRAIL * 2;
    this.wP = new Float32Array(n * 3); this.wA = new Float32Array(n * 3);
    const idx = [];
    for (let b = 0; b < this.boats.length; b++) for (let k = 0; k < TRAIL - 1; k++) {
      const a = (b * TRAIL + k) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.wP, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aW', new THREE.BufferAttribute(this.wA, 3).setUsage(THREE.DynamicDrawUsage)); // side, age, strength
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: /* glsl */ `
        attribute vec3 aW; varying vec3 vA; varying vec3 vW;
        void main(){ vA = aW; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vA; varying vec3 vW; uniform vec3 uPhotoLight;
        ${NOISE}
        ${ATMOS}
        void main(){
          float side = abs(vA.x), age = vA.y, s = vA.z;
          if (s < 0.01) discard;
          float broken = vnoise(vW.xz * 0.35 + vec2(uTime * 0.2, 0.0)) * 0.6 + vnoise(vW.xz * 1.3) * 0.4;
          // two diverging foam arms at the edges plus churned water down the middle near the boat
          float arms = smoothstep(0.8, 0.96, side) * (1.0 - smoothstep(0.96, 1.0, side));
          float churn = (1.0 - smoothstep(0.0, 0.3, side)) * (1.0 - smoothstep(0.0, 0.35, age));
          float a = max(arms * (0.55 + 0.45 * broken), churn * (0.4 + 0.6 * broken)) * (1.0 - smoothstep(0.15, 1.0, age)) * s;
          vec3 c = vec3(0.92, 0.95, 0.96) * (uPhotoLight * 0.55 + uSunColor * 0.1);
          c = applyHaze(c, vW);
          gl_FragColor = vec4(c, a * 0.75);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.wakeMesh = new THREE.Mesh(g, mat);
    this.wakeMesh.frustumCulled = false; this.wakeMesh.renderOrder = 2; // after the lake surface
    this.wakeMesh.visible = this.enabled !== false;
    this.scene.add(this.wakeMesh);
  }

  // boats on or off (Settings)
  setEnabled(on) {
    this.enabled = on;
    for (const m of Object.values(this.meshes || {})) m.visible = on;
    if (this.wakeMesh) this.wakeMesh.visible = on;
  }

  update(dt, t, camPos) {
    if (!this.boats.length) return;
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Z = new THREE.Vector3();
    const cx = camPos.x, cz = camPos.z;
    this.boats.forEach((b, bi) => {
      const T = b.T, W = b.W;
      if (b.berth) {
        // moored: a ship rides gently against its fenders; cranes stand still
        const d = Math.hypot(b.x - cx, b.z - cz), f = 1 - THREE.MathUtils.smoothstep(d, T.fade[0], T.fade[1]);
        e.set(0, b.yaw, T.noBob ? 0 : Math.sin(t * 0.4 + b.ph) * 0.004); q.setFromEuler(e);
        M.compose(P.set(b.x, W.level + (T.noBob ? 0 : Math.sin(t * 0.5 + b.ph) * 0.05), b.z), q, f <= 0 ? Z : S.setScalar(T.scale || 1));
        b.mesh.setMatrixAt(b.idx, M); b.mesh.geometry.attributes.aFade.setX(b.idx, f); b.f = 0;
        return;
      }
      // ---- steering: on a river, follow its centre line up and down; on a lake, head for a target
      if (W.path) {
        const P = W.path, n = P.length;
        if (b.pi === undefined) {
          let bi = 0, bd = 1e18; for (let i = 0; i < n; i++) { const d = Math.hypot(P[i][0] - b.x, P[i][1] - b.z); if (d < bd) { bd = d; bi = i; } }
          b.pi = bi; b.pdir = this.rng() < 0.5 ? 1 : -1; b.off = (this.rng() - 0.5) * 14;
        }
        let k = b.pi + b.pdir;
        if (k < 0 || k >= n) { b.pdir = -b.pdir; k = b.pi + b.pdir; b.wait = 3 + this.rng() * 6; }
        const q = P[Math.max(0, Math.min(n - 1, k))];
        const dx = q[0] - P[b.pi][0], dz = q[1] - P[b.pi][1], l = Math.hypot(dx, dz) || 1;
        b.target = { x: q[0] - dz / l * b.off * b.pdir, z: q[1] + dx / l * b.off * b.pdir };
        if (Math.hypot(b.target.x - b.x, b.target.z - b.z) < 25) b.pi = Math.max(0, Math.min(n - 1, k));
      } else if (!b.target || Math.hypot(b.target.x - b.x, b.target.z - b.z) < T.look * 0.6) {
        b.target = this._randomPoint(W, T.margin, b, T.far || T.look * 2, T.zone);
        if (T.pause && this.rng() < T.pause) b.wait = 4 + this.rng() * 12;
      }
      let want = b.target ? Math.atan2(b.target.x - b.x, b.target.z - b.z) : b.yaw;
      const ahead = W.path ? () => true : (yaw) => this._ok(W, b.x + Math.sin(yaw) * T.look, b.z + Math.cos(yaw) * T.look, T.margin * 0.4);
      let blocked = false;
      if (!ahead(b.yaw)) {
        blocked = true;
        for (const d of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.14]) if (ahead(b.yaw + d)) { want = b.yaw + d; break; }
      }
      // jet skis carve playful S-turns
      if (b.type === 'jetski') want += Math.sin(t * 0.7 + b.ph) * 0.6;
      let dy = want - b.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      const turn = Math.max(-T.turn, Math.min(T.turn, dy * 1.5)) * dt;
      b.yaw += turn;
      let vT = b.wait > 0 ? 0 : b.vmax * (blocked ? 0.5 : 1) * (1 - Math.min(0.6, Math.abs(dy) * 0.4));
      if (b.wait > 0) b.wait -= dt;
      b.v += Math.max(-1.5, Math.min(T.len > 50 ? 0.15 : 1.2, vT - b.v)) * dt;
      const nx = b.x + Math.sin(b.yaw) * b.v * dt, nz = b.z + Math.cos(b.yaw) * b.v * dt;
      if (this._ok(W, nx, nz, T.w)) { b.x = nx; b.z = nz; } else { b.v *= 0.5; b.yaw += 0.6 * dt; }
      // ---- pose: bob, pitch the bow up at planing speed, heel sailboats, lean jet skis into turns
      const bob = Math.sin(t * 1.3 + b.ph) * (T.len > 30 ? 0.05 : 0.1);
      const pitch = -Math.min(0.12, (b.v / Math.max(1, T.speed[1])) * (b.type === 'motorboat' || b.type === 'jetski' ? 0.1 : 0.02)) + Math.sin(t * 1.7 + b.ph) * 0.015;
      const roll = (T.heel || 0) + Math.sin(t * 1.1 + b.ph * 2) * 0.025 - (b.type === 'jetski' ? turn / dt * 0.25 : 0);
      e.set(pitch, b.yaw, roll);
      q.setFromEuler(e);
      const d = Math.hypot(b.x - cx, b.z - cz);
      const f = 1 - THREE.MathUtils.smoothstep(d, T.fade[0], T.fade[1]);
      if (f <= 0) M.compose(P.set(b.x, W.level, b.z), q, Z);
      else M.compose(P.set(b.x, W.level + bob * (T.scale || 1), b.z), q, S.setScalar(T.scale || 1));
      b.mesh.setMatrixAt(b.idx, M);
      b.mesh.geometry.attributes.aFade.setX(b.idx, f);
      b.f = f;
      // ---- wake track
      b.trailT += dt;
      const sx = b.x - Math.sin(b.yaw) * T.len * (T.scale || 1) * 0.48, sz = b.z - Math.cos(b.yaw) * T.len * (T.scale || 1) * 0.48;
      if (!b.trail.length || b.trailT > TRAIL_DT) {
        b.trailT = 0;
        b.trail.unshift({ x: sx, z: sz, yaw: b.yaw, v: b.v, age: 0 });
        if (b.trail.length > TRAIL) b.trail.pop();
      } else { b.trail[0].x = sx; b.trail[0].z = sz; b.trail[0].yaw = b.yaw; b.trail[0].v = b.v; }
      const life = TRAIL * TRAIL_DT;
      for (let k = 0; k < TRAIL; k++) {
        const base = (bi * TRAIL + k) * 2;
        const p = b.trail[Math.min(k, b.trail.length - 1)];
        const age = Math.min(1, (k * TRAIL_DT + b.trailT) / life);
        // the wake spreads at roughly a third of the travel speed, from the hull width
        const half = T.w * (T.scale || 1) * 0.5 + (k * TRAIL_DT + b.trailT) * Math.max(p.v, 1.2) * 0.33;
        const cxk = Math.cos(p.yaw), sxk = -Math.sin(p.yaw);
        const str = k < b.trail.length ? (b.type === 'rowboat' ? (p.v > 0.2 ? 0.45 : 0) : Math.min(1, p.v / 7) * (T.len < 5 ? 0.65 : 1)) * (b.f > 0 ? 1 : 0) : 0;   // rowing boats: gentle visible ripples
        for (const s of [-1, 1]) {
          const o = (base + (s > 0 ? 1 : 0)) * 3;
          this.wP[o] = p.x + cxk * half * s; this.wP[o + 1] = W.level + 0.06; this.wP[o + 2] = p.z + sxk * half * s;
          this.wA[o] = s; this.wA[o + 1] = age; this.wA[o + 2] = str;
        }
      }
    });
    for (const m of Object.values(this.meshes)) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aFade.needsUpdate = true; }
    this.wakeMesh.geometry.attributes.position.needsUpdate = true;
    this.wakeMesh.geometry.attributes.aW.needsUpdate = true;
  }
}
