// Where sound is in the room: the last stage before the loudspeakers. Two things come in. The bed is everything mixed in stereo (the music,
// birds, wind, small effects). The ring is six places round the listener's head, for sounds that have a real direction (guns, bursts, aircraft):
// a sound is shared between its two nearest places, so any number of them costs no more than the six. How they go out depends on the player:
//   stereo   as recorded, left to right only
//   cinema   two loudspeakers: wider than the speakers stand apart, with a hall around the music
//   phones   headphones: the ring is heard through a model of a human head (HRTF), so behind sounds like behind
//   five     a real 5.1 system, or anything Windows shows as one (Dolby and DTS headphone and soundbar drivers do)
const AZ = [-150, -90, -30, 30, 90, 150], RAD = Math.PI / 180;
export const MODES = ['stereo', 'cinema', 'phones', 'five'];
export const roomFor51 = (ctx) => (ctx && ctx.destination && ctx.destination.maxChannelCount >= 6);

// how much of a sound from direction az (radians, 0 ahead, + to the right) goes to each place; flat: 1 on the horizon, 0 straight above or below (then it is all round)
export function shares(az, flat = 1, to = [0, 0, 0, 0, 0, 0]) {
  const u = (((az / RAD + 150) % 360) + 360) % 360 / 60, i = Math.floor(u) % 6, k = u - Math.floor(u), w = Math.min(1, Math.max(0, flat * 1.35)), all = 0.408 * Math.sqrt(1 - w * w);
  for (let n = 0; n < 6; n++) to[n] = Math.sqrt(all * all + (n === i ? (Math.cos(k * Math.PI / 2) * w) ** 2 : n === (i + 1) % 6 ? (Math.sin(k * Math.PI / 2) * w) ** 2 : 0)); return to;
}

// which way a point is from the camera (0 ahead, + right), as shares of the ring
export function bearing(cam, x, y, z, to) {
  const e = cam.matrixWorld.elements, dx = x - cam.position.x, dy = y - cam.position.y, dz = z - cam.position.z, fx = -e[8] + e[4], fz = -e[10] + e[6];
  return shares(Math.atan2(dx * e[0] + dz * e[2], (dx * fx + dz * fz) / (Math.hypot(fx, fz) || 1)) || 0, Math.hypot(dx, dz) / (Math.hypot(dx, dy, dz) || 1), to);
}

// a try-out: a soft tapping that walks once round the listener, with a sound card session of its own (the game's may be asleep). say(): where it is now
export async function walkRound(mode, vol, say) {
  const c = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }), s = new Space(c, mode), G = s.group(), sr = c.sampleRate, b = c.createBuffer(1, Math.floor(sr * 0.32), sr), d = b.getChannelData(0); s.volume(vol);
  for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = 0.5 * (Math.random() * 2 - 1) * Math.exp(-t / 0.018) + 0.34 * Math.sin(6.2832 * 740 * t) * Math.exp(-t / 0.07) + 0.2 * Math.sin(6.2832 * 1870 * t) * Math.exp(-t / 0.035); }
  await c.resume(); const t0 = c.currentTime + 0.35, N = 24, step = 0.29;
  for (let i = 0; i <= N; i++) { const q = c.createBufferSource(), sh = shares(i / N * 2 * Math.PI); q.buffer = b; sh.forEach((k, n) => { if (k < 0.01) return; const g = c.createGain(); g.gain.value = k; q.connect(g).connect(G[n]); }); q.start(t0 + i * step); }
  const names = ['In front', 'To the right', 'Behind you', 'To the left', 'In front'];
  return new Promise((ok) => { const id = setInterval(() => { const u = (c.currentTime - t0) / (N * step); if (u > 1.12 || c.state === 'closed') { clearInterval(id); c.close().catch(() => {}); say(null); ok(); } else say(names[Math.max(0, Math.min(4, Math.round(u * 4)))]); }, 120); setTimeout(() => { clearInterval(id); if (c.state !== 'closed') c.close().catch(() => {}); say(null); ok(); }, 12000); });
}

export class Space {
  constructor(ctx, mode = 'stereo', light = false) {
    this.ctx = ctx; this.light = light; this.out = ctx.destination;
    this.bed = ctx.createGain(); this.ring = this._six(); this.hallOn = true; this.parts = [];
    this.ear = ctx.createAnalyser ? ctx.createAnalyser() : null; if (this.ear) { this.ear.fftSize = 256; this.buf = new Float32Array(256); }
    this.set(mode);
  }
  _six() { return AZ.map(() => { const g = this.ctx.createGain(); g.channelCount = 1; g.channelCountMode = 'explicit'; return g; }); }
  // six gains of its own for one kind of sound, on their way to the ring (or to another group)
  group(to = this.ring) { const G = this._six(); G.forEach((g, i) => g.connect(to[i])); return G; }
  level(G, v) { if (Math.abs((G.v ?? -1) - v) < 0.002) return; G.v = v; for (const g of G) g.gain.value = v; }
  // the master volume, for both
  volume(v) { this.bed.gain.value = v; this.level(this.ring, v); }

  // ---- building the way out
  _n(node) { this.parts.push(node); return node; }
  _g(v) { const g = this._n(this.ctx.createGain()); g.gain.value = v; return g; }
  _f(type, f, q = 0.7, db = 0) { const b = this._n(this.ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; return b; }
  _d(s) { const d = this._n(this.ctx.createDelay(0.1)); d.delayTime.value = s; return d; }
  _comp() { const c = this._n(this.ctx.createDynamicsCompressor()); c.threshold.value = -14; c.ratio.value = 4; return c; }
  // a mid-sized hall: two sides that have nothing in common, which is what the ear takes for space
  _hall() {
    if (!this.ir) { const c = this.ctx, sr = c.sampleRate, L = Math.floor(sr * 1.7), ir = this.ir = c.createBuffer(2, L, sr); let sum = 0;
      for (let s = 0; s < 2; s++) { const d = ir.getChannelData(s); let lp = 0; for (let i = 0; i < L; i++) { const t = i / sr, k = Math.min(0.92, 0.35 + t * 0.4); lp = lp * k + (Math.random() * 2 - 1) * (1 - k); d[i] = lp * Math.exp(-t / 0.42) * Math.min(1, Math.max(0, (t - 0.012 - s * 0.003) / 0.02)) * Math.min(1, (1.7 - t) / 0.2); sum += d[i] * d[i]; } }
      const k = 1 / Math.sqrt(sum / 2); for (let s = 0; s < 2; s++) { const d = ir.getChannelData(s); for (let i = 0; i < L; i++) d[i] *= k; } }
    const v = this._n(this.ctx.createConvolver()); v.normalize = false; v.buffer = this.ir; const hp = this._f('highpass', 220); hp.connect(v); return [hp, v];
  }
  set(mode) {
    if (!MODES.includes(mode) || (mode === 'five' && !roomFor51(this.ctx))) mode = mode === 'five' ? 'cinema' : 'stereo';
    this.mode = mode; const c = this.ctx, R = this.ring, bed = this.bed, D = this.out;
    bed.disconnect(); for (const r of R) r.disconnect(); for (const p of this.parts) try { p.disconnect(); } catch (e) { /* not connected */ } this.parts = [];
    const chans = mode === 'five' ? 6 : 2; try { if (D.channelCount !== undefined && D.maxChannelCount >= chans && D.channelCount !== chans && (chans === 6 || D.channelCount > 2)) { D.channelCount = chans; D.channelCountMode = 'explicit'; D.channelInterpretation = chans === 6 ? 'discrete' : 'speakers'; } } catch (e) { /* the device keeps its own */ }
    const pan = (from, p, v, to) => { const s = this._n(c.createStereoPanner()); s.pan.value = p; const g = this._g(v); from.connect(g).connect(s).connect(to); };
    if (mode === 'stereo') { const m = this._comp(); bed.connect(m); R.forEach((r, i) => pan(r, 0.9 * Math.sin(AZ[i] * RAD), 1, m)); m.connect(D); if (this.ear) m.connect(this.ear); return; }

    // left, right, and the difference between them (what is not in the middle), from the bed
    const split = this._n(c.createChannelSplitter(2)); bed.connect(split); const side = this._g(1), pL = this._g(0.5), pR = this._g(-0.5); split.connect(pL, 0); split.connect(pR, 1); pL.connect(side); pR.connect(side);
    side.channelCount = 1; side.channelCountMode = 'explicit'; const wide = this._f('highpass', 260, 0.5); side.connect(wide);
    const hall = this.hallOn ? this._hall() : null; if (hall) { const s = this._g(1); bed.connect(s).connect(hall[0]); const b = this._g(0.5); R[0].connect(b); R[5].connect(b); b.connect(hall[0]); }

    if (mode === 'cinema') {
      const m = this._comp(), mg = this._n(c.createChannelMerger(2)), trim = this._g(0.93); mg.connect(trim); trim.connect(m); const L = 0, Rt = 1; bed.connect(trim);
      const plus = this._g(0.8), minus = this._g(-0.8); wide.connect(plus).connect(mg, 0, L); wide.connect(minus).connect(mg, 0, Rt);
      if (hall) { const g = this._g(0.2); hall[1].connect(g).connect(trim); }
      // beside and behind: a little of the opposite, a hair late, in the far speaker moves a sound out past the near one
      R.forEach((r, i) => { const a = AZ[i], s = a < 0 ? L : Rt, back = Math.abs(a) > 100, side1 = Math.abs(a) > 60; if (!side1) { pan(r, a < 0 ? -0.45 : 0.45, 1, trim); return; }
        const src = back ? this._f('highshelf', 3500, 0.7, -5) : r; if (back) r.connect(src); const k = back ? 1.25 : 1, n = this._g(0.94 * k), f = this._g(-0.42 * k), d = this._d(0.00027), hp = this._f('highpass', 300, 0.5); src.connect(n).connect(mg, 0, s); src.connect(hp).connect(d).connect(f).connect(mg, 0, 1 - s); });
      m.connect(D); if (this.ear) m.connect(this.ear); return;
    }
    if (mode === 'phones') {
      const m = this._comp(), sum = this._g(0.94); sum.connect(m); const at = (deg, from, v) => { const p = this._n(c.createPanner()); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; const x = Math.sin(deg * RAD), z = -Math.cos(deg * RAD); if (p.positionX) { p.positionX.value = x; p.positionY.value = 0; p.positionZ.value = z; } else p.setPosition(x, 0, z); const g = this._g(v); from.connect(g).connect(p).connect(sum); };
      const direct = this._g(0.86); bed.connect(direct).connect(sum); R.forEach((r, i) => at(AZ[i], r, Math.abs(AZ[i]) > 100 ? 1.75 : 1.25));
      const late = this._d(0.013), inv = this._g(-1); wide.connect(late); late.connect(inv); at(-105, late, 0.55); at(105, inv, 0.55);
      if (hall) { const hs = this._n(c.createChannelSplitter(2)), a = this._g(1), b = this._g(1); hall[1].connect(hs); hs.connect(a, 0); hs.connect(b, 1); at(-125, a, 0.24); at(125, b, 0.24); }
      m.connect(D); if (this.ear) m.connect(this.ear); return;
    }
    // ---- 5.1: front left and right, centre (kept free), the deep one, and the two behind
    const six = this._n(c.createChannelMerger(6)), front = this._n(c.createChannelMerger(2)), rear = this._n(c.createChannelMerger(2)), cf = this._comp(), cr = this._comp(), fs = this._n(c.createChannelSplitter(2)), rs = this._n(c.createChannelSplitter(2));
    front.connect(cf).connect(fs); rear.connect(cr).connect(rs); fs.connect(six, 0, 0); fs.connect(six, 1, 1); rs.connect(six, 0, 4); rs.connect(six, 1, 5); split.connect(front, 0, 0); split.connect(front, 1, 1);
    const late = this._d(0.016), a = this._g(0.6), b = this._g(-0.6); wide.connect(late); late.connect(a).connect(rear, 0, 0); late.connect(b).connect(rear, 0, 1);
    if (hall) { const g = this._g(0.32), hs = this._n(c.createChannelSplitter(2)); hall[1].connect(g).connect(hs); hs.connect(rear, 0, 0); hs.connect(rear, 1, 1); }
    const low = this._f('lowpass', 85), lg = this._g(0.45); low.channelCount = 1; low.channelCountMode = 'explicit'; low.connect(lg).connect(six, 0, 3); bed.connect(low);
    R.forEach((r, i) => { const s = AZ[i] < 0 ? 0 : 1, k = Math.abs(AZ[i]); r.connect(low); if (k < 60) r.connect(front, 0, s); else if (k > 100) r.connect(rear, 0, s); else { const f = this._g(0.55), h = this._g(0.8); r.connect(f).connect(front, 0, s); r.connect(h).connect(rear, 0, s); } });
    six.connect(D); if (this.ear) cf.connect(this.ear);
  }
  // the hall is the first thing to go when the computer is short of time
  hall(on) { if (this.hallOn !== on) { this.hallOn = on; this.set(this.mode); } }
  // anything that is not a number coming out? One such sample would silence the last stage for good
  broken() { if (!this.ear) return false; this.ear.getFloatTimeDomainData(this.buf); for (const v of this.buf) if (!Number.isFinite(v)) return true; return false; }
}

// ---- keeping the sound alive. Sound is worked out in real time: if a computer cannot keep up it crackles, falls behind, and (since the game
// goes on asking for more) never catches up. So: watch the sound's own clock, and ask for less until it is steady again.
export class Care {
  constructor(space, onStrain) { this.s = space; this.on = onStrain; this.strain = 0; this.calm = 0; this.bad = 0; this.falls = 0; this.stuck = 0; this.last = null; }
  _late() { const q = this.s.ctx.playbackStats || this.s.ctx.playoutStats; return q ? q.underrunEvents ?? q.fallbackFramesEvents ?? 0 : 0; }
  check() {
    const c = this.s.ctx, w = performance.now(), t = c.currentTime, e = this._late(), L = this.last; this.last = { w, t, e }; if (c.state !== 'running') { this.last = null; return; }
    if (!L || w - L.w < 400 || w - L.w > 4000) return;                            // (just begun, or the page was away)
    const ran = (t - L.t) / ((w - L.w) / 1000);
    if (this.s.broken()) { console.warn('sound: the last stage is rebuilt'); this.s.set(this.s.mode); }
    if (ran < 0.02) { if (++this.stuck === 3) { this.stuck = -8; c.suspend().then(() => c.resume()).catch(() => {}); } return; } this.stuck = 0;
    const slow = ran < 0.975 || e - L.e > 2; this.bad = slow ? this.bad + 1 : 0; this.calm = slow ? 0 : this.calm + 1;
    if (this.bad >= 2 && this.strain < 3) { this.strain++; this.falls++; this.bad = 0; this.on(this.strain); }
    else if (this.strain && this.calm > 30 * Math.min(8, this.falls)) { this.strain--; this.calm = 0; this.on(this.strain); }
  }
}
