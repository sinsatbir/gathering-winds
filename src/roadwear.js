// Black rubber on the asphalt: where drivers of Hong Kong had to stop hard before a crossing or a bend, two dark stripes that begin faint, get darker and end where the car stood.
import * as THREE from 'three';
import { shared } from './citylight.js';
import { NOISE_TEX, ATMOS } from './glsl.js';
export function skidMarks(scene, u, streets, { phone = false } = {}) {
  const P = [], U = [], I = []; let n = 0, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, MAX = phone ? 120 : 420;
  for (const l of streets.lanes) {
    if (l.tram || l.m < 24) continue; const Q = l.Q, at = (i) => [Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]], dir = (i) => { const a = at(Math.max(0, i - 1)), b = at(Math.min(l.m - 1, i + 1)), d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / d, (b[2] - a[2]) / d]; };
    for (let i = 10; i < l.m - 8 && n < MAX; i++) {
      const a = dir(i), b = dir(Math.min(l.m - 1, i + 5)), bend = a[0] * b[0] + a[1] * b[1]; if (rnd() > (bend < 0.9 ? 0.10 : 0.006)) continue;
      const len = 7 + rnd() * 15, off = (rnd() - 0.5) * 0.7, drift = (rnd() - 0.5) * (rnd() < 0.3 ? 2.2 : 0.5), dark = 0.35 + 0.65 * rnd(), K = 12; let path = [], s = 0, j = i; while (s < len && j > 1) { path.push([at(j), dir(j), s]); const p = at(j), q = at(j - 1); s += Math.hypot(p[0] - q[0], p[2] - q[2]); j--; if (path.length > 60) break; } if (s < 5 || path.length < 3) continue; n++;
      const pick = (d) => { let k = 1; while (k < path.length - 1 && path[k][2] < d) k++; const A = path[k - 1], B = path[k], f = Math.min(1, (d - A[2]) / (B[2] - A[2] || 1)); return [0, 1, 2].map((c) => A[0][c] + (B[0][c] - A[0][c]) * f).concat(A[1]); };
      for (const side of [-0.76, 0.76]) { const o = P.length / 3; for (let k = 0; k <= K; k++) { const f = k / K, p = pick(f * Math.min(len, s * 0.98)), m = side + off + drift * (1 - f) * (1 - f) * (side > 0 ? 1 : 0.92); for (const e of [-1, 1]) { P.push(p[0] - p[4] * (m + e * 0.12), p[1] + 0.035, p[2] + p[3] * (m + e * 0.12)); U.push(e, f * len, f, dark * (side > 0 ? 1 : 0.8)); } if (k) I.push(o + k * 2 - 2, o + k * 2, o + k * 2 - 1, o + k * 2 - 1, o + k * 2, o + k * 2 + 1); } }
      i += 14;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...shared(u) }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    vertexShader: 'attribute vec4 aU; varying vec4 vU; varying vec3 vW; void main(){ vU = aU; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec4 vU; varying vec3 vW; ${NOISE_TEX}\n${ATMOS}\nvoid main(){ float d = length(cameraPosition - vW); float x = abs(vU.x), rib = 0.72 + 0.28 * smoothstep(0.25, 0.45, abs(fract(vU.x * 2.0) - 0.5)); float a = smoothstep(1.0, 0.72, x) * rib * smoothstep(1.0, 0.35, vU.z) * smoothstep(0.0, 0.015, vU.z) * vU.w * (0.45 + 0.75 * vnoise(vec2(vU.x * 2.0, vU.y * 2.6) + vW.xz * 0.3)) * 0.62 * smoothstep(210.0, 60.0, d); if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.008), a); }` }));
  m.name = 'skids'; m.frustumCulled = false; m.userData.still = true; m.renderOrder = 1; m.count_ = n; scene.add(m); return m;
}
