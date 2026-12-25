// Utah Beach's German defences, June 1944 (data/<map>/defences.json, see tools/normandy_defences.py):
// Belgian gates at the low-water mark, mined stakes and log ramps, Czech hedgehogs up the sand, the
// sea wall with barbed wire on the dune behind it, concrete casemates of the strongpoints, and the
// anti-glider poles ("Rommel's asparagus") in the open fields inland. Everything is code-built from
// beams, plates and logs, one instanced draw call per kind; the coils of wire are drawn as lines.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';

// ---- building blocks: boxes and cylinders with a per-vertex colour, merged into one geometry
function part(list, geo, col, m) {
  geo = geo.toNonIndexed(); geo.applyMatrix4(m);
  const n = geo.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2]; }
  geo.setAttribute('aCol', new THREE.BufferAttribute(c, 3));
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'aCol'].includes(k)) geo.deleteAttribute(k);
  list.push(geo);
}
function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.aCol.array, o * 3); o += g.attributes.position.count; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('aCol', new THREE.BufferAttribute(C, 3));
  geo.computeBoundingSphere();
  return geo;
}
const M = () => new THREE.Matrix4();
// a beam from a to b (square section s)
function beam(list, a, b, s, col) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  part(list, new THREE.BoxGeometry(s, L, s), col, M().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}
function log(list, a, b, r, col, seg = 6) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  part(list, new THREE.CylinderGeometry(r * 0.9, r, L, seg, 1, true), col, M().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}
const box = (list, c, s, col, ry = 0) => part(list, new THREE.BoxGeometry(...s), col, M().compose(new THREE.Vector3(...c), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1)));
const mine = (list, c) => part(list, new THREE.CylinderGeometry(0.16, 0.16, 0.1, 8), [0.07, 0.075, 0.06], M().makeTranslation(...c));

const STEEL = [0.075, 0.06, 0.05], RUST = [0.11, 0.065, 0.04], WOOD = [0.11, 0.085, 0.06], DARKWOOD = [0.06, 0.05, 0.04];
const CONC = [0.3, 0.29, 0.26], CONC2 = [0.22, 0.215, 0.2], SLOT = [0.015, 0.015, 0.015];

function hedgehog() {   // three angle-iron beams crossed at the middle, standing on three of their ends
  const L = [], q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 1, 1).normalize(), new THREE.Vector3(0, 1, 0));
  const hl = 1.25, up = hl * 0.577;
  for (const ax of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    const v = new THREE.Vector3(...ax).applyQuaternion(q).multiplyScalar(hl);
    beam(L, [-v.x, up - v.y, -v.z], [v.x, up + v.y, v.z], 0.13, ax[1] ? RUST : STEEL);
  }
  return merge(L);
}
function gate() {   // element C: a 3 m steel lattice face toward the sea, rails and struts behind
  const L = [], W = 1.5, H = 2.6, D = 2.6;
  for (const x of [-W, W]) { beam(L, [0, 0, x], [0, H, x], 0.14, STEEL); beam(L, [0, 0, x], [-D, 0, x], 0.14, STEEL); beam(L, [0, H, x], [-D, 0.1, x], 0.12, RUST); }
  for (const y of [0.15, 1.3, H]) beam(L, [0, y, -W], [0, y, W], 0.12, STEEL);
  beam(L, [0, 0.15, -W], [0, H, W], 0.1, RUST); beam(L, [0, 0.15, W], [0, H, -W], 0.1, RUST);
  beam(L, [-D, 0, -W], [-D, 0, W], 0.12, STEEL);
  return merge(L);
}
function stake() {   // a post leaning toward the sea with a Teller mine on its head
  const L = [], a = 0.55;
  log(L, [0.0, -0.5, 0], [Math.sin(a) * 3.0, -0.5 + Math.cos(a) * 3.0, 0], 0.11, DARKWOOD);
  mine(L, [Math.sin(a) * 3.0, -0.5 + Math.cos(a) * 3.0 + 0.04, 0]);
  return merge(L);
}
function ramp() {   // a long log ramp rising toward the sea on a prop, mine at the top
  const L = [];
  log(L, [-2.2, -0.2, 0], [1.6, 2.2, 0], 0.14, WOOD);
  log(L, [1.3, -0.4, 0], [1.3, 2.0, 0], 0.12, DARKWOOD);
  log(L, [-0.2, -0.3, 0], [0.5, 1.4, 0.0], 0.1, DARKWOOD);
  mine(L, [1.65, 2.28, 0]);
  return merge(L);
}
function pole() {   // anti-glider pole, about 4 m above the field
  const L = [];
  log(L, [0, -0.6, 0], [0, 3.9, 0], 0.13, WOOD, 5);
  return merge(L);
}
function picket() {   // wire picket
  const L = []; log(L, [0, -0.3, 0], [0, 1.2, 0], 0.04, DARKWOOD, 4); return merge(L);
}
function casemate(kind) {   // concrete casemate half dug into the dune, embrasure toward +x
  const L = [];
  if (kind === 1) {     // H667-style: the gun fires along the beach, a thick flank wall hides it from the sea
    box(L, [0, 1.2, 0], [7.5, 3.4, 8.5], CONC);
    box(L, [0, 3.1, 0], [8.5, 0.6, 9.4], CONC2);
    box(L, [3.8, 1.3, -1.0], [0.2, 0.9, 3.2], SLOT);
    box(L, [2.5, 1.3, 4.6], [5.5, 3.0, 1.3], CONC2);           // flank wall
    box(L, [-3.9, 0.6, 1.5], [0.2, 1.8, 1.2], SLOT);           // rear door
  } else {              // a gun pit and observation bunker facing the sea
    box(L, [0, 1.0, 0], [6.0, 3.0, 6.5], CONC);
    box(L, [0, 2.65, 0], [6.8, 0.5, 7.3], CONC2);
    box(L, [3.05, 1.5, 0], [0.2, 0.6, 3.8], SLOT);
    part(L, new THREE.CylinderGeometry(1.1, 1.3, 1.4, 10, 1, true), CONC2, M().makeTranslation(-1.5, 0.4, 6.0));   // Tobruk pit
  }
  return merge(L);
}

export class Defences {
  constructor(scene, uniforms, groundAt, url) {
    Object.assign(this, { scene, groundAt });
    this.group = new THREE.Group(); this.group.name = 'defences'; scene.add(this.group);
    this.mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aCol; varying vec3 vW; varying vec3 vN; varying vec3 vC; varying float vY;
        void main() {
          vec4 w = vec4(position, 1.0); vec3 n = normal;
          #ifdef USE_INSTANCING
          w = instanceMatrix * w; n = mat3(instanceMatrix) * n;
          #endif
          vY = position.y;
          w = modelMatrix * w; vW = w.xyz; vN = n; vC = aCol;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        ${NOISE}
        ${ATMOS}
        uniform vec3 uPhotoLight;
        varying vec3 vW; varying vec3 vN; varying vec3 vC; varying float vY;
        void main() {
          vec3 n = normalize(vN);
          // weathering: stains and rust streaks, darker and wetter near the sand
          float st = vnoise(vW.xz * 1.7 + vW.y * 2.3) * 0.6 + vnoise(vec2(vW.x + vW.z, vW.y * 6.0)) * 0.4;
          vec3 alb = vC * (0.75 + 0.5 * st) * mix(0.7, 1.0, smoothstep(0.0, 1.2, vY));
          float sun = max(dot(n, uSunDir), 0.0);
          vec3 light = uSkyColor * (1.5 + 0.5 * n.y) + uSunColor * 0.32 * sun;
          vec3 c = alb * light * (uPhotoLight.g / 2.05);
          gl_FragColor = vec4(applyHaze(c, vW), 1.0);
        }`,
    });
    this.lineMat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${NOISE}\n${ATMOS}\nuniform vec3 uPhotoLight; varying vec3 vW; void main() { gl_FragColor = vec4(applyHaze(vec3(0.03, 0.028, 0.026) * (uSkyColor * 1.6 + 0.3) * (uPhotoLight.g / 2.05), vW), 1.0); }`,
    });
    this.beach = null;
    fetch(url).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) this._build(d); }).catch(() => {});
  }
  _inst(geo, list, sink = 0, scaleJit = 0, tilt = 0) {
    const m = new THREE.InstancedMesh(geo, this.mat, list.length);
    const o = new THREE.Object3D(); let r = 7;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    list.forEach((p, i) => {
      o.position.set(p[0], this.groundAt(p[0], p[1]) - sink, p[1]);
      o.rotation.set(tilt ? (rnd() - 0.5) * tilt : 0, p[2] || 0, tilt ? (rnd() - 0.5) * tilt : 0);
      const s = 1 + (rnd() - 0.5) * scaleJit; o.scale.set(s, s, s);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
    this.group.add(m);
    return m;
  }
  _build(d) {
    // the beach faces east: gates, stakes and ramps turn their faces to the sea (+x)
    this._inst(gate(), d.gate.map((p) => [p[0], p[1], 0]), 0.1, 0.08, 0.06);
    this._inst(stake(), d.stake.map((p) => [p[0], p[1], (p[1] * 13.7) % 0.5 - 0.25]), 0, 0.15, 0.08);
    this._inst(ramp(), d.ramp.map((p) => [p[0], p[1], (p[1] * 7.3) % 0.4 - 0.2]), 0, 0.12, 0.05);
    this._inst(hedgehog(), d.hedgehog, 0.12, 0.1, 0.1);
    this._inst(pole(), d.pole, 0, 0.2, 0.12).userData.inland = true;
    const k0 = d.bunker.filter((b) => b[3] === 0), k1 = d.bunker.filter((b) => b[3] === 1);
    if (k0.length) this._inst(casemate(0), k0, 1.2);
    if (k1.length) this._inst(casemate(1), k1, 1.0);
    // the sea wall: a 1.6 m concrete wall along the foot of the dunes
    if (d.wall.length > 1) {
      const P = [], N = [], C = [], I = [];
      const w = d.wall;
      for (let i = 0; i < w.length; i++) {
        const [x, z] = w[i], [px, pz] = w[Math.max(0, i - 1)], [nx, nz] = w[Math.min(w.length - 1, i + 1)];
        let tx = nx - px, tz = nz - pz; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        const ox = tz, oz = -tx;      // seaward side
        const g = this.groundAt(x, z);
        const prof = [[0.45, -1.0], [0.3, 1.3], [-0.3, 1.3], [-0.35, 0.2]];
        const nrm = [[0.97, 0.2], [0.3, 0.95], [-0.3, 0.95], [-0.97, 0.2]];
        for (let q = 0; q < 4; q++) { P.push(x + ox * prof[q][0], g + prof[q][1], z + oz * prof[q][0]); N.push(ox * nrm[q][0], nrm[q][1], oz * nrm[q][0]); C.push(...CONC2); }
        if (i > 0) { const a = (i - 1) * 4, b = i * 4; for (let q = 0; q < 3; q++) I.push(a + q, a + q + 1, b + q, a + q + 1, b + q + 1, b + q); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 3));
      geo.setIndex(I); geo.computeBoundingSphere();
      this.mat.side = THREE.DoubleSide; this.group.add(new THREE.Mesh(geo, this.mat));
    }
    // concertina wire: coils of loose loops between pickets, drawn as thin lines
    const V = [], pk = [];
    for (const [x, z] of d.wire) {
      const g = this.groundAt(x, z);
      for (let r = 0; r < 7; r++) {
        const zc = z - 4 + r * 1.15, R = 0.42 + 0.06 * Math.sin(r * 2.1);
        for (let s = 0; s < 12; s++) {
          const a0 = s / 12 * Math.PI * 2, a1 = (s + 1) / 12 * Math.PI * 2;
          V.push(x + Math.cos(a0) * R, g + 0.42 + Math.sin(a0) * R, zc + a0 * 0.05, x + Math.cos(a1) * R, g + 0.42 + Math.sin(a1) * R, zc + a1 * 0.05);
        }
      }
      pk.push([x + 0.5, z - 4, 0], [x - 0.5, z, 0]);
    }
    if (V.length) {
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); lg.computeBoundingSphere();
      this.group.add(new THREE.LineSegments(lg, this.lineMat));
      this._inst(picket(), pk, 0, 0.2, 0.2);
    }
    // the beach's middle, for switching it all off far away
    const xs = d.gate.map((p) => p[0]), zs = d.gate.map((p) => p[1]);
    this.beach = { x: xs.reduce((a, b) => a + b, 0) / xs.length, z: zs.reduce((a, b) => a + b, 0) / zs.length };
  }
  // the beach obstacles are only worth drawing from within ~6 km (the poles inland stay)
  update(cam) {
    if (!this.beach) return;
    const far = Math.hypot(cam.x - this.beach.x, cam.z - this.beach.z) > 6500;
    for (const m of this.group.children) m.visible = !far || !!m.userData.inland;
  }
}
