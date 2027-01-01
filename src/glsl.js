// Shared GLSL snippets.
export const NOISE = /* glsl */ `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm3(vec2 p){ return 0.55 * vnoise(p) + 0.3 * vnoise(p * 2.07 + 13.1) + 0.15 * vnoise(p * 4.13 + 7.7); }
`;

// The same value noise read from a small random texture: one texture read instead of four hashes.
// Sampling at the cell corner plus the smoothed fraction, with linear filtering, gives exactly the
// smooth interpolation of vnoise above (the 'iq' trick), so it looks the same and costs a fraction.
// Needs the shared uNoiseTex uniform (main.js) in the material.
export const NOISE_TEX = /* glsl */ `
uniform sampler2D uNoiseTex;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return texture2D(uNoiseTex, (mod(i, 256.0) + u + 0.5) / 256.0).r;
}
float fbm3(vec2 p){ return 0.55 * vnoise(p) + 0.3 * vnoise(p * 2.07 + 13.1) + 0.15 * vnoise(p * 4.13 + 7.7); }
`;
export function makeNoiseTexture(THREE) {
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    // the same hash as hash12, so the pattern matches the old one cell for cell
    const x = i % n, y = Math.floor(i / n);
    let p3 = [x * 0.1031 % 1, y * 0.1031 % 1, x * 0.1031 % 1].map((v) => (v + 1) % 1);
    const dd = p3[0] * (p3[1] + 33.33) + p3[1] * (p3[2] + 33.33) + p3[2] * (p3[0] + 33.33);
    p3 = p3.map((v) => v + dd);
    const h = (((p3[0] + p3[1]) * p3[2]) % 1 + 1) % 1;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(h * 255); d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

// Valley centreline, mirrored from world.js, for flow direction on the water.
export const VALLEY = /* glsl */ `
float dcxz(float z){ return 260.0 * 0.00075 * cos(z * 0.00075) + 120.0 * 0.0021 * cos(z * 0.0021 + 1.3); }
float drxz(float z){ return dcxz(z) + 45.0 * 0.006 * cos(z * 0.006) + 25.0 * 0.0131 * cos(z * 0.0131 + 2.0); }
`;

export const ATMOS = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uHaze;
uniform float uFogDensity, uDamp;
uniform float uTime;
uniform vec2 uCloudWind;
uniform float uCloudCover;
// a map's flying area (meta.corridor): past its edge the world dissolves into a bank of cloud
uniform sampler2D uWallTex; uniform vec4 uWallRect; uniform float uWallOn;
// low sun gilds the air you look through toward it (uGold), and mist lies in the hollows: a map of how high
// its surface stands (r) and how thick it is (g). 0 where a map has none
uniform vec3 uGold; uniform vec3 uRose; uniform vec4 uRoseD; uniform sampler2D uMistTex; uniform vec4 uMistRect; uniform float uMistOn;

// how much a mountain keeps the sun from a place (lightfx.js): 1 full sun .. 0 in its shadow, and what is left of the light there (the blue of the sky)
uniform sampler2D uLandTex; uniform vec4 uLandRect; uniform float uLandOn;
float landSun(vec2 xz){ return uLandOn > 0.01 ? 1.0 - uLandOn * textureLod(uLandTex, (xz - uLandRect.xy) / uLandRect.zw, 0.0).r : 1.0; }
vec3 inShade(float s){ return mix(vec3(0.47, 0.54, 0.69), vec3(1.0), s); }
float cloudShadow(vec2 xz){
  vec2 p = (xz + uTime * uCloudWind) * 0.0011;
  float n = fbm3(p);
  return smoothstep(0.62 - uCloudCover * 0.25, 0.82 - uCloudCover * 0.2, n);
}
// the haze as four numbers (what it adds, and how much of the thing shines through): small things work it out at their corners
vec4 hazeAt(vec3 wpos){ vec4 A = vec4(0.0, 0.0, 0.0, 1.0);
  float dist = length(wpos - cameraPosition);
  vec3 ray = (wpos - cameraPosition) / max(dist, 0.001); float toSun = max(dot(ray, uSunDir), 0.0), ph = toSun * toSun; ph = 0.12 + 0.55 * ph + 1.3 * ph * ph * ph * ph; vec3 hz = uHaze + uGold * ph; if (uRoseD.w > 0.5) { float ra = max(dot(ray.xz, uRoseD.xz) / max(length(ray.xz), 0.001), 0.0); hz += uRose * ra * ra * ra; }
  if (uMistOn > 0.5) {
    vec2 mu = (wpos.xz - uMistRect.xy) / uMistRect.zw;
    if (mu.x > 0.0 && mu.y > 0.0 && mu.x < 1.0 && mu.y < 1.0) {
      vec2 mm = texture2D(uMistTex, mu).rg;
      if (mm.g > 0.004) {
        vec2 np = wpos.xz + uTime * vec2(2.2, 1.3); float roll = vnoise(np * 0.0075) * 0.6 + vnoise(np * 0.021 + 5.0) * 0.4, top = mm.r + (roll - 0.5) * 44.0, h1 = top - wpos.y, h0 = top - cameraPosition.y;
        // the length of the line of sight that runs through the mist, thinning upward to its surface
        float len = h0 < 0.0 ? (h1 > 0.0 ? dist * h1 / (h1 - h0) : 0.0) : (h1 > 0.0 ? dist : dist * h0 / (h0 - h1)); float soft = clamp(h1 / 38.0 + 0.25, 0.0, 1.0);
        float m = (1.0 - exp(-len * mm.g * 0.011)) * mix(0.55, 1.0, soft) * (0.55 + 0.75 * roll) * smoothstep(20.0, 260.0, dist);
        A = mix(A, vec4(uHaze * vec3(0.8, 0.74, 0.62) + uGold * vec3(1.1, 1.0, 0.82) * (ph * 1.5 + 0.5), 0.0), clamp(m * 0.9, 0.0, 0.88));
      }
    }
  }
  float f = 1.0 - exp(-pow(dist * uFogDensity, 1.35));
  float low = exp(-max(wpos.y, 0.0) / 300.0) * 0.08 * smoothstep(800.0, 2500.0, dist);
  if (uDamp > 0.01) low += uDamp * 0.42 * exp(-max(wpos.y - 20.0, 0.0) / 130.0) * smoothstep(350.0, 2400.0, dist) * (0.35 + 1.1 * vnoise((wpos.xz + uTime * vec2(3.0, 1.4)) * 0.0021));      // after rain mist lies about the valley floor
  // fade fully into the haze before the view limit (camera far = 7500 m), so no terrain edge shows
  float edge = smoothstep(6000.0, 7400.0, dist);
  A = mix(A, vec4(hz, 0.0), clamp(max(f * (1.0 + 0.5 * min(1.0, uGold.r * 4.0) * ph) + low, edge), 0.0, mix(0.85, 1.0, edge)));
  if (uWallOn > 0.5) {
    // the edge of the flying area: soft, slowly drifting cloud, white where the sun is on it
    float w = texture2D(uWallTex, (wpos.xz - uWallRect.xy) / uWallRect.zw).r;
    if (w > 0.004) {
    float wob = fbm3((wpos.xz + uTime * uCloudWind * 0.6) * 0.0016 + wpos.y * 0.002) - 0.5;
    w = smoothstep(0.0, 1.0, clamp(w * 1.25 + wob * 0.35, 0.0, 1.0));
    vec3 cloud = mix(mix(uHaze * 1.02, uSkyColor * 1.25, 0.45), mix(uHaze * 1.1, uSunColor * 0.27 + uSkyColor * 0.55, 0.78), 0.4 * smoothstep(0.045, 0.36, uSkyColor.g));
    if (uRoseD.w > 0.5) cloud = hz;
    if (uWallOn > 1.5) cloud = ray.y < 0.0 ? uHaze * (1.0 - 0.1 * smoothstep(0.0, -0.3, ray.y)) : mix(uHaze, uSkyColor * vec3(0.32, 0.45, 0.65), pow(clamp(ray.y, 0.0, 1.0), 0.42));      // (the city: what fades out at the border takes just the colour of the sky behind it)
    A = mix(A, vec4(cloud, 0.0), w);
    }
  }
  return A;
}
// what has gone fully into the edge cloud and stands against the sky is left out, so the bank itself shows there (not a flat cut-out)
bool lostInCloud(vec3 w, vec2 fc){ if (uWallOn < 0.5) return false; vec3 e = w - cameraPosition; float el = e.y / max(length(e.xz), 1.0); if (el < -0.03) return false;
  return texture2D(uWallTex, (w.xz - uWallRect.xy) / uWallRect.zw).r * smoothstep(-0.03, 0.02, el) > 0.55 + 0.42 * fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715)))); }
vec3 applyHaze(vec3 col, vec3 wpos){ vec4 A = hazeAt(wpos); return col * A.a + A.rgb; }
`;

// sun shadows from the city's buildings (city.js renders the depth map around the camera; off elsewhere)
export const SHADOW = /* glsl */ `
uniform sampler2D uShadowMap; uniform mat4 uShadowMat; uniform float uShadowOn; uniform float uShadowTexel;
float sunShadow(vec3 w, float bias) {
  if (uShadowOn < 0.02) return 1.0;
  vec4 p = uShadowMat * vec4(w, 1.0);
  vec3 q = p.xyz / p.w;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
  float e = uShadowTexel / 1.4, z = q.z - bias; vec2 t = q.xy / e - 0.5, f = fract(t), o = (floor(t) + 0.5) * e; f = f * f * (3.0 - 2.0 * f);
  float s = mix(mix(step(z, texture2D(uShadowMap, o).r), step(z, texture2D(uShadowMap, o + vec2(e, 0.0)).r), f.x), mix(step(z, texture2D(uShadowMap, o + vec2(0.0, e)).r), step(z, texture2D(uShadowMap, o + vec2(e, e)).r), f.x), f.y);
  // fade out toward the edge of the shadowed area
  vec2 ed = min(q.xy, 1.0 - q.xy);
  return mix(1.0, s, smoothstep(0.0, 0.06, min(ed.x, ed.y)) * uShadowOn);
}`;

// where the flock has lately been (Canyon of Wonders): living light wakes there, spreads outward and dies away
export const TRAIL = 14;
export const LIT = /* glsl */ `
uniform vec4 uTrail[${TRAIL}]; uniform float uGlowK;
float lit(vec3 p, float sd){ float a = 0.0; for (int i = 0; i < ${TRAIL}; i++) { vec4 q = uTrail[i]; float age = uTime - q.w; if (age > 26.0) continue; vec3 e = p - q.xyz; e.y *= 0.55; float d = length(e), front = age * 150.0 + 20.0; a = max(a, smoothstep(330.0, 60.0, d) * smoothstep(front + 30.0, front - 60.0, d) * (1.0 - smoothstep(9.0, 26.0, age + sd * 5.0))); } return a; }`;

// Gusts: broad fronts of wind that run over the land the way the clouds go, the same ones for every tree, bush and blade, so you can watch one cross a
// whole forest. gust(): 0 calm .. 1 full; treeWind(): how far a point at height t (0 foot .. 1 top) of a plant h metres tall is pushed, in metres.
// Tall trees lean slowly and swing back slowly, small ones shiver. stiff: 1 a broad leafy crown, less for a spire
export const WIND = /* glsl */ `
const vec2 WDIR = vec2(-0.4856, 0.8742);
float gust(vec2 xz){ vec2 q = xz - WDIR * uTime * 12.0, a = vec2(dot(q, WDIR), dot(q, vec2(WDIR.y, -WDIR.x)));
  return smoothstep(0.40, 0.80, vnoise(a * vec2(0.0105, 0.0052) + 31.0) * 0.72 + vnoise(a * vec2(0.031, 0.017) + 7.0) * 0.28) * (0.62 + 0.5 * uCloudCover); }
vec2 treeWind(vec2 xz, float h, float seed, float g, float stiff){
  float w = 6.2831 / (1.1 + 0.115 * h) , a = uTime * w * (0.9 + 0.2 * seed) + seed * 40.0, len = min(h, 34.0);
  return (WDIR * (0.004 + 0.050 * g + (0.004 + 0.016 * g) * sin(a)) + vec2(WDIR.y, -WDIR.x) * (0.004 + 0.007 * g) * sin(a * 0.83 + 1.7)) * len * stiff; }
`;


// Bounced light (bounce.js): what the land round a place sends back at it, and how much sky is open there. Read once per corner or per tree, it changes slowly.
// bncLight(): for a surface facing n, as a share of full daylight; bncSky(): how much of the sky's own light is left to it
export const BOUNCE = /* glsl */ `
uniform sampler2D uBncTex; uniform vec4 uBncRect; uniform float uBncOn;
vec4 bounceAt(vec2 xz){ if (uBncOn < 0.004) return vec4(0.0, 0.0, 0.0, 1.0); vec4 b = textureLod(uBncTex, (xz - uBncRect.xy) / uBncRect.zw, 0.0); return vec4(b.rgb * uBncOn, mix(1.0, b.a, uBncOn)); }`;
export const BNC = /* glsl */ `
vec3 bncLight(vec4 b, vec3 n){ float up = 0.5 + 0.5 * n.y; return b.rgb * (2.0 * (1.0 - up) + 2.6 * (1.0 - b.a) * up); }
// (the even fill that every side of a thing used to get gives way to it: from below comes the colour of the ground, from above the sky, as much as the slopes leave open)
float bncSky(vec4 b, vec3 n){ return mix(1.0, mix(0.6, b.a, 0.5 + 0.5 * n.y), min(1.0, dot(b.rgb, vec3(40.0)))); }`;
// ... and in the units of the shaders that are lit by uSunColor and uSkyColor (after ATMOS)
export const BNC_SUN = /* glsl */ `
vec3 bncSun(vec4 b, vec3 n){ return bncLight(b, n) * (uSunColor * 0.62 + uSkyColor * 0.9); }`;
