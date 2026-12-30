// How long one question takes, and do two forms of the net agree?  node tools/look/netspeed.js [--positions 150] [--rounds 3]
// Forms: plain JS, own-net.js with SIMD, and own-fast.js's two (when built). Positions: every question of games of four v5.1.
'use strict';
const fs = require('fs'), path = require('path'), K = require('./kit.js'), N = require('../../js/own/own-encode.js'), v = process.argv, opt = (k, d) => (v.includes('--' + k) ? +v[v.indexOf('--' + k) + 1] : d);
const buf = K.weights(), most = opt('positions', 150), rounds = opt('rounds', 3), base = K.Net.load(buf, { simd: true }), X = []; let seen = 0;
const plain = K.P.make(K.P.brain({ run(x, g, n) { if (seen++ % 7 === 0) X.push(x); return base.run(x, g, n); } }), K.LIMITS);
for (let seed = 9001; X.length < most; seed++) { let st = K.newGame(seed); const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() })); while (st.phase !== 'over' && X.length < most) { const p = K.D.actor(st); st = K.E.apply(st, p, plain.choose(st, p, null, ctx[p])); for (let s = 0; s < 4; s++) plain.observe(st, s, ctx[s]); } }
const forms = { js: K.Net.load(buf, { simd: false }), simd: base }, f = path.join(__dirname, '../../js/own/own-fast.js');
if (fs.existsSync(f)) { const F = require(f); forms.fast = F.load(buf, { relaxed: false }); forms.relaxed = F.load(buf, { relaxed: true }); }
const time = {}, far = {}, picks = {}, want = X.map(x => forms.js.run(x, K.E.G, 4));
if (v.includes('--other')) forms.other = require(path.resolve(v[v.indexOf('--other') + 1])).load(buf, { simd: true }); // another own-net.js, for a comparison
if (v.includes('--nojs')) delete forms.js;
// the forms take turns on one position and its best of so many tries counts: other work on the machine hardly shows then
for (const k in forms) if (forms[k]) { time[k] = 0; for (const x of X) forms[k].run(x, K.E.G, 4); }
for (const x of X) { const b = {}; for (let r = 0; r < rounds; r++) for (const k in time) { const t = performance.now(); forms[k].run(x, K.E.G, 4); b[k] = Math.min(b[k] || 1e9, performance.now() - t); } for (const k in b) time[k] += b[k] / X.length; }
for (const k in forms) { if (!forms[k]) { far[k] = 'not in this browser'; continue; } far[k] = 0; picks[k] = 0; X.forEach((x, i) => { const a = forms[k].run(x, K.E.G, 4), b = want[i], top = l => l.reduce((m, y, j) => (y > l[m] ? j : m), 0); far[k] = Math.max(far[k], Math.abs(a.value - b.value)); a.logits.forEach((y, j) => { const d = Math.abs(y - b.logits[j]); if (!(d <= far[k])) far[k] = d; }); if (top(a.logits) !== top(b.logits)) picks[k]++; }); }
console.log(JSON.stringify({ positions: X.length, msBest: Object.fromEntries(Object.entries(time).map(([k, t]) => [k, +t.toFixed(3)])), farthestFromJS: far, otherTop: picks }));
module.exports = { N };
