// The notes on every look (tools/own/look-kinds.js).   node --test tests/look-kinds.test.js   (FAULT=fair: judged by the worlds it was chosen by: must fail)
'use strict';
const test = require('node:test'), assert = require('node:assert'), { note, tally } = require('../tools/own/look-kinds.js'), D = require('../js/own/own-deep.js'), { mulberry } = require('./arena.js'), FAULT = process.env.FAULT;
const C = [{ a: 1, p: 0.5 }, { a: 2, p: 0.3 }, { a: 3, p: 0.1 }, { a: 4, p: 0.05 }], plan = { worlds: 8, c: 0.01, halve: true };
// many looks at answers whose real worth is known: one = the gain of the second answer
function looks(one, n) { const rng = mulberry(5), out = []; for (let g = 0; g < n; g++) { const r = D.rank(C.map(c => c.p), plan, i => (i === 1 ? one : 0) + 0.3 * (rng() + rng() + rng() - 1.5)), x = note({ kind: 'end', turn: 3, C, q: r.q, best: C[r.best].a }, plan.c); if (FAULT === 'fair') x[7] = x[6]; assert.strictEqual(x[5], r.best ? 1 : 0); out.push([g * 4, [x]]); } return tally(out, y => [y[0]])[0]; }
test('no answer is better: the gain seen is luck, the fair gain is 0', () => { const t = looks(0, 20000); assert.ok(t.seen > 3, 'seen ' + t.seen); assert.ok(Math.abs(t.fair) < 1.5 * t.margin && t.margin < 0.5, `fair ${t.fair} +- ${t.margin}`); });
test('a better answer is found: a fair gain below its real 20 points, but near', () => { const t = looks(0.2, 5000); assert.ok(t.fair > 10 && t.fair < 20, 'fair ' + t.fair); assert.ok(t.changed > 60); });
