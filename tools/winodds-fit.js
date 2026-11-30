// Fit the win-odds weights to the simulated games (tools/winodds-sim.js) and measure them on separate
// test starts that were played out 100 times each. Writes js/winodds-model.js (GENERATED, do not edit).
//   node tools/winodds-fit.js <dataDir>     (dataDir holds train{3,4,5,6}.jsonl and test{3,4,5,6}.jsonl)
const fs = require('fs'), path = require('path');
const WO = require('../js/winodds.js');
const dir = process.argv[2];
const NS = [3, 4, 5, 6];
const readL = f => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(r => r.K > 0)
  .map(r => Object.assign(r, { x: r.x.map(WO.extend) })) : []);
const train = NS.flatMap(n => readL(path.join(dir, `train${n}.jsonl`)));
const test = NS.flatMap(n => readL(path.join(dir, `test${n}.jsonl`)));
const F = WO.FEATS.length;

// standardise on the training rows
const all = train.flatMap(r => r.x);
const mean = WO.FEATS.map((_, k) => all.reduce((a, x) => a + x[k], 0) / all.length);
const sd = WO.FEATS.map((_, k) => Math.sqrt(all.reduce((a, x) => a + (x[k] - mean[k]) ** 2, 0) / all.length) || 1);

// softmax over seats: s_i = beta . z_i + seat_n[i]; maximise sum_i wins_i log P_i (minus a small L2)
function probs(r, beta, seat, use) {
  const s = r.x.map((x, i) => x.reduce((a, v, k) => a + (use[k] ? (v - mean[k]) / sd[k] * beta[k] : 0), 0) + (seat[r.n] ? seat[r.n][i] : 0));
  const top = Math.max(...s), e = s.map(v => Math.exp(v - top)), t = e.reduce((a, b) => a + b, 0);
  return e.map(v => v / t);
}
function fit(rows, use, useSeat = true, iters = 3000) {
  const beta = new Array(F).fill(0), seat = {}; NS.forEach(n => { seat[n] = new Array(n).fill(0); });
  const mB = new Array(F).fill(0), vB = new Array(F).fill(0), mS = {}, vS = {};
  NS.forEach(n => { mS[n] = new Array(n).fill(0); vS[n] = new Array(n).fill(0); });
  const lr = 0.05, L2 = 1e-3, b1 = 0.9, b2 = 0.999;
  const G = rows.reduce((a, r) => a + r.K, 0);
  for (let it = 1; it <= iters; it++) {
    const gB = new Array(F).fill(0), gS = {}; NS.forEach(n => { gS[n] = new Array(n).fill(0); });
    rows.forEach(r => {
      const P = probs(r, beta, seat, use);
      r.x.forEach((x, i) => {
        const d = r.w[i] - r.K * P[i]; // gradient of the log-likelihood wrt s_i
        for (let k = 0; k < F; k++) if (use[k]) gB[k] += d * (x[k] - mean[k]) / sd[k];
        if (useSeat && i > 0) gS[r.n][i] += d;
      });
    });
    for (let k = 0; k < F; k++) {
      if (!use[k]) continue;
      const g = -gB[k] / G + L2 * beta[k];
      mB[k] = b1 * mB[k] + (1 - b1) * g; vB[k] = b2 * vB[k] + (1 - b2) * g * g;
      beta[k] -= lr * (mB[k] / (1 - b1 ** it)) / (Math.sqrt(vB[k] / (1 - b2 ** it)) + 1e-8);
    }
    if (useSeat) NS.forEach(n => { for (let i = 1; i < n; i++) {
      const g = -gS[n][i] / G;
      mS[n][i] = b1 * mS[n][i] + (1 - b1) * g; vS[n][i] = b2 * vS[n][i] + (1 - b2) * g * g;
      seat[n][i] -= lr * (mS[n][i] / (1 - b1 ** it)) / (Math.sqrt(vS[n][i] / (1 - b2 ** it)) + 1e-8);
    } });
  }
  return { beta, seat };
}

// measures on test starts (each played out K ~ 100 times): f_i = share of those games seat i won
function measure(rows, pr) {
  let brier = 0, brierU = 0, games = 0, se = 0, noise = 0, abs = 0, cells = 0, favWins = 0, favTop = 0, ll = 0;
  const bins = Array.from({ length: 10 }, () => ({ p: 0, f: 0, c: 0 }));
  rows.forEach(r => {
    const P = pr(r), n = r.n, f = r.w.map(w => w / r.K);
    // per game Brier, averaged over the K games: sum_i P_i^2 - 2 P_i f_i + f_i
    brier += r.K * P.reduce((a, p, i) => a + p * p - 2 * p * f[i] + f[i], 0);
    brierU += r.K * P.reduce((a, _, i) => a + 1 / n / n - 2 / n * f[i] + f[i], 0);
    ll += r.w.reduce((a, w, i) => a - w * Math.log(Math.max(1e-9, P[i])), 0);
    games += r.K;
    P.forEach((p, i) => {
      se += (p - f[i]) ** 2; noise += f[i] * (1 - f[i]) / (r.K - 1); abs += Math.abs(p - f[i]); cells++;
      const b = bins[Math.min(9, Math.floor(p * 10))]; b.p += p; b.f += f[i]; b.c++;
    });
    const fav = P.indexOf(Math.max(...P));
    favWins += r.w[fav]; if (f[fav] === Math.max(...f)) favTop++;
  });
  return {
    starts: rows.length, games, brier: brier / games, brierUniform: brierU / games, skill: 1 - brier / brierU, logloss: ll / games,
    mae: abs / cells, rmseVsSim: Math.sqrt(se / cells), rmseTrue: Math.sqrt(Math.max(0, se - noise) / cells),
    favWinShare: favWins / games, favIsTop: favTop / rows.length,
    calib: bins.filter(b => b.c).map((b, i) => ({ pred: +(b.p / b.c * 100).toFixed(1), won: +(b.f / b.c * 100).toFixed(1), n: b.c })),
  };
}

const useAll = WO.FEATS.map(() => true);
const usePips = WO.FEATS.map(k => ['wood', 'brick', 'sheep', 'wheat', 'ore'].includes(k));
const m = fit(train, useAll);
const pipsOnly = fit(train, usePips, false);
const seatOnly = fit(train, WO.FEATS.map(() => false));
const out = { trainStarts: train.length, trainGames: train.reduce((a, r) => a + r.K, 0), byN: {} };
NS.forEach(n => {
  const rows = test.filter(r => r.n === n); if (!rows.length) return;
  out.byN[n] = {
    model: measure(rows, r => probs(r, m.beta, m.seat, useAll)),
    pipsOnly: measure(rows, r => probs(r, pipsOnly.beta, pipsOnly.seat, usePips)),
    seatOnly: measure(rows, r => probs(r, seatOnly.beta, seatOnly.seat, seatOnly.beta.map(() => false))),
  };
});
const r3 = x => +x.toFixed(3);
console.log('beta', Object.fromEntries(WO.FEATS.map((k, i) => [k, r3(m.beta[i])])));
console.log('seat', JSON.stringify(Object.fromEntries(NS.map(n => [n, m.seat[n].map(r3)]))));
NS.forEach(n => { const b = out.byN[n]; if (!b) return; ['model', 'pipsOnly', 'seatOnly'].forEach(k => { const x = b[k]; console.log(n + 'p', k.padEnd(8), 'skill', r3(x.skill), 'brier', r3(x.brier), 'unif', r3(x.brierUniform), 'mae', r3(x.mae), 'rmseTrue', r3(x.rmseTrue), 'fav wins', r3(x.favWinShare), 'favTop', r3(x.favIsTop)); }); console.log('   calib', JSON.stringify(b.model.calib)); });

const acc = Object.fromEntries(Object.entries(out.byN).map(([n, b]) => [n, { starts: b.model.starts, games: b.model.games, skill: r3(b.model.skill), mae: r3(b.model.mae), rmseTrue: r3(b.model.rmseTrue), favWinShare: r3(b.model.favWinShare), calib: b.model.calib }]));
const model = { generated: new Date().toISOString().slice(0, 10), trainStarts: out.trainStarts, trainGames: out.trainGames,
  feats: WO.FEATS, mean: mean.map(x => +x.toFixed(4)), sd: sd.map(x => +x.toFixed(4)), beta: m.beta.map(x => +x.toFixed(4)),
  seat: Object.fromEntries(NS.map(n => [n, m.seat[n].map(x => +x.toFixed(4))])), acc };
const js = `// GENERATED by node tools/winodds-fit.js (${model.generated}) from ${model.trainGames} simulated games; do not edit.\n` +
  `// Win-odds weights for js/winodds.js and their measured accuracy on separate test starts (docs/win-odds-plan.md).\n` +
  `(function (root) { const M = ${JSON.stringify(model)};\n  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.CatanWinModel = M; })(typeof window !== 'undefined' ? window : globalThis);\n`;
if (!process.argv.includes('--dry')) fs.writeFileSync(path.join(__dirname, '..', 'js', 'winodds-model.js'), js);
fs.writeFileSync(path.join(dir, 'fit-report.json'), JSON.stringify(out, null, 1));
