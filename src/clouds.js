// A cloud layer you can fly into. Its height and thickness follow the weather: a few high fair-
// weather cumulus on clear days, a low grey deck under overcast skies, and in storms towering
// clouds with a dark base that flicker with lightning. Built from:
//   - billboard puffs (soft, lumpy, sunlit on top and grey underneath) spread through the layer
//   - a broken sheet at the cloud base (seen from below) and at the tops (seen from above)
//   - inside the cloud: a white-out with wisps streaming past, and thicker haze, so climbing
//     through feels like flying through cloud and you break out into sunshine above it
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';
import { height } from './world.js';

const N = 460, BOX = 3200;

// small JS value noise so the white-out has holes in the same places the clouds look thin
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export class Clouds {
  constructor(scene, uniforms, rng = Math.random) {
    this.scene = scene; this.u = uniforms;
    this.cu = {
      uBase: { value: 1700 }, uTop: { value: 2300 }, uCover: { value: 0.3 }, uStorm: { value: 0 }, uIn: { value: 0 }, uBank: { value: 0 }, uAbove: { value: 0 },
    };
    const U = Object.assign({}, uniforms, this.cu);
    // ---- puffs: instanced camera-facing quads
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.seed = new Float32Array(N * 4);
    for (let i = 0; i < N * 4; i++) this.seed[i] = rng();
    this.iP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);   // x, y, z, size
    this.iA = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage);   // alpha, seed
    g.setAttribute('aP', this.iP); g.setAttribute('aA', this.iA);
    g.instanceCount = N;
    this.puffs = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: U,
      vertexShader: /* glsl */ `
        attribute vec4 aP; attribute vec2 aA; varying vec2 vQ; varying vec3 vW; varying vec2 vA; varying float vH;
        uniform float uBase; uniform float uTop;
        void main(){
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 p = aP.xyz + (right * position.x + up * position.y * 0.62) * aP.w;   // wider than tall
          vQ = position.xy; vW = p; vA = aA; vH = clamp((p.y - uBase) / max(1.0, uTop - uBase), 0.0, 1.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vQ; varying vec3 vW; varying vec2 vA; varying float vH;
        uniform float uCover; uniform float uStorm; uniform float uAbove; uniform vec3 uPhotoLight; uniform float uNight; uniform float uFlash;
        ${NOISE}
        ${ATMOS}
        void main(){
          vec2 q = vQ;
          if (length(q * vec2(1.0, 1.15)) > 1.38) discard;   // outside the puff whatever the noise: skip the noise
          float n = fbm3(q * 1.6 + vA.y * 17.0 + vec2(uTime * 0.01, 0.0)) * 0.7 + vnoise(q * 5.0 + vA.y * 9.0) * 0.3;
          float body = 1.0 - smoothstep(0.35, 1.0, length(q * vec2(1.0, 1.15)) + (n - 0.5) * 0.75);
          float a = body * vA.x;
          if (a < 0.01) discard;
          // light: bright sunlit tops, grey bellies; storms are darker and flash inside
          float lit = mix(0.5, 1.05, smoothstep(-0.6, 0.8, q.y + (n - 0.5) * 0.6)) * mix(1.0, 0.75, vH * 0.0 + (1.0 - vH) * 0.3);
          vec3 c = (uSunColor * 0.26 + uSkyColor * 0.9 + vec3(0.05)) * lit;
          c *= mix(1.0, 0.5, uStorm * (1.0 - vH * 0.6));
          c *= 1.0 + uAbove * vH * 0.9;                       // above the deck the sun is out
          c = mix(c, c * mix(vec3(0.35, 0.4, 0.55), vec3(0.8, 0.81, 0.84), uStorm), uNight * 0.8);
          c += vec3(0.9, 0.95, 1.1) * uFlash * 0.9;
          c = applyHaze(c, vW);
          // fade puffs right at the lens (the white-out takes over inside)
          float d = length(vW - cameraPosition);
          a *= smoothstep(30.0, 140.0, d);
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.puffs.frustumCulled = false; this.puffs.renderOrder = 7;
    scene.add(this.puffs);

    // ---- broken sheets at the base and the tops of the layer (follow the camera)
    const sheet = (which) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * BOX * 2.2, 2 * BOX * 2.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: U,
        vertexShader: /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec3 vW; uniform float uCover; uniform float uStorm; uniform float uAbove; uniform vec3 uPhotoLight; uniform float uNight; uniform float uFlash;
          ${NOISE}
          ${ATMOS}
          void main(){
            vec2 p = vW.xz * 0.0009 + vec2(uTime * 0.004, uTime * 0.002);
            float n = fbm3(p) * 0.75 + vnoise(p * 5.0) * 0.25;
            float cov = smoothstep(1.0 - uCover * 0.95, 1.12 - uCover * 0.95, n);
            float d = length(vW.xz - cameraPosition.xz);
            float a = cov * ${which === 'top' ? '0.92' : '0.85'} * (1.0 - smoothstep(${(BOX * 1.6).toFixed(1)}, ${(BOX * 2.15).toFixed(1)}, d));
            a *= smoothstep(25.0, 120.0, abs(cameraPosition.y - vW.y) + d * 0.05);
            if (a < 0.01) discard;
            ${which === 'top'
    ? 'vec3 c = (uSunColor * 0.3 + uSkyColor * 0.85 + vec3(0.06)) * (0.85 + 0.25 * n) * (1.0 + uAbove * 1.1);'
    : 'vec3 c = (uSunColor * 0.12 + uSkyColor * 0.75) * (0.62 + 0.25 * n) * mix(1.0, 0.55, uStorm);'}
            c = mix(c, c * mix(vec3(0.35, 0.4, 0.55), vec3(0.8, 0.81, 0.84), uStorm), uNight * 0.8);
            c += vec3(0.9, 0.95, 1.1) * uFlash * 0.7;
            c = applyHaze(c, vW);
            gl_FragColor = vec4(c, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      m.frustumCulled = false; m.renderOrder = 6;
      scene.add(m);
      return m;
    };
    this.base = sheet('base'); this.top = sheet('top');

    // ---- white-out when inside the cloud: a full-screen veil with wisps streaming past
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: Object.assign({ uFlow: { value: 0 } }, U),
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv; uniform float uIn; uniform float uBank; uniform float uFlow; uniform float uStorm; uniform float uNight; uniform float uFlash;
        ${NOISE}
        ${ATMOS}
        void main(){
          vec2 q = (vUv - 0.5) * vec2(1.6, 1.0);
          float r = length(q);
          // wisps streaming past: two layers of noise zooming outward from the centre of view,
          // cross-faded so the motion loops without a seam
          float ph = fract(uFlow * 0.25), ph2 = fract(uFlow * 0.25 + 0.5);
          float w1 = fbm3(q * 2.2 / (0.6 + ph) + 3.0) , w2 = fbm3(q * 2.2 / (0.6 + ph2) + 11.0);
          float w = mix(w1, w2, abs(ph * 2.0 - 1.0));
          float a = uIn * (0.32 + 0.38 * smoothstep(0.35, 0.8, w)) * (0.7 + 0.3 * smoothstep(0.05, 0.7, r));
          // deep in the cloud bank between maps: a full white-out, still with wisps rushing past
          a = max(a, uBank * (0.8 + 0.15 * smoothstep(0.3, 0.75, w)));
          vec3 c = (uSunColor * 0.2 + uSkyColor * 0.95 + vec3(0.08)) * mix(1.0, 0.55, uStorm) * (0.85 + 0.3 * w);
          c = mix(c, c * mix(vec3(0.35, 0.4, 0.55), vec3(0.8, 0.81, 0.84), uStorm), uNight * 0.8);
          c += vec3(0.9, 0.95, 1.1) * uFlash;
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.veil.frustumCulled = false; this.veil.renderOrder = 999;
    scene.add(this.veil);
    this.inside = 0; this.flow = 0; this.bank = null; this.bankIn = 0; this.bankHold = 0;
  }

  // A towering bank of cloud between two maps: from (x, z) it runs `len` metres along (dx, dz),
  // `wide` metres to each side, from the ground up past where the flock can climb. Flying in,
  // it thickens to a full white-out (bankIn = 1) deep inside.
  setBank(b) {
    this.bank = b; this.bankIn = 0;
    if (!b) { if (this.bankMesh) this.bankMesh.visible = false; return; }
    const M = 420, rng = (() => { let a = 99; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
    if (!this.bankMesh) {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', this.puffs.geometry.attributes.position); g.setIndex(this.puffs.geometry.index);
      this.bP = new THREE.InstancedBufferAttribute(new Float32Array(M * 4), 4);
      this.bA = new THREE.InstancedBufferAttribute(new Float32Array(M * 2), 2);
      g.setAttribute('aP', this.bP); g.setAttribute('aA', this.bA); g.instanceCount = M;
      this.bankMesh = new THREE.Mesh(g, this.puffs.material);
      this.bankMesh.frustumCulled = false; this.bankMesh.renderOrder = 7;
      this.scene.add(this.bankMesh);
    }
    const px = -b.dz, pz = b.dx;
    for (let i = 0; i < M; i++) {
      // scattered wisps well before the bank, thickening into it: the way in reads as cloud building up
      const along = -900 + Math.pow(rng(), 0.55) * (b.len + 900), side = (rng() * 2 - 1) * b.wide * (0.6 + 0.4 * rng());
      const x = b.x + b.dx * along + px * side, z = b.z + b.dz * along + pz * side;
      const g0 = height(x, z), up = rng();
      this.bP.setXYZW(i, x, g0 + 40 + up * up * (b.top || 1500), z, 260 + rng() * 380);
      this.bA.setXY(i, (0.75 + 0.2 * rng()) * Math.min(1, Math.max(0.25, (along + 900) / 900)), rng());
    }
    this.bP.needsUpdate = true; this.bA.needsUpdate = true;
    this.bankMesh.visible = true;
  }
  // how deep in the bank a point is: 0 outside .. 1 deep inside
  bankDepth(x, z) {
    const b = this.bank; if (!b || b.exit) return 0;      // the bank you've just flown out of: only the timed fade (bankHold) whitens
    const rx = x - b.x, rz = z - b.z, along = rx * b.dx + rz * b.dz, side = Math.abs(rx * -b.dz + rz * b.dx);
    const into = Math.min(along + 100, b.len - along);                           // metres from the nearer end
    return Math.min(1, Math.max(0, into / (b.ramp || 380))) * Math.min(1, Math.max(0, (b.wide - side) / 300));
  }

  // clouds with a body (deepclouds.js) have taken over, or not
  plain(v) { this.hidden = !v; if (this.hidden) this.puffs.visible = this.base.visible = this.top.visible = false; }
  // cover: 0..1 cloud cover; storm: 0..1; speed: the flock's speed (wisps rush faster)
  update(dt, camera, cover, storm, speed) {
    const c = this.cu, t = this.u.uTime.value;
    // the layer: fair-weather cumulus high up; lower, thicker and taller as the weather worsens.
    // Never lower than ~850 m over the (smoothed) terrain around you, so in bad weather you fly
    // under the clouds and only enter them when you climb up into them.
    const cx0 = camera.position.x, cz0 = camera.position.z;
    let gMax = -1e9;
    for (const [ox, oz] of [[0, 0], [600, 0], [-600, 0], [0, 600], [0, -600], [1200, 0], [-1200, 0], [0, 1200], [0, -1200]]) gMax = Math.max(gMax, height(cx0 + ox, cz0 + oz));
    this.gRef = this.gRef === undefined ? gMax : this.gRef + (gMax - this.gRef) * Math.min(1, dt * 0.15);
    const baseT = Math.max(2050 - 430 * cover - 280 * storm, this.gRef + 850 - 150 * storm);
    const topT = baseT + 450 + 350 * cover + 600 * storm;
    c.uBase.value += (baseT - c.uBase.value) * Math.min(1, dt * 0.25);
    c.uTop.value += (topT - c.uTop.value) * Math.min(1, dt * 0.25);
    c.uCover.value = cover; c.uStorm.value = storm; if (this.u.uCloudBase) this.u.uCloudBase.value = c.uBase.value;
    const B = c.uBase.value, T = c.uTop.value, cx = camera.position.x, cz = camera.position.z;
    // puffs: wrapped around the camera so they stay put in the world as you fly through
    const show = Math.min(1, 0.18 + cover * 0.95);
    let j = 0;                                         // only the puffs that show are drawn (they're packed to the front)
    for (let i = 0; i < N; i++) {
      const s = this.seed, k = i * 4;
      if (s[k + 3] >= show) continue;
      const wrap = (v, c0) => c0 + ((((v - c0 + BOX) % (2 * BOX)) + 2 * BOX) % (2 * BOX)) - BOX;
      const x = wrap(s[k] * 2 * BOX * 7 + t * 3.5, cx), z = wrap(s[k + 1] * 2 * BOX * 7 + t * 1.6, cz);
      const h = s[k + 2];
      const y = B + 60 + h * h * Math.max(60, T - B - 120);
      const size = (160 + s[k + 3] * 300) * (1 + storm * 0.6 * h);
      this.iP.setXYZW(j, x, y, z, size);
      // thinner where the large-scale pattern has gaps (the same pattern as the sheets)
      const patt = vnoise(x * 0.0009 + t * 0.004, z * 0.0009 + t * 0.002);
      const on = (s[k + 3] < show ? 1 : 0) * (0.35 + 0.65 * Math.min(1, Math.max(0, (patt - (0.95 - cover)) * 3 + 0.4)));
      if (on < 0.02) continue;
      this.iA.setXY(j, on * (0.55 + 0.35 * cover), s[k]);
      j++;
    }
    this.puffs.geometry.instanceCount = j; this.puffs.visible = j > 0 && !this.hidden;
    this.iP.needsUpdate = true; this.iA.needsUpdate = true;
    this.base.position.set(cx, B + 40, cz); this.top.position.set(cx, T - 30, cz);
    this.base.visible = this.top.visible = cover > 0.45 && !this.hidden;
    // inside the cloud?
    const y = camera.position.y;
    const inLayer = Math.min(1, Math.max(0, (y - B) / 70)) * Math.min(1, Math.max(0, (T - y) / 70));
    const patt = vnoise(cx * 0.0009 + t * 0.004, cz * 0.0009 + t * 0.002) * 0.75 + vnoise(cx * 0.0045, cz * 0.0045) * 0.25;
    const dense = Math.min(1, Math.max(0, (patt - (1 - cover * 0.95)) / 0.12));
    const want = inLayer * dense * Math.min(1, cover * 1.25);
    if (this.hidden) this.inside = 0;                    // (the real cloud closes in by itself)
    else this.inside += (want - this.inside) * Math.min(1, dt * 1.6);
    c.uIn.value = this.inside;
    // above the deck: the overcast gloom is below you, the sun is out
    const above = Math.min(1, Math.max(0, (y - T) / 120)) * Math.min(1, cover * 1.4);
    c.uAbove.value += (above - c.uAbove.value) * Math.min(1, dt * 0.8);
    this.flow += dt * (0.4 + speed * 0.04);
    this.veil.material.uniforms.uFlow.value = this.flow;
    // the cloud bank between maps
    const bd = this.bankDepth(cx, cz);
    this.bankIn += (bd - this.bankIn) * Math.min(1, dt * 2.5);
    if (this.bankHold) this.bankIn = Math.max(this.bankIn, this.bankHold);     // held white while the next map loads in
    c.uBank.value = this.bankIn;
    this.inside = Math.max(this.inside, this.bankIn);
    c.uIn.value = this.inside;
    this.veil.visible = this.inside > 0.01;
    // thicker haze inside, so the ground and far hills disappear; the flock (close by) stays visible
    this.u.uFogDensity.value = Math.max(this.u.uFogDensity.value, 0.0011 * this.inside);
    return this.inside;
  }
}
