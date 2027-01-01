import { groundTex, GROUND_PARS, GROUND_READ, GROUND_LAY } from './ground.js';
import * as THREE from 'three';
import { MAP, height, WATER_Y, WATERS, waterMask, PHOTO, CHAPTER, CORE, OWN_LAND } from './world.js';
import { SHADOW, NOISE_TEX as NOISE, ATMOS, WIND, BOUNCE, BNC } from './glsl.js';
import { snowMaterial } from './northlight.js';
import { compressBitmap, compressorBroken } from './texcomp.js';
import { loadTex, stamped, fetchBlob, pics } from './teximg.js';

// Builds the displaced terrain as a grid of chunks (each frustum-culled), with
// heights baked into vertices and normals from the continuous global grid so
// chunk edges never show seams. Also returns a half-float height texture the
// water shader uses for depth colour and shore foam.
export function buildTerrain(uniforms, { spacing, photoTex }) {
  const W = MAP.x1 - MAP.x0, L = MAP.z0 - MAP.z1;
  const segX = Math.round(W / spacing), segZ = Math.round(L / spacing);
  const nx = segX + 1, nz = segZ + 1;
  const sx = W / segX, sz = L / segZ;
  const H = new Float32Array(nx * nz);
  const hData = new Uint16Array(nx * nz * 2);
  for (let j = 0; j < nz; j++) {
    const z = MAP.z0 - j * sz;
    for (let i = 0; i < nx; i++) {
      const x = MAP.x0 + i * sx;
      const h = height(x, z);
      H[j * nx + i] = h;
      hData[(j * nx + i) * 2] = THREE.DataUtils.toHalfFloat(h);
      hData[(j * nx + i) * 2 + 1] = THREE.DataUtils.toHalfFloat(waterMask(x, z));
    }
  }
  const at = (i, j) => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];

  const CELLS = 96;
  const group = new THREE.Group();
  const mat = makeMaterial(uniforms, photoTex);
  for (let cj = 0; cj < segZ; cj += CELLS) {
    for (let ci = 0; ci < segX; ci += CELLS) {
      const i1 = Math.min(segX, ci + CELLS), j1 = Math.min(segZ, cj + CELLS);
      const cw = i1 - ci + 1, ch = j1 - cj + 1;
      const pos = new Float32Array(cw * ch * 3), nor = new Float32Array(cw * ch * 3);
      for (let j = cj; j <= j1; j++) for (let i = ci; i <= i1; i++) {
        const k = ((j - cj) * cw + (i - ci)) * 3;
        pos[k] = MAP.x0 + i * sx; pos[k + 1] = at(i, j); pos[k + 2] = MAP.z0 - j * sz;
        const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * sx);
        const dz = (at(i, j + 1) - at(i, j - 1)) / (-2 * sz);
        const l = Math.hypot(dx, 1, dz);
        nor[k] = -dx / l; nor[k + 1] = 1 / l; nor[k + 2] = -dz / l;
      }
      const idx = new Uint32Array((cw - 1) * (ch - 1) * 6);
      let t = 0;
      for (let j = 0; j < ch - 1; j++) for (let i = 0; i < cw - 1; i++) {
        const a = j * cw + i, b = a + 1, c = a + cw, d = c + 1;
        idx[t++] = a; idx[t++] = b; idx[t++] = c;
        idx[t++] = b; idx[t++] = d; idx[t++] = c;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 0;
      group.add(m);
    }
  }

  const heightTex = new THREE.DataTexture(hData, nx, nz, THREE.RGFormat, THREE.HalfFloatType);
  heightTex.colorSpace = THREE.NoColorSpace;
  heightTex.magFilter = THREE.LinearFilter;
  heightTex.minFilter = THREE.LinearFilter;
  heightTex.needsUpdate = true;
  return { hooks: {}, mesh: group, heightTex, material: mat };
}

// the strip along a lake: where the photo still shows water on ground that is now dry it becomes the shingle it is, and the last hand's breadth is wet
const SHORE = ['kander', 'school', 'crater'].includes(CHAPTER) ? WATERS.map((w) => `
        if (vW.y < ${(w.level + 16).toFixed(2)} + 110.0 * smoothstep(0.8, 0.55, n.y) && vW.y > ${(w.level - 4).toFixed(2)} && gdist < 4000.0 && abs(vW.x - ${w.lake.x.toFixed(1)}) < ${(w.lake.rx + 90).toFixed(1)} && abs(vW.z - ${w.lake.z.toFixed(1)}) < ${(w.lake.rz + 90).toFixed(1)}) {
          float dh = vW.y - ${w.level.toFixed(2)}; vec3 pg = pow(max(photoAt(vW.xz), 0.0), vec3(1.0 / 2.2)); float blue = smoothstep(0.03, 0.10, min(pg.b, pg.g + 0.03) - pg.r) * smoothstep(0.68, 0.5, pg.g);${CHAPTER === 'crater' ? ' blue = max(blue, smoothstep(0.05, 0.12, pg.g - pg.r) * smoothstep(4.0, 1.5, dh));' : ''}
          float stones = mix(gB.b * 0.45 + gA.b * 0.55, gB.a * 0.45 + gA.a * 0.55, smoothstep(0.35, 0.65, vnoise(vW.xz * 0.07)));
          col = mix(col, ${CHAPTER === 'crater' ? 'vec3(0.20, 0.18, 0.145)' : 'vec3(0.205, 0.21, 0.195)'} * exp((stones - 0.5) * 2.6) * (0.7 + 0.35 * vnoise(vW.xz * 0.19) + 0.3 * vnoise(vW.xz * 0.9)), blue);
          col *= mix(1.0, 0.62, smoothstep(0.42, 0.10, dh + (vnoise(vW.xz * 0.35) - 0.5) * 0.35) * (1.0 - smoothstep(400.0, 900.0, gdist))); }`).join('') : '';

function makeMaterial(uniforms, photoTex) {
  if (CHAPTER === 'lapland' && photoTex) return snowMaterial(uniforms, photoTex);
  const u = photoTex ? Object.assign({}, uniforms, {
    uPhoto: { value: photoTex },
    uPhotoRect: { value: new THREE.Vector4(PHOTO.x0, PHOTO.z0, PHOTO.w, PHOTO.h) }, uCore: { value: CORE.map((c) => new THREE.Vector4(...c)) }, uOwn: { value: OWN_LAND.map((c) => new THREE.Vector4(...c)) },
  }) : uniforms;
  return new THREE.ShaderMaterial({
    uniforms: u,
    defines: photoTex ? { USE_PHOTO: '', ...(CORE.length ? { GW_CORE: CORE.length } : {}), ...(OWN_LAND.length ? { GW_OWN: OWN_LAND.length } : {}) } : {},
    vertexShader: /* glsl */ `
      varying vec3 vW; varying vec3 vN; varying float vCs; varying vec4 vBnc;
      ${NOISE}
      ${ATMOS}
      ${BOUNCE}
      void main(){
        vW = position; vN = normal; vBnc = bounceAt(position.xz);
        vCs = cloudShadow(position.xz);     // cloud shadows are hundreds of metres across: per vertex is plenty
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vW; varying vec3 vN; varying float vCs; varying vec4 vBnc;
      #ifdef GW_CORE
      uniform vec4 uCore[GW_CORE]; uniform sampler2D uCgRoad, uCgDet, uCgShore; uniform float uNight;
      #endif
      #ifdef GW_OWN
      uniform vec4 uOwn[GW_OWN];
      #endif
      ${BNC}
      #ifdef USE_PHOTO
      uniform sampler2D uPhoto; uniform vec4 uPhotoRect;
      #endif
      #ifdef GW_GRAIN
      uniform sampler2D uGrain;
      #endif
      #ifdef GW_CANOPY
      uniform sampler2D uCanopy, uFloor; uniform vec4 uCanopyRect; uniform float uCanopyOn;
      #endif
      #ifdef USE_TILES
      uniform sampler2D uDetail; uniform vec4 uDetailRect; uniform float uHasDetail;
      #ifdef USE_PATCH
      uniform vec3 uPGain; uniform vec3 uPBias; uniform float uPAlpha; uniform vec4 uPEdge;
      #endif
      #endif
      #ifdef USE_PHOTO
      uniform sampler2D uRiver; uniform float uHasRiver; uniform float u3DRiver;
      vec3 photoAt(vec2 xz){
        vec3 c = pow(texture2D(uPhoto, (xz - uPhotoRect.xy) / uPhotoRect.zw).rgb, vec3(2.2));
        #ifdef USE_TILES
        #ifdef USE_PATCH
        if (uHasDetail > 0.5) c = pow(clamp(texture2D(uDetail, clamp((xz - uDetailRect.xy) / uDetailRect.zw, 0.0, 1.0)).rgb * uPGain + uPBias, 0.0, 1.0), vec3(2.2));
        #else
        if (uHasDetail > 0.5) c = pow(texture2D(uDetail, clamp((xz - uDetailRect.xy) / uDetailRect.zw, 0.0, 1.0)).rgb, vec3(2.2));
        #endif
        #endif
        return c;
      }
      #endif
      uniform vec3 uPhotoLight; uniform vec4 uSeason; uniform float uWet, uWetK; uniform float uFlash; uniform float uSnowLine;
      ${NOISE}
      ${ATMOS}
      ${SHADOW}
      #ifdef GW_GROUND
      ${GROUND_PARS}
      #ifdef GW_FIELDS
      uniform sampler2D uFields;
      #endif
      ${WIND}
      #endif
      vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
      void main(){
      #ifdef GW_OWN
        if (vW.y > 9.0) for (int i = 0; i < GW_OWN; i++) if (vW.x > uOwn[i].x && vW.z > uOwn[i].y && vW.x < uOwn[i].z && vW.z < uOwn[i].w) discard;
      #endif
      #ifdef GW_CORE
        for (int i = 0; i < GW_CORE; i++) if (vW.x > uCore[i].x && vW.z > uCore[i].y && vW.x < uCore[i].z && vW.z < uCore[i].w) discard;      // the city's own ground lies here
      #endif
        vec3 n = normalize(vN);
        float h = vW.y;
        float slope = 1.0 - n.y;
        vec2 p = vW.xz;
        // slope-aware sampling: steep faces sample along (horizontal, height) so cliffs don't stretch
        float steep = smoothstep(0.25, 0.55, slope);
        vec2 side = vec2(dot(vW.xz, normalize(vec2(-n.z, n.x) + 1e-4)), vW.y * 1.4);
        vec2 q = mix(p, side, steep);
        vec3 col;
        #ifndef USE_PHOTO
        // procedural ground (maps without aerial photos only)
        float n1 = fbm3(p * 0.004);
        float n2 = vnoise(q * 0.045);
        float n3 = vnoise(q * 0.35);
        float n4 = vnoise(q * 1.6);

        // alpine meadow: lush, dry and mossy patches at several scales, with shrubs and boulders
        float m1 = vnoise(p * 0.011), m2 = vnoise(p * 0.07 + 3.1), m3 = vnoise(p * 0.6);
        vec3 lush = lin(vec3(0.30, 0.37, 0.18)), dry = lin(vec3(0.47, 0.44, 0.28)), moss = lin(vec3(0.24, 0.29, 0.15));
        vec3 grass = mix(lush, dry, smoothstep(0.35, 0.75, m1 * 0.7 + m2 * 0.3));
        grass = mix(grass, moss, smoothstep(0.55, 0.8, m2) * 0.6);
        grass *= 0.86 + 0.28 * m3;
        grass = mix(grass, lin(vec3(0.12, 0.16, 0.08)), smoothstep(0.78, 0.86, vnoise(p * 0.9 + 7.0)) * 0.7);
        grass = mix(grass, lin(vec3(0.62, 0.60, 0.55)), smoothstep(0.88, 0.93, vnoise(p * 1.7 + 2.0)) * 0.6);
        // conifer canopy: crowns lit on the sun side, shadowed opposite, dark gaps between
        vec2 sunXZ = normalize(uSunDir.xz) * 1.4;
        float cA = vnoise(p * 0.55) * 0.7 + vnoise(p * 1.3) * 0.3;
        float cB = vnoise((p - sunXZ) * 0.55) * 0.7 + vnoise((p - sunXZ) * 1.3) * 0.3;
        float crowns = smoothstep(0.42, 0.72, cA);
        float litSide = clamp((cA - cB) * 4.0 + 0.5, 0.0, 1.0);
        vec3 canopy = mix(lin(vec3(0.07, 0.12, 0.07)), lin(vec3(0.18, 0.27, 0.14)), litSide) * (0.85 + 0.3 * n2);
        vec3 forest = mix(lin(vec3(0.02, 0.04, 0.03)), canopy, crowns);
        vec3 rock   = lin(vec3(0.42, 0.41, 0.39)) * (0.9 + 0.1 * sin(h * 0.09 + n2 * 6.0 + n3 * 2.0)) * (0.8 + 0.35 * n3);
        vec3 scree  = lin(vec3(0.60, 0.59, 0.56)) * (0.85 + 0.3 * n3);
        vec3 snow   = lin(vec3(0.95, 0.97, 1.0)) * (0.92 + 0.08 * n3);
        vec3 gravel = lin(vec3(0.55, 0.54, 0.51)) * (0.8 + 0.35 * n4);

        col = grass;
        float forestMask = smoothstep(0.42, 0.58, n1 + 0.18 * n2) * (1.0 - smoothstep(230.0, 360.0, h + n2 * 60.0)) * (1.0 - smoothstep(0.22, 0.42, slope));
        col = mix(col, forest, forestMask);
        // scattered single trees just outside the forest edge and up toward the treeline
        float scatter = smoothstep(0.86, 0.93, vnoise(p * 0.5)) * smoothstep(0.25, 0.45, n1 + 0.18 * n2) * (1.0 - forestMask) * (1.0 - smoothstep(330.0, 420.0, h)) * (1.0 - smoothstep(0.3, 0.5, slope));
        col = mix(col, lin(vec3(0.05, 0.09, 0.05)), scatter);
        float screeMask = smoothstep(0.18, 0.3, slope) * smoothstep(120.0, 260.0, h + n2 * 80.0);
        col = mix(col, scree, screeMask * 0.8);
        float rockMask = smoothstep(0.3, 0.48, slope + (n2 - 0.5) * 0.15);
        col = mix(col, rock, rockMask);
        float snowLine = 400.0 + (n1 - 0.5) * 240.0;
        float snowMask = smoothstep(snowLine - 30.0, snowLine + 50.0, h) * (1.0 - smoothstep(0.5, 0.72, slope + (n3 - 0.5) * 0.2));
        snowMask = max(snowMask, smoothstep(0.62, 0.72, n3 * 0.6 + n2 * 0.4) * smoothstep(260.0, 400.0, h) * (1.0 - smoothstep(0.35, 0.6, slope)));
        col = mix(col, snow, clamp(snowMask, 0.0, 1.0));
        // river banks: grey gravel bars, darker and wetter right at the waterline
        float bed = 1.0 - smoothstep(${(WATER_Y + 0.5).toFixed(1)}, ${(WATER_Y + 5.5).toFixed(1)}, h + (n3 - 0.5) * 2.0);
        col = mix(col, gravel * mix(0.75, 1.0, n3), bed * 0.85);
        float wet = 1.0 - smoothstep(${(WATER_Y - 0.2).toFixed(1)}, ${(WATER_Y + 1.2).toFixed(1)}, h);
        col *= mix(1.0, 0.6, wet);
        #endif

        float sun = max(dot(n, uSunDir), 0.0);
        float cs = vCs;
        vec3 light = uSunColor * sun * (1.0 - 0.42 * cs) + uSkyColor * (0.45 + 0.55 * n.y);
        #ifdef USE_PHOTO
        // real aerial photo as albedo: it already carries the day's light, so our sun
        // only adds gentle relief, plus fine detail so it holds up close
        #ifdef GW_GROUND
        float gBump = 0.0;
        ${GROUND_READ}
        col = photoAt(vW.xz + gWarp);
        ${GROUND_LAY}
        #ifdef GW_PHONE
        #define ROCK_A 1300.0
        #define ROCK_B 1900.0
        // (cheaper sums on a phone: slow swings of the beds from sines, the edge of the rock broken by the scan itself)
        #define GLIN(C) ((C) * (C) * (0.76 + 0.24 * (C)))
        #define ROCK_EDGE gB.a
        #define BED_WAVE (4.5 * (0.5 + 0.32 * sin(vW.y * 0.047 + 1.0) + 0.16 * sin(vW.y * 0.113)) + 1.1 + 1.1 * sin(dot(vW.xz, vec2(0.019, 0.011)) + 1.3 * sin(dot(vW.xz, vec2(-0.008, 0.014)))))
        #else
        #define GLIN(C) pow(C, vec3(2.2))
        #define ROCK_EDGE vnoise(vW.xz * 0.045)
        #define BED_WAVE (vnoise(vec2(vW.y * 0.021, 7.0)) * 4.5 + vnoise(vW.xz * 0.009) * 2.2)
        #define ROCK_A 2200.0
        #define ROCK_B 3200.0
        #endif
        #ifdef GW_ROCKFACE
        // the Canyon in Fast quality: the same lifted shadows and rebuilt rock as below, from the two scan reads that are there already
        { const vec3 LU = vec3(0.3, 0.55, 0.15); float gorge = 1.0 - smoothstep(1900.0, 900.0, vW.x) * smoothstep(-700.0, 100.0, vW.z), st = smoothstep(mix(0.10, 0.045, gorge), mix(0.27, 0.15, gorge), 1.0 - n.y + (ROCK_EDGE - 0.5) * 0.06) * (1.0 - smoothstep(ROCK_A, ROCK_B, gdist));
          vec2 pu = (vW.xz - uPhotoRect.xy) / uPhotoRect.zw; vec3 wd = GLIN(texture2D(uPhoto, pu, 3.0).rgb); float lw = max(dot(wd, LU), 0.004), l0 = dot(col, LU), q = l0 / lw;
          col = mix(col, mix(col, wd * max(l0, 0.002) / lw, 0.6) * pow(clamp(q, 0.12, 1.0), -0.62) * pow(max(q, 1.0), -0.35), 0.9); col = mix(col, wd, gorge * 0.6);
          if (st > 0.01) {
            vec3 w6 = GLIN(texture2D(uPhoto, pu, 6.2).rgb);
            float l6 = max(dot(w6, LU), 0.004), l3 = l6 * pow(max(lw / l6, 0.05), mix(0.75, 0.4, gorge)); vec3 hue = mix(wd / lw, mix(w6 / l6, vec3(1.13, 0.98, 0.80), 0.55), mix(0.35, 0.8, gorge));
            float wv = vW.y * 0.062 + BED_WAVE, lf = fract(wv), brk = smoothstep(0.40, 0.70, vnoise(vec2((vW.x + vW.z) * 0.017, floor(wv) * 3.7))) * 0.8, rk = (gB.a - 0.5) * 1.5 + (gA.a - 0.5) * 1.0;
            col = mix(col, hue * l3 * exp(rk) * (0.74 + 0.52 * vnoise(vec2((vW.x - vW.z) * 0.035, vW.y * 0.06))) * (0.9 + 0.24 * smoothstep(0.55, 0.98, lf) * brk - 0.22 * smoothstep(0.42, 0.0, lf) * brk), st * 0.98); } }
        #endif
        #ifdef GW_FIELDS
        // the farmland of June 1944: each field has its own number and the direction it was worked in (tools/normandy_fields.py). Hay lies in windrows, beet and potatoes
        // stand in rows over brown earth, corn sways, and the pastures are tufted, grazed and full of buttercups and daisies
        { const vec3 LV = vec3(0.3, 0.55, 0.15); float l1 = dot(col, LV); col = max(mix(vec3(l1), col, 1.24), 0.0) * mix(1.0, 0.74, smoothstep(0.10, 0.42, l1));
          #ifdef GW_PHONE
          float fClose = 1.0 - smoothstep(210.0, 380.0, gdist);
          #define GUST(P) 0.4
          #define PETALS 90.0
          #else
          float fClose = gClose;
          #define GUST(P) gust(P)
          #define PETALS 170.0
          #endif
          if (fClose > 0.0) {
            vec3 wd = pow(texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw, 3.2).rgb, vec3(2.2)); float lw = max(dot(wd, LV), 0.004), track = smoothstep(1.35, 1.9, l1 / lw), woody = texture2D(uWood, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw).r, ok = fClose * (1.0 - track) * (1.0 - smoothstep(0.3, 0.6, woody)) * smoothstep(0.95, 0.985, n.y);
            vec2 jq = (vec2(vnoise(vW.xz * 0.31), vnoise(vW.xz * 0.31 + 40.0)) - 0.5) * 11.0; vec3 fd = texture2D(uFields, (vW.xz + jq - uPhotoRect.xy) / uPhotoRect.zw).rgb;
            if (ok > 0.01) { float th = 0.5 * atan(fd.g - 0.50196, fd.r - 0.50196), id = fd.b, px = length(fwidth(vW.xz)); vec2 across = vec2(-sin(th), cos(th)); float d = dot(vW.xz, across) + (vnoise(vW.xz * 0.05) - 0.5) * 1.6, clump = vnoise(vW.xz * 0.33 + id * 50.0) * 0.6 + vnoise(vW.xz * 1.1 + 7.0) * 0.4;
              float hay = step(id, 0.17) * smoothstep(0.045, 0.10, lw), row = step(0.17, id) * step(id, 0.25), corn = step(0.25, id) * step(id, 0.36) * smoothstep(0.04, 0.08, lw), past = 1.0 - max(max(hay, row), corn);
              if (hay > 0.0) { float w = abs(fract(d / 4.4) - 0.5) * 2.0, wr = smoothstep(0.52, 0.12, w + (clump - 0.5) * 0.55) * (1.0 - smoothstep(0.6, 2.2, px)); col = mix(col, mix(col * vec3(0.86, 0.94, 0.72), vec3(0.215, 0.195, 0.098) * (0.7 + 0.6 * clump), wr), hay * ok * 0.85); gBump += wr * 0.9 * hay * ok; }
              if (row > 0.0) { float w = abs(fract(d / 0.85) - 0.5) * 2.0, k = 1.0 - smoothstep(0.18, 0.55, px), rw = mix(0.5, smoothstep(0.75, 0.25, w + (clump - 0.5) * 0.5), k); col = mix(col, mix(vec3(0.098, 0.068, 0.042) * (0.75 + 0.5 * clump), vec3(0.050, 0.082, 0.026) * (0.7 + 0.7 * clump), rw), ok * 0.80); gBump += (rw - 0.5) * 0.7 * k * ok; }
              if (corn > 0.0) { float gu = GUST(vW.xz), st = vnoise(vec2(d * 1.9, dot(vW.xz, vec2(across.y, -across.x)) * 0.25)); col = mix(col, vec3(0.150, 0.140, 0.052) * (0.72 + 0.36 * st + 0.22 * gu + 0.2 * (gA.r - 0.5)), corn * ok * 0.75); }
              if (past > 0.0) { float tuft = smoothstep(0.52, 0.74, vnoise(vW.xz * 0.55 + 3.0) * 0.6 + vnoise(vW.xz * 1.6) * 0.4), lush = vnoise(vW.xz * 0.045 + id * 30.0); col *= mix(vec3(1.0), mix(vec3(1.10, 1.04, 0.82), vec3(0.72, 0.90, 0.62), lush), past * ok * 0.8); col *= 1.0 - 0.30 * tuft * past * ok; gBump += tuft * 0.5 * past * ok;
                if (gdist < PETALS && vW.y > ${(Math.max(...WATERS.map((w) => w.level)) + 0.25).toFixed(2)}) { vec2 fq = vW.xz * 2.6, fi = floor(fq); float fh = hash12(fi), drift_ = smoothstep(0.52, 0.72, vnoise(vW.xz * 0.09 + 21.0)); if (fh > 1.0 - 0.16 * drift_) { float pet = smoothstep(0.32, 0.12, length(fract(fq) - 0.5 - (vec2(hash12(fi + 7.0), hash12(fi + 13.0)) - 0.5) * 0.5)); col = mix(col, fract(fh * 61.0) > 0.4 ? vec3(0.52, 0.40, 0.03) : vec3(0.56, 0.57, 0.52), pet * past * ok * (1.0 - smoothstep(PETALS * 0.35, PETALS, gdist)) * 0.85); } } }
            } } }
        #endif
        #ifndef GW_FAST
        // every tuft and stone catches the light on its own side
        if (gClose > 0.0) { vec3 qx = dFdx(vW), qy = dFdy(vW), q1 = cross(qy, n), q2 = cross(n, qx); float dt = dot(qx, q1), hg = gBump * 0.42; sun = mix(sun, max(dot(normalize(abs(dt) * n - sign(dt) * (dFdx(hg) * q1 + dFdy(hg) * q2)), uSunDir), 0.0) * 1.12, gClose * 0.8); }
        #endif
        #else
        col = photoAt(vW.xz);
        #endif
        #ifdef GW_GRAIN
        {
          // close-up relief from photographic grain (0.5 = neutral; red rock, green stony ground). On steep
          // ground the aerial photo, taken from straight above, smears into streaks: there its broad
          // colour is kept and the surface itself is rebuilt from rock laid on the face, at 3, 13 and
          // 52 m repeats; on gentle ground the grain only sharpens the photo up close
          float gd = length(cameraPosition - vW);
          if (gd < 3200.0) {
            vec3 gn = normalize(vN), gw = pow(abs(gn), vec3(5.0)); gw /= (gw.x + gw.y + gw.z); gw = max(gw - 0.2, 0.0); gw /= (gw.x + gw.y + gw.z);
            
            #ifdef GW_CANOPY
            // (the photos of the gorge country were taken over sheer walls and are drawn out already: there the rock is rebuilt on gentler slopes too)
            float gorge = 1.0 - smoothstep(1900.0, 900.0, vW.x) * smoothstep(-700.0, 100.0, vW.z), st = smoothstep(mix(0.10, 0.045, gorge), mix(0.27, 0.15, gorge), 1.0 - gn.y + (vnoise(vW.xz * 0.045) - 0.5) * 0.06);
            { vec3 wd = pow(texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw, 3.0).rgb, vec3(2.2)); float lw = dot(wd, vec3(0.3, 0.55, 0.15)), l0 = dot(col, vec3(0.3, 0.55, 0.15)), q = l0 / max(lw, 0.004);      // the photo's own trees and their shadows, painted flat on the ground, are lifted out: real ones stand here
              col = mix(col, mix(col, wd * max(l0, 0.002) / max(lw, 0.004), 0.6) * pow(clamp(q, 0.12, 1.0), -0.62) * pow(max(q, 1.0), -0.35), 0.9); col = mix(col, wd, gorge * 0.6); }
            #else
            float st = smoothstep(0.13, 0.42, 1.0 - gn.y);
            #endif
            float farK = 1.0 - smoothstep(2200.0, 3200.0, gd), nearK = 1.0 - smoothstep(160.0, 520.0, gd);
            #ifdef GW_GROUND
            nearK *= st;      // (the scans have done the gentle ground)
            #endif
            if (st * farK + nearK > 0.004) {
              vec3 gx = dFdx(vW), gy = dFdy(vW); vec2 r1 = vec2(0.0), r2 = vec2(0.0), r3 = vec2(0.0);
              #define GR(P, X, Y, W) if (W > 0.0) { if (gd < 520.0) r1 += textureGrad(uGrain, P / 2.9, X / 2.9, Y / 2.9).rg * W; else r1 += 0.5 * W; r2 += textureGrad(uGrain, P / 12.7 + 0.37, X / 12.7, Y / 12.7).rg * W; if (st > 0.01) r3 += textureGrad(uGrain, P / 53.0 + 0.71, X / 53.0, Y / 53.0).rg * W; }
              GR(vW.zy, gx.zy, gy.zy, gw.x) GR(vW.xz, gx.xz, gy.xz, gw.y) GR(vW.xy, gx.xy, gy.xy, gw.z)
              vec2 g2 = r1 * 0.45 + r2 * 0.55, g3 = r1 * 0.16 + r2 * 0.36 + r3 * 0.48;
              float rocky = smoothstep(0.15, 0.4, 1.0 - gn.y);
              float gv = mix(g2.g, g2.r, rocky), cv = mix(g3.g, g3.r, rocky);
              if (st * farK > 0.01) {
              #ifdef GW_CANOPY
              vec3 broad = pow(texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw, 3.6 + 1.2 * st).rgb, vec3(2.2)) * (0.72 + 0.56 * vnoise(vec2((vW.x - vW.z) * 0.02, vW.y * 0.035 + vnoise(vW.xz * 0.011) * 2.0)));      // (only its wide colour: anything finer is drawn out down the face)
              { vec3 w6 = pow(texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw, 6.2).rgb, vec3(2.2)); const vec3 LU = vec3(0.3, 0.55, 0.15); float l3 = dot(broad, LU), l6 = max(dot(w6, LU), 0.004); l3 = l6 * pow(max(l3 / l6, 0.05), mix(0.75, 0.4, gorge)); vec3 hue = mix(broad / max(dot(broad, LU), 0.002), mix(w6 / l6, vec3(1.13, 0.98, 0.80), 0.55), mix(0.35, 0.8, gorge)); broad = hue * l3; }      // stone keeps to its own few colours
              #else
              vec3 broad = pow(texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw, 1.0 + 2.6 * st).rgb, vec3(2.2));
              #endif
              vec3 pb = pow(max(broad, 0.0), vec3(1.0 / 2.2)); float grn = smoothstep(0.0, 0.05, pb.g - max(pb.r, pb.b));
              // bedding: rock lies in layers that keep their height round the hill; green slopes get tufts and hollows
              float lay = vnoise(vec2(vW.y * 0.16 + vnoise(vW.xz * 0.012) * 5.0, (vW.x + vW.z) * 0.006)) * 0.6 + vnoise(vec2(vW.y * 0.55 + vnoise(vW.xz * 0.03) * 4.0, (vW.x - vW.z) * 0.01)) * 0.4;
              // big shapes first: ledges a few metres deep, broken along their length, each with a dark foot; then joints running down through them
              float wv = vW.y * 0.085 + vnoise(vW.xz * 0.009) * 2.6 + vnoise(vW.xz * 0.035) * 0.9, lf = fract(wv), brk = smoothstep(0.32, 0.6, vnoise(vec2((vW.x + vW.z) * 0.021, floor(wv) * 3.7))), jt = abs(vnoise(vec2((vW.x - vW.z) * 0.05 + vnoise(vW.xz * 0.02) * 2.0, vW.y * 0.012)) - 0.5);
              #ifdef GW_CANOPY
              wv = vW.y * 0.062 + vnoise(vec2(vW.y * 0.021, 7.0)) * 4.5 + vnoise(vW.xz * 0.009) * 2.2 + vnoise(vW.xz * 0.05) * 0.5; lf = fract(wv); brk = smoothstep(0.40, 0.70, vnoise(vec2((vW.x + vW.z) * 0.017, floor(wv) * 3.7))) * 0.8;      // (beds of uneven thickness that come and go)
              #endif
              float ledge = (0.9 + 0.26 * smoothstep(0.55, 0.98, lf) * brk - 0.24 * smoothstep(0.42, 0.0, lf) * brk) * (1.0 - 0.2 * smoothstep(0.09, 0.0, jt) * brk) * (0.9 + 0.2 * lay);
              
              #ifdef GW_CANOPY
              vec3 face = broad *
              #else
              vec3 face = mix(broad, col, 0.12) *
              #endif
               clamp(-0.1 + cv * 2.2, 0.26, 2.1) * mix(ledge, 0.8 + 0.4 * vnoise(vW.xz * 0.21 + vW.y * 0.1), grn);
              col = mix(col * mix(1.0, clamp(0.3 + gv * 1.4, 0.45, 1.6), nearK * 0.85), face, st * farK *
              #ifdef GW_CANOPY
              0.98);
              #else
              0.9);
              #endif
              } else col *= mix(1.0, clamp(0.3 + gv * 1.4, 0.45, 1.6), nearK * 0.85);
              // and it catches the light unevenly
              float bv = mix(r2.g * 0.42 + r3.g * 0.58, r2.r * 0.42 + r3.r * 0.58, rocky); if (st <= 0.01) bv = mix(r2.g, r2.r, rocky);
              float hg = bv * (1.2 + 2.6 * st) * mix(nearK, 1.0, st); vec3 q1 = cross(gy, gn), q2 = cross(gn, gx); float dt = dot(gx, q1);
              vec3 nb = abs(dt) * gn - sign(dt) * (dFdx(hg) * q1 + dFdy(hg) * q2) * 0.6;
              sun = mix(sun, max(dot(normalize(nb), uSunDir), 0.0) * 1.35, clamp(st * farK + nearK * 0.6, 0.0, 1.0));
            }
          }
        }
        #endif
        #ifdef GW_GROUND
        // a camera high in the air sees shaded rock as navy blue; the eye, down here in that shade, sees rock
        { float ls = dot(col, vec3(0.3, 0.55, 0.15)), nv = smoothstep(1.25, 2.1, col.b / max(col.r, 0.0004)) * smoothstep(1.0, 1.25, col.b / max(col.g, 0.0004)) * smoothstep(0.16, 0.05, ls) * mix(0.65 * u3DRiver, 1.0, smoothstep(0.85, 0.65, n.y)); if (nv > 0.0) col = mix(col, vec3(1.0, 1.0, 0.97) * (ls * 2.3 + 0.026 * (0.25 + 0.9 * vnoise(vec2(vW.y * 0.09 + vnoise(vW.xz * 0.02) * 3.0, (vW.x + vW.z) * 0.013)) + 0.7 * vnoise(vec2((vW.x - vW.z) * 0.06, vW.y * 0.02))) * (0.4 + 1.2 * gB.b)), nv); }
        ${SHORE}
        #endif
        // ---- rivers: the photo's own river flows. Inside the river field, wherever the
        // photo looks like glacial water (grey-turquoise, not green, not grey gravel), the
        // water texture is advected downstream, with drifting streaks, glints and rapids.
        float riverGlint = 0.0;
        // ground covered by one pixel (computed here, outside any branch, so it's well defined)
        float footG = length(fwidth(vW.xz));
        #ifdef USE_TILES
        #if !defined(GW_FAST) && !defined(GW_CANOPY)      // (not in the Canyon of Wonders, whose water is all modelled: merely being in the program, this halves the speed on built-in graphics)
        if (uHasRiver > 0.5 && uHasDetail > 0.5) {
          vec3 rf = texture2D(uRiver, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw).rgb;
          // flowing water is drawn by the 3D river surface when that is on (lakes and ponds stay here)
          if (rf.b > 0.01 && (u3DRiver < 0.5 || rf.g < 0.02)) {
            vec3 pw = pow(max(col, 0.0), vec3(1.0 / 2.2));
            float lumP = dot(pw, vec3(0.3, 0.5, 0.2));
            // stay inside the banks: no trees/grass (green), no deep forest shadow
            float veg = smoothstep(0.015, 0.05, pw.g - max(pw.r, pw.b) * 0.98);
            float darkForest = (1.0 - smoothstep(0.1, 0.2, lumP)) * smoothstep(-0.01, 0.02, pw.g - pw.b);
            // Where is the water? Inside the mapped river corridor, only where the (0.5 m) photo
            // itself shows water: glacial water is grey-turquoise (blue and green above red),
            // gravel bars, asphalt and bridges are neutral grey, banks are green. So braided
            // channels come out right and no water is ever painted over dry gravel or a road.
            float bigR = step(0.5, rf.b);
            float turq = (pw.b - pw.r) + 0.6 * (pw.g - pw.r);
            float wet = smoothstep(0.005, 0.045, turq) * (1.0 - smoothstep(0.7, 0.86, lumP));
            float white = smoothstep(0.7, 0.85, lumP) * smoothstep(-0.01, 0.02, pw.b - pw.r);   // white water in the photo
            float evidence = smoothstep(0.012, 0.045, pw.b - pw.r) * smoothstep(0.15, 0.3, lumP);
            bool still = rf.g < 0.02;                         // lakes and ponds
            float m = still ? smoothstep(0.3, 0.6, rf.b)
                    : mix(smoothstep(0.2, 0.46, rf.b) * evidence, smoothstep(0.5, 0.8, rf.b) * max(wet, white * 0.9), bigR);
            m *= (1.0 - veg) * (1.0 - darkForest * 0.8);
            if (m > 0.01) {
              // flow direction: averaged from four nearby samples (the angle wraps, so average
              // the unit vectors rather than the raw angles)
              vec2 fsum = vec2(0.0);
              for (int k = 0; k < 4; k++) {
                vec2 o = vec2(k == 0 ? 3.0 : k == 1 ? -3.0 : 0.0, k == 2 ? 3.0 : k == 3 ? -3.0 : 0.0);
                vec4 r2 = texture2D(uRiver, (vW.xz + o - uPhotoRect.xy) / uPhotoRect.zw);
                float a2 = (r2.r - 0.5) * 6.2832 - 1.5708;
                fsum += vec2(cos(a2), sin(a2)) * step(0.01, r2.b);
              }
              vec2 fd = length(fsum) > 0.01 ? normalize(fsum) : vec2(1.0, 0.0), fs = vec2(-fd.y, fd.x);
              float steepR = max(0.0, rf.g - 0.02) / 0.98;
              float camD = length(cameraPosition - vW);
              float fineK = 1.0 - smoothstep(0.12, 0.55, footG);   // sub-metre ripples only when a pixel is that small
              // banks: is there water a few metres to either side? (near a bank: shallow,
              // lighter water over pebbles, and a line of foam caught along the edge)
              vec3 pL = pow(max(photoAt(vW.xz + fs * 3.0), 0.0), vec3(1.0 / 2.2));
              vec3 pR = pow(max(photoAt(vW.xz - fs * 3.0), 0.0), vec3(1.0 / 2.2));
              float wL = smoothstep(0.0, 0.04, (pL.b - pL.r) + 0.6 * (pL.g - pL.r)) * (1.0 - smoothstep(0.015, 0.05, pL.g - max(pL.r, pL.b) * 0.98));
              float wR = smoothstep(0.0, 0.04, (pR.b - pR.r) + 0.6 * (pR.g - pR.r)) * (1.0 - smoothstep(0.015, 0.05, pR.g - max(pR.r, pR.b) * 0.98));
              float bank = still ? 0.0 : clamp(1.0 - min(wL, wR) * 1.2, 0.0, 1.0) * (1.0 - smoothstep(0.75, 1.0, m) * 0.4);
              // Flow (the standard flow-map technique): the surface is carried along the local
              // current in world space, in two staggered phases that cross-fade, each phase
              // starting from a fresh random offset, so it never visibly loops and never shears.
              // (Laying the pattern out in coordinates rotated to the flow would multiply tiny
              // pixel-to-pixel turns of the current by the distance from the map origin and
              // break the water into static.) Two currents: a gliding one, and a fast one that
              // takes over where the river drops steeply.
              float coh = smoothstep(1.2, 3.0, length(fsum));      // where the mapped current disagrees with itself, slow down rather than scramble
              float spA = still ? 0.0 : 1.9 * coh, spB = still ? 0.0 : 4.8 * coh;
              float wB = still ? 0.0 : smoothstep(0.06, 0.42, steepR);
              const float PER = 5.0;
              float tc = uTime / PER;
              float ph0 = fract(tc), ph1 = fract(tc + 0.5);
              float k0 = 1.0 - abs(2.0 * ph0 - 1.0), k1 = 1.0 - k0;
              vec2 j0 = vec2(37.1, 17.3) * floor(tc), j1 = vec2(37.1, 17.3) * floor(tc + 0.5) + 11.0;
              vec2 P0 = vW.xz - fd * spA * ph0 * PER + j0, P1 = vW.xz - fd * spA * ph1 * PER + j1;
              vec2 B0 = vW.xz - fd * spB * ph0 * PER + j0 * 1.7 + 50.0, B1 = vW.xz - fd * spB * ph1 * PER + j1 * 1.7 + 50.0;
              #define RH(P) (vnoise(P * 0.16) * 0.42 + vnoise(P * 0.45 + 4.0) * 0.33 + vnoise(P * 1.2 + 9.0) * 0.17 * mix(0.4, 1.0, fineK) + vnoise(P * 3.2 + 2.0) * 0.08 * fineK)
              #define RG(P) (vec2(RH((P + vec2(0.5, 0.0))) - RH(P), RH((P + vec2(0.0, 0.5))) - RH(P)) / 0.5)
              vec2 gA = RG(P0) * k0 + RG(P1) * k1;
              vec2 gB = wB > 0.01 ? RG(B0) * k0 + RG(B1) * k1 : vec2(0.0);
              vec2 gq = mix(gA, gB * 1.1, wB) * (still ? 0.25 : 0.7 + steepR * 0.4);
              // standing waves over rapids: ridges that stay put while the water runs through them
              float swAmp = still ? 0.0 : smoothstep(0.12, 0.55, steepR) * (1.0 - bank * 0.6);
              float ridge = 1.0 - abs(2.0 * vnoise(vW.xz * 0.38 + 3.0) - 1.0);
              vec2 rg2 = vec2(vnoise((vW.xz + vec2(0.5, 0.0)) * 0.38 + 3.0) - vnoise(vW.xz * 0.38 + 3.0), vnoise((vW.xz + vec2(0.0, 0.5)) * 0.38 + 3.0) - vnoise(vW.xz * 0.38 + 3.0)) * 2.0;
              gq += rg2 * 0.5 * swAmp * fineK;
              vec3 wn = normalize(vec3(-gq.x, 1.0, -gq.y));
              vec3 vv = normalize(cameraPosition - vW);
              // the photo's own water colour (real glacial tint): deeper and richer mid-channel,
              // lighter over the shallows with the pebbly bed showing through
              vec3 base = mix(col, col * vec3(0.92, 1.0, 1.04), 0.6);
              base = mix(base, base * 1.12 + vec3(0.01, 0.015, 0.02), 0.5);       // water reads a touch lighter than its shadowed photo
              vec3 deep = base * vec3(0.8, 0.95, 1.0) * 0.88;
              float pebbles = vnoise(vW.xz * 1.3) * 0.6 + vnoise(vW.xz * 3.1) * 0.4;
              vec3 shallow = (base * 1.1 + vec3(0.02, 0.022, 0.018)) * mix(1.0, 0.88 + 0.2 * pebbles, fineK);
              base = mix(deep, shallow, bank * 0.8);
              vec2 sunXZ = normalize(uSunDir.xz + 1e-4);
              base *= 0.86 + 0.32 * clamp(dot(vec2(wn.x, wn.z), sunXZ) * 2.4 + 0.45, 0.0, 1.0);
              float fres = 0.03 + 0.97 * pow(1.0 - max(dot(wn, vv), 0.0), 5.0);
              vec3 water = mix(base, uSkyColor * 1.25 + vec3(0.04), clamp(fres, 0.0, 0.35));
              // foam: long streaks drawn out along the current (they read from height, so the
              // flow is visible from far up), churned white water and wave caps over rapids,
              // and a ragged line of foam along the banks
              // streaks: foam sampled a few times along the current, so blobs draw out into lines
              #define STREAK(P) (vnoise((P) * 0.5) * 0.65 + vnoise((P) * 1.3 + 5.0) * 0.35)
              float sA0 = (STREAK(P0) + STREAK(P0 - fd * 1.6) + STREAK(P0 - fd * 3.2) + STREAK(P0 - fd * 4.8)) * 0.25;
              float sA1 = (STREAK(P1) + STREAK(P1 - fd * 1.6) + STREAK(P1 - fd * 3.2) + STREAK(P1 - fd * 4.8)) * 0.25;
              float st = sA0 * k0 + sA1 * k1;
              if (wB > 0.01) {                                  // fast-current streaks only where it is steep
                float sB0 = (STREAK(B0) + STREAK(B0 - fd * 2.0) + STREAK(B0 - fd * 4.0)) / 3.0;
                float sB1 = (STREAK(B1) + STREAK(B1 - fd * 2.0) + STREAK(B1 - fd * 4.0)) / 3.0;
                st = mix(st, sB0 * k0 + sB1 * k1, wB);
              }
              float streaks = still ? 0.0 : smoothstep(0.6, 0.78, st) * 0.55;
              float rough = smoothstep(0.1, 0.5, steepR) + white;
              float chop = rough > 0.01 ? (vnoise(B0 * 0.6 + 2.0) * 0.6 + vnoise(B0 * 1.5) * 0.4) * k0 + (vnoise(B1 * 0.6 + 2.0) * 0.6 + vnoise(B1 * 1.5) * 0.4) * k1 : 0.0;
              float caps = swAmp * smoothstep(0.78, 0.98, ridge + (vnoise(vW.xz * 0.8 + uTime * vec2(0.9, 1.3)) - 0.5) * 0.35);
              float bankFoam = bank * smoothstep(0.5, 0.78, sA0 * k0 + sA1 * k1 + (vnoise(vW.xz * 0.6 + uTime * 0.2) - 0.5) * 0.3) * 0.7;
              float foam = still ? 0.0 : clamp(max(max(streaks, smoothstep(0.55, 0.8, chop) * clamp(rough, 0.0, 1.0) * 0.85), max(caps * 0.9, bankFoam)), 0.0, 1.0);
              water = mix(water, vec3(0.86, 0.9, 0.92) * (0.75 + 0.25 * lumP), foam);
              vec3 moving = water;
              // sun glints, and fine sparkles dancing on the moving surface
              float sparkle = still ? 0.0 : pow(vnoise(P0 * 1.4) * k0 + vnoise(P1 * 1.4) * k1, 10.0) * 1.2 * fineK * fineK;
              riverGlint = (pow(max(dot(reflect(-uSunDir, wn), vv), 0.0), 220.0) * 1.4 + sparkle * pow(max(dot(reflect(-uSunDir, wn), vv), 0.0), 8.0)) * m * (1.0 - foam) * mix(0.5, 1.0, fineK);
              col = mix(col, moving, m);
            }
          }
        }
        #endif
        #endif
        vec3 lo = pow(texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw).rgb, vec3(2.2));
        vec3 pg0 = pow(max(col, 0.0), vec3(1.0 / 2.2));
        float green0 = smoothstep(0.0, 0.05, pg0.g - max(pg0.r, pg0.b));
        // cliffs: a top-down photo smears into vertical streaks on steep faces; replace the
        // streaks with layered rock that keeps the photo's broad colour and shading
        float cliff = smoothstep(0.42, 0.72, slope) * (1.0 - green0); // bare rock only, not steep forest
        #ifdef GW_FAST
        cliff = 0.0;
        #endif
        #ifdef GW_GRAIN
        cliff = 0.0;                                      // done above
        #endif
        if (cliff > 0.001) {
          float strata = 0.72 + 0.3 * vnoise(side * vec2(0.025, 0.22)) + 0.22 * vnoise(side * vec2(0.09, 0.5) + 3.0) - 0.16 * smoothstep(0.55, 0.8, vnoise(side * vec2(0.3, 1.1)));
          col = mix(col, mix(lo, col, 0.3) * strata * 1.08, cliff * 0.85);
        }
        // fine detail that fades in close to the camera, so low flight isn't a blur
        float camD = length(cameraPosition - vW);
        float near = 1.0 - smoothstep(220.0, 950.0, camD);
        #if defined(GW_FAST) || defined(GW_GRAIN) || defined(GW_GROUND)
        near = 0.0;                                       // (the photographic grain above does this better)
        #endif
        if (near > 0.0) col *= 1.0 + near * ((vnoise(p * 0.55) - 0.5) * 0.2 + (vnoise(p * 1.9) - 0.5) * 0.14 + (vnoise(q * 4.5) - 0.5) * 0.08);
        #if !defined(GW_GRAIN) && !defined(GW_GROUND)
        col *= 0.95 + 0.1 * vnoise(q * 0.9);
        #endif

        // ---- seasons, judged from the photo itself: green = vegetation, dark green = conifers
        vec3 pg = pow(max(col, 0.0), vec3(1.0 / 2.2));
        float lumG = dot(pg, vec3(0.3, 0.55, 0.15));
        float veg = smoothstep(0.012, 0.06, pg.g - max(pg.r, pg.b * 0.95));
        float conifer = 1.0 - smoothstep(0.15, 0.25, lumG);
        // (each season's work only runs in that season: the checks are on uniforms, so cheap)
        if (uSeason.x > 0.001) {
        // autumn: larches and beech go gold and copper, meadows turn straw
        float leaf = vnoise(p * 0.045) * 0.7 + vnoise(p * 0.21) * 0.3;
        vec3 autumnLeaf = mix(vec3(0.72, 0.42, 0.12), vec3(0.86, 0.66, 0.2), leaf);
        vec3 straw = vec3(0.6, 0.55, 0.33);
        // larch and beech stands: golden/copper patches; meadows: a little straw in the green
        // deciduous trees sit between dark conifers and bright meadows in the photo
        vec3 loG = pow(max(lo, 0.0), vec3(1.0 / 2.2));
        float lumLo = dot(loG, vec3(0.3, 0.55, 0.15));
        // larch and beech stands: large patches inside the forest (judged on the smooth overview
        // photo), tinted as a whole so forest edges never get coloured outlines
        float forestLo = 1.0 - smoothstep(0.16, 0.24, lumLo);
        float treeish = forestLo * smoothstep(0.48, 0.66, vnoise(p * 0.011) * 0.6 + vnoise(p * 0.045) * 0.4);
        float stand = treeish * smoothstep(0.35, 0.6, vnoise(p * 0.09) * 0.6 + vnoise(p * 0.4) * 0.4);
        vec3 leafT = pow(autumnLeaf * (lumG * 2.2), vec3(2.2));
        vec3 meadowT = pow(mix(pg, straw * (lumG * 1.6), 0.45), vec3(2.2));
        col = mix(col, meadowT, veg * uSeason.x * (1.0 - conifer) * (1.0 - treeish) * 0.6);
        col = mix(col, col * vec3(1.55, 1.08, 0.42), uSeason.x * treeish * 0.85);
        col = mix(col, col * vec3(1.06, 0.97, 0.86), uSeason.x * 0.5); // low autumn light
        }
        // spring: fresh saturated greens and blossom in the meadows
        if (uSeason.z > 0.001) {
          col = mix(col, col * vec3(0.9, 1.14, 0.82), veg * uSeason.z);
          float bloom = smoothstep(0.9, 0.96, vnoise(p * 0.8 + 11.0)) * veg * (1.0 - conifer) * uSeason.z;
          col = mix(col, pow(vec3(1.0, 0.92, 0.95), vec3(2.2)) * 0.75, bloom * 0.5);
        }
        // winter: snow on everything that isn't too steep; dark conifers poke through
        // open meadows take a full cover, forests and built-up areas keep their structure
        float snowAmt = 0.0, flatness = 0.0, puddle = 0.0;
        if (uSeason.y + uSeason.w + uWet > 0.001) {
        flatness = 1.0 - smoothstep(0.32, 0.62, slope + (vnoise(p * 0.08) - 0.5) * 0.15);
        snowAmt = uSeason.y * flatness;
        // fresh snowfall (uSeason.w builds up while it snows, melts after): patchy at first,
        // settling on flat and high ground before slopes, only above the season's snowline
        float fresh = uSeason.w * smoothstep(uSnowLine - 120.0, uSnowLine + 120.0, vW.y);
        if (fresh > 0.001) {
          float snowPatch = flatness * 0.6 + vnoise(p * 0.05) * 0.25 + vnoise(p * 0.6) * 0.15;
          snowAmt = max(snowAmt, smoothstep(1.0 - fresh * 1.15, 1.15 - fresh * 1.15, snowPatch) * fresh);
        }
        if (snowAmt > 0.0) {
          // forests stay dark (snow sits under and on the trees, the canopy shows), open ground
          // takes most of the cover; low in the valley it lies thinner and patchier than up high
          snowAmt *= mix(mix(0.5, 0.82, veg), 0.16, conifer) * (0.8 + 0.2 * vnoise(p * 0.4));
          float low = 1.0 - smoothstep(150.0, 650.0, vW.y);    // metres above the map's lowest ground
          snowAmt *= 1.0 - low * smoothstep(0.3, 0.7, vnoise(p * 0.03) * 0.7 + vnoise(p * 0.21) * 0.3) * 0.85;
        }
        // snow keeps the photo's own texture (field strips, hedges, tracks, roofs show through) and
        // is a cool off-white, so it never washes out to a flat sheet
        float tex = smoothstep(0.04, 0.5, lumG);
        vec3 snowC = mix(vec3(0.4, 0.44, 0.54), vec3(0.64, 0.67, 0.73), tex) * (0.9 + 0.14 * vnoise(p * 0.9));
        col = mix(col, snowC, snowAmt);
        // rain: wet ground reads darker
        col *= 1.0 - 0.22 * uWet * (1.0 - snowAmt);
        // and on flat ground the wet surface and puddles catch the sky
        // only a few, in the dips of bare ground (tracks, yards, ruts), hardly any in the grass; as the ground dries they draw in and are gone
        if (uWet > 0.001 && flatness > 0.5 && camD < 420.0) {
          float soil = smoothstep(0.022, -0.012, pg.g - pg.r) * (1.0 - veg) * (1.0 - conifer), dip = vnoise(p * 0.13 + 5.0) * 0.50 + vnoise(p * 0.41) * 0.32 + vnoise(p * 1.7) * 0.18, level = 0.93 - 0.20 * uWet + (1.0 - soil) * 0.13;
          puddle = smoothstep(level, level + 0.05, dip) * smoothstep(0.985, 0.997, n.y) * smoothstep(0.05, 0.4, uWet) * (1.0 - snowAmt) * (1.0 - smoothstep(180.0, 420.0, camD));
          col *= 1.0 - 0.35 * puddle;
        }
        }
        #ifdef GW_CORE
        // the town beyond the surveyed part: tarmac with its kerbs and lines, paving, lawns and quay walls take over from the blurred photo, which only says what lies where
        vec3 cgGlow = vec3(0.0); {
          vec2 q = vW.xz; float ny = normalize(vN).y, sd = (texture2D(uCgRoad, (q + 3000.0) / 6000.0).r * 255.0 - 128.0) / 14.0, px = max(length(dFdx(q)), length(dFdy(q))), fine = 1.0 - smoothstep(0.10, 0.5, px), lv = smoothstep(0.86, 0.965, ny) * smoothstep(75.0, 45.0, vW.y);
          vec3 br = pow(texture2D(uPhoto, (q - uPhotoRect.xy) / uPhotoRect.zw, 2.0).rgb, vec3(2.2)); float l0 = max(dot(br, vec3(0.3, 0.59, 0.11)), 0.004), leaf = max(smoothstep(0.0, 0.020, br.g - max(br.r, br.b)), smoothstep(0.545, 0.575, vnoise(q * 0.021 + 60.0) * 0.8 + vnoise(q * 0.11) * 0.2) * smoothstep(-3.0, -6.0, sd) * 0.95), big = vnoise(q * 0.045), mid = vnoise(q * 0.31 + 7.0);
          vec4 A = texture2D(uCgDet, q / 3.2), B = texture2D(uCgDet, mat2(0.829, 0.559, -0.559, 0.829) * q / 11.7);
          if (lv > 0.01) {
            // squares and yards: panels of cast concrete by the water, small blocks by the roads
            float blk = smoothstep(-9.0, -4.0, sd); vec2 S = mix(vec2(3.6), vec2(0.60, 0.30), step(0.5, blk)), t = q / S; t.x += 0.5 * mod(floor(t.y), 2.0) * step(0.5, blk); vec2 f = abs(fract(t) - 0.5), id = floor(t); float jn = max(smoothstep(0.5 - (0.02 + px) / S.x, 0.5, f.x), smoothstep(0.5 - (0.02 + px) / S.y, 0.5, f.y)) * (1.0 - smoothstep(0.12, 0.45, px / S.y)), tone = clamp(pow(l0 / 0.18, 0.40), 0.62, 1.45);
            vec3 pave = mix(vec3(0.235, 0.230, 0.218), vec3(0.205, 0.185, 0.168), blk * step(0.45, vnoise(q * 0.021))) * tone * (0.78 + 0.26 * big + 0.20 * mid) * (0.90 + 0.20 * hash12(id) * fine) * (1.0 - 0.24 * jn) * exp((A.a - 0.5) * 1.3 * fine + (B.r - 0.5) * 0.7); pave *= 1.0 - 0.30 * smoothstep(0.62, 0.86, vnoise(q * 0.13 + 41.0) * 0.6 + vnoise(q * 0.9) * 0.4);
            vec3 lawn = mix(vec3(0.040, 0.072, 0.020), vec3(0.085, 0.098, 0.036), vnoise(q * 0.06 + 5.0)) * (0.72 + 0.60 * mid) * exp((A.g - 0.5) * 2.4 * fine + (B.g - 0.5) * 1.2);
            col = mix(col, mix(pave, lawn, leaf), lv * mix(0.90, 0.60, smoothstep(500.0, 2200.0, camD)));
          }
          { float on = smoothstep(-max(0.14, px), max(0.14, px), sd) * smoothstep(0.62, 0.80, ny), kb = smoothstep(-0.34 - px, -0.30, sd) * (1.0 - smoothstep(-0.04, 0.04 + px, sd)) * smoothstep(0.7, 0.9, ny) * fine; vec3 tar = vec3(0.060, 0.060, 0.061) * (0.80 + 0.34 * big + 0.20 * mid) * exp((A.r - 0.5) * 1.1 * fine + (B.r - 0.5) * 0.5); tar *= mix(0.72, 1.0, smoothstep(0.02, 0.75, sd));
            float ln = (1.0 - smoothstep(0.05, 0.05 + px, abs(sd - 0.42))) + (1.0 - smoothstep(0.05, 0.05 + px, abs(sd - 0.68))); tar = mix(tar, vec3(0.44, 0.28, 0.03) * (0.6 + 0.5 * mid), clamp(ln, 0.0, 1.0) * (1.0 - smoothstep(0.15, 0.6, px)) * step(0.34, vnoise(q * 0.018 + 3.0))); col = mix(col, tar, on); col = mix(col, vec3(0.30, 0.295, 0.28) * (0.85 + 0.25 * mid), kb * 0.9); }
          // where the land goes down to the sea: a wall of laid stone, dark and green below the tide mark
          { float wl = (1.0 - smoothstep(0.80, 0.95, ny)) * smoothstep(16.5, 14.2, vW.y); if (wl > 0.01) { float al = abs(vN.x) > abs(vN.z) ? q.y : q.x; vec2 t = vec2(al / 1.5, vW.y / 0.62); t.x += 0.5 * mod(floor(t.y), 2.0); vec2 f = abs(fract(t) - 0.5); float j = max(smoothstep(0.44, 0.49, f.x), smoothstep(0.40, 0.48, f.y)) * fine; vec3 st = vec3(0.17, 0.165, 0.15) * (0.62 + 0.55 * hash12(floor(t)) * fine + 0.3 * mid) * (1.0 - 0.55 * j); st = mix(st, vec3(0.022, 0.034, 0.018), smoothstep(12.9, 11.9, vW.y + 0.5 * (mid - 0.5))); col = mix(col, st, wl); } }
          if (uNight > 0.02) { float g = textureLod(uCgShore, (q + 3000.0) / 6000.0, 0.0).b; cgGlow = (col * 1.35 + 0.012) * mix(vec3(0.95, 0.86, 0.72), vec3(0.84, 0.92, 1.0), 0.85 * smoothstep(0.50, 0.60, vnoise(q * 0.0045 + 9.0))) * uNight * (g * 1.5 + 0.10 * lv); }
        }
        #endif
        light = uPhotoLight * (0.68 + 0.5 * sun) * (1.0 - 0.38 * cs);
        // the buildings' own shadows (city maps): the photo keeps its sky light, loses the sun
        float shG = sunShadow(vW + vec3(0.0, 0.5, 0.0), 0.0004);
        #ifdef GW_CANOPY
        // close by, leaf shadows get soft edges (the shadow picture is only a metre or two fine)
        if (camD < 620.0) { vec3 a1 = normalize(cross(n, vec3(0.31, 0.2, 0.93))) * 2.3, a2 = cross(n, a1); float s4 = 0.25 * (sunShadow(vW + a1, 0.0004) + sunShadow(vW - a1, 0.0004) + sunShadow(vW + a2, 0.0004) + sunShadow(vW - a2, 0.0004)); shG = mix(0.28 * shG + 0.72 * s4, shG, smoothstep(320.0, 620.0, camD)); }
        #endif
        light *= inShade(landSun(vW.xz));
        light *= mix(1.0, bncSky(vBnc, n), 0.7); light *= mix(0.42, 1.0, shG);   // only buildings cast into this map: a small bias, no lit strip at their feet
        #endif
        light += vec3(1.5, 1.6, 2.0) * uFlash;
        #ifdef USE_PHOTO
        light += uPhotoLight * bncLight(vBnc, n) * 0.9;      // what the slopes round about send over
        #endif
        // cheap occlusion: valley floors and gullies a touch darker
        #ifndef USE_PHOTO
        light *= mix(0.82, 1.0, smoothstep(-10.0, 220.0, h));
        #endif
        #ifdef GW_CANOPY
        // living ground: photographed leaf litter and moss (Poly Haven, CC0) under the sequoias, and in drifts over
        // every gentle slope, which also hides where the aerial photos were joined or mirrored
        if (uCanopyOn > 0.5) {
          { vec2 fu = (vW.xz - uCanopyRect.xy) / uCanopyRect.zw; float wood = fu.x > 0.0 && fu.y > 0.0 && fu.x < 1.0 && fu.y < 1.0 ? texture2D(uCanopy, fu).b : 0.0, ny = normalize(vN).y, fd = length(cameraPosition - vW);
            float n1 = vnoise(vW.xz * 0.0045 + 11.0) * 0.55 + vnoise(vW.xz * 0.019 + 3.0) * 0.3 + vnoise(vW.xz * 0.083) * 0.15, dry = smoothstep(1900.0, 900.0, vW.x) * smoothstep(-700.0, 100.0, vW.z), flat_ = smoothstep(0.74, 0.92, ny + (n1 - 0.5) * 0.10 + (vnoise(vec2((vW.x + vW.z) * 0.05, vW.y * 0.16)) - 0.5) * 0.14);      // (on the steeps grass keeps to the ledges)
            float cov = max(wood * smoothstep(0.55, 0.8, ny), smoothstep(0.36, 0.62, n1) * flat_ * mix(0.88, 0.5, dry));
            // photo patches with a blue cast or bleached pale: meadow grows over them, and what stays bare on the steeps turns to warm stone
            float lm = dot(col, vec3(0.3, 0.55, 0.15)), land = smoothstep(58.0, 66.0, vW.y) * (1.0 - dry), wide = dot(pow(texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw, 3.2).rgb, vec3(2.2)), vec3(0.3, 0.55, 0.15)), cold = smoothstep(0.02, 0.2, (col.b - col.r) / (lm + 0.02)) * land, pale = smoothstep(0.07, 0.17, wide) * land; col = mix(col, lm * vec3(1.1, 1.0, 0.8), cold * 0.85); cov = max(cov, max(cold * 0.95, pale * 0.93) * smoothstep(0.72, 0.90, ny + (n1 - 0.5) * 0.12));
            if (cov > 0.01) {
              // turf: the litter scan read twice, turned, so its repeats never line up; clumps of a few metres, then broad swards of fresh, olive, mossy and straw-dry grass
              vec2 t1 = mat2(0.93, 0.37, -0.37, 0.93) * vW.xz / 6.1, t2 = mat2(0.31, -0.95, 0.95, 0.31) * vW.xz / 9.7 + 0.31; float pick = smoothstep(0.38, 0.62, vnoise(vW.xz * 0.13 + 31.0));
              vec3 f1 = pow(mix(texture2D(uFloor, t1).rgb, texture2D(uFloor, t2).rgb, pick), vec3(2.2)), f2 = pow(texture2D(uFloor, mat2(0.8, 0.6, -0.6, 0.8) * vW.xz / 31.0 + vnoise(vW.xz * 0.02) * 0.4).rgb, vec3(2.2));
              float fl = dot(f1, vec3(0.3, 0.55, 0.15)), clump = vnoise(vW.xz * 0.42 + 3.0) * 0.55 + vnoise(vW.xz * 1.15) * 0.45, sw = vnoise(vW.xz * 0.0085 + 50.0) * 0.6 + vnoise(vW.xz * 0.037 + 9.0) * 0.4, dryer = vnoise(vW.xz * 0.0052 + 80.0) * 0.6 + vnoise(vW.xz * 0.061 + 4.0) * 0.4;
              vec3 turf = mix(vec3(0.052, 0.074, 0.022), vec3(0.090, 0.104, 0.036), smoothstep(0.3, 0.7, sw)); turf = mix(turf, vec3(0.150, 0.128, 0.058), smoothstep(0.56, 0.80, dryer + (clump - 0.5) * 0.25) * 0.75); turf = mix(turf, vec3(0.036, 0.058, 0.024), smoothstep(0.55, 0.85, 1.0 - sw + (clump - 0.5) * 0.4) * 0.55);
              float fineK = smoothstep(700.0, 120.0, fd); vec3 lit = turf * mix(1.0, clamp(0.30 + fl * 9.5, 0.35, 2.3), fineK) * (0.80 + 1.0 * clamp(f2.g * 2.2, 0.0, 0.45)) * mix(1.0, 0.68 + 0.64 * clump, smoothstep(900.0, 200.0, fd));
              lit = mix(lit, f1 * vec3(1.05, 0.80, 0.62) * (0.5 + 3.4 * f2.g), wood * (0.35 + 0.65 * smoothstep(0.35, 0.7, vnoise(vW.xz * 0.031 + 21.0))));      // needles and earth under the sequoias
              col = mix(col, lit, cov * (mix(0.55, 0.9, pale) + mix(0.45, 0.1, pale) * smoothstep(0.1, 0.5, f2.g * 3.0 + n1 - 0.4))); } }
          vec2 cuv = (vW.xz - uCanopyRect.xy) / uCanopyRect.zw;
          if (cuv.x > 0.0 && cuv.y > 0.0 && cuv.x < 1.0 && cuv.y < 1.0) {
            vec4 cn = texture2D(uCanopy, cuv);
            float fleck = smoothstep(0.62, 0.75, vnoise(vW.xz * 0.07) * 0.6 + vnoise(vW.xz * 0.21 + 3.0) * 0.4);
            light *= mix(1.0, 0.2 + 0.55 * fleck, cn.r * smoothstep(cn.g + 6.0, cn.g - 6.0, vW.y));
          }
        }
        #endif
        vec3 c = col * light;
        #ifdef GW_CORE
        c += cgGlow;
        #endif
        #ifdef USE_PHOTO
        if (uWet > 0.01 && uWetK > 0.5) {      // wet ground is smooth ground: toward the horizon it shows the sky, puddles show it everywhere, trembling under the drops
          vec3 wv = normalize(cameraPosition - vW), wn = n; float nv = max(dot(wn, wv), 0.0);
          vec3 wr = reflect(-wv, wn), wsky = mix(uHaze * 1.05, uSkyColor * 1.5, clamp(wr.y * 1.4, 0.0, 1.0)); c = mix(c, wsky, uWet * flatness * (1.0 - snowAmt) * (0.42 - 0.24 * veg) * pow(1.0 - nv, 4.0));
          if (puddle > 0.01) { vec2 rp = vec2(0.0);
            if (camD < 160.0) for (int i = 0; i < 2; i++) { vec2 q = vW.xz * (i == 0 ? 1.3 : 2.1) + float(i) * 7.7, id = floor(q); float h = hash12(id), t = fract(uTime * 1.4 + h * 9.0); vec2 e = fract(q) - 0.5 - (vec2(h, fract(h * 31.0)) - 0.5) * 0.4; float d = length(e); rp += e / max(d, 0.02) * sin((d - t * 0.5) * 44.0) * exp(-abs(d - t * 0.5) * 20.0) * (1.0 - t) * 0.22; }
            rp *= 1.0 - smoothstep(60.0, 160.0, camD); vec3 pn = normalize(vec3(rp.x, 1.0, rp.y)), pr = reflect(-wv, pn); float pf = 0.05 + 0.95 * pow(1.0 - max(dot(pn, wv), 0.0), 5.0);
            c = mix(c, mix(uHaze * 1.05, uSkyColor * 1.5, clamp(pr.y * 1.3, 0.0, 1.0)) + uSunColor * pow(max(dot(pr, uSunDir), 0.0), 220.0) * 1.5 * (1.0 - cs), puddle * clamp(0.16 + pf * 1.2, 0.0, 0.9)); }
        }
        if (snowAmt > 0.2) {      // snow crystals: single flakes that flash as the sun, the flake and the eye line up; as large as the distance lets them be seen
          float gz = 0.10 * exp2(floor(log2(max(camD, 24.0) / 24.0))); vec2 gq = vW.xz / gz, gi = floor(gq); float gh = hash12(gi);
          if (gh > 0.86) { vec3 wv = normalize(cameraPosition - vW), hv = normalize(wv + uSunDir), gn = normalize(n + (vec3(hash12(gi + 3.1), 0.5, hash12(gi + 8.7)) - 0.5) * 1.1); float g = smoothstep(0.985, 1.0, dot(gn, hv)) * smoothstep(0.5, 0.12, length(fract(gq) - 0.5)); c += uSunColor * g * snowAmt * (1.0 - cs) * 1.3 * (1.0 - smoothstep(900.0, 2200.0, camD)); }
        }
        c += uSunColor * riverGlint * 0.9 * (1.0 - cs);
        #endif
        if (lostInCloud(vW, gl_FragCoord.xy)) discard;
        c = applyHaze(c, vW);
        #ifdef USE_PATCH
        // live close-up imagery patch: fade out over its last 24 m so it blends into the tile below
        vec2 pe = min(vW.xz - uDetailRect.xy, uDetailRect.xy + uDetailRect.zw - vW.xz);
        // fade out only along sides with no other live photo next to it (between two live patches
        // there is no seam to hide), over a wide, irregular band so the edge never reads as a line
        vec2 lo2 = vW.xz - uDetailRect.xy, hi2 = uDetailRect.xy + uDetailRect.zw - vW.xz;
        float de = min(min(mix(lo2.x, 1e4, uPEdge.x), mix(hi2.x, 1e4, uPEdge.y)), min(mix(lo2.y, 1e4, uPEdge.z), mix(hi2.y, 1e4, uPEdge.w)));
        de += (vnoise(vW.xz * 0.025) - 0.5) * 50.0 + (vnoise(vW.xz * 0.09 + 3.0) - 0.5) * 18.0;
        gl_FragColor = vec4(c, smoothstep(8.0, 80.0, de) * uPAlpha);
        #else
        gl_FragColor = vec4(c, 1.0);
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// ---------------------------------------------------------------------------
// Large real-data maps: 1 km chunks aligned with the swisstopo tiles. Each chunk
// streams its own photo tile when the flock is near and falls back to a
// low-resolution overview photo otherwise. Chunks far from the route use a
// coarser mesh; skirts hide the cracks between detail levels.
export function buildTiledTerrain(uniforms, { compress, fast, spacing, overviewTex, nearRoute, detailUrl, hiBase, hiUrl, packUrl, ultraBase, ultraUrl, isMobile, phonePlus, prefetch, detailTex, canopy, lite }) {
  const T = 1000; // tile size in metres
  const cellsFine = Math.round(T / spacing);
  const W = MAP.x1 - MAP.x0, L = MAP.z0 - MAP.z1;
  const tilesX = Math.round(W / T), tilesZ = Math.round(L / T);
  const nx = tilesX * cellsFine + 1, nz = tilesZ * cellsFine + 1;
  const sx = T / cellsFine;
  // global height grid (rows from z1 = north edge, so tiles map row 0 -> north)
  const H = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = height(MAP.x0 + i * sx, MAP.z1 + j * sx);
  const at = (i, j) => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];

  // water depth/mask texture at the fine grid (lake only)
  const hData = new Uint16Array(nx * nz * 2);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    hData[k * 2] = THREE.DataUtils.toHalfFloat(H[k]);
    hData[k * 2 + 1] = THREE.DataUtils.toHalfFloat(waterMask(MAP.x0 + i * sx, MAP.z1 + j * sx));
  }
  const heightTex = new THREE.DataTexture(hData, nx, nz, THREE.RGFormat, THREE.HalfFloatType);
  heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter;
  heightTex.needsUpdate = true;

  const base = makeMaterial(uniforms, overviewTex);
  if (fast) base.defines.GW_FAST = ''; // compiled once; chunks share the program
  // close-up grain (Canyon of Wonders): CC0 photographic rock / ground detail, triplanar, within ~420 m,
  // so the 1 m photo holds up to ~0.1 m when the flock skims the ground. Desktop and not in Fast mode.
  if (detailTex && !fast && !isMobile) {
    const t = loadTex(stamped(detailTex), { neutral: [126, 127, 126], aniso: 2 });
    base.uniforms.uGrain = { value: t }; base.defines.GW_GRAIN = '';
  }
  if (canopy) { base.defines.GW_CANOPY = ''; base.uniforms.uFloor = { value: loadTex(stamped(detailTex.replace(/[^/]+$/, 'floor.webp')), { neutral: [116, 96, 48], aniso: 4 }) }; }         // Canyon of Wonders: the sequoias' shade on the ground
  if (CHAPTER !== 'lapland' && (!canopy || fast || isMobile)) { base.defines.GW_GROUND = ''; base.uniforms.uGround = { value: groundTex(isMobile ? 2 : fast ? 4 : 8) }; base.uniforms.uWood = { value: canopy ? new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) : loadTex(stamped((hiBase || 'data/kander/tiles_hi/').replace('tiles_hi/', 'wood.webp')), { flipY: false, neutral: [0, 0, 0], wrap: false }) }; if (canopy) base.uniforms.uWood.value.needsUpdate = true; base.uniforms.uUnshade = { value: canopy ? 0 : isMobile ? 0.5 : 0.9 }; }      // (phones draw no tree shadows of their own: there half of the photo's stay)
  if (phonePlus) base.defines.GW_PHONE = '';      // a strong phone: the same ground, worked out nearer to and with fewer reads
  if (canopy && (fast && !isMobile || phonePlus)) base.defines.GW_ROCKFACE = '';
  if (CHAPTER === 'normandy' && (!isMobile || phonePlus)) { const f = loadTex(stamped('data/normandy/fields.webp'), { flipY: false, neutral: [255, 128, 128], wrap: false }); f.magFilter = f.minFilter = THREE.NearestFilter; f.generateMipmaps = false; base.uniforms.uFields = { value: f }; base.defines.GW_FIELDS = ''; }
  const placeholder = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  placeholder.needsUpdate = true;
  const group = new THREE.Group();
  const chunks = [];
  for (let tz = 0; tz < tilesZ; tz++) for (let tx = 0; tx < tilesX; tx++) {
    const x0 = MAP.x0 + tx * T, z0 = MAP.z1 + tz * T;
    const fine = nearRoute(x0 + T / 2, z0 + T / 2);
    // coarse step must divide the tile's cell count (125 at 8 m, 100 at 10 m)
    const step = fine ? 1 : [5, 4, 2].find((k) => cellsFine % k === 0) || 1;
    // every tile keeps a full-resolution outer ring so neighbouring tiles share exactly the
    // same edge (a coarse edge used to bridge gorges and open see-through cracks); coarse
    // tiles thin out only their interior and are zipped to that ring
    const makeGeo = (step) => {
    const N = cellsFine;
    const pos = [], nor = [], idx = [], vid = new Map();
    const vert = (i, j) => {
      const key = j * (N + 1) + i;
      let v = vid.get(key);
      if (v !== undefined) return v;
      const gi = tx * cellsFine + i, gj = tz * cellsFine + j;
      pos.push(MAP.x0 + gi * sx, at(gi, gj), MAP.z1 + gj * sx);
      const dx = (at(gi + 1, gj) - at(gi - 1, gj)) / (2 * sx), dz = (at(gi, gj + 1) - at(gi, gj - 1)) / (2 * sx);
      const l = Math.hypot(dx, 1, dz);
      nor.push(-dx / l, 1 / l, -dz / l);
      v = pos.length / 3 - 1; vid.set(key, v); return v;
    };
    // triangle wound like the grid's (a, c, b): seen from above
    const tri = (a, b, c) => {
      const cr = (pos[b * 3] - pos[a * 3]) * (pos[c * 3 + 2] - pos[a * 3 + 2]) - (pos[b * 3 + 2] - pos[a * 3 + 2]) * (pos[c * 3] - pos[a * 3]);
      if (cr < 0) idx.push(a, b, c); else idx.push(a, c, b);
    };
    const ring = (lo, hi, st) => {
      const r = [];
      for (let i = lo; i < hi; i += st) r.push([i, lo]);
      for (let j = lo; j < hi; j += st) r.push([hi, j]);
      for (let i = hi; i > lo; i -= st) r.push([i, hi]);
      for (let j = hi; j > lo; j -= st) r.push([lo, j]);
      return r;
    };
    if (step === 1) {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
        idx.push(a, c, b, b, c, d);
      }
    } else {
      for (let j = step; j < N - step; j += step) for (let i = step; i < N - step; i += step) {
        const a = vert(i, j), b = vert(i + step, j), c = vert(i, j + step), d = vert(i + step, j + step);
        idx.push(a, c, b, b, c, d);
      }
      // zip the fine outer ring to the coarse inner ring by perimeter fraction
      const O = ring(0, N, 1).map(([i, j]) => vert(i, j)), I = ring(step, N - step, step).map(([i, j]) => vert(i, j));
      let p = 0, q = 0;
      while (p < O.length || q < I.length) {
        const fo = (p + 1) / O.length, fi = (q + 1) / I.length;
        if (q >= I.length || (p < O.length && fo <= fi)) { tri(O[p % O.length], O[(p + 1) % O.length], I[q % I.length]); p++; }
        else { tri(O[p % O.length], I[(q + 1) % I.length], I[q % I.length]); q++; }
      }
    }
    // skirts: a lowered copy of the border, stitched down, hides LOD cracks
    const border = ring(0, N, 1).map(([i, j]) => vert(i, j)); border.push(border[0]);
    let base0 = pos.length / 3;
    for (const v of border) { pos.push(pos[v * 3], pos[v * 3 + 1] - 35, pos[v * 3 + 2]); nor.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); }
    for (let k = 0; k < border.length - 1; k++) {
      const a = border[k], b = border[k + 1], c = base0 + k, d = base0 + k + 1;
      idx.push(a, b, c, b, d, c, a, c, b, b, c, d); // both windings: skirts are seen from either side
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    return geo;
    };
    const geo = makeGeo(step);
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({}, base.uniforms, {
        uDetail: { value: placeholder }, uHasDetail: { value: 0 },
        uDetailRect: { value: new THREE.Vector4(x0, z0, T, T) },
      }),
      defines: Object.assign({ USE_TILES: '' }, base.defines),
      vertexShader: base.vertexShader, fragmentShader: base.fragmentShader,
    });
    const m = new THREE.Mesh(geo, mat);
    group.add(m);
    // full-detail chunks swap to a coarse mesh when far away (built when first needed)
    chunks.push({ mesh: m, cx: x0 + T / 2, cz: z0 + T / 2, url: detailUrl(tx, tz), tex: null, loading: false, fineGeo: step === 1 ? geo : null, coarseGeo: null, makeGeo, coarseStep: [5, 4, 2].find((k) => cellsFine % k === 0) || 1 });
  }

  // Photo tiles are decoded off the main thread (ImageBitmap), and at most one newly arrived tile is
  // handed to the graphics chip per frame (tick(), called every frame): a 2048 px photo decoded and
  // uploaded in one go used to freeze the flight for a moment, several at once for longer.
  const bmpLoader = new THREE.ImageBitmapLoader();
  bmpLoader.setOptions({ imageOrientation: 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const uploads = [];
  // where the chip supports it, each photo is also compressed to its block format (BC1) with
  // mipmaps in a background worker; a small copy is kept for colour-matching the live photos
  const loader = {
    load(url, ok, _p, err) {
      const plain = () => bmpLoader.load(url, (bmp) => { const t = new THREE.Texture(bmp); t.needsUpdate = true; uploads.push(() => ok(t)); }, undefined, err);
      if (!compress || compressorBroken()) { plain(); return; }
      bmpLoader.load(url, async (bmp) => {
        if (bmp.width % 4 || bmp.height % 4) { const t = new THREE.Texture(bmp); t.needsUpdate = true; uploads.push(() => ok(t)); return; }
        let preview = null;
        try {
          preview = await createImageBitmap(bmp, { resizeWidth: Math.min(256, bmp.width), resizeHeight: Math.min(256, bmp.height) });
          const t = await compressBitmap(bmp);          // the bitmap is handed over to the worker
          t.userData.preview = preview;
          uploads.push(() => ok(t));
        } catch (e) { if (preview) preview.close(); plain(); }   // decode it again, uncompressed
      }, undefined, err);
    },
  };
  const half = { load(url, ok, _p, err) { fetchBlob(url, 4).then((b) => createImageBitmap(b, { imageOrientation: 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: 1024, resizeHeight: 1024, resizeQuality: 'high' })).then((bmp) => { const t = new THREE.Texture(bmp); t.needsUpdate = true; uploads.push(() => ok(t)); }).catch(err); } };
  const free = (t) => {
    if (!t) return;
    t.dispose();
    if (t.image && t.image.close) t.image.close();
    if (t.userData.preview) t.userData.preview.close();
  };
  function tick(renderer) {
    const f = uploads.shift();
    if (f) f();
  }
  let inflight = 0;
  const again = (c, k) => { const n = c[k + 'N'] = (c[k + 'N'] || 0) + 1; c[k + 'At'] = performance.now() + Math.min(60, 1.5 * 2 ** n) * 1000; pics.tries++; pics.last = `photo ${c.cx | 0},${c.cz | 0}`; return n > 12; };
  const due = (c, k) => !(performance.now() < c[k + 'At']);
  const NEAR = isMobile ? 2400 : 3200, FAR = NEAR + 1200;
  // the 2 m photo tiles come in two bundle files (one download each instead of 275 small ones);
  // a tile is cut out of its bundle as needed. Without bundles, the single files are used.
  let bundle = null, bundleState = 'loading';
  const bundleBase = detailUrl(0, 0) ? detailUrl(0, 0).replace(/tiles\/[^/]+$/, '') : null;
  if (bundleBase) {
    fetchBlob(bundleBase + 'tiles_bundle.json').then((b) => b.text()).then(JSON.parse).then(async (idx) => {
      const blobs = await Promise.all([0, 1].map((i) => fetchBlob(packUrl ? packUrl(i) : `${bundleBase}tiles_pack_${i}.jpg`)));
      bundle = { idx, blobs, urls: {} }; bundleState = 'ready';
    }).catch(() => { bundleState = 'none'; });
  } else bundleState = 'none';
  const bundleUrl = (url) => {
    if (bundleState === 'loading') return undefined;
    if (bundleState === 'none') return url;
    const k = (url.match(/tiles\/([^/]+)\.jpg$/) || [])[1], e = bundle.idx[k];
    if (!e) return url;
    return bundle.urls[k] || (bundle.urls[k] = URL.createObjectURL(bundle.blobs[e[0]].slice(e[1], e[1] + e[2], 'image/jpeg')));
  };
  // sharp tiles: desktop only (each is 2048 px, ~22 MB of video memory with mipmaps)
  // (a strong phone takes them at half size, 1 m a dot instead of 2, and only the nearest few: about 40 MB)
  const HI_NEAR = phonePlus ? 850 : 1350, HI_FAR = phonePlus ? 1400 : 2000;
  const hooks = {};                                        // onHi(key, image) / onHiDrop(key): see trees.js
  let hiKeys = null, hiInflight = 0, lastX = 0, lastZ = 0;
  // the sharpest photo tiles (3072 px per km) where the map has them: only the nearest few at a time
  const ULTRA_NEAR = 700, ULTRA_FAR = 1050;
  let ultraKeys = null, ultraInflight = 0;
  if (ultraBase && !isMobile && !fast) fetchBlob(`${ultraBase}list.json`).then((b) => b.text()).then(JSON.parse).then((k) => { ultraKeys = new Set(k); }).catch(() => {});
  if (hiBase && (!isMobile || phonePlus)) fetchBlob(`${hiBase}list.json`).then((b) => b.text()).then(JSON.parse).then((k) => {
    hiKeys = new Set(k);
    // maps that ask for it fetch every sharp tile once in the background, two at a time, so the
    // whole route's photos are in the browser's cache (and on disk) long before the flock gets there
    if (prefetch && !isMobile) {
      const q = k.slice(); const next = () => { const key = q.shift(); if (!key) return; fetch(hiUrl ? hiUrl(key) : `${hiBase}${key}.webp`).then((r) => r.blob()).catch(() => {}).finally(next); };
      // (only once the photo packs are in: on a first visit they would otherwise share the connection)
      const go = () => (bundleState === 'loading' ? setTimeout(go, 1000) : setTimeout(() => { next(); next(); }, 3000));
      go();
    }
  }).catch(() => {});
  // distance detail: full 8 m mesh near the camera, coarse beyond (Fast quality: much sooner)
  const LOD_D = fast ? 1300 : lite ? 2100 : 3200;
  function stream(px, pz) {
    // nearest first, so the tiles about to come into view get the loading slots
    for (const c of chunks) {
      c._d = Math.hypot(c.cx - px, c.cz - pz);
      if (!c.fineGeo || c.coarseStep === 1) continue;
      if (c._d > LOD_D + 150 && c.mesh.geometry === c.fineGeo) { c.coarseGeo = c.coarseGeo || c.makeGeo(c.coarseStep); c.mesh.geometry = c.coarseGeo; }
      else if (c._d < LOD_D - 150 && c.mesh.geometry !== c.fineGeo) c.mesh.geometry = c.fineGeo;
    }
    const order = chunks.slice().sort((a, b) => a._d - b._d);
    for (const c of order) {
      const d = c._d;
      if (d < NEAR && !c.tex && !c.loading && c.url && inflight < 4 && due(c, 'tex')) {
        const src = bundleUrl(c.url);
        if (src === undefined) continue;                 // the tile bundle is still downloading
        c.loading = true; inflight++;
        loader.load(src, (t) => {
          inflight--; c.loading = false;
          t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = fast ? 2 : 4;
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
          c.tex = t; if (!c.hi && !c.ultra) c.mesh.material.uniforms.uDetail.value = t; c.mesh.material.uniforms.uHasDetail.value = 1;
        }, undefined, () => { inflight--; c.loading = false; if (again(c, 'tex')) c.url = null; });
      } else if (d > FAR && c.tex) {
        c.mesh.material.uniforms.uHasDetail.value = 0; c.mesh.material.uniforms.uDetail.value = placeholder;
        free(c.tex); c.tex = null;
      }
      // sharp 0.5 m photos along the route, only for the few tiles right around the camera
      if (!hiKeys || !c.url) continue;
      if (c.hiKey === undefined) { const m = c.url.match(/tiles\/([^/]+)\.jpg/); c.hiKey = m && hiKeys.has(m[1]) ? m[1] : null; }
      if (!c.hiKey) continue;
      if (d < HI_NEAR && !c.hi && !c.hiLoading && hiInflight < 3 && due(c, 'hi')) {
        c.hiLoading = true; hiInflight++;
        (phonePlus ? half : loader).load(hiUrl ? hiUrl(c.hiKey) : `${hiBase}${c.hiKey}.webp`, (t) => {
          hiInflight--; c.hiLoading = false;
          if (Math.hypot(c.cx - lastX, c.cz - lastZ) > HI_FAR) { free(t); return; }
          t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = fast ? 4 : 8;
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
          c.hi = t; if (!c.ultra) c.mesh.material.uniforms.uDetail.value = t; c.mesh.material.uniforms.uHasDetail.value = 1;
          if (hooks.onHi) hooks.onHi(c.hiKey, t.image);
        }, undefined, () => { hiInflight--; c.hiLoading = false; if (again(c, 'hi')) c.hiKey = null; });
      } else if (d > HI_FAR && c.hi) {
        if (!c.ultra) { c.mesh.material.uniforms.uDetail.value = c.tex || placeholder; c.mesh.material.uniforms.uHasDetail.value = c.tex ? 1 : 0; }
        free(c.hi); c.hi = null;
        if (hooks.onHiDrop) hooks.onHiDrop(c.hiKey);
      }
      // sharpest photos (0.33 m) for the few tiles right under the camera, where they exist
      if (!ultraKeys || !c.hiKey || !ultraKeys.has(c.hiKey)) continue;
      if (d < ULTRA_NEAR && !c.ultra && !c.ultraLoading && ultraInflight < 2 && due(c, 'ultra')) {
        c.ultraLoading = true; ultraInflight++;
        loader.load(ultraUrl ? ultraUrl(c.hiKey) : `${ultraBase}${c.hiKey}.webp`, (t) => {
          ultraInflight--; c.ultraLoading = false;
          if (Math.hypot(c.cx - lastX, c.cz - lastZ) > ULTRA_FAR) { free(t); return; }
          t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = fast ? 4 : 8;
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
          c.ultra = t; c.mesh.material.uniforms.uDetail.value = t; c.mesh.material.uniforms.uHasDetail.value = 1;
        }, undefined, () => { ultraInflight--; c.ultraLoading = false; if (again(c, 'ultra')) ultraKeys.delete(c.hiKey); });
      } else if (d > ULTRA_FAR && c.ultra) {
        c.mesh.material.uniforms.uDetail.value = c.hi || c.tex || placeholder; c.mesh.material.uniforms.uHasDetail.value = (c.hi || c.tex) ? 1 : 0;
        free(c.ultra); c.ultra = null;
      }
    }
    lastX = px; lastZ = pz;
  }
  // ---- close-up imagery patches (live 10-25 cm photos, see imagery-live.js): a piece of the
  // same terrain surface (same 8 m grid and triangles, so it lies exactly on the tile below)
  // drawn on top with its own photo, blended in at the edges
  const PATCH = 32 * sx;                                   // 256 m on desktop
  function makePatch(x0, z0, tex, gain, bias) {
    const i0 = Math.round((x0 - MAP.x0) / sx), j0 = Math.round((z0 - MAP.z1) / sx), n = 32;
    const pos = [], nor = [], idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const gi = i0 + i, gj = j0 + j;
      pos.push(MAP.x0 + gi * sx, at(gi, gj), MAP.z1 + gj * sx);
      const dx = (at(gi + 1, gj) - at(gi - 1, gj)) / (2 * sx), dz = (at(gi, gj + 1) - at(gi, gj - 1)) / (2 * sx);
      const l = Math.hypot(dx, 1, dz); nor.push(-dx / l, 1 / l, -dz / l);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setIndex(idx); geo.computeBoundingSphere();
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({}, base.uniforms, {
        uDetail: { value: tex }, uHasDetail: { value: 1 }, uDetailRect: { value: new THREE.Vector4(MAP.x0 + i0 * sx, MAP.z1 + j0 * sx, n * sx, n * sx) },
        uPGain: { value: gain }, uPBias: { value: bias }, uPAlpha: { value: 0 }, uPEdge: { value: new THREE.Vector4() },
      }),
      defines: Object.assign({ USE_TILES: '', USE_PATCH: '' }, base.defines),
      vertexShader: base.vertexShader, fragmentShader: base.fragmentShader,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 1;
    group.add(m);
    return m;
  }
  // which 0.5 m (or 2 m) photo is showing under a point, for colour matching a patch to it
  function detailUnder(x, z) {
    for (const c of chunks) {
      if (Math.abs(x - c.cx) <= T / 2 && Math.abs(z - c.cz) <= T / 2) {
        const t = c.hi || c.tex;
        const img = t && (t.userData.preview || (t.image && t.image.close ? t.image : null));
        return img ? { image: img, x0: c.cx - T / 2, z0: c.cz - T / 2, size: T, fine: nearRoute(c.cx, c.cz) } : { image: null, fine: nearRoute(c.cx, c.cz) };
      }
    }
    return null;
  }
  // for the 3D rivers: the chunks, and each one's current photo uniforms
  const chunkList = () => chunks.map((c) => ({ cx: c.cx, cz: c.cz }));
  function chunkUniforms(cx, cz) {
    for (const c of chunks) if (Math.abs(c.cx - cx) < 1 && Math.abs(c.cz - cz) < 1) return c.mesh.material.uniforms;
    return null;
  }
  // a 2 m photo tile as a blob (for the tree finder): undefined while the bundle is still loading,
  // null where there is no tile
  const tileBlob = (key) => {
    if (!bundleBase) return Promise.resolve(null);
    if (bundleState === 'ready' && !bundle.idx[key]) return Promise.resolve(null);   // outside the map: the index lists every tile, so no request (it would only be a 404)
    const u = bundleUrl(`${bundleBase}tiles/${key}.jpg`);
    if (u === undefined) return Promise.resolve(undefined);
    return fetch(u).then((r) => (r.ok ? r.blob() : null)).catch(() => undefined);      // the connection failed: asked again later
  };
  // live close-up photos (imagery-live.js) compressed the same way
  const compressCanvas = compress ? async (cv) => compressBitmap(await createImageBitmap(cv)) : null;
  // every 2 m photo tile within r of a point is on the chip (or has failed): the start view is complete
  const nearReady = (x, z, r) => chunks.every((c) => !c.url || Math.hypot(c.cx - x, c.cz - z) > r || !!c.tex);
  return { hooks, tick, compressCanvas, tileBlob, nearReady, get photosReady() { return bundleState !== 'loading' || performance.now() > 45000; }, mesh: group, heightTex, stream, gridRowsFromNorth: true, makePatch, detailUnder, chunkList, chunkUniforms, PATCH, grid: { x0: MAP.x0, z0: MAP.z1, sx, H, nx, nz, wet: (i, j) => THREE.DataUtils.fromHalfFloat(hData[(j * nx + i) * 2 + 1]) }, chunksIn: (xa, za, xb, zb) => chunks.filter((c) => c.cx + T / 2 > xa && c.cx - T / 2 < xb && c.cz + T / 2 > za && c.cz - T / 2 < zb).map((c) => [c.mesh.material.uniforms, c.cx - T / 2, c.cz - T / 2, T]) };
}
