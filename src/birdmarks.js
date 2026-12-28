// The mark round a bird that can still join you: one hair-thin ring, steady (no pulsing, no spinning), only round the few nearest, fading in from
// afar and out again as you come close, when the bird speaks for itself. When it joins, its ring opens once and is gone.
// Drawn over the finished picture, so that so thin a line stays fine and whole on every screen. Settings > Bird switches it off.
import * as THREE from 'three';

const MOST = 3, N = 8, clamp = (x) => Math.max(0, Math.min(1, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export class BirdMarks {
  constructor(renderer, uniforms) {
    this.r = renderer; this.u = uniforms; this.on = true; this.live = new Map(); this.v = new THREE.Vector3(); this.t = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); this.B = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aM', this.A); g.setAttribute('aZ', this.B); g.instanceCount = 0;
    this.U = { uRes: { value: new THREE.Vector2() }, uPx: { value: 1 }, tDepth: { value: null }, uZ: { value: new THREE.Vector2() }, uNight: uniforms.uNight };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.U,
      vertexShader: /* glsl */`attribute vec4 aM; attribute float aZ; uniform vec2 uRes, uZ; uniform float uPx; uniform sampler2D tDepth; varying vec2 vP; varying vec2 vR;
        void main() {      // aM: middle (pixels), radius, strength; aZ: how far away the bird is
          float a = aM.w; if (uZ.x > 0.0) a *= step(aZ - 25.0 - aZ * 0.03, uZ.x / (uZ.y - textureLod(tDepth, aM.xy / uRes + 0.5, 0.0).r));      // not through a mountain
          float R = aM.z + 4.0 * uPx; vP = position.xy * R; vR = vec2(aM.z, a); gl_Position = a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4((aM.xy + vP) / (uRes * 0.5), 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */`uniform float uPx, uNight; varying vec2 vP; varying vec2 vR;
        void main() {
          float d = abs(length(vP) - vR.x), w = max(0.55 * uPx, 0.7), line = 1.0 - smoothstep(w - 0.5, w + 0.6, d), under = exp(-d * d / (uPx * uPx * 3.2)) * 0.30;      // a breath of shade under the light line keeps it readable over snow
          float a = max(line, under) * vR.y; if (a < 0.004) discard; gl_FragColor = vec4(mix(vec3(0.06, 0.08, 0.10), mix(vec3(1.0, 0.95, 0.84), vec3(0.86, 0.88, 0.90), uNight * 0.6), line), a);
        }` }));
    this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
  }
  // show: whether a flight is on (not the title, not an ending)
  draw(cam, src, flock, show) {
    const now = performance.now(), dt = Math.min(0.1, (now - (this.last || now)) / 1000); this.last = now; const L = this.live;
    if (this.on && show) {
      const c = cam.position, near = []; for (const b of flock.birds) if (b.kind === 'lone' && !flock.spec.spirit) { const d = b.pos.distanceTo(c); if (d < 1900) near.push([d, b]); } near.sort((p, q) => p[0] - q[0]);
      for (const m of L.values()) m.want = 0; near.slice(0, MOST).forEach(([d, b]) => { const h = Math.hypot(b.pos.x - flock.anchor.pos.x, b.pos.z - flock.anchor.pos.z); let m = L.get(b); if (!m) { if (L.size >= N) return; L.set(b, m = { a: 0, j: 0 }); } m.want = (1 - ease(1300, 1900, d)) * ease(170, 330, h); });
    } else for (const m of L.values()) m.want = 0;
    if (!L.size) return; const r = this.r, w = r.domElement.width, h = r.domElement.height, T = Math.tan(cam.fov * Math.PI / 360) / cam.zoom, f1 = h * 0.5 / T, px = r.getPixelRatio(); let n = 0;
    for (const [b, m] of L) {
      if (b.kind !== 'lone' && !m.j) m.j = b.kind === 'flock' && show && this.on ? 0.001 : 1; if (m.j) m.j += dt / 0.7; m.a += (m.want - m.a) * Math.min(1, dt * 2.5);
      if (m.j >= 1 || (m.want === 0 && m.a < 0.01 && !m.j)) { L.delete(b); continue; }
      const q = this.v.copy(b.pos); q.y += b.heave || 0; const z = q.distanceTo(cam.position); q.applyMatrix4(cam.matrixWorldInverse); if (q.z > -5) continue;
      const R = Math.max(9 * px, Math.min(30 * px, flock.halfSpan(b) * 1.35 * f1 / -q.z)), k = m.j ? clamp(m.j) : 0, a = m.j ? 0.5 * (1 - k) * (1 - k) : 0.46 * m.a; if (a < 0.004) continue;
      this.A.setXYZW(n, q.x / -q.z * f1, q.y / -q.z * f1, R * (1 + 1.1 * (1 - (1 - k) * (1 - k))), a); this.B.setX(n, z); n++;
    }
    this.mesh.geometry.instanceCount = n; if (!n) return; this.A.needsUpdate = this.B.needsUpdate = true;
    const D = src && src.depthTexture; this.U.uRes.value.set(w, h); this.U.uPx.value = px; this.U.tDepth.value = D || null; this.U.uZ.value.set(D ? cam.near * cam.far / (cam.far - cam.near) : 0, cam.far / (cam.far - cam.near));
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.render(this.scene, cam); r.autoClear = auto;
  }
}
