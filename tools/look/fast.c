// Our own network (js/own/own-net.js), all of it in WebAssembly with 4 numbers side by side: js/own/own-fast.js holds the built file.
// Built on GitHub (.github/workflows/fast-net.yml, clang) in two forms: plain SIMD and "relaxed" (multiply-and-add in one step).
// Only for size S (d 64, 4 heads, 3 layers, ff 192, e 64, ge 256, w 256); own-net.js runs every other net and is the measure:
// tools/look/agree.js compares the two. No library, no memory of its own: own-fast.js lays out everything and passes addresses.
#include <wasm_simd128.h>
#include <stdint.h>
typedef v128_t V;
#define D 64
#define H 4
#define DH 16
#define L 3
#define FF 192
#define E 64
#define GE 256
#define W 256
#define KINDS 24
#define MAXT 80
#define ld wasm_v128_load
#define st wasm_v128_store
#define one wasm_f32x4_splat
#define add wasm_f32x4_add
#define sub wasm_f32x4_sub
#define times wasm_f32x4_mul
#ifdef __wasm_relaxed_simd__
#define madd(a, b, c) wasm_f32x4_relaxed_madd(a, b, c)
#else
#define madd(a, b, c) add(times(a, b), c)
#endif
#define EXPORT(n) __attribute__((export_name(#n)))

typedef struct { int in, P; const float *w, *b; } Lin; // w in panels of 8 outputs: w[panel][in][8]
typedef struct { const float *g, *b; } Norm;
static struct {
  int nV, nH, nE, n, NT, NP, nT, nS, nMisc; const int *offT, *offS, *ends, *hexv;
  const float *table, *table0, *seat, *seat0, *tile, *rob, *tile0, *cornerTile, *corner, *corner0, *tileCorner, *robCorner, *roadCorner, *road, *road0;
  Lin inTable, inSeat, inTile, inCorner, roadA, roadB, t1, t2, misc, q, val, qkv[L], proj[L], f1[L], f2[L];
  Norm n1[L], n2[L], out; const float *bias[L]; // bias[layer][head][from][to], rows padded to NP
} N;
_Alignas(16) static float t[MAXT * D], nn[MAXT * D], u[MAXT * D], qq[MAXT * 3 * D], kp[MAXT * DH], vp[MAXT * DH], s[MAXT * MAXT], at[MAXT * D], f[MAXT * FF], X[MAXT * E], g[GE], rd[80 * D], ra[MAXT * D], rs[MAXT * D],
  pool[5 * D + GE], z[W], z2[W], ms[96], qv[7 * D], vl[8], ZERO[MAXT];

// ------------------------------------------------------------ out[r][o] = b[o] + sum a[r][i] w[o][i]; sa, so = numbers from one row to the next
static void mul(const float *a, int rows, int in, const float *w, int P, const float *b, float *out, int sa, int so) {
  for (; rows >= 4; rows -= 4, a += 4 * sa, out += 4 * so) {
    const float *x = w;
    for (int p = 0; p < P; p++) {
      const float *a0 = a, *a1 = a + sa, *a2 = a1 + sa, *a3 = a2 + sa, *end = a + in; const V b0 = ld(b + p * 8), b1 = ld(b + p * 8 + 4);
      V c00 = b0, c01 = b1, c10 = b0, c11 = b1, c20 = b0, c21 = b1, c30 = b0, c31 = b1;
      for (; a0 < end; x += 8) {
        const V w0 = ld(x), w1 = ld(x + 4); V y;
        y = wasm_v128_load32_splat(a0++); c00 = madd(y, w0, c00); c01 = madd(y, w1, c01);
        y = wasm_v128_load32_splat(a1++); c10 = madd(y, w0, c10); c11 = madd(y, w1, c11);
        y = wasm_v128_load32_splat(a2++); c20 = madd(y, w0, c20); c21 = madd(y, w1, c21);
        y = wasm_v128_load32_splat(a3++); c30 = madd(y, w0, c30); c31 = madd(y, w1, c31);
      }
      float *o = out + p * 8; st(o, c00); st(o + 4, c01); o += so; st(o, c10); st(o + 4, c11); o += so; st(o, c20); st(o + 4, c21); o += so; st(o, c30); st(o + 4, c31);
    }
  }
  for (; rows > 0; rows--, a += sa, out += so) {
    const float *x = w; int p = 0;
    for (; p + 2 <= P; p += 2, x += in * 16) {
      const float *y0 = x, *y1 = x + in * 8; V c0 = ld(b + p * 8), c1 = ld(b + p * 8 + 4), c2 = ld(b + p * 8 + 8), c3 = ld(b + p * 8 + 12);
      for (int i = 0; i < in; i++, y0 += 8, y1 += 8) { const V y = wasm_v128_load32_splat(a + i); c0 = madd(y, ld(y0), c0); c1 = madd(y, ld(y0 + 4), c1); c2 = madd(y, ld(y1), c2); c3 = madd(y, ld(y1 + 4), c3); }
      float *o = out + p * 8; st(o, c0); st(o + 4, c1); st(o + 8, c2); st(o + 12, c3);
    }
    for (; p < P; p++) { V c0 = ld(b + p * 8), c1 = ld(b + p * 8 + 4); for (int i = 0; i < in; i++, x += 8) { const V y = wasm_v128_load32_splat(a + i); c0 = madd(y, ld(x), c0); c1 = madd(y, ld(x + 4), c1); } st(out + p * 8, c0); st(out + p * 8 + 4, c1); }
  }
}
// the same for rows with many zeros (what a relu leaves): one row at a time, only the numbers that are not zero; out = D wide
static void sparse(const float *a, int rows, const Lin *l, float *out, int sa) {
  int id[FF]; const int in = l->in;
  for (; rows > 0; rows--, a += sa, out += D) {
    int k = 0; for (int i = 0; i < in; i++) { id[k] = i; k += a[i] > 0; }
    for (int p = 0; p < D / 8; p += 4) { // 32 outputs in 8 registers
      const float *w0 = l->w + p * in * 8, *w1 = w0 + in * 8, *w2 = w1 + in * 8, *w3 = w2 + in * 8, *b = l->b + p * 8;
      V c0 = ld(b), c1 = ld(b + 4), c2 = ld(b + 8), c3 = ld(b + 12), c4 = ld(b + 16), c5 = ld(b + 20), c6 = ld(b + 24), c7 = ld(b + 28);
      for (int j = 0; j < k; j++) { const int i = id[j], q = i * 8; const V y = one(a[i]);
        c0 = madd(y, ld(w0 + q), c0); c1 = madd(y, ld(w0 + q + 4), c1); c2 = madd(y, ld(w1 + q), c2); c3 = madd(y, ld(w1 + q + 4), c3); c4 = madd(y, ld(w2 + q), c4); c5 = madd(y, ld(w2 + q + 4), c5); c6 = madd(y, ld(w3 + q), c6); c7 = madd(y, ld(w3 + q + 4), c7); }
      float *o = out + p * 8; st(o, c0); st(o + 4, c1); st(o + 8, c2); st(o + 12, c3); st(o + 16, c4); st(o + 20, c5); st(o + 24, c6); st(o + 28, c7);
    }
  }
}
static inline void apply(const Lin *l, const float *a, int rows, float *out, int sa, int so) { mul(a, rows, l->in, l->w, l->P, l->b, out, sa, so); }
static inline float sum4(V v) { return (wasm_f32x4_extract_lane(v, 0) + wasm_f32x4_extract_lane(v, 1)) + (wasm_f32x4_extract_lane(v, 2) + wasm_f32x4_extract_lane(v, 3)); }
static inline void plus(float *to, const float *tab, int row, int w) { const float *r = tab + row * w; for (int i = 0; i < w; i += 4) st(to + i, add(ld(to + i), ld(r + i))); }
static inline void put(float *to, const float *from, int w) { for (int i = 0; i < w; i += 4) st(to + i, ld(from + i)); }
static inline void relu(float *p, int k) { const V o = one(0); for (int i = 0; i < k; i += 4) st(p + i, wasm_f32x4_pmax(o, ld(p + i))); }
static inline V expv(V x) { // e^x for x <= 0
  x = wasm_f32x4_pmax(one(-60.0f), x); // smaller ones add nothing, and numbers near 1e-38 are slow
  const V n = wasm_f32x4_nearest(times(x, one(1.44269504f)));
  V r = madd(n, one(-0.693359375f), x); r = madd(n, one(2.12194440e-4f), r);
  V y = madd(r, one(1.3981999e-3f), one(8.3334519e-3f)); y = madd(y, r, one(4.1666638e-2f)); y = madd(y, r, one(1.6666657e-1f)); y = madd(y, r, one(0.5f)); y = madd(y, r, one(1.0f)); y = madd(y, r, one(1.0f));
  return wasm_i32x4_add(y, wasm_i32x4_shl(wasm_i32x4_trunc_sat_f32x4(n), 23));
}
static void norm(const float *a, float *to, int rows, const Norm *m) {
  for (int r = 0; r < rows; r++, a += D, to += D) {
    V c = one(0), v = one(0); for (int i = 0; i < D; i += 4) c = add(c, ld(a + i)); const V mean = one(sum4(c) / D);
    for (int i = 0; i < D; i += 4) { const V y = sub(ld(a + i), mean); v = madd(y, y, v); }
    const V k = one(1 / __builtin_sqrtf(sum4(v) / D + 1e-5f)); for (int i = 0; i < D; i += 4) st(to + i, madd(times(sub(ld(a + i), mean), k), ld(m->g + i), ld(m->b + i)));
  }
}
static void layer(int l) {
  const int NT = N.NT, NP = N.NP, QW = 3 * D; norm(t, nn, NT, &N.n1[l]); apply(&N.qkv[l], nn, NT, qq, D, QW);
  for (int h = 0; h < H; h++) {
    const float *Q = qq + h * DH, *K = Q + D, *VV = K + D;
    for (int i = 0; i < NT; i++) { // keys in panels of 8, times 1 / root(16); values in panels of 8 too
      float *k = kp + (i >> 3) * 8 * DH + (i & 7); const float *kr = K + i * QW, *vr = VV + i * QW; for (int j = 0; j < DH; j++) k[j * 8] = kr[j] * 0.25f;
      st(vp + i * 8, ld(vr)); st(vp + i * 8 + 4, ld(vr + 4)); st(vp + (NT + i) * 8, ld(vr + 8)); st(vp + (NT + i) * 8 + 4, ld(vr + 12));
    }
    mul(Q, NT, DH, kp, NP >> 3, ZERO, s, QW, NP);
    for (int i = 0; i < NT; i++) {
      float *r = s + i * NP; const float *b = N.bias[l] + (h * NT + i) * NP; V m = one(-1e30f); // places past NT carry -1e9 in b
      for (int j = 0; j < NP; j += 4) { const V y = add(ld(r + j), ld(b + j)); st(r + j, y); m = wasm_f32x4_pmax(m, y); }
      float top = wasm_f32x4_extract_lane(m, 0); { const float y1 = wasm_f32x4_extract_lane(m, 1), y2 = wasm_f32x4_extract_lane(m, 2), y3 = wasm_f32x4_extract_lane(m, 3); if (y1 > top) top = y1; if (y2 > top) top = y2; if (y3 > top) top = y3; }
      const V mm = one(top); V sum = one(0); for (int j = 0; j < NP; j += 4) { const V e = expv(sub(ld(r + j), mm)); st(r + j, e); sum = add(sum, e); }
      const V k = one(1 / sum4(sum)); for (int j = 0; j < NP; j += 4) st(r + j, times(ld(r + j), k));
    }
    mul(s, NT, NT, vp, 2, ZERO, at + h * DH, NP, D);
  }
  apply(&N.proj[l], at, NT, u, D, D); plus(t, u, 0, NT * D);
  norm(t, nn, NT, &N.n2[l]); apply(&N.f1[l], nn, NT, f, D, FF); relu(f, NT * FF); sparse(f, NT, &N.f2[l], u, FF); plus(t, u, 0, NT * D);
}
static float dot(const float *p, const float *r) { V v = one(0), w = v; for (int c = 0; c < D; c += 8) { v = madd(ld(p + c), ld(r + c), v); w = madd(ld(p + c + 4), ld(r + c + 4), w); } return sum4(add(v, w)) * 0.125f; }
static void mean(float *to, const float *from, int k) { for (int c = 0; c < D; c += 4) { V y = one(0); for (int i = 0; i < k; i++) y = add(y, ld(from + i * D + c)); st(to + c, times(y, one(1.0f / k))); } }

// ------------------------------------------------------------ own-fast.js fills the struct through this: every field in the order above, one number after the other
EXPORT(fields) int *fields(void) { return (int *)&N; }
EXPORT(size) int size(void) { return sizeof N / 4; }
extern unsigned char __heap_base; EXPORT(base) int base(void) { return (int)&__heap_base; }

// x = the input of own-encode.js; out = the logits and, last, the value before the sigmoid
EXPORT(run) void run(const uint8_t *x, float *out) {
  const int nV = N.nV, nH = N.nH, nE = N.nE, n = N.n, NT = N.NT, atS = N.nT, atR = atS + n * N.nS, atH = atR + 1, atV = atH + nH, atE = atV + nV, R = x[atR];
  put(g, N.table0, GE); for (int i = 0; i < N.nT; i++) plus(g, N.table, N.offT[i] + x[i], GE); relu(g, GE); apply(&N.inTable, g, 1, t + (NT - 1) * D, GE, D);
  for (int p = 0; p < n; p++) { float *r = X + p * E; put(r, N.seat0, E); for (int i = 0; i < N.nS; i++) plus(r, N.seat, N.offS[i] + x[atS + p * N.nS + i], E); }
  relu(X, n * E); apply(&N.inSeat, X, n, t + (nV + nH) * D, E, D);
  for (int h = 0; h < nH; h++) { float *r = X + h * E; put(r, N.tile0, E); plus(r, N.tile, x[atH + h], E); if (h == R) plus(r, N.rob, 0, E); for (int k = 0; k < 6; k++) plus(r, N.cornerTile, x[atV + N.hexv[h * 6 + k]], E); }
  relu(X, nH * E); apply(&N.inTile, X, nH, t + nV * D, E, D);
  for (int v = 0; v < nV; v++) { float *r = X + v * E; put(r, N.corner0, E); plus(r, N.corner, x[atV + v], E); }
  for (int h = 0; h < nH; h++) for (int k = 0; k < 6; k++) { float *r = X + N.hexv[h * 6 + k] * E; plus(r, N.tileCorner, x[atH + h], E); if (h == R) plus(r, N.robCorner, 0, E); }
  for (int e = 0; e < nE; e++) for (int k = 0; k < 2; k++) plus(X + N.ends[e * 2 + k] * E, N.roadCorner, x[atE + e], E);
  relu(X, nV * E); apply(&N.inCorner, X, nV, t, E, D);
  apply(&N.roadA, t, nV, ra, D, D); { const V o = one(0); for (int i = 0; i < nV * D; i += 4) st(rs + i, o); }
  for (int e = 0; e < nE; e++) {
    float *r = rd + e * D, *p = rs + N.ends[e * 2] * D, *o = rs + N.ends[e * 2 + 1] * D; const float *w = N.road + x[atE + e] * D, *p1 = ra + N.ends[e * 2] * D, *p2 = ra + N.ends[e * 2 + 1] * D;
    for (int c = 0; c < D; c += 4) { const V y = wasm_f32x4_pmax(one(0), add(add(add(ld(N.road0 + c), ld(w + c)), ld(p1 + c)), ld(p2 + c))); st(r + c, y); st(p + c, add(ld(p + c), y)); st(o + c, add(ld(o + c), y)); }
  }
  apply(&N.roadB, rs, nV, u, D, D); plus(t, u, 0, nV * D);
  for (int l = 0; l < L; l++) layer(l); norm(t, t, NT, &N.out);
  mean(pool, t + (NT - 1) * D, 1); mean(pool + D, t + (nV + nH) * D, 1); mean(pool + 2 * D, t, nV); mean(pool + 3 * D, t + nV * D, nH); mean(pool + 4 * D, t + (nV + nH + 1) * D, n - 1); put(pool + 5 * D, g, GE);
  apply(&N.t1, pool, 1, z, 5 * D + GE, W); relu(z, W); apply(&N.t2, z, 1, z2, W, W); relu(z2, W); plus(z, z2, 0, W);
  apply(&N.misc, z, 1, ms, W, 80); apply(&N.q, z, 1, qv, W, 7 * D); apply(&N.val, z, 1, vl, W, 8);
  for (int v = 0; v < nV; v++) { out[v] = dot(qv, t + v * D); out[nV + v] = dot(qv + D, t + v * D); }
  float *o = out + 2 * nV; for (int e = 0; e < nE; e++) o[e] = dot(qv + 2 * D, t + N.ends[e * 2] * D) + dot(qv + 2 * D, t + N.ends[e * 2 + 1] * D) + dot(qv + 3 * D, rd + e * D);
  o += nE; for (int h = 0; h < nH; h++) o[h] = dot(qv + 4 * D, t + (nV + h) * D);
  o += nH; for (int p = 0; p < n; p++) { const float *r = t + (nV + nH + p) * D; o[p] = dot(qv + 5 * D, r); o[n + p] = dot(qv + 6 * D, r); }
  o += 2 * n; for (int i = 0; i < N.nMisc; i++) o[i] = ms[i]; o[N.nMisc] = vl[0];
}
