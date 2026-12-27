// The ground close up. An aerial photo has one dot every half metre: skim over it and it is a blur, with the shadows of that one morning
// painted in. Here the painted shadows of trees and houses are taken out again (the trees and houses that stand there cast their own), and
// four scanned surfaces (Poly Haven, CC0; tools/ground) lay blades, needles, gravel and stones over the photo's own colours.
// All four share one texture (red meadow, green forest floor, blue gravel, alpha scree), so a spot of ground costs two reads on any machine.
import * as THREE from 'three';
import { fetchBlob, stamped } from './teximg.js';

const made = new Map();      // (ground and lake beds share one)
export function groundTex(aniso, file = 'ground') {
  if (made.has(file)) return made.get(file);
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; t.needsUpdate = true; made.set(file, t);
  (async () => {
    const b = await createImageBitmap(await fetchBlob(stamped(`data/ground/${file}.webp`)), { colorSpaceConversion: 'none' }), N = b.width >> 1, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(N * N * 4);
    for (let k = 0; k < 4; k++) { x.drawImage(b, -(k & 1) * N, -(k >> 1) * N); const p = x.getImageData(0, 0, N, N).data; for (let i = 0; i < out.length; i += 4) out[i + k] = p[i]; await new Promise((ok) => setTimeout(ok, 0)); }
    t.dispose(); t.image = { data: out, width: N, height: N }; t.generateMipmaps = true; t.needsUpdate = true;
  })().catch((e) => console.warn('ground: ' + e.message));      // (the photo alone, as before)
  return t;
}

export const GROUND_PARS = /* glsl */ `
  uniform sampler2D uGround, uWood; uniform float uUnshade;`;
// before the photo is read: the scans at two sizes (their far copies fade to even grey by themselves), which also ruffle the photo's soft edges
export const GROUND_READ = /* glsl */ `
  float gdist = length(cameraPosition - vW), gClose = 1.0 - smoothstep(380.0, 640.0, gdist); vec4 gA = vec4(0.5), gB = vec4(0.5); vec2 gWarp = vec2(0.0);
  { vec3 dx = dFdx(vW), dy = dFdy(vW), an = abs(n); vec2 P, X, Y;
    if (an.y > 0.6) { P = vW.xz; X = dx.xz; Y = dy.xz; } else if (an.x > an.z) { P = vW.zy; X = dx.zy; Y = dy.zy; } else { P = vW.xy; X = dx.xy; Y = dy.xy; }
    if (gClose > 0.0) { const mat2 R = mat2(0.829, 0.559, -0.559, 0.829); gB = textureGrad(uGround, R * P / 13.7, R * X / 13.7, R * Y / 13.7);
      if (gdist < 260.0) gA = textureGrad(uGround, P / 3.1, X / 3.1, Y / 3.1); gWarp = ((gB.rb - 0.5) * 1.5 + (gA.gr - 0.5) * 1.1) * gClose; } }`;
export const GROUND_LAY = /* glsl */ `
  if (gClose > 0.0 || uUnshade > 0.0 && gdist < 900.0) {
    vec3 wide = pow(texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw, 3.4).rgb, vec3(2.2)); const vec3 LU = vec3(0.3, 0.55, 0.15);
    float lw = dot(wide, LU), l0 = dot(col, LU), open = smoothstep(0.012, 0.05, lw);
    // a painted shadow is far darker than the land around it. Everything darker than that land is lifted towards it by the same share (so no
    // outline is left where a shadow ended), and deep shade takes the open ground's hue. Not water: that is dark by nature
    float trees = texture2D(uWood, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw).r;      // does a wood stand here?
    if (uUnshade > 0.0 && trees < 0.6 && l0 < 0.03) {      // a shadow so wide that the land around it is dark as well: look further afield
      vec3 far = pow(texture2D(uPhoto, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw, 5.3).rgb, vec3(2.2)); float lf = dot(far, LU), deep = smoothstep(0.42, 0.18, l0 / max(lf, 0.004)) * (1.0 - smoothstep(0.3, 0.6, trees)) * smoothstep(0.0, 0.05, pow(far.g, 0.4545) - pow(far.b, 0.4545)); wide = mix(wide, max(wide, far * 0.9), deep); lw = dot(wide, LU); }
    float top = lw * mix(1.0, 1.28, open), k = uUnshade * (1.0 - smoothstep(520.0, 900.0, gdist));
    #ifdef USE_TILES
    if (l0 < top && uHasRiver > 0.5) k *= 1.0 - smoothstep(0.02, 0.2, texture2D(uRiver, (vW.xz - uPhotoRect.xy) / uPhotoRect.zw).b);
    #endif
    top = max(top, 0.034); if (l0 < top && k > 0.0) { float r = l0 / top, up = mix(l0, top * (1.0 - (1.0 - r) * mix(0.20, 0.36, trees)), k); vec3 hue = mix(col / max(l0, 0.001), wide / max(lw, 0.001), smoothstep(0.72, 0.28, r) * k); col = hue * up; }
    // under a wood the photo shows treetops, and those stand here for real: beneath them lie needles, moss and earth
    float under = smoothstep(0.35, 0.75, trees) * smoothstep(1.5, 0.75, l0 / max(top, 0.002)) * k * step(0.004, uUnshade) * (1.0 - smoothstep(0.35, 0.6, 1.0 - n.y));
    if (under > 0.01) { float ms = smoothstep(0.35, 0.65, vnoise(vW.xz * 0.055) * 0.65 + vnoise(vW.xz * 0.31) * 0.35 + (gB.g - 0.5) * 0.6); col = mix(col, mix(vec3(0.070, 0.055, 0.032), vec3(0.046, 0.062, 0.022), ms) * mix(0.85, 1.15, smoothstep(0.02, 0.07, l0)), under * 0.85); }
    if (gClose > 0.0) {
      vec3 pc = pow(max(col, 0.0), vec3(1.0 / 2.2)); float lc = dot(pc, LU), gr = smoothstep(-0.012, 0.035, pc.g - max(pc.r, pc.b)), wood = trees, pale = smoothstep(0.55, 0.8, lc), stony = smoothstep(0.16, 0.36, 1.0 - n.y);
      vec4 w = vec4(gr * (1.0 - wood), (0.35 + 0.65 * gr) * wood, 0.0, 0.0); float left = 1.0 - w.x - w.y; w.z = left * (1.0 - stony); w.w = left * stony;
      float a = dot(gA, w) - 0.5, b = dot(gB, w) - 0.5, amp = mix(1.0, 0.5, pale * (1.0 - stony)) * gClose, v = (a * 1.45 + b * 0.95) * amp;
      col *= exp(v * 1.9 - 0.08 * amp) * (1.0 + v * mix(vec3(0.10, 0.0, -0.22), vec3(0.34, 0.06, -0.30), w.x + w.y));      // (in the grass the high blades are straw-bright, the hollows deep green)
      // wind over the meadows: the grass bends and shows its pale side, in the same gusts that move the trees
      if (w.x > 0.25 && gdist < 640.0) { float gu = gust(vW.xz); col *= 1.0 + w.x * gClose * (gu - 0.3) * vec3(0.17, 0.15, 0.13); }
      gBump = v; } }`;
