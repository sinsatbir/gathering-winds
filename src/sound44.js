// The sound of the Normandy map, made in Web Audio with no recordings.
// An explosion is built the way it is heard in the field: the crack (a few milliseconds of
// broadband noise), the blast (noise whose bright edge sweeps down), the roar (a ragged mid-band
// noise rolling on behind), the rumble (deep brown noise with a flutter, lasting seconds) and the
// debris (a spatter of clicks falling back; for water, the hiss of spray), through a soft saturator.
// These are rendered once, at the start, into a bank of variations (an OfflineAudioContext), so a
// battle with several bursts a second costs one buffer player each. A machine gun's burst is one
// recording too, laid out shot by shot beforehand. What is on its way (sound takes three seconds to
// cross a kilometre) waits in a list and only becomes a player when it arrives, and no more than a
// couple of dozen play at once: a louder one takes the place of the faintest. (Without that, the
// beach had close to 300 players at a time; a laptop fell behind, crackled, and never caught up.)
// Each event is then placed: its direction goes to the ring round the listener (space.js), distance takes the top off
// (air absorbs the highs), quietens it, delays it by the speed of sound and adds more of the echo,
// a synthetic outdoor reverb (early slaps off hedges and houses, then a long darkening tail).
// Plus engine drones by the nearest aircraft, surf on Utah Beach, and far-off guns now and then.
import { shares } from './space.js';

export class Sound44 {
  constructor(light = false) { this.ctx = null; this.beach = []; this.nextFar = 0; this.bank = null; this.light = light; this.live = []; this.due = []; this.runs = {}; this.max = this.full = light ? 14 : 24; this.next = 0; }
  // short of time (0..3): fewer at once, and at last no echo
  strain(k) { this.max = [this.full, Math.round(this.full * 0.6), Math.round(this.full * 0.35), 5][k]; const v = k > 1 ? 0 : 1; if (this.vin && this.vin.v !== v) { this.vin.v = v; this.vin.disconnect(); if (v) this.vin.connect(this.verb); } }
  // ring: the six places round the listener
  attach(ctx, fx, amb, ring) {
    if (this.ctx) return;
    this.ctx = ctx; this.fx = fx; this.amb = amb; this.ring = ring;
    try { this._build(ctx, fx, amb); this._bake().catch(() => {}); } catch (e) { this.broken = true; }
  }
  _build(ctx, fx, amb) {
    const sr = ctx.sampleRate, N = sr * 3;
    const white = ctx.createBuffer(1, N, sr), brown = ctx.createBuffer(1, N, sr);
    const w = white.getChannelData(0), b = brown.getChannelData(0); let acc = 0, mx = 0;
    for (let i = 0; i < N; i++) { w[i] = Math.random() * 2 - 1; acc = (acc + 0.02 * w[i]) * 0.998; b[i] = acc; mx = Math.max(mx, Math.abs(acc)); }
    for (let i = 0; i < N; i++) b[i] /= mx;
    this.white = white; this.brown = brown;
    const secs = this.light ? 1.8 : 3.4, L = Math.floor(sr * secs), ir = ctx.createBuffer(2, L, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < L; i++) { const t = i / sr, k = Math.min(0.99, 0.3 + t * 0.16); lp = lp * k + (Math.random() * 2 - 1) * (1 - k); d[i] = lp * Math.exp(-t / 1.05) * (t < 0.03 ? t / 0.03 : 1) * Math.min(1, (secs - t) / 0.4) * 2.2; }
      for (const [tt, g] of [[0.07, 0.5], [0.16, 0.42], [0.29, 0.34], [0.47, 0.26], [0.71, 0.2], [1.05, 0.13]]) {
        const i0 = Math.floor((tt + (c ? 0.013 : 0)) * sr); for (let j = 0; j < sr * 0.02; j++) d[i0 + j] += (Math.random() * 2 - 1) * g * (1 - j / (sr * 0.02));
      }
    }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir;
    this.vin = ctx.createGain(); this.vin.channelCount = 1; this.vin.channelCountMode = 'explicit'; this.vin.v = 1; this.vin.connect(this.verb);
    const vg = ctx.createGain(); vg.gain.value = 0.5; this.verb.connect(vg).connect(fx);
    const loop = (buf, f, type = 'lowpass', q = 0.7) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 2);
      const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0; s.connect(flt).connect(g); return { g, flt };
    };
    this.surf = loop(white, 700, 'bandpass', 0.5); this.surf.g.connect(amb);
    const drone = (f0, f1, cut) => {
      const g = ctx.createGain(); g.gain.value = 0; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut;
      for (const f of [f0, f1]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = 0.45; o.connect(og).connect(lp); o.start(); }
      const n = loop(white, cut * 1.5, 'bandpass', 0.8); n.g.gain.value = 0.35; n.g.connect(lp);
      lp.connect(g); return { g, to: this._around(g) };
    };
    this.heavy = drone(82, 84.7, 380); this.fighter = drone(118, 121, 700);
    // a turbojet: a rushing roar with a high whine over it
    { const g = ctx.createGain(); g.gain.value = 0;
      const r = loop(white, 900, 'bandpass', 0.6); r.g.gain.value = 0.8; r.g.connect(g);
      for (const [f, v] of [[1180, 0.05], [1770, 0.03]]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = v; o.connect(og).connect(g); o.start(); }
      this.jet = { g, to: this._around(g) }; }
  }
  // a sound that moves: a share for each place of the ring
  _around(g) { return this.ring.map((r) => { const k = this.ctx.createGain(); k.gain.value = 0; g.connect(k).connect(r); return k; }); }
  // ---- the bank: each kind of blast rendered a few times, with its own randomness
  async _bake() {
    const sr = this.ctx.sampleRate, bank = { land: [], water: [], gun: [], flak: [], shot: [] };
    const render = async (secs, fn) => {
      const c = new OfflineAudioContext(1, Math.floor(sr * secs), sr);
      const sh = c.createWaveShaper(), curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 2.4) / Math.tanh(2.4); }
      sh.curve = curve; const pre = c.createGain(), post = c.createGain(); pre.gain.value = 1.8; post.gain.value = 0.6;
      pre.connect(sh).connect(post).connect(c.destination);
      fn(c, pre); return c.startRendering();
    };
    for (const s of [0.6, 1.0, 1.0, 1.5]) bank.land.push(await render(7.5, (c, o) => this._blast(c, o, s, false, false)));
    for (const s of [0.7, 1.1]) bank.water.push(await render(6, (c, o) => this._blast(c, o, s, true, false)));
    for (const s of [0.9, 1.3]) bank.gun.push(await render(5, (c, o) => this._blast(c, o, s, false, true)));
    for (let k = 0; k < 2; k++) bank.flak.push(await render(1.2, (c, o) => this._flak(c, o)));
    bank.shot.push(await render(0.12, (c, o) => this._shot(c, o)));
    this.bank = bank;
  }
  _src(c, buf, t, dur, rate = 1) { const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; s.start(t, Math.random() * 2.2); s.stop(t + dur); return s; }
  _blast(c, inp, size, water, gun) {
    const t = 0.005;
    const env = (node, a, peak, tail, end) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); if (tail) g.gain.exponentialRampToValueAtTime(peak * tail[1], t + tail[0]); g.gain.exponentialRampToValueAtTime(0.0001, t + end); node.connect(g).connect(inp); return g; };
    { const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200; this._src(c, this.white, t, 0.05).connect(hp); env(hp, 0.0015, gun ? 1.0 : 0.7, null, gun ? 0.03 : 0.022); }
    { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6; lp.frequency.setValueAtTime(gun ? 10000 : 9000, t); lp.frequency.exponentialRampToValueAtTime(gun ? 700 : 900, t + (gun ? 0.9 : 1.4));
      this._src(c, this.white, t, 4, 0.85).connect(lp); env(lp, 0.004, 0.95, [0.25, 0.35], gun ? 1.8 : 2.4 + size * 0.8); }
    { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.5; bp.frequency.setValueAtTime(1600, t); bp.frequency.exponentialRampToValueAtTime(450, t + 3);
      this._src(c, this.white, t, 5, 0.6).connect(bp); const g = env(bp, 0.06, 0.55, [0.8, 0.45], 3.2 + size * 1.2);
      const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 7 + Math.random() * 9; const lg = c.createGain(); lg.gain.value = 0.18; lfo.connect(lg).connect(g.gain); lfo.start(t); lfo.stop(t + 5); }
    { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 150 + size * 30;
      this._src(c, this.brown, t, 6, 0.7 + Math.random() * 0.2).connect(lp); const g = env(lp, 0.03, 1.3, [0.5, 0.5], 2.6 + size * 2.4);
      const lfo = c.createOscillator(); lfo.frequency.value = 3 + Math.random() * 5; const lg = c.createGain(); lg.gain.value = 0.25; lfo.connect(lg).connect(g.gain); lfo.start(t); lfo.stop(t + 7); }
    if (water) { const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400; this._src(c, this.white, t + 0.2, 3).connect(hp);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + 0.2); g.gain.exponentialRampToValueAtTime(0.3 * size, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8); hp.connect(g).connect(inp); }
    else if (!gun) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.9; bp.connect(inp);
      const n = Math.floor(40 + 50 * size);
      for (let i = 0; i < n; i++) { const u = Math.random(), tt = t + 0.15 + 3.0 * u * u, g = c.createGain(); g.gain.setValueAtTime(0.05 + 0.25 * Math.random() * (1 - u * 0.7), tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.004 + Math.random() * 0.01); this._src(c, this.white, tt, 0.02, 0.8 + Math.random()).connect(g).connect(bp); }
    }
  }
  _flak(c, inp) {
    const t = 0.003, lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(6000, t); lp.frequency.exponentialRampToValueAtTime(400, t + 0.18);
    this._src(c, this.white, t, 1).connect(lp); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); lp.connect(g).connect(inp);
    const lr = c.createBiquadFilter(); lr.type = 'lowpass'; lr.frequency.value = 180; this._src(c, this.brown, t, 1).connect(lr); const g2 = c.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.8, t + 0.01); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); lr.connect(g2).connect(inp);
  }
  _shot(c, inp) {
    const t = 0.002, lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3500;
    this._src(c, this.white, t, 0.1, 0.7).connect(lp); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); lp.connect(g).connect(inp);
  }
  // `rate` shots a second, 24 of them, no two alike, in one recording; a burst plays as many as it needs
  _run(rate) {
    const L = this.runs[rate] || (this.runs[rate] = []); if (L.length < 3) {
      const shot = this.bank.shot[0].getChannelData(0), sr = this.ctx.sampleRate, b = this.ctx.createBuffer(1, Math.floor(sr * (24 / rate + 0.2)), sr), d = b.getChannelData(0);
      for (let i = 0; i < 24; i++) { const at = Math.floor(sr * (i / rate + Math.random() * 0.008)), k = 0.85 + Math.random() * 0.3, v = 0.85 + Math.random() * 0.3; for (let j = 0, n = Math.floor(shot.length / k) - 2; j < n && at + j < d.length; j++) { const u = j * k, m = u | 0; d[at + j] += v * (shot[m] + (shot[m + 1] - shot[m]) * (u - m)); } }
      L.push(b); return b;
    }
    return L[Math.floor(Math.random() * 3)];
  }
  listen(cam) {
    this.cx = cam.position.x; this.cy = cam.position.y; this.cz = cam.position.z;
    const e = cam.matrixWorld.elements; this.rx = e[0]; this.rz = e[2];
    // ahead, on the ground: where the camera looks; looking down, where the top of the picture points
    const fx = -e[8] + e[4], fz = -e[10] + e[6], l = Math.hypot(fx, fz) || 1; this.ax = fx / l; this.az = fz / l;
  }
  // how far, which way (radians, 0 ahead, + right) and how level with the listener
  _place(x, y, z) {
    const dx = x - this.cx, dy = y - this.cy, dz = z - this.cz, d = Math.hypot(dx, dy, dz) || 1;
    return { d, az: Math.atan2(dx * this.rx + dz * this.rz, dx * this.ax + dz * this.az) || 0, flat: Math.hypot(dx, dz) / d };
  }
  // play a sample of the bank at a place: delayed, dulled and echoed by distance. fade: how fast it dies away (s); long: how much of it (s)
  _play(buf, x, y, z, dry, wet, rate = 1, fade = 1.5, long = 0) {
    const c = this.ctx; if (!c || !buf || this.cx === undefined) return;
    const { d } = this._place(x, y, z); if (!Number.isFinite(d)) return;
    dry = Math.min(1.5, dry / (1 + d / 230)); wet = Math.min(0.9, wet / (1 + d / 2200)); const v = dry + 0.4 * wet;
    if (!(dry + wet >= 0.006)) return;
    const D = this.due; if (D.length > 90) { let q = 0; for (let i = 1; i < D.length; i++) if (D[i].v < D[q].v) q = i; if (D[q].v > v) return; D.splice(q, 1); }
    D.push({ t: c.currentTime + Math.min(10, d / 343) + 0.01, buf, x, y, z, d, dry, wet, v, rate, fade, long });
  }
  // how loud one that is playing still is
  _now(q, t) { return q.long ? (t < q.end ? q.v * 0.6 : 0) : q.v * Math.exp(-Math.max(0, t - q.t) / q.fade); }
  _start(e, now) {
    const c = this.ctx;
    if (this.live.length >= this.max) {
      let k = -1, lo = e.v * 0.9; for (let i = 0; i < this.live.length; i++) { const v = this._now(this.live[i], now); if (v < lo) { lo = v; k = i; } }
      if (k < 0) return; const q = this.live[k]; this.live.splice(k, 1); q.g.gain.cancelScheduledValues(now); q.g.gain.setTargetAtTime(0, now, 0.02); q.s.stop(now + 0.12);
    }
    const t = Math.max(now + 0.005, e.t), p = this._place(e.x, e.y, e.z), s = c.createBufferSource(); s.buffer = e.buf; s.playbackRate.value = e.rate;
    const air = c.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = Math.max(220, 15000 / (1 + e.d / 320)); air.Q.value = 0.5;
    const g = c.createGain(); g.gain.value = 1; s.connect(air).connect(g); const parts = [g, air];
    shares(p.az, p.flat).forEach((k, i) => { if (k < 0.05) return; const a = c.createGain(); a.gain.value = k * e.dry; g.connect(a).connect(this.ring[i]); parts.push(a); });
    if (this.vin.v) { const w = c.createGain(); w.gain.value = e.wet; g.connect(w).connect(this.vin); parts.push(w); }
    // over when it can no longer be heard, not when the recording ends
    const whole = e.buf.duration / e.rate, len = e.long ? Math.min(whole, e.long) : Math.min(whole, 0.6 + e.fade * Math.log(Math.max(1.5, (e.dry + e.wet) / 0.0025)));
    if (len < whole) { g.gain.setValueAtTime(1, t + len * 0.75); g.gain.linearRampToValueAtTime(0, t + len); }
    s.start(t); s.stop(t + len + 0.02); const q = { s, g, t, v: e.v, fade: e.fade, long: e.long, end: t + len }; this.live.push(q);
    s.onended = () => { const i = this.live.indexOf(q); if (i >= 0) this.live.splice(i, 1); for (const n of parts) n.disconnect(); };
  }
  boom(x, y, z, size = 1, water = false, gun = false) {
    if (!this.bank) return;
    const L = gun ? this.bank.gun : water ? this.bank.water : this.bank.land;
    const buf = L[Math.min(L.length - 1, Math.floor(Math.random() * L.length * (0.5 + 0.5 * Math.min(1.4, size) / 1.4)))];
    this._play(buf, x, y, z, size * 1.3, size * 0.7 * (gun ? 1.5 : 1), (0.92 + Math.random() * 0.16) / Math.sqrt(Math.max(0.5, size)), 1.1 + 0.5 * size);
  }
  cannon(x, y, z, size = 1) { this.boom(x, y, z, size * 0.9, false, true); }
  crack(x, y, z) { if (this.bank) this._play(this.bank.flak[Math.random() < 0.5 ? 0 : 1], x, y, z, 0.7, 0.35, 0.9 + Math.random() * 0.2, 0.3); }
  burst(x, y, z, n = 14, rate = 14) {
    if (!this.bank || !this.ctx) return;
    n = Math.min(24, n); const few = n < 4; if (n === 1) { this._play(this.bank.shot[0], x, y, z, 0.55, 0.22, 0.85 + Math.random() * 0.3, 0.05); return; }
    this._play(this._run(rate), x, y, z, 0.55, 0.22, 0.95 + Math.random() * 0.1, 0.1, n / rate + (few ? 0.05 : 0.1));
  }
  update(t, near) {
    const c = this.ctx; if (!c || this.broken || this.cx === undefined) return;
    try {
      const now = c.currentTime;
      // what has arrived starts now, the loudest first
      if (this.due.length) { const go = []; this.due = this.due.filter((e) => (e.t < now + 0.3 ? (go.push(e), false) : true)); if (go.length > 1) go.sort((a, b2) => b2.v - a.v); for (const e of go) if (e.t > now - 1.5) this._start(e, now); }
      // engines and surf: eight times a second is plenty, and only what has changed
      if (now >= this.next || now < this.next - 1) { this.next = now + 0.125;
        const set = (param, v) => { if (Number.isFinite(v) && Math.abs((param.last ?? 1e9) - v) > 0.004 * Math.max(0.02, Math.abs(v))) { param.last = v; param.setTargetAtTime(v, now, 0.3); } };
        const eng = (D, n) => (n && n.d < 4000 ? D.max / (1 + (n.d / D.ref) ** 2) : 0), S = this.sh || (this.sh = [0, 0, 0, 0, 0, 0]);
        const engine = (E, n, max, ref) => { set(E.g.gain, eng({ max, ref }, n)); if (n && n.d < 4000) { const p = this._place(n.x, n.y, n.z); shares(p.az, p.flat, S); for (let i = 0; i < 6; i++) set(E.to[i].gain, S[i]); } };
        if (near) { engine(this.heavy, near.heavy, 0.32, 260); engine(this.fighter, near.fighter, 0.3, 200); engine(this.jet, near.jet, 0.34, 260); }
        let bd = 1e9; for (const [x, z] of this.beach) bd = Math.min(bd, Math.hypot(x - this.cx, z - this.cz));
        set(this.surf.g.gain, 0.22 / (1 + (Math.max(0, bd - 60) / 250) ** 2) / (1 + Math.max(0, this.cy - 30) / 200));
        set(this.surf.flt.frequency, 500 + 300 * Math.sin(t * 0.7));
      }
      if (now > this.nextFar) {
        this.nextFar = now + 1.2 + Math.random() * 3.5;
        const a = Math.random() * 6.28, R = 9000 + Math.random() * 7000;
        this.boom(this.cx + Math.cos(a) * R, 0, this.cz + Math.sin(a) * R, 0.9 + Math.random() * 0.8, false, Math.random() < 0.4);
      }
    } catch (e) { /* keep flying */ }
  }
}
