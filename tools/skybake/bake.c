// Bakes the Canyon of Wonders' sky bodies: gas giants whose cloud bands are carried through a turbulent
// flow (jets, eddies, storms), moons with thousands of impact craters, a ringed world, the galaxy's glow.
// Each is drawn once, lit by the evening sun's true direction, as a premultiplied picture for the sky dome.
// gcc -O3 -march=native -ffast-math -fopenmp bake.c -o bake -lm && ./bake <outdir>
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static V v(float x, float y, float z) { V r = {x, y, z}; return r; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V nrm(V a) { float l = 1.f / sqrtf(dot(a, a) + 1e-20f); return v(a.x * l, a.y * l, a.z * l); }
static float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static float ss(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float h3(int x, int y, int z) { unsigned n = (unsigned)x * 374761393u + (unsigned)y * 668265263u + (unsigned)z * 2147483647u; n = (n ^ (n >> 13)) * 1274126177u; n ^= n >> 16; return (n & 0xffffff) / 16777215.f; }
static float n3(float x, float y, float z) {
  int i = floorf(x), j = floorf(y), k = floorf(z); float u = x - i, w = y - j, t = z - k; u = u * u * u * (u * (u * 6 - 15) + 10); w = w * w * w * (w * (w * 6 - 15) + 10); t = t * t * t * (t * (t * 6 - 15) + 10);
  #define L(a,b,f) ((a)+((b)-(a))*(f))
  return L(L(L(h3(i,j,k),h3(i+1,j,k),u),L(h3(i,j+1,k),h3(i+1,j+1,k),u),w),L(L(h3(i,j,k+1),h3(i+1,j,k+1),u),L(h3(i,j+1,k+1),h3(i+1,j+1,k+1),u),w),t);
}
static float fbm(V p, int o) { float a = .5f, s = 0, m = 0; for (int i = 0; i < o; i++) { s += a * n3(p.x, p.y, p.z); m += a; a *= .52f; p.x = p.x * 2.03f + 7.1f; p.y = p.y * 2.03f + 3.7f; p.z = p.z * 2.03f + 1.3f; } return s / m; }
static float rnd(unsigned *s) { *s = *s * 1664525u + 1013904223u; return ((*s >> 8) & 0xffffff) / 16777216.f; }
static void save(const char *dir, const char *name, float *im, int w, int h) { char p[512]; snprintf(p, 512, "%s/%s.f32", dir, name); FILE *f = fopen(p, "wb"); fwrite(im, 4, (size_t)w * h * 4, f); fclose(f); printf("%s %d %d\n", name, w, h); }

// ---------------- gas giant: cloud colour on a longitude-latitude grid, by following the flow back in time
#define GW 2048
#define GH 1024
typedef struct { float seed, jets, turb; int steps; float pal[8][3]; int np; float spot; } Giant;
static float *GU, *GV;
static void sampleUV(float x, float y, float *u, float *w) {
  x -= floorf(x / GW) * GW; y = cl(y, 0, GH - 1.001f); int i = (int)x, j = (int)y; float a = x - i, b = y - j; int i1 = (i + 1) % GW, q = j * GW, r = q + GW;
  *u = (GU[q + i] * (1 - a) + GU[q + i1] * a) * (1 - b) + (GU[r + i] * (1 - a) + GU[r + i1] * a) * b; *w = (GV[q + i] * (1 - a) + GV[q + i1] * a) * (1 - b) + (GV[r + i] * (1 - a) + GV[r + i1] * a) * b;
}
static float band(float la, float seed) { // brightness of the zones and belts by latitude, irregular widths
  float s = 0; s += .5f * sinf(la * 9.f + seed + 1.2f * sinf(la * 3.1f + seed)); s += .28f * sinf(la * 21.f + seed * 2.3f + sinf(la * 7.f)); s += .15f * sinf(la * 47.f + seed * 3.f); s += .5f * (n3(la * 30.f + 50.f, seed, 1) - .5f); return s; }
static void giantTex(Giant *g, float *out) {
  GU = malloc(4 * GW * GH); GV = malloc(4 * GW * GH); float *psi = malloc(4 * GW * GH);
  float sx[40], sy[40], sr[40], sp[40]; unsigned sd = (unsigned)(g->seed * 977); int ns = 26;
  for (int i = 0; i < ns; i++) { sx[i] = rnd(&sd) * GW; sy[i] = GH * (.2f + .6f * rnd(&sd)); sr[i] = 9 + 22 * rnd(&sd) * rnd(&sd); sp[i] = (rnd(&sd) < .5 ? -1 : 1) * (.6f + rnd(&sd)); }
  sx[0] = GW * .56f; sy[0] = GH * .635f; sr[0] = 62 * g->spot; sp[0] = 2.2f;
  #pragma omp parallel for
  for (int j = 0; j < GH; j++) for (int i = 0; i < GW; i++) {
    float lo = i * 6.2831853f / GW, la = (j / (float)GH - .5f) * 3.14159f, c = cosf(la); V p = v(cosf(lo) * c, sinf(la), sinf(lo) * c);
    float s = 0; V q = v(p.x * 9 + g->seed, p.y * 20, p.z * 9); s += (n3(q.x, q.y, q.z) - .5f) * 26; q = v(p.x * 21, p.y * 40 + g->seed, p.z * 21); s += (n3(q.x, q.y, q.z) - .5f) * 11; q = v(p.x * 48 + 5, p.y * 80, p.z * 48 + g->seed); s += (n3(q.x, q.y, q.z) - .5f) * 4.2f;
    s *= g->turb * (.45f + .9f * fabsf(cosf(la * 9.f + g->seed)));
    for (int k = 0; k < ns; k++) { if (sr[k] < 1) continue; float dx = i - sx[k]; if (dx > GW / 2) dx -= GW; if (dx < -GW / 2) dx += GW; dx /= 1.9f; float dy = j - sy[k], d2 = (dx * dx + dy * dy) / (sr[k] * sr[k]); if (d2 < 9) s += sp[k] * sr[k] * .55f * expf(-d2 * 1.1f); }
    psi[j * GW + i] = s;
  }
  #pragma omp parallel for
  for (int j = 0; j < GH; j++) { int a = j ? j - 1 : 0, b = j < GH - 1 ? j + 1 : j; float la = (j / (float)GH - .5f) * 3.14159f, jet = g->jets * (sinf(la * 17.f + g->seed) + .5f * sinf(la * 33.f + 1.f)) * cosf(la);
    for (int i = 0; i < GW; i++) { GU[j * GW + i] = (psi[b * GW + i] - psi[a * GW + i]) * .5f + jet; GV[j * GW + i] = -(psi[j * GW + (i + 1) % GW] - psi[j * GW + (i + GW - 1) % GW]) * .5f; } }
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < GH; j++) for (int i = 0; i < GW; i++) {
    float x = i, y = j, u, w; for (int s = 0; s < g->steps; s++) { sampleUV(x, y, &u, &w); float mx = x - u * .5f, my = y - w * .5f; sampleUV(mx, my, &u, &w); x -= u; y -= w; }
    float lo = x * 6.2831853f / GW, la = (y / GH - .5f) * 3.14159f, c = cosf(la); V p = v(cosf(lo) * c, sinf(la), sinf(lo) * c);
    float b = band(la, g->seed) + (fbm(v(p.x * 14, p.y * 60, p.z * 14), 4) - .5f) * .9f, t = cl(.5f + b * .42f, 0, .9999f) * (g->np - 1);
    float lo0 = i * 6.2831853f / GW, la0 = (j / (float)GH - .5f) * 3.14159f, c0 = cosf(la0); float fine = .9f + .2f * fbm(v(cosf(lo0) * c0 * 60, sinf(la0) * 150, sinf(lo0) * c0 * 60), 4);
    int k = (int)t; float f = t - k; f = f * f * (3 - 2 * f); float dim = 1 - .28f * ss(.75f, 1.4f, fabsf(la0));
    float dx = i - sx[0], dy = j - sy[0]; dx /= 1.9f; float d = sqrtf(dx * dx + dy * dy) / (sr[0] + .01f), spot = g->spot > .1f ? 1 - ss(.55f, 1.0f, d + (fbm(v(x * .05f, y * .05f, 3), 3) - .5f) * .3f) : 0;
    for (int q = 0; q < 3; q++) { float col = mixf(g->pal[k][q], g->pal[k + 1 < g->np ? k + 1 : k][q], f) * fine * dim; float sc[3] = {.78f, .36f, .2f}; col = mixf(col, sc[q] * (.8f + .4f * fbm(v(x * .04f, y * .1f, 9), 4)), spot * .8f); out[(j * GW + i) * 3 + q] = col; }
  }
  free(GU); free(GV); free(psi);
}
static void eq(float *t, V p, float *c) { float lo = atan2f(p.z, p.x) / 6.2831853f, la = asinf(cl(p.y, -1, 1)) / 3.14159f + .5f; lo -= floorf(lo); float x = lo * GW, y = cl(la * GH, 0, GH - 1.01f); int i = (int)x % GW, j = (int)y, i1 = (i + 1) % GW; float a = x - floorf(x), b = y - j;
  for (int q = 0; q < 3; q++) c[q] = (t[(j * GW + i) * 3 + q] * (1 - a) + t[(j * GW + i1) * 3 + q] * a) * (1 - b) + (t[((j + 1) * GW + i) * 3 + q] * (1 - a) + t[((j + 1) * GW + i1) * 3 + q] * a) * b; }
static float ringD(float r) { // ring opacity by radius (planet radii): broad rings, a gap, hundreds of ringlets
  if (r < 1.24f || r > 2.32f) return 0; float d = ss(1.24f, 1.32f, r) * .25f + ss(1.5f, 1.56f, r) * .7f; d *= 1 - .93f * (ss(1.945f, 1.955f, r) - ss(2.015f, 2.03f, r)); d *= 1 - .8f * (ss(2.215f, 2.22f, r) - ss(2.23f, 2.236f, r)); if (r > 2.03f) d *= .72f;
  d *= .62f + .55f * n3(r * 60, 3, 1) + .35f * (n3(r * 260, 8, 2) - .5f) + .25f * (n3(r * 900, 1, 5) - .5f); return cl(d, 0, .97f) * (1 - ss(2.28f, 2.32f, r)); }
// size x size picture; scale = half-width in planet radii
static void giantPic(const char *dir, const char *name, Giant *g, int N, float scale, V Ld, float tilt, float roll, int rings, float air[3]) {
  float *t = malloc(4 * 3 * GW * GH); giantTex(g, t); float *im = calloc(4, (size_t)N * N * 4); Ld = nrm(Ld);
  // the planet's axis: rolled in the picture plane, tilted toward us
  V ax = v(sinf(roll) * cosf(tilt), cosf(roll) * cosf(tilt), sinf(tilt)), ex = nrm(v(cosf(roll), -sinf(roll), 0)), ez = v(ex.y * ax.z - ex.z * ax.y, ex.z * ax.x - ex.x * ax.z, ex.x * ax.y - ex.y * ax.x); float ob = rings ? .92f : .95f;
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    float X = (2 * (i + .5f) / N - 1) * scale, Y = (1 - 2 * (j + .5f) / N) * scale; float c[3] = {0, 0, 0}, A = 0;
    // sphere flattened along its axis: solve |M(o + s d)| = 1 with view direction d = (0,0,-1)
    V o = v(X, Y, 0); V a = v(dot(o, ex), dot(o, ax) / ob, dot(o, ez)), d = v(-ex.z, -ax.z / ob, -ez.z); float qa = dot(d, d), qb = dot(a, d), qc = dot(a, a) - 1, D = qb * qb - qa * qc; float zs = -9;
    float edge = sqrtf(cl(dot(a, a) - qb * qb / qa, 0, 100));
    if (D > 0) {
      float s = (-qb - sqrtf(D)) / qa; V q = v(a.x + d.x * s, a.y + d.y * s, a.z + d.z * s); zs = -s; // z toward us
      V n = v(ex.x * q.x + ax.x * q.y / ob + ez.x * q.z, ex.y * q.x + ax.y * q.y / ob + ez.y * q.z, ex.z * q.x + ax.z * q.y / ob + ez.z * q.z); n = nrm(n);
      float mu = cl(n.z, 0, 1), m0 = dot(n, Ld); eq(t, nrm(q), c);
      float lit = powf(cl((m0 + .06f) / 1.06f, 0, 1), .85f), limb = .35f + .65f * powf(mu, .5f), red = 1 - ss(-.05f, .35f, m0);
      float shad = 1; if (rings) { V P = v(X, Y, zs); float lp = dot(Ld, ax); if (fabsf(lp) > 1e-3f) { float u = -dot(P, ax) / lp; if (u > 0) { V h = v(P.x + Ld.x * u, P.y + Ld.y * u, P.z + Ld.z * u); shad = 1 - .82f * ringD(sqrtf(dot(h, h))); } } }
      for (int k = 0; k < 3; k++) { float w = lit * limb * shad * (k == 0 ? 1 : k == 1 ? 1 - .25f * red : 1 - .45f * red); c[k] = c[k] * w + air[k] * (.55f * powf(1 - mu, 3.f)) * cl(m0 + .25f, 0, 1) + .006f; }
      A = 1;
    }
    float px = 2 * scale / N; float cov = 1 - ss(1 - px, 1 + px * .5f, edge); for (int k = 0; k < 3; k++) c[k] *= cov; A *= cov;
    if (edge > 1) { V n = nrm(v(X, Y, 0)); float gl = expf(-(edge - 1) * 34) * cl(dot(n, Ld) + .35f, 0, 1) * .45f; for (int k = 0; k < 3; k++) c[k] += air[k] * gl; }
    if (rings) { // the ring plane
      float dz = -ax.z, u = fabsf(dz) > 1e-4f ? -dot(v(X, Y, 0), ax) / dz : 0; V P = v(X, Y, -u); float r = sqrtf(dot(P, P)), op = ringD(r);
      if (op > 0 && !(P.z < zs && A > .5f)) {
        float sh = 1, al = dot(P, Ld); if (al < 0) { V h = v(P.x - Ld.x * al, P.y - Ld.y * al, P.z - Ld.z * al); sh = ss(.93f, 1.0f, sqrtf(dot(h, h))); }
        float br = (.95f * n3(r * 34, 5, 5) + .5f) * (.12f + .9f * sh) * .8f; float rc[3] = {.93f, .84f, .7f}; float warm = n3(r * 9, 2, 2);
        for (int k = 0; k < 3; k++) c[k] = c[k] * (1 - op) + rc[k] * (k == 2 ? .85f + .25f * warm : 1) * br * op; A = A + (1 - A) * op;
      }
    }
    float *o4 = im + (j * N + i) * 4; for (int k = 0; k < 3; k++) o4[k] = c[k]; o4[3] = A;
  }
  save(dir, name, im, N, N); free(t); free(im);
}

// ---------------- moon: craters stamped into a height field, then lit
typedef struct { unsigned seed; int nc; float maria, ice, rough; float a[3], b[3], ray; } Moon;
static void moonPic(const char *dir, const char *name, Moon *m, int N, V Ld) {
  float *H = calloc(4, N * N), *R = calloc(4, N * N), *im = calloc(4, N * N * 4); Ld = nrm(Ld); float s = m->seed * .37f; float half = N / 2.f, rad = half * .985f; unsigned sd = m->seed;
  #define SPH float x = (i + .5f - half) / rad, y = (half - j - .5f) / rad, r2 = x * x + y * y; if (r2 >= 1) continue; V p = v(x, y, sqrtf(1 - r2));
  #pragma omp parallel for
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { SPH; H[j * N + i] = (fbm(v(p.x * 3 + s, p.y * 3, p.z * 3), 8) - .5f) * .05f * m->rough + (fbm(v(p.x * 24 + s, p.y * 24, p.z * 24), 5) - .5f) * .007f * m->rough; }
  for (int k = 0; k < m->nc; k++) {
    float z = rnd(&sd), a = rnd(&sd) * 6.28318f, u = rnd(&sd); float q = sqrtf(1 - z * z); V c = v(cosf(a) * q, sinf(a) * q, z); float cr = .0042f * powf(u + 1e-4f, -.62f); if (cr > .17f) cr = .17f; if (cr < 2.f / N) continue;
    float fresh = rnd(&sd), depth = cr * (cr > .06f ? .085f : .17f) * (.35f + .65f * fresh), ext = cr * 2.3f; int cx = half + c.x * rad, cy = half - c.y * rad, e = ext * rad + 2; int rays = m->ray > 0 && fresh > .965f && cr > .012f; if (rays) e = cr * 13 * rad;
    for (int j = cy - e < 0 ? 0 : cy - e; j <= cy + e && j < N; j++) for (int i = cx - e < 0 ? 0 : cx - e; i <= cx + e && i < N; i++) {
      SPH; V dv = v(p.x - c.x, p.y - c.y, p.z - c.z); float ds = sqrtf(dot(dv, dv)); float an = atan2f(p.y - c.y, p.x - c.x), t = ds / (cr * (1 + .09f * sinf(an * 3 + k) + .05f * sinf(an * 7 + k * 2)));
      if (rays && t > .9f && t < 13) { float st = powf(n3(cosf(an) * 7 + k, sinf(an) * 7, 2), 3.f) * 5; R[j * N + i] += st * expf(-t * .3f) * m->ray; }
      if (t > 2.3f) continue; float h;
      if (cr > .05f) h = t < 1 ? -depth * (1 - ss(.72f, 1.f, t)) + .35f * depth * expf(-t * t * 60) + depth * .4f * ss(.8f, 1.f, t) : depth * .4f * expf(-(t - 1) * 4.2f);
      else h = t < 1 ? depth * (1.35f * t * t - 1) : depth * .35f * expf(-(t - 1) * 4.5f);
      float *hh = &H[j * N + i]; if (t < .95f) *hh = *hh * (.35f + .65f * ss(.5f, .95f, t)) + h; else *hh += h; if (t < 1) R[j * N + i] += (fresh > .8f ? .12f : 0) * (1 - t);
    }
  }
  #pragma omp parallel for
  for (int j = 1; j < N - 1; j++) for (int i = 1; i < N - 1; i++) {
    float *o = im + (j * N + i) * 4; float ex = (i + .5f - half) / rad, ey = (half - j - .5f) / rad, er = sqrtf(ex * ex + ey * ey); float cov = 1 - ss(1 - 1.6f / rad, 1.f, er); if (cov <= 0) continue; float kk = er > .997f ? .997f / er : 1; V p = v(ex * kk, ey * kk, 0); p.z = sqrtf(1 - p.x * p.x - p.y * p.y);
    float gx = (H[j * N + i + 1] - H[j * N + i - 1]) * rad * .5f, gy = (H[(j - 1) * N + i] - H[(j + 1) * N + i]) * rad * .5f; float fo = ss(0, .25f, p.z); gx *= fo; gy *= fo; float gd = gx * p.x + gy * p.y; V n = nrm(v(p.x - (gx - gd * p.x), p.y - (gy - gd * p.y), p.z + gd * p.z));
    float mar = ss(.5f, .6f, fbm(v(p.x * 1.7f + s, p.y * 1.7f + 4, p.z * 1.7f), 6)) * m->maria, t = fbm(v(p.x * 9 + s, p.y * 9, p.z * 9), 6), ic = 0;
    if (m->ice > 0) { for (int k = 0; k < 5; k++) { V w = v(p.x * (1.6f + k) + s + k * 9, p.y * (1.6f + k), p.z * (1.6f + k)); float f = fbm(w, 5); ic += (1 - ss(0, .014f + .004f * k, fabsf(f - .5f))) * (.75f - .1f * k); } ic = cl(ic, 0, 1) * m->ice; }
    float m0 = dot(n, Ld), g0 = dot(p, Ld), ls = m0 > 0 ? m0 / (m0 + cl(p.z, .08f, 1) + .0f) * 1.5f : 0; ls *= ss(-.02f, .05f, g0); // Lommel-Seeliger: flat, bright to the limb, like the real Moon
    for (int k = 0; k < 3; k++) { float al = mixf(m->b[k], m->a[k], cl(.25f + t * 1.0f, 0, 1)) * (1 - .5f * mar) + R[j * N + i] * .35f; if (ic > 0) { float ck[3] = {.5f, .3f, .2f}; al = mixf(al, ck[k], ic * .6f); } o[k] = cl(al * (ls + .012f) * cov, 0, 4); } o[3] = cov;
  }
  save(dir, name, im, N, N); free(H); free(R); free(im);
}

static V sunFor(float az, float el) { // the evening sun (bearing 250, 9 below the horizon) as seen in a body's picture: right, up, toward us
  float d = 3.14159265f / 180, sa = 250 * d, se = -9 * d; V S = v(sinf(sa) * cosf(se), sinf(se), -cosf(sa) * cosf(se)), D = v(sinf(az * d) * cosf(el * d), sinf(el * d), -cosf(az * d) * cosf(el * d));
  V U = nrm(v(-D.z, 0, D.x)), W = v(U.y * D.z - U.z * D.y, U.z * D.x - U.x * D.z, U.x * D.y - U.y * D.x); return v(dot(S, U), dot(S, W), -dot(S, D)); }
int main(int c, char **a) {
  const char *d = a[1];
  Giant g1 = {3.1f, 1.5f, .62f, 190, {{.36f,.2f,.13f},{.6f,.36f,.22f},{.78f,.55f,.36f},{.9f,.76f,.58f},{.96f,.88f,.74f},{.84f,.66f,.48f}}, 6, 1};
  Giant g2 = {7.7f, 1.1f, .3f, 130, {{.6f,.48f,.32f},{.76f,.64f,.45f},{.88f,.78f,.58f},{.93f,.86f,.68f},{.8f,.7f,.52f}}, 5, 0};
  Giant g3 = {12.4f, .9f, .42f, 150, {{.05f,.14f,.34f},{.1f,.27f,.52f},{.2f,.44f,.68f},{.42f,.66f,.8f},{.7f,.85f,.9f}}, 5, .55f};
  float w1[3] = {.95f, .7f, .5f}, w2[3] = {.9f, .8f, .6f}, w3[3] = {.35f, .65f, 1.f};
  giantPic(d, "giant", &g1, 2048, 1.12f, sunFor(66, 17), .12f, -.32f, 0, w1);
  giantPic(d, "ringed", &g2, 2048, 2.4f, sunFor(322, 14), .3f, -.38f, 1, w2);
  giantPic(d, "blue", &g3, 1536, 1.12f, sunFor(184, 13), .2f, .5f, 0, w3);
  Moon m1 = {101, 5200, .8f, 0, 1, {.86f,.86f,.88f}, {.42f,.42f,.45f}, .5f}, m2 = {57, 900, 0, 1, .35f, {.95f,.93f,.88f}, {.66f,.68f,.72f}, .2f}, m3 = {23, 3600, .5f, 0, 1.3f, {.85f,.5f,.34f}, {.4f,.2f,.14f}, .3f}, m4 = {311, 6200, .3f, 0, 1, {.9f,.82f,.68f}, {.5f,.44f,.37f}, .6f};
  moonPic(d, "moon1", &m1, 1024, sunFor(96, 12)); moonPic(d, "moon2", &m2, 1024, sunFor(8, 13)); moonPic(d, "moon3", &m3, 1024, sunFor(226, 15)); moonPic(d, "moon4", &m4, 1024, sunFor(280, 12));
  // the galaxy: a tilted river of light with dust lanes, on a bearing-height map of the whole upper sky (azimuth across, sine of height up)
  int W = 2048, HH = 512; float *im = calloc(4, W * HH * 4);
  #pragma omp parallel for
  for (int j = 0; j < HH; j++) for (int i = 0; i < W; i++) { float az = i * 6.2831853f / W, sy = 1 - (j + .5f) / HH, cy = sqrtf(1 - sy * sy); V p = v(sinf(az) * cy, sy, -cosf(az) * cy), P = nrm(v(.5f, .62f, .6f)); V ce = nrm(v(.75f, .1f, -.7f));
    float la = dot(p, P) + (fbm(v(p.x * 3, p.y * 3, p.z * 3), 4) - .5f) * .14f, co = .5f + .5f * dot(p, ce); float wd = .1f + .13f * powf(co, 3); float b = expf(-la * la / (wd * wd)) * (.25f + 1.1f * powf(co, 3)); float cl1 = fbm(v(p.x * 7 + 3, p.y * 7, p.z * 7), 7), du = ss(.42f, .64f, fbm(v(p.x * 5 + 9, p.y * 5, p.z * 5), 7)) * expf(-la * la / (wd * wd * .3f)); b *= .35f + 1.3f * cl1 * cl1 * 1.6f; b *= 1 - .85f * du;
    float neb = ss(.62f, .8f, fbm(v(p.x * 6 + 31, p.y * 6, p.z * 6), 6)) * expf(-la * la / (wd * wd)); float *o = im + (j * W + i) * 4; o[0] = b * (.95f - .1f * co) + neb * .5f; o[1] = b * (.82f) + neb * .12f; o[2] = b * (1.02f - .25f * co) + neb * .3f; o[3] = 1; }
  save(d, "galaxy", im, W, HH); return 0;
}
