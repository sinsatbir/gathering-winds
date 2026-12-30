import { Precip } from './precip.js';
import { BirdMarks, LOOKS, BRIGHT, SIZE } from './birdmarks.js';
import { countVisits, visitsOn } from './visits.js';
import { FEEDBACK_URL } from './feedback.js';
import { BIRD_WX, BIRD_PX } from './bird-models.js';
import './blobcache.js';                 // big files kept on this computer between visits (first, before anything loads)
import { scoreFiles } from './score-files.js';   // the opening music, asked for before the map
import * as THREE from 'three';
import { buildTerrain, buildTiledTerrain } from './terrain.js';
import { loadTex, fetchBlob, pics } from './teximg.js';
import { buildWater } from './water.js';
import { Waves, mirrorLand } from './waves.js';
import { groundTex } from './ground.js';
import { Flock } from './flock.js';
import { Effects } from './fx.js';
import { DRAFTS, draftAt, CORRIDOR, ROUTE, MAP as MAPB, CLOUD_WALL, EDGE_FOG } from './world.js';
import { buildCloudWall } from './cloudwall.js';
import { waterMask, isWater, waterLevelAt } from './world.js';
import { setUnderHeight, solidFor, underAt } from './world.js';
import { CITY, solidAt, setBuildingHeight, valleyDir, headingOf, groundAt, LAKE, WATERS, GOAL, SUN, PHOTO, NAME, CHAPTER, CREDIT, ARRIVE_GATE, nearRoute, progress, ROUTE_LENGTH, LIVING, FEATURES, AT, START } from './world.js';
import { Sky, SEASONS, TIMES, TIME_LABELS, WEATHER_OPTS, SEASON_LABELS, weatherFits } from './sky.js';
import { Living } from './living.js';
import { Boats } from './boats.js';
import { Buildings } from './buildings.js';
import { Trees } from './trees.js';
import { River3D } from './river3d.js';
import { buildSettings, drawBird, drawBirdCard, birdPhotosReady } from './settings-ui.js';
import { VillageSound } from './village-sound.js';
import { AMB, loadAmbience, loopSource, playClip } from './ambience.js';
import { Music } from './music.js';
import { Score } from './score.js';
import { Currents } from './currents.js';
import { AutoCam } from './autocam.js';
import { Programme } from './programme.js';
import { fullscreen } from './fullscreen.js';
import { School } from './school.js';
import { progressStore } from './progress.js';
import { learn } from './chapter.js';
import { Ending } from './ending.js';
import { musicPlayer } from './player.js';
import { titlesHTML } from './titles.js';
import { Falls } from './falls.js';
import { Hedges } from './hedges.js';
import { Defences } from './defences.js';
import { WW2 } from './ww2.js';
import { Wonders, loadShapes } from './wonders.js';
import { Lapland, loadLapland } from './lapland.js';
import { northUniforms } from './northlight.js';
import { Marvels } from './marvels.js';
import { Lakes, rexSites } from './valley.js';
import { Air44 } from './air44.js';
import { Fx44 } from './fx44.js';
import { Bounce } from './bounce.js';
import { Cover } from './cover.js';
import { Movers } from './movers.js';
import { DeepClouds } from './deepclouds.js';
import { LandShade, CastShade, Finish, POST_PARS, postUniforms } from './lightfx.js';
import { Lens } from './lens.js';
import { Sound44 } from './sound44.js';
import { Space, Care, MODES, roomFor51, walkRound } from './space.js';
import { Ground44 } from './ground44.js';
import { Battle44 } from './battle44.js';
import { Clouds } from './clouds.js';
import { LiveImagery } from './imagery-live.js';
import { BigMap } from './map.js';
import { Balloons, balloonKnock } from './balloons.js';
import { Aircraft, updateAircraftEnv, warmAircraft } from './aircraft.js';
import { Visitors, VISITORS, SUMMON } from './visitors.js';
import { Predators, FeatherPuff } from './predators.js';
import { controls, applyTouchLayout, ACTIONS, keyName, FIXED_KEYS } from './controls.js';
import { TONES, toneOf, TONE_GLSL } from './tone.js';
import { Hdr, HDR_GAIN, HDR_K, HDR_T, hdrRange, HDR_LEVELS } from './hdr.js';
import { applyPlaces, placeCalls, nearPause, layoutEditor } from './layout.js';
import { Radar } from './hud.js';
import { makeRng } from './noise.js';
import { strongPhone, pacer } from './phone.js';
import { smooth } from './noise.js';
import { SPECIES, DEFAULT_SPECIES, GROUPS, halfSpanOf, birdSizeMode, setBirdSizeMode, HUNTERS, birdSize, setBirdSize, lifeTimes, BIRD_SIZE_DEFAULT, BIRD_SIZE_MIN, BIRD_SIZE_MAX } from './birds.js';
import { makeNoiseTexture } from './glsl.js';
import { photoFormat, compressBitmap } from './texcomp.js';
import { prefetchBirdModels, setBirdModelDetail } from './bird-models.js';
import { playCall, loadClip, preloadAll, loadSoundManifest, FlockVoice, WingSound } from './calls.js';
const voice = new FlockVoice();
const wingSnd = new WingSound();

const params = new URLSearchParams(location.search);
const isMobile = matchMedia('(pointer: coarse)').matches;
const CAM_SCALE = params.get('cam') ? Math.max(0.05, +params.get('cam')) : 1; // debug: camera distance multiplier
// Built-in laptop graphics (Intel UHD/Iris, AMD "Radeon Graphics") start in Fast quality unless the
// player has chosen a quality before
const PROBE_GPU = (() => {
  try { const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }); const x = gl && gl.getExtension('WEBGL_debug_renderer_info'); const r = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; const lc = gl && gl.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext(); return r; } catch (e) { return ''; }
})();
const INTEGRATED = /Intel|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d|Mali|Adreno|PowerVR/i.test(PROBE_GPU) && !/Arc/i.test(PROBE_GPU);
// ---- Auto quality (the default): picked from the graphics chip, and lowered for next time if this
// device turned out slower than its chip suggested
const PHONE_PLUS = strongPhone(PROBE_GPU, isMobile);      // (phone.js: a phone with real graphics power)
const SOFTWARE_GPU = /swiftshader|llvmpipe|basic render|software/i.test(PROBE_GPU);
const DETECTED_TIER = SOFTWARE_GPU || INTEGRATED || isMobile ? 'fast' : 'sharp';
let autoTier = DETECTED_TIER;
try { const t = localStorage.getItem('gw-autotier'); if (t === 'fast' || t === 'smooth') autoTier = t; } catch (e) { /* storage unavailable */ }
let gfxChoice = 'auto';
try { gfxChoice = localStorage.getItem('gw-gfx') || 'auto'; } catch (e) { /* storage unavailable */ }
const gfxSaved = gfxChoice === 'auto' ? autoTier : gfxChoice;
// Fast (for laptops' built-in graphics): no edge smoothing (multisampling), screen pixels capped at 1:1
const FAST = gfxSaved === 'fast';
// Ultra (for strong graphics cards, never chosen by itself): Sharp, with plants and grass drawn much further, finer shadows and edges
const ULTRA = gfxSaved === 'ultra';
if (params.get('bdetail')) setBirdModelDetail(+params.get('bdetail')); else setBirdModelDetail(0.2, isMobile && !PHONE_PLUS ? 0.0008 : FAST ? 0.0005 : 0.0003);   // each bird keeps the triangles its shape needs, fewer on slower machines (bird-models.js)
const MAX_DPR = PHONE_PLUS ? 1.75 : FAST ? (isMobile ? 1.0 : 0.85) : isMobile ? 1.5 : INTEGRATED && !ULTRA ? (+params.get('dpr') || 1.0) : 2.0;

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('c');
// the scene is drawn into an off-screen picture (edge-smoothed there in Sharp quality), which is then
// scaled up to the screen with a sharpening pass: below full resolution this looks much crisper than
// letting the browser stretch a smaller canvas. So the canvas itself needs no edge smoothing.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: true }); // stencil: bird shadows don't stack
renderer.info.autoReset = false;
renderer.setClearColor(0xa9bccb);
let tone = TONES[0]; try { tone = toneOf(localStorage.getItem('gw-tone')); } catch (e) { /* storage unavailable */ }
renderer.toneMapping = tone.three; renderer.toneMappingExposure = tone.exposure;
let renderScale = 1;
const applyPixelRatio = () => renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_DPR));   // the canvas stays sharp; renderScale sizes the off-screen picture
// ---- the off-screen picture and the sharpening upscale to the screen
const HALF_OK = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
let sceneRT = null;
// edge smoothing in the graphics chip (MSAA) costs built-in graphics more than the whole picture (22 ms of 40 at
// 1600 x 1600), so there it is done afterwards, in the pass that scales the picture up (uAA)
const SAMPLES = FAST || isMobile ? 0 : ULTRA ? (INTEGRATED ? 2 : 8) : INTEGRATED ? 0 : 4;
const EL11 = HALF_OK && renderer.extensions.has('EXT_color_buffer_float');         // 11-11-10 bit colour: the same light range in half the memory
// photos in the chip's own block format: BC1 on computers (on unless you turn it off), ETC on phones (yours to turn on: Settings > Graphics)
const PHOTO_FMT = photoFormat(renderer, params.get('photofmt')); let COMP = PHOTO_FMT === 'bc1';
try { const v = localStorage.getItem('gw-comp'); if (v) COMP = v === 'on'; } catch (e) { /* storage unavailable */ }
let COMP_SET = COMP; if (params.get('nocomp')) COMP = false;
const SHARPEN = params.get('sharpen') !== null ? +params.get('sharpen') : 1;
HDR_T.value = new THREE.Vector2(0.75, 8); const POST = postUniforms(), NOTE = { uHdrK: HDR_K, uHdrT: HDR_T };       // the finish both ways of ending the picture share (lightfx.js)
const blitMat = new THREE.ShaderMaterial({ defines: {},
  uniforms: { ...POST, ...NOTE, tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uSharp: { value: 0.3 }, tBloom: { value: null }, uBloom: { value: 0 }, uT: { value: 0 }, uAA: { value: SAMPLES ? 0 : 1 } },
  depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tSrc; uniform sampler2D tBloom; uniform vec2 uTexel; uniform float uSharp, uBloom, uT, uAA; varying vec2 vUv;
    ${POST_PARS}${HDR_GAIN}
    float lq(vec3 c) { float l = dot(c, vec3(0.3, 0.59, 0.11)); return sqrt(l / (0.6 + l)); }
    vec3 tm(vec3 c) { return clamp(toneMapping(c), 0.0, 1.0); }
    void main() {
      // contrast-adaptive sharpening (after tone mapping, so bright highlights don't ring): a centre
      // sample and four neighbours one source pixel away; less sharpening where contrast is already high
      vec3 c = tm(texture2D(tSrc, vUv).rgb);
      vec3 n = tm(texture2D(tSrc, vUv + vec2(0.0, uTexel.y)).rgb), so = tm(texture2D(tSrc, vUv - vec2(0.0, uTexel.y)).rgb);
      vec3 e = tm(texture2D(tSrc, vUv + vec2(uTexel.x, 0.0)).rgb), w = tm(texture2D(tSrc, vUv - vec2(uTexel.x, 0.0)).rgb);
      vec3 mn = min(c, min(min(n, so), min(e, w))), mx = max(c, max(max(n, so), max(e, w)));
      vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-3), 0.0, 1.0));
      vec3 k = -amp * uSharp * 0.2;
      vec3 o = clamp((c + (n + so + e + w) * k) / (1.0 + 4.0 * k), 0.0, 1.0);
      if (uAA > 0.5) {      // smooth stair-steps along the direction of the edge
        vec2 d5 = uTexel * 0.75; float a = lq(texture2D(tSrc, vUv + vec2(-d5.x, d5.y)).rgb), b = lq(texture2D(tSrc, vUv + d5).rgb), g = lq(texture2D(tSrc, vUv - d5).rgb), h = lq(texture2D(tSrc, vUv + vec2(d5.x, -d5.y)).rgb);
        float lo = min(min(a, b), min(g, h)), hi = max(max(a, b), max(g, h));
        if (hi - lo > max(0.035, hi * 0.11)) {
          vec2 dir = vec2((g + h) - (a + b), (b + h) - (a + g)); float red = max((a + b + g + h) * 0.03, 0.008), r = 1.0 / (min(abs(dir.x), abs(dir.y)) + red); dir = clamp(dir * r, -6.0, 6.0) * uTexel;
          vec3 p = 0.5 * (tm(texture2D(tSrc, vUv - dir * 0.1667).rgb) + tm(texture2D(tSrc, vUv + dir * 0.1667).rgb)), p2 = p * 0.5 + 0.25 * (tm(texture2D(tSrc, vUv - dir * 0.5).rgb) + tm(texture2D(tSrc, vUv + dir * 0.5).rgb));
          float l2 = lq(p2); o = l2 < lo - 0.02 || l2 > hi + 0.02 ? p : p2;
        }
      }
      // light spilling from bright things (added after tone mapping, as a screen, so nothing clips), a
      // little darkening to the corners, and fine grain that hides banding in dark skies
      if (uBloom > 0.0) { vec3 b = tm(texture2D(tBloom, vUv).rgb) * uBloom; o = 1.0 - (1.0 - o) * (1.0 - b); }
      o = post(o, vUv);
      vec2 q = vUv - 0.5; o *= 1.0 - 0.32 * dot(q, q);
      gl_FragColor = vec4(o, 1.0);
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uT, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
      #ifdef HDR
      gl_FragColor.a = gwNote(texture2D(tSrc, vUv).rgb * toneMappingExposure);
      #endif
    }`,
});
// built-in graphics: the same finish in two cheaper steps. Light to screen colours once per drawn pixel (toneMat, into
// ordinary 8-bit colour, with a grain that hides the steps), then a pass over the screen that only smooths edges, sharpens and scales up (5 plain reads a pixel)
const SPLIT = !SAMPLES && HALF_OK; let toneRT = null;
const VUV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const toneMat = new THREE.ShaderMaterial({ uniforms: { ...POST, ...NOTE, tSrc: { value: null }, tBloom: { value: null }, uBloom: { value: 0 } }, defines: { TONE: tone.three + '.0' }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VUV,
  fragmentShader: `#include <tonemapping_pars_fragment>
    uniform sampler2D tSrc, tBloom; uniform float uBloom; varying vec2 vUv;${TONE_GLSL}
    ${POST_PARS}${HDR_GAIN}
    vec3 tm(vec3 c) { return gwTone(c, TONE); }
    void main() {
      vec3 raw = texture2D(tSrc, vUv).rgb, o = tm(raw);
      if (uBloom > 0.0) o = 1.0 - (1.0 - o) * (1.0 - tm(texture2D(tBloom, vUv).rgb) * uBloom);
      o = post(o, vUv);
      vec2 q = vUv - 0.5; o *= 1.0 - 0.32 * dot(q, q);
      gl_FragColor = vec4(mix(pow(o, vec3(0.41666)) * 1.055 - 0.055, o * 12.92, vec3(lessThanEqual(o, vec3(0.0031308)))) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 1.0);
      #ifdef HDR
      gl_FragColor.a = gwNote(raw * toneMappingExposure);
      #endif
    }` });
const lastMat = new THREE.ShaderMaterial({ defines: {}, uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uSharp: { value: 0 }, uT: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VUV,
  fragmentShader: `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uSharp, uT; varying vec2 vUv;
    float lq(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
    void main() {
      vec2 d5 = uTexel * 0.75; vec3 c = texture2D(tSrc, vUv).rgb, A = texture2D(tSrc, vUv + vec2(-d5.x, d5.y)).rgb, B = texture2D(tSrc, vUv + d5).rgb, G = texture2D(tSrc, vUv - d5).rgb, H = texture2D(tSrc, vUv + vec2(d5.x, -d5.y)).rgb, o;
      float a = lq(A), b = lq(B), g = lq(G), h = lq(H), lo = min(min(a, b), min(g, h)), hi = max(max(a, b), max(g, h));
      if (hi - lo > max(0.045, hi * 0.13)) {      // smooth stair-steps along the direction of the edge
        vec2 dir = vec2((g + h) - (a + b), (b + h) - (a + g)); float red = max((a + b + g + h) * 0.03, 0.008), r = 1.0 / (min(abs(dir.x), abs(dir.y)) + red); dir = clamp(dir * r, -6.0, 6.0) * uTexel;
        vec3 p = 0.5 * (texture2D(tSrc, vUv - dir * 0.1667).rgb + texture2D(tSrc, vUv + dir * 0.1667).rgb), p2 = p * 0.5 + 0.25 * (texture2D(tSrc, vUv - dir * 0.5).rgb + texture2D(tSrc, vUv + dir * 0.5).rgb);
        float l2 = lq(p2); o = l2 < lo - 0.02 || l2 > hi + 0.02 ? p : p2;
      } else {                                    // elsewhere undo the softness of scaling up, less where contrast is already high
        vec3 mn = min(c, min(min(A, B), min(G, H))), mx = max(c, max(max(A, B), max(G, H))), k = -sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-3), 0.0, 1.0)) * uSharp * 0.2;
        o = clamp((c + (A + B + G + H) * k) / (1.0 + 4.0 * k), 0.0, 1.0);
      }
      gl_FragColor = vec4(o + (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uT, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 1.0);
      #ifdef HDR
      gl_FragColor.a = texture2D(tSrc, vUv).a;
      #endif
    }` });
// ---- the picture built up over time (built-in graphics): every frame is drawn a fraction of a pixel to one side, and joined
// with the ones before it, each point followed to where it was a moment ago. A few frames together hold more detail than one
// drawn at full size: leaves, wires and ridges come out fine and still, for the price of a single light pass
const TAA = SPLIT && !!(renderer.capabilities.isWebGL2) && params.get('taa') !== '0', HIST = params.get('hist') ? +params.get('hist') : 1;
const histRT = [null, null], taa = { i: 0, n: 0, ok: false, vp: new THREE.Matrix4(), inv: new THREE.Matrix4(), cam: new THREE.Vector3(), A: new THREE.Vector3(), P: new THREE.Matrix4(), PI: new THREE.Matrix4() };
const HAL = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const H8 = params.get('h16') === null;
const taaMat = new THREE.ShaderMaterial({ defines: { STEP: H8 ? '(1.0 / 255.0)' : '0.0' }, uniforms: { tCur: { value: null }, tDepth: { value: null }, tHist: { value: null }, uSz: { value: new THREE.Vector4() }, uHs: { value: new THREE.Vector4() }, uJ: { value: new THREE.Vector2() }, uPrev: { value: new THREE.Matrix4() }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, tMove: { value: null }, tWas: { value: null }, uOk: { value: 0 }, uT: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VUV,
  fragmentShader: `uniform sampler2D tCur, tDepth, tHist; uniform vec4 uSz, uHs; uniform vec2 uJ; uniform mat4 uPrev, uInv; uniform vec3 uCam; uniform sampler2D tMove, tWas; uniform float uOk, uT; varying vec2 vUv;
    vec3 hist(vec2 uv) {      // a sharp reading of the last picture (five reads of a Catmull-Rom curve)
      vec2 p = uv * uHs.xy, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2, a = (c - 1.0) * uHs.zw, b = (c + w2 / w12) * uHs.zw, d = (c + 2.0) * uHs.zw;
      vec4 o = vec4(texture2D(tHist, vec2(b.x, a.y)).rgb, 1.0) * (w12.x * w0.y) + vec4(texture2D(tHist, vec2(a.x, b.y)).rgb, 1.0) * (w0.x * w12.y) + vec4(texture2D(tHist, b).rgb, 1.0) * (w12.x * w12.y) + vec4(texture2D(tHist, vec2(d.x, b.y)).rgb, 1.0) * (w3.x * w12.y) + vec4(texture2D(tHist, vec2(b.x, d.y)).rgb, 1.0) * (w12.x * w3.y);
      return max(o.rgb / o.a, 0.0); }
    #ifdef HDR
    float note(vec2 uv, vec2 px, float al) {      // how far above white, followed the same way
      vec2 b = floor(px) + 0.5; float n = 1.0, x = 0.0, s = 0.0, ws = 0.0; for (int i = 0; i < 5; i++) { vec2 q = b + (i == 0 ? vec2(0.0) : i == 1 ? vec2(1.0, 0.0) : i == 2 ? vec2(-1.0, 0.0) : i == 3 ? vec2(0.0, 1.0) : vec2(0.0, -1.0)), e = px - q; float a = texture2D(tCur, q * uSz.zw).a, w = exp(-2.4 * dot(e, e)); if (!(a >= 0.0)) a = 1.0; n = min(n, a); x = max(x, a); s += a * w; ws += w; }
      s /= ws; return al > 0.99 ? s : mix(clamp(texture2D(tHist, uv).a, n, x), s, al); }
    #endif
    void main() {
      vec2 px = (vUv + uJ) * uSz.xy, c = floor(px) + 0.5, best = c; vec3 acc = vec3(0.0), mu = vec3(0.0), m2 = vec3(0.0), mn = vec3(9.0), mx = vec3(-9.0); float ws = 0.0, wm = 0.0, zm = 1.0;
      for (int i = 0; i < 5; i++) {
        vec2 q = c + (i == 0 ? vec2(0.0) : i == 1 ? vec2(1.0, 0.0) : i == 2 ? vec2(-1.0, 0.0) : i == 3 ? vec2(0.0, 1.0) : vec2(0.0, -1.0)), e = px - q, uv = q * uSz.zw; vec3 s = texture2D(tCur, uv).rgb; if (!(s.r + s.g + s.b >= 0.0)) s = i > 0 ? mu / float(i) : vec3(0.0); float w = exp(-2.4 * dot(e, e)); acc += s * w; ws += w; wm = max(wm, w); mu += s; m2 += s * s; mn = min(mn, s); mx = max(mx, s);
        float z = texture2D(tDepth, uv).r; if (z < zm) { zm = z; best = q; }
      }
      vec3 cur = acc / ws; mu /= 5.0; vec3 sd = sqrt(max(m2 / 5.0 - mu * mu, 0.0));
      vec2 buv = best * uSz.zw; vec4 h = uInv * vec4(buv * 2.0 - 1.0, min(zm, 0.99999) * 2.0 - 1.0, 1.0); vec3 w = h.xyz / h.w; float near = 0.0;
      vec4 mo = textureLod(tMove, buv, 0.0); if (mo.a > 0.3) { w -= mo.xyz; near = 1.0; }      // each bird, each plane is followed on its own (movers.js)
      vec4 o = uPrev * vec4(w, 1.0); vec2 mv = o.xy / o.w * 0.5 + 0.5 - (buv - uJ), huv = vUv + mv;
      if (uOk < 0.5 || huv.x < 0.0 || huv.y < 0.0 || huv.x > 1.0 || huv.y > 1.0) { gl_FragColor = texture2D(tCur, vUv + uJ); return; }
      // a wing that has just beaten its way here, or just left: what was in this place before is no guide to it
      vec2 wp = huv, d1 = uSz.zw; float was = max(textureLod(tWas, wp, 0.0).a, max(max(textureLod(tWas, wp + vec2(d1.x, 0.0), 0.0).a, textureLod(tWas, wp - vec2(d1.x, 0.0), 0.0).a), max(textureLod(tWas, wp + vec2(0.0, d1.y), 0.0).a, textureLod(tWas, wp - vec2(0.0, d1.y), 0.0).a))), fresh = near > 0.5 ? step(was, 0.3) * 0.92 : step(0.3, was) * 0.5;
      if (near > 0.5) {      // a wing only a dot or two across: its colour is taken from the dots beside it that are bird too, and small gaps between them close
        vec3 b = vec3(0.0), g = vec3(0.0); float wb = 0.0, wg = 0.0; for (int i = 0; i < 5; i++) { vec2 q = c + (i == 0 ? vec2(0.0) : i == 1 ? vec2(1.0, 0.0) : i == 2 ? vec2(-1.0, 0.0) : i == 3 ? vec2(0.0, 1.0) : vec2(0.0, -1.0)), e = px - q, uv = q * uSz.zw; float k = exp(-1.7 * dot(e, e)); vec3 s = texture2D(tCur, uv).rgb; if (textureLod(tMove, uv, 0.0).a > 0.3) { b += s * k; wb += k; } else { g += s * k; wg += k; } }
        cur = mix(g / max(wg, 1e-4), b / max(wb, 1e-4), wg < 1e-3 ? 1.0 : smoothstep(0.10, 0.52, wb / (wb + wg))); }
      vec3 H = hist(huv), lo = min(cur, max(mn, mu - 1.6 * sd)), hi = max(cur, min(mx, mu + 1.6 * sd)), mid = 0.5 * (lo + hi), ext = 0.5 * (hi - lo) + 0.004, d = H - mid, u = abs(d) / ext; float k = max(u.x, max(u.y, u.z)); float jump = smoothstep(1.2, 4.0, k) * smoothstep(0.03, 0.16, length(d)); if (k > 1.0) H = mid + d / k;
      float sp = length(mv * uSz.xy), al = mix(0.035, 0.13, wm) * (1.0 + 0.7 * smoothstep(2.0, 24.0, sp));
      al = mix(max(al, 0.34 * jump), max(al, 0.26), near); al = max(al, fresh);       // beating wings: more of the newest frame
      // (kept in 8 bits: rounded up or down at random, so slow changes still get through)
      gl_FragColor = vec4(mix(H, cur, al) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uT, vec2(0.06711056, 0.00583715)))) - 0.5) * STEP, 1.0);
      #ifdef HDR
      gl_FragColor.a = note(huv, px, al) + (fract(52.9829189 * fract(dot(gl_FragCoord.yx + uT, vec2(0.06711056, 0.00583715)))) - 0.5) * STEP;
      #endif
    }` });
const endMat = new THREE.ShaderMaterial({ defines: {}, uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uSharp: { value: 0 }, uT: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VUV,
  fragmentShader: `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uSharp, uT; varying vec2 vUv;
    void main() {
      vec4 c4 = texture2D(tSrc, vUv); vec3 c = c4.rgb, A = texture2D(tSrc, vUv + vec2(uTexel.x, 0.0)).rgb, B = texture2D(tSrc, vUv - vec2(uTexel.x, 0.0)).rgb, G = texture2D(tSrc, vUv + vec2(0.0, uTexel.y)).rgb, H = texture2D(tSrc, vUv - vec2(0.0, uTexel.y)).rgb;
      vec3 mn = min(c, min(min(A, B), min(G, H))), mx = max(c, max(max(A, B), max(G, H))), k = -sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-3), 0.0, 1.0)) * uSharp;
      gl_FragColor = vec4(clamp((c + (A + B + G + H) * k) / (1.0 + 4.0 * k), 0.0, 1.0) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uT, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 1.0);
      #ifdef HDR
      gl_FragColor.a = c4.a;
      #endif
    }` });
// ---- HDR on the screen (hdr.js): off until you turn it on
const HDR_MATS = [blitMat, toneMat, lastMat, taaMat, endMat], hdrTone = () => { HDR_K.value = 0.85 / tone.exposure; }; hdrTone();
const hdr = !HALF_OK ? null : new Hdr(canvas, (on) => { for (const m of HDR_MATS) { if (on) m.defines.HDR = 1; else delete m.defines.HDR; m.needsUpdate = true; } taa.ok = false; if (hdrReady && game.paused) present(); }); let hdrReady = false;
let hdrLevel = HDR_LEVELS[1][0]; const hdrStops = () => { if (hdr) hdr.stops = HDR_LEVELS.find((l) => l[0] === hdrLevel)[2]; };
try { const v = localStorage.getItem('gw-hdr-level'); if (HDR_LEVELS.some((l) => l[0] === v)) hdrLevel = v; hdrStops(); if (hdr && localStorage.getItem('gw-hdr') === 'on') hdr.set(true); } catch (e) { /* storage unavailable */ }
const blitScene = new THREE.Scene(), blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const blitQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMat); blitQuad.frustumCulled = false; blitScene.add(blitQuad);
// ---- a soft glow round bright things: the picture at quarter size, only what is brighter than uTh, blurred twice
const bloomRT = [null, null], BLOOM = { th: 1.5, k: 0.35 };
const bloomMat = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, uD: { value: new THREE.Vector2() }, uTh: { value: 1.5 }, uPass: { value: 0 } }, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tSrc; uniform vec2 uD; uniform float uTh, uPass; varying vec2 vUv;
    void main(){ vec3 c = vec3(0.0);
      if (uPass < 0.5) {
        for (int i = 0; i < 4; i++) { vec3 s = min(texture2D(tSrc, vUv + uD * vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0)).rgb, 6.0); float l = max(s.r, max(s.g, s.b)); c += s * max(l - uTh, 0.0) / max(l, 0.001) * 0.25; }
      } else c = texture2D(tSrc, vUv).rgb * 0.227 + (texture2D(tSrc, vUv + uD * 1.385).rgb + texture2D(tSrc, vUv - uD * 1.385).rgb) * 0.316 + (texture2D(tSrc, vUv + uD * 3.231).rgb + texture2D(tSrc, vUv - uD * 3.231).rgb) * 0.0703;
      gl_FragColor = vec4(c, 1.0); }`,
});
let marks = null, movers = null; let preRender = null, landShade = null, castShade = null, bounce = null, deep = null; const finish = new Finish(POST, HALF_OK), lens = HALF_OK ? new Lens(isMobile, !SPLIT) : null; finish.lens = lens;
// the shutter and the lens (lens.js) over the picture `tex` of w × h: gives back what to go on with
function throughLens(tex, w, h) {
  if (!lens || !(show3D.blur || show3D.soft) || !finish._ready(renderer, 'lens', [lens.mat])) return tex;
  const t = lens.run(renderer, tex, w, h, sceneRT.depthTexture, camera, show3D, flock, halfSpanOf(flock.spec), sky.night || 0, game.paused, movers && movers.out.value); if (t === tex) return tex;
  const m = blitQuad.material; blitQuad.material = lens.mat; renderer.setRenderTarget(t); renderer.render(blitScene, blitCam); renderer.setRenderTarget(null); blitQuad.material = m; return t.texture;
}
function present() {
  renderer.info.reset();
  const c = renderer.domElement;
  const w = Math.max(16, Math.round(c.width * renderScale)), h = Math.max(16, Math.round(c.height * renderScale));
  if (!sceneRT || sceneRT.width !== w || sceneRT.height !== h) {
    if (sceneRT) sceneRT.dispose();
    sceneRT = new THREE.WebGLRenderTarget(w, h, { type: HALF_OK ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: true, samples: SAMPLES, ...(EL11 ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : {}) });   // (built-in graphics: two samples; the difference is hard to see, the time is not)
    if (HALF_OK) { sceneRT.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type); sceneRT.depthTexture.format = THREE.DepthStencilFormat; }
    sceneRT.texture.minFilter = sceneRT.texture.magFilter = THREE.LinearFilter; sceneRT.texture.generateMipmaps = false;
  }
  if (landShade) landShade.update(renderer, show3D.shade, sky.sunK); if (bounce) bounce.update(renderer, show3D.bounce);
  if (deep) { deep.update(renderer, camera, w, h, show3D.deep, fx.caps, flock.anchor.pos); fx.deep = deep.on; } if (castShade) castShade.update(renderer, camera, show3D.shade, sky.sunK);
  if (preRender && show3D.shade) preRender(); else if (preRender) { uniforms.uShadowOn.value = 0; const q = wonders || lapland; if (q && q.shAt) q.shAt.x = 1e9; }    // city: sun shadows, glass reflections
  if (waves && lakes.length) waves.update(renderer, uniforms.uTime.value, true);
  BIRD_PX.value = 2 / (camera.projectionMatrix.elements[5] * h); renderer.setRenderTarget(sceneRT);
  let jx = 0, jy = 0;
  if (TAA) {      // a different sixteenth of a pixel each frame
    camera.updateMatrixWorld(); taa.n = (taa.n + 1) % 16; jx = HAL(taa.n + 1, 2) - 0.5; jy = HAL(taa.n + 1, 3) - 0.5; taa.P.copy(camera.projectionMatrix); taa.PI.copy(camera.projectionMatrixInverse);
    camera.projectionMatrix.elements[8] -= 2 * jx / w; camera.projectionMatrix.elements[9] -= 2 * jy / h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); taa.inv.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); if (uniforms.uFr) uniforms.uFr.value = taa.n * 5.588;
  }
  renderer.render(scene, camera);
  if (TAA) { camera.projectionMatrix.copy(taa.P); camera.projectionMatrixInverse.copy(taa.PI); }
  if (movers && (TAA || show3D.blur)) movers.run(renderer, sceneRT.depthTexture, TAA ? taa.inv : movers.m.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse), w, h, camera, flock);
  renderer.setRenderTarget(null);
  const keep = { ...renderer.info.render };
  const glow = HALF_OK && !FAST && !isMobile && BLOOM.k > 0;
  if (glow) {
    const bw = Math.max(8, w >> 2), bh = Math.max(8, h >> 2);
    if (!bloomRT[0] || bloomRT[0].width !== bw || bloomRT[0].height !== bh) for (const i of [0, 1]) { if (bloomRT[i]) bloomRT[i].dispose(); bloomRT[i] = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType, depthBuffer: false }); bloomRT[i].texture.generateMipmaps = false; }
    const U = bloomMat.uniforms; blitQuad.material = bloomMat;
    const pass = (src, dst, x, y, p) => { U.tSrc.value = src; U.uD.value.set(x, y); U.uPass.value = p; renderer.setRenderTarget(dst); renderer.render(blitScene, blitCam); };
    U.uTh.value = BLOOM.th; pass(sceneRT.texture, bloomRT[0], 1 / w, 1 / h, 0);
    for (const r of [1.0, 2.4]) { pass(bloomRT[0].texture, bloomRT[1], r / bw, 0, 1); pass(bloomRT[1].texture, bloomRT[0], 0, r / bh, 1); }
    blitQuad.material = blitMat; renderer.setRenderTarget(null); blitMat.uniforms.tBloom.value = bloomRT[0].texture;
  }
  if (hdr && hdr.on) hdrRange(HDR_T.value, sky.night || 0); if (HALF_OK) finish.run(renderer, sceneRT, camera, show3D, sky.mood, uniforms.uSunColor.value, uniforms.uSunDir.value); blitQuad.material = blitMat;
  blitMat.uniforms.uBloom.value = glow ? BLOOM.k : 0; blitMat.uniforms.uT.value = (blitMat.uniforms.uT.value + 5.588) % 64;
  blitMat.uniforms.tSrc.value = SPLIT ? sceneRT.texture : throughLens(sceneRT.texture, w, h);
  blitMat.uniforms.uTexel.value.set(1 / w, 1 / h);
  // gentle: only enough to undo the softness of scaling up (strong sharpening made photos and
  // foliage look grainy); none at full resolution
  blitMat.uniforms.uSharp.value = SHARPEN * (renderScale > 0.95 ? 0 : 0.12 + (1 - renderScale) * 0.3);
  if (SPLIT) {
    if (!toneRT || toneRT.width !== w || toneRT.height !== h) { if (toneRT) toneRT.dispose(); toneRT = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); toneRT.texture.generateMipmaps = false; }
    const T = toneMat.uniforms, L = lastMat.uniforms, B = blitMat.uniforms; T.tSrc.value = sceneRT.texture; T.tBloom.value = B.tBloom.value; T.uBloom.value = B.uBloom.value;
    blitQuad.material = toneMat; renderer.setRenderTarget(toneRT); renderer.render(blitScene, blitCam); renderer.setRenderTarget(null);
    L.tSrc.value = toneRT.texture; L.uTexel.value.copy(B.uTexel.value); L.uSharp.value = B.uSharp.value; L.uT.value = B.uT.value; blitQuad.material = lastMat;
    if (TAA) {
      const HW = Math.round(c.width * Math.max(HIST, renderScale)), HH = Math.round(c.height * Math.max(HIST, renderScale));
      if (!histRT[0] || histRT[0].width !== HW || histRT[0].height !== HH) { for (const i of [0, 1]) { if (histRT[i]) histRT[i].dispose(); histRT[i] = new THREE.WebGLRenderTarget(HW, HH, { type: H8 ? THREE.UnsignedByteType : THREE.HalfFloatType, depthBuffer: false }); histRT[i].texture.generateMipmaps = false; } taa.ok = false; }
      const U = taaMat.uniforms, src = histRT[taa.i], dst = histRT[taa.i ^= 1]; if (camera.position.distanceTo(taa.cam) > 40) taa.ok = false;
      U.tCur.value = toneRT.texture; U.tDepth.value = sceneRT.depthTexture; U.tHist.value = src.texture; U.uSz.value.set(w, h, 1 / w, 1 / h); U.uHs.value.set(HW, HH, 1 / HW, 1 / HH); U.uJ.value.set(jx / w, jy / h); U.uPrev.value.copy(taa.vp); U.uInv.value.copy(taa.inv); U.uCam.value.copy(camera.position); 
      U.tMove.value = movers.out.value; U.tWas.value = movers.was.value;
      U.uOk.value = taa.ok ? 1 : 0; U.uT.value = B.uT.value;
      blitQuad.material = taaMat; renderer.setRenderTarget(dst); renderer.render(blitScene, blitCam); renderer.setRenderTarget(null);
      taa.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); taa.cam.copy(camera.position); taa.ok = true;
      const E = endMat.uniforms; E.tSrc.value = throughLens(dst.texture, HW, HH); E.uTexel.value.set(1 / HW, 1 / HH); E.uSharp.value = 0.11 * SHARPEN; E.uT.value = B.uT.value; blitQuad.material = endMat;
    }
  }
  renderer.render(blitScene, blitCam); blitQuad.material = blitMat;
  if (marks) marks.draw(camera, sceneRT, flock, game.mode === 'fly' && !ending.on);
  if (sky.fall) sky.fall.draw(camera, sceneRT, flock);          // snow and rain on top, sharp, whatever size the picture under it has
  if (hdr) hdr.show();                                      // onto an HDR screen, past white (hdr.js)
  Object.assign(renderer.info.render, keep);                // stats show the scene, not the upscale pass
}
applyPixelRatio();
// which graphics chip the browser draws with, shown in the stats ([F]); a software renderer means
// the browser isn't using the graphics card at all
const GPU_NAME = (() => {
  try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (e) { return '?'; }
})();
const GPU_SHORT = GPU_NAME.replace(/^ANGLE \((.*)\)$/, '$1').replace(/Direct3D\S*.*$/, '').replace(/,\s*$/, '').replace(/\(0x[0-9A-Fa-f]+\)/g, '').trim().slice(0, 60);
const GPU_SOFTWARE = /swiftshader|llvmpipe|basic render|software/i.test(GPU_NAME);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 5, 7500);

const sunDir = new THREE.Vector3(...SUN).normalize();
const uniforms = {
  uNoiseTex: { value: makeNoiseTexture(THREE) },   // shared random texture for cheap noise in the ground, lake and cloud shaders
  uSunDir: { value: sunDir },
  uSunColor: { value: new THREE.Vector3(3.3, 3.0, 2.6) },
  uSkyColor: { value: new THREE.Vector3(0.3, 0.38, 0.52) },
  uHaze: { value: new THREE.Vector3(0.46, 0.57, 0.72) },
  uFogDensity: { value: 0.0001 }, uDamp: { value: 0 }, uBirdWx: BIRD_WX,
  uTime: { value: 0 },
  uCloudWind: { value: new THREE.Vector2(5, -9) },
  uCloudCover: { value: 0.3 }, uCloudBase: { value: 1700 }, uWake: { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, -99, 0)) }, uWakeOn: { value: 0 },
  // set by the sky each frame: light on the aerial photo, night, season mix, wet ground, lightning
  uPhotoLight: { value: new THREE.Vector3(2.05, 2.05, 2.05) },
  uNight: { value: 0 },
  uSeason: { value: new THREE.Vector4(0, 0, 0, 0) },
  uWet: { value: 0 },
  uSnowLine: { value: -1e5 },   // fresh snow only settles above this height (sky.js sets it per season)
  uFlash: { value: 0 },
  // river flow field (direction, steepness, river mask) for the animated rivers
  uRiver: { value: null }, uHasRiver: { value: 0 },
  u3DRiver: { value: 0 },        // 1 while the 3D river surface draws the flowing water
  // sun shadows (city maps): the depth map, world -> shadow-map matrix, on/off, texel size
  // the mountains' own shadow over the whole map (lightfx.js), and how many steps a lake looks for the hills it mirrors
  uLandTex: { value: null }, uLandRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uLandOn: { value: 0 }, uMirror: { value: 0 },
  // light thrown back by the land (bounce.js)
  uBncTex: { value: null }, uBncRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uBncOn: { value: 0 },
  uShadowMap: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowTexel: { value: 1 / 2048 },
  // the flying area's cloud wall (maps with a corridor): fog amount per 25 m cell, its rectangle, on/off
  uWallTex: { value: null }, uWallRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uWallOn: { value: 0 }, uGold: { value: new THREE.Vector3() }, uRose: { value: new THREE.Vector3() }, uRoseD: { value: new THREE.Vector4(0, 0, 1, 0) }, uMistTex: { value: null }, uMistRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uMistOn: { value: 0 },
  // a forest canopy's shade on the ground under it (Canyon of Wonders): cover and canopy base per cell, its rectangle, on/off
  uCanopy: { value: null }, uCanopyRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uCanopyOn: { value: 0 },
};
// (Lapland: the aurora, lamp light on the snow, how far the standing forest reaches)
if (FEATURES.lapland) Object.assign(uniforms, northUniforms(), { uTreeFar: { value: FAST ? 1250 : ULTRA ? 2600 : 1700 }, uMSAA: { value: SAMPLES ? 1 : 0 }, uFr: { value: 0 }, uTAA: { value: TAA ? 1 : 0 } });
{ const w = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); w.needsUpdate = true; uniforms.uShadowMap.value = w; uniforms.uCanopy.value = w; uniforms.uBncTex.value = w; }
// the cloud wall round a map's flying area: distance from the route on a 25 m grid (route drawn in,
// then two chamfer passes), turned into how much cloud: none inside, thickening over the last
// ~150 m before the edge and solid ~400 m beyond it
if (CORRIDOR && ROUTE) {
  const C = 25, x0 = MAPB.x0, z0 = MAPB.z1, W = Math.ceil((MAPB.x1 - MAPB.x0) / C), H = Math.ceil((MAPB.z0 - MAPB.z1) / C);
  const D = new Float32Array(W * H).fill(1e9);
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const [ax, az] = ROUTE[i], [bx, bz] = ROUTE[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / (C * 0.5));
    for (let k = 0; k <= n; k++) {
      const c = Math.round((ax + (bx - ax) * k / n - x0) / C), r = Math.round((az + (bz - az) * k / n - z0) / C);
      if (c >= 0 && r >= 0 && c < W && r < H) D[r * W + c] = 0;
    }
  }
  const a1 = C, a2 = C * Math.SQRT2;
  for (let r = 1; r < H; r++) for (let c = 1; c < W - 1; c++) { const k = r * W + c; D[k] = Math.min(D[k], D[k - 1] + a1, D[k - W] + a1, D[k - W - 1] + a2, D[k - W + 1] + a2); }
  for (let r = H - 2; r >= 0; r--) for (let c = W - 2; c >= 1; c--) { const k = r * W + c; D[k] = Math.min(D[k], D[k + 1] + a1, D[k + W] + a1, D[k + W + 1] + a2, D[k + W - 1] + a2); }
  const px = new Uint8Array(W * H);
  for (let k = 0; k < px.length; k++) { const t = Math.min(1, Math.max(0, (D[k] - (CORRIDOR - 150)) / 550)); px[k] = Math.round(t * t * (3 - 2 * t) * 255); }
  const tex = new THREE.DataTexture(px, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  uniforms.uWallTex.value = tex; uniforms.uWallRect.value.set(x0, z0, W * C, H * C); uniforms.uWallOn.value = 1;
}
// free-roam maps (no corridor): the haze thickens over the last ~650 m before the map's edge, so the
// ground fades out into the weather instead of stopping
else if (EDGE_FOG) {
  const C = 25, x0 = MAPB.x0, z0 = MAPB.z1, W = Math.ceil((MAPB.x1 - MAPB.x0) / C), H = Math.ceil((MAPB.z0 - MAPB.z1) / C);
  const px = new Uint8Array(W * H);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const d = Math.min(c, r, W - 1 - c, H - 1 - r) * C;
    const t = Math.min(1, Math.max(0, (650 - d) / 520));
    px[r * W + c] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  const tex = new THREE.DataTexture(px, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  uniforms.uWallTex.value = tex; uniforms.uWallRect.value.set(x0, z0, W * C, H * C); uniforms.uWallOn.value = 1;
}
{
  const ph = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); ph.needsUpdate = true; uniforms.uRiver.value = ph;
  if (FEATURES.rivers) new THREE.TextureLoader().load('data/kander/rivers.png?v=4', (t) => {
    t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
    uniforms.uRiver.value = t; uniforms.uHasRiver.value = 1;
  });
}

// ---------------------------------------------------------------- world
// real chapter: the swisstopo aerial photo is the ground colour (2k on phones, 4k elsewhere)
// real chapter: a low-resolution overview photo covers the whole map; 1 km photo
// tiles stream in around the flock
let photoTex = null, streamTerrain = null, overviewReady = false;
if (PHOTO) {
  // (plain earth and grass until it is in; it is asked for again until it comes)
  photoTex = loadTex(PHOTO.overview, { neutral: [104, 104, 84], flipY: false, wrap: false, share: false, onLoad: () => { overviewReady = true; }, onSlow: () => { overviewReady = true; } }); // the shaders linearise it themselves
  photoTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // the overview photo is sampled by every pixel of ground and lake: swap in a block-compressed
  // copy (8x less memory traffic) once it is ready
  if (PHOTO_FMT && COMP && !FEATURES.lapland) {
    fetchBlob(PHOTO.overview).then(async (blob) => {
      const probe = await createImageBitmap(blob), w = probe.width & ~3, h = probe.height & ~3; probe.close();
      const t = await compressBitmap(await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }));
      Object.assign(t, { colorSpace: THREE.NoColorSpace, anisotropy: photoTex.anisotropy, wrapS: photoTex.wrapS, wrapT: photoTex.wrapT });
      const old = photoTex;
      scene.traverse((o) => { const u = o.material && o.material.uniforms; if (u) for (const k in u) if (u[k] && u[k].value === old) u[k].value = t; });
      photoTex = t; old.dispose();
    }).catch(() => { /* keep the plain photo */ });
  }
}
if (globalThis.__gwProgress) globalThis.__gwProgress(0.55);
const built = PHOTO
  ? buildTiledTerrain(uniforms, { compress: !!PHOTO_FMT && COMP, fast: FAST, lite: INTEGRATED && !ULTRA, spacing: isMobile ? 10 : 8, overviewTex: photoTex, nearRoute, detailUrl: PHOTO.tileUrl, hiBase: PHOTO.hiBase, hiUrl: PHOTO.hiUrl, packUrl: PHOTO.packUrl, ultraBase: PHOTO.ultraBase, ultraUrl: PHOTO.ultraUrl, detailTex: 'data/wonders/textures/detail_2k.jpg', canopy: !!FEATURES.wonders, isMobile, phonePlus: PHONE_PLUS && !(navigator.connection && navigator.connection.saveData), prefetch: !!PHOTO.prefetch })
  : buildTerrain(uniforms, { spacing: isMobile ? 12 : 9 });
if (globalThis.__gwProgress) globalThis.__gwProgress(0.7);
const { mesh: terrain, heightTex } = built;
streamTerrain = built.stream || null;
// live 10-25 cm photos near you (switched off in imagery-live.js: the game is fully offline)
const live = new LiveImagery(built.makePatch ? built : null, { disabled: isMobile || FAST || !FEATURES.live });
live.ready.then((ok) => { if (ok) setTimeout(() => toast('Live 10 cm aerial photos on'), 1500); });
// which part of the scene each top-level object belongs to (for the benchmark, [K] in flight)
const layerOf = new Map();
const markLayer = (name) => { for (const o of scene.children) if (!layerOf.has(o)) layerOf.set(o, name); };
markLayer('sky and other');
terrain.userData.mapLayer = true; scene.add(terrain); markLayer('ground');
const waves = HALF_OK && !(isMobile && !PHONE_PLUS && FAST && !EL11) ? new Waves(isMobile ? 128 : 256) : null, lakes = [], rings_ = { i: 0 };      // (waves.js)
for (const w of WATERS) { const wm = buildWater(uniforms, heightTex, photoTex, w, !!built.gridRowsFromNorth, waves, waves && !FEATURES.wonders && CHAPTER !== 'lapland' ? groundTex(isMobile ? 2 : 4) : null); wm.userData.mapLayer = true; scene.add(wm); lakes.push(wm); }
if (PHOTO && PHOTO.hiBase && !FEATURES.wonders && CHAPTER !== 'lapland' && WATERS.length) mirrorLand(heightTex, PHOTO.hiBase.replace('tiles_hi/', 'wood.webp'), (t) => { for (const m of lakes) m.userData.mirror(t); });
// (the 3D city reads the same water mask, to cut its own frozen water away)
Object.assign(uniforms, {
  uWaterTex: { value: heightTex },
  uWaterMin: { value: built.gridRowsFromNorth ? new THREE.Vector2(MAPB.x0, MAPB.z1) : new THREE.Vector2(MAPB.x0, MAPB.z0) },
  uWaterSize: { value: built.gridRowsFromNorth ? new THREE.Vector2(MAPB.x1 - MAPB.x0, MAPB.z0 - MAPB.z1) : new THREE.Vector2(MAPB.x1 - MAPB.x0, -(MAPB.z0 - MAPB.z1)) },
  uWaterCut: { value: WATERS.length ? WATERS[0].level + 2.0 : 0 },
});
markLayer('lakes');
// bird species: ?bird=… in the address, else the viewer's last choice, else the eagle
let savedBird = null;
try { savedBird = localStorage.getItem('gw-bird'); } catch (e) { /* storage unavailable */ }
const birdChoice = [params.get('bird'), savedBird, DEFAULT_SPECIES].find((b) => b && SPECIES[b]);
// the player's flight-speed setting (Settings > World), before the flock first moves
try { const sp = +localStorage.getItem('gw-speed'); if (sp) Flock.cruise = sp; } catch (e) { /* storage unavailable */ }
let sizeT = 0;
if (globalThis.__gwProgress) globalThis.__gwProgress(0.72);
const flock = new Flock(scene, uniforms, birdChoice);
markLayer('birds');
flock.camera = camera; // lets lone birds join when they line up with the flock on screen
const fx = new Effects(scene, uniforms);
markLayer('effects');
if (globalThis.__gwProgress) globalThis.__gwProgress(0.74);
const sky = new Sky(scene, uniforms, renderer, SUN, makeRng(77)); sky.exposure = tone.exposure;
sky.fall = new Precip(renderer, uniforms, { phone: isMobile, plus: PHONE_PLUS });
markLayer('sky and other');
let savedSeason = null;
try { savedSeason = localStorage.getItem('gw-season'); } catch (e) { /* storage unavailable */ }
sky.setSeason(CHAPTER === 'normandy' ? 'summer' : CHAPTER === 'lapland' ? 'winter' : [params.get('season'), savedSeason, 'summer'].find((v) => v && SEASONS.includes(v)));   // Normandy is always June 1944
let savedWx = null;
// Normandy keeps its own weather and time of day (default: a stormy night, light rain, lightning)
// (so does the Canyon of Wonders: a clear early morning)
const OWN_SKY = CHAPTER === 'normandy' || CHAPTER === 'wonders' || CHAPTER === 'lapland';
const SKY_TAG = CHAPTER === 'wonders' ? 'wonders2' : CHAPTER;      // (2: choices saved before it moved to a clear morning are left behind)
const WX_KEY = OWN_SKY ? 'gw-weather-' + SKY_TAG : 'gw-weather', TIME_KEY = OWN_SKY ? 'gw-time-' + SKY_TAG : 'gw-time';
try { savedWx = localStorage.getItem(WX_KEY); } catch (e) { /* storage unavailable */ }
// Utah Beach always opens as it was that night: dark, with the storm still blowing. (The menu can change it for the visit.)
if (CHAPTER === 'normandy') savedWx = 'storm';
sky.setWeatherMode([params.get('weather'), savedWx, CHAPTER === 'wonders' || CHAPTER === 'lapland' ? 'clear' : 'auto'].find((v) => v && v in WEATHER_OPTS && !(CHAPTER === 'normandy' && v === 'snow')), true);
let savedTime = null;
try { if (CHAPTER !== 'normandy') savedTime = localStorage.getItem(TIME_KEY); } catch (e) { /* storage unavailable */ }
sky.setTime([params.get('tod'), savedTime, CHAPTER === 'normandy' ? 'night' : CHAPTER === 'wonders' ? 'morning' : 'cycle'].find((v) => v && v in TIMES));
if (params.get('time')) sky.tod = ((+params.get('time') - 6) / 24 + 1) % 1; // ?time=19.5 -> 19:30
uniforms.uSeason.value.set(sky.season === 'autumn' ? 1 : 0, sky.season === 'winter' ? 1 : 0, sky.season === 'spring' ? 1 : 0, 0);
if (globalThis.__gwProgress) globalThis.__gwProgress(0.76);
const living = FEATURES.living ? new Living(scene, uniforms, groundAt, makeRng(5)) : null;
if (living) living.load();
markLayer('traffic and villages');
if (globalThis.__gwProgress) globalThis.__gwProgress(0.78);
const boats = FEATURES.boats ? new Boats(scene, uniforms, makeRng(11)) : null;
markLayer('boats');
const buildings = FEATURES.buildings ? new Buildings(scene, uniforms, groundAt, { isMobile }) : null;
if (buildings && terrain.chunkUniforms) buildings.photoOf = (x, z) => terrain.chunkUniforms(Math.floor((x - MAPB.x0) / 1000) * 1000 + MAPB.x0 + 500, Math.floor((z - MAPB.z1) / 1000) * 1000 + MAPB.z1 + 500);
const landmarks = null;
// a map with a flying area: the bank of cloud round its edge
if (CLOUD_WALL) buildCloudWall(scene, uniforms, CLOUD_WALL, groundAt);
markLayer('buildings');
// 3D trees on the photo's tree crowns, found as each sharp photo tile streams in (desktop)
// the bocage's hedgerows (maps that have them traced)
const hedges = FEATURES.hedges && PHOTO ? new Hedges(scene, uniforms, groundAt, PHOTO.hedgesUrl, isMobile ? { near: PHONE_PLUS ? 130 : 0, thick: 22 } : FAST ? { near: 200, thick: 32 } : {}) : null;
const defences = FEATURES.defences && PHOTO ? new Defences(scene, uniforms, groundAt, PHOTO.defencesUrl) : null;
// Normandy 1944: towns and ruins, churches, Bailey bridges, vehicles, the fleet and landing craft
const ww2 = FEATURES.ww2 && PHOTO ? new WW2(scene, uniforms, groundAt, PHOTO.sceneUrl, WATERS[0].level) : null;
if (ww2 && AT) ww2.route = { AT, L: ROUTE_LENGTH, waterMask };
// the air war over the beachhead: transports and paratroopers, bombers and flak, fighters, balloons, gliders
const air44 = FEATURES.air44 && PHOTO ? new Air44(scene, uniforms, groundAt, { sceneUrl: PHOTO.sceneUrl, defencesUrl: PHOTO.defencesUrl, hedges, seaLevel: WATERS[0].level, waterMask }) : null;
if (air44) window.__air44 = air44;   // (test hook)
if (FEATURES.wonders) { const li = document.getElementById('help-testing'); if (li) li.innerHTML = '<b>Summon</b> Shift+1 scout ships · Shift+2 cruiser · Shift+3 the Ark · Shift+4 Archaeopteryx · Shift+5 pterodactyls · Shift+6 fly through the Ark · Shift+7 lightning storm · G meteor shower · Shift+J jump to near the end of the map</li><li><b>Look out for</b> herds at the lakes · Tyrannosaurus on open ground · meteorites far off, and a great one near the end · nests on the finger mountains (hide in cloud or canyon if a parent hunts you) · the slipstream behind a pterodactyl, which carries you faster'; }
if (air44) { const li = document.getElementById('help-testing'); if (li) li.innerHTML = '<b>Call aircraft</b> Shift+1 C-47s towing gliders · Shift+2 paratroop drop · Shift+3 fighters · Shift+4 bombers · Shift+5 a German jet · Shift+J jump to near the end of the map · K benchmark'; }
// the battle's fire, smoke and sound (Normandy): naval gunfire and shell bursts, burning wrecks
const sound44 = FEATURES.fx44 ? new Sound44(isMobile) : null;
const fx44 = FEATURES.fx44 && PHOTO ? new Fx44(scene, uniforms, groundAt, { sceneUrl: PHOTO.sceneUrl, seaLevel: WATERS[0].level, sound: sound44, waterMask, waterLevelAt }) : null;
if (fx44) window.__fx44 = fx44;   // (test hook)
if (ww2) window.__ww2 = ww2;
// Canyon of Wonders: pillars, floating mesas, Heaven's Gate, giant sequoias, cloud sea, gorge glow
if (FEATURES.wonders) Object.assign(uniforms, { uGlowK: { value: 0.2 }, uTrail: { value: Array.from({ length: 14 }, () => new THREE.Vector4(0, -1e6, 0, -1e3)) }, uMSAA: { value: SAMPLES ? 1 : 0 }, uFr: { value: 0 }, uTAA: { value: TAA ? 1 : 0 }, uBolt: { value: new THREE.Vector4(0, 0, 0, 0) }, uStorm: { value: 0 }, uGateG: { value: new THREE.Vector4(0, 0, 0, 0) } });
const wonders = FEATURES.wonders ? new Wonders(scene, uniforms, `data/${CHAPTER}/`, renderer, await loadShapes(`data/${CHAPTER}/`).catch(() => null)) : null;
if (wonders) { window.__wonders = wonders; wonders.photo = { tex: photoTex, rect: new THREE.Vector4(PHOTO.x0, PHOTO.z0, PHOTO.w, PHOTO.h) }; if (!isMobile && !SOFTWARE_GPU) preRender = () => wonders.shadows(renderer, camera, uniforms); wonders.finish(uniforms); }
// Lapland: the snowy forest, the frozen fall, the Christmas village and everyone in it
const lapland = FEATURES.lapland ? new Lapland(scene, uniforms, `data/${CHAPTER}/`, renderer, await loadLapland(`data/${CHAPTER}/`)) : null;
if (lapland) { window.__lapland = lapland; window.__gh = groundAt; if (!isMobile && !SOFTWARE_GPU) preRender = () => lapland.shadows(renderer, camera, uniforms); }
if (lapland) { const li = document.getElementById('help-testing'); if (li) li.innerHTML = '<b>Call</b> Shift+1 the sleigh · Shift+2 a reindeer herd · Shift+3 fireworks · Shift+4 northern lights at their strongest · Shift+5 snowfall on and off · G shooting stars · Shift+J jump to near the end of the map</li><li><b>Look out for</b> the frozen waterfall in the gorge · husky teams on the lake · the steam train along the shore · the ice castle on the spit · fireworks when you arrive'; }
if (ww2 && fx44) ww2.onShips = (list) => fx44.addShips(list);
if (ww2 && fx44) { fx44.onImpact = (x, z, big) => ww2.hitAt(x, z, big); fx44.pickTarget = (F, cam, safe) => ww2.nearTarget(F, cam, safe); ww2.onDestroyed = (T) => fx44.destroyed(T); }
if (ww2 && fx44) ww2.onBeached = (list) => { for (const [x, y, z] of list) fx44.addFire(x, y, z, 2.5); };
const battle44 = ww2 && fx44 ? new Battle44(scene, groundAt, { waterMask, fx: fx44, air: air44, sound: sound44, mat: ww2.mat, defencesUrl: PHOTO.defencesUrl, seaLevel: WATERS[0].level }) : null;
if (battle44) window.__battle44 = battle44;
const ground44 = ww2 && fx44 ? new Ground44(scene, uniforms, groundAt, { mat: ww2.mat, fx: fx44, defencesUrl: PHOTO.defencesUrl }) : null;
if (sound44) {
  fetch(PHOTO.defencesUrl).then((r) => r.json()).then((d) => { sound44.beach = d.wall; }).catch(() => {});
  if (air44) air44.onEvent = (k, p) => { if (k === 'bombs') { if (fx44) fx44.dropBombs(p.p, p.v, p.n || 6); } else if (k === 'flak') sound44.crack(p.x, p.y, p.z); else if (k === 'mg') sound44.burst(p.x, p.y, p.z); else if (k === 'lightflak') { sound44.burst(p.x, p.y, p.z, 8, 6); if (fx44) fx44.flash(p.x, p.y, p.z, 5); } else if (k === 'jettrail') { if (fx44) fx44.jetTrail(p.x, p.y, p.z); } else if (k === 'rare') toast(`Look! ${p}`); else if (k === 'rifle') { if (fx44) fx44.muzzle(p.x, p.y, p.z); if (p.near && Math.random() < 0.5) sound44.burst(p.x, p.y, p.z, 1 + Math.floor(Math.random() * 3), 5); } };
}
const trees = FEATURES.trees && built.tileBlob && !(isMobile && wonders) ? new Trees(scene, uniforms, groundAt, { phone: isMobile, plus: PHONE_PLUS, crowns: !wonders && PHOTO.hiBase ? PHOTO.hiBase.replace('tiles_hi/', 'crowns/') : null, hiBase: isMobile ? null : PHOTO.hiBase, hiUrl: PHOTO.hiUrl, tileBlob: built.tileBlob, flora: wonders && wonders.flora }) : null;
// Canyon of Wonders: its own groves and grass on the canyon slopes, and no trees standing in the rivers or under the sequoias
if (wonders) { wonders.lakes = new Lakes(scene, uniforms); wonders.glades = rexSites(wonders.lakes); if (wonders.gate) sky.noonAz = Math.atan2(wonders.gate.fx, wonders.gate.fz) + (0.25 - 0.007) * Math.PI * 1.6; }     // the morning sun stands in Heaven's Gate as you fly toward it
if (trees && wonders) { trees.extra = (k) => wonders.treeExtra(k); trees.reject = (x, z) => wonders.treeReject(x, z); }
// how far out the 3D trees are drawn (Settings > Graphics), in metres
markLayer('trees');
// how far out the 3D buildings reach (they dissolve in at the edge), like the trees
let bldgDist = isMobile ? 1300 : FAST ? 1200 : 2400;
try { const b = +localStorage.getItem('gw-bldgdist'); if (b >= 400 && b <= 4000) bldgDist = b; } catch (e) { /* storage unavailable */ }
let ownTrees = false, treeDist = PHONE_PLUS ? 1400 : isMobile ? 1100 : FAST ? 1600 : ULTRA ? 3000 : 2300;   // how far the wood stands up from the ground (farwood.js), unless the player set it
try { const v = +localStorage.getItem('gw-treedist'); if (v >= 300 && v <= 3000) { treeDist = v; ownTrees = true; } } catch (e) { /* storage unavailable */ }
// 3D river surface over the flowing rivers (desktop)
const river3d = FEATURES.rivers && built.chunkList && (!isMobile || PHONE_PLUS && waves) ? new River3D(scene, uniforms, built, groundAt, waves, PHOTO && PHOTO.hiBase ? PHOTO.hiBase.replace('tiles_hi/', 'river/') : null) : null;
markLayer('rivers');
const falls = FEATURES.falls ? new Falls(scene, uniforms, isMobile) : null;
markLayer('waterfalls');
const clouds = new Clouds(scene, uniforms, makeRng(23));
markLayer('clouds');
const radar = new Radar(document.getElementById('radar'));
// balloons to knock, air traffic now and then, and predators on their hunting grounds
const readStore = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const balloons = new Balloons(scene, makeRng(31));
// (the Canyon of Wonders has spaceships and ancient flyers instead of aircraft)
const visitors = FEATURES.wonders ? new Visitors(scene, uniforms, `data/${CHAPTER}/`, 4100 + Math.floor(Math.random() * 1000), (p, m) => wonders && wonders.pushOut(p, m)) : null;
if (visitors && wonders) visitors.clear = (x, y, z, R) => wonders.feats.some((f) => f.R > 60 && Math.hypot(f.x - x, f.z - z) < f.R + R * 0.8 && y + 160 > (f.kind === 'float' ? f.tip : -1e9) && y - 140 < f.top);
const aircraft = visitors || new Aircraft(scene, makeRng(41));
const predators = new Predators(flock, makeRng(53));
const feathers = new FeatherPuff(scene);
markLayer('balloons, aircraft');
// 1944: no hot-air balloons or modern air traffic over Normandy (its own aircraft come later)
const PERIOD = CHAPTER === 'normandy';
const NO_BALLOONS = PERIOD || !!visitors || !!lapland;              // none over Normandy in 1944, none in the Canyon of Wonders
balloons.enabled = !NO_BALLOONS && readStore('gw-balloons', 'on') !== 'off';
aircraft.enabled = !PERIOD && !lapland && readStore('gw-air', 'on') !== 'off';
predators.level = readStore('gw-pred', 'rare');
predators.setup(flock.speciesName);
let village = null; const sndFwd = new THREE.Vector3();

// ---------------------------------------------------------------- audio (wind bed + small cues)
let settings = null, player = null;
const audio = { ctx: null, muted: false };
// volumes (Settings > Audio), remembered between visits
// the recommended mix: the music leads, everything else sits under it (Settings > Audio can always go back to this)
const MIX = { master: 0.8, music: 1, birds: 0.75, amb: 0.7, fx: 0.8, tunes: 0.6 }, vol = { ...MIX };
try { Object.assign(vol, JSON.parse(localStorage.getItem('gw-mix') || '{}')); audio.muted = localStorage.getItem('gw-muted') === '1'; } catch (e) { /* storage unavailable */ }
// how it goes out (Settings > Audio > Surround): on a phone plain stereo until the player says there are headphones
let spaceMode = isMobile ? 'stereo' : 'cinema'; { const v = readStore('gw-space', ''); if (MODES.includes(v)) spaceMode = v; }
function setSpace(m) {
  if (m === 'five') { let c = audio.ctx, own = null; try { if (!c) c = own = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no sound here */ } const ok = roomFor51(c); if (own) own.close().catch(() => {}); if (!ok) return 'No 5.1 output found on this device. If you have one, choose 5.1 or 7.1 for it in the Windows sound settings, then reload the page.'; }
  spaceMode = m; store('gw-space', m); if (audio.space) audio.space.set(m); return '';
}
function applyVolumes() {
  if (!audio.master) return;
  audio.space.volume(audio.muted ? 0 : 0.875 * vol.master); audio.space.level(audio.fxRing, vol.fx);
  audio.birds.gain.value = vol.birds; audio.amb.gain.value = vol.amb; audio.fx.gain.value = vol.fx; audio.tunes.gain.value = vol.tunes;
  if (audio.music) { audio.music.setLevel(audio.muted ? 0 : vol.music, 0.6); if (audio.muted || !vol.music) audio.music.stop(); else audio.music.start(vol.music); }
}
function setMuted(m) { audio.muted = m; applyVolumes(); try { localStorage.setItem('gw-muted', m ? '1' : '0'); } catch (e) { /* storage unavailable */ } }
function initAudio() {
  if (audio.ctx) { audio.ctx.resume(); return; }
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });      // (a deeper sound buffer: a busy moment in the picture must never tear the music)
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < len; i++) { b = 0.985 * b + 0.15 * (Math.random() * 2 - 1); d[i] = b; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.6; bp.frequency.value = 400;
  const g = ctx.createGain(); g.gain.value = 0;
  // everything meets in space.js, which sends it to the loudspeakers, headphones or surround system; `master` is its stereo way in
  const space = new Space(ctx, spaceMode, isMobile), master = space.bed; audio.space = space; audio.fxRing = space.group();
  // the sound's health: if this computer cannot keep up, ask for less before it breaks up
  if (!(ctx instanceof (window.OfflineAudioContext || class {}))) { const care = audio.care = new Care(space, (k) => { console.info('sound: load step ' + k); space.hall(k < 1); if (sound44) sound44.strain(k); const m = k > 2 ? 'stereo' : spaceMode; if (space.mode !== m) space.set(m); }); setInterval(() => care.check(), 1000); }
  // volume channels (Settings > Audio): bird calls, nature & ambience, effects
  const birds = ctx.createGain(), amb = ctx.createGain(), fx = ctx.createGain(), tunes = ctx.createGain();       // (tunes: the bands at the homes in Lapland)
  for (const b of [birds, amb, fx, tunes]) b.connect(master);
  src.connect(bp).connect(g).connect(amb);
  // rain hiss: the same noise, high-passed
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200;
  const rg = ctx.createGain(); rg.gain.value = 0;
  src.connect(hp).connect(rg).connect(amb);
  // waterfalls: a deep, steady roar (the same noise, low-passed) that swells as you fly close
  const flp = ctx.createBiquadFilter(); flp.type = 'lowpass'; flp.frequency.value = 900;
  const fhp = ctx.createBiquadFilter(); fhp.type = 'highpass'; fhp.frequency.value = 90;
  const fg = ctx.createGain(); fg.gain.value = 0;
  src.connect(flp).connect(fhp).connect(fg).connect(amb);
  src.start();
  Object.assign(audio, { ctx, bp, g, master, rg, fg, birds, amb, fx, tunes });
  // the city maps: traffic, trams, sirens, and an echo between the towers (cityscape.js)
  if (false) {
    audio.city = null;
    audio.city.output.connect(amb);
    audio.city.fadeTo(1, 4);
  }
  // music on its own channel: the map's own score (score.js) where there is one, or quiet generative music (music.js)
  audio.music = scoreFiles ? new Score(ctx, scoreFiles, () => new Music(ctx)) : new Music(ctx);
  audio.music.output.connect(master);
  applyVolumes();
  // real recordings replace the synthesised rain and waterfall as they arrive
  loadAmbience(ctx).then(() => {
    const swap = (buf, from, to, k) => { if (!buf) return false; try { src.disconnect(from); } catch (e) { /* not connected */ } const lvl = ctx.createGain(); lvl.gain.value = k; loopSource(ctx, buf).connect(lvl).connect(to); return true; };
    // (the wind stays the synthesised rush of air past the wings: the recorded wind howled)
    swap(AMB.rain, hp, rg, 2.2);
    swap(AMB.waterfall, flp, fg, 2.4);
  });
  // the chosen bird's recording first, then the rest in the background
  loadClip(ctx, flock.speciesName).then(() => preloadAll(ctx));
}
function thunder(vol, close = false) {
  if (!audio.ctx || audio.muted) return;
  // a strike close by: a full-range recording of a near thunderclap, the crack and the roll
  const near = [1, 2, 3, 4, 5].map((i) => AMB['thunder_close' + i]).filter(Boolean);
  if (close && near.length) {
    const ctx = audio.ctx, g = ctx.createGain(); g.gain.value = 1; g.connect(audio.fx);
    playClip(ctx, near[Math.floor(Math.random() * near.length)], g, { rate: 0.96 + Math.random() * 0.08, vol: 1.15 });
    return;
  }
  // a real thunderclap: nearer ones crack, distant ones are only a low rumble
  const claps = [1, 2, 3, 4, 5, 6].map((i) => AMB['thunder' + i]).filter(Boolean);
  if (claps.length) {
    const ctx = audio.ctx, lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300 + Math.pow(vol, 1.5) * 12000;
    lp.connect(audio.fx);
    playClip(ctx, claps[Math.floor(Math.random() * claps.length)], lp, { rate: 0.9 + Math.random() * 0.15, vol: 0.25 + 0.75 * vol });
    return;
  }
  const ctx = audio.ctx, t0 = ctx.currentTime, len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < len; i++) { b = 0.995 * b + 0.05 * (Math.random() * 2 - 1); d[i] = b * (1 + 0.6 * Math.sin(i / ctx.sampleRate * 9)); }
  const src = ctx.createBufferSource(); src.buffer = buf;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(1.4 * vol, t0 + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t0 + 3.8);
  src.connect(lp).connect(g).connect(audio.fx); src.start(t0); src.stop(t0 + 4);
}
// a soft, breathy flute-like cue (a bird joining, a thermal, arriving): it swells in and out
// rather than being struck, so it never sounds like a distant church bell
function chime(freqs, vol = 0.05, dur = 1.6) {
  if (!audio.ctx || audio.muted) return;
  const ctx = audio.ctx, t0 = ctx.currentTime, len = Math.min(1.3, dur * 0.6);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; lp.Q.value = 0.4; lp.connect(audio.fx);
  freqs.forEach((f, i) => {
    const s0 = t0 + i * 0.16;
    const o = ctx.createOscillator(), g = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    vib.frequency.value = 5.2; vg.gain.value = f * 0.006; vib.connect(vg).connect(o.frequency);     // a little vibrato, like breath
    g.gain.setValueAtTime(0, s0);
    g.gain.linearRampToValueAtTime(vol * 0.8, s0 + 0.14);
    g.gain.linearRampToValueAtTime(vol * 0.55, s0 + len * 0.6);
    g.gain.linearRampToValueAtTime(0, s0 + len);
    o.connect(g).connect(lp); o.start(s0); vib.start(s0); o.stop(s0 + len + 0.05); vib.stop(s0 + len + 0.05);
  });
}
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
// phone buzz: only after the player has tapped the page (browsers block it, with a console warning, before that)
const buzz = (p) => { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); };
flock.onRecruit = (n) => {
  const S = (audio.music && audio.music.scale) || PENTA;       // notes that fit the music of the moment
  chime([S[n % S.length], S[(n + 2) % S.length] * 0.5], 0.03);
  if (audio.ctx && !audio.muted) voice.greet();
  buzz(12);
};
const inTune = (f) => (audio.music && audio.music.chord) || f;   // a chord that fits the score, or the one given
flock.onThermal = () => chime(inTune([261.63, 329.63, 392, 523.25]), 0.025, 2.6);
flock.onDraft = (name, on) => { if (on) { toast(`Caught the draft · ${name}`); chime(inTune([293.66, 392, 493.88, 587.33]), 0.03, 2.2); if (audio.music) audio.music.swell(16); } };

// ---------------------------------------------------------------- input: call point
const input = { calling: false, tx: 0, tz: 0, turn: 0, pitch: 0, boost: false };
const pointer = { id: null, type: 'mouse', sx: 0, sy: 0, x: 0, y: 0 };
const keys = new Set();
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();

canvas.addEventListener('pointerdown', (e) => {
  if (pointer.id !== null) return;
  pointer.id = e.pointerId; pointer.type = e.pointerType;
  pointer.sx = pointer.x = e.clientX; pointer.sy = pointer.y = e.clientY;
  canvas.setPointerCapture(e.pointerId);
  input.calling = true;
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && pointer.id === null) { pointer.x = e.clientX; pointer.y = e.clientY; }
  if (e.pointerId !== pointer.id) return;
  pointer.x = e.clientX; pointer.y = e.clientY;
});
const endPointer = (e) => { if (e.pointerId !== pointer.id) return; pointer.id = null; input.calling = false; };
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---- how you are playing: by touch, with keys and mouse, or with a game controller. What is on the screen follows it.
let inputMode = isMobile ? 'touch' : 'keys';
function setInput(m) { if (m === inputMode) return; inputMode = m; layControls(); if (m !== 'touch') { stick.x = stick.y = 0; altBtn = 0; boostBtn = false; } }
addEventListener('pointerdown', (e) => setInput(e.pointerType === 'touch' ? 'touch' : 'keys'), true);
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) { setInput('keys'); const near = nearPause(e.clientX, e.clientY); pauseBtn.classList.toggle('peek', near); } }, true);
addEventListener('keydown', (e) => { if (!e.isTrusted || e.key !== 'Unidentified') setInput('keys'); }, true);

// ---- what can be called across your way on this map: Q or Shift+number, the ✦ button, or X on a controller
const CALLS = lapland ? [['The sleigh', () => lapland.life.call(1, flock.anchor, uniforms.uTime.value), 'sleigh'], ['Reindeer', () => lapland.life.call(2, flock.anchor, uniforms.uTime.value)], ['Fireworks', () => lapland.life.call(3, flock.anchor, uniforms.uTime.value)], ['Northern lights', () => lapland.life.call(4, flock.anchor, uniforms.uTime.value)],
    ['Snowfall, on and off', () => { const on = sky.to === 'snow'; sky.setWeatherMode(on ? 'clear' : 'snow'); return on ? 'The snow is stopping' : 'Snow is on its way'; }], ['Helicopter', () => lapland.life.call(6, flock.anchor, uniforms.uTime.value), 'heli'], ['Shooting stars', () => { sky.meteorShower(camera); return 'Shooting stars'; }]]
  : visitors ? [['Scout ships', 'scouts'], ['Cruiser', 'cruiser'], ['The Ark', 'ark'], ['Archaeopteryx', 'archaeopteryx'], ['Pterodactyls', 'pterosaurs'], ['Fly through the Ark', 'hangar']].map(([n, id]) => [n, () => { if (!visitors.enabled) return 'Visitors are off (Settings › World)'; visitors.summon(id); return null; }, id]).concat([['Lightning storm', () => { marvels.storm(); return null; }], ['Meteor shower', () => { sky.meteorShower(camera); return 'Meteor shower'; }]])
  : air44 ? [['C-47s towing gliders', 'glider'], ['Paratroopers', 'para'], ['Fighters', 'fighters'], ['Marauder bombers', 'bombers'], ['German jet', 'secret']].map(([n, id]) => [n, () => { const q = air44.call(id); return q && id !== 'secret' ? `${n} on the way` : null; }])
  : [['Glider', 'glider'], ['Passenger aircraft', 'airliner'], ['Military jets', 'jets'], ['Helicopter', 'heli']].map(([n, id]) => [n, () => { if (!aircraft.enabled) return 'Air traffic is off (Settings › World)'; aircraft.summon(id); return `${n} on the way`; }, id]).concat([['Meteor shower', () => { sky.meteorShower(camera); return sky.night > 0.3 ? 'Meteor shower' : 'Meteor shower (you need a dark sky to see it)'; }]]);
const callsEl = document.getElementById('calls'), callBtn = document.getElementById('call-btn'); let callSel = 0;
CALLS.forEach(([n], i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.innerHTML = `<kbd>${i + 1}</kbd><span>${n}</span>`; b.addEventListener('click', () => callUp(i)); callsEl.appendChild(b); });
const callsOpen = () => !callsEl.classList.contains('hidden');
function showCalls(on) { if (on) placeCalls(callsEl); callsEl.classList.toggle('hidden', !on); callSel = 0; markCall(); }
const markCall = () => [...callsEl.children].forEach((b, i) => b.classList.toggle('sel', inputMode === 'pad' && i === callSel));
function callUp(i) { const c = CALLS[i]; if (!c || game.mode !== 'fly') return; showCalls(false); game.called = (game.called || 0) + 1; if (programme && c[2]) programme.saw(c[2]); const m = c[1](); if (m) toast(m); }
callBtn.addEventListener('click', () => { showCalls(!callsOpen()); callBtn.blur(); });
canvas.addEventListener('pointerdown', () => { if (callsOpen()) showCalls(false); });

addEventListener('keydown', (e) => {
  if (settings && settings.isOpen()) return;                 // the Settings panel has the keyboard
  const stillLoading = document.documentElement.classList.contains('gw-loading');
  if (e.code === 'KeyO' && !stillLoading && (game.mode === 'title' || game.paused)) { settings.open(); return; }
  if (e.code === 'KeyH' && !stillLoading && game.paused && !(e.target && e.target.closest && e.target.closest('input, textarea'))) { settings.open('help'); return; }
  if (game.mode === 'title' && !stillLoading && (e.code === 'Enter' || e.code === 'NumpadEnter') && !(e.target && e.target.closest && e.target.closest('button, a, summary, input'))) { startFlight(); return; }
  keys.add(e.code);
  const bound = ACTIONS.some(([a]) => controls.is(a, e.code));
  if (bound && e.code in FIXED_KEYS) return;
  if (e.code === 'KeyF') showPerf(statsEl.classList.contains('hidden'));
  if (e.code === 'KeyK' && game.mode === 'fly' && !benchBusy) { benchNow(); return; }
  if (e.code === 'KeyG' && game.mode === 'fly' && !game.paused && !e.repeat) { sky.meteorShower(camera); toast(CHAPTER === 'lapland' ? 'Shooting stars' : CHAPTER === 'wonders' || sky.night > 0.3 ? 'Meteor shower' : 'Meteor shower (you need a dark sky to see it)'); return; }
  if (e.code === 'KeyJ' && e.shiftKey && game.mode === 'fly') { jumpNearEnd(); return; }
  if (e.shiftKey && game.mode === 'fly' && !game.paused && /^Digit[1-9]$/.test(e.code) && CALLS[+e.code.slice(5) - 1]) { e.preventDefault(); callUp(+e.code.slice(5) - 1); return; }
  if (e.code === 'KeyQ' && game.mode === 'fly' && !game.paused && !bound) { showCalls(!callsOpen()); return; }
  if (callsOpen()) { if (e.code === 'Escape') { showCalls(false); return; } if (/^Digit[1-9]$/.test(e.code) && CALLS[+e.code.slice(5) - 1]) { callUp(+e.code.slice(5) - 1); return; } }
  if (controls.is('map', e.code)) { toggleMap(); return; }
  if (bigMap.open) { if (e.code === 'Escape') toggleMap(); return; }
  if (e.code === 'KeyV') { setMuted(!audio.muted); toast(audio.muted ? 'Sound off' : 'Sound on'); if (settings) settings.sync(); }
  if (e.code === 'KeyT') toggleToneMapping();
  if (controls.is('pause', e.code) || e.code === 'Escape') { setPaused(!game.paused); return; }
  if (game.paused) return;
  if (game.mode === 'fly') {
    if (e.code === 'KeyB') cycleBird();
    if (e.code === 'KeyR') { const k = Object.keys(WEATHER_OPTS).filter((q) => weatherFits(q, sky.season)); chooseWeather(k[(k.indexOf(sky.weatherMode || 'auto') + 1) % k.length]); toast(`Weather: ${WEATHER_OPTS[sky.weatherMode]}`); }
    if (e.code === 'KeyN') cycleTime();
    if (e.code === 'KeyC') cycleView();
    if (e.code === 'KeyZ' || e.code === 'KeyX') { setZoom(rig.userZoom * (e.code === 'KeyZ' ? 0.85 : 1.18)); toast(`Zoom ${Math.round(100 / rig.userZoom)}%`); }
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
// altitude: mouse wheel nudges, and two touch buttons on phones
const wheel = { t: 0, dir: 0 };
canvas.addEventListener('wheel', (e) => { e.preventDefault(); wheel.dir = e.deltaY < 0 ? 1 : -1; wheel.t = Math.min(0.9, wheel.t + 0.3); }, { passive: false });
let altBtn = 0;
let boostBtn = false;
const boostEl = document.getElementById('boost');
const altEl = document.getElementById('alt');
function layControls() { applyTouchLayout(altEl, inputMode); applyPlaces(); }
layControls();
controls.onChange(layControls);
const layoutEd = layoutEditor({ onRadar: () => { radar.size = 0; }, onClose: () => { if (settings) settings.sync(); const b = document.getElementById('open-layout'); if (b) b.focus(); } });
// the thumb stick: turn, climb and dive with one thumb
const stick = { x: 0, y: 0, id: null }, stickEl = document.getElementById('stick'), knob = stickEl.querySelector('i');
{ const set = (e) => { const r = stickEl.getBoundingClientRect(), R = r.width * 0.36; let x = (e.clientX - r.left - r.width / 2) / R, y = (e.clientY - r.top - r.height / 2) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (document.body.dataset.stick === 'cross') { const a = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * Math.PI / 4, on = l > 0.3; x = on ? Math.round(Math.cos(a)) : 0; y = on ? Math.round(Math.sin(a)) : 0; }   // a cross pad: eight ways, all or nothing
    knob.style.transform = `translate3d(${(x * R).toFixed(1)}px, ${(y * R).toFixed(1)}px, 0)`; const dz = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.16) / 0.84; stick.x = dz(x); stick.y = dz(y); };
  let t0 = 0, tap = -1e9, fast = false;                    // one hand: a tap and a hold on the stick boosts, for the thumb has nothing else free
  const take = (e) => { e.preventDefault(); e.stopPropagation(); if (stick.id !== null) return; stickEl.setPointerCapture(e.pointerId); stick.id = e.pointerId; t0 = e.timeStamp; stickEl.classList.add('on'); if (controls.touch().preset === 'one' && t0 - tap < 320) { fast = boostBtn = true; boostEl.classList.add('on'); } set(e); };
  stickEl.addEventListener('pointerdown', take);
  // a floating stick: it comes to the thumb, anywhere on its half of the picture (the other half still calls the flock)
  addEventListener('pointerdown', (e) => {
    const D = document.body.dataset; if (e.target !== canvas || e.pointerType !== 'touch' || D.stick !== 'float' || D.ctl !== 'on' || stick.id !== null || game.mode !== 'fly' || game.paused || (e.clientX < innerWidth / 2) !== (D.hand !== 'left')) return;
    if (callsOpen()) showCalls(false); const r = stickEl.getBoundingClientRect(); stickEl.style.transform = `translate(${(e.clientX - r.left - r.width / 2).toFixed(1)}px, ${(e.clientY - r.top - r.height / 2).toFixed(1)}px)`; take(e);
  }, true);
 stickEl.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) set(e); });
  const off = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; stickEl.style.transform = ''; const t = e.timeStamp; tap = t - t0 < 230 ? t : -1e9; if (fast) { fast = boostBtn = false; boostEl.classList.remove('on'); } stickEl.classList.remove('on'); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) stickEl.addEventListener(k, off); stickEl.addEventListener('contextmenu', (e) => e.preventDefault()); }
// a controller's buttons, each once per press
const padWas = [];
function padButtons(pad) {
  const hit = (i) => { const d = !!(pad.buttons[i] && pad.buttons[i].pressed), n = d && !padWas[i]; padWas[i] = d; return n; }, P = Array.from({ length: 17 }, (_, i) => hit(i));
  if (P.some(Boolean) || Math.abs(pad.axes[0] || 0) > 0.35 || Math.abs(pad.axes[1] || 0) > 0.35) setInput('pad');
  if (layoutEd.isOpen()) { if (P[1]) layoutEd.close(false); return; }
  if (settings && settings.isOpen()) { if (P[1]) settings.close && settings.close(); return; }
  if (game.mode === 'title') { if ((P[0] || P[9]) && !document.getElementById('start').disabled && !document.documentElement.classList.contains('gw-loading')) startFlight(); return; }
  if (game.mode === 'summary') { if (P[0]) document.getElementById('next-stage').click(); return; }
  if (P[8]) { toggleMap(); return; } if (bigMap.open) { if (P[1]) toggleMap(); return; } if (P[9]) { setPaused(!game.paused); return; } if (game.paused) { if (P[0] || P[1]) setPaused(false); return; }
  if (P[2]) { showCalls(!callsOpen()); return; } if (callsOpen()) { if (P[12] || P[13]) { callSel = (callSel + (P[13] ? 1 : CALLS.length - 1)) % CALLS.length; markCall(); } if (P[0]) { callUp(callSel); pad0 = true; } if (P[1]) showCalls(false); return; }
  if (P[3]) cycleView(); if (P[4]) setZoom(rig.userZoom * 1.18); if (P[5]) setZoom(rig.userZoom * 0.85);
}
let pad0 = false;                                  // A chose something: it is not a boost until it is let go
for (const [id, v] of [['alt-up', 1], ['alt-down', -1], ['boost', 'boost']]) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); if (v === 'boost') boostBtn = true; else altBtn = v; el.classList.add('on'); });
  const off = () => { if (v === 'boost') boostBtn = false; else if (altBtn === v) altBtn = 0; el.classList.remove('on'); };
  el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

function updateCallTarget(camFwd, camRight, dist) {
  const A = flock.anchor;
  if (!input.calling) return;
  if (pointer.type === 'mouse' || pointer.type === 'pen') {
    // desktop: the call point sits under the cursor, on the flock's altitude plane
    ndc.set((pointer.x / innerWidth) * 2 - 1, -(pointer.y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (rig.fpvK > 0.5) {                                // first person: aim along where the cursor points
      const d = ray.ray.direction, hl = Math.hypot(d.x, d.z) || 1;
      input.tx = A.pos.x + d.x / hl * 600; input.tz = A.pos.z + d.z / hl * 600;
    } else {
      plane.constant = -A.pos.y;
      if (ray.ray.intersectPlane(plane, hit)) { input.tx = hit.x; input.tz = hit.z; }
    }
  } else {
    // touch: thumb-safe relative drag. Call point = flock + forward lead + drag vector.
    const k = 1.5 * dist / 720;
    const dx = (pointer.x - pointer.sx) * k, dy = (pointer.y - pointer.sy) * k;
    input.tx = A.pos.x + camFwd.x * (150 - dy) + camRight.x * dx;
    input.tz = A.pos.z + camFwd.z * (150 - dy) + camRight.z * dx;
  }
}

// ---------------------------------------------------------------- camera rig
const rig = { userZoom: 1, yaw: 0, look: new THREE.Vector3(), dist: 720, pitch: THREE.MathUtils.degToRad(58), init: false };
// camera view: 'horizon' looks out over the valley to the sky (sun, moon, stars); 'overhead'
// is the classic steep chase view that shows more of the ground ahead; 'fpv' is the bird's own
// eyes (first person, the lead bird itself is not drawn)
rig.view = 'overhead';
// 'auto' (the way it starts) lets autocam.js choose among them for each place; rig.now is the view being shown
const autocam = AT ? new AutoCam() : null;
try { const v = localStorage.getItem('gw-camview2'); rig.view = ['auto', 'overhead', 'top', 'horizon', 'fpv'].includes(v) ? v : 'auto'; } catch (e) { rig.view = 'auto'; }
if (rig.view === 'auto' && !autocam) rig.view = 'overhead';
rig.now = rig.view === 'auto' ? autocam.view : rig.view;
// zoom on the bird (pause menu slider, or Z / X): 1 = default distance, smaller = closer.
// The slider runs on a log scale from 55% (far) to 400% (close up on the plumage).
const ZOOM_MIN = 0.25, ZOOM_MAX = 1.8;
const zoomSlider = document.getElementById('p-zoom'), zoomVal = document.getElementById('p-zoom-val');
const zoomToSlider = (z) => Math.round(100 * Math.log(ZOOM_MAX / z) / Math.log(ZOOM_MAX / ZOOM_MIN));
const sliderToZoom = (v) => ZOOM_MAX * Math.pow(ZOOM_MIN / ZOOM_MAX, v / 100);
function setZoom(z, fromSlider) {
  rig.userZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
  if (zoomSlider && !fromSlider) zoomSlider.value = zoomToSlider(rig.userZoom);
  if (zoomVal) zoomVal.textContent = `${Math.round(100 / rig.userZoom)}%`;
  rig.zoomPreview = 3;
  try { localStorage.setItem('gw-zoom', String(rig.userZoom)); } catch (e) { /* storage unavailable */ }
}
try { const z = parseFloat(localStorage.getItem('gw-zoom')); if (z > 0) rig.userZoom = z; } catch (e) { /* storage unavailable */ }
if (zoomSlider) {
  zoomSlider.addEventListener('input', () => setZoom(sliderToZoom(+zoomSlider.value), true));
  document.getElementById('p-zoom-in').addEventListener('click', () => setZoom(rig.userZoom / 1.2));
  document.getElementById('p-zoom-out').addEventListener('click', () => setZoom(rig.userZoom * 1.2));
}
setZoom(rig.userZoom);
const camFwd = new THREE.Vector3(), camRight = new THREE.Vector3();
// ---- camera view button (top-left) and the C key: Overhead, Horizon, Bird's-eye (first person)
const VIEWS = [
  ['auto', 'Auto (best view for each place)', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18.5L8.5 6l4.5 12.5M5.6 14h5.8M16.5 5.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z"/></svg>'],
  ['overhead', 'Overhead', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l3 6.5 6 2-6 2-3 6.5-3-6.5-6-2 6-2z"/></svg>'],
  ['top', 'Top (straight down)', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11M7.5 10l4.5 4.5L16.5 10M4 20h16"/></svg>'],
  ['horizon', 'Horizon', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17h18M7 17a5 5 0 0 1 10 0M12 6v2.5M5.2 9.2l1.7 1.7M18.8 9.2l-1.7 1.7"/></svg>'],
  ['fpv', "Bird's-eye (first person)", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>'],
];
const camBtn = document.getElementById('cam-btn');
function paintCamBtn() {
  const v = VIEWS.find((x) => x[0] === rig.view) || VIEWS[0];
  camBtn.innerHTML = v[2];
  camBtn.title = `Camera: ${v[1]} (C)`; camBtn.setAttribute('aria-label', `Camera view: ${v[1]}. Tap to change`);
}
function setView(v, announce) {
  if (!VIEWS.some((x) => x[0] === v)) return;
  rig.keep = null; rig.view = v; if (v === 'auto') { autocam.t = 99; autocam.look = 0; } else rig.now = v; store('gw-camview2', v); rig.zoomPreview = 3; paintCamBtn();
  if (announce) toast(`Camera: ${VIEWS.find((x) => x[0] === v)[1]}`);
}
function cycleView() {
  const i = VIEWS.findIndex((x) => x[0] === rig.view);
  setView(VIEWS[(i + 1) % VIEWS.length][0], true);
  if (typeof settings !== 'undefined' && settings) settings.sync();
}
camBtn.addEventListener('click', () => { cycleView(); camBtn.blur(); });
camBtn.addEventListener('contextmenu', (e) => e.preventDefault());
paintCamBtn();
const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

function updateChaseCamera(dt, approach) {
  if (window.__camOverride) { const o = window.__camOverride(); camera.position.copy(o.pos); camera.lookAt(o.look); return; }   // test hook (audit scripts)
  const A = flock.anchor;
  const [vx, vz] = valleyDir(A.pos.z, A.pos.x);
  const psiV = headingOf(vx, vz);
  // forward-corridor camera with lateral tracking; yaw-assist past +/-60 degrees
  // chase camera: follows the flock's heading (full 360-degree turns), eased so
  // short wiggles don't swing the view; during the lake arrival it settles on the valley
  const yawT = approach > 0 ? psiV + angDiff(A.heading, psiV) * (1 - approach) : A.heading;
  if (!rig.init) { rig.yaw = yawT; }
  rig.yaw += angDiff(yawT, rig.yaw) * (1 - Math.exp(-1.3 * dt));
  camFwd.set(Math.sin(rig.yaw), 0, -Math.cos(rig.yaw));
  camRight.set(Math.cos(rig.yaw), 0, Math.sin(rig.yaw));

  const portrait = camera.aspect < 1;
  let dist = (portrait ? 420 : 330) + A.lift * 50 + A.lane * 30;
  dist = THREE.MathUtils.lerp(dist, portrait ? 440 : 340, approach);
  // small birds: bring the camera in so they still read; Z / X adjust the zoom by hand
  const birdZoom = Math.max(0.45, Math.min(1, halfSpanOf(flock.spec) / 8.8));
  rig.wide = damp(rig.wide || 1, rig.now === 'top' ? 1.35 : 1, 0.8, dt);      // from straight above: a little higher, to take in the shape of the place
  rig.closeK = damp(rig.closeK || 1, show3D.close && rig.now !== 'top' ? 0.38 : 1, 1.2, dt); const zoomK = rig.userZoom * rig.closeK;      // (Cinematic › Closer camera)
  dist = Math.max(dist * CAM_SCALE * birdZoom * zoomK * rig.wide, rig.closeK < 0.98 ? Math.min(dist, halfSpanOf(flock.spec) * 5) : 0);
  rig.dist = damp(rig.dist, dist, 1.5, dt);
  const pitchT = THREE.MathUtils.degToRad(rig.now === 'top' ? THREE.MathUtils.lerp(76, 60, approach) : rig.now === 'overhead' ? THREE.MathUtils.lerp(38, 36, approach)
    : THREE.MathUtils.lerp(portrait ? 17 : 15, 14, approach));
  rig.pitch = damp(rig.pitch, pitchT + (1 - rig.closeK) * (rig.now === 'horizon' ? 0.26 : 0), 1.0, dt);      // (close behind the bird, a little higher, so that the land still fills the picture)

  const near = rig.distUse === undefined ? 1 : Math.min(1, rig.distUse / Math.max(1, rig.dist));   // pulled in close: look less far ahead too
  rig.leadK = damp(rig.leadK === undefined ? 1 : rig.leadK, rig.now === 'top' ? 0.45 : 1, 1, dt);
  const lead = (portrait ? 150 : 110) * birdZoom * zoomK * near * rig.leadK;
  const look = new THREE.Vector3(A.pos.x + camFwd.x * lead, A.pos.y - 20 * rig.closeK, A.pos.z + camFwd.z * lead);
  if (approach > 0) look.lerp(new THREE.Vector3(GOAL.x, A.pos.y - 60, GOAL.z), approach * 0.4);   // the flock stays in the picture
  if (!rig.init) { rig.look.copy(look); rig.init = true; }
  rig.look.x = damp(rig.look.x, look.x, 2.5, dt); rig.look.y = damp(rig.look.y, look.y, 2.5, dt); rig.look.z = damp(rig.look.z, look.z, 2.5, dt);

  // keep the flock in sight between ridges: tilt the camera toward overhead at the same
  // distance (so the birds stay big on screen); only climb if even straight down is blocked
  // ground clearance for the camera: less when it is closer in (smaller birds / zoomed in)
  if (rig.distUse === undefined) rig.distUse = rig.dist;
  const clear = (CITY ? 40 : 90 * Math.min(1, rig.distUse / Math.max(1, rig.dist) + 0.1)) * Math.max(0.4, Math.min(1, birdZoom * zoomK)) * (1 - 0.86 * (A.low || 0));      // (low: skimming a lake)
  // in a city the camera keeps clear of the buildings too (and its view of the flock passes between them)
  // (sculpted rock with open air under or beside it only counts where the line of sight really meets it)
  const solid = CITY ? solidAt : groundAt, rocks = !!FEATURES.rocks;
  const blockedAt = (pitch, D = rig.distUse) => {
    const h = Math.sin(pitch) * D, back = Math.cos(pitch) * D;
    const cx = rig.look.x - camFwd.x * back, cy = rig.look.y + h, cz = rig.look.z - camFwd.z * back;
    let worst = solid(cx, cz) + clear - cy;
    const K = CITY ? 12 : 6;
    for (let k = 1; k < K; k++) {
      const f = k / K;
      const px = cx + (A.pos.x - cx) * f, py = cy + (A.pos.y - cy) * f, pz = cz + (A.pos.z - cz) * f;
      worst = Math.max(worst, solid(px, pz) + (CITY ? 6 : 25 - 23 * (A.low || 0)) - py);
      if (rocks && f < 0.93) worst = Math.max(worst, Math.min(60, solidFor(px, pz, py) + 8 - py));
    }
    if (rocks) worst = Math.max(worst, Math.min(60, solidFor(cx, cz, cy) + 12 - cy));
    return worst;
  };
  // something in the way: come closer to your bird first, which keeps the view you chose, and only tilt
  // up as far as is still needed. (It used to swing straight to a top view, even when what stood in the
  // way was a column beside the line of sight or a floating mountain far overhead that no bird had touched.)
  let want = rig.dist;
  if (!CITY && approach < 0.5) { for (const f of [1, 0.8, 0.62, 0.47, 0.35]) { want = rig.dist * f; if (blockedAt(rig.pitch, want) <= 0) break; } }
  rig.distUse = rig.distUse === undefined ? want : damp(rig.distUse, want, want < rig.distUse ? 4 : 0.8, dt);
  let pitch = rig.pitch; const top = CITY || rig.now === 'overhead' || rig.now === 'top' ? 1.45 : 0.55;
  while (pitch < top && blockedAt(pitch) > 0) pitch += 0.06;
  rig.pitchUse = rig.pitchUse === undefined ? pitch : damp(rig.pitchUse, pitch, pitch > rig.pitchUse ? 5 : 1.2, dt);
  const h = Math.sin(rig.pitchUse) * rig.distUse, back = Math.cos(rig.pitchUse) * rig.distUse;
  camera.position.set(rig.look.x - camFwd.x * back, rig.look.y + h, rig.look.z - camFwd.z * back);
  const minY = Math.max(solid(camera.position.x, camera.position.z), solid(rig.look.x - camFwd.x * back * 0.5, rig.look.z - camFwd.z * back * 0.5)) + clear;
  if (camera.position.y < minY) camera.position.y = minY;
  const still = blockedAt(rig.pitchUse);
  if (still > 0) camera.position.y += rocks ? Math.min(still, 16) : still * 1.4 + 10;
  if (rocks) {        // never inside a mountain: eased round its side
    const c = camera.position, x = c.x, y = c.y, z = c.z, P = rig.push || (rig.push = new THREE.Vector3()); wonders.pushOut(c, 14); const k = 1 - Math.exp(-dt * (P.lengthSq() < (c.x - x) ** 2 + (c.z - z) ** 2 ? 7 : 2.2));
    P.x += (c.x - x - P.x) * k; P.y += (c.y - y - P.y) * k; P.z += (c.z - z - P.z) * k; c.set(x + P.x, y + P.y, z + P.z); wonders.pushOut(c, 2);
  }
  rig.camY = rig.camY === undefined ? camera.position.y : damp(rig.camY, camera.position.y, camera.position.y > rig.camY ? 6 : 1.5, dt);
  camera.position.y = Math.max(rig.camY, minY);
  camera.lookAt(rig.look);
  // under a bridge or a flyover (or skimming low over the river toward one): a low chase camera
  // just behind and above the flock, under the deck with it, instead of looking down through it
  const ua = underAt(A.pos.x, A.pos.z);
  const hx = Math.sin(A.heading), hz = -Math.cos(A.heading);
  // (only a low roof: a floating mountain high overhead changes nothing)
  const under = (u) => A.pos.y < u - 2 && (!rocks || u - A.pos.y < 70);
  let underSoon = under(ua);
  for (const d of [30, 60, 90]) if (!underSoon && under(underAt(A.pos.x + hx * d, A.pos.z + hz * d))) underSoon = true;
  rig.uBlend = damp(rig.uBlend || 0, underSoon && !(A.draft && !A.draft.D.open) ? 1 : 0, underSoon ? 2.5 : 1.2, dt);
  if (rig.uBlend > 0.002) {
    const cp = new THREE.Vector3(A.pos.x - hx * 38, A.pos.y + 4, A.pos.z - hz * 38);
    if (solidFor(cp.x, cp.z, cp.y) > cp.y - 1) cp.set(A.pos.x - hx * 14, A.pos.y + 2, A.pos.z - hz * 14);   // pulled in if a pier is behind
    camera.position.lerp(cp, rig.uBlend);
    const lk = new THREE.Vector3(A.pos.x + hx * 60, A.pos.y - 1, A.pos.z + hz * 60).lerp(rig.look, 1 - rig.uBlend);
    camera.lookAt(lk);
    if (rig.uBlend > 0.98) { rig.tilt = 0; return; }
  }
  // skimming a lake: the camera comes down with the birds, close to the water, so the ripples and the light in the waves can be seen
  rig.sBlend = damp(rig.sBlend || 0, rig.now === 'top' ? 0 : THREE.MathUtils.smoothstep(A.low || 0, 0.55, 1), A.low > 0.55 ? 0.9 : 1.4, dt);
  if (rig.sBlend > 0.002) {
    const zk = Math.max(0.55, Math.min(1.6, birdZoom * rig.userZoom * (rig.closeK || 1))) * (portrait ? 1.35 : 1), D = (rig.now === 'overhead' ? 66 : 90) * zk, H = (rig.now === 'overhead' ? 46 : 21) * zk;
    const cp = new THREE.Vector3(A.pos.x - camFwd.x * D, A.pos.y + H, A.pos.z - camFwd.z * D); cp.y = Math.max(cp.y, solidFor(cp.x, cp.z, cp.y) + 5);
    camera.position.lerp(cp, rig.sBlend);
    camera.lookAt(new THREE.Vector3(A.pos.x + camFwd.x * 45, A.pos.y - 1, A.pos.z + camFwd.z * 45).lerp(rig.look, 1 - rig.sBlend));
  }
  // in a canyon draft: a low chase camera down the street, behind and just above the flock
  const dr = A.draft && !A.draft.D.open ? A.draft : null;
  rig.dBlend = damp(rig.dBlend || 0, dr ? 1 : 0, dr ? 1.4 : 0.9, dt);
  if (dr) rig.dLast = dr;
  if (rig.dBlend > 0.002 && rig.dLast) {
    const D = rig.dLast.D, s = rig.dLast.s;
    const b = draftAt(D, s - 60), f = draftAt(D, s + 45);
    const cp = new THREE.Vector3(b.x, Math.max(b.y + 16, A.pos.y + 12), b.z);
    if (!dr) { cp.set(camera.position.x, camera.position.y, camera.position.z); }
    camera.position.lerp(cp, rig.dBlend);
    // look just past the flock, level with it (also on the climb out, so the birds stay in shot)
    const lk = new THREE.Vector3(f.x, Math.min(f.y, A.pos.y + 8) - 4, f.z).lerp(rig.look, 1 - rig.dBlend);
    camera.lookAt(lk);
    if (rig.dBlend > 0.98) { rig.tilt = 0; return; }
  }
  // framing: close in, the look point (ahead of and below the bird) left the flock high on
  // the screen. Tilt the view up just enough to keep the lead bird at or a little below centre.
  camera.updateMatrixWorld();
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const hb = flock.birds[0] && flock.birds[0].lead ? flock.birds[0].pos : A.pos;
  const ndc = _proj.copy(hb).project(camera);
  const need = ndc.z < 1 ? Math.max(0, Math.atan(ndc.y * tanH) - Math.atan(FRAME_Y * tanH)) : 0;   // only ever up: the view keeps looking ahead
  rig.tilt = rig.tilt === undefined ? need : damp(rig.tilt, need, 3, dt);
  rig.tilt = Math.min(rig.tilt, 0.6);
  if (rig.tilt > 1e-4) camera.rotateX(rig.tilt);
  // and across: turn the view so your own bird (the lead) stays on the centre line, so it is
  // always plain which bird you fly and that the others are following it
  const hero = flock.birds[0];
  if (hero && hero.lead && !(rig.dBlend > 0.98)) {
    camera.updateMatrixWorld();
    const h = _proj.copy(hero.pos).project(camera);
    const tanW = tanH * camera.aspect;
    const yawFix = h.z < 1 ? -Math.atan(h.x * tanW) : 0;
    rig.pan = rig.pan === undefined ? yawFix : damp(rig.pan, yawFix, 6, dt);
    rig.pan = Math.max(-0.35, Math.min(0.35, rig.pan));
    if (Math.abs(rig.pan) > 1e-4) camera.rotateOnWorldAxis(_up, rig.pan);
  }
}
const _up = new THREE.Vector3(0, 1, 0);
const _proj = new THREE.Vector3();
// first-person pose: the camera sits at the lead bird's head and looks the way it looks (heading,
// a little of its pitch, a softened roll in the turns, a slight downward gaze so the ground reads),
// with a wider lens. It is blended in over the chase pose, so switching views glides.
const _fq = new THREE.Quaternion(), _fe = new THREE.Euler(0, 0, 0, 'YXZ'), _fp = new THREE.Vector3(), _ff = new THREE.Vector3();
function updateCamera(dt, approach) {
  const base = camera.aspect < 1 ? 62 : 42;
  if (camera.fov !== base) { camera.fov = base; camera.updateProjectionMatrix(); }   // the chase framing maths use the normal lens
  const first = !rig.init;
  updateChaseCamera(dt, approach);
  const want = rig.now === 'fpv' && !(ending && ending.on) && !window.__camOverride ? 1 : 0;
  if (first || rig.fpvK === undefined) rig.fpvK = want;
  rig.fpvK = damp(rig.fpvK, want, want ? 3.4 : 4.5, Math.min(dt, 0.1));
  if (Math.abs(rig.fpvK - want) < 0.003) rig.fpvK = want;
  const k = rig.fpvK, e = k * k * (3 - 2 * k);
  flock.hideLead = e > 0.4;
  if (k <= 0) return;
  const A = flock.anchor, b = flock.birds[0] && flock.birds[0].lead ? flock.birds[0] : null;
  const hd = b ? b.heading : A.heading;
  rig.fYaw = rig.fYaw === undefined || first ? hd : rig.fYaw + angDiff(hd, rig.fYaw) * (1 - Math.exp(-9 * dt));
  rig.fPitch = damp(rig.fPitch || 0, (b ? b.pitch : 0) * 0.75, 4, dt);
  rig.fRoll = damp(rig.fRoll || 0, b ? -b.bank * 0.6 : 0, 4, dt);
  _fe.set(rig.fPitch - 0.1, -rig.fYaw, rig.fRoll);
  _fq.setFromEuler(_fe);
  const hs = halfSpanOf(flock.spec);
  _ff.set(Math.sin(rig.fYaw), 0, -Math.cos(rig.fYaw));
  const p = b ? b.pos : A.pos;
  _fp.set(p.x + _ff.x * hs * 0.45, p.y + (b ? b.heave || 0 : 0) * 0.7 + hs * 0.22, p.z + _ff.z * hs * 0.45);
  camera.position.lerp(_fp, e);
  camera.quaternion.slerp(_fq, e);
  const fpvLens = camera.aspect < 1 ? 78 : 64;
  camera.fov = base + (fpvLens - base) * e; camera.updateProjectionMatrix();
  if (e > 0.5) {                       // steering follows what the bird sees
    camFwd.set(Math.sin(rig.fYaw), 0, -Math.cos(rig.fYaw)); camRight.set(Math.cos(rig.fYaw), 0, Math.sin(rig.fYaw));
  }
}
// ---- an entrance on the Canyon of Wonders: for a few seconds the camera drops low behind your bird, off to
// one side, and turns to take in what is arriving, between two dark bars. You keep steering all the while.
const cineBars = visitors ? document.createElement('div') : null, _cp = new THREE.Vector3(), _cl = new THREE.Vector3(), _cq = new THREE.Quaternion(), _cm = new THREE.Matrix4();
if (cineBars) { cineBars.id = 'cine'; cineBars.setAttribute('aria-hidden', 'true'); cineBars.innerHTML = '<i></i><i></i>'; document.body.appendChild(cineBars); }
function cinematic(dt) {
  const want = (visitors.cur || visitors.hold) && game.mode === 'fly' && !game.paused && !window.__camOverride ? visitors.cine : 0;
  rig.cine = damp(rig.cine || 0, want, 3, dt); if (rig.cine < 0.002) { if (rig.cineOn) { rig.cineOn = false; cineBars.classList.remove('on'); } return; }
  const on = want > 0.35; if (on !== rig.cineOn) { rig.cineOn = on; cineBars.classList.toggle('on', on); }
  const k = rig.cine, A = flock.anchor, b = flock.birds[0] && flock.birds[0].lead ? flock.birds[0].pos : A.pos, z = Math.max(0.4, Math.min(1, halfSpanOf(flock.spec) / 8.8)), fpv = rig.fpvK || 0;
  const hx = Math.sin(A.heading), hz = -Math.cos(A.heading), F = visitors.focus, sd = visitors.cur && visitors.cur.mir > 0 ? 1 : -1;
  _cp.set(b.x - hx * 88 * z - hz * 20 * sd * z, b.y + 7 * z, b.z - hz * 88 * z + hx * 20 * sd * z);
  const g = groundAt(_cp.x, _cp.z) + 12; if (_cp.y < g) _cp.y = g; if (wonders) wonders.pushOut(_cp, 10);
  camera.position.lerp(_cp, k * (1 - fpv));
  // look between your bird and the visitor, never so far round that your bird leaves the picture
  _cl.set(b.x + hx * 60, b.y + 4, b.z + hz * 60).sub(camera.position).normalize(); const f = _cq2.copy(F).sub(camera.position).normalize(), ang = Math.acos(Math.max(-1, Math.min(1, _cl.dot(f)))), lim = THREE.MathUtils.degToRad(camera.aspect < 1 ? 19 : 14) * (1 + fpv);
  _cl.lerp(f, ang < 0.001 ? 0 : Math.min(0.62, lim / ang)).normalize();
  _cm.lookAt(camera.position, _cq2.copy(camera.position).add(_cl), _up); _cq.setFromRotationMatrix(_cm); camera.quaternion.slerp(_cq, k);
  const s = visitors.shake * 0.006; if (s > 1e-4) { const t = performance.now() / 1000; camera.rotateX(Math.sin(t * 47) * s); camera.rotateY(Math.sin(t * 39 + 1) * s); }
}
const _cq2 = new THREE.Vector3();
// the great gathering at Heaven's Gate: the camera swings to the outside of the flock's circle and looks across it, up at everyone who came
function finaleCamera(dt) {
  const S = lapland ? (game.arrived ? { x: lapland.village.x, z: lapland.village.z, out: true, y: lapland.village.y + 96 } : null) : marvels && marvels.show; rig.fin = damp(rig.fin || 0, S && S.out && !window.__camOverride ? 1 : 0, 0.9, dt); if (!S || !S.out || rig.fin < 0.003) return;
  const A = flock.anchor, dx = A.pos.x - S.x, dz = A.pos.z - S.z, d = Math.hypot(dx, dz) || 1, k = rig.fin * rig.fin * (3 - 2 * rig.fin) * (1 - (rig.fpvK || 0)), near = camera.aspect < 1 ? 190 : 135;
  _cp.set(A.pos.x + dx / d * near - Math.sin(A.heading) * 55, A.pos.y - 16, A.pos.z + dz / d * near + Math.cos(A.heading) * 55); const g = groundAt(_cp.x, _cp.z) + 14; if (_cp.y < g) _cp.y = g; if (lapland) _cp.y = Math.max(_cp.y, lapland.village.y + 74); if (wonders) wonders.pushOut(_cp, 14);
  camera.position.lerp(_cp, k); _cl.set(S.x, S.y || A.pos.y + 95, S.z).lerp(A.pos, S.y ? 0.12 : 0.3); _cm.lookAt(camera.position, _cl, _up); _cq.setFromRotationMatrix(_cm); camera.quaternion.slerp(_cq, k);
}
const FRAME_Y = -0.12;   // where the lead bird sits on screen: 0 = centre, -1 = bottom edge

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 62 : 42;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- UI
const titleEl = document.getElementById('title'), summaryEl = document.getElementById('summary');
const statsEl = document.getElementById('stats'), toastEl = document.getElementById('toast');
// the technical readout: off for players; F shows it and it is remembered
if (params.get('stats') === '1' || (params.get('stats') !== '0' && readStore('gw-perf', 'off') === 'on')) statsEl.classList.remove('hidden');
function showPerf(on) { statsEl.classList.toggle('hidden', !on); store('gw-perf', on ? 'on' : 'off'); statsHold = 0; frame.lastStat = -1; }
let toastTimer;
function longToast(msg, ms) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms); }
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1400); }
// the scene itself is drawn in light, not in screen colours, so only the last passes change with the tone
function setTone(id) {
  const was = tone.exposure; tone = toneOf(id); renderer.toneMapping = tone.three; sky.exposure = tone.exposure; renderer.toneMappingExposure *= tone.exposure / was;
  hdrTone(); toneMat.defines.TONE = tone.three + '.0'; toneMat.needsUpdate = true; store('gw-tone', tone.id); if (game.paused) present();
}
function toggleToneMapping() { setTone(TONES[(TONES.indexOf(tone) + 1) % TONES.length].id); if (settings) settings.sync(); toast(`Tone: ${tone.label}`); }

// open another stage: the page starts again with that map
function goTo(id) { try { sessionStorage.setItem('gw-chapter', id); } catch (e) { /* storage unavailable */ } const u = new URL(location.href); u.searchParams.set('chapter', id); location.href = u.toString(); }
const game = { mode: 'title', t: 0, arrived: false, arriveT: 0, orbit: 0 };
// the 3D city at the start must be in (built, photos on the GPU) before the flight starts: on a slow
// connection the Fly button waits for it (up to 60 s), showing how much is left, instead of starting
// over grey, untextured blocks that sharpen as the flock flies
let cityWait = null;
// ---- a flight goes on where it was left (progress.js): after a refresh the birds, the land being loaded and the title are already there
const KEEPS = CHAPTER !== 'school';
let resume = KEEPS ? progressStore.flight(CHAPTER, flock.total) : null;
if (resume && !(Number.isFinite(groundAt(resume.at[0], resume.at[2])) && (!progress || progress(resume.at[0], resume.at[2]) < 0.995))) resume = null;
if (resume) flock.restore(resume);
// where the flight will begin: the land and the houses there are loaded first
const beginAt = () => (resume ? { x: resume.at[0], z: resume.at[2], heading: resume.at[3] } : START);
function snapshot() {
  return { ...flock.snapshot(), t: +game.t.toFixed(1), u: progress ? +progress(flock.anchor.pos.x, flock.anchor.pos.z).toFixed(4) : 0, q: game.q || 0, hunt: [predators.lost, predators.scattered, predators.zones.map((z) => (z.found ? 1 : 0))],
    rest: programme ? programme.rest : [], sky: [sky.timeMode || 'cycle', +sky.tod.toFixed(4)] };
}
function saveFlight() {
  if (!KEEPS || game.mode !== 'fly' || game.arrived || game.free || game.testGate || game.t < 4) return false;
  return progressStore.save(CHAPTER, snapshot());
}
// the rest of a saved flight, once everything stands at its beginning
function takeUp(s) {
  flock.restore(s); game.t = s.t; game.q = s.q || 0; if (programme && Array.isArray(s.rest)) programme.rest = s.rest;
  if (Array.isArray(s.hunt)) { [predators.lost, predators.scattered] = [s.hunt[0] || 0, s.hunt[1] || 0]; (s.hunt[2] || []).forEach((k, i) => { if (k && predators.zones[i]) predators.zones[i].found = true; }); }
  if (Array.isArray(s.sky) && s.sky[0] === 'cycle' && (sky.timeMode || 'cycle') === 'cycle' && Number.isFinite(s.sky[1]) && !params.get('time')) sky.tod = ((s.sky[1] % 1) + 1) % 1;
  if (KEEPS && !resumeTold) { resumeTold = true; toast('Welcome back. Your flight goes on'); }
}
let resumeTold = false;
if (KEEPS) { setInterval(saveFlight, 3000); addEventListener('pagehide', saveFlight); document.addEventListener('visibilitychange', () => { if (document.hidden) saveFlight(); }); }
// the title: what the big button will do, and the other choice
const goOn = document.createElement('div'); goOn.className = 'go-on'; goOn.hidden = true; document.getElementById('start').insertAdjacentElement('afterend', goOn);
function paintStart() {
  const b = document.getElementById('start'), d = KEEPS && !resume && progressStore.done(CHAPTER), n = d && MAPS[MAPS.findIndex((m) => m.id === CHAPTER) + 1], word = resume ? 'Continue' : 'Begin'; b.setAttribute('aria-label', `${word} (Enter)`); b.title = `${word} (Enter)`;
  goOn.hidden = !resume && !(n && !n.disabled); goOn.replaceChildren(); if (goOn.hidden) return;
  const p = document.createElement('p'), k = document.createElement('button'); k.type = 'button'; k.className = 'link'; goOn.append(p, k);
  if (resume) { p.innerHTML = `<b>Continue your flight</b><span>${Math.round((resume.u || 0) * 100)}% of the way · ${resume.flock.length + 1} of ${flock.total + 1} birds · ${fmt(resume.t)}</span>`; k.textContent = 'Start from the beginning'; k.addEventListener('click', () => { resume = null; progressStore.drop(CHAPTER); paintStart(); filled(); startFlight(); }); }
  else { p.innerHTML = `<span>✓ Flown · best ${d.birds} of ${d.of} birds</span>`; k.textContent = `Next stage: ${n.name} ›`; k.addEventListener('click', () => goTo(n.id)); }
}
function startFlight(force) {
  if (force !== true && buildings && buildings.warm && show3D.bldg && cityWarm() > 0) {
    if (cityWait) return;
    const btn = document.getElementById('start'), t0 = performance.now();
    let cap = document.getElementById('start-wait');
    if (!cap) {
      cap = document.createElement('div'); cap.id = 'start-wait';
      cap.style.cssText = 'margin-top:10px;font-size:13px;opacity:.85;letter-spacing:.02em;text-align:center';
      btn.insertAdjacentElement('afterend', cap);
    }
    let n0 = 0, pct = 0;
    btn.style.opacity = '0.5';
    const tick = () => {
      const n = cityWarm(); n0 = Math.max(n0, n);
      if (n === 0 || performance.now() - t0 > 60000) {
        clearInterval(cityWait); cityWait = null; cap.textContent = ''; btn.style.opacity = '';
        startFlight(true); return;
      }
      pct = Math.max(pct, Math.round(100 * (1 - n / Math.max(n0, 1))));     // never goes backwards
      cap.textContent = `Finishing the 3D city at the start · ${pct}%`;
    };
    cityWait = setInterval(tick, 200); tick();
    return;
  }
  if (buildings && buildings.release) setTimeout(() => buildings.release(), 40000);
  initAudio();
  if (audio.music && audio.music.reset) audio.music.reset();
  const back = resume; resume = null; if (KEEPS) { if (back) progressStore.began(CHAPTER); else progressStore.drop(CHAPTER); }
  flock.reset();
  predators.reset(flock.speciesName); balloons.list = []; aircraft._end();
  rig.init = false;
  if (marvels) marvels.fall.reset();
  ending.stop(); currents.build(flock.solids || (wonders && wonders.solids) || (lapland && lapland.solids), wonders ? 1500 : 1000); currents.reset(); if (autocam) autocam.reset(); flock.anchor.draftCool = 6;
  Object.assign(game, { mode: 'fly', free: false, t: 0, arrived: false, arriveT: 0, orbit: 0, q: 0, testGate: false, appr: 0 });
  titleEl.classList.add('hidden');
  summaryEl.classList.add('hidden');
  document.getElementById('alt').classList.add('show');
  document.getElementById('hud').classList.add('show');
  pauseBtn.classList.add('show'); camBtn.classList.add('show'); stickEl.classList.add('show'); callBtn.classList.add('show'); showCalls(false);
  if (programme) programme.reset(); if (school) school.start();
  // over Utah Beach the flight always opens from behind the birds; the view you had chosen comes back a little later
  if (PERIOD && rig.view !== 'auto' && rig.view !== 'horizon') { rig.keep = rig.view; rig.view = rig.now = 'horizon'; paintCamBtn(); }
  game.paused = false; pauseEl.classList.add('hidden');
  if (!params.get('time')) sky.setTime(sky.timeMode); // a day cycle starts mid-morning
  if (back) takeUp(back); else if (KEEPS) progressStore.began(CHAPTER);
  updateBirdBtn();
}
const filled = fullscreen(() => inputMode === 'touch');
document.getElementById('start').addEventListener('click', () => { filled(); startFlight(); });
// ---- pause menu: P / Esc or the ❚❚ button. Restart puts every bird back and starts the stage over.
const pauseEl = document.getElementById('pause'), pauseBtn = document.getElementById('pause-btn');
function setPaused(on) {
  if (game.mode !== 'fly' && on) return;
  if (game.cityHold) { game.cityHold = false; on = true; }
  if (on) saveFlight();
  game.paused = on; if (on) { game.pauses = (game.pauses || 0) + 1; showCalls(false); }
  pauseEl.classList.toggle('hidden', !on);
  if (on) syncOptions();
  if (on) document.getElementById('pause-info').textContent = `${flock.gathered + 1} of ${flock.total + 1} birds · ${fmt(game.t)} flown · ${progress ? Math.round(progress(flock.anchor.pos.x, flock.anchor.pos.z) * 100) + '% of the way' : ''}`;
  if (audio.ctx) { if (on) audio.ctx.suspend(); else audio.ctx.resume(); }
}
pauseBtn.addEventListener('click', () => setPaused(!game.paused));
// the big map: M in flight (pauses while open) or the Map button in the pause menu
const bigMap = new BigMap(document.getElementById('map'), document.getElementById('map-cv'), document.getElementById('map-info'));
let mapFromFlight = false;
function mapState() {
  const A = flock.anchor;
  return { x: A.pos.x, z: A.pos.z, yaw: rig.yaw, lone: flock.birds.filter((b) => b.kind === 'lone').map((b) => ({ x: b.pos.x, z: b.pos.z })),
    zones: predators.zones.filter((z) => z.found), hunterLabel: predators.who ? HUNTERS[predators.who.type].label : '' };
}
function toggleMap() {
  if (bigMap.open) {
    bigMap.hide();
    if (mapFromFlight) setPaused(false); else if (game.paused) pauseEl.classList.remove('hidden');
    return;
  }
  if (game.mode !== 'fly') return;
  mapFromFlight = !game.paused; game.maps = (game.maps || 0) + 1;
  if (!game.paused) setPaused(true);
  pauseEl.classList.add('hidden');
  bigMap.show(mapState);
}
document.getElementById('open-map').addEventListener('click', () => toggleMap());
document.getElementById('map-close').addEventListener('click', () => toggleMap());
document.addEventListener('visibilitychange', () => { if (document.hidden && game.mode === 'fly' && !game.paused) setPaused(true); }); // switching away pauses
document.getElementById('resume').addEventListener('click', () => setPaused(false));
document.getElementById('restart').addEventListener('click', () => {
  setPaused(false); startFlight(true); toast('Stage restarted');
  // the flock is back at the start at once; the game holds still (showing how far along) until the
  // 3D city there is in, at most 30 s, instead of flying on over grey blocks
  if (buildings && buildings.warm && show3D.bldg && cityWarm() > 0) {
    rig.init = false; updateCamera(0.02, 0);
    game.paused = true; game.cityHold = true;
    const t0 = performance.now(); let n0 = 0, pct = 0;
    const iv = setInterval(() => {
      const n = cityWarm(); n0 = Math.max(n0, n);
      pct = Math.max(pct, Math.round(100 * (1 - n / Math.max(n0, 1))));
      if (n === 0 || performance.now() - t0 > 30000 || !game.cityHold) {
        clearInterval(iv); if (game.cityHold) { game.cityHold = false; game.paused = false; toast('Go!'); } return;
      }
      toast(`Loading the start of the stage · ${pct}%`);
    }, 250);
  }
});
document.getElementById('to-title').addEventListener('click', () => {
  const kept = saveFlight(); setPaused(false); game.mode = 'title'; resume = kept ? progressStore.flight(CHAPTER, flock.total) : null; paintStart();
  titleEl.classList.remove('hidden'); summaryEl.classList.add('hidden');
  for (const id of ['alt', 'hud']) document.getElementById(id).classList.remove('show');
  pauseBtn.classList.remove('show'); camBtn.classList.remove('show');
});
// ---- options: all in the Settings panel (title screen and pause menu); the title and pause
// cards show a summary of the current choices, which opens Settings when clicked
for (const k of ['gw-gkey', 'gw-gusage', 'gw-photoreal']) try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ }   // left over from an online city that is gone: no key stays behind
const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } };
const MAPS = [
  { id: 'school', name: 'First Flight', sub: 'A short tutorial over Lake Thun', thumb: "background-image: url('data/kander/overview.jpg'); background-size: 170%; background-position: 78% 2%;" },
  { id: 'kander', name: 'Oeschinensee to Lake Thun', sub: 'Real swisstopo terrain and photos', thumb: "background-image: url('data/kander/overview.jpg'); background-size: cover; background-position: 50% 30%;" },
  { id: 'crater', name: 'Crater Lake to Mount Scott', sub: 'Real USGS terrain and photos · Oregon', thumb: "background-image: url('data/crater/overview.jpg'); background-size: cover; background-position: 40% 40%;" },
  { id: 'normandy', name: 'Utah Beach to Carentan', sub: 'Normandy, June 1944 · IGN terrain and 1940s photos', thumb: "background-image: url('data/normandy/overview.jpg'); background-size: cover; background-position: 70% 30%;" },
  { id: 'wonders', name: 'Canyon of Wonders', sub: 'Grand Canyon, Verdon, Bryce and Sequoia in one world', thumb: "background-image: url('data/wonders/thumb.jpg'); background-size: cover; background-position: 45% 55%;" },
  { id: 'lapland', name: 'Lapland, Christmas Eve', sub: 'Pallas fells, Finland · real terrain, northern lights, a Christmas village', thumb: "background-image: url('data/lapland/thumb.jpg'); background-size: cover; background-position: 50% 50%;" },
  { id: 'soon', name: 'More maps', sub: 'Coming later', disabled: true, thumb: 'background: repeating-linear-gradient(135deg, rgba(255,255,255,0.06) 0 10px, rgba(255,255,255,0.02) 10px 20px);' },
];
const curMap = CHAPTER;
function syncOptions() {
  const sp = SPECIES[flock.speciesName];
  const cond = `${SEASON_LABELS[sky.season]} · ${TIME_LABELS[sky.timeMode || 'cycle']} · ${WEATHER_OPTS[sky.weatherMode || 'auto']}`;
  for (const [cv, nm] of [['sum-bird', 'sum-bird-name'], ['sum-bird2', 'sum-bird-name2']]) {
    const c = document.getElementById(cv); if (c) drawBirdCard(c, flock.speciesName, sp, false);
    const n = document.getElementById(nm); if (n) n.textContent = sp.label;
  }
  const m = document.getElementById('sum-map'); if (m) m.textContent = MAPS.find((x) => x.id === curMap).name;
  for (const id of ['sum-cond', 'sum-cond2']) { const c = document.getElementById(id); if (c) c.textContent = cond; }
  if (settings && settings.isOpen()) settings.sync();
}
// while paused nothing moves, so a change is applied at once and shown in the frozen frame
const refreshSky = () => { if (game.paused) sky.update(0.0001, camera, flock.anchor.pos, groundAt, null); };
function chooseBird(key, inFlight) {
  if (!SPECIES[key]) return;
  flock.setSpecies(key); store('gw-bird', key); syncOptions();
  predators.setup(key);
  if (!game.paused) { initAudioQuiet(); loadClip(audio.ctx, key).then(() => { if (!audio.muted) playCall(audio.ctx, audio.birds, key, SPECIES[key], 0.13); }); }
  else if (audio.ctx) loadClip(audio.ctx, key);
  if (inFlight && !game.paused) toast(`Flying as ${SPECIES[key].label.replace(/^[A-Z]/, (c) => (/^(Indian|Formosan)/.test(SPECIES[key].label) ? c : c.toLowerCase()))}s`);
}
function chooseSeason(k) { const was = sky.weatherMode; sky.changeSeason(k, true); store('gw-season', k); if (sky.weatherMode !== was) store(WX_KEY, sky.weatherMode); syncOptions(); refreshSky(); }
function pickTime(k, quiet) { sky.setTime(k); store(TIME_KEY, k); syncOptions(); refreshSky(); if (!quiet) toast(TIME_LABELS[k]); }
function chooseWeather(k) { sky.setWeatherMode(k, true); store(WX_KEY, k); syncOptions(); refreshSky(); }
// the browser can suspend the sound (another tab, an audio device change): any key or click brings it back
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (audio.ctx && audio.ctx.state !== 'running' && !game.paused && !player?.isOpen()) audio.ctx.resume().catch(() => {}); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && audio.ctx && audio.ctx.state !== 'running' && !game.paused && !player?.isOpen()) audio.ctx.resume().catch(() => {}); });
function initAudioQuiet() { try { if (!audio.ctx) initAudio(); else if (!game.paused) audio.ctx.resume(); } catch (e) { /* audio unavailable */ } }
// keyboard shortcuts still work in flight
const BIRD_ORDER = GROUPS.flatMap((g) => Object.keys(SPECIES).filter((k) => SPECIES[k].group === g));
function cycleTime() { const keys = Object.keys(TIMES); pickTime(keys[(keys.indexOf(sky.timeMode) + 1) % keys.length]); }
function cycleBird() { chooseBird(BIRD_ORDER[(BIRD_ORDER.indexOf(flock.speciesName) + 1) % BIRD_ORDER.length], true); }
const goalEl = document.getElementById('goal');
function updateBirdBtn() { syncOptions(); }
document.getElementById('chap-name').textContent = NAME;
document.getElementById('credit').textContent = CREDIT;
// every map's data sources (Settings > Credits), not only this map's
(async () => {
  const list = document.getElementById('map-credits');
  if (!list) return;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rows = await Promise.all(MAPS.filter((m) => !m.disabled && m.id !== 'school').map(async (m) => {
    try { const j = await fetch(new URL(`data/${m.id}/meta.json`, document.baseURI)).then((r) => (r.ok ? r.json() : null)); return j && j.credit ? `<li><b>${esc(m.name)}</b>: ${esc(j.credit)}</li>` : ''; } catch (e) { return ''; }
  }));
  list.innerHTML = rows.join('');
})();
// bird photo credits (Wikimedia Commons photographers and licences)
fetch(new URL('data/birds/photos.json', document.baseURI)).then((r) => r.json()).then((m) => {
  const list = document.getElementById('photo-credits');
  if (!list) return;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  list.innerHTML = m.order.map((k) => { const [who, lic, file, url] = m.credits[k]; return `<li>${SPECIES[k] ? SPECIES[k].label : k === 'peregrine' ? 'Peregrine falcon (predator)' : k}: <a href="${url || `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`}" target="_blank" rel="noopener">${esc(who)}</a> · ${esc(lic)}</li>`; }).join('');
}).catch(() => {});
// bird sound credits (xeno-canto recordists and licences)
loadSoundManifest().then((m) => {
  const list = document.getElementById('sound-credits');
  if (!list) return;
  const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const licUrl = (l) => (l === 'cc0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : `https://creativecommons.org/licenses/${l}/`);
  const licTxt = (l) => (l === 'cc0' ? 'CC0' : 'CC ' + l.toUpperCase().replace('/', ' '));
  const src = (r) => {
    const name = r.src === 'inat' ? `iNaturalist ${r.id}` : `XC${r.xc || r.id}`;
    const url = r.url || `https://xeno-canto.org/${r.xc || r.id}`;
    const who = String(r.who || '').replace(/^\(c\)\s*/i, '').replace(/,\s*some rights reserved.*$/i, '').replace(/,\s*no rights reserved.*$/i, '');
    return `<a href="${url}" target="_blank" rel="noopener">${name}</a> · ${esc(who)} · <a href="${licUrl(r.lic)}" target="_blank" rel="noopener">${licTxt(r.lic)}</a>${r.species ? ` (stand-in: ${esc(r.species)})` : ''}`;
  };
  list.innerHTML = Object.entries(m).map(([k, c]) => `<li>${SPECIES[k] ? SPECIES[k].label : k === 'peregrine' ? 'Peregrine falcon (predator)' : k}: ${(c.sources || []).map(src).join('; ')}</li>`).join('');
}); document.getElementById('credit2').textContent = CREDIT;
document.getElementById('again').addEventListener('click', () => startFlight(true));
// how a stage ends (ending.js), and the rivers of air along the way (currents.js)
const currents = new Currents((m) => toast(m));
if (HALF_OK) movers = new Movers(scene);
// what stands between the eye and a mark: the land, and the Canyon's floating mountains
marks = new BirdMarks(renderer, uniforms, (x, y, z) => { if (y < groundAt(x, z)) return true; if (wonders && wonders.near) for (const f of wonders.near(x, z)) { if (f.kind === 'tree') continue; const v = wonders.span(f, x, z, y); if (v && y < v[0] && y > v[1]) return true; } return false; }); { const m = readStore('gw-marks', 'gold'), n = (k, r) => Math.min(r.max, Math.max(r.min, +readStore(k, '1') || 1)); marks.look = LOOKS.some(([k]) => k === m) ? m : 'gold'; marks.bright = n('gw-marks-bright', BRIGHT); marks.size = n('gw-marks-size', SIZE); }      // rings round the birds that can join (Settings > Bird)
const VERSION = (import.meta.url.match(/index-([\w-]+)\.js/) || [])[1] || 'dev';
const visits = countVisits(FEEDBACK_URL, () => ({ map: CHAPTER, flying: game.mode === 'fly' && !game.paused, birds: flock.gathered + 1, reached: game.arrived || game.free, device: isMobile ? 'Phone or tablet' : 'Computer', quality: gfxChoice, version: VERSION }));
const ending = new Ending({ game, camera, flock, sky, uniforms, wonders, lapland, maps: MAPS, get audio() { audio.vol = vol; return audio; }, goTo,
  stats: () => ({ birds: `${flock.gathered + 1} of ${flock.total + 1}`, thermals: String(flock.thermalsRidden), lost: predators.who ? `${predators.lost}${predators.scattered ? ` (${predators.scattered} scattered)` : ''}` : 'none here', time: fmt(game.t) }),
  titles: titlesHTML, quiet: () => { if (audio.music) audio.music.setLevel(0.0001, 0.8); if (ending.music) ending.music.stop(); }, unhush: () => { if (audio.music) { audio.music.start(0.0001); audio.music.setLevel(vol.music, 6); } } });
// the film score on its own (Settings > Audio > Music): the flight sleeps meanwhile, sound and picture
let slept = false;
player = musicPlayer({ map: CHAPTER, playing: () => { const m = audio.music; return m && m.score && m.cur ? m.score.parts[m.m].id : ''; },
  onOpen: () => { settings.close(); slept = !!audio.ctx && audio.ctx.state === 'running'; if (slept) audio.ctx.suspend(); },
  onClose: () => { if (slept && !game.paused) audio.ctx.resume(); document.getElementById(game.paused ? 'resume' : 'start').focus({ preventScroll: true }); } });
// the end credits once more (Settings > Credits), over the land you are on; a flight that was going on is there again afterwards
function playCredits() {
  if (ending.again) return; settings.close(); if (document.activeElement) document.activeElement.blur(); initAudio(); if (ending.on) { setPaused(false); ending._titles(); return; }
  const was = game.paused, snap = was ? snapshot() : null, tod = sky.tod, arrived = game.arrived; pauseEl.classList.add('hidden'); titleEl.classList.add('hidden'); game.paused = false; if (audio.music) audio.music.setLevel(0.0001, 0.1);
  ending.replay(() => {
    rig.init = false; sky.tod = tod; applyVolumes(); if (!was) { titleEl.classList.remove('hidden'); document.getElementById('start').focus({ preventScroll: true }); return; }
    resumeTold = true; flock.reset(); takeUp(snap); game.mode = 'fly'; game.arrived = arrived;
    let n = 0; const still = () => { if (++n < 4) requestAnimationFrame(still); else if (game.mode === 'fly') { setPaused(true); document.getElementById('resume').focus({ preventScroll: true }); } }; requestAnimationFrame(still);      // a few frames, so the birds are back in their places
  });
}
// ---- what crosses your way: every one of a map's aircraft, ships and visitors at least once in a flight (programme.js)
const planned = (on) => { if (visitors) visitors.wait = on ? Infinity : 60; else if (!air44) aircraft.wait = on ? Infinity : 60; if (air44) air44.planned = on; if (lapland) lapland.life.next = on ? Infinity : 420; };
const send = (id) => () => aircraft.send(id, flock.anchor, camera), wars = (id) => () => air44.send(id), guest = (id) => () => visitors.summon(id);
const programme = CHAPTER === 'school' ? null
  : lapland ? new Programme([{ id: 'heli', at: 0.17, run: () => lapland.life.joy.flyBy() }, { id: 'sleigh', at: 0.36, run: () => { if (lapland.life.fly) return false; lapland.life._sleigh(flock.anchor, uniforms.uTime.value); toast('Sleigh bells…'); return true; } }, { id: 'heli2', at: 0.66, run: () => lapland.life.joy.flyBy() }], { slow: 150 })
  : visitors ? new Programme([['scouts', 0.06], ['archaeopteryx', 0.17], ['cruiser', 0.29], ['pterosaurs', 0.41], ['ark', 0.53], ['hangar', 0.67]].map(([id, at]) => ({ id, at, gap: 12, run: guest(id) })), { slow: 70, busy: () => !visitors.enabled || visitors.cur || visitors.hold || (marvels && (marvels.chase || marvels.show)) })
  : air44 ? new Programme([['glider', 0.07], ['fHead', 0.15], ['para', 0.23], ['bHead', 0.31], ['fBehind', 0.4], ['me262', 0.48], ['bBehind', 0.56], ['ho229', 0.65], ['ju287', 0.73], ['glider', 0.82]].map(([id, at]) => ({ id, at, gap: 9, run: wars(id) })), { slow: 34 })
  : new Programme([['glider', 0.05], ['heli', 0.2], ['airliner', 0.36], ['jets', 0.52], ['heli', 0.7], ['glider', 0.84]].map(([id, at]) => ({ id, at, gap: 12, run: send(id) })), { slow: 75, busy: () => !aircraft.enabled || !!aircraft.cur });
if (CHAPTER === 'school') { aircraft.wait = Infinity; balloons.enabled = false; } else planned(true);
const callHint = () => { if (game.mode !== 'fly' || (visitors && visitors.cur)) return; longToast(inputMode === 'touch' ? '✦ calls something across your way' : inputMode === 'pad' ? 'X calls something across your way' : 'Q calls something across your way', 3200); };
// First Flight: the controls, one at a time
const school = CHAPTER === 'school' ? new School({ input, flock, rig, game, bigMap, mode: () => inputMode, stick: () => controls.touch().layout === 'pad', key: (a) => controls.keys()[a].filter(Boolean).slice(0, 2).map((c) => `<kbd>${keyName(c)}</kbd>`).join(' or '), mapSeen: () => game.maps || 0, called: () => game.called || 0, leave: () => { learn(); goTo('kander'); }, good: () => chime([523.25, 659.25], 0.022, 1),
  bring: (side = 40) => { const A = flock.anchor, L = flock.birds.filter((b) => b.kind === 'lone').sort((a, b) => a.pos.distanceTo(A.pos) - b.pos.distanceTo(A.pos))[0]; if (!L) return; const hx = Math.sin(A.heading), hz = -Math.cos(A.heading); flock.makeLone(L, { x: A.pos.x + hx * 460 - hz * side, z: A.pos.z + hz * 460 + hx * side }); } }) : null;
{ const go = document.querySelector('.title-actions'); if (school) { const k = document.createElement('button'); k.type = 'button'; k.className = 'link skip-school'; k.textContent = 'Skip the tutorial, start the journey'; k.addEventListener('click', () => { learn(); goTo('kander'); }); go.insertAdjacentElement('afterend', k); } else learn(); }
// the radar opens the map when you tap it
document.getElementById('hud').addEventListener('click', () => { if (game.mode === 'fly' && !bigMap.open) toggleMap(); });
// stay a while: the card goes, and the flock is yours again over this place; the way on waits in the corner
document.getElementById('stay').addEventListener('click', () => { summaryEl.classList.add('hidden'); game.mode = 'fly'; game.arrived = false; game.free = true; ending.free(); });

canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); toast('Graphics reset…'); });
canvas.addEventListener('webglcontextrestored', () => location.reload());

// ---------------------------------------------------------------- perf: dynamic render scale
const frameMs = [];
let perfAcc = 0, calmSecs = 0, fpsShown = 0, p95Shown = 0, cooldown = 0, raisedAgo = 99;
let refreshMs = 16.7, gfxMode = 'sharp';
gfxMode = ['smooth', 'fast', 'ultra'].includes(gfxSaved) ? gfxSaved : 'sharp'; if (ULTRA && wonders) wonders.ultra();
let slowSecs = 0, slowTold = false;
const SOFTEST = PHONE_PLUS ? 0.4 : 0.5; if (FAST) renderScale = PHONE_PLUS ? 0.6 : 0.7; else if (INTEGRATED && !ULTRA) renderScale = TAA ? 0.7 : 0.8;
// Settings (from the title screen and the pause menu): 3D river, 3D trees, 3D buildings, road and
// rail traffic and boats on or off. Off skips drawing (and building) them entirely, for frame rate. Remembered between visits.
const show3D = { trees: true, bldg: true, river: true, traffic: true, boats: true };
for (const k of ['trees', 'bldg', 'river', 'traffic', 'boats']) try { show3D[k] = localStorage.getItem('gw-' + k) !== 'off'; } catch (e) { /* storage unavailable */ }
// light (lightfx.js): what this device starts with, until the player says otherwise
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LIGHT = { blur: !isMobile && !FAST && !CALM, soft: false, close: false, film: true, rays: !isMobile, mirror: true, shade: !isMobile, bounce: true, deep: !isMobile && !FAST && !INTEGRATED && !SOFTWARE_GPU, ao: !isMobile && (!FAST || ['kander', 'crater', 'school'].includes(CHAPTER)) }, ownLight = {};
for (const k in LIGHT) { let v = null; try { v = localStorage.getItem('gw-' + k); } catch (e) { /* storage unavailable */ } ownLight[k] = !!v; show3D[k] = v ? v !== 'off' : LIGHT[k]; }
// a computer that stays below 25 fps even with the picture at its softest: the light it started with goes, one part at a time (never what the
// player chose). A part whose going makes no difference comes back: then something else is the brake, a 30 fps power saver for one
let strainSecs = 0, easing = null; const easeTried = new Set(); function easeLight(mean, softest) {
  const set = (k, v) => { show3D[k] = v; apply3D(); if (settings) settings.sync(); };
  if (easing) { if (game.mode !== 'fly' || ++easing.t < 8) return; if (mean > easing.mean * 0.9 && !ownLight[easing.k]) set(easing.k, true); else console.info('light: ' + easing.k + ' stays off, this device is short of time'); easing = null; strainSecs = 0; return; }
  strainSecs = softest && mean > 40 && game.mode === 'fly' ? strainSecs + 1 : Math.max(0, strainSecs - 1); if (strainSecs < 8) return; strainSecs = 0;
  const k = ['deep', 'soft', 'blur', 'ao', 'shade', 'rays'].find((x) => show3D[x] && !ownLight[x] && !easeTried.has(x)); if (!k) { if (trees && trees.wood && treeDist > 800 && !ownTrees) { treeDist = Math.max(600, Math.round(treeDist * 0.6)); if (settings) settings.sync(); console.info('trees: drawn out to ' + treeDist + ' m, this device is short of time'); } return; } easeTried.add(k); easing = { k, mean, t: 0 }; set(k, false);
}
// grass, flowers and stones round the bird (cover.js): how much of them
const COVERS = [['off', 'Off'], ['light', 'Light'], ['full', 'Full']]; let coverSize = isMobile && !PHONE_PLUS ? 'off' : FAST || INTEGRATED || isMobile ? 'light' : 'full'; try { const v = localStorage.getItem('gw-cover'); if (COVERS.some((c) => c[0] === v)) coverSize = v; } catch (e) { /* storage unavailable */ }
const cover = Cover.has(CHAPTER) && built.chunksIn && HALF_OK ? new Cover(scene, uniforms, built, CHAPTER, coverSize) : null; markLayer('cover');
const apply3D = () => {
  uniforms.uMirror.value = show3D.mirror ? (FAST || isMobile ? 14 : 22) : 0;
  if (trees) trees.group.visible = show3D.trees;
  if (buildings) buildings.group.visible = show3D.bldg;
  if (river3d) river3d.setEnabled(show3D.river);
  if (living && living.setTraffic) living.setTraffic(show3D.traffic);
  if (boats) boats.setEnabled(show3D.boats);
};
apply3D();
// the mountains' shadow where there are mountains, and what trees and houses cast (the Canyon and Lapland have shadows of their own)
if (HALF_OK && ['kander', 'crater', 'school'].includes(CHAPTER)) landShade = new LandShade(uniforms);
if (HALF_OK && !isMobile) deep = new DeepClouds(scene, uniforms, clouds, FAST || INTEGRATED ? { steps: 36, div: 2.8 } : ULTRA ? { steps: 72, div: 2 } : {});
if (HALF_OK && PHOTO) { const rect = new THREE.Vector4(PHOTO.x0, PHOTO.z0, PHOTO.w, PHOTO.h); bounce = new Bounce(uniforms, () => (overviewReady ? { tex: photoTex, rect } : null), { snow: lapland ? 1 : 0, phone: isMobile }); flock.bounce = bounce; }
if (HALF_OK && !wonders && !lapland && !isMobile && (trees || buildings)) castShade = new CastShade(uniforms, trees, buildings);
// ---- the Settings panel
settings = buildSettings({
  species: SPECIES, groups: GROUPS, maps: MAPS,
  seasons: SEASONS.map((k) => [k, SEASON_LABELS[k]]),
  times: Object.keys(TIMES).map((k) => [k, TIME_LABELS[k]]),
  weathers: Object.entries(WEATHER_OPTS), weatherOff: (k) => !weatherFits(k, sky.season), weatherNote: () => ({ summer: 'No snowfall in summer: choose another season for it.', winter: 'In winter it is too cold for rain: it falls as snow.' })[sky.season] || '',
  get: () => ({ bird: flock.speciesName, season: sky.season, time: sky.timeMode || 'cycle', weather: sky.weatherMode || 'auto', map: curMap }),
  inFlight: () => game.mode === 'fly',
  progress: { line: progressStore.line, any: progressStore.any, keeps: KEEPS, forget: () => { progressStore.forget(); if (game.mode === 'title') { const had = !!resume; resume = null; if (had) { flock.reset(); rig.init = false; } } paintStart(); } },
  on: {
    bird: (k) => chooseBird(k, game.mode === 'fly'), season: chooseSeason, time: (k) => pickTime(k, true), weather: chooseWeather,
    map: (id) => goTo(id),
  },
  gfxAutoLabel: () => `Auto (${{ sharp: 'Sharp', smooth: 'Smooth', fast: 'Fast' }[autoTier]} for this device)`,
  gfx: { get: () => gfxChoice, set: (v) => { gfxChoice = v; if (v === 'auto') v = autoTier; const was = gfxMode; gfxMode = v; store('gw-gfx', gfxChoice); calmSecs = 0; cooldown = 0; if (gfxMode === 'sharp' && renderScale < 0.6) { renderScale = 0.6; applyPixelRatio(); resize(); } if ((v === 'fast') !== (was === 'fast') || (v === 'fast') !== FAST || (v === 'ultra') !== ULTRA) longToast('Quality changes fully on the next start (reload the page)', 4000); } },
  comp: { na: PHOTO_FMT ? null : 'Not available on this graphics chip', phone: PHOTO_FMT === 'etc', get: () => (COMP_SET ? 'on' : 'off'), set: (v) => { COMP_SET = v === 'on'; store('gw-comp', v); longToast('Photo compression changes on the next start (reload the page)', 4000); } },
  bsize: { get: birdSizeMode, set: (v) => { setBirdSizeMode(v); flock.rebuildMeshes(); rig.zoomPreview = 3; } },
  // World > Bird size: a log slider (fine control near life size), rebuilt a moment after you stop dragging
  birdScale: {
    get: birdSize,
    toSlider: (v) => Math.log(v / BIRD_SIZE_MIN) / Math.log(BIRD_SIZE_MAX / BIRD_SIZE_MIN),
    fromSlider: (t) => BIRD_SIZE_MIN * Math.pow(BIRD_SIZE_MAX / BIRD_SIZE_MIN, t),
    set: (v) => { setBirdSize(v); clearTimeout(sizeT); sizeT = setTimeout(() => { flock.rebuildMeshes(); rig.zoomPreview = 3; }, 250); },
    label: (v) => { const k = lifeTimes(flock.spec) * v / birdSize(); return `${k < 10 ? k.toFixed(1) : Math.round(k)}× life size`; },
    hint: (v) => (Math.abs(v - BIRD_SIZE_DEFAULT) < 0.03 ? 'Default: easy to follow while flying fast'
      : v < 0.2 ? 'Realistic: close to life size (small birds stay a little larger so they can be seen)'
        : v > 0.95 ? 'Large (classic): the original game size' : v < BIRD_SIZE_DEFAULT ? 'Smaller than default, nearer real size' : 'Larger than default'),
  },
  // World > Flight speed: the flock's cruising speed
  speed: {
    get: () => Flock.cruise,
    set: (v) => { Flock.cruise = v; store('gw-speed', String(v)); },
    label: (v) => `${v} m/s (${Math.round(v * 3.6)} km/h)`,
    hint: (v) => (v === 42 ? 'Default: game speed, about twice a real bird' : v <= 23 ? 'Realistic: real birds cruise at 8-23 m/s, so stages take longer'
      : v > 42 ? 'Faster than default' : 'Between realistic and default'),
  },
  tutorial: { thumb: MAPS[0].thumb, here: CHAPTER === 'school', go: () => goTo('school'), steps: ['Turn, climb, dive and boost', 'Call the flock to a place, and let the wind carry it', 'Gather lone birds and ride warm air', 'Change the camera and open the map', 'Call something across your way', 'Pause, and make the game yours'] },
  cam: { get: () => rig.view, set: (v) => setView(v) },
  cover: { list: COVERS, get: () => coverSize, set: (v) => { coverSize = v; store('gw-cover', v); if (cover) cover.set(v); if (game.paused) { if (cover) cover.update(camera.position, camera, renderer.domElement.height * renderScale); present(); } }, na: cover ? null : lapland ? 'Deep snow covers the ground on this map.' : 'This map has grass and stones of its own.' },
  treeDist: trees ? { get: () => treeDist, set: (m) => { treeDist = m; ownTrees = true; store('gw-treedist', String(m)); } } : null,
  bldgDist: buildings ? { get: () => bldgDist, set: (m) => { bldgDist = m; store('gw-bldgdist', String(m)); } } : null,
  marks: { looks: LOOKS, bright: BRIGHT, size: SIZE, get: () => ({ look: marks.look, bright: marks.bright, size: marks.size }), set: (k, v) => { marks[k] = v; store(k === 'look' ? 'gw-marks' : 'gw-marks-' + k, String(v)); if (game.paused) present(); } },
  stats: visits || { get: visitsOn, set: (v) => store('gw-count', v ? 'on' : 'off') },
  tone: { list: TONES, get: () => tone.id, set: setTone },
  hdr: hdr && { levels: HDR_LEVELS, na: () => hdr.na() || hdr.err || null, on: () => hdr.want && !hdr.na() && !hdr.err, set: (v) => { store('gw-hdr', v ? 'on' : 'off'); hdr.set(v); }, level: () => hdrLevel, setLevel: (v) => { hdrLevel = v; store('gw-hdr-level', v); hdrStops(); if (game.paused) present(); }, sure: () => hdr.screen, told: (f) => { hdr.told = f; } },
  perf: { get: () => !statsEl.classList.contains('hidden'), set: showPerf },
  feedback: () => ({ map: MAPS.find((m) => m.id === CHAPTER)?.name || CHAPTER, device: isMobile ? 'Phone or tablet' : 'Computer', screen: `${innerWidth} x ${innerHeight}`, quality: gfxChoice, version: VERSION }),
  show3D, set3D: (k, v) => { show3D[k] = v; if (k in ownLight) ownLight[k] = true; store('gw-' + k, v ? 'on' : 'off'); apply3D(); if (game.paused) present(); },
  toggles: [
    { key: 'trees', label: '3D trees' }, { key: 'bldg', label: '3D buildings' }, { key: 'river', label: '3D river', hint: 'Moving water surface' },
    { key: 'film', label: 'Film colours', hint: 'Each map has its own mood' }, { key: 'rays', label: 'Rays of sun', hint: 'When the sun is low and ahead of you' }, ...(landShade ? [{ key: 'mirror', label: 'Mountains mirrored in the lakes' }] : []), { key: 'shade', label: 'Shadows', hint: 'Of mountains, trees and houses' }, ...(deep ? [{ key: 'deep', label: 'Clouds with depth', hint: 'Best on a strong computer; costs some frame rate' }] : []), { key: 'bounce', label: 'Bounced light', hint: 'The land lights what stands on it' }, { key: 'ao', label: 'Soft shade in corners', hint: 'Under trees, between houses, in cracks' },
    ...(lens ? [{ key: 'blur', label: 'Flight motion blur', hint: 'The land streaks past you' }, { key: 'soft', label: 'Soft background', hint: 'Far land out of focus' }] : []), { key: 'close', label: 'Closer camera', hint: 'Right behind your bird' },
    { key: 'traffic', label: 'Road and rail traffic' }, { key: 'boats', label: 'Boats on the lakes' },
  ],
  controls: { api: controls, actions: ACTIONS, keyName, fixed: FIXED_KEYS, isTouch: isMobile, edit: () => layoutEd.open() },
  world: {
    pred: { get: () => predators.level, set: (v) => { store('gw-pred', v); predators.setLevel(v, flock.speciesName); } },
    air: { na: PERIOD ? 'Not available for this map' : null, get: () => (aircraft.enabled ? 'on' : 'off'), set: (v) => { aircraft.enabled = !PERIOD && !lapland && v === 'on'; store('gw-air', v); } },
    balloons: { na: NO_BALLOONS ? 'Not available for this map' : null, get: () => (balloons.enabled ? 'on' : 'off'), set: (v) => { if (NO_BALLOONS) return; balloons.enabled = v === 'on'; store('gw-balloons', v); } },
  },
  player: () => player.open(), credits: () => playCredits(),
  audio: {
    vol, muted: () => audio.muted, setMuted: (m) => setMuted(m),
    space: { get: () => spaceMode, set: setSpace, walk: (say) => walkRound(spaceMode, 0.875 * vol.master, say) },
    setVol: (k, v) => { vol[k] = v; applyVolumes(); store('gw-mix', JSON.stringify(vol)); },
    reset: () => { Object.assign(vol, MIX); applyVolumes(); store('gw-mix', JSON.stringify(vol)); },
    buses: [
      { key: 'master', label: 'Master volume' }, { key: 'music', label: 'Music' }, { key: 'birds', label: 'Bird calls' }, { key: 'amb', label: 'Nature and ambience' },
      { key: 'fx', label: 'Effects' }, ...(lapland ? [{ key: 'tunes', label: 'Carols at the homes' }] : []),
    ],
  },
});
for (const id of ['title-settings', 'pause-settings']) document.getElementById(id).addEventListener('click', () => settings.open());
document.getElementById('pause-help').addEventListener('click', () => settings.open('help'));   // pause menu: how to play, controls and credits
document.getElementById('title-summary').addEventListener('click', () => settings.open('bird'));
document.getElementById('pause-summary').addEventListener('click', () => settings.open('bird'));
syncOptions();
function perf(dtMs) {
  frameMs.push(dtMs); if (frameMs.length > 120) frameMs.shift();
  perfAcc += dtMs;
  if (perfAcc < 1000) return;
  perfAcc = 0;
  const s = [...frameMs].sort((a, b) => a - b);
  const p95 = s[Math.floor(s.length * 0.95)] || 16;
  fpsShown = Math.round(1000 / (s.reduce((a, b) => a + b, 0) / s.length));
  p95Shown = p95;
  if (params.get('scale')) return; // fixed scale for benchmarking
  const mean = s.reduce((x, y) => x + y, 0) / s.length;
  // Step down only when clearly below ~50 fps; step back up after a few smooth seconds. "Smooth"
  // means holding the display's refresh (16.7 ms on a 60 Hz screen counts as smooth: the old
  // 15.5 ms test could never pass there, so one slow moment left the game blurry for good).
  // If stepping up makes it slow again, wait longer before the next try.
  cooldown = Math.max(0, cooldown - 1);
  // the screen's refresh interval, from the quickest frames seen (8.3 ms at 120 Hz, 6.9 at 144)
  const quick = s[Math.floor(s.length * 0.1)] || 16.7;
  refreshMs = Math.min(refreshMs * 1.002 + 0.0001, Math.max(5.5, quick));
  easeLight(mean, renderScale <= (gfxMode === 'ultra' ? 0.81 : gfxMode === 'sharp' && !TAA ? 0.61 : gfxMode === 'fast' ? SOFTEST + 0.01 : 0.51));
  // persistently slow even at the lowest resolution: say so once, with what to try
  if (mean > 45 && renderScale <= (gfxMode === 'ultra' ? 0.81 : gfxMode === 'sharp' ? 0.61 : gfxMode === 'smooth' ? 0.51 : SOFTEST + 0.01)) slowSecs++; else slowSecs = Math.max(0, slowSecs - 1);
  if (slowSecs >= 8 && !slowTold && game.mode === 'fly') {
    slowTold = true;
    // on Auto: this device is slower than its chip suggested, so the next start uses Fast
    if (gfxChoice === 'auto' && autoTier !== 'fast') { autoTier = 'fast'; store('gw-autotier', 'fast'); longToast('Running slowly here: Auto quality will use Fast from the next start', 7000); }
    else longToast(GPU_SOFTWARE ? 'The browser is not using your graphics card. In Chrome: Settings › System › turn on "Use graphics acceleration when available", then restart Chrome.'
      : gfxMode !== 'fast' ? 'Running slowly on this graphics chip. Try Settings › Graphics › Quality › Fast, then reload.' : 'Running slowly on this graphics chip (' + GPU_SHORT + '). Turning off 3D trees, river and traffic helps.', 9000);
  }
  if (gfxMode === 'fast') {
    // Fast: down to 50% resolution to stay near 30-60 fps on built-in laptop graphics
    if (PHONE_PLUS) {      // a phone warms up and slows down as it plays: smaller steps, and a longer wait each time a sharper picture proved too much
      if (mean > 20.5 && renderScale > SOFTEST + 0.01) { if (raisedAgo < 6) cooldown = Math.min(120, (cooldown || 10) * 2); renderScale = Math.max(SOFTEST, renderScale - (mean > 28 ? 0.1 : 0.05)); resize(); calmSecs = 0; raisedAgo = 99; }
      else if (mean < 17.8 && p95 < 24) { if (++calmSecs >= 6 && renderScale < 0.85 && !cooldown) { renderScale = Math.min(0.85, renderScale + 0.05); resize(); calmSecs = 0; raisedAgo = 0; } }
      else calmSecs = 0;
      raisedAgo++; return;
    }
    if (mean > 22 && renderScale > 0.5) { renderScale = Math.max(0.5, renderScale - 0.1); applyPixelRatio(); resize(); calmSecs = 0; }
    else if (mean < 17.8 && p95 < 24) { if (++calmSecs >= 5 && renderScale < 1) { renderScale = Math.min(1, renderScale + 0.1); applyPixelRatio(); resize(); calmSecs = 0; } }
    else calmSecs = 0;
    return;
  }
  if (gfxMode === 'smooth') {
    // Smooth: hold the screen's full refresh rate (up to 120+ fps), trading resolution down to 50%
    if (mean > refreshMs * 1.14 && renderScale > 0.5) {
      if (raisedAgo < 4) cooldown = Math.min(60, (cooldown || 6) * 2);
      renderScale = Math.max(0.5, renderScale - 0.1); applyPixelRatio(); resize(); calmSecs = 0; raisedAgo = 99;
    } else if (mean < refreshMs * 1.05) {
      calmSecs++;
      if (calmSecs >= 3 && renderScale < 1 && !cooldown) { renderScale = Math.min(1, renderScale + 0.1); applyPixelRatio(); resize(); calmSecs = 0; raisedAgo = 0; }
    } else calmSecs = 0;
    raisedAgo++;
    return;
  }
  const floor = gfxMode === 'ultra' ? 0.8 : TAA ? 0.5 : 0.6;
  if (mean > 20.5 && renderScale > floor + 0.01) {
    if (raisedAgo < 4) cooldown = Math.min(60, (cooldown || 8) * 2);
    renderScale = Math.max(floor, renderScale - 0.1); applyPixelRatio(); resize(); calmSecs = 0; raisedAgo = 99;
  } else if (mean < 17.8 && p95 < 24) {
    calmSecs++;
    if (calmSecs >= 4 && renderScale < 1 && !cooldown) { renderScale = Math.min(1, renderScale + 0.1); applyPixelRatio(); resize(); calmSecs = 0; raisedAgo = 0; }
  } else calmSecs = 0;
  raisedAgo++;
}
if (params.get('scale')) { renderScale = Math.max(0.3, Math.min(1, +params.get('scale'))); applyPixelRatio(); }

// ---------------------------------------------------------------- loop
// ---- predator events: warnings, alarm calls, losses
function predatorEvent(kind, d) {
  const H = predators.who && HUNTERS[predators.who.type], hk = predators.who && predators.who.type;
  const snd = audio.ctx && !audio.muted;
  if (kind === 'spotted') toast(predators.who.rival ? `A ${H.label.toLowerCase()} guards this ground · get clear` : `A ${H.label.toLowerCase()} hunts here · keep moving, get clear`);
  if (kind === 'stalk' && snd) {
    loadClip(audio.ctx, hk);
    playCall(audio.ctx, audio.birds, hk, H, 0.09, { pan: 0.4 });
    for (let i = 0; i < 3; i++) setTimeout(() => playCall(audio.ctx, audio.birds, flock.speciesName, flock.spec, 0.12, { pan: (Math.random() - 0.5) * 0.8 }), 300 + i * 260);
  }
  if (kind === 'caught') {
    feathers.burst(d.victim.pos, flock.spec);
    toast(`A bird was taken · ${flock.gathered + 1} left in the flock`);
    buzz([30, 40, 30]);
  }
  if (kind === 'scatter') { feathers.burst(d.victim.pos, flock.spec, 6); toast('A bird scattered · it may rejoin further along'); }
}
balloons.onHit = (b, strength, d, bird) => {
  flock.stall(bird, 0.5 + strength);
  if (!audio.ctx || audio.muted) return;
  const dx = b.x - camera.position.x, dz = b.z - camera.position.z;
  balloonKnock(audio.ctx, audio.fx, strength, Math.max(-1, Math.min(1, (dx * camRight.x + dz * camRight.z) / 300)));
};
const marvels = wonders && visitors ? new Marvels({ scene, uniforms, wonders, visitors, base: `data/${CHAPTER}/`, sky, toast: (m) => longToast(m, 3400), thunder, audio, lakes: wonders.lakes }) : null; if (marvels) window.__marvels = marvels;
if (visitors) { visitors.onThrough = () => { toast('Straight through the Ark'); chime(inTune([261.63, 329.63, 392]).slice(0, 3).map((f) => f * 2), 0.035, 2); }; visitors.onArrive = (name) => toast(name);
  setInterval(() => { for (const t of visitors.fresh) { visitors.fresh.delete(t); try { renderer.initTexture(t); } catch (e) { /* sent when first drawn */ } break; } }, 450);
  // built quietly one by one in the first half minute, so the first summons doesn't hitch
  SUMMON.forEach((t, i) => setTimeout(() => { const o = visitors._make(t); try { renderer.compile(o.g, camera, scene); } catch (e) { /* compiled when first drawn */ } setTimeout(() => visitors.warm(t, camera), 1500); }, 7000 + i * 3500)); }
aircraft.onWake = () => toast('Rough air · wake turbulence');
let lastAirHit = -99;
aircraft.onHit = (type) => { if (game.t - lastAirHit > 8) { lastAirHit = game.t; toast(type === 'glider' ? 'A bird brushed the glider\'s wing' : 'A bird struck the aircraft'); } };
// the predator on screen: a red ring round it, or an arrow at the screen edge pointing to it
const threatEl = document.getElementById('threat');
const _tp = new THREE.Vector3();
function updateThreat() {
  const th = game.mode === 'fly' ? (marvels && marvels.threat()) || predators.threat() : null;
  if (!th) { threatEl.className = ''; return; }
  _tp.set(th.x, th.y, th.z).project(camera);
  const w = innerWidth, h = innerHeight, behind = _tp.z > 1;
  let x = (_tp.x * 0.5 + 0.5) * w, y = (-_tp.y * 0.5 + 0.5) * h;
  const on = !behind && x > 30 && x < w - 30 && y > 30 && y < h - 30;
  if (on) { threatEl.className = 'show ring' + (th.state === 'attack' ? ' hot' : ''); threatEl.style.transform = `translate(${x}px, ${y}px)`; return; }
  if (behind) { x = w - x; y = h - y; }
  const cx = w / 2, cy = h / 2, dx = x - cx, dy = y - cy, k = Math.min((w / 2 - 34) / Math.abs(dx || 1e-6), (h / 2 - 34) / Math.abs(dy || 1e-6));
  const an = Math.atan2(dy, dx);
  threatEl.className = 'show edge' + (th.state === 'attack' ? ' hot' : '');
  threatEl.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px) rotate(${an}rad)`;
}

const laplandState = {};
const timer = new THREE.Timer();
timer.connect(document); // Page Visibility: no physics jump after a tab switch
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
paintStart();

// sky reflections on the aircraft follow the sky (refreshed while one is about)
let envAt = -1e9;
function aircraftEnv(t) {
  if (visitors || (!aircraft.cur && t !== -1) || t - envAt < 20) return;
  envAt = t;
  const sk = uniforms.uSkyColor.value, sun = uniforms.uSunColor.value;
  const top = new THREE.Color(sk.x * 0.9, sk.y * 0.95, sk.z * 1.1), hor = new THREE.Color(Math.min(1, sk.x * 1.05 + 0.05), Math.min(1, sk.y * 1.05 + 0.05), Math.min(1, sk.z * 1.05 + 0.05));
  const gr = new THREE.Color(0.16 + sun.x * 0.05, 0.17 + sun.y * 0.05, 0.13 + sun.z * 0.03);
  updateAircraftEnv(renderer, top, hor, gr);
}
// the loading bar finishes once the photos and the bird are in
let loadDone = false, warmth = 0;
// every material on the map is made ready behind the loading screen, also those still out of sight: made at first sight, each held the picture for up to a second
function warmUp() {
  if (warmth || !sceneRT) return; warmth = 1; const rt = renderer.getRenderTarget(), done = () => { warmth = 2; };
  const X = new THREE.Group(); X.visible = false; if (!visitors) { aircraftEnv(-1); X.add(warmAircraft(renderer, aircraft)); }
  if (trees && trees.wood) { for (const [g, m] of trees.warm()) X.add(new THREE.Mesh(g, m)); if (trees.wood.ready) for (const t of [trees.wood.uni.tColour.value, trees.wood.uni.tForm.value, trees.wood.all.tLeaf.value]) renderer.initTexture(t); if (river3d) X.add(new THREE.Mesh(trees.geo.spruce, river3d.first)); } scene.add(X); setTimeout(() => scene.remove(X), 0);
  renderer.setRenderTarget(sceneRT); try { renderer.compileAsync(scene, camera).then(done, done); } catch (e) { console.warn('warm-up: ' + e.message); done(); } renderer.setRenderTarget(rt);
}
function loadingTick() {
  // the title screen keeps loading the start of the city (in case the loading screen gave up waiting)
  if (loadDone && game.mode === 'title' && buildings && buildings.warm && show3D.bldg && (frameNo & 7) === 0) cityWarm(true);
  if (loadDone || !globalThis.__gwProgress) return;
  // the photos: the packs are in, the whole-map overview is decoded (until then the ground far off is
  // black), and every tile around the start is on the chip (given up on after 40 s)
  const photos = !!built.photosReady && (!PHOTO || overviewReady) && (!built.nearReady || performance.now() > 40000 || built.nearReady(beginAt().x, beginAt().z, 2200));
  const bird = !flock.P || !flock.P.waiting;
  // the forest around the start is grown before the game is shown (given up on after 30 s)
  const forest = (!trees || !show3D.trees || trees.readyNear(camera.position) || performance.now() > 30000) && (!buildings || !show3D.bldg || buildings.readyNear(camera.position) || performance.now() > 30000) && (!hedges || hedges.readyNear(camera.position) || performance.now() > 30000) && (!ww2 || ww2.ready || performance.now() > 30000) && (!lapland || lapland.ready || performance.now() > 30000);
  // never hold the title screen for more than ~45 s: on a slow connection the rest streams in
  // while the title shows (photos sharpen, trees appear)
  // (a map with a flying area downloads all its 3D city first: allowed up to 4 minutes)
  const late = performance.now() > (CORRIDOR ? 240000 : buildings && buildings.warm ? 75000 : 45000);
  let pre = true;
  if (CORRIDOR && buildings && buildings.preload && show3D.bldg) {
    const [d, t] = buildings.preload();
    pre = d >= t;
    if (!pre && !late && photos && bird) { globalThis.__gwProgress(0.88 + 0.07 * d / Math.max(1, t)); return; }
  }
  // the 3D city (Melbourne, Chicago): what the first seconds of the flight will show is loaded,
  // built and its textures uploaded before the title screen goes, so the start is sharp and smooth
  const city = !buildings || !buildings.warm || !show3D.bldg || (pre && cityWarm() === 0);
  if (photos && bird && forest) warmUp();
  const light = (!HALF_OK || !finish.waiting(show3D)) && warmth === 2 || performance.now() > 30000;
  if (((photos || !PHOTO) && bird && forest && city && light && (!scoreFiles || scoreFiles.first) && (birdPhotosReady() || performance.now() > 20000)) || (late && (!scoreFiles || scoreFiles.first || performance.now() > 120000))) { loadDone = true; globalThis.__gwProgress(1); }
  else if (photos && bird && forest && !city) globalThis.__gwProgress(0.95);
  else if (photos && bird) globalThis.__gwProgress(0.93);
  else if (photos) globalThis.__gwProgress(0.88);
}
// the flight's first camera spots: where the flock starts and behind it, at its height, and a
// few hundred metres along the route
// (what is waited for: the near part of the view at the start, ~20 MB; with more=true, also the wider
// area and the first 800 m, loaded behind the title screen without holding anything up)
function cityWarm(more = false) {
  const { x, z, heading } = beginAt(), fx = Math.sin(heading), fz = -Math.cos(heading);
  const y = groundAt(x, z) + 160;
  const n = buildings.warm([0, 250].map((d) => ({ x: x + fx * d, y, z: z + fz * d })), 0.6);
  // (a map with a flying area has all of it on hand already: nothing more to build ahead of time,
  // which only kept the Play button waiting while far-off pieces were decoded)
  if (more && n === 0 && !CORRIDOR) buildings.warm([-300, 0, 400, 800].map((d) => ({ x: x + fx * d, y, z: z + fz * d })));
  buildings.prerender(renderer, 10);   // textures to the GPU now (10 a frame behind the loading screen), not mid-flight
  return n;
}
let cpuMs = 0;
const pace = isMobile ? pacer() : null;
function frame(ts) {
  if (pace && !pace(ts)) return;
  if (player && player.isOpen()) { timer.update(ts); return; }      // music only: the land and the birds wait, and the graphics chip rests
  const t0 = performance.now();
  frameInner(ts);
  cpuMs += (performance.now() - t0 - cpuMs) * 0.1;
}
let firstFrames = 0, frameNo = 0;   // (frameNo: frames since the page opened)

function frameInner(ts) {
  frameNo++;
  if (firstFrames < 1 && globalThis.__gwProgress) { firstFrames++; globalThis.__gwProgress(0.83); }
  loadingTick();
  aircraftEnv(uniforms.uTime.value);
  timer.update(ts);
  const rawDt = timer.getDelta();
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.05) : 0.016;   // never negative or huge (tab switches, page changes)
  perf(rawDt * 1000);
  { const g = navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p) : null; if (g) padButtons(g); }
  if (game.paused) {                     // frozen: nothing moves while paused
    // ...except the camera, for a few seconds after the zoom is changed, so it shows at once
    if (rig.zoomPreview > 0) { rig.zoomPreview -= dt; updateCamera(dt * 1.6, rig.lastApproach || 0); }
    present(); return;
  }
  uniforms.uTime.value += dt;

  const A = flock.anchor;
  // keyboard / gamepad
  input.turn = (controls.held('right', keys) ? 1 : 0) - (controls.held('left', keys) ? 1 : 0);
  const pad = navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p) : null;
  if (pad && !pad.buttons[0]?.pressed) pad0 = false;
  input.boost = boostBtn || controls.held('boost', keys) || !!(pad && pad.buttons[0]?.pressed && !callsOpen() && !pad0);
  boostEl.style.setProperty('--stamina', A.stamina === undefined ? 1 : A.stamina.toFixed(3));
  boostEl.classList.toggle('tired', !!A.boostLock);
  input.pitch = (controls.held('up', keys) ? 1 : 0) - (controls.held('down', keys) ? 1 : 0);
  if (altBtn) input.pitch = altBtn;
  if (wheel.t > 0) { wheel.t -= dt; input.pitch = wheel.dir; }
  if (stick.x) input.turn = stick.x; if (stick.y) input.pitch = -stick.y;
  if (pad) {
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    if (Math.abs(ax) > 0.15) input.turn = ax;
    const lt = pad.buttons[6]?.value || 0, rt = pad.buttons[7]?.value || 0;
    if (lt > 0.1 || rt > 0.1) input.pitch = rt - lt; else if (Math.abs(ay) > 0.3) input.pitch = -ay;
  }

  // landmark approach and arrival
  let autopilot = null;
  const dl = Math.hypot(A.pos.x - GOAL.x, A.pos.z - GOAL.z);
  // the landmark opens once enough birds have joined (real chapter: 60%)
  const need = Math.ceil(ARRIVE_GATE * (flock.total - (flock.lost || 0)));
  // and only at the end of the stage: flying past the goal early (a short cut across the map) doesn't count
  const nearEnd = !progress || progress(A.pos.x, A.pos.z) > 0.8;
  const gateOpen = (flock.gathered >= need || !!game.testGate) && nearEnd;
  const approach = gateOpen && game.mode !== 'title' ? smooth(900, 200, dl) : 0;
  if (!gateOpen && nearEnd && game.mode === 'fly' && dl < 600 && !game.gateHint) { game.gateHint = true; toast(`Gather ${need - flock.gathered} more birds, then return here`); }
  if (dl > 900) game.gateHint = false;
  if (game.mode === 'title') {
    // attract mode: the flock drifts on the wind behind the title card
  } else if (game.arrived) {
    game.orbit += dt * 0.09;
    // (at Heaven's Gate the birds circle out in the open beyond the mountain, where everyone has gathered)
    const ring = lapland ? { x: lapland.village.x, z: lapland.village.z, out: true } : marvels && marvels.show, or = ring ? (ring.out ? 280 : 0) : 230; autopilot = { x: (ring ? ring.x : GOAL.x) + Math.cos(game.orbit) * or, z: (ring ? ring.z : GOAL.z) + Math.sin(game.orbit) * (ring ? or : 180) };
    game.arriveT += dt;
  } else if (gateOpen && dl < 450 && !game.free) {
    autopilot = { x: GOAL.x, z: GOAL.z };
    if (dl < 320) {
      if (audio.music) audio.music.finale();
      game.arrived = true; game.orbit = Math.atan2(A.pos.z - GOAL.z, A.pos.x - GOAL.x); chime((audio.music && audio.music.home) || (lapland ? [293.66, 369.99, 440, 587.33] : [392, 493.88, 587.33, 783.99]), 0.04, 3);
      if (KEEPS && !game.testGate) progressStore.finished(CHAPTER, { birds: flock.gathered + 1, of: flock.total + 1, time: +game.t.toFixed(1) });
      ending.start();
    }
  }
  if (game.mode === 'fly' && !game.arrived) game.t += dt;
  if (rig.keep && game.t > 45) setView(rig.keep);
  if (programme && game.mode === 'fly' && !game.arrived) { programme.update(dt, progress ? progress(A.pos.x, A.pos.z) : 0); if (programme.done !== programme.was) { programme.was = programme.done; planned(!programme.done); } }
  if (school && game.mode === 'fly') { if (game.arrived || game.free) school.stop(); else school.update(dt); }

  // the camera frames the landmark on approach; when the flight carries on into the next map it
  // eases back to following the flock (it kept looking at the landmark as the birds flew off screen)
  const apT = game.free ? 0 : game.arrived ? 1 : approach;
  game.appr = (game.appr || 0) + (apT - (game.appr || 0)) * Math.min(1, dt * 0.9);
  rig.lastApproach = game.appr;
  updateCamera(dt, rig.lastApproach);
  if (visitors) cinematic(dt);
  if (marvels || lapland) finaleCamera(dt);
  ending.update(dt);
  const wxNow = sky.update(dt, camera, A.pos, groundAt, thunder);
  if (fx.mtPoints) fx.mtPoints.visible = wxNow.rain + wxNow.snow < 0.08;   // the rain/snow takes over
  clouds.update(dt, camera, sky.cur.cloud, sky.cur.storm, A.vel ? A.vel.length() : 40);
  sky.above = clouds.cu.uAbove.value;
  if (sky.to !== game.wx) { if (game.wx && game.mode === 'fly') toast(`Weather: ${sky.weatherLabel.toLowerCase()} moving in`); game.wx = sky.to; }
  fx.setSky && fx.setSky(uniforms.uCloudCover.value, uniforms.uPhotoLight.value);
  updateCallTarget(camFwd, camRight, rig.dist);
  predators.update(dt, game.mode === 'fly' && !game.arrived && !school, predatorEvent);
  if (lapland) { flock.solids = lapland.solids; lapland.solids.movers = lapland.movers(flock.anchor); }
  if (wonders) { flock.solids = wonders.solids; wonders.solids.movers = marvels ? marvels.movers(flock.anchor) : []; }
  {
    const hands = input.calling || Math.abs(input.turn) > 0.05 || Math.abs(input.pitch) > 0.05, fly = game.mode === 'fly' && !game.arrived;
    currents.update(dt, A, hands, flock.solids, !fly || !!autopilot); A.handsOff = fly && currents.idle > 0.35; if (!fly) A.wind = null;
    if (autocam && rig.view === 'auto') rig.now = autocam.update(dt, A, !hands && !(predators.alarm > 0.2) && !(flock.alarm > 0.3) && game.mode === 'fly', uniforms.uSunDir.value); if (show3D.close && rig.view === 'auto' && rig.now === 'fpv') rig.now = 'horizon';      // (who asks for a camera close to the bird wants to see the bird)
  }
  flock.update(dt, game.mode === 'title' ? { calling: false, turn: 0, pitch: 0 } : input, autopilot);
  if (visitors && game.mode === 'fly' && !game.callHint) { game.callHint = true; setTimeout(callHint, 7000); }
  if (wonders && game.mode === 'fly') wonders.assist(flock.anchor, dt);   // a gentle hand toward Tianmen's window
  if (waves && lakes.length) {      // birds low over a lake leave rings on it, each time a wing comes down (water.js: rings)
    const W = uniforms.uWake.value, t = uniforms.uTime.value, S = halfSpanOf(flock.spec); let on = A.low > 0;
    if (on) for (const b of flock.birds) if (b.kind === 'flock' && isWater(b.pos.x, b.pos.z)) {
      const h = b.pos.y - waterLevelAt(b.pos.x, b.pos.z); if (h > 7 || (b.wakeT || 0) > t) continue; b.wakeT = t + (b.lead ? 0.5 : 1.5 + Math.random() * 1.2); b.wakeS = -(b.wakeS || 1);
      const l = Math.hypot(b.vel.x, b.vel.z) || 1, k = b.wakeS * S * b.scale * 0.8 / l; rings_.i = (rings_.i + 1) % W.length; W[rings_.i].set(b.pos.x - b.vel.z * k, b.pos.z + b.vel.x * k, t, (1 - h / 7) * (b.lead ? 1 : 0.7));
    }
    if (!on) for (const w of W) if (t - w.z < 5) { on = true; break; } uniforms.uWakeOn.value = on ? 1 : 0;
  }
  balloons.update(dt, uniforms.uTime.value, A, flock.birds, halfSpanOf(flock.spec), game.mode !== 'title' && !ending.on);
  if (game.mode === 'fly' && !PERIOD) aircraft.update(dt, uniforms.uTime.value, A, camera, audio, flock);
  feathers.update(dt);
  updateThreat();
  flock.tickTrails(dt);
  flock.sync(sunDir);
  const ptScale = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  if (living) living.update(dt, uniforms.uTime.value, ptScale, sky.night, camera.position);
  const fallLoud = falls ? falls.update(dt, ptScale, camera.position) : 0;
  if (boats && show3D.boats) boats.update(dt, uniforms.uTime.value, camera.position);
  live.update(dt, A.pos, camera);
  // Smooth mode (for high frame rates) draws buildings and trees over a shorter range
  if (buildings && show3D.bldg) { buildings.R = CITY ? bldgDist * 0.85 : bldgDist; buildings.loading = !loadDone; buildings.update(camera.position); }
  if (landmarks) landmarks.update(dt, uniforms.uTime.value, uniforms.uNight.value, buildings && buildings.mat.uniforms.uEnvOn.value ? buildings.mat.uniforms.uEnv.value : null);
  if (river3d && show3D.river) river3d.update(dt, camera.position);
  if (cover) cover.update(camera.position, camera, renderer.domElement.height * renderScale);
  if (trees && show3D.trees) { trees.reach = treeDist; trees.near = PHONE_PLUS ? 90 : isMobile ? 70 : FAST ? 120 : ULTRA ? 320 : 200; trees.most = PHONE_PLUS ? 70 : isMobile ? 40 : FAST ? 110 : ULTRA ? 900 : 380; trees.dir = camera.getWorldDirection(trees.dir || new THREE.Vector3()); trees.loading = !loadDone; trees.update(camera.position); }
  if (hedges && (frameNo % 3 === 0 || !loadDone)) hedges.update(camera.position);
  if (defences && frameNo % 30 === 0) defences.update(camera.position);
  if (ww2) ww2.update(uniforms.uTime.value);
  if (lapland) { const lst = laplandState; lst.fly = game.mode === 'fly' && !game.paused; lst.playing = game.mode !== 'title'; lst.arrived = game.arrived || !!game.free; lst.loading = !loadDone; lst.px = ptScale; lst.aurora = sky.aurora || 0; lst.audio = audio; lst.hush = !!(audio.music && audio.music.last) || ending.credits; lst.party = ending.party; lst.titles = ending.credits; lst.near = game.testGate; lst.up = audio.music && audio.music.m === 3 ? 2 : 0; lst.toast = toast; lapland.update(dt, uniforms.uTime.value, A, camera, lst); sky.eve = lapland.eve; sky.auroraUp = lst.storm > 0 ? Math.min(1, lst.storm / 4, (40 - lst.storm) / 3) : 0; if (game.mode === 'fly' && !game.callHint) { game.callHint = true; setTimeout(callHint, 7000); } }
  if (wonders) wonders.update(sky.night, ptScale, camera.position);
  if (marvels) marvels.update(dt, uniforms.uTime.value, A, camera, ptScale, game.mode === 'fly' && !game.paused, game.arrived || !!game.free);
  if (marvels) marvels.near = !!progress && progress(A.pos.x, A.pos.z) > 0.84;
  { const dk = CHAPTER === 'wonders' ? Math.max(sky.night, 0.35 + 0.4 * (sky._glowK || 0)) : sky.night; BLOOM.th = 1.7 - 1.05 * dk; BLOOM.k = 0.22 + 0.4 * dk; }
  // the battle follows the flock: a point ~600 m ahead on the route, the route's direction there
  let focus = null;
  if ((air44 || fx44) && progress) {
    const s = ending.on ? ROUTE_LENGTH * 0.2 : progress(A.pos.x, A.pos.z) * ROUTE_LENGTH, ah = AT(s + 600);     // (while you arrive, the battle stays far behind; flying on, it is all round you again)
    focus = { x: ah.x, z: ah.z, y: A.pos.y, tx: ah.tx, tz: ah.tz, bx: A.pos.x, bz: A.pos.z, s, AT, L: ROUTE_LENGTH };
    if (game.mode === 'fly' && !frame.wasFly) { if (air44) air44.opening(focus); if (fx44) fx44.opening(focus);
      if (air44 && !game.callHint) { game.callHint = true; setTimeout(callHint, 9000); } }
    frame.wasFly = game.mode === 'fly';
  }
  // while you arrive the sky empties, the guns fall silent and the smoke clears; if you fly on here, the battle goes on as before
  const calm = fx44 ? (fx44.calm = ending.on ? Math.min(1, (fx44.calm || 0) + dt / 9) : Math.max(0, (fx44.calm || 0) - dt / 5)) : 0;
  if (air44) { air44.group.visible = calm < 0.95; if (calm < 0.95) air44.update(uniforms.uTime.value, dt, camera.position, focus); }
  if (fx44) fx44.update(uniforms.uTime.value, dt, camera.position, focus);
  if (ground44) ground44.update(uniforms.uTime.value, dt, camera.position);
  if (battle44 && calm < 0.3) battle44.update(uniforms.uTime.value, dt, camera.position, focus);
  if (sound44 && audio.ctx) { if (!audio.battle) { audio.battle = audio.ctx.createGain(); audio.battle.gain.value = 1; audio.battle.connect(audio.fx); audio.battleRing = audio.space.group(audio.fxRing); } audio.battle.gain.value = damp(audio.battle.gain.value, ending.on ? 0.05 : scoreFiles && vol.music && !audio.muted ? 0.6 : 1, ending.on ? 0.5 : 1, dt); /* the battle stays behind the music */ audio.space.level(audio.battleRing, audio.battle.gain.value); sound44.attach(audio.ctx, audio.battle, audio.amb, audio.battleRing); sound44.listen(camera); sound44.update(uniforms.uTime.value, air44 && air44.near); }
  if (game.mode === 'fly' && (frame.n || 0) % 2 === 0) {
    radar.draw(A, rig.yaw, flock.birds, uniforms.uTime.value, {
      zones: predators.zones.filter((z) => z.found), hunter: predators.hunterPos(), balloons: balloons.enabled ? balloons.list : [], plane: aircraft.near(A, 2400), planes: air44 ? air44.radar : null, ships: ww2 ? ww2.radarShips : null,
    });
    const left = progress ? (1 - progress(A.pos.x, A.pos.z)) * ROUTE_LENGTH : Math.hypot(A.pos.x - GOAL.x, A.pos.z - GOAL.z);
    const gtxt = `<b>${GOAL.name}</b> · ${(left / 1000).toFixed(1)} km`;
    if (goalEl.innerHTML !== gtxt) goalEl.innerHTML = gtxt;
    if (A.atCeil && input.pitch > 0 && !game.ceilHint) { game.ceilHint = true; toast('Highest the flock will go here'); setTimeout(() => { game.ceilHint = false; }, 8000); }
  }
  fx.update(dt, uniforms.uTime.value, A, { active: input.calling && game.mode === 'fly', x: input.tx, z: input.tz }, camera, renderer.domElement.height);

  // the flock calls now and then (bigger flocks call more often)
  if (audio.ctx && !audio.muted && game.mode === 'fly') {
    // nearest lone bird: its distance and which side of the screen it is on
    let lone = null, best = 1e9;
    for (const b of flock.birds) if (b.kind === 'lone') { const d = b.pos.distanceTo(A.pos); if (d < best) { best = d; lone = b; } }
    const lp = lone ? { dist: best, pan: Math.max(-1, Math.min(1, ((lone.pos.x - A.pos.x) * camRight.x + (lone.pos.z - A.pos.z) * camRight.z) / 300)) } : null;
    voice.update(dt, audio.ctx, audio.birds, flock.speciesName, flock.spec, {
      flock: flock.gathered + 1, effort: !!(input.boost || input.pitch > 0 || input.calling), thermal: A.lift > 0.4, lone: lp,
    });
    const lb = flock.birds[0], camD = lb ? camera.position.distanceTo(lb.pos) : 1e9;
    wingSnd.update(dt, audio.ctx, audio.birds, flock.speciesName, flock.spec, flock, Math.max(0, Math.min(1, 1 - (camD - 25) / 140)));
  }
  if (audio.ctx && !audio.muted) {
    const sp = Math.hypot(A.vel.x, A.vel.z);
    // the map's score follows the birds: how far along they are, how many fly together
    if (audio.music && audio.music.update && game.mode !== 'title') {
      audio.music.update(dt, { s: progress(A.pos.x, A.pos.z) * (school ? 0.22 : 1), pace: 0.9 * sp / ROUTE_LENGTH * (school ? 0.22 : 1), flock: flock.gathered / Math.max(1, flock.total), arrived: !school && (game.arrived || !!game.free) });
    }
    audio.bp.frequency.value = damp(audio.bp.frequency.value, audio.windRec ? 500 + sp * 45 + A.lane * 1800 + wxNow.storm * 2500 : 260 + sp * 12 + A.lane * 380, 3, dt);
    audio.g.gain.value = damp(audio.g.gain.value, (scoreFiles && vol.music ? 0.72 : 1) * (0.025 + Math.min(1, sp / 45) * 0.05 + A.lane * 0.035 + wxNow.storm * 0.04), 2, dt);
    audio.rg.gain.value = damp(audio.rg.gain.value, Math.min(1, wxNow.rain) * 0.22, 1, dt);
    audio.fg.gain.value = damp(audio.fg.gain.value, fallLoud * 0.5 * (1 - sky.u.uSeason.value.y * 0.85), 1.5, dt);
    if (audio.city) {
      // street: how far down among the buildings the camera is; echo: walls on both sides
      const cp = camera.position, gnd = groundAt(cp.x, cp.z), agl = cp.y - gnd;
      let roof = 0;
      for (const [ox, oz] of [[35, 0], [-35, 0], [0, 35], [0, -35]]) roof = Math.max(roof, solidAt(cp.x + ox, cp.z + oz) - gnd);
      const street = Math.max(0, Math.min(1, 1 - (agl - 25) / 200)), walls = Math.max(0, Math.min(1, (roof - agl + 20) / 60));
      const P = audio.city.params;
      audio.cityS = damp(audio.cityS || 0, street, 1.2, dt);
      const q = Math.round(audio.cityS * 40) / 40;           // steps of 0.025: re-aims the filters only when it moves
      if (q !== P.street.value) P.street.value = q;
      P.echo.value = damp(P.echo.value, Math.max(A.draft ? 0.9 : 0, walls * 0.7), 1.5, dt);
      audio.city.tick(dt);
    }
    // church bells, cowbells and the river, where they really are
    if (!village && buildings && buildings.poi.length && living && living.rivers) village = new VillageSound(buildings.poi, living.rivers);
    if (village) {
      camera.getWorldDirection(sndFwd); sndFwd.y = 0; sndFwd.normalize();
      village.update(dt, { ctx: audio.ctx, master: audio.amb, muted: audio.muted, cam: camera.position, fwd: sndFwd, ground: groundAt(camera.position.x, camera.position.z),
        night: sky.night > 0.5, winter: sky.u.uSeason.value.y > 0.5, hour: (6 + sky.tod * 24) % 24, rain: wxNow.rain > 0.3 });
    }
  }

  // stream terrain photos (and the trees found in them) around where the flock will be in a few
  // seconds, not only where it is now, so what's ahead is ready before it comes into view
  if (streamTerrain && (frame.n = (frame.n || 0) + 1) % 10 === 0) {
    const ahead = Math.min(700, Math.hypot(A.vel.x, A.vel.z) * 8);
    const sp2 = Math.hypot(A.vel.x, A.vel.z) || 1;
    streamTerrain(A.pos.x + A.vel.x / sp2 * ahead, A.pos.z + A.vel.z / sp2 * ahead);
  }
  // gentle progress cues along the route (no HUD): a toast at each quarter
  if (progress && game.mode === 'fly' && !school) {
    const q = Math.floor(progress(A.pos.x, A.pos.z) * 4);
    if (q > (game.q || 0) && q < 4) { game.q = q; toast(`${q * 25}% of the way to ${GOAL.name} · ${((1 - q / 4) * ROUTE_LENGTH / 1000).toFixed(1)} km to go`); }
  }
  if (built.tick) built.tick(renderer);           // one newly arrived photo tile per frame
  present();

  if (!statsEl.classList.contains('hidden') && performance.now() > statsHold && (Math.floor(ts / 250) !== frame.lastStat)) {
    frame.lastStat = Math.floor(ts / 250);
    const inf = renderer.info.render;
    statsEl.textContent =
      `${fpsShown} fps   p95 ${p95Shown.toFixed(1)} ms\n` +
      `${hdr && hdr.on ? 'HDR  ' : ''}scale ${renderScale.toFixed(2)}  dpr ${renderer.getPixelRatio().toFixed(2)}  ${renderer.domElement.width}×${renderer.domElement.height}\n` +
      `draws ${inf.calls}  tris ${(inf.triangles / 1000).toFixed(0)}k  cpu ${cpuMs.toFixed(1)} ms\n` +
      `${gfxMode}${PHONE_PLUS ? ' (strong phone)' : ''}${live.on ? ' +live photos' : ''}  gpu ${GPU_SHORT}${GPU_SOFTWARE ? '  (SOFTWARE: no graphics card!)' : ''}\n` +
      `birds ${flock.gathered + 1}/${flock.total + 1}  alt ${(A.pos.y - groundAt(A.pos.x, A.pos.z)).toFixed(0)} m  ${(Math.hypot(A.vel.x, A.vel.z)).toFixed(0)} m/s\n` +
      (pics.got < pics.want || pics.tries ? `pictures ${pics.got}/${pics.want}  retried ${pics.tries}  ${pics.last}\n` : '') +
      (buildings && buildings.diag ? buildings.diag() + '\n' : '') +
      `${tone.label}${isMobile ? '' : '  [F] stats [T] tone [V] sound [M] map'}`;
  }
}
if (globalThis.__gwProgress) globalThis.__gwProgress(0.82);
renderer.setAnimationLoop(frame);

// ---- [K] benchmark: what each part of the scene costs the graphics chip, on this device
let benchBusy = false, statsHold = 0;
async function benchNow() {
  benchBusy = true;
  const wasPaused = game.paused; game.paused = true;
  statsEl.classList.remove('hidden');
  const show = (t) => { statsEl.textContent = t; };
  try {
    const { runBench } = await import('./bench.js');
    const r = await runBench(renderer, scene, camera, layerOf, show, present);
    const lines = [`Benchmark  ${gfxMode}  ${r.size}  gpu ${GPU_SHORT}`, `whole frame ${r.all.toFixed(1)} ms (${Math.round(1000 / r.all)} fps max)   empty ${r.empty.toFixed(1)} ms`];
    lines.push('  part of the scene         alone   saved if off');
    for (const [n, saved, alone] of r.res) if (alone - r.empty >= 0.2 || saved >= 0.2) lines.push(`  ${n.slice(0, 24).padEnd(24)} ${(alone - r.empty).toFixed(1).padStart(6)} ms ${saved.toFixed(1).padStart(6)} ms`);
    lines.push('(copied to the clipboard: paste it into the chat)  [K] again  [F] hide');
    show(lines.join('\n'));
    try { await navigator.clipboard.writeText(lines.slice(0, -1).join('\n')); } catch (e) { /* clipboard not allowed here */ }
    statsHold = performance.now() + 60000;                   // keep the result on screen for a minute
  } catch (e) { show('Benchmark failed: ' + e.message); }
  game.paused = wasPaused; benchBusy = false;
}

// ---- [Shift+J] testing: jump to 1.5 km before the end of the map (the landmark gate opened), to
// try the flight on into the next map without flying the whole route
function jumpNearEnd(back = 1500) {
  if (!AT) return;
  const p = AT(Math.max(0, ROUTE_LENGTH - back)), A = flock.anchor;
  const h = headingOf(p.tx, p.tz), vx = Math.sin(h), vz = -Math.cos(h);
  A.pos.set(p.x, groundAt(p.x, p.z) + 220, p.z); A.heading = h; A.vel.set(vx * 28, 0, vz * 28); A.speed = 28;
  for (const b of flock.birds) if (b.kind === 'flock') {
    b.pos.set(A.pos.x - vx * (20 + Math.random() * 60) + (Math.random() - 0.5) * 50, A.pos.y + (Math.random() - 0.5) * 12, A.pos.z - vz * (20 + Math.random() * 60) + (Math.random() - 0.5) * 50);
    b.vel.copy(A.vel); b.heading = h; flock._resetTrail(b);
  }
  game.testGate = true; game.arrived = false; game.appr = 0; rig.init = false;
  toast('Test: 1.5 km before the end of the map');
}

// exposed for automated tests
hdrReady = true; window.__game = { hdr, get movers() { return movers; }, get marks() { return marks; }, get deep() { return deep; }, cover, lens, hedges, programme, school, CALLS, callUp, aircraft, balloons, currents, ending, autocam, rig, frame, AT, ROUTE_LENGTH, lapland, visitors, BLOOM, terrain, sceneRT: () => sceneRT, ROUTE, underAt, WATERS, waterMask, isWater, get audio() { return audio; }, jumpNearEnd, THREE, solidAt, layoutEd, show3D, apply3D, present, finish, get landShade() { return landShade; }, get castShade() { return castShade; }, forceEnv: () => { const c = aircraft.cur; aircraft.cur = aircraft.cur || {}; envAt = -1e9; aircraftEnv(1e9); aircraft.cur = c; }, balloons, aircraft, predators, river3d, get village() { return village; }, trees, groundAt, clouds, boats, buildings, live, flock, game, input, camera, startFlight: () => startFlight(true), renderer, sky, living, uniforms, rig, scene, progress, ROUTE_LENGTH, AT, DRAFTS, draftAt };
// download the other birds' models in the background, so switching to one shows it fully textured at once
{ const pf = () => (loadDone ? setTimeout(() => prefetchBirdModels(flock.speciesName), 5000) : setTimeout(pf, 1000)); setTimeout(pf, 3000); }   // all bird models, once the map is in
