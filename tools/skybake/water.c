// Tileable water textures (1024 x 1024 x 3): water.raw = foam lace, wave slope x, wave slope y;
// fall.raw = falling water: fine comet-shaped strands, big torn sheets, spray. gcc -O3 -march=native -ffast-math -fopenmp water.c -o water -lm
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define N 1024
static float ss(float a, float b, float x) { float t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
static float rnd(unsigned *s) { *s = *s * 1664525u + 1013904223u; return ((*s >> 8) & 0xffffff) / 16777216.f; }
static float hh(int x, int y, int s) { unsigned n = (unsigned)x * 374761393u + (unsigned)y * 668265263u + s * 974634777u; n = (n ^ (n >> 13)) * 1274126177u; n ^= n >> 16; return (n & 0xffffff) / 16777215.f; }
static int md(int a, int p) { a %= p; return a < 0 ? a + p : a; }
static float vn(float x, float y, int px, int py, int s) { int i = floorf(x), j = floorf(y); float u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); float a = hh(md(i, px), md(j, py), s), b = hh(md(i + 1, px), md(j, py), s), c = hh(md(i, px), md(j + 1, py), s), d = hh(md(i + 1, px), md(j + 1, py), s); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; }
static float fb(float x, float y, int px, int py, int o, int s) { float a = .5f, r = 0, m = 0; for (int i = 0; i < o; i++) { r += a * vn(x, y, px, py, s + i); m += a; a *= .55f; x *= 2; y *= 2; px *= 2; py *= 2; } return r / m; }
static float cellEdge(float x, float y, int p, int s) { int i = floorf(x), j = floorf(y); float f1 = 9, f2 = 9; for (int b = -1; b < 2; b++) for (int a = -1; a < 2; a++) { float cx = i + a + hh(md(i + a, p), md(j + b, p), s), cy = j + b + hh(md(i + a, p), md(j + b, p), s + 91), d = hypotf(cx - x, cy - y); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; } return f2 - f1; }
static unsigned char U(float v) { v = v * 255 + .5f; return v < 0 ? 0 : v > 255 ? 255 : v; }
int main(int c, char **av) {
  unsigned char *o = malloc(N * N * 3); float *h = calloc(4, N * N), *foam = malloc(4 * N * N);
  #pragma omp parallel for
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    float u = i / (float)N, v = j / (float)N, wx = (fb(u * 6, v * 6, 6, 6, 5, 1) - .5f) * .16f, wy = (fb(u * 6, v * 6, 6, 6, 5, 11) - .5f) * .16f, x = u + wx, y = v + wy;
    float e1 = cellEdge(x * 11, y * 11, 11, 3), e2 = cellEdge(x * 26 + wx * 20, y * 26 + wy * 20, 26, 5), e3 = cellEdge(x * 61, y * 61, 61, 7), dens = fb(u * 5, v * 5, 5, 5, 5, 21);
    float l = .62f * (1 - ss(0, .34f, e1)) + .5f * (1 - ss(0, .36f, e2)) * (.4f + dens) + .3f * (1 - ss(0, .5f, e3)); l = l * (.35f + 1.1f * dens) + .5f * (dens - .5f) + .12f * (fb(u * 120, v * 120, 120, 120, 3, 40) - .5f);
    foam[j * N + i] = l;
  }
  unsigned s = 5; int K = 150; float *kx = malloc(4 * K), *ky = malloc(4 * K), *am = malloc(4 * K), *ph = malloc(4 * K);
  for (int k = 0; k < K; k++) { float m = 3 * powf(30.f, rnd(&s)), a = rnd(&s) * 6.2831853f; kx[k] = roundf(cosf(a) * m); ky[k] = roundf(sinf(a) * m); float r = hypotf(kx[k], ky[k]) + .01f; am[k] = powf(r, -1.35f) * (.5f + rnd(&s)); ph[k] = rnd(&s) * 6.28f; }
  #pragma omp parallel for
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { float t = 0; for (int k = 0; k < K; k++) t += am[k] * (1 - fabsf(sinf(3.14159265f * (kx[k] * i + ky[k] * j) / N + ph[k]))); h[j * N + i] = t; }   // |sin|: sharp crests, round troughs
  double q = 0; for (int i = 0; i < N * N; i++) { float g = h[(i & ~(N - 1)) | ((i + 1) & (N - 1))] - h[i]; q += g * g; } float rs = sqrt(q / (N * N)), lo = 9, hi = -9; float *srt = malloc(4 * N * N); for (int i = 0; i < N * N; i++) { if (foam[i] < lo) lo = foam[i]; if (foam[i] > hi) hi = foam[i]; }
  // equalise the foam so a threshold t covers exactly (1 - t) of the water
  int hist[4096] = {0}; for (int i = 0; i < N * N; i++) hist[(int)((foam[i] - lo) / (hi - lo) * 4095)]++; float cdf[4096]; double ac = 0; for (int i = 0; i < 4096; i++) { ac += hist[i]; cdf[i] = ac / (N * N); }
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { unsigned char *p = o + (j * N + i) * 3; p[0] = U(cdf[(int)((foam[j * N + i] - lo) / (hi - lo) * 4095)]); float gx = h[j * N + ((i + 1) & 1023)] - h[j * N + ((i + 1023) & 1023)], gy = h[((j + 1) & 1023) * N + i] - h[((j + 1023) & 1023) * N + i]; p[1] = U(.5f + gx / rs * .5f * .16f); p[2] = U(.5f + gy / rs * .5f * .16f); }
  char pth[512]; snprintf(pth, 512, "%s/water.raw", av[1]); FILE *f = fopen(pth, "wb"); fwrite(o, 1, N * N * 3, f); fclose(f);
  // ---- falling water: x across, y = falling time (down = later). Clumps race ahead and trail torn tails
  float *A = calloc(4, N * N), *B = calloc(4, N * N);
  for (int pass = 0; pass < 2; pass++) { float *T = pass ? B : A; int n = pass ? 520 : 15000; s = 77 + pass;
    for (int k = 0; k < n; k++) { float cx = rnd(&s) * N, cy = rnd(&s) * N, z = powf(rnd(&s), 2.2f), w = pass ? 10 + 34 * z : 1.0f + 5.5f * z, L = pass ? 110 + 380 * rnd(&s) : 30 + 260 * rnd(&s) * (.4f + z), I = (pass ? .5f : .34f) * (.3f + .7f * rnd(&s)), bend = (rnd(&s) - .5f) * w * 2.5f; int sd = k * 13 + pass;
      for (int yy = -(int)L; yy <= (int)(w * .9f); yy++) { float t = yy < 0 ? -yy / L : 0, wd = w * (yy < 0 ? (1 - .72f * powf(t, .7f)) * (.75f + .5f * vn(yy * .06f, k, 9999, 9999, sd)) : sqrtf(fmaxf(0, 1 - yy * yy / (w * w * .81f)))), am2 = I * (yy < 0 ? powf(1 - t, 1.3f) : 1), mx = cx + bend * t + (vn(yy * .03f, k + .5f, 9999, 9999, sd + 5) - .5f) * w * 1.4f;
        for (int xx = -(int)wd - 1; xx <= wd + 1; xx++) { float e = fabsf(xx) / (wd + .4f); if (e >= 1) continue; float g = (1 - e * e); if (pass) g *= .55f + .9f * vn((mx + xx) * .11f, (cy + yy) * .025f, 9999, 9999, 7); T[md((int)(cy + yy), N) * N + md((int)(mx + xx), N)] += am2 * g; } } } }
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { unsigned char *p = o + (j * N + i) * 3; p[0] = U(1 - expf(-A[j * N + i] * 1.15f)); p[1] = U(1 - expf(-B[j * N + i] * .9f)); p[2] = U((fb(i * 14.f / N, j * 5.f / N, 14, 5, 6, 60) - .2f) * 1.6f); }
  snprintf(pth, 512, "%s/fall.raw", av[1]); f = fopen(pth, "wb"); fwrite(o, 1, N * N * 3, f); fclose(f); return 0;
}
