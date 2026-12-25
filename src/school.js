// First Flight: a short round over Lake Thun that shows the controls one at a time. Every step waits until you have done it,
// speaks of the controls you are using (keys and mouse, thumbs, or a game controller), and can be passed over.
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const K = (...k) => k.map((q) => `<kbd>${q}</kbd>`).join(' ');

export class School {
  // g: { input, flock, rig, game, mode(), key(action), calls: {open, used}, bigMap, near(), mapSeen(), ending, leave(), views }
  constructor(g) {
    this.g = g; const r = this.root = el('div', ''); r.id = 'school'; r.setAttribute('role', 'status'); r.innerHTML = '<div class="dots"></div><h2></h2><p></p><div class="row"><button class="link all" type="button">Skip the tutorial</button><i class="ring"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle class="v" cx="12" cy="12" r="9"/><path d="M8 12.4l2.8 2.8L16.4 9.4"/></svg></i><button class="link one" type="button">Next ›</button></div>';
    document.body.appendChild(r); [this.dots, this.h, this.p] = [r.querySelector('.dots'), r.querySelector('h2'), r.querySelector('p')]; this.ring = r.querySelector('.v'); this.ok = r.querySelector('.ring');
    r.querySelector('.one').addEventListener('click', () => this._next()); r.querySelector('.all').addEventListener('click', () => g.leave());
    this.steps = this._steps(); this.dots.innerHTML = this.steps.map(() => '<i></i>').join(''); this.i = -1; this.on = false;
  }
  _steps() {
    const g = this.g, I = g.input, m = (keys, touch, pad) => () => ({ keys, touch, pad })[g.mode()], held = (f, secs) => (dt, s) => { s.v = (s.v || 0) + (f() ? dt / secs : 0); return s.v; }, k = (a) => g.key(a);
    return [
      { t: 'Welcome', d: () => `You lead a flock of birds on the wind. This short round over Lake Thun shows you how. ${m('', 'Your thumbs are all you need.', 'Your controller is ready.')() || ''}`, f: (dt, s) => (s.v = (s.v || 0) + dt / 6) },
      { t: 'Turn', d: m(`Hold ${K('←')} and then ${K('→')}, or ${K('A')} and ${K('D')}`, 'Push the stick to one side, and then to the other', 'Push the left stick to one side, and then to the other'), f: (dt, s) => { if (I.turn < -0.3) s.l = (s.l || 0) + dt; if (I.turn > 0.3) s.r = (s.r || 0) + dt; return Math.min(1, (s.l || 0) / 0.8) / 2 + Math.min(1, (s.r || 0) / 0.8) / 2; } },
      { t: 'Climb', d: () => m(`Hold ${k('up')}, or turn the mouse wheel up`, g.stick() ? 'Push the stick up' : 'Hold ▲', 'Push the left stick up, or hold the right trigger')(), f: held(() => I.pitch > 0.25, 1.6) },
      { t: 'Dive', d: () => m(`Hold ${k('down')}. A dive makes you faster`, g.stick() ? 'Pull the stick down. A dive makes you faster' : 'Hold ▼. A dive makes you faster', 'Pull the left stick down. A dive makes you faster')(), f: held(() => I.pitch < -0.25, 1.4) },
      { t: 'Boost', d: () => m(`Hold ${k('boost')} to beat your wings hard. Your strength runs out and comes back while you glide`, 'Hold » to beat your wings hard. The ring shows the strength you have left', 'Hold A to beat your wings hard. Your strength comes back while you glide')(), f: held(() => I.boost, 1.6) },
      { t: 'Call the flock', d: m('Press and hold the mouse button on the water or the land: the birds fly to that place', 'Touch the picture anywhere and drag: the birds follow your finger', null), f: held(() => I.calling, 1.4) },
      { t: 'Let go', d: () => 'Now take your hands off. The rivers of air carry you along the way, and lift you over the land', f: (dt, s) => { s.v = I.calling || Math.abs(I.turn) > 0.05 || Math.abs(I.pitch) > 0.05 || I.boost ? 0 : (s.v || 0) + dt / 4.5; return s.v; } },
      { t: 'Gather a bird', d: () => 'A lone bird is flying ahead: the light ring on the radar. Come close to it and it will join you', begin: (s) => { s.n = g.flock.gathered; g.bring(); }, f: (dt, s) => { s.v = (s.v || 0) + dt; if (s.v > 14 && !s.again) { s.again = true; g.bring(150); } return g.flock.gathered > s.n ? 1 : 0; } },
      { t: 'Look around', d: m(`Press ${K('C')}, or the button at the top left, to change the camera: behind the birds, above them, or through their eyes`, 'Tap the button at the top left to change the camera: behind the birds, above them, or through their eyes', 'Press Y to change the camera: behind the birds, above them, or through their eyes'), begin: (s) => { s.n = g.rig.view; }, f: (dt, s) => { if (g.rig.view !== s.n) s.v = (s.v || 0) + dt / 2.5; return s.v || 0; } },
      { t: 'Map', d: m(`Press ${K('M')} for the map, and again to close it. The radar shows the way, the birds and what is near`, 'Tap the radar for the map, and tap Close. The radar shows the way, the birds and what is near', 'Press View for the map, and again to close it. The radar shows the way, the birds and what is near'), begin: (s) => { s.n = g.mapSeen(); }, f: (dt, s) => (g.mapSeen() > s.n && !g.bigMap.open ? 1 : 0) },
      { t: 'Call something', d: m(`Press ${K('Q')} to see what can cross your way here, and choose. Every stage has its own`, 'Tap ✦ to see what can cross your way here, and choose. Every stage has its own', 'Press X to see what can cross your way here, and choose with the cross. Every stage has its own'), begin: (s) => { s.n = g.called(); }, f: (dt, s) => (g.called() > s.n ? 1 : 0) },
      { t: 'Make it yours', d: m(`${K('P')} pauses. In Settings (${K('O')}) you choose your bird, the hour, the weather, the sound and the controls`, '❚❚ pauses. In Settings you choose your bird, the hour, the weather, the sound and the controls', 'Menu pauses. In Settings you choose your bird, the hour, the weather, the sound and the controls'), f: (dt, s) => { s.v = (s.v || 0) + dt / 9; if (g.game.pauses > (s.n ??= g.game.pauses)) return 1; return s.v; } },
      { t: 'Warm air', d: () => 'Over sunny land warm air rises in slow turning columns. Follow the wind inland and into the next one: it lifts you, free of effort', begin: (s) => { s.n = g.flock.thermalsRidden; }, f: (dt, s) => { s.v = (s.v || 0) + dt; return g.flock.thermalsRidden > s.n || g.flock.anchor.lift > 0.4 || s.v > 70 ? 1 : 0; } },
      { t: 'You are ready', d: () => 'Follow the wind to Spiez Castle on the shore. The journey begins there', f: (dt, s) => (s.v = (s.v || 0) + dt / 9) },
    ];
  }
  start() { this.on = true; this.i = -1; this.done = false; this._next(); }
  stop() { this.on = false; this.root.classList.remove('show'); }
  get finished() { return !this.on || this.i >= this.steps.length - 1; }
  _next() {
    clearTimeout(this._t); this.i++; const s = this.steps[this.i]; if (!s) { this.stop(); this.done = true; return; } if (s.d() === null) { this._next(); return; }
    this.s = {}; this.wait = false; if (s.begin) s.begin(this.s); this.txt = ''; this.ok.classList.remove('ok'); this.root.classList.add('show'); this.root.classList.remove('in'); void this.root.offsetWidth; this.root.classList.add('in');
    [...this.dots.children].forEach((d, i) => d.classList.toggle('on', i <= this.i)); this.h.textContent = s.t; this.update(0);
  }
  update(dt) {
    if (!this.on) return; const s = this.steps[this.i]; if (!s) return; const d = s.d(); if (d === null) { this._next(); return; } if (d !== this.txt) { this.txt = d; this.p.innerHTML = d; } if (this.wait) return;
    const v = Math.max(0, Math.min(1, s.f(dt, this.s) || 0)); this.ring.style.strokeDashoffset = (56.6 * (1 - v)).toFixed(1);
    if (v >= 1) { this.wait = true; this.ok.classList.add('ok'); this.g.good && this.i > 0 && this.g.good(); this._t = setTimeout(() => this._next(), this.i === this.steps.length - 1 ? 1500 : 1100); }
  }
}
