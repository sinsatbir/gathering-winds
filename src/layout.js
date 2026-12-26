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
let draft = null;                                            // the places while the editor is open
const all = () => draft || controls.touch().places || {};
const group = (id) => { const o = innerWidth > innerHeight ? 'wide' : 'tall'; return THUMB.includes(id) ? `${controls.touch().layout}-${o}` : o; };
const place = (id) => { const g = all()[group(id)], p = g && g[id]; return Array.isArray(p) && p.length === 5 && p.every(Number.isFinite) ? p : null; };
const used = (id) => { const t = controls.touch(); if (!THUMB.includes(id)) return true; if (t.show === 'never') return false; return id === 'stick' ? t.layout === 'pad' : id === 'up' || id === 'down' ? t.layout === 'buttons' : true; };

// the part of the screen clear of notches and rounded corners
const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.append(probe);
function area() { const c = getComputedStyle(probe), n = (v) => (parseFloat(v) || 0) + MARGIN; return { l: n(c.paddingLeft), t: n(c.paddingTop), r: innerWidth - n(c.paddingRight), b: innerHeight - n(c.paddingBottom) }; }
const fit = (x, y, s, a = area()) => { s = Math.min(s, a.r - a.l, a.b - a.t); return { x: Math.min(a.r - s, Math.max(a.l, x)), y: Math.min(a.b - s, Math.max(a.t, y)), s }; };
function boxOf(id) { const p = place(id); if (!p) return null; const [fx, dx, fy, dy, s] = p; return fit(fx ? innerWidth - dx - s : dx, fy ? innerHeight - dy - s : dy, s); }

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
  if (document.body.dataset.ctl !== 'on' || !place('call')) return;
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
