// photos -> BC1 blocks with all smaller copies, as src/texcomp-worker.js does it in the browser (there it would take a minute for the city's large sheets)
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
static inline int to565(const float *c) { int r = (int)(c[0] * 31.f / 255.f + .5f), g = (int)(c[1] * 63.f / 255.f + .5f), b = (int)(c[2] * 31.f / 255.f + .5f); r = r < 0 ? 0 : r > 31 ? 31 : r; g = g < 0 ? 0 : g > 63 ? 63 : g; b = b < 0 ? 0 : b > 31 ? 31 : b; return r << 11 | g << 5 | b; }
static inline void un565(int v, float *c) { int r = v >> 11, g = v >> 5 & 63, b = v & 31; c[0] = (r << 3 | r >> 2); c[1] = (g << 2 | g >> 4); c[2] = (b << 3 | b >> 2); }
static float fit(const float p[16][3], int c0, int c1, uint32_t *bits) {
  float a[3], b[3], q[4][3], e = 0; un565(c0, a); un565(c1, b); for (int k = 0; k < 3; k++) { q[0][k] = a[k]; q[1][k] = b[k]; q[2][k] = (2 * a[k] + b[k]) / 3; q[3][k] = (a[k] + 2 * b[k]) / 3; } *bits = 0;
  for (int i = 0; i < 16; i++) { float m = 1e9; int w = 0; for (int j = 0; j < 4; j++) { float x = p[i][0] - q[j][0], y = p[i][1] - q[j][1], z = p[i][2] - q[j][2], d = x * x * .9f + y * y * 1.6f + z * z * .5f; if (d < m) { m = d; w = j; } } e += m; *bits |= (uint32_t)w << (2 * i); } return e;
}
static void block(const float p[16][3], uint8_t *o) {
  float m[3] = {0}, c[6] = {0}; for (int i = 0; i < 16; i++) for (int k = 0; k < 3; k++) m[k] += p[i][k] / 16; for (int i = 0; i < 16; i++) { float r = p[i][0] - m[0], g = p[i][1] - m[1], b = p[i][2] - m[2]; c[0] += r * r; c[1] += r * g; c[2] += r * b; c[3] += g * g; c[4] += g * b; c[5] += b * b; }
  float v[3] = {.9f, 1, .7f}; for (int t = 0; t < 6; t++) { float x = c[0] * v[0] + c[1] * v[1] + c[2] * v[2], y = c[1] * v[0] + c[3] * v[1] + c[4] * v[2], z = c[2] * v[0] + c[4] * v[1] + c[5] * v[2], l = fmaxf(fabsf(x), fmaxf(fabsf(y), fabsf(z))); if (l < 1e-6f) break; v[0] = x / l; v[1] = y / l; v[2] = z / l; }
  float l = sqrtf(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); for (int k = 0; k < 3; k++) v[k] /= l; float lo = 1e9, hi = -1e9; for (int i = 0; i < 16; i++) { float t = (p[i][0] - m[0]) * v[0] + (p[i][1] - m[1]) * v[1] + (p[i][2] - m[2]) * v[2]; lo = fminf(lo, t); hi = fmaxf(hi, t); }
  int b0 = 0, b1 = 0; uint32_t bb = 0; float be = 1e18; for (int s = 0; s < 3; s++) { float in = (hi - lo) * s / 24.f, A[3], B[3]; for (int k = 0; k < 3; k++) { A[k] = m[k] + v[k] * (hi - in); B[k] = m[k] + v[k] * (lo + in); } int c0 = to565(A), c1 = to565(B); if (c0 < c1) { int t = c0; c0 = c1; c1 = t; } uint32_t bits; float e = fit(p, c0, c1, &bits); if (c0 == c1) bits = 0; if (e < be) { be = e; b0 = c0; b1 = c1; bb = bits; } }
  o[0] = b0; o[1] = b0 >> 8; o[2] = b1; o[3] = b1 >> 8; memcpy(o + 4, &bb, 4);
}
// rgb: w x h x 3; returns bytes written
int bc1(const uint8_t *rgb, int w, int h, uint8_t *out) {
  uint8_t *o = out, *cur = malloc(w * h * 3); memcpy(cur, rgb, w * h * 3);
  for (;;) {
    for (int y = 0; y < (h + 3) / 4; y++) for (int x = 0; x < (w + 3) / 4; x++, o += 8) { float p[16][3]; for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { int X = x * 4 + i, Y = y * 4 + j; X = X < w ? X : w - 1; Y = Y < h ? Y : h - 1; for (int k = 0; k < 3; k++) p[j * 4 + i][k] = cur[(Y * w + X) * 3 + k]; } block(p, o); }
    if (w == 1 && h == 1) break; int W = w > 1 ? w / 2 : 1, H = h > 1 ? h / 2 : 1; for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) for (int k = 0; k < 3; k++) { int x0 = x * 2 < w ? x * 2 : w - 1, x1 = x0 + 1 < w ? x0 + 1 : x0, y0 = y * 2 < h ? y * 2 : h - 1, y1 = y0 + 1 < h ? y0 + 1 : y0; cur[(y * W + x) * 3 + k] = (cur[(y0 * w + x0) * 3 + k] + cur[(y0 * w + x1) * 3 + k] + cur[(y1 * w + x0) * 3 + k] + cur[(y1 * w + x1) * 3 + k] + 2) >> 2; } w = W; h = H;
  } free(cur); return o - out;
}
