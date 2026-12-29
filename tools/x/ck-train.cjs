// Trains the net of an expansion's Hard computer on the games of ck-data.cjs. No packages needed.
//   node tools/x/ck-train.cjs [--x ck|sea] --out net.json --h 48,16 [--epochs 8] [--lr 0.002] [--l2 0.00001] [--from old.json] [--soft 0.0] data/*.bin
// Every tenth game is kept apart to see how well the net judges games it never saw (logloss, lower is better).
'use strict';
const fs = require('fs'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const NF = require('../../' + require('./kits.cjs').kits[arg('x', 'ck')].ai).NF, W = NF + 3, files = process.argv.slice(2).filter(f => f.endsWith('.bin')), epochs = +arg('epochs', 8), lr0 = +arg('lr', 0.002), l2 = +arg('l2', 1e-5), B = 256;
const size = files.reduce((a, f) => a + Math.floor(fs.statSync(f).size / 4 / W), 0), max = +arg('max', 1e9), D = new Float32Array(Math.min(size, max) * W); let N = 0;
const starts = new Set(); for (const f of files) { const fd = fs.openSync(f, 'r'), rows = Math.min(Math.floor(fs.statSync(f).size / 4 / W), D.length / W - N); let done = 0; while (done < rows) { const k = Math.min(rows - done, 50000), b = Buffer.from(D.buffer, (N + done) * W * 4, k * W * 4); fs.readSync(fd, b, 0, b.length, done * W * 4); done += k; } fs.closeSync(fd); starts.add(N); N += rows; }
const train = [], test = []; for (let i = 0; i < N; i++) (Math.floor(D[i * W]) % 10 === 0 ? test : train).push(i);
let r = 12345; const rnd = () => { r = (r + 0x6d2b79f5) | 0; let t = Math.imul(r ^ (r >>> 15), 1 | r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sizes = [NF, ...String(arg('h', '48,16')).split(',').map(Number), 1], L = [];
const sd = new Float64Array(NF); { let m = new Float64Array(NF); const s = Math.min(N, 100000); for (let i = 0; i < s; i++) { const o = Math.floor(rnd() * N) * W + 3; for (let k = 0; k < NF; k++) { m[k] += D[o + k]; sd[k] += D[o + k] * D[o + k]; } } for (let k = 0; k < NF; k++) sd[k] = Math.max(0.05, Math.sqrt(Math.max(0, sd[k] / s - (m[k] / s) ** 2))); }
for (let l = 1; l < sizes.length; l++) { const a = sizes[l - 1], b = sizes[l], w = new Float32Array(b * (a + 1)); for (let j = 0; j < b; j++) for (let k = 0; k < a; k++) w[j * (a + 1) + k + 1] = (rnd() * 2 - 1) * Math.sqrt(3 / a) * (l === 1 ? 1 : 1); L.push({ a, b, w, g: new Float32Array(w.length), m: new Float32Array(w.length), v: new Float32Array(w.length), y: new Float32Array(b), d: new Float32Array(b) }); }
if (arg('from')) { const o = JSON.parse(fs.readFileSync(arg('from'), 'utf8')); let i = 0; L.forEach((q, l) => { for (let j = 0; j < q.b; j++) for (let k = 0; k <= q.a; k++) q.w[j * (q.a + 1) + k] = o.w[i++] / 1000 * (l === 0 && k ? sd[k - 1] : 1); }); }
const x = new Float32Array(NF), nz = new Int32Array(NF); let nn = 0;
function forward(i) { // inputs divided by their spread; put back into the weights at the end
  const o = i * W + 3; nn = 0; for (let k = 0; k < NF; k++) { const v = D[o + k]; x[k] = v / sd[k]; if (v) nz[nn++] = k; }
  let y = x; for (let l = 0; l < L.length; l++) { const { a, b, w, y: z } = L[l]; for (let j = 0; j < b; j++) { const at = j * (a + 1); let s = w[at]; if (l === 0) for (let q = 0; q < nn; q++) { const k = nz[q]; s += w[at + 1 + k] * x[k]; } else for (let k = 0; k < a; k++) s += w[at + 1 + k] * y[k]; z[j] = l === L.length - 1 || s > 0 ? s : 0.05 * s; } y = z; }
  return y[0];
}
function backward(e) { // e = p - result
  L[L.length - 1].d[0] = e;
  for (let l = L.length - 1; l >= 0; l--) { const { a, b, w, g, d } = L[l], P = l ? L[l - 1] : null; if (P) P.d.fill(0);
    for (let j = 0; j < b; j++) { const q = d[j]; if (!q) continue; const at = j * (a + 1); g[at] += q; if (P) for (let k = 0; k < a; k++) { g[at + 1 + k] += q * P.y[k]; P.d[k] += q * w[at + 1 + k]; } else for (let z = 0; z < nn; z++) { const k = nz[z]; g[at + 1 + k] += q * x[k]; } }
    if (P) for (let k = 0; k < a; k++) if (P.y[k] < 0) P.d[k] *= 0.05; }
}
const sig = z => 1 / (1 + Math.exp(-z)), loss = I => { let s = 0; for (const i of I) { const p = Math.min(1 - 1e-6, Math.max(1e-6, sig(forward(i)))); s -= D[i * W + 1] ? Math.log(p) : Math.log(1 - p); } return s / I.length; };
let step = 0; const total = epochs * Math.floor(train.length / B), t0 = Date.now(), base = (() => { let s = 0; for (const i of test) s += D[i * W + 1]; const p = s / test.length; return -(p * Math.log(p) + (1 - p) * Math.log(1 - p)); })();
console.log(`${N} positions from ${files.length} files, ${test.length} apart, net ${sizes}, guessing the average: ${base.toFixed(4)}`);
function save() { const w = []; L.forEach((q, l) => { for (let j = 0; j < q.b; j++) for (let k = 0; k <= q.a; k++) w.push(Math.round(1000 * q.w[j * (q.a + 1) + k] / (l === 0 && k ? sd[k - 1] : 1))); }); fs.writeFileSync(arg('out'), JSON.stringify({ nf: NF, h: sizes.slice(1, -1), w })); }
// --td 0.7: learn less from who won in the end and more from what the net says later in the same game (1 = only who won)
const td = +arg('td', 1), Y = new Float32Array(N); for (let i = 0; i < N; i++) Y[i] = D[i * W + 1];
function targets() { const next = new Map(); for (let i = N - 1; i >= 0; i--) { const id = D[i * W], n = next.get(id), v = sig(forward(i)); if (n) Y[i] = td * n.y + (1 - td) * n.v; next.set(id, { y: Y[i], v }); if (starts.has(i)) next.clear(); } } // (another file may use the same game numbers) // rows of one game and seat stand in order of time
for (let ep = 0; ep < epochs; ep++) {
  if (td < 1 && (arg('from') || ep >= 2)) targets(); // a new net first learns who won, or it would teach itself noise
  for (let i = train.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = train[i]; train[i] = train[j]; train[j] = t; }
  let s = 0; for (let b = 0; b + B <= train.length; b += B) {
    for (let q = b; q < b + B; q++) { const i = train[q], p = sig(forward(i)), e = p - Y[i]; s += e * e; backward(e); }
    step++; const lr = lr0 * Math.min(1, step / 200) * 0.5 * (1 + Math.cos(Math.PI * step / total)), c1 = 1 - Math.pow(0.9, step), c2 = 1 - Math.pow(0.999, step);
    for (const { w, g, m, v } of L) for (let k = 0; k < w.length; k++) { const G = g[k] / B + l2 * w[k]; g[k] = 0; m[k] = 0.9 * m[k] + 0.1 * G; v[k] = 0.999 * v[k] + 0.001 * G * G; w[k] -= lr * (m[k] / c1) / (Math.sqrt(v[k] / c2) + 1e-8); }
  }
  console.log(`round ${ep + 1}: squared error ${(s / train.length).toFixed(4)}, apart ${loss(test).toFixed(4)}, ${((Date.now() - t0) / 1000).toFixed(0)} s`); save();
}
