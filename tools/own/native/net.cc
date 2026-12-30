// Our own network (js/own/own-net.js) once more in C++, for the many games of docs/own-deep-plan.md. Built on the runner with the g++
// and the node headers that are there (build.sh); same weights file, same numbers within 0.0001 (tools/own/native/native.js --check).
// One position at a time; 16 numbers side by side.
#include <node_api.h>
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <vector>
#ifdef __AVX512F__
typedef float V __attribute__((vector_size(64), aligned(4)));
typedef int32_t I __attribute__((vector_size(64), aligned(4)));
static inline V ld(const float *p) { return *(const V *)p; }
static inline void st(float *p, V v) { *(V *)p = v; }
static inline V one(float x) { V v; for (int i = 0; i < 16; i++) v[i] = x; return v; }
#else // no 512-bit registers (AMD 7763): two of 8, or g++ keeps going through memory (measured: 9.3 ms a question, slower than JS)
#define HALVES 1
typedef float F8 __attribute__((vector_size(32), aligned(4)));
typedef int32_t I8 __attribute__((vector_size(32), aligned(4)));
struct V { F8 a, b; float operator[](int i) const { return i < 8 ? a[i] : b[i - 8]; } };
static inline V ld(const float *p) { return {*(const F8 *)p, *(const F8 *)(p + 8)}; }
static inline void st(float *p, V v) { *(F8 *)p = v.a; *(F8 *)(p + 8) = v.b; }
static inline V one(float x) { const F8 v = {x, x, x, x, x, x, x, x}; return {v, v}; }
static inline V operator*(V v, float x) { return {v.a * x, v.b * x}; }
static inline V operator-(V v, float x) { return {v.a - x, v.b - x}; }
static inline V &operator+=(V &v, V w) { v.a += w.a; v.b += w.b; return v; }
#endif
static inline int pad(int n) { return (n + 15) & ~15; }
static float ZERO[2048];

struct Lin { int in, out, P; float *w, *b; };
struct Norm { const float *g, *b; };
struct Layer { Norm n1, n2; Lin qkv, proj, f1, f2; const float *rel; float *bias; };

// out[t][o] = b[o] + sum a[t][i] w[o][i]; w lies in panels of 16 outputs
static void mul(const float *a, int rows, int in, const float *w, int P, const float *b, float *out, int sa, int so) {
  for (int p = 0; p < P; p++, w += in * 16, b += 16, out += 16) {
    int t = 0;
    for (; t + 4 <= rows; t += 4) {
      const float *a0 = a + t * sa, *a1 = a0 + sa, *a2 = a1 + sa, *a3 = a2 + sa; V c0 = ld(b), c1 = c0, c2 = c0, c3 = c0;
      for (int i = 0; i < in; i++) { const V x = ld(w + i * 16); c0 += x * a0[i]; c1 += x * a1[i]; c2 += x * a2[i]; c3 += x * a3[i]; }
      float *o = out + t * so; st(o, c0); st(o + so, c1); st(o + 2 * so, c2); st(o + 3 * so, c3);
    }
    for (; t < rows; t++) { const float *a0 = a + t * sa; V c0 = ld(b); for (int i = 0; i < in; i++) c0 += ld(w + i * 16) * a0[i]; st(out + t * so, c0); }
  }
}
template <class T, class N> static inline T expT(T x) { // for x <= 0
  const T low = T{} - 87.0f; x = x > low ? x : low; const N n = __builtin_convertvector(x * 1.44269504f - 0.5f, N); const T f = __builtin_convertvector(n, T);
  const T r = x - f * 0.693359375f + f * 2.12194440e-4f;
  T y = r * 1.3888889e-3f + 8.3333333e-3f; y = y * r + 4.1666667e-2f; y = y * r + 1.6666667e-1f; y = y * r + 0.5f; y = y * r + 1.0f; y = y * r + 1.0f;
  return (T)(((N)y) + (n << 23));
}
#ifdef HALVES
static inline V vexp(V x) { return {expT<F8, I8>(x.a), expT<F8, I8>(x.b)}; }
#else
static inline V vexp(V x) { return expT<V, I>(x); }
#endif

struct Net {
  int D, H, L, EW, GW, W, FF, DH, nT, nS, nMisc, nV, nH, nE, n, NT, NP; std::vector<float> all, room; std::vector<float *> own; std::vector<int32_t> offT, offS, ends, hexv; std::vector<uint8_t> pair;
  const float *table, *table0, *seat, *seat0, *tile, *rob, *tile0, *cornerTile, *corner, *corner0, *tileCorner, *robCorner, *roadCorner, *road, *road0;
  Lin inTable, inSeat, inTile, inCorner, roadA, roadB, t1, t2, misc, q, val; std::vector<Layer> lay; Norm outNorm; float *t, *nn, *qq, *kp, *vp, *s, *a, *u, *f, *X, *g, *rd, *ra, *rs, *pool, *z, *z2, *ms, *qv, *vl;
  float *make(size_t k) { float *p = (float *)aligned_alloc(64, (k * 4 + 127) & ~(size_t)63); memset(p, 0, k * 4); own.push_back(p); return p; }
  Lin lin(const float *w, const float *b, int out, int in) {
    Lin l; l.in = in; l.out = out; l.P = pad(out) / 16; l.w = make((size_t)l.P * 16 * in); l.b = make(l.P * 16);
    for (int r = 0; r < out; r++) { float *to = l.w + (size_t)(r / 16) * 16 * in + r % 16; for (int i = 0; i < in; i++) to[i * 16] = w[r * in + i]; l.b[r] = b[r]; } return l;
  }
  static void apply(const Lin &l, const float *a, int rows, float *out, int sa = 0, int so = 0) { mul(a, rows, l.in, l.w, l.P, l.b, out, sa ? sa : l.in, so ? so : l.P * 16); }
  static inline void plus(float *to, const float *tab, int row, int w) { const float *r = tab + (size_t)row * w; for (int i = 0; i < w; i++) to[i] += r[i]; }
  static inline void relu(float *p, int k) { for (int i = 0; i < k; i++) p[i] = p[i] > 0 ? p[i] : 0; }
  void norm(const float *from, float *to, int rows, const Norm &N) {
    for (int r = 0; r < rows; r++, from += D, to += D) { float m = 0, v = 0; for (int i = 0; i < D; i++) m += from[i]; m /= D; for (int i = 0; i < D; i++) v += (from[i] - m) * (from[i] - m); const float k = 1 / sqrtf(v / D + 1e-5f); for (int i = 0; i < D; i++) to[i] = (from[i] - m) * k * N.g[i] + N.b[i]; }
  }
  void layer(const Layer &l) {
    norm(t, nn, NT, l.n1); apply(l.qkv, nn, NT, qq); const float root = 1 / sqrtf((float)DH); const int QW = l.qkv.P * 16;
    for (int h = 0; h < H; h++) {
      const float *Q = qq + h * DH, *K = Q + D, *VV = K + D;
      for (int i = 0; i < NT; i++) { float *k = kp + (i / 16) * 16 * DH + i % 16; const float *kr = K + i * QW, *vr = VV + i * QW; for (int j = 0; j < DH; j++) k[j * 16] = kr[j] * root; memcpy(vp + i * 16, vr, 64); }
      mul(Q, NT, DH, kp, NP / 16, ZERO, s, QW, NP);
      for (int i = 0; i < NT; i++) {
        float *r = s + i * NP; const float *b = l.bias + ((size_t)h * NT + i) * NP; float m = -1e30f; for (int j = 0; j < NP; j++) { r[j] += b[j]; m = r[j] > m ? r[j] : m; }
        V sum = one(0); for (int j = 0; j < NP; j += 16) { const V e = vexp(ld(r + j) - m); st(r + j, e); sum += e; } float k = 0; for (int j = 0; j < 16; j++) k += sum[j]; k = 1 / k; for (int j = 0; j < NP; j++) r[j] *= k;
      }
      mul(s, NT, NT, vp, 1, ZERO, a + h * DH, NP, D);
    }
    apply(l.proj, a, NT, u); for (int i = 0; i < NT * D; i++) t[i] += u[i];
    norm(t, nn, NT, l.n2); apply(l.f1, nn, NT, f); relu(f, NT * l.f1.P * 16); apply(l.f2, f, NT, u, l.f1.P * 16); for (int i = 0; i < NT * D; i++) t[i] += u[i];
  }
  float dot(const float *p, const float *r) { float v = 0; for (int c = 0; c < D; c++) v += p[c] * r[c]; return v / sqrtf((float)D); }
  void mean(float *to, const float *from, int k) { memset(to, 0, D * 4); for (int i = 0; i < k; i++) for (int c = 0; c < D; c++) to[c] += from[i * D + c]; for (int c = 0; c < D; c++) to[c] /= k; }
  void run(const uint8_t *x, float *out) {
    const int atS = nT, atR = nT + n * nS, atH = atR + 1, atV = atH + nH, atE = atV + nV, R = x[atR];
    memcpy(g, table0, GW * 4); for (int i = 0; i < nT; i++) plus(g, table, offT[i] + x[i], GW); relu(g, GW); apply(inTable, g, 1, t + (NT - 1) * D);
    for (int p = 0; p < n; p++) { float *r = X + p * EW; memcpy(r, seat0, EW * 4); for (int i = 0; i < nS; i++) plus(r, seat, offS[i] + x[atS + p * nS + i], EW); }
    relu(X, n * EW); apply(inSeat, X, n, t + (nV + nH) * D);
    for (int h = 0; h < nH; h++) { float *r = X + h * EW; memcpy(r, tile0, EW * 4); plus(r, tile, x[atH + h], EW); if (h == R) plus(r, rob, 0, EW); for (int k = 0; k < 6; k++) plus(r, cornerTile, x[atV + hexv[h * 6 + k]], EW); }
    relu(X, nH * EW); apply(inTile, X, nH, t + nV * D);
    for (int v = 0; v < nV; v++) { float *r = X + v * EW; memcpy(r, corner0, EW * 4); plus(r, corner, x[atV + v], EW); }
    for (int h = 0; h < nH; h++) for (int k = 0; k < 6; k++) { float *r = X + hexv[h * 6 + k] * EW; plus(r, tileCorner, x[atH + h], EW); if (h == R) plus(r, robCorner, 0, EW); }
    for (int e = 0; e < nE; e++) for (int k = 0; k < 2; k++) plus(X + ends[e * 2 + k] * EW, roadCorner, x[atE + e], EW);
    relu(X, nV * EW); apply(inCorner, X, nV, t);
    apply(roadA, t, nV, ra); memset(rs, 0, nV * D * 4);
    for (int e = 0; e < nE; e++) { float *r = rd + e * D, *p = rs + ends[e * 2] * D, *o = rs + ends[e * 2 + 1] * D; const float *w = road + (size_t)x[atE + e] * D, *P1 = ra + ends[e * 2] * D, *P2 = ra + ends[e * 2 + 1] * D; for (int c = 0; c < D; c++) { float y = road0[c] + w[c] + P1[c] + P2[c]; y = y > 0 ? y : 0; r[c] = y; p[c] += y; o[c] += y; } }
    apply(roadB, rs, nV, u); for (int i = 0; i < nV * D; i++) t[i] += u[i];
    for (auto &l : lay) layer(l); norm(t, t, NT, outNorm);
    mean(pool, t + (NT - 1) * D, 1); mean(pool + D, t + (nV + nH) * D, 1); mean(pool + 2 * D, t, nV); mean(pool + 3 * D, t + nV * D, nH); mean(pool + 4 * D, t + (nV + nH + 1) * D, n - 1); memcpy(pool + 5 * D, g, GW * 4);
    apply(t1, pool, 1, z); relu(z, W); apply(t2, z, 1, z2); relu(z2, W); for (int i = 0; i < W; i++) z[i] += z2[i];
    apply(misc, z, 1, ms); apply(q, z, 1, qv); apply(val, z, 1, vl); const int at = 2 * nV + nE + nH;
    for (int v = 0; v < nV; v++) { out[v] = dot(qv, t + v * D); out[nV + v] = dot(qv + D, t + v * D); }
    for (int e = 0; e < nE; e++) out[2 * nV + e] = dot(qv + 2 * D, t + ends[e * 2] * D) + dot(qv + 2 * D, t + ends[e * 2 + 1] * D) + dot(qv + 3 * D, rd + e * D);
    for (int h = 0; h < nH; h++) out[2 * nV + nE + h] = dot(qv + 4 * D, t + (nV + h) * D);
    for (int p = 0; p < n; p++) { const float *r = t + (nV + nH + p) * D; out[at + p] = dot(qv + 5 * D, r); out[at + n + p] = dot(qv + 6 * D, r); }
    for (int i = 0; i < nMisc; i++) out[at + 2 * n + i] = ms[i];
    out[at + 2 * n + nMisc] = 1 / (1 + expf(-vl[0]));
  }
};
static std::vector<Net *> nets;

#define OK(x) if ((x) != napi_ok) { napi_throw_error(env, nullptr, "own net: bad call"); return nullptr; }
template <class T> static T *arr(napi_env env, napi_value v, size_t *len) { void *p = nullptr; napi_typedarray_type ty; size_t n = 0; napi_value ab; size_t off; if (napi_get_typedarray_info(env, v, &ty, &n, &p, &ab, &off) != napi_ok) return nullptr; if (len) *len = n; return (T *)p; }
// load(sizes Int32, weights Float32, where Int32 (start of each tensor, in the order of native.js), offT, offS, ends, hexVerts Int32, pair Uint8) -> number
static napi_value load(napi_env env, napi_callback_info info) {
  size_t argc = 8, k; napi_value v[8]; OK(napi_get_cb_info(env, info, &argc, v, nullptr, nullptr));
  const int32_t *c = arr<int32_t>(env, v[0], nullptr); const float *w = arr<float>(env, v[1], &k); if (!c || !w) OK(napi_invalid_arg);
  Net *N = new Net(); N->all.assign(w, w + k); w = N->all.data(); const int32_t *at = arr<int32_t>(env, v[2], nullptr); int i = 0; auto next = [&]() { return w + at[i++]; };
  N->D = c[0]; N->H = c[1]; N->L = c[2]; N->EW = c[3]; N->GW = c[4]; N->W = c[5]; N->FF = c[6]; N->nMisc = c[7]; N->nV = c[8]; N->nH = c[9]; N->nE = c[10]; N->n = c[11]; N->DH = N->D / N->H; N->NT = N->nV + N->nH + N->n + 1; N->NP = pad(N->NT);
  if (N->D % 16 || N->DH != 16 || N->EW % 16 || N->GW % 16 || N->W % 16) { napi_throw_error(env, nullptr, "own net: sizes"); return nullptr; }
  auto ints = [&](napi_value x) { size_t m; const int32_t *p = arr<int32_t>(env, x, &m); return std::vector<int32_t>(p, p + m); }; N->offT = ints(v[3]); N->offS = ints(v[4]); N->ends = ints(v[5]); N->hexv = ints(v[6]); N->nT = N->offT.size(); N->nS = N->offS.size();
  { size_t m; const uint8_t *p = arr<uint8_t>(env, v[7], &m); N->pair.assign(p, p + m); }
  N->table = next(); N->table0 = next(); N->seat = next(); N->seat0 = next(); N->tile = next(); N->rob = next(); N->tile0 = next(); N->cornerTile = next(); N->corner = next(); N->corner0 = next(); N->tileCorner = next(); N->robCorner = next(); N->roadCorner = next(); N->road = next(); N->road0 = next();
  const int D = N->D, E = N->EW, W = N->W; auto lin = [&](int out, int in) { const float *a = next(), *b = next(); return N->lin(a, b, out, in); }; auto nor = [&]() { Norm x; x.g = next(); x.b = next(); return x; };
  N->inTable = lin(D, N->GW); N->inSeat = lin(D, E); N->inTile = lin(D, E); N->inCorner = lin(D, E); N->roadA = lin(D, D); N->roadB = lin(D, D); N->t1 = lin(W, 5 * D + N->GW); N->t2 = lin(W, W); N->misc = lin(N->nMisc, W); N->q = lin(7 * D, W); N->val = lin(1, W);
  const int NT = N->NT, NP = N->NP;
  for (int l = 0; l < N->L; l++) { Layer y; y.n1 = nor(); y.qkv = lin(3 * D, D); y.proj = lin(D, D); y.n2 = nor(); y.f1 = lin(N->FF, D); y.f2 = lin(D, N->FF); y.rel = next(); y.bias = N->make((size_t)N->H * NT * NP); for (int h = 0; h < N->H; h++) for (int a = 0; a < NT; a++) for (int b = 0; b < NP; b++) y.bias[((size_t)h * NT + a) * NP + b] = b < NT ? y.rel[h * 24 + N->pair[a * NT + b]] : -1e9f; N->lay.push_back(y); }
  N->outNorm = nor(); const int M = NP; N->t = N->make(M * D); N->nn = N->make(M * D); N->qq = N->make(M * pad(3 * D)); N->kp = N->make(M * D); N->vp = N->make(M * 16); N->s = N->make(M * NP); N->a = N->make(M * D); N->u = N->make(M * D); N->f = N->make(M * pad(N->FF));
  N->X = N->make(M * E); N->g = N->make(N->GW); N->rd = N->make(N->nE * D); N->ra = N->make(M * D); N->rs = N->make(M * D); N->pool = N->make(5 * D + N->GW); N->z = N->make(W); N->z2 = N->make(W); N->ms = N->make(pad(N->nMisc)); N->qv = N->make(pad(7 * D)); N->vl = N->make(16);
  nets.push_back(N); napi_value r; OK(napi_create_int32(env, (int)nets.size() - 1, &r)); return r;
}
static napi_value run(napi_env env, napi_callback_info info) { // run(number, x Uint8, out Float32)
  size_t argc = 3, a, b; napi_value v[3]; OK(napi_get_cb_info(env, info, &argc, v, nullptr, nullptr)); int32_t k; OK(napi_get_value_int32(env, v[0], &k)); Net *N = nets.at(k); const uint8_t *x = arr<uint8_t>(env, v[1], &a); float *o = arr<float>(env, v[2], &b);
  if (!x || !o || (int)a != N->nT + N->n * N->nS + 1 + N->nH + N->nV + N->nE || (int)b != 2 * N->nV + N->nE + N->nH + 2 * N->n + N->nMisc + 1) { napi_throw_error(env, nullptr, "own net: input does not fit"); return nullptr; }
  N->run(x, o); return nullptr;
}
NAPI_MODULE_INIT() { napi_value f; napi_create_function(env, "load", NAPI_AUTO_LENGTH, load, nullptr, &f); napi_set_named_property(env, exports, "load", f); napi_create_function(env, "run", NAPI_AUTO_LENGTH, run, nullptr, &f); napi_set_named_property(env, exports, "run", f); return exports; }
