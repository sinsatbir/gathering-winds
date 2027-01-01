// What moves by itself. The picture is steadied by carrying the last frames along with the camera (main.js, taaMat), and blurred by how the land
// slides past (lens.js). Both know where the land was a moment ago; neither knows where a bird or a jet was. Without that, whatever flies is mixed
// with the ground behind it and turns see-through. So each frame everything that has moved since the last one is drawn here as a ball, into a picture of
// its own: which way, and how far, that dot of the screen has moved in the world. The depth picture says which dots belong to the thing itself.
//   rgb  the step it took since the last frame, in metres
//   a    1 a bird of the flock (it flies along with the camera), 0.6 anything else that moves, 0 the land
// The birds report their own places; everything else is noticed by itself: any model, or any copy in a set of copies, whose place has changed.
import * as THREE from 'three';

const MAX = 256, FAR_STEP = 16;      // (a longer step than this in one frame is no flight, it was put somewhere else)
export class Movers {
  constructor(scene) {
    this.scene = scene; this.n = 0; this.tick = 0; this.objs = new Map(); this.sets = new Map(); this.out = { value: null }; this.was = { value: null }; this.k = 0; this.v = new THREE.Vector3(); this.m = new THREE.Matrix4(); this.skip = new Set();
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true; this.blank = this.out.value = this.was.value = blank;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.B = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aC', this.A); g.setAttribute('aD', this.B); g.instanceCount = 0;
    this.U = { tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uSz: { value: new THREE.Vector4() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, uniforms: this.U,
      vertexShader: /* glsl */`attribute vec4 aC, aD; uniform vec4 uSz; varying vec4 vC, vD;
        void main() { vC = aC; vD = aD; vec4 v = viewMatrix * vec4(aC.xyz, 1.0); float z = -v.z, r = aC.w; if (z < r * 1.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          v.xy += position.xy * (r * z / sqrt(z * z - r * r) + 2.5 * z * uSz.w / projectionMatrix[1][1] * 2.0); gl_Position = projectionMatrix * v; gl_Position.z = 0.0; }`,
      fragmentShader: /* glsl */`uniform sampler2D tDepth; uniform mat4 uInv; uniform vec4 uSz; varying vec4 vC, vD;
        void main() { vec2 uv = gl_FragCoord.xy * uSz.zw; vec4 h = uInv * vec4(uv * 2.0 - 1.0, min(textureLod(tDepth, uv, 0.0).r, 0.99999) * 2.0 - 1.0, 1.0); vec3 w = h.xyz / h.w - vC.xyz; if (dot(w, w) > vC.w * vC.w) discard; gl_FragColor = vD; }` }));
    this.mesh.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.mesh);
  }
  _put(x, y, z, r, dx, dy, dz, k, cam, F, min) {
    if (this.n >= MAX) return; const ex = x - cam.x, ey = y - cam.y, ez = z - cam.z, d = Math.hypot(ex, ey, ez); if (d < r * 1.05 || r / d < min || ex * F.x + ey * F.y + ez * F.z < -r) return;
    this.A.setXYZW(this.n, x, y, z, r); this.B.setXYZW(this.n, dx, dy, dz, k); this.n++;
  }
  // a look round now and then for models and sets of copies that can move
  _scan() {
    const see = (o) => {
      if (!o.visible || o.userData.still || this.skip.has(o)) return;
      if (o.isInstancedMesh) { if (o.instanceMatrix.usage === THREE.DynamicDrawUsage && o.instanceMatrix.count <= 700 && !this.sets.has(o)) this.sets.set(o, null); }
      else if (o.isMesh && !o.geometry.isInstancedBufferGeometry && !this.objs.has(o)) { const e = o.matrixWorld.elements; this.objs.set(o, { x: e[12], y: e[13], z: e[14], go: false, idle: 0 }); }
      for (const c of o.children) see(c); };
    for (const c of this.scene.children) if (!c.userData.mapLayer) see(c);
    for (const o of this.objs.keys()) if (!this._in(o)) this.objs.delete(o); for (const o of this.sets.keys()) if (!this._in(o)) this.sets.delete(o);
  }
  _in(o) { while (o.parent) o = o.parent; return o === this.scene; }
  // depth: the drawn scene's; inv: from the screen back into the world, the way the scene was drawn
  run(r, depth, inv, w, h, cam, flock) {
    if (!this.rts || this.rts[0].width !== w || this.rts[0].height !== h) { if (this.rts) for (const t of this.rts) t.dispose(); this.rts = [0, 1].map(() => { const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); t.texture.generateMipmaps = false; return t; }); this.out.value = this.blank; }
    this.was.value = this.out.value; this.k ^= 1; this.rt = this.rts[this.k];      // (and the one before: was there a bird here a moment ago?)
    const E = cam.position, F = this.f || (this.f = new THREE.Vector3()), v = this.v, min = 0.6 / (h * 0.5 * cam.projectionMatrix.elements[5]); cam.getWorldDirection(F); this.n = 0; if (this.tick++ % 20 === 0) this._scan();
    // the birds, nearest first
    const L = this.L || (this.L = []); L.length = 0;
    for (const b of flock.birds) { const y = b.pos.y + (b.heave || 0), t = b._tp || (b._tp = [b.pos.x, y, b.pos.z]), dx = b.pos.x - t[0], dy = y - t[1], dz = b.pos.z - t[2]; t[0] = b.pos.x; t[1] = y; t[2] = b.pos.z; if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < FAR_STEP) L.push([(b.pos.x - E.x) ** 2 + (y - E.y) ** 2 + (b.pos.z - E.z) ** 2, b, dx, dy, dz]); }
    L.sort((a, b) => a[0] - b[0]); if (L.length > 150) L.length = 150; for (const [, b, dx, dy, dz] of L) this._put(b.pos.x, b.pos.y + (b.heave || 0), b.pos.z, flock.halfSpan(b) * 1.18 + 0.4, dx, dy, dz, b.kind === 'lone' ? 0.6 : 1, E, F, min);
    // models: planes, the sleigh, ships in the sky, a hawk
    if (this.also) for (const e of this.also()) this._put(e[0], e[1], e[2], e[3], e[4], e[5], e[6], 0.6, E, F, min);      // cars and ships of the city
    for (const [o, q] of this.objs) {
      const e = o.matrixWorld.elements, dx = e[12] - q.x, dy = e[13] - q.y, dz = e[14] - q.z, s = Math.abs(dx) + Math.abs(dy) + Math.abs(dz); q.x = e[12]; q.y = e[13]; q.z = e[14]; if (s > 0.004) { q.go = true; q.idle = 0; } else if (++q.idle > 90) q.go = false; if (!q.go || s >= FAR_STEP * 1.5 || !o.visible) continue;
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const R = g.boundingSphere.radius * Math.hypot(e[0], e[1], e[2]); if (!(R < 700)) continue; v.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld); this._put(v.x, v.y, v.z, R * 1.02 + 0.2, dx, dy, dz, 0.6, E, F, min); }
    // sets of copies: aircraft over Normandy, boats, balloons, traffic
    for (const [o, was] of this.sets) {
      if (!o.visible || !o.count) continue; const M = o.instanceMatrix.array, n = o.count, g = o.geometry, W = o.matrixWorld; let P = was; if (!P) this.sets.set(o, P = new Float32Array(o.instanceMatrix.count * 3).fill(1e9)); if (!g.boundingSphere) g.computeBoundingSphere(); const c = g.boundingSphere.center, R0 = g.boundingSphere.radius, wx = W.elements[12], wy = W.elements[13], wz = W.elements[14];
      for (let i = 0; i < n; i++) { const a = i * 16, p = i * 3, x = M[a + 12], y = M[a + 13], z = M[a + 14], dx = x - P[p], dy = y - P[p + 1], dz = z - P[p + 2], s = Math.abs(dx) + Math.abs(dy) + Math.abs(dz); P[p] = x; P[p + 1] = y; P[p + 2] = z; if (s < 0.004 || s >= FAR_STEP) continue;
        const cx = M[a] * c.x + M[a + 4] * c.y + M[a + 8] * c.z + x + wx, cy = M[a + 1] * c.x + M[a + 5] * c.y + M[a + 9] * c.z + y + wy, cz = M[a + 2] * c.x + M[a + 6] * c.y + M[a + 10] * c.z + z + wz; this._put(cx, cy, cz, R0 * Math.max(Math.hypot(M[a], M[a + 1], M[a + 2]), Math.hypot(M[a + 4], M[a + 5], M[a + 6]), Math.hypot(M[a + 8], M[a + 9], M[a + 10])) * 1.02 + 0.2, dx, dy, dz, 0.6, E, F, min); } }
    if (this.n) { this.A.clearUpdateRanges(); this.A.addUpdateRange(0, this.n * 4); this.B.clearUpdateRanges(); this.B.addUpdateRange(0, this.n * 4); this.A.needsUpdate = this.B.needsUpdate = true; } this.mesh.geometry.instanceCount = this.n;
    this.U.tDepth.value = depth; this.U.uInv.value.copy(inv); this.U.uSz.value.set(w, h, 1 / w, 1 / h); const old = r.getRenderTarget(), c = r.getClearColor(this.c || (this.c = new THREE.Color())), a = r.getClearAlpha(); r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); if (this.n) r.render(this.sc, cam); r.setClearColor(c, a); r.setRenderTarget(old); this.out.value = this.rt.texture;
  }
}
