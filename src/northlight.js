// Lapland, Christmas Eve: the light. The sun never rises at Pallas in late December, so there is only a blue dusk with
// rose along the southern horizon, then moonlight, stars and the northern lights. This file holds the aurora (worked out
// a quarter at a time into a small picture of the whole sky, which the sky, the ice and the snow all read) and the
// shader of the snow-covered ground.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, SHADOW, BOUNCE, BNC, BNC_SUN } from './glsl.js';
import { PHOTO } from './world.js';
import { loadTex, stamped } from './teximg.js';

// sky picture <-> direction: the whole upper half of the sky on a disc, straight up in the middle
export const AUR = /* glsl */ `
  uniform sampler2D tAur; uniform vec3 uAur;
  vec3 auroraAt(vec3 d){ float h = max(d.y, 0.0); return texture2D(tAur, d.xz / (1.0 + h) * 0.5 + 0.5).rgb * smoothstep(-0.02, 0.05, d.y); }`;
// lamp light lying on the snow round the village: a picture of the ground from above (square-rooted, times 3)
export const LAMPS = /* glsl */ `
  uniform sampler2D tGlow; uniform vec4 uGlowR; uniform float uGlowY;
  float lampH(float y){ return exp(-max(0.0, y - uGlowY - 5.0) / 15.0); }
  vec3 lampAt(vec2 p){ vec2 q = (p - uGlowR.xy) / uGlowR.zw; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec3(0.0); vec3 g = texture2D(tGlow, q).rgb; return g * g * 3.0; }
  // and six single pools of light out in the wild: fires, lit homes, lamps along the piste (z: 1 over radius squared, w: height of the ground there)
  uniform vec4 uPool[6]; uniform vec3 uPoolC[6];
  vec3 poolAt(vec3 p){ vec3 c = vec3(0.0); for (int i = 0; i < 6; i++) { if (uPoolC[i].r <= 0.0) break; vec2 d = p.xz - uPool[i].xy; float q = dot(d, d) * uPool[i].z; if (q < 6.0) { float e = 1.0 - q / 6.0; c += uPoolC[i] * e * e / (1.0 + 2.2 * q) * exp(-max(0.0, p.y - uPool[i].w - 7.0) / 15.0); } } return c; }
  float trodAt(vec2 p){ vec2 q = (p - uGlowR.xy) / uGlowR.zw; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0; return 1.0 - texture2D(tGlow, q).a; }`;

export function northUniforms() {
  const b = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); b.needsUpdate = true;
  return { tAur: { value: b }, uAur: { value: new THREE.Vector3() }, tGlow: { value: b }, uGlowR: { value: new THREE.Vector4(0, 0, 1, 1) }, uGlowY: { value: 0 }, uPool: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -1e6, 1, 0)) }, uPoolC: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uRing: { value: new THREE.Vector4(0, -1e6, 1, 0) } };
}

export class Aurora {
  constructor(renderer, uniforms) {
    this.r = renderer; this.u = uniforms; const N = this.N = 512;
    this.rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 }, uJ: { value: 0 }, uW: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `precision highp float; uniform float uT, uK, uJ, uW; varying vec2 vU;
        float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
        // one hanging curtain: a sharp lower fold line that wanders east to west, its light trailing off to one side,
        // combed into rays that travel along it
        float curtain(vec2 p, float at, float sd, float w){
          float x = p.x + sd * 7.0, f = p.y - at - 0.42 * sin(x * 0.55 + uT * 0.021 + sd) - 0.24 * sin(x * 1.35 - uT * 0.037 + sd * 3.0) - 0.75 * (vn(vec2(x * 0.42 + uT * 0.016, sd * 9.0 + uT * 0.011)) - 0.5) - 0.12 * sin(x * 3.7 + uT * 0.11);
          float a0 = smoothstep(-0.17, 0.02, f), a = a0 * a0 * exp(-max(f, 0.0) / w), ray = 0.32 + 0.95 * pow(max(vn(vec2(x * 5.5 + uT * 0.16, uT * 0.12 + sd * 5.0)), 0.001), 1.6) + 0.5 * vn(vec2(x * 17.0 - uT * 0.28, sd * 3.0));
          return a * ray * smoothstep(0.18, 0.62, vn(vec2(x * 0.28 - uT * 0.013, sd * 4.0 + uT * 0.017)) + 0.12);
        }
        void main(){
          vec2 q = vU * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0 || uK < 0.004) { gl_FragColor = vec4(0.0); return; }
          vec3 d = vec3(2.0 * q.x, 1.0 - r2, 2.0 * q.y) / (1.0 + r2); if (d.y < 0.012) { gl_FragColor = vec4(0.0); return; }
          vec2 e = d.xz / (d.y + 0.10); vec3 c = vec3(0.0); float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uJ);
          for (int i = 0; i < 30; i++) {
            float t = (float(i) + jit) / 30.0, z = 0.78 + 1.05 * t * t + 0.35 * t; vec2 p = e * z; p.y = -p.y;      // north is up the picture
            float g = curtain(p, 1.05, 0.7, 0.10) + 0.75 * curtain(p, 2.3, 2.3, 0.13) + 0.6 * curtain(p, -0.35, 4.1, 0.09) + 0.35 * curtain(p, 4.1, 6.6, 0.2);
            float foot = smoothstep(0.0, 0.06, t), up = exp(-t * 3.4);
            c += g * foot * (vec3(0.10, 0.95, 0.42) * up + vec3(0.42, 0.16, 0.62) * smoothstep(0.12, 0.55, t) * exp(-t * 1.7) * 0.55 + vec3(0.9, 0.25, 0.42) * smoothstep(0.10, 0.0, t) * 0.35);
          }
          float veil = vn(e * 0.7 + uT * 0.01) * vn(e * vec2(1.7, 0.6) - uT * 0.013);
          c = c * 0.077 + vec3(0.02, 0.10, 0.055) * veil * smoothstep(-2.5, 1.5, -e.y);
          c = c * uK * smoothstep(0.012, 0.16, d.y); if (!(c.r + c.g + c.b < 40.0) || !(c.r + c.g + c.b >= 0.0)) c = vec3(0.0);
          gl_FragColor = vec4(c, uW);
        }`, transparent: true });
    this.scene = new THREE.Scene(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); q.frustumCulled = false; this.scene.add(q); this.cam = new THREE.Camera(); this.n = 0; uniforms.tAur.value = this.rt.texture;
  }
  // a quarter of the picture each frame
  update(t, k) {
    const R = this.r, U = this.mat.uniforms, N = this.N, first = !this.n, q = this.n++ % 4; U.uK.value = k; if (q === 0 || first) { U.uT.value = t; U.uJ.value = (this.n * 0.618) % 1; } U.uW.value = this.n < 6 ? 1 : 0.22;
    this.u.uAur.value.set(0.013, 0.050, 0.033).multiplyScalar(k * (0.85 + 0.15 * Math.sin(t * 0.31) + 0.1 * Math.sin(t * 0.83)));
    if (k < 0.004 && this.off) return; this.off = k < 0.004 && this.n > 8;
    const o = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false; if (!first) { this.rt.scissorTest = true; this.rt.scissor.set(0, q * N / 4, N, N / 4); } else this.rt.scissorTest = false;
    R.setRenderTarget(this.rt); if (first) { const cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); R.setClearColor(0, 1); R.clear(); R.setClearColor(cc, ca); } R.render(this.scene, this.cam); R.setRenderTarget(o); R.autoClear = ac;
  }
}

// ---------------------------------------------------------------- the ground: snow over the real shape of the land
export function snowMaterial(uniforms, landTex) {
  const P = `data/lapland/`, a = loadTex(stamped(PHOTO.groundA || `${P}ground_a.webp`), { neutral: [128, 128, 128], flipY: false, wrap: false, aniso: 8 });
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({}, uniforms, { uPhoto: { value: landTex }, uGA: { value: a }, uSnow: { value: loadTex(stamped(`${P}textures/snow.webp`), { neutral: [128, 128, 110], flipY: false, aniso: 8 }) }, uTracks: { value: loadTex(stamped(`${P}textures/tracks.webp`), { neutral: [128, 128, 0], flipY: false, aniso: 4 }) }, uPhotoRect: { value: new THREE.Vector4(PHOTO.x0, PHOTO.z0, PHOTO.w, PHOTO.h) } }),
    vertexShader: /* glsl */ `
      ${BOUNCE}
      varying vec4 vBn; varying vec3 vW; varying vec3 vN;
      void main(){ vW = position; vN = normal; vBn = bounceAt(position.xz); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float; varying vec3 vW; varying vec3 vN;
      uniform sampler2D uPhoto, uGA, uSnow, uTracks; uniform vec4 uPhotoRect; uniform float uTreeFar, uTAA, uFr; uniform vec4 uRing;
      ${NOISE}
      ${ATMOS}
      ${SHADOW}
      ${AUR}
      ${LAMPS}
      varying vec4 vBn;
      ${BNC}
      ${BNC_SUN}
      // distance to the nearest fracture between plates of ice, in cells
      float plates(vec2 p){ vec2 i = floor(p), f = fract(p), mr = vec2(0.0), mg = vec2(0.0); float md = 8.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = vec2(hash12(i + g), hash12(i + g + 37.0)), r = g + o - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
        md = 8.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = mg + vec2(float(x), float(y)), o = vec2(hash12(i + g), hash12(i + g + 37.0)), r = g + o - f; if (dot(mr - r, mr - r) > 0.0001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); } return md; }
      void main(){
        vec2 u = (vW.xz - uPhotoRect.xy) / uPhotoRect.zw; vec3 e = cameraPosition - vW; float dist = length(e); vec3 v = e / dist;
        vec3 A = texture2D(uGA, u).rgb, B = texture2D(uPhoto, u).rgb; vec2 nx = (A.rg - 0.50196) * 2.0; vec3 n = normalize(vec3(nx.x, sqrt(max(0.05, 1.0 - dot(nx, nx))), nx.y));
        float cov = B.r, op = A.b, ice = smoothstep(0.2, 0.42, B.b), lake = smoothstep(0.62, 0.86, B.b), foot = length(fwidth(vW.xz));
        float scour = smoothstep(0.45, 0.78, op + 0.16 * (vnoise(vW.xz * 0.021) - 0.5)) * (1.0 - cov), nearK = 1.0 - smoothstep(300.0, 1100.0, dist), fineK = 1.0 - smoothstep(60.0, 260.0, dist);
        // where people, sledges and hooves have been: packed, scuffed and a little grey, with a ragged edge
        float trod = trodAt(vW.xz); if (trod > 0.0) { trod = smoothstep(0.25, 0.75, trod + 0.5 * (vnoise(vW.xz * 0.35) - 0.5)); }
        // runner tracks round the nearest home: two grooves and the scuffed line of hooves between them, a few rounds deep
        { vec2 q = vW.xz - uRing.xy; float r0 = length(q); if (r0 < uRing.z * 1.4 && r0 > uRing.z * 0.6 && foot < 2.5) { float e0 = r0 - uRing.z * (1.0 + 0.07 * sin(3.0 * atan(q.y, q.x) + uRing.w)) + 0.5 * (vnoise(vW.xz * 0.08) - 0.5), w = 0.32 + foot * 0.6, k = 0.0; for (int i = 0; i < 2; i++) { float e = e0 + (i == 0 ? 0.0 : 0.9 + 1.3 * (vnoise(vW.xz * 0.03 + 5.0) - 0.5)); k = max(k, smoothstep(w, 0.0, abs(abs(e) - 1.15)) * (i == 0 ? 1.0 : 0.6)); } k = max(k, 0.55 * smoothstep(1.5, 0.5, abs(e0)) * smoothstep(0.35, 0.65, vnoise(vW.xz * 0.9))); trod = max(trod, k * (1.0 - smoothstep(1.0, 2.5, foot)) * 1.5); } }
        // the small shape of the snow, read as a slope: great drifts, then ribs the wind has cut (tools/snow), long along the wind and blunt towards it, then their ripples. Deep and soft among the trees, hard and sharp on the open fell
        float dip = 0.0, print_ = 0.0;
        if (dist < 3200.0) {
          const mat2 R1 = mat2(0.956, 0.292, -0.292, 0.956), R2 = mat2(0.978, -0.208, 0.208, 0.978); vec2 P = vW.xz + 5.0 * vec2(vnoise(vW.xz * 0.011), vnoise(vW.xz * 0.013 + 9.0));
          float open = 1.0 - smoothstep(0.05, 0.6, cov), rib = mix(0.55, 1.25, max(scour, lake * 0.55)) * mix(0.30, 1.0, open), far = 1.0 - smoothstep(1800.0, 3200.0, dist);
          vec3 a0 = texture2D(uSnow, R1 * P / 211.0).rgb, a1 = texture2D(uSnow, P / 47.0 + 0.37).rgb; vec2 g = ((a0.rg - 0.50196) * R1 * 1.15 * (1.0 - 0.5 * lake) + (a1.rg - 0.50196) * 1.75 * rib) * far; dip = ((a0.b - 0.42) * 0.8 + (a1.b - 0.42) * rib) * far;
          if (dist < 520.0) { float k = 1.0 - smoothstep(240.0, 520.0, dist); vec3 a2 = texture2D(uSnow, R2 * P / 11.3).rgb; g += (a2.rg - 0.50196) * R2 * 1.7 * max(rib, 0.5) * k; dip += (a2.b - 0.42) * 0.5 * rib * k; }
          // who went by: skis, a fox and a hare, reindeer, snowshoes; here and there, and never where it is steep, wooded or trodden already
          if (dist < 290.0 && ice < 0.3 && trod < 0.2) { vec2 cp = vW.xz / 46.0, ci = floor(cp), cf = (cp - ci - 0.5) * 46.0; float h1 = hash12(ci + 3.0), h2 = hash12(ci + 51.0); if (h1 < 0.42) { float an = h2 * 6.2832; mat2 T = mat2(cos(an), sin(an), -sin(an), cos(an)); vec2 tq = T * cf / 40.0; if (max(abs(tq.x), abs(tq.y)) < 0.5) { float w4 = floor(h1 / 0.42 * 4.0); vec2 qd = vec2(mod(w4, 2.0), floor(w4 / 2.0)); vec3 tk = textureGrad(uTracks, (tq + 0.5 + qd) * 0.5, T * dFdx(vW.xz) / 80.0, T * dFdy(vW.xz) / 80.0).rgb; float tkK = (1.0 - smoothstep(150.0, 290.0, dist)) * smoothstep(0.30, 0.12, 1.0 - n.y) * (1.0 - smoothstep(0.35, 0.7, cov)); g = mix(g, g * 0.6 + (tk.rg - 0.50196) * T * 3.6, min(1.0, tk.b * 2.0 + 0.4) * tkK); print_ = tk.b * tkK; } } }
          g *= 1.0 - 0.7 * trod; if (trod > 0.01 && fineK > 0.0) { vec2 p2 = vW.xz * 1.15; float f0 = vnoise(p2) + 0.5 * vnoise(p2 * 2.3 + 3.0); g += trod * fineK * 0.34 * vec2(vnoise(p2 + vec2(0.4, 0.0)) + 0.5 * vnoise(p2 * 2.3 + vec2(3.9, 3.0)) - f0, vnoise(p2 + vec2(0.0, 0.4)) + 0.5 * vnoise(p2 * 2.3 + vec2(3.0, 3.9)) - f0); } n = normalize(vec3(n.x - g.x * n.y, n.y, n.z - g.y * n.y));
        }
        // what shows through the snow: rock on the steeps and the blown crests, dark in the moonlight, dusted white on every ledge
        float fA = smoothstep(0.22, 1.1, foot), fB = smoothstep(0.08, 0.45, foot);           // from high up the small breaks run together instead of sparkling
        float rn = vnoise(vW.xz * 0.034 + vW.y * 0.03) * 0.34 + vnoise(vW.xz * 0.11 + vW.y * 0.09) * 0.36 + mix(vnoise(vW.xz * 0.37 + vW.y * 0.31), 0.5, fA) * 0.2 + mix(vnoise(vW.xz * 1.4 + vW.y), 0.5, fB) * 0.1;
        float st = vnoise(vW.xz * 0.23 + 3.0) * 0.5 + vnoise(vW.xz * 0.71 + vW.y * 0.4) * 0.5; float rock = max(smoothstep(0.56, 0.78, B.g + (rn - 0.5) * 1.15 - 0.06), smoothstep(0.20, 0.5, B.g) * mix(smoothstep(0.66, 0.76, st) * 0.72, 0.12, smoothstep(0.18, 0.7, foot))) * (1.0 - ice);
        vec3 snow = vec3(0.83, 0.88, 0.95), stone = vec3(0.165, 0.158, 0.16) * (0.45 + 1.1 * rn);
        if (rock > 0.01) { // (ledges and chutes run across and down the face: read along east-west or north-south, whichever the face looks along)
          vec2 fa = abs((A.rg - 0.50196) * 2.0); float fw = smoothstep(-0.12, 0.12, fa.x - fa.y), wv = 5.0 * vnoise(vW.xz * 0.033) + 1.4 * vnoise(vW.xz * 0.15 + 4.0), wa = 34.0 * vnoise(vW.xz * 0.028 + 8.0) + 9.0 * vnoise(vW.xz * 0.12 + 2.0), led = 0.0, chute = 0.0;
          for (int k = 0; k < 2; k++) { float wk = k == 0 ? 1.0 - fw : fw; if (wk < 0.01) continue; float al = (k == 0 ? vW.x + 0.3 * vW.z : vW.z - 0.3 * vW.x) + wa;
            led += wk * (vnoise(vec2(vW.y * 0.34 + wv, al * 0.045)) * 0.6 + mix(vnoise(vec2(vW.y * 1.1, al * 0.12)), 0.5, fA) * 0.4); chute += wk * (vnoise(vec2(al * 0.10, vW.y * 0.012 + 3.0)) * 0.6 + mix(vnoise(vec2(al * 0.33, vW.y * 0.04)), 0.5, fA * 0.7) * 0.4); }
          float stp = 1.0 - n.y; stone *= 0.7 + 0.6 * smoothstep(0.35, 0.6, led); stone = mix(stone, snow * 0.96, clamp((smoothstep(0.46, 0.70, led + 0.25 * (vnoise(vW.xz * 0.21) - 0.5)) * 0.8 + smoothstep(0.52, 0.78, chute) * 0.55) * smoothstep(0.75, 0.35, stp), 0.0, 0.9)); }
        vec3 alb = mix(snow, stone, rock * 0.95); alb *= 1.0 - trod * (0.07 + 0.10 * vnoise(vW.xz * 0.6) + 0.06 * vnoise(vW.xz * 2.1) * nearK);
        alb *= 1.0 + 0.16 * clamp(dip, -0.6, 0.6) * (1.0 - rock); alb *= mix(vec3(1.0), vec3(0.52, 0.64, 0.82), print_);      // (hollows and footprints are a shade deeper and bluer)
        // light: the moon wraps a little round soft snow, the sky fills from above, hollows keep their blue
        float sh = sunShadow(vW + vec3(0.0, 1.2, 0.0), 0.0006); if (dist < 420.0) sh = 0.34 * sh + 0.22 * (sunShadow(vW + vec3(0.9, 1.2, 0.4), 0.0006) + sunShadow(vW + vec3(-0.8, 1.2, 0.6), 0.0006) + sunShadow(vW + vec3(0.1, 1.2, -1.0), 0.0006)); float nl = dot(n, uSunDir), wrap = clamp((nl + 0.10) / 1.10, 0.0, 1.0), cs = cloudShadow(vW.xz);
        float ao = mix(0.62, 1.10, smoothstep(0.12, 0.85, op)) * (1.0 - 0.42 * cov);
        vec3 amb = mix(uHaze * 0.72, uSkyColor * 1.25, 0.55 + 0.45 * n.y) + uAur * (0.45 + 0.55 * n.y) + bncSun(vBn, n) * 0.9; vec3 key = uSunColor * (1.0 - 0.6 * cs);
        vec3 c = alb * (amb * ao + key * wrap * sh);
        vec3 lamp = (lampAt(vW.xz) + poolAt(vW)) * 0.42; c += alb * lamp * (0.75 + 0.25 * n.y);
        // ---- ice: mostly under wind-packed snow, swept clear in long dark lanes, cracked and mirror-smooth
        if (ice > 0.01) {
          vec2 q = vec2(vW.x * 0.94 + vW.z * 0.34, vW.z * 0.94 - vW.x * 0.34); float sw = vnoise(q * vec2(0.0042, 0.0115)) * 0.55 + vnoise(q * vec2(0.012, 0.05) + 3.0) * 0.3 + vnoise(q * vec2(0.09, 0.3)) * 0.15, clearI = smoothstep(0.49, 0.63, sw + 0.05 * (1.0 - lake) + 0.07 * (vnoise(vW.xz * 0.33) - 0.5) + 0.05 * (vnoise(q * vec2(0.35, 1.3)) - 0.5)) * ice; clearI *= 1.0 - 0.72 * smoothstep(1.5, 9.0, foot);
          if (clearI > 0.004) {
            // fractures: long straight ones between great plates, a finer net inside, white where the ice has healed; bubbles frozen in
            vec2 wq = vW.xz + (vnoise(vW.xz * 0.035) - 0.5) * 9.0; float wd = 0.10 + foot * 0.55, crack = 0.0; if (foot < 3.0) { crack = smoothstep(wd, 0.0, plates(wq * vec2(0.013, 0.021)) / 0.016) * (0.55 + 0.45 * vnoise(vW.xz * 0.06)); if (foot < 0.8) crack = max(crack, 0.55 * smoothstep(wd * 0.7, 0.0, plates(vW.xz * 0.066 + 7.0) / 0.066) * smoothstep(0.35, 0.65, vnoise(vW.xz * 0.028 + 9.0)) * (1.0 - foot / 0.8)); crack *= 1.0 - smoothstep(1.2, 3.0, foot) * 0.8; }
            float bub = smoothstep(0.62, 0.9, vnoise(vW.xz * 0.55)) * 0.30 * (1.0 - smoothstep(0.4, 1.5, foot)) + 0.55 * smoothstep(0.35, 0.8, vnoise(vW.xz * 0.03 + 2.0) * 0.6 + vnoise(vW.xz * 0.11) * 0.4);
            vec3 ni = normalize(vec3((vnoise(vW.xz * 0.21) - 0.5) * 0.012, 1.0, (vnoise(vW.xz * 0.21 + 5.0) - 0.5) * 0.012)), r = reflect(-v, ni); r.y = abs(r.y);
            float f = 0.045 + 0.955 * pow(1.0 - clamp(dot(ni, v), 0.0, 1.0), 4.2); vec3 sky = mix(uHaze * 1.15, uSkyColor * 0.8, pow(clamp(r.y, 0.0, 1.0), 0.45)) + auroraAt(r) * 1.0;
            vec3 body = mix(vec3(0.010, 0.036, 0.058), vec3(0.060, 0.135, 0.185), bub) * (amb * 1.7 + key * 0.35), ic = mix(body, sky, f) + crack * vec3(0.34, 0.43, 0.50) * (amb + key * 0.3) + uSunColor * sh * (pow(max(dot(r, uSunDir), 0.0), 420.0) * 3.2 + pow(max(dot(r, uSunDir), 0.0), 40.0) * 0.22);
            // lamps and lit windows drawn down into the ice as long soft streaks
            vec3 st = vec3(0.0); for (int i = 1; i < 5; i++) st += lampAt(vW.xz - v.xz / max(length(v.xz), 0.05) * float(i) * float(i) * 14.0); ic += st * f * 0.30 + lamp * 0.06;
            c = mix(c, ic, clearI * 0.97);
          }
        }
        // ---- far forest: beyond the standing trees the same woods as a grain of dark boughs and white crowns
        float fr = smoothstep(uTreeFar * 0.70, uTreeFar, dist);
        if (fr > 0.002 && cov > 0.02) {
          vec2 q = vW.xz * 0.105; float g1 = vnoise(q), g2 = vnoise(q * 2.3 + 4.0), sharp = clamp(1.4 - foot * 0.12, 0.0, 1.0), cr = mix(cov * 0.9, smoothstep(0.62 - cov * 0.62, 0.80 - cov * 0.62, g1 * 0.6 + g2 * 0.4), sharp);
          vec3 wood = mix(vec3(0.028, 0.045, 0.052), vec3(0.50, 0.56, 0.64), mix(0.40, smoothstep(0.35, 0.8, g2), sharp)); float wl = clamp((dot(normalize(n + vec3(0.0, 0.1, 0.0)), uSunDir) + 0.35) / 1.35, 0.0, 1.0);
          c = mix(c, wood * (amb * 0.85 + key * wl * 0.72 + lamp), cr * fr * 0.96);
        }
        // ---- snow crystals: single flakes that catch the moon, never twice from the same place
        if (dist < 150.0 && rock < 0.5) {
          vec2 cl = floor(vW.xz / 0.22); float r1 = hash12(cl), r2 = hash12(cl + 17.0); vec3 m = normalize(vec3(r1 - 0.5, 0.55, r2 - 0.5)), hv = normalize(uSunDir + v);
          float s = smoothstep(0.9965, 1.0, dot(m, hv)) * smoothstep(0.75, 0.9, hash12(cl + 5.0)) * smoothstep(0.55, 0.1, length(fract(vW.xz / 0.22) - 0.5)); c += s * (uSunColor * sh * 5.0 + lamp * 3.0 + uAur * 4.0) * (1.0 - smoothstep(40.0, 150.0, dist)) * (1.0 - ice * 0.7);
        }
        gl_FragColor = vec4(applyHaze(c, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
