// How a stage ends. The flock circles over the place it was flying to, the light and the weather turn to their best hour, and
// the camera leaves the birds' tail for a small film of the arrival. Then a card with how the flight went, and a button that
// takes you on to the next stage when you are ready. After the last stage: the end titles, over the village, with their own music.
import * as THREE from 'three';
import { CHAPTER, GOAL, groundAt, height } from './world.js';
import { BIG_OK, placed } from './chapter.js';
import { festival, christmas } from './festival.js';
import { LANDMARKS } from './places.js';
import { halfSpanOf } from './birds.js';
import { ScoreFiles } from './score-files.js';
import { TIMES } from './sky.js';

const V3 = THREE.Vector3, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mark = (n) => LANDMARKS.find((l) => l.name === n) || GOAL;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
export const ORDER = ['school', 'kander', 'crater', 'normandy', 'wonders', 'lapland', ...(BIG_OK ? ['hongkong'] : [])];

// per stage: the line under the name, what the camera shows with the birds, the hour and weather it turns to, when the card comes, the shots
const STAGE = {
  school: { line: 'Now you know the winds. The journey begins at a lake high in the mountains.', focus: () => GOAL, up: 40, weather: null, card: 9, shots: ['glide', 'reveal', 'crane', 'flyby'] },
  kander: { line: 'Evening over the water, and the whole valley behind you', focus: () => mark('Niesen'), up: 60, tod: 0.487, secs: 15, weather: 'clear', card: 15, shots: ['glide', 'sun', 'reveal', 'top', 'flyby', 'crane'] },
  crater: { line: 'From here you can see all the way back', focus: () => mark('Crater Lake'), up: 120, tod: 0.545, secs: 14, then: 0.578, thenSecs: 45, weather: 'clear', stars: true, card: 16, shots: ['glide', 'reveal', 'sun', 'flyby', 'sky', 'orbit'] },
  normandy: { line: 'The storm passes. In remembrance of everyone who was there.', focus: () => GOAL, up: 45, tod: 1.013, secs: 26, weather: 'clouds', back: true, card: 18, shots: ['glide', 'crane', 'sun', 'reveal', 'top', 'orbit'] },
  wonders: { line: 'They have all come', card: 24, shots: null },
  lapland: { line: christmas() ? 'Home for Christmas' : 'Home, under the northern lights', card: BIG_OK ? 46 : 0, shots: null },
  hongkong: { line: festival() === 'newyear' ? 'Happy New Year! The harbour lights up for you' : festival() === 'lunar' ? 'Happy Lunar New Year! The harbour lights up for you' : 'The harbour lights up for you', focus: () => ({ x: 700, z: -1235 }), up: 105, card: 0, shots: null },
};
// the end titles' camera: [shot, seconds]
const TITLES = [['crane', 17], ['sky', 15], ['orbit', 15], ['village', 17], ['flyby', 9], ['reveal', 16], ['top', 14], ['low', 15], ['sun', 13], ['crane', 18], ['orbit', 14], ['village', 16], ['sky', 16]];

// and when they are only being played again from Settings > Credits, over whatever land the birds are flying
const AGAIN = [['orbit', 16], ['reveal', 16], ['sky', 14], ['crane', 17], ['flyby', 9], ['top', 13], ['sun', 14], ['glide', 14]];

export class Ending {
  // g: what it needs of the game (main.js)
  constructor(g) {
    this.g = g; this.on = false; this.S = STAGE[CHAPTER]; this.next = ORDER[ORDER.indexOf(CHAPTER) + 1] || null; this.cam = new V3(); this.look = new V3(); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion();
    this.root = el('div', '', '<i class="bar"></i><i class="bar"></i><div class="cut"></div><div class="cap"><h2></h2><p></p></div>'); this.root.id = 'ending'; document.body.appendChild(this.root);
    this.cap = this.root.querySelector('.cap'); this.cap.querySelector('h2').textContent = GOAL.name; this.cap.querySelector('p').textContent = this.S.line; this.cut = this.root.querySelector('.cut');
    const roll = this.roll = el('div', 'roll'); roll.setAttribute('aria-label', 'End titles'); this.root.appendChild(roll); this.skip = el('button', 'skip', 'Skip the credits'); this.root.appendChild(this.skip); this.skip.addEventListener('click', () => this._rolled());
    // a small button that stays when you choose to fly on here
    this.go = el('button', 'go-next'); this.go.id = 'go-next'; this.go.textContent = this.next ? 'Next stage ›' : 'End credits ›'; document.body.appendChild(this.go); this.go.addEventListener('click', () => { if (this.next) this.leave(this.next); else { this.g.game.free = false; this.start(true); } });
    addEventListener('wheel', (e) => { if (this.credits) this.shift = (this.shift || 0) + e.deltaY * 0.6; }, { passive: true });
    addEventListener('keydown', (e) => { if (this.credits && e.code === 'Escape') { e.stopImmediatePropagation(); this._rolled(); } else if (this.again && e.code !== 'KeyV') e.stopImmediatePropagation(); }, true);
  }

  // only the credits, once more (Settings > Credits); then `after`, which puts everything back as it was
  replay(after) { const go = this.go.classList.contains('show'); this.again = () => { if (go) this.go.classList.add('show'); after(); }; this.start(true); this.skip.textContent = 'Close the credits'; this._titles(); }
  start(titles) {
    const g = this.g, sky = g.sky; this.on = true; this.t = 0; this.card = false; this.credits = false; this.shot = null; this.n = 0; this.done = false; this.blend = titles ? 1 : 0; this.from = null; this.straight = !!titles;
    this.result = g.stats(); document.body.classList.add('ending'); this.go.classList.remove('show'); this.root.classList.add('on'); this.root.classList.remove('titles');
    if (!this.saved) this.saved = { time: sky.timeMode, weather: sky.weatherMode }; const S = this.S;
    if (S.tod !== undefined) { let a = sky.tod; const b = S.tod; if (b > 1 && a < 0.4) a += 1; this.tod = [a, b]; sky.timeMode = 'held'; if (S.weather && sky.to !== S.weather) { sky.weatherMode = S.weather; sky.setWeather(S.weather); } }
    if (!this.again) this._warm();
  }
  // back to flying (a new flight, or free over this place)
  stop() {
    const sky = this.g.sky; this.on = false; this.credits = false; document.body.classList.remove('ending', 'titles'); this.root.classList.remove('on', 'titles'); this.cap.classList.remove('show'); this.go.classList.remove('show'); if (this.music) this.music.stop();
    if (this.saved) { sky.timeMode = this.saved.time; sky.setWeatherMode(this.saved.weather || 'auto', true); this.saved = null; } this.tod = null;
  }
  // (over Normandy the night and the storm close in again, and the battle goes on as before)
  free() { const s = this.saved, sky = this.g.sky; this.saved = null; this.stop(); if (this.S.back && s) { sky.setWeatherMode(s.weather || 'auto'); this.back = { t: 0, a: sky.tod > 0.5 ? sky.tod - 1 : sky.tod, b: (TIMES[s.time] ?? 0.72) - 1, mode: s.time }; } else this.saved = s; this.go.classList.add('show'); }

  // ---------------------------------------------------------------- the shots: each sets this.cam and this.look for u = 0..1
  _shot(name, secs) { const A = this.g.flock.anchor; if (this.again) { const x = A.pos.x + Math.sin(A.heading) * 320, z = A.pos.z - Math.cos(A.heading) * 320; this._g = new V3(x, Math.max(groundAt(x, z) + 40, A.pos.y - 60), z); } this.shot = { name, secs, t: 0, a: Math.random() * 6.283, s: Math.random() < 0.5 ? 1 : -1 }; const h = A.heading; this.shot.p = new V3(A.pos.x, A.pos.y, A.pos.z); this.shot.h = h; const f = this._focus(); this.shot.b = Math.atan2(A.pos.z - f.z, A.pos.x - f.x); }
  _focus() { if (this.again) return this._g; const L = this.g.lapland, S = this.S; if (L) return this._f || (this._f = new V3(L.village.x, L.village.y + 26, L.village.z)); if (!this._f) { const q = S.focus ? S.focus() : GOAL; this._f = new V3(q.x, groundAt(q.x, q.z) + (S.up || 40), q.z); } return this._f; }
  _pose() {
    const s = this.shot, A = this.g.flock.anchor, P = A.pos, z = clamp(halfSpanOf(this.g.flock.spec) / 8.8, 0.45, 1), u = s.t / s.secs, e = ease(u), c = this.cam, l = this.look, F = this._focus(), hx = Math.sin(A.heading), hz = -Math.cos(A.heading), sun = this.g.uniforms.uSunDir.value, tall = this.g.camera.aspect < 1 ? 1.35 : 1, k = z * tall;
    switch (s.name) {
      case 'glide': case 'orbit': { const a = s.name === 'glide' ? Math.atan2(-hz, -hx) + s.s * (0.5 + 1.3 * e) : s.a + s.s * u * 1.1, d = lerp(150, 95, e) * k; c.set(P.x + Math.cos(a) * d, P.y + lerp(46, 6, e) * k, P.z + Math.sin(a) * d); l.set(P.x + hx * 14, P.y - 3, P.z + hz * 14); break; }
      case 'sun': { const n = Math.hypot(sun.x, sun.z) || 1, sx = sun.x / n, sz = sun.z / n, d = lerp(120, 170, u) * k, w = (u - 0.5) * 50 * s.s; c.set(P.x - sx * d - sz * w, P.y - 10 * k, P.z - sz * d + sx * w); l.set(P.x + sx * 60, P.y + 16 + sun.y * 40, P.z + sz * 60); break; }
      case 'reveal': { const dx = P.x - F.x, dz = P.z - F.z, n = Math.hypot(dx, dz) || 1, d = lerp(110, 230, e) * k, w = lerp(-46, 46, u) * s.s; c.set(P.x + dx / n * d - dz / n * w, P.y + lerp(14, 58, e) * k, P.z + dz / n * d + dx / n * w); l.copy(F).sub(c).normalize().multiplyScalar(300).add(c); l.lerp(P, 0.35); break; }
      case 'top': { const a = s.a + u * 0.5 * s.s; c.set(P.x + Math.cos(a) * 18, P.y + lerp(130, 230, e) * k, P.z + Math.sin(a) * 18); l.copy(P); break; }
      case 'flyby': { if (!s.at) { const v = Math.max(18, A.speed) * s.secs * 0.52, q = s.h + (A.turnRate || 0) * s.secs * 0.26; s.at = new V3(P.x + Math.sin(q) * v + Math.cos(q) * 13 * s.s, P.y - 7, P.z - Math.cos(q) * v + Math.sin(q) * 13 * s.s); } c.copy(s.at); l.copy(P); break; }
      case 'sky': { const a = s.a + u * 0.35 * s.s, d = 62 * k; c.set(P.x + Math.cos(a) * d, P.y - lerp(22, 30, u) * k, P.z + Math.sin(a) * d); l.set(P.x, P.y + lerp(16, 34, e) * k, P.z); break; }
      case 'crane': { const a = s.b + s.s * lerp(-0.45, 0.45, u), d = lerp(430, 250, e); c.set(F.x + Math.cos(a) * d, F.y + lerp(150, 34, e), F.z + Math.sin(a) * d); l.set(F.x, F.y + lerp(0, 22, e), F.z); break; }
      case 'village': { const a = s.b + 1.6 + s.s * u * 0.7; c.set(F.x + Math.cos(a) * 190, F.y + lerp(18, 60, e), F.z + Math.sin(a) * 190); l.set(F.x, F.y + 14, F.z); break; }
      default: { const a = s.b + 2.6 + s.s * u * 0.4, d = 330; c.set(F.x + Math.cos(a) * d, F.y + 8, F.z + Math.sin(a) * d); l.set(F.x, F.y + 60, F.z); }          // low over the snow, the sky above the roofs
    }
    const g = groundAt(c.x, c.z) + (s.name === 'village' || s.name === 'low' ? 13 : 9); if (c.y < g) c.y = g; if (this.g.wonders) this.g.wonders.pushOut(c, 12);
  }

  // after the flight camera has been set for this frame
  update(dt) {
    if (this.back) { const b = this.back, sky = this.g.sky; b.t += dt; if (this.on) { sky.timeMode = b.mode; this.back = null; } else { sky.tod = (lerp(b.a, b.b, ease(b.t / 16)) + 1) % 1; if (b.t > 16) { sky.setTime(b.mode); this.back = null; } } }
    if (!this.on) return; const g = this.g, S = this.S, camera = g.camera, sky = g.sky; this.t += dt; const t = this.t;
    if (!this.straight) this.cap.classList.toggle('show', !this.credits && t > 1.6 && t < (S.card ? Math.min(11, S.card - 1.5) : 9)); 
    // the light: the hours run on, as in a film, to the best one
    if (this.tod) { const [a, b] = this.tod; let v = lerp(a, b, ease(t / S.secs)); if (S.then && t > S.secs) v = lerp(b, S.then, ease((t - S.secs) / S.thenSecs)); sky.tod = v % 1; sky.fade = Math.min(1, sky.fade + dt / 9); if (S.stars && t > S.secs + 6 && !this.met) { this.met = true; sky.meteorShower(camera, 60); } }
    const list = this.credits ? (this.again ? AGAIN : TITLES) : S.shots && S.shots.map((n) => [n, n === 'flyby' ? 8 : 10.5]);
    if (list && !window.__camOverride) {
      if (!this.shot || this.shot.t >= this.shot.secs) { const q = list[this.n++ % list.length], first = !this.shot; this._shot(q[0], q[1]); if (!first) { this.cut.classList.add('dark'); clearTimeout(this._c); this._c = setTimeout(() => this.cut.classList.remove('dark'), 60); } }
      const s = this.shot; s.t += dt; if (s.secs - s.t < 0.45) this.cut.classList.add('dark'); this._pose(); this.blend = Math.min(1, this.blend + dt / 2.8); const k = ease(this.blend);
      camera.position.lerp(this.cam, k); this._m.lookAt(camera.position, this.look, UP); this._q.setFromRotationMatrix(this._m); camera.quaternion.slerp(this._q, k); camera.updateMatrixWorld();
    }
    if (S.card && t > S.card && !this.card && !this.credits) this._card();
    // the last stage: when its music has died away, the end titles
    if (!S.card && !this.credits && !this.done) { const m = g.audio.music, quiet = !g.audio.ctx || g.audio.muted || !m || m.alt || m.done; if (this.straight || (t > 42 && quiet) || t > 95) this._titles(); }
    if (this.credits) this._scroll(dt);
  }
  // the card: how it went, and where to next
  _card(end) {
    const g = this.g, r = this.result; this.card = true; const s = document.getElementById('summary'), n = this.next && g.maps.find((m) => m.id === this.next);
    document.getElementById('s-title').textContent = end ? 'The end' : CHAPTER === 'school' ? 'Ready for the journey' : `${GOAL.name} reached`; document.getElementById('s-birds').textContent = r.birds; document.getElementById('s-thermals').textContent = r.thermals; document.getElementById('s-lost').textContent = r.lost; document.getElementById('s-time').textContent = r.time;
    const b = document.getElementById('next-stage'); b.innerHTML = n ? `<span>Next stage</span><b>${n.name}</b>` : '<span>Begin again</span><b>From the first stage</b>'; b.onclick = () => this.leave(n ? n.id : 'kander'); s.classList.remove('hidden'); g.game.mode = 'summary'; setTimeout(() => b.focus({ preventScroll: true }), 50);
  }
  leave(id) { this.cut.classList.add('dark', 'slow'); this.root.classList.add('on'); this.g.quiet(); setTimeout(() => this.g.goTo(id), 900); }
  // the next stage's big files start coming now, so that it is quick to open
  async _warm() {
    if (this.warmed) return; this.warmed = true;
    if (!this.next) { this.music = this.music || new TitleMusic(this.g.audio); this.music.fetchAll(); for (const id of ORDER) { const p = new Image(); p.src = `ui/still-${id}.webp`; p.decode().catch(() => {}); (this.stills || (this.stills = [])).push(p); } return; }
    const base = placed(`data/${this.next}/`), get = (u) => fetch(new URL(u, document.baseURI), { priority: 'low' }).then((r) => (r.ok ? r : null)).catch(() => null);
    const drain = async (u) => { const r = await get(u); if (r) await r.arrayBuffer().catch(() => 0); };
    try {
      const F = new ScoreFiles(`data/music/${this.next}/`), s = await F.load().catch(() => null); if (s) for (const p of s.parts[0].phrases.slice(0, 2)) await drain(p[0][0] === '/' ? p[0] : F.dir + p[0]);
      const r = await get(base + 'blobs.json'), b = r ? await r.json() : {}; for (const f of ['meta.json', 'terrain.png', 'tiles_bundle.json']) await drain(b[f] || base + f); for (const f of ['tiles_pack_0.jpg', 'tiles_pack_1.jpg']) await drain(b[f] || base + f);
    } catch (e) { /* it will load as usual */ }
  }

  // ---------------------------------------------------------------- the end titles
  _titles() {
    const g = this.g; this.credits = true; this.straight = false; this.shot = null; this.n = 0; this.y = null; this.shift = 0; this.ct = 0; this.roll.innerHTML = g.titles({ ...this.result, flown: g.game.t > 4 }); document.body.classList.add('titles'); this.root.classList.add('titles'); document.getElementById('summary').classList.add('hidden'); g.game.mode = this.again ? 'title' : 'summary';
    if (!this.music) this.music = new TitleMusic(g.audio); this.music.start(); { const m = g.audio.music; if (m) { m.setLevel(0.0001, 2.5); setTimeout(() => { if (this.credits) m.stop(); }, 3000); } }      // never two pieces at once
  }
  _scroll(dt) {
    const x = this.g.audio.ctx, m = x && x.state === 'running' && this.music.at !== undefined ? x.currentTime - this.music.at - this.ct : 0; this.ct += dt * clamp(1 + m * 0.12, 0.35, 2); const H = innerHeight, last = this.roll.querySelector('.fin'), long = this.music.length || 237, stop = last ? last.offsetTop + last.offsetHeight / 2 - H / 2 : this.roll.offsetHeight, run = long - 16;
    // (tied to the music: the last line comes to rest as it dies away)
    const y = Math.min(stop, lerp(-H * 0.92, stop, clamp(this.ct / run, 0, 1)) + (this.shift || 0)); this.roll.style.transform = `translate3d(-50%, ${(-y).toFixed(2)}px, 0)`; if (this.ct > long + 2) this._rolled();
    this.party = (this.music.party = this.ct > long * 0.6 && this.ct < long * 0.84);
  }
  _rolled() { if (!this.credits) return; this.credits = false; this.done = true; this.party = false; this.shot = null; if (this.music) this.music.stop(); document.body.classList.remove('titles'); this.root.classList.remove('titles');
    if (this.again) { const f = this.again; this.again = null; this.done = false; this.skip.textContent = 'Skip the credits'; this.stop(); f(); return; }
    this._card(!this.next); this.g.unhush(); }
}
const UP = new V3(0, 1, 0);

// the titles' music: one piece, straight through, its phrases laid end to end
class TitleMusic {
  constructor(audio) { this.a = audio; this.f = new ScoreFiles('data/music/credits/'); this.f.load().then((s) => { const p = s.parts[0]; this.length = p.phrases.reduce((t, x) => t + x[1], 0) + p.tail[1]; }).catch(() => {}); this.run = 0; }
  // every phrase is brought in while the birds are still circling, one after the other
  async fetchAll() { if (this.all) return; this.all = true; try { const p = (await this.f.load()).parts[0]; for (let i = 0; i < p.phrases.length; i++) await this.f.bytes({ k: 'phrase', m: 0, i }); await this.f.bytes({ k: 'tail', m: 0 }); } catch (e) { this.all = false; } }
  async start() {
    const a = this.a, x = a.ctx; if (!x || a.muted) return; const id = ++this.run; this.at = undefined; const S = await this.f.load().catch(() => null); if (!S || id !== this.run) return; const p = S.parts[0], list = p.phrases.map((q, i) => [{ k: 'phrase', m: 0, i }, q[1]]).concat([[{ k: 'tail', m: 0 }, p.tail[1]]]);
    this.out = x.createGain(); this.out.gain.value = 0; this.out.connect(a.master); this.level(); let T = null; this.fetchAll();
    await Promise.all(list.slice(0, 3).map((q) => this.f.buffer(q[0]).catch(() => null))); if (id !== this.run) return;      // three phrases in hand before the first note
    for (let i = 0; i < list.length; i++) {
      const b = await this.f.buffer(list[i][0]).catch(() => null); if (id !== this.run) return; if (list[i + 1]) this.f.ask(list[i + 1][0]); if (!b) { if (T !== null) T += list[i][1]; continue; } if (T === null || T < x.currentTime + 0.15) T = x.currentTime + 0.25; if (this.at === undefined) this.at = T;
      const s = x.createBufferSource(), g = x.createGain(); s.buffer = b; s.connect(g).connect(this.out); const t0 = T - S.pre, t1 = T + list[i][1] - S.pre; s.start(t0); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(1, t0 + 0.06); if (i < list.length - 1) { g.gain.setValueAtTime(1, t1); g.gain.linearRampToValueAtTime(0, t1 + 0.06); s.stop(t1 + 0.1); } T += list[i][1];
      while (id === this.run && x.currentTime < T - 26) await new Promise((ok) => setTimeout(ok, 400)); if (id !== this.run) return;
    }
  }
  level() { if (this.out) this.out.gain.setTargetAtTime(0.5 * this.a.vol.music, this.a.ctx.currentTime, 0.2); }
  stop() { this.run++; if (this.out) { const o = this.out, x = this.a.ctx; o.gain.cancelScheduledValues(x.currentTime); o.gain.setTargetAtTime(0, x.currentTime, 0.5); setTimeout(() => o.disconnect(), 3000); this.out = null; } }
}
