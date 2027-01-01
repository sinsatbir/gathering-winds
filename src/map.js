// Full map (M, or from the pause menu): the whole stage on the aerial photo with the route,
// the flock, birds waiting to join, thermals, real waterfalls and landmarks. Scroll or pinch to
// zoom, drag to pan, tap a place for its name and a note.
import { CHAPTER, MAP, ROUTE, GOAL, THERMALS, PHOTO } from './world.js';
import { FALLS, LANDMARKS } from './places.js';
import { fallIcon, placeIcon } from './hud.js';
import { steadyPicture } from './picture.js';

export class BigMap {
  constructor(el, canvas, infoEl) {
    Object.assign(this, { el, cv: canvas, info: infoEl, g: canvas.getContext('2d'), open: false, zoom: 1, cx: null, cz: null, state: null });
    this.img = null; const pic = CHAPTER === 'lapland' ? 'data/lapland/map.webp' : PHOTO && PHOTO.overview; if (pic) this.pic = steadyPicture(new URL(pic, document.baseURI).href, (img) => { this.img = img; if (this.open) this.draw(); });
    this.ptrs = new Map();
    // the key names only what there is on this map
    const has = (...k) => LANDMARKS.some((l) => k.includes(l.type)), key = (c, on) => { const i = el.querySelector(c); if (i && !on) i.parentElement.remove(); }; key('.lg-castle', has('castle')); key('.lg-peak', has('peak')); key('.lg-park', has('park')); key('.lg-mark', has('landmark', 'tower', 'rail', 'rock', 'beach', 'road')); key('.lg-fall', has('fall') || CHAPTER === 'kander' || CHAPTER === 'school');
    const cv = canvas;
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this._zoomAt(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); this.ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY, x0: e.offsetX, y0: e.offsetY }); });
    cv.addEventListener('pointermove', (e) => {
      const p = this.ptrs.get(e.pointerId); if (!p) return;
      if (this.ptrs.size === 2) {
        const [a, b] = [...this.ptrs.values()];
        const d0 = Math.hypot(a.x - b.x, a.y - b.y);
        p.x = e.offsetX; p.y = e.offsetY;
        const d1 = Math.hypot(a.x - b.x, a.y - b.y);
        if (d0 > 0) this._zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d1 / d0);
        return;
      }
      const s = this._scale();
      this.cx -= (e.offsetX - p.x) / s; this.cz -= (e.offsetY - p.y) / s;
      p.x = e.offsetX; p.y = e.offsetY; this.draw();
    });
    const up = (e) => {
      const p = this.ptrs.get(e.pointerId); this.ptrs.delete(e.pointerId);
      if (p && Math.hypot(e.offsetX - p.x0, e.offsetY - p.y0) < 6) this._pick(e.offsetX, e.offsetY);
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => this.ptrs.delete(e.pointerId));
    cv.addEventListener('dblclick', () => { this.zoom = 1; this.cx = this.cz = null; this.draw(); });
    addEventListener('resize', () => this.open && this.draw());
  }

  show(state) {
    this.state = state; this.open = true; this.el.classList.remove('hidden');
    this.info.textContent = this._hint();
    requestAnimationFrame(() => this.draw());
    const tick = () => { if (!this.open) return; this.draw(); this.raf = requestAnimationFrame(tick); };
    this.raf = requestAnimationFrame(tick);
  }
  hide() { this.open = false; this.el.classList.add('hidden'); cancelAnimationFrame(this.raf); }

  _fit() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = this.cv.clientWidth, h = this.cv.clientHeight;
    if (this.cv.width !== Math.round(w * dpr) || this.cv.height !== Math.round(h * dpr)) { this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr); }
    return { dpr, w, h };
  }
  _scale() {
    const w = this.cv.clientWidth, h = this.cv.clientHeight;
    return Math.min(w / (MAP.x1 - MAP.x0), h / (MAP.z0 - MAP.z1)) * 0.96 * this.zoom;
  }
  _zoomAt(px, py, f) {
    const s0 = this._scale(), w = this.cv.clientWidth, h = this.cv.clientHeight;
    const wx = this.cx + (px - w / 2) / s0, wz = this.cz + (py - h / 2) / s0;
    this.zoom = Math.max(1, Math.min(12, this.zoom * f));
    const s1 = this._scale();
    this.cx = wx - (px - w / 2) / s1; this.cz = wz - (py - h / 2) / s1;
    this.draw();
  }
  _places() {
    const out = [];
    const seen = new Set();
    for (const f of FALLS) {
      const label = f.named || !seen.has(f.label) ? f.label : null;
      seen.add(f.label);
      out.push({ kind: 'fall', x: f.x, z: f.z, label, name: f.label, note: `Waterfall · about ${f.drop} m drop` });
    }
    for (const L of LANDMARKS) out.push({ kind: L.type, x: L.x, z: L.z, label: L.name, name: L.name, note: L.note || '', from: L.from || 0, r: L.r || 0 });
    return out;
  }
  _hint() {
    const st = this.state && this.state(), n = st ? st.lone.length : 0;
    return `${n ? `${n} bird${n > 1 ? 's' : ''} still to gather (nearest numbered)` : 'Every bird gathered'} · tap a place for its name · scroll or pinch to zoom`;
  }
  _pick(px, py) {
    // a pending bird: say how far it is
    const st = this.state && this.state();
    if (st) {
      const s0 = this._scale(), w0 = this.cv.clientWidth, h0 = this.cv.clientHeight;
      for (const b of st.lone) if (Math.hypot(w0 / 2 + (b.x - this.cx) * s0 - px, h0 / 2 + (b.z - this.cz) * s0 - py) < 16) {
        this.info.textContent = `Bird waiting to join · ${(Math.hypot(b.x - st.x, b.z - st.z) / 1000).toFixed(1)} km away`; return;
      }
    }
    const s = this._scale(), w = this.cv.clientWidth, h = this.cv.clientHeight;
    let best = null, bd = 22;
    for (const p of this._places()) {
      if (p.from > this.zoom * 1.001) continue; const d = Math.max(p.r ? 14 : 0, Math.hypot(w / 2 + (p.x - this.cx) * s - px, h / 2 + (p.z - this.cz) * s - py) - p.r * s);      // (a quarter or a lake: anywhere in it, unless something stands nearer)
      if (d < bd) { bd = d; best = p; }
    }
    this.info.textContent = best ? `${best.name}${best.note ? ' — ' + best.note : ''}` : this._hint();
  }

  draw() {
    if (!this.open) return;
    const { dpr, w, h } = this._fit(), g = this.g, st = this.state && this.state();
    if (this.cx === null) { this.cx = (MAP.x0 + MAP.x1) / 2; this.cz = (MAP.z0 + MAP.z1) / 2; }
    const s = this._scale();
    // keep the map on screen
    const hw = w / 2 / s, hh = h / 2 / s;
    const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
    this.cx = clamp(this.cx, MAP.x0 + hw, MAP.x1 - hw); this.cz = clamp(this.cz, MAP.z1 + hh, MAP.z0 - hh);
    const X = (x) => (w / 2 + (x - this.cx) * s) * dpr, Y = (z) => (h / 2 + (z - this.cz) * s) * dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0f171e'; g.fillRect(0, 0, this.cv.width, this.cv.height);
    if (this.img) g.drawImage(this.img, X(PHOTO.x0), Y(PHOTO.z0), PHOTO.w * s * dpr, PHOTO.h * s * dpr);
    g.fillStyle = 'rgba(10, 18, 26, 0.18)'; g.fillRect(0, 0, this.cv.width, this.cv.height);
    // route
    if (ROUTE) {
      g.beginPath(); ROUTE.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))));
      g.strokeStyle = 'rgba(255, 236, 190, 0.75)'; g.lineWidth = 2.2 * dpr; g.setLineDash([7 * dpr, 6 * dpr]); g.stroke(); g.setLineDash([]);
    }
    // thermals
    for (const th of THERMALS) { g.beginPath(); g.arc(X(th.x), Y(th.z), Math.max(2.5 * dpr, th.r * s * dpr), 0, Math.PI * 2); g.fillStyle = 'rgba(255,170,80,0.35)'; g.fill(); g.strokeStyle = 'rgba(255,190,110,0.8)'; g.lineWidth = 1 * dpr; g.stroke(); }
    // places
    g.font = `${12 * dpr}px system-ui, sans-serif`; g.textBaseline = 'middle';
    // icons first; then the labels, most important first, each at the first spot (right, left, above,
    // below) that doesn't cover another label or an icon, so nothing stacks. A label with no free
    // spot is left out until you zoom in.
    const places = this._places().map((p) => ({ ...p, sx: X(p.x), sy: Y(p.z) }));
    const plain = (p) => p.kind === 'area' || p.kind === 'water' || p.kind === 'street';      // (a name on the land, without a sign)
    for (const p of places) { if (plain(p) || p.from > this.zoom * 1.001) continue; if (p.kind === 'fall') fallIcon(g, p.sx, p.sy, 6.5 * dpr); else placeIcon(g, p.sx, p.sy, p.kind, 6 * dpr); }
    const keep = [];                                     // obstacles: [x, y, radius]
    for (const p of places) keep.push([p.sx, p.sy, plain(p) || p.from > this.zoom * 1.001 ? -1e6 : 8 * dpr]);
    keep.push([X(GOAL.x), Y(GOAL.z), 11 * dpr]);
    if (st) { keep.push([X(st.x), Y(st.z), 15 * dpr]); for (const b of st.lone) keep.push([X(b.x), Y(b.z), 10 * dpr]); }
    const boxes = [], lh = 14 * dpr;
    const hitsCircle = (r, c, own) => c !== own && r[0] < c[0] + c[2] && r[1] < c[1] + c[2] && r[2] > c[0] - c[2] && r[3] > c[1] - c[2];
    const wanted = places.filter((p) => p.label && !(p.from > this.zoom * 1.001) && (p.kind !== 'fall' || this.zoom > 1.6 || FALLS.find((f) => f.label === p.label && f.named)));
    const atGoal = (p) => !plain(p) && Math.hypot(p.x - GOAL.x, p.z - GOAL.z) < 250;      // (the place one is flying to always has its name)
    const rank = (p) => (atGoal(p) ? -4 : p.kind === 'water' ? -3 : p.kind === 'area' ? -2 : p.kind === 'street' ? 3 : p.kind !== 'fall' ? p.from :  FALLS.find((f) => f.label === p.label && f.named) ? 1 : 2);
    wanted.sort((a, b) => rank(a) - rank(b));
    g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.textBaseline = 'middle';
    for (const p of wanted) {
      const big = p.kind === 'area', wet = p.kind === 'water', text = big ? p.label.toUpperCase() : p.label; g.font = big ? `600 ${10.5 * dpr}px system-ui, sans-serif` : wet ? `italic ${14 * dpr}px Georgia, serif` : p.kind === 'street' ? `italic ${11 * dpr}px system-ui, sans-serif` : `${12 * dpr}px system-ui, sans-serif`; g.letterSpacing = big ? `${1.2 * dpr}px` : '0px';
      const tw = g.measureText(text).width, own = keep[places.indexOf(p)], up = [13, -13, 26, -26].map((d) => ['center', p.sx, p.sy + d * dpr]);
      const spots = plain(p) ? [['center', p.sx, p.sy], ...up, ['left', p.sx, p.sy], ['right', p.sx, p.sy]] : [['left', p.sx + 10 * dpr, p.sy], ['right', p.sx - 10 * dpr, p.sy], ['center', p.sx, p.sy - 12 * dpr], ['center', p.sx, p.sy + 12 * dpr]];
      for (const [al, tx, ty] of spots) {
        const x0 = al === 'left' ? tx : al === 'right' ? tx - tw : tx - tw / 2, r = [x0 - 2 * dpr, ty - lh / 2, x0 + tw + 2 * dpr, ty + lh / 2];
        if (r[0] < 0 || r[2] > this.cv.width || r[1] < 0 || r[3] > this.cv.height) continue;
        if (boxes.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) || (!atGoal(p) && keep.some((c) => hitsCircle(r, c, own)))) continue;
        boxes.push(r);
        g.textAlign = al; g.strokeText(text, tx, ty); g.fillStyle = p.kind === 'fall' || wet ? '#cdeeff' : big ? '#ffe9bd' : '#fff'; g.fillText(text, tx, ty);
        break;
      }
    }
    g.letterSpacing = '0px'; g.font = `${12 * dpr}px system-ui, sans-serif`;
    // hunting grounds found so far
    if (st) for (const z of st.zones || []) {
      g.beginPath(); g.arc(X(z.x), Y(z.z), z.r * s * dpr, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255, 70, 50, 0.16)'; g.fill(); g.strokeStyle = 'rgba(255, 90, 70, 0.85)'; g.lineWidth = 1.5 * dpr; g.setLineDash([5 * dpr, 4 * dpr]); g.stroke(); g.setLineDash([]);
    }
    // goal
    star(g, X(GOAL.x), Y(GOAL.z), 9 * dpr);
    if (st) {
      // birds still waiting to join: a pulsing marker with a little bird, numbered by distance
      const t = performance.now() / 1000;
      const near = st.lone.map((b) => ({ ...b, d: Math.hypot(b.x - st.x, b.z - st.z) })).sort((a, b) => a.d - b.d);
      const ms = Math.min(1, 0.65 + (this.zoom - 1) * 0.2);
      near.forEach((b, i) => pendingMarker(g, X(b.x), Y(b.z), dpr * ms, 0.5 + 0.5 * Math.sin(t * 3 + i), i < 3 ? i + 1 : 0));
      // the flock: a heading arrow with a soft halo
      const x = X(st.x), y = Y(st.z), an = Math.atan2(-Math.cos(st.yaw), Math.sin(st.yaw));
      g.beginPath(); g.arc(x, y, 14 * dpr, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fill();
      g.save(); g.translate(x, y); g.rotate(an); const k = 9 * dpr;
      g.beginPath(); g.moveTo(k, 0); g.lineTo(-k * 0.7, k * 0.6); g.lineTo(-k * 0.35, 0); g.lineTo(-k * 0.7, -k * 0.6); g.closePath();
      g.fillStyle = '#fff'; g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.2 * dpr; g.stroke(); g.restore();
    }
    // compass and scale bar
    compass(g, (w - 46) * dpr, (h - 48) * dpr, 30 * dpr, dpr, CHAPTER === 'lapland' ? 19 * Math.PI / 180 : 0, st && st.yaw);
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.textBaseline = 'middle';
    const km = [500, 1000, 2000, 5000].find((m) => m * s > 70) || 5000;
    g.fillRect(14 * dpr, (h - 18) * dpr, km * s * dpr, 3 * dpr);
    g.textAlign = 'left'; g.font = `${11 * dpr}px system-ui, sans-serif`; g.fillText(km >= 1000 ? `${km / 1000} km` : `${km} m`, 14 * dpr, (h - 28) * dpr);
  }
}

// the compass: where north lies on this map (the one of Lapland is turned), and a small white mark on the rim for where the flock is heading
function compass(g, x, y, r, dpr, north, way) {
  g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = 'rgba(10, 18, 26, 0.72)'; g.fill(); g.lineWidth = 1.4 * dpr; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.stroke(); g.save(); g.rotate(north);
  for (let i = 0; i < 24; i++) { g.save(); g.rotate(i * Math.PI / 12); g.beginPath(); g.moveTo(0, -r); g.lineTo(0, -r + (i % 6 ? i % 3 ? 2.5 : 4 : 5.5) * dpr); g.lineWidth = (i % 6 ? 0.8 : 1.5) * dpr; g.strokeStyle = 'rgba(255,255,255,0.6)'; g.stroke(); g.restore(); }
  const n = r * 0.46, q = r * 0.13; for (const [s, a, b] of [[-1, '#ff6b57', '#c93d2c'], [1, '#f4f6f8', '#b9c2ca']]) for (const [e, c] of [[-1, a], [1, b]]) { g.beginPath(); g.moveTo(0, s * n); g.lineTo(e * q, 0); g.lineTo(0, 0); g.closePath(); g.fillStyle = c; g.fill(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [c, a, col] of [['N', 0, '#ff8a78'], ['E', 1, '#fff'], ['S', 2, '#fff'], ['W', 3, '#fff']]) { const t = a * Math.PI / 2; g.save(); g.translate(Math.sin(t) * r * 0.66, -Math.cos(t) * r * 0.66); g.rotate(-north); g.font = `bold ${(a ? 9 : 11) * dpr}px system-ui, sans-serif`; g.fillStyle = col; g.fillText(c, 0, 0.5 * dpr); g.restore(); }
  g.restore(); if (way !== undefined && way !== null) { g.rotate(way); g.beginPath(); g.moveTo(0, -r - 8 * dpr); g.lineTo(-4.5 * dpr, -r - 1 * dpr); g.lineTo(4.5 * dpr, -r - 1 * dpr); g.closePath(); g.fillStyle = '#fff'; g.fill(); }
  g.restore();
}

function star(g, x, y, s) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.closePath(); g.fillStyle = '#ffd46b'; g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1; g.stroke();
}

// a bird still to be gathered: soft pulsing halo, amber ring, white bird glyph, optional number
function pendingMarker(g, x, y, dpr, pulse, num) {
  g.save();
  g.beginPath(); g.arc(x, y, (11 + pulse * 5) * dpr, 0, Math.PI * 2); g.fillStyle = `rgba(255, 212, 107, ${0.12 + 0.12 * pulse})`; g.fill();
  g.beginPath(); g.arc(x, y, 8 * dpr, 0, Math.PI * 2); g.fillStyle = 'rgba(20, 28, 36, 0.8)'; g.fill();
  g.lineWidth = 1.8 * dpr; g.strokeStyle = '#ffd46b'; g.stroke();
  const k = 4.6 * dpr; g.beginPath();
  g.moveTo(x - k, y - k * 0.1); g.quadraticCurveTo(x - k * 0.45, y - k * 0.75, x, y + k * 0.15); g.quadraticCurveTo(x + k * 0.45, y - k * 0.75, x + k, y - k * 0.1);
  g.lineWidth = 1.6 * dpr; g.strokeStyle = '#fff'; g.lineCap = 'round'; g.stroke();
  if (num) {
    g.font = `bold ${10 * dpr}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.beginPath(); g.arc(x + 8 * dpr, y - 8 * dpr, 6 * dpr, 0, Math.PI * 2); g.fillStyle = '#ffd46b'; g.fill();
    g.fillStyle = '#1a222a'; g.fillText(String(num), x + 8 * dpr, y - 7.5 * dpr);
  }
  g.restore();
}
