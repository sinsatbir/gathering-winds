// Light, second helping: what the finished picture and the land get on top of the plain sunlight. Each part can be switched off
// (Settings › Graphics › Light), and costs nothing while it is off.
//   LandShade  the mountains' own shadow: valleys stay blue and dim while the peaks still catch the sun. Worked out from the map's heights
//              into a small picture of the whole map, only when the sun has moved on; every shader then reads one point of it
//   CastShade  what trees and houses cast on the ground round the flock, redrawn only when the flock or the sun has moved on
//   Finish     soft shade where little sky can reach (ambient occlusion), rays of sun, and the film colours of each map
import * as THREE from 'three';
import { CHAPTER, MAP, groundAt } from './world.js';

const VUV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc2 = new THREE.Scene(); quad.frustumCulled = false; sc2.add(quad);
const draw = (r, mat, to) => { quad.material = mat; r.setRenderTarget(to); r.render(sc2, cam2); };
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const full = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VUV, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });

// ---------------------------------------------------------------- the mountains' shadow
export class LandShade {
  constructor(u) {
    this.u = u; const W = MAP.x1 - MAP.x0, L = Math.abs(MAP.z0 - MAP.z1), k = 640 / Math.max(W, L);
    this.rt = [0, 1].map(() => new THREE.WebGLRenderTarget(Math.round(W * k), Math.round(L * k), { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter })); this.i = 0; this.L = new THREE.Vector3(0, 9, 0);
    this.tmp = this.rt[0].clone(); this.soft = full({ tS: { value: null }, uD: { value: new THREE.Vector2() } }, `uniform sampler2D tS; uniform vec2 uD; varying vec2 vUv; void main(){ vec3 c = texture2D(tS, vUv).rgb * 0.227; for (int i = 1; i < 3; i++) { float o = i == 1 ? 1.385 : 3.231, w = i == 1 ? 0.316 : 0.0703; c += (texture2D(tS, vUv + uD * o).rgb + texture2D(tS, vUv - uD * o).rgb) * w; } gl_FragColor = vec4(c, 1.0); }`);
    const x0 = Math.min(MAP.x0, MAP.x1), z0 = Math.min(MAP.z0, MAP.z1); u.uLandRect.value.set(x0, z0, W, L); this.on = true;
    this.mat = full({ uH: u.uWaterTex, uMin: u.uWaterMin, uSize: u.uWaterSize, uS: { value: new THREE.Vector3() }, uR: u.uLandRect }, `uniform sampler2D uH; uniform vec2 uMin, uSize; uniform vec3 uS; uniform vec4 uR; varying vec2 vUv;
      float h(vec2 p){ return textureLod(uH, (p - uMin) / uSize, 0.0).r; }
      void main(){ vec2 p = uR.xy + vUv * uR.zw, d = normalize(uS.xz); float up = uS.y / max(length(uS.xz), 0.05), y = h(p) + 6.0, t = 45.0, open = 1.0;
        // along the way to the sun: how far the ray clears the ground, against how far it has come (the sun is half a degree wide, and the air blurs more)
        for (int i = 0; i < 46; i++) { vec2 q = p + d * t; vec2 e = abs((q - uR.xy) / uR.zw - 0.5); if (max(e.x, e.y) > 0.5) break; open = min(open, (y + up * t - h(q)) / t); t *= 1.115; if (t > 9000.0) break; }
        gl_FragColor = vec4(vec3(1.0 - smoothstep(-0.03, 0.055, open)), 1.0); }`);
  }
  update(r, on, day) {
    const u = this.u, S = u.uSunDir.value, k = on ? day : 0; u.uLandOn.value = k; if (k < 0.02) return;
    if (this.L.dot(S) > 0.99997) return; this.L.copy(S); const rt = r.getRenderTarget(); this.mat.uniforms.uS.value.copy(S); this.i ^= 1; const T = this.rt[this.i], q = this.soft.uniforms; draw(r, this.mat, T); q.tS.value = T.texture; q.uD.value.set(1 / T.width, 0); draw(r, this.soft, this.tmp); q.tS.value = this.tmp.texture; q.uD.value.set(0, 1 / T.height); draw(r, this.soft, T); r.setRenderTarget(rt); u.uLandTex.value = this.rt[this.i].texture;
  }
}

// ---------------------------------------------------------------- shadows of trees and houses
export class CastShade {
  constructor(u, trees, buildings) {
    this.u = u; this.trees = trees; this.b = buildings; this.at = new THREE.Vector3(1e9, 0, 0); this.L = new THREE.Vector3(); this.wait = 0; this.n = -1; this.age = 0; this.f = new THREE.Vector3();
    this.solid = new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, vertexShader: 'void main(){ gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }' });
  }
  _init() {
    const S = this.S = 2048, R = this.R = 760; this.sc = new THREE.Scene(); this.sc.matrixWorldAutoUpdate = false; this.gl = null; this.i = 0;
    this.rt = [0, 1].map(() => { const t = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); t.depthTexture = new THREE.DepthTexture(S, S, THREE.UnsignedIntType); t.cam = new THREE.OrthographicCamera(-R, R, R, -R, 10, 4200); return t; });
  }
  // Drawing a whole forest from the sun's side takes a slow graphics chip longer than a frame lasts. So a new picture is drawn beside the
  // one in use, a few groups of trees at a time, and takes its place when it is done.
  update(r, cam, on, sun) {
    const u = this.u, L = u.uSunDir.value, k = on ? sun : 0; if (k < 0.03) { u.uShadowOn.value = 0; this.at.x = 1e9; this.job = null; this.ok = false; return; } if (!this.rt) this._init();
    u.uShadowOn.value = this.ok ? k : 0; if (this.job) { this._go(r); return; }
    const R = this.R, f = this.f; cam.getWorldDirection(f); f.y = 0; f.normalize(); const cx = cam.position.x + f.x * R * 0.6, cz = cam.position.z + f.z * R * 0.6; this.wait--; this.age++;
    const n = (this.trees ? this.trees.group.children.length : 0) + (this.b && !this.b.shades ? this.b.group.children.length : 0), grown = n !== this.n;
    if (Math.hypot(cx - this.at.x, cz - this.at.z) < 120 && this.L.dot(L) > 0.9999 && !(grown && this.age > 60)) return;
    if (this.wait > 0) return; this.wait = 8; this.n = n; this.age = 0; this.at.set(cx, 0, cz); this.L.copy(L);
    const y = groundAt(cx, cz), rt = this.rt[this.i ^ 1], C = rt.cam, S = this.S; C.position.set(cx + L.x * 2100, y + L.y * 2100, cz + L.z * 2100); C.lookAt(cx, y, cz); C.updateMatrixWorld();
    { const px = 2 * R / S, e = C.matrixWorld.elements, p = C.position, a = p.x * e[0] + p.y * e[1] + p.z * e[2], b = p.x * e[4] + p.y * e[5] + p.z * e[6], da = Math.round(a / px) * px - a, db = Math.round(b / px) * px - b; p.x += e[0] * da + e[4] * db; p.y += e[1] * da + e[5] * db; p.z += e[2] * da + e[6] * db; C.updateMatrixWorld(); C.updateProjectionMatrix(); }      // (whole steps, so that edges don't crawl)
    this.job = { rt, C, fresh: true, runs: this.b && this.b.shades && this.b.group.visible ? this.b.shades(cx, cz, R) : [], houses: this.b && this.b.group.visible ? this.b.group.children.filter((m) => m.isMesh && !m.userData.many && !m.userData.one) : [], trees: this.trees && this.trees.group.visible && this.trees.shades ? this.trees.shades(cx, cz, R * 1.05) : [] }; this._go(r);
  }
  _go(r) {
    const J = this.job, u = this.u, X = this.sc.children, old = r.getRenderTarget(), au = r.autoClear; r.setRenderTarget(J.rt); if (J.fresh) { r.clear(); J.fresh = false; } r.autoClear = false; X.length = 0; let load = 0;
    while (load < 1 && J.houses.length) { X.push(J.houses.pop()); load += 0.12; }
    if (X.length) { this.sc.overrideMaterial = this.solid; r.render(this.sc, J.C); this.sc.overrideMaterial = null; X.length = 0; }
    if (load < 1 && J.runs.length) { const q = J.runs.pop(); q.set(); X.push(q.mesh); r.render(this.sc, J.C); X.length = 0; load = 1; }
    while (load < 1 && J.trees.length) { const m = J.trees.pop(), g = m.geometry; X.push(m); load += 0.05 + (g.instanceCount || 1) * ((g.index ? g.index.count : g.attributes.position.count) / 3) / 60000; }
    if (X.length) { r.render(this.sc, J.C); X.length = 0; }
    r.autoClear = au; r.setRenderTarget(old); if (J.houses.length || J.runs.length || J.trees.length) return;
    this.i ^= 1; this.job = null; this.ok = true; u.uShadowOn.value = u.uShadowOn.value || 0.001; u.uShadowMap.value = J.rt.depthTexture; u.uShadowTexel.value = 1.4 / this.S; u.uShadowMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(J.C.projectionMatrix).multiply(J.C.matrixWorldInverse);
  }
}

// ---------------------------------------------------------------- the finish
// each map's own film: colour of the shadows, colour of the lights, how strong the colours are, how much contrast
const FILM = {
  kander: [[-0.012, 0.000, 0.016], [0.018, 0.006, -0.016], 0.90, 0.12], school: [[-0.012, 0.000, 0.016], [0.018, 0.006, -0.016], 0.90, 0.12],
  crater: [[-0.014, -0.002, 0.022], [0.018, 0.006, -0.014], 0.97, 0.14], normandy: [[-0.006, 0.004, 0.006], [0.010, 0.004, -0.016], 0.84, 0.14],
  wonders: [[-0.006, -0.001, 0.010], [0.012, 0.005, -0.012], 1.0, 0.10], lapland: [[-0.012, -0.002, 0.018], [0.016, 0.006, -0.012], 1.05, 0.08],
  hongkong: [[-0.010, 0.000, 0.016], [0.014, 0.006, -0.010], 1.02, 0.12],
}[CHAPTER];
// goes into the shaders that turn light into screen colours: uniforms, then post(o, uv) on the finished 0..1 colour (still linear)
export const POST_PARS = /* glsl */`uniform sampler2D tShade, tRays; uniform float uShadeK; uniform vec3 uRayC, uFs, uFh; uniform vec2 uFk;
  vec3 post(vec3 o, vec2 uv) {
    if (uShadeK > 0.0) o *= mix(1.0, texture2D(tShade, uv).r, uShadeK * (1.0 - 0.55 * smoothstep(0.35, 0.9, max(o.r, max(o.g, o.b)))));
    if (uRayC.r > 0.0) { float q = texture2D(tRays, uv).r; vec3 r = 1.0 - exp(-uRayC * q * (0.35 + 2.2 * q)); o = 1.0 - (1.0 - o) * (1.0 - r); }
    if (uFk.x > 0.0) { vec3 s = sqrt(o); float l = dot(s, vec3(0.3, 0.59, 0.11)); s = mix(vec3(l), s, uFk.x); s += uFs * 4.0 * l * (1.0 - l) * (1.0 - l) + uFh * 2.0 * l * l; s = clamp(s, 0.0, 1.0); s = mix(s, s * s * (3.0 - 2.0 * s), uFk.y); o = s * s; }
    return o; }
`;
export const postUniforms = () => ({ tShade: { value: null }, tRays: { value: null }, uShadeK: { value: 0 }, uRayC: { value: new THREE.Vector3() }, uFs: { value: new THREE.Vector3() }, uFh: { value: new THREE.Vector3() }, uFk: { value: new THREE.Vector2() } });

export class Finish {
  constructor(P, half) {
    this.P = P; this.half = half; this.n = 0; this.sun = new THREE.Vector3(); this.rayK = 0;
    this.ao = full({ tDepth: { value: null }, uPx: { value: new THREE.Vector2() }, uPj: { value: new THREE.Vector4() }, uT: { value: 0 } }, `uniform sampler2D tDepth; uniform vec2 uPx; uniform vec4 uPj; uniform float uT; varying vec2 vUv;
      float zAt(vec2 uv){ float d = textureLod(tDepth, uv, 0.0).r; return uPj.z / (uPj.w - d); }
      vec3 at(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0) * uPj.xy * z, z); }
      void main(){ float z = zAt(vUv); if (z > 1700.0) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; } vec3 p = at(vUv, z);
        // which way the surface faces, from its nearer neighbours
        vec2 ex = vec2(uPx.x, 0.0), ey = vec2(0.0, uPx.y); vec3 r = at(vUv + ex, zAt(vUv + ex)) - p, l = p - at(vUv - ex, zAt(vUv - ex)), u = at(vUv + ey, zAt(vUv + ey)) - p, d = p - at(vUv - ey, zAt(vUv - ey)); vec3 n = normalize(cross(abs(u.z) < abs(d.z) ? u : d, abs(r.z) < abs(l.z) ? r : l)); if (n.z > 0.0) n = -n;
        float R = clamp(z * 0.022, 1.6, 13.0), s = clamp(R / (z * uPj.y) * 0.5, uPx.y * 3.0, 0.09), a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + uT, vec2(0.06711056, 0.00583715)))), o = 0.0;
        for (int i = 0; i < 9; i++) { float q = (float(i) + 0.5) / 9.0; a += 2.39996; vec2 v2 = vUv + vec2(cos(a) * uPj.y / uPj.x, sin(a)) * s * q; vec3 v = at(v2, zAt(v2)) - p; float vv = dot(v, v), f = max(0.0, 1.0 - vv / (R * R)); o += f * max(0.0, dot(v, n) - 0.02 * R - 0.0012 * z) / (sqrt(vv) + 0.05 * R); }
        gl_FragColor = vec4(mix(1.0 - min(0.72, o * 0.30), 1.0, smoothstep(650.0, 1600.0, z)), min(1.0, z / 1700.0), 0.0, 1.0); }`);
    this.blur = full({ tS: { value: null }, uPx: { value: new THREE.Vector2() } }, `uniform sampler2D tS; uniform vec2 uPx; varying vec2 vUv;
      void main(){ vec2 c = textureLod(tS, vUv, 0.0).rg; float s = c.r * 2.0, w = 2.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { if (i == 0 && j == 0) continue; vec2 q = textureLod(tS, vUv + vec2(float(i), float(j)) * uPx * 1.5, 0.0).rg; float k = max(0.0, 1.0 - abs(q.g - c.g) * 14.0 / (c.g + 0.02)); s += q.r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.0); }`);
    this.mask = full({ tSrc: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector3() }, uA: { value: 1 } }, `uniform sampler2D tSrc, tDepth; uniform vec3 uSun; uniform float uA; varying vec2 vUv;
      void main(){ float sky = step(0.99995, textureLod(tDepth, vUv, 0.0).r); vec3 c = min(textureLod(tSrc, vUv, 0.0).rgb, 3.0); vec2 d = (vUv - uSun.xy) * vec2(uA, 1.0); float g = exp(-dot(d, d) * 9.0); gl_FragColor = vec4(vec3(sky * g * smoothstep(0.25, 1.1, max(c.r, max(c.g, c.b)))), 1.0); }`);
    this.ray = full({ tS: { value: null }, uSun: { value: new THREE.Vector3() }, uL: { value: 1 }, uT: { value: 0 }, tDepth: { value: null }, uSkyK: { value: 1 } }, `uniform sampler2D tS, tDepth; uniform float uSkyK; uniform vec3 uSun; uniform float uL, uT; varying vec2 vUv;
      void main(){ vec2 d = (uSun.xy - vUv) * uL / 12.0, p = vUv + d * fract(52.9829189 * fract(dot(gl_FragCoord.xy + uT, vec2(0.06711056, 0.00583715)))); float s = 0.0, w = 0.0, k = 1.0; for (int i = 0; i < 12; i++) { if (p.x > 0.0 && p.y > 0.0 && p.x < 1.0 && p.y < 1.0) s += textureLod(tS, p, 0.0).r * k; w += k; k *= 0.95; p += d; } if (uSkyK < 1.0) s *= mix(1.0, uSkyK, step(0.99995, textureLod(tDepth, vUv, 0.0).r));      // (the sky has its own glow already: the shafts show against the land)
        gl_FragColor = vec4(vec3(s / w), 1.0); }`);
  }
  _rt(name, w, h) { let t = this[name]; if (!t || t.width !== w || t.height !== h) { if (t) t.dispose(); t = this[name] = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: this.half ? THREE.HalfFloatType : THREE.UnsignedByteType }); t.texture.generateMipmaps = false; } return t; }
  // Building these programs can take Windows a second or more the first time, and the graphics driver again at the first use (hence one drawing out of sight). They are built beside the game, and a part joins the picture once it is ready
  waiting(on) { const S = this.built || {}; return !!((on.ao && S.ao !== 2) || (on.rays && S.rays !== 2) || (this.lens && (on.blur || on.soft) && S.lens !== 2)); }      // the loading screen waits for the parts this map starts with
  _ready(r, name, list) {
    const S = this.built || (this.built = {}); if (S[name]) return S[name] === 2; S[name] = 1; const rt = r.getRenderTarget(), sc = new THREE.Scene(); for (const m of list) { const q = new THREE.Mesh(quad.geometry, m); q.frustumCulled = false; sc.add(q); }
    r.setRenderTarget(this._rt('r0', 8, 8)); const done = () => { const o = r.getRenderTarget(), t = this._rt('r0', 8, 8); for (const m of list) draw(r, m, t); r.setRenderTarget(o); S[name] = 2; }; try { r.compileAsync(sc, cam2).then(done, done); } catch (e) { done(); } r.setRenderTarget(rt); return false;
  }
  // src: the drawn picture with its depth; on: { ao, rays, film }; st: { golden, night, grey } from the sky
  run(r, src, cam, on, st, sunCol, sunDir) {
    const P = this.P, w = src.width, h = src.height, D = src.depthTexture, T = Math.tan(cam.fov * Math.PI / 360) / cam.zoom; this.n = (this.n + 1) % 64;
    P.uShadeK.value = 0; P.uRayC.value.set(0, 0, 0);
    const canRay = on.rays && D && this._ready(r, 'rays', [this.mask, this.ray]);
    if (on.ao && D && this._ready(r, 'ao', [this.ao, this.blur])) {
      const a = w >> 1, b = h >> 1, A = this._rt('r1', a, b), B = this._rt('r2', a, b), U = this.ao.uniforms, N = cam.near, F = cam.far; U.tDepth.value = D; U.uPx.value.set(1 / a, 1 / b); U.uPj.value.set(T * cam.aspect, T, N * F / (F - N), F / (F - N)); U.uT.value = this.n * 5.588;
      draw(r, this.ao, A); this.blur.uniforms.tS.value = A.texture; this.blur.uniforms.uPx.value.set(1 / a, 1 / b); draw(r, this.blur, B); P.tShade.value = B.texture; P.uShadeK.value = 1;
    }
    // the sun has to be ahead, up, and not behind an overcast
    const s = this.sun.copy(sunDir).multiplyScalar(1000).add(cam.position).project(cam), f = cam.getWorldDirection(this._f || (this._f = new THREE.Vector3())).dot(sunDir), off = Math.max(Math.abs(s.x), Math.abs(s.y));
    const k = canRay && f > 0.15 ? st.rays * step(1.9, 0.9, off) : 0; this.rayK += (k - this.rayK) * 0.08;
    if (this.rayK > 0.012) {
      const a = Math.max(8, w >> 2), b = Math.max(8, h >> 2), A = this._rt('q1', a, b), B = this._rt('q2', a, b), M = this.mask.uniforms, U = this.ray.uniforms; M.tSrc.value = src.texture; M.tDepth.value = D; M.uSun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, 0); M.uA.value = cam.aspect; U.uSun.value.copy(M.uSun.value); U.uT.value = this.n * 5.588;
      draw(r, this.mask, A); U.tS.value = A.texture; U.tDepth.value = D; U.uSkyK.value = 1; U.uL.value = 0.9; draw(r, this.ray, B); U.tS.value = B.texture; U.uL.value = 0.9 / 12; U.uSkyK.value = 0.4; draw(r, this.ray, A); P.tRays.value = A.texture; const m = Math.max(sunCol.x, sunCol.y, sunCol.z, 0.01), q = this.rayK * 0.55; P.uRayC.value.set(sunCol.x / m * q, sunCol.y / m * q, sunCol.z / m * q);
    }
    if (on.film) { const g = st.golden * (1 - st.night), n = st.night, [a, b, c, d] = FILM; P.uFs.value.set(...a).multiplyScalar(1 + 0.4 * g); P.uFh.value.set(...b).multiplyScalar((1 + 0.9 * g) * (1 - 0.5 * n)); P.uFk.value.set(1 + (c - 1) * (1 - 0.3 * n) + 0.03 * g, d * (1 - 0.65 * n) * (1 - 0.35 * st.grey)); } else P.uFk.value.set(0, 0);
    r.setRenderTarget(null);
  }
}
