// Settings panel: one place for every option, opened from the title screen and the pause menu.
// Tabs:
//   Map       map carousel
//   Bird      bird carousel (filtered by group), bird size, flight speed
//   World     sky (season, time of day, weather), life around you (predators, traffic, boats, aircraft, balloons)
//   Graphics  picture (quality, photo compression), camera (view, zoom), land (trees, buildings, river), light
//   Audio     master, bird calls, nature & ambience, effects (and music, once there is music)
//   Controls  keys and touch buttons · Tutorial & Help  First Flight, and below it how to play · Feedback · Release notes · Credits
// Built for touch, mouse and keyboard alike: big targets, swipeable carousels, arrow keys move
// within a control (tabs, carousels, choice rows), Tab moves between controls, 1-9 jump to a
// tab, Esc or Done closes. Everything applies at once and is remembered.
import { PRESETS, layoutPicture } from './layout.js';
import { RELEASES } from './releases.js';
import { FEEDBACK_URL, feedbackForm } from './feedback.js';

const lin2s = (c) => Math.round(255 * Math.pow(Math.max(0, Math.min(1, c)), 1 / 2.2));
const css = (c, k = 1) => `rgb(${lin2s(c[0] * k)},${lin2s(c[1] * k)},${lin2s(c[2] * k)})`;

// real photos (Wikimedia Commons, see data/birds/photos.json), one sprite sheet for all birds.
// Until it has loaded, or for a bird without a photo, the drawn silhouette is shown instead.
// The file is one of hundreds that come in at the start, so it is asked for until it is here, and every card is then drawn again.
import { steadyPicture } from './picture.js';
import PHOTOS from '../public/data/birds/photos.json';
const PH = { img: null, meta: PHOTOS, waiting: new Map(), done: false };
const photo = steadyPicture(new URL('data/birds/' + PHOTOS.sprite, document.baseURI).href, (img) => { PH.img = img; PH.done = true; const w = [...PH.waiting.values()]; PH.waiting.clear(); for (const f of w) f(); }, () => { PH.done = true; }, 'high');
// the loading screen waits for the photos, so the title never shows a stand-in first
export const birdPhotosReady = () => PH.done;
export function photoCredit(id) {
  const c = PH.meta && PH.meta.credits[id];
  return c ? `Photo: ${c[0]} · ${c[1]} · ${c[3] ? 'iNaturalist' : 'Wikimedia Commons'}` : '';
}
// photo cropped to fill the canvas, with the flight silhouette as a small badge in the corner
export function drawBirdCard(cv, id, spec, badge = false) {
  if (spec.spirit) { PH.waiting.delete(cv); drawSpirit(cv); return; }
  const i = PH.meta.order.indexOf(id);
  if (!PH.img) {
    // photos still on their way: a plain soft panel (not the drawn silhouette), replaced when they arrive
    const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height);
    const gr = g.createLinearGradient(0, 0, 0, cv.height); gr.addColorStop(0, 'rgba(160,180,196,0.35)'); gr.addColorStop(1, 'rgba(90,108,122,0.35)');
    g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
    PH.waiting.set(cv, () => drawBirdCard(cv, id, spec, badge));
    return;
  }
  if (i < 0) { drawBird(cv, spec); return; }   // a bird without a photo
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, [cw, ch] = PH.meta.cell;
  const sx = (i % PH.meta.cols) * cw, sy = Math.floor(i / PH.meta.cols) * ch;
  const s = Math.max(W / cw, H / ch), w = W / s, h = H / s;
  g.clearRect(0, 0, W, H);
  g.drawImage(PH.img, sx + (cw - w) / 2, sy + (ch - h) / 2, w, h, 0, 0, W, H);
  if (badge) {
    const b = document.createElement('canvas'); b.width = Math.round(W * 0.34); b.height = Math.round(b.width * 0.64);
    drawBird(b, spec);
    const x = W - b.width - 4, y = H - b.height - 4;
    g.fillStyle = 'rgba(18, 24, 30, 0.62)';
    g.beginPath(); g.roundRect ? g.roundRect(x - 2, y - 2, b.width + 4, b.height + 4, 6) : g.rect(x - 2, y - 2, b.width + 4, b.height + 4); g.fill();
    g.drawImage(b, x, y);
  }
}

// the spirit orb's picture: a small light over a dusky sky, with its two threads of light
function drawSpirit(cv) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, x = W * 0.6, y = H * 0.42, s = Math.min(W, H);
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#16233c'); sky.addColorStop(0.62, '#3c4d6d'); sky.addColorStop(1, '#8c7a80'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (const k of [-1, 1]) for (let i = 0; i < 46; i++) { const u = i / 46, a = (1 - u) ** 1.6, P = (q) => [x - q * W * 0.62, y + q * H * 0.34 + k * Math.sin(q * 15) * s * 0.075 * (1 - q * 0.5)]; g.strokeStyle = `rgba(255, 226, 172, ${0.55 * a})`; g.lineWidth = Math.max(0.6, s * 0.012 * a); g.beginPath(); g.moveTo(...P(u)); g.lineTo(...P(u + 1 / 46)); g.stroke(); }
  for (const [r, c] of [[0.42, 'rgba(255, 205, 140, 0.30)'], [0.2, 'rgba(255, 226, 180, 0.55)'], [0.075, 'rgba(255, 252, 240, 1)']]) { const q = g.createRadialGradient(x, y, 0, x, y, s * r); q.addColorStop(0, c); q.addColorStop(1, 'rgba(255, 200, 140, 0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, s * r, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'source-over';
}

// a bird seen from above, drawn from its own wing, body and tail shape and colours
export function drawBird(cv, spec) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  const w = spec.wing, col = spec.col;
  const s = W * 0.46, cx = W / 2, cy = H * 0.42;
  const P = (u, z, side) => [cx + side * u * s, cy + z * s];
  const n = w.tipsU.length;
  for (const side of [-1, 1]) {
    // whole wing in the covert colour, then the flight feathers over its trailing part
    const outline = [];
    w.U.forEach((u, i) => outline.push(P(u, w.LE[i], side)));
    for (let k = 0; k < n; k++) outline.push(P(w.tipsU[k], w.tipsZ[k], side));
    for (let i = w.U.length - 1; i >= 0; i--) outline.push(P(w.U[i], w.TE[i], side));
    g.beginPath(); outline.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.fillStyle = css(col.covert, 1.15); g.fill();
    const edge = col.edge ?? 0.5, flight = [];
    w.U.forEach((u, i) => flight.push(P(u, w.LE[i] + (w.TE[i] - w.LE[i]) * edge, side)));
    for (let k = 0; k < n; k++) flight.push(P(w.tipsU[k], w.tipsZ[k], side));
    for (let i = w.U.length - 1; i >= 0; i--) flight.push(P(w.U[i], w.TE[i], side));
    g.beginPath(); flight.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.fillStyle = css(col.flight, 1.15); g.fill();
    // the hand's primaries
    const last = w.U.length - 1;
    g.beginPath(); g.moveTo(...P(w.U[last], w.LE[last], side));
    for (let k = 0; k < n; k++) g.lineTo(...P(w.tipsU[k], w.tipsZ[k], side));
    g.lineTo(...P(w.U[last], w.TE[last], side)); g.closePath();
    g.fillStyle = css(col.prim || col.flight, 1.15); g.fill();
  }
  // tail
  const t = spec.tail || {};
  if (t.len) {
    const z0 = t.z0 || 0.15, z1 = z0 + t.len, tw = t.w || 0.08;
    g.beginPath();
    if (t.type === 'fork') { g.moveTo(...P(0.03, z0, -1)); g.lineTo(...P(tw, z1, -1)); g.lineTo(...P(0, z1 - t.len * 0.4, 1)); g.lineTo(...P(tw, z1, 1)); g.lineTo(...P(0.03, z0, 1)); }
    else { g.moveTo(...P(0.03, z0, -1)); g.lineTo(...P(tw, z1, -1)); g.quadraticCurveTo(...P(0, z1 + t.len * 0.12, 1), ...P(tw, z1, 1)); g.lineTo(...P(0.03, z0, 1)); }
    g.closePath(); g.fillStyle = css(col.tail || col.body, 1.15); g.fill();
  }
  // body and head
  g.beginPath();
  const st = spec.body;
  st.forEach(([z, bw], i) => { const [x, y] = P(Math.max(bw, 0.004), z, -1); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  for (let i = st.length - 1; i >= 0; i--) g.lineTo(...P(Math.max(st[i][1], 0.004), st[i][0], 1));
  g.closePath(); g.fillStyle = css(col.body, 1.2); g.fill();
  const head = st.filter((b) => b[3] === 5);
  if (head.length) { const hz = head[Math.floor(head.length / 2)][0], hw = Math.max(...head.map((b) => b[1])); g.beginPath(); g.ellipse(cx, cy + hz * s, hw * s * 1.05, hw * s * 1.25, 0, 0, Math.PI * 2); g.fillStyle = css(col.head || col.body, 1.15); g.fill(); }
}

const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k);
  return e;
};

// a row of choices (radio group): arrows move, the choice applies at once
// off (optional): which of them can't be chosen just now
function choiceRow(label, options, get, set, hideLabel, off) {
  const row = el('div', { class: 'choices', role: 'radiogroup', 'aria-label': label });
  const btns = options.map(([v, text]) => el('button', { type: 'button', class: 'chip', role: 'radio', 'data-v': v, onclick: () => { set(v); sync(); } }, text));
  row.append(...btns);
  const sync = () => { const cur = get(); btns.forEach((b) => { const on = b.dataset.v === cur; if (off) { b.disabled = off(b.dataset.v); b.setAttribute('aria-disabled', b.disabled); } b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }); };
  row.addEventListener('keydown', (e) => {
    const L = btns.filter((b) => !b.disabled), i = L.findIndex((b) => b.dataset.v === get());
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const b = L[(i + d + L.length) % L.length]; b.click(); b.focus();
  });
  sync();
  // a plain On / Off choice sits on the right of its label, like the 3D switches
  const onOff = options.length === 2 && options[0][0] === 'on' && options[1][0] === 'off';
  if (onOff && !hideLabel) { row.classList.add('onoff'); return { node: el('div', { class: 'onoff-row' }, el('span', {}, el('span', { class: 'sw-label' }, label)), row), sync }; }
  return { node: hideLabel ? row : el('div', { class: 'field' }, el('span', { class: 'field-label' }, label), row), sync };
}

// a setting this map does not have: a red line under its label, the choice greyed out
function unavailable(row, note) {
  if (!note) return row;
  row.node.firstChild.append(el('span', { class: 'sw-hint na-note' }, note));
  row.node.classList.add('na');
  row.node.querySelectorAll('button').forEach((b) => { b.disabled = true; b.setAttribute('aria-disabled', 'true'); });
  return row;
}

// an on/off setting: the same On / Off pair everywhere, on the right of its label
function switchRow(label, hint, get, set) {
  const row = choiceRow(label, [['on', 'On'], ['off', 'Off']], () => (get() ? 'on' : 'off'), (v) => set(v === 'on'));
  if (hint) row.node.firstChild.append(el('span', { class: 'sw-hint' }, hint));
  return row;
}

// a titled group of settings inside a tab
const sect = (title, ...kids) => el('div', { class: 'set-group' }, el('h3', { class: 'set-h' }, title), ...kids);

// a 0-100 % slider (fmt: how to show the value, given 0..1)
// hint (optional): a line under the slider saying what the value means (default, realistic, ...)
function sliderRow(label, get, set, disabledNote, fmt, hint) {
  const val = el('span', { class: 'slider-val' });
  const tip = hint ? el('span', { class: 'slider-hint', 'aria-live': 'polite' }) : null;
  const r = el('input', { type: 'range', min: 0, max: 100, step: 1, 'aria-label': label, disabled: !!disabledNote });
  r.addEventListener('input', () => { set(+r.value / 100); val.textContent = fmt ? fmt(+r.value / 100) : `${r.value}%`; if (tip) tip.textContent = hint(+r.value / 100); });
  r.addEventListener('keydown', (e) => e.stopPropagation());
  const sync = () => { const v = Math.round(get() * 100); r.value = v; val.textContent = disabledNote || (fmt ? fmt(get()) : `${v}%`); if (tip) tip.textContent = hint(get()); };
  sync();
  return { node: el('div', { class: 'field slider-row' + (disabledNote ? ' disabled' : '') }, el('span', { class: 'field-label' }, label, ' ', val), r, ...(tip ? [tip] : [])), sync };
}

// where each on/off switch lives: life on the ground and water under World, the land and the light under Graphics (anything new lands in Light)
const WORLD_TOGGLES = ['traffic', 'boats'], LAND_TOGGLES = ['trees', 'bldg', 'river'], CINE_TOGGLES = ['blur', 'soft', 'close'];
const kmLabel = (m) => (m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? (m % 100 ? 2 : 1) : 0)} km` : `${m} m`);
// a picker of cards (map, bird): a grid that wraps to the panel's width; arrow keys step through it
function carousel(label, items, get, set, renderCard, inCells = false) {      // inCells: each card in a box of its own, so that a question can open right under it
  const strip = el('div', { class: 'strip', role: 'listbox', 'aria-label': label, tabindex: 0 });
  const prev = el('button', { type: 'button', class: 'car-arrow', 'aria-label': `Previous ${label.toLowerCase()}`, onclick: () => step(-1) }, '‹');
  const next = el('button', { type: 'button', class: 'car-arrow', 'aria-label': `Next ${label.toLowerCase()}`, onclick: () => step(1) }, '›');
  let shown = items;
  const cards = new Map(), cells = new Map();
  const build = (list, scroll = true) => {
    shown = list; strip.replaceChildren(); cards.clear(); cells.clear();
    for (const it of list) {
      const c = renderCard(it);
      c.setAttribute('role', 'option'); c.classList.add('card-item');
      if (!it.disabled) c.addEventListener('click', () => { set(it.id); sync(true); });
      else c.setAttribute('aria-disabled', 'true');
      cards.set(it.id, c); if (inCells) { const w = el('div', { class: 'card-cell', role: 'presentation' }, c); cells.set(it.id, w); strip.append(w); } else strip.append(c);
    }
    sync(scroll);
  };
  const step = (d) => {
    const pick = shown.filter((i) => !i.disabled);
    const i = pick.findIndex((it) => it.id === get());
    const it = pick[(Math.max(0, i) + d + pick.length) % pick.length];
    if (it) { set(it.id); sync(true); }
  };
  const sync = (scroll) => {
    const cur = get();
    for (const [id, c] of cards) c.setAttribute('aria-selected', id === cur);
    const c = cards.get(cur);
    if (scroll && c && c.offsetParent) c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  strip.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); step(e.key === 'ArrowRight' ? 1 : -1); }
  });
  build(items);
  // laid out as a responsive grid of cards (wraps to fit the panel); arrow keys still step through
  void prev; void next;
  return { node: el('div', { class: 'pick-grid' }, strip), build, sync, cell: (id) => cells.get(id) };
}

export function buildSettings(o) {
  const panel = document.getElementById('settings');
  const card = panel.querySelector('.card');
  const syncs = [];
  const add = (x) => { syncs.push(x.sync); return x.node; };

  // ---- Game
  const birdNote = el('p', { class: 'bird-note' });
  const setNote = (v) => birdNote.replaceChildren(o.species[v].note || '', photoCredit(v) ? el('span', { class: 'photo-credit' }, photoCredit(v)) : '');
  const birdItems = Object.entries(o.species).map(([id, sp]) => ({ id, sp, group: sp.group }));
  let group = 'All';
  const birdCar = carousel('Bird', birdItems, () => o.get().bird, (v) => { o.on.bird(v); setNote(v); }, (it) => {
    const cv = el('canvas', { width: 264, height: 198, 'aria-hidden': 'true' });
    drawBirdCard(cv, it.id, it.sp);
    return el('button', { type: 'button', class: 'bird-card', title: it.sp.label }, cv, el('span', { class: 'cname' }, it.sp.label), el('span', { class: 'cgroup' }, it.sp.group));
  });
  syncs.push(() => { birdCar.sync(false); setNote(o.get().bird); });
  const groups = ['All', ...o.groups];
  const groupRow = choiceRow('Bird group', groups.map((g) => [g, g]), () => group, (g) => {
    group = g; birdCar.build(g === 'All' ? birdItems : birdItems.filter((b) => b.group === g), false);
  }, true);
  // another map while a flight is on: the question opens right under the picture that was picked
  const mapAsk = el('div', { class: 'map-ask', role: 'group', 'aria-label': 'Change the map?' }), stay = () => { const c = mapAsk.parentNode; mapAsk.remove(); if (c) c.classList.remove('asking'); };
  const mapNotes = [], mapLine = (m) => { const n = el('span', { class: 'cgroup cnote' }); mapNotes.push([n, m]); return n; };
  const FORGET = 'Forget my saved flights and finished stages', forget = el('button', { type: 'button', class: 'link forget', onclick: () => { if (!forget.sure) { forget.sure = true; forget.textContent = 'Tap again to forget them for good'; return; } o.progress.forget(); syncAll(); } }, FORGET);
  const mapCar = carousel('Map', o.maps.filter((m) => m.id !== 'school'),      // (the tutorial has a tab of its own)
     () => o.get().map, (v) => {
    const m = o.maps.find((x) => x.id === v);
    stay(); if (v === o.get().map) return;
    if (o.inFlight()) {
      mapAsk.replaceChildren(el('span', { class: 'map-ask-t', role: 'status' }, o.progress.keeps ? 'Your current flight is saved.' : 'This ends your current flight.'), el('button', { type: 'button', class: 'chip go', 'aria-label': `Switch map to ${m.name}`, onclick: () => o.on.map(v) }, 'Switch map'), el('button', { type: 'button', class: 'chip', onclick: () => { const c = mapCar.cell(v).firstChild; stay(); c.focus({ preventScroll: true }); } }, 'Stay'));
      const c = mapCar.cell(v); c.append(mapAsk); c.classList.add('asking'); requestAnimationFrame(() => mapAsk.scrollIntoView({ block: 'nearest' }));
    } else o.on.map(v);
  }, (m) => el('button', { type: 'button', class: 'map-card' + (m.disabled ? ' soon' : '') }, el('span', { class: 'map-thumb', style: m.thumb }), el('span', { class: 'cname' }, m.name), el('span', { class: 'cgroup' }, m.sub), mapLine(m)), true);
  syncs.push(() => { stay(); for (const [n, m] of mapNotes) n.textContent = o.progress.line(m.id); forget.hidden = !o.progress.any(); forget.textContent = FORGET; forget.sure = false; });
  const mapP = el('section', { class: 'tab-panel', id: 'tab-map', role: 'tabpanel' },
    el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Map'), mapCar.node, el('p', { class: 'sw-hint' }, 'Your flight is saved in this browser as you fly, one for each map.'), forget));
  // the rings round the birds to gather: their look, how bright, how large, and a small live picture, for the panel hides the real ones
  function ringRows() {
    const M = o.marks, pic = el('span', { class: 'ring-pic', 'aria-hidden': 'true' }, el('i', { class: 'ring-glow' }), el('i', { class: 'ring-line' }), el('span', { class: 'ring-bird' })), box = el('div', { class: 'ring-tune' });
    const show = () => { const m = M.get(); pic.dataset.look = m.look; pic.style.setProperty('--b', m.bright); pic.style.setProperty('--s', m.size); box.hidden = m.look === 'off'; };
    const slide = (label, k) => { const r = M[k], to = (v) => (v <= 0.5 ? r.min + (1 - r.min) * v * 2 : 1 + (r.max - 1) * (v - 0.5) * 2), from = (x) => (x <= 1 ? (x - r.min) / (1 - r.min) / 2 : 0.5 + (x - 1) / (r.max - 1) / 2);      // the middle is as it was made
      return add(sliderRow(label, () => from(M.get()[k]), (v) => { const x = Math.abs(v - 0.5) < 0.02 ? 1 : Math.round(to(v) * 100) / 100; M.set(k, x); show(); }, null, (v) => `${Math.round((Math.abs(v - 0.5) < 0.02 ? 1 : to(v)) * 100)}%`)); };
    pic.querySelector('.ring-bird').innerHTML = '<svg viewBox="0 0 40 16"><path d="M1 5Q10 0 20 9Q30 0 39 5Q30 4 21 13H19Q10 4 1 5Z" fill="#2c2a26"/></svg>';
    const look = add(choiceRow('Marker rings', M.looks, () => M.get().look, (v) => { M.set('look', v); show(); })); box.append(pic, el('div', { class: 'ring-sliders' }, slide('Brightness', 'bright'), slide('Size', 'size'))); syncs.push(show); show();
    return el('div', {}, look, box);
  }
  const birdP = el('section', { class: 'tab-panel', id: 'tab-bird', role: 'tabpanel', hidden: true },
    // how big the birds are drawn and how fast they cruise (game defaults vs real life)
    ...(o.birdScale || o.speed ? [sect('Size and speed', el('div', { class: 'two-up' },
      ...(o.birdScale ? [add(sliderRow('Bird size', () => o.birdScale.toSlider(o.birdScale.get()), (v) => o.birdScale.set(o.birdScale.fromSlider(v)), null,
        (v) => o.birdScale.label(o.birdScale.fromSlider(v)), (v) => o.birdScale.hint(o.birdScale.fromSlider(v))))] : []),
      ...(o.speed ? [add(sliderRow('Flight speed', () => (o.speed.get() - 12) / 38, (v) => o.speed.set(Math.round(12 + v * 38)), null,
        (v) => o.speed.label(Math.round(12 + v * 38)), (v) => o.speed.hint(Math.round(12 + v * 38))))] : [])))] : []),
    sect('Which bird', groupRow.node, birdCar.node, birdNote));
  const toggle = (t) => add(switchRow(t.label, t.hint, () => o.show3D[t.key], (v) => o.set3D(t.key, v))), some = (keys) => keys.map((k) => o.toggles.find((t) => t.key === k)).filter(Boolean).map(toggle);
  const wxRow = choiceRow('Weather', o.weathers, () => o.get().weather, o.on.weather, false, o.weatherOff), wxNote = el('p', { class: 'sw-intro wx-note' }), wxSync = () => { wxNote.textContent = o.weatherNote(); wxNote.hidden = !wxNote.textContent; }; syncs.push(wxSync); wxSync();
  const world = el('section', { class: 'tab-panel', id: 'tab-world', role: 'tabpanel', hidden: true },
    sect('Sky and season',
      add(choiceRow('Time of day', o.times, () => o.get().time, o.on.time)),
      add(wxRow), wxNote,
      add(choiceRow('Season', o.seasons, () => o.get().season, (v) => { o.on.season(v); wxRow.sync(); wxSync(); }))),
    sect('Goal marker', el('p', { class: 'sw-intro' }, 'Marker rings around the birds you need to gather. The radar always shows these birds, with or without rings.'), ringRows()),
    sect('Life around you',
      add(choiceRow('Predators', [['off', 'Off'], ['rare', 'Rare'], ['normal', 'Normal']], () => o.world.pred.get(), o.world.pred.set)),
      ...some(WORLD_TOGGLES),
      add(unavailable(choiceRow('Air traffic', [['on', 'On'], ['off', 'Off']], () => o.world.air.get(), o.world.air.set), o.world.air.na)),
      ...(o.world.festival ? [add(choiceRow('Celebrations', o.world.festival.list, o.world.festival.get, o.world.festival.set)), el('p', { class: 'sw-hint' }, 'By the calendar: New Year from 27 December to 6 January, Lunar New Year for its first week (from 5 February in 2027). A change loads the map again.')] : []),
      add(unavailable(choiceRow(o.world.balloons.name || 'Weather balloons', [['on', 'On'], ['off', 'Off']], () => o.world.balloons.get(), o.world.balloons.set), o.world.balloons.na))));
  syncs.push(groupRow.sync); groupRow.node.classList.add('group-row');

  // ---- Graphics
  const zoom = document.getElementById('zoom-field');
  const compRow = o.comp && unavailable(choiceRow('Photo compression', o.comp.phone ? [['off', 'Off (finest photos)'], ['on', 'On (less memory, cooler phone)']] : [['on', 'On (much faster)'], ['off', 'Off (finest photos)']], () => o.comp.get(), o.comp.set), o.comp.na);
  const reach = (key, label, d, lo, hi, step) => (d ? [add(sliderRow(label, () => (d.get() - lo) / (hi - lo), (v) => d.set(Math.round((lo + v * (hi - lo)) / step) * step), null, (v) => kmLabel(Math.round((lo + v * (hi - lo)) / step) * step)))] : []);
  const toneHint = () => o.tone.list.find((t) => t.id === o.tone.get()).hint, toneTip = el('p', { class: 'sw-hint', 'aria-live': 'polite' }, toneHint()); syncs.push(() => { toneTip.textContent = toneHint(); });
  // HDR: a note under the switch says why it cannot be had, or what to look for
  const hdrRows = () => {
    const h = o.hdr; if (!h) return [];
    const say = () => h.na() || (h.on() ? (h.sure() ? 'Look towards the sun, over water or at lamps. Turn the screen brightness down a little if it dazzles.' : 'This browser does not say whether the screen can show HDR. If the sun looks no brighter than before, it cannot.') : 'The sun, glints on water and lamps shine brighter than white. Uses more battery and some frame rate.');
    const tip = el('span', { class: 'sw-hint', 'aria-live': 'polite' }, say());
    const lev = choiceRow('HDR strength', h.levels, h.level, h.setLevel, false, () => !h.on()), row = choiceRow('HDR (HDR screens)', [['on', 'On'], ['off', 'Off']], () => (h.on() ? 'on' : 'off'), (v) => { h.set(v === 'on'); tell(); }, false, (v) => v === 'on' && !!h.na());
    row.node.firstChild.append(tip); const tell = () => { row.sync(); lev.sync(); lev.node.hidden = !h.on(); tip.textContent = say(); }; h.told(tell); syncs.push(tell); tell();
    return [row.node, lev.node];
  };
  const gfx = el('section', { class: 'tab-panel', id: 'tab-graphics', role: 'tabpanel', hidden: true },
    sect('Picture',
      add(choiceRow('Quality', [['auto', o.gfxAutoLabel ? o.gfxAutoLabel() : 'Auto'], ['fast', 'Fast (laptop graphics)'], ['smooth', 'Smooth (highest fps)'], ['sharp', 'Sharp (best detail)'], ['ultra', 'Ultra (strong graphics card)']], () => o.gfx.get(), o.gfx.set)),
      add(choiceRow('Tone', o.tone.list.map((t) => [t.id, t.label]), () => o.tone.get(), (v) => { o.tone.set(v); toneTip.textContent = toneHint(); })), toneTip,
      ...(o.look ? [add(choiceRow('HDR look (any screen)', o.look.list.map((l) => [l[0], l[1]]), () => o.look.get(), o.look.set)), el('p', { class: 'sw-hint' }, 'Lifts dark corners, holds back glare and lets lights glow, like an HDR photo. Works on every screen. The Y key switches it in flight.')] : []),
      ...hdrRows(),
      ...(compRow ? [add(compRow)] : [])),
    sect('Camera',
      add(choiceRow('Camera view', [['auto', 'Auto (best view for each place)'], ['overhead', 'Overhead (classic)'], ['top', 'Top (straight down)'], ['horizon', 'Horizon (sky and sun)'], ['fpv', "Bird's-eye (first person)"]], () => o.cam.get(), o.cam.set)),
      zoom),
    // how far out trees and buildings reach: they dissolve in at the edge; farther costs frame rate
    sect('Land in 3D', el('p', { class: 'sw-intro' }, 'Looks best, but costs frame rate. A shorter distance is the gentlest way to a smoother game.'),
      ...some(['trees']), ...reach('trees', 'Tree distance', o.treeDist, 300, 3000, 50),
      ...some(['bldg']), ...reach('bldg', 'Building distance', o.bldgDist, 400, 4000, 100),
      ...some(['river']),
      add(unavailable(choiceRow('Grass, flowers and stones', o.cover.list, () => o.cover.get(), o.cover.set), o.cover.na)), el('p', { class: 'sw-hint' }, 'Close to the ground. More of it costs some frame rate.')),
    sect('Cinematic', el('p', { class: 'sw-intro' }, 'Like a film camera flying along. The first two cost some frame rate.'), ...some(CINE_TOGGLES)),
    sect('Light', ...o.toggles.filter((t) => !WORLD_TOGGLES.includes(t.key) && !LAND_TOGGLES.includes(t.key) && !CINE_TOGGLES.includes(t.key)).map(toggle)),
    sect('Performance', add(switchRow('Show speed numbers', matchMedia('(pointer: coarse)').matches ? 'Frames a second, sharpness and graphics chip, in a corner while you fly' : 'Frames a second, sharpness and graphics chip, in a corner while you fly (F in flight)', () => o.perf.get(), (v) => o.perf.set(v)))));

  // ---- Audio
  const SPACE = { stereo: 'Left and right only, the lightest for the computer.', cinema: 'Wider than your speakers stand apart, with a hall around the music.', phones: 'With headphones on: gunfire, explosions and aircraft come from where they are, also from behind you.', five: 'Uses every speaker of a 5.1 system. It also suits headsets and soundbars that Windows shows as 5.1 or 7.1.' };
  const spaceTip = el('p', { class: 'sw-hint', 'aria-live': 'polite' }, SPACE[o.audio.space.get()]);
  const walkBtn = el('button', { type: 'button', class: 'chip walk-btn', onclick: () => { if (walkBtn.disabled) return; walkBtn.disabled = true; o.audio.space.walk((w) => { walkBtn.textContent = w || 'Try it: a sound walks round you'; walkBtn.disabled = !!w; }).catch(() => { walkBtn.disabled = false; }); } }, 'Try it: a sound walks round you');
  const aud = el('section', { class: 'tab-panel', id: 'tab-audio', role: 'tabpanel', hidden: true },
    add(switchRow('Sound', 'V in flight', () => !o.audio.muted(), (v) => o.audio.setMuted(!v))),
    add(choiceRow('Surround', [['stereo', 'Off (plain stereo)'], ['cinema', 'Cinema, for speakers'], ['phones', '3D, for headphones'], ['five', '5.1 surround system']], () => o.audio.space.get(), (v) => { const no = o.audio.space.set(v); spaceTip.textContent = no || SPACE[o.audio.space.get()]; })), spaceTip, walkBtn,
    el('p', { class: 'sw-hint' }, 'The recommended mix lets the music lead, with birds, wind, effects and carols under it.'),
    el('button', { type: 'button', class: 'chip', onclick: () => { o.audio.reset(); syncs.forEach((f) => f()); } }, 'Reset to the recommended mix'),
    ...o.audio.buses.flatMap((b) => [add(sliderRow(b.label, () => o.audio.vol[b.key], (v) => o.audio.setVol(b.key, v), b.disabled)),
      ...(b.key === 'music' ? [el('div', { class: 'player-row' }, el('button', { type: 'button', class: 'chip player-open', id: 'open-player', onclick: () => o.player() }, 'Open the music player'), el('p', { class: 'sw-hint' }, 'Listen to the whole score, piece by piece, without the game.'))] : [])]));

  // ---- Controls: keys for each action (click a key, then press the new one) and the touch buttons
  const C = o.controls, K = C.api;
  let listening = null;                       // { btn, action, slot } while waiting for a key
  const keyRows = [];
  const keyNote = el('p', { class: 'sw-intro key-note' }, 'Click a key, then press the new one. Esc cancels, Backspace clears it.');
  const keyGrid = el('div', { class: 'key-grid' }, ...C.actions.map(([a, label]) => {
    const btns = [0, 1, 2].map((slot) => {
      const b = el('button', { type: 'button', class: 'keycap', 'aria-label': `${label}, key ${slot + 1}`, onclick: () => {
        if (listening) listening.btn.classList.remove('listen');
        listening = { btn: b, action: a, slot }; b.classList.add('listen'); b.textContent = 'press a key…';
      } });
      return b;
    });
    keyRows.push([a, btns]);
    return el('div', { class: 'key-row' }, el('span', { class: 'key-action' }, label), ...btns);
  }));
  const syncKeys = () => { const km = K.keys(); for (const [a, btns] of keyRows) btns.forEach((b, i) => { b.textContent = C.keyName(km[a][i]); b.classList.toggle('empty', !km[a][i]); }); };
  syncs.push(syncKeys);
  const finishListen = (code) => {
    const L = listening; listening = null; L.btn.classList.remove('listen');
    if (code !== null) {
      K.bind(L.action, L.slot, code);
      keyNote.textContent = code && C.fixed[code] ? `${C.keyName(code)} now ${C.actions.find(([x]) => x === L.action)[1].toLowerCase()}s instead of changing the ${C.fixed[code]}.` : 'Click a key, then press the new one. Esc cancels, Backspace clears it.';
    }
    syncKeys(); L.btn.focus();
  };
  const T = () => K.touch();
  // the ready-made layouts, each with a small picture of the screen as it would look now (upright or sideways, right- or left-handed)
  function layoutCards() {
    const row = el('div', { class: 'strip', role: 'radiogroup', 'aria-label': 'Layout' }), cur = () => (T().places ? 'mine' : T().preset);
    const cards = [...PRESETS, { id: 'mine', name: 'My own', note: 'The way you arranged it' }].map((p) => { const pic = el('span', { class: 'lay-pic' }), b = el('button', { type: 'button', class: 'card-item lay-card', role: 'radio', 'data-v': p.id, onclick: () => { K.setPreset(p.id); sync(); } }, pic, el('span', { class: 'cname' }, p.name), el('span', { class: 'cgroup' }, p.note)); row.append(b); return { p, pic, b }; });
    const sync = () => { const t = T(), c = cur(); for (const { p, pic, b } of cards) { const on = p.id === c; if (p.id === 'mine') b.hidden = !t.places && !t.mine; if (!b.hidden) pic.innerHTML = layoutPicture(p.id === 'mine' ? (t.places ? t : t.mine) : { preset: p.id, layout: p.id === 'drag' ? 'buttons' : 'pad', side: t.side }); b.setAttribute('aria-checked', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; } };
    row.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const L = cards.filter((c) => !c.b.hidden), i = L.findIndex((c) => c.p.id === cur()), n = L[(i + d + L.length) % L.length].b; n.click(); n.focus(); });
    K.onChange(sync); addEventListener('resize', () => { if (row.offsetParent) sync(); }); sync();
    return { node: el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Layout'), el('div', { class: 'pick-grid lay-grid' }, row)), sync };
  }
  const touchRows = [
    choiceRow('Show them', [['auto', 'When I play by touch'], ['always', 'Always'], ['never', 'Never']], () => T().show, (v) => K.setTouch('show', v)),
    layoutCards(),
    choiceRow('Hand', [['right', 'Right-handed'], ['left', 'Left-handed']], () => T().side, (v) => K.setTouch('side', v)),
  ];
  const keyField = el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Keys'), keyNote, keyGrid);
  const onScreen = el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'On-screen controls'),
    el('p', { class: 'sw-intro' }, 'Pick a layout, then move or resize anything in it if you like. With keys and mouse or a game controller they stay out of the picture; touch the screen and they come back.'),
    ...touchRows.map((r) => add(r)),
    el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Make it your own'), el('button', { type: 'button', class: 'chip open-layout', id: 'open-layout', onclick: () => C.edit() }, 'Move and resize on the screen'),
      el('p', { class: 'sw-intro' }, 'Put any control, the radar and the other buttons where you want them, as big as you like. Upright and sideways screens keep their own places.')));
  const ctl = el('section', { class: 'tab-panel', id: 'tab-controls', role: 'tabpanel', hidden: true },
    ...(C.isTouch ? [onScreen, keyField] : [keyField, onScreen]),
    el('button', { type: 'button', class: 'link reset-controls', onclick: () => { K.reset(); syncAll(); } }, 'Reset controls to default'));

  // ---- Tutorial
  const T0 = o.tutorial, tut = el('section', { class: 'tab-panel help-panel', id: 'tab-tutorial', role: 'tabpanel', hidden: true },
    el('div', { class: 'tut-card' }, el('div', { class: 'tut-pic', style: T0.thumb }), el('div', {}, el('h3', { class: 'help-h' }, 'First Flight'),
      el('p', { class: 'help-p' }, 'A short flight over Lake Thun that shows the controls one at a time. Each step waits until you have done it, and you can skip any of them.'),
      el('button', { type: 'button', class: 'chip tut-go', id: 'play-school', onclick: () => T0.go() }, T0.here ? 'Start the tutorial again' : 'Fly the tutorial'),
      el('p', { class: 'sw-hint' }, T0.here ? 'You are in it now.' : o.progress.keeps ? 'Your flight on this map is saved, and waits for you.' : 'It takes a few minutes.'))),
    el('h3', { class: 'help-h' }, 'What it shows'), el('ol', { class: 'tut-steps' }, ...T0.steps.map((t) => el('li', {}, t))));

  // ---- how to play (under the tutorial) and credits: kept in the page as #help-src, moved in here
  const help = el('div', { class: 'help-part', id: 'help-part' }); tut.append(help);
  const credits = el('section', { class: 'tab-panel help-panel', id: 'tab-credits', role: 'tabpanel', hidden: true });
  const hs = document.getElementById('help-src');
  if (hs) {
    const cr = hs.querySelector('.help-credits'), crH = [...hs.querySelectorAll('.help-h')].find((h) => /credits/i.test(h.textContent));
    if (crH) crH.remove();
    if (cr) { credits.appendChild(cr); const p = cr.querySelector('#play-credits'); if (p) p.addEventListener('click', () => o.credits()); }
    while (hs.firstChild) help.appendChild(hs.firstChild);
    hs.remove();
  }

  // ---- release notes: the newest open, the older ones folded
  const NEWEST = RELEASES[0][0], day = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const news = el('section', { class: 'tab-panel help-panel', id: 'tab-news', role: 'tabpanel', hidden: true }, ...RELEASES.map(([d, head, items], i) => {
    const e = el('details', { class: 'rel' }, el('summary', {}, el('span', { class: 'rel-h' }, head), el('time', { datetime: d }, day(d))), el('dl', {}, ...items.flatMap(([where, what]) => [el('dt', {}, where), el('dd', {}, what)]))); e.open = !i; return e; }));
  // a small mark on the tab after an update, until it has been looked at (not for somebody who is here for the first time)
  let unread = false; try { const seen = localStorage.getItem('gw-news'), old = localStorage.getItem('gw-settings-tab') !== null; unread = seen ? seen < NEWEST : old; if (!seen && !old) localStorage.setItem('gw-news', NEWEST); } catch (e) { /* storage unavailable */ }

  // ---- a word to the maker (once there is a sheet for it to go to)
  const fbUrl = FEEDBACK_URL, fb = fbUrl ? el('section', { class: 'tab-panel', id: 'tab-feedback', role: 'tabpanel', hidden: true }, sect('Tell us what you think', feedbackForm(fbUrl, o.feedback)),
    sect('Play statistics', add(switchRow('Count my visits', 'Helps the maker see which maps are flown and for how long', () => o.stats.get(), (v) => o.stats.set(v))), el('p', { class: 'sw-intro' }, 'Counted without names: the day, minutes on each map, birds gathered, country (from your clock\'s time zone), kind of device and browser, language, picture quality and the site you came from. Your address is not written down.'))) : null;

  // ---- tabs
  const tabs = [['map', 'Map', mapP], ['bird', 'Bird', birdP], ['world', 'World', world], ['graphics', 'Graphics', gfx], ['audio', 'Audio', aud], ['controls', 'Controls', ctl], ['tutorial', 'Tutorial & Help', tut], ...(fb ? [['feedback', 'Feedback', fb]] : []), ['news', 'Release notes', news], ['credits', 'Credits', credits]];
  const tabBtns = tabs.map(([id, label], i) => el('button', { type: 'button', role: 'tab', id: 'tabbtn-' + id, 'aria-controls': 'tab-' + id, class: 'tab', onclick: () => show(id) }, label, el('kbd', {}, String((i + 1) % 10))));
  const tabList = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Settings sections' }, ...tabBtns);
  tabList.addEventListener('keydown', (e) => {
    const i = tabs.findIndex(([id]) => id === cur), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return; e.preventDefault(); e.stopPropagation();
    const id = tabs[(i + d + tabs.length) % tabs.length][0]; show(id); document.getElementById('tabbtn-' + id).focus();
  });
  let cur = 'map';
  function show(id) {
    if (id === 'help') id = 'tutorial';      // (one tab now)
    cur = id; if (id === 'news' && unread) { unread = false; mark(); try { localStorage.setItem('gw-news', NEWEST); } catch (e) { /* storage unavailable */ } }
    card.querySelector('.tab-body').scrollTop = 0;
    for (const [tid, , p] of tabs) { p.hidden = tid !== id; const b = document.getElementById('tabbtn-' + tid); b.setAttribute('aria-selected', tid === id); b.tabIndex = tid === id ? 0 : -1; }
    try { localStorage.setItem('gw-settings-tab', id); } catch (e) { /* storage unavailable */ }
    // a carousel can only scroll to its chosen card once its tab is showing
    if (id === 'bird') setTimeout(() => birdCar.sync(true), 0);
    if (id === 'map') setTimeout(() => mapCar.sync(true), 0);
    const b = document.getElementById('tabbtn-' + id); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const done = el('button', { type: 'button', id: 'settings-close', onclick: () => close() }, 'Done');
  card.replaceChildren(el('div', { class: 'set-head' }, el('h2', {}, 'Settings'), done), tabList, el('div', { class: 'tab-body' }, mapP, birdP, world, gfx, aud, ctl, tut, ...(fb ? [fb] : []), news, credits));
  const mark = () => { const b = document.getElementById('tabbtn-news'); b.classList.toggle('unread', unread); if (unread) b.setAttribute('aria-description', 'New since your last visit'); else b.removeAttribute('aria-description'); };
  try { const t = localStorage.getItem('gw-settings-tab'); show(t === 'help' || tabs.some(([id]) => id === t) ? t : 'map'); } catch (e) { show('map'); }
  mark();

  let lastFocus = null;
  function open(tab) {
    lastFocus = document.activeElement;
    if (tab) show(tab); if (!PH.img) photo.hurry();
    syncAll();
    panel.classList.remove('hidden'); if (tab === 'help') help.scrollIntoView({ block: 'start' });      // straight to how to play
    setTimeout(() => { (document.getElementById('tabbtn-' + cur) || done).focus({ preventScroll: tab === 'help' }); birdCar.sync(true); mapCar.sync(true); }, 30);
  }
  function close() {
    if (listening) finishListen(null);
    panel.classList.add('hidden'); stay();
    o.onClose && o.onClose();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  const syncAll = () => { for (const s of syncs) s(); mapCar.sync(false); };
  panel.addEventListener('click', (e) => { if (e.target === panel) close(); });
  addEventListener('keydown', (e) => {
    if (panel.classList.contains('hidden')) return;
    if (listening) {                          // a key is being rebound: this keypress is the new key
      e.preventDefault(); e.stopImmediatePropagation();
      if (['MetaLeft', 'MetaRight', 'ContextMenu'].includes(e.code)) return;
      finishListen(e.code === 'Escape' ? null : e.code === 'Backspace' || e.code === 'Delete' ? '' : e.code);
      return;
    }
    if (e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); return; }
    if (/^Digit[0-9]$/.test(e.code) && !(e.target && (e.target.type === 'range' || e.target.closest?.('#tab-feedback')))) { const t = tabs[(+e.code.slice(5) + 9) % 10]; if (!t) return; show(t[0]); document.getElementById('tabbtn-' + cur).focus(); }
  }, true);
  return { open, close, sync: syncAll, isOpen: () => !panel.classList.contains('hidden') };
}
