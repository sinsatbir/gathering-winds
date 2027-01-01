// Light of the city at night: shared shader pieces.

export const LIGHT = `
  uniform vec3 uPhotoLight; uniform float uNight, uWet, uWetK, uFlash, uLow, uEnvK; uniform sampler2D uCityEnv;
  // haze, but a house that stands against the sky stays a shade darker than the sky, with a trace of itself
  // low cloud in wet weather: the tops of the towers stand in it, lit from the streets and by their own lamps
  vec3 inCloud(vec3 c, vec3 w) { float y = w.y + 46.0 * (vnoise(w.xz * 0.006 + uTime * vec2(0.020, 0.013)) - 0.5) + 26.0 * (vnoise(vec2(w.x + w.z, w.y * 1.6) * 0.022 - uTime * 0.035) - 0.5), k = uLow * smoothstep(185.0, 330.0, y); if (k < 0.003) return c; vec3 m = uHaze * 1.05 + vec3(0.060, 0.050, 0.062) * uNight * smoothstep(430.0, 180.0, w.y); return mix(c, m + c * 0.10 * (1.0 - k), k * 0.97); }
  vec3 cityHaze(vec3 c, vec3 w) { if (uLow > 0.01) c = inCloud(c, w); vec4 A = hazeAt(w); vec3 e = w - cameraPosition; float k = (1.0 - A.a) * smoothstep(-0.01, 0.03, e.y / max(length(e.xz), 1.0)); float ed = uWallOn > 1.5 ? smoothstep(0.9, 0.35, texture2D(uWallTex, (w.xz - uWallRect.xy) / uWallRect.zw).r) : 1.0; return c * max(A.a, 0.16 * ed) + A.rgb * (1.0 - 0.24 * k * ed); }
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  // the sky as a pane of glass sees it, in direction r; below the horizon the street and the houses opposite
  vec3 skyOnly(vec3 r) { float up = r.y; vec3 s = mix(uHaze * 1.05, uSkyColor * 1.5, smoothstep(0.0, 0.55, up)); float g = max(dot(r, uSunDir), 0.0); s += uGold * (0.4 * g * g + 1.2 * pow(g, 8.0));
    vec3 low = mix(uHaze * 0.42, uSkyColor * 0.22, smoothstep(0.0, -0.4, up)); return mix(low, s, smoothstep(-0.10, 0.10, up)); }
  // what stands all round, from the small picture of envmap.js: sharp (0) for glass and lacquer, soft (4, 5) for brushed metal and satin paint
  vec3 envIn(vec3 r, float lod) { return uEnvK > 0.5 ? textureLod(uCityEnv, vec2(atan(r.z, r.x) * 0.15915494 + 0.5, 0.5 + 0.5 * sign(r.y) * sqrt(abs(r.y))), lod).rgb : skyOnly(r); }
  // what the panes of a house mirror: the sky as it is, but at night only a faint, soft trace of the lights opposite, without glare and with less colour
  vec3 paneIn(vec3 r) { vec3 s = skyOnly(r), e = envIn(r, 0.5 + 1.3 * uNight), x = max(e - s, 0.0); float m = max(x.r, max(x.g, x.b)), l = dot(x, vec3(0.3, 0.59, 0.11)); x = mix(x, vec3(l), 0.35) * 0.26 / (1.0 + 1.1 * m); return mix(e, min(e, s) + x, uNight); }
  vec3 skyIn(vec3 r) { return envIn(r, 0.0); }
  // one surface lit by all of that. metal: 0 paint, 1 bare metal (it mirrors in its own colour); rough: 0 polished .. 1 dull; coat: a clear lacquer over it
  vec3 shine(vec3 c, vec3 base, vec3 n, vec3 V, float metal, float rough, float coat, float ao) { vec3 R = reflect(-V, n); float f = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 5.0); vec3 F = mix(vec3(0.035), base * 1.15 + 0.03, metal); F += (1.0 - F) * f * (1.0 - 0.75 * rough); c = mix(c * (1.0 - 0.72 * metal), envIn(R, 0.6 + rough * 4.6), F * ao); return mix(c, envIn(R, 0.35), clamp(coat * (0.085 + 0.88 * f) * ao, 0.0, 0.92)); }
  // streets at night: lamps, shop fronts and traffic light the lowest floors from below
  vec3 street(float h, vec3 n, vec2 q) { float a = exp(-max(h, 0.0) / 11.0); vec3 c = mix(vec3(1.0, 0.60, 0.30), vec3(0.72, 0.80, 1.0), smoothstep(0.45, 0.7, vnoise(q * 0.021 + 3.0))); return c * a * (0.75 + 0.25 * abs(n.y)) * (0.45 + 0.9 * vnoise(q * 0.045)) * uNight; }`;
export const ROADGLOW = `
  uniform sampler2D uShore;
  vec3 roadGlow(vec2 q, float h) { float g = textureLod(uShore, (q + 3000.0) / 6000.0, 0.0).b; vec3 c = mix(vec3(0.95, 0.86, 0.72), vec3(0.84, 0.92, 1.0), 0.85 * smoothstep(0.50, 0.60, vnoise(q * 0.0045 + 9.0))); return c * g * exp(-max(h, 0.0) / 13.0) * uNight; }`;
export const SURFACE = `
  float hs1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  // red, violet, blue, ice, (white,) gold, orange: no green
  vec3 huec(float t) { t = fract(t) * 0.78; float j = t - 0.54, w = exp(-j * j * 420.0); t += step(0.0, j) * 0.22; return mix(pow(0.5 + 0.5 * cos(6.2832 * (t + vec3(0.0, 0.36, 0.64))), vec3(1.4)), vec3(0.95, 0.92, 0.86), w); }
  // lit windows from afar. However small a house is on the screen its windows stay points of light: where one is less than a dot wide, two or four or eight
  // share one, brighter and rarer, so a skyline glitters instead of turning into grey slabs. w: metres along the wall and up it, fw: metres a dot covers
  vec3 winAt(vec2 q, float l, float sd, float off) { float s = exp2(l); q /= s; vec2 id = floor(q), f = abs(fract(q) - 0.5); float r = hs1(id + sd * 97.0 + l * 13.0), r2 = hs1(id * 1.3 + 41.0 + sd * 31.0), r3 = hs1(id + 7.7 + sd * 53.0), row = hs1(vec2(id.y + l * 5.0, sd * 50.0)), dens = mix(0.30 + 0.12 * fract(sd * 3.3), mix(0.16, 0.66, step(0.66, row)), off);
    float in_ = smoothstep(0.47, 0.30, f.x) * smoothstep(0.46, 0.26, f.y), lit = step(r, dens) * (0.18 + 1.25 * r2 * r2 * r2 + 0.30 * r2); float tone = fract(sd * 5.1); vec3 wm = mix(vec3(1.0, 0.54, 0.22), vec3(1.0, 0.74, 0.46), r3), cl = mix(vec3(1.0, 0.95, 0.88), vec3(0.70, 0.86, 1.0), r3); return mix(wm, cl, step(mix(0.80, 0.35, off * tone), fract(r3 * 7.0))) * lit * in_ * (1.0 + 0.22 * l); }
  vec3 farWin(vec2 w, vec2 fw, float sd, float H) { float off = step(0.45, fract(sd * 7.7)); vec2 u = mix(vec2(3.3, 3.1), vec2(2.7, 3.7), off), q = w / u, a = fw / u; float L = max(0.0, log2(max(a.x, a.y) * 2.1)), l0 = floor(L), k = smoothstep(0.2, 0.8, L - l0), y = w.y / max(H, 1.0); vec3 c = mix(winAt(q, l0, sd, off), winAt(q, l0 + 1.0, sd, off), k);
    c += vec3(1.0, 0.86, 0.66) * (1.0 - off) * step(0.86, hs1(vec2(floor(q.x / 7.0), sd * 9.0))) * smoothstep(0.35, 0.12, abs(fract(q.x) - 0.5)) * step(abs(mod(floor(q.x), 7.0) - 3.0), 0.5) * 0.30 * (1.0 - smoothstep(0.6, 1.5, a.x));      // (stairs lit all the way up, in houses with flats)
    return c * (0.80 + 0.35 * smoothstep(0.5, 0.0, y)) * smoothstep(1.0, 0.985, y); }
  float inShow() { float m = mod(uTime, 240.0); return smoothstep(0.0, 5.0, m) * smoothstep(48.0, 42.0, m); }
  float beat() { return pow(1.0 - fract(uTime * 0.9), 2.5); }
  float bar(float x, float half_, float fw) { float d = abs(fract(x) - 0.5); return mix(smoothstep(half_ + fw * 0.6, half_ - fw * 0.6, d), half_ * 2.0, smoothstep(0.35, 1.1, fw)); }
  // the great picture: k chooses among waves, rain of light, rings of fireworks, drifting lanterns
  vec3 picture(vec2 p, float H, float sd) { float T = uTime + sd * 60.0, k = mod(floor(T / 14.0), 4.0), y = p.y / H, m = fract(T / 14.0), io = smoothstep(0.0, 0.06, m) * smoothstep(1.0, 0.94, m); vec3 c;
    if (k < 0.5) { float a = sin(p.x * 0.09 + T * 1.1 + sin(y * 9.0 - T * 0.7) * 1.8) * 0.5 + 0.5; c = mix(huec(0.60 + y * 0.35 + T * 0.02), huec(0.92 + y * 0.3), a) * (0.25 + 0.75 * a); }
    else if (k < 1.5) { float x = floor(p.x / 3.1), r = hs1(vec2(x, 7.0)), f = fract(y * 1.6 + T * (0.18 + 0.22 * r) + r * 9.0); c = huec(0.52 + 0.12 * r) * pow(f, 7.0) * 1.7 + vec3(0.01, 0.03, 0.08); }
    else if (k < 2.5) { c = vec3(0.012, 0.008, 0.05); for (int i = 0; i < 4; i++) { float q = T * 0.45 + float(i) * 0.25, e = floor(q), f = fract(q); vec2 o = vec2((hs1(vec2(e, float(i))) - 0.5) * 34.0, H * (0.25 + 0.65 * hs1(vec2(e, float(i) + 9.0)))); vec2 d = p - o; float r = length(d), R = 34.0 * sqrt(f), ray = 0.55 + 0.45 * cos(atan(d.y, d.x) * 14.0); c += huec(hs1(vec2(e, float(i) + 3.0))) * smoothstep(3.6, 0.0, abs(r - R)) * ray * (1.0 - f) * 2.2; } }
    else { c = vec3(0.10, 0.006, 0.010); vec2 g = vec2(p.x / 15.0, p.y / 24.0 - T * 0.16); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 i = floor(g), f = fract(g) - 0.5; f.x += 0.12 * sin(T + hs1(i) * 6.0); float d = length(f * vec2(1.0, 1.25)); c += vec3(1.0, 0.16, 0.03) * smoothstep(0.30, 0.24, d) * step(0.4, hs1(i + 2.0)) + vec3(1.0, 0.6, 0.1) * smoothstep(0.12, 0.0, d) * step(0.4, hs1(i + 2.0)); }
    return c * io; }
  vec3 towerShow(float g, vec2 w, float H, float sd) { if (g < 0.5 || uNight < 0.05) return vec3(0.0); float y = clamp(w.y / H, 0.0, 1.0), S = inShow(), b = beat() * S, t = uTime; vec2 fw = max(fwidth(w), 1e-4); vec3 c = vec3(0.0);
    if (g < 1.5) { float x = w.x / 7.4, i = floor(x), l = bar(x, mix(0.009, 0.028, smoothstep(0.03, 0.35, fw.x)), fw.x / 7.4), run = pow(fract(y * 1.3 - t * (0.10 + 0.05 * sd) - i * 0.09), 5.0); c = huec(sd + 0.25 * y + t * 0.015 + S * 0.12 * i) * l * (0.35 + 2.4 * run + 1.6 * b) * 1.7; }
    else if (g < 2.5) { float k = smoothstep(0.80, 0.985, y); c = mix(vec3(1.0, 0.72, 0.40), huec(sd + t * 0.022), 0.55 + 0.45 * S) * k * (0.55 + 0.25 * sin(t * 0.8 + sd * 20.0) + 1.0 * b) + huec(sd + t * 0.022 + 0.1) * bar(w.y / (H * 0.04) , 0.05, fw.y / (H * 0.04)) * k * 1.6; }
    else if (g < 3.5) { float P = 14.2, l = bar(w.y / P, mix(0.006, 0.030, smoothstep(0.03, 0.35, fw.y)), fw.y / P), j = floor(w.y / P), f = pow(0.5 + 0.5 * sin(w.x * 0.11 + t * 0.9 * (hs1(vec2(j, sd)) > 0.5 ? 1.0 : -1.0) + j), 3.0); c = huec(sd + j * 0.035 * (1.0 + 2.0 * S) + t * 0.03) * l * (0.35 + 1.9 * f + 1.5 * b) * 1.8; }
    else if (g < 4.5) { vec2 q = w / vec2(1.55, 1.78), id = floor(q), f = abs(fract(q) - 0.5), a = fw / vec2(1.55, 1.78); float d = mix(smoothstep(0.46, 0.30, max(f.x, f.y)), 0.62, smoothstep(0.25, 0.8, max(a.x, a.y))); c = picture((id + 0.5) * vec2(1.55, 1.78), H, sd) * d * smoothstep(0.02, 0.06, y) * (1.0 + 0.6 * b); }
    else if (g < 5.5) { vec2 q = w / vec2(4.2, 7.1), id = floor(q), f = fract(q) - 0.5; float r = hs1(id + sd * 31.0), on = pow(max(0.0, sin(t * (0.8 + 1.7 * r) + r * 50.0)), 14.0 - 8.0 * S), a = max(fw.x / 4.2, fw.y / 7.1); c = mix(vec3(1.0, 0.86, 0.66), huec(r + t * 0.05), S * 0.8) * mix(smoothstep(0.11 + a * 0.5, 0.02, length(f * vec2(1.0, 1.7))), 0.02, smoothstep(0.5, 1.4, a)) * on * 5.0; }
    else if (g < 6.5) { float l = bar(w.y / 3.55, mix(0.014, 0.05, smoothstep(0.03, 0.3, fw.y)), fw.y / 3.55), wv = 0.5 + 0.5 * sin(y * 14.0 - t * 1.5); c = mix(vec3(0.62, 0.82, 1.0), huec(sd + 0.3 * y + t * 0.04), 0.35 + 0.65 * S) * l * (0.18 + 0.8 * wv * wv + 0.9 * b) * 0.95; }
    else { c = huec(sd + t * 0.018 + 0.18 * y) * (0.10 + 0.55 * exp(-w.y / (H * 0.35)) + 0.30 * smoothstep(0.7, 1.0, y)) * (0.75 + 0.25 * sin(t * 0.5 + sd * 9.0) + 0.6 * b); }
    return c * uNight; }`;
export const shared = (e) => {
  let t = {};
  for (let n of `uSunDir.uSunColor.uSkyColor.uHaze.uWallTex.uWallRect.uWallOn.uGold.uRose.uRoseD.uMistTex.uMistRect.uMistOn.uFogDensity.uDamp.uLandTex.uLandRect.uLandOn.uTime.uNoiseTex.uCloudWind.uCloudCover.uPhotoLight.uNight.uWet.uWetK.uFlash.uLow.uCityEnv.uEnvK.uShadowMap.uShadowMat.uShadowOn.uShadowTexel`.split(
    `.`,
  ))
    e[n] && (t[n] = e[n]);
  return t;
};
