// Waterfalls, drawn in four layers for each real fall (see places.js / tools/falls.py):
//   1. wet rock: a dark, glistening strip down the cliff along the real stream line, with trickles
//   2. the falling curtain: leaves the lip in a slight arc and hangs free in front of the rock,
//      turned to face the viewer; a solid sheet at the lip that breaks into "horsetail" clumps and
//      strands lower down, its streaks stretching as the water speeds up (s = g t^2 / 2)
//   3. a spray veil around the lower half, widening toward the foot
//   4. billowing mist at the foot that drifts with the wind, with a rainbow at 42 degrees from the
//      point opposite the sun when the sun is behind you
//   5. near by, the water's single drops: thrown off the lip and shed all the way down, each a short streak along its own path,
//      and at the foot the bursts and beads thrown up where the water lands (the idea is from iamtechartist/water-world, MIT;
//      written anew here for falls of 100 to 260 m). Only the nearest falls have them, and they fade out by 800 m.
// Spring snowmelt makes them fuller, autumn thinner; in winter they freeze into icicle curtains.
import * as THREE from 'three';
import { NOISE, ATMOS } from './glsl.js';
import { FALLS, fallsReady } from './places.js';
import { height } from './world.js';

const G = 9.81, LEVELS = 56;

export class Falls {
  constructor(scene, uniforms, light = false) {
    this.light = light;      // phones: a third of the drops
    this.scene = scene; this.u = uniforms; this.ready = false; this.list = [];
    fallsReady.then(() => this._build());
  }

  // the free-hanging centre line: ballistic from the lip, pushed clear of the (smoothed) cliff
  _curtain(f) {
    const top = f.top, bot = f.bot;
    let dx = bot[0] - top[0], dz = bot[2] - top[2];
    const hl = Math.hypot(dx, dz) || 1; dx /= hl; dz /= hl;
    const D = Math.max(10, top[1] - bot[1]), v0 = 2.2 + D / 110;
    const pts = []; let out = 0;
    for (let k = 0; k < LEVELS; k++) {
      const s = D * k / (LEVELS - 1), y = top[1] - s;
      out = Math.max(out, v0 * Math.sqrt(2 * s / G));
      // the terrain mesh is coarser than the real cliff: keep the curtain a few metres in front of it
      for (let it = 0; it < 80 && height(top[0] + dx * out, top[2] + dz * out) > y - 3.5; it++) out += 1.5;
      pts.push([top[0] + dx * out, y, top[2] + dz * out, s]);
    }
    return { pts, D };
  }

  _build() {
    if (!FALLS.length) return;
    // ---- layers 2 and 3: curtain and veil (camera-facing strips around a centre line)
    const cP = [], cA = [], cB = [], cI = [];
    // ---- layer 1: wet rock along the stream line
    const rP = [], rA = [], rI = [];
    for (const [fi, f] of FALLS.entries()) {
      const { pts, D } = this._curtain(f);
      f.curtain = pts; f.D = D;
      const w = f.w * 1.3;                                    // a touch larger than life, like the birds
      for (const layer of [0, 1]) {
        const base = cP.length / 3;
        for (let k = 0; k < pts.length; k++) {
          const t = k / (pts.length - 1);
          const half = layer === 0 ? w * 0.5 * (0.8 + 0.9 * t) : w * (0.7 + 2.6 * t * t);
          for (const sd of [-1, 1]) {
            cP.push(pts[k][0], pts[k][1], pts[k][2]);
            cA.push(sd, t, pts[k][3], half);
            cB.push(layer, fi * 7.31, D, 0);
          }
          if (k > 0) { const a = base + k * 2; cI.push(a - 2, a - 1, a, a - 1, a + 1, a); }
        }
      }
      const P = f.pts, n = P.length, base = rP.length / 3;
      let dist = 0;
      for (let i = 0; i < n; i++) {
        const a = P[Math.max(0, i - 2)], b = P[Math.min(n - 1, i + 2)];
        let ex = b[0] - a[0], ez = b[2] - a[2]; const l = Math.hypot(ex, ez) || 1; ex /= l; ez /= l;
        if (i > 0) dist += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]);
        const half = w * (1.1 + 0.8 * i / (n - 1));
        for (const sd of [-1, 1]) { rP.push(P[i][0] - ez * half * sd, P[i][1] + 2.2, P[i][2] + ex * half * sd); rA.push(sd, dist, fi * 3.7, i / (n - 1)); }
        if (i > 0) { const a = base + i * 2; rI.push(a - 2, a - 1, a, a - 1, a + 1, a); }
      }
      this.list.push(f);
    }

    const rock = new THREE.BufferGeometry();
    rock.setAttribute('position', new THREE.Float32BufferAttribute(rP, 3));
    rock.setAttribute('aR', new THREE.Float32BufferAttribute(rA, 4));
    rock.setIndex(rI);
    this.rock = new THREE.Mesh(rock, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      vertexShader: /* glsl */ `
        attribute vec4 aR; varying vec4 vR; varying vec3 vW;
        void main(){ vR = aR; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec4 vR; varying vec3 vW; uniform vec3 uPhotoLight; uniform vec4 uSeason; uniform float uNight;
        ${NOISE}
        ${ATMOS}
        void main(){
          float side = vR.x, d = vR.y, seed = vR.z;
          float edge = 1.0 - smoothstep(0.3, 1.0, abs(side) + (vnoise(vec2(d * 0.05, seed)) - 0.5) * 0.5);
          if (edge <= 0.0) discard;
          // dark wet stone with a soft sheen, and a few thin trickles running down it
          float tm = uTime * (1.0 - uSeason.y);
          float tr = smoothstep(0.78, 0.95, vnoise(vec2(side * 9.0 + seed, d * 0.04 - tm * 0.6)));
          vec3 v = normalize(cameraPosition - vW);
          float sheen = pow(max(dot(reflect(-uSunDir, vec3(0.0, 0.3, 0.0) + v * 0.7), v), 0.0), 8.0);
          vec3 c = mix(vec3(0.05, 0.06, 0.07), vec3(0.75, 0.8, 0.84), tr * 0.8) * (uPhotoLight * 0.6 + 0.04);
          c += uSunColor * sheen * 0.05;
          c = mix(c, vec3(0.72, 0.82, 0.9) * uPhotoLight * 0.6, uSeason.y * 0.6);   // iced over
          c = applyHaze(c, vW);
          gl_FragColor = vec4(c, edge * (0.42 + tr * 0.4));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.rock.frustumCulled = false; this.rock.renderOrder = 3;
    this.scene.add(this.rock);

    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cP, 3));
    cg.setAttribute('aC', new THREE.Float32BufferAttribute(cA, 4));
    cg.setAttribute('aL', new THREE.Float32BufferAttribute(cB, 4));
    cg.setIndex(cI);
    this.curtain = new THREE.Mesh(cg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec4 aC; attribute vec4 aL; uniform vec4 uSeason;
        varying vec4 vC; varying vec4 vL; varying vec3 vW; varying vec3 vN;
        void main(){
          vC = aC; vL = aL;
          vec3 toCam = cameraPosition - position; toCam.y = 0.0;
          vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), normalize(toCam + vec3(1e-4, 0.0, 0.0))));
          // fuller with spring snowmelt, thinner in autumn, narrow icicles in winter
          float vol = mix(1.0, 0.65, uSeason.x) * mix(1.0, 1.3, uSeason.z) * mix(1.0, 0.75, uSeason.y);
          vec3 p = position + right * aC.x * aC.w * vol;
          vW = p; vN = normalize(toCam + vec3(1e-4, 0.0, 0.0));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec4 vC; varying vec4 vL; varying vec3 vW; varying vec3 vN;
        uniform vec3 uPhotoLight; uniform vec4 uSeason; uniform float uNight;
        ${NOISE}
        ${ATMOS}
        void main(){
          float side = vC.x, t = vC.y, s = vC.z, layer = vL.x, seed = vL.y, D = vL.z;
          float winter = uSeason.y;
          float tm = uTime * (1.0 - winter);
          // time since leaving the lip: patterns move with the water and stretch as it speeds up
          float tf = sqrt(2.0 * max(s, 0.0) / 9.81);
          float y = tf * 1.6 - tm * 1.25;
          float ax = abs(side);
          vec3 v = normalize(cameraPosition - vW);
          float back = pow(max(dot(-v, uSunDir), 0.0), 3.0);        // sun shining through the water
          float lit = 0.62 + 0.3 * max(dot(vN, uSunDir), 0.0) + back * 0.45;
          vec3 light = uPhotoLight * lit * (1.0 - uNight * 0.55) + uSkyColor * 0.06;
          float a; vec3 col;
          if (layer < 0.5) {
            // curtain: columns of water; cohesive at the lip, horsetail clumps and gaps lower down
            float cols = side * (3.0 + D * 0.01) + seed;
            float n1 = vnoise(vec2(cols * 1.7, y * 2.2));
            float n2 = vnoise(vec2(cols * 4.3 + 7.0, y * 5.5));
            float n3 = vnoise(vec2(cols * 9.0 + 3.0, y * 13.0));
            float cohere = 1.0 - smoothstep(0.03, 0.4, t);
            float closeUp = 1.0 - smoothstep(0.15, 0.6, fwidth(y) * 20.0);
            float n4 = vnoise(vec2(cols * 22.0 + 1.0, y * 34.0));
            float clumps = smoothstep(0.38, 0.8, n1 * 0.55 + n2 * 0.3 + n3 * 0.15 + (n4 - 0.5) * 0.25 * closeUp);
            float ragged = ax + (n2 - 0.5) * mix(0.15, 0.7, t);
            float edge = 1.0 - smoothstep(mix(0.75, 0.35, t), 1.0, ragged);
            // below the lip it falls in ropes and in surges: comets with a dense head and a thinning tail, the wet rock showing between them
            float surge = vnoise(vec2(cols * 0.8 + 20.0, y * 0.8)), tail = fract(y * 0.55 + surge * 1.7 + floor(cols * 1.3) * 0.37), comet = smoothstep(0.0, 0.12, tail) * (1.0 - smoothstep(0.25, 1.0, tail));
            float body = clamp(clumps * (0.55 + 0.6 * surge) + comet * 0.35 * smoothstep(0.1, 0.4, t), 0.0, 1.0);
            // each rope is round: lit on the sun's side, blue-grey on the other
            float rel = (n2 - vnoise(vec2((cols + 0.10) * 4.3 + 7.0, y * 5.5))) * 2.2 * (1.0 - cohere) * (1.0 - smoothstep(0.02, 0.10, fwidth(cols)));
            a = edge * mix(0.10 + 0.90 * body, 0.92, cohere * (1.0 - 0.35 * smoothstep(0.55, 0.3, n1)));
            // seen from near, the ropes come apart into threads, and the threads into drops
            float fine = (1.0 - smoothstep(0.008, 0.03, fwidth(cols))) * (1.0 - cohere);
            if (fine > 0.0) {
              float wav = (n1 - 0.5) * 0.35, th = smoothstep(0.52, 0.80, vnoise(vec2((cols + wav) * 21.0, y * 3.0))), bead = smoothstep(0.35, 0.62, vnoise(vec2((cols + wav) * 21.0, y * 42.0)));
              th *= mix(1.0, bead, smoothstep(0.25, 0.75, t)); float lace = th * (1.0 - smoothstep(0.75, 1.0, ax)) * (0.35 + 0.65 * surge);
              body = mix(body, clamp(body * 0.62 + th * 0.62, 0.0, 1.0), fine); a = mix(a, max(a * (0.62 + 0.5 * th), lace * 0.75), fine);
            }
            a *= 1.0 - smoothstep(0.82, 1.0, t);                    // dissolving into the spray
            col = mix(vec3(0.46, 0.55, 0.61), vec3(0.96, 0.98, 1.0), clamp(0.22 + 0.78 * body + rel, 0.0, 1.0));
            col = mix(col, vec3(0.8, 0.9, 0.97), winter);
            a = mix(a, edge * (0.55 + 0.35 * n1), winter);
          } else {
            // spray veil: soft drifting mist streaks, heavier toward the foot
            float n = vnoise(vec2(side * 2.2 + seed, y * 0.9 - tm * 0.15)) * 0.6 + vnoise(vec2(side * 5.0, y * 2.5)) * 0.4;
            float nn = smoothstep(0.35, 0.85, n);
            a = (1.0 - smoothstep(0.0, 1.0, ax)) * smoothstep(0.3, 0.95, t) * (1.0 - smoothstep(0.92, 1.0, t)) * (0.03 + 0.14 * nn) * smoothstep(40.0, 140.0, D + 60.0);
            a *= 1.0 - winter;
            col = vec3(0.92, 0.95, 0.97);
          }
          if (a < 0.01) discard;
          vec3 c = col * light;
          c = applyHaze(c, vW);
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.curtain.frustumCulled = false; this.curtain.renderOrder = 5;
    this.scene.add(this.curtain);

    // ---- layer 5: the outflow. From the plunge pool the water runs on down its real stream
    // (traced through the swissTLM3D network) until it joins a valley river or a lake.
    const oP = [], oA = [], oI = [];
    for (const [fi, f] of this.list.entries()) {
      const O = f.out || [];
      if (O.length < 3) continue;
      const n = Math.min(O.length, 760), base = oP.length / 3;          // at most ~3 km
      let dist = 0;
      for (let i = 0; i < n; i++) {
        const a = O[Math.max(0, i - 2)], b = O[Math.min(n - 1, i + 2)];
        let ex = b[0] - a[0], ez = b[2] - a[2]; const l = Math.hypot(ex, ez) || 1; ex /= l; ez /= l;
        const slope = Math.max(0, (a[1] - b[1]) / l);
        if (i > 0) dist += Math.hypot(O[i][0] - O[i - 1][0], O[i][2] - O[i - 1][2]);
        const t = i / (n - 1);
        // a few metres wide, drawn a little wider than life; it fans out into the pool at the start
        const half = (1.6 + 1.6 * t + f.w * 0.25) * (1 + 1.5 * Math.max(0, 1 - dist / 25));
        const end = f.outEnd !== 'none' ? 1 - Math.max(0, (i - (n - 8)) / 8) : 1;   // blend into the river/lake
        for (const sd of [-1, 1]) {
          oP.push(O[i][0] - ez * half * sd, O[i][1] + 1.2 + Math.min(2.5, slope * 2.5), O[i][2] + ex * half * sd);
          oA.push(sd, dist, Math.min(1, slope * 1.6), end * Math.min(1, 0.3 + dist / 12));
        }
        if (i > 0) { const k = base + i * 2; oI.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      }
    }
    if (oI.length) {
      const og = new THREE.BufferGeometry();
      og.setAttribute('position', new THREE.Float32BufferAttribute(oP, 3));
      og.setAttribute('aO', new THREE.Float32BufferAttribute(oA, 4));
      og.setIndex(oI);
      this.outflow = new THREE.Mesh(og, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
        vertexShader: /* glsl */ `attribute vec4 aO; varying vec4 vO; varying vec3 vW; void main(){ vO = aO; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec4 vO; varying vec3 vW; uniform vec3 uPhotoLight; uniform vec4 uSeason; uniform float uNight;
          ${NOISE}
          ${ATMOS}
          void main(){
            float side = vO.x, d = vO.y, steep = vO.z, keep = vO.w;
            float winter = uSeason.y, autumn = uSeason.x, spring = uSeason.z;
            float tm = uTime * (1.0 - winter);
            float f = d - tm * mix(2.0, 6.0, steep);
            // ragged banks, narrower in autumn, fuller in spring
            float bank = 0.55 + 0.35 * vnoise(vec2(d * 0.08, 3.0)) ;
            bank *= mix(1.0, 0.7, autumn) * mix(1.0, 1.2, spring);
            float edge = 1.0 - smoothstep(bank * 0.6, bank, abs(side));
            if (edge <= 0.0) discard;
            // flowing water: streaks carried downstream, white riffles over steep, rocky stretches
            float r1 = vnoise(vec2(side * 3.0, f * 0.35)) * 0.6 + vnoise(vec2(side * 7.0 + 4.0, f * 0.9)) * 0.4;
            float white = smoothstep(0.55, 0.85, r1) * mix(0.25, 1.0, steep);
            vec3 water = mix(vec3(0.3, 0.46, 0.5), vec3(0.52, 0.66, 0.7), r1 * 0.5);
            water = mix(water, vec3(0.92, 0.95, 0.96), white);
            water = mix(water, vec3(0.8, 0.88, 0.94), winter);            // frozen in winter
            vec3 v = normalize(cameraPosition - vW);
            float glint = pow(max(dot(reflect(-uSunDir, normalize(vec3((r1 - 0.5) * 0.6, 1.0, 0.0))), v), 0.0), 60.0) * (1.0 - white);
            vec3 c = water * (uPhotoLight * 0.55 + uSkyColor * 0.12) * (1.0 - uNight * 0.5) + uSunColor * glint * 0.3;
            c = applyHaze(c, vW);
            // thin far away: let the photo carry it rather than a hard line
            float far = 1.0 - smoothstep(700.0, 1500.0, length(cameraPosition - vW));
            gl_FragColor = vec4(c, edge * keep * far * mix(0.82, 0.95, white));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      this.outflow.frustumCulled = false; this.outflow.renderOrder = 3;
      this.scene.add(this.outflow);
    }

    // ---- the plunge pool: churning white water where the fall lands (open water, not ice)
    const pools = this.list.filter((f) => f.D > 25);
    const pg = new THREE.BufferGeometry(), pp = [], pa = [], pi = [];
    for (const [k, f] of pools.entries()) {      // (it runs level into the rock behind, never up it)
      const F = f.curtain[f.curtain.length - 1], r = 6 + Math.min(16, f.D * 0.07), base = pp.length / 3, y0 = height(F[0], F[2]), R = 7, A = 32;
      for (let i = 0; i <= R; i++) for (let j = 0; j <= A; j++) {      // rings, so that it lies on the uneven ground; it thins out where the rock rises behind
        const an = j / A * Math.PI * 2, q = i / R, x = F[0] + Math.cos(an) * r * q, z = F[2] + Math.sin(an) * r * q, h = height(x, z);
        pp.push(x, Math.min(h, y0 + 0.8) + 0.9, z); pa.push(Math.cos(an) * q, Math.sin(an) * q, 1 - Math.min(1, Math.max(0, (h - y0 - 0.4) / 1.6)), r);
        if (i < R && j < A) { const o = base + i * (A + 1) + j, w = o + A + 1; pi.push(o, w, o + 1, o + 1, w, w + 1); }
      }
    }
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
    pg.setAttribute('aQ', new THREE.Float32BufferAttribute(pa, 4));
    pg.setIndex(pi);
    this.pools = new THREE.Mesh(pg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      vertexShader: /* glsl */ `attribute vec4 aQ; varying vec4 vQ; varying vec3 vW; void main(){ vQ = aQ; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec4 vQ; varying vec3 vW; uniform vec3 uPhotoLight; uniform vec4 uSeason; uniform float uNight;
        ${NOISE}
        ${ATMOS}
        void main(){
          float r = length(vQ.xy), tm = uTime * (1.0 - uSeason.y); vec2 dir = vQ.xy / max(r, 0.08), p = vW.xz;
          // foam boiling outward from where the water hits: two copies of the same froth slide away in turn, so no spokes gather in the middle
          float pa = fract(tm * 0.55), pb = fract(tm * 0.55 + 0.5), k = abs(pa * 2.0 - 1.0); vec2 qa = p - dir * pa * 2.6, qb = p - dir * pb * 2.6 + 17.3;
          float fa = vnoise(qa * 0.75) * 0.5 + vnoise(qa * 1.9 + 3.1) * 0.32 + vnoise(qa * 4.7) * 0.18, fb = vnoise(qb * 0.75) * 0.5 + vnoise(qb * 1.9 + 3.1) * 0.32 + vnoise(qb * 4.7) * 0.18;
          float boil = mix(fa, fb, k), shore = vnoise(p * 0.45 + 7.0) * 0.6 + vnoise(p * 1.7) * 0.4;
          boil = clamp(boil + (1.0 - smoothstep(0.0, 0.5, r)) * 0.35, 0.0, 1.0);
          float a = (1.0 - smoothstep(0.35, 0.72, r + (shore - 0.5) * 0.75)) * (0.35 + 0.65 * smoothstep(0.35, 0.65, boil)) * smoothstep(0.0, 0.8, vQ.z);
          if (a < 0.02) discard;
          vec3 c = mix(vec3(0.55, 0.68, 0.72), vec3(0.95, 0.97, 0.98), smoothstep(0.3, 0.7, boil) * (1.0 - r * 0.5));
          c = mix(c, vec3(0.82, 0.9, 0.95), uSeason.y);
          c *= (uPhotoLight * 0.55 + uSkyColor * 0.12) * (1.0 - uNight * 0.5);
          c = applyHaze(c, vW);
          gl_FragColor = vec4(c, a * 0.9);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.pools.frustumCulled = false; this.pools.renderOrder = 4;
    this.scene.add(this.pools);

    // ---- layer 4: mist at the foot (more for taller falls)
    this.mist = [];
    for (const f of this.list) {
      const n = Math.round(18 + Math.min(70, f.D * 0.35)), foot = f.curtain[f.curtain.length - 1];
      for (let k = 0; k < n; k++) this.mist.push({ f, foot, a: Math.random() * 6.28, r: Math.random(), h: Math.random(), sp: 0.6 + Math.random() * 0.8, seed: Math.random() * 50, big: Math.min(1.8, 0.7 + f.D / 180) });
    }
    const nM = this.mist.length;
    this.mP = new Float32Array(nM * 3); this.mA = new Float32Array(nM * 3);
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(this.mP, 3).setUsage(THREE.DynamicDrawUsage));
    mg.setAttribute('aM', new THREE.BufferAttribute(this.mA, 3).setUsage(THREE.DynamicDrawUsage));
    this.mistMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: Object.assign({ uScale: { value: 400 } }, this.u),
      vertexShader: /* glsl */ `
        attribute vec3 aM; varying vec3 vM; varying vec3 vW; uniform float uScale;
        void main(){ vM = aM; vW = position; vec4 mv = viewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aM.y * uScale / max(1.0, -mv.z), 2.0, 260.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vM; varying vec3 vW; uniform vec3 uPhotoLight; uniform vec4 uSeason; uniform float uNight;
        ${NOISE}
        ${ATMOS}
        void main(){
          vec2 q = gl_PointCoord - 0.5;
          // a soft, lumpy puff rather than a disc
          float puff = smoothstep(0.5, 0.05, length(q) + (vnoise(q * 5.0 + vM.z) - 0.5) * 0.28);
          float a = puff * vM.x * (1.0 - uSeason.y) * 0.1;
          if (a < 0.004) discard;
          vec3 c = vec3(0.93, 0.95, 0.97) * (uPhotoLight * 0.62 + uSkyColor * 0.08) * (1.0 - uNight * 0.6);
          // rainbow: about 42 degrees from the antisolar point (red outside, violet inside)
          vec3 dir = normalize(vW - cameraPosition);
          float ang = degrees(acos(clamp(dot(dir, -uSunDir), -1.0, 1.0)));
          float band = (ang - 40.4) / 2.0;
          if (band > 0.0 && band < 1.0 && uSunDir.y > 0.04) {
            vec3 spec = clamp(vec3(abs(band * 6.0 - 3.0) - 1.0, 2.0 - abs(band * 6.0 - 2.0), 2.0 - abs(band * 6.0 - 4.0)), 0.0, 1.0);
            spec = spec.bgr;                                        // violet inside, red outside
            c += spec * uSunColor * 0.5 * sin(band * 3.14159) * (1.0 - uNight);
            a *= 1.35;
          }
          c = applyHaze(c, vW);
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mistMesh = new THREE.Points(mg, this.mistMat);
    this.mistMesh.frustumCulled = false; this.mistMesh.renderOrder = 6;
    this.scene.add(this.mistMesh);
    this._spray();
    this.ready = true;
  }

  // ---- layer 5: drops and splashes, for the two nearest falls (one instanced mesh each)
  _spray() {
    const DROPS = this.light ? 420 : 1300, BEADS = this.light ? 110 : 320, PUFFS = this.light ? 26 : 60, n = DROPS + BEADS + PUFFS, quad = new THREE.PlaneGeometry(1, 1), S = new Float32Array(n * 4), K = new Float32Array(n);
    for (let i = 0; i < n * 4; i++) S[i] = Math.random(); for (let i = 0; i < n; i++) K[i] = i < DROPS ? 0 : i < DROPS + BEADS ? 1 : 2;
    this.sprays = [0, 1].map(() => {
      const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(S, 4)); g.setAttribute('aKind', new THREE.InstancedBufferAttribute(K, 1)); g.instanceCount = n;
      const line = Array.from({ length: 12 }, () => new THREE.Vector3()), m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: Object.assign({ uLine: { value: line }, uFall: { value: new THREE.Vector4() }, uSide: { value: new THREE.Vector2(1, 0) }, uShow: { value: 0 } }, this.u),
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; attribute float aKind; uniform float uTime; uniform vec4 uSeason; uniform vec3 uLine[12]; uniform vec4 uFall; uniform vec2 uSide; uniform float uShow;      // uFall: height, half width, time to fall
          varying vec2 vQ; varying vec3 vA; varying vec3 vW;
          vec3 at(float t) { float f = clamp(t, 0.0, 1.0) * 11.0; int i = int(min(f, 10.0)); return mix(uLine[i], uLine[i + 1], f - float(i)); }
          void main(){
            float D = uFall.x, T = uFall.z, vol = mix(1.0, 0.6, uSeason.x) * mix(1.0, 1.3, uSeason.z); vec3 c, vel; float wid, len, al; vQ = position.xy * 2.0; vec2 breeze = vec2(0.9, -0.4), outw = vec2(-uSide.y, uSide.x);
            if (aKind < 0.5) {
              // a drop: let go somewhere between the lip and two thirds down, thrown a little clear, then falling on its own
              float from = aSeed.w < 0.35 ? 0.0 : aSeed.w * 0.7, t0 = sqrt(from), tt = t0 + fract(aSeed.x + uTime / (T * (1.0 - t0) * 1.05)) * (1.0 - t0) * 1.05, k = tt - t0, s = min(tt * tt, 1.0);
              float lat = aSeed.y * 2.0 - 1.0; lat = sign(lat) * pow(abs(lat), 0.6);      // (more of them toward the ragged edges)
              c = at(s); float half_ = uFall.y * (0.8 + 1.5 * s); c.xz += uSide * lat * half_ * (1.0 + k * (0.5 + aSeed.z)) + outw * (aSeed.z - 0.35) * (1.0 + 7.0 * k) + breeze * k * k * T * T * 0.10 * aSeed.z;
              float sp = 9.81 * tt * T; vel = normalize(vec3(uSide.x * lat * 1.6 + breeze.x * k * 3.0, -max(sp, 2.0), uSide.y * lat * 1.6 + breeze.y * k * 3.0)); len = 0.35 + min(sp, 32.0) * 0.045; wid = 0.05 + 0.10 * aSeed.z;
              al = smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.96, 1.0, s)) * (0.35 + 0.5 * aSeed.z);
            } else {
              vec3 foot = uLine[11]; float big = clamp(D / 120.0, 0.7, 1.7), an = aSeed.z * 6.2832;
              if (aKind < 1.5) {
                // a bead thrown up by the landing water: up, out, and down again
                float life = 0.7 + 0.9 * aSeed.y, n = uTime / life + aSeed.x * 9.0, t = fract(n) * life; float h = fract(aSeed.w + floor(n) * 0.618); vec2 dir = vec2(cos(an + h * 6.0), sin(an + h * 6.0));
                float up = (5.0 + 7.5 * h) * sqrt(big), out_ = (1.5 + 5.0 * aSeed.y) * big; c = foot + vec3(dir.x * out_ * t, up * t - 4.9 * t * t + 0.8, dir.y * out_ * t) + vec3(uSide.x, 0.0, uSide.y) * (aSeed.x - 0.5) * uFall.y * 2.6; vel = normalize(vec3(dir.x * out_, up - 9.81 * t, dir.y * out_));
                len = 0.25 + 0.05 * length(vec2(out_, up - 9.81 * t)); wid = 0.05 + 0.09 * aSeed.w; al = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.7, 1.0, t / life)) * 0.8;
              } else {
                // a burst: white, sudden, soon thin
                float life = 1.1 + 0.9 * aSeed.y, n = uTime / life + aSeed.x * 7.0, t = fract(n), h = fract(aSeed.w + floor(n) * 0.618); vec2 dir = vec2(cos(an + h * 5.0), sin(an + h * 5.0));
                c = foot + vec3(uSide.x, 0.0, uSide.y) * (h - 0.5) * uFall.y * 3.0; c.xz += dir * (0.5 + 5.0 * t * aSeed.y) * big + breeze * t * 2.5; c.y += (0.6 + (5.0 + 6.0 * h) * t * (1.35 - t)) * big; len = wid = (1.6 + 5.5 * sqrt(t)) * big; al = smoothstep(0.0, 0.06, t) * pow(1.0 - t, 1.7) * 0.5; vel = vec3(0.0, 1.0, 0.0);
              }
            }
            vec3 to = cameraPosition - c; float dist = length(to); vec3 right = normalize(cross(vel, to)); if (aKind > 1.5) { vec3 f = to / dist; right = normalize(cross(vec3(0.0, 1.0, 0.0), f)); vel = cross(f, right); }
            float w2 = aKind > 1.5 ? wid : max(wid, dist * 0.0012); al *= min(1.0, wid / w2 * 1.7) * uShow * vol * (1.0 - uSeason.y);      // (never thinner than a pixel; fainter instead)
            vA = vec3(al, aKind, aSeed.z * 9.0); vW = c + vel * position.y * len + right * position.x * w2; gl_Position = al < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vW, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec2 vQ; varying vec3 vA; varying vec3 vW; uniform vec3 uPhotoLight; uniform float uNight;
          ${NOISE}
          ${ATMOS}
          void main(){
            float a = vA.y < 1.5 ? exp(-vQ.x * vQ.x * 3.0) * (1.0 - vQ.y * vQ.y) : exp(-dot(vQ, vQ) * 3.2) * (0.35 + 1.1 * vnoise(vQ * 2.6 + vA.z)) - 0.03; a *= vA.x; if (a < 0.006) discard;
            vec3 v = normalize(cameraPosition - vW); float back = pow(max(dot(-v, uSunDir), 0.0), 4.0);      // drops against the sun light up
            vec3 c = vec3(0.95, 0.97, 1.0) * (uPhotoLight * (0.78 + back * 0.7) + uSkyColor * 0.08) * (1.0 - uNight * 0.6); c = applyHaze(c, vW); gl_FragColor = vec4(c, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      m.frustumCulled = false; m.renderOrder = 7; m.visible = false; this.scene.add(m); return m;
    });
  }
  _near(cam) {
    const d = this.list.map((f) => { let q = 1e9; for (const k of [0, 14, 28, 42, LEVELS - 1]) { const p = f.curtain[k]; q = Math.min(q, Math.hypot(p[0] - cam.x, p[1] - cam.y, p[2] - cam.z)); } return [q, f]; }).sort((a, b) => a[0] - b[0]);
    this.sprays.forEach((m, i) => {
      const [q, f] = d[i] || [1e9]; m.visible = q < 800 && this.u.uSeason.value.y < 0.98; if (!m.visible) return; const U = m.material.uniforms, T = f.curtain[0], B = f.curtain[LEVELS - 1];
      if (m.fall !== f) { m.fall = f; for (let k = 0; k < 12; k++) U.uLine.value[k].set(...f.curtain[Math.round(k / 11 * (LEVELS - 1))]); U.uLine.value[11].y = Math.max(B[1], height(B[0], B[2]) + 0.6); U.uFall.value.set(f.D, f.w * 0.65, Math.sqrt(2 * f.D / G), 0); }
      const x = cam.x - (T[0] + B[0]) / 2, z = cam.z - (T[2] + B[2]) / 2, l = Math.hypot(x, z) || 1; U.uSide.value.set(z / l, -x / l); U.uShow.value = 1 - Math.max(0, Math.min(1, (q - 450) / 350));      // (across, as the curtain is seen)
    });
  }

  // returns how loud the nearest falls are at the listener (0..1)
  update(dt, scale, listener) {
    if (!this.ready) return 0;
    this.mistMat.uniforms.uScale.value = scale; if (listener) this._near(listener);
    const wx = 0.9, wz = -0.4;                                 // light breeze carrying the spray
    this.mist.forEach((m, i) => {
      const F = m.foot, B = m.big;
      m.h += dt * 0.07 * m.sp; if (m.h > 1) { m.h -= 1; m.r = Math.random(); m.a = Math.random() * 6.28; }
      m.a += dt * 0.18 * m.sp;
      const rad = (3 + m.r * 12 + m.h * 16) * B;
      const drift = m.h * m.h * 30 * B;
      this.mP[i * 3] = F[0] + Math.cos(m.a) * rad + wx * drift;
      this.mP[i * 3 + 1] = F[1] + 6 + m.h * 34 * B + m.r * 6;
      this.mP[i * 3 + 2] = F[2] + Math.sin(m.a) * rad + wz * drift;
      this.mA[i * 3] = Math.sin(Math.min(1, m.h * 1.6) * Math.PI * 0.5) * (1 - m.h) * 1.4;   // fade in fast, out slowly
      this.mA[i * 3 + 1] = (10 + m.h * 22 + m.r * 8) * B;                                      // world size in metres
      this.mA[i * 3 + 2] = m.seed;
    });
    this.mistMesh.geometry.attributes.position.needsUpdate = true;
    this.mistMesh.geometry.attributes.aM.needsUpdate = true;
    let loud = 0;
    if (listener) for (const f of this.list) {
      let d = 1e9;
      for (const p of [f.curtain[0], f.curtain[f.curtain.length >> 1], f.curtain[f.curtain.length - 1]]) d = Math.min(d, Math.hypot(p[0] - listener.x, p[1] - listener.y, p[2] - listener.z));
      loud = Math.max(loud, Math.min(1, f.D / 140) / (1 + (d / 260) ** 2) * Math.max(0, 1 - d / 900));
    }
    return loud;
  }
}
