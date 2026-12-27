// The expansion hooks (docs/expansions/API.md), driven by the demo expansion (tests/x-base-demo.cjs).
'use strict';
const { test } = require('node:test'), assert = require('node:assert');
const K = require('./x-base-kit.cjs'), demo = require('./x-base-demo.cjs');
const { E, CG, copy } = K;
const game = (x, more, n, seed) => K.start({ rules: Object.assign({ x }, more), n: n || 4, seed: seed || 5 });

test('50 whole games of random legal moves, with save and reload, reach every hook', () => {
  const T = {}, P = {}; let seen = 0;
  for (let i = 0; i < 50; i++) {
    const x = { vp: 7 }; if (i % 5 === 1) x.rounds = 3; if (i % 5 === 2) x.ghost = true; if (i % 5 === 3) x.plain = true;
    const g = K.playRandom({ rules: { x: { demo: x }, friendly: i % 4 === 0 }, n: 3 + (i % 4), seed: 100 + i });
    for (const [a, b] of [[T, g.types], [P, g.phases]]) for (const k of Object.keys(b)) a[k] = (a[k] || 0) + b[k];
    seen += g.st.x.demo.seen;
    if (g.st.turns < g.st.rules.maxTurns) assert.ok(E.vp(g.st, g.st.winner) >= 7);
    assert.strictEqual(g.st.x.demo.winner, g.st.winner, 'won event');
  }
  assert.ok(seen > 20, 'hidden tiles were turned over: ' + seen);
  for (const k of demo.on.map(k => 'on.' + k).concat(demo.wrap.map(k => 'wrap.' + k), ['init', 'hide', 'mine', 'card', 'boat', 'setupNext', 'swap', 'freeRoad', 'robberTake', 'endTurn', 'pirate', 'pick', 'gift', 'asknow', 'wink'])) assert.ok(demo.calls[k] > 0, k + ' never ran');
  for (const k of ['road', 'settle', 'city', 'buy', 'play', 'bank', 'offer', 'answer', 'deal', 'robber', 'discard', 'roll', 'end', 'demo.boat', 'demo.swap', 'demo.pirate', 'demo.pick', 'demo.gift', 'demo.wink', 'demo.sail', 'demo.drift', 'demo.dock']) assert.ok(T[k] > 0, k + ' never played');
  for (const k of ['setup', 'roll', 'main', 'build', 'robber', 'discard', 'trade', 'roads', 'demo.pick', 'demo.gift']) assert.ok(P[k] > 0, 'phase ' + k);
});

test('the computers finish games with an expansion on, nearly always with moves of their own', () => {
  for (let i = 0; i < 6; i++) {
    const g = K.playComputers({ rules: { x: { demo: i === 5 ? { plain: true } : {} } }, n: 3 + (i % 4), seed: 40 + i, levels: ['hard', 'medium', 'hard', 'easy', 'medium', 'hard'] });
    assert.ok(g.refused <= g.moves * 0.06, `${g.refused} of ${g.moves} refused, last ${JSON.stringify(g.lastRefused)}`);
    assert.ok(E.vp(g.st, g.st.winner) >= 10);
  }
});

test('nothing on, or everything switched off = the plain base game', () => {
  const seats = () => [0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), plain = E.newGame(seats(), {}, 9);
  for (const x of [{}, { demo: false }, { demo: null, ck: 0 }]) { const st = E.newGame(seats(), { x }, 9); assert.deepStrictEqual(st, plain); assert.ok(!('x' in st) && !('x' in st.rules)); }
  assert.throws(() => E.newGame(seats(), { x: { ep: {} } }, 9), /not loaded/);
});

test('hidden things stay hidden until the game is over', () => {
  const st = game({ demo: {} }), v = E.view(st);
  assert.ok(!JSON.stringify(v).includes('secret')); assert.ok(v.x.demo.hid.every(Number.isInteger), 'only where, not what');
  const mine = CG.merge(v, copy(CG.game.privateView(st, 2)), 2);
  assert.deepStrictEqual(mine.x.demo.me, { secret: st.x.demo.secret[2] });
  assert.deepStrictEqual(CG.seatView(st, 2).x.demo.me, { secret: st.x.demo.secret[2] });
  const g = K.playRandom({ rules: { x: { demo: { vp: 5 } } }, n: 3, seed: 3 }); assert.ok(E.view(g.st).x.demo.secret);
});

test('the base board drawn as a map has the base game\'s corners and edges', () => {
  const m = E.mapBoard(['  a a a  ', ' a a a a ', 'a a a a a', ' a a a a ', '  a a a  ']), g = E.geoOf(m.desc);
  assert.strictEqual(g.V.length, 54); assert.strictEqual(g.E.length, 72); assert.strictEqual(g.HEXES.length, 19);
  const near = (a, b) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
  E.G.HEXES.forEach((h, i) => assert.ok(near(h, g.HEXES[i]), 'tile ' + i)); E.G.V.forEach((v, i) => assert.ok(near(v, g.V[i]) && String(v.edges) === String(g.V[i].edges), 'corner ' + i));
  E.G.E.forEach((e, i) => assert.deepStrictEqual(e.v, g.E[i].v));
  assert.strictEqual(E.geoOf(copy(m.desc)), g, 'kept by its id, also after a reload');
  const e = E.edgeOf(g, 9, 2); assert.deepStrictEqual(new Set(g.E[e].v), new Set([g.hexVerts[9][2], g.hexVerts[9][3]]));
  assert.throws(() => E.mapBoard(['aa', 'a a']), /space/);
});

test('the board shown before Start is the board of the game', () => {
  const a = game({ demo: {} }, { layout: { seed: 77 } }, 4, 1), b = game({ demo: {} }, { layout: { seed: 77 } }, 4, 2);
  assert.deepStrictEqual([a.hexRes, a.hexNum, a.ports, a.board], [b.hexRes, b.hexNum, b.ports, b.board]); assert.ok(!('layout' in a.rules));
  assert.notDeepStrictEqual(a.hexRes, game({ demo: {} }, { layout: { seed: 78 } }, 4, 1).hexRes);
});

test('a roll waits for the questions it raises; the rest of the turn goes on after them', () => {
  let st = game({ demo: { plain: true } });
  while (st.phase === 'setup') st = E.apply(st, E.actors(st)[0], E.legal(st, E.actors(st)[0])[0]);
  const me = st.turn; let seed = 0, s;
  do { s = copy(st); s.dseed = ++seed; s = E.apply(s, me, { t: 'roll' }); } while (s.dice[0] + s.dice[1] !== 8);
  assert.strictEqual(s.phase, 'demo.pick'); assert.deepStrictEqual(E.actors(s), [0, 1, 2, 3].filter(p => p !== me)); assert.strictEqual(s.log.find(e => e.k === 'roll').gain, null, 'not paid yet');
  assert.throws(() => E.apply(copy(s), me, { t: 'demo.pick', r: 1 }), /Not your turn/); assert.throws(() => E.apply(copy(s), E.actors(s)[0], { t: 'end' }));
  assert.throws(() => E.apply(copy(s), E.actors(s)[0], { t: 'demo.pick', r: 9 }), /can't do that/);
  while (s.phase === 'demo.pick') s = E.apply(copy(s), E.actors(s)[0], { t: 'demo.pick', r: -1 });
  assert.strictEqual(s.phase, 'main'); assert.ok(s.log.some(e => (e.k === 'gain' || e.k === 'roll') && e.gain), 'paid afterwards');
});

test('roll again after a 12; a card with its own condition; an extra number that pays', () => {
  let st = game({ demo: { plain: true } }); while (st.phase === 'setup') { const p = E.actors(st)[0]; st = E.apply(st, p, E.legal(st, p)[0]); }
  const roll = t => { for (let k = 1; ; k++) { const s = copy(st); s.dseed = k; const o = E.apply(s, s.turn, { t: 'roll' }); if (o.dice[0] + o.dice[1] === t) return o; } };
  assert.strictEqual(roll(12).phase, 'roll'); assert.strictEqual(roll(11).phase, 'main'); assert.ok(!('rolled' in roll(11).x));
  st.players[st.turn].dev = ['demo.luck']; assert.throws(() => E.apply(copy(st), st.turn, { t: 'play', card: 'demo.luck' }), /can't play/); assert.ok(!E.legal(st, st.turn).some(m => m.t === 'play'));
  assert.ok(E.legal(roll(11), st.turn).some(m => m.card === 'demo.luck'));
  const h = st.hexNum.indexOf(12), v = E.geo(st).hexVerts[h][0]; st.vOwner[v] = 2; st.vLevel[v] = 1; st.robber = -1; const r = st.hexRes[h], b = st.players[2].res[r]; assert.ok(roll(2).players[2].res[r] > b);
});

test('a route of two kinds joins only at the player\'s own building', () => {
  const st = game({ demo: {} }), g = E.geo(st), v = g.V.findIndex(q => q.edges.length === 3), [a, b] = g.V[v].edges;
  st.eOwner[a] = 0; st.x.demo.boat = { [b]: 0 };
  assert.strictEqual(E.longestRoad(st, 0), 1); st.vOwner[v] = 0; st.vLevel[v] = 1; assert.strictEqual(E.longestRoad(st, 0), 2); st.vOwner[v] = 1; assert.strictEqual(E.longestRoad(st, 0), 1);
});

// a roll of 7 for this state (tries dice seeds)
function sevenFor(st) { for (let k = 1; ; k++) { const s = copy(st); s.dseed = k; const t = E.apply(s, s.turn, { t: 'roll' }); if (t.dice[0] + t.dice[1] === 7) return t; } }

test('goods that are not cards can be offered, asked for and swapped', () => {
  let st = game({ demo: { plain: true } }); while (st.phase === 'setup') { const p = E.actors(st)[0]; st = E.apply(st, p, E.legal(st, p)[0]); }
  st.phase = 'main'; st.turn = 0; st.x.demo.coin = [2, 0, 1, 0]; st.players.forEach(P => { P.res = [1, 1, 0, 0, 0, 0]; });
  const no = [0, 0, 0, 0, 0, 0], one = [1, 0, 0, 0, 0, 0], ok = a => E.apply(copy(st), 0, Object.assign({ t: 'offer', give: no, get: no }, a));
  assert.throws(() => ok({ gx: { 'demo.coin': 3 }, get: one }), /don't have/); assert.throws(() => ok({ gx: { 'demo.coin': 1 }, wx: { 'demo.coin': 1 } }), /ask for what you give/);
  assert.throws(() => ok({ gx: { 'demo.nope': 1 }, get: one })); assert.throws(() => ok({ gx: { 'demo.coin': 1 } }), /Pick cards/);
  let s = ok({ gx: { 'demo.coin': 2 }, get: one }); assert.strictEqual(CG.game.bot({ state: s }, 1, Math.random).yes, false, 'a computer without a rule for it says no');
  for (const p of [1, 2, 3]) s = E.apply(s, p, { t: 'answer', yes: p === 3 }); s = E.apply(s, 0, { t: 'deal', with: 3 });
  assert.deepStrictEqual(s.x.demo.coin, [0, 0, 1, 2]); assert.strictEqual(s.players[0].res[0], 2); assert.strictEqual(s.players[3].res[0], 0);
  s = ok({ give: one, wx: { 'demo.coin': 1 } }); assert.deepStrictEqual(s.offer.resp, [false, false, null, false], 'only a seat with a coin is asked');
});

test('goods that are out of this game (on) can not be offered or asked for', () => {
  const st = played(), no = [0, 0, 0, 0, 0, 0], one = [1, 0, 0, 0, 0, 0], p = st.turn, ok = a => E.apply(copy(st), p, Object.assign({ t: 'offer', give: no, get: no }, a));
  st.x.demo.coin = [2, 2, 2, 2]; st.players.forEach(P => { P.res = [1, 1, 0, 0, 0, 0]; }); assert.strictEqual(ok({ gx: { 'demo.coin': 1 }, get: one }).phase, 'trade');
  st.x.demo.noCoins = true;
  assert.throws(() => ok({ gx: { 'demo.coin': 1 }, get: one }), /Pick what/); assert.throws(() => ok({ give: one, wx: { 'demo.coin': 1 } }), /Pick what/);
});

test('a computer may offer goods that are not cards', () => {
  let st = game({ demo: { plain: true } }); while (st.phase === 'setup') { const p = E.actors(st)[0]; st = E.apply(st, p, E.legal(st, p)[0]); }
  st.phase = 'main'; st.turn = 0; st.x.demo.coin = [2, 0, 1, 0]; st.players.forEach(P => { P.res = [1, 1, 0, 0, 0, 0]; });
  const ai = E.X.ais.demo, was = ai.choose, n = CG.refused.n;
  try {
    ai.choose = () => ({ t: 'offer', give: [0, 0, 0, 0, 0], get: [1, 0, 0, 0, 0], gx: { 'demo.coin': 2 } });
    assert.deepStrictEqual(CG.game.bot({ state: st }, 0, Math.random), { t: 'offer', give: [0, 0, 0, 0, 0, 0], get: [1, 0, 0, 0, 0, 0], gx: { 'demo.coin': 2 } });
    ai.choose = () => ({ t: 'offer', give: [1, 0, 0, 0, 0], get: [0, 0, 0, 0, 0], wx: { 'demo.coin': 1 } });
    assert.deepStrictEqual(CG.game.bot({ state: st }, 0, Math.random).wx, { 'demo.coin': 1 });
    assert.strictEqual(CG.refused.n, n, 'nothing refused');
  } finally { ai.choose = was; }
});

const played = () => { let st = game({ demo: { plain: true } }); while (st.phase === 'setup') { const p = E.actors(st)[0]; st = E.apply(st, p, E.legal(st, p).find(m => !m.t.includes('.'))); } st.phase = 'main'; return st; };
test('free roads: no road without one left, but another piece may still go down', () => {
  const st = played(), p = st.turn; st.phase = 'roads'; st.freeRoads = 2;
  assert.ok(E.legalRoads(st, p).length > 0);
  let n = st.eOwner.filter(o => o === p).length; for (let e = 0; n < 15; e++) if (st.eOwner[e] < 0) { st.eOwner[e] = p; n++; }
  assert.deepStrictEqual(E.legalRoads(st, p), []); assert.ok(E.legal(st, p).some(m => m.t === 'stop'));
});
test('points won in the last step of a turn win at once; a seat can win on another turn', () => {
  const st = played(), p = st.turn; st.rules.vp = E.vp(st, p) + 1;
  E.X.mods.demo.points = (g, q) => (g.x.demo.star === q ? [['Star', 1]] : []);
  const gift = E.X.mods.demo.phases.gift, was = gift.apply; gift.apply = (g, q, a, d) => { E.done(g); g.x.demo.star = d.from; };
  try {
    st.x.demo.coin[p] = 3; let s = E.apply(copy(st), p, { t: 'end' }); assert.strictEqual(s.phase, 'demo.gift');
    s = E.apply(s, E.actors(s)[0], { t: 'demo.gift', yes: true }); assert.strictEqual(s.phase, 'over'); assert.strictEqual(s.winner, p);
    const o = copy(st), q = (p + 1) % 4; E.win(o, q); assert.strictEqual(o.winner, q); assert.strictEqual(o.x.demo.winner, q);
  } finally { gift.apply = was; delete E.X.mods.demo.points; }
});
test('a Knight with no tile for the robber: the game goes on', () => {
  const st = played(), p = st.turn, m = E.X.mods.demo.wrap, was = m.robberTo; st.players[p].dev = ['K']; st.players[p].fresh = [];
  m.robberTo = () => []; E.X.add('demo', E.X.mods.demo);
  try { const s = E.apply(copy(st), p, { t: 'play', card: 'K' }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.players[p].knights, 1); } finally { m.robberTo = was; E.X.add('demo', E.X.mods.demo); }
});

test('two expansions: fixed order, each builds on the answer before it', () => {
  E.X.add('sea', { on: { ready(st) { st.x.log = 0; st.x.sea.n = ['sea']; } }, wrap: { handLimit: next => next() * 2, rate: (next, st, p, r) => next(p, 0) } });
  E.X.add('ck', { kinds: [{ id: 'coin', bank: 9 }, { id: 'cloth', bank: 9 }], on: { ready(st) { st.x.sea.n.push('ck'); } }, wrap: { handLimit: next => next() + 1 }, moves: { x: { list: () => [{}], apply() {} } } });
  let st = game({ ck: {}, demo: { plain: true }, sea: {} });
  assert.deepStrictEqual(st.x.on, ['sea', 'ck', 'demo']); assert.deepStrictEqual(E.kinds(st).slice(5), ['coin', 'cloth', 'shell']); assert.strictEqual(st.bank.length, 8); assert.strictEqual(E.kindAt(st, 'cloth'), 6);
  while (st.phase === 'setup') { const p = E.actors(st)[0]; st = E.apply(st, p, E.legal(st, p).find(m => !m.t.includes('.'))); }
  assert.deepStrictEqual(st.x.sea.n, ['sea', 'ck']);
  st.x.demo.coin[0] = 2; assert.throws(() => E.X.mods.demo.wrap.nope(), TypeError);
  st.phase = 'x.pay'; // (7 + 0) * 2 from sea, + 1 from ck, + 2 coins from demo = 17
  st.players[0].res = [17, 0, 0, 0, 0, 0, 0, 0]; let s = copy(st); s.phase = 'roll'; s.turn = 1; s = sevenFor(s); assert.strictEqual(s.phase, 'robber');
  st.players[0].res[0] = 18; s = copy(st); s.phase = 'roll'; s.turn = 1; s = sevenFor(s); assert.deepStrictEqual(s.discard, { 0: 9 });
  assert.throws(() => E.X.add('on', {}), /Bad/); E.X.add('zz', { wrap: { nope() {} } }); assert.throws(() => game({ zz: {} }), /no question called nope/);
});
