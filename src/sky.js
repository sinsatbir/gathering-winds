// Day/night cycle, weather and seasons. Drives the shared lighting uniforms, the
// renderer's clear colour and exposure, rain/snow particles, lightning and thunder.
//
// Timings (chosen to fit a ~10-minute flight):
//   - one full day = 16 minutes: ~9 min of daylight (with golden light near the ends),
//     ~1 min dusk, ~5 min night, ~1 min dawn. Flights start mid-morning, so sunset
//     arrives around minute 7 and the last stretch to Lake Thun is flown at dusk/night.
//   - weather changes every 2.5-4 minutes, crossfading over 40 seconds.
//   - the season is set per flight (it rotates each time you fly again) because
//     seasons change the whole landscape; weather fits the season (snow in winter).
import * as THREE from 'three';
import { BASE, PHOTO, CHAPTER } from './world.js';
import { loadTex, stamped } from './teximg.js';
const ALIEN = CHAPTER === 'wonders';       // Canyon of Wonders: thin air, a dark sky, stars, moons and planets
const NORTH = CHAPTER === 'lapland';       // Lapland in late December: the sun never rises
const BATTLE = CHAPTER === 'normandy';     // a battlefield: the air thick with smoke and dust

export const DAY_SECONDS = 960;
const WEATHER_MIN = 150, WEATHER_MAX = 240, FADE = 40;
export const SEASONS = ['summer', 'autumn', 'winter', 'spring'];
// time-of-day presets (tod: 0 = sunrise, 0.25 = noon, 0.5 = sunset, 0.75 = midnight)
export const TIMES = { cycle: null, dawn: 0.985, morning: 0.12, afternoon: 0.37, dusk: 0.505, evening: 0.545, night: 0.72 };
// (there the sun stays in sight from dawn to evening, so the light always has a source you can see)
if (ALIEN) Object.assign(TIMES, { dawn: 0.9935, morning: 0.007, dusk: 0.503, evening: 0.517 });
if (NORTH) Object.assign(TIMES, { dawn: 0.985, morning: 0.12, afternoon: 0.37, dusk: 0.505, evening: 0.56, night: 0.72 });
export const TIME_LABELS = { cycle: NORTH ? 'Christmas Eve' : 'Day cycle', dawn: 'Dawn', morning: 'Morning', afternoon: 'Afternoon', dusk: 'Dusk', evening: 'Evening', night: 'Night' };
// weather presets: cloud cover, light, fog, rain, snow, lightning, wind
const W = {
  clear:    { label: 'Clear',      cloud: 0.15, light: 1.0,  fog: 1.0, rain: 0, snow: 0, storm: 0, grey: 0 },
  clouds:   { label: 'Cloudy',     cloud: 0.6,  light: 0.85, fog: 1.2, rain: 0, snow: 0, storm: 0, grey: 0.25 },
  overcast: { label: 'Overcast',   cloud: 0.95, light: 0.62, fog: 1.7, rain: 0, snow: 0, storm: 0, grey: 0.6 },
  rain:     { label: 'Rain',       cloud: 1.0,  light: 0.5,  fog: 2.3, rain: 1, snow: 0, storm: 0, grey: 0.75 },
  storm:    { label: 'Storm',      cloud: 1.0,  light: 0.36, fog: 2.6, rain: 1.4, snow: 0, storm: 1, grey: 0.9 },
  snow:     { label: 'Snowfall',   cloud: 1.0,  light: 0.62, fog: 1.9, rain: 0, snow: 1, storm: 0, grey: 0.7 },
};
const KEYS = ['clear', 'clouds', 'overcast', 'rain', 'storm', 'snow'];
// over Normandy the storm keeps its lightning and thunder but brings only a light rain
if (CHAPTER === 'normandy') Object.assign(W.storm, { rain: 0.35, fog: 1.45, light: 0.62, cloud: 0.86, grey: 0.72 });
// weather choices: 'auto' lets it change by itself (every 2.5-4 min); any other holds that weather
export const WEATHER_OPTS = { auto: 'Changing', clear: 'Clear', clouds: 'Cloudy', overcast: 'Overcast', rain: 'Rain', storm: 'Storm', snow: 'Snowfall' };
export const SEASON_LABELS = { summer: 'Summer', autumn: 'Autumn', winter: 'Winter', spring: 'Spring' };
const NEXT = { // plausible next weather for each season
  summer: { clear: ['clouds', 'clear'], clouds: ['clear', 'overcast', 'storm'], overcast: ['rain', 'clouds'], rain: ['clouds', 'storm'], storm: ['rain', 'clouds'], snow: ['clouds'] },
  autumn: { clear: ['clouds'], clouds: ['overcast', 'clear', 'rain'], overcast: ['rain', 'clouds'], rain: ['overcast', 'storm', 'clouds'], storm: ['rain'], snow: ['overcast'] },
  winter: { clear: ['clouds'], clouds: ['overcast', 'snow', 'clear'], overcast: ['snow', 'clouds'], rain: ['snow'], storm: ['snow'], snow: ['overcast', 'clouds', 'snow'] },
  spring: { clear: ['clouds', 'clear'], clouds: ['rain', 'clear', 'overcast'], overcast: ['rain', 'clouds'], rain: ['clouds', 'clear'], storm: ['rain'], snow: ['clouds'] },
};
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = (v, c, B) => c - B + (((v - c + B) % (2 * B)) + 2 * B) % (2 * B);
const mix3 = (out, a, b, t) => out.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));

const MOOD = [0.38, 0.42, 0.45, 0.24, 0.06, 0.5];      // how much is taken away: sky light, haze, gold in the air, light on the photos, sun, height of the sky
export class Sky {
  constructor(scene, uniforms, renderer, baseSun, rng = Math.random) {
    Object.assign(this, { scene, u: uniforms, renderer, rng });
    const b = new THREE.Vector3(...baseSun).normalize();
    this.noonAz = Math.atan2(b.x, b.z);
    this.mood = { golden: 0, night: 0, grey: 0, rays: 0 }; this.sunK = 0;
    this.tod = 0.1;           // 0 = sunrise, 0.25 = noon, 0.5 = sunset, 0.75 = midnight
    this.season = 'summer';
    this.from = 'clear'; this.to = 'clear'; this.fade = 1; this.nextIn = 120;
    this.cur = { ...W.clear };
    this.flash = 0; this.nextBolt = 8;
    this.exposure = 0.85;
    this._precip();
    this._bolt();
    this._dome();
  }

  // The sky itself, now that the camera looks out to the horizon: a dome that follows the
  // camera, blue overhead fading into the same haze the distant mountains sink into, with the
  // sun (a bright disc, a halo and a warm glow along the horizon at dawn and dusk), the moon
  // and stars at night. Cloud cover dims and greys all of it.
  _dome() {
    this.domeU = {
      uSunV: { value: new THREE.Vector3(0, 1, 0) }, uMoonV: { value: new THREE.Vector3(0, -1, 0) },
      uZenith: { value: new THREE.Vector3(0.2, 0.3, 0.5) }, uHorizon: { value: new THREE.Vector3(0.5, 0.6, 0.7) },
      uSunCol: { value: new THREE.Vector3(3, 3, 3) }, uNightK: { value: 0 }, uGreyK: { value: 0 }, uGolden: { value: 0 },
      uDayK: { value: 1 }, uFlashK: { value: 0 },
      uMet: { value: new THREE.Vector3(0, 0, 0) }, tSky: { value: null }, tGal: { value: null }, uBd: { value: [] }, uBu: { value: [] }, uBv: { value: [] }, uBr: { value: [] },        // meteor shower: strength, clock, the compass bearing it falls across
    };
    if (ALIEN) {
      // bearing, height, radius (degrees), the picture's half-width in radii, atlas corner and size (of 2048)
      const B = [[322, 14, 3.4, 2.4, 1024, 0, 1024], [66, 17, 6.4, 1.12, 0, 0, 1024], [184, 13, 4.2, 1.12, 0, 1024, 1024], [96, 12, 2.2, 1.0154, 1024, 1024, 512], [8, 13, 1.6, 1.0154, 1536, 1024, 512], [226, 15, 1.3, 1.0154, 1024, 1536, 512], [280, 12, 2.8, 1.0154, 1536, 1536, 512]];
      const up = new THREE.Vector3(0, 1, 0), U = this.domeU, rd = Math.PI / 180;
      for (const [az, el, rad, hw, x, y, s] of B) {
        const D = new THREE.Vector3(Math.sin(az * rd) * Math.cos(el * rd), Math.sin(el * rd), -Math.cos(az * rd) * Math.cos(el * rd)), R = D.clone().cross(up).normalize(), V = R.clone().cross(D);
        U.uBd.value.push(D); U.uBu.value.push(new THREE.Vector4(R.x, R.y, R.z, Math.sin(rad * rd) * hw * s / (s - 8))); U.uBv.value.push(V); U.uBr.value.push(new THREE.Vector3(x / 2048, y / 2048, s / 2048));
      }
      const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true; U.tSky.value = U.tGal.value = blank;
      const load = (n, k) => loadTex(stamped(`data/${CHAPTER}/textures/${n}`), { flipY: k === 'tGal', wrap: false, onLoad: (t) => { t.wrapS = k === 'tGal' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; U[k].value = t; } });
      load('sky.jpg', 'tSky'); load('galaxy.jpg', 'tGal');
      this.noonAz = -2.7;                                // the sun goes down in the west-south-west, behind the start; the great planet hangs opposite
    }
    if (NORTH) { this.domeU.tAur = this.u.tAur; const bl = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); bl.needsUpdate = true; this.domeU.tGal = { value: bl }; loadTex(stamped(`data/${CHAPTER}/textures/galaxy.jpg`), { flipY: true, wrap: false, onLoad: (t) => { t.wrapS = THREE.RepeatWrapping; this.domeU.tGal.value = t; } }); }
    const m = new THREE.ShaderMaterial({
      uniforms: this.domeU, defines: ALIEN ? { ALIEN: '' } : NORTH ? { NORTH: '' } : {}, side: THREE.BackSide, depthWrite: false, depthTest: true, depthFunc: THREE.LessEqualDepth, fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        #if defined(ALIEN) || defined(NORTH)
        #define MOON 0.0
        #else
        #define MOON 1.0
        #endif
        uniform vec3 uSunV, uMoonV, uZenith, uHorizon, uSunCol; uniform float uNightK, uGreyK, uGolden, uDayK, uFlashK; uniform vec3 uMet;
        varying vec3 vDir;
        float hq(float n){ return fract(sin(n * 127.1) * 43758.5453); }
        #ifdef ALIEN
        float h3(vec3 p);
        // the worlds: pictures baked by tools/skybake (sky.jpg), each placed by its direction, right and up
        // vectors (uBd, uBu with the picture's half-angle in w, uBv) and its corner of the atlas (uBr)
        uniform sampler2D tSky; uniform sampler2D tGal; uniform vec3 uBd[7]; uniform vec4 uBu[7]; uniform vec3 uBv[7]; uniform vec3 uBr[7];
        #endif
        float h3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        #ifdef NORTH
        uniform sampler2D tAur, tGal;
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        #endif
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          // blue overhead, haze at the horizon (exactly the colour distant land fades into)
          float t = pow(clamp(h, 0.0, 1.0), 0.42);
          vec3 col = mix(uHorizon, uZenith, t);
          if (h < 0.0) col = uHorizon * (1.0 - 0.1 * smoothstep(0.0, -0.3, h));
          float cs = dot(d, uSunV), clear = 1.0 - uGreyK * 0.9;
          // dawn and dusk: the sky glows warm towards the sun, low down
          float az = pow(max(dot(normalize(d.xz + 1e-4), normalize(uSunV.xz + 1e-4)), 0.0), 3.0);
          col += vec3(1.0, 0.45, 0.18) * uGolden * uDayK * az * exp(-max(h, 0.0) * 6.0) * 0.9 * clear;
          // the sun: a soft halo, a tight glare and the disc
          float sunUp = smoothstep(-0.06, 0.02, uSunV.y) * (1.0 - uNightK);
          float halo = pow(max(cs, 0.0), 12.0) * 0.22 + pow(max(cs, 0.0), 180.0) * 0.6;
          #ifdef ALIEN
          // a big low sun: a sharp disc in a white-gold glare that spreads through the haze near the horizon
          float disc = smoothstep(0.99962, 0.99974, cs), ck = max(cs, 0.0), gl2 = pow(ck, 1400.0) * 2.6 + pow(ck, 260.0) * 0.75 + pow(ck, 38.0) * 0.26; halo = halo * 0.8 + gl2 * mix(0.55, 1.0, smoothstep(0.5, 0.05, h));
          #else
          float disc = smoothstep(0.99990, 0.99996, cs);
          #endif
          col += uSunCol * (halo * mix(1.0, 0.45, uGreyK) + disc * 6.0 * (1.0 - uGreyK * 0.97)) * sunUp * step(-0.02, h);
          // night: the moon (with a faint ring of light) and stars, hidden by cloud
          float cm = dot(d, uMoonV), moonUp = smoothstep(-0.04, 0.04, uMoonV.y) * uNightK;
          float mdisc = smoothstep(0.99985, 0.99992, cm);
          // a little shading across the disc so it reads as a ball, not a dot
          vec3 mside = normalize(cross(uMoonV, vec3(0.0, 1.0, 0.0)) + vec3(1e-4));
          float lit = 0.75 + 0.25 * clamp(dot(d - uMoonV * cm, mside) * 90.0, -1.0, 1.0);
          col += (vec3(0.9, 0.92, 1.0) * mdisc * 1.6 * lit + vec3(0.25, 0.3, 0.42) * pow(max(cm, 0.0), 300.0) * 0.5) * moonUp * MOON * clear * step(-0.02, h);
          float dark = uNightK;
          #ifdef NORTH
          {
            dark = 1.0 - 0.96 * smoothstep(0.12, 0.8, uDayK); float up = max(h, 0.0); col = mix(uHorizon, uZenith, t);
            // the sun is a hand's breadth under the southern horizon: ember, rose and a violet band over it; opposite, the earth's own blue shadow
            col += (vec3(1.05, 0.40, 0.16) * exp(-up * 15.0) * 0.55 + mix(vec3(0.62, 0.26, 0.34), vec3(0.80, 0.42, 0.18), min(1.0, uSunCol.r)) * exp(-up * 6.0) * 0.5 + mix(vec3(0.16, 0.10, 0.26), vec3(0.10, 0.08, 0.10), min(1.0, uSunCol.r)) * exp(-up * 2.6) * 0.35) * uGolden * az * 0.8;
            float op = pow(max(-dot(normalize(d.xz + 1e-4), normalize(uSunV.xz)), 0.0), 1.5); col += vec3(0.30, 0.15, 0.24) * exp(-(up - 0.17) * (up - 0.17) * 138.4) * op * uGolden * uDayK * 0.5;
            // the milky way, thin and cold
            vec3 gl = textureLod(tGal, vec2(atan(d.x, -d.z) / 6.2831853, clamp(h, 0.004, 0.996)), 0.0).rgb; col += gl * gl * vec3(0.13, 0.15, 0.24) * dark * clear * smoothstep(0.02, 0.3, h);
            // the full moon: its seas, its glare in frosty air, and the ring that ice crystals draw round it at 22 degrees
            float mr = 0.0155, md = acos(clamp(cm, -1.0, 1.0)) / mr; vec3 mX = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonV)), mY = cross(uMoonV, mX); vec2 mq = vec2(dot(d, mX), dot(d, mY)) / mr;
            if (md < 1.15) { vec3 s3 = vec3(mq, sqrt(max(0.0, 1.0 - dot(mq, mq)))); float seas = smoothstep(0.42, 0.62, n3(s3 * 1.9 + 4.0) * 0.65 + n3(s3 * 4.7 + 1.0) * 0.35), spk = n3(s3 * 13.0); vec3 face = mix(vec3(1.0, 0.97, 0.90), vec3(0.50, 0.51, 0.54), seas * 0.85) * (0.86 + 0.24 * spk) * (0.80 + 0.20 * s3.z); col = mix(col, max(col, face * (0.75 + 1.35 * dark)), smoothstep(1.03, 0.97, md) * clear); }
            col += (vec3(0.75, 0.85, 1.05) * (0.34 * exp(-max(md - 1.0, 0.0) * 0.55) + 0.10 * exp(-max(md - 1.0, 0.0) * 0.12)) + vec3(0.45, 0.55, 0.75) * 0.05 * pow(max(cm, 0.0), 10.0)) * clear * smoothstep(-0.01, 0.10, h) * step(1.0, md);
            float ra = acos(clamp(cm, -1.0, 1.0)) * 57.2958; col += (vec3(0.52, 0.50, 0.54) * exp(-(ra - 21.7) * (ra - 21.7) * 2.78) + vec3(0.40, 0.52, 0.74) * smoothstep(21.6, 22.4, ra) * exp(-max(ra - 22.4, 0.0) / 3.2)) * 0.036 * clear * dark * smoothstep(0.0, 0.1, h);
            if (uSunCol.r > 0.001) { float ck = max(cs, 0.0); col += uSunCol * (pow(ck, 9000.0) * 9.0 + pow(ck, 900.0) * 1.3 + pow(ck, 90.0) * 0.34 + pow(ck, 12.0) * 0.16) * smoothstep(-0.012, 0.006, h) * clear; }
            col += texture2D(tAur, d.xz / (1.0 + up) * 0.5 + 0.5).rgb * smoothstep(-0.005, 0.05, h);
          }
          #endif
          #ifdef ALIEN
          dark = max(uNightK, 1.0 - uDayK * 0.93);          // thin air: stars from dusk on, the brightest even by day
          // dusk lingers in bands: ember at the horizon under rose and violet
          float tw = (1.0 - uNightK) * (1.0 - uDayK), low = exp(-max(h, 0.0) * 7.0);
          col += (vec3(0.75, 0.24, 0.09) * low * low + vec3(0.12, 0.035, 0.1) * exp(-max(h, 0.0) * 4.5)) * tw * (0.25 + 0.75 * az) * clear;
          #endif
          vec3 sky0 = col;
          vec3 sd = d * 340.0; vec3 cell = floor(sd); float sh = h3(cell);
          float star = step(0.9965, sh) * smoothstep(0.42, 0.0, length(fract(sd) - 0.5)) * (0.55 + 0.45 * sin(sh * 400.0 + h3(cell + 7.0) * 6.28));
          col += vec3(0.85, 0.9, 1.0) * star * dark * clear * smoothstep(0.02, 0.2, h) * 1.4;
          #ifdef ALIEN
          {
            // more, fainter stars in a broad river of light, then the worlds in front of them
            vec3 s2 = d * 620.0, c2 = floor(s2); float q2 = h3(c2 + 11.0), band = exp(-pow(dot(d, normalize(vec3(0.5, 0.62, 0.6))) * 3.2, 2.0));
            col += mix(vec3(1.0, 0.82, 0.68), vec3(0.7, 0.82, 1.0), h3(c2 + 3.0)) * step(0.9955 - 0.012 * band, q2) * smoothstep(0.5, 0.05, length(fract(s2) - 0.5)) * dark * clear * smoothstep(0.0, 0.12, h) * 0.75;
            { vec3 gl = textureLod(tGal, vec2(atan(d.x, -d.z) / 6.2831853, clamp(h, 0.004, 0.996)), 0.0).rgb; col += gl * gl * vec3(0.24, 0.23, 0.32) * dark * clear * smoothstep(0.0, 0.2, h); }
            float seen = clear * mix(0.4, 1.0, dark) * smoothstep(-0.01, 0.07, h);
            vec3 dx = dFdx(d), dy = dFdy(d); vec4 b = vec4(0.0);
            for (int i = 0; i < 7; i++) {
              if (dot(d, uBd[i]) < 0.9) continue;
              vec2 q = vec2(dot(d, uBu[i].xyz), dot(d, uBv[i])) / uBu[i].w;
              if (max(abs(q.x), abs(q.y)) > 0.985) continue;
              float k = uBr[i].z * 0.5 / uBu[i].w; vec2 gx = vec2(dot(dx, uBu[i].xyz), -dot(dx, uBv[i])) * k, gy = vec2(dot(dy, uBu[i].xyz), -dot(dy, uBv[i])) * k;
              vec4 e = textureGrad(tSky, uBr[i].xy + (vec2(q.x, -q.y) * 0.5 + 0.5) * uBr[i].z, gx, gy); e.rgb = pow(max(e.rgb - 0.02, 0.0), vec3(2.2));
              // the globe hides what is behind it, and so do bright rings
              float hw = i == 0 ? 2.4 : i < 3 ? 1.12 : 1.0154, rr = length(q) * hw; e.a = max(1.0 - smoothstep(0.97, 1.0, i == 0 ? rr * 1.03 : rr), i == 0 ? clamp(e.g * 3.0, 0.0, 0.95) : 0.0);
              b = e + b * (1.0 - e.a);                         // later ones pass in front
            }
            // their dark sides are lost in the sky's own light, and only hide the stars
            col = mix(col, sky0, b.a * seen) + b.rgb * 0.82 * seen;
          }
          #endif
          // a meteor shower: streaks falling away from one part of the sky, each with a bright head and a fading train
          if (uMet.x > 0.001 && h > 0.0) {
            for (int i = 0; i < 9; i++) {
              float fi = float(i), tt = uMet.y * (0.42 + 0.2 * hq(fi + 0.3)) + hq(fi + 4.0) * 7.0, id = floor(tt) * 13.0 + fi, f = fract(tt) * 2.2;
              if (f > 1.0) continue;
              float a0 = uMet.z + (hq(id) - 0.5) * 1.5, e0 = 0.14 + 0.36 * hq(id + 1.7);
              vec3 A = vec3(sin(a0) * cos(e0), sin(e0), cos(a0) * cos(e0)), S = normalize(cross(vec3(0.0, 1.0, 0.0), A)), T = normalize(S * (0.75 + 0.5 * hq(id + 3.1)) - vec3(0.0, 0.42 + 0.3 * hq(id + 5.0), 0.0));
              float len = 0.16 + 0.3 * hq(id + 2.2), big = 0.5 + 1.1 * pow(hq(id + 8.0), 3.0);
              vec3 pd = d - normalize(A + T * f * len); float al = -dot(pd, T), pe = length(pd + T * al), tail = 0.05 + 0.13 * big;
              float g = exp(-pow(pe / (0.0011 * big + 0.0005), 2.0)) * smoothstep(-0.002, 0.001, al) * exp(-max(al, 0.0) / tail * 3.0) + 0.6 * exp(-dot(pd, pd) / (0.000009 * big));
              col += mix(vec3(0.75, 1.0, 0.85), vec3(1.0, 0.85, 0.65), hq(id + 6.0)) * g * big * 2.2 * smoothstep(0.0, 0.12, f) * smoothstep(1.0, 0.65, f) * uMet.x * max(dark, 0.15) * clear * smoothstep(0.0, 0.05, h);
            }
          }
          col += vec3(0.6, 0.65, 0.8) * uFlashK * 0.6;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.domeMesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), m);
    this.domeMesh.frustumCulled = false; this.domeMesh.renderOrder = 50;   // last of the solid things, so only where nothing hides it
    this.scene.add(this.domeMesh);
    if (ALIEN) {
      // the sun itself: a disc and its glare hung far out along the light, drawn after the clouds (so it burns through
      // them) and hidden only by solid land: wherever sunlight falls, you can turn and find where it comes from
      const g = new THREE.PlaneGeometry(2, 2); this.sunMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uSunV: this.domeU.uSunV, uSunCol: this.domeU.uSunCol, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'uniform vec3 uSunV; varying vec2 vP; void main(){ vP = position.xy; vec4 c = viewMatrix * vec4(cameraPosition + normalize(uSunV) * 6600.0, 1.0); c.xy += position.xy * 2300.0; gl_Position = projectionMatrix * c; }',
        fragmentShader: 'uniform vec3 uSunCol; uniform float uK; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; float e = 1.0 - r, an = atan(vP.y, vP.x), ray = 0.8 + 0.2 * sin(an * 7.0 + 1.0) * sin(an * 13.0); float disc = smoothstep(0.047, 0.042, r), a = disc * 5.0 + exp(-r * 26.0) * 1.7 * ray + exp(-r * 8.0) * 0.42 * ray + e * e * e * 0.07; gl_FragColor = vec4(mix(uSunCol, vec3(dot(uSunCol, vec3(0.34))), disc * 0.55) * a * uK * smoothstep(0.0, 0.25, e), 1.0); }' }));
      this.sunMesh.frustumCulled = false; this.sunMesh.renderOrder = 4; this.scene.add(this.sunMesh);
    }
  }

  // Polar night: only twilight, moon and aurora. b: how much of the blue dusk is left (1 = the brightest hour, noon; 0 = full night)
  _north(dt, camera, gry, c) {
    const u = this.u, D = this.domeU, B = { dawn: 1.55, morning: 2, afternoon: 1.8, dusk: 1.3, evening: 0.5, night: 0.0 }, want = this.timeMode && this.timeMode !== 'cycle' ? B[this.timeMode] : (this.eve || 0) < 0.3 ? lerp(1.62, 0.62, (this.eve || 0) / 0.3) : lerp(0.62, 0.04, ((this.eve || 0) - 0.3) / 0.7);
    this.tw = this.tw === undefined ? want : lerp(this.tw, want, Math.min(1, dt * 0.6)); const b = Math.min(1, this.tw), G = sstep(1.04, 1.5, this.tw) * (1 - gry * 0.92), hi = Math.max(0, this.tw - 1.3) / 0.7, saz = 0.62, sel = lerp(-0.03, 0.135, sstep(0.95, 2, this.tw)), n = globalThis.__north || {}, m3 = (a, d, e) => { const k = b < 0.5 ? b * 2 : b * 2 - 1, p = b < 0.5 ? a : d, q = b < 0.5 ? d : e; return new THREE.Vector3(lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)); }, dim = lerp(1, 0.62, gry);
    const sunny = this.tw > 1.03, az = sunny ? saz : n.az ?? 2.35, el = sunny ? Math.max(0.05, sel) : n.el ?? 0.40; u.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));                                  // the full moon, south-east over the fells
    const moon = m3([0.175, 0.24, 0.40], [0.34, 0.42, 0.64], [0.80, 0.70, 0.74]).multiplyScalar(lerp(1, 0.18, gry) * (sunny ? 0 : 1 - 0.999 * sstep(0.9, 1.03, this.tw))); if (sunny) moon.set(2.55, lerp(1.02, 1.46, hi), lerp(0.42, 0.80, hi)).multiplyScalar(G * 1.05); u.uSunColor.value.copy(moon);
    u.uSkyColor.value.copy(m3([0.020, 0.034, 0.078], [0.075, 0.12, 0.245], [0.28, 0.38, 0.58])).multiplyScalar(dim); const hz = m3([0.013, 0.024, 0.055], [0.080, 0.118, 0.22], [0.38, 0.40, 0.52]).multiplyScalar(dim); { const g = (hz.x + hz.y + hz.z) / 3; hz.lerp(new THREE.Vector3(g * 0.92, g, g * 1.12), gry * 0.6); } u.uHaze.value.copy(hz); u.uGold.value.set(0, 0, 0); u.uFogDensity.value = 0.000062 * lerp(1, 2.9, gry) * lerp(1.0, 1.25, b);
    const L = lerp(0.14, 1.1, b); u.uPhotoLight.value.set(L * 0.72, L * 0.86, L * 1.15); u.uNight.value = 1 - b * 0.8; this._night = 1 - sstep(0.25, 0.95, b) * 0.8; u.uWet.value = 0; this.aurora = (1 - 0.94 * sstep(0.18, 0.72, b)) * (1 - gry) * lerp(0.75, 1.0, 1 - b) + (this.auroraUp || 0) * 0.95 * (1 - gry * 0.7);
    D.uZenith.value.copy(m3([0.0055, 0.011, 0.034], [0.030, 0.066, 0.185], [0.095, 0.185, 0.40])).multiplyScalar(dim); D.uHorizon.value.copy(hz); D.uMoonV.value.set(Math.sin(2.35) * Math.cos(0.40), Math.sin(0.40), Math.cos(2.35) * Math.cos(0.40)); D.uSunV.value.set(Math.sin(saz) * Math.cos(sel), sunny ? Math.sin(sel) : -0.12, Math.cos(saz) * Math.cos(sel)).normalize(); D.uNightK.value = 1; D.uDayK.value = b; D.uGreyK.value = Math.min(1, gry * 1.1); D.uGolden.value = lerp(0.10, 1, b) * (1 - gry * 0.9); D.uSunCol.value.set(1.0, lerp(0.52, 0.70, hi), lerp(0.24, 0.42, hi)).multiplyScalar(G); u.uGold.value.set(0.30, 0.155, 0.07).multiplyScalar(G * lerp(1, 0.6, hi));
    { const k = D.uGolden.value; u.uRose.value.set(0.943 * k, lerp(0.385, 0.50, G) * k, lerp(0.349, 0.26, G) * k).multiplyScalar(0.8); u.uRoseD.value.set(Math.sin(saz), 0, Math.cos(saz), 1); }
    { const M = this.mood; M.golden = G; M.night = 1 - b * 0.8; M.grey = gry; M.rays = sunny ? G : 0; }
    this.renderer.toneMappingExposure = this.exposure * lerp(1.42, 1.18, b) * (1 - 0.10 * G); this.renderer.setClearColor(new THREE.Color(hz.x, hz.y, hz.z).convertLinearToSRGB(), 1);
  }

  setSeason(s) { this.season = s; this.from = this.to = s === 'winter' ? 'snow' : 'clear'; this.fade = 1; this.nextIn = 90 + this.rng() * 60; }
  setWeather(k) { this.from = this._blendKey(); this.to = k; this.fade = 0; this.nextIn = WEATHER_MIN + this.rng() * (WEATHER_MAX - WEATHER_MIN); }
  // a burst of meteors across the part of the sky the camera faces
  meteorShower(camera, secs = 26) {
    const f = camera.getWorldDirection(new THREE.Vector3());
    this.metAz = Math.atan2(f.x, f.z); this.metLeft = secs; this.metNext = secs + 420 + this.rng() * 420;
  }
  nextWeather() { this.setWeather(KEYS[(KEYS.indexOf(this.to) + 1) % KEYS.length]); }
  // menu choices: weather held or left to change, season changed mid-flight (weather kept),
  // applied at once (used from the pause menu, where nothing is moving)
  setWeatherMode(k, now) {
    this.weatherMode = k in WEATHER_OPTS ? k : 'auto';
    if (this.weatherMode !== 'auto') this.setWeather(this.weatherMode);
    if (now) this.fade = 1;
  }
  changeSeason(s, now) {
    this.season = s;
    if (now) this.u.uSeason.value.set(s === 'autumn' ? 1 : 0, s === 'winter' ? 1 : 0, s === 'spring' ? 1 : 0, 0);
  }
  _blendKey() { return this.fade < 0.5 ? this.from : this.to; }
  get weatherLabel() { return W[this.to].label; }
  // 'cycle' runs the 16-minute day; any other preset holds that time of day
  setTime(k) { this.timeMode = k in TIMES ? k : 'cycle'; if (TIMES[this.timeMode] !== null) this.tod = TIMES[this.timeMode]; else if (this.tod > 0.6) this.tod = 0.1; }
  get phase() { // name of the current part of the day
    const t = this.tod;
    if (t >= 0.94 || t < (ALIEN ? 0.005 : 0.04)) return 'Dawn';
    if (t < 0.25) return 'Morning';
    if (t < 0.46) return 'Afternoon';
    if (t < 0.525) return 'Dusk';
    if (t < 0.6) return 'Evening';
    return 'Night';
  }
  get clock() { // 06:00 at sunrise, 18:00 at sunset
    const h = (6 + this.tod * 24) % 24; return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  }
  get night() { return this._night || 0; }

  _precip() {
    // rain: short falling streaks; snow: soft flakes. Both live in a box around the view.
    const NR = 4200, NS = 14000;
    this.rain = { n: NR, p: new Float32Array(NR * 6), seed: new Float32Array(NR * 3) };
    for (let i = 0; i < NR * 3; i++) this.rain.seed[i] = this.rng();
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.rain.p, 3).setUsage(THREE.DynamicDrawUsage));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uA: { value: 0 }, uCol: { value: new THREE.Vector3(0.7, 0.75, 0.8) } },
      vertexShader: `varying float vF; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); float d = -mv.z;
        vF = smoothstep(5.0, 30.0, d) * (1.0 - smoothstep(220.0, 400.0, d)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uA; uniform vec3 uCol; varying float vF; void main(){ float a = uA * vF; if (a < 0.005) discard; gl_FragColor = vec4(uCol, a); }`,
    });
    this.rainMesh = new THREE.LineSegments(rg, this.rainMat);
    this.rainMesh.frustumCulled = false; this.rainMesh.renderOrder = 9;
    this.scene.add(this.rainMesh);

    this.snow = { n: NS, p: new Float32Array(NS * 3), seed: new Float32Array(NS * 3) };
    for (let i = 0; i < NS * 3; i++) this.snow.seed[i] = this.rng();
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.snow.p, 3).setUsage(THREE.DynamicDrawUsage));
    // each flake keeps its own size (a few big wet clumps among many small ones) and spin phase
    const fs = new Float32Array(NS);
    // a real mix: mostly fine powder, a good share of medium flakes, a few big wet clumps
    for (let i = 0; i < NS; i++) { const r = this.rng(), q = this.rng();
      fs[i] = r < 0.62 ? 0.18 + q * 0.27 : r < 0.92 ? 0.5 + q * 0.5 : 1.1 + q * 0.9; }
    sg.setAttribute('aFlake', new THREE.BufferAttribute(fs, 1)); this.snow.fs = fs;
    this.snowMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uScale: { value: 400 }, uA: { value: 0 }, uLight: { value: new THREE.Vector3(1, 1, 1) } },
      // flakes: soft, slightly irregular blobs a few centimetres across (drawn a little larger so
      // they read); near ones big and blurry, far ones tiny specks fading into the haze
      vertexShader: `uniform float uScale; attribute float aFlake; varying float vF; varying float vS;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); float d = -mv.z;
          gl_PointSize = clamp(0.65 * aFlake * uScale / max(d, 1.0), 1.3, 1.5 + aFlake * 6.0);
          vF = smoothstep(3.0, 10.0, d) * (1.0 - smoothstep(55.0, 90.0, d)) * (0.8 + 0.2 * min(1.0, aFlake));
          vS = aFlake;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uA; uniform vec3 uLight; varying float vF; varying float vS;
        void main(){ vec2 q = gl_PointCoord - 0.5;
          // a soft round blur, a little drawn out along its fall (motion), never a hard-edged shape
          q.y *= 0.72;
          float r2 = dot(q, q) * 4.0;
          float a = exp(-r2 * 3.6) * uA * vF * (0.7 + 0.3 * min(1.0, vS));
          if (a < 0.008) discard;
          gl_FragColor = vec4(uLight, a); }`,
    });
    this.snowMesh = new THREE.Points(sg, this.snowMat);
    this.snowMesh.frustumCulled = false; this.snowMesh.renderOrder = 9;
    this.scene.add(this.snowMesh);
  }

  _bolt() {
    const g = new THREE.BufferGeometry();
    this.boltPos = new Float32Array(40 * 2 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.boltPos, 3));
    this.boltMat = new THREE.LineBasicMaterial({ color: 0xeef2ff, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    this.boltMesh = new THREE.LineSegments(g, this.boltMat);
    this.boltMesh.frustumCulled = false; this.boltMesh.renderOrder = 9;
    this.scene.add(this.boltMesh);
    this.boltT = 0;
  }

  _strike(camera, groundAt, onThunder) {
    // a jagged bolt from the cloud base to the ground, somewhere ahead in view
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    // now and then a strike close by (a few hundred metres): a blinding flash and a sharp crack
    const close = this.rng() < 0.25;
    const d = close ? 280 + this.rng() * 420 : 900 + this.rng() * 2200, side = (this.rng() - 0.5) * (close ? 700 : 2400);
    const x = camera.position.x + fwd.x * d - fwd.z * side, z = camera.position.z + fwd.z * d + fwd.x * side;
    const gy = groundAt(x, z), top = Math.max(gy + 1400, camera.position.y + 600);
    let px = x + (this.rng() - 0.5) * 300, py = top, pz = z + (this.rng() - 0.5) * 300;
    const segs = [];
    for (let i = 0; i < 26; i++) {
      const t = (i + 1) / 26;
      const nx = lerp(px, x, 0.25) + (this.rng() - 0.5) * 90, ny = lerp(top, gy, t), nz = lerp(pz, z, 0.25) + (this.rng() - 0.5) * 90;
      segs.push([px, py, pz, nx, ny, nz]); px = nx; py = ny; pz = nz;
      if (this.rng() < 0.18 && segs.length < 38) { // short branch
        segs.push([px, py, pz, px + (this.rng() - 0.5) * 220, py - 80 - this.rng() * 160, pz + (this.rng() - 0.5) * 220]);
      }
    }
    this.boltPos.fill(0);
    segs.slice(0, 40).forEach((s, i) => this.boltPos.set(s, i * 6));
    this.boltMesh.geometry.attributes.position.needsUpdate = true;
    this.boltT = close ? 0.45 : 0.32; this.flash = close ? 1.5 : 1;
    const dist = Math.hypot(x - camera.position.x, z - camera.position.z);
    if (onThunder) setTimeout(() => onThunder(Math.min(1, 1400 / dist), close), Math.min(6000, dist / 340 * 1000 * (close ? 1 : 0.6)));
  }

  update(dt, camera, focus, groundAt, onThunder) {
    const u = this.u;
    // ---- time of day
    if (!this.timeMode || this.timeMode === 'cycle') this.tod = (this.tod + dt / DAY_SECONDS) % 1;
    const th = this.tod * Math.PI * 2;
    const elev = Math.sin(th) * 0.92 + 0.1;              // > 0 means the sun is up
    const az = this.noonAz + (this.tod - 0.25) * Math.PI * 1.6;
    const day = sstep(-0.12, 0.12, elev), golden = 1 - sstep(0.06, 0.4, elev);
    const night = 1 - sstep(-0.32, -0.04, elev);
    this._night = night;
    // the moon takes over the light at night
    const lightElev = elev > -0.05 ? Math.max(elev, 0.06) : Math.max(0.35, -elev * 0.8);
    const ca = Math.cos(lightElev), azL = elev > -0.05 ? az : az + Math.PI;
    u.uSunDir.value.set(Math.sin(azL) * ca, Math.sin(lightElev), Math.cos(azL) * ca).normalize();
    // for the finish (lightfx.js): how golden, dark and grey it is, how strong the rays, and how much of the sun's light can cast a shadow
    { const g = Math.min(1, this.cur.grey * 1.1 + this.cur.cloud * 0.35), M = this.mood; M.golden = golden * day; M.night = night; M.grey = g; M.rays = day * (0.30 + 0.70 * golden) * sstep(-0.10, -0.02, elev) * (1 - 0.85 * g); this.sunK = sstep(0.0, 0.05, elev) * (1 - 0.8 * g); }

    // ---- weather crossfade and schedule
    this.nextIn -= dt;
    if (this.nextIn <= 0 && (this.weatherMode || 'auto') === 'auto') {
      const opts = NEXT[this.season][this.to];
      this.setWeather(opts[Math.floor(this.rng() * opts.length)]);
    }
    this.fade = Math.min(1, this.fade + dt / FADE);
    const A = W[this.from], B = W[this.to], f = sstep(0, 1, this.fade);
    for (const k of ['cloud', 'light', 'fog', 'rain', 'snow', 'storm', 'grey']) this.cur[k] = lerp(A[k], B[k], f);
    const c = this.cur;
    // winter turns rain into snow, summer warmth melts it into rain
    let rain = c.rain, snow = c.snow;
    if (this.season === 'winter') { snow = Math.max(snow, rain); rain = 0; }
    // snowline (game height = real altitude - 440 m): in summer only the high peaks get snow,
    // below it falls as rain; spring and autumn bring it down to the upper pastures
    const snowLine = { winter: -1e5, autumn: 1650, spring: 1450, summer: 2500 }[this.season] - BASE;
    u.uSnowLine.value = snowLine;
    const camY = camera.position.y;
    const snowHere = snow * sstep(snowLine - 150, snowLine + 150, camY);
    rain = Math.max(rain, (snow - snowHere) * 0.8); snow = snowHere;
    // no rain or snow once you're above the cloud tops
    rain *= 1 - (this.above || 0); snow *= 1 - (this.above || 0);
    // fresh snow settles over a couple of minutes and melts away slowly after (not in winter)
    const falling = c.snow > 0.35 || (this.season === 'winter' && c.rain > 0.35);
    const melt = { winter: 0, autumn: 1 / 300, spring: 1 / 240, summer: 1 / 150 }[this.season];
    this.snowCover = Math.min(1, Math.max(0, (this.snowCover || 0) + (falling ? dt / 140 : -dt * melt)));

    // ---- colours (above the cloud deck the gloom is below you: clear sky and full sun)
    const ab = this.above || 0, gry = c.grey * (1 - ab), lit = lerp(c.light, 1, ab), fogK = lerp(c.fog, 0.9, ab);
    const tmp = new THREE.Vector3();
    const sunDay = [3.3, 3.0, 2.6], sunGold = [3.1, 1.95, 1.05], moon = [0.32, 0.4, 0.62];
    mix3(tmp, sunDay, sunGold, golden * day);
    if (ALIEN) tmp.lerp(new THREE.Vector3(3.3, 1.95, 0.98), 0.8 * (1 - day) * (1 - night));          // the long dusk of thin air is gold and rose, not grey
    // over Normandy a nearly full moon stands behind the torn storm clouds, as it did that night: sea, fields and hedgerows lie in silver-blue light
    const mn = BATTLE ? night : 0;
    const sunCol = tmp.clone().lerp(new THREE.Vector3(...moon), night).multiplyScalar(lerp(1, lerp(0.25, 0.6, mn), gry) * (1 + 3.4 * mn));
    const skyDay = [0.3, 0.38, 0.52], skyDusk = [0.34, 0.27, 0.3], skyNight = [0.03, 0.045, 0.085];
    const gd = golden * day * (ALIEN ? 0.4 : 1);         // (a low morning sun there gilds the land but leaves the sky blue)
    const sky = mix3(new THREE.Vector3(), skyDay, skyDusk, gd).lerp(new THREE.Vector3(...skyNight), night);
    sky.lerp(new THREE.Vector3(sky.x + sky.y + sky.z, sky.x + sky.y + sky.z, sky.x + sky.y + sky.z).multiplyScalar(0.36), gry * 0.7);
    if (mn) sky.lerp(new THREE.Vector3(0.125, 0.165, 0.25), mn);
    const twi = ALIEN ? (1 - day) * (1 - night) : 0;     // the long blue-violet dusk of thin air
    u.uSunColor.value.copy(sunCol.multiplyScalar(lit)).multiply(ALIEN ? tmp.set(1 - 0.24 * twi, 1 - 0.3 * twi, 1 - 0.36 * twi) : tmp.set(1 - 0.62 * twi, 1 - 0.68 * twi, 1 - 0.55 * twi));
    // the gold a low sun puts into the air (glsl.js): strong in the long dusk of the Canyon of Wonders, a touch elsewhere
    if (u.uGold) u.uGold.value.copy(u.uSunColor.value).multiplyScalar((ALIEN ? 0.035 + 0.075 * golden * day + 0.19 * twi : 0.05 * golden * day) * (1 - night) * (1 - 0.8 * gry));
    u.uSkyColor.value.copy(sky).multiply(tmp.set(1 - 0.5 * twi, 1 - 0.52 * twi, 1 - 0.32 * twi));
    const hazeDay = [0.46, 0.57, 0.72], hazeDusk = [0.72, 0.52, 0.44], hazeNight = [0.035, 0.05, 0.09];
    const haze = mix3(new THREE.Vector3(), hazeDay, hazeDusk, gd).lerp(new THREE.Vector3(...hazeNight), night);
    const grey = (haze.x + haze.y + haze.z) / 3;
    haze.lerp(new THREE.Vector3(grey, grey * 1.02, grey * 1.06), gry * 0.8).multiplyScalar(lerp(1, 0.78, gry));
    if (ALIEN) haze.multiplyScalar(lerp(0.62, 0.8, night)).multiply(new THREE.Vector3(0.95 - 0.45 * twi, 0.96 - 0.55 * twi, 1.08 - 0.42 * twi));
    if (mn) haze.lerp(new THREE.Vector3(0.098, 0.13, 0.195), mn);
    if (BATTLE) { const g2 = (haze.x + haze.y + haze.z) / 3; haze.lerp(new THREE.Vector3(g2 * 1.02, g2 * 0.98, g2 * 0.9), 0.55 * (1 - ab) * (1 - 0.75 * mn)); }
    u.uHaze.value.copy(haze);
    u.uFogDensity.value = 0.0001 * fogK * (BATTLE ? lerp(1.75, 1, ab) : ALIEN ? 0.62 : 1);
    u.uCloudCover.value = c.cloud;
    // the aerial photo already has daylight baked in: dim and tint it for dusk, night, overcast
    const pl = mix3(new THREE.Vector3(), [2.05, 2.05, 2.05], [2.1, 1.6, 1.15], golden * day * 0.8).lerp(new THREE.Vector3(0.1, 0.135, 0.23), night);
    if (mn) pl.lerp(new THREE.Vector3(0.55, 0.67, 0.92), mn);
    pl.multiply(tmp.set(1 - 0.55 * twi, 1 - 0.55 * twi, 1 - 0.38 * twi));
    u.uPhotoLight.value.copy(pl.multiplyScalar(lerp(1, 0.78, gry) * ((PHOTO && PHOTO.light) || 1)));   // some maps' photos are brighter than others
    u.uNight.value = night; this._glowK = 1 - sstep(0.02, 0.17, elev); if (u.uGlowK) u.uGlowK.value = 0.2 + 0.8 * this._glowK;      // living light: a hint by day, itself after sunset
    const sea = this.season;
    this._seasonV = this._seasonV || new THREE.Vector4();
    this._seasonV.set(sea === 'autumn' ? 1 : 0, sea === 'winter' ? 1 : 0, sea === 'spring' ? 1 : 0, 0);
    u.uSeason.value.lerp(this._seasonV, Math.min(1, dt * 0.5));
    u.uSeason.value.w = this.snowCover;
    u.uWet.value = Math.min(1, Math.max(u.uWet.value + (rain > 0.3 ? dt / 25 : -dt / 90), 0));
    this.renderer.setClearColor(new THREE.Color(haze.x, haze.y, haze.z).convertLinearToSRGB(), 1);
    // ---- the sky dome
    {
      const D = this.domeU, sa = Math.asin(Math.max(-1, Math.min(1, elev))), cs = Math.cos(sa);
      D.uSunV.value.set(Math.sin(az) * cs, Math.sin(sa), Math.cos(az) * cs);
      // the moon is where tonight's light comes from (so it matches the shadows)
      if (elev > -0.05) D.uMoonV.value.set(-D.uSunV.value.x, -D.uSunV.value.y, -D.uSunV.value.z); else D.uMoonV.value.copy(u.uSunDir.value);
      const zen = mix3(new THREE.Vector3(), [0.16, 0.3, 0.62], [0.2, 0.22, 0.42], gd).lerp(new THREE.Vector3(0.008, 0.012, 0.03), night);
      const zg = (zen.x + zen.y + zen.z) / 3;
      zen.lerp(new THREE.Vector3(zg, zg * 1.03, zg * 1.08), gry * 0.85).multiplyScalar(lerp(1, 0.85, gry));
      if (mn) zen.lerp(new THREE.Vector3(0.04, 0.06, 0.12), mn);
      if (ALIEN) zen.multiplyScalar(lerp(0.12, 0.62, day));
      D.uZenith.value.copy(zen);
      // meteor showers: called in (G), and now and then by themselves in the Canyon of Wonders
      this.metT = (this.metT || 0) + dt; this.metLeft = Math.max(0, (this.metLeft || 0) - dt);
      if (ALIEN && this.metLeft <= 0) { this.metNext = (this.metNext ?? 240) - dt; if (this.metNext <= 0) this.meteorShower(camera, 14); }
      const mk = this.metLeft > 0 ? Math.min(1, this.metLeft / 3) : 0;
      D.uMet.value.set(mk, this.metT % 1000, this.metAz || 0);
      D.uHorizon.value.copy(haze);
      if (this.sunMesh) { const up = sstep(-0.05, 0.02, elev) * (1 - night) * (1 - 0.96 * gry); this.sunMesh.visible = up > 0.01; this.sunMesh.material.uniforms.uK.value = up; }
      D.uSunCol.value.copy(u.uSunColor.value).multiplyScalar(0.5);
      D.uNightK.value = night; D.uGreyK.value = Math.min(1, gry * 1.1 + c.cloud * 0.25 * (1 - ab)); D.uGolden.value = golden; D.uDayK.value = day;
      this.domeMesh.position.copy(camera.position);
    }

    // the thin air of the Canyon: a dark, deep-coloured sky and little fill light, so the low sun models the land and shadows stay rich
    if (ALIEN) { const m = globalThis.__mood || MOOD, k = golden * day * (1 - night) * (1 - gry); u.uSkyColor.value.multiply(tmp.set(1 - m[0] * k, 1 - m[0] * k * 0.96, 1 - m[0] * k * 0.72)); u.uHaze.value.multiply(tmp.set(1 - m[1] * k, 1 - m[1] * k * 1.05, 1 - m[1] * k * 0.72)); u.uGold.value.multiplyScalar(1 - m[2] * k); u.uPhotoLight.value.multiplyScalar(1 - m[3] * k); u.uSunColor.value.multiplyScalar(1 - m[4] * k); this.domeU.uZenith.value.multiplyScalar(1 - m[5] * k); this.domeU.uHorizon.value.copy(u.uHaze.value); }
    if (NORTH) this._north(dt, camera, gry, c);
    // ---- lightning
    this.flash = Math.max(0, this.flash - dt * 5);
    this.boltT = Math.max(0, this.boltT - dt);
    this.boltMat.opacity = this.boltT > 0 ? Math.min(1, this.boltT * 6) * (0.6 + 0.4 * Math.sin(this.boltT * 90)) : 0;
    if (c.storm > 0.6) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) { this._strike(camera, groundAt, onThunder); this.nextBolt = 5 + this.rng() * 11; }
    }
    u.uFlash.value = this.flash * (0.7 + 0.3 * Math.sin(this.flash * 40));
    this.domeU.uFlashK.value = u.uFlash.value;

    // ---- precipitation around the point between camera and flock
    const cx = lerp(camera.position.x, focus.x, 0.55), cy = lerp(camera.position.y, focus.y, 0.55), cz = lerp(camera.position.z, focus.z, 0.55);
    const t = u.uTime.value;
    const BX = 420, BY = 520;
    const light = Math.min(1.4, 0.35 + (u.uSunColor.value.x + u.uSkyColor.value.x * 2) * 0.3) + this.flash;
    this.rainMat.uniforms.uA.value = Math.min(0.3, rain * 0.22) * (0.5 + 0.5 * Math.min(1, light));
    this.rainMat.uniforms.uCol.value.set(u.uHaze.value.x * 1.4 + 0.25, u.uHaze.value.y * 1.4 + 0.27, u.uHaze.value.z * 1.4 + 0.3).multiplyScalar(Math.min(1.2, 0.5 + light * 0.6));
    this.rainMesh.visible = rain > 0.02;
    if (this.rainMesh.visible) {
      const R = this.rain, n = Math.floor(R.n * Math.min(1, rain));
      const wx = 9 + 14 * c.storm, wz = 4;
      for (let i = 0; i < R.n; i++) {
        const k = i * 6;
        if (i >= n) { R.p.fill(0, k, k + 6); continue; }
        const sx = R.seed[i * 3], sy = R.seed[i * 3 + 1], sz = R.seed[i * 3 + 2];
        const fall = (sy * BY + t * 48) % BY;
        const x = wrap(sx * 2 * BX + t * wx, cx, BX), z = wrap(sz * 2 * BX + t * wz, cz, BX);
        const y = cy + BY / 2 - fall;
        R.p[k] = x; R.p[k + 1] = y; R.p[k + 2] = z;
        const len = 2.5 + sx * 3; R.p[k + 3] = x - wx * len / 48; R.p[k + 4] = y + len; R.p[k + 5] = z - wz * len / 48;
      }
      this.rainMesh.geometry.attributes.position.needsUpdate = true;
    }
    this.snowMesh.visible = snow > 0.02;
    // flakes are lit by the same light as everything else: white by day, dim and blue in
    // moonlight at night (they no longer glow), and a little less dense to the eye in the dark
    const nt = this.u.uNight.value, PL = this.u.uPhotoLight.value, HZ = this.u.uHaze.value;
    this.snowMat.uniforms.uA.value = Math.min(0.9, snow) * (1 - 0.35 * nt);
    this.snowMat.uniforms.uLight.value.set(Math.min(1, Math.max(0.16, PL.x / 2.05 + HZ.x * 0.6)), Math.min(1, Math.max(0.19, PL.y / 2.05 + HZ.y * 0.6)), Math.min(1, Math.max(0.26, PL.z / 2.05 + HZ.z * 0.6))).multiplyScalar(Math.min(1, 0.55 + 0.45 * light));   // at night: faint moonlit grey-blue
    if (this.snowMesh.visible) {
      // Snow works exactly like the rain (same box around the view, same wind slant, it falls
      // straight through the air as you fly), only slower and as soft flakes that flutter a little
      const S = this.snow, n = Math.floor(S.n * Math.min(1, snow));
      const wx = 5 + 10 * c.storm, wz = 2.5, SX = 85, SY = 170;   // a tighter box than the rain, around the camera itself: flakes only read up close
      const kx = lerp(camera.position.x, focus.x, 0.25), ky = lerp(camera.position.y, focus.y, 0.25), kz = lerp(camera.position.z, focus.z, 0.25);
      for (let i = 0; i < S.n; i++) {
        if (i >= n) { S.p[i * 3 + 1] = -1e5; continue; }
        const sx = S.seed[i * 3], sy = S.seed[i * 3 + 1], sz = S.seed[i * 3 + 2];
        const v = 3.5 + S.fs[i] * 2.5 + sx * 1.5;    // ~4-9 m/s: fine powder drifts slowest, big clumps drop faster
        const fall = (sy * SY + t * v) % SY;
        const ph = sx * 40 + sz * 17, w = 1.2 + sz * 1.6;
        const fl = Math.sin(t * w + ph) * (1 + sy * 1.5), fl2 = Math.cos(t * w * 0.8 + ph) * (0.8 + sz);
        S.p[i * 3] = wrap(sx * 2 * SX + t * wx + fl, kx, SX);
        S.p[i * 3 + 1] = ky + SY / 2 - fall;
        S.p[i * 3 + 2] = wrap(sz * 2 * SX + t * wz + fl2, kz, SX);
      }
      this.snowMesh.geometry.attributes.position.needsUpdate = true;
    }
    // exposure: a touch brighter at night so the moonlit valley still reads
    if (!NORTH) this.renderer.toneMappingExposure = this.exposure * lerp(1, 1.6, night);
    return { rain, snow, storm: c.storm };
  }
}
