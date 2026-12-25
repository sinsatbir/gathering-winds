// orthographic z-buffer for the plant pictures: gcc -O3 -march=native -ffast-math -shared -fPIC ras.c -o ras.so -lm
// buf per pixel: depth, r,g,b, nx,ny,nz (view space, facing the viewer), count of layers behind it
#include <math.h>
#include <stdint.h>
typedef struct { const uint8_t *px; int w, h; } Tex;           // RGBA
void raster(const float *P, const float *N, const float *UV, const uint32_t *I, long nt, const uint8_t *px, int tw, int th, const float *M /*3x3 rows: right, up, toward viewer*/,
  float cx, float cy, float cz, float sx, float sy, int W, int H, float *buf, float cut, const float *tint) {
  for (long t = 0; t < nt; t++) {
    float X[3], Y[3], Z[3]; const uint32_t *id = I + t * 3;
    for (int k = 0; k < 3; k++) { const float *p = P + id[k] * 3; float a = p[0] - cx, b = p[1] - cy, c = p[2] - cz; X[k] = (M[0] * a + M[1] * b + M[2] * c) * sx + W * .5f; Y[k] = H * .5f - (M[3] * a + M[4] * b + M[5] * c) * sy; Z[k] = M[6] * a + M[7] * b + M[8] * c; }
    float x0 = fminf(X[0], fminf(X[1], X[2])), x1 = fmaxf(X[0], fmaxf(X[1], X[2])), y0 = fminf(Y[0], fminf(Y[1], Y[2])), y1 = fmaxf(Y[0], fmaxf(Y[1], Y[2]));
    int i0 = (int)ceilf(x0 - .5f), i1 = (int)floorf(x1 - .5f), j0 = (int)ceilf(y0 - .5f), j1 = (int)floorf(y1 - .5f);
    if (i0 < 0) i0 = 0; if (j0 < 0) j0 = 0; if (i1 >= W) i1 = W - 1; if (j1 >= H) j1 = H - 1; if (i0 > i1 || j0 > j1) continue;
    float D = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (fabsf(D) < 1e-9f) continue; float iD = 1 / D;
    for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) {
      float x = i + .5f - X[0], y = j + .5f - Y[0], b = (x * (Y[2] - Y[0]) - y * (X[2] - X[0])) * iD, c = (y * (X[1] - X[0]) - x * (Y[1] - Y[0])) * iD, a = 1 - b - c; if (a < 0 || b < 0 || c < 0) continue;
      float z = a * Z[0] + b * Z[1] + c * Z[2]; float *q = buf + ((long)j * W + i) * 8; 
      const float *u0 = UV + id[0] * 2, *u1 = UV + id[1] * 2, *u2 = UV + id[2] * 2; float u = a * u0[0] + b * u1[0] + c * u2[0], v = a * u0[1] + b * u1[1] + c * u2[1]; u -= floorf(u); v -= floorf(v);
      int tx = (int)(u * tw), ty = (int)(v * th); if (tx >= tw) tx = tw - 1; if (ty >= th) ty = th - 1; const uint8_t *s = px + ((long)ty * tw + tx) * 4; if (s[3] < cut * 255) continue;
      q[7] += 1; if (z <= q[0]) continue; q[0] = z;
      const float *n0 = N + id[0] * 3, *n1 = N + id[1] * 3, *n2 = N + id[2] * 3; float nx = a * n0[0] + b * n1[0] + c * n2[0], ny = a * n0[1] + b * n1[1] + c * n2[1], nz = a * n0[2] + b * n1[2] + c * n2[2];
      float vx = M[0] * nx + M[1] * ny + M[2] * nz, vy = M[3] * nx + M[4] * ny + M[5] * nz, vz = M[6] * nx + M[7] * ny + M[8] * nz; if (vz < 0) { vx = -vx; vy = -vy; vz = -vz; } float l = 1 / (sqrtf(vx * vx + vy * vy + vz * vz) + 1e-9f);
      q[1] = s[0] * tint[0]; q[2] = s[1] * tint[1]; q[3] = s[2] * tint[2]; q[4] = vx * l; q[5] = vy * l; q[6] = vz * l;
    }
  }
}
