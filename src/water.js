import * as THREE from 'three';
import { MAP, FLOW, PHOTO, waterMask } from './world.js';
import { NOISE_TEX as NOISE, ATMOS, VALLEY, SHADOW, WIND } from './glsl.js';
import { TA, TB, SLOPE_A, SLOPE_B } from './waves.js';

// One water plane at WATER_Y. Terrain below it shows as river or lake; the
// height texture gives depth (turquoise gradient, shore foam) and the valley
// direction gives flow (later: authored RG flow map).
// waves: the shared wave tile (waves.js), or null where the chip cannot draw it: then the older, noise-made ripples are used. scan: the scanned gravel for the bed
export function buildWater(uniforms, heightTex, photoTex, water, rowsFromNorth = false, waves = null, scan = null) {
  const WATER_Y = water.level, LAKE = water.lake;
  // a lake's own colours (Crater Lake: deep sapphire with a teal fringe, calm shores)
  const look = water.look || {};
  const v3 = (c, d) => `vec3(${(c || d).map((x) => x.toFixed(3)).join(', ')})`;
  const W = MAP.x1 - MAP.x0, L = MAP.z0 - MAP.z1;
  // the sheet covers only this lake's own box (a sheet the size of the whole map was shaded, then
  // thrown away, wherever the ground dipped near lake level)
  const BX = LAKE.rx * 1.18, BZ = LAKE.rz * 1.18;
  const geo = new THREE.PlaneGeometry(2 * BX, 2 * BZ, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(LAKE.x, WATER_Y, LAKE.z);
  // ---- how much of the surroundings is this lake, worked out once here (it was 16 texture reads
  // for every pixel of water, every frame): 1 = open water, falling toward 0.5 at the shore
  const CS = 12, cw = Math.max(2, Math.ceil(2 * BX / CS)), ch = Math.max(2, Math.ceil(2 * BZ / CS));
  const coastD = new Uint8Array(cw * ch);
  {
    const x0 = LAKE.x - BX, z0 = LAKE.z - BZ, id = water.id;
    const dirs = []; for (let k = 0; k < 8; k++) dirs.push([Math.cos(k * 0.7854), Math.sin(k * 0.7854)]);
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const x = x0 + (i + 0.5) * CS, z = z0 + (j + 0.5) * CS;
      let w = 0;
      // far from any shore: every 32 m sample is lake (or none is): skip the near ring
      for (const [dx, dz] of dirs) w += waterMask(x + dx * 32, z + dz * 32) === id ? 1 : 0;
      if (w === 8 || w === 0) w *= 2;
      else for (const [dx, dz] of dirs) w += waterMask(x + dx * 12, z + dz * 12) === id ? 1 : 0;
      coastD[j * cw + i] = Math.round((1 - w / 16) * 255);
    }
  }
  // ---- the open bay's surf: distance to the shore (0..240 m, 8 m cells, two chamfer passes), so
  // wave crests can run parallel to the beach, steepen in the shallows, break and wash up the sand
  const SURF = (look.swell || 0) > 0;
  const SC = 8, sw = Math.max(2, Math.ceil(2 * BX / SC)), sh = Math.max(2, Math.ceil(2 * BZ / SC));
  const surfD = new Uint8Array(sw * sh);
  if (SURF) {
    const x0 = LAKE.x - BX, z0 = LAKE.z - BZ, id = water.id, D = new Float32Array(sw * sh), MAXD = 240;
    for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) D[j * sw + i] = waterMask(x0 + (i + 0.5) * SC, z0 + (j + 0.5) * SC) === id ? MAXD : 0;
    const a1 = SC, a2 = SC * 1.4142;
    for (let j = 1; j < sh; j++) for (let i = 1; i < sw - 1; i++) {
      const k = j * sw + i; if (!D[k]) continue;
      D[k] = Math.min(D[k], D[k - 1] + a1, D[k - sw] + a1, D[k - sw - 1] + a2, D[k - sw + 1] + a2);
    }
    for (let j = sh - 2; j >= 0; j--) for (let i = sw - 2; i >= 1; i--) {
      const k = j * sw + i; if (!D[k]) continue;
      D[k] = Math.min(D[k], D[k + 1] + a1, D[k + sw] + a1, D[k + sw + 1] + a2, D[k + sw - 1] + a2);
    }
    for (let k = 0; k < D.length; k++) surfD[k] = Math.round(Math.min(1, D[k] / MAXD) * 255);
  }
  const surfTex = new THREE.DataTexture(surfD, sw, sh, THREE.RedFormat, THREE.UnsignedByteType);
  surfTex.magFilter = surfTex.minFilter = THREE.LinearFilter; surfTex.needsUpdate = true;
  const coastTex = new THREE.DataTexture(coastD, cw, ch, THREE.RedFormat, THREE.UnsignedByteType);
  coastTex.magFilter = coastTex.minFilter = THREE.LinearFilter; coastTex.needsUpdate = true;
  const u = Object.assign({}, uniforms, {
    uHeight: { value: heightTex }, uHeightM: { value: heightTex }, tWave: { value: waves && waves.tex }, tNet: { value: waves && waves.net }, uGround: { value: scan },
    // the height/lake texture's first row is the south edge (single mesh) or the north edge (tiled
    // terrain); reading it the wrong way round mirrored the lakes north-south
    uMapMin: { value: rowsFromNorth ? new THREE.Vector2(MAP.x0, MAP.z1) : new THREE.Vector2(MAP.x0, MAP.z0) },
    uMapSize: { value: rowsFromNorth ? new THREE.Vector2(W, L) : new THREE.Vector2(W, -L) },
    uLake: { value: new THREE.Vector4(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz) },
    uSurf: { value: surfTex }, uSurfRect: { value: new THREE.Vector4(LAKE.x - BX, LAKE.z - BZ, sw * SC, sh * SC) }, uSurfPx: { value: new THREE.Vector2(1 / sw, 1 / sh) },
    uCoast: { value: coastTex }, uCoastRect: { value: new THREE.Vector4(LAKE.x - BX, LAKE.z - BZ, cw * CS, ch * CS) },
    uPhoto: { value: photoTex || null },
    uPhotoRect: { value: PHOTO ? new THREE.Vector4(PHOTO.x0, PHOTO.z0, PHOTO.w, PHOTO.h) : new THREE.Vector4() },
  });
  const mat = new THREE.ShaderMaterial({
    uniforms: u, defines: waves ? { WAVES: '', ...(scan ? { BED: '' } : {}) } : {},
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vW;
      uniform sampler2D uHeight; uniform vec2 uMapMin; uniform vec2 uMapSize; uniform vec4 uLake;
      uniform sampler2D uPhoto; uniform vec4 uPhotoRect; uniform sampler2D uCoast; uniform vec4 uCoastRect; uniform sampler2D uSurf; uniform vec4 uSurfRect; uniform vec2 uSurfPx;
      ${NOISE}
      ${ATMOS}
      ${VALLEY}
      ${SHADOW}
      ${WIND}
      #ifdef WAVES
      uniform sampler2D tWave, tNet, uGround; uniform vec4 uWake[16]; uniform float uWakeOn, uCloudBase;
      // rings where a wing tip or the draught of a low bird touched the water (x, z, when, how hard): a ring of short waves that widens, the shortest ones outside
      vec2 rings(vec2 p) { vec2 s = vec2(0.0); for (int i = 0; i < 16; i++) { vec4 w = uWake[i]; float t = uTime - w.z; if (t < 0.0 || t > 5.0) continue; vec2 d = p - w.xy; float l = length(d) + 1e-3, b = l - 0.4 - t * 1.9; if (abs(b) > 2.6 + t) continue; float wd = 0.6 + t * 0.30; s += d / l * sin(b * (4.6 / (0.75 + t * 0.28))) * exp(-b * b / (wd * wd)) * w.w * exp(-t * 0.62); } return s; }
      // rain: rings that spread from every drop
      vec2 drops(vec2 p, float o) { vec2 c = floor(p), f = fract(p) - 0.5; float h = hash12(c + o * 17.0), t = uTime * 1.3 + h * 7.0, n = floor(t); t -= n; vec2 q = vec2(hash12(c + n * 3.1 + o), hash12(c + n * 5.7 + o + 9.0)) - 0.5, d = f - q * 0.5; float l = length(d) + 1e-3, w = l - t * 0.42; return d / l * sin(w * 58.0) * exp(-w * w * 420.0) * (1.0 - t) * (1.0 - t); }
      #endif
      // the hills across the lake, as the water mirrors them: along the mirrored line of sight until it runs into the ground, coloured from the map's photograph
      uniform float uMirror; uniform vec3 uPhotoLight; uniform vec4 uSeason; uniform float uSnowLine, uWet; uniform sampler2D uHeightM;
      float landH(vec2 p){ return textureLod(uHeightM, (p - uMapMin) / uMapSize, 0.0).r; }
      vec4 mirrored(vec3 p, vec3 d, float camD){
        float t = 14.0, a = 0.0, hit = 0.0, soft = 1.0, near = 0.022, tn = 0.0; vec2 q;
        for (int i = 0; i < 22; i++) { if (float(i) >= uMirror) break; q = p.xz + d.xz * t; vec2 e = abs((q - uMapMin) / uMapSize - 0.5); if (max(e.x, e.y) > 0.497) break; float lh = landH(q), gap = p.y + d.y * t + 1.0 - lh; if (gap < 0.0) { hit = 1.0; break; } if (lh > p.y + 2.0 && gap < near * t) { near = gap / t; tn = t; } a = t; t *= uMirror > 16.0 ? 1.32 : 1.55; if (t > 6500.0) break; }
        // a ray that only just clears the ridge still catches some of it: the skyline in the water is soft, not cut out
        if (hit < 0.5) { if (tn == 0.0) return vec4(0.0); t = tn; soft = 1.0 - near / 0.022; soft *= soft; }
        else for (int i = 0; i < 5; i++) { float m = 0.5 * (a + t); q = p.xz + d.xz * m; if (landH(q) > p.y + d.y * m + 1.0) t = m; else a = m; }
        q = p.xz + d.xz * t; float y = landH(q); vec3 c = pow(texture2D(uPhoto, (q - uPhotoRect.xy) / uPhotoRect.zw).rgb, vec3(2.2)), N = normalize(vec3(landH(q - vec2(24.0, 0.0)) - landH(q + vec2(24.0, 0.0)), 48.0, landH(q - vec2(0.0, 24.0)) - landH(q + vec2(0.0, 24.0))));
        float snow = max(uSeason.y * 0.7, uSeason.w * smoothstep(uSnowLine - 120.0, uSnowLine + 120.0, y)); c = mix(c, vec3(0.5, 0.54, 0.62), snow * smoothstep(0.35, 0.7, N.y));
        c *= uPhotoLight * (0.68 + 0.5 * max(dot(N, uSunDir), 0.0)) * inShade(landSun(q));
        float f = 1.0 - exp(-pow((camD + t) * uFogDensity, 1.35)); return vec4(mix(c, uHaze, clamp(f, 0.0, 0.85)), soft * (1.0 - smoothstep(4800.0, 6400.0, t))); }
      float ripple(vec2 p, vec2 flow){
        return fbm3(p * 0.09 - flow * uTime * 0.09) * 0.6 + vnoise(p * 0.31 + flow.yx * uTime * 0.25) * 0.4;
      }
      void main(){
        vec2 uv = (vW.xz - uMapMin) / uMapSize;
        vec2 hm = texture2D(uHeight, uv).rg;
        float th = hm.r;
        float depth = ${WATER_Y.toFixed(2)} - th;
        // only this lake's own cells (strict match: blended mask values between two lakes, or a
        // lake and dry land, no longer count) and only inside its own bounds, so the sheet can't
        // show along the hillside contour at the lake's height far from the lake
        vec2 lk = (vW.xz - uLake.xy) / uLake.zw;
        if (depth < -0.3 || abs(hm.g - ${water.id.toFixed(1)}) > 0.25 || max(abs(lk.x), abs(lk.y)) > 1.15) discard;
        ${FLOW === 'lake' ? 'float inLake = 1.0;' : 'float inLake = 1.0 - smoothstep(0.85, 1.05, length(lk));'}
        ${FLOW === 'lake' ? 'vec2 dir = normalize(vec2(-1.0, 0.25));' : 'vec2 dir = normalize(vec2(-drxz(vW.z), -1.0));'}
        vec2 flow = dir * mix(3.2, 0.35, inLake);

        float camD = length(cameraPosition - vW);
        // fine ripples fade once a pixel covers more ground than they can show (no grainy shimmer)
        float foot = length(fwidth(vW.xz));
        float detail = 1.0 - smoothstep(0.35, 1.1, foot);
        float mid = 1.0 - smoothstep(2.5, 7.0, foot);
        // ---- wind gusts: slow-moving patches of ruffled water ("cat's paws") over calmer glassy areas
        vec2 wind = WDIR;
        vec2 gp = vW.xz * 0.0035 - wind * uTime * 0.012;
        float gust = smoothstep(0.35, 0.75, fbm3(gp) * 0.75 + vnoise(gp * 3.1 + 7.0) * 0.25);
        float rough = mix(0.35, 1.0, gust);
        // ---- waves: three wind-driven wave trains (analytic slopes) plus two drifting ripple layers
        vec2 sl = vec2(0.0); float mss = 0.0025;      // mss: how rough the water is below what a pixel can show
        #ifdef WAVES
        float str = rough * (0.55 + 0.5 * uCloudCover + 0.25 * uWet)${look.calm ? ` * ${(1 - look.calm * 0.8).toFixed(2)}` : ''};
        { const mat2 R1 = mat2(0.819, 0.574, -0.574, 0.819), R2 = mat2(0.940, -0.342, 0.342, 0.940); vec2 wq = vW.xz + (vec2(vnoise(vW.xz * 0.0043), vnoise(vW.xz * 0.0043 + 9.0)) - 0.5) * 60.0;      // (bent a little over the distance, so the square never shows)
          vec2 a = texture2D(tWave, wq / ${TA.toFixed(1)}).xy + texture2D(tWave, R1 * wq / ${(TA * 0.71).toFixed(1)} + 0.37).xy * R1 * 0.75, b = vec2(0.0);
          if (foot < 2.5) b = texture2D(tWave, vW.xz / ${TB.toFixed(1)}).zw + texture2D(tWave, R2 * vW.xz / ${(TB * 0.63).toFixed(1)} + 0.61).zw * R2 * 0.8;
          sl = (a * 0.85 + b * 0.8) * str;
          mss += str * str * (${SLOPE_B.toFixed(4)} * smoothstep(0.10, 1.4, foot) + ${SLOPE_A.toFixed(4)} * smoothstep(1.0, 12.0, foot));
          if (uWet > 0.03 && camD < 130.0) { float k = uWet * (1.0 - smoothstep(60.0, 130.0, camD)); sl += (drops(vW.xz * 1.7, 0.0) + drops(vW.xz * 2.9 + 3.7, 1.0) + drops(vW.xz * 1.1 + 8.1, 2.0)) * 0.55 * k; } }
        if (uWakeOn > 0.5 && camD < 320.0) sl += rings(vW.xz) * 1.6 * (1.0 - smoothstep(0.6, 2.0, foot));
        #else
        vec2 d1 = wind, d2 = normalize(wind + vec2(0.45, 0.6)), d3 = normalize(wind - vec2(0.5, -0.55));
        float wn = vnoise(vW.xz * 0.02) * 6.2832;
        sl += d1 * cos(dot(vW.xz, d1) * 0.21 - uTime * 1.35 + wn) * 0.11;
        sl += d2 * cos(dot(vW.xz, d2) * 0.37 - uTime * 1.8 + wn * 0.7) * 0.07;
        sl += d3 * cos(dot(vW.xz, d3) * 0.6 - uTime * 2.3 + wn * 1.3) * 0.05;
        sl *= rough * mix(0.35, 1.0, mid);
        ${look.calm ? `sl *= ${(1 - look.calm).toFixed(2)};   // sheltered, shallow flood water: barely a ripple` : ''}
        #endif
        ${(look.swell || 0) > 0 ? `// open bay: a long, low swell under the wind waves
        { vec2 s1 = normalize(${look.swellDir ? `vec2(${look.swellDir[0].toFixed(2)}, ${look.swellDir[1].toFixed(2)})` : 'vec2(-0.3, -1.0)'}), s2 = normalize(${look.swellDir ? `vec2(${look.swellDir[0].toFixed(2)}, ${(look.swellDir[1] - 0.45).toFixed(2)})` : 'vec2(0.25, -1.0)'});
          float sw = ${(+look.swell).toFixed(2)} * (1.0 - smoothstep(0.05, 0.4, texture2D(uCoast, (vW.xz - uCoastRect.xy) / uCoastRect.zw).r)) * (1.0 - smoothstep(1.5, 5.0, foot));
          sl += (s1 * cos(dot(vW.xz, s1) * 0.09 - uTime * 0.95) * 0.06 + s2 * cos(dot(vW.xz, s2) * 0.135 - uTime * 1.15 + 1.7) * 0.04) * sw; }` : ''}
        ${SURF ? `// ---- surf: rows of waves rolling in square to the beach (crests along the distance-to-shore
        // contours), ~15 m apart every ~5 s, growing steeper over the last ~60 m and breaking at ~25 m
        float sdN = 0.0, crest = 0.0, brk = 0.0, swash = 0.0; vec2 toSea = vec2(0.0);
        {
          vec2 st = (vW.xz - uSurfRect.xy) / uSurfRect.zw, px = uSurfPx;
          sdN = texture2D(uSurf, st).r * 240.0;
          toSea = vec2(texture2D(uSurf, st + vec2(px.x, 0.0)).r - texture2D(uSurf, st - vec2(px.x, 0.0)).r,
                       texture2D(uSurf, st + vec2(0.0, px.y)).r - texture2D(uSurf, st - vec2(0.0, px.y)).r);
          toSea = length(toSea) > 1e-5 ? normalize(toSea) : vec2(0.0);
          float along = dot(vW.xz, vec2(-toSea.y, toSea.x));
          float wob = vnoise(vec2(along * 0.012, uTime * 0.05)) * 5.0;              // crests bend a little along the beach
          float near = 1.0 - smoothstep(30.0, 140.0, sdN);                             // only the last ~140 m
          float ph = (sdN + wob) * (6.2832 / 18.0) + uTime * (6.2832 / 6.0);
          float shoal = 1.0 - smoothstep(10.0, 70.0, sdN);
          float c = 0.5 + 0.5 * cos(ph);
          crest = pow(c, mix(2.0, 9.0, shoal)) * near;
          // the wave face (shoreward side of the crest) is steep, the back gentle
          float face = sin(ph);
          sl += toSea * (face * 0.16 * near * (0.4 + shoal));
          // breaking: white water on the crest and spilling down its face inside ~28 m, broken up along the beach
          float bz = (1.0 - smoothstep(22.0, 55.0, sdN)) * smoothstep(1.0, 4.0, sdN);
          float br = vnoise(vec2(along * 0.09, sdN * 0.15 - uTime * 0.6)) * 0.6 + vnoise(vec2(along * 0.31, uTime * 0.9)) * 0.4;
          brk = bz * smoothstep(0.35, 0.85, c + 0.25 * max(face, 0.0)) * smoothstep(0.2, 0.55, br);
          // far off, a wave row is under a pixel: an even band of white water instead of flicker
          float farB = smoothstep(1.5, 5.0, length(fwidth(vW.xz)));
          brk = mix(brk, bz * 0.45, farB);
          // the swash: a thin sheet of foam running up the sand and draining back, edge lacy
          float run = 4.0 + 4.0 * (0.5 + 0.5 * sin(uTime * (6.2832 / 6.0) - 1.2 + vnoise(vec2(along * 0.02, 0.0)) * 2.0));
          swash = (1.0 - smoothstep(run - 1.2, run, sdN)) * (0.55 + 0.45 * vnoise(vec2(along * 0.4, sdN * 0.6 + uTime)));
        }` : ''}
        #ifndef WAVES
        float e = 0.7;
        float r0 = ripple(vW.xz, flow), rx = ripple(vW.xz + vec2(e, 0.0), flow), rz = ripple(vW.xz + vec2(0.0, e), flow);
        vec2 q2 = vW.xz * 1.7 + vec2(uTime * 0.9, -uTime * 0.5);
        float f0 = vnoise(q2), fx = vnoise(q2 + vec2(0.35, 0.0)), fz = vnoise(q2 + vec2(0.0, 0.35));
        sl += vec2(r0 - rx, r0 - rz) * 2.6 * rough * mid + vec2(f0 - fx, f0 - fz) * 0.9 * rough * detail;
        #endif
        vec3 n = normalize(vec3(sl.x, 1.0, sl.y));
        vec3 v = normalize(cameraPosition - vW);

        // lake: clear glacial turquoise; river: milky glacial flour, greyer and paler
        vec3 shallow = pow(mix(vec3(0.56, 0.70, 0.66), ${v3(look.shallow, [0.36, 0.82, 0.76])}, inLake), vec3(2.2));
        vec3 deep = pow(mix(vec3(0.30, 0.52, 0.53), ${v3(look.deep, [0.02, 0.46, 0.56])}, inLake), vec3(2.2));
        #ifdef WAVES
        vec3 base = mix(deep, shallow, exp(-max(depth, 0.0) * mix(0.4, 0.13, inLake)));
        #else
        vec3 base = mix(shallow, deep, smoothstep(0.3, mix(5.0, 14.0, inLake), depth));
        #endif
        float cs = cloudShadow(vW.xz); vec3 body = vec3(0.0);
        base *= (uSunColor * 0.42 * (1.0 - 0.45 * cs) + uSkyColor * 0.85);
        ${PHOTO ? `// real chapter: the lake's own colour from the aerial photo, softened so the
        // moving surface (not the frozen photo) reads on top
        vec3 photo = pow(texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw).rgb, vec3(2.2));
        ${look.blueOnly ? `// only where the photo itself shows water (blue), not rocks the shoreline mask overlaps
        float pw = ${(look.photo ?? 0.5).toFixed(2)} * smoothstep(0.0, 0.08, photo.b - max(photo.r, photo.g * 0.85));` : `float pw = ${(look.photo ?? 0.5).toFixed(2)};`}
        base = mix(base, photo * (uSunColor * 0.32 * (1.0 - 0.4 * cs) + uSkyColor * 1.45), pw);` : ''}
        // light through the wave faces: slopes facing the sun look brighter, the rest darker
        base *= 0.9 + 1.1 * dot(sl, normalize(uSunDir.xz + 1e-4));
        // seen from above, wind shows as darker ruffled patches and long streaks along the wind
        vec2 wp = vec2(-wind.y, wind.x);
        float streak = vnoise(vec2(dot(vW.xz, wp) * 0.05, dot(vW.xz, wind) * 0.004 - uTime * 0.04));
        base *= mix(1.12, 0.8, gust) * (0.93 + 0.14 * streak);

        float wsh = sunShadow(vW + vec3(0.0, 0.5, 0.0), 0.0002);                        // in a tower's shadow the water goes dark
        float lnd = landSun(vW.xz); wsh *= lnd; base *= mix(0.35, 1.0, wsh);
        #ifdef BED
        // clear shallows: the bed shows through, less and less of it with depth, the red going first; the ripples throw a net of light on it
        if (depth < 7.0 && foot < 5.0) {
          float path = max(depth, 0.0) * (1.0 + 0.7 / max(v.y, 0.3)); vec3 T = exp(-path * ${look.calm ? 'vec3(1.5, 1.15, 1.3)' : 'vec3(0.52, 0.17, 0.15)'}); vec2 bp = vW.xz - v.xz / max(v.y, 0.35) * depth * 0.55 + sl * depth * 0.9;
          vec4 g = texture2D(uGround, bp / 3.1) * 0.55 + texture2D(uGround, bp.yx / 11.7) * 0.45; float stones = mix(g.b, g.a, smoothstep(0.35, 0.65, vnoise(bp * 0.07)));
          float net = mix(1.0, texture2D(tNet, bp / ${TB.toFixed(1)}).r * 0.6 + texture2D(tNet, bp.yx / ${(TB * 1.37).toFixed(1)} + 0.3).r * 0.4, smoothstep(0.05, 0.6, depth) * exp(-depth * 0.35) * (1.0 - smoothstep(0.3, 2.0, foot)));
          vec3 bed = vec3(0.150, 0.145, 0.118) * exp((stones - 0.5) * 2.2) * (uSunColor * 0.45 * net * (1.0 - 0.6 * cs) * wsh + uSkyColor * 0.75);
          base = mix(base, bed, T * (1.0 - smoothstep(4.0, 7.0, depth))); }
        #endif
        #ifdef WAVES
        float sg = sqrt(mss), nv = max(dot(n, v), 0.0), fres = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * pow(sg, 1.5));      // (rough water mirrors less at a glance than a smooth sheet)
        #else
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        #endif
        vec3 rd = reflect(-v, n);
        vec3 skyR = mix(mix(uHaze, uSkyColor * 1.2, 0.35) + vec3(0.03), uSkyColor * 0.72, pow(clamp(rd.y, 0.0, 1.0), 0.6));
        #ifdef WAVES
        // the clouds overhead, where the mirrored line of sight meets their base: the same clouds whose shadows cross the land
        if (rd.y > 0.03 && fres > 0.03) {
          vec3 rc = reflect(-v, normalize(vec3(sl.x * 0.5, 1.0, sl.y * 0.5))); rc.y = max(rc.y, 0.05); rc = normalize(rc); vec2 cq = vW.xz + rc.xz * (max(uCloudBase - vW.y, 300.0) / rc.y) * 0.8; float cd = length(cq - vW.xz), ck = cloudShadow(cq) * (0.55 + 0.6 * vnoise(cq * 0.0052 + 3.0)) * (1.0 - smoothstep(6000.0, 15000.0, cd));
          skyR = mix(skyR, (uSunColor * 0.24 + uSkyColor * 0.85 + vec3(0.04)) * (1.0 - 0.35 * uCloudCover), clamp(ck, 0.0, 1.0) * 0.75);
        }
        #endif
        if (uMirror > 0.5) {      // (calm water shows the hills whole; wind breaks them up into upright streaks)
          vec3 nm = normalize(vec3(sl.x * 0.30, 1.0, sl.y * 0.30)), rm = reflect(-v, nm); rm.y = max(rm.y, 0.012); vec4 m = mirrored(vW, normalize(rm), camD); skyR = mix(skyR, m.rgb, m.a * 0.94);
        }
        vec3 col = mix(base, skyR, fres * 0.85);
        #ifdef WAVES
        // the sun: every facet that happens to face it flashes. Near by they are the waves themselves; far off, too small to see, they add up to a road of light
        { vec3 h = normalize(uSunDir + v); float c2 = max(dot(n, h), 0.0); c2 *= c2; float m2 = max(mss, 0.0016) * 1.15, D = exp((c2 - 1.0) / (max(c2, 0.02) * m2)) / (3.14159 * m2 * max(c2 * c2, 0.02)), Fh = 0.02 + 0.98 * pow(1.0 - max(dot(v, h), 0.0), 5.0);
          col += uSunColor * min(D * Fh * 0.25 / max(nv, 0.12), 5.0) * (1.0 - cs) * wsh * 0.9;
          // glow: with the sun ahead of you, light comes through the thin tops of the waves that lean your way, green like glass
          vec2 vh = v.xz / max(length(v.xz), 0.05); float ahead = max(dot(-vh, normalize(uSunDir.xz + 1e-4)), 0.0), lean = max(dot(sl, vh), 0.0);
          float glow = ahead * ahead * smoothstep(0.05, 0.42, lean) * (1.0 - v.y * v.y) * smoothstep(0.0, 0.10, uSunDir.y) * (1.0 - smoothstep(0.45, 0.85, uSunDir.y));
          col += (shallow * 1.5 + vec3(0.0, 0.05, 0.035)) * uSunColor * glow * 0.42 * (1.0 - 0.8 * cs) * wsh; }
        #else
        // sun: a broad sheen plus sparkling glitter on the wave crests
        vec3 h = normalize(uSunDir + v);
        float nh = max(dot(n, h), 0.0);
        float shin = mix(420.0, 70.0, smoothstep(0.2, 6.0, foot));
        float lobe = pow(nh, shin) * (shin + 2.0) / 25.0;
        vec2 gq = vW.xz * 2.3 + uTime * vec2(0.9, -0.6);
        vec3 nf = normalize(n + vec3(vnoise(gq) - 0.5, 0.0, vnoise(gq + 17.0) - 0.5) * 0.35);
        float glint = pow(max(dot(nf, h), 0.0), 1200.0) * 6.0 * detail;
        col += uSunColor * min(lobe * 0.12 + glint * 0.5, 1.6) * (1.0 - cs) * wsh * (0.3 + fres * 2.5);

        #endif

        // ---- shores: how much of the surroundings is this lake (1 open water .. ~0.5 at the edge)
        float coast = texture2D(uCoast, (vW.xz - uCoastRect.xy) / uCoastRect.zw).r;   // 0 open water, rising toward the shore (baked)
        float sn = vnoise(vW.xz * 0.05);
        // a foam line that rolls in and out, and a softer surf band just offshore
        float lapT = 0.3 + 0.08 * sin(uTime * 0.9 + sn * 6.2832);
        float lap = smoothstep(lapT - 0.06, lapT, coast) * (1.0 - smoothstep(lapT + 0.04, lapT + 0.16, coast)) * (0.5 + 0.5 * vnoise(vW.xz * 0.35 + uTime * 0.4));
        float surf = smoothstep(0.08, 0.3, coast) * (1.0 - smoothstep(lapT - 0.06, lapT, coast))
                   * smoothstep(0.55, 0.85, sin(coast * 40.0 - uTime * 1.6 + sn * 4.0) * 0.5 + 0.5) * 0.45;
        float shore = (1.0 - smoothstep(0.1, 0.7, depth)) * 0.25 + lap * 0.7 + surf * 0.8;
        vec2 fp = vW.xz - flow * uTime * 1.5;
        float patches = smoothstep(0.7, 0.88, fbm3(fp * 0.012) * 0.7 + vnoise(fp * 0.09) * 0.3) * inLake * gust;
        patches *= 0.35 + 0.65 * vnoise(fp * 0.5);
        // white horses: brief whitecaps on the crests in the gustiest patches
        vec2 cq = vec2(dot(vW.xz, wp) * 0.14, dot(vW.xz, wind) * 0.55 - uTime * 1.1);   // short crests across the wind
        float caps = smoothstep(0.9, 0.98, vnoise(cq) * 0.7 + vnoise(cq * 2.3 + 3.0) * 0.3) * smoothstep(0.65, 1.0, gust) * detail;
        // riffles: short broken white streaks advected along the flow, only where shallow
        vec2 rq = vec2(dot(vW.xz, vec2(dir.y, -dir.x)) * 0.35, dot(vW.xz, dir) * 0.06 - uTime * 2.4);
        float rapids = (1.0 - inLake) * smoothstep(0.72, 0.9, vnoise(rq) * 0.65 + vnoise(rq * 2.7) * 0.35) * (1.0 - smoothstep(1.0, 3.5, depth));
        float foam = clamp(shore + patches * ${PHOTO ? '0.0' : '0.75'} + caps * 0.35 + rapids * 0.7, 0.0, 1.0);
        ${SURF ? `// surf foam: the breakers, a lingering lacy wash behind them, the swash; crests catch the light
        float lace = smoothstep(0.55, 0.8, vnoise(vW.xz * 0.45 + vec2(0.0, uTime * 0.3)) * 0.6 + vnoise(vW.xz * 1.3 - uTime * 0.2) * 0.4);
        float wash = (1.0 - smoothstep(3.0, 40.0, sdN)) * lace * 0.6;
        float surfFoam = clamp(brk * 0.95 + wash + swash * 0.85, 0.0, 1.0);
        col += uSunColor * crest * 0.05 * (1.0 - surfFoam);
        col = mix(col, col * vec3(0.85, 1.0, 0.98) + vec3(0.0, 0.025, 0.02), crest * (1.0 - smoothstep(10.0, 60.0, sdN)) * 0.6);   // light through the thin lip` : ''}
        col = mix(col, (uSunColor * 0.6 + uSkyColor) * 0.95, foam * ${(0.8 * (look.foam ?? 1)).toFixed(2)});
        ${SURF ? 'col = mix(col, (uSunColor * 0.7 + uSkyColor * 1.1) * (1.0 - 0.3 * cs), surfFoam * 0.9);' : ''}

        col = applyHaze(col, vW);
        float a = smoothstep(-0.3, 0.9, depth);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1; mesh.userData.mirror = (t) => { u.uHeightM.value = t; };
  mesh.frustumCulled = false;
  return mesh;
}
