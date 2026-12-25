// How the old flyers' wings move. A real wingbeat is not a sine wave:
//   - the downstroke is the work: it bites early, the wing spread wide, leading edge turned down, reaching
//     forward; the upstroke is a quicker recovery with elbow and wrist folded, so the wing slips up narrow
//   - the motion runs outward: shoulder, then forearm, then hand, each late and each pushed about by the air
//   - no two beats match; a few strong strokes, then a glide on arched wings that keeps correcting itself
//   - the body answers: it lifts as the wings press down and sinks as they rise, while the head stays still
// Beat keeps one flyer's muscles; pose() fills the numbers the vertex shader (WING below) bends it with.
const lerp = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), sst = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, fr = (x) => x - Math.floor(x);
const ease = (x, k) => x - k * Math.sin(2 * Math.PI * x) / (2 * Math.PI);

export const STYLE = {
  // period of a full-strength beat in seconds; down: share of it spent pressing down; amplitudes in radians
  ptero: { period: 2.7, down: 0.57, flap: 0.62, elbow: 0.2, hand: 0.5, fold: 0.5, twist: 0.3, sweep: 0.13, mean: 0.13, heave: 0.05, beats: [2, 5], glide: [2.6, 6.5], restE: -0.1, restH: -0.12 },
  arch: { period: 1.12, down: 0.54, flap: 0.78, elbow: 0.26, hand: 0.56, fold: 0.92, twist: 0.36, sweep: 0.17, mean: 0.1, heave: 0.055, beats: [4, 10], glide: [1.0, 2.6], restE: -0.08, restH: -0.14 },
};
// where the wing is (1 top … -1 bottom) and how fast it moves, at a point of the beat s = 0…1
function stroke(s, d) { s = fr(s); if (s < d) { const x = s / d, e = ease(x, -0.22); return [Math.cos(Math.PI * e), -Math.sin(Math.PI * e)]; } const y = (s - d) / (1 - d), e = ease(y, 0.16); return [-Math.cos(Math.PI * e), Math.sin(Math.PI * e)]; }
function wander(seed) { const a = seed * 97.3, f = [0.31, 0.53, 0.97]; return (t) => Math.sin(t * f[0] * 6.283 + a) * 0.5 + Math.sin(t * f[1] * 6.283 + a * 1.7) * 0.32 + Math.sin(t * f[2] * 6.283 + a * 2.9) * 0.18; }

export class Beat {
  constructor(style, rnd) {
    this.S = STYLE[style]; this.rnd = rnd; this.s = rnd(); this.k = 1; this.left = 2 + Math.floor(rnd() * 3); this.rest = 0; this.strong = 1; this.want = 1; this.tempo = 1; this.tempoTo = 1; this.lop = 0; this.lopTo = 0; this.tuck = 0; this.effort = 0; this.flare = 0; this.open = 0; this.turn = 0; this.t = rnd() * 50; this.own = 0.92 + 0.16 * rnd();
    this.n = [wander(rnd()), wander(rnd()), wander(rnd()), wander(rnd())]; this.heave = 0; this.pitch = 0; this.sinceTop = 0;
    this.a = new Float32Array(4); this.b = new Float32Array(4); this.c = new Float32Array(4);
  }
  // climb: metres a second upward, scaled by size; bank: rate of turn; call: it is roaring. returns true as a downstroke begins
  update(dt, climb, bank, call) {
    const S = this.S, R = this.rnd; this.t += dt; let began = false;
    const need = cl(climb / 10); this.effort += (Math.max(need, call ? 0.55 : 0) - this.effort) * Math.min(1, dt * 1.3);
    this.tuck += (sst(9, 42, -climb) - this.tuck) * Math.min(1, dt * (climb < -9 ? 1.6 : 2.4));              // falling fast: wings drawn in, a stoop
    if (this.wasTuck > 0.35 && this.tuck <= 0.35) { this.left = 3; this.rest = 0; this.want = 1.22; this.open = 1; } this.wasTuck = this.tuck; this.open *= Math.exp(-dt * 1.1); this.flare += (this.open * 1.25 - this.flare) * Math.min(1, dt * 3.2);     // and pulling out of it: thrown open, then hard strokes
    this.turn += (cl(bank, -1, 1) - this.turn) * Math.min(1, dt * 1.6);
    const flapping = this.left > 0 && this.tuck < 0.5; this.k += ((flapping ? 1 : 0) - this.k) * Math.min(1, dt * (flapping ? 3.4 : 2.0) / S.period * 1.2);
    if (this.left > 0 || this.k > 0.04) {
      const s0 = this.s; this.tempo += (this.tempoTo - this.tempo) * Math.min(1, dt * 2); this.s += dt / (S.period * this.own) * this.tempo * (0.9 + 0.3 * this.effort) * (this.left > 0 ? 1 : 0.55 + 0.45 * this.k);
      if (Math.floor(this.s) !== Math.floor(s0)) {                 // a new beat, never quite like the last
        if (this.left > 0) { began = this.k > 0.4; this.left--; } const last = this.left === 0; this.want = (last ? 0.66 : 0.86 + 0.3 * R()) * (1 + 0.22 * this.effort); this.tempoTo = (0.93 + 0.16 * R()) * (last ? 0.9 : 1); this.lopTo = (R() - 0.5) * 0.16;
        if (last) this.rest = lerp(S.glide[0], S.glide[1], R()) * (1 - 0.7 * this.effort);
      }
    }
    this.strong += (this.want - this.strong) * Math.min(1, dt * 4 / S.period); this.lop += (this.lopTo - this.lop) * Math.min(1, dt * 2.5);
    if (this.left <= 0) { this.rest -= dt; if (this.effort > 0.45) this.rest -= dt * 2; if (this.rest <= 0 && this.tuck < 0.35) { this.left = Math.round(lerp(S.beats[0], S.beats[1], R())); this.s = Math.floor(this.s) + (this.k < 0.1 ? 0.8 : fr(this.s)); } }      // the first beat starts by lifting the wings
    return began;
  }
  pose() {
    const S = this.S, d = S.down, k = this.k, A = S.flap * this.strong, s = this.s, t = this.t, [p0, v0] = stroke(s, d), [p1, v1] = stroke(s - 0.045, d), [, v2] = stroke(s - 0.1, d), [p3] = stroke(s - 0.16, d), u = fr(s), g = 1 - k, n = this.n.map((f) => f(t * 0.55));
    // folding: begins as the downstroke ends, most of it early in the way up, open again before the top
    const y = fr(u - d + 0.07) / (1 - d + 0.09), fold = y < 1 ? sst(0, 0.44, y) * (1 - sst(0.52, 1, y)) : 0;
    const press = Math.max(0, -v0), lift = Math.max(0, v0), tk = this.tuck, wide = 1 - tk;
    const shoulder = S.mean * (0.6 + 0.4 * k) + k * A * (p0 - 0.1) + g * (0.05 + 0.045 * n[0]) * wide + this.flare * 0.12 - tk * 0.12;
    const elbow = k * (S.elbow * this.strong * (0.55 * p1 - 0.75 * v1) - 0.1) + g * (S.restE + 0.03 * n[1]);
    const hand = k * (-S.hand * this.strong * v2 * (v2 < 0 ? 0.52 : 1) - 0.06) + g * (S.restH + 0.05 * n[2]) - tk * 0.08;      // bent up by the load going down, trailing limp on the way up
    const f = cl(k * S.fold * fold * (0.85 + 0.2 * this.strong) + g * (0.1 + 0.05 * n[1]) + tk * 0.95 - this.flare * 0.1, 0, 1.1);
    const twist = k * S.twist * (press * 0.85 - lift * 0.75) - g * (0.03 + 0.035 * n[2]) - this.flare * 0.3, sweep = k * S.sweep * (0.25 - p3) + g * 0.04 * n[3] - this.flare * 0.08;
    const load = k * (press - 0.42 * lift) * this.strong + g * (0.5 + 0.1 * n[0]) * wide, wob = g * wide * 0.05 * (n[3] + 0.4 * Math.sin(t * 5.1 + n[0] * 3));
    this.heave = -k * S.heave * this.strong * stroke(s - 0.09, d)[0] * 0.8 + g * 0.006 * n[1]; this.pitch = k * 0.055 * (lift - press * 0.8) * this.strong + 0.012 * n[2] * g + this.flare * 0.2;
    this.a[0] = shoulder; this.a[1] = elbow; this.a[2] = hand; this.a[3] = f;
    this.b[0] = twist; this.b[1] = sweep; this.b[2] = load; this.b[3] = this.heave;
    // left and right are never the same: a lopsided beat, small corrections in a glide, the inner wing drawn in on a turn
    this.c[0] = this.lop * k * p0 * A + wob - this.turn * 0.1 * (0.4 + 0.6 * g); this.c[1] = this.turn * 0.2 + 0.03 * n[0] * g; this.c[2] = g * 0.05 * n[1] + this.turn * 0.07; this.c[3] = this.pitch;
    return this;
  }
}

// The same wing in the vertex shader. aA: shoulder, elbow, hand, fold; aB: twist, sweep, load, heave;
// aC: left-right differences of flap, fold, twist, and the body's pitch. Kinds as in visitors.js.
export const WING = /* glsl */ `
  attribute vec4 aA, aB, aC;
  vec3 rz(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }      // + lifts the tip
  vec3 ry(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }      // + draws the tip back
  vec3 rx(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(v.x, v.y * c + v.z * s, v.z * c - v.y * s); }      // + turns the leading edge down
  float s3(float a, float b, float x){ float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  #ifdef PTERO
  const float X0 = 0.045, X1 = 0.21, X2 = 0.43, XT = 1.0;
  float edge(float r){ float u = (r - 0.05) / 0.95; return u < 0.4 ? mix(-0.03, -0.17, s3(0.0, 0.4, u)) : -0.17 + 0.36 * pow((u - 0.4) / 0.6, 1.5); }
  #else
  const float X0 = 0.04, X1 = 0.19, X2 = 0.39, XT = 0.67;
  float edge(float u){ return u < 0.38 ? mix(-0.02, -0.1, s3(0.0, 0.38, u)) : mix(-0.1, 0.03, pow((u - 0.38) / 0.3, 1.3)); }
  #endif
  void wing(inout vec3 p, inout vec3 n, float kind, vec4 K, float t){
    float sg = p.x < 0.0 ? -1.0 : 1.0, r = abs(p.x); bool plume = kind > 3.5 && kind < 4.5, skin = kind > 0.5 && kind < 1.5;
    if (plume) { if (K.y < 0.01) return; r = K.y; }                                                // a feather moves as its root does
    #ifdef PTERO
    if (r < X0 || (!skin && p.z > 0.12)) return;                                                   // legs stay with the body
    #else
    if (r < X0 || (!plume && p.z > 0.06)) return;
    #endif
    p.x *= sg; n.x *= sg;
    float w0 = smoothstep(X0, X0 + 0.055, r), w1 = smoothstep(X1 - 0.07, X1 + 0.07, r), w2 = smoothstep(X2 - 0.07, X2 + 0.09, r), out1 = clamp((r - X2) / (XT - X2), 0.0, 1.0);
    float S = aA.x + sg * aC.x, E = aA.y, H = aA.z + sg * aC.x * 0.5, F = max(0.0, aA.w + sg * aC.y), tw = aB.x + sg * aC.z, L = aB.z;
    vec3 J0 = vec3(X0, 0.0, edge(X0)), J1 = vec3(X1, 0.0, edge(X1)), J2 = vec3(X2, 0.0, edge(X2)), b = vec3(r, 0.0, edge(r)), o = p - b;
    // the bones: hand about the wrist, forearm about the elbow, all of it about the shoulder
    float curl = H * (w2 + 0.35 * out1 * out1) + L * 0.16 * out1 * out1;
    vec3 d = J2 + rz(ry(b - J2, 1.3 * F * w2), curl) - J1; d = J1 + rz(ry(d, -0.95 * F * w1), E * w1) - J0; b = J0 + rz(ry(d, (0.52 * F + aB.y) * w0), S * w0);
    // what hangs from them
    float back = 0.0;
    if (skin) { float c = K.z, q = sin(3.1416 * pow(c, 0.75)); o.y += (0.05 * L + 0.012) * q * (0.35 + 0.65 * sin(3.1416 * min(1.0, r * 1.05))) * length(o.xz) * 3.2 + 0.006 * c * c * sin(t * 13.0 + r * 34.0 + sg) * (0.35 + abs(L)) - 0.03 * F * q * sin(r * 40.0) * c;   // skin fills with air, slackens in ripples as the wing folds
      back = 0.62 * F * smoothstep(X2 - 0.12, 1.0, r); }
    else if (plume) { float q = K.z; back = 0.95 * F * smoothstep(0.3, 0.6, r); o.y += (0.16 * L * mix(0.35, 1.0, smoothstep(0.35, 0.62, r)) + 0.012 * sin(t * 21.0 + r * 50.0 + K.w) * (0.3 + abs(L))) * q * q * length(o.xz); }   // vanes bow under load, their tips quiver
    else back = (0.52 * w0 - 0.95 * w1 + 1.3 * w2) * F;
    float up = S * w0 + E * w1 + curl, tn = tw * w0 * mix(0.35, 1.25, clamp(r / XT, 0.0, 1.0));
    o = rz(ry(rx(o, tn), back + aB.y * w0), up); n = rz(ry(rx(n, tn), back + aB.y * w0), up);
    p = b + o; p.x *= sg; n.x *= sg;
  }`;
