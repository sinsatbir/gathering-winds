// The forest of the Lapland map: spruces under their winter load, frosted birches, pines and buried bushes. Each was modelled,
// snowed on and photographed from 24 directions with its surface direction (tools/flora/snow_bake.py); a tree is one upright
// card that always shows the picture for the side you see, lit by the moon, the northern lights and the village lamps.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, SHADOW, BOUNCE, BNC, BNC_SUN } from './glsl.js';
import { AUR, LAMPS } from './northlight.js';
import { loadTex, stamped } from './teximg.js';
import { compressBitmap, canCompress, compressorBroken } from './texcomp.js';

export const T = { spruceA: 0, spruceB: 1, spruceC: 2, spireA: 3, spireB: 4, youngA: 5, youngB: 6, youngC: 7, crownA: 8, crownB: 9, pineA: 10, pineB: 11, birchA: 12, birchB: 13, birchC: 14, pineC: 15 };
export let RH = [];      // half breadth over height, from plants.json

export class SnowTrees {
  constructor(scene, uniforms, base, renderer, sheet) {
    this.u = uniforms; this.group = new THREE.Group(); this.group.name = 'forest'; scene.add(this.group); this.meshes = new Set(); RH = sheet.set.map((s) => s.rh);
    const blank = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
    this.tex = { tPl: { value: blank(150, 160, 175) }, tPd: { value: blank(128, 128, 0) } };
    const lite = !uniforms.uMSAA.value, AN = lite ? 2 : 4, shrink = canCompress(renderer) && !compressorBroken(), W = sheet.cw * sheet.na * 4, H = sheet.ch * 3 * 4;
    for (const [k, n] of [['tPl', sheet.color || 'plants'], ['tPd', sheet.data || 'plantsd']]) loadTex(stamped(`${base}textures/${n}.webp`), { flipY: false, wrap: false, share: false, aniso: AN, onLoad: async (t) => {
      try { if (shrink) { const c = await compressBitmap(await createImageBitmap(t.image)); c.colorSpace = THREE.NoColorSpace; c.anisotropy = AN; this.tex[k].value = c; t.dispose(); return; } } catch (e) { /* the plain picture */ } this.tex[k].value = t; } });
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...this.tex, uRH: { value: RH } }, defines: { GRD: lite ? '0.62' : '1.0', SW: W.toFixed(1), SH: H.toFixed(1) }, side: THREE.DoubleSide, alphaToCoverage: !lite,
      vertexShader: /* glsl */ `attribute vec4 iP, iQ; uniform float uTreeFar; uniform float uRH[16]; varying vec4 vHz;
        ${NOISE}
        ${ATMOS}
        ${SHADOW}
        ${AUR}
        ${LAMPS}
        ${BOUNCE}
        varying vec4 vBn; varying vec2 vC; varying vec4 vS; varying vec3 vR, vU, vT, vV; varying vec3 vI; varying vec3 vLamp; varying vec2 vSh;
        void main(){
          int vi = int(iQ.x + 0.5); float seed = iQ.z, H = iP.w, R = H * uRH[vi] * (0.84 + 0.40 * fract(seed * 5.31)); vec3 c = iP.xyz + vec3(0.0, H * 0.5, 0.0), to = cameraPosition - c; float dist = length(to);
          float keep = 1.0 - smoothstep(uTreeFar * 0.82, uTreeFar, dist + seed * 160.0), small = 260.0 + H * 150.0; keep *= 1.0 - smoothstep(small * 0.85, small, dist);      // (all of the wood stands, all the way out: thinned with distance, trees sprang up ahead)
          if (keep <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec4 pc = projectionMatrix * viewMatrix * vec4(c, 1.0); float pr = H * 0.6 + R * 1.2; if (pc.w < -pr || abs(pc.x) > pc.w + pr * (projectionMatrix[0][0] + 1.0) || abs(pc.y) > pc.w + pr * (projectionMatrix[1][1] + 1.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float az = atan(to.x, to.z), el = clamp(asin(clamp(to.y / dist, -1.0, 1.0)), 0.07, 1.12), ce = cos(el), se = sin(el);
          vec3 rt = vec3(cos(az), 0.0, -sin(az)), fw = vec3(sin(az) * ce, se, cos(az) * ce), up = cross(fw, rt);
          vec2 q = position.xy; float hh = (H * ce + 2.0 * R * se) * 1.05, ww = 2.0 * R * 1.06; vec3 w = c + rt * q.x * 0.5 * ww + up * q.y * 0.5 * hh; float t = q.y * 0.5 + 0.5;
          w.xz += (vec2(fract(seed * 13.7), fract(seed * 29.3)) - 0.5) * (fract(seed * 3.9) > 0.86 ? 0.34 : 0.07) * H * t * t;                 // (none stands quite straight, and here and there one bows under its load)
          w.xz += vec2(0.8, 0.5) * (sin(uTime * (0.5 + seed * 0.4) + seed * 40.0) * 0.0028) * H * t * t;                 // heavy with snow: they barely stir
          vC = vec2(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5); vHz = hazeAt(w); vBn = bounceAt(w.xz); vR = rt; vU = up; vT = fw; vV = normalize(cameraPosition - w);
          float a8 = fract((az - iQ.y) / 6.28318 + 2.0) * 8.0, er = clamp((el * 57.2958 - 4.0) / 30.0, 0.0, 2.0); vI = vec3(a8, er, float(vi));
          vS = vec4(seed, 0.0, t, keep); { vec3 o = c + uSunDir * R * 1.5; vSh = vec2(sunShadow(o + vec3(0.0, H * 0.40, 0.0), 0.0010), 0.5 * sunShadow(o - vec3(0.0, H * 0.12, 0.0), 0.0010) + 0.5 * sunShadow(o - vec3(0.0, H * 0.34, 0.0), 0.0010)); } vLamp = (lampAt(iP.xz + rt.xz * q.x * R * 1.5) * lampH(w.y) + poolAt(w)) * 0.6;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); vec4 fr = projectionMatrix * viewMatrix * vec4(w + fw * min(R * (0.35 + 0.65 * se), dist * 0.5), 1.0); gl_Position.z = fr.z / fr.w * gl_Position.w;
        }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        ${AUR}
        ${BNC}
        ${BNC_SUN}
        varying vec4 vBn; uniform float uMSAA, uFr, uTAA; uniform sampler2D tPl, tPd; varying vec2 vC; varying vec4 vS; varying vec3 vR, vU, vT, vV; varying vec3 vI; varying vec4 vHz; varying vec3 vLamp; varying vec2 vSh;
        void main(){
          float sunK = mix(vSh.y, vSh.x, smoothstep(0.22, 0.80, vS.z));
          float di = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFr, vec2(0.06711056, 0.00583715)))); if (di > vS.w || vHz.a < 0.22 * di + 0.01) discard;
          float dc = mix(0.5, di, uTAA); vec2 cell = vec2(mod(floor(vI.x + dc), 8.0), min(2.0, floor(vI.y + dc)));      // between two views: dots that the frame blending smooths out (TAA), or a true cross-fade (MSAA)
          float k = floor(vI.z + 0.5); vec2 at = vec2(mod(k, 4.0) * 8.0, floor(k / 4.0) * 3.0) + cell, uv = (at + clamp(vC, 0.004, 0.996)) / vec2(32.0, 12.0), dx = dFdx(vC) / vec2(32.0, 12.0), dy = dFdy(vC) / vec2(32.0, 12.0);
          vec3 d = textureGrad(tPd, uv, dx * GRD, dy * GRD).rgb; vec3 alb = vec3(0.0); bool xf = uMSAA > 0.5 && uTAA < 0.5;
          if (xf) { alb = textureGrad(tPl, uv, dx * GRD, dy * GRD).rgb; float f = fract(vI.x + 0.5) - 0.5, w2 = 0.5 * smoothstep(0.12, 0.5, abs(f)); if (w2 > 0.004) { vec2 u2 = uv + vec2(mod(cell.x + (f > 0.0 ? 1.0 : 7.0), 8.0) - cell.x, 0.0) / vec2(32.0, 12.0); d = mix(d, textureGrad(tPd, u2, dx * GRD, dy * GRD).rgb, w2); alb = mix(alb, textureGrad(tPl, u2, dx * GRD, dy * GRD).rgb, w2); }
            f = min(vI.y, 2.0) - cell.y; w2 = 0.5 * smoothstep(0.12, 0.5, abs(f)); if (w2 > 0.004) { vec2 u2 = uv + vec2(0.0, sign(f) / 12.0); d = mix(d, textureGrad(tPd, u2, dx * GRD, dy * GRD).rgb, w2); alb = mix(alb, textureGrad(tPl, u2, dx * GRD, dy * GRD).rgb, w2); } }
          float lod = max(0.0, log2(max(length(dx * vec2(SW, SH)), length(dy * vec2(SW, SH))))), a = d.b * (1.0 + 0.22 * lod); a = clamp((a - 0.42) / max(fwidth(a), 0.12) + 0.5, 0.0, 1.0); if (a < mix(mix(0.5, 0.12 + 0.76 * di, uTAA), 0.08, uMSAA)) discard; if (!xf) alb = textureGrad(tPl, uv, dx * GRD, dy * GRD).rgb;
          alb = pow(alb, vec3(1.42)) * 1.06; float white = smoothstep(0.10, 0.45, alb.b); { float sd = fract(vS.x * 17.3), shed = smoothstep(0.62, 1.0, sd) * smoothstep(0.95, 0.25, vS.z + 0.5 * (vnoise(vC * vec2(5.0, 9.0) + vS.x * 40.0) - 0.5)) * white; alb = mix(alb, vec3(0.050, 0.078, 0.066) * (0.6 + 1.6 * alb.g), shed * 0.80); white *= 1.0 - shed; }      // some have shaken the snow off their lower boughs
          vec2 xy = d.rg * 2.0 - 1.0; vec3 n = normalize(vR * xy.x + vU * xy.y + vT * sqrt(max(0.05, 1.0 - dot(xy, xy)))); vec3 big = normalize(vR * (vC.x - 0.5) * 1.8 + vT * 0.7 + vec3(0.0, 0.25, 0.0)); vec3 nn = normalize(n * 0.72 + big * 0.42);
          float nl = dot(nn, uSunDir), wrap = clamp((nl + 0.18) / 1.18, 0.0, 1.0), ao = mix(0.50, 1.0, smoothstep(0.0, 0.7, vS.z)), back = pow(max(dot(-vV, uSunDir), 0.0), 3.0), rim = 1.0 - clamp(dot(nn, vV), 0.0, 1.0);
          vec3 amb = mix(uHaze * 0.72, uSkyColor * 1.25, 0.5 + 0.5 * nn.y) + uAur * (0.55 + 0.45 * nn.y) + bncSun(vBn, nn);
          vec3 c = alb * (amb * ao + uSunColor * sunK * wrap * 1.02 + vLamp * (0.55 + 0.45 * clamp(-nn.y + 0.6, 0.0, 1.0)));
          c += uSunColor * sunK * (white * rim * rim * (0.05 + 0.85 * back) + back * 0.05) * alb;                              // moonlight coming through the thin edges of the snow
          c *= 0.90 + 0.22 * vS.x; gl_FragColor = vec4(c * vHz.a + vHz.rgb, a);
        }` });
    this.shade = new THREE.ShaderMaterial({ uniforms: { ...this.tex, uSunDir: uniforms.uSunDir, uRH: { value: RH } }, side: THREE.DoubleSide, colorWrite: false,
      vertexShader: /* glsl */ `attribute vec4 iP, iQ; uniform vec3 uSunDir; uniform float uRH[16]; varying vec2 vU;
        void main(){ int vi = int(iQ.x + 0.5); float H = iP.w; if (H < 3.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } float R = H * uRH[vi] * (0.84 + 0.40 * fract(iQ.z * 5.31)), az = atan(uSunDir.x, uSunDir.z), se = clamp(uSunDir.y, 0.07, 0.9), ce = sqrt(1.0 - se * se); vec3 rt = vec3(cos(az), 0.0, -sin(az)), fw = vec3(sin(az) * ce, se, cos(az) * ce), up = cross(fw, rt);
          vec2 q = position.xy; float hh = (H * ce + 2.0 * R * se) * 1.05, ww = 2.0 * R * 1.06; vec3 w = iP.xyz + vec3(0.0, H * 0.5, 0.0) + rt * q.x * 0.5 * ww + up * q.y * 0.5 * hh; float a8 = floor(mod((az - iQ.y) / 6.28318 * 8.0 + 16.5, 8.0)); vec2 vC = vec2(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5);
          vec2 at = vec2(mod(float(vi), 4.0) * 8.0 + a8, floor(float(vi) / 4.0) * 3.0); vU = (at + clamp(vC, 0.004, 0.996)) / vec2(32.0, 12.0); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: 'uniform sampler2D tPd; varying vec2 vU; void main(){ if (texture2D(tPd, vU).b < 0.3) discard; gl_FragColor = vec4(1.0); }' });
    this.quad = new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3); this.idx = [0, 1, 2, 0, 2, 3];
  }
  // [x, y, z, height, kind, turn, seed] per tree, as one flat list; one mesh for each patch of forest
  add(L) {
    const n = L.length / 7; if (!n) return null; const P = new Float32Array(n * 4), Q = new Float32Array(n * 4), box = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const o = i * 7; P.set([L[o], L[o + 1], L[o + 2], L[o + 3]], i * 4); Q.set([L[o + 4], L[o + 5], L[o + 6], (L[o + 6] * 7919.7) % 1], i * 4); box.expandByPoint(v.set(L[o], L[o + 1], L[o + 2])); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', this.quad); g.setIndex(this.idx); g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(Q, 4)); g.instanceCount = n; box.expandByScalar(36); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingBox = box;
    const m = new THREE.Mesh(g, this.mat); m.userData = { c: g.boundingSphere.center.clone(), r: g.boundingSphere.radius, n }; m.matrixAutoUpdate = false; m.position.copy(m.userData.c); m.updateMatrix(); g.boundingSphere.center.set(0, 0, 0); this.group.add(m); this.meshes.add(m); return m;
  }
  remove(m) { this.group.remove(m); m.geometry.dispose(); this.meshes.delete(m); }
  // near cards first inside each patch, so what they hide is never painted; one patch a frame
  sort(cam) {
    let best = null, bs = 1; for (const m of this.meshes) { const c = m.userData.c, d = Math.max(60, Math.hypot(c.x - cam.x, c.z - cam.z) - m.userData.r * 0.7), a = m.userData.at, s = (a ? Math.hypot(a[0] - cam.x, a[1] - cam.z) : 1e4) / d / 0.35; if (d < 1400 && s > bs) { bs = s; best = m; } }
    if (!best) return; const m = best, G = m.geometry, A = [G.attributes.iP, G.attributes.iQ], n = m.userData.n, p = A[0].array, B = 48, cnt = new Uint32Array(B + 1), ring = new Uint8Array(n), far = m.userData.r * 2 + 200; m.userData.at = [cam.x, cam.z];
    for (let i = 0; i < n; i++) { const d = Math.hypot(p[i * 4] - cam.x, p[i * 4 + 1] - cam.y, p[i * 4 + 2] - cam.z); cnt[(ring[i] = Math.min(B - 1, Math.floor(Math.sqrt(d / far) * B))) + 1]++; } for (let i = 0; i < B; i++) cnt[i + 1] += cnt[i];
    const to = new Uint32Array(n); for (let i = 0; i < n; i++) to[i] = cnt[ring[i]]++; for (const a of A) { const src = a.array, dst = new Float32Array(src.length); for (let i = 0; i < n; i++) { const q = to[i] * 4, o = i * 4; dst[q] = src[o]; dst[q + 1] = src[o + 1]; dst[q + 2] = src[o + 2]; dst[q + 3] = src[o + 3]; } a.array = dst; a.needsUpdate = true; }
  }
  shades(x, z, r) { const out = []; for (const m of this.meshes) { if (Math.hypot(m.userData.c.x - x, m.userData.c.z - z) > r + m.userData.r) continue; let s = m.userData.shade; if (!s) { s = m.userData.shade = new THREE.Mesh(m.geometry, this.shade); s.frustumCulled = false; s.matrixAutoUpdate = false; } out.push(s); } return out; }
}
