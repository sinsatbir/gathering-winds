// A map's own film score, played from recordings cut into phrases (tools/score_build.py), in an order that follows the birds.
// The place along the way leads: each piece covers a stretch of the route and builds as the flock crosses it. A slow flock
// hears more of a piece, a fast one skips ahead, always from the end of one phrase to the start of another that fits it.
// Between two pieces come the first one's own ending and a joining piece. At the goal the last piece goes to its peak and
// plays to its end. If the recordings cannot be loaded or decoded, the quiet generative music (music.js) plays instead.
import { AudioProcessor } from '@audiorective/core';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LEVEL = 0.45;

// ---- the order of phrases, kept apart from the sound so it can be checked on its own
// how much phrase j would be noticed as a repeat: a lot if it was heard a moment ago, hardly at all minutes later
const stale = (past, j) => { const k = past.lastIndexOf(j); const n = past.length - 1 - k; return k < 0 ? 0 : 5 * Math.exp(-n / 9) + (n < 6 ? 6 : 0); };
// which phrase should follow phrase i, when the birds' place calls for phrase `want` (a fraction is fine); `past`: played lately
// (have(j): is it here already? One that is still to be fetched has to be clearly better). A slow flock, or one that lingers,
// hears the piece run on ahead of its place to the end, and only then goes back, to what was heard longest ago: never the
// same minute over and over. `hold`: the peak, kept for the goal
export function follow(part, i, want, past = [], have = null, hold = Infinity) {
  const n = part.phrases.length, row = part.cost[i]; let best = 0, bc = 1e9;
  for (let j = 0; j < n; j++) {
    if (j === i) continue;
    const off = j - want, place = off < 0 ? Math.min(1.8, 0.75 * Math.max(0, -off - 1.6)) : 0.2 * Math.max(0, off - 1.6);
    const c = row[j] + place + stale(past, j) + (j >= hold ? 7 : 0) + (have && !have(j) ? 0.6 : 0); if (c < bc) { bc = c; best = j; }
  }
  return best;
}
// the piece for a place s (0..1) and how far into it that is
export const pieceAt = (score, s) => { let m = 0; while (m < score.leave.length && s >= score.leave[m]) m++; return m; };

export class Score extends AudioProcessor {
  constructor(ctx, files, fallback) {
    const out = new GainNode(ctx, { gain: 0 }), air = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 3200, gain: -3 });
    super(ctx, ({ param }) => ({ params: { volume: param({ default: 0, bind: out.gain }), air: param({ default: -3, bind: air.gain }) } }));
    air.connect(out); this._n = { out, air };
    this.files = files; this.fallback = fallback; this.voices = []; this.on = false; this.reset();
    files.load().then((s) => { this.score = s; }).catch(() => this._fail());
  }
  get output() { return this._n.out; }

  // ---- what the game calls (the same as music.js, plus update)
  start(level) { if (this.alt) { this.alt.start(level); return; } this.on = true; this.setLevel(level, 0.05); }
  stop() { if (this.alt) { this.alt.stop(); return; } if (this.on) { this.on = false; this._hush(0.5); this.cur = null; this.plan = null; } }
  setLevel(v, seconds = 2) {
    this.level = v; if (this.alt) { this.alt.setLevel(v, seconds); return; }
    this._ramp(this.params.volume, LEVEL * v, seconds);
  }
  swell(seconds = 14) { if (this.alt) this.alt.swell(seconds); else this.lift = seconds; }
  finale() { if (this.alt) this.alt.finale(); }
  // a new flight: from the beginning
  reset() { if (this.cur) this._hush(1.2); this.m = 0; this.cur = null; this.plan = null; this.past = []; this.lent = null; this.done = this.peaked = this.after = this.was = false; this.since = 0; this.lift = 0; this.from = null; this.log = []; }
  // the notes that fit what is playing, for the little calls when a bird joins
  get scale() { return this.score && this.cur && !this.alt ? this.score.parts[this.m].scale : null; }
  // and a chord that fits it, for thermals and drafts; `home`: the last piece's own chord, for the goal
  get chord() { return this.score && this.cur && !this.alt ? this.score.parts[this.m].chord || null : null; }
  get home() { return this.score && !this.alt ? this.score.parts.at(-1).chord || null : null; }
  // true while the last piece is on its way through its ending: other tunes should wait
  get last() { return !this.alt && !!this.score && this.on && !this.done && !this.after && (this.was || this.m === this.score.parts.length - 1); }

  // st: s (0..1 along the way), pace (way covered per second), flock (0..1 gathered), arrived
  update(dt, st) {
    if (this.alt || !this.score || !this.on) return;
    const now = this.context.currentTime, P = this.params; this.st = st;
    // brighter with a bigger flock, and for a while in a canyon draft
    this.lift = Math.max(0, (this.lift || 0) - dt); this.tick = (this.tick || 0) - dt;
    if (this.tick < 0) { this.tick = 0.25; P.air.setTargetAtTime(-3 + 3 * clamp(st.flock || 0, 0, 1) + (this.lift > 0 ? 2 : 0), now, 1.5); }
    if (this.done) { this.since += dt; if (this.since > 80) { this.done = false; this.since = 0; this.after = true; this.past = []; this.cur = null; } return; }
    if (st.arrived && !this.was) this.after = false; this.was = st.arrived;
    if (!this.cur) { if (!this.plan) { this.m = this.after ? this.score.parts.length - 1 : Math.max(this.m, pieceAt(this.score, st.s)); this.from = null; this._go({ k: 'phrase', m: this.m, i: this.after ? 0 : Math.max(this.m ? 0 : this.score.parts[0].begin || 0, Math.round(clamp(this._want(this.m, st.s), 0, 99))) }, now + 0.12, this.score.leave[0] > st.s ? 1 : 3); } this._run(now); return; }
    const c = this.cur, end = this._end(c);
    // reached the goal in the middle of things: leave on the next bar, for the peak
    if (st.arrived && !this.after && !this.peaked && (!this.plan || !this.plan.peak)) {
      const L = this.score.parts.length - 1, bar = c.k === 'phrase' ? this.score.parts[c.m].bar : 1, g = this.score.parts[L].peak ?? this.score.parts[L].phrases.length - 3;
      if (c.k === 'phrase' && c.m === L && c.i >= g) this.peaked = true;
      else { let T = c.T + Math.ceil((now + 0.9 - c.T) / bar) * bar; if (c.k === 'phrase') T = Math.min(T, Math.max(end, now + 0.3)); this._drop(); this.peaked = true; this._go({ k: 'phrase', m: L, i: g, peak: true }, T, c.k === 'phrase' && c.m === L ? 0.9 : 2.2); }
    }
    if (!this.plan && now > end - (c.k === 'phrase' ? 9 : 5)) this._next(end);
    this._run(now);
    // the last phrase before the goal is decoded early, so it can come at once
    if (!st.arrived && st.s > 0.93 && this.score.parts.at(-1).peak) this.files.buffer({ k: 'phrase', m: this.score.parts.length - 1, i: this.score.parts.at(-1).peak }).catch(() => {});
  }

  // ---- inside
  _want(m, s) { const S = this.score, a = m === this.m && this.from !== null ? this.from : S.leave[m - 1] ?? 0, b = S.leave[m] ?? 1, n = S.parts[m].peak ?? S.parts[m].phrases.length; return clamp((s - a) / Math.max(0.02, b - a), 0, 1) * (n - 1); }
  _end(c) { const p = this.score.parts[c.m]; return c.T + (c.k === 'phrase' ? p.phrases[c.i][1] : c.k === 'tail' ? (c.m < this.score.bridges.length ? p.enter : p.tail[1]) : this.score.bridges[c.m].out); }
  _next(T) { const n = this._pick(this.cur, this.st.s + (this.st.pace || 0) * Math.max(0, T - this.context.currentTime)); if (n === 'over') { if (this.context.currentTime > T - 0.2) { this.done = true; this.since = 0; this.cur = null; } } else this._go(n.e, T, n.fade, n.ring); }
  // what comes after c, if the birds are at s by then
  _pick(c, s) {
    const S = this.score, L = S.parts.length - 1, F = this.files, P = (m, i) => ({ k: 'phrase', m, i }), have = (j) => F.has(P(c.m, j));
    if (c.k === 'bridge') return { e: P(c.m + 1, 0), fade: 1.6, ring: true };
    if (c.k === 'tail') return c.m === L ? 'over' : { e: { k: 'bridge', m: c.m }, fade: 1.2, ring: true };
    const p = S.parts[c.m]; if (c.m === L && this.st.arrived && !this.after) return { e: c.i + 1 < p.phrases.length ? P(L, c.i + 1) : { k: 'tail', m: L } };
    if (this.after) return this.past.length > 9 ? { e: { k: 'tail', m: L }, fade: 0.9 } : { e: P(L, follow(p, c.i, 2, this.past, have)) };
    const w = pieceAt(S, s); if (w > c.m + 1) return { e: P(w, Math.round(this._want(w, s))), fade: 3 };
    // on to the next piece, once its bridge is here; a slow flock that has heard this one to its end goes on a little early
    const a = this.from ?? S.leave[c.m - 1] ?? 0, spent = c.m < L && c.i === p.phrases.length - 1 && (s - a) / Math.max(0.02, S.leave[c.m] - a) > 0.55;
    if (w === c.m + 1 || spent) { if (F.has({ k: 'tail', m: c.m }) && F.has({ k: 'bridge', m: c.m })) return { e: { k: 'tail', m: c.m } }; this._leave(c.m); }
    return { e: P(c.m, follow(p, c.i, this._want(c.m, s), this.past, have, p.peak)) };
  }
  // the rest of the piece, one file at a time behind the ones needed next, so that nothing has to be repeated for want of a file
  _rest(m) {
    if (this.busy) return; const S = this.score, F = this.files, all = S.parts[m].phrases.map((_, i) => ({ k: 'phrase', m, i })); if (S.bridges[m]) all.push({ k: 'tail', m }, { k: 'bridge', m }, { k: 'phrase', m: m + 1, i: 0 });
    const i = this.cur.i || 0, e = all.slice(i).concat(all.slice(0, i)).find((x) => !F.has(x)); if (!e) return;
    this.busy = true; F.bytes(e).then(() => { this.busy = false; if (this.on && this.cur) this._rest(this.cur.m); }, () => { setTimeout(() => { this.busy = false; }, 4000); });
  }
  _leave(m) { for (const e of [{ k: 'tail', m }, { k: 'bridge', m }, { k: 'phrase', m: m + 1, i: 0 }]) if (e.k !== 'bridge' || this.score.bridges[m]) this.files.ask(e); }
  // fetch what is likely to be heard in the next half minute
  _ahead(c) {
    const S = this.score, F = this.files, L = S.parts.length - 1, st = this.st, s = st.s + (st.pace || 0) * 14, P = (m, i) => { if (i < S.parts[m].phrases.length) F.ask({ k: 'phrase', m, i }); };
    if (c.k === 'phrase') { const n = this._pick(c, s); if (n.e) F.ask(n.e); P(c.m, c.i + 1); if (n.e && n.e.k === 'phrase' && n.e.m === c.m) P(c.m, follow(S.parts[c.m], n.e.i, this._want(c.m, s + (st.pace || 0) * 14), this.past.concat(n.e.i), null, S.parts[c.m].peak)); if (c.m < L && s + (st.pace || 0) * 40 > S.leave[c.m]) this._leave(c.m); }
    else if (c.m < L) for (let i = 0; i < 4; i++) P(c.m + 1, i);
    if (c.m === L && (st.arrived || s > 0.88)) { for (let i = S.parts[L].peak; i < S.parts[L].phrases.length; i++) P(L, i); F.ask({ k: 'tail', m: L }); }
  }
  // get something ready to start at T. fade: how long the two sound together (left out: a phrase to phrase join);
  // ring: what is playing now goes on to its own end
  _go(e, T, fade, ring) {
    const c = this.cur, straight = c && fade === undefined && c.k === 'phrase' && c.m === e.m && !this.score.parts[c.m].phrases[c.i]?.[2] && ((e.k === 'phrase' && e.i === c.i + 1) || (e.k === 'tail' && c.i === this.score.parts[c.m].phrases.length - 1));
    const plan = this.plan = { ...e, T, fade: fade ?? 0.9, straight, ring };
    this.files.buffer(e).then((b) => { plan.b = b; }).catch(() => { plan.bad = true; if (this.plan === plan && !this.cur) this._fail(); });
  }
  _drop() { const p = this.plan; if (p && p.v) { this._fadeOut(p.v, this.context.currentTime, 0.05); } this.plan = null; }
  _run(now) {
    let p = this.plan; const c = this.cur; if (!p) return;
    // not here in time (a slow connection): carry on with a phrase we do have, rather than fall silent
    if (!p.b && !p.spare && c && c.k === 'phrase' && (p.bad || now > p.T - 0.9)) {
      const all = this.score.parts, S = all[c.m], T = p.T, here = (m, j) => this.files.has({ k: 'phrase', m, i: j }); let bi = -1, bc = Infinity, m = c.m;
      S.phrases.forEach((_, j) => { const k = S.cost[c.i][j] + stale(this.past, j); if (j !== c.i && k < bc && here(m, j)) { bc = k; bi = j; } });
      // only what was heard a moment ago is here: a part of an earlier piece, from longer ago, is better than the same bars again
      if (bc > 6) for (let q = c.m - 1; q >= 0 && bi !== -2; q--) { const n = all[q].phrases.length; let a = -1; for (let j = 0; j + 3 < n; j++) if (here(q, j) && here(q, j + 1) && here(q, j + 2) && !(this.lent || []).includes(q * 100 + j)) { a = j; break; } if (a >= 0) { (this.lent = this.lent || []).push(q * 100 + a, q * 100 + a + 1, q * 100 + a + 2); m = q; bi = a; break; } }
      if (bi < 0) bi = c.i;
      this._go({ k: 'phrase', m, i: bi }, T, m === c.m ? undefined : 2.5); p = this.plan; p.spare = true;
    }
    if (p.b && !p.v && now > p.T - 0.6) {
      if (p.T < now + 0.10) { p.T = now + 0.12; p.straight = false; }        // late: come in softly
      const S = this.score, pre = p.k === 'bridge' ? 0 : S.pre, v = this._voice(p.b, p.T - pre);
      const t = p.T - pre, inT = p.straight ? 0.06 : p.k === 'bridge' ? 0.9 : p.fade > 2.5 ? p.fade : pre; v.t = t; v.d = inT; v.g.gain.setValueAtTime(0, t); v.g.gain.linearRampToValueAtTime(1, t + inT); p.v = v;
      if (c && c.v && !p.ring) this._fadeOut(c.v, p.straight ? t : p.T, p.straight ? 0.06 : Math.min(p.fade, p.peak ? 2.2 : S.post - 0.06));
    }
    if (p.v && now >= p.T) {
      if (p.m !== this.m) { this.m = p.m; this.past = []; this.from = c && c.k === 'bridge' ? this.st.s : null; } if (p.k === 'phrase') this.past.push(p.i);
      this.cur = { k: p.k, m: p.m, i: p.i, T: p.T, v: p.v }; this.plan = null; this.log.push([+(p.T).toFixed(2), p.k + (p.spare ? '*' : ''), p.m, p.i ?? '']); this._ahead(this.cur); this._rest(this.cur.m);
    } else if (!p.v && c && c.v && !c.v.out && now > p.T - 0.05 && c.k === 'phrase') this._fadeOut(c.v, now, 0.9);
  }
  _voice(b, t) {
    const s = new AudioBufferSourceNode(this.context, { buffer: b }), g = new GainNode(this.context, { gain: 0 }), v = { s, g }; s.connect(g).connect(this._n.air); s.start(Math.max(this.context.currentTime, t));
    this.voices.push(v); s.onended = () => { g.disconnect(); this.voices = this.voices.filter((x) => x !== v); }; return v;
  }
  // how loud a voice is at time t, by what has been asked of it (reading it back is not exact in every browser)
  _at(v, t) { const k = v.t === undefined ? 1 : clamp((t - v.t) / v.d, 0, 1); return v.out ? k * clamp(1 - (t - v.out[0]) / v.out[1], 0, 1) : k; }
  _fadeOut(v, t, d) {
    t = Math.max(t, this.context.currentTime); const G = v.g.gain, k = this._at(v, t); if (v.out && v.out[0] + v.out[1] <= t + d) return;
    G.cancelScheduledValues(t); G.setValueAtTime(k, t); G.linearRampToValueAtTime(0, t + d); v.out = [t, d]; try { v.s.stop(t + d + 0.02); } catch (e) { /* already over */ }
  }
  _hush(d) { const now = this.context.currentTime; for (const v of this.voices) this._fadeOut(v, now, d); this.peaked = this.after = this.was = false; }
  _ramp(p, to, d) { const t = this.context.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.read ? p.read() : p.value, t); p.linearRampToValueAtTime(to, t + d); }
  _fail() { if (this.alt || !this.fallback) return; this._hush(1); this.alt = this.fallback(); this.alt.output.connect(this._n.out); this._ramp(this.params.volume, 1, 1); if (this.on) this.alt.start(this.level ?? 1); }
}
