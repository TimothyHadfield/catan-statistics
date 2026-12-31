// Played-out look-ahead (docs/own-deep-plan.md): fair, repeatable, leaves the table alone, and picks what wins. Stand-in nets: quick
// random answers that depend on the whole input, so any difference in what a seat sees would show. FAULT=<name> plants a fault that
// the test named beside it must catch (node --test tests/own-deep.test.js with FAULT set must fail).
'use strict';
const test = require('node:test'), assert = require('node:assert');
const E = require('../js/engine.js'), AD = require('../js/adapter.js'), N = require('../js/own/own-encode.js'), P = require('../js/own/own-player.js'), D = require('../js/own/own-deep.js'), T = require('../tools/own/teacher.js'), L = require('../tools/own/leak.js'), { mulberry } = require('./arena.js');
const FAULT = process.env.FAULT || '';
const newGame = seed => E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed);
// answers from a hash of the input; leans towards building and ending turns, so games end
const quick = () => ({ run: (x, g, n) => { let h = 7; for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x[i], 16777619) + i | 0; const r = mulberry(h), A = N.idsOf({ n, ...FAKE }), l = Float32Array.from({ length: A.count }, () => r() * 2); for (let a = 0; a < A.road; a++) l[a] += 3; l[A.buy] += 1; for (let a = A.give; a < A.open; a++) l[a] -= 1; return { logits: l, value: r() }; } });
const FAKE = {}; // idsOf reads the usual board from the engine

function swapHidden(st, p, rng) { // what seat p can't see: the others' hands and cards, the deck, the coming dice
  const k = JSON.parse(JSON.stringify(st)), o = [0, 1, 2, 3].filter(q => q !== p), pool = o.flatMap(q => k.players[q].res.flatMap((c, r) => Array(c).fill(r))), dev = o.flatMap(q => k.players[q].dev).concat(k.deck);
  const mix = l => { for (let j = l.length - 1; j > 0; j--) { const z = Math.floor(rng() * (j + 1)); [l[j], l[z]] = [l[z], l[j]]; } }; mix(pool); mix(dev);
  for (const q of o) { const Q = k.players[q], s = E.sum(Q.res), d = Q.dev.length, f = Q.fresh.length; Q.res = [0, 0, 0, 0, 0]; pool.splice(0, s).forEach(r => { Q.res[r]++; }); Q.dev = dev.splice(0, d); Q.vpCards = Q.dev.filter(c => c === 'V').length; Q.fresh = Q.dev.slice(0, f); }
  k.deck = dev; for (const e of k.log) if (e.k === 'robber' && e.p !== p && e.from !== p && e.from >= 0) e.r = (e.r + 1 + Math.floor(rng() * 4)) % 5;
  k.seed = Math.floor(rng() * 1e9); return k;
}
const plan = { top: 3, min: 0, sure: 1.1, worlds: 2, rounds: 1, c: 0, z: 0 }, ALL = Object.fromEntries(['town1', 'town2', 'openroad1', 'openroad2', 'offer', 'offer cards', 'build', 'end', 'bank', 'dev', 'before roll', 'answer', 'tile', 'victim', 'discard', 'freeroad', 'partner', 'cancel'].map(k => [k, plan]));

test('no peeking: other hands, cards, deck and dice swapped, the same picks and the same scores; and the table is left alone', () => {
  const net = quick(), base = P.make(P.brain(net), { quick: true }), seen = {}, rng = mulberry(3); let changed = 0, looked = 0;
  for (let g = 0; g < 2; g++) {
    let st = newGame(500 + g); const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() })), other = [0, 1, 2, 3].map(() => ({ memory: new Map() })), ai = D.make(net, { plans: ALL });
    for (let i = 0; st.phase !== 'over' && i < 420; i++) {
      const p = T.actor(st);
      if (st.phase === 'setup' || st.phase === 'trade' || rng() < 0.12) {
        const k = swapHidden(st, p, rng); if (st.phase === 'trade' && st.offer.stage === 'ask') { const f = st.offer.from, d = q => (q - f + 4) % 4; k.offer.resp = k.offer.resp.map((r, q) => (d(q) > d(p) ? (r === null ? false : null) : r)); } // who can still pay is hidden too
        if (JSON.stringify(k.players) !== JSON.stringify(st.players)) changed++;
        const ask = (s, c) => { const got = [], was = JSON.stringify(s), m = new Map([...c.memory].map(([a, b]) => [a, JSON.parse(JSON.stringify(b))])), a = ai.choose(FAULT === 'peek' ? { ...AD.seatView(s, p), players: s.players } : s, p, mulberry(i), { memory: m, look: x => { got.push([x.kind, x.best, x.C, x.q]); seen[x.kind] = (seen[x.kind] || 0) + 1; } }); if (FAULT === 'touch') E.apply(s, p, a); assert.strictEqual(JSON.stringify(s), was, 'the table was changed by thinking'); return { a, got }; };
        const x = ask(st, ctx[p]), y = ask(k, other[p]); assert.deepStrictEqual(y, x, 'game ' + g + ' move ' + i + ' ' + st.phase); looked += x.got.length;
      }
      st = E.apply(st, p, base.choose(st, p, null, ctx[p])); { const m = ctx[p].memory.get('own:' + p); other[p].memory.set('own:' + p, JSON.parse(JSON.stringify(m))); }
      for (let q = 0; q < 4; q++) { ai.observe(st, q, ctx[q]); ai.observe(swapHidden(st, q, rng), q, other[q]); }
    }
  }
  assert.ok(changed > 60 && looked > 100, changed + ' ' + looked); for (const k of ['town1', 'town2', 'build', 'offer', 'answer', 'tile', 'end']) assert.ok(seen[k], 'never asked: ' + k);
});

test('made-up tables: nothing of the real hidden cards, all that is known, and card counts that add up', () => {
  const net = quick(), base = P.make(P.brain(net), { quick: true }), ai = D.make(net); let st = newGame(77), same = 0, hands = 0, decks = 0, equalDecks = 0; const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() })), rng = mulberry(9);
  for (let i = 0; st.phase !== 'over' && i < 700; i++) {
    const p = T.actor(st);
    if (i > 40 && i % 9 === 0) {
      const S = D.start(st, p, ctx[p]); for (let k = 0; k < 4; k++) {
        const w = FAULT === 'leak' ? JSON.parse(JSON.stringify({ ...st, log: [] })) : JSON.parse(D.world(S, rng)); assert.deepStrictEqual(w.players[p].res, st.players[p].res); assert.strictEqual(w.deck.length, st.deck.length); assert.deepStrictEqual(w.log, []);
        for (let r = 0; r < 5; r++) assert.strictEqual(w.bank[r] + w.players.reduce((a, Q) => a + Q.res[r], 0), 19);
        for (let q = 0; q < 4; q++) { assert.strictEqual(E.sum(w.players[q].res), E.sum(st.players[q].res)); assert.strictEqual(w.players[q].dev.length, st.players[q].dev.length); if (q !== p) assert.ok(E.vp(w, q) < 10 || E.vp(st, q) >= 10); }
        assert.deepStrictEqual([...w.deck, ...w.players.flatMap(Q => Q.dev)].sort(), [...st.deck, ...st.players.flatMap(Q => Q.dev)].sort()); // the public count of cards left
        assert.notStrictEqual(w.seed, st.seed); if (st.deck.length > 8) { decks++; if (w.deck.join() === st.deck.join()) equalDecks++; } const big = [0, 1, 2, 3].filter(q => q !== p && E.sum(st.players[q].res) > 4); hands += big.length; for (const q of big) if (w.players[q].res.join() === st.players[q].res.join()) same++;
      }
    }
    st = E.apply(st, p, base.choose(st, p, null, ctx[p])); for (let q = 0; q < 4; q++) ai.observe(st, q, ctx[q]);
  }
  assert.ok(decks > 50 && equalDecks < decks * 0.05, `decks equal ${equalDecks} of ${decks}`); assert.ok(hands > 30 && same < hands, `hands equal ${same} of ${hands}`);
});

test('a question with one answer left out, and a whole table read without the seat copy: the same games', () => {
  const net = quick(), a = P.make(P.brain(net)), b = P.make(P.brain(net), { quick: true, whole: FAULT !== 'whole' || undefined });
  for (let g = 0; g < 3; g++) { let st = newGame(900 + g); const ca = [0, 1, 2, 3].map(() => ({ memory: new Map() })), cb = [0, 1, 2, 3].map(() => ({ memory: new Map() }));
    for (let i = 0; st.phase !== 'over' && i < 900; i++) { const p = T.actor(st), x = a.choose(st, p, null, ca[p]), k = JSON.parse(JSON.stringify(st)); k.log = []; if (FAULT === 'whole') k.players[p].res = k.players[p].res.slice().reverse(); const y = b.choose(k, p, null, cb[p]); assert.deepStrictEqual(y, x, g + ' ' + i); st = E.apply(st, p, x); for (let q = 0; q < 4; q++) { a.observe(st, q, ca[q]); b.observe(st, q, cb[q]); } } }
});

test('it finds a better answer than the net: a net that ends its turn instead of building', () => {
  // in this net's games whoever builds wins; its value counts its points, its answers never build unless they must
  const net = { run: (x, g, n) => { const A = N.idsOf({ n }), l = new Float32Array(A.count), at = N.SCHEMA.table.findIndex(f => f[0] === 'vp'); l[A.end] = 2; l[A.city] = 0; for (let a = 0; a < A.road; a++) l[a] = 1.5; for (let a = A.give; a <= A.open; a++) l[a] = -5; l[A.no] = 3; return { logits: l, value: x[at] / 15 }; } };
  const S = { plans: { end: { top: 6, min: 0, sure: 1.1, worlds: 4, rounds: 1, c: FAULT === 'worse' ? -50 : 0, z: 0 } } }, ai = D.make(net, S), base = P.make(P.brain(net), { quick: true }); let st = newGame(41), built = 0, could = 0; const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() }));
  for (let i = 0; st.phase !== 'over' && i < 600; i++) { const p = T.actor(st), can = st.phase === 'main' && (E.canPay(st.players[p].res, E.COST.city) || (E.canPay(st.players[p].res, E.COST.settle) && E.legalSettles(st, p).length)); const a = ai.choose(st, p, mulberry(i), ctx[p]); if (can) { could++; if (a.t === 'city' || a.t === 'settle') built++; } st = E.apply(st, p, can && a.t === 'end' ? a : base.choose(st, p, null, { memory: new Map(ctx[p].memory) })); for (let q = 0; q < 4; q++) ai.observe(st, q, ctx[q]); }
  assert.ok(could > 3 && built >= could * 0.9, `built ${built} of ${could}`);
});

// a net that loves building an offer and dropping it again: without a limit every card step and every restart is a look
const fiddler = () => { let k = 0; return { run: (x, g, n) => { const A = N.idsOf({ n }), l = new Float32Array(A.count), t = k++ % 7; for (let a = 0; a < A.road; a++) l[a] = 1; for (let a = A.give; a < A.open; a++) l[a] = 6 - (a % 3); l[A.cancel] = t === 6 ? 9 : 2; l[A.end] = 1; l[A.no] = 3; return { logits: l, value: ((k * 7919) % 101) / 101 }; } }; };
test('the look limit: at most so many looks in one move, none after a dropped offer, and nothing else changes', () => {
  const small = { ...plan, top: 2, worlds: 1 }, base = P.make(P.brain(quick()), { quick: true });
  const run = (net, plans, looks, seed, only) => { // looks and dropped offers in every move of one game
    const ai = D.make(net(), { plans, looks: FAULT === 'nolimit' ? 0 : looks }), out = []; let st = newGame(seed); const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() }));
    for (let i = 0; st.phase !== 'over' && i < 160; i++) { const p = T.actor(st);
      if (!only || only(st)) { let n = 0, after = 0, drop = false; const m = new Map([...ctx[p].memory].map(([a, b]) => [a, JSON.parse(JSON.stringify(b))])), a = ai.choose(st, p, mulberry(i), { memory: m, look: () => { n++; if (drop) after++; }, trace: t => { if (D.classOf(t.pick, N.idsOf(t.vw)) === 'cancel') drop = true; } }); out.push({ n, after, drop, a, left: ai.stats.capped }); }
      st = E.apply(st, p, base.choose(st, p, null, ctx[p])); for (let q = 0; q < 4; q++) ai.observe(st, q, ctx[q]); }
    return out; };
  const main = st => st.phase === 'main' && st.turns < 10, free = run(fiddler, { all: small }, 0, 61, main), held = run(fiddler, { all: small }, 5, 61, main);
  assert.ok(free.some(r => r.n > 12) && free.some(r => r.after), 'the loop is there without the limit: ' + Math.max(...free.map(r => r.n)));
  assert.ok(held.some(r => r.drop) && held.every(r => r.n <= 5 && !r.after), 'most looks ' + Math.max(...held.map(r => r.n)) + ', after a drop ' + held.reduce((s, r) => s + r.after, 0)); assert.ok(held[held.length - 1].left > 0);
  // moves that stay under the limit are the same with and without it; a town or a road is one question, so openings never meet it
  const early = st => st.turns < 14, a = run(quick, ALL, 0, 62, early), b = run(quick, ALL, 12, 62, early); let same = 0; a.forEach((r, i) => { if (r.n < 12 && !r.drop) { same++; assert.deepStrictEqual(b[i].a, r.a, 'move ' + i); } }); assert.ok(same > 40, 'moves compared: ' + same);
  const open = { town1: plan, town2: plan, openroad1: plan, openroad2: plan }, c = run(quick, open, 0, 63), d = run(quick, open, 12, 63); assert.deepStrictEqual(d.map(r => [r.a, r.n]), c.map(r => [r.a, r.n])); assert.strictEqual(c.reduce((s, r) => s + r.n, 0), 16); assert.ok(d.every(r => r.n <= 1));
});

test('the leak report: noise gives no loss, a real mistake gives its size, by the win output and by real wins', () => {
  const rng = mulberry(5), make = gap => Array.from({ length: 300 }, (_, g) => ({ g, turns: 60, count: { end: 40 }, decs: [{ s: 'end', kind: 'end', a: [1, 2, 3], p: [0.5, 0.3, 0.2], cls: ['end', 'buy', 'road'], n: 128, ms: 1, calls: 1, upTo: [1, 2, 3, 4, 6], win: [0, gap, 0].map(d => Uint8Array.from({ length: 128 }, () => (rng() < 0.25 + d ? 1 : 0))), val: [0, gap, 0].map(d => L.MARKS.map(() => Uint8Array.from({ length: 128 }, () => Math.round(200 * Math.min(1, Math.max(0, 0.25 + d + (rng() - 0.5) * 0.3)))))) }] }));
  for (const by of [3, -1]) { const none = L.table(make(0), 1, by)[0], real = L.table(make(FAULT === 'report' ? 0 : 0.1), 1, by)[0], w = by < 0 ? 1 : 0.3;
    assert.ok(Math.abs(none.loss) < 1, 'noise: ' + none.loss); assert.ok(real.hi - real.lo < 3 * w, 'interval ' + real.lo + ' to ' + real.hi); assert.ok(Math.abs(real.loss - 10) < 1.2 && real.lo > 7, 'mistake: ' + real.loss); assert.ok(Math.abs(real.game - 100) < 12); }
  // moves drawn 50/30/20% with 0, 10 and 0 points: their spread is 10 x root(0.3 x 0.7) = 4.58 points; noise alone: 0
  const s0 = L.spread(make(0))[0], s1 = L.spread(make(FAULT === 'report' ? 0 : 0.1))[0]; assert.ok(Math.abs(s0.sq) < 0.1, 'spread of noise ' + s0.sq); assert.ok(Math.abs(s1.rms - 4.58) < 0.4, 'spread ' + s1.rms);
  // the settings of the look-ahead, scored on worlds they didn't use
  const f = { all: { top: 4, min: 0.02, sure: 0.9, worlds: 16, rounds: 2 } }, t0 = L.settings(make(0), { a: f })[0], t1 = L.settings(make(FAULT === 'report' ? 0 : 0.1), { a: f })[0]; assert.ok(Math.abs(t0.sum) < 5 && t0.lo < 0 && t0.hi > 0, 'settings, noise ' + t0.sum); assert.ok(t1.sum > 80 && t1.sum < 105, 'settings ' + t1.sum);
});

test('soft targets: the look-ahead\'s choice has the biggest share, noise gives no gain, a real mistake is found, and the rule picks T', () => {
  const S = require('../tools/own/soft.js'), rng = mulberry(21), sum = l => l.reduce((a, b) => a + b, 0); let dropped = 0;
  for (let k = 0; k < 400; k++) { // at T = c the biggest share is what the player plays, also with answers dropped on the way
    const n = 2 + k % 3, w = Array.from({ length: n }, () => 0.05 + rng()), p = w.sort((a, b) => b - a).map(x => x / sum(w)), r = D.rank(p, { ...D.PLAN, worlds: 32, halve: true, c: 0.01 }, i => 0.25 + 0.01 * i + (rng() - 0.5) * 0.3), t = S.target(p, r.q, FAULT === 'soft' ? 10 : 0.01);
    if (r.q.some(l => l.length < 32)) dropped++; assert.ok(Math.abs(sum(t) - 1) < 1e-9 && t.every(x => x >= 0)); assert.ok(t[r.best] >= Math.max(...t) - 1e-12, `${k}: ${t} best ${r.best}`);
  }
  assert.ok(dropped > 200); assert.deepStrictEqual(S.target([0.6, 0.4], [[0.3, 0.3], [0.3, 0.3]], 0.01).map(x => +x.toFixed(6)), [0.6, 0.4], 'equal scores: the network\'s own shares stay');
  const make = gap => Array.from({ length: 150 }, (_, g) => ({ g, turns: 60, count: { end: 40 }, decs: [{ s: 'end', kind: 'end', a: [1, 2, 3], p: [0.5, 0.3, 0.2], cls: ['end', 'buy', 'road'], n: 64, win: [0, 0, 0].map(() => new Uint8Array(64)), val: [0, gap, 0].map(d => L.MARKS.map(() => Uint8Array.from({ length: 64 }, () => Math.round(200 * Math.min(1, Math.max(0, 0.25 + d + (rng() - 0.5) * 0.3)))))) }] }));
  const none = S.table(make(0), [0.01, 0.04], [32, 16]), real = S.table(make(FAULT === 'soft' ? 0 : 0.1), [0.01, 0.04], [32, 16]);
  for (const r of none) assert.ok(Math.abs(r.took) < 4, 'noise ' + r.took); for (const r of real) assert.ok(Math.abs(r.took - 100) < 5 && r.drawn <= r.took + 1 && r.drawn > 50, r.T + ': ' + r.took + ' ' + r.drawn); // 40 decisions a table / 4 seats x 10 points = 100 a seat
  const row = (worlds, T, took) => ({ worlds, T, took, B: Array(1000).fill(took) }); assert.deepStrictEqual(S.choose([row(32, 0.01, 20), row(32, 0.02, 19), row(32, 0.04, 17), row(16, 0.02, 18)]), { T: 0.02, few: { difference: -1, lo: -1, hi: -1, enough: true } });
});

test('comments of the look-ahead: right rows, right targets, nothing kept that teaches the old move where it would look, everybody imagined with the same limits', () => {
  const B = require('../tools/own/label.js'), fs = require('fs'), path = require('path'), os = require('os'), N2 = N, near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} ${b}`);
  // who sits where, over many boards: no Hard; 1 to 3 seats ours at mixed tables; the halves and the opening boards don't follow the boards held out
  const bs = Array.from({ length: 8000 }, (_, i) => 20000000 + i), S = bs.map(b => B.seatsOf(b)), has = w => S.filter(s => s.includes(w)).length / 8000; near(has('v42'), 0.25, 1e-9, 'v42'); near(has('gs'), 0.125, 1e-9, 'gs'); assert.ok(!S.flat().includes('hard'));
  for (const c of [1, 2, 3]) near(S.filter(s => s.includes('v42') && s.filter(w => w === 'own').length === c).length / 2000, 1 / 3, 0.05, c + ' seats'); for (const q of [0, 1, 2, 3]) near(S.filter(s => s.includes('v42') && s[q] === 'own').length / 2000, 0.5, 0.05, 'seat ' + q);
  const held = b => Math.floor(b / 40) % 25 === 0; for (const f of [B.inHalf, b => B.draw(b, 1)() < 0.5]) { near(bs.filter(f).length / 8000, 0.5, 0.03, 'half'); near(bs.filter(b => held(b) && f(b)).length / 320, 0.5, 0.1, 'half of the held out'); }
  // whole games of a stand-in net (few worlds); FAULT=keep keeps every question without a look, as the first plan did
  const plan = { top: 4, min: 0.02, sure: 0.9, worlds: 8, rounds: 1, c: 0.01, halve: true }, sharp = () => { const n = quick(); return { run: (x, g, k) => { const r = n.run(x, g, k); if (x[x.length - 1 - 40] % 2 || x[3] % 2) { let b = 0; r.logits.forEach((y, i) => { if (y > r.logits[b]) b = i; }); for (let i = 0; i < r.logits.length; i++) r.logits[i] *= 6; } return r; } }; };
  const all = Object.fromEntries([...Object.keys(B.OPEN), ...Object.keys(B.LATER)].map(k => [k, 0.25])), got = [20000000, 20000001].map(b => B.play({ b, brain: sharp(), tables: ['own'], plan, rate: all, every: FAULT === 'keep' })), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'label-'));
  assert.deepStrictEqual(B.play({ b: 20000000, brain: sharp(), tables: ['own'], plan, rate: all }).line.looks.map(l => l.q), got[0].line.looks.map(l => l.q), 'the same board gives the same comments');
  const { Writer } = require('../tools/own/data.js'), w = new Writer(path.join(dir, 'raw', 'look-0')); for (const r of got) w.put({ ...Object.fromEntries(['x', 'm', 'i', 'q'].map(k => [k, Buffer.from(r[k], 'base64')])), n: r.n, choices: r.choices }); w.close({ label: true, minutes: 1 }); fs.writeFileSync(path.join(dir, 'raw', 'look-0.look'), got.map(r => JSON.stringify(FAULT === 'shift' ? { ...r.line, looks: r.line.looks.map(l => ({ ...l, row: l.row + 1 })) } : r.line)).join('\n') + '\n');
  B.make([path.join(dir, 'raw')], path.join(dir, 'A'), { arm: 'look' }); B.make([path.join(dir, 'raw')], path.join(dir, 'B'), { arm: 'own' }); const f = (a, e) => fs.readFileSync(path.join(dir, a, 'l0.' + e)), raw = e => fs.readFileSync(path.join(dir, 'raw', 'look-0.' + e));
  assert.ok(f('A', 'x').equals(raw('x')) && f('A', 'i').equals(raw('i')) && f('B', 'q').equals(raw('q')) && f('A', 'm').equals(f('B', 'm')), 'the arms differ only in the shares');
  const L1 = got.flatMap(r => r.line.looks), M = f('A', 'm'), I = f('A', 'i'), QA = f('A', 'q'), QB = f('B', 'q'), sh = (q, at, n) => { const p = [...q.subarray(at, at + n)].map(x => Math.exp(x / -16)), s = p.reduce((a, b) => a + b, 0); return p.map(x => x / s); }; let at = 0, looks = 0, stay = 0, moved = 0; const X0 = f('A', 'x'), XL = require('../tools/own/data.js').info().length, net = sharp();
  for (let k = 0; k * 16 < M.length; k++) { const n = M[k * 16 + 13], flag = M[k * 16 + 11], a = sh(QA, at, n), b = sh(QB, at, n); assert.ok(n > 1);
    { const r = net.run(new Uint8Array(X0.subarray(k * XL, k * XL + XL)), E.G, 4), id = Array.from({ length: n }, (_, z) => I.readUInt16LE(2 * (at + z))), e = id.map(y => Math.exp(r.logits[y] - Math.max(...id.map(q => r.logits[q])))), s = e.reduce((p, q) => p + q, 0); e.forEach((y, z) => near(y / s, b[z], 0.05, 'the input written down gives the shares written down')); }
    if (flag & 16) { const l = L1[looks++], id = Array.from({ length: n }, (_, z) => I.readUInt16LE(2 * (at + z))); near(b[id.indexOf(l.a[0])], Math.max(...b), 1e-9, 'the net\'s own move first'); near(a[id.indexOf(l.a[l.best])], Math.max(...a), 1e-9, 'biggest share = the look-ahead\'s move'); if (l.best) moved++; assert.strictEqual(!!(flag & 32), l.best > 0); assert.ok(l.q[0].length > 8 && B.open16(l.q[0]).length === 8);
      near(id.reduce((s, x, z) => s + (l.a.includes(x) ? a[z] : 0), 0), id.reduce((s, x, z) => s + (l.a.includes(x) ? b[z] : 0), 0), 0.05, 'the tried moves keep what they had together'); }
    else { stay++; assert.ok(Math.max(...b) >= 0.86 || b.filter(x => x >= 0.022).length < 2, 'a question to stay where it would look: ' + b.map(x => x.toFixed(2))); }
    at += n; }
  { // o.sure: only changed picks that aren't sure teach the net's own shares, everything else is untouched; FAULT=sure leaves the rule out
    const sum = l => l.reduce((a, b) => a + b, 0), s = B.make([path.join(dir, 'raw')], path.join(dir, 'S'), { arm: 'look', sure: FAULT === 'sure' ? 0 : 1.2 }), QS = f('S', 'q'); let at = 0, i = 0, no = 0, yes = 0; assert.ok(f('S', 'm').equals(M));
    for (let k = 0; k * 16 < M.length; k++) { const n = M[k * 16 + 13], l = M[k * 16 + 11] & 16 ? L1[i++] : null, z = l && l.best ? (() => { const a = B.open16(l.q[l.best]), b = B.open16(l.q[0]), d = a.slice(0, b.length).map((x, y) => x - b[y]).slice(0, a.length), m = sum(d) / d.length; return m / Math.sqrt(sum(d.map(x => (x - m) ** 2)) / (d.length - 1) / d.length); })() : 9; const old = z < 1.2; if (l && l.best) old ? no++ : yes++; assert.ok(QS.subarray(at, at + n).equals((old ? QB : QA).subarray(at, at + n)), 'unsure change ' + z); at += n; }
    assert.ok(no > 0 && yes > 0 && s.unsure === no && s.changed === no + yes, [no, yes, s.unsure, s.changed].join());
    { // arm value: the shares stay the net's own, .v holds every tried answer's score above the old pick; o.other = the boards o.half leaves out
      B.make([path.join(dir, 'raw')], path.join(dir, 'V'), { arm: 'value' }); const v = f('V', 'v'); assert.ok(f('V', 'q').equals(QB) && v.length === 2 * QB.length); let at = 0, i = 0, some = 0;
      for (let k = 0; k * 16 < M.length; k++) { const n = M[k * 16 + 13], l = M[k * 16 + 11] & 16 ? L1[i++] : null, id = Array.from({ length: n }, (_, z) => I.readUInt16LE(2 * (at + z))); id.forEach((a, z) => { const j = l ? l.a.indexOf(a) : -1, q = j > 0 ? B.open16(l.q[j]) : null, o = q && B.open16(l.q[0]); near(v.readInt16LE(2 * (at + z)) / 1e4, q ? sum(q) / q.length - sum(o.slice(0, q.length)) / q.length : 0, 6e-5, 'score'); if (q) some++; }); at += n; } assert.ok(some > 20);
      const a = B.make([path.join(dir, 'raw')], path.join(dir, 'H1'), { arm: 'own', half: 1 }), b = B.make([path.join(dir, 'raw')], path.join(dir, 'H2'), { arm: 'own', other: 1 }); assert.strictEqual(a.looks + b.looks, L1.length); }
    const some = Array.from({ length: 8000 }, (_, i) => 20000000 + i), q = some.filter(B.inQuarter); assert.ok(q.every(B.inHalf)); near(q.length / 8000, 0.25, 0.03, 'quarter');
    // judge.js: the old pick and an answer not tried count 0, others their score above the old pick over as many worlds; a board's looks are one draw
    const G = require('../tools/own/judge.js'), w = [[0.5, 0.1, 0.9], [0.6, 0.4]]; near(G.points({}, w, 1), FAULT === 'judge' ? 0 : 20, 1e-9, 'points'); assert.strictEqual(G.points({}, w, 0) + G.points({}, w, -1), 0); const r = G.byBoard([1, 1, 2, 2], [1, 1, 0, 0]); near(r[0], 0.5, 1e-9, 'mean'); near(r[2] - r[0], 1.96 * Math.sqrt(2) / 4, 1e-9, 'interval by board');
    assert.strictEqual([...G.looks(path.join(dir, 'raw'), () => true)].length, L1.length); }
  assert.ok(looks === L1.length && looks > 20 && moved > 3 && stay > 5, [looks, moved, stay].join()); assert.ok(B.report([path.join(dir, 'raw')]).includes(`${looks} looks`)); assert.ok(L1.some(l => l.played) && L1.some(l => l.best && !l.played)); fs.rmSync(dir, { recursive: true });
  // the looks imagine all four seats with the limits given
  const ctx = { memory: new Map() }, st = newGame(5), ai = D.make(quick(), { everyone: FAULT === 'limits' ? null : [2, 99] }), notes = JSON.parse(D.start(st, T.actor(st), ctx, ai.options.everyone).notes); assert.deepStrictEqual(notes.map(m => m.limits).filter(Boolean).length, 4 - (P.notesOf(ctx, T.actor(st), 4).limits ? 0 : 1));
});

test('the mix: a student taught the old move at the same questions keeps less; without them it keeps all', () => {
  const S = require('../tools/own/soft.js'), rng = mulberry(3), games = Array.from({ length: 120 }, (_, g) => ({ g, turns: 60, count: { end: 40 }, decs: [{ s: 'end', kind: 'end', a: [1, 2], p: [0.7, 0.3], cls: ['end', 'buy'], n: 64, win: [0, 0].map(() => new Uint8Array(64)), val: [0, 0.1].map(d => L.MARKS.map(() => Uint8Array.from({ length: 64 }, () => Math.round(200 * Math.min(1, 0.3 + d + (rng() - 0.5) * 0.1))))) }] }));
  const a = S.kept(games, { look: 0.3, old: FAULT === 'mix' ? 0.7 : 0, kinds: { end: 1 } }, 0.01, 32), b = S.kept(games, { look: 0.05, old: 0.95, kinds: { end: 1 } }, 0.01, 32); assert.ok(Math.abs(a.kept - 100) < 3 && Math.abs(a.weights.end - 1) < 1e-9, JSON.stringify(a)); assert.ok(b.kept < 5 && Math.abs(b.weights.end - 0.05) < 0.01, JSON.stringify(b)); assert.strictEqual(a.possible.end, 10);
});

test('look-ahead minus plain on the same boards: 0 for the same player, the right size for a better one, only games both have', () => {
  const { paired } = require('../tools/own/games.js'), rng = mulberry(8), base = [], more = []; for (let g = 0; g < 4000; g++) { const w = rng() < 0.3 ? 1 : 0; base.push([g, w]); more.push([g, w || rng() < (FAULT === 'paired' ? 0 : 0.1) ? 1 : 0]); }
  const same = paired(base, base), up = paired(more.slice(0, 3000), base.slice(1000)); assert.deepStrictEqual([same.games, same.difference, same.low], [4000, 0, 0]);
  assert.strictEqual(up.games, 2000); assert.ok(Math.abs(up.difference - 7) < 2 && up.low > 4 && up.high < 10, JSON.stringify(up)); // 10% of the 70% lost games = 7 points
});
