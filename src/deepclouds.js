// Clouds with a body. Instead of flat puffs, a slab of air is filled with density: broad fields decide where a cloud stands (the very pattern whose
// shadows cross the land and which the lakes mirror, glsl.js cloudShadow), rounded tops and flat bases shape it, and two scales of billows eat into its edges.
// Every line of sight is walked through that air; at each stop the light that still gets through from the sun is found by walking a little way
// towards it. Thin edges glow, thick bellies go grey, the rim round the sun lights up.
// It is done at half size, a differently placed set of stops each frame, and the frames before are carried along with the camera, so few stops
// are enough. The result hangs in the scene as one sheet that knows how far away each piece of cloud is: birds, hills and trees hide it or are hidden.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';

const VUV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', CAPS = 10, SOLID = 64;
const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// a block of billows that repeats without a seam: r broad heaps, g their crumbs, drawn layer by layer
function billows(r) {
  const t = new THREE.WebGL3DRenderTarget(SOLID, SOLID, SOLID, { depthBuffer: false }); t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.RepeatWrapping; t.texture.generateMipmaps = false;
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uZ: { value: 0 } }, vertexShader: VUV, fragmentShader: /* glsl */ `precision highp float; uniform float uZ; varying vec2 vUv;
    vec3 h3(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
    float cells(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i; float d = 1.0; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 o = vec3(float(x), float(y), float(z)), q = o + h3(mod(i + o, n)) - f; d = min(d, dot(q, q)); } return 1.0 - min(1.0, sqrt(d)); }
    float val(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); float r = 0.0; for (int k = 0; k < 8; k++) { vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)), w = mix(1.0 - f, f, o); r += w.x * w.y * w.z * h3(mod(i + o, n) + 19.0).x; } return r; }
    void main(){ vec3 p = vec3(vUv, uZ); float a = cells(p, 4.0) * 0.55 + cells(p, 8.0) * 0.30 + cells(p, 16.0) * 0.15, v = val(p, 4.0) * 0.5 + val(p, 8.0) * 0.32 + val(p, 16.0) * 0.18, b = cells(p, 6.0) * 0.6 + cells(p, 12.0) * 0.4; gl_FragColor = vec4(clamp(a * 0.72 + (v - 0.5) * 0.75 + 0.05, 0.0, 1.0), b, v, 1.0); }` });
  const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), o = r.getRenderTarget(); q.frustumCulled = false; s.add(q);
  for (let z = 0; z < SOLID; z++) { m.uniforms.uZ.value = (z + 0.5) / SOLID; r.setRenderTarget(t, z); r.render(s, cam2); } r.setRenderTarget(o); m.dispose(); return t;
}

export class DeepClouds {
  // clouds: the plain layer (clouds.js), which goes on deciding height, cover and storm, and steps aside; caps: the risers' own little clouds (fx.js)
  constructor(scene, uniforms, clouds, { steps = 56, div = 2 } = {}) {
    this.u = uniforms; this.clouds = clouds; this.div = div; this.i = 0; this.n = 0; this.ok = false; this.on = false; this.vp = new THREE.Matrix4(); this.at = new THREE.Vector3(1e9, 0, 0); this.caps = Array.from({ length: CAPS }, () => new THREE.Vector4(0, 0, 0, 0));
    const inv = { value: new THREE.Matrix4() };
    this.march = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3, defines: { STEPS: steps },
      uniforms: { ...uniforms, ...clouds.cu, uInv: inv, uEye: { value: new THREE.Vector3() }, tB: { value: null }, uJ: { value: 0 }, tField: { value: null }, uPrev: { value: new THREE.Matrix4() }, tHC: { value: null }, tHD: { value: null }, uKeep: { value: 0 }, uTexel: { value: new THREE.Vector2() }, uGround: { value: new THREE.Vector2() } },
      vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `precision highp float; precision highp sampler3D; in vec2 vUv; layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oD;
        ${NOISE}
        ${ATMOS}
        uniform mat4 uInv, uPrev; uniform vec3 uEye; uniform sampler3D tB; uniform float uBase, uTop, uCover, uStorm, uAbove, uJ, uKeep, uNight, uFlash; uniform sampler2D tHC, tHD, uWaterTex; uniform vec2 uWaterMin, uWaterSize, uTexel;
        // how much cloud stands over a spot, and how high it may tower there (drawn beforehand, see FIELD)
        uniform sampler2D tField;
        vec2 field(vec2 xz){ return textureLod(tField, (xz - uEye.xz) / 28000.0 + 0.5, 0.0).rg; }
        float dens(vec3 p, vec2 cf, bool fine){ float c = cf.x;
          float h = (p.y - uBase) / (uTop - uBase) - (1.0 - cf.y) * 0.34 * uCover; if (h < 0.0 || h > 1.0 || c < 0.01) return 0.0;
          float top = mix(0.22, 1.0, c * cf.y), body = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(top * 0.45, top, h));      // flat below, heaped above; the thicker the field the higher it towers
          vec3 q = p + vec3(uTime * 2.5, -uTime * 1.2, uTime * 1.5); float b = textureLod(tB, q * vec3(0.00092, 0.0012, 0.00092), 0.0).r, m = c * body; b = smoothstep(0.18, 0.72, b); float d = (b * (1.0 - 0.25 * h) - (1.0 - m) * 0.92) + 0.42 * uCover * uCover * uCover * m;
          if (d <= 0.0) return 0.0; if (fine) { float e = textureLod(tB, q * 0.0037, 0.0).g * 0.68 + textureLod(tB, q * 0.0121, 0.0).g * 0.32; d -= (1.0 - e) * 0.46 * (1.0 - smoothstep(0.0, 0.62, d)) * mix(0.45, 1.0, smoothstep(0.0, 0.3, h)); }
          return clamp(d * 3.2, 0.0, 1.0); }
        float land(vec2 xz){ vec2 q = (xz - uWaterMin) / uWaterSize; return q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ? -1e4 : textureLod(uWaterTex, q, 0.0).r; }
        float hg(float c, float g){ float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (k * sqrt(k)); }
        void main(){
          vec4 f = uInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 rd = normalize(f.xyz / f.w - uEye); oC = vec4(0.0, 0.0, 0.0, 1.0); oD = vec4(1.0, 0.0, 0.0, 1.0);
          float ry = abs(rd.y) < 1e-4 ? 1e-4 : rd.y, a = (uBase - uEye.y) / ry, b = (uTop - uEye.y) / ry, t0 = max(min(a, b), 0.0), t1 = min(max(a, b), 13000.0); const float FAR = 14000.0; vec4 now = oC; float mid = 0.0, first = 0.0;
          if (t1 > t0) {
            float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uJ), base = max((t1 - t0) / float(STEPS), 26.0), t = t0 + base * jit, T = 1.0, w = 0.0, lastC = 0.0; vec3 L = vec3(0.0); int gone = 0;
            float cs = dot(rd, uSunDir), ph = 0.72 + 0.33 * hg(cs, 0.72) * (1.0 - 0.75 * uCover) + 0.16 * hg(cs, -0.25), over = smoothstep(-0.03, 0.10, uSunDir.y);
            vec3 sun = uSunColor * over * mix(1.0, 0.42, uStorm) * mix(mix(1.0, 0.62, uCover), 1.05, uAbove), dir = normalize(vec3(uSunDir.x, max(uSunDir.y, 0.10), uSunDir.z)); float sig = mix(0.0135, 0.022, max(uStorm, uCover * 0.6));
            for (int i = 0; i < STEPS; i++) {
              if (t > t1 || T < 0.015) break; vec3 p = uEye + rd * t; vec2 c = field(p.xz); float st = base; if (p.y < uBase + 700.0 && land(p.xz) > p.y) break;      // the mountain begins here
              float d = dens(p, c, t < 6000.0);

              if (d > 0.004) {
                float s = 0.0, l = 22.0; vec3 q = p; for (int j = 0; j < 5; j++) { q += dir * l; s += dens(q, j < 2 ? c : field(q.xz), j < 1) * l; l *= 1.75; }      // how much cloud lies between here and the sun
                float od = s * sig, h = clamp((p.y - uBase) / (uTop - uBase), 0.0, 1.0), beer = max(exp(-od), 0.55 * exp(-od * 0.28)), powd = 1.0 - 0.55 * exp(-d * 5.0) * (0.5 - 0.5 * cs);
                vec3 e = sun * 0.60 * beer * ph * powd + (uSkyColor * mix(0.72, 1.15, h) + uHaze * 0.16 * (1.0 - h)) * mix(1.0, 0.55, uStorm * (1.0 - h * 0.6)) * mix(1.0, 0.72, d) + uGold * beer * 0.5;
                e *= mix(1.32, 0.66, smoothstep(0.25, 0.95, c.x * c.y * (1.0 - 0.5 * h)) * uCover);      // (under a thick part it is gloomy, where the deck thins the day comes through)
                if (uRoseD.w > 0.5) e += (uRose * 0.45 + uGold * 0.5) * (1.0 - 0.7 * h) * (0.35 + 0.65 * max(dot(rd.xz, uRoseD.xz), 0.0));      // the low sun catches them from beneath
                e = mix(e, e * mix(vec3(0.35, 0.4, 0.55), vec3(0.8, 0.81, 0.84), uStorm), uNight * 0.8) + vec3(0.9, 0.95, 1.1) * uFlash * 0.8;
                float k = exp(-d * sig * st), g = T * (1.0 - k); L += e * g; mid += t * g; w += g; if (first == 0.0) first = max(t - st * 0.5, 1.0); T *= k; }
              t += c.x < 0.01 ? st * 1.9 : st; }
            if (w > 0.001) { mid /= w;
              // far clouds sink into the air like the far hills: what they lose, the sky behind them gains
              float fog = 1.0 - (1.0 - smoothstep(8000.0, 13000.0, mid)) * exp(-pow(mid * min(uFogDensity, 0.00017) * 0.62, 1.35)); now = vec4(L * (1.0 - fog), mix(T, 1.0, fog)); }
          }
          if (mid == 0.0) mid = min(max(t0, 1500.0), 9000.0); float dist = first > 0.0 ? first : FAR; oD = vec4(dist / FAR, 0.0, 0.0, 1.0); oC = now;
          // the same piece of cloud, one frame ago
          vec4 q = uPrev * vec4(uEye + rd * mid, 1.0); vec2 v = q.xy / q.w * 0.5 + 0.5; if (uKeep > 0.0 && q.w > 0.0 && v.x > 0.0 && v.y > 0.0 && v.x < 1.0 && v.y < 1.0) { oC = mix(now, textureLod(tHC, v, 0.0), uKeep); float o = textureLod(tHD, v, 0.0).r; oD.r = first > 0.0 ? (o < 0.99 ? mix(oD.r, o, uKeep) : oD.r) : (o < 0.99 && oC.a < 0.985 ? o : 1.0); }
          if (!(oC.r + oC.g + oC.b + oC.a < 1e4)) oC = vec4(0.0, 0.0, 0.0, 1.0);
        }` });
    // the field: the pattern of cloudShadow(), read a little wider, and a cloud over each riser; 28 km across, drawn anew every frame
    this.plan = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...uniforms, uEye: this.march.uniforms.uEye, uCap: { value: this.caps } }, vertexShader: VUV, fragmentShader: /* glsl */ `precision highp float; varying vec2 vUv; uniform vec3 uEye; uniform vec4 uCap[${CAPS}];
      ${NOISE}
      ${ATMOS}
      void main(){ vec2 xz = (vUv - 0.5) * 28000.0 + uEye.xz, p = (xz + uTime * uCloudWind) * 0.0011; float lo = 0.60 - uCloudCover * 0.40, c = smoothstep(lo, lo + 0.20, fbm3(p));
        for (int i = 0; i < ${CAPS}; i++) if (uCap[i].w > 0.0) { vec2 d = (xz - uCap[i].xz) / uCap[i].w; c = max(c, 0.80 * (1.0 - smoothstep(0.25, 1.0, dot(d, d)))); }
        gl_FragColor = vec4(c, 0.36 + 0.64 * smoothstep(0.15, 0.85, vnoise(xz * 0.0013 + 9.0) * 0.6 + vnoise(xz * 0.0037 + 3.0) * 0.4), 0.0, 1.0); }` });
    this.pt = new THREE.WebGLRenderTarget(320, 320, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.pt.texture.generateMipmaps = false; this.march.uniforms.tField.value = this.pt.texture;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.march); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad);
    // the sheet in the scene: laid over what is behind it, each dot at its cloud's own distance
    this.show = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { tC: { value: null }, tD: { value: null }, uNF: { value: new THREE.Vector4() }, uTn: { value: new THREE.Vector2() }, uFade: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `uniform sampler2D tC, tD; uniform vec4 uNF; uniform vec2 uTn; uniform float uFade; varying vec2 vUv; void main(){ vec4 c = textureLod(tC, vUv, 0.0); float a = mix(1.0, c.a, uFade); if (a > 0.996) discard; vec2 s = (vUv * 2.0 - 1.0) * uTn; float z = max(textureLod(tD, vUv, 0.0).r * 14000.0 / sqrt(1.0 + dot(s, s)), uNF.z);
        gl_FragDepth = min(uNF.y / (uNF.y - uNF.x) - uNF.x * uNF.y / ((uNF.y - uNF.x) * z), 0.9999999); gl_FragColor = vec4(c.rgb * uFade, a); 
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` })); this.show.frustumCulled = false; this.show.renderOrder = 7; this.show.visible = false; scene.add(this.show);
  }
  // built beside the game; until it is ready the plain clouds stay
  _ready(r) { if (this.state) return this.state === 2; this.state = 1; try { this.solid = billows(r); this.march.uniforms.tB.value = this.solid.texture; const o = r.getRenderTarget(); r.setRenderTarget(this._target(0, 8, 8)); r.compileAsync(this.sc, cam2).then(() => { this.state = 2; }, () => { this.state = 3; }); r.setRenderTarget(o); } catch (e) { this.state = 3; console.warn('clouds: ' + e.message); } return false; }
  _target(i, w, h) { const R = this.rt || (this.rt = []); let t = R[i]; if (!t || t.width !== w || t.height !== h) { if (t) t.dispose(); t = R[i] = new THREE.WebGLRenderTarget(w, h, { count: 2, depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); for (const x of t.textures) x.generateMipmaps = false; this.ok = false; } return t; }
  // before the scene is drawn (main.js, present)
  update(r, cam, w, h, on, thermals, flock) {
    const C = this.clouds, go = on && this._ready(r); this.on = go; C.plain(!go); this.show.visible = go; if (!go) { this.ok = false; return; }
    const a = Math.max(8, Math.round(w / this.div)), b = Math.max(8, Math.round(h / this.div)); this._target(this.i, a, b); this._target(this.i ^ 1, a, b); const src = this.rt[this.i], dst = this.rt[this.i ^= 1], U = this.march.uniforms, S = this.show.material.uniforms;
    cam.updateMatrixWorld(); const E = cam.position; if (E.distanceTo(this.at) > 60) this.ok = false; this.at.copy(E); this.n = (this.n + 1) % 64;
    // the nearest risers carry a cloud each
    if (thermals && this.n % 32 === 1 || !this.capped) { this.capped = true; const L = (thermals || []).map((s) => [Math.hypot(s.position.x - E.x, s.position.z - E.z), s]).filter((x) => x[0] < 6000).sort((p, q) => p[0] - q[0]); for (let i = 0; i < CAPS; i++) { const s = L[i] && L[i][1]; if (s) this.caps[i].set(s.position.x, 0, s.position.z, 300 + 120 * (s.userData.o || 0.5)); else this.caps[i].set(0, 0, 0, 0); } }
    U.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.uEye.value.copy(E); U.uJ.value = (this.n * 0.61803) % 1; U.uPrev.value.copy(this.vp); U.tHC.value = src.textures[0]; U.tHD.value = src.textures[1]; U.uKeep.value = this.ok ? 0.90 : 0; 
    const o = r.getRenderTarget(); this.quad.material = this.plan; r.setRenderTarget(this.pt); r.render(this.sc, cam2); this.quad.material = this.march; r.setRenderTarget(dst); r.render(this.sc, cam2); r.setRenderTarget(o); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.ok = true;
    // (the mist round the camera never hides your own birds: uNF.z)
    S.tC.value = dst.textures[0]; S.tD.value = dst.textures[1]; const t = Math.tan(cam.fov * Math.PI / 360) / cam.zoom; S.uTn.value.set(t * cam.aspect, t); S.uNF.value.set(cam.near, cam.far, Math.max(150, flock ? flock.distanceTo(E) + 70 : 0), 0); S.uFade.value = Math.min(1, S.uFade.value + 0.03);
  }
}
