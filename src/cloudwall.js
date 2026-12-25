// The edge of a map's flying area (meta.corridor): a bank of cloud standing along the outline
// (meta.wall, ~350 m beyond the edge), so the world beyond is hidden rather than cut off. A ribbon
// 900 m tall, drawn as slowly churning soft cloud: dense at the bottom, thinning and breaking up
// towards the top, lit by the sun on one side. The haze in every shader also thickens into it
// over the same distance (glsl.js applyHaze), so ground and towers fade into the bank.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';

export function buildCloudWall(scene, uniforms, outlines, groundAt) {
  const P = [], UV = [], I = [];
  const H = 900;
  for (const line of outlines) {
    const o = P.length / 3, n = line.length, G = line.map(([x, z]) => Math.max(groundAt(x, z), 0)), at = [0];
    for (let i = 1; i <= n; i++) at.push(at[i - 1] + Math.hypot(line[i % n][0] - line[i - 1][0], line[i % n][1] - line[i - 1][1]));
    const all = at[n];
    // the bank's level follows the lie of the land over a couple of kilometres, not every peak under it (which pulled it up into spikes)
    const level = G.map((_, i) => { let q = 0, w = 0; for (let j = 0; j < n; j++) { let d = Math.abs(at[i] - at[j]); d = Math.min(d, all - d); const k = Math.exp(-(d * d) / (1500 * 1500)); q += G[j] * k; w += k; } return q / w; });
    for (let i = 0; i <= n; i++) {
      const [x, z] = line[i % n], g = Math.min(G[i % n], level[i % n]) - 30, top = level[i % n] - 30 + H;
      P.push(x, g, z, x, top, z); UV.push(0, 1 - (top - g) / H, top - g, 1);      // metres above its foot, share of its height
      if (i > 0) { const k = o + i * 2; I.push(k - 2, k, k + 1, k - 2, k + 1, k - 1); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  geo.setIndex(I); geo.computeBoundingSphere();
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vW;
      void main() {
        vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        // beyond the camera's far plane (7.5 km) the bank would be clipped away on big free-roam maps:
        // slide far vertices in along the view ray, so it stays exactly where it shows on screen
        vec3 d = w.xyz - cameraPosition; float L = length(d);
        if (L > 6800.0) w.xyz = cameraPosition + d * (6800.0 / L);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${NOISE}
      ${ATMOS}
      varying vec2 vUv; varying vec3 vW;
      void main() {
        vec3 e = vW - cameraPosition; float h = vUv.y, cd = length(e), th = atan(e.x, e.z), el = e.y / max(length(e.xz), 1.0);
        // laid out by direction, not along the wall (whose bends would squeeze every heap into a spike): broad towers, then the
        // cauliflower on their shoulders, warped so nothing runs in straight lines
        vec2 p = vec2(th, el * 1.25) * 3.1 + vec2(uTime * 0.0012, -uTime * 0.0006), wp = vec2(vnoise(p * 2.3 + 3.0), vnoise(p * 2.3 + 11.0)) - 0.5; p += wp * 0.14;
        float big = vnoise(vec2(th * 2.2 + 4.0, 1.5)) * 0.6 + vnoise(vec2(th * 5.6, 7.0)) * 0.4, n = 0.62 * (abs(2.0 * vnoise(p * 2.6) - 1.0)) + 0.38 * (abs(2.0 * vnoise(p * 5.9 + 3.1) - 1.0)), m = 0.6 * (abs(2.0 * vnoise(p * 13.0 + 5.0) - 1.0)) + 0.4 * vnoise(p * 29.0);      // round heads with creases between
        float top = 0.24 + 0.36 * big + 0.42 * (n - 0.34) + 0.2 * (m - 0.4), d = top - h;
        float a = smoothstep(-0.02, 0.06 + 0.06 * m, d) * smoothstep(0.0, 27.0, vUv.x); a *= smoothstep(60.0, 380.0, cd);
        // light: which way each heap faces, from the same noise read a little toward the sun
        vec3 al = normalize(vec3(e.z, 0.0, -e.x)); vec2 L = normalize(vec2(dot(uSunDir, al), max(uSunDir.y, 0.25)) + 1e-3) * 0.06;
        vec2 p1 = p + L * 0.8, p2 = p + L * 0.3; float n2 = 0.62 * (abs(2.0 * vnoise(p1 * 2.6) - 1.0)) + 0.38 * (abs(2.0 * vnoise(p1 * 5.9 + 3.1) - 1.0)), m2 = 0.6 * (abs(2.0 * vnoise(p2 * 13.0 + 5.0) - 1.0)) + 0.4 * vnoise(p2 * 29.0), sd = clamp(0.5 + (n - n2) * 1.5 + (m - m2) * 0.6 + (n - 0.34) * 0.5 + (m - 0.4) * 0.22, 0.0, 1.0), rim = smoothstep(0.16, 0.0, d), deep = smoothstep(0.02, 0.4, d);
        float sc = max(dot(e / cd, uSunDir), 0.0), dayK = smoothstep(0.045, 0.36, uSkyColor.g);
        vec3 shade = mix(uHaze * 1.02, uSkyColor * 1.25, 0.45) * (1.0 - 0.28 * deep * (1.0 - sd)), litc = mix(uHaze * 1.1, uSunColor * 0.27 + uSkyColor * 0.55, 0.78);
        vec3 col = mix(shade, litc, sd * (0.55 + 0.45 * smoothstep(0.1, 0.75, h)) * mix(0.35, 1.0, dayK)); col += uSunColor * rim * (0.03 + 0.16 * sc * sc * sc) * dayK;      // silver edges toward the sun
        col = mix(col, uHaze, smoothstep(0.3, 0.0, h) * 0.75);                          // its foot is lost in the haze
        // a low sun burns through: the bank thins and glows round it
        a *= 1.0 - 0.72 * smoothstep(0.94, 0.998, sc); col += uSunColor * (0.1 * pow(sc, 14.0) + 0.3 * pow(sc, 90.0));
        gl_FragColor = vec4(col, a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 3;
  scene.add(mesh);
  return mesh;
}
