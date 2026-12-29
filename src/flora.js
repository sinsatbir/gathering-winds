// Real plants for the Canyon of Wonders. Sixteen scanned trees and shrubs (Poly Haven, CC0) were each
// photographed from 24 directions with their surface direction (tools/flora/bake.py). A plant is then one
// upright card that always shows the picture for the side you see, lit by the sun of the moment, so
// thousands cost less than a few modelled ones. Boughs and vines are cards that stay where they grow.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, WIND, SHADOW, LIT, BOUNCE, BNC, BNC_SUN } from './glsl.js';
import { loadTex, stamped } from './teximg.js';
import { compressBitmap, canCompress, compressorBroken } from './texcomp.js';

// [half breadth over height, green lift, blue lift] per picture sheet (heights and breadths: tools/flora plants.json)
const RH = [0.175, 0.216, 0.242, 0.323, 0.295, 0.507, 0.231, 0.32, 0.515, 0.925, 0.828, 0.627, 0.639, 0.932, 0.873, 2.53];
export const P = { firA: 0, firB: 1, firC: 2, yfirA: 3, yfirB: 4, yfirC: 5, pineA: 6, pineB: 7, islA: 8, islB: 9, islC: 10, small: 11, jaca: 12, bush: 13, shrub: 14, fern: 15 };

export const CANOPY = /* glsl */ `
  uniform sampler2D uCanopy; uniform vec4 uCanopyRect; uniform float uCanopyOn;
  float canopyDim(vec3 p){ if (uCanopyOn < 0.5) return 1.0; vec2 uv = (p.xz - uCanopyRect.xy) / uCanopyRect.zw; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
    vec4 c = texture2D(uCanopy, uv); float fleck = smoothstep(0.5, 0.7, vnoise(p.xz * 0.045 + p.y * 0.03)); return mix(1.0, 0.3 + 0.7 * fleck, c.r * smoothstep(c.g + 8.0, c.g - 6.0, p.y)); }`;
// leaf light: sun wrapped round the crown, sky from above, and the glow of sun coming through from behind
const LEAF = /* glsl */ `
  const vec3 uThru = vec3(0.95, 1.05, 0.48);
  varying vec4 vBn;
  ${BNC}
  ${BNC_SUN}
  vec3 leafLight(vec3 a, vec3 n, vec3 v, float sh, float ao, float thru){
    float nl = dot(n, uSunDir), w = clamp((nl + 0.3) / 1.3, 0.0, 1.0), back = max(dot(-v, uSunDir), 0.0), rim = 1.0 - max(dot(n, v), 0.0); back *= back * back;
    vec3 sky = (mix(uHaze * vec3(0.9, 0.95, 0.8), uSkyColor * 1.9, 0.5 + 0.5 * n.y) + uGold * 0.25) * ao;
    vec3 c = a * (sky + bncSun(vBn, n) * (0.4 + 0.6 * ao) + uSunColor * sh * (0.92 * w * ao + thru * (0.22 + 1.5 * back) * uThru));
    return c + uSunColor * sh * a * (rim * rim * rim) * (0.35 + 1.4 * back);                     // the bright rim of a backlit crown
  }`;

export class Flora {
  constructor(scene, uniforms, base, renderer) {
    this.scene = scene; this.u = uniforms; this.group = new THREE.Group(); this.group.name = 'flora'; scene.add(this.group); this.meshes = []; this.draw = 2300; this.kinds = P;
    const blank = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
    this.tex = { tPl: { value: blank(60, 70, 40) }, tPd: { value: blank(128, 128, 0) }, tSp: { value: blank(60, 70, 40) }, tSd: { value: blank(128, 128, 0) } };
    const AN = uniforms.uMSAA && !uniforms.uMSAA.value ? 2 : 4, shrink = canCompress(renderer) && !compressorBroken();
    for (const [k, n] of [['tPl', 'plants'], ['tPd', 'plantsd'], ['tSp', 'sprays'], ['tSd', 'spraysd']]) loadTex(stamped(`${base}textures/${n}.webp`), { flipY: false, wrap: false, share: false, aniso: AN, onLoad: async (t) => {
      try { if (shrink) { const c = await compressBitmap(await createImageBitmap(t.image)); c.colorSpace = THREE.NoColorSpace; c.anisotropy = AN; this.tex[k].value = c; t.dispose(); return; } } catch (e) { /* the plain picture */ } this.tex[k].value = t; } });
    const common = { ...uniforms, ...this.tex, uFar: { value: 2600 }, uMSAA: uniforms.uMSAA || { value: 1 } };
    this.uFar = common.uFar;
    const lite = !common.uMSAA.value, defines = lite ? { GW_LITE: 1, BIAS: '-0.7', GRD: '0.62' } : { BIAS: '0.0', GRD: '1.0' };      // no multisampling (built-in graphics): the plain, quicker reading of the pictures
    this.plantMat = new THREE.ShaderMaterial({ uniforms: common, defines, side: THREE.DoubleSide, alphaToCoverage: !lite,
      vertexShader: /* glsl */ `attribute vec4 iP, iQ; attribute vec3 iL; uniform float uFar; uniform float uRH[16]; varying vec4 vHz; varying float vTn;
        ${NOISE}
        ${ATMOS}
        ${WIND}
        ${SHADOW}
        ${CANOPY}
        ${BOUNCE}
        varying vec4 vBn;
        ${LIT}
        varying vec2 vC; varying vec4 vS; varying vec3 vW, vR, vU, vT; varying vec3 vI; varying float vG;
        void main(){
          int vi = int(iQ.x + 0.5); float H = iP.w, R = H * uRH[vi] * iL.z, seed = iQ.z; vec3 c = iP.xyz + vec3(0.0, H * 0.5, 0.0), to = cameraPosition - c; float dist = length(to);
          float keep = 1.0 - smoothstep(uFar * 0.8, uFar, dist + seed * 220.0), small = 160.0 + H * 150.0; keep *= 1.0 - smoothstep(small * 0.85, small, dist);      // (not thinned with distance: plants sprang up ahead)
          if (keep <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec4 pc = projectionMatrix * viewMatrix * vec4(c, 1.0); float pr = H * 0.6 + R * 1.2; if (pc.w < -pr || abs(pc.x) > pc.w + pr * (projectionMatrix[0][0] + 1.0) || abs(pc.y) > pc.w + pr * (projectionMatrix[1][1] + 1.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }      // out of view: no more work
          float az = atan(to.x, to.z), el = clamp(asin(clamp(to.y / dist, -1.0, 1.0)), 0.07, 1.12), ce = cos(el), se = sin(el);
          vec3 rt = vec3(cos(az), 0.0, -sin(az)), fw = vec3(sin(az) * ce, se, cos(az) * ce), up = cross(fw, rt);
          vec2 q = position.xy; float hh = (H * ce + 2.0 * R * se) * 1.05, ww = 2.0 * R * 1.06;
          vec3 w = c + rt * q.x * 0.5 * ww + up * q.y * 0.5 * hh; float t = q.y * 0.5 + 0.5;
          float gu = gust(iP.xz), shiver = sin(uTime * (0.7 + seed * 0.5) + seed * 40.0 + iP.x * 0.03) + 0.5 * sin(uTime * 1.9 + iP.z * 0.05 + seed * 9.0);
          w.xz += (iL.xy * H + WDIR * (shiver * (0.004 + 0.009 * gu) + 0.045 * gu) * min(H, 26.0)) * t * t;
          vC = vec2(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5); vW = w; vHz = hazeAt(w); vBn = bounceAt(w.xz); vTn = vnoise(w.xz * 0.012 + 7.0); vR = rt; vU = up; vT = fw;
          float a8 = fract((az - iQ.y) / 6.28318 + 2.0) * 8.0, er = clamp((el * 57.2958 - 4.0) / 30.0, 0.0, 2.0);
          vG = vi > 12 && H < 12.0 && dist < 900.0 && fract(seed * 7.3) < 0.55 ? lit(c, seed) * uGlowK * (0.75 + 0.25 * sin(uTime * (0.5 + seed) + seed * 50.0)) : 0.0;
          vI = vec3(a8, er, float(vi)); vS = vec4(seed, sunShadow(c + vec3(0.0, H * 0.35, 0.0), 0.0012), canopyDim(c), keep);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); vec4 fr = projectionMatrix * viewMatrix * vec4(w + fw * min(R * (0.35 + 0.65 * se), dist * 0.5), 1.0); gl_Position.z = fr.z / fr.w * gl_Position.w;   // a broad plant stands in front of the ground at its own feet
        }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        uniform vec3 uPhotoLight; uniform float uMSAA, uFr, uTAA; uniform sampler2D tPl, tPd; varying vec2 vC; varying vec4 vS; varying vec3 vW, vR, vU, vT; varying vec3 vI; varying float vG; varying vec4 vHz; varying float vTn;
        ${LEAF}
        void main(){
          float di = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFr, vec2(0.06711056, 0.00583715)))); if (di > vS.w || vHz.a < 0.22 * di + 0.01) discard;      // (and gone where only cloud is left of it)
          float dc = mix(0.5, di, uTAA); vec2 cell = vec2(mod(floor(vI.x + dc), 8.0), min(2.0, floor(vI.y + dc)));                 // the nearest picture, neighbours blended grain by grain (TAA) or cross-faded (MSAA)
          float k = floor(vI.z + 0.5); vec2 at = vec2(mod(k, 4.0) * 8.0, floor(k / 4.0) * 3.0) + cell, uv = (at + clamp(vC, 0.004, 0.996)) / vec2(32.0, 12.0);
          vec2 dx = dFdx(vC) / vec2(32.0, 12.0), dy = dFdy(vC) / vec2(32.0, 12.0);
          vec3 d = textureGrad(tPd, uv, dx * GRD, dy * GRD).rgb; vec3 alb = vec3(0.0); bool xf = uMSAA > 0.5 && uTAA < 0.5;
          if (xf) { alb = textureGrad(tPl, uv, dx * GRD, dy * GRD).rgb; float f = fract(vI.x + 0.5) - 0.5, w2 = 0.5 * smoothstep(0.12, 0.5, abs(f)); if (w2 > 0.004) { vec2 u2 = uv + vec2(mod(cell.x + (f > 0.0 ? 1.0 : 7.0), 8.0) - cell.x, 0.0) / vec2(32.0, 12.0); d = mix(d, textureGrad(tPd, u2, dx * GRD, dy * GRD).rgb, w2); alb = mix(alb, textureGrad(tPl, u2, dx * GRD, dy * GRD).rgb, w2); }
            f = min(vI.y, 2.0) - cell.y; w2 = 0.5 * smoothstep(0.12, 0.5, abs(f)); if (w2 > 0.004) { vec2 u2 = uv + vec2(0.0, sign(f) / 12.0); d = mix(d, textureGrad(tPd, u2, dx * GRD, dy * GRD).rgb, w2); alb = mix(alb, textureGrad(tPl, u2, dx * GRD, dy * GRD).rgb, w2); } }
          float lod = max(0.0, log2(max(length(dx * vec2(4096.0, 2496.0)), length(dy * vec2(4096.0, 2496.0))))), a = d.b * (1.0 + 0.22 * lod); a = clamp((a - 0.42) / max(fwidth(a), 0.12) + 0.5, 0.0, 1.0); if (a < mix(mix(0.5, 0.12 + 0.76 * di, uTAA), 0.08, uMSAA)) discard; if (!xf) alb = textureGrad(tPl, uv, dx * GRD, dy * GRD).rgb;
          
          alb *= alb * (0.63 + 0.4 * alb); float tn = vTn;
          alb = mix(vec3(dot(alb, vec3(0.3, 0.59, 0.11))), alb, k > 10.5 ? 0.66 : 0.80); alb *= mix(vec3(0.74, 0.92, 0.86), vec3(1.04, 1.05, 0.80), tn * 0.55 + 0.45 * fract(vS.x * 3.7)) * (0.74 + 0.42 * vS.x);      // (stand to stand and tree to tree from blue-green to a warm olive, none of them lime)
          vec2 xy = d.rg * 2.0 - 1.0; vec3 n = normalize(vR * xy.x + vU * xy.y + vT * sqrt(max(0.06, 1.0 - dot(xy, xy)))); n = normalize(n + vec3(0.0, 0.25, 0.0) + vR * (vC.x - 0.5) * 0.7);
          vec3 v = normalize(cameraPosition - vW); float low = smoothstep(1.0, 0.35, vC.y), ao = mix(0.55, 1.0, low);
          vec3 c = leafLight(alb * 1.55, n, v, vS.y * vS.z, ao * mix(0.6, 1.0, vS.z), 0.34) * max(uPhotoLight.g / 1.9, 0.24);
          // living light: from within the leaf, strongest along the young tips and paler veins, never a dot
          if (vG > 0.004) { float lf = dot(alb, vec3(0.3, 0.6, 0.1)), vein = smoothstep(0.02, 0.16, lf) * (0.35 + 0.65 * smoothstep(0.75, 0.1, vC.y)); c += mix(vec3(0.05, 0.62, 0.42), vec3(0.16, 0.42, 0.85), smoothstep(0.35, 0.8, fract(vS.x * 5.1))) * vG * vein * vein * (0.22 + 1.9 * min(uPhotoLight.g, 1.2)); }
          gl_FragColor = vec4(c * vHz.a + vHz.rgb, a);
        }` });
    this.plantMat.uniforms.uRH = { value: RH };
    // ---- boughs (0…5) and hanging vines (6, 7): two crossed cards along a direction, bowing under their weight
    this.boughMat = new THREE.ShaderMaterial({ uniforms: common, defines, side: THREE.DoubleSide, alphaToCoverage: !lite,
      vertexShader: /* glsl */ `attribute vec4 iP, iD; attribute vec4 iS; varying vec4 vHz;
        ${NOISE}
        ${ATMOS}
        ${SHADOW}
        ${CANOPY}
        ${BOUNCE}
        varying vec4 vBn;
        varying vec2 vC; varying vec3 vW, vX, vY, vZ; varying vec4 vS;
        void main(){
          float L = iP.w, t = position.y, sd = iS.z; float dist = length(cameraPosition - iP.xyz); float TH = 1.2;
          #ifdef GW_LITE
          TH = 1.0;
          #endif
          if (iS.w > TH - 0.62 * TH * smoothstep(350.0, 2400.0, dist) || dist > 3400.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec4 pc = projectionMatrix * viewMatrix * vec4(iP.xyz, 1.0); float pr = L * 1.35; if (pc.w < -pr || abs(pc.x) > pc.w + pr * (projectionMatrix[0][0] + 1.0) || abs(pc.y) > pc.w + pr * (projectionMatrix[1][1] + 1.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }      // out of view: no more work
          float grow = 1.0 + 0.55 * smoothstep(300.0, 2400.0, dist);                                 // fewer far off, each a little broader
          vec3 d = normalize(iD.xyz), sx = normalize(abs(d.y) > 0.97 ? vec3(cos(sd * 6.28), 0.0, sin(sd * 6.28)) : cross(d, vec3(0.0, 1.0, 0.0))), sy = cross(sx, d);
          if (position.z > 0.5) { vec3 q = sx; sx = sy; sy = -q; }
          float ro = (sd - 0.5) * 1.1, cr = cos(ro), sr = sin(ro); vec3 ax = sx * cr + sy * sr, nz = sy * cr - sx * sr;
          float sway = sin(uTime * (0.9 + sd * 0.5) + sd * 40.0 + iP.x * 0.06) * 0.02 + sin(uTime * 2.3 + sd * 17.0) * 0.008;
          vec3 w = iP.xyz + d * t * L + ax * position.x * L * iS.y * grow * 0.5 + vec3(0.0, -iD.w * t * t * L, 0.0) + (nz + vec3(0.4, 0.0, 0.3)) * sway * t * t * L;
          vC = vec2(position.x * 0.5 + 0.5, iS.x > 5.5 ? t : 1.0 - t); vW = w; vHz = hazeAt(w); vBn = bounceAt(w.xz); vX = ax; vY = iS.x > 5.5 ? -d : d; vZ = nz; vS = vec4(iS.x, sd, sunShadow(iP.xyz + vec3(0.0, 6.0, 0.0), 0.0012), canopyDim(iP.xyz + vec3(0.0, 4.0, 0.0)));
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        uniform vec3 uPhotoLight; uniform float uMSAA, uFr, uTAA; uniform sampler2D tSp, tSd; varying vec2 vC; varying vec3 vW, vX, vY, vZ; varying vec4 vS; varying vec4 vHz;
        ${LEAF}
        void main(){
          vec3 e0 = cameraPosition - vW; float ed0 = length(e0), di = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFr, vec2(0.06711056, 0.00583715)))); if (min(smoothstep(0.1, 0.34, abs(dot(e0 / ed0, normalize(vZ)))), smoothstep(5.0, 16.0, ed0)) < di || vHz.a < 0.22 * di + 0.01) discard;   // a card seen edge-on, or in your face, melts away
          float k = floor(vS.x + 0.5); vec2 uv = (vec2(mod(k, 4.0), floor(k / 4.0)) + clamp(vC, 0.004, 0.996)) / vec2(4.0, 2.0); vec3 d = texture2D(tSd, uv, BIAS).rgb;
          float lod = max(0.0, log2(max(length(dFdx(uv) * vec2(4096.0, 3072.0)), length(dFdy(uv) * vec2(4096.0, 3072.0))))), a = d.b * (1.0 + 0.24 * lod); a = clamp((a - 0.42) / max(fwidth(a), 0.12) + 0.5, 0.0, 1.0); if (a < mix(mix(0.5, 0.12 + 0.76 * di, uTAA), 0.08, uMSAA)) discard;
          vec3 alb = texture2D(tSp, uv, BIAS).rgb; alb *= alb * (0.63 + 0.4 * alb); if (k > 5.5) alb *= vec3(0.75, 0.62, 0.6); else { alb = mix(vec3(dot(alb, vec3(0.3, 0.59, 0.11))), alb, 0.8); alb *= mix(vec3(0.82, 1.0, 0.9), vec3(1.18, 1.17, 0.84), vS.y); }
          vec2 xy = d.rg * 2.0 - 1.0; vec3 v = normalize(cameraPosition - vW), z = dot(vZ, v) < 0.0 ? -vZ : vZ, n = normalize(vX * xy.x + vY * xy.y + z * sqrt(max(0.06, 1.0 - dot(xy, xy))) + vec3(0.0, 0.45, 0.0));
          vec3 c = leafLight(alb * 1.6, n, v, vS.z * mix(0.35, 1.0, vS.w), mix(0.6, 1.0, vS.w), 0.4) * max(uPhotoLight.g / 1.9, 0.24);
          gl_FragColor = vec4(c * vHz.a + vHz.rgb, a);
        }` });
    // the same plants as the sun sees them: plain cut-outs turned to the light, for the shadow picture (wonders.js shadows())
    const cut = 'gl_FragColor = vec4(1.0);', su = { ...this.tex, uSunDir: uniforms.uSunDir, uRH: { value: RH } };
    this.plantShade = new THREE.ShaderMaterial({ uniforms: su, side: THREE.DoubleSide, colorWrite: false,
      vertexShader: /* glsl */ `attribute vec4 iP, iQ; attribute vec3 iL; uniform vec3 uSunDir; uniform float uRH[16]; varying vec2 vU, vC;
        void main(){ int vi = int(iQ.x + 0.5); float H = iP.w; if (H < 3.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } float R = H * uRH[vi] * iL.z, az = atan(uSunDir.x, uSunDir.z), se = clamp(uSunDir.y, 0.07, 0.9), ce = sqrt(1.0 - se * se); vec3 rt = vec3(cos(az), 0.0, -sin(az)), fw = vec3(sin(az) * ce, se, cos(az) * ce), up = cross(fw, rt);
          vec2 q = position.xy; float hh = (H * ce + 2.0 * R * se) * 1.05, ww = 2.0 * R * 1.06, t = q.y * 0.5 + 0.5; vec3 w = iP.xyz + vec3(0.0, H * 0.5, 0.0) + rt * q.x * 0.5 * ww + up * q.y * 0.5 * hh; w.xz += iL.xy * H * t * t;
          float a8 = floor(mod((az - iQ.y) / 6.28318 * 8.0 + 16.5, 8.0)); vC = vec2(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5); vec2 at = vec2(mod(float(vi), 4.0) * 8.0 + a8, floor(float(vi) / 4.0) * 3.0); vU = (at + clamp(vC, 0.004, 0.996)) / vec2(32.0, 12.0); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `uniform sampler2D tPd; varying vec2 vU; void main(){ if (texture2D(tPd, vU).b < 0.3) discard; ${cut} }` });
    this.boughShade = new THREE.ShaderMaterial({ uniforms: su, side: THREE.DoubleSide, colorWrite: false,
      vertexShader: /* glsl */ `attribute vec4 iP, iD, iS; varying vec2 vU;
        void main(){ float L = iP.w, t = position.y, sd = iS.z; vec3 d = normalize(iD.xyz), sx = normalize(abs(d.y) > 0.97 ? vec3(cos(sd * 6.28), 0.0, sin(sd * 6.28)) : cross(d, vec3(0.0, 1.0, 0.0))), sy = cross(sx, d); if (position.z > 0.5) { vec3 q = sx; sx = sy; sy = -q; } float ro = (sd - 0.5) * 1.1, cr = cos(ro), sr = sin(ro); vec3 ax = sx * cr + sy * sr;
          vec3 w = iP.xyz + d * t * L + ax * position.x * L * iS.y * 0.55 + vec3(0.0, -iD.w * t * t * L, 0.0); vec2 c = vec2(position.x * 0.5 + 0.5, iS.x > 5.5 ? t : 1.0 - t); float k = floor(iS.x + 0.5); vU = (vec2(mod(k, 4.0), floor(k / 4.0)) + clamp(c, 0.004, 0.996)) / vec2(4.0, 2.0); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `uniform sampler2D tSd; varying vec2 vU; void main(){ if (texture2D(tSd, vU).b < 0.3) discard; ${cut} }` });
    this.pg = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]; this.bg = []; for (const z of [0, 1]) for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) this.bg.push(x, y, z);
  }
  _mesh(P0, idx, attrs, n, mat, list, pad) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3)); g.setIndex(idx); const box = new THREE.Box3(), v = new THREE.Vector3();
    for (const [k, arr, sz] of attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(arr), sz)); g.instanceCount = n;
    for (const q of list) box.expandByPoint(v.set(q[0], q[1], q[2])); box.expandByScalar(pad); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingBox = box;
    const m = new THREE.Mesh(g, mat), c = g.boundingSphere.center.clone(); m.position.copy(c); g.boundingSphere.center.set(0, 0, 0); m.matrixAutoUpdate = false; m.updateMatrix(); m.userData.c = c; m.userData.r = g.boundingSphere.radius; this.group.add(m); this.meshes.push(m); return m;
  }
  // list of [x, y, z, height, picture, yaw, seed, leanX, leanZ, breadth]; one mesh (call it per tile)
  plants(list) {
    if (!list.length) return null; if (this.solids) for (const q of list) this.solids.plant(q[0], q[1], q[2], q[3], q[3] * (this.kinds.RH || RH)[Math.round(q[4])] * 0.7); const n = list.length, order = list.map((q) => [q, (q[6] * 7919.7) % 1]);
    return this._mesh(this.pg, [0, 1, 2, 0, 2, 3], [['iP', list.flatMap((q) => [q[0], q[1], q[2], q[3]]), 4], ['iQ', order.flatMap(([q, o]) => [q[4], q[5], q[6], o]), 4], ['iL', list.flatMap((q) => [q[7] || 0, q[8] || 0, q[9] || 1]), 3]], n, this.plantMat, list, 40);
  }
  // list of [x, y, z, length, dx, dy, dz, droop, card, breadth over length, seed]
  boughs(list) {
    if (!list.length) return null; const order = list.map((q) => (q[10] * 7919.7) % 1);
    return this._mesh(this.bg, [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7], [['iP', list.flatMap((q) => [q[0], q[1], q[2], q[3]]), 4], ['iD', list.flatMap((q) => [q[4], q[5], q[6], q[7]]), 4], ['iS', list.flatMap((q, i) => [q[8], q[9], q[10], order[i]]), 4]], list.length, this.boughMat, list, 30);
  }
  remove(m) { if (!m) return; this.group.remove(m); m.geometry.dispose(); const i = this.meshes.indexOf(m); if (i >= 0) this.meshes.splice(i, 1); }
  // many plants or boughs, split into tiles so what is behind the camera costs nothing
  scatter(list, kind = 'plants', T = 500) { const M = new Map(); for (const q of list) { const k = Math.floor(q[0] / T) + ',' + Math.floor(q[2] / T); (M.get(k) || M.set(k, []).get(k)).push(q); } for (const l of M.values()) this[kind](l); }
  // The cards of one mesh, nearest first, so those behind are hidden before they are painted (the forest was
  // painted a dozen times over). A quick sort into 48 rings; one mesh a frame, the near ones in turn
  _sort(m, cam) {
    const G = m.geometry, A = ['iP', 'iQ', 'iL', 'iD', 'iS'].map((k) => G.attributes[k]).filter(Boolean), n = G.instanceCount, p = A[0].array; if (n < 24) return;
    const B = 48, cnt = new Uint32Array(B + 1), ring = new Uint8Array(n), far = m.userData.r * 2 + 200;
    for (let i = 0; i < n; i++) { const d = Math.hypot(p[i * 4] - cam.x, p[i * 4 + 1] - cam.y, p[i * 4 + 2] - cam.z); cnt[(ring[i] = Math.min(B - 1, Math.floor(Math.sqrt(d / far) * B))) + 1]++; }
    for (let i = 0; i < B; i++) cnt[i + 1] += cnt[i];
    const to = new Uint32Array(n); for (let i = 0; i < n; i++) to[i] = cnt[ring[i]]++;
    for (const a of A) { const s = a.itemSize, src = a.array, dst = new Float32Array(src.length); for (let i = 0; i < n; i++) { const q = to[i] * s, o = i * s; for (let j = 0; j < s; j++) dst[q + j] = src[o + j]; } a.array = dst; a.needsUpdate = true; }
    m.userData.at = [cam.x, cam.y, cam.z];
  }
  // stand-ins for the shadow picture: every plant and bough within r of a place
  shades(x, z, r) {
    const out = []; for (const m of this.meshes) { if (Math.hypot(m.userData.c.x - x, m.userData.c.z - z) > r + m.userData.r) continue; let s = m.userData.shade; if (!s) { s = m.userData.shade = new THREE.Mesh(m.geometry, m.material === this.boughMat ? this.boughShade : this.plantShade); s.frustumCulled = false; s.matrixAutoUpdate = false; } out.push(s); } return out;
  }
  update(cam) {
    let best = null, bs = 1;
    for (const m of this.meshes) { if (!m.visible) continue; const c = m.userData.c, d = Math.max(60, Math.hypot(c.x - cam.x, c.z - cam.z) - m.userData.r * 0.7), a = m.userData.at, moved = a ? Math.hypot(a[0] - cam.x, a[1] - cam.y, a[2] - cam.z) : 1e4, s = moved / d / 0.35; if (d < 1500 && s > bs) { bs = s; best = m; } }
    if (best) this._sort(best, cam);
    this.uFar.value = this.draw;
    for (const m of this.meshes) { const d = Math.hypot(m.userData.c.x - cam.x, m.userData.c.z - cam.z); m.visible = d < m.userData.r + (m.material === this.boughMat ? 3400 : this.draw); m.renderOrder = -1 + Math.min(0.9, d / 6000); }
  }
}
