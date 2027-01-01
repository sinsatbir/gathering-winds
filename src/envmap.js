// What stands round the bird, as paint, glass and chrome see it: a small picture of the whole round (sky, towers with their windows and signs, shop fronts,
// lamps along the street, wet road below), drawn anew while you fly by one cheap pass over the map of the roofs. Cars, buses, ships and trams mirror it.
import * as THREE from 'three';
import { NOISE_TEX, ATMOS } from './glsl.js';
import { LIGHT, shared } from './citylight.js';
import { groundAt, solidAt, isWater } from './world.js';
const W = 256, H = 96;
export class CityEnv {
  constructor(renderer, u, city) {
    this.r = renderer; this.g = u; this.city = city; this.n = 0; this.at = new THREE.Vector3(0, 1e9, 0);
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
    this.u = { ...shared(u), uCityTop: city.topU, uShore: city.shoreU, uAt: { value: new THREE.Vector4() } }; delete this.u.uCityEnv; delete this.u.uEnvK; this.u.uCityEnv = { value: null }; this.u.uEnvK = { value: 0 };
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.u, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `precision highp float; varying vec2 vU; ${NOISE_TEX}\n${ATMOS}\n${LIGHT}
      uniform highp sampler2D uCityTop; uniform sampler2D uShore; uniform vec4 uAt;      // where it is seen from; w: height of the ground there
      vec3 tone(float t) { return t < 0.34 ? vec3(1.0, 0.10, 0.16) : t < 0.52 ? vec3(1.0, 0.16, 0.62) : t < 0.70 ? vec3(0.16, 0.66, 1.0) : t < 0.86 ? vec3(1.0, 0.62, 0.16) : vec3(0.60, 0.30, 1.0); }
      void main() { float a = (vU.x - 0.5) * 6.2831853, s = vU.y * 2.0 - 1.0, y = s * abs(s), l = sqrt(max(0.0, 1.0 - y * y)); vec3 d = vec3(cos(a) * l, y, sin(a) * l), c = skyOnly(vec3(d.x, max(d.y, 0.02), d.z));
        { float cl = vnoise(d.xz / max(d.y, 0.06) * 1.6 + 7.0) * 0.6 + vnoise(d.xz / max(d.y, 0.06) * 4.1) * 0.4; c *= 1.0 + 0.55 * (cl - 0.45) * smoothstep(0.02, 0.25, d.y); } c += uSunColor * (1.0 - uCloudCover * 0.7) * pow(max(dot(d, uSunDir), 0.0), 900.0) * 6.0;
        vec2 D = d.xz / max(l, 1e-3); float up = d.y / max(l, 1e-3), t = 1.5, st = 5.0, g = uAt.w; bool hit = false; vec2 q = uAt.xz; float yy = uAt.y; vec2 h = vec2(0.0);
        for (int i = 0; i < 34; i++) { q = uAt.xz + D * t; yy = uAt.y + up * t; if (yy < g || t > 1500.0 || yy > 440.0) break; h = textureLod(uCityTop, (q + 3000.0) / 6000.0, 0.0).rg; if (h.g < 1.0 && h.r > yy) { hit = true; break; } if (h.g > 6.0) t += h.g * 0.92; else { t += st; if (i > 12) st *= 1.14; } }
        float fog = 1.0 - exp(-pow(t * uFogDensity, 1.35));
        if (hit) { vec2 cb = floor(q / 38.0); float r = hash12(cb + 3.0), r2 = hash12(cb + 17.0), e = yy - g, x = dot(q, abs(D.x) > abs(D.y) ? vec2(0.12, 1.0) : vec2(1.0, 0.12)); vec2 wc = vec2(x / 3.4, yy / 3.5), wi = floor(wc), wf = abs(fract(wc) - 0.5); float win = smoothstep(0.46, 0.34, wf.x) * smoothstep(0.44, 0.28, wf.y), w1 = hash12(wi + cb), day = 1.0 - uNight;
          vec3 wall = mix(vec3(0.20, 0.21, 0.22), vec3(0.50, 0.46, 0.40), r) * uPhotoLight * (0.42 + 0.34 * max(dot(-D, normalize(uSunDir.xz + 1e-4)), 0.0) * step(0.02, uSunDir.y)); c = mix(wall, mix(vec3(0.04, 0.05, 0.06), skyOnly(vec3(-d.x, 0.35, -d.z)) * 0.55, 0.5 + 0.5 * r2), win * 0.8) * day + vec3(0.006, 0.008, 0.014) * uNight;
          vec3 ni = mix(vec3(1.0, 0.70, 0.40), vec3(0.76, 0.88, 1.0), step(0.6, r2)) * win * step(0.52, w1) * (0.35 + 1.5 * w1 * w1); { vec2 sg = vec2(x / 7.5, e / 5.5), si = floor(sg), sf = abs(fract(sg) - 0.5); float sh = hash12(si + cb * 1.7 + 5.0); ni += tone(hash12(si + 31.0)) * step(0.80, sh) * step(5.5, e) * step(e, 34.0) * smoothstep(0.48, 0.38, sf.x) * smoothstep(0.46, 0.34, sf.y) * 3.2; }
          { float sx = x / 6.0, si = floor(sx), sh = hash12(vec2(si, 7.0) + cb); ni += mix(vec3(1.0, 0.86, 0.66), vec3(0.86, 0.94, 1.0), step(0.6, sh)) * step(0.22, sh) * smoothstep(0.48, 0.42, abs(fract(sx) - 0.5)) * smoothstep(4.6, 3.6, e) * 2.6; }
          if (h.r > 90.0 && r > 0.45) ni += tone(r2) * 1.4 * smoothstep(0.62, 1.0, yy / h.r); c += ni * uNight; }
        else if (yy < g || d.y < 0.0) { float gl = textureLod(uShore, (q + 3000.0) / 6000.0, 0.0).b, sea = step(0.502, textureLod(uShore, (q + 3000.0) / 6000.0, 0.0).r); vec3 road = vec3(0.075, 0.074, 0.072) * (0.8 + 0.5 * vnoise(q * 0.35)) * uPhotoLight * 0.8 + vec3(1.0, 0.84, 0.62) * uNight * (0.012 + 0.22 * gl); c = mix(road, skyOnly(vec3(d.x, 0.25, d.z)) * 0.42, max(sea, 0.45 * uWet)); }
        c = mix(c, uHaze, clamp(fog, 0.0, 0.9) * (hit || yy < g ? 1.0 : 0.0));
        if (uNight > 0.02) { vec2 b = floor(uAt.xz / 26.0); for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { vec2 k = b + vec2(float(i), float(j)), p = (k + 0.25 + 0.5 * vec2(hash12(k), hash12(k + 9.0))) * 26.0; float gl = textureLod(uShore, (p + 3000.0) / 6000.0, 0.0).b; if (gl < 0.14) continue; vec3 L = vec3(p.x, g + 9.0, p.y) - uAt.xyz; float ll = length(L); c += mix(vec3(1.0, 0.72, 0.42), vec3(0.86, 0.93, 1.0), step(0.4, hash12(floor(p / 160.0)))) * uNight * exp((dot(d, L / ll) - 1.0) * 1700.0) * min(9.0, 240.0 / ll) ; } }
        gl_FragColor = vec4(min(c, vec3(14.0)), 1.0); }` });
    this.scene = new THREE.Scene(); this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat)); this.scene.children[0].frustumCulled = false; this.cam = new THREE.Camera(); u.uCityEnv.value = this.rt.texture;
  }
  // P: the camera, D: where it looks
  update(P, D) {
    if (this.n++ % 2) return; const A = this.u.uAt.value; let x = P.x, z = P.z, y = P.y; for (const k of [45, 28, 14, 0]) { const X = P.x + D.x * k, Z = P.z + D.z * k; if (k && solidAt(X, Z) > groundAt(X, Z) + 2.5) continue; x = X; z = Z; break; }
    const g = isWater(x, z) ? 11.4 : groundAt(x, z); y = Math.min(P.y, g + 5 + Math.max(0, P.y - g - 60) * 0.5); A.set(x, y, z, g);
    const r = this.r, au = r.autoClear, t = r.getRenderTarget(); r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(t); r.autoClear = au; this.g.uEnvK.value = 1;
  }
}
