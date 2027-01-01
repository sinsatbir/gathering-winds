// The files of a map's own film score (tools/score_build.py): every phrase is a small file of its own, about 0.2 MB, so a
// slow connection only has to bring the next few seconds of music, never a whole piece. This is the first thing the page
// asks for, ahead of the map, and the title waits for the opening phrase: the music is there when the flight begins.
import { DATA_CHAPTER as CHAPTER, placed } from './chapter.js';

let dec = null;
// decoding needs no sound card and no tap on the page
export const decode = (a) => (dec || (dec = new OfflineAudioContext(2, 1, 48000))).decodeAudioData(a);
export const keyOf = (e) => e.k + e.m + '.' + (e.i ?? '');

export class ScoreFiles {
  constructor(dir) { this.dir = dir; this.raw = new Map(); this.have = new Set(); this.buf = new Map(); }
  // (a request that fails is tried again twice, after a moment)
  get(u, how, n = 0) { return this._get(u, how).catch((e) => { if (n > 1) throw e; return new Promise((ok) => setTimeout(ok, 700 + 1500 * n)).then(() => this.get(u, how, n + 1)); }); }
  _get(u, how) { return fetch(new URL(u[0] === '/' ? u : this.dir + u, document.baseURI), { priority: 'high' }).then((r) => { if (!r.ok) throw new Error(u); return r[how](); }); }
  load() { return this.ready || (this.ready = this.get('score.json', 'json').then((s) => (this.score = s)).catch((e) => { this.ready = null; throw e; })); }
  // e: { k: 'phrase', m: piece, i } or { k: 'tail', m } or { k: 'bridge', m }
  entry(e) { const S = this.score; return e.k === 'bridge' ? S.bridges[e.m].url : e.k === 'tail' ? S.parts[e.m].tail[0] : S.parts[e.m].phrases[e.i][0]; }
  // its bytes, kept compressed in memory for the flight
  bytes(e) { const k = keyOf(e); let p = this.raw.get(k); if (!p) { p = this.get(this.entry(e), 'arrayBuffer').then((b) => { this.have.add(k); return b; }); p.catch(() => this.raw.delete(k)); this.raw.set(k, p); } return p; }
  ask(e) { this.bytes(e).catch(() => {}); }
  has(e) { return this.have.has(keyOf(e)); }
  // ready to play. A phrase is about 6 MB once decoded: keep only what is near
  buffer(e) {
    const k = keyOf(e); let b = this.buf.get(k); if (b) { this.buf.delete(k); this.buf.set(k, b); return b; }
    b = this.bytes(e).then((a) => decode(a.slice(0))); b.catch(() => this.buf.delete(k)); this.buf.set(k, b);
    while (this.buf.size > 4) this.buf.delete(this.buf.keys().next().value);
    return b;
  }
  preload() {
    return this.load().then((S) => { const i = S.parts[0].begin || 0, P = (j) => ({ k: 'phrase', m: 0, i: j }); return this.buffer(P(i)).then(() => { this.first = true; for (const j of [i + 1, i + 2, i + 3]) this.ask(P(j)); }); })
      .catch(() => { this.first = true; });
  }
}
const SCORED = ['kander', 'crater', 'normandy', 'wonders', 'lapland', 'hongkong'];
export const scoreFiles = SCORED.includes(CHAPTER) ? new ScoreFiles(placed(`data/music/${CHAPTER}/`)) : null;
if (scoreFiles) scoreFiles.preload();
