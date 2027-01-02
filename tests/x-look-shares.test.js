// The arena seat that plays as the clock would let it (tools/x/ck-arena.cjs --look ... --shares ...): every look draws 8, 4 or 0 tables.
// docs/expansions/tb-look-log.md, step 9. FAULT=share|seed|hard plants a fault: the test named beside it must fail.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const LT = require('../tools/x/look-tables.cjs'), FAULT = process.env.FAULT, FORM = 'mover=light,worlds=8,top=4,rounds=1', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'shares-'));
const REAL = 'traders:221/62/78,attack:385/38/21,fish:497/24/0,none:144/2/0,rivers:234/3/2,caravans:196/9/1';
let k = 0; const arena = (...args) => new Promise((ok, no) => { const out = path.join(DIR, ++k + '.json'); let t = ''; const c = spawn(process.execPath, [path.join(__dirname, '../tools/x/ck-arena.cjs'), '--x', 'tb', '--b', 'js/x/tb-ai.js', '--trail', '--out', out, ...args.map(String)], { windowsHide: true, env: Object.assign({}, process.env, FAULT && { NODE_OPTIONS: '--require ' + JSON.stringify(path.join(__dirname, 'x-look-shares-fault.cjs')) }) }); c.stdout.on('data', d => { t += d; }); c.stderr.on('data', d => { t += d; }); c.on('exit', e => (e ? no(new Error(t.slice(-1500))) : ok(JSON.parse(fs.readFileSync(out, 'utf8'))))); });
const bare = R => { const r = JSON.parse(JSON.stringify(R)); for (const x of ['msA', 'msB', 'maxA', 'slow', 'look', 'ownTurns', 'drawn']) delete r[x]; return r; };
if (FAULT) require('./x-look-shares-fault.cjs');

test('the drawn shares match the setting, on every board; a wrong setting is refused (FAULT=share)', () => {
  const S = LT.sharesOf(REAL), N = 2000; assert.deepStrictEqual(S.traders, [221, 62, 78]);
  for (const b of Object.keys(S)) { const sum = S[b][0] + S[b][1] + S[b][2], got = [0, 0, 0]; for (let g = 0; g < N; g++) { const c = LT.drawn(S[b], (Math.imul(902, 73856093) ^ Math.imul(g + 1, 19349663)) >>> 0); for (let i = 0; i < 40; i++) { const y = c.plan('turn', 4), n = y ? y.worlds : 0; got[n === 8 ? 0 : n === 4 ? 1 : 2]++; } assert.strictEqual(c.counts.t8 + c.counts.t4 + c.counts.t0, 40); }
    got.forEach((x, i) => { const p = S[b][i] / sum, sd = Math.sqrt(N * 40 * p * (1 - p)); assert.ok(Math.abs(x - N * 40 * p) <= 4.5 * sd, `${b}: share ${i} is ${(x / N / 40).toFixed(4)}, wanted ${p.toFixed(4)}`); }); }
  for (const bad of ['traders:1/2', 'traders:0/0/0', 'traders:1/-1/2', 'a:1/1/1,a:1/1/1', 'x']) assert.throws(() => LT.sharesOf(bad), /shares/);
});

test('the same seed gives the same games, move by move, and the looks get what was drawn (FAULT=seed)', async () => {
  const args = ['--seed', 917, '--range', 0, 2, '--scen', 'none', '--look', FORM, '--shares', '2/1/1'], [a, b] = await Promise.all([arena(...args), arena(...args)]);
  assert.deepStrictEqual(bare(a), bare(b)); assert.deepStrictEqual(a.drawn, b.drawn); const d = a.drawn.none; assert.strictEqual(a.refused, 0); assert.ok(d.t8 > 5 && d.t4 > 5 && d.t0 > 5, JSON.stringify(d));
  assert.strictEqual(a.look.looks, d.t8 + d.t4, 'looks with tables'); assert.strictEqual(a.look.none, d.t0, 'looks without');
});

test("shares 0/0/1 play exactly like plain Hard on every board, 8/4 don't (FAULT=hard)", async () => {
  const at = ['--seed', 917, '--range', 0, 24], [none, hard, some] = await Promise.all([arena(...at, '--look', FORM, '--shares', '0/0/1'), arena(...at), arena('--seed', 917, '--range', 0, 1, '--look', FORM, '--shares', '1/1/0')]);
  assert.strictEqual(Object.keys(hard.maps).length, 6); assert.ok(none.look.none > 300); assert.strictEqual(none.look.looks, 0); assert.deepStrictEqual(bare(none), bare(hard)); assert.notStrictEqual(some.trail.g0, hard.trail.g0);
});

test.after(() => fs.rmSync(DIR, { recursive: true, force: true }));
