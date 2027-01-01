import { CHAPTER } from './chapter.js';
import * as THREE from 'three';
import { NOISE, ATMOS } from './glsl.js';

// ---------------------------------------------------------------------------
// Bird species. Shapes are in units of the half-wingspan (1 = shoulder to tip);
// colours are upper-side plumage as seen from above (sRGB). Sizes are about 4x
// life so the flock reads at gameplay distance.
const C = (r, g, b) => [r, g, b];
export const SPECIES = {
  eagle: {
    label: 'Golden eagle', span: 2.2,
    body: [[-0.36, 0.008, 0.008, 3], [-0.31, 0.022, 0.02, 3], [-0.29, 0.045, 0.04, 5], [-0.21, 0.05, 0.045, 5],
      [-0.16, 0.062, 0.05, 0], [-0.07, 0.088, 0.066, 0], [0.05, 0.092, 0.066, 0], [0.17, 0.062, 0.046, 0], [0.24, 0.046, 0.032, 0]],
    wing: { U: [0, 0.15, 0.3, 0.45, 0.58], LE: [-0.1, -0.13, -0.15, -0.15, -0.13], TE: [0.24, 0.26, 0.26, 0.25, 0.22],
      tipsU: [1, 0.98, 0.94, 0.88, 0.8], tipsZ: [-0.1, -0.04, 0.03, 0.1, 0.16], fingerW: 0.84 },
    tail: { type: 'fan', z0: 0.2, len: 0.27, w: 0.17 },
    legs: 0,
    col: { body: C(0.17, 0.125, 0.09), head: C(0.4, 0.31, 0.2), beak: C(0.3, 0.28, 0.24), covert: C(0.36, 0.27, 0.17),
      flight: C(0.12, 0.095, 0.075), prim: C(0.07, 0.06, 0.055), tail: C(0.15, 0.115, 0.085), legs: C(0.6, 0.5, 0.2), edge: 0.5, hand: 0.56, head2: C(0.66, 0.48, 0.24), mark: 0 },
    flight: { freq: 2.0, amp: 0.8, glide: [8, 14], flap: [1.0, 2.0] },
  },
  albatross: {
    label: 'Black-browed albatross', span: 3.0,
    body: [[-0.3, 0.008, 0.008, 3], [-0.25, 0.018, 0.016, 3], [-0.23, 0.034, 0.03, 5], [-0.17, 0.04, 0.035, 5],
      [-0.1, 0.055, 0.045, 0], [0.02, 0.06, 0.046, 0], [0.12, 0.046, 0.035, 0], [0.18, 0.03, 0.024, 0]],
    wing: { U: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88], LE: [-0.04, -0.06, -0.07, -0.07, -0.06, -0.04, -0.015],
      TE: [0.1, 0.1, 0.095, 0.09, 0.08, 0.066, 0.046], tipsU: [1], tipsZ: [0.03], fingerW: 1 },
    tail: { type: 'wedge', z0: 0.15, len: 0.11, w: 0.06 },
    legs: 0,
    col: { body: C(0.92, 0.92, 0.9), head: C(0.92, 0.92, 0.9), beak: C(0.9, 0.62, 0.28), covert: C(0.17, 0.16, 0.16),
      flight: C(0.12, 0.11, 0.11), prim: C(0.08, 0.08, 0.08), tail: C(0.26, 0.25, 0.24), legs: C(0.8, 0.75, 0.7), edge: 0.0, hand: 0.6, head2: C(0.15, 0.14, 0.14), mark: 3 },
    flight: { freq: 1.6, amp: 0.45, glide: [16, 26], flap: [0.6, 1.2] },
  },
  stork: {
    label: 'White stork', span: 2.0,
    body: [[-0.56, 0.004, 0.004, 3], [-0.49, 0.01, 0.01, 3], [-0.45, 0.026, 0.024, 5], [-0.38, 0.02, 0.02, 5],
      [-0.28, 0.034, 0.03, 0], [-0.14, 0.065, 0.05, 0], [0.0, 0.07, 0.055, 0], [0.12, 0.052, 0.04, 0], [0.2, 0.036, 0.03, 0]],
    wing: { U: [0, 0.14, 0.28, 0.42, 0.55], LE: [-0.09, -0.12, -0.14, -0.145, -0.125], TE: [0.25, 0.25, 0.24, 0.22, 0.19],
      tipsU: [1.0, 0.975, 0.93, 0.87, 0.79], tipsZ: [-0.11, -0.05, 0.01, 0.07, 0.13], fingerW: 0.86 },
    tail: { type: 'fan', z0: 0.16, len: 0.2, w: 0.11 },
    legs: 0.28,
    col: { body: C(0.88, 0.87, 0.84), head: C(0.88, 0.87, 0.84), beak: C(0.62, 0.14, 0.08), covert: C(0.88, 0.87, 0.84),
      flight: C(0.04, 0.04, 0.045), prim: C(0.03, 0.03, 0.035), tail: C(0.86, 0.85, 0.82), legs: C(0.75, 0.2, 0.1), edge: 0.47, hand: 0.5, head2: C(0.88, 0.87, 0.84), mark: 0 },
    flight: { freq: 2.0, amp: 0.75, glide: [6, 12], flap: [1.2, 3.0] },
  },
  crane: {
    label: 'Common crane', span: 2.2,
    body: [[-0.62, 0.004, 0.004, 3], [-0.55, 0.01, 0.01, 3], [-0.52, 0.022, 0.02, 5], [-0.46, 0.02, 0.02, 5],
      [-0.38, 0.016, 0.016, 0], [-0.27, 0.03, 0.028, 0], [-0.14, 0.06, 0.05, 0], [0, 0.066, 0.05, 0], [0.12, 0.05, 0.04, 0], [0.2, 0.035, 0.03, 0]],
    wing: { U: [0, 0.14, 0.28, 0.42, 0.55], LE: [-0.085, -0.11, -0.13, -0.135, -0.12], TE: [0.23, 0.23, 0.22, 0.2, 0.18],
      tipsU: [1.0, 0.975, 0.93, 0.87, 0.79], tipsZ: [-0.1, -0.045, 0.01, 0.065, 0.12], fingerW: 0.86 },
    tail: { type: 'fan', z0: 0.16, len: 0.12, w: 0.09 },
    legs: 0.46,
    col: { body: C(0.56, 0.57, 0.59), head: C(0.08, 0.08, 0.09), beak: C(0.45, 0.44, 0.38), covert: C(0.6, 0.61, 0.63),
      flight: C(0.1, 0.1, 0.11), prim: C(0.06, 0.06, 0.07), tail: C(0.3, 0.3, 0.32), legs: C(0.12, 0.12, 0.12), edge: 0.66, hand: 0.55, head2: C(0.75, 0.12, 0.1), mark: 1 },
    flight: { freq: 2.3, amp: 0.85, glide: [1.5, 4], flap: [3, 6] },
  },
  goose: {
    label: 'Bar-headed goose', span: 1.6,
    body: [[-0.5, 0.008, 0.008, 3], [-0.45, 0.018, 0.014, 3], [-0.43, 0.032, 0.03, 5], [-0.36, 0.03, 0.028, 5],
      [-0.3, 0.022, 0.022, 0], [-0.2, 0.04, 0.035, 0], [-0.08, 0.075, 0.06, 0], [0.05, 0.08, 0.06, 0], [0.15, 0.06, 0.045, 0], [0.22, 0.04, 0.03, 0]],
    wing: { U: [0, 0.15, 0.3, 0.45, 0.6], LE: [-0.07, -0.09, -0.1, -0.1, -0.08], TE: [0.17, 0.17, 0.16, 0.14, 0.11],
      tipsU: [1, 0.94], tipsZ: [-0.01, 0.05], fingerW: 0.95 },
    tail: { type: 'fan', z0: 0.2, len: 0.12, w: 0.1 },
    legs: 0,
    col: { body: C(0.7, 0.69, 0.66), head: C(0.93, 0.92, 0.9), beak: C(0.88, 0.62, 0.22), covert: C(0.7, 0.7, 0.68),
      flight: C(0.42, 0.42, 0.42), prim: C(0.14, 0.14, 0.15), tail: C(0.6, 0.6, 0.58), legs: C(0.9, 0.6, 0.2), edge: 0.72, hand: 0.62, head2: C(0.08, 0.08, 0.08), mark: 2 },
    flight: { freq: 3.8, amp: 0.8, glide: [0.4, 1.0], flap: [8, 16] },
  },
};

// ---------------------------------------------------------------------------
// Builders for the extended roster: body, wing and colour templates so each
// species is a handful of real measurements rather than a page of vertices.
function mkBody({ beak = 0.05, beakW = 0.008, head = 0.032, neck = 0, w = 0.06, len = 0.36, tail = 0.03 }) {
  const z0 = -(len * 0.5 + neck + head * 2 + beak);
  const hz = z0 + beak, he = hz + head * 2;
  const st = [[z0, 0.004, 0.004, 3], [z0 + beak * 0.8, beakW, beakW, 3], [hz, head * 0.85, head * 0.8, 5], [hz + head, head, head * 0.9, 5], [he, head * 0.85, head * 0.8, 5]];
  if (neck > 0.03) st.push([he + neck * 0.5, head * 0.7, head * 0.65, 0]);
  st.push([-len * 0.42, w * 0.75, w * 0.65, 0], [-len * 0.15, w, w * 0.78, 0], [len * 0.12, w * 0.95, w * 0.72, 0], [len * 0.36, w * 0.62, w * 0.48, 0], [len * 0.5, tail, tail * 0.7, 0]);
  return st;
}
// pointed: one tip (falcons, swifts, terns, shorebirds); slotted: fingered primaries (raptors, cranes)
function mkWing({ root = 0.2, tip = 0.1, le = -0.07, hand = 0.6, fingers = 0, sweep = 0.06, crescent = 0 }) {
  if (!fingers) {
    // pointed wing: the chord keeps tapering through the hand to a rounded point
    const U = [0, 0.18, 0.36, 0.54, 0.7, 0.83, 0.93];
    const tz = sweep + crescent * 0.45;
    const LE = U.map((u) => le - 0.015 * Math.sin(Math.PI * Math.min(1, u / 0.6)) + (tz - le - tip * 0.3) * Math.pow(u, 2.2) + crescent * u * 0.12);
    const TE = U.map((u, i) => LE[i] + Math.max(0.025, root + (tip - root) * Math.min(1, u / hand) - Math.max(0, u - hand) / (1 - hand) * tip * 0.75));
    return { U, LE, TE, tipsU: [1], tipsZ: [tz], fingerW: 1 };
  }
  const U = [0, hand * 0.25, hand * 0.5, hand * 0.75, hand];
  const LE = U.map((u) => le - 0.02 * Math.sin(Math.PI * u / hand) + crescent * u * 0.25);
  const TE = U.map((u) => le + root + (tip - root) * (u / hand) + crescent * u * 0.18);
  const f = [1, 0.975, 0.93, 0.87, 0.8, 0.74].slice(0, fingers);
  return { U, LE, TE, tipsU: f, tipsZ: f.map((_, k) => -0.08 + k * (0.24 / fingers)), fingerW: 0.85 };
}
const sp = (label, group, span, body, wing, tail, legs, col, flight, extra = {}) => ({ label, group, span, body: mkBody(body), wing: mkWing(wing), tail, legs, col, flight, ...extra });
const K = (c, more = {}) => ({ legs: C(0.3, 0.28, 0.25), edge: 0.5, hand: 0.58, head2: c.head || c.body, mark: 0, beak: C(0.15, 0.14, 0.13), ...c, ...more });

Object.assign(SPECIES, {
  swallowkite: sp('Swallow-tailed kite', 'Raptors', 1.25, { beak: 0.03, head: 0.03, w: 0.045, len: 0.3 }, { root: 0.17, tip: 0.09, hand: 0.58, fingers: 3 },
    { type: 'forked', z0: 0.12, len: 0.62, w: 0.15 }, 0,
    K({ body: C(0.95, 0.95, 0.94), head: C(0.96, 0.96, 0.95), covert: C(0.06, 0.06, 0.07), flight: C(0.05, 0.05, 0.06), prim: C(0.04, 0.04, 0.05), tail: C(0.05, 0.05, 0.06), edge: 0.3 }),
    { freq: 2.2, amp: 0.4, glide: [10, 18], flap: [0.5, 1.0] }, { soarer: 1, formation: 'loose', call: 'whistle', pitch: 2.9 }),
  amurfalcon: sp('Amur falcon', 'Raptors', 0.72, { beak: 0.025, head: 0.035, w: 0.05, len: 0.32 }, { root: 0.17, tip: 0.07, hand: 0.55, sweep: 0.12 },
    { type: 'fan', z0: 0.15, len: 0.3, w: 0.07 }, 0,
    K({ body: C(0.36, 0.38, 0.41), head: C(0.3, 0.32, 0.35), beak: C(0.85, 0.55, 0.2), covert: C(0.4, 0.42, 0.45), flight: C(0.3, 0.31, 0.34), prim: C(0.16, 0.16, 0.18), tail: C(0.3, 0.31, 0.34) }, { rump: C(0.66, 0.33, 0.18) }),
    { freq: 4.5, amp: 0.7, glide: [2, 4], flap: [1, 2] }, { soarer: 1, formation: 'loose', call: 'chatter', pitch: 3.2 }),
  greyalbatross: { ...SPECIES.albatross, label: 'Grey-headed albatross', group: 'Seabirds',
    col: { ...SPECIES.albatross.col, head: C(0.56, 0.59, 0.62), head2: C(0.5, 0.53, 0.56), beak: C(0.12, 0.12, 0.13), covert: C(0.19, 0.19, 0.2), mark: 0 },
    beakStripe: C(0.95, 0.8, 0.2), formation: 'loose', call: 'silent', dynSoar: 1, spacing: 1.6 },
  sootyshearwater: sp('Sooty shearwater', 'Seabirds', 1.0, { beak: 0.045, head: 0.03, w: 0.045, len: 0.32 }, { root: 0.12, tip: 0.06, hand: 0.62, sweep: 0.06 },
    { type: 'fan', z0: 0.15, len: 0.12, w: 0.06 }, 0,
    K({ body: C(0.22, 0.17, 0.13), head: C(0.21, 0.16, 0.12), covert: C(0.24, 0.19, 0.15), flight: C(0.17, 0.13, 0.1), prim: C(0.13, 0.1, 0.08), tail: C(0.17, 0.13, 0.1) }),
    { freq: 4.0, amp: 0.4, glide: [4, 8], flap: [0.5, 1.0] }, { dynSoar: 1, formation: 'loose', call: 'silent', bankLow: 1 }),
  shorttailshearwater: sp('Short-tailed shearwater', 'Seabirds', 0.95, { beak: 0.04, head: 0.03, w: 0.045, len: 0.3 }, { root: 0.12, tip: 0.06, hand: 0.62, sweep: 0.05 },
    { type: 'fan', z0: 0.14, len: 0.09, w: 0.06 }, 0,
    K({ body: C(0.2, 0.18, 0.17), head: C(0.19, 0.17, 0.16), covert: C(0.22, 0.2, 0.19), flight: C(0.16, 0.14, 0.13), prim: C(0.12, 0.11, 0.1), tail: C(0.16, 0.14, 0.13) }),
    { freq: 4.2, amp: 0.42, glide: [3, 7], flap: [0.5, 1.2] }, { dynSoar: 1, formation: 'loose', call: 'silent' }),
  arctictern: sp('Arctic tern', 'Seabirds', 0.8, { beak: 0.06, head: 0.03, w: 0.04, len: 0.3 }, { root: 0.13, tip: 0.05, hand: 0.6, sweep: 0.1 },
    { type: 'forked', z0: 0.13, len: 0.42, w: 0.1 }, 0,
    K({ body: C(0.9, 0.91, 0.92), head: C(0.9, 0.91, 0.92), head2: C(0.04, 0.04, 0.05), mark: 4, beak: C(0.82, 0.12, 0.1), covert: C(0.74, 0.77, 0.8), flight: C(0.7, 0.73, 0.76), prim: C(0.55, 0.57, 0.6), tail: C(0.92, 0.93, 0.94) }),
    { freq: 3.0, amp: 0.8, glide: [0.8, 2], flap: [1.5, 3] }, { formation: 'loose', call: 'screech', pitch: 2.2 }),
  tropicbird: sp('White-tailed tropicbird', 'Seabirds', 0.95, { beak: 0.05, head: 0.033, w: 0.05, len: 0.32 }, { root: 0.15, tip: 0.07, hand: 0.6, sweep: 0.07 },
    { type: 'streamers', z0: 0.15, len: 0.12, w: 0.07, streamer: 0.95 }, 0,
    K({ body: C(0.95, 0.95, 0.94), head: C(0.95, 0.95, 0.94), head2: C(0.05, 0.05, 0.06), mark: 5, beak: C(0.95, 0.62, 0.15), covert: C(0.95, 0.95, 0.94), flight: C(0.94, 0.94, 0.93), prim: C(0.07, 0.07, 0.08), tail: C(0.97, 0.97, 0.96), hand: 0.7 }, { band: { col: C(0.06, 0.06, 0.07), at: 0.25, w: 0.12, from: 0.25, to: 0.55 } }),
    { freq: 3.8, amp: 0.7, glide: [1.5, 3], flap: [1, 2] }, { spacing: 1.6, formation: 'loose', call: 'screech', pitch: 2.8 }),
  flamingo: sp('Greater flamingo', 'Waterbirds', 1.55, { beak: 0.06, beakW: 0.014, head: 0.026, neck: 0.36, w: 0.055, len: 0.34 }, { root: 0.22, tip: 0.1, hand: 0.6, sweep: 0.08 },
    { type: 'fan', z0: 0.16, len: 0.08, w: 0.06 }, 0.5,
    K({ body: C(0.95, 0.74, 0.74), head: C(0.96, 0.76, 0.76), beak: C(0.9, 0.62, 0.66), covert: C(0.86, 0.22, 0.32), flight: C(0.05, 0.05, 0.05), prim: C(0.04, 0.04, 0.04), tail: C(0.93, 0.7, 0.7), legs: C(0.9, 0.45, 0.5), edge: 0.42, hand: 0.52 }),
    { freq: 2.9, amp: 0.6, glide: [0.3, 0.6], flap: [6, 12] }, { formation: 'v', call: 'honk', pitch: 0.9, beakTip: C(0.06, 0.06, 0.06) }),
  siberiancrane: { ...SPECIES.crane, label: 'Siberian crane', group: 'Waterbirds', span: 2.2,
    col: { ...SPECIES.crane.col, body: C(0.95, 0.95, 0.94), head: C(0.95, 0.95, 0.94), head2: C(0.78, 0.15, 0.12), covert: C(0.96, 0.96, 0.95), flight: C(0.94, 0.94, 0.93), prim: C(0.04, 0.04, 0.05), tail: C(0.94, 0.94, 0.93), legs: C(0.8, 0.45, 0.45), beak: C(0.78, 0.35, 0.3), edge: 0.6, hand: 0.62, mark: 6 },
    formation: 'v', call: 'bugle', pitch: 1.25, soarer: 1 },
  snowgoose: { ...SPECIES.goose, label: 'Snow goose', group: 'Waterbirds', span: 1.45,
    col: { ...SPECIES.goose.col, body: C(0.95, 0.95, 0.94), head: C(0.96, 0.96, 0.95), head2: C(0.96, 0.96, 0.95), beak: C(0.95, 0.55, 0.6), covert: C(0.95, 0.95, 0.94), flight: C(0.9, 0.9, 0.89), prim: C(0.05, 0.05, 0.06), tail: C(0.92, 0.92, 0.91), mark: 0 },
    noNeck: true, formation: 'v', call: 'honk', pitch: 1.6 },
  starling: sp('Common starling', 'Songbirds', 0.4, { beak: 0.06, head: 0.045, w: 0.07, len: 0.36 }, { root: 0.22, tip: 0.08, hand: 0.55, sweep: 0.08 },
    { type: 'fan', z0: 0.16, len: 0.14, w: 0.08 }, 0,
    K({ body: C(0.07, 0.07, 0.08), head: C(0.06, 0.07, 0.08), beak: C(0.85, 0.75, 0.25), covert: C(0.08, 0.08, 0.09), flight: C(0.1, 0.09, 0.09), prim: C(0.09, 0.08, 0.08), tail: C(0.08, 0.08, 0.08) }, { irid: C(0.16, 0.4, 0.2), irid2: C(0.34, 0.16, 0.42), speck: 0.45 }),
    { freq: 9, amp: 0.7, glide: [0.6, 1.5], flap: [1, 2.5] }, { flashRoll: 0.6, formation: 'cloud', call: 'chatter', pitch: 1.0 }),
  quelea: sp('Red-billed quelea', 'Songbirds', 0.2, { beak: 0.05, beakW: 0.02, head: 0.05, w: 0.08, len: 0.36 }, { root: 0.24, tip: 0.14, hand: 0.6, sweep: 0.0 },
    { type: 'fan', z0: 0.16, len: 0.16, w: 0.09 }, 0,
    K({ body: C(0.55, 0.44, 0.3), head: C(0.1, 0.09, 0.08), beak: C(0.85, 0.12, 0.1), covert: C(0.5, 0.4, 0.28), flight: C(0.3, 0.24, 0.17), prim: C(0.24, 0.19, 0.14), tail: C(0.32, 0.25, 0.18) }, { streak: 0.5 }),
    { freq: 12, amp: 0.85, glide: [0.2, 0.4], flap: [1, 2] }, { formation: 'cloud', call: 'chatter', pitch: 1.5 }),
  wheatear: sp('Northern wheatear', 'Songbirds', 0.3, { beak: 0.05, head: 0.045, w: 0.07, len: 0.36 }, { root: 0.24, tip: 0.12, hand: 0.58, sweep: 0.03 },
    { type: 'fan', z0: 0.16, len: 0.18, w: 0.1 }, 0,
    K({ body: C(0.6, 0.62, 0.66), head: C(0.62, 0.64, 0.68), covert: C(0.06, 0.06, 0.07), flight: C(0.05, 0.05, 0.06), prim: C(0.05, 0.05, 0.06), tail: C(0.95, 0.95, 0.94), edge: 0.3 }, { rump: C(0.96, 0.96, 0.95), tail2: C(0.05, 0.05, 0.06) }),
    { freq: 11, amp: 0.9, glide: [0.4, 0.8], flap: [0.5, 1.0] }, { spacing: 1.6, formation: 'loose', call: 'click', pitch: 1.0, bound: 1 }),
  swift: sp('Common swift', 'Songbirds', 0.42, { beak: 0.015, head: 0.04, w: 0.055, len: 0.34 }, { root: 0.13, tip: 0.04, hand: 0.42, crescent: 0.55 },
    { type: 'fan', z0: 0.15, len: 0.08, w: 0.06 }, 0,
    K({ body: C(0.26, 0.23, 0.21), head: C(0.24, 0.21, 0.19), covert: C(0.25, 0.22, 0.2), flight: C(0.21, 0.19, 0.17), prim: C(0.18, 0.16, 0.15), tail: C(0.22, 0.2, 0.18) }),
    { freq: 7.5, amp: 0.5, glide: [0.5, 1.5], flap: [0.5, 1.2] }, { formation: 'loose', call: 'chatter', pitch: 2.2, soarer: 1 }),
  beeeater: sp('European bee-eater', 'Songbirds', 0.45, { beak: 0.09, head: 0.04, w: 0.05, len: 0.32 }, { root: 0.18, tip: 0.07, hand: 0.55, sweep: 0.09 },
    { type: 'streamers', z0: 0.15, len: 0.22, w: 0.07, streamer: 0.38 }, 0,
    K({ body: C(0.6, 0.32, 0.12), head: C(0.55, 0.25, 0.1), covert: C(0.62, 0.3, 0.12), flight: C(0.15, 0.58, 0.6), prim: C(0.08, 0.32, 0.38), tail: C(0.22, 0.55, 0.32), edge: 0.42 }, { band: { col: C(0.9, 0.72, 0.15), at: 0.3, w: 0.1, from: 0.0, to: 0.4 }, rump: C(0.85, 0.7, 0.2) }),
    { freq: 7, amp: 0.7, glide: [1.5, 3.2], flap: [0.6, 1.4] }, { soarer: 1, formation: 'loose', call: 'trill', pitch: 1.0 }),   // quick flurries, long swooping glides
  dunlin: sp('Dunlin', 'Shorebirds', 0.4, { beak: 0.11, head: 0.035, w: 0.055, len: 0.32 }, { root: 0.17, tip: 0.07, hand: 0.58, sweep: 0.1 },
    { type: 'fan', z0: 0.15, len: 0.12, w: 0.07 }, 0,
    K({ body: C(0.58, 0.38, 0.22), head: C(0.5, 0.42, 0.32), covert: C(0.45, 0.38, 0.3), flight: C(0.22, 0.2, 0.18), prim: C(0.14, 0.13, 0.12), tail: C(0.3, 0.27, 0.24), edge: 0.4 }, { band: { col: C(0.95, 0.95, 0.94), at: 0.48, w: 0.07, from: 0.15, to: 0.85 }, streak: 0.35 }),
    { freq: 11, amp: 0.75, glide: [0.2, 0.5], flap: [4, 9] }, { flashRoll: 1, formation: 'cloud', call: 'chatter', pitch: 0.8 }),
  redknot: sp('Red knot', 'Shorebirds', 0.55, { beak: 0.08, head: 0.035, w: 0.06, len: 0.34 }, { root: 0.17, tip: 0.07, hand: 0.58, sweep: 0.09 },
    { type: 'fan', z0: 0.15, len: 0.12, w: 0.07 }, 0,
    K({ body: C(0.45, 0.4, 0.36), head: C(0.72, 0.42, 0.26), covert: C(0.48, 0.45, 0.42), flight: C(0.26, 0.25, 0.24), prim: C(0.14, 0.14, 0.14), tail: C(0.55, 0.54, 0.52), edge: 0.4 }, { band: { col: C(0.92, 0.92, 0.9), at: 0.48, w: 0.06, from: 0.15, to: 0.85 }, speck: 0.45, speckCol: C(0.08, 0.08, 0.08) }),
    { freq: 8, amp: 0.75, glide: [0.3, 0.6], flap: [5, 10] }, { flashRoll: 1, formation: 'cloud', call: 'trill', pitch: 0.6 }),
  godwit: sp('Bar-tailed godwit', 'Shorebirds', 0.75, { beak: 0.2, head: 0.035, w: 0.055, len: 0.34 }, { root: 0.16, tip: 0.06, hand: 0.6, sweep: 0.1 },
    { type: 'fan', z0: 0.15, len: 0.13, w: 0.07 }, 0.12,
    K({ body: C(0.52, 0.4, 0.27), head: C(0.6, 0.45, 0.3), beak: C(0.75, 0.5, 0.45), covert: C(0.5, 0.4, 0.3), flight: C(0.3, 0.25, 0.2), prim: C(0.16, 0.14, 0.12), tail: C(0.6, 0.55, 0.48), edge: 0.42 }, { rump: C(0.95, 0.94, 0.92), streak: 0.45 }),
    { freq: 5.5, amp: 0.7, glide: [0.3, 0.7], flap: [8, 16] }, { formation: 'v', call: 'bark', pitch: 1.0 }),
  pectoral: sp('Pectoral sandpiper', 'Shorebirds', 0.45, { beak: 0.08, head: 0.035, w: 0.06, len: 0.32 }, { root: 0.17, tip: 0.07, hand: 0.58, sweep: 0.08 },
    { type: 'fan', z0: 0.15, len: 0.13, w: 0.07 }, 0,
    K({ body: C(0.52, 0.42, 0.3), head: C(0.5, 0.42, 0.32), covert: C(0.5, 0.41, 0.3), flight: C(0.26, 0.22, 0.18), prim: C(0.15, 0.13, 0.11), tail: C(0.32, 0.28, 0.24) }, { rump: C(0.16, 0.14, 0.12), streak: 0.6 }),
    { freq: 10, amp: 0.75, glide: [0.3, 0.7], flap: [1, 2.5] }, { formation: 'loose', call: 'rasp', pitch: 1.0 }),
  greatsnipe: sp('Great snipe', 'Shorebirds', 0.45, { beak: 0.2, beakW: 0.012, head: 0.045, w: 0.075, len: 0.34 }, { root: 0.2, tip: 0.1, hand: 0.58, sweep: 0.04 },
    { type: 'fan', z0: 0.16, len: 0.13, w: 0.08 }, 0,
    K({ body: C(0.48, 0.38, 0.22), head: C(0.52, 0.42, 0.26), beak: C(0.35, 0.3, 0.25), covert: C(0.5, 0.4, 0.24), flight: C(0.3, 0.24, 0.16), prim: C(0.2, 0.16, 0.12), tail: C(0.4, 0.3, 0.18) }, { streak: 0.7, tail2: C(0.9, 0.88, 0.84) }),
    { freq: 8, amp: 0.7, glide: [0.2, 0.4], flap: [2, 4] }, { spacing: 1.6, formation: 'loose', call: 'croak', pitch: 0.8 }),
  quetzal: sp('Resplendent quetzal', 'Tropical', 0.65, { beak: 0.03, beakW: 0.012, head: 0.05, w: 0.07, len: 0.36 }, { root: 0.22, tip: 0.12, hand: 0.58, sweep: 0.03 },
    { type: 'streamers', z0: 0.17, len: 0.2, w: 0.08, streamer: 1.6, ribbon: 1 }, 0,
    K({ body: C(0.1, 0.5, 0.28), head: C(0.12, 0.52, 0.3), beak: C(0.85, 0.75, 0.2), covert: C(0.12, 0.48, 0.28), flight: C(0.06, 0.1, 0.08), prim: C(0.04, 0.06, 0.05), tail: C(0.14, 0.55, 0.38), edge: 0.55 }, { irid: C(0.1, 0.5, 0.45), irid2: C(0.25, 0.6, 0.15) }),
    { freq: 4.5, amp: 0.8, glide: [0.8, 1.6], flap: [1, 2] }, { spacing: 1.6, formation: 'loose', call: 'croak', pitch: 1.3, bound: 0.6 }),
  macaw: sp('Scarlet macaw', 'Tropical', 1.0, { beak: 0.05, beakW: 0.03, head: 0.05, w: 0.06, len: 0.32 }, { root: 0.18, tip: 0.07, hand: 0.58, sweep: 0.08 },
    { type: 'wedge', z0: 0.14, len: 0.6, w: 0.07 }, 0,
    K({ body: C(0.8, 0.1, 0.07), head: C(0.82, 0.11, 0.08), beak: C(0.9, 0.88, 0.82), covert: C(0.8, 0.1, 0.07), flight: C(0.1, 0.28, 0.75), prim: C(0.08, 0.2, 0.6), tail: C(0.82, 0.12, 0.08), edge: 0.42 }, { band: { col: C(0.98, 0.82, 0.12), at: 0.34, w: 0.1, from: 0.0, to: 0.65 }, rump: C(0.25, 0.5, 0.85), tail2: C(0.15, 0.35, 0.8) }),
    { freq: 4.5, amp: 0.7, glide: [0.2, 0.5], flap: [6, 12] }, { pairs: 1, formation: 'loose', call: 'squawk', pitch: 1.0 }),
});
// built with our own modelling kit (tools/birds)
Object.assign(SPECIES, {
  vulture: sp('Griffon vulture', 'Raptors', 2.6, { beak: 0.05, head: 0.033, neck: 0.05, w: 0.1, len: 0.46 }, { root: 0.38, tip: 0.24, hand: 0.6, le: -0.13, fingers: 6 },
    { type: 'fan', z0: 0.17, len: 0.22, w: 0.13 }, 0,
    K({ body: C(0.55, 0.4, 0.26), head: C(0.86, 0.83, 0.77), beak: C(0.5, 0.46, 0.38), covert: C(0.56, 0.41, 0.27), flight: C(0.15, 0.12, 0.1), prim: C(0.1, 0.08, 0.07), tail: C(0.14, 0.11, 0.09), edge: 0.56 }),
    { freq: 1.7, amp: 0.75, glide: [14, 24], flap: [0.8, 1.6] }, { soarer: 1, formation: 'loose', call: 'rasp', pitch: 0.4 }),
  pelican: sp('Great white pelican', 'Waterbirds', 2.9, { beak: 0.28, beakW: 0.014, head: 0.028, w: 0.09, len: 0.44 }, { root: 0.27, tip: 0.17, hand: 0.6, le: -0.11, fingers: 6 },
    { type: 'fan', z0: 0.17, len: 0.12, w: 0.09 }, 0,
    K({ body: C(0.93, 0.92, 0.9), head: C(0.93, 0.92, 0.9), beak: C(0.94, 0.66, 0.2), covert: C(0.93, 0.92, 0.9), flight: C(0.16, 0.15, 0.15), prim: C(0.07, 0.07, 0.075), tail: C(0.92, 0.91, 0.89), edge: 0.6 }),
    { freq: 1.8, amp: 0.7, glide: [5, 11], flap: [2, 5] }, { soarer: 1, formation: 'v', call: 'croak', pitch: 0.6 }),
  peacock: sp('Indian peacock', 'Tropical', 1.5, { beak: 0.05, head: 0.034, neck: 0.24, w: 0.13, len: 0.5 }, { root: 0.42, tip: 0.3, hand: 0.55, le: -0.15, fingers: 5 },
    { type: 'wedge', z0: 0.15, len: 1.9, w: 0.24 }, 0,
    K({ body: C(0.05, 0.2, 0.45), head: C(0.05, 0.17, 0.52), beak: C(0.6, 0.57, 0.5), covert: C(0.5, 0.46, 0.4), flight: C(0.08, 0.09, 0.11), prim: C(0.55, 0.31, 0.19), tail: C(0.16, 0.3, 0.13), edge: 0.6 }, { irid: C(0.05, 0.4, 0.4), irid2: C(0.1, 0.2, 0.6) }),
    { freq: 3.0, amp: 0.95, glide: [2.5, 5], flap: [1.6, 3.2] }, { formation: 'loose', spacing: 1.8, call: 'squawk', pitch: 0.8 }),
  toucan: sp('Rainbow-billed toucan', 'Tropical', 0.95, { beak: 0.29, beakW: 0.035, head: 0.058, w: 0.11, len: 0.44 }, { root: 0.4, tip: 0.3, hand: 0.5, le: -0.13, fingers: 5 },
    { type: 'fan', z0: 0.26, len: 0.38, w: 0.1 }, 0,
    K({ body: C(0.09, 0.085, 0.1), head: C(0.85, 0.74, 0.16), beak: C(0.52, 0.68, 0.2), covert: C(0.1, 0.09, 0.1), flight: C(0.09, 0.08, 0.09), prim: C(0.08, 0.075, 0.08), tail: C(0.09, 0.08, 0.09) }, { rump: C(0.92, 0.9, 0.86) }),
    { freq: 4.6, amp: 0.85, glide: [1.2, 2.6], flap: [0.9, 1.8] }, { bound: 0.35, formation: 'loose', call: 'croak', pitch: 1.4 }),
  magpie: sp('Formosan blue magpie', 'Songbirds', 0.68, { beak: 0.1, beakW: 0.02, head: 0.06, w: 0.13, len: 0.5 }, { root: 0.44, tip: 0.32, hand: 0.5, le: -0.14, fingers: 5 },
    { type: 'wedge', z0: 0.28, len: 1.24, w: 0.12 }, 0,
    K({ body: C(0.24, 0.32, 0.58), head: C(0.07, 0.07, 0.08), beak: C(0.72, 0.15, 0.1), covert: C(0.25, 0.33, 0.6), flight: C(0.13, 0.16, 0.32), prim: C(0.1, 0.12, 0.24), tail: C(0.25, 0.33, 0.6) }, { tail2: C(0.88, 0.88, 0.87) }),
    { freq: 5.0, amp: 0.8, glide: [1.0, 2.2], flap: [0.8, 1.6] }, { formation: 'loose', call: 'chatter', pitch: 0.7 }),
  // not a bird at all: a small light that flies with the wind (spirit.js)
  spirit: sp('Spirit orb', 'Spirit', 0.6, {}, { root: 0.2, tip: 0.1, hand: 0.6 }, { type: 'fan', z0: 0.15, len: 0.1, w: 0.06 }, 0,
    K({ body: C(1, 0.93, 0.76), head: C(1, 0.93, 0.76), covert: C(1, 0.93, 0.76), flight: C(1, 0.93, 0.76), prim: C(1, 0.93, 0.76), tail: C(1, 0.93, 0.76) }),
    { freq: 0.5, amp: 0.02, glide: [30, 60], flap: [0.1, 0.2] }, { spirit: 1, soarer: 1, formation: 'loose', call: 'chime', pitch: 1 }),
});
// existing five: groups, formations and calls
Object.assign(SPECIES.eagle, { group: 'Raptors', formation: 'loose', soarer: 1, spacing: 1.8, call: 'whistle', pitch: 1.6, nape: 1 });
Object.assign(SPECIES.albatross, { group: 'Seabirds', formation: 'loose', dynSoar: 1, spacing: 1.6, call: 'silent' });
Object.assign(SPECIES.stork, { group: 'Waterbirds', formation: 'loose', soarer: 1, call: 'clatter' });
Object.assign(SPECIES.crane, { group: 'Waterbirds', formation: 'v', soarer: 1, call: 'bugle', pitch: 1.0 });
Object.assign(SPECIES.goose, { group: 'Waterbirds', formation: 'v', call: 'honk', pitch: 1.2, darkNeck: 1 });
// one-line field notes shown under the bird picker
const NOTES = {
  eagle: 'Broad fingered wings, long glides on thermals', albatross: 'Locked wings, almost never flaps', stork: 'Soars on thermals in loose flocks · silent in flight (it clatters its bill at the nest)',
  crane: 'Neck and legs outstretched, flies in Vs', goose: 'Steady beats in V lines, honking',
  swallowkite: 'Floats and rolls, steering with a scissor tail · klee-klee', amurfalcon: 'Sharp pointed wings, quick turns · shrill chatter',
  greyalbatross: 'Dynamic soaring on locked wings · silent', sootyshearwater: 'Stiff wings, steep side-to-side banking · silent at sea',
  shorttailshearwater: 'Fast, low, banking glides · silent at sea', arctictern: 'Light, buoyant, forked streamers · rasping kteerr',
  tropicbird: 'Brisk beats and glides, long white streamers · piercing whistle', flamingo: 'Neck forward, legs back, in wavy lines · goose-like honks',
  siberiancrane: 'Slow regal soaring in loose Vs · flute-like bugling', snowgoose: 'Strong steady beats in shifting Vs · yapping honks',
  starling: 'Murmurations: the flock rolls like smoke · squeaks and rattles', quelea: 'Tiny, hyper-dense swirling flocks · chips and twitters',
  wheatear: 'Bounding flight, white rump flashes · chack-chack', swift: 'Scythe wings, screaming parties, lives on the wing · shrill sreee',
  beeeater: 'Swooping, swallow-like glides · rolling prrit', dunlin: 'Tight flocks that twist as one · buzzy jeezp',
  redknot: 'Fast direct flight in tight groups · low knut', godwit: 'Endurance flier in lines and Vs · yak-yak-yak',
  pectoral: 'Zig-zag bursts when flushed · dry krrt', greatsnipe: 'Heavy, bullet-straight and low · husky croak',
  vulture: 'Vast fingered wings, circles for hours without a beat · hisses and grunts', pelican: 'Huge wings in long gliding lines, neck drawn in · silent on the wing',
  peacock: 'Bursts of strong beats and long glides, the train of eyes rippling behind · may-awe!', toucan: 'A few quick flaps, then a dipping glide behind that bill · frog-like croaks',
  magpie: 'Follows its family in single file, long banded tail streaming · chattering kyak-kyak', spirit: 'A small light that rides the wind with others of its kind · nothing hunts it · glass-clear notes',
  quetzal: 'Undulating, tail plumes ripple like ribbons · k\'wak', macaw: 'Powerful straight flight, blazing colours · raucous raaak',
};
for (const [k, v] of Object.entries(NOTES)) if (SPECIES[k]) SPECIES[k].note = v;
export const GROUPS = ['Raptors', 'Seabirds', 'Waterbirds', 'Songbirds', 'Shorebirds', 'Tropical', 'Spirit'];

// thermal markers: red kites (forked tail, rufous) so they never read as the player's species
export const KITE = {
  label: 'Red kite', span: 1.7,
  body: [[-0.27, 0.006, 0.006, 3], [-0.23, 0.016, 0.014, 3], [-0.21, 0.03, 0.028, 5], [-0.15, 0.035, 0.03, 5],
    [-0.07, 0.055, 0.045, 0], [0.04, 0.058, 0.045, 0], [0.14, 0.04, 0.03, 0]],
  wing: { U: [0, 0.15, 0.3, 0.45, 0.6], LE: [-0.06, -0.09, -0.1, -0.09, -0.06], TE: [0.16, 0.17, 0.16, 0.14, 0.12],
    tipsU: [1, 0.97, 0.92, 0.86, 0.79], tipsZ: [-0.02, 0.03, 0.08, 0.12, 0.15], fingerW: 0.84 },
  tail: { type: 'forked', z0: 0.12, len: 0.34, w: 0.12 },
  legs: 0,
  col: { body: C(0.52, 0.24, 0.12), head: C(0.72, 0.7, 0.66), beak: C(0.5, 0.45, 0.2), covert: C(0.58, 0.3, 0.15),
    flight: C(0.14, 0.1, 0.08), prim: C(0.06, 0.05, 0.05), tail: C(0.62, 0.3, 0.14), legs: C(0.8, 0.7, 0.2), edge: 0.55, hand: 0.55, head2: C(0.72, 0.7, 0.66), mark: 0 },
  flight: { freq: 1.6, amp: 0.7, glide: [6, 10], flap: [0.8, 1.5] },
};
// Hong Kong's own bird of prey is the black kite: dark brown all over, a shallow fork in the tail, a pale patch under each hand
export const BLACK_KITE = { ...KITE, label: 'Black kite', span: 1.5, tail: { ...KITE.tail, len: 0.31, w: 0.14 }, col: { ...KITE.col, body: C(0.20, 0.135, 0.085), head: C(0.34, 0.27, 0.20), beak: C(0.06, 0.06, 0.06), covert: C(0.25, 0.17, 0.11), flight: C(0.10, 0.075, 0.06), prim: C(0.05, 0.04, 0.035), tail: C(0.19, 0.125, 0.08), head2: C(0.34, 0.27, 0.20) } };
export const DEFAULT_SPECIES = 'eagle';
// displayed size: about 4x life for big birds; small birds are scaled up more so they still read
// Bird size (pause menu): 'natural' draws birds at about half the classic game size, so they sit
// at a believable scale against houses and trees (the camera and flock spacing follow it);
// 'large' is the classic, easy-to-read size.
// Settings > World > Bird size: a factor from 0.12 (about life size for big birds) to 1 (the
// classic large size); 0.55 is the default ('natural'). Older saves stored 'natural' / 'large'.
export const BIRD_SIZE_DEFAULT = 0.55, BIRD_SIZE_MIN = 0.12, BIRD_SIZE_MAX = 1;
const CITYBIRDS = CHAPTER === 'hongkong', SIZE_KEY = CITYBIRDS ? 'gw-bsize-city' : 'gw-bsize';      // between houses birds are near their real size, and that choice is kept apart
let BIRD_SIZE = CITYBIRDS ? 0.2 : BIRD_SIZE_DEFAULT;
try {
  const v = localStorage.getItem(SIZE_KEY);
  if (v === 'large') BIRD_SIZE = 1; else if (v && !isNaN(+v)) BIRD_SIZE = Math.min(BIRD_SIZE_MAX, Math.max(BIRD_SIZE_MIN, +v));
} catch (e) { /* storage unavailable */ }
export const birdSizeMode = () => (BIRD_SIZE === 1 ? 'large' : 'natural');
export function setBirdSizeMode(m) { setBirdSize(m === 'large' ? 1 : BIRD_SIZE_DEFAULT); }
export const birdSize = () => BIRD_SIZE;
export function setBirdSize(v) { BIRD_SIZE = Math.min(BIRD_SIZE_MAX, Math.max(BIRD_SIZE_MIN, v)); try { localStorage.setItem(SIZE_KEY, String(+BIRD_SIZE.toFixed(3))); } catch (e) { /* storage unavailable */ } }
// how many times life size the given species is drawn at the current setting (real span: spec.span m)
export const lifeTimes = (spec) => (2 * halfSpanOf(spec)) / Math.max(0.1, spec.span);
export const halfSpanOf = (spec) => BIRD_SIZE * 4 * (0.62 * spec.span + 0.84);

// ---------------------------------------------------------------------------
// Geometry: body stations (ridge + two lower edges), a tail of the species' shape,
// trailing legs where the species carries them, and wings whose hand splits into
// slotted primaries (or one pointed tip for albatrosses).
// Real-bird proportions. The species tables were drawn too slender (wings ~35% too narrow
// front-to-back, bodies up to half as wide as real ones, worst on small birds), which reads as a
// paper glider rather than a bird. Corrected here, from measured ratios (in half-wingspans):
// body half-width about 0.10-0.12 for big birds and up to ~0.17 for small passerines; wing
// chord at the root about 0.45-0.55 of the half-span (less for ocean gliders and swifts).
function realProportions(spec) {
  const glider = spec.span >= 2.5 || /shearwater|albatross/i.test(spec.label || '');
  const isSwift = /swift/i.test(spec.label || '') && !/kite/i.test(spec.label || '');
  const chordF = glider ? 1.12 : isSwift ? 1.3 : 1.38;
  const st = spec.body;
  const maxW = Math.max(...st.filter((b) => b[3] === 0).map((b) => b[1]));
  const targetW = spec.span >= 1.5 ? 0.105 : spec.span >= 0.8 ? 0.125 : 0.155;
  const bodyF = Math.max(1, Math.min(2.4, targetW / maxW));
  const body = st.map(([z, w, h, part]) => part === 0 ? [z, w * bodyF, h * (1 + (bodyF - 1) * 0.85), part]
    : part === 5 ? [z, w * Math.sqrt(bodyF), h * Math.sqrt(bodyF), part] : [z, w, h, part]);
  const w = spec.wing;
  const widen = (le, te) => { const m = le + (te - le) * 0.3; return [m - (m - le) * chordF, m + (te - m) * chordF]; };
  const LE = [], TE = [];
  w.LE.forEach((le, i) => { const [a, b] = widen(le, w.TE[i]); LE.push(a); TE.push(b); });
  const zm = w.tipsZ.reduce((a, b) => a + b, 0) / w.tipsZ.length;
  const tipsZ = w.tipsZ.map((z) => zm + (z - zm) * (w.tipsZ.length > 1 ? chordF : 1));
  return { ...spec, body, wing: { ...w, LE, TE, tipsZ } };
}

export function buildBirdGeometry(spec0) {
  const spec = realProportions(spec0);
  const S = halfSpanOf(spec);
  const P = [], SPAN = [], SIDE = [], CHORD = [], PART = [], NRM = [];
  const push = (v) => { P.push(v.p[0] * S, v.p[1] * S, v.p[2] * S); SPAN.push(v.s ?? 0); SIDE.push(v.side ?? 0); CHORD.push(v.c ?? 0); PART.push(v.part ?? 0); NRM.push(...(v.n ?? [0, 1, 0])); };
  const tri = (a, b, c) => { push(a); push(b); push(c); };
  const st = spec.body;
  const z0 = st[0][0], z1 = st[st.length - 1][0];
  const headZ = st.filter((s) => s[3] === 5).map((s) => s[0]);
  const h0 = Math.min(...headZ), h1 = Math.max(...headZ);
  const along = (z, part) => (part === 5 ? (z - h0) / (h1 - h0 || 1) : (z - z0) / (z1 - z0));
  // body: a smooth loft through the stations, rounded all the way round (fuller back,
  // flatter belly), with smooth normals so it shades as a solid, rounded animal
  const RING = 10;
  const ring = (z, w, h, part, c) => {
    const pts = [];
    for (let k = 0; k <= RING; k++) {
      const t = (k / RING) * Math.PI * 2, cx = Math.cos(t), sy = Math.sin(t);
      const hh = sy >= 0 ? h : h * 0.72;
      const n = [cx / Math.max(w, 1e-4), sy / Math.max(hh, 1e-4), 0]; const l = Math.hypot(n[0], n[1]) || 1;
      pts.push({ p: [w * cx, hh * sy, z], part, c, n: [n[0] / l, n[1] / l, 0] });
    }
    return pts;
  };
  for (let i = 0; i < st.length - 1; i++) {
    const [za, wa, ha, pa] = st[i], [zb, wb, hb, pb] = st[i + 1];
    const part = pa === 3 ? 3 : (pa === 5 && pb === 5 ? 5 : pa === 5 ? 5 : 0);
    const A = ring(za, wa, ha, part, along(za, part)), B = ring(zb, wb, hb, part, along(zb, part));
    for (let k = 0; k < RING; k++) { tri(A[k], A[k + 1], B[k]); tri(B[k], A[k + 1], B[k + 1]); }
  }
  // tail
  const t = spec.tail;
  const T = (x, z, c = 0) => ({ p: [x, 0, z], part: 2, c });
  if (t.type === 'fan') {
    const fan = [-1, -0.55, 0, 0.55, 1];
    for (let k = 0; k < fan.length - 1; k++) {
      const xa = fan[k] * t.w, xb = fan[k + 1] * t.w;
      tri({ p: [0, 0.01, t.z0], part: 2 }, T(xa, t.z0 + t.len - Math.abs(fan[k]) * t.len * 0.25, 1), T(xb, t.z0 + t.len - Math.abs(fan[k + 1]) * t.len * 0.25, 1));
    }
  } else if (t.type === 'wedge') {
    tri({ p: [0, 0.01, t.z0], part: 2 }, T(-t.w, t.z0 + t.len * 0.6, 1), T(0, t.z0 + t.len, 1));
    tri({ p: [0, 0.01, t.z0], part: 2 }, T(0, t.z0 + t.len, 1), T(t.w, t.z0 + t.len * 0.6, 1));
  } else if (t.type === 'streamers') { // short fan plus two long central streamers (tropicbirds, bee-eaters, quetzals)
    const fan = [-1, -0.5, 0, 0.5, 1];
    for (let k = 0; k < fan.length - 1; k++) tri({ p: [0, 0.01, t.z0], part: 2 }, T(fan[k] * t.w, t.z0 + t.len, 0.5), T(fan[k + 1] * t.w, t.z0 + t.len, 0.5));
    const sw = t.ribbon ? 0.022 : 0.008, zs = t.z0 + t.len * 0.6, ze = t.z0 + t.streamer;
    for (const sd of [-1, 1]) {
      const x = sd * (t.ribbon ? 0.014 : 0.004);
      tri(T(x - sw, zs, 0.6), T(x + sw, zs, 0.6), T(x - sw * 0.6, ze, 0.95)); tri(T(x - sw * 0.6, ze, 0.95), T(x + sw, zs, 0.6), T(x + sw * 0.6, ze, 0.95));
    }
  } else { // forked
    for (const sd of [-1, 1]) {
      tri({ p: [0, 0.01, t.z0], part: 2 }, T(sd * t.w * 0.45, t.z0 + t.len * 0.55, 0.5), T(sd * t.w, t.z0 + t.len, 1));
      tri({ p: [0, 0.01, t.z0], part: 2 }, T(sd * t.w, t.z0 + t.len, 1), T(sd * t.w * 0.2, t.z0 + t.len * 0.62, 0.6));
    }
  }
  // trailing legs (storks, cranes)
  if (spec.legs > 0) {
    for (const sd of [-1, 1]) {
      const x = sd * 0.012, za = st[st.length - 1][0] - 0.06, zb = za + spec.legs;
      const L = (dx, z) => ({ p: [x + dx, -0.006, z], part: 6 });
      tri(L(-0.004, za), L(0.004, za), L(-0.003, zb)); tri(L(-0.003, zb), L(0.004, za), L(0.003, zb));
    }
  }
  // wings
  const w = spec.wing;
  const X = (u) => 0.05 + u * 0.95;
  const CH = [0, 0.3, 0.5, 0.75, 1];
  const last = w.U.length - 1;
  for (const side of [1, -1]) {
    const V = (i, j) => ({ p: [side * X(w.U[i]), 0, w.LE[i] + (w.TE[i] - w.LE[i]) * CH[j]], s: w.U[i], side, c: CH[j], part: 1 });
    for (let i = 0; i < last; i++) for (let j = 0; j < CH.length - 1; j++) {
      tri(V(i, j), V(i, j + 1), V(i + 1, j)); tri(V(i + 1, j), V(i, j + 1), V(i + 1, j + 1));
    }
    const wl = w.LE[last], wt = w.TE[last], uw = w.U[last], n = w.tipsU.length;
    // the hand's slotted primaries fan out (tips spread wider than their bases), each a
    // slightly different length, like a real soaring bird's "fingers" rather than a comb
    const zMid = w.tipsZ.reduce((a2, b2) => a2 + b2, 0) / n;
    const tipZ = w.tipsZ.map((z, k) => zMid + (z - zMid) * 1.55 + (k % 2 ? 0.012 : -0.006));
    const tipU = w.tipsU.map((u, k) => u - [0, 0.025, 0.008, 0.03, 0.012, 0.02, 0.005][k % 7] * (n > 1 ? 1 : 0));
    if (n === 1) {
      for (let k = 0; k < 1; k++) {
        const a = { p: [side * X(uw), 0, wl], s: uw, side, c: 0, part: 4 }, b = { p: [side * X(uw), 0, wt], s: uw, side, c: 1, part: 4 };
        tri(a, b, { p: [side * X(w.tipsU[0]), 0, w.tipsZ[0]], s: 1, side, c: 0.5, part: 4 });
      }
      continue;
    }
    // the hand stays solid about half way to the tips; only beyond that do the primaries
    // separate into short, broad, round-tipped fingers that fan out
    const uS = uw + 0.5 * (Math.min(...tipU) - uw);
    const leS = wl + (tipZ[0] - wl) * 0.4, teS = wt + (tipZ[n - 1] - wt) * 0.4;
    const HV = (u, le, te, j) => ({ p: [side * X(u), 0, le + (te - le) * CH[j]], s: u, side, c: CH[j], part: 1 });
    for (let j = 0; j < CH.length - 1; j++) {
      tri(HV(uw, wl, wt, j), HV(uw, wl, wt, j + 1), HV(uS, leS, teS, j)); tri(HV(uS, leS, teS, j), HV(uw, wl, wt, j + 1), HV(uS, leS, teS, j + 1));
    }
    for (let k = 0; k < n; k++) {
      const c0 = k / n, c1 = (k + w.fingerW) / n, bw = (teS - leS) * w.fingerW / n;
      const a = { p: [side * X(uS), 0, leS + (teS - leS) * c0], s: uS, side, c: c0, part: 4 };
      const b = { p: [side * X(uS), 0, leS + (teS - leS) * c1], s: uS, side, c: c1, part: 4 };
      const tw = bw * 0.36, tu = tipU[k], tz = tipZ[k];
      const t0 = { p: [side * X(tu - 0.03), 0, tz - tw], s: tu - 0.03, side, c: c0, part: 4 };
      const t1 = { p: [side * X(tu - 0.03), 0, tz + tw], s: tu - 0.03, side, c: c1, part: 4 };
      const ap = { p: [side * X(tu), 0, tz], s: tu, side, c: (c0 + c1) / 2, part: 4 };
      tri(a, b, t1); tri(a, t1, t0); tri(t0, t1, ap);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  // span, side, chord and part packed in one attribute (keeps the shadow shader under the attribute limit)
  const SEG = new Float32Array(SPAN.length * 4);
  for (let i = 0; i < SPAN.length; i++) { SEG[i * 4] = SPAN[i]; SEG[i * 4 + 1] = SIDE[i]; SEG[i * 4 + 2] = CHORD[i]; SEG[i * 4 + 3] = PART[i]; }
  g.setAttribute('aSeg', new THREE.Float32BufferAttribute(SEG, 4));
  g.setAttribute('aNrm', new THREE.Float32BufferAttribute(NRM, 3));
  return g;
}

export function wingTipZ(spec) { return spec.wing.tipsZ[0] * halfSpanOf(spec); }

const v3 = (c) => new THREE.Vector3(...c.map((x) => Math.pow(x, 2.2)));
export function makeBirdMaterial(shared, spec) {
  const S = halfSpanOf(spec), SH = S * 0.05;
  const c = spec.col;
  const band = c.band || { col: [0, 0, 0], at: 0, w: 0, from: 0, to: 0 };
  const extra = {
    cBand: { value: v3(band.col) }, uBand: { value: new THREE.Vector4(band.at, band.w, band.from, band.to) }, uHasBand: { value: c.band ? 1 : 0 },
    cRump: { value: v3(c.rump || c.body) }, uHasRump: { value: c.rump ? 1 : 0 },
    cTail2: { value: v3(c.tail2 || c.tail.map((x) => x * 0.6)) }, uHasTail2: { value: c.tail2 ? 1 : 0 },
    cIrid: { value: v3(c.irid || [0, 0, 0]) }, cIrid2: { value: v3(c.irid2 || c.irid || [0, 0, 0]) }, uIrid: { value: c.irid ? 1 : 0 },
    cSpeck: { value: v3(c.speckCol || [0.92, 0.9, 0.85]) }, uSpeck: { value: c.speck || 0 }, uStreak: { value: c.streak || 0 },
  };
  const uniforms = Object.assign({}, shared, extra, {
    cBody: { value: v3(c.body) }, cHead: { value: v3(c.head) }, cHead2: { value: v3(c.head2) }, cBeak: { value: v3(c.beak) },
    cCovert: { value: v3(c.covert) }, cFlight: { value: v3(c.flight) }, cPrim: { value: v3(c.prim) },
    cTail: { value: v3(c.tail) }, cLegs: { value: v3(c.legs) }, uEdge: { value: c.edge }, uHand: { value: c.hand }, uMark: { value: c.mark },
  });
  return new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aSeg; attribute vec3 aNrm;
      attribute vec4 aWing; attribute vec4 aWing2; attribute vec2 aTint;
      varying vec3 vW; varying vec3 vN; varying vec2 vTint; varying float vSpan; varying float vChord; varying float vPart; varying vec3 vLoc;
      ${wingGLSL(S, SH, spec)}
      void main(){
        float aSpan = aSeg.x, aSide = aSeg.y, aChord = aSeg.z, aPart = aSeg.w;
        vec3 p = position;
        vLoc = position / ${S.toFixed(4)};
        vec3 n = aNrm;
        if (aSide != 0.0) {
          p = wingPose(p, aSpan, aSide, aChord, aWing, aWing2, n);
        }
        vec4 w = instanceMatrix * vec4(p, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(instanceMatrix) * n);
        vTint = aTint; vSpan = aSpan; vChord = aChord; vPart = aPart;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vW; varying vec3 vN; varying vec2 vTint; varying float vSpan; varying float vChord; varying float vPart; varying vec3 vLoc;
      uniform vec3 cBody, cHead, cHead2, cBeak, cCovert, cFlight, cPrim, cTail, cLegs;
      uniform float uEdge, uHand, uMark;
      uniform vec3 cBand, cRump, cTail2, cIrid, cIrid2, cSpeck; uniform vec4 uBand;
      uniform vec2 uBirdWx; uniform float uHasBand, uHasRump, uHasTail2, uIrid, uSpeck, uStreak;
      ${NOISE}
      ${ATMOS}
      // overlapping feathers laid like scales: tone of one feather in a staggered grid
      // (tip pointing towards +y of q), with the shadowed edge where it overlaps the next row
      // and a paler fringe along its rounded tip. detail: 1 near, 0 far (fades the pattern).
      float scales(vec2 q, float detail, float fringe, out float idh){
        q.x += 0.5 * mod(floor(q.y), 2.0);
        vec2 f = fract(q), id = floor(q);
        idh = hash12(id + 17.0);
        float tipY = 0.72 + 0.22 * cos((f.x - 0.5) * 3.3);           // rounded feather tip
        float body = 1.0 - smoothstep(tipY - 0.05, tipY + 0.02, f.y);
        float under = smoothstep(tipY - 0.02, tipY + 0.06, f.y) * (1.0 - smoothstep(tipY + 0.06, tipY + 0.3, f.y));
        float fr = smoothstep(tipY - 0.2, tipY - 0.04, f.y) * body;
        float t = (0.94 + 0.12 * idh) * (1.0 - 0.28 * under) * (1.0 + fringe * fr);
        t *= 0.96 + 0.08 * smoothstep(0.0, 0.6, f.y) * body;          // a little lighter towards the tip
        return mix(1.0, t, detail);
      }
      void main(){
        vec3 v = normalize(cameraPosition - vW);
        vec3 n = normalize(vN);
        // seeing the underside of a wing (its normal points up out of the upper surface)
        float under = (vPart > 0.5 && vPart < 1.5 || vPart > 3.5 && vPart < 4.5) && dot(n, v) < 0.0 ? 1.0 : 0.0;
        if (dot(n, v) < 0.0) n = -n;
        vec3 alb;
        if (vPart > 5.5) alb = cLegs;
        else if (vPart > 4.5) {                       // head and its markings
          alb = cHead;
          if (uMark > 0.5 && uMark < 1.5) { alb = mix(cHead, cHead2, smoothstep(0.35, 0.45, vChord) * (1.0 - smoothstep(0.6, 0.7, vChord))); } // crane: red crown
          if (uMark > 1.5 && uMark < 2.5) { float bars = step(0.45, vChord) * (1.0 - step(0.58, vChord)) + step(0.75, vChord) * (1.0 - step(0.86, vChord)); alb = mix(cHead, cHead2, bars); } // bar-headed goose
          if (uMark > 2.5 && uMark < 3.5) { alb = mix(cHead, cHead2, smoothstep(0.2, 0.3, vChord) * (1.0 - smoothstep(0.45, 0.55, vChord)) * 0.7); } // albatross brow
          if (uMark > 3.5 && uMark < 4.5) { alb = mix(cHead, cHead2, smoothstep(0.12, 0.22, vChord)); }                 // tern: black cap
          if (uMark > 4.5 && uMark < 5.5) { alb = mix(cHead, cHead2, smoothstep(0.3, 0.36, vChord) * (1.0 - smoothstep(0.52, 0.58, vChord))); } // eye stripe
          if (uMark > 5.5) { alb = mix(cHead2, cHead, smoothstep(0.38, 0.5, vChord)); }                                // red face
        }
        else if (vPart > 3.5) alb = cPrim;
        else if (vPart > 2.5) alb = cBeak;
        else if (vPart > 1.5) {
          alb = uHasTail2 > 0.5 ? mix(cTail, cTail2, smoothstep(0.62, 0.78, vChord)) : mix(cTail, cTail * 0.6, smoothstep(0.75, 1.0, vChord));
          alb *= 0.92 + 0.08 * smoothstep(0.0, 0.3, abs(fract(vChord * 8.0) - 0.5));
        }
        else if (vPart > 0.5) {
          // where the coverts end: a clean line, gently scalloped by the rounded tips of the
          // greater coverts (not a zigzag)
          float edge = uEdge + 0.012 * (1.0 - abs(sin(vSpan * 3.14159 * 24.0))) + 0.01 * sin(vSpan * 9.0);
          float flight = smoothstep(edge - 0.04, edge + 0.02, vChord);
          alb = mix(cCovert, cFlight, flight);
          alb = mix(alb, cPrim, smoothstep(uHand - 0.03, uHand + 0.03, vSpan));
          // close up: rows of overlapping, scalloped covert feathers with pale fringes; flight
          // feathers each their own tone, with a pale shaft, fine barbs and a shadowed edge
          // where one overlaps the next
          float near = 1.0 - smoothstep(0.004, 0.02, fwidth(vSpan));
          float idh;
          // coverts: rows that wander a little, feathers of slightly different sizes
          vec2 cq = vec2(vSpan * 30.0 + 0.6 * vnoise(vec2(vChord * 6.0, vSpan * 9.0)), vChord * 9.0 - 0.25 + 0.35 * vnoise(vec2(vSpan * 11.0, 2.0)));
          float cov = scales(cq, (1.0 - smoothstep(0.25, 0.7, length(fwidth(cq)))), 0.22, idh);
          alb *= mix(cov, 1.0, flight);
          // flight feathers: angled out towards the tip, unevenly wide (no two alike), so the
          // wing doesn't read as a ruled comb; the overlaps are soft and only show close up
          float fs = vSpan * 22.0 + vChord * 1.6 + 0.55 * sin(vSpan * 9.1) + 0.3 * sin(vSpan * 23.7 + 1.3) + 0.25 * vnoise(vec2(vSpan * 40.0, 1.0)), ff = fract(fs);
          float fid = hash12(vec2(floor(fs), 3.0));
          float edgeSh = smoothstep(0.7, 1.0, ff) * 0.13 * (0.6 + 0.8 * fid);
          float shaft = 1.0 - smoothstep(0.0, 0.05, abs(ff - 0.45));
          float barbs = 0.5 + 0.5 * sin((vChord * 220.0 + abs(ff - 0.45) * 14.0) * 3.14159);
          float fine = 1.0 - smoothstep(0.0015, 0.006, fwidth(vChord));
          float fl = (0.95 + 0.1 * fid) * (1.0 - edgeSh * near) * (1.0 - 0.06 * barbs * fine);
          alb *= mix(1.0, fl, flight * near);
          alb = mix(alb, alb * 1.3 + 0.03, shaft * flight * 0.25 * near);
          alb *= 1.0 - 0.12 * smoothstep(0.75, 1.0, vChord) * flight;                       // darker feather ends
          // rounded feather tips: shallow notches between the flight feathers
          float tipN = pow(abs(sin(vSpan * 18.0 * 3.14159)), 0.35);
          if (near > 0.5 && flight > 0.5 && vSpan > uHand - 0.04 && vChord > 0.985 - 0.022 * (1.0 - tipN)) discard;   // primaries only
          // wing band / wingbar (macaw yellow, dunlin white bar, tropicbird black bar)
          float bandM = uHasBand * smoothstep(uBand.y * 0.5, uBand.y * 0.3, abs(vChord - uBand.x - 0.03 * sin(vSpan * 30.0))) * step(uBand.z, vSpan) * step(vSpan, uBand.w);
          alb = mix(alb, cBand, bandM);
        } else {
          alb = cBody;
          ${spec.darkNeck ? 'alb = mix(cHead2 * 2.5, cBody, smoothstep(0.12, 0.3, vChord)); // dark neck' : ''}
          ${spec.nape ? 'alb = mix(cHead, cBody, smoothstep(0.08, 0.22, vChord)); // golden nape' : ''}
          alb = mix(alb, cRump, uHasRump * smoothstep(0.74, 0.8, vChord));            // pale/rufous rump patch
        }
        // contour feathers on the body and head, small and neat on the head
        if (vPart < 0.5 || (vPart > 4.5 && vPart < 5.5)) {
          float k = vPart > 4.5 ? 1.7 : 1.0;
          vec2 bq = vec2(vLoc.x * 150.0 * k, vLoc.z * 105.0 * k + vLoc.y * 40.0);
          float idb;
          alb *= scales(bq, 1.0 - smoothstep(0.2, 0.6, length(fwidth(bq))), 0.12, idb);
        }
        // primaries: one shaft and barbs down each finger
        if (vPart > 3.5 && vPart < 4.5) {
          float pf = fract(vChord * ${Math.max(1, spec.wing.tipsU.length).toFixed(1)});
          float near4 = 1.0 - smoothstep(0.01, 0.05, fwidth(vChord * ${Math.max(1, spec.wing.tipsU.length).toFixed(1)}));
          float sh4 = 1.0 - smoothstep(0.0, 0.06, abs(pf - 0.42));
          alb = mix(alb, alb * 1.3 + 0.03, sh4 * 0.22 * near4);
          alb *= 1.0 - 0.08 * (0.5 + 0.5 * sin((vSpan * 260.0 + abs(pf - 0.42) * 10.0) * 3.14159)) * near4;
          alb *= 1.0 - 0.06 * smoothstep(0.85, 1.0, pf) * near4;
        }
        // tail: separate feathers, each with its shaft
        if (vPart > 1.5 && vPart < 2.5) {
          float tx = vLoc.x * 90.0, tf = fract(tx);
          float nearT = 1.0 - smoothstep(0.1, 0.45, fwidth(tx));
          alb *= 1.0 - (smoothstep(0.85, 1.0, tf) * 0.25 - (1.0 - smoothstep(0.0, 0.05, abs(tf - 0.5))) * 0.25) * nearT;
          alb *= 0.94 + 0.1 * hash12(vec2(floor(tx), 9.0)) * nearT;
        }
        // underwing: the coverts take on the body's tone and read a little paler and flatter
        // (the flight feathers keep their colour: storks and cranes stay black-tipped)
        if (under > 0.5) {
          float fl2 = vPart > 3.5 ? 1.0 : smoothstep(uEdge - 0.04, uEdge + 0.02, vChord);
          alb = mix(alb, mix(cBody, cCovert, 0.35) * 1.08, (1.0 - fl2) * 0.65);
          alb *= 1.06;
        }
                // streaked and speckled plumage (shorebirds, quelea, starling)
        if (vPart < 1.5 || vPart > 4.5) {
          float st = step(0.58, vnoise(vec2(vChord * 46.0 + vSpan * 9.0, vSpan * 34.0 + vChord * 5.0)));
          alb *= 1.0 - uStreak * 0.38 * st;
          float sp = step(0.9, hash12(floor(vec2(vSpan * 60.0 + 3.0, vChord * 34.0))));
          alb = mix(alb, cSpeck, sp * uSpeck);
        }
        // iridescence: metallic sheen that shifts hue with the viewing angle
        if (uIrid > 0.5 && vPart < 2.5) {
          float ang = 1.0 - abs(dot(n, v));
          alb += mix(cIrid, cIrid2, 0.5 + 0.5 * sin(vSpan * 14.0 + vChord * 9.0 + ang * 6.0)) * (0.2 + 0.8 * ang) * 0.32;
        }
        alb *= vTint.x;
        float sun = (dot(n, uSunDir) + 0.3) / 1.3;
        float ao = vPart > 0.5 && vPart < 1.5 ? mix(0.82, 1.0, smoothstep(0.0, 0.35, vSpan)) : 0.9;
        vec3 c = alb * (uSunColor * max(sun, 0.0) * 0.72 + uSkyColor * 0.9) * ao;
        c += uSunColor * pow(max(dot(reflect(-uSunDir, n), v), 0.0), 24.0) * 0.02;
        c += alb * uSunColor * pow(max(dot(reflect(-uSunDir, n), v), 0.0), 6.0) * 0.06;          // satin sheen of feathers
        // backlit: sunlight glowing through the thin wing and tail feathers (more at the edges)
        if (vPart > 0.5 && vPart < 4.5 && vPart != 3.0) {
          float back = pow(max(dot(-v, uSunDir), 0.0), 3.0) * max(-dot(n, uSunDir) + 0.25, 0.0);
          float thin = vPart > 3.5 ? 1.0 : mix(0.4, 1.0, smoothstep(0.4, 1.0, vChord));
          c += sqrt(max(alb, 0.0)) * alb * uSunColor * back * thin * 0.9;
        }
        float rim = pow(1.0 - abs(dot(n, v)), 3.0);
        c += uSkyColor * rim * (0.06 + vTint.y * 0.08);
        c = mix(c * (1.0 - 0.26 * uBirdWx.x) + uSkyColor * uBirdWx.x * (0.05 * max(n.y, 0.0) + 0.35 * pow(1.0 - abs(dot(n, v)), 4.0)), (uSkyColor * 1.2 + uSunColor * 0.3) * 0.75, uBirdWx.y * 0.5 * smoothstep(0.80, 0.99, n.y));      // wet feathers, snow on the back
        c = applyHaze(c, vW);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// ---- Articulated wing -------------------------------------------------------------------
// The wing is a chain of three bones like a real bird's: arm (shoulder to elbow), forearm
// (elbow to wrist) and hand (wrist to tip). Each joint has its own elevation (up/down) and
// sweep (back), and the wing twists about its span. Per bird the CPU sends
//   aWing  = (shoulder elevation, elbow bend, wrist/hand bend, bank)
//   aWing2 = (forearm sweep, hand sweep, twist at the tip, arm sweep)
// Pattern from wing-kinematics studies of free-flying birds: the hand lags the arm (the wing
// bends like a whip), it pronates (leading edge down) on the downstroke and supinates on the
// upstroke, and the wing flexes at elbow and wrist on the upstroke, sweeping the hand back.
export function wingSegments(spec) {
  const uW = spec.wing.U[spec.wing.U.length - 1];
  return { uE: uW * 0.42, uW };
}
// The wing's spine is a smooth curve, not three straight bones: the bend angle changes gradually
// through the elbow and wrist, and the primaries carry the hand's bend on out to the tip, so a
// beating wing flexes like a real one (tips trailing on the downstroke, a soft S on the way up).
// Angles along the span: arm e1/s1, forearm e2/s2, hand e3/s3, and at the tip e4/s4.
export function wingSpineGLSL(L1, L2, LH, JW) {
  const f = (x) => x.toFixed(5);
  return /* glsl */ `
    vec3 wDir(float e, float s){ return vec3(cos(e) * cos(s), sin(e) * cos(s), sin(s)); }
    vec2 wAng(float r, vec4 E, vec4 Sw){
      const float L1 = ${f(L1)}, L2 = ${f(L2)}, LH = ${f(LH)}, JW = ${f(JW)};
      float k1 = smoothstep(L1 - JW, L1 + JW, r), k2 = smoothstep(L1 + L2 - JW, L1 + L2 + JW, r);
      float k3 = smoothstep(L1 + L2 + LH * 0.15, L1 + L2 + LH * 1.05, r);
      return vec2(mix(mix(mix(E.x, E.y, k1), E.z, k2), E.w, k3), mix(mix(mix(Sw.x, Sw.y, k1), Sw.z, k2), Sw.w, k3));
    }
    // point on the spine at distance r from the shoulder (8-step integration of the bent curve)
    vec3 wSpine(float r, vec4 E, vec4 Sw, out vec2 ang){
      vec3 acc = vec3(0.0); float dr = r / 8.0;
      for (int i = 0; i < 8; i++) { vec2 a = wAng((float(i) + 0.5) * dr, E, Sw); acc += wDir(a.x, a.y) * dr; }
      ang = wAng(r, E, Sw); return acc;
    }
    void wAngles(vec4 W, vec4 W2, float side, out vec4 E, out vec4 Sw){
      float e1 = W.x - W.w * side * 0.22, e2 = e1 + W.y, e3 = e2 + W.z - W.w * side * 0.1;
      float s1 = W2.w, s2 = s1 + W2.x, s3 = s2 + W2.y;
      E = vec4(e1, e2, e3, e3 + 0.4 * (e3 - e2)); Sw = vec4(s1, s2, s3, s3 + 0.3 * (s3 - s2));
      // in a banked turn the inner wing flexes a little (hand swept back, slightly lowered) and
      // the outer wing reaches out straight
      float inner = max(0.0, W.w * side), outer = max(0.0, -W.w * side);
      Sw += vec4(0.0, 0.1, 0.22, 0.28) * inner - vec4(0.0, 0.02, 0.06, 0.07) * outer;
      E += vec4(0.0, 0.0, -0.06, -0.08) * inner;
    }`;
}
export function wingGLSL(S, SH, spec) {
  const R = S * 0.95, { uE, uW } = wingSegments(spec);
  const f = (x) => x.toFixed(5);
  return /* glsl */ `
    ${wingSpineGLSL(uE * R, (uW - uE) * R, Math.max(0.12, 1 - uW) * R, 0.12 * R)}
    // p: rest-pose vertex, u: span fraction, side: -1/+1; returns posed vertex and its normal
    vec3 wingPose(vec3 p, float u, float side, float chordC, vec4 W, vec4 W2, out vec3 nOut){
      float r = max(abs(p.x) - ${f(SH)}, 0.0);
      vec4 E, Sw; wAngles(W, W2, side, E, Sw); vec2 ang;
      vec3 sp = vec3(${f(SH)}, 0.0, 0.0) + wSpine(r, E, Sw, ang);
      float e = ang.x, s = ang.y;
      vec3 d = wDir(e, s), n0 = vec3(-sin(e), cos(e), 0.0), c = cross(d, n0);
      float tw = W2.z * u * u;
      vec3 c2 = c * cos(tw) + n0 * sin(tw), n2 = n0 * cos(tw) - c * sin(tw);
      float cc = clamp(chordC, 0.0, 1.0);
      float camber = sin(3.14159 * cc) * ${f(S * 0.028)} * (1.0 - 0.55 * u);
      vec3 q = sp + c2 * p.z + n2 * (p.y + camber);
      vec3 nn = normalize(n2 - c2 * cos(3.14159 * cc) * 0.32 * (1.0 - 0.55 * u));
      q.x *= side; nn.x *= side;
      nOut = nn;
      return q;
    }`;
}
// CPU copy of wingPose for one point (wingtip trails)
export function wingPoseJS(spec, H, W, W2, side, u, pz, out) {
  const R = H * 0.95, SH = H * 0.05, { uE, uW } = wingSegments(spec);
  const L1 = uE * R, L2 = (uW - uE) * R, LH = Math.max(0.12, 1 - uW) * R, JW = 0.12 * R, r = u * R;
  const e1 = W[0] - W[3] * side * 0.22, e2 = e1 + W[1], e3 = e2 + W[2] - W[3] * side * 0.1, e4 = e3 + 0.4 * (e3 - e2);
  const s1 = W2[3], s2 = s1 + W2[0], s3 = s2 + W2[1], s4 = s3 + 0.3 * (s3 - s2);
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const ang = (x) => { const k1 = ss(L1 - JW, L1 + JW, x), k2 = ss(L1 + L2 - JW, L1 + L2 + JW, x), k3 = ss(L1 + L2 + LH * 0.15, L1 + L2 + LH * 1.05, x);
    const m = (a, b, k) => a + (b - a) * k;
    return [m(m(m(e1, e2, k1), e3, k2), e4, k3), m(m(m(s1, s2, k1), s3, k2), s4, k3)]; };
  const v = [SH, 0, 0], dr = r / 8;
  for (let i = 0; i < 8; i++) { const [e, s] = ang((i + 0.5) * dr); v[0] += Math.cos(e) * Math.cos(s) * dr; v[1] += Math.sin(e) * Math.cos(s) * dr; v[2] += Math.sin(s) * dr; }
  const [et, st] = ang(r);
  const d = [Math.cos(et) * Math.cos(st), Math.sin(et) * Math.cos(st), Math.sin(st)], n0 = [-Math.sin(et), Math.cos(et), 0];
  const c = [d[1] * n0[2] - d[2] * n0[1], d[2] * n0[0] - d[0] * n0[2], d[0] * n0[1] - d[1] * n0[0]];
  const tw = W2[2] * u * u, ct = Math.cos(tw), stw = Math.sin(tw);
  for (let i = 0; i < 3; i++) v[i] += (c[i] * ct + n0[i] * stw) * pz;
  return out.set(side * v[0], v[1], v[2]);
}
// How each bird holds and moves its wings (fractions of a wingbeat, radians).
//   down: share of the beat spent in the downstroke   lag: how far the hand trails the arm
//   fold: elbow/wrist flexion on the upstroke (0 stiff, 1 folded tight like a songbird)
//   twist: pronation/supination at the tip   dihedral: arm angle when gliding (V up / droop)
//   hand: extra hand angle when gliding (negative = drooping tips, gull or kite crook)
//   sweep: hand swept back when gliding (falcons, swifts, shorebirds)   bound: fold shut between bursts
const WS = (down, lag, fold, twist, dihedral, hand, sweep, bound = 0) => ({ down, lag, fold, twist, dihedral, hand, sweep, bound });
export const WING_STYLE = {
  eagle: WS(0.55, 0.09, 0.45, 0.22, 0.13, 0.07, 0.02),            // shallow V, upturned fingers
  kite: WS(0.55, 0.09, 0.5, 0.22, 0.08, 0.02, 0.06),
  albatross: WS(0.5, 0.05, 0.25, 0.12, -0.01, -0.06, 0.12),     // flat, locked, slightly drooped hands
  greyalbatross: WS(0.5, 0.05, 0.25, 0.12, -0.01, -0.06, 0.12),
  stork: WS(0.55, 0.08, 0.35, 0.2, 0.03, -0.04, 0.0),
  crane: WS(0.6, 0.08, 0.35, 0.2, 0.04, -0.05, 0.02),             // slow down, quick flick up
  siberiancrane: WS(0.6, 0.08, 0.35, 0.2, 0.04, -0.05, 0.02),
  goose: WS(0.55, 0.07, 0.45, 0.22, 0.02, -0.02, 0.05),
  snowgoose: WS(0.55, 0.07, 0.45, 0.22, 0.02, -0.02, 0.05),
  swallowkite: WS(0.55, 0.1, 0.55, 0.25, 0.1, -0.16, 0.12),     // crooked, angled wings
  amurfalcon: WS(0.52, 0.08, 0.55, 0.25, 0.04, -0.04, 0.22),
  sootyshearwater: WS(0.5, 0.04, 0.2, 0.12, 0.0, -0.02, 0.14), // stiff, fast, rigid
  shorttailshearwater: WS(0.5, 0.04, 0.2, 0.12, 0.0, -0.02, 0.14),
  arctictern: WS(0.48, 0.1, 0.5, 0.25, 0.08, -0.12, 0.2),       // buoyant, crooked at the wrist
  tropicbird: WS(0.5, 0.08, 0.4, 0.22, 0.05, -0.05, 0.1),
  flamingo: WS(0.55, 0.07, 0.35, 0.2, 0.0, -0.02, 0.04),
  starling: WS(0.5, 0.07, 0.85, 0.3, 0.0, -0.03, 0.3),          // triangular wings, fold tight
  quelea: WS(0.5, 0.07, 0.9, 0.3, 0.02, 0.0, 0.15, 1),
  wheatear: WS(0.5, 0.07, 0.9, 0.3, 0.02, 0.0, 0.12, 1),
  swift: WS(0.5, 0.03, 0.1, 0.15, 0.0, -0.05, 0.16),             // scythe wings, hardly fold
  beeeater: WS(0.52, 0.11, 0.45, 0.26, 0.04, -0.05, 0.2),        // pointed wings, fluid flicks
  dunlin: WS(0.5, 0.07, 0.6, 0.26, 0.0, -0.03, 0.28),           // pointed, swept, fast
  redknot: WS(0.5, 0.07, 0.6, 0.26, 0.0, -0.03, 0.26),
  godwit: WS(0.5, 0.07, 0.6, 0.26, 0.0, -0.03, 0.24),
  pectoral: WS(0.5, 0.07, 0.6, 0.26, 0.0, -0.03, 0.26),
  greatsnipe: WS(0.5, 0.07, 0.65, 0.26, 0.0, -0.02, 0.18),
  quetzal: WS(0.5, 0.09, 0.6, 0.26, 0.02, -0.02, 0.08),
  macaw: WS(0.52, 0.08, 0.55, 0.25, 0.02, -0.05, 0.14),
  vulture: WS(0.56, 0.1, 0.4, 0.2, 0.1, 0.1, 0.0),              // held in a shallow V, primaries curling up
  pelican: WS(0.55, 0.09, 0.35, 0.18, 0.02, -0.03, 0.03),       // flat, slightly arched
  peacock: WS(0.5, 0.08, 0.6, 0.28, 0.06, -0.06, 0.04),         // short broad wings, deep whirring strokes, bowed glides
  toucan: WS(0.5, 0.08, 0.65, 0.26, 0.02, -0.06, 0.06),
  magpie: WS(0.52, 0.09, 0.6, 0.26, 0.05, -0.06, 0.06),
  spirit: WS(0.5, 0, 0, 0, 0, 0, 0),
};
export function wingStyleOf(spec) {
  if (spec === KITE || spec === BLACK_KITE) return WING_STYLE.kite;
  if (spec.styleKey) return WING_STYLE[spec.styleKey];
  const key = Object.keys(SPECIES).find((k) => SPECIES[k] === spec);
  return WING_STYLE[key] || WS(0.52, 0.08, 0.5, 0.22, 0.04, -0.02, 0.08);
}
// The bird's ground shadow: the same mesh and wing bend (so flapping, gliding wings, tail and
// neck all show), projected along the sun onto the ground under the bird. A stencil keeps
// overlapping parts (and overlapping birds) from stacking darker.
export function makeBirdShadowMaterial(shared, spec) {
  const S = halfSpanOf(spec), SH = S * 0.05;
  return new THREE.ShaderMaterial({
    uniforms: { uSunDir: shared.uSunDir },
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    vertexShader: /* glsl */ `
      attribute vec4 aSeg; attribute vec3 aNrm;
      attribute vec4 aWing; attribute vec4 aWing2; attribute vec2 aTint; attribute vec4 aGround; attribute float aShadowA; uniform vec3 uSunDir; varying float vSA;
      varying vec3 vW; varying vec3 vN; varying vec2 vTint; varying float vSpan; varying float vChord; varying float vPart;
      ${wingGLSL(S, SH, spec)}
      void main(){
        float aSpan = aSeg.x, aSide = aSeg.y, aChord = aSeg.z, aPart = aSeg.w;
        vec3 p = position;
        vec3 n = aNrm;
        if (aSide != 0.0) {
          p = wingPose(p, aSpan, aSide, aChord, aWing, aWing2, n);
        }
        vec4 w = instanceMatrix * vec4(p, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(instanceMatrix) * n);
        vTint = aTint; vSpan = aSpan; vChord = aChord; vPart = aPart;
        // flatten onto the local ground plane (aGround = normal, offset) along the sun's rays
        vec3 sd = normalize(uSunDir);
        float tt = (dot(w.xyz, aGround.xyz) - aGround.w) / max(dot(sd, aGround.xyz), 0.2);
        w.xyz -= sd * tt;
        w.xyz += aGround.xyz * 0.8;
        vSA = aShadowA;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying float vSA;
      void main(){ gl_FragColor = vec4(0.02, 0.03, 0.05, vSA); }`,
  });
}

// Predators that hunt the flock (never playable). model: the 3D model key; styleKey: whose wing
// style they borrow.
export const HUNTERS = {
  peregrine: { ...SPECIES.amurfalcon, label: 'Peregrine falcon', span: 1.0, model: 'peregrine', styleKey: 'amurfalcon',
    flight: { freq: 4.2, amp: 0.7, glide: [1.5, 3], flap: [1, 2.5] }, soarer: 1, formation: 'loose' },
  eagle: { ...SPECIES.eagle, label: 'Golden eagle', model: 'eagle', styleKey: 'eagle' },
};
// which predator hunts each flock (null: nothing hunts these birds in the air)
export function hunterFor(key) {
  if (['albatross', 'greyalbatross', 'spirit'].includes(key)) return null;
  if (['goose', 'snowgoose', 'crane', 'siberiancrane', 'stork', 'flamingo', 'macaw', 'pelican', 'peacock', 'sootyshearwater', 'shorttailshearwater'].includes(key)) return { type: 'eagle', rival: false };
  if (['eagle', 'vulture', 'swallowkite', 'amurfalcon'].includes(key)) return { type: 'eagle', rival: true };    // territorial eagles chase other raptors off
  return { type: 'peregrine', rival: false };
}
