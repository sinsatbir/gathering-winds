// Recorded sounds of the Lapland map: the firework bangs (tools/fireworks_sound.py) and the music at the homes
// (tools/carols_build.py). The bangs are one small file; each tune is a file of its own, fetched as its home comes near.
import { decode } from './score-files.js';

const DIR = 'data/music/lapland/';
const url = (u) => new URL(u[0] === '/' ? u : DIR + u, document.baseURI);
const file = (u, how) => fetch(url(u), { priority: 'low' }).then((r) => { if (!r.ok) throw new Error(u); return r[how](); });

export class Clips {
  constructor(name, keep) { this.name = name; this.keep = keep; this.got = new Map(); }
  load() { return this.p || (this.p = file(this.name + '.json', 'json').then((j) => { if (!j.url) { this.list = j.tunes; return null; } return file(j.url, 'arrayBuffer').then((b) => { this.bytes = b; this.list = j.clips; }); }).catch(() => { this.off = true; })); }
  // the clip if it is ready; if not, it is on its way
  get(i) {
    if (!this.list) { this.load(); return null; } let e = this.got.get(i);
    if (!e) { const c = this.list[i]; e = {}; this.got.set(i, e); (c.url ? file(c.url, 'arrayBuffer') : Promise.resolve(this.bytes.slice(c[1], c[1] + c[2]))).then(decode).then((b) => { e.b = b; }).catch(() => { if (this.got.get(i) === e) setTimeout(() => this.got.delete(i), 5000); }); while (this.got.size > this.keep) this.got.delete(this.got.keys().next().value); }
    return e.b || null;
  }
}

// ---- fireworks: the thud and hiss of the shell going up, then crack, boom and the fells answering. Sound takes three
// seconds to cross a kilometre, and the air keeps the sharp part for those close by: far ones only rumble.
export class Bangs {
  constructor() { this.clips = new Clips('bangs', 24); this.busy = []; }
  load() { return this.clips.load().then(() => { const L = this.clips.list; if (L) { this.by = {}; L.forEach((c, i) => { (this.by[c[0]] = this.by[c[0]] || []).push(i); this.clips.get(i); }); } }); }
  _one(x, to, kind, k, t, vol, pan, fc, rate) {
    const b = this.by && this.clips.get(this.by[kind][k % this.by[kind].length]); if (!b || vol < 0.004) return;
    const s = x.createBufferSource(), g = x.createGain(), p = x.createStereoPanner(), f = x.createBiquadFilter(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; p.pan.value = pan; f.type = 'lowpass'; f.frequency.value = fc; f.Q.value = 0.3;
    s.connect(f).connect(g).connect(p).connect(to); s.start(t); const e = { till: t + b.duration / rate }; this.busy.push(e); s.onended = () => p.disconnect();
  }
  room(t) { this.busy = this.busy.filter((e) => e.till > t); return this.busy.length < 22; }
  lift(x, to, d, pan) { const t = x.currentTime; if (d < 1500 && this.room(t)) this._one(x, to, 'lift', Math.floor(Math.random() * 4), t + d / 340, 0.30 * Math.min(1, 260 / d) * Math.exp(-d / 1500), pan, 900 + 9000 * Math.exp(-d / 700), 0.92 + 0.16 * Math.random()); }
  burst(x, to, d, pan, big, gold) {
    const t = x.currentTime; if (d > 4200 || !this.room(t)) return; const at = t + d / 340, k = Math.floor(Math.random() * 5), r = (0.90 + 0.2 * Math.random()) / Math.sqrt(big);
    this._one(x, to, 'crack', k, at, 0.50 * Math.min(1, 330 / d) * Math.exp(-d / 1300), pan, 1500 + 14000 * Math.exp(-d / 800), r);
    this._one(x, to, 'boom', k, at, 0.60 * Math.min(1, (520 / d) ** 0.85) * Math.exp(-d / 5200), pan * 0.7, 500 + 6000 * Math.exp(-d / 1000), r);
    if (gold) this._one(x, to, 'crackle', k, at + 0.55, 0.36 * Math.min(1, 300 / d) * Math.exp(-d / 1000), pan, 1500 + 14000 * Math.exp(-d / 800), 1);
  }
}

// ---- the band at a home: which tune is whose, and how it sounds from where you are
// homes in the order of the way, then the ski lodge and the village: an old carol, then a jingle, no two alike in a row
export const BAND = ['jingle-bells', 'fireside-reel', 'deck-the-halls', 'lantern-waltz', 'god-rest-ye', 'snowball-polka', 'frost-fiddle', 'good-king-wenceslas', 'tin-star', 'the-first-noel', 'reindeer-trot', 'joy-to-the-world', 'harmonica-by-the-fire', 'we-wish-you', 'frosty-windows', 'silver-handbells', 'lodge-brass', 'jingle-bells'];
export class Bands {
  constructor() { this.clips = new Clips('tunes', 3); this.id = null; }
  // place: 0-15 a home, 16 the lodge, 17 the village; g: how near (0..1); up: how many semitones to play it higher, to sit with the score
  update(x, to, place, g, pan, up, on) {
    const C = this.clips; if (!C.list) { C.load(); return; } const want = on && g > 0.004 ? place : null;
    if (want !== this.id) { if (want !== null || !this.v) this.turn = 0; this._stop(x, 1.2); this.id = want; } if (want === null) return;
    const n = BAND.length, id = BAND[(want + this.turn * 5) % n], i = C.list.findIndex((t) => t.id === id), t = x.currentTime;
    if (!this.v) { if (t < (this.wait || 0)) return; const b = C.get(i); if (!b) return; const s = x.createBufferSource(), f = x.createBiquadFilter(), a = x.createGain(), p = x.createStereoPanner(); s.buffer = b; s.playbackRate.value = C.list[i].minor ? 1 : 2 ** (up / 12); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = 700; a.gain.value = 0; s.connect(f).connect(a).connect(p).connect(to); s.start(t); const v = this.v = { s, f, a, p }; s.onended = () => { p.disconnect(); if (this.v === v) { this.v = null; this.turn++; this.wait = x.currentTime + 1.5; } }; }
    const v = this.v; v.a.gain.setTargetAtTime(g, t, 0.35); v.f.frequency.setTargetAtTime(700 + 9000 * g, t, 0.35); v.p.pan.setTargetAtTime(pan, t, 0.25);
  }
  _stop(x, d) { const v = this.v; if (!v) return; this.v = null; const t = x.currentTime; v.s.onended = () => v.p.disconnect(); v.a.gain.cancelScheduledValues(t); v.a.gain.setTargetAtTime(0, t, d / 4); try { v.s.stop(t + d); } catch (e) { /* over */ } }
}
