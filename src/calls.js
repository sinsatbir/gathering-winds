// Synthesised bird calls, one voice per call type in birds.js (no audio files).
//   whistle  - kites, eagles: thin high "klee-klee"
//   chatter  - starlings, swifts, queleas, dunlins, falcons: rapid squeaks and clicks
//   screech  - terns, tropicbirds: rasping "kteerr"
//   squawk   - macaws: loud gravelly "raaak"
//   honk     - geese, flamingos: nasal honks
//   bugle    - cranes: resonant flute-like bugling
//   trill    - bee-eaters, knots: rolling "prrit"
//   bark     - godwits: "yak-yak-yak"
//   click    - wheatears: "chack-chack" with a soft whistle
//   rasp     - sandpipers: dry "krrt"
//   croak    - snipes, quetzals: low husky notes
//   clatter  - storks: bill clattering
//   chime    - spirit orbs: a few glass-clear notes
//   silent   - albatrosses, shearwaters
let noiseBuf = null;
function noise(ctx) {
  if (noiseBuf) return noiseBuf;
  const len = ctx.sampleRate; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function tone(ctx, out, { type = 'sine', f0, f1 = f0, t, dur, vol, attack = 0.01, vib = 0, vibHz = 0, q = 0, bp = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vibHz; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = o;
  if (bp) { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = bp; f.Q.value = q || 2; node.connect(f); node = f; }
  node.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function hiss(ctx, out, { t, dur, vol, f, q = 4, type = 'bandpass' }) {
  const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

export function birdCall(ctx, out, spec, vol = 0.05) {
  if (!ctx) return;
  const kind = spec.call || 'silent', p = spec.pitch || 1, t = ctx.currentTime + 0.02, r = Math.random;
  switch (kind) {
    case 'whistle': { const n = 2 + Math.floor(r() * 3), f = 1000 * p; for (let i = 0; i < n; i++) tone(ctx, out, { f0: f * 1.08, f1: f * 0.86, t: t + i * 0.2, dur: 0.16, vol }); break; }
    case 'chatter': { const n = 8 + Math.floor(r() * 10), f = Math.min(4200, 2000 * p);
      for (let i = 0; i < n; i++) { const ti = t + i * (0.05 + r() * 0.06); if (r() < 0.55) tone(ctx, out, { f0: f * (0.7 + r() * 0.8), f1: f * (0.6 + r() * 0.9), t: ti, dur: 0.05 + r() * 0.05, vol: vol * 0.6 }); else hiss(ctx, out, { t: ti, dur: 0.025, vol: vol * 0.7, f: f * 1.6, q: 6 }); } break; }
    case 'screech': { for (let i = 0; i < 2; i++) { tone(ctx, out, { type: 'sawtooth', f0: 1000 * p * 1.1, f1: 1000 * p * 0.75, t: t + i * 0.42, dur: 0.34, vol: vol * 0.55, bp: 1000 * p, q: 3 }); hiss(ctx, out, { t: t + i * 0.42, dur: 0.3, vol: vol * 0.25, f: 2600 * p, q: 2 }); } break; }
    case 'squawk': { for (let i = 0; i < 2; i++) { tone(ctx, out, { type: 'sawtooth', f0: 760 * p, f1: 560 * p, t: t + i * 0.55, dur: 0.45, vol: vol * 0.9, bp: 1400, q: 1.2, vib: 60, vibHz: 38 }); hiss(ctx, out, { t: t + i * 0.55, dur: 0.4, vol: vol * 0.35, f: 1800, q: 1 }); } break; }
    case 'honk': { const n = 2 + Math.floor(r() * 2); for (let i = 0; i < n; i++) tone(ctx, out, { type: 'sawtooth', f0: 350 * p, f1: 330 * p * (0.9 + r() * 0.2), t: t + i * 0.32, dur: 0.24, vol: vol * 0.7, bp: 900 * p, q: 2.5, attack: 0.02 }); break; }
    case 'bugle': { for (let i = 0; i < 2; i++) tone(ctx, out, { type: 'triangle', f0: 700 * p * (i ? 0.84 : 1), f1: 690 * p * (i ? 0.82 : 1), t: t + i * 0.5, dur: 0.62, vol: vol * 0.9, attack: 0.04, vib: 9, vibHz: 6 }); break; }
    case 'trill': { tone(ctx, out, { f0: 2200 * p, f1: 2000 * p, t, dur: 0.38, vol: vol * 0.8, vib: 220 * p, vibHz: 34 }); break; }
    case 'bark': { for (let i = 0; i < 3; i++) tone(ctx, out, { type: 'square', f0: 900 * p, f1: 760 * p, t: t + i * 0.17, dur: 0.1, vol: vol * 0.35, bp: 1300, q: 3 }); break; }
    case 'click': { for (let i = 0; i < 2; i++) hiss(ctx, out, { t: t + 0.18 + i * 0.13, dur: 0.03, vol, f: 3200, q: 8 }); tone(ctx, out, { f0: 1900, f1: 2300, t, dur: 0.14, vol: vol * 0.5 }); break; }
    case 'rasp': { tone(ctx, out, { type: 'sawtooth', f0: 1800 * p, f1: 1500 * p, t, dur: 0.18, vol: vol * 0.4, bp: 1900 * p, q: 4, vib: 300, vibHz: 70 }); break; }
    case 'croak': { tone(ctx, out, { type: 'square', f0: 250 * p, f1: 200 * p, t, dur: 0.16, vol: vol * 0.45, bp: 600 * p, q: 2 }); break; }
    case 'chime': { const n = 1 + Math.floor(r() * 3), S = [523.25, 587.33, 659.25, 783.99, 880]; for (let i = 0; i < n; i++) { const f = S[Math.floor(r() * 5)] * p, ti = t + i * 0.34; for (const [m, g, d] of [[1, 0.5, 2.2], [2.003, 0.2, 1.5], [3.01, 0.07, 0.9], [5.43, 0.03, 0.4]]) tone(ctx, out, { f0: f * m, f1: f * m * 0.999, t: ti, dur: d, vol: vol * g * 0.55, attack: 0.03 }); } break; }
    case 'clatter': { const n = 12 + Math.floor(r() * 8); for (let i = 0; i < n; i++) hiss(ctx, out, { t: t + i * 0.055, dur: 0.02, vol: vol * 0.9, f: 900, q: 3 }); break; }
    default: break; // silent seabirds
  }
}

// ---------------------------------------------------------------------------
// Real recordings from xeno-canto (see data/sounds/sounds.json for recordist and
// licence of each clip). Each species has one short call; the game plays it with a
// little pitch and timing variation so repeats don't sound identical.
const SOUND_DIR = 'data/sounds/';
const clips = {}; let manifest = null;
export async function loadSoundManifest() {
  if (manifest) return manifest;
  try { manifest = await fetch(new URL(SOUND_DIR + 'sounds.json', document.baseURI)).then((r) => r.json()); } catch (e) { manifest = {}; }
  return manifest;
}
export async function loadClip(ctx, key) {
  if (!ctx || clips[key] !== undefined) return clips[key];
  const m = (await loadSoundManifest())[key];
  if (!m) { clips[key] = null; return null; }
  clips[key] = 'loading';
  try {
    const buf = await fetch(new URL(SOUND_DIR + m.file, document.baseURI)).then((r) => r.arrayBuffer());
    clips[key] = { buf: await ctx.decodeAudioData(buf), m };
  } catch (e) { clips[key] = null; }
  return clips[key];
}
// Plays one call from the species' set: a different call each time (never the same one
// twice running), sometimes only part of a long phrase, with small changes of pitch and
// loudness. "far" birds sound quieter and duller, like flock members further away.
const lastSeg = {};
export function playCall(ctx, out, key, spec, vol = 0.1, { pan = 0, far = 0 } = {}) {
  if (!ctx) return;
  const c = clips[key];
  if (c && c !== 'loading') {
    const segs = c.m.segs || [[c.m.offset || 0, c.m.dur || c.buf.duration]];
    let i = Math.floor(Math.random() * segs.length);
    if (segs.length > 1 && i === lastSeg[key]) i = (i + 1 + Math.floor(Math.random() * (segs.length - 1))) % segs.length;
    lastSeg[key] = i;
    let [t0, dur] = segs[i];
    if (dur > 1.6 && Math.random() < 0.5) dur = 0.9 + Math.random() * (dur - 0.9);      // a long phrase is sometimes broken off early, never begun in the middle
    const src = ctx.createBufferSource(); src.buffer = c.buf;
    const rate = src.playbackRate.value = 0.95 + Math.random() * 0.1, len = dur / rate;
    const g = ctx.createGain();
    const level = Math.min(1.6, vol * 7 * c.m.gain * (0.7 + Math.random() * 0.45) * (1 - far * 0.7));
    const t = ctx.currentTime + 0.02;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.012); g.gain.setValueAtTime(level, t + Math.max(0.013, len - 0.12)); g.gain.linearRampToValueAtTime(0, t + len);
    let node = src;
    if (far > 0.05) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000 - far * 6500; node.connect(lp); node = lp; }
    node.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(out); } else g.connect(out);
    src.start(t, t0, dur + 0.02);
    return;
  }
  if (c === undefined) loadClip(ctx, key);
  if (!manifest || manifest[key]) return;      // this bird has a real voice, still on its way: better a moment's silence than a made-up one
  birdCall(ctx, out, spec, vol * (1 - far * 0.6));
}

// Flock voice: irregular calling with quiet spells and bursts, busier when the flock is
// big or working hard, quieter when gliding. Lone birds nearby call too, from their side.
const CHATTY = { starling: 0.55, quelea: 1.8, dunlin: 1.4, redknot: 1.3, swift: 1.5, goose: 1.4, snowgoose: 1.5, flamingo: 1.3, beeeater: 1.3, macaw: 1.2, godwit: 1.2, crane: 1.1, siberiancrane: 1.1,
  albatross: 0.35, greyalbatross: 0.35, sootyshearwater: 0.3, shorttailshearwater: 0.3, eagle: 0.3, swallowkite: 0.7, amurfalcon: 0.8, greatsnipe: 0.6, stork: 0.6, vulture: 0.3, peacock: 0.55, toucan: 0.9, magpie: 1.2, spirit: 0.7 };
export class FlockVoice {
  constructor() { this.quietUntil = 4; this.t = 0; this.queue = []; this.loneT = 6; }
  update(dt, ctx, out, key, spec, st) {
    if (!ctx) return;
    this.t += dt;
    // pending calls of a burst
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      if (this.t >= q.at) { playCall(ctx, out, key, spec, q.vol, q); this.queue.splice(i, 1); }
    }
    // albatrosses, shearwaters and storks are silent in flight (their calls belong to the colony)
    const cl = clips[key], mute = cl && cl !== 'loading' && cl.m.inFlight === false;
    if (mute) { this.queue.length = 0; return; }
    const chat = CHATTY[key] ?? 1;
    if (this.t >= this.quietUntil && !this.queue.length) {
      // calls per second: a few for a lone leader, more for a big flock; effort and thermals add
      let rate = (0.12 + Math.min(0.3, st.flock * 0.012)) * chat;
      rate *= st.effort ? 1.6 : 0.75;
      if (st.thermal) rate *= 1.4;
      if (Math.random() < rate * dt) {
        const r = Math.random();
        const n = r < 0.55 ? 1 : r < 0.85 ? 2 + Math.floor(Math.random() * 2) : 3 + Math.floor(Math.random() * (st.flock > 6 ? 5 : 2) * chat);
        let at = this.t;
        for (let k = 0; k < n; k++) {
          const far = st.flock > 1 && Math.random() < 0.5 ? 0.3 + Math.random() * 0.55 : 0;
          this.queue.push({ at, vol: 0.1, pan: (Math.random() - 0.5) * (far ? 1.6 : 0.6), far });
          at += 0.12 + Math.random() * (chat > 1.2 ? 0.45 : 0.9);
        }
        // after a burst, often a quiet spell
        this.quietUntil = at + (Math.random() < 0.4 ? 6 + Math.random() * 16 : 1 + Math.random() * 4);
      }
    }
    // a lone bird you are approaching calls now and then, from its direction
    this.loneT -= dt;
    if (st.lone && this.loneT <= 0) {
      const d = st.lone.dist;
      if (d < 700 && Math.random() < 0.6) playCall(ctx, out, key, spec, 0.1, { pan: st.lone.pan, far: Math.min(0.85, d / 800) });
      this.loneT = 3 + Math.random() * 7;
    }
  }
  // a new bird joins: it calls, and someone in the flock answers
  greet() { this.queue.push({ at: this.t, vol: 0.11, pan: (Math.random() - 0.5) * 0.8, far: 0.1 }, { at: this.t + 0.35 + Math.random() * 0.6, vol: 0.09, pan: (Math.random() - 0.5) * 1.2, far: 0.35 }); this.quietUntil = this.t + 3 + Math.random() * 3; }
}

export async function preloadAll(ctx) {
  const m = await loadSoundManifest();
  for (const k of Object.keys(m)) { await loadClip(ctx, k); }
}
export function soundCredits() { return manifest || {}; }

// What the wings sound like up close: each downstroke of a big bird is a soft "whoof" of
// air (lower and fuller the bigger the bird); a large starling flock gives the low roar of
// thousands of wings, swelling as the murmuration turns.
export class WingSound {
  constructor() { this.prev = 0; this.prev2 = 0; this.loop = null; }
  _whoof(ctx, out, span, vol, pan) {
    const t = ctx.currentTime + 0.01, s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520 / Math.sqrt(Math.max(0.3, span)); f.Q.value = 0.7;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600;
    const g = ctx.createGain(), d = Math.min(0.5, 0.18 + span * 0.12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + d * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let node = s.connect(f).connect(lp).connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05);
  }
  update(dt, ctx, out, key, spec, flock, near) {
    if (!ctx) return;
    // murmuration roar: the rush of thousands of wings (no voices), rising as the flock turns
    if (key === 'starling') {
      if (!this.loop) {
        const len = ctx.sampleRate * 4, nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0);
        let b0 = 0, b1 = 0;                       // soft pink-ish noise with a fluttering grain
        for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.97 * b0 + 0.03 * w; b1 = 0.6 * b1 + 0.4 * w;
          d[i] = (b0 * 3.2 + b1 * 0.35) * (0.75 + 0.25 * Math.sin(i / ctx.sampleRate * 2 * Math.PI * (9 + 3 * Math.sin(i / len * 6.28)))); }
        const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 650; bp.Q.value = 0.5;
        const g = ctx.createGain(); g.gain.value = 0;
        src.connect(bp).connect(g).connect(out); src.start(); this.loop = { src, g, bp };
      }
      const n = flock.gathered + 1, wave = flock._fs && flock._fs.wave && flock.time - flock._fs.wave.t0 < 4 ? 1 : 0;
      const tgt = Math.min(1, Math.max(0, (n - 8) / 60)) * (0.3 + 0.7 * wave) * (0.4 + 0.6 * near) * 0.18;
      this.loop.g.gain.value += (tgt - this.loop.g.gain.value) * Math.min(1, dt * 1.5);
      this.loop.bp.frequency.value = 520 + 300 * wave;
    } else if (this.loop) { this.loop.src.stop(); this.loop = null; }
    // wingbeats of the bigger birds, heard when the camera is close
    if (spec.span < 0.7 || near < 0.05) return;
    const L = flock.birds[0]; if (!L) return;
    const fr = (((L.phase / 6.2832) % 1) + 1) % 1, A = Math.min(1, L.amp / Math.max(0.05, spec.flight.amp));
    if (fr < this.prev && A > 0.15) this._whoof(ctx, out, spec.span, 0.05 * A * near, 0);
    this.prev = fr;
    const F = flock.birds.find((b) => b.kind === 'flock' && b.slot === 1);
    if (F) { const f2 = (((F.phase / 6.2832) % 1) + 1) % 1, A2 = Math.min(1, F.amp / Math.max(0.05, spec.flight.amp));
      if (f2 < this.prev2 && A2 > 0.15) this._whoof(ctx, out, spec.span, 0.025 * A2 * near, 0.4); this.prev2 = f2; }
  }
}
