// Real waves. Wind over a lake raises waves of many lengths at once, and each length runs at its own speed (w^2 = g k), which is why water never looks
// like moving noise. Here some fifty of them, spread about the wind the way measured lake waves are (few long ones, a peak, then ever smaller ripples),
// are summed once a frame into a small square that repeats without a seam, and every lake, bay and river reads its slopes from it. As a picture with
// smaller copies, it also knows by itself what is too fine to see from afar. A second small picture holds the net of light the ripples cast on the bed.
// (A repeating tile of travelling sines is an old idea, done well in iamtechartist/water-world, MIT; this is our own version for lakes and wind.)
import * as THREE from 'three';

export const TA = 52, TB = 11.3;                 // metres a side: the long waves' tile, the ripples' tile
const G = 9.81, NA = 26, NB = 26, WIND = [-0.4856, 0.8742];      // (the wind that moves clouds and trees)
export const SLOPE_A = 0.0060, SLOPE_B = 0.0105;      // mean square slope of each at full wind (Cox and Munk, about 5 m/s)

function rng(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function choose(n, L, lo, hi, peak, mss, R) {
  const out = [], used = new Set(), base = Math.atan2(WIND[1], WIND[0]), k0 = 2 * Math.PI / L; let sum = 0;
  for (let i = 0; i < n; i++) for (let tries = 0; tries < 300; tries++) {
    const m = lo * (hi / lo) ** ((i + R()) / n), th = base + (R() + R() + R() - 1.5) * (0.75 + 0.7 * m / hi), a = Math.round(m * Math.cos(th)), b = Math.round(m * Math.sin(th)), id = a + ',' + b;
    if ((!a && !b) || used.has(id)) continue; used.add(id); const k = Math.hypot(a, b) * k0, s = Math.exp(-0.62 * (peak / Math.hypot(a, b)) ** 4) * (0.6 + 0.8 * R()); sum += s * s / 2; out.push([a * k0, b * k0, s / k, Math.sqrt(G * k + 7.4e-5 * k ** 3), R() * 6.2832]); break;
  }
  const g = Math.sqrt(mss / sum); for (const w of out) w[2] *= g; return out;
}

export class Waves {
  constructor(size = 256) {
    const R = rng(20), A = choose(NA, TA, 1.5, 15, 5.2, SLOPE_A, R), B = choose(NB, TB, 2.2, 21, 2.5, SLOPE_B, R), all = [...A, ...B], v4 = all.map((w) => new THREE.Vector4(w[0], w[1], w[2], w[3])), ph = all.map((w) => w[4]);
    const rt = (n) => { const t = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }); t.texture.anisotropy = 4; return t; };
    this.a = rt(size); this.b = rt(128); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const head = `precision highp float; uniform vec4 uW[${NA + NB}]; uniform float uP[${NA + NB}]; uniform float uT; varying vec2 vUv;`, u = { uW: { value: v4 }, uP: { value: ph }, uT: { value: 0 } }, vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.slope = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: vs, fragmentShader: `${head}
      void main(){ vec2 a = vec2(0.0), b = vec2(0.0), p = vUv * ${TA.toFixed(2)}, q = vUv * ${TB.toFixed(2)};
        for (int i = 0; i < ${NA}; i++) { vec4 w = uW[i]; float s = dot(w.xy, p) - w.w * uT + uP[i]; a += w.xy * w.z * (cos(s) + 0.22 * cos(2.0 * s)); }      // (crests a little sharper than troughs)
        for (int i = ${NA}; i < ${NA + NB}; i++) { vec4 w = uW[i]; b += w.xy * w.z * cos(dot(w.xy, q) - w.w * uT + uP[i]); }
        gl_FragColor = vec4(a, b); }` });
    // light on the bed: where the surface bends like a lens it gathers the sun. Brightness = how much a small square of light has shrunk on its way down
    this.light = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: vs, fragmentShader: `${head}
      void main(){ vec3 h = vec3(0.0); vec2 q = vUv * ${TB.toFixed(2)};
        for (int i = ${NA}; i < ${NA + 17}; i++) { vec4 w = uW[i]; float s = w.z * sin(dot(w.xy, q) - w.w * uT + uP[i]); h -= vec3(w.x * w.x, w.x * w.y, w.y * w.y) * s; }
        float d = 0.95, j = abs((1.0 + d * h.x) * (1.0 + d * h.z) - d * d * h.y * h.y); gl_FragColor = vec4(min(1.0 / (j + 0.16), 4.5) / 1.18, 0.0, 0.0, 1.0); }` });
    this.uT = u.uT; this.tex = this.a.texture; this.net = this.b.texture; this.n = 0;
  }
  update(r, t, bed) {
    const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; this.uT.value = t % 3600; this.quad.material = this.slope; r.setRenderTarget(this.a); r.render(this.scene, this.cam);
    if (bed && (this.n++ & 1) === 0) { this.quad.material = this.light; r.setRenderTarget(this.b); r.render(this.scene, this.cam); } r.setRenderTarget(old); r.autoClear = ac;
  }
}

// what the lake mirrors: the land with its woods standing on it (each map's wood.webp). heightTex: r = height, g = which lake
export function mirrorLand(heightTex, url, done) {
  fetch(url).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b, { colorSpaceConversion: 'none' })).then(async (bmp) => {
    if (!bmp) return; const { data, width: W, height: H } = heightTex.image, c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0); const p = x.getImageData(0, 0, c.width, c.height).data, out = new Uint16Array(W * H), F = THREE.DataUtils;
    for (let j = 0; j < H; j++) { const pj = Math.min(c.height - 1, Math.floor((j + 0.5) / H * c.height)) * c.width; for (let i = 0; i < W; i++) { const k = j * W + i, w = p[(pj + Math.min(c.width - 1, Math.floor((i + 0.5) / W * c.width))) * 4]; out[k] = w > 50 ? F.toHalfFloat(F.fromHalfFloat(data[k * 2]) + (w - 50) / 205 * 21) : data[k * 2]; } if ((j & 127) === 127) await new Promise((ok) => setTimeout(ok, 0)); }
    const t = new THREE.DataTexture(out, W, H, THREE.RedFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; done(t);
  }).catch(() => {});
}
