// Catan Expert v5.2 on the site (js/own/, js/expert-worker.js, js/expert-client.js): which games it plays, that the page gets
// its moves, that v4.2 takes over (and is counted) when it can't, its notes after "back" and a reload, and what it may know.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), AD = require('../js/adapter.js'), XP = require('../js/expert.js'), BN = require('../js/bench.js'), RV = require('../js/review.js');
const N = require('../js/own/own-encode.js'), Net = require('../js/own/own-net.js'), Own = require('../js/own/own-expert.js'), Client = require('../js/expert-client.js'), OV = require('../tools/own-versions.js'), Site = require('./site-expert.js');
const ARENA = require('./arena.js'), PAIR = require('./arena-pair.js'), { mulberry } = ARENA, { toHalf } = require('../tools/own-weights.js');
const netOf = v => require('../js/nets/expert-net-w-' + Own.weights(v) + '.js'), W = netOf(), W0 = netOf('v5.0'); // today's weights; v5.0's and v5.1's
const J = o => JSON.parse(JSON.stringify(o));
const game = (n, rules, seed) => E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), rules || {}, seed || 5);
// the page: the real client and the real worker; files = scripts to swap or refuse
function page(files) {
  let W1 = null; const sent = [];
  const X = Client.make({ Expert: XP, Own, AI, E, timeoutMs: 60000, capMs: 1e9, worker: () => { W1 = Site.startWorker(files); const w = { postMessage(m) { sent.push(J(m)); setImmediate(() => w.onmessage({ data: W1.ask(m) })); } }; return w; } });
  return { X, sent, loaded: () => W1.loaded };
}
const quiet = async f => { const w = console.warn; console.warn = () => {}; try { return await f(); } finally { console.warn = w; } };

test('v5.2 plays the base game to 10 points with Standard trading; v4.2 all the rest', () => {
  assert.strictEqual(Own.covers(game(4)), true);
  for (const r of [{ balanced: true }, { spread: true }, { board: 'beginner' }]) assert.strictEqual(Own.covers(game(4, r)), true, JSON.stringify(r));
  assert.strictEqual(Own.covers(game(4, { trade: 'open' })), true, 'an Open table, measured there'); assert.strictEqual(Own.covers(game(3, { trade: 'open' })), false, 'not with 3 players');
  for (const r of [{ vp: 9 }, { vp: 11 }, { vp: 13 }, { friendly: true }, { trade: 'none' }, { trade: 'ask' }, { vp: 13, trade: 'open' }, { friendly: true, trade: 'open' }]) assert.strictEqual(Own.covers(game(4, r)), false, JSON.stringify(r));
  for (const n of [5, 6]) assert.strictEqual(Own.covers(game(n)), false, n + ' players');
  assert.strictEqual(Own.covers(Object.assign(game(4), { x: { on: ['sea'] } })), false, 'expansion');
  assert.strictEqual(Own.covers(AD.seatView(game(4), 0)), true, 'the same from a seat');
  const { X } = page(); // what a benchmark names is what plays
  assert.deepStrictEqual([X.owns(game(4)), X.owns(game(4), 'v4.2'), X.owns(game(4), 'v3.7'), X.owns(game(4), 'v5.0'), X.owns(game(4), 'v5.1'), X.owns(game(4), 'v5.2'), X.owns(game(4), 'v5.9'), X.owns(game(4, { friendly: true }))], [true, false, false, true, true, true, false, false]);
});

test('the weights files are whole and read back as the numbers they were rounded to', () => {
  assert.deepStrictEqual(Own.VERSIONS.map(Own.weights), ['v5.0', 'v5.0', 'v5.2']); assert.notStrictEqual(netOf().f16, W0.f16); for (const W of [netOf(), W0]) {
  const b = Own.buffer(W), f = Net.read(b); assert.strictEqual(W.meta.numbers * 2, Buffer.from(W.f16, 'base64').length);
  const w = f.get('trunk1.weight'); assert.deepStrictEqual(w.shape, [256, 576]); assert.ok(w.d.every(Number.isFinite) && w.d.some(x => x));
  const all = new Float32Array(b, b.byteLength - W.meta.numbers * 4), raw = Buffer.from(W.f16, 'base64'); for (let i = 0; i < all.length; i += 97) assert.strictEqual(toHalf(all[i]), raw.readUInt16LE(i * 2));
  assert.deepStrictEqual([1, 0.1, 65504, 6e-8, 2048.5 * 2 ** -11, 1 - 2 ** -12].map(toHalf), [0x3c00, 0x2e66, 0x7bff, 1, 0x3c00, 0x3c00]);
  assert.throws(() => Own.buffer(Object.assign({}, W, { f16: W.f16.slice(0, 1000) })), /cut short/);
  }
});

test('through the page: a whole game of v5.2, its own moves, none of them v4.2\'s or Hard\'s', async () => {
  const { X, sent, loaded } = page(), memory = new Map(), mem2 = new Map(), plain = Own.player(W); let st = game(4, {}, 77), k = 0;
  const direct = [0, 1, 2, 3].map(() => N.freshNotes(4)), offers = [0, 0, 0, 0];
  X.warm(); await new Promise(r => setTimeout(r, 50));
  for (; st.phase !== 'over' && k < 2000; k++) {
    const p = E.actors(st)[0], r = await X.move(st, p, memory);
    assert.strictEqual(r.by + r.ver, 'expertv5.2', r.error);
    assert.deepStrictEqual(r.a, Site.choose(st, p, () => 0.5, { memory: mem2 }), 'the arena\'s way in, move ' + k);
    assert.deepStrictEqual(r.a, J(plain.choose(st, p, direct[p]).a), 'straight from the network, move ' + k);
    if (r.a.t === 'offer') offers[p]++;
    st = E.apply(st, p, r.a); for (let q = 0; q < 4; q++) { Own.observe(st, q, { memory, key: 'game' }); Site.observe(st, q, { memory: mem2 }); N.follow(st, q, direct[q]); }
  }
  assert.strictEqual(st.phase, 'over'); assert.strictEqual(X.own.moves, k); assert.strictEqual(X.own.fell, 0); assert.ok(offers.some(x => x));
  assert.deepStrictEqual(loaded().filter(f => /^nets\/|own-net/.test(f)), ['own/own-net.js', 'nets/expert-net-w-v5.2.js'], 'its files, once; not the older network');
  assert.ok(sent.filter(m => m.view).every(m => typeof m.view.deck === 'number' && m.view.players.every((P, i) => i === m.seat || typeof P.res === 'number')), 'only the seat\'s view leaves the page');
});

test('Open table: whole games through the page, every move its own and allowed', async () => {
  const { X } = page(), memory = new Map(), made = {}; let st = game(4, { trade: 'open' }, 32), k = 0;
  for (; st.phase !== 'over' && k < 3000; k++) {
    const p = E.actors(st)[0], r = await X.move(st, p, memory); assert.strictEqual(r.by + r.ver, 'expert' + Own.VERSION, r.error); made[r.a.t] = (made[r.a.t] || 0) + 1;
    st = E.apply(st, p, r.a); for (let q = 0; q < 4; q++) Own.observe(st, q, { memory, key: 'game' });
  }
  assert.strictEqual(st.phase, 'over'); assert.strictEqual(X.own.fell, 0); assert.ok(made.offer > 0 && made.ask > 0 && made.answer > 0, JSON.stringify(made));
});

test('Open table: an ask is answered with a price the network itself would take, or a pass; its pick too', () => {
  const ai = Own.player(W), asks = { price: 0, pass: 0, pick: 0, none: 0 }; let st = game(4, { trade: 'open' }, 51); const notes = [0, 1, 2, 3].map(() => N.freshNotes(4)), rng = mulberry(9);
  for (let i = 0; i < 4000 && asks.price + asks.pass < 60; i++) {
    if (st.phase === 'over') { st = game(4, { trade: 'open' }, 52 + i); notes.forEach((_, q) => { notes[q] = N.freshNotes(4); }); }
    const p = E.actors(st)[0], v = AD.seatView(st, p); let a;
    if (st.phase === 'main' && !(st.offered || []).some(x => /^0,0,0,0,0/.test(x))) { const r = Math.floor(rng() * 5), get = [0, 0, 0, 0, 0]; get[r] = 1; if (E.can(st, p, 'ask') === true && E.sum(st.players[p].res) > 1) a = { t: 'ask', get }; }
    if (!a) a = ai.choose(v, p, notes[p]).a;
    if (st.phase === 'trade' && st.offer.ask && st.offer.stage === 'ask') {
      if (a.want) { asks.price++; const o = { from: st.offer.from, give: a.want, get: st.offer.get, resp: [0, 1, 2, 3].map(q => (q === p ? null : false)), stage: 'ask' }; assert.strictEqual(ai.choose(Object.assign({}, v, { offer: o, rules: Object.assign({}, v.rules, { trade: undefined }) }), p, J(notes[p])).a.yes, true); } else { asks.pass++; assert.strictEqual(a.yes, false); }
    } else if (st.phase === 'trade' && st.offer.ask) asks[a.t === 'deal' ? 'pick' : 'none']++;
    st = E.apply(st, p, a); for (let q = 0; q < 4; q++) N.follow(st, q, notes[q]);
  }
  assert.ok(asks.price > 5 && asks.pass > 5 && asks.pick + asks.none > 3, JSON.stringify(asks));
});

test('every version still plays every move it shipped with, the older ones also through the page when a benchmark names them', async () => {
  const FX = JSON.parse(fs.readFileSync(OV.FILE, 'utf8')), ai = Own.player(W0); assert.deepStrictEqual(Object.keys(FX), Own.VERSIONS);
  for (const v in FX) { const p = Own.player(netOf(v)); FX[v].forEach((m, g) => assert.deepStrictEqual(OV.play(p, v, g), m, v + ' game ' + g)); }
  assert.notDeepStrictEqual(FX['v5.1'], FX['v5.0'].slice(0, FX['v5.1'].length), 'the recorded games show the difference'); assert.notDeepStrictEqual(FX['v5.2'], FX['v5.1']);
  const { X, loaded } = page();
  for (const [v, g] of [['v5.0', 3], ['v5.1', 0], ['v5.2', 1], ['v5.1', 2]]) { // one page, one version after the other: each with its own network
    const memory = new Map(); let st = OV.newGame(g);
    for (const [p, a] of FX[v][g]) { const r = await X.move(st, p, memory, { ver: v }); assert.strictEqual(r.by + r.ver, 'expert' + v, r.error); assert.deepStrictEqual(r.a, a); st = E.apply(st, p, a); for (let q = 0; q < 4; q++) Own.observe(st, q, { memory, key: 'game' }); }
    assert.strictEqual(st.phase, 'over');
  }
  assert.deepStrictEqual(loaded().filter(f => /^nets\//.test(f)), ['nets/expert-net-w-v5.0.js', 'nets/expert-net-w-v5.2.js'], 'each file once'); assert.strictEqual(X.own.fell, 0); assert.throws(() => ai.choose(AD.seatView(game(4), 0), 0, null, 'v9.9'), /no version/);
});

test('the arena names v5.0 through the site\'s worker, at the same table as v5.2; two runs compared board by board', () => {
  const T = ['tests/site-expert.js:expert', 'tests/site-expert.js:expert:v5.0'].map(s => ARENA.spec(s)), FX = JSON.parse(fs.readFileSync(OV.FILE, 'utf8'))['v5.0'];
  assert.deepStrictEqual(T.map(t => t.tag), ['expert@v5.2/s30m/site', 'expert@v5.0/s30m/site']); assert.throws(() => ARENA.spec('tests/site-expert.js:expert:v9'), /no version/); let other = 0;
  for (const g of [0, 1, 2, 3]) { // v5.2 asked first about every position, with notes of its own
    let st = OV.newGame(g); const mem = [new Map(), new Map()], see = () => { for (let q = 0; q < 4; q++) T.forEach((t, i) => t.ai.observe(st, q, { memory: mem[i] })); };
    for (const [p, a] of FX[g]) { const near = st.players.some((_, q) => q !== p && E.publicVP(st, q) >= 8); if (near || g === 3) { const b = T[0].ai.choose(st, p, () => 0.5, { memory: mem[0] }); if (JSON.stringify(b) !== JSON.stringify(a)) other++; assert.deepStrictEqual(T[1].ai.choose(st, p, () => 0.5, { memory: mem[1] }), a); } st = E.apply(st, p, a); see(); }
  }
  assert.ok(other > 3, 'v5.2 did something else ' + other + ' times');
  const run = (who, x) => Object.assign({ seed: 1, players: 4, games: 8, rules: {}, table: ['a', 'h', 'h', 'h'], raw: { who, wins: Object.values(who).join('').split('0').length - 1 } }, x);
  const r = PAIR.pair(run({ 4: '0011', 0: '0001' }), run({ 0: '0123', 4: '0123' })); assert.deepStrictEqual([r.a, r.b, r.difference, r.boards], [62.5, 25, 37.5, 2]); assert.ok(Math.abs(r.high - 62) < 1e-9 && Math.abs(r.low - 13) < 1e-9);
  assert.throws(() => PAIR.pair(run({ 0: '01230123' }), run({ 0: '01230123' }, { seed: 2 })), /seed/); assert.throws(() => PAIR.pair(run({ 0: '0123' }), run({ 0: '01230123' })), /missing/);
});

test('v5.1 differs from v5.0 only while somebody else has 8 points or more, and then it still offers', () => {
  const ai = Own.player(W0), n = { same: 0, late: 0, other: 0, offers: 0, old: 0 };
  for (let g = 0; g < 4; g++) OV.play(ai, 'v5.0', g, (st, p, a, notes) => {
    const near = st.players.some((_, q) => q !== p && E.publicVP(st, q) >= 8), b = J(ai.choose(AD.seatView(st, p), p, notes, 'v5.1').a), same = JSON.stringify(a) === JSON.stringify(b);
    if (!near) { n.same++; assert.ok(same, 'game ' + g + ' turn ' + st.turns); return; }
    n.late++; if (!same) n.other++; if (b.t === 'offer') { n.offers++; E.apply(J(st), p, b); } if (a.t === 'offer') n.old++;
  });
  assert.ok(n.same > 800 && n.late > 40 && n.offers > 3 && n.other >= n.offers, JSON.stringify(n)); assert.strictEqual(n.old, 0, 'v5.0 made none');
});

test('speed.html\'s question: the network asked so many times about one view', () => {
  const w = Site.startWorker(), r = w.ask({ id: 4, clock: 5, view: XP.seatView(game(4), 0), seat: 0 }); assert.strictEqual(r.id, 4); assert.ok(r.ms > 0 && !r.error);
  const url = f => /js\/expert-worker\.js\?[^']+/.exec(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'))[0]; assert.strictEqual(url('speed.html'), url('js/app.js'), 'the same files as the game');
});

test('games it does not cover, and a benchmark against v4.2, never touch it', async () => {
  for (const [st, knobs] of [[game(4, { friendly: true }), undefined], [game(4), { ver: 'v4.2' }], [game(5), undefined]]) {
    const { X, sent, loaded } = page(), p = E.actors(st)[0], r = await X.move(st, p, new Map(), knobs);
    assert.strictEqual(r.ver, 'v4.2'); assert.ok(!sent[0].own && !loaded().some(f => /own/.test(f))); assert.strictEqual(X.own.fell, 0);
    assert.deepStrictEqual(r.a, J(XP.decide(XP.seatView(st, p), p, mulberry(sent[0].seed), { memory: new Map(), key: 'game', deadline: Infinity })));
  }
});

test('weights missing, an error or a move against the rules: v4.2 plays that move, and it is counted', () => quiet(async () => {
  const bad = a => p => (p === 'own/own-player.js' ? `self.CatanOwnPlayer = { brain: n => n, make: () => ({ choose: () => (${a}) }) };` : null);
  const cases = { missing: p => { if (/v5\.2/.test(p)) throw new Error('offline'); }, error: bad('(() => { throw new Error("boom"); })()'), illegal: bad("{ t: 'city', v: 3 }"), nothing: bad('null') };
  for (const c in cases) {
    const { X } = page(cases[c]), memory = new Map(); let st = game(4, {}, 9);
    for (let i = 0; i < 6; i++) { const p = E.actors(st)[0], r = await X.move(st, p, memory); assert.strictEqual(r.by + r.ver, 'expertv4.2', c + ' ' + r.error); assert.strictEqual(X.own.fell, i + 1, c); st = E.apply(st, p, r.a); }
    assert.strictEqual(X.own.moves, 0);
  }
  const X = Client.make({ Expert: XP, Own, AI, E, capMs: 1e9 }), r = await X.move(game(4), E.actors(game(4))[0], new Map()); assert.strictEqual(r.ver, 'v4.2'); assert.strictEqual(X.own.fell, 1, 'no worker');
}));

test('its notes go back with "back", and a reload carries on from the kept ones', () => {
  const rng = mulberry(3), memory = new Map(), key = 'k'; let st = game(4, {}, 41), undone = 0, i = 0;
  const straight = N.freshNotes(4);
  for (; st.phase !== 'over' && i < 900; i++) {
    const p = E.actors(st)[0], a = AI.choose(st, p, rng), next = E.apply(J(st), p, a);
    if (['road', 'settle', 'city', 'bank'].includes(a.t)) { Own.observe(next, 0, { memory, key }); Own.observe(st, 0, { memory, key }); undone++; } // made, then taken back
    st = next; const m = Own.observe(st, 0, { memory, key }); N.follow(st, 0, straight);
    assert.deepStrictEqual(m, straight, 'move ' + i);
    if (i === 120) { const saved = { 0: J(m) }; memory.clear(); assert.deepStrictEqual(Own.observe(st, 0, { memory, key, saved }), straight, 'after a reload'); }
  }
  assert.ok(undone > 20 && i > 150 && st.logN > 100, [undone, i, st.logN].join());
});

test('seat-fair: what it is sent stays the same when the hidden cards are swapped', () => {
  const rng = mulberry(4), A = new Map(), B = new Map(); let st = game(4, {}, 12), changed = 0, steals = 0;
  const mix = l => { for (let j = l.length - 1; j > 0; j--) { const z = Math.floor(rng() * (j + 1)); [l[j], l[z]] = [l[z], l[j]]; } };
  const swap = p => { // the other hands among themselves (same sizes), their dev cards with the deck, the card of a steal between others
    const k = J(st), o = [0, 1, 2, 3].filter(q => q !== p), pool = o.flatMap(q => k.players[q].res.flatMap((c, r) => Array(c).fill(r))), dev = o.flatMap(q => k.players[q].dev).concat(k.deck); mix(pool); mix(dev);
    for (const q of o) { const Q = k.players[q], s = E.sum(Q.res), d = Q.dev.length, f = Q.fresh.length; Q.res = [0, 0, 0, 0, 0]; pool.splice(0, s).forEach(r => { Q.res[r]++; }); Q.dev = dev.splice(0, d); Q.vpCards = Q.dev.filter(c => c === 'V').length; Q.fresh = Q.dev.slice(0, f); }
    k.deck = dev; for (const e of k.log) if (e.k === 'robber' && e.p !== p && e.from !== p && e.from >= 0) { e.r = (e.r + 1) % 5; steals++; } return k;
  };
  for (let i = 0; st.phase !== 'over' && i < 700; i++) {
    for (let p = 0; p < 4; p++) {
      const k = swap(p), x = Own.observe(st, p, { memory: A, key: 'g' }), y = Own.observe(k, p, { memory: B, key: 'g' }), see = s => Buffer.from(N.encode(XP.seatView(s, p), p, { draft: x.draft }, s === st ? x : y)).toString('hex');
      if (JSON.stringify(k.players) !== JSON.stringify(st.players)) changed++; assert.deepStrictEqual(y, x); assert.strictEqual(see(k), see(st));
    }
    const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, rng));
  }
  assert.ok(changed > 500 && steals > 20);
});

test('the benchmark: v5.2, v5.1, v5.0 and v4.2 on the same deals, each its own series, and a replay rebuilds', async () => {
  const a = BN.setup(3, 'expert-v5.0'), b = BN.setup(3, 'expert-v4.2'); assert.deepStrictEqual(a, b);
  assert.deepStrictEqual([BN.label('expert-v5.0'), BN.key('expert-v5.0'), BN.expertKnobs('expert-v5.0'), BN.expertKnobs('expert-v4.2')], ['Expert v5.0', 'catan.bench.expert-v5.0', { ver: 'v5.0' }, { ver: 'v4.2' }]);
  assert.strictEqual(BN.playable('expert-v4.2', 'v5.0'), true); assert.strictEqual(BN.playable('expert-v5.0', 'v5.0'), true);
  assert.deepStrictEqual(BN.setup(3, 'expert-v5.1'), a); assert.deepStrictEqual([BN.expertKnobs('expert-v5.1'), Own.tag('v5.0'), Own.tag('v5.1'), Own.tag()], [{ ver: 'v5.1' }, 'expert@v5.0/s30m', 'expert@v5.1/s30m', 'expert@v5.2/s30m']);
  const { X } = page(), memory = new Map(), actions = []; let st = BN.newGame(E, 3, 'expert-v5.0');
  for (let i = 0; i < 80 && st.phase !== 'over'; i++) { const p = E.actors(st)[0], m = p ? (await X.move(st, p, memory, BN.expertKnobs('expert-v5.0'))).a : AI.choose(st, p, Math.random); st = E.apply(st, p, m); actions.push([p, m]); }
  assert.ok(X.own.moves > 30 && !X.own.fell); assert.deepStrictEqual(BN.replay(E, { deal: 3, level: 'expert-v5.0', actions: J(actions) }), st);
  for (const v of Own.VERSIONS) assert.ok(RV.vsLevels([{ i: 'x', e: 1, r: 'w', l: 'expert', n: 4, m: 'computer', x: { build: Own.tag(v) } }], 'all').rows.some(r => r.name === 'Expert ' + v), 'My stats: its own row, ' + v);
  // the look-ahead is called Master (Tim 2026-12-31); its stored tag stays
  assert.deepStrictEqual(RV.vsLevels([{ i: 'x', e: 1, r: 'w', l: 'expert', n: 4, m: 'computer', x: { build: 'expert@v5.1-ahead/s30m' } }], 'all').rows.map(r => [r.id, r.name]), [['expert-v5.1-ahead', 'Master']]);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'js', 'nets', 'expert-net-w-v4.2.js')));
});
