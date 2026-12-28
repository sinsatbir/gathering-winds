// Where the on-screen controls and the radar sit, and how big they are, when the player has moved them. The editor (Settings › Controls ›
// Move and resize) puts a frame round each one over the picture: drag the frame to move it, pull a corner to resize it, like a window.
// Upright and sideways screens keep their own places, and so do the two touch layouts. Each place is [from right?, x, from bottom?, y, size]
// in pixels, measured from the nearer edges, so a control stays by its corner when the browser's bars come and go.
import { controls } from './controls.js';

const ITEMS = [['stick', 'stick', 'Thumb stick'], ['up', 'alt-up', 'Climb', 0.345], ['boost', 'boost', 'Boost', 0.333], ['down', 'alt-down', 'Dive', 0.345], ['call', 'call-btn', 'Call something'],
  ['radar', 'radar', 'Radar'], ['pause', 'pause-btn', 'Pause', 0.325], ['cam', 'cam-btn', 'Camera view']].map(([id, dom, name, font]) => ({ id, name, font, el: document.getElementById(dom) }));
const BY = Object.fromEntries(ITEMS.map((i) => [i.id, i])), ALT = ['up', 'boost', 'down'], THUMB = ['stick', 'call', ...ALT], MIN = 34, MARGIN = 4;
const hud = document.getElementById('hud'), alt = document.getElementById('alt'), clone = (o) => JSON.parse(JSON.stringify(o || {}));
const PROPS = ['position', 'left', 'right', 'top', 'bottom', 'width', 'height', 'fontSize', 'margin', 'flexDirection'], wipe = (e) => { for (const p of PROPS) e.style[p] = ''; };

// ---- ready-made layouts. Each place is [edge, x, top or bottom, y, size]: h the hand that has the buttons, o the other one, c the middle, l the left;
// in pixels from the safe edges of the screen. `css`: the style sheet already puts these ones there (they are here for the little pictures).
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), CAM = ['l', 10, 't', 10, 44];
export const PRESETS = [
  { id: 'console', name: 'Two thumbs', note: 'Stick on one side, boost on the other', css: true, at: () => ({ stick: ['o', 22, 'b', 22, 136], boost: ['h', 14, 'b', 18, 78], call: ['h', 106, 'b', 26, 54], cam: CAM }) },
  { id: 'fan', name: 'Action game', note: 'A big boost button, the others in a fan round it', at: () => ({ stick: ['o', 20, 'b', 28, 140], boost: ['h', 18, 'b', 26, 88], call: ['h', 116, 'b', 22, 56], cam: ['h', 102, 'b', 98, 52] }) },
  { id: 'one', name: 'One hand', note: 'Everything under one thumb. Double-tap and hold the stick to boost', at: (W, H) => { if (W > H) return { stick: ['h', 18, 'b', 18, 140], boost: ['h', 174, 'b', 22, 66], call: ['h', 158, 'b', 106, 56], ...(H < 370 ? {} : { cam: ['h', 84, 'b', 172, 54] }) };
    const b = 24 + clamp(H - 600, 0, 110); return { stick: ['h', 10, 'b', b, 146], boost: ['h', 12, 'b', b + 170, 64], call: ['h', 12, 'b', b + 246, 58], ...(H < 640 ? {} : { cam: ['h', 12, 'b', b + 316, 58] }) }; } },
  { id: 'retro', name: 'Retro handheld', note: 'A cross pad and two round buttons', at: (W, H) => { if (W > H) return { stick: ['o', 20, 'b', 30, 150], boost: ['h', 20, 'b', 92, 74], call: ['h', 104, 'b', 34, 74], cam: ['c', 0, 'b', 14, 44] };
    const b = 78 + clamp((H - 600) * 0.4, 0, 90); return { stick: ['o', 18, 'b', b, 154], boost: ['h', 18, 'b', b + 66, 74], call: ['h', 98, 'b', b + 8, 74], cam: ['c', 0, 'b', 18, 44] }; } },
  { id: 'float', name: 'Floating stick', note: 'The stick comes to wherever your thumb lands', css: true, at: () => ({ stick: ['o', 22, 'b', 22, 136], boost: ['h', 14, 'b', 18, 78], call: ['h', 106, 'b', 26, 54], cam: CAM }) },
  { id: 'drag', name: 'Drag to steer', note: 'No stick: drag the picture, and ▲ » ▼ to climb, boost and dive', css: true, at: () => ({ up: ['h', 14, 'b', 162, 58], boost: ['h', 14, 'b', 90, 58], down: ['h', 14, 'b', 18, 58], call: ['h', 84, 'b', 26, 54], cam: CAM }) },
];
const PRE = Object.fromEntries(PRESETS.map((p) => [p.id, p]));
const spot = (q, side, W, H, a) => { const [e, dx, v, dy, s] = q, right = e === 'h' ? side !== 'left' : e === 'o' ? side === 'left' : false; return { x: e === 'c' ? (W - s) / 2 : right ? a.r - dx - s : a.l + dx, y: v === 'b' ? a.b - dy - s : a.t + dy, s }; };
const preset = (id) => { const t = controls.touch(), p = PRE[t.preset]; return p && !p.css && document.body.dataset.ctl === 'on' ? p.at(innerWidth, innerHeight)[id] || null : null; };
// a small picture of a layout, for the settings (t: preset, side, layout, places)
export function layoutPicture(t) {
  const wide = innerWidth > innerHeight, W = wide ? 844 : 390, H = wide ? 390 : 780, y0 = wide ? 0 : 230, a = { l: 0, t: 0, r: W, b: H }, P = { ...(PRE[t.preset] || PRE.console).at(W, H) }, o = wide ? 'wide' : 'tall', out = [];
  const B = {}; for (const k in P) B[k] = spot(P[k], t.side, W, H, a);
  for (const g of [`${t.layout}-${o}`, o]) for (const k in (t.places && t.places[g]) || {}) { const [fx, dx, fy, dy, s] = t.places[g][k]; if (k in B) B[k] = { x: fx ? W - dx - s : dx, y: fy ? H - dy - s : dy, s }; }
  const ring = (b, f, w) => `<circle cx="${b.x + b.s / 2}" cy="${b.y + b.s / 2}" r="${b.s / 2}" fill="${f}" stroke="#fff" stroke-opacity="0.85" stroke-width="${w}"/>`, w = wide ? 5 : 4;
  for (const k in B) { const b = B[k], x = b.x + b.s / 2, y = b.y + b.s / 2, r = b.s / 2;
    if (k === 'stick' && t.preset === 'retro') { const q = r * 0.33; out.push(`<path d="M${x - q} ${y - r}h${2 * q}v${r - q}h${r - q}v${2 * q}h${q - r}v${r - q}h${-2 * q}v${q - r}h${q - r}v${-2 * q}h${r - q}z" fill="#fff" fill-opacity="0.3" stroke="#fff" stroke-width="${w}" stroke-linejoin="round"/>`); }
    else if (k === 'stick') out.push(ring(b, 'rgba(20,28,36,0.35)', w).replace('/>', t.preset === 'float' ? ' stroke-dasharray="16 14"/>' : '/>'), `<circle cx="${x}" cy="${y}" r="${r * 0.44}" fill="#fff" fill-opacity="0.75"/>`);
    else { const f = r * 0.42, I = { boost: `M${x - f} ${y - f}l${f} ${f}l${-f} ${f}M${x} ${y - f}l${f} ${f}l${-f} ${f}`, up: `M${x - f} ${y + f * 0.6}L${x} ${y - f * 0.7}L${x + f} ${y + f * 0.6}`, down: `M${x - f} ${y - f * 0.6}L${x} ${y + f * 0.7}L${x + f} ${y - f * 0.6}`, call: `M${x} ${y - f * 1.2}L${x + f * 0.35} ${y - f * 0.35}L${x + f * 1.2} ${y}L${x + f * 0.35} ${y + f * 0.35}L${x} ${y + f * 1.2}L${x - f * 0.35} ${y + f * 0.35}L${x - f * 1.2} ${y}L${x - f * 0.35} ${y - f * 0.35}Z`, cam: `M${x - f} ${y + f * 0.5}h${2 * f}M${x - f * 0.55} ${y + f * 0.5}a${f * 0.55} ${f * 0.55} 0 0 1 ${f * 1.1} 0` }[k];
      out.push(ring(b, k === 'boost' ? 'rgba(255,212,107,0.55)' : 'rgba(20,28,36,0.45)', w), I ? `<path d="${I}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>` : ''); } }
  const h = H - y0, m = (f) => y0 + h * f;
  return `<svg viewBox="0 ${y0} ${W} ${h}" aria-hidden="true"><rect y="${y0}" width="${W}" height="${h}" fill="#86a9c4"/><path d="M0 ${m(0.52)}L${W * 0.2} ${m(0.27)}L${W * 0.36} ${m(0.45)}L${W * 0.6} ${m(0.2)}L${W} ${m(0.5)}V${H}H0Z" fill="#5f7f8f"/><path d="M0 ${m(0.62)}Q${W * 0.3} ${m(0.46)} ${W * 0.55} ${m(0.6)}T${W} ${m(0.56)}V${H}H0Z" fill="#4a6a4f"/><path d="M${W * 0.44} ${m(0.42)}q${W * 0.03} ${-h * 0.05} ${W * 0.06} 0q${W * 0.03} ${-h * 0.05} ${W * 0.06} 0" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round"/>${out.join('')}</svg>`;
}

let draft = null;                                            // the places while the editor is open
const all = () => draft || controls.touch().places || {};
const group = (id) => { const o = innerWidth > innerHeight ? 'wide' : 'tall'; return THUMB.includes(id) ? `${controls.touch().layout}-${o}` : o; };
const place = (id) => { const g = all()[group(id)], p = g && g[id]; return Array.isArray(p) && p.length === 5 && p.every(Number.isFinite) ? p : null; };
const used = (id) => { const t = controls.touch(); if (!THUMB.includes(id)) return true; if (t.show === 'never') return false; return id === 'stick' ? t.layout === 'pad' : id === 'up' || id === 'down' ? t.layout === 'buttons' : true; };

// the part of the screen clear of notches and rounded corners
const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.append(probe);
function area() { const c = getComputedStyle(probe), n = (v) => (parseFloat(v) || 0) + MARGIN; return { l: n(c.paddingLeft), t: n(c.paddingTop), r: innerWidth - n(c.paddingRight), b: innerHeight - n(c.paddingBottom) }; }
const fit = (x, y, s, a = area()) => { s = Math.min(s, a.r - a.l, a.b - a.t); return { x: Math.min(a.r - s, Math.max(a.l, x)), y: Math.min(a.b - s, Math.max(a.t, y)), s }; };
function boxOf(id) { const p = place(id); if (!p) { const q = preset(id); if (!q) return null; const a = area(), b = spot(q, controls.touch().side, innerWidth, innerHeight, { l: a.l - MARGIN, t: a.t - MARGIN, r: a.r + MARGIN, b: a.b + MARGIN }); return fit(b.x, b.y, b.s); } const [fx, dx, fy, dy, s] = p; return fit(fx ? innerWidth - dx - s : dx, fy ? innerHeight - dy - s : dy, s); }

let onRadar = () => {};
export function applyPlaces() {
  for (const { id, el } of ITEMS) wipe(id === 'radar' ? hud : el);
  wipe(BY.radar.el); alt.style.transform = '';
  { const t = controls.touch(); if (t.pos != null) alt.style.transform = `translateY(-${t.pos}%)`; }
  for (const { id, el, font } of ITEMS) {
    const b = boxOf(id); if (!b) continue;
    const px = (v) => `${v.toFixed(1)}px`;
    if (ALT.includes(id)) alt.style.transform = 'none';      // a moved parent would carry the button along
    if (id === 'radar') {
      el.style.width = el.style.height = hud.style.width = px(b.s); hud.style.left = px(b.x); hud.style.right = 'auto';
      if (b.y + b.s / 2 > innerHeight * 0.6) { hud.style.flexDirection = 'column-reverse'; hud.style.top = 'auto'; hud.style.bottom = px(innerHeight - b.y - b.s); } else hud.style.top = px(b.y);   // low on the screen its line of text goes above it
      continue;
    }
    Object.assign(el.style, { position: 'fixed', left: px(b.x), top: px(b.y), right: 'auto', bottom: 'auto', margin: '0', width: px(b.s), height: px(b.s) }); if (font) el.style.fontSize = px(b.s * font);
  }
  onRadar();
}
// the list of things to call opens beside its button, wherever that is
export function placeCalls(list) {
  for (const p of ['left', 'right', 'top', 'bottom', 'maxHeight']) list.style[p] = '';
  if (document.body.dataset.ctl !== 'on' || !boxOf('call')) return;
  const r = BY.call.el.getBoundingClientRect(), a = area(), low = r.top + r.height / 2 > innerHeight / 2, right = r.left + r.width / 2 > innerWidth / 2;
  const w = Math.min(270, innerWidth - 32) + 18, S = list.style, px = (v) => `${Math.max(v, a.l)}px`;
  if (right) { S.left = 'auto'; S.right = px(Math.min(innerWidth - r.right, innerWidth - w)); } else { S.right = 'auto'; S.left = px(Math.min(r.left, innerWidth - w)); }
  if (low) { S.top = 'auto'; S.bottom = px(innerHeight - r.top + 10); S.maxHeight = `${Math.max(120, r.top - 36)}px`; } else { S.bottom = 'auto'; S.top = px(r.bottom + 10); S.maxHeight = `${Math.max(120, innerHeight - r.bottom - 36)}px`; }
}
// the mouse is near the pause button (it only shows itself then)
export function nearPause(x, y) { if (!place('pause')) return y < 90 && x > innerWidth - 330; const r = BY.pause.el.getBoundingClientRect(); return Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) < 150; }

export function layoutEditor(o) {
  onRadar = o.onRadar || onRadar;
  const make = (tag, cls, txt) => { const e = document.createElement(tag); e.className = cls; if (txt) e.textContent = txt; return e; };
  const root = make('div', 'le'); root.id = 'layout-edit'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Move and resize the controls');
  const bar = make('div', 'le-bar'), note = make('p', 'le-note'), row = make('div', 'le-row'), reset = make('button', 'link', 'Put back'), cancel = make('button', 'link', 'Cancel'), done = make('button', 'le-done', 'Done');
  for (const b of [reset, cancel, done]) b.type = 'button'; note.setAttribute('aria-live', 'polite');
  row.append(reset, cancel, done); bar.append(make('h2', 'le-title', 'Move and resize'), note, row); root.append(bar); document.body.append(root);
  const HINT = 'Drag to move. Pull a corner to resize.';
  let frames = {}, base = {}, cur = null, drag = null;
  const rect = (id) => { const r = BY[id].el.getBoundingClientRect(); return { x: r.left, y: r.top, s: r.width }; };
  const put = (id, b) => { const g = group(id), fx = b.x + b.s / 2 > innerWidth / 2 ? 1 : 0, fy = b.y + b.s / 2 > innerHeight / 2 ? 1 : 0; (draft[g] = draft[g] || {})[id] = [fx, fx ? innerWidth - b.x - b.s : b.x, fy, fy ? innerHeight - b.y - b.s : b.y, b.s].map((v) => +v.toFixed(1)); };
  const limits = (id) => { const s = base[id].s; return [Math.max(MIN, s * 0.5), Math.max(s, Math.min(s * 2.5, Math.min(innerWidth, innerHeight) * 0.62))]; };
  function change(id, b) {
    // ▲ » ▼ stand in one column until one of them is moved: then each keeps its own place
    if (ALT.includes(id) && !place(id)) { const at = ALT.filter(used).map((k) => [k, rect(k)]); for (const [k, r] of at) put(k, r); }
    put(id, b); applyPlaces(); sync();
  }
  function pick(id) { cur = id; for (const k in frames) frames[k].classList.toggle('sel', k === id); }
  function sync() {
    const ids = Object.keys(frames), R = Object.fromEntries(ids.map((k) => [k, rect(k)])), clash = new Set();
    for (const i of ids) for (const j of ids) if (i < j) { const a = R[i], b = R[j]; if (Math.hypot(a.x + a.s / 2 - b.x - b.s / 2, a.y + a.s / 2 - b.y - b.s / 2) < (a.s + b.s) / 2 - 3) { clash.add(i); clash.add(j); } }
    for (const k of ids) { const f = frames[k], r = R[k]; f.style.transform = `translate(${r.x}px, ${r.y}px)`; f.style.width = f.style.height = `${r.s}px`; f.style.setProperty('--in', `${Math.min(14, r.s * 0.17).toFixed(1)}px`); f.classList.toggle('clash', clash.has(k)); f.setAttribute('aria-label', `${BY[k].name}, ${Math.round(100 * r.s / base[k].s)}% size. Arrow keys move it, plus and minus resize it`); }
    note.textContent = clash.size ? 'The red ones overlap. Move them apart so that each is easy to touch.' : cur && frames[cur] ? `${BY[cur].name} · ${Math.round(100 * R[cur].s / base[cur].s)}%` : HINT;
  }
  // the panel keeps out of the way of the controls
  function dock() {
    const w = bar.offsetWidth, h = bar.offsetHeight, a = area(), X = [(innerWidth - w) / 2, a.l + 8, a.r - w - 8], Y = [(innerHeight - h) / 2, a.t + 8, a.b - h - 8]; let best = null;
    const R = Object.keys(frames).map(rect);
    for (const y of Y) for (const x of X) { let c = 0; for (const r of R) c += Math.max(0, Math.min(x + w, r.x + r.s) - Math.max(x, r.x)) * Math.max(0, Math.min(y + h, r.y + r.s) - Math.max(y, r.y)); if (!best || c < best[0] - 1) best = [c, x, y]; }
    bar.style.left = `${best[1]}px`; bar.style.top = `${best[2]}px`;
  }
  function build() {
    for (const k in frames) frames[k].remove(); frames = {};
    const keep = draft; draft = {}; applyPlaces(); base = {}; for (const { id } of ITEMS) if (used(id)) base[id] = rect(id); draft = keep; applyPlaces();
    for (const { id } of ITEMS) if (used(id)) { const f = make('div', 'le-box'); f.tabIndex = 0; f.setAttribute('role', 'group'); f.dataset.id = id; for (const c of ['nw', 'ne', 'sw', 'se']) { const h = make('i', `le-h ${c}`); h.dataset.c = c; f.append(h); } root.append(f); frames[id] = f; }
    if (!frames[cur]) cur = null; pick(cur); sync(); dock();
  }
  root.addEventListener('pointerdown', (e) => {
    const f = e.target.closest('.le-box'); if (!f) { if (e.target === root) { pick(null); sync(); } return; }
    e.preventDefault(); if (drag) return;
    const id = f.dataset.id, b = rect(id), c = e.target.dataset.c; pick(id); f.focus({ preventScroll: true }); root.setPointerCapture(e.pointerId); root.classList.add('busy');
    drag = { p: e.pointerId, id, b, c, x: e.clientX, y: e.clientY }; sync();
  });
  root.addEventListener('touchstart', (e) => { if (e.target.closest('.le-box')) e.preventDefault(); }, { passive: false });   // a quick drag must not count as a flick: the browser would swallow the next tap
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.p) return;
    const { id, b, c } = drag, dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 3) return; drag.moved = true;
    if (!c) { change(id, fit(b.x + dx, b.y + dy, b.s)); return; }
    // a corner: the opposite one stays where it is
    const sx = c[1] === 'e' ? 1 : -1, sy = c[0] === 's' ? 1 : -1, ax = sx > 0 ? b.x : b.x + b.s, ay = sy > 0 ? b.y : b.y + b.s, a = area(), [lo, hi] = limits(id);
    const room = Math.min(sx > 0 ? a.r - ax : ax - a.l, sy > 0 ? a.b - ay : ay - a.t), s = Math.max(lo, Math.min(hi, room, b.s + (dx * sx + dy * sy) / 2));
    change(id, { x: sx > 0 ? ax : ax - s, y: sy > 0 ? ay : ay - s, s });
  });
  const drop = (e) => { if (!drag || e.pointerId !== drag.p) return; drag = null; root.classList.remove('busy'); dock(); };
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(k, drop); root.addEventListener('contextmenu', (e) => e.preventDefault());
  const isOpen = () => !root.hidden;
  function close(save) {
    if (!isOpen()) return; const d = draft; draft = null; drag = null; root.classList.remove('busy'); root.hidden = true; document.body.classList.remove('le-on');
    if (save) controls.setTouch('places', Object.keys(d).length ? d : null); else controls.refresh();
    if (o.onClose) o.onClose();
  }
  reset.addEventListener('click', () => { draft = {}; pick(null); applyPlaces(); sync(); dock(); }); cancel.addEventListener('click', () => close(false)); done.addEventListener('click', () => close(true));
  // while it is open the keyboard belongs to it (made before the Settings panel, so it hears a key first)
  addEventListener('keydown', (e) => {
    if (!isOpen()) return; e.stopImmediatePropagation();
    if (e.code === 'Escape') { e.preventDefault(); close(false); return; }
    const f = document.activeElement && document.activeElement.closest('.le-box'); if (!f) return;
    const id = f.dataset.id, b = rect(id), n = e.shiftKey ? 20 : 4, v = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.code], z = e.key === '+' || e.key === '=' ? 4 : e.key === '-' || e.key === '_' ? -4 : 0;
    if (!v && !z) return; e.preventDefault(); const [lo, hi] = limits(id), s = Math.max(lo, Math.min(hi, b.s + z)); change(id, v ? fit(b.x + v[0], b.y + v[1], b.s) : fit(b.x - (s - b.s) / 2, b.y - (s - b.s) / 2, s)); dock();
  }, true);
  root.addEventListener('focusin', (e) => { const f = e.target.closest('.le-box'); if (f && !drag && f.dataset.id !== cur) { pick(f.dataset.id); sync(); } });
  addEventListener('resize', () => { drag = null; root.classList.remove('busy'); if (isOpen()) build(); else applyPlaces(); });
  return { isOpen, close, open() { draft = clone(controls.touch().places); cur = null; root.hidden = false; document.body.classList.add('le-on'); controls.refresh(); build(); done.focus({ preventScroll: true }); } };
}
