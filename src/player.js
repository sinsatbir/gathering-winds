// The music player (Settings › Audio › Music): the game's film score on its own, piece by piece, with the flight put away.
// The pieces are the same phrase files the flight plays (score-files.js), here laid end to end in their written order. It has a sound
// output of its own, so the game's sound can stay asleep behind it, and it keeps playing while the picture stands still.
// It plays through the browser's media player, as any music page does: a phone then knows that music is playing, keeps it going with the
// screen locked or another app in front, and shows it on the lock screen. (Where a browser cannot do that, through Web Audio, as the game.)
import { placed } from './chapter.js';
import { ScoreFiles, decode } from './score-files.js';
import { TRACKS } from './titles.js';

const el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v !== null) e.setAttribute(k, v === true ? '' : v); e.append(...kids.filter((x) => x !== null)); return e; };
const svg = (d) => { const s = document.createElement('span'); s.className = 'ic'; s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return s; };
const I = {
  play: '<path d="M8 5v14l11.5-7z" fill="currentColor" stroke="none"/>', pause: '<path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor" stroke="none"/>',
  prev: '<path d="M18.5 6v12L9 12zM5.5 6h2v12h-2z" fill="currentColor" stroke="none"/>', next: '<path d="M5.5 6v12L15 12zM16.5 6h2v12h-2z" fill="currentColor" stroke="none"/>',
  shuffle: '<path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.8 0 3-1.300 4-2.900M13.600 9.300C14.600 7.900 15.800 7 17.500 7H21M18.500 4.300 21.200 7l-2.700 2.700M18.500 14.300l2.700 2.700-2.700 2.700"/>',
  repeat: '<path d="M4 11.500V10a3.500 3.500 0 0 1 3.500-3.500H20M17.300 3.800 20 6.500l-2.700 2.700M20 12.500V14a3.500 3.500 0 0 1-3.500 3.500H4M6.700 20.200 4 17.500l2.700-2.700"/>', one: '<path d="M4 11.500V10a3.500 3.500 0 0 1 3.500-3.500H20M17.300 3.800 20 6.500l-2.700 2.700M20 12.500V14a3.500 3.500 0 0 1-3.500 3.500H4M6.700 20.200 4 17.500l2.700-2.700M11 10.300l1.500-.8V14.600"/>',
  vol: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>',
};
const FLOCK = ['M93 28 q4 -3 7 1 q3 -4 7 -1', 'M77 36 q4 -3 7 1 q3 -4 7 -1', 'M109 36 q4 -3 7 1 q3 -4 7 -1', 'M61 44 q4 -3 7 1 q3 -4 7 -1', 'M125 44 q4 -3 7 1 q3 -4 7 -1', 'M45 52 q4 -3 7 1 q3 -4 7 -1'];
const mmss = (t) => { t = Math.max(0, Math.round(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// which files a piece is made of and when each begins
async function planOf(files, t) {
  const F = files[t.dir] || (files[t.dir] = new ScoreFiles(placed(`data/music/${t.dir}/`))), S = await F.load(), m = S.parts.findIndex((p) => p.id === t.id), p = S.parts[m]; let at = 0;
  const list = p.phrases.map((q, i) => [{ k: 'phrase', m, i }, q[1], q[2], q[3]]).concat([[{ k: 'tail', m }, p.tail[1]]]).map(([e, len, cut, alone]) => { const s = { e, len, cut, at, url: alone || F.entry(e) }; at += len; return s; });
  return { F, S, list, length: at };
}
// where in the second that two files share the new one takes over best (tools/score_joins.py)
let joins = null; const joinsOf = () => joins || (joins = fetch(new URL('data/music/joins.json', document.baseURI)).then((r) => (r.ok ? r.json() : {})).catch(() => { joins = null; return {}; }));
// how loud 29 bands of the music are at this moment (0..1), read from the piece itself: only for the birds over the title
const WAVE = Float32Array.from({ length: 512 }, (_, n) => Math.cos(2 * Math.PI * n / 512)), HANN = WAVE.map((c) => 0.5 - 0.5 * c);
class Ear {
  constructor() { this.v = new Float32Array(30); }
  hear(P, now, get) {
    const s = P && P.list.find((q) => now < q.at + q.len); if (!s) return this.v; if (this.s !== s) { this.s = s; this.b = null; get(s).then((a) => decode(a.slice(0))).then((b) => { if (this.s === s) this.b = b; }).catch(() => {}); }
    if (!this.b) return this.v; const d = this.b.getChannelData(0), o = Math.floor((now - s.at + P.S.pre) * this.b.sampleRate); if (o < 0 || o + 512 > d.length) return this.v;
    for (let k = 1; k < 30; k++) { let c = 0, q = 0; for (let n = 0; n < 512; n++) { const x = d[o + n] * HANN[n]; c += x * WAVE[(k * n) & 511]; q += x * WAVE[(k * n + 128) & 511]; } const db = 20 * Math.log10(Math.hypot(c, q) / 512 + 1e-9), v = Math.min(1, Math.max(0, (db + 100) / 70)); this.v[k] = Math.max(v, this.v[k] * 0.82 + v * 0.18); }
    return this.v;
  }
}

// ---------------------------------------------------------------- the sound: one piece at a time
const TYPE = 'audio/webm; codecs="opus"', MEDIA = typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported && MediaSource.isTypeSupported(TYPE);
// through the media player. A piece is handed over whole, as soon as its files are here, so nothing has to be done while it plays
class Tape {
  constructor(over, trouble, changed) {
    this.over = over; this.trouble = trouble; this.run = 0; this.files = {}; this.at = 0; this.playing = false; this.vol = 0.8; this.sent = new Map(); this.ear = new Ear();
    const a = this.a = new Audio(); a.preload = 'auto';
    // (stopped or started by the phone: a call, headphones pulled out, the lock screen)
    a.addEventListener('pause', () => { if (this.playing && !a.ended && this.P) { this.at = a.currentTime; this.playing = false; changed(); } });
    a.addEventListener('play', () => { if (!this.playing && this.P) { this.playing = true; changed(); } });
    a.addEventListener('ended', () => { if (!this.P) return; this.playing = false; this.at = 0; this.P = null; this.over(); });
    a.addEventListener('timeupdate', () => { if (this.P && this.playing && !this.told && this.P.length - a.currentTime < 75) { this.told = true; if (this.soon) this.soon(); } });
  }
  get length() { return this.P ? this.P.length : 0; }
  get now() { return this.P && this.a.readyState ? this.a.currentTime : this.at; }
  volume(v) { this.vol = v; this.a.volume = v ** 1.6; }
  // the files of a piece, each asked for once; only the piece that plays and the next one are kept
  _bytes(t, P, s) { let m = this.sent.get(t.id); if (!m) this.sent.set(t.id, m = new Map()); let p = m.get(s.url); if (!p) { p = P.F.get(s.url, 'arrayBuffer'); p.catch(() => m.delete(s.url)); m.set(s.url, p); } return p; }
  ready(t) { planOf(this.files, t).then(async (P) => { for (const s of P.list) await this._bytes(t, P, s); }).catch(() => {}); }
  levels() { return this.ear.hear(this.P, this.now, (s) => this._bytes(this.track, this.P, s)); }
  async play(track, from = 0) {
    const a = this.a; this.volume(this.vol);
    if (this.P && this.track === track && this._in(from)) { if (Math.abs(a.currentTime - from) > 0.05) a.currentTime = from; this.playing = true; this._go(); return; }
    const id = ++this.run; this.P = null; this.at = from; this.playing = true; this.told = false; for (const k of [...this.sent.keys()]) if (k !== track.id) this.sent.delete(k);
    const ms = new MediaSource(), was = this.url, open = new Promise((ok) => ms.addEventListener('sourceopen', ok, { once: true })); this.url = URL.createObjectURL(ms); a.src = this.url; if (was) URL.revokeObjectURL(was); this._go();      // (at once, while the tap still counts)
    try {
      const [P, J] = await Promise.all([planOf(this.files, track), joinsOf(), open]); if (id !== this.run) return; this.track = track;
      const L = P.list, first = Math.max(0, L.findIndex((s) => from < s.at + s.len)), b = ms.addSourceBuffer(TYPE), done = () => new Promise((ok) => { if (!b.updating) ok(); else b.addEventListener('updateend', ok, { once: true }); }); ms.duration = P.length; if (from) a.currentTime = from; this.P = P;
      for (let i = first; i < L.length; i++) this._bytes(track, P, L[i]).catch(() => {});
      for (let i = first; i < L.length; i++) {
        const s = L[i], data = await this._bytes(track, P, s); if (id !== this.run) return; await done();
        // both files hold the same music around a join (the very first file, when the piece is taken up in the middle, begins a little early)
        b.appendWindowStart = 0; b.appendWindowEnd = i === L.length - 1 ? P.length : Infinity; b.appendWindowStart = i ? Math.max(0, s.at + (i === first ? -0.06 : (J[track.id] && J[track.id][i - 1] || 0.034) + 0.0002)) : 0; b.timestampOffset = s.at - P.S.pre;
        for (;;) {
          try { b.appendBuffer(data); break; } catch (e) { if (e.name !== 'QuotaExceededError') throw e; }
          await wait(2000); if (id !== this.run) return; if (a.currentTime > 12) { b.remove(0, a.currentTime - 8); await done(); }      // (a phone with little room: what has been heard makes place)
        }
        await done(); if (id !== this.run) return; if (b.error || a.error) throw a.error || new Error('media');
      }
      if (ms.readyState === 'open') ms.endOfStream();
    } catch (e) { if (id === this.run) { this.at = this.now; this.playing = false; this.P = null; a.pause(); this.trouble(); } }
  }
  _in(t) { const r = this.a.buffered; for (let i = 0; i < r.length; i++) if (t >= r.start(i) - 0.05 && t < r.end(i) - 0.3) return true; return false; }
  _go() { const id = this.run, p = this.a.play(); if (p) p.catch((e) => { if (id === this.run && e.name === 'NotAllowedError' && this.playing) { this.at = this.now; this.playing = false; this.trouble('Press play to go on.'); } }); }
  pause() { if (!this.playing) return; this.at = this.now; this.playing = false; if (!this.P) this.run++; this.a.pause(); }
  close() { this.pause(); this.run++; this.P = null; this.track = null; this.sent.clear(); this.a.removeAttribute('src'); this.a.load(); if (this.url) URL.revokeObjectURL(this.url); this.url = null; }
}
// through Web Audio, phrase by phrase
class Deck {
  constructor(over, trouble) { this.over = over; this.trouble = trouble; this.run = 0; this.files = {}; this.at = 0; this.playing = false; this.vol = 0.8; this.ear = new Ear(); }
  ready() {}
  levels() { return this.ear.hear(this.P, this.now, (s) => this.P.F.bytes(s.e)); }
  get now() { return this.base === undefined ? this.at : Math.min(this.length || 0, Math.max(this.at, this.ctx.currentTime - this.base)); }
  _open() {
    if (this.ctx) return; const x = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
    this.out = x.createGain(); this.out.gain.value = this.vol ** 1.6; this.out.connect(x.destination);
  }
  volume(v) { this.vol = v; if (this.out) this.out.gain.setTargetAtTime(v ** 1.6, this.ctx.currentTime, 0.04); }
  _hush() { if (!this.bus) return; const b = this.bus, x = this.ctx, t = x.currentTime; b.gain.cancelScheduledValues(t); b.gain.setTargetAtTime(0, t, 0.05); this.bus = null; const S = this.live; this.live = []; setTimeout(() => { for (const s of S) try { s.stop(); } catch (e) { /* already over */ } b.disconnect(); }, 400); }
  async play(track, from = 0) {
    this._open(); const x = this.ctx, id = ++this.run; this.playing = true; this._hush(); this.base = undefined; this.at = from; if (x.state !== 'running') x.resume().catch(() => {});
    let P; try { P = await planOf(this.files, track); } catch (e) { if (id === this.run) { this.playing = false; this.trouble(); } return; } if (id !== this.run) return;
    if (this.last && this.last !== P.F) { this.last.raw.clear(); this.last.have.clear(); this.last.buf.clear(); } if (this.track !== track) { P.F.raw.clear(); P.F.have.clear(); P.F.buf.clear(); } this.last = P.F; this.track = track; this.P = P; this.length = P.length;
    const bus = this.bus = x.createGain(); bus.connect(this.out); const live = this.live = [], pre = P.S.pre, post = P.S.post; let lost = 0;
    for (let i = Math.max(0, P.list.findIndex((s) => from < s.at + s.len)); i < P.list.length; i++) {
      const s = P.list[i], n = P.list[i + 1]; let b = null; try { b = await P.F.buffer(s.e); } catch (e) { if (++lost > 1) { if (id === this.run) { this.playing = false; this.at = this.now; this.base = undefined; this._hush(); this.trouble(); } return; } }
      if (id !== this.run) return; if (n) P.F.ask(n.e); if (!b) continue;
      // (the first one, or one that came late: the clock is set by when it can really begin)
      const into = Math.max(0, from - s.at), T0 = x.currentTime + 0.12; if (this.base === undefined || this.base + s.at + into - pre < x.currentTime + 0.02) this.base = T0 - s.at - into;
      const T = this.base + s.at, g = x.createGain(), q = x.createBufferSource(), t0 = into ? T + into : T - pre, was = i && P.list[i - 1].cut, end = T + s.len; q.buffer = b; q.connect(g).connect(bus); q.start(t0, into ? into + pre : 0); live.push(q);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(1, t0 + (into || was ? pre : 0.06));
      // from phrase to phrase both files hold the same music, so they change over at once; where the music was cut, they cross
      if (n) { const a = s.cut ? end : end - pre, d = s.cut ? Math.min(0.9, post - 0.06) : 0.06; g.gain.setValueAtTime(1, a); g.gain.linearRampToValueAtTime(0, a + d); q.stop(a + d + 0.05); }
      while (id === this.run && x.currentTime < end - (n ? 20 : 0)) await wait(n ? 400 : 120); if (id !== this.run) return; if (live.length > 4) live.shift();
    }
    this.playing = false; this.at = 0; this.base = undefined; this.over();
  }
  pause() { if (!this.playing) return; this.at = this.now; this.playing = false; this.run++; this._hush(); this.base = undefined; }
  close() { this.pause(); const x = this.ctx; this.ctx = this.out = null; this.P = null; this.track = null; this.files = {}; this.last = null; if (x) setTimeout(() => x.close().catch(() => {}), 500); }
}

// ---------------------------------------------------------------- the page
// o: { map: the map you are on, playing(): the piece now heard in the flight, onOpen, onClose }
export function musicPlayer(o) {
  let i = 0, open = false, shuffle = read('gw-player-shuffle', '') === '1', repeat = read('gw-player-repeat', 'all'), order = [], drag = false, stamp = 0, raf = 0, note = '';
  const deck = new (MEDIA ? Tape : Deck)(() => step(1, true), (why) => { note = why || 'This piece could not be loaded. Check the connection, then press play again.'; paint(); }, () => paint());
  deck.soon = () => { const n = after(); if (n !== null && n !== i) deck.ready(TRACKS[n]); };      // the next piece is fetched before this one ends, so the page never falls silent for long
  deck.volume(Math.min(1, Math.max(0, parseFloat(read('gw-player-vol', '0.8')) || 0)));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const pic = el('img', { class: 'mp-pic', alt: '' }), haze = el('div', { class: 'mp-haze', 'aria-hidden': 'true' }), flock = el('div', { class: 'mp-flock', 'aria-hidden': 'true' }); flock.innerHTML = `<svg viewBox="40 16 110 46">${FLOCK.map((d) => `<path d="${d}"/>`).join('')}</svg>`; const birds = [...flock.querySelectorAll('path')];
  const name = el('h3', { class: 'mp-name' }), place = el('p', { class: 'mp-place' }), say = el('p', { class: 'mp-note', role: 'status' });
  const seek = el('input', { type: 'range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': 'Position in the piece' }), tNow = el('span', {}, '0:00'), tAll = el('span', {}, '');
  const btn = (cls, label, ic, f) => { const b = el('button', { type: 'button', class: 'mp-b ' + cls, 'aria-label': label, title: label, onclick: f }, svg(I[ic])); return b; };
  const bShuf = btn('mp-sm', 'Shuffle', 'shuffle', () => { shuffle = !shuffle; keep('gw-player-shuffle', shuffle ? '1' : ''); order = []; paint(); }), bPrev = btn('', 'Previous piece (P)', 'prev', () => step(-1)), bPlay = btn('mp-play', 'Play (Space)', 'play', () => toggle()), bNext = btn('', 'Next piece (N)', 'next', () => step(1)),
    bRep = btn('mp-sm', 'Repeat', 'repeat', () => { repeat = repeat === 'all' ? 'one' : repeat === 'one' ? 'off' : 'all'; keep('gw-player-repeat', repeat); paint(); });
  const vol = el('input', { type: 'range', min: '0', max: '100', step: '1', value: String(Math.round(deck.vol * 100)), 'aria-label': 'Volume' });
  const fill = (r) => r.style.setProperty('--f', `${100 * (r.value - r.min) / (r.max - r.min)}%`);
  vol.addEventListener('input', () => { deck.volume(vol.value / 100); fill(vol); keep('gw-player-vol', String(vol.value / 100)); });
  seek.addEventListener('input', () => { drag = true; fill(seek); tNow.textContent = mmss(seek.value / 1000 * TRACKS[i].length); });
  seek.addEventListener('change', () => { drag = false; jump(seek.value / 1000 * TRACKS[i].length); });
  const back = el('button', { type: 'button', class: 'mp-back', onclick: () => close() }, '‹ Back to the game');

  const rows = [], list = el('nav', { class: 'mp-list', 'aria-label': 'Playlist' }); let group = null;
  TRACKS.forEach((t, n) => {
    if (!group || group.dataset.of !== t.place) { group = el('ol', { 'data-of': t.place }); list.append(el('h3', {}, t.place), group); }
    const time = el('span', { class: 'mp-t' }, mmss(t.length)), b = el('button', { type: 'button', onclick: () => { if (n === i && deck.playing) toggle(); else choose(n, true); } }, el('span', { class: 'mp-n' }, t.name), time); rows.push(b); group.append(el('li', {}, b));
  });
  const root = el('div', { id: 'player', class: 'hidden', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Music player' }, haze,
    el('header', {}, back, el('h2', {}, 'Music of Gathering Winds')),
    el('div', { class: 'mp-main' },
      el('section', { class: 'mp-now', 'aria-label': 'Now playing' }, el('div', { class: 'mp-art' }, pic), el('div', { class: 'mp-deck' }, flock, name, place,
        el('div', { class: 'mp-seek' }, seek, el('div', { class: 'mp-times' }, tNow, tAll)), el('div', { class: 'mp-row' }, bShuf, bPrev, bPlay, bNext, bRep), el('label', { class: 'mp-vol' }, svg(I.vol), vol), say)), list));
  document.body.append(root);

  function paint() {
    const t = TRACKS[i], on = deck.playing; name.textContent = t.name; place.textContent = t.place; tAll.textContent = mmss(t.length); say.textContent = note; if (pic.dataset.s !== t.still) { pic.dataset.s = t.still; pic.src = `ui/still-${t.still}.webp`; haze.style.backgroundImage = `url("ui/still-${t.still}.webp")`; }
    bPlay.replaceChildren(svg(on ? I.pause : I.play)); { const l = on ? 'Pause (Space)' : 'Play (Space)'; bPlay.setAttribute('aria-label', l); bPlay.title = l; }
    bShuf.setAttribute('aria-pressed', shuffle); bShuf.title = shuffle ? 'Shuffle is on' : 'Shuffle is off'; bRep.setAttribute('aria-pressed', repeat !== 'off'); { const l = { all: 'Repeat: the whole list', one: 'Repeat: this piece', off: 'Repeat: off' }[repeat]; bRep.setAttribute('aria-label', l); bRep.title = l; } bRep.replaceChildren(svg(repeat === 'one' ? I.one : I.repeat));
    rows.forEach((b, n) => { const me = n === i; b.classList.toggle('on', me); if (me) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); root.classList.toggle('playing', on); time(); card();
  }
  // what the phone's lock screen, a headset's buttons and a keyboard's music keys show and do
  const MS = MEDIA && navigator.mediaSession && typeof MediaMetadata !== 'undefined' ? navigator.mediaSession : null; let shown = '';
  function card() {
    if (!MS || !open) return; const t = TRACKS[i]; if (!deck.track && !deck.playing) return;
    if (shown !== t.id) { shown = t.id; MS.metadata = new MediaMetadata({ title: t.name, artist: 'Gathering Winds', album: t.place, artwork: [{ src: new URL(`ui/still-${t.still}.webp`, document.baseURI).href, sizes: '720x308', type: 'image/webp' }] }); }
    MS.playbackState = deck.playing ? 'playing' : 'paused'; try { MS.setPositionState({ duration: t.length, position: Math.min(t.length, Math.max(0, deck.now)), playbackRate: 1 }); } catch (e) { /* not known here */ }
  }
  function keys(on) {
    if (!MS) return; const H = { play: () => { if (!deck.playing) toggle(); }, pause: () => { if (deck.playing) toggle(); }, previoustrack: () => step(-1), nexttrack: () => step(1), seekto: (d) => jump(d.seekTime), seekbackward: (d) => jump(deck.now - (d.seekOffset || 10)), seekforward: (d) => jump(deck.now + (d.seekOffset || 10)) };
    for (const k in H) try { MS.setActionHandler(k, on ? H[k] : null); } catch (e) { /* not known here */ } if (!on) { MS.metadata = null; MS.playbackState = 'none'; shown = ''; }
  }
  function time() { if (drag) return; const t = TRACKS[i], s = deck.now; seek.value = String(Math.round(1000 * s / t.length)); fill(seek); tNow.textContent = mmss(s); seek.setAttribute('aria-valuetext', `${mmss(s)} of ${mmss(t.length)}`); }
  function choose(n, play, from = 0) {
    i = (n + TRACKS.length) % TRACKS.length; note = ''; keep('gw-player-track', TRACKS[i].id); if (play) deck.play(TRACKS[i], from); else { deck.pause(); deck.at = from; } paint();
    const b = rows[i], L = list; if (L.scrollHeight > L.clientHeight + 4) { const y = b.offsetTop - L.offsetTop; if (y < L.scrollTop + 40 || y > L.scrollTop + L.clientHeight - 80) L.scrollTo({ top: y - L.clientHeight / 2, behavior: calm.matches ? 'auto' : 'smooth' }); }
  }
  function toggle() { note = ''; if (deck.playing) deck.pause(); else deck.play(TRACKS[i], deck.at >= TRACKS[i].length - 1 ? 0 : deck.at); paint(); }
  function jump(s) { s = Math.min(TRACKS[i].length - 0.5, Math.max(0, s)); if (deck.playing) deck.play(TRACKS[i], s); else if (deck.P && deck.a) { deck.at = s; deck.a.currentTime = s; } else deck.at = s; time(); card(); }
  // the piece that would come next by itself (null: none, or not decided yet)
  function after() { if (repeat === 'one') return i; if (shuffle) { const k = order.indexOf(i) + 1; return order.length === TRACKS.length && k < order.length ? order[k] : null; } return i + 1 < TRACKS.length ? i + 1 : repeat === 'off' ? null : 0; }
  // by: 1 on, -1 back; `self`: the piece came to its own end
  function step(by, self) {
    if (self && repeat === 'one') { choose(i, true); return; } const play = self || deck.playing; if (by < 0 && deck.now > 4) { jump(0); return; }
    if (shuffle) {      // every piece once, in a new order each time round
      if (order.length !== TRACKS.length) { order = TRACKS.map((_, n) => n).filter((n) => n !== i); for (let a = order.length - 1; a > 0; a--) { const b = Math.floor(Math.random() * (a + 1)); [order[a], order[b]] = [order[b], order[a]]; } order.unshift(i); }
      const k = order.indexOf(i) + by; if (k >= order.length) { if (self && repeat === 'off') { choose(order[0], false); return; } order = []; step(1); return; } choose(order[Math.max(0, k)], play); return;
    }
    choose(i + by, play && !(self && repeat === 'off' && i === TRACKS.length - 1));
  }
  // the little flock over the title rides on the music: low sounds lift the birds behind, high ones the bird in front
  const lift = new Float32Array(6);
  function tick(ts) {
    if (!open) return; raf = requestAnimationFrame(tick); if (ts - stamp > 200) { stamp = ts; if (deck.playing) time(); } if (calm.matches) return;
    const bins = deck.playing ? deck.levels() : null, B = [[14, 30], [8, 14], [8, 14], [4, 8], [4, 8], [1, 4]];
    birds.forEach((p, n) => { let v = 0; if (bins) { const [a, b] = B[n]; for (let k = a; k < b; k++) v += bins[k]; v /= b - a; } lift[n] += (v - lift[n]) * 0.12; const y = -lift[n] * 9 + Math.sin(ts / 1700 + n * 1.3) * 0.8, f = 1 + Math.sin(ts / (deck.playing ? 210 : 420) + n * 1.9) * (0.12 + lift[n] * 0.5); p.style.transform = `translateY(${y.toFixed(2)}px) scaleY(${f.toFixed(3)})`; });
  }
  function show() {
    if (open) return; open = true; o.onOpen(); keys(true); const heard = o.playing && o.playing(), was = heard || read('gw-player-track', ''); let n = TRACKS.findIndex((t) => t.id === was); if (n < 0) n = Math.max(0, TRACKS.findIndex((t) => t.dir === o.map));
    root.classList.remove('hidden'); document.body.classList.add('in-player'); fill(vol); choose(n, false); raf = requestAnimationFrame(tick); setTimeout(() => bPlay.focus({ preventScroll: true }), 40);
  }
  function close() { if (!open) return; open = false; cancelAnimationFrame(raf); deck.close(); keys(false); root.classList.add('hidden'); document.body.classList.remove('in-player'); o.onClose(); }
  // while it is open the keys belong to it, not to the birds
  addEventListener('keydown', (e) => {
    if (!open) return; e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey || e.altKey) return; const range = e.target && e.target.type === 'range', onBtn = e.target && e.target.closest && e.target.closest('button');
    if (e.code === 'Escape') { e.preventDefault(); close(); }
    else if (e.code === 'Space' && !(onBtn && onBtn !== bPlay && onBtn.closest('header, .mp-row'))) { e.preventDefault(); if (!e.repeat) toggle(); }
    else if (e.code === 'KeyN') step(1); else if (e.code === 'KeyP') step(-1);
    else if (!range && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) { e.preventDefault(); jump(deck.now + (e.code === 'ArrowRight' ? 10 : -10)); }
    else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { const k = rows.indexOf(document.activeElement); if (k >= 0) { e.preventDefault(); rows[Math.min(rows.length - 1, Math.max(0, k + (e.code === 'ArrowDown' ? 1 : -1)))].focus(); } }
    else if (e.code === 'Tab') { const F = [...root.querySelectorAll('button, input')], a = document.activeElement, z = F.length - 1; if (e.shiftKey ? a === F[0] : a === F[z]) { e.preventDefault(); F[e.shiftKey ? z : 0].focus(); } }
  }, true);
  addEventListener('keyup', (e) => { if (open) { e.stopImmediatePropagation(); if (e.code === 'Space' && e.target && e.target.closest && e.target.closest('.mp-list, .mp-play')) e.preventDefault(); } }, true);
  return { open: show, close, isOpen: () => open, deck, get track() { return TRACKS[i]; } };
}
