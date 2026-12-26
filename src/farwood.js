// The wood in the distance. Beyond the first couple of hundred metres every tree is a photograph of a real-looking one: each species was
// pictured once from four sides and three heights (tools/trees), and the picture that fits the view is stood up where the tree grows. What is
// stored is not a finished colour but how much sky reaches each spot and which way it faces, so the sun, the season, clouds, haze and the
// mountains' shadow still fall on it as on everything else. Two triangles a tree: a whole valley of forest costs less than one block of near trees.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';

const COLS = 12, Q = 500;
// half the width of each species' picture, in tree heights (as in tools/trees/bake.py)
const HALF = { broadleaf: 0.496, spruce: 0.211, fir: 0.2, larch: 0.223, hemlock: 0.223, ponderosa: 0.236, lodgepole: 0.2, whitebark: 0.527, stonepine: 0.285, oak: 0.62, elm: 0.434, poplar: 0.2, apple: 0.589, willow: 0.527 };

export class FarWood {
  constructor(group, u, species) {
    this.group = group; this.ready = false; this.failed = false; const K = Object.keys(species); this.n = K.length;
    this.uni = { uSunDir: u.uSunDir, uSunColor: u.uSunColor, uSkyColor: u.uSkyColor, uHaze: u.uHaze, uWallTex: u.uWallTex, uWallRect: u.uWallRect, uWallOn: u.uWallOn, uGold: u.uGold, uMistTex: u.uMistTex, uMistRect: u.uMistRect, uMistOn: u.uMistOn, uFogDensity: u.uFogDensity, uLandTex: u.uLandTex, uLandRect: u.uLandRect, uLandOn: u.uLandOn,
      uNoiseTex: u.uNoiseTex, uTime: u.uTime, uCloudWind: u.uCloudWind, uCloudCover: u.uCloudCover, uPhotoLight: u.uPhotoLight, uSeason: u.uSeason, uWet: u.uWet, uSnowLine: u.uSnowLine, uFlash: u.uFlash,
      uNear: { value: 200 }, uReach: { value: 1500 }, tCrown: { value: null }, uHalf: { value: K.map((k) => HALF[k]) }, uTint: { value: K.map((k) => new THREE.Vector3(...species[k].tint)) }, uFall: { value: K.map((k) => species[k].fall || 0) } };
    this.quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
    this.mat = this._material();
    fetch('data/trees/crowns.webp').then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((bmp) => {
      const t = new THREE.Texture(bmp); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; this.uni.tCrown.value = t; this.ready = true;
    }).catch(() => { this.failed = true; });      // (without the pictures the near trees simply reach further, as before)
  }
  // L: flat list of x, y, z, height, r, g, b (0..1), seed, kind, rank (0..1: which trees go first when the wood is thinned with distance)
  add(L) {
    const M = new Map(), out = []; for (let i = 0; i < L.length; i += 10) { const k = `${Math.floor(L[i] / Q)},${Math.floor(L[i + 2] / Q)}`; (M.get(k) || M.set(k, []).get(k)).push(i); }
    for (const [key, I] of M) {
      I.sort((a, b) => L[a + 9] - L[b + 9]); const n = I.length, P = new Float32Array(n * 4), C = new Uint8Array(n * 4), A = new Uint8Array(n * 4); let lo = Infinity, hi = -Infinity;
      I.forEach((i, j) => { P.set([L[i], L[i + 1], L[i + 2], L[i + 3]], j * 4); C.set([L[i + 4] * 255, L[i + 5] * 255, L[i + 6] * 255, L[i + 7] * 255], j * 4); A.set([L[i + 8], L[i + 9] * 255, 0, 0], j * 4); lo = Math.min(lo, L[i + 1]); hi = Math.max(hi, L[i + 1] + L[i + 3]); });
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', this.quad); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iCol', new THREE.InstancedBufferAttribute(C, 4, true)); g.setAttribute('iKind', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
      const [a, b] = key.split(',').map(Number), c = new THREE.Vector3((a + 0.5) * Q, (lo + hi) / 2, (b + 0.5) * Q); g.boundingSphere = new THREE.Sphere(c, Math.hypot(Q * 0.72, (hi - lo) / 2 + 12));
      const m = new THREE.Mesh(g, this.mat); m.userData = { c, n, crown: true }; m.visible = false; this.group.add(m); out.push(m);
    }
    return out;
  }
  drop(list) { for (const m of list) { this.group.remove(m); m.geometry.dispose(); } }
  update(cam, near, reach, list) {
    this.uni.uNear.value = near; this.uni.uReach.value = reach;
    for (const m of list) { const U = m.userData, d = Math.hypot(U.c.x - cam.x, U.c.z - cam.z), d0 = Math.max(0, d - Q * 0.72); m.visible = this.ready && d0 < reach && d + Q * 0.72 > near * 0.4; if (m.visible) m.geometry.instanceCount = Math.max(1, Math.ceil(U.n * Math.min(1, this.dens(d0, reach) + 0.01))); }
  }
  dens(d, reach) { return d < 500 ? 1 : Math.max(0.34, 1 - 0.66 * (d - 500) / Math.max(1, reach - 500)); }
  _material() {
    const N = this.n;
    return new THREE.ShaderMaterial({ uniforms: this.uni, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        attribute vec4 iPos; attribute vec4 iCol; attribute vec4 iKind;
        uniform float uNear, uReach, uHalf[${N}], uFall[${N}], uWet; uniform vec3 uTint[${N}]; uniform vec3 uPhotoLight; uniform vec4 uSeason; uniform float uFlash;
        ${NOISE}
        ${ATMOS}
        varying vec2 vC; varying vec2 vCell; varying vec3 vBase, vL0, vL1, vR, vU, vD; varying vec4 vHz; varying vec3 vF;
        void main() {
          float h = iPos.w, seed = iCol.a, d = length(iPos.xz - cameraPosition.xz), rank = iKind.y / 255.0;
          float inn = smoothstep(uNear * 0.72, uNear, d + seed * 60.0);                                                          // takes over tree by tree from the near ones
          float dens = d < 500.0 ? 1.0 : max(0.34, 1.0 - 0.66 * (d - 500.0) / max(1.0, uReach - 500.0));
          float outer = (1.0 - smoothstep(uReach * 0.8, uReach, d + seed * 120.0)) * (1.0 - smoothstep(dens - 0.1, dens, rank));
          if (inn * outer <= 0.004) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
          int k = int(iKind.x + 0.5); float hw = uHalf[k];
          vec3 c = iPos.xyz + vec3(0.0, 0.5 * h, 0.0), D = normalize(cameraPosition - c), R = normalize(vec3(D.z, 0.0, -D.x) + vec3(1e-4, 0.0, 0.0)), U = cross(D, R);
          float pitch = degrees(asin(clamp(D.y, -1.0, 1.0))) + (fract(seed * 13.7) - 0.5) * 16.0, row = pitch < 25.0 ? 0.0 : pitch < 57.0 ? 1.0 : 2.0, flip = fract(seed * 5.3) < 0.5 ? -1.0 : 1.0, wide = (0.88 + 0.24 * seed) * (1.0 + 0.4 * (1.0 - dens));
          vCell = vec2(row * 4.0 + floor(fract(seed * 31.0) * 3.999), float(k)); vC = vec2(position.x * flip, -position.y) * 0.5 + 0.5;
          vec3 w = c + R * position.x * hw * h * wide + U * position.y * 0.62 * h + D * min(hw * h * 0.6, 5.0); vR = R * flip; vU = U; vD = D;
          // colour: the species' own foliage, nudged towards the crown's colour in the photo; the seasons
          vec3 tint = pow(uTint[k], vec3(2.2)), photo = pow(clamp(iCol.rgb * 1.05, 0.0, 1.0), vec3(2.2)); float green = smoothstep(0.005, 0.04, iCol.g - max(iCol.r, iCol.b) * 0.97), pl = dot(photo, vec3(0.3, 0.59, 0.11)), tl = dot(tint, vec3(0.3, 0.59, 0.11)), fall = uFall[k];
          vec3 b = mix(tint, photo * clamp(tl / max(pl, 1e-4), 0.6, 2.2), green * 0.55) * (0.72 + 0.5 * fract(seed * 7.7)); b = mix(b, photo * 1.15, 0.75 * smoothstep(0.45, 1.0, d / uReach));      // (towards the edge of the drawn wood it takes on the photograph's own colours, so no line shows)
          if (fall > 1.5) b = mix(b, pow(vec3(0.78, 0.55, 0.16), vec3(2.2)), uSeason.x * 0.9); else if (fall > 0.5) b = mix(b, seed > 0.6 ? vec3(0.302, 0.029, 0.002) : vec3(0.401, 0.133, 0.006), uSeason.x * 0.85);
          if (fall > 0.5) b = mix(b, vec3(0.106, 0.076, 0.056), uSeason.y); vBase = b * (1.0 - 0.15 * uWet);
          float cs = cloudShadow(iPos.xz), ls = landSun(iPos.xz); vec3 sh = mix(vec3(0.72, 0.8, 0.95), vec3(1.0), ls);
          vL0 = uPhotoLight * (1.0 - 0.15 * cs) * sh; vL1 = uPhotoLight * ls * (1.0 - 0.6 * cs) * (1.0 - 0.15 * cs) * sh; vL0 += vec3(1.5, 1.6, 2.0) * uFlash;
          vHz = hazeAt(c); vF = vec3(1.0 - inn, outer, fall > 0.5 ? uSeason.y : 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tCrown; uniform vec3 uSunDir; uniform vec4 uSeason; uniform float uSnowLine;
        varying vec2 vC; varying vec2 vCell; varying vec3 vBase, vL0, vL1, vR, vU, vD; varying vec4 vHz; varying vec3 vF;
        void main() {
          float dt = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dt < vF.x || dt > vF.y) discard;
          float lod = clamp(log2(max(max(fwidth(vC.x), fwidth(vC.y)) * 128.0, 1.0)) - 0.9, 0.0, 3.6);
          vec4 t = textureLod(tCrown, (floor(vCell + 0.5) + clamp(vC, 0.02, 0.98)) / vec2(${COLS}.0, ${N}.0), lod);
          if (t.a * (1.0 + lod * 0.25) * (1.0 - 0.45 * vF.z) < 0.5) discard;
          vec2 q = t.gb * 2.0 - 1.0; vec3 n = normalize(vR * q.x + vU * q.y + vD * sqrt(max(0.05, 1.0 - dot(q, q))));
          float sk = smoothstep(0.22, 0.95, t.r); vec3 c = vBase * (0.16 + 1.5 * sk) * mix(0.62, 1.0, smoothstep(0.95, 0.35, vC.y));
          float fresh = max(uSeason.y * 0.55, uSeason.w * 0.75), sn = fresh * smoothstep(0.35, 0.8, n.y + t.r * 0.35 - 0.1); c = mix(c, vec3(0.579, 0.629, 0.736), clamp(sn, 0.0, 1.0));
          c *= vL0 * (0.27 + 0.12 * n.y) + vL1 * 0.95 * max(dot(n, uSunDir) + 0.08, 0.0) * (0.3 + 0.8 * t.r);
          gl_FragColor = vec4(c * vHz.a + vHz.rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
  }
}
