// Hong Kong: a timetable for every vehicle in which no two ever need the same spot. Everything repeats after one shared round. Vehicle after vehicle gets a way
// through the gaps the others leave: where there is none at full speed it slows down, waits, queues, and drives on.
//   cc -O3 -march=native hongkong_traffic.c -lm -o /tmp/traffic && /tmp/traffic <street dir>   (reads lanes.bin, made by hongkong_traffic.py) -> traffic.json
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>
#define DT 0.2       // one sample of a lane: where a free vehicle is after that time
#define NB 452       // the round: 90.4 s
#define ST 4         // a decision every 0.8 s: on (4 samples), slowly (2), or standing
#define NC 3
#define G 430
typedef struct { int n, flag, o; double T, w; } Lane; static Lane *L; static int nl; static float *X, *Y, *Z, *H; static int *own;
static const float LEN[NC] = {5.0, 9.1, 12.0}, WID[NC] = {1.95, 2.45, 2.5};
static unsigned s0 = 7; static double rnd(void) { s0 ^= s0 << 13; s0 ^= s0 >> 17; s0 ^= s0 << 5; return s0 / 4294967296.0; }
static int hit(float dx, float dz, float ha, float hb, int ca, int cb, float ml, float mw) {
  float ax = sinf(ha), az = cosf(ha), bx = sinf(hb), bz = cosf(hb), la = LEN[ca] / 2 + ml, lb = LEN[cb] / 2 + ml, wa = WID[ca] / 2 + mw, wb = WID[cb] / 2 + mw, c = fabsf(ax * bx + az * bz), s = fabsf(ax * bz - az * bx);
  if (fabsf(dx * ax + dz * az) > la + lb * c + wb * s) return 0; if (fabsf(dx * az - dz * ax) > wa + lb * s + wb * c) return 0; if (fabsf(dx * bx + dz * bz) > lb + la * c + wa * s) return 0; if (fabsf(dx * bz - dz * bx) > wb + la * s + wa * c) return 0; return 1; }
typedef struct { int k, m; } Near; static Near *N; static long *nf; static unsigned char *occ;      // occ[(sample * NB + bin) * NC + class]: how many keep this spot from that class then
#define OCC(k, b) occ[((long)(k) * NB + (b)) * NC + cc]
typedef struct { int t, c, seed, n; unsigned char *r; } Rec; static Rec *out[4096]; static int no[4096];
#define MAXL 620
#define LATE 100
static unsigned char seen[MAXL][1300][3]; static int lo[MAXL], hi[MAXL];
static void mark(int a, Rec *r, int by) { int cc = r->c == 3 ? 1 : r->c, s = 0; Lane *A = &L[a]; for (int q = 0; q < r->n; q++) { for (int e = 0; e < ST; e++) { int x = 2 * s + r->r[q] * e / 2; if (x >= A->n) return; int k = A->o + x, bin = (r->t + q * ST + e) % NB; for (long u = nf[k]; u < nf[k + 1]; u++) { int m = (N[u].m >> (cc * 3)) & 7; if (m) { unsigned char *o = occ + ((long)N[u].k * NB + bin) * NC; for (int cb = 0; cb < NC; cb++) if (m >> cb & 1) o[cb] += by; } } } s += r->r[q]; } }
// a way for a vehicle of class c on lane a, setting off at t0 or soon after
static int find(int a, int c, int sb, int seed, Rec *R) {
  Lane *A = &L[a]; int cc = c == 3 ? 1 : c, t0 = -1; if (A->n / 2 + 3 > 1300) return 0; for (int k = 0; k < NB; k++) { int t = (sb + k) % NB, ok = 1; for (int e = 0; e < ST && ok; e++) ok = !OCC(A->o + e, (t + e) % NB); if (ok) { t0 = t; break; } } if (t0 < 0) return 0;
  // layer by layer (0.8 s each): which spots can be reached, and how fast; at most a while behind a free vehicle
  int end = -1, er = 0, l = 0; lo[0] = hi[0] = 0; seen[0][0][2] = 4; int top = 0;
  for (; l < MAXL - 1 && end < 0; l++) { lo[l + 1] = 1 << 30; hi[l + 1] = -1; top = l + 1; int fl = 2 * l - 2 * LATE;
    for (int s = hi[l]; s >= lo[l]; s--) for (int r = 2; r >= 0; r--) { if (!seen[l][s][r]) continue; for (int q = r + 1 > 2 ? 2 : r + 1; q >= 0 && q >= r - 1; q--) { int s2 = s + q; if (s2 < fl || seen[l + 1][s2][q]) continue; int ok = 1; for (int e = 1; e <= ST && ok; e++) { int x = 2 * s + (q * e) / 2; if (x >= A->n) break; ok = !OCC(A->o + x, (t0 + l * ST + e) % NB); } if (!ok) continue; seen[l + 1][s2][q] = 1 + r; if (s2 < lo[l + 1]) lo[l + 1] = s2; if (s2 > hi[l + 1]) hi[l + 1] = s2; if (s2 * 2 >= A->n - 1) { end = s2; er = q; goto done; } } }
    if (hi[l + 1] < 0) break; }
  done:; int ok = end >= 0, ln = l + 1; if (ok) { R->t = t0; R->c = c; R->seed = seed; R->n = ln; R->r = malloc(ln); int s = end, r = er; for (int q = ln; q > 0; q--) { R->r[q - 1] = r; int p = seen[q][s][r] - 1; s -= r; r = p; } }
  for (int q = 0; q <= top; q++) for (int s = lo[q]; s <= hi[q]; s++) seen[q][s][0] = seen[q][s][1] = seen[q][s][2] = 0; if (!ok) return 0;
  // does it meet itself a round later?
  static int pos[MAXL * ST + 9]; int tb = ln * ST, s = 0; for (int q = 0; q < ln; q++) { for (int e = 0; e < ST; e++) pos[q * ST + e] = 2 * s + R->r[q] * e / 2; s += R->r[q]; } pos[tb] = A->n - 1;
  for (int b = 0; b + NB <= tb; b++) for (int d = b + NB; d <= tb; d += NB) { int u = A->o + pos[b], v = A->o + pos[d]; if (pos[d] < A->n && pos[b] < A->n && fabsf(Y[u] - Y[v]) < 4 && hit(X[v] - X[u], Z[v] - Z[u], H[u], H[v], cc, cc, 0.9, 0.12)) { free(R->r); return 0; } } return 1; }
static void add(int a, Rec r) { out[a] = realloc(out[a], (no[a] + 1) * sizeof(Rec)); out[a][no[a]++] = r; mark(a, &r, 1); }
static Rec take(int a, int i) { Rec r = out[a][i]; out[a][i] = out[a][--no[a]]; mark(a, &r, -1); return r; }
int main(int ac, char **av) {
  char fn[500]; sprintf(fn, "%s/lanes.bin", av[1]); FILE *f = fopen(fn, "rb"); fread(&nl, 4, 1, f); L = calloc(nl, sizeof(Lane)); int tot = 0; X = malloc(4 << 20); Y = malloc(4 << 20); Z = malloc(4 << 20); H = malloc(4 << 20); own = malloc(4 << 20);
  for (int i = 0; i < nl; i++) { int q[3]; double T; fread(q, 4, 3, f); fread(&T, 8, 1, f); L[i] = (Lane){q[0], q[1], tot, T, 1 + q[2] / 20.0}; fread(X + tot, 4, q[0], f); fread(Y + tot, 4, q[0], f); fread(Z + tot, 4, q[0], f); fread(H + tot, 4, q[0], f); for (int s = 0; s < q[0]; s++) own[tot + s] = i; tot += q[0]; } fclose(f);
  int *first = malloc(G * G * 4), *next = malloc(tot * 4); memset(first, -1, G * G * 4); for (int k = 0; k < tot; k++) { int g = (int)((Z[k] + 3010) / 14) * G + (int)((X[k] + 3010) / 14); next[k] = first[g]; first[g] = k; }
  long cap = 1 << 24, n = 0; N = malloc(cap * sizeof(Near)); nf = malloc((tot + 1) * 8);
  for (int k = 0; k < tot; k++) { nf[k] = n; int gx = (X[k] + 3010) / 14, gz = (Z[k] + 3010) / 14; for (int j = gz - 1; j <= gz + 1; j++) for (int i = gx - 1; i <= gx + 1; i++) { if (i < 0 || j < 0 || i >= G || j >= G) continue; for (int q = first[j * G + i]; q >= 0; q = next[q]) { float dx = X[q] - X[k], dz = Z[q] - Z[k]; if (dx * dx + dz * dz > 196 || fabsf(Y[q] - Y[k]) > 4) continue; int m = 0, same = own[q] == own[k]; for (int ca = 0; ca < NC; ca++) for (int cb = 0; cb < NC; cb++) if (hit(dx, dz, H[k], H[q], ca, cb, same ? 0.65 : 0.50, 0.08)) m |= 1 << (ca * 3 + cb); if (!m) continue; if (n == cap) N = realloc(N, (cap *= 2) * sizeof(Near)); N[n++] = (Near){q, m}; } } } nf[tot] = n;
  occ = calloc((long)tot * NB * NC, 1); printf("lanes %d samples %d, neighbours %ld\n", nl, tot, n); int seed = 1, want[4096]; for (int a = 0; a < nl; a++) want[a] = NB * DT / (L[a].flag & 1 ? 6.9 : L[a].flag & 2 ? 5.7 : 9.0) + 0.5;
  static int miss[4096], near[4096][40], nn[4096]; double waits = 0, runs = 0; long tries = 0, good = 0, same = 0;
  for (int a = 0; a < nl; a++) for (int k = 0; k < 400 && nn[a] < 40; k++) { int s = L[a].o + (int)(rnd() * L[a].n); if (nf[s + 1] == nf[s]) continue; int b = own[N[nf[s] + (long)(rnd() * (nf[s + 1] - nf[s]))].k], dup = b == a; for (int q = 0; q < nn[a]; q++) dup |= near[a][q] == b; if (!dup) near[a][nn[a]++] = b; }
  // trams first, then buses, then cars, the long ways before the short ones
  for (int pass = 0; pass < 3; pass++) { memset(miss, 0, sizeof(miss)); for (int round = 0; round < 24; round++) for (int w = 0; w < 2; w++) for (int a = 0; a < nl; a++) { Lane *A = &L[a]; if ((A->T > 60) != (w == 0) || no[a] >= want[a] || miss[a] > 8) continue; int c;
      if (pass == 0) { if (!(A->flag & 1) || no[a] >= want[a] * 0.45) continue; c = 3; } else if (pass == 1) { if (!((A->flag & 2) && (A->flag & 16)) && !(A->flag & 1)) continue; if (no[a] >= want[a] * (A->flag & 1 ? 0.58 : 0.16)) continue; c = 2; } else c = rnd() < 0.10 ? 1 : 0;
      Rec r; if (find(a, c, rnd() * NB, seed, &r)) { seed++; add(a, r); } else miss[a]++; } }
  // then over and over: take a few neighbours out, try to get more in; kept when the streets are fuller for it, those beside the way of the birds first
  double t1 = time(0) + (ac > 2 ? atoi(av[2]) : 100); while (time(0) < t1) { int a = rnd() * nl; if (rnd() > L[a].w / 6) continue; tries++; int nr = 0, np = 0, la[8], pa[24], ps[24]; Rec old[8]; double lost = 0, won = 0;
    for (int q = 0; q < 14 && nr < 3; q++) { int b = q && nn[a] ? near[a][(int)(rnd() * nn[a])] : a; if (!no[b]) continue; la[nr] = b; old[nr++] = take(b, rnd() * no[b]); lost += L[b].w * L[b].T; }
    int o = rnd() * 4; for (int q = 0; q < nr + 5 && np < 24; q++) { int b = q < nr ? la[(q + o) % nr] : q == nr || !nn[a] ? a : near[a][(int)(rnd() * nn[a])], c = q < nr ? old[(q + o) % nr].c : rnd() < 0.08 ? 1 : 0; if (no[b] >= want[b]) continue; Rec r; if (!find(b, c, rnd() * NB, seed, &r)) continue; seed++; add(b, r); pa[np] = b; ps[np++] = r.seed; won += L[b].w * (L[b].T - 0.25 * (r.n * 0.8 - L[b].T)); }
    for (int q = 0; q < nr; q++) lost -= L[la[q]].w * 0.25 * (old[q].n * 0.8 - L[la[q]].T);
    if (won >= lost) { good += won > lost; same++; for (int q = 0; q < nr; q++) free(old[q].r); continue; } for (int q = 0; q < np; q++) for (int i = 0; i < no[pa[q]]; i++) if (out[pa[q]][i].seed == ps[q]) { free(take(pa[q], i).r); break; } for (int q = 0; q < nr; q++) add(la[q], old[q]); }
  for (int a = 0; a < nl; a++) for (int i = 0; i < no[a]; i++) { Rec *r = &out[a][i]; for (int q = 0; q < r->n; q++) waits += (2 - r->r[q]) * 0.4; runs += r->n * 0.8; } printf("%ld better ones, ", good);
  double tc = 0, tn = 0, ta = 0, tw = 0; for (int a = 0; a < nl; a++) { tc += no[a] * L[a].T; ta += L[a].T; if (L[a].w > 4) { tn += no[a] * L[a].T; tw += L[a].T; } } printf("tries %ld; one vehicle every %.1f s of lane, beside the route %.1f s; %.0f%% of the time lost waiting\n", tries, ta * NB * DT / tc, tw * NB * DT / tn, 100 * waits / runs);
  // the way: a letter for every run of equal speed (a-z on, A-Z slowly, 0-9 standing: how many decisions, one to twenty-six or ten)
  sprintf(fn, "%s/traffic.json", av[1]); f = fopen(fn, "w"); fprintf(f, "{\"c\":%.2f,\"l\":[", NB * DT); int rec = 0, none = 0; for (int a = 0; a < nl; a++) { fprintf(f, a ? ",[" : "["); for (int i = 0; i < no[a]; i++) { Rec *r = &out[a][i]; fprintf(f, "%s%.1f,%d,%d,\"", i ? "," : "", r->t * DT, r->c, r->seed); for (int q = 0; q < r->n;) { int v = r->r[q], k = q, mx = v ? 26 : 10; while (k < r->n && r->r[k] == v && k - q < mx) k++; fputc((v == 2 ? 'a' : v == 1 ? 'A' : '0') + k - q - 1, f); q = k; } fputc('"', f); } fprintf(f, "]"); rec += no[a]; none += !no[a]; } fprintf(f, "]}"); fclose(f); printf("vehicles %d, lanes without any %d\n", rec, none); return 0; }
