// The tools of docs/master-plan.md: which network a player gets, who the robber-hater goes for, and the reader of the results.
//   node --test tests/master.test.js     (FAULT=net|target|pool|cut|worlds|stage|seal: each must fail)
'use strict';
const test = require('node:test'), assert = require('node:assert'), M = require('../tools/own/master.js'), D = require('../tools/own/deep-part.js'), G = require('../tools/own/games.js'), { mulberry } = require('./arena.js'), FAULT = process.env.FAULT;

test('every player gets the network its settings name; bots and GS none', () => {
  const c = { players: { plain: { limits: [2, 99] }, lookA: { net: FAULT === 'net' ? undefined : 'A', plans: {} } }, nets: { A: { run: 1, artifact: 'net-A', sha256: 'x' } } }, f = x => D.playerName(x, c).replace(/\\/g, '/');
  assert.match(f('own@plain'), /^own@plain:.*\/net\/net\.bin$/); assert.match(f('own@lookA'), /^own@lookA:.*\/nets\/A\/net\.bin$/); assert.strictEqual(f('gs'), 'gs'); assert.strictEqual(f('tests/bots/robber-hater.js:hard'), 'tests/bots/robber-hater.js:hard');
  assert.throws(() => D.playerName('own@lookX', { players: { lookX: { net: 'X' } }, nets: {} }), /no network/);
});

test('the robber-hater is told the seat after its own, in every seat; nobody else is told one', () => {
  const T = require('../tools/own/teacher.js'), table = T.table, got = []; T.table = (seats, seed, ports, extra) => { const x = extra ? [0, 1, 2, 3].map(q => extra(q)) : []; got.push(x.map(y => (FAULT === 'target' ? 0 : y.target))); return { winner: 0, turns: 1, stats: [0, 1, 2, 3].map(() => ({ deal: 0, offer: 0, got: [0], spent: 0 })), players: [0, 1, 2, 3].map(() => ({ dev: {}, vp: 0 })), vOwner: [], vLevel: [] }; };
  const E = require('../js/engine.js'), vp = E.vp; E.vp = () => 0;
  try { G.play({ a: 'tests/bots/robber-hater.js:hard', b: 'hard', ports: 'ours', seed: 1, from: 0, to: 4 }); } finally { T.table = table; E.vp = vp; }
  const u = undefined; assert.deepStrictEqual(got, [[1, u, u, u], [u, 2, u, u], [u, u, 3, u], [u, u, u, 0]]);
});

// made-up results: the new player wins `more` of the games today's lost
function parts(more, seed) { const rng = mulberry(seed), l = []; for (const s of SETS) for (const [q, n] of Object.entries(s.seeds)) { const t = [], a = []; for (let g = 0; g < n; g++) { const w = rng() < 0.37 ? 1 : 0; t.push([g, w, 0, 0, 0, 0, 0, 0, 0]); a.push([g, w || rng() < more[s.b] ? 1 : 0, 0, 0, 0, 0, 0, 0, 0]); } l.push({ a: 'own@look16:x', b: s.b === 'plain' ? 'own@plain:x' : s.b, seed: +q, rows: t }, { a: 'own@lookA:y', b: s.b === 'plain' ? 'own@plain:x' : s.b, seed: +q, rows: a }); } return l; }
const SETS = M.SETS;
test('A2: 16,000 games a side; the pooled difference is the average over all games, a missing game stops it', () => {
  assert.strictEqual(SETS.reduce((a, s) => a + Object.values(s.seeds).reduce((x, y) => x + y, 0), 0), 16000); assert.strictEqual(SETS.reduce((a, s) => a + s.weight, 0), 1);
  const l = parts({ plain: 0.1, gs: 0.05, v42: 0 }, 3), r = M.pooled(l, 'lookA', 'look16', FAULT === 'pool' ? SETS.map(s => ({ ...s, weight: 1 / 3 })) : undefined); let d = 0; for (const x of l) d += (x.a.startsWith('own@lookA') ? 1 : -1) * x.rows.reduce((a, y) => a + y[1], 0);
  assert.ok(Math.abs(r.pooled.difference - 100 * d / 16000) < 0.006, JSON.stringify(r)); assert.ok(r.pass && r.each.v42.difference === 0 && r.pooled.low > 0);
  const same = M.pooled(parts({ plain: 0, gs: 0, v42: 0 }, 3), 'lookA', 'look16'); assert.ok(!same.pass);
  l[3].rows.pop(); assert.throws(() => M.pooled(l, 'lookA', 'look16'), /not complete/);
});
// the games of a stage's entries, as its jobs would save them; win(new player?, game, against) = 0 or 1
function a4(stage, win) {
  const l = []; for (const e of require('../tools/own/entries.js').entries('3918707', stage)) { assert.ok(e.jobs <= 4 && e.config.sealed); for (const p of D.split(e.config.parts)) { const x = e.config.players[p.a.slice(4)]; assert.deepStrictEqual([x.limits, x.everyone, x.looks, x.net], [[2, 99], [2, 99], 12, undefined]); l.push({ a: p.a + ':x', b: p.b.startsWith('own@') ? p.b + ':x' : p.b, seed: p.seed, rows: Array.from({ length: p.range[1] - p.range[0] }, (_, i) => [p.range[0] + i, win(p.a === 'own@lookD', p.range[0] + i, p.b), 0, 0, 0, 0, 0, 0, 0]) }); } }
  return l;
}
test('A4: today at 24 worlds against lookD; the two stages together play every game of the bar once a side', () => {
  const P = require('../tools/own/entries.js').entries('3918707', 'a4-1')[0].config.players, set = require('../tools/own/sets/clock24.json'), w = ({ note, ...x }) => x;
  assert.deepStrictEqual(P.look24.plans, { all: { ...w(set['today, 24 worlds']), ...(FAULT === 'worlds' ? { worlds: 16 } : {}) } });
  const { by, ...all } = set.lookD; assert.deepStrictEqual(Object.keys(P.lookD.plans).sort(), ['all', ...Object.keys(by)].sort()); assert.deepStrictEqual(P.lookD.plans.all, all); for (const k in by) assert.deepStrictEqual(P.lookD.plans[k], { ...all, ...by[k] });
  const win = (n, g) => (n ? (g % 4 ? 1 : 0) : g % 2), one = a4('a4-1', win), two = a4('a4-2', win); if (FAULT === 'cut') two[0].rows.pop();
  const r = M.pooled([...one, ...two], 'lookD', 'look24', M.A4); assert.deepStrictEqual(Object.values(r.each).map(e => e.games), [8000, 4000, 4000]);
  assert.throws(() => M.pooled(one, 'lookD', 'look24', M.A4), /not complete/);
});
test('A4, stage 1: STOP only below 0, GO ON at 0 and above, weighted as the bar is, and nothing else is said', () => {
  const at = (v51, gs, v42) => a4('a4-1', (n, g, b) => (g % 100 < 40 + (n ? (b === 'gs' ? gs : b === 'v42' ? v42 : v51) : 0) ? 1 : 0)), say = l => (FAULT === 'stage' ? (M.pooled(l, 'lookD', 'look24', M.A4_FIRST).pass ? 'GO ON' : 'STOP') : M.stage1(l));
  assert.strictEqual(say(at(0, 0, 0)), 'GO ON'); assert.strictEqual(say(at(-1, 0, 1)), 'STOP'); assert.strictEqual(say(at(1, -1, -1)), 'GO ON'); assert.strictEqual(say(at(2, -3, -2)), 'STOP');
  const tiny = at(0, 0, 0), x = tiny.find(y => y.a.startsWith('own@lookD') && y.b === 'gs').rows.find(y => y[1]); x[1] = 0; assert.strictEqual(say(tiny), 'STOP');
  const hole = at(0, 0, 0); hole[2].rows.pop(); assert.throws(() => M.stage1(hole), /not complete/);
});
test('A4: a sealed run says which games it has, never how they went', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sealed-')), root = path.join(__dirname, '..');
  const run = sealed => { fs.mkdirSync(path.join(dir, '.github'), { recursive: true }); fs.writeFileSync(path.join(dir, '.github/deep-run.json'), JSON.stringify({ sealed, parts: [] })); fs.mkdirSync(path.join(dir, 'parts/p'), { recursive: true }); fs.writeFileSync(path.join(dir, 'parts/p/part-p.json'), JSON.stringify({ kind: 'games', id: 'p', a: 'own@lookD:x', b: 'gs', seed: 5198, rows: [0, 1, 2, 3].map(g => [g, 1, 0, 10, 50, 0, 0, 20, 20]) })); return require('child_process').execFileSync(process.execPath, [path.join(root, 'tools/own/deep-part.js'), '--merge', 'parts'], { cwd: dir, encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: '' } }); };
  try { const t = run(FAULT !== 'seal'); assert.match(t, /lookD vs gs, seed 5198: 4 games, 0 to 3/); assert.doesNotMatch(t, /%|win/i); assert.match(run(false), /100%/); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('A2: worse for sure against one opponent = not passed, whatever the sum says', () => {
  const l = parts({ plain: 0.2, gs: 0.2, v42: 0 }, 4); for (const x of l) if (x.b === 'v42' && x.a.startsWith('own@lookA')) x.rows.forEach(r => { if (r[0] % 10 === 0) r[1] = 0; });
  const r = M.pooled(l, 'lookA', 'look16'); assert.ok(r.pooled.low > 0 && r.each.v42.high < 0 && !r.pass, JSON.stringify(r));
});
