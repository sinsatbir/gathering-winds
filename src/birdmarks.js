// The mark round a bird that can still join you. Two looks to choose from (Settings > World): a golden ring in its own glow, with two lights running
// round it, that grows as you come nearer; or one hair-thin quiet line round the few nearest. Both can be made brighter, fainter, larger, smaller.
// Drawn over the finished picture, so that it stays whole on every screen; never through a mountain. When a bird joins, its ring opens once and is gone.
import * as THREE from 'three';

const N = 16, clamp = (x) => Math.max(0, Math.min(1, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const LOOKS = [['gold', 'Golden, spinning'], ['thin', 'Thin and quiet'], ['off', 'Off']];
export const BRIGHT = { min: 0.35, max: 2 }, SIZE = { min: 0.5, max: 2 };

export class BirdMarks {
  constructor(renderer, uniforms, solid) {
    this.solid = solid; this.n = 0; this.r = renderer; this.u = uniforms; this.look = 'gold'; this.bright = 1; this.size = 1; this.live = new Map(); this.v = new THREE.Vector3(); this.t = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); this.B = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aM', this.A); g.setAttribute('aZ', this.B); g.instanceCount = 0;
    this.U = { uRes: { value: new THREE.Vector2() }, uPx: { value: 1 }, uGold: { value: 1 }, uT: { value: 0 }, uNight: uniforms.uNight };
    // (the colour is added like light, and covers a little as well, or gold would vanish over snow)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.U,
      vertexShader: /* glsl */`attribute vec4 aM; attribute vec2 aZ; uniform vec2 uRes; uniform float uPx, uGold; varying vec2 vP; varying vec3 vR;
        void main() {      // aM: middle (pixels), radius of the ring, strength; aZ: how far away the bird is, and where its lights start
          float a = aM.w;
          float R = uGold > 0.5 ? aM.z / 0.75 + 2.0 * uPx : aM.z + 4.0 * uPx; vP = position.xy * R; vR = vec3(aM.z, a, aZ.y); gl_Position = a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4((aM.xy + vP) / (uRes * 0.5), 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */`uniform float uPx, uNight, uGold, uT; varying vec2 vP; varying vec3 vR;
        void main() {
          float r = length(vP), d = abs(r - vR.x);
          if (uGold > 0.5) {
            float k = r / (vR.x / 0.75), w = max(0.12, 1.3 * uPx / (vR.x / 0.75)), turn = pow(0.5 + 0.5 * cos(2.0 * (atan(vP.y, vP.x) - uT * 1.5 + vR.z)), 3.0);
            float glow = min(smoothstep(1.0, 0.0, k) * 0.40, 0.42 / max(vR.y, 0.01)), ring = smoothstep(w, 0.0, abs(k - 0.75)) * (0.38 + 0.62 * turn), a = (glow + ring) * vR.y; if (a < 0.004) discard;
            vec3 c = mix(vec3(1.0, 0.80, 0.42), vec3(1.0, 0.94, 0.76), ring * turn); gl_FragColor = vec4(c * min(a, 1.0), min(1.0, (glow * 0.35 + ring * 0.75) * vR.y));
          } else {
            float w = max(0.55 * uPx, 0.7), line = 1.0 - smoothstep(w - 0.5, w + 0.6, d), under = exp(-d * d / (uPx * uPx * 3.2)) * 0.30;      // a breath of shade under the light line keeps it readable over snow
            float a = min(1.0, max(line, under) * vR.y); if (a < 0.004) discard; gl_FragColor = vec4(mix(vec3(0.06, 0.08, 0.10), mix(vec3(1.0, 0.95, 0.84), vec3(0.86, 0.88, 0.90), uNight * 0.6), line) * a, a);
          }
        }` }));
    this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
  }
  // show: whether a flight is on (not the title, not an ending)
  draw(cam, src, flock, show) {
    const now = performance.now(), dt = Math.min(0.1, (now - (this.last || now)) / 1000); this.last = now; this.t += dt; const L = this.live, gold = this.look === 'gold', on = this.look !== 'off' && show;
    if (on) {
      const c = cam.position, near = [], far = gold ? 4200 : 1900; for (const b of flock.birds) if (b.kind === 'lone' && !flock.spec.spirit) { const d = b.pos.distanceTo(c); if (d < far) near.push([d, b]); } near.sort((p, q) => p[0] - q[0]);
      for (const m of L.values()) m.want = 0; near.slice(0, gold ? 12 : 3).forEach(([d, b]) => { const h = Math.hypot(b.pos.x - flock.anchor.pos.x, b.pos.z - flock.anchor.pos.z); let m = L.get(b); if (!m) { if (L.size >= N) return; L.set(b, m = { a: 0, j: 0, p: Math.random() * 6.28 }); } m.want = gold ? 1 - ease(3200, 4200, d) : (1 - ease(1300, 1900, d)) * ease(170, 330, h); });
    } else for (const m of L.values()) m.want = 0;
    if (!L.size) return; const r = this.r, w = r.domElement.width, h = r.domElement.height, T = Math.tan(cam.fov * Math.PI / 360) / cam.zoom, f1 = h * 0.5 / T, px = r.getPixelRatio(); let n = 0;
    for (const [b, m] of L) {
      if (b.kind !== 'lone' && !m.j) m.j = b.kind === 'flock' && on ? 0.001 : 1; if (m.j) m.j += dt / 0.7; m.a += (m.want - m.a) * Math.min(1, dt * 2.5);
      if (m.j >= 1 || (m.want === 0 && m.a < 0.01 && !m.j)) { L.delete(b); continue; }
      const q = this.v.copy(b.pos); q.y += b.heave || 0; const z = q.distanceTo(cam.position);
      // not through a mountain: the line of sight is walked every few frames, and the ring fades out and in, so it never blinks
      if (m.see === undefined || (++m.c || 0) % 6 === 0) { m.c = m.c || Math.floor(Math.random() * 6); const e = cam.position; let hid = false; for (let i = 1; i < 26 && !hid; i++) { const t = (i / 26) ** 0.8; if (z * (1 - t) < 20) break; hid = this.solid(e.x + (q.x - e.x) * t, e.y + (q.y - e.y) * t + 3, e.z + (q.z - e.z) * t); } m.see = hid ? 0 : 1; if (m.s === undefined) m.s = m.see; } m.s += (m.see - m.s) * Math.min(1, dt * 5); q.applyMatrix4(cam.matrixWorldInverse); if (q.z > -5) continue;
      const R = (gold ? Math.max(7 * px, Math.min(0.13 * Math.min(w, h), 26 * f1 / -q.z)) : Math.max(9 * px, Math.min(30 * px, flock.halfSpan(b) * 1.35 * f1 / -q.z))) * this.size, k = m.j ? clamp(m.j) : 0;
      const a = (gold ? 0.62 + 0.24 * Math.sin(this.t * 2.6 + m.p) : 0.46) * this.bright * (m.j ? (1 - k) * (1 - k) : m.a) * m.s; if (a < 0.004) continue;
      this.A.setXYZW(n, q.x / -q.z * f1, q.y / -q.z * f1, R * (1 + 1.1 * (1 - (1 - k) * (1 - k))), a); this.B.setXY(n, z, m.p); n++;
    }
    this.mesh.geometry.instanceCount = n; if (!n) return; this.A.needsUpdate = this.B.needsUpdate = true;
    this.U.uRes.value.set(w, h); this.U.uPx.value = px; this.U.uGold.value = gold ? 1 : 0; this.U.uT.value = this.t % 628.3;
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.render(this.scene, cam); r.autoClear = auto;
  }
}
