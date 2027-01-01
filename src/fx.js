import * as THREE from 'three';
import { DRAFTS, draftAt } from './world.js';
import { THERMALS, LANE_LINES, lanePoint, valleyDir, groundAt, flightFloor, windAt, laneStrength, FALL, LAKE, WATERS, CLOUD_ZONE } from './world.js';
import { makeRng } from './noise.js';
import { NOISE, ATMOS } from './glsl.js';

function softTexture(size = 128, puffs = 1, seed = 1) {
  const rng = makeRng(seed);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  for (let i = 0; i < puffs; i++) {
    const r = puffs === 1 ? size / 2 : size * (0.12 + rng() * 0.2);
    const x = puffs === 1 ? size / 2 : size * (0.25 + rng() * 0.5);
    const y = puffs === 1 ? size / 2 : size * (0.25 + rng() * 0.5);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(255,255,255,${puffs === 1 ? 1 : 0.35})`);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// soft round points; maxPx caps how big one can get on screen and points right at the lens
// fade out, so nothing swells into a blurry blob as it passes the camera
const pointsMaterial = (color, opacity, additive, maxPx = 64) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  uniforms: { uScale: { value: 400 }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
  vertexShader: /* glsl */ `
    attribute float aSize; attribute float aAlpha; uniform float uScale; varying float vA;
    void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = -mv.z; vA = aAlpha * smoothstep(18.0, 60.0, d); gl_PointSize = min(aSize * uScale / max(d, 1.0), ${maxPx.toFixed(1)}); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uOpacity; varying float vA;
    void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA * uOpacity; gl_FragColor = vec4(uColor * a, a); }`,
});

export class Effects {
  constructor(scene, uniforms) {
    this.scene = scene;
    this.uniforms = uniforms;
    this.rng = makeRng(11);
    this._thermals();
    this._streaks();
    this._clouds();
    if (FALL) this._waterfall();
    this._callRing();
    this._motes();
    this._batch();
  }

  // the cloud wisps and cumulus caps drawn together in one draw call (they were a sprite each)
  _batch() {
    const list = [...this.caps.map((sp) => [sp, 0]), ...this.clouds.map((sp) => [sp, 1])];
    for (const [sp] of list) this.scene.remove(sp);
    this.batchList = list;
    const n = Math.max(1, list.length), q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.bP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.bS = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iP', this.bP); g.setAttribute('iS', this.bS); g.instanceCount = list.length;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { tA: { value: this.capTex || this.cloudTex }, tB: { value: this.cloudTex }, uColor: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */ `
        attribute vec4 iP; attribute vec3 iS; varying vec2 vUv; varying float vA, vT;
        void main(){ vec4 mv = modelViewMatrix * vec4(iP.xyz, 1.0); mv.xy += position.xy * iS.xy; vUv = uv; vA = iP.w; vT = iS.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tA, tB; uniform vec3 uColor; varying vec2 vUv; varying float vA, vT;
        void main(){ vec4 tx = vT < 0.5 ? texture2D(tA, vUv) : texture2D(tB, vUv); if (tx.a * vA < 0.002) discard;
          gl_FragColor = vec4(uColor * tx.rgb, tx.a * vA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.batchMesh = new THREE.Mesh(g, mat); this.batchMesh.frustumCulled = false; this.batchMesh.renderOrder = 6;
    this.scene.add(this.batchMesh);
  }
  _syncBatch() {
    if (!this.batchMesh) return;
    this.batchList.forEach(([sp, k], i) => {
      this.bP.setXYZW(i, sp.position.x, sp.position.y, sp.position.z, sp.visible ? sp.material.opacity : 0);
      this.bS.setXYZ(i, sp.scale.x, sp.scale.y, k);
    });
    this.bP.needsUpdate = this.bS.needsUpdate = true;
    if (this.cloudCol) this.batchMesh.material.uniforms.uColor.value.copy(this.cloudCol);
  }

  // Air motes around the flock: tiny drifting specks that sell forward speed
  _motes() {
    const n = 180;
    this.mt = [];
    const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.mt.push({ x: 0, y: 0, z: 0, init: false }); size[i] = 0.25 + this.rng() * 0.35; alpha[i] = 0.4 + this.rng() * 0.6; }   // dust specks, not blobs
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    this.mtMat = pointsMaterial(0xfff4e0, 0.35, true, 2.5);
    this.mtPoints = new THREE.Points(g, this.mtMat);
    this.mtPoints.frustumCulled = false; this.mtPoints.renderOrder = 8;
    this.scene.add(this.mtPoints);
  }

  // Thermals as you would actually see them: a faint column of warm, hazy air (dust and pollen
  // lifted off the sunny ground, drifting up in a slow spiral and spreading out) and, at its
  // top, a soft fair-weather cumulus cap where the rising air condenses. Lit by the sun and sky
  // like the rest of the scene, so it never shows as dark blobs, and gone at night.
  _thermals() {
    for (const t of THERMALS) t.top = t.top || 380;
    const per = (t) => Math.round(34 * t.top / 380);
    const n = THERMALS.reduce((a, t) => a + per(t), 0);
    this.thP = [];
    const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n), seed = new Float32Array(n);
    for (const t of THERMALS) for (let k = 0; k < per(t); k++) {
      seed[this.thP.length] = this.rng();
      this.thP.push({ t, a: this.rng() * 6.28, r: 10 + this.rng() * t.r * 0.8, h: this.rng() * t.top, s: 16 + this.rng() * 22, sp: 0.4 + this.rng() * 0.5 });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.thMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: Object.assign({ uScale: { value: 400 }, uOpacity: { value: 0.13 } }, this.uniforms),
      vertexShader: /* glsl */ `
        attribute float aSize; attribute float aAlpha; attribute float aSeed; uniform float uScale;
        varying float vA; varying float vSeed; varying float vRise; varying vec3 vW;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
          vec4 mv = viewMatrix * w; float d = -mv.z;
          vA = aAlpha * smoothstep(25.0, 90.0, d); vSeed = aSeed; vRise = aAlpha;
          gl_PointSize = min(aSize * uScale / max(d, 1.0), 90.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        ${NOISE}
        ${ATMOS}
        uniform float uOpacity; uniform float uNight;
        varying float vA; varying float vSeed; varying float vRise; varying vec3 vW;
        void main(){
          vec2 q = gl_PointCoord - 0.5;
          // a ragged wisp, not a disc: the edge is broken up by noise that drifts slowly
          float n = vnoise(q * 3.2 + vec2(vSeed * 17.0, uTime * 0.08 + vSeed * 9.0)) * 0.6 + vnoise(q * 7.0 + vSeed * 31.0) * 0.4;
          float r = length(q * vec2(1.0, 1.25)) * 2.0;
          float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9) * vA * uOpacity * (1.0 - uNight * 0.85);
          if (a < 0.003) discard;
          // warm dust low down, paler vapour higher up; lit like the air around it
          vec3 tint = mix(vec3(0.92, 0.84, 0.72), vec3(0.97, 0.97, 0.98), smoothstep(0.2, 0.9, vRise));
          vec3 c = tint * (uSunColor * 0.32 + uSkyColor * 1.1);
          c = applyHaze(c, vW);
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.thPoints = new THREE.Points(g, this.thMat);
    this.thPoints.frustumCulled = false; this.thPoints.renderOrder = 5;
    this.scene.add(this.thPoints);
    for (const t of THERMALS) t.g = groundAt(t.x, t.z);
    // cumulus caps
    this.capTex = softTexture(128, 16, 9);
    this.caps = [];
    for (const t of THERMALS) {
      const big = t.top > 600, k = big ? 6 : 4;
      for (let i = 0; i < k; i++) {
        const m = new THREE.SpriteMaterial({ map: this.capTex, transparent: true, depthWrite: false, opacity: 0, color: 0xffffff, fog: false });
        const sp = new THREE.Sprite(m);
        const a = this.rng() * 6.28, rr = this.rng() * t.r * (big ? 1.1 : 0.8);
        const s = (big ? 220 : 150) + this.rng() * (big ? 160 : 90);
        sp.position.set(t.x + Math.cos(a) * rr, t.g + 40 + t.top + 30 + this.rng() * (big ? 90 : 45), t.z + Math.sin(a) * rr);
        sp.scale.set(s, s * (0.55 + this.rng() * 0.15), 1); sp.renderOrder = 6;
        sp.userData = { o: (big ? 0.5 : 0.32) + this.rng() * 0.15, ph: this.rng() * 6.28 };
        this.scene.add(sp); this.caps.push(sp);
      }
    }
  }

  // Spindrift-like air streaks flowing along the wind lanes (primary wind cue)
  _streaks() {
    const n = 320;
    this.st = [];
    const pos = new Float32Array(n * 6), alpha = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) this.st.push({ life: this.rng(), x: 0, y: 0, z: 0, ok: false });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aAlpha; varying float vA; void main(){ vA = aAlpha; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(0.9,0.95,1.0)*vA, vA); }`,
    });
    this.stLines = new THREE.LineSegments(g, mat);
    this.stLines.frustumCulled = false; this.stLines.renderOrder = 5;
    this.scene.add(this.stLines);
  }

  _spawnStreak(s, ax, az, ay) {
    // pick a point near the player and keep it only if it sits inside a lane
    for (let tries = 0; tries < 10; tries++) {
      const L = LANE_LINES[Math.floor(this.rng() * LANE_LINES.length)];
      const [lx, lz] = lanePoint(L, this.rng());
      const x = lx + (this.rng() - 0.5) * L.w * 2.2, z = lz + (this.rng() - 0.5) * L.w * 2.2;
      if (Math.hypot(x - ax, z - az) > 900 || laneStrength(L, x, z) < 0.25) continue;
      s.x = x; s.z = z; s.y = Math.max(flightFloor(x, z) + 30, ay - 70 + this.rng() * 200);
      s.life = 0; s.ok = true; s.w = null; s.len = 18 + this.rng() * 30;
      return;
    }
    s.ok = false; s.life = this.rng() * 0.5;
  }

  // Cloud wisps and mist (no volumetrics)
  _clouds() {
    this.cloudTex = softTexture(128, 14, 5);
    this.clouds = [];
    const add = (x, y, z, s, o, drift = 1) => {
      const m = new THREE.SpriteMaterial({ map: this.cloudTex, transparent: true, depthWrite: false, opacity: o, color: 0xffffff, fog: false });
      const sp = new THREE.Sprite(m);
      sp.position.set(x, y, z); sp.scale.set(s, s * 0.6, 1); sp.renderOrder = 6;
      sp.userData = { o, drift, base: new THREE.Vector3(x, y, z), ph: this.rng() * 6.28 };
      this.scene.add(sp); this.clouds.push(sp);
    };
    for (let i = 0; i < 40; i++) {
      const [x, z] = CLOUD_ZONE(this.rng);
      add(x, groundAt(x, z) + 120 + this.rng() * 200, z, 160 + this.rng() * 200, 0.22 + this.rng() * 0.2);
    }
    // wisps over the lake and along the shore, as in the reference shot
    for (let i = 0; i < 6; i++) {
      const a = this.rng() * 6.28;
      add(LAKE.x + Math.cos(a) * LAKE.rx * 0.8, WATERS[0].level + 40 + this.rng() * 60, LAKE.z + Math.sin(a) * LAKE.rz * 0.8, 120 + this.rng() * 90, 0.3);
    }
    // waterfall mist
    if (FALL) for (let i = 0; i < 4; i++) add(FALL.x - 20 - this.rng() * 40, FALL.bottom + 10 + i * 18, FALL.z + (this.rng() - 0.5) * 40, 60 + i * 20, 0.35, 0.1);
  }

  _waterfall() {
    const H = FALL.top - FALL.bottom;
    const geo = new THREE.PlaneGeometry(34, H, 1, 12);
    // slight outward curve so it reads from a steep camera
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); const t = 0.5 - y / H; p.setZ(i, -t * t * 30); }
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: Object.assign({}, this.uniforms),
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv; varying vec3 vW;
        ${NOISE}
        ${ATMOS}
        void main(){
          float s = vnoise(vec2(vUv.x * 14.0, vUv.y * 2.5 + uTime * 1.6)) * 0.6 + vnoise(vec2(vUv.x * 33.0, vUv.y * 6.0 + uTime * 2.6)) * 0.4;
          float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float a = smoothstep(0.35, 0.7, s) * edge * (0.55 + 0.45 * smoothstep(0.0, 0.25, vUv.y));
          vec3 c = (uSunColor * 0.75 + uSkyColor) * 0.95;
          c = applyHaze(c, vW);
          gl_FragColor = vec4(c, a * 0.92);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(FALL.x, (FALL.top + FALL.bottom) / 2, FALL.z);
    // face the lake and the approaching camera
    m.lookAt(LAKE.x, m.position.y, LAKE.z + 900);
    m.renderOrder = 4;
    this.scene.add(m);
    this.fall = m;
  }

  // Diegetic call point: a soft light ripple on the ground (no HUD cursor)
  _callRing() {
    const g = new THREE.RingGeometry(0.75, 1, 48, 1);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, depthTest: false,
      uniforms: { uA: { value: 0 }, uT: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uA; varying vec2 vUv; void main(){ float a = uA * (0.5 + 0.5 * sin(vUv.x * 6.2832 * 3.0)); gl_FragColor = vec4(vec3(1.0,0.97,0.88) * a, a); }`,
    });
    this.ring = new THREE.Mesh(g, mat);
    this.ring.renderOrder = 7;
    this.ring.visible = false;
    this.scene.add(this.ring);
    this.ring2 = this.ring.clone();
    this.ring2.material = mat.clone();
    this.scene.add(this.ring2);
    this.ringT = 0;
  }

  // weather: more and greyer cloud under overcast skies, dim at night
  setSky(cover, photoLight) {
    this.cloudK = 0.55 + cover * 1.3;
    const l = Math.min(1, photoLight.x / 2.05);
    const grey = 1 - cover * 0.35;
    this.cloudCol = (this.cloudCol || new THREE.Color()).setRGB(l * grey, l * grey, Math.min(1, l * grey * 1.04 + 0.03 * Math.min(1, l * 1.4)));
  }

  update(dt, t, anchor, call, camera, viewportH) {
    const ax = anchor.pos.x, az = anchor.pos.z;
    const scale = viewportH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    this.thMat.uniforms.uScale.value = scale;

    // motes: a box that travels with the flock; specks wrap around its edges
    this.mtMat.uniforms.uScale.value = scale;
    const mp = this.mtPoints.geometry.attributes.position;
    const BX = 320, BZ = 420;
    this.mt.forEach((m, i) => {
      if (!m.init) { m.x = ax + (this.rng() - 0.5) * 2 * BX; m.z = az + (this.rng() - 0.5) * 2 * BZ; m.y = anchor.pos.y + 40 + this.rng() * 260; m.init = true; }
      m.x += Math.sin(t * 0.3 + i) * dt * 2; m.y += Math.sin(t * 0.5 + i * 1.7) * dt * 1.5;
      if (m.x < ax - BX) m.x += 2 * BX; else if (m.x > ax + BX) m.x -= 2 * BX;
      if (m.z < az - BZ) m.z += 2 * BZ; else if (m.z > az + BZ) m.z -= 2 * BZ;
      if (Math.abs(m.y - anchor.pos.y - 170) > 160) m.y = anchor.pos.y + 40 + this.rng() * 260;
      mp.setXYZ(i, m.x, m.y, m.z);
    });
    mp.needsUpdate = true;

    // thermals
    const tp = this.thPoints.geometry.attributes.position, ta = this.thPoints.geometry.attributes.aAlpha, ts = this.thPoints.geometry.attributes.aSize;
    this.thP.forEach((p, i) => {
      p.h = (p.h + dt * 14 * p.sp * (p.t.top > 400 ? 1.8 : 1)) % p.t.top;
      p.a += dt * (0.5 + 20 / p.r) * 0.35;
      const r = p.r * (0.6 + Math.min(p.h, 500) / 600 + Math.max(0, p.h - 500) / 2500);
      tp.setXYZ(i, p.t.x + Math.cos(p.a) * r, p.t.g + 40 + p.h, p.t.z + Math.sin(p.a) * r);
      ta.setX(i, Math.sin(Math.PI * Math.pow(p.h / p.t.top, 0.8)));
      ts.setX(i, p.s * (1 + Math.min(p.h, 450) / 220));
    });
    tp.needsUpdate = ta.needsUpdate = ts.needsUpdate = true;
    // cumulus caps: lit like the other clouds, breathing slowly, faded at night and when the
    // sky is already full of cloud (then the caps merge into the overcast)
    const capK = this.deep ? 0 : (this.cloudCol ? Math.max(0, Math.min(1, (this.cloudCol.r - 0.32) * 1.9)) : 1) * (1 - Math.max(0, (this.cloudK || 1) - 1.3));
    for (const c of this.caps) {
      c.material.opacity = c.userData.o * capK * (0.85 + 0.15 * Math.sin(t * 0.2 + c.userData.ph));
      if (this.cloudCol) c.material.color.copy(this.cloudCol);
    }

    // streaks
    const sp = this.stLines.geometry.attributes.position, sa = this.stLines.geometry.attributes.aAlpha;
    let spawns = 2; this.stT = (this.stT || 0) + 1;
    this.st.forEach((s, i) => {
      // every third streak runs down a canyon draft near the flock (shows where the drafts are)
      if (DRAFTS.length && i % 3 === 0) {
        s.life += dt / 2.2;
        if (s.life >= 1 || !s.D) {
          s.D = null; s.life = 0;
          // (only the ones near enough to be seen)
          if (!this.nearD || this.stT - this.nearT > 30) { this.nearT = this.stT; this.nearD = []; for (const D of DRAFTS) for (let k = 0; k < D.pts.length; k += 8) { const p = D.pts[k]; if (Math.hypot(p[0] - ax, p[1] - az) < 1100) this.nearD.push([D, D.cum[k]]); } }
          const near = this.nearD[Math.floor(this.rng() * this.nearD.length)];
          if (near) { const D = near[0], ds = Math.max(0, Math.min(D.len, near[1] + (this.rng() - 0.5) * 260)), w = D.line && D.low[Math.floor(ds / D.len * (D.low.length - 1))] ? 9 : D.open ? 95 : 22; s.D = D; s.ds = ds; s.ox = (this.rng() + this.rng() - 1) * w * 0.7; s.oy = (this.rng() + this.rng() - 1) * w * 0.4; s.len = (D.open ? 26 : 14) + this.rng() * (D.open ? 44 : 22); }
        }
        let al = 0;
        if (s.D) {
          s.ds += 70 * dt;
          if (s.ds >= s.D.len) s.life = 1;
          const q = draftAt(s.D, s.ds);
          const x = q.x - q.tz * s.ox, z = q.z + q.tx * s.ox, y = q.y + s.oy;
          sp.setXYZ(i * 2, x, y, z);
          sp.setXYZ(i * 2 + 1, x - q.tx * s.len, y - q.ty * s.len, z - q.tz * s.len);
          al = Math.sin(Math.PI * s.life) * 0.5;
        }
        sa.setX(i * 2, al); sa.setX(i * 2 + 1, 0);
        return;
      }
      s.life += dt / 2.6;
      if (s.life >= 1 || !s.ok || Math.abs(s.z - az) > 900) { s.ok = false; if (spawns-- > 0) this._spawnStreak(s, ax, az, anchor.pos.y); }
      let al = 0;
      if (s.ok) {
        if (!s.w || (i + this.stT) % 6 === 0) s.w = windAt(s.x, s.z);      // the wind hardly changes in six frames
        const [wx, wz, lane] = s.w;
        s.x += wx * dt * 2.2; s.z += wz * dt * 2.2;
        const l = Math.hypot(wx, wz) || 1;
        const len = s.len * (0.6 + lane);
        sp.setXYZ(i * 2, s.x, s.y, s.z);
        sp.setXYZ(i * 2 + 1, s.x - wx / l * len, s.y, s.z - wz / l * len);
        al = Math.sin(Math.PI * s.life) * 0.34 * lane;
      }
      sa.setX(i * 2, al); sa.setX(i * 2 + 1, 0);
    });
    sp.needsUpdate = sa.needsUpdate = true;

    // clouds drift with the down-valley wind and breathe
    for (const c of this.clouds) {
      const u = c.userData;
      const [vx, vz] = valleyDir(u.base.z, u.base.x);
      u.base.x += vx * 3 * u.drift * dt; u.base.z += vz * 3 * u.drift * dt;
      c.position.copy(u.base);
      c.material.opacity = Math.min(0.85, u.o * (0.8 + 0.2 * Math.sin(t * 0.2 + u.ph)) * (this.cloudK || 1)) * (this.cloudCol ? Math.min(1, 0.12 + this.cloudCol.r * 2.5) : 1);
      if (this.cloudCol) c.material.color.copy(this.cloudCol);
    }

    // call ring
    const target = call.active ? 1 : 0;
    this.ringA = (this.ringA || 0) + (target - (this.ringA || 0)) * Math.min(1, dt * 6);
    this.ringT += dt;
    if (call.active) { this.ringX = call.x; this.ringZ = call.z; }
    const vis = this.ringA > 0.01 && this.ringX !== undefined;
    this.ring.visible = this.ring2.visible = vis;
    if (vis) {
      const gy = groundAt(this.ringX, this.ringZ) + 2;
      const k1 = (this.ringT * 0.8) % 1, k2 = (this.ringT * 0.8 + 0.5) % 1;
      for (const [r, k] of [[this.ring, k1], [this.ring2, k2]]) {
        r.position.set(this.ringX, gy, this.ringZ);
        r.scale.setScalar(14 + k * 46);
        r.material.uniforms.uA.value = this.ringA * (1 - k) * 0.55;
      }
    }
    this._syncBatch();
  }
}
