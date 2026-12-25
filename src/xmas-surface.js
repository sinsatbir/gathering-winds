// What the machines, sledges and clothes of the Lapland map are made of: painted metal under a clear coat, steel, brass, glass
// with somebody behind it, wicker, balloon cloth lit from inside, wool. All of it mirrors the sky, the snow and the dark tree
// line between them, which is what makes a painted thing look real out of doors.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, SHADOW } from './glsl.js';
import { AUR, LAMPS } from './northlight.js';
import { FACE } from './xmas-beasts.js';

// decor: GLSL that may repaint the surface in the object's own space: vO position, m kind, alb, rough, metal, coat, em, n, glass (0..1), ov the view ray in object space
export function craftMaterial(u, { moving = true, many = false, decor = '', head = '', dust = 0.0, frost = 0.5, extra = {}, side = THREE.DoubleSide, lantern = null } = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...u, uOn: { value: 1 }, uFire: { value: 0 }, tCloth: { value: null }, uLan: { value: lantern || new THREE.Vector4(0, 0, 0, 0) }, ...extra }, side,
    vertexShader: `attribute vec4 aC; varying vec3 vW, vN, vO, vV, vNo; varying vec4 vC; varying vec2 vU;
      void main(){ vO = position; vNo = normal; vU = uv; vC = aC; mat4 M = modelMatrix;${many ? '\n#ifdef USE_INSTANCING\n M = M * instanceMatrix;\n#endif\n' : ''} vec4 w = M * vec4(position, 1.0); vW = w.xyz; vN = mat3(M) * normal; vV = (vW - cameraPosition) * mat3(M); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec3 vW, vN, vO, vV, vNo; varying vec4 vC; varying vec2 vU; uniform float uOn, uFire; uniform vec4 uLan; uniform sampler2D tCloth;
      ${NOISE}
      ${ATMOS}
      ${SHADOW}
      ${AUR}
      ${LAMPS}
      float n3(vec3 p){ float a = vnoise(p.xy + floor(p.z) * vec2(17.3, 9.1)), b = vnoise(p.xy + (floor(p.z) + 1.0) * vec2(17.3, 9.1)), f = fract(p.z); return mix(a, b, f * f * (3.0 - 2.0 * f)); }
      vec3 snowLit;
      // the world a surface mirrors: snow below, a ragged line of forest and far fells, the sky above; blurred by roughness
      vec3 around(vec3 r, float rough){ float w = 0.012 + rough * 0.55, az = atan(r.z, r.x), line = 0.05 + 0.075 * vnoise(vec2(az * 5.0, 3.0)) + 0.03 * vnoise(vec2(az * 31.0, 8.0)); float up = smoothstep(line - w, line + w, r.y), dn = smoothstep(-0.02 + w, -0.05 - w, r.y);
        vec3 sky = mix(uHaze * 1.12 + uGold * 0.6, uSkyColor * 1.15, smoothstep(0.0, 0.75, r.y)) + auroraAt(vec3(r.x, abs(r.y) + 0.02, r.z)) * (1.0 - rough); float s = max(dot(r, uSunDir), 0.0); sky += uSunColor * 0.10 * pow(s, 6.0) + uSunColor * 0.25 * pow(s, 40.0) * (1.0 - rough);
        return mix(mix(uHaze * 0.22 + snowLit * 0.05, snowLit, dn), sky, up); }
      float ggx(float nh, float a){ float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }
      float box2(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
      ${FACE}
      ${head}
      void main(){
        vec3 n = normalize(vN), no = normalize(vNo), v = normalize(cameraPosition - vW), ov = normalize(vV); if (dot(n, v) < 0.0) { n = -n; no = -no; } vec3 ng = n;
        float dist = length(cameraPosition - vW), m = floor(vC.a + 0.5), near = 1.0 - smoothstep(25.0, 120.0, dist), px = max(length(fwidth(vO)), 1e-4); vec3 alb = vC.rgb, em = vec3(0.0), thru = vec3(0.0); float rough = 0.7, metal = 0.0, coat = 0.0, glass = 0.0, ao = 1.0, sheen = 0.0, snowy = 0.0;
        snowLit = vec3(0.80, 0.85, 0.92) * (uSkyColor * 0.95 + uHaze * 0.25 + uSunColor * max(uSunDir.y, 0.0) * 0.75 + lampAt(vW.xz) * lampH(vW.y) * 0.5); float g2 = vnoise(vW.xz * 0.9 + vW.y * 1.3), go = n3(vO * 2.3), gf = n3(vO * 19.0);
        if (m == 12.0) { rough = 0.38 + 0.12 * go; coat = 1.0; alb *= 0.90 + 0.18 * go; }
        else if (m == 13.0) { metal = 1.0; rough = 0.34 + 0.12 * gf * near + 0.14 * go; alb *= 0.86 + 0.18 * gf * near; }
        else if (m == 14.0) { rough = 0.85; }
        else if (m == 19.0) { rough = 0.42 + 0.2 * go; coat = 0.25; }
        else if (m == 20.0) { float w = sin(vO.x * 420.0) * sin(vO.y * 420.0 + vO.z * 420.0) * (1.0 - smoothstep(0.002, 0.006, px)); alb *= 0.86 + 0.22 * go + 0.10 * w; rough = 0.95; sheen = 0.5; }
        else if (m == 21.0) { float a = 1.0 - smoothstep(0.0025, 0.009, px); vec2 q = vec2(atan(vO.z, vO.x) * 22.0, vO.y * 95.0); float w = abs(fract(q.x + 0.25 * abs(fract(q.y) - 0.5)) - 0.5); alb *= mix(1.0, 0.70 + 0.85 * w, a) * (0.88 + 0.24 * gf); rough = 1.0; sheen = 1.0; }
        else if (m == 22.0) { alb = face(alb, vU, -vNo.z - 0.1); rough = 0.55; }
        else if (m == 23.0) { float t = n3(vO * vec3(70.0, 34.0, 70.0)), t2 = n3(vO * 150.0); alb *= 0.55 + 0.75 * mix(0.5, t * 0.6 + t2 * 0.4, near); n = normalize(n + (vec3(t, t2, n3(vO.zxy * 80.0)) - 0.5) * 1.1 * near); rough = 1.0; sheen = 1.0; }
        else if (m == 15.0) {                                  // woven willow: rods passing in front of and behind the uprights
          vec2 q = vec2(vU.x * 9.0, vU.y * 26.0); float a = 1.0 - smoothstep(0.008, 0.035, px), row = floor(q.y), s = sin((q.x + row) * 3.14159), f = fract(q.y) - 0.5, up = s * 0.5 + 0.5, h = (1.0 - 4.0 * f * f) * (0.45 + 0.55 * up); alb *= mix(0.62, 0.22 + 0.95 * h, a) * (0.75 + 0.55 * hash12(vec2(row, floor(q.x / 3.0)))); n = normalize(n + a * (vec3(0.0, f * -1.3, 0.0) + cross(vec3(0.0, 1.0, 0.0), ng) * cos((q.x + row) * 3.14159) * 0.35)); ao = mix(1.0, 0.35 + 0.65 * h, a); rough = 0.62; coat = 0.12;
        } else if (m == 16.0) {                                // balloon cloth: light comes through it; panels between the tapes, stitched every metre or so
          float a = 1.0 - smoothstep(0.02, 0.12, px), y = vU.y / 1.05, se = smoothstep(0.05, 0.0, abs(abs(fract(y) - 0.5) - 0.485)), gx = fract(vU.x), cr = n3(vec3(vU.x * 9.0, vU.y * 0.7, 1.0)), pk = smoothstep(0.16, 0.0, min(gx, 1.0 - gx)) * (0.5 + 0.5 * sin(vU.y * 21.0 + 3.0 * cr)); n = normalize(n + (vec3(cr, n3(vO * 0.9), n3(vO.zyx * 1.1)) - 0.5) * 0.24 + vec3(0.0, pk * 0.22 * cos(vU.y * 21.0 + 3.0 * cr), 0.0) * a);
          vec3 base = texture2D(tCloth, vec2(vU.x / 24.0, clamp(vU.y / 23.4, 0.0, 1.0))).rgb; if (vU.y < 0.0 || vO.y < 0.0) base = texture2D(tCloth, vec2(0.1, 0.01)).rgb; alb = base * 0.72 * (0.90 + 0.14 * cr) * (1.0 - 0.35 * se * a) * (1.0 - 0.12 * pk); rough = 0.50; sheen = 0.1; float hy = max(vO.y, 0.0), li = 0.85 * exp(-hy / 7.0) + 0.30 * exp(-pow((hy - 14.0) / 9.0, 2.0)) + 0.05;
          em = base * base * li * (0.05 + 1.5 * uFire) * vec3(1.0, 0.66, 0.38) * uOn * (1.0 - 0.4 * se * a) * (0.85 + 0.3 * cr); thru = base * uSunColor * pow(clamp(-dot(ng, uSunDir) * 0.85 + 0.10, 0.0, 1.0), 1.3) * 0.16;
        } else if (m == 17.0) {                                // tongue-and-groove boards, painted and lined
          float a = 1.0 - smoothstep(0.012, 0.05, px), f = abs(fract(vO.z / 0.115) - 0.5); alb *= (0.92 + 0.16 * hash12(vec2(floor(vO.z / 0.115), 3.0))) * mix(1.0, 1.0 - 0.6 * smoothstep(0.44, 0.49, f), a); n = normalize(n + a * smoothstep(0.40, 0.49, f) * sign(fract(vO.z / 0.115) - 0.5) * 0.35 * normalize(cross(vec3(0.0, 1.0, 0.0), ng))); rough = 0.40; coat = 0.8;
        } else if (m == 18.0) {                                // a compartment behind a window: lit ceiling, panelled wall, seats, travellers
          glass = 1.0; vec3 d = ov, ax = abs(no.x) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), in_ = -no; float dz = max(dot(d, in_), 0.08), sd = vC.r; vec2 p = vec2(dot(vO, ax), vO.y), q = vec2(dot(d, ax), d.y) / dz; float D = 1.25, t = D; vec2 e = p + q * D; float cl = (2.98 - p.y) / max(q.y, 1e-3), fl = (1.15 - p.y) / min(q.y, -1e-3); vec3 c = mix(vec3(0.40, 0.17, 0.06), vec3(0.62, 0.36, 0.17), step(2.25, e.y)) * (0.75 + 0.25 * step(0.06, abs(fract(e.x / 0.66) - 0.5) * 2.0)) * (0.8 + 0.4 * vnoise(e * vec2(20.0, 3.0))); if (q.y > 0.0 && cl < D) { t = cl; e = p + q * t; c = vec3(1.0, 0.74, 0.42) * (0.7 + 2.2 * exp(-pow(abs(fract(e.x / 2.64) - 0.5) * 8.0, 2.0))); } if (q.y < 0.0 && fl < D) { t = fl; c = vec3(0.12, 0.05, 0.03); }
          { float cx = floor(p.x / 1.32); vec2 s = p + q * 0.45; float id = floor(s.x / 0.66), r1 = hash12(vec2(id, floor(sd * 91.0))), lx = fract(s.x / 0.66) - 0.5; float seat = step(abs(lx), 0.42) * step(s.y, 2.16 + 0.05 * cos(lx * 6.0)); c = mix(c, vec3(0.30, 0.022, 0.03) * (0.7 + 0.5 * vnoise(s * 14.0)), seat); if (r1 > 0.42) { vec2 h = vec2(lx * 0.66 - (r1 - 0.7) * 0.2, s.y - 2.24 - 0.06 * sin(r1 * 40.0)); vec3 co = r1 > 0.86 ? vec3(0.34, 0.02, 0.02) : r1 > 0.72 ? vec3(0.05, 0.10, 0.20) : r1 > 0.58 ? vec3(0.34, 0.30, 0.24) : vec3(0.05, 0.15, 0.08); float bd = box2(h + vec2(0.0, 0.34), vec2(0.17, 0.22), 0.12); c = mix(c, co, smoothstep(0.01, -0.01, bd)); float hd = length(h * vec2(1.12, 0.92)) - 0.095; c = mix(c, vec3(0.42, 0.24, 0.15), smoothstep(0.008, -0.008, hd)); c = mix(c, r1 > 0.72 ? vec3(0.42, 0.02, 0.03) : vec3(0.06, 0.035, 0.02), smoothstep(0.01, -0.01, hd - 0.012) * smoothstep(0.02, 0.045, h.y)); } }
          em = c * vec3(1.0, 0.66, 0.36) * 1.15 * uOn * (0.9 + 0.1 * hash12(vec2(floor(sd * 77.0), 2.0))); alb = vec3(0.02); { float f = smoothstep(0.75, 1.05, length((fract(vU) - 0.5) * 2.0)) * 0.5; em = mix(em, vec3(0.65, 0.72, 0.8) * (uSkyColor + 0.12), f * frost0()); }
        } else if (m == 2.0) { snowy = 1.0; }
        else if (m == 3.0) { em = vC.rgb * 1.6 * uOn; alb = vec3(0.04); glass = 1.0; }
        else if (m == 4.0) { float a = 1.0 - smoothstep(0.01, 0.06, px); alb *= mix(1.0, 0.72 + 0.5 * vnoise(vU * vec2(6.0, 0.9) + 3.0), a); rough = 0.75; coat = 0.1; }
        else if (m == 7.0) { em = vC.rgb * 4.2 * uOn; alb = vC.rgb * 0.3; glass = 0.6; }
        else if (m == 9.0) { float t = n3(vO * 26.0), t2 = n3(vO * 61.0); alb *= 0.35 + 1.5 * t * t2; n = normalize(n + (vec3(t, n3(vO.zxy * 29.0), n3(vO.yzx * 31.0)) - 0.5) * 1.5 * near); ao = 0.55 + 0.45 * t; }
        else if (m == 11.0) { em = vC.rgb * uOn; alb = vec3(0.3, 0.2, 0.12); }
        ${decor}
        if (m != 2.0 && m != 3.0 && m != 7.0 && m != 11.0 && m != 18.0 && m != 16.0) { float up = smoothstep(0.62, 0.92, ng.y + 0.5 * (n3(vO * 3.1) - 0.5)); snowy = max(snowy, up * ${dust.toFixed(2)}); }
        if (snowy > 0.0) { vec3 sn = normalize(ng + (vec3(n3(vO * 4.0), 0.5, n3(vO.zyx * 4.0 + 7.0)) - 0.5) * 0.45); alb = mix(alb, vec3(0.84, 0.89, 0.96), snowy); n = normalize(mix(n, sn, snowy)); metal *= 1.0 - snowy; coat *= 1.0 - snowy; glass *= 1.0 - snowy; em *= 1.0 - snowy; rough = mix(rough, 0.95, snowy); }
        if (coat > 0.0) n = normalize(n + (vec3(go, n3(vO.yzx * 2.1), n3(vO.zxy * 2.6)) - 0.5) * 0.035);
        float sh = sunShadow(vW + ng * 0.35, 0.0010), nl = clamp(dot(n, uSunDir), 0.0, 1.0), nv = clamp(dot(n, v), 0.001, 1.0), under = 0.5 - 0.5 * n.y; vec3 lamp = (lampAt(vW.xz + n.xz * 3.0) * lampH(vW.y) + poolAt(vW + n * 3.0)) * 0.6; if (uLan.w > 0.0) { vec3 q = uLan.xyz - vO; float d2 = dot(q, q); lamp += vec3(1.0, 0.52, 0.18) * uLan.w * uOn * (0.35 + 0.65 * clamp(dot(no, q) / sqrt(d2 + 0.01), 0.0, 1.0)) / (0.35 + d2 * 2.2); }
        vec3 amb = mix(uHaze * 0.55 + uSkyColor * 0.25, uSkyColor * 1.2, clamp(n.y, 0.0, 1.0)) * (1.0 - 0.5 * under) + snowLit * 0.62 * under + uAur * (0.5 + 0.5 * n.y) + vec3(0.020, 0.026, 0.040);
        vec3 dif = alb * (1.0 - metal) * (1.0 - glass) * (amb * ao + uSunColor * nl * sh + lamp + sheen * 0.25 * pow(1.0 - nv, 2.0) * (uSkyColor + uSunColor * 0.2 * sh)) + thru * mix(0.4, 1.0, sh);
        vec3 r = reflect(-v, n), h = normalize(v + uSunDir); float nh = clamp(dot(n, h), 0.0, 1.0), vh = clamp(dot(v, h), 0.0, 1.0); vec3 F0 = mix(vec3(0.04), alb, metal), F = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0); float a = rough * rough;
        vec3 spec = around(r, rough) * F * ao * mix(1.0, 0.6, rough * (1.0 - metal)) + uSunColor * sh * nl * min(ggx(nh, a) * 0.25 / max(nl * nv + 0.12, 0.12), 14.0) * (F0 + (1.0 - F0) * pow(1.0 - vh, 5.0)) + lamp * F * 0.8;
        float cl = max(coat, glass); if (cl > 0.0) { float Fc = (0.04 + 0.96 * pow(1.0 - nv, 5.0)) * cl; spec = spec * (1.0 - Fc) + around(r, 0.03) * Fc * ao + uSunColor * sh * nl * min(ggx(nh, 0.06), 90.0) * 0.045 * cl; dif *= 1.0 - Fc; em *= 1.0 - Fc; }
        gl_FragColor = vec4(applyHaze(dif + spec + em, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`.replace('frost0()', frost.toFixed(2)) });
}

// ---------------------------------------------------------------- the helicopter's paint, glass, crew and panel lines
export const HELI_DECOR = { head: /* glsl */ `
      // the cabin seen through the glass: two pilots in red caps, their seats, passengers behind, a glowing panel
      float sph(vec3 o, vec3 d, vec3 c, vec3 e){ vec3 p = (o - c) / e, q = d / e; float A = dot(q, q), B = dot(p, q), C = dot(p, p) - 1.0, D = B * B - A * C; return D < 0.0 || -B - sqrt(D) < 0.0 ? 1e9 : (-B - sqrt(D)) / A; }
      vec3 cabin(vec3 o, vec3 d, vec3 sun){ float t = 1e9, s; vec3 c = vec3(0.030, 0.032, 0.036), nn = vec3(0.0, 1.0, 0.0); vec3 A = abs(d) + 1e-4; float wx = ((d.x > 0.0 ? 0.92 : -0.92) - o.x) / (d.x + (d.x > 0.0 ? 1e-4 : -1e-4)), fy = (-0.42 - o.y) / min(d.y, -1e-4), ty = (1.86 - o.y) / max(d.y, 1e-4), bz = (0.95 - o.z) / max(d.z, 1e-4); t = min(min(wx, fy), min(ty, bz)); vec3 e = o + d * t; bool side = t == wx && box2(e.zy - vec2(-1.2 + 1.55 * step(-0.42, e.z), 1.08), vec2(0.62, 0.45), 0.15) < 0.0; if (side || (d.z < 0.0 && e.z < -2.3 && e.y > 0.3)) c = around(d, 0.05) * 0.55; else c = vec3(0.10, 0.09, 0.08) * (0.4 + 0.6 * smoothstep(-0.4, 1.8, e.y));
        for (int i = 0; i < 4; i++) { float X = i < 2 ? 0.40 : 0.42, Z = i < 2 ? -1.62 : 0.02; vec3 q = vec3((i == 0 || i == 2) ? X : -X, 0.62, Z); s = sph(o, d, q + vec3(0.0, 0.0, 0.20), vec3(0.25, 0.56, 0.12)); if (s < t) { t = s; c = vec3(0.045, 0.03, 0.022); nn = normalize((o + d * s - q - vec3(0.0, 0.0, 0.20)) / vec3(0.0625, 0.31, 0.0144)); c *= 0.6 + 1.2 * max(dot(nn, sun), 0.0) + nn.y * 0.3; }
          s = sph(o, d, q + vec3(0.0, -0.02, 0.0), vec3(0.23, 0.40, 0.17)); if (s < t) { t = s; nn = normalize((o + d * s - q) / vec3(0.053, 0.16, 0.029)); c = (i == 0 ? vec3(0.34, 0.018, 0.02) : i == 1 ? vec3(0.05, 0.08, 0.17) : i == 2 ? vec3(0.05, 0.16, 0.09) : vec3(0.36, 0.30, 0.22)); c *= 0.35 + 0.9 * max(dot(nn, sun), 0.0) + 0.25 * nn.y; }
          vec3 H = q + vec3(0.0, 0.55, -0.03); s = sph(o, d, H, vec3(0.105, 0.135, 0.12)); if (s < t) { t = s; vec3 w = o + d * s - H; nn = normalize(w / vec3(0.011, 0.018, 0.0144)); c = w.y > 0.045 ? vec3(0.42, 0.015, 0.02) : w.y > 0.015 ? vec3(0.75, 0.74, 0.72) : i == 0 && w.y < -0.02 && w.z < 0.02 ? vec3(0.72, 0.71, 0.69) : vec3(0.42, 0.24, 0.16); if (abs(w.x) > 0.082 && w.y < 0.03) c = vec3(0.02); c *= 0.4 + 0.9 * max(dot(nn, sun), 0.0) + 0.25 * nn.y; } }
        s = sph(o, d, vec3(0.0, 0.42, -2.42), vec3(0.62, 0.20, 0.24)); if (s < t) { vec3 w = o + d * s; c = vec3(0.02) + (w.z > -2.40 ? vec3(0.20, 0.55, 0.35) * step(0.82, hash12(floor(w.xy * 34.0))) * 0.5 : vec3(0.0)); } return c; }`,
  decor: /* glsl */ `
        if (m == 12.0 && vO.y > -1.1 && vO.y < 3.2) { float ax = abs(vO.x), fz = max(fwidth(vO.z), 0.0006), fy = max(fwidth(vO.y), 0.0006), body = step(vO.z, 7.6) * step(ax, 1.0) * step(vC.g, 0.1);
          // glass: windscreen in two panes, doors with rounded windows, small panes by the feet
          float ws = max(max(vO.z + 1.86 + 0.42 * (vO.y - 1.2), (0.56 + 0.16 * ax) - vO.y), vO.y - 1.90), post = 0.028 - ax, w1 = max(ws, post), sd = box2(vO.zy - vec2(-1.22, 1.09), vec2(0.52, 0.49), 0.17), sd2 = box2(vO.zy - vec2(0.18, 1.12), vec2(0.62, 0.45), 0.17), sd3 = box2(vO.zy - vec2(1.28, 1.22), vec2(0.27, 0.32), 0.14), chin = max(length((vO.zy - vec2(-3.02, -0.02)) * vec2(1.0, 1.35)) - 0.27, 0.24 - ax); float side = abs(no.x) > 0.55 ? min(min(sd, sd2), sd3) : 1.0, g = vO.y > 1.98 ? 1.0 : min(min(w1, side), chin), e = max(fwidth(g), 0.0008) * 1.2;
          if (body > 0.5) {
            // colours: cream belly under a sweeping line, gold pinstripes, a band of eight-pointed stars along the boom
            float sw = 0.28 + 0.30 * smoothstep(-3.4, 2.4, vO.z) + 0.62 * smoothstep(1.4, 3.8, vO.z), low = smoothstep(sw + fy, sw - fy, vO.y); alb = mix(alb, vec3(0.70, 0.67, 0.60) * (0.92 + 0.12 * go), low); float g1 = abs(vO.y - sw - 0.045) - 0.014; alb = mix(alb, vec3(0.66, 0.40, 0.11), smoothstep(fy, -fy, g1));
            if (vO.z > 3.5 && vO.z < 6.9 && abs(no.x) > 0.3) { vec2 q = vec2(fract((vO.z - 3.5) / 0.34) - 0.5, (vO.y - 1.33) / 0.34); vec2 a2 = abs(q); float st = min(max(a2.x + a2.y * 0.38, a2.y + a2.x * 0.38) - 0.27, 1.0), dd = abs(a2.x - a2.y); st = max(min(max(a2.x, a2.y) - 0.30 + 0.62 * dd * 0.0, st), 0.045 - dd); alb = mix(alb, vec3(0.72, 0.69, 0.62), smoothstep(0.03, -0.01, st) * step(sw, vO.y + 0.4)); }
            // panel joints and rivets
            float pl = 1e3; pl = min(pl, abs(vO.z + 2.02)); pl = min(pl, abs(vO.z - 1.62)); pl = min(pl, abs(vO.z - 2.55)); pl = min(pl, abs(vO.z - 3.62)); pl = min(pl, abs(vO.z - 5.0)); if (abs(no.x) > 0.5) { pl = min(pl, abs(box2(vO.zy - vec2(-1.22, 0.66), vec2(0.65, 1.12), 0.16))); pl = min(pl, abs(box2(vO.zy - vec2(0.20, 0.66), vec2(0.74, 1.12), 0.14))); } if (vO.y > 2.06) { pl = min(pl, min(abs(vO.z + 0.9), min(abs(vO.z - 0.35), abs(vO.z - 1.5)))); pl = min(pl, abs(ax - 0.012)); }
            float ln = smoothstep(0.0045 + fz, 0.002, pl) * clamp(0.006 / fz, 0.0, 1.0); alb *= 1.0 - 0.8 * ln; ao *= 1.0 - 0.5 * ln; if (near > 0.1) { vec2 rv = vec2(pl - 0.028, fract((abs(no.x) > 0.5 ? vO.y : vO.x + vO.z * 0.0) / 0.055) * 0.055 - 0.0275); float ri = smoothstep(0.0065, 0.004, length(rv)) * near * clamp(0.004 / px, 0.0, 1.0); alb *= 1.0 - 0.25 * ri; rough += 0.15 * ri; } alb *= 1.0 - 0.35 * smoothstep(2.0, 4.6, vO.z) * smoothstep(1.35, 1.75, vO.y) * n3(vO * vec3(9.0, 9.0, 1.2));
          }
          if (body > 0.5) { float gl = smoothstep(e, -e, g), rim = smoothstep(e, -e, g - 0.028) * (1.0 - gl); alb = mix(alb, vec3(0.012), rim); coat *= 1.0 - rim; if (gl > 0.01) { glass = gl; coat = max(coat * (1.0 - gl), gl); alb = mix(alb, vec3(0.0), gl); vec3 so = uSunDir * 1.0; em = mix(em, cabin(vO + ov * 0.02, ov, normalize(vec3(0.4, 0.8, -0.3))) * (uSkyColor * 1.1 + uSunColor * 0.32 + 0.02) * vec3(0.80, 0.88, 0.90), gl); } }
          else { float pl = abs(abs(vO.y - 1.5) - 0.2); }
        }` };

// the dark a thing throws under itself on the snow: a soft patch w wide and l long (metres in the thing's own scale)
export function underShade(u, w, l, k = 0.9) {
  const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ uniforms: { ...u, uB: { value: new THREE.Vector3(w, l, k) } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -120,
    vertexShader: 'uniform vec3 uB; varying vec2 vP; varying vec3 vW; void main(){ vP = position.xz; vec4 w = modelMatrix * vec4(position.x * (uB.x * 0.5 + 0.8), 0.0, position.z * (uB.y * 0.5 + 0.8), 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 vP; varying vec3 vW; uniform vec3 uB; ${NOISE}
      ${ATMOS}
      void main(){ vec2 h = uB.xy * 0.5, p = abs(vP * (h + 0.8)); float d = length(max(p - h * 0.72, 0.0)) / (0.8 + 0.28 * min(h.x, h.y)); gl_FragColor = vec4(uSkyColor * 0.10, uB.z * smoothstep(1.0, 0.0, d) * hazeAt(vW).a); }` }), o = new THREE.Mesh(g, m); o.renderOrder = 2; return o;
}
