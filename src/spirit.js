// The spirit orb: a small light that can be flown instead of a bird. A pearl of light, a soft breathing glow with slow
// wisps turning in it, a faint wake, and a few motes circling; the two threads of light it leaves are drawn by the
// flock's trails (flock.js), wound round each other. Each orb has a colour of its own; the one you fly is warm gold.
import * as THREE from 'three';
import { NOISE } from './glsl.js';

export function spiritGeometry(S) {
  const g = new THREE.InstancedBufferGeometry(), r = S * 2.6;                     // the glow's reach; the pearl itself is about a tenth of it
  g.setAttribute('position', new THREE.Float32BufferAttribute([-r, -r, 0, r, -r, 0, r, r, 0, -r, r, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g;
}
export function spiritMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uNight: shared.uNight, uNoiseTex: shared.uNoiseTex }, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      varying vec2 vP; varying float vId, vNear; varying vec2 vBack;
      void main(){
        vec3 c = instanceMatrix[3].xyz; float s = length(instanceMatrix[0].xyz); vec4 mv = viewMatrix * vec4(c, 1.0);
        vP = position.xy / abs(position.x); vId = float(gl_InstanceID);
        vec3 b = (viewMatrix * vec4(instanceMatrix[2].xyz / max(s, 1e-5), 0.0)).xyz; vBack = b.xy;                     // where it has come from, on the screen
        vNear = smoothstep(2.0, 14.0, -mv.z); mv.xy += position.xy * s; mv.z += 0.35 * s;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; varying vec2 vP; varying float vId, vNear; varying vec2 vBack; uniform float uTime, uNight;
      ${NOISE}
      void main(){
        float r = length(vP); if (r > 1.0) discard; float t = uTime + vId * 7.31, h = fract(vId * 0.618), breath = 1.0 + 0.10 * sin(t * 1.7) + 0.04 * sin(t * 4.3);
        vec3 tint = vId < 0.5 ? vec3(1.0, 0.66, 0.26) : h < 0.3 ? vec3(0.30, 0.66, 1.0) : h < 0.55 ? vec3(0.38, 1.0, 0.68) : h < 0.78 ? vec3(1.0, 0.45, 0.58) : vec3(0.66, 0.50, 1.0);
        float edge = 1.0 - smoothstep(0.72, 1.0, r), core = smoothstep(0.070, 0.040, r / breath), rim = exp(-pow(r / (0.085 * breath), 2.0)), halo = exp(-r * 10.0) * 0.60, air = exp(-r * 3.4) * 0.13;
        // wisps turning slowly inside the glow, drawn out behind it
        float a = atan(vP.y, vP.x), sw = a + 1.1 * r - t * 0.35; vec2 q = vec2(cos(sw), sin(sw)) * (0.9 + r * 3.2) + vec2(vId * 3.7, t * 0.16); q += 0.7 * vec2(vnoise(vP * 4.0 + t * 0.2), vnoise(vP * 4.0 + 9.0 - t * 0.17)); float w = smoothstep(0.46, 0.86, vnoise(q + 3.0) * 0.62 + vnoise(q * 2.3 - t * 0.2) * 0.38) * exp(-r * 6.4) * smoothstep(0.05, 0.16, r);
        float L = length(vBack), back = L > 0.02 ? max(dot(vP, vBack / L), 0.0) : 0.0, side = L > 0.02 ? abs(dot(vP, vec2(-vBack.y, vBack.x) / L)) : 1.0, wake = L * exp(-side * side / (0.0018 + 0.012 * back)) * exp(-back * 4.2) * smoothstep(0.03, 0.12, back) * 0.55;
        float motes = 0.0; for (int i = 0; i < 4; i++) { float k = float(i), g = t * (0.8 + 0.23 * k) + k * 1.9, o = 0.20 + 0.055 * k; vec2 m = vec2(cos(g) * o, sin(g) * o * (0.35 + 0.15 * k)); m = mat2(cos(k), sin(k), -sin(k), cos(k)) * m; float d = length(vP - m); motes += exp(-d * d / 0.00016) * (0.5 + 0.5 * sin(t * 3.0 + k * 2.0)); }
        vec3 lit = tint * (rim * 1.1 + halo + air * (0.35 + 0.65 * uNight) + w * 0.6 + wake) + mix(tint, vec3(1.0), 0.5) * motes * 0.9 + mix(tint, vec3(1.0, 0.98, 0.94), 0.78) * core * mix(1.15, 2.2, uNight);
        float gain = mix(0.80, 1.0, uNight) * edge * vNear, cover = clamp(core * 0.95 + rim * 0.62 + halo * 0.55 + w * 0.12, 0.0, 1.0) * edge * vNear;
        gl_FragColor = vec4(lit * gain, cover * (1.0 - 0.55 * uNight));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
// where its two threads of light start: circling the pearl, opposite each other
export function threadAt(H, t, id, side, out) { const a = t * 8.5 + id * 1.7 + (side > 0 ? 0 : Math.PI), r = H * 0.62 * (0.8 + 0.2 * Math.sin(t * 1.3 + id)); return out.set(Math.cos(a) * r, Math.sin(a) * r, H * 0.1); }
