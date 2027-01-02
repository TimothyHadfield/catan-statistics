// The clocked form in a headless browser (tools/x/tb-look-page.mjs) is the same player as in Node: with 8 tables and no clock it gives the same
// moves, the same answers compared, and the same numbers behind them to a billionth (the last digit differs: the browser rounds exp() otherwise).
// FAULT=order (answers of two made-up games change places in the browser) must fail.
import test from 'node:test'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import { open } from '../tools/x/tb-look-page.mjs';
const require = createRequire(import.meta.url), G = require('../tools/x/tb-look-page-game.cjs'), SET = { seed: 72, each: +process.env.EACH || 4, step: 7 };
const near = (x, y) => JSON.stringify(x, (k, v) => (typeof v === 'number' ? 0 : v)) === JSON.stringify(y, (k, v) => (typeof v === 'number' ? 0 : v)) && x.flat(9).every((v, i) => typeof v !== 'number' || Math.abs(v - y.flat(9)[i]) < 1e-9);
const same = (a, b) => { const [x, y] = [a, b].map(s => JSON.parse(s)); return JSON.stringify(x.slice(0, 3)) === JSON.stringify(y.slice(0, 3)) && (!x[3] || !y[3] ? x[3] === y[3] : x[3][0] === y[3][0] && JSON.stringify(x[3][1]) === JSON.stringify(y[3][1]) && x[3][3] === y[3][3] && near(x[3][2], y[3][2])); };

test('browser and Node: the same moves and numbers on all six boards', async () => {
  const P = await open();
  try {
    const a = await G.moves(null, SET), b = await P.page.evaluate(async ([o, fault]) => { const C = await window.TBTEST.crew(2, window.TBURL, fault); const r = await window.TBTEST.moves(C, o); C.close(); return r; }, [SET, process.env.FAULT || '']);
    const looks = a.filter(x => !x.endsWith(',null]')).length, off = a.map((x, i) => i).filter(i => !same(a[i], b[i])); console.log(`${a.length} decisions, ${looks} with a look, ${off.length} different`);
    assert.ok(a.length >= 20 && looks >= 15, `${a.length} decisions, ${looks} looks`); assert.strictEqual(b.length, a.length); assert.strictEqual(off.length, 0, off.length && a[off[0]] + '\n' + b[off[0]]); assert.deepStrictEqual(P.errs, []);
  } finally { await P.close(); }
});
