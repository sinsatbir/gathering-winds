// Bounced light. Sunlight that falls on a meadow, a rock face or a snowfield does not stop there: it comes back up, dimmer and in the colour of what it
// fell on, and lights walls, the undersides of trees, cliffs and birds from below; and a slope across the valley lights the one in shade. The
// deeper a valley, the less sky it sees and the more of its light comes from its own sides.
// Worked out for the whole map as one small picture, a strip per frame beside the game, and again only when the sun has moved on:
//   rgb  the light the surrounding land sends to this place, as a share of full daylight (the ground's colour is the aerial photo's)
//   a    how much of the sky is open here (1 a plain .. 0 the bottom of a shaft)
// Every shader then reads one point of it (glsl.js, BOUNCE).
import * as THREE from 'three';
import { MAP } from './world.js';

const VUV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', STRIPS = 10;
export class Bounce {
  // photo(): the whole-map aerial photo and its rectangle (it may be swapped for a compressed copy); snow: how white the land is by itself (Lapland)
  constructor(u, photo, { snow = 0, half = true, phone = false } = {}) {
    this.u = u; this.photo = photo; const W = MAP.x1 - MAP.x0, L = Math.abs(MAP.z0 - MAP.z1), k = (phone ? 300 : 420) / Math.max(W, L), x0 = Math.min(MAP.x0, MAP.x1), z0 = Math.min(MAP.z0, MAP.z1); this.w = Math.round(W * k); this.h = Math.round(L * k);
    const rt = (w, h, type) => { const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }); t.texture.generateMipmaps = false; return t; };
    this.rt = [0, 1].map(() => rt(this.w, this.h, half ? THREE.HalfFloatType : THREE.UnsignedByteType)); this.i = 0; this.row = -1; this.L = new THREE.Vector3(0, 9, 0); this.S = new THREE.Vector4(-1, 0, 0, 0); this.ok = false; this.k = 0;
    u.uBncRect.value.set(x0, z0, W, L); this.small = rt(96, 96, THREE.UnsignedByteType); this.px = null;
    const full = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VUV, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
    this.mat = full({ uH: u.uWaterTex, uMin: u.uWaterMin, uSize: u.uWaterSize, uSunDir: { value: new THREE.Vector3() }, uR: u.uBncRect, tPhoto: { value: null }, uPR: { value: new THREE.Vector4() }, uLandTex: u.uLandTex, uLandOn: u.uLandOn, uSeason: { value: new THREE.Vector4() }, uSnowLine: u.uSnowLine, uWhite: { value: snow } }, `
      uniform sampler2D uH, tPhoto, uLandTex; uniform vec2 uMin, uSize; uniform vec3 uSunDir; uniform vec4 uR, uPR, uSeason; uniform float uLandOn, uSnowLine, uWhite; varying vec2 vUv;
      vec2 hw(vec2 p){ return textureLod(uH, (p - uMin) / uSize, 0.0).rg; }
      // what a spot of land sends out: its colour times the light on it
      vec3 sent(vec2 p, float y, float e, float lod){
        vec3 n = normalize(vec3(hw(p - vec2(e, 0.0)).r - hw(p + vec2(e, 0.0)).r, 2.0 * e, hw(p - vec2(0.0, e)).r - hw(p + vec2(0.0, e)).r)); vec2 q = (p - uR.xy) / uR.zw;
        vec3 a = pow(textureLod(tPhoto, (p - uPR.xy) / uPR.zw, lod).rgb, vec3(2.2)); a = mix(vec3(dot(a, vec3(0.3, 0.55, 0.15))), a, 1.02);
        float w = hw(p).g; a = mix(a, vec3(0.02, 0.035, 0.045), smoothstep(0.3, 0.8, w));
        float s = max(max(uSeason.y * 0.75, uSeason.w * smoothstep(uSnowLine - 120.0, uSnowLine + 120.0, y)), uWhite) * smoothstep(0.55, 0.85, n.y); a = mix(a, vec3(0.62, 0.66, 0.72) * (uWhite > 0.0 ? 0.45 + 0.55 * smoothstep(0.05, 0.3, dot(a, vec3(0.333))) : 1.0), clamp(s, 0.0, 0.85));
        float sun = max(dot(n, uSunDir), 0.0) * smoothstep(-0.02, 0.06, uSunDir.y) * (uLandOn > 0.01 ? 1.0 - uLandOn * textureLod(uLandTex, q, 0.0).r : 1.0); return max(a, 0.0) * (0.42 + 0.95 * sun); }
      void main(){
        vec2 p = uR.xy + vUv * uR.zw; float y = hw(p).r + 5.0, open = 0.0; vec3 land = vec3(0.0); float part = 0.0;
        for (int i = 0; i < 10; i++) {      // ten ways to look, each out to 5 km: every stretch of land that rises above the last one is seen
          float an = (float(i) + 0.35) * 0.62832, t = 45.0, top = 0.0; vec2 d = vec2(cos(an), sin(an));
          for (int j = 0; j < 10; j++) { vec2 q = p + d * t, e = abs((q - uR.xy) / uR.zw - 0.5); if (max(e.x, e.y) > 0.5) break; float h = hw(q).r, up = (h - y) / t; if (up > top) { float a = top * top / (1.0 + top * top), b = up * up / (1.0 + up * up); land += sent(q, h, max(24.0, t * 0.14), clamp(log2(t / 40.0), 1.0, 6.0)) * (b - a); part += b - a; top = up; } t *= 1.62; }
          open += 1.0 / (1.0 + top * top); }
        open /= 10.0; land /= 10.0; part /= 10.0;
        // the ground right here, for what looks down on it
        vec3 here = vec3(0.0); for (int i = 0; i < 6; i++) { float an = float(i) * 1.0472 + 0.4; vec2 q = p + vec2(cos(an), sin(an)) * (i < 3 ? 38.0 : 105.0); here += sent(q, hw(q).r, 24.0, 1.5); } here /= 6.0;
        gl_FragColor = vec4((land + here * 0.35) / (part + 0.35), open); }`);
    this.copy = full({ tS: { value: null } }, 'uniform sampler2D tS; varying vec2 vUv; void main(){ vec4 c = texture2D(tS, vUv); gl_FragColor = vec4(sqrt(clamp(c.rgb, 0.0, 1.0)), c.a); }');
    this.sc = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.q.frustumCulled = false; this.sc.add(this.q);
  }
  update(r, on) {
    const u = this.u; this.k += ((on && this.ok ? 1 : 0) - this.k) * (this.k === 0 && !this.shown ? 1 : 0.06); if (this.k < 0.004) this.k = 0; u.uBncOn.value = this.k; if (this.ok) this.shown = true; if (!on) return;
    const P = this.photo(), M = this.mat.uniforms, se = u.uSeason.value; if (!P || !P.tex || !u.uWaterTex.value) return;
    if (this.row < 0) {
      const S = u.uSunDir.value, moved = this.L.dot(S) < 0.99945, turned = Math.abs(se.y - this.S.y) + Math.abs(se.w - this.S.w) > 0.12; if (!moved && !turned && this.tex === P.tex) return;
      this.L.copy(S); this.S.copy(se); this.tex = P.tex; M.uSunDir.value.copy(S); M.uSeason.value.copy(se); M.uPR.value.copy(P.rect); this.row = 0; }
    // one strip of the next picture (all of it at once the first time: the loading screen is up)
    M.tPhoto.value = P.tex; const T = this.rt[this.i ^ 1], old = r.getRenderTarget(), au = r.autoClear, n = this.ok ? 1 : STRIPS; r.autoClear = false; T.scissorTest = true;
    for (let s = 0; s < n && this.row < STRIPS; s++, this.row++) { const a = Math.floor(this.h * this.row / STRIPS), b = Math.floor(this.h * (this.row + 1) / STRIPS); T.scissor.set(0, a, this.w, b - a); r.setRenderTarget(T); r.render(this.sc, this.cam); }
    if (this.row >= STRIPS) {
      this.row = -1; this.i ^= 1; this.ok = true; u.uBncTex.value = T.texture;
      // a small copy for the birds, whose light is set from here: asked for now, there a few frames later
      this.copy.uniforms.tS.value = T.texture; this.q.material = this.copy; r.setRenderTarget(this.small); r.render(this.sc, this.cam); this.q.material = this.mat;
      if (!this.asked) { this.asked = true; const buf = new Uint8Array(96 * 96 * 4); r.readRenderTargetPixelsAsync(this.small, 0, 0, 96, 96, buf).then((b) => { this.px = b; this.asked = false; }, () => { this.asked = false; }); }
    }
    r.autoClear = au; r.setRenderTarget(old);
  }
  // the same light for one place, into `o` (r, g, b; share of full daylight); false if not known
  at(x, z, o) {
    if (!this.px || !(this.k > 0)) return false; const R = this.u.uBncRect.value, i = Math.max(0, Math.min(95, Math.floor((x - R.x) / R.z * 96))), j = Math.max(0, Math.min(95, Math.floor((z - R.y) / R.w * 96))), k = (j * 96 + i) * 4, f = (v) => (v / 255) ** 2; o.set(f(this.px[k]), f(this.px[k + 1]), f(this.px[k + 2])); return true;
  }
}
