// Painted textures (drawn on canvases at start-up) for the weather balloons and the aircraft:
// latex skin with its neck and seams, a galvanised cage, a radiosonde with its label; airliner
// livery with windows, doors, panel lines and a made-up airline; grey jets; a red-and-white
// rescue helicopter; a white glider. No real airline or operator markings.
import * as THREE from 'three';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rep = false, flip = true) {
  const t = new THREE.CanvasTexture(c); t.flipY = flip; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const rnd = (() => { let s = 12345; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
function noise(g, w, h, n, a, col) { for (let i = 0; i < n; i++) { g.fillStyle = col(rnd()); g.globalAlpha = a * rnd(); const r = 1 + rnd() * 3; g.fillRect(rnd() * w, rnd() * h, r, r); } g.globalAlpha = 1; }

// ---- weather balloon: sphere UVs (u around, v from top (0) to bottom (1))
export function balloonSkin() {
  const [c, g] = canvas(512, 512);
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#f6f2e8'); grd.addColorStop(0.55, '#efe8d6'); grd.addColorStop(0.86, '#e2d2ab'); grd.addColorStop(1, '#b98a46');   // thicker latex near the neck goes amber
  g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
  // cloudy mottling of stretched latex
  for (let i = 0; i < 260; i++) { const x = rnd() * 512, y = rnd() * 512, r = 8 + rnd() * 40; const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${rnd() < 0.5 ? '255,255,250' : '200,186,150'},${0.06 + rnd() * 0.06})`); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  // faint mould seams running pole to pole, and fine creases near the neck
  g.strokeStyle = 'rgba(150,130,90,0.25)'; g.lineWidth = 1.2;
  for (const u of [0.0, 0.5]) { g.beginPath(); g.moveTo(u * 512 + 1, 0); g.lineTo(u * 512 + 1, 512); g.stroke(); }
  g.strokeStyle = 'rgba(120,90,40,0.25)';
  for (let i = 0; i < 70; i++) { const x = rnd() * 512, y = 440 + rnd() * 70; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 8, y + 10 + rnd() * 20); g.stroke(); }
  return tex(c);
}
export function steelTex() {
  const [c, g] = canvas(256, 64);
  g.fillStyle = '#8f959b'; g.fillRect(0, 0, 256, 64);
  noise(g, 256, 64, 1400, 0.5, (r) => (r < 0.5 ? '#b8bec4' : '#5d636a'));
  g.fillStyle = 'rgba(120,80,50,0.35)'; for (let i = 0; i < 14; i++) g.fillRect(rnd() * 256, 0, 3 + rnd() * 8, 64);   // weathering at the joints
  return tex(c, true);
}
export function sondeTex() {      // the instrument box: white foam, a label and a vent
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#f1f1ec'; g.fillRect(0, 0, 256, 256);
  noise(g, 256, 256, 1800, 0.35, (r) => (r < 0.5 ? '#ffffff' : '#d6d6cf'));
  g.fillStyle = '#e8eef5'; g.fillRect(28, 70, 200, 110); g.strokeStyle = '#2b5d8f'; g.lineWidth = 3; g.strokeRect(28, 70, 200, 110);
  g.fillStyle = '#2b5d8f'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('RADIOSONDE', 128, 104);
  g.fillStyle = '#334'; g.font = '13px sans-serif'; g.fillText('Weather instrument', 128, 128); g.fillText('If found, please return', 128, 148); g.fillText('Harmless · no reward', 128, 166);
  g.fillStyle = '#c33'; g.fillRect(28, 196, 200, 8);
  g.fillStyle = '#555'; for (let i = 0; i < 8; i++) g.fillRect(60 + i * 18, 26, 8, 26);   // sensor vent slots
  return tex(c);
}

// ---- aircraft. Lathe fuselage UVs: u around (0 = belly, .25 right side, .5 top, .75 left side), v nose (0) to tail (1)
function sideWindows(g, W, H, v0, v1, size, u, color = '#1c2733') {
  g.fillStyle = color;
  const n = Math.floor((v1 - v0) * H / (size * 2.1));
  for (let i = 0; i < n; i++) { const y = v0 * H + i * size * 2.1; for (const uu of u) { g.beginPath(); g.ellipse(uu * W, y, size * 0.55, size * 0.75, 0, 0, Math.PI * 2); g.fill(); } }
}
function panelLines(g, W, H, step, a = 0.18) {
  g.strokeStyle = `rgba(60,70,80,${a})`; g.lineWidth = 1;
  for (let y = step; y < H; y += step) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (let x = 0; x < W; x += W / 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
}
function textAlong(g, text, u, v, size, color, flip) {       // text running along the fuselage (rotated 90 degrees)
  g.save(); g.translate(u, v); g.rotate(flip ? -Math.PI / 2 : Math.PI / 2); g.scale(-1, 1); g.fillStyle = color; g.font = `bold ${size}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0); g.restore();
}

export function airlinerBody() {
  const W = 512, H = 2048, [c, g] = canvas(W, H);
  g.fillStyle = '#f4f5f7'; g.fillRect(0, 0, W, H);
  // belly in grey, a blue cheatline along both sides, blue tail cone
  g.fillStyle = '#a7afb8'; g.fillRect(0, 0, W * 0.13, H); g.fillRect(W * 0.87, 0, W * 0.13, H);
  g.fillStyle = '#2b5d8f'; g.fillRect(W * 0.17, H * 0.08, W * 0.03, H * 0.8); g.fillRect(W * 0.80, H * 0.08, W * 0.03, H * 0.8);
  g.fillStyle = '#e3a72f'; g.fillRect(W * 0.205, H * 0.1, W * 0.008, H * 0.76); g.fillRect(W * 0.787, H * 0.1, W * 0.008, H * 0.76);
  const tg = g.createLinearGradient(0, H * 0.78, 0, H); tg.addColorStop(0, 'rgba(43,93,143,0)'); tg.addColorStop(0.3, '#2b5d8f'); tg.addColorStop(1, '#1f466d');
  g.fillStyle = tg; g.fillRect(W * 0.3, H * 0.78, W * 0.4, H * 0.22);
  panelLines(g, W, H, 64, 0.12);
  // passenger windows both sides, cockpit windows, doors
  sideWindows(g, W, H, 0.17, 0.78, 13, [0.27, 0.73]);
  g.fillStyle = '#16202b';
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const u = 0.5 + s * (0.07 + i * 0.065); g.beginPath(); g.moveTo(u * W - 14, H * 0.055); g.lineTo(u * W + 14, H * 0.06); g.lineTo(u * W + 14, H * 0.075); g.lineTo(u * W - 14, H * 0.072); g.closePath(); g.fill(); }
  g.strokeStyle = 'rgba(70,80,90,0.6)'; g.lineWidth = 2;
  for (const v of [0.13, 0.42, 0.8]) for (const u of [0.27, 0.73]) g.strokeRect(u * W - 16, v * H, 32, 64);
  // airline name (made up) and registration
  textAlong(g, 'ALPENWIND', W * 0.34, H * 0.45, 46, '#2b5d8f', false);
  textAlong(g, 'ALPENWIND', W * 0.66, H * 0.45, 46, '#2b5d8f', true);
  textAlong(g, 'HB-GWX', W * 0.3, H * 0.86, 22, '#1d2b38', false); textAlong(g, 'HB-GWX', W * 0.7, H * 0.86, 22, '#1d2b38', true);
  noise(g, W, H, 3000, 0.06, () => '#000');
  return tex(c, false, false);
}
export function wingTex(base = '#d9dde1', line = 'rgba(70,80,90,0.25)') {      // wing panels: repeat in metres (shape coordinates)
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  noise(g, 256, 256, 900, 0.12, (r) => (r < 0.5 ? '#ffffff' : '#808890'));
  g.strokeStyle = line; g.lineWidth = 2;
  for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  for (let y = 0; y <= 256; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  g.strokeStyle = 'rgba(40,40,40,0.35)'; g.setLineDash([3, 5]); for (let x = 16; x < 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } g.setLineDash([]);
  const t = tex(c, true); t.repeat.set(0.25, 0.25); return t;
}
export function finTex() {            // the airline's tail: blue with a white stylised bird
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#2b5d8f'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#e3a72f'; g.fillRect(0, 214, 256, 10);
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(60, 140); g.quadraticCurveTo(100, 90, 128, 128); g.quadraticCurveTo(156, 90, 196, 140); g.quadraticCurveTo(156, 112, 128, 150); g.quadraticCurveTo(100, 112, 60, 140); g.fill();
  noise(g, 256, 256, 400, 0.08, () => '#000');
  const t = tex(c, true); t.repeat.set(1 / 7, 1 / 6); return t;
}
export function engineTex() {
  const [c, g] = canvas(128, 256);
  g.fillStyle = '#c9ced4'; g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#2b5d8f'; g.fillRect(0, 60, 128, 14);
  g.fillStyle = '#8c939a'; g.fillRect(0, 0, 128, 18); g.fillStyle = '#3a3f45'; g.fillRect(0, 238, 128, 18);
  noise(g, 128, 256, 400, 0.1, () => '#000');
  return tex(c);
}
export function jetBody() {
  const W = 256, H = 1024, [c, g] = canvas(W, H);
  g.fillStyle = '#7d868e'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#8b949c'; g.fillRect(0, 0, W * 0.2, H); g.fillRect(W * 0.8, 0, W * 0.2, H);                 // lighter underside
  g.fillStyle = '#2f353b'; g.fillRect(0, 0, W, H * 0.04);                                                    // radome tip
  panelLines(g, W, H, 48, 0.3);
  g.fillStyle = 'rgba(40,46,52,0.5)'; for (let i = 0; i < 40; i++) g.fillRect(rnd() * W, rnd() * H, 4, 4);    // fasteners and patches
  g.fillStyle = '#3e454c'; g.font = 'bold 26px sans-serif'; textAlong(g, 'J-5042', W * 0.33, H * 0.62, 24, '#454c53', false); textAlong(g, 'J-5042', W * 0.67, H * 0.62, 24, '#454c53', true);
  g.fillStyle = '#4a3b2a'; g.fillRect(0, H * 0.94, W, H * 0.06);                                             // heat-stained nozzle
  return tex(c, false, false);
}
export function heliBody() {
  const W = 512, H = 512, [c, g] = canvas(W, H);
  g.fillStyle = '#d62a2a'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f2f2f2'; g.fillRect(0, H * 0.55, W, H * 0.12);                                             // white band
  g.fillStyle = '#1a2430';                                                                                   // big cockpit glazing and cabin windows
  g.beginPath(); g.ellipse(W * 0.5, H * 0.13, W * 0.3, H * 0.12, 0, 0, Math.PI * 2); g.fill();
  for (const u of [0.27, 0.73]) { g.fillRect(u * W - 22, H * 0.25, 44, 60); g.fillRect(u * W - 22, H * 0.4, 44, 40); }
  textAlong(g, 'RESCUE', W * 0.2, H * 0.6, 30, '#ffffff', false); textAlong(g, 'RESCUE', W * 0.8, H * 0.6, 30, '#ffffff', true);
  panelLines(g, W, H, 64, 0.15);
  return tex(c, false, false);
}
export function gliderBody() {
  const W = 256, H = 1024, [c, g] = canvas(W, H);
  g.fillStyle = '#f8f8f6'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#18222e'; g.fillRect(W * 0.38, H * 0.12, W * 0.24, H * 0.22);   // canopy
  textAlong(g, 'HB-3GW', W * 0.3, H * 0.62, 22, '#29323c', false); textAlong(g, 'HB-3GW', W * 0.7, H * 0.62, 22, '#29323c', true);
  g.fillStyle = '#d33'; g.fillRect(0, H * 0.9, W, H * 0.04);
  return tex(c, false, false);
}
export function gliderWing() {
  const [c, g] = canvas(256, 64);
  g.fillStyle = '#f8f8f6'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#d33'; g.fillRect(224, 0, 32, 64);     // red tips (shape x runs root to tip, 0..span)
  g.strokeStyle = 'rgba(120,120,120,0.25)'; g.beginPath(); g.moveTo(0, 46); g.lineTo(256, 46); g.stroke();
  const t = tex(c); return t;
}

export function chuteTex() {          // orange-and-white parachute gores
  const [c, g] = canvas(256, 64);
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f4f1ea' : '#ef6a22'; g.fillRect(i * 32, 0, 32, 64); }
  noise(g, 256, 64, 300, 0.1, () => '#000');
  return tex(c);
}

// ---- lofted bodies (aircraft.js loft()): u runs around the section from the belly (0) up the
// right side (0.25) over the top (0.5) and down the left (0.75); v runs from the nose (0) to the tail (1)
function sideText(g, text, u, v, size, color, right) {
  g.save(); g.translate(u, v); g.rotate(right ? -Math.PI / 2 : Math.PI / 2);
  g.font = `bold ${size}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, 0, 0); g.restore();
}
function rivets(g, W, H, n, col) { g.fillStyle = col; for (let i = 0; i < n; i++) g.fillRect(rnd() * W, rnd() * H, 2, 2); }
// air-rescue helicopter: red with a white belly band, wraparound windscreen, cabin windows, sliding door
export function heliLoft() {
  const W = 1024, H = 1024, [c, g] = canvas(W, H);
  const v = (z) => z * H;                     // v: nose 0 .. tail 1
  g.fillStyle = '#c8202a'; g.fillRect(0, 0, W, H);
  const sh = g.createLinearGradient(0, 0, W, 0);  // subtle darker belly
  sh.addColorStop(0, 'rgba(0,0,0,0.25)'); sh.addColorStop(0.2, 'rgba(0,0,0,0)'); sh.addColorStop(0.8, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = sh; g.fillRect(0, 0, W, H);
  g.fillStyle = '#eef0f1'; g.fillRect(0, v(0.0), W * 0.12, v(0.62)); g.fillRect(W * 0.88, v(0.0), W * 0.12, v(0.62));   // white belly
  g.fillRect(W * 0.12, v(0.34), W * 0.76, v(0.035));                                                          // white stripe along the sides
  // glazing: wraparound windscreen over the nose, chin windows, cabin windows each side
  const glass = (x, y, w, h, r) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#2a3b4c'); gr.addColorStop(0.5, '#0f1822'); gr.addColorStop(1, '#16222e');
    g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.strokeStyle = 'rgba(20,20,20,0.9)'; g.lineWidth = 3; g.stroke(); };
  glass(W * 0.17, v(0.02), W * 0.66, v(0.13), 30);       // windscreen, both sides and the top
  glass(W * 0.05, v(0.05), W * 0.1, v(0.08), 14); glass(W * 0.85, v(0.05), W * 0.1, v(0.08), 14);   // chin windows
  for (const u of [0.25, 0.75]) { glass(W * u - 60, v(0.17), 120, v(0.08), 10); glass(W * u - 60, v(0.265), 120, v(0.065), 10); }
  // sliding door outlines and handles
  g.strokeStyle = 'rgba(30,10,10,0.7)'; g.lineWidth = 3;
  for (const u of [0.25, 0.75]) { g.strokeRect(W * u - 80, v(0.16), 160, v(0.2)); g.fillStyle = '#222'; g.fillRect(W * u + (u < 0.5 ? 50 : -62), v(0.27), 12, 4); }
  sideText(g, 'RESCUE', W * 0.25, v(0.5), 44, '#ffffff', true); sideText(g, 'RESCUE', W * 0.75, v(0.5), 44, '#ffffff', false);
  sideText(g, 'HB-ZRX', W * 0.25, v(0.8), 26, '#ffffff', true); sideText(g, 'HB-ZRX', W * 0.75, v(0.8), 26, '#ffffff', false);
  panelLines(g, W, H, 96, 0.22); rivets(g, W, H, 500, 'rgba(60,10,10,0.35)');
  g.fillStyle = 'rgba(30,30,30,0.55)'; g.fillRect(W * 0.42, v(0.36), W * 0.16, v(0.08));     // exhaust staining behind the engines
  return tex(c, false, false);
}
// fighter: two-tone grey, darker radome, anti-glare panel, panel lines, low-visibility numbers
export function jetLoft() {
  const W = 1024, H = 1024, [c, g] = canvas(W, H);
  const v = (z) => z * H;
  const gr = g.createLinearGradient(0, 0, W, 0);   // light belly, darker grey back
  gr.addColorStop(0, '#a9b0b6'); gr.addColorStop(0.2, '#9aa2a9'); gr.addColorStop(0.32, '#7b848c'); gr.addColorStop(0.5, '#6f7880');
  gr.addColorStop(0.68, '#7b848c'); gr.addColorStop(0.8, '#9aa2a9'); gr.addColorStop(1, '#a9b0b6');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = '#4c535a'; g.fillRect(0, 0, W, v(0.075));                                   // radome
  g.fillStyle = '#3a4046'; g.fillRect(W * 0.42, v(0.075), W * 0.16, v(0.07));               // anti-glare panel ahead of the canopy
  panelLines(g, W, H, 64, 0.3); rivets(g, W, H, 900, 'rgba(40,45,50,0.4)');
  // walkway and access panels
  g.strokeStyle = 'rgba(40,45,50,0.45)'; g.lineWidth = 2;
  for (let i = 0; i < 26; i++) { const x = rnd() * W, y = v(0.15 + rnd() * 0.7); g.strokeRect(x, y, 20 + rnd() * 50, 16 + rnd() * 40); }
  sideText(g, '07', W * 0.25, v(0.3), 40, '#59616a', true); sideText(g, '07', W * 0.75, v(0.3), 40, '#59616a', false);
  g.fillStyle = '#3d3328'; g.fillRect(0, v(0.93), W, v(0.07));                               // heat-stained tail
  return tex(c, false, false);
}
export function nozzleTex() {
  const [c, g] = canvas(256, 64);
  for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#3a3631' : '#4a443c'; g.fillRect(i * 16, 0, 16, 64); }   // petals
  const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(110,70,30,0.5)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 64);
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; return t;
}
