// Math aids for our own network (docs/own-aids-plan.md): the sure-win search.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const E = require('../js/engine.js'), AD = require('../js/adapter.js'), Hard = require('./hard-2026-12.js'), W = require('../js/own/own-wins.js'), { mulberry } = require('./arena.js');
const copy = x => JSON.parse(JSON.stringify(x));
const newGame = seed => E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, seed);

// every move of the engine tried, one after the other; what luck decides counts as nothing (a stolen card is given back)
function brute(st, me, limit) {
  const seen = new Set(); let n = 0;
  const key = s => [s.phase, s.freeRoads, s.devUsed, s.players[me].res, s.players[me].dev.length, s.bank, s.eOwner, s.vOwner, s.vLevel].join('|');
  const go = s => {
    if (s.phase === 'over') return s.winner === me;
    const k = key(s); if (seen.has(k)) return false; seen.add(k); if (++n > limit) throw new Error('too big');
    for (const a of E.legal(s, me).concat(s.phase === 'roads' ? [{ t: 'stop' }] : [])) {
      if (['buy', 'offer', 'end', 'roll'].includes(a.t)) continue; const c = E.apply(copy(s), me, a);
      if (a.t === 'robber') c.players.forEach((P, q) => { P.res = s.players[q].res.slice(); });
      if (go(c)) return true;
    }
    return false;
  };
  return go(copy({ ...st, log: [], hist: undefined, histVp: undefined, stats: null }));
}
// play a line in the engine; the robber goes anywhere
function follow(st, me, line) {
  let s = copy(st);
  for (const a of line) { if (s.phase === 'robber') s = E.apply(s, me, E.legal(s, me)[0]); s = E.apply(s, me, a); }
  return s;
}
// positions of real games with this seat's hand and cards dealt anew and the goal moved near its points
function* spots(count, most, seed) {
  const rng = mulberry(seed), pick = n => Math.floor(rng() * n); let made = 0;
  for (let g = 0; made < count; g++) {
    let st = newGame(seed * 1000 + g);
    for (let i = 0; st.phase !== 'over' && i < 900 && made < count; i++) {
      const p = E.actors(st)[0];
      if ((st.phase === 'main' || st.phase === 'roll') && rng() < 0.12) {
        const s = copy(st), P = s.players[p]; P.res.forEach((c, r) => { s.bank[r] += c; }); P.res = [0, 0, 0, 0, 0];
        for (let k = pick(most + 1); k > 0; k--) { const r = rng() < 0.5 ? pick(2) : pick(5); if (s.bank[r]) { s.bank[r]--; P.res[r]++; } }
        P.dev = P.dev.filter(c => c === 'V'); P.fresh = []; if (rng() < 0.6) P.dev.push('KRPM'[pick(4)]); if (P.dev.includes('K') && rng() < 0.7) P.knights = 2 + pick(2);
        s.devUsed = rng() < 0.1; if (rng() < 0.4) s.bank = s.bank.map((c, r) => { const k = rng() < 0.6 ? c : 0; s.players[(p + 1) % 4].res[r] += k; return c - k; }); // a bank running out
        s.rules = { ...s.rules, vp: E.vp(s, p) + 1 + pick(4) }; made++; yield [s, p];
      }
      st = E.apply(st, p, Hard.choose(st, p, rng));
    }
  }
}

test('the search says the same as trying every move, and its lines win in the engine', () => {
  let yes = 0, no = 0, big = 0; const kinds = {};
  for (const [s, p] of spots(400, 7, 3)) {
    const r = W.solve(AD.seatView(s, p), p); assert.ok(!r.capped); let b; try { b = brute(s, p, 1500); } catch (e) { if (e.message !== 'too big') throw e; big++; }
    if (r.win) { const end = follow(s, p, r.line); assert.strictEqual(end.phase, 'over'); assert.strictEqual(end.winner, p); for (const a of r.line) kinds[a.t + (a.card || '')] = (kinds[a.t + (a.card || '')] || 0) + 1; }
    if (b !== undefined) { assert.strictEqual(r.win, b, JSON.stringify([s.phase, s.players[p], s.rules.vp - E.vp(s, p), r.line])); if (b) yes++; else no++; }
  }
  console.log(JSON.stringify({ yes, no, big, kinds })); assert.ok(yes > 60 && no > 200, yes + ' ' + no); for (const k of ['settle', 'city', 'road', 'bank', 'playK', 'playR', 'playP', 'playM']) assert.ok(kinds[k], k);
});

test('big hands: every line found wins in the engine, and the search ends', () => {
  let wins = 0, most = 0; for (const [s, p] of spots(500, 16, 5)) { const r = W.solve(AD.seatView(s, p), p); most = Math.max(most, r.nodes); assert.ok(!r.capped); if (r.win) { wins++; assert.strictEqual(follow(s, p, r.line).winner, p); } } assert.ok(wins > 100, wins + ''); console.log('most nodes', most);
});

test('no peeking: other hands and cards don\'t matter, only what the table shows', () => {
  for (const [s, p] of spots(200, 8, 7)) {
    const k = copy(s), o = [0, 1, 2, 3].filter(q => q !== p), a = k.players[o[0]].res, b = k.players[o[1]].res; const r = a.findIndex(c => c), t = b.findIndex((c, i) => c && i !== r); if (r < 0 || t < 0) continue;
    a[r]--; a[t]++; b[t]--; b[r]++; assert.deepStrictEqual(W.solve(AD.seatView(k, p), p), W.solve(AD.seatView(s, p), p));
  }
});
test('the check in the player: a sure win is taken, move by move, whatever the net says', () => {
  const Player = require('../js/own/own-player.js'), rng = mulberry(9), ai = Player.make({ ask: () => ({ logits: Float32Array.from({ length: 286 }, () => rng()), value: 0 }) }, { wins: true }); let n = 0;
  for (const [s, p] of spots(300, 9, 11)) {
    if (!W.solve(AD.seatView(s, p), p).win) continue; n++; let k = copy(s); const ctx = { memory: new Map() };
    for (let i = 0; k.phase !== 'over'; i++) { assert.ok(i < 20 && k.turn === p); k = E.apply(k, p, ai.choose(k, p, rng, ctx)); } assert.strictEqual(k.winner, p);
  }
  assert.ok(n > 40, n + '');
});

test('the cheating test players show exactly what they say, and nothing in js/ knows them', () => {
  const fs = require('fs'), path = require('path'), C = require('../tools/own/cheat.js'); let n = 0;
  for (const d of ['../js', '../js/own']) for (const f of fs.readdirSync(path.join(__dirname, d))) if (f.endsWith('.js')) assert.ok(!/cheat-v42|cheat-own|own\/cheat/.test(fs.readFileSync(path.join(__dirname, d, f), 'utf8')), f);
  for (const [s, p] of spots(60, 8, 13)) {
    const base = AD.seatView({ ...s, hist: undefined, histVp: undefined }, p); assert.deepStrictEqual(C.show(s, p, 'none'), base);
    const h = C.show(s, p, 'hands'), c = C.show(s, p, 'cards'), q = (p + 1) % 4; assert.deepStrictEqual(h.players[q].res, s.players[q].res); assert.strictEqual(h.players[q].dev, s.players[q].dev.length); assert.strictEqual(h.deck, s.deck.length);
    assert.deepStrictEqual(c.players[q].dev, s.players[q].dev); assert.strictEqual(c.players[q].res, E.sum(s.players[q].res)); assert.deepStrictEqual(c.deck.slice().sort(), s.deck.slice().sort()); if (c.deck.slice().join() !== c.deck.slice().join()) n++;
  }
  assert.ok(n > 40);
});

// ------------------------------------------------------------ numbers worked out for the net (js/own/own-aids.js)
const N = require('../js/own/own-encode.js'), A = require('../js/own/own-aids.js'), F = A.fieldsOf(A.GROUPS).map(f => f[0]);
const TABLES = [[4, {}], [3, {}], [3, { vp: 8 }], [4, { vp: 13 }], [4, { trade: 'none' }], [4, { trade: 'open' }], [4, { trade: 'ask' }], [3, { vp: 12, trade: 'open' }], [5, {}], [6, { vp: 12 }], [2, {}], [4, 'wild'], [5, 'wild']];
const numbers = (vw, me, m, on = A.GROUPS) => { const x = A.encode(vw, me, { draft: m.draft }, m, on), f = A.fieldsOf(on).map(y => y[0]); return Array.from({ length: vw.n }, (_, k) => Object.fromEntries(f.map((name, i) => [name, x[k * f.length + i]]))); };
// a game by Hard with every seat's notes; stop(st, notes) sees every position
function game(seed, n, rules, stop, limit) {
  const rng = mulberry(seed), notes = Array.from({ length: n }, () => N.freshNotes(n)); let st = E.newGame(notes.map((_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, seed); if (rules === 'wild') { const Z = require('../tools/own/wild.js'); Z.put(st, Z.wild(seed, { n })); } else st.rules = { ...st.rules, ...rules };
  for (let i = 0; st.phase !== 'over' && i < (limit || 900); i++) { notes.forEach((m, q) => N.follow(st, q, m)); stop(st, notes); const p = E.actors(st)[0]; st = E.apply(st, p, Hard.choose(st, p, rng)); }
}
const after = (s, p, d) => { const g = E.geo(s), h = s.players[p].res.slice(); if (d !== 7) s.hexNum.forEach((k, x) => { if (k === d && x !== s.robber) for (const v of g.hexVerts[x]) if (s.vOwner[v] === p) h[s.hexRes[x]] += s.vLevel[v]; }); return h; };
const dice = f => { let n = 0; for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) if (f(a + b)) n++; return n; };
// can this hand pay for it, trying every row of bank trades
function reachable(h, cost, rate) { const seen = new Set(), q = [h]; for (const x of q) { if (E.canPay(x, cost)) return true; for (let a = 0; a < 5; a++) if (x[a] >= rate[a]) for (let b = 0; b < 5; b++) if (b !== a) { const y = x.slice(); y[a] -= rate[a]; y[b]++; const k = y.join(); if (!seen.has(k)) { seen.add(k); q.push(y); } } } return false; }

test('next turn: my chances are what trying all 36 rolls and every row of bank trades gives', () => {
  let n = 0, roads = 0, some = 0;
  for (const [s, p] of spots(500, 7, 21)) {
    if (s.phase !== 'roll') continue; const got = numbers(AD.seatView(s, p), p, N.freshNotes(4), ['next'])[0], rate = [0, 1, 2, 3, 4].map(r => E.rate(s, p, r)), chance = c => dice(d => reachable(after(s, p, d), c, rate));
    const near = (st, k) => (E.legalSettles(st, p).length ? 0 : k ? 1 + Math.min(98, ...E.legalRoads(st, p).map(e => { const c = { ...st, eOwner: st.eOwner.slice() }; c.eOwner[e] = p; return near(c, k - 1); })) : 98), k = near(s, 2);
    assert.strictEqual(got.nRoad, E.roadsLeft(s, p) ? chance(E.COST.road) : 0); assert.strictEqual(got.nCard, s.deck.length ? chance(E.COST.dev) : 0);
    assert.strictEqual(got.nCity, E.citiesLeft(s, p) && s.vOwner.some((o, v) => o === p && s.vLevel[v] === 1) ? chance(E.COST.city) : 0);
    if (k < 3) { assert.strictEqual(got.nTown, E.settlesLeft(s, p) && E.roadsLeft(s, p) >= k ? chance(E.COST.settle.map((c, r) => c + (r < 2 ? k : 0))) : 0); if (k) roads++; } n++; if (got.nTown > 0 && got.nTown < 36) some++;
  }
  console.log({ n, roads, some }); assert.ok(n > 80 && roads > 15 && some > 10);
});

test('the chance to win at my next roll fits the exact sure-win search over all 36 rolls', () => {
  let n = 0, off = 0, wrong = 0, some = 0;
  for (const [s, p] of spots(700, 9, 22)) {
    if (s.phase !== 'roll' || s.players[p].dev.some(c => 'RPM'.includes(c))) continue; const said = numbers(AD.seatView(s, p), p, N.freshNotes(4), ['win'])[0].nWin;
    const exact = dice(d => { const c = copy(s); c.phase = 'main'; c.players[p].res = after(s, p, d); c.bank = c.bank.map(() => 9); return W.solve(AD.seatView(c, p), p).win; }); n++; if (exact) some++; off += Math.abs(exact - said); if (Math.abs(exact - said) > 6) wrong++;
  }
  console.log({ n, some, averageOff: +(off / n).toFixed(2), farOff: wrong }); assert.ok(n > 60 && some > 15); assert.ok(off / n < 1.5, 'off by ' + off / n + ' of 36'); assert.ok(wrong / n < 0.08);
});

test('the others: with hands everyone can count, the seat that rolls next has the same chances as from its own side', () => {
  let n = 0; for (const seed of [31, 32, 33, 34]) game(seed, 4, {}, (st, notes) => {
    if (st.phase !== 'main' || st.turns > 60) return; const p = (st.turn + 1) % 4, me = st.turn, m = copy(notes[me]); st.players.forEach((P, q) => { m.est[q] = P.res.slice(); }); const known = N.hands(AD.seatView(st, me), me, m, st.players[me].res, st.bank)[p]; if (known.some((c, r) => Math.abs(c - st.players[p].res[r]) > 0.02)) return;
    const a = numbers(AD.seatView(st, me), me, m, ['next'])[1], k = copy(st); k.turn = p; k.phase = 'roll'; const b = numbers(AD.seatView(k, p), p, N.freshNotes(4), ['next'])[0]; assert.deepStrictEqual(a, b); n++;
  }); assert.ok(n > 10, n + '');
});

// every way to deal the missing cards, weighed by how long each was held
function deal(left, slots) {
  const at = slots.map(() => [0, 0, 0, 0, 0]); let all = 0; const pick = [];
  const go = (i, w, l) => { if (i === slots.length) { all += w; pick.forEach((t, k) => { at[k][t] += w; }); return; } for (let t = 0; t < 5; t++) if (l[t]) { const k = l.slice(); k[t]--; pick[i] = t; go(i + 1, w * l[t] * (t === 1 ? 1 : A.KEPT[A.TYPES[t]][Math.min(slots[i], A.KEPT[A.TYPES[t]].length - 1)]), k); } };
  go(0, 1, left); return at.map(a => a.map(x => x / all));
}
test('unplayed cards: by hand, and against every way to deal them', () => {
  const st = newGame(5), m = N.freshNotes(4); st.phase = 'main'; st.turn = 0; for (const [q, l] of [[1, 'V'], [2, 'KV']]) { st.players[q].dev = l.split(''); for (const c of l) st.deck.splice(st.deck.indexOf(c), 1); st.players[q].vpCards = 1; }
  m.own[1] = { t: 4, bought: [3] }; m.own[2] = { t: 9, bought: [0, 5] }; const vw = AD.seatView(st, 0), c = A.cards(vw, 0, m);
  assert.deepStrictEqual([N.ages(m, 1, 1), N.ages(m, 2, 2), N.ages(m, 3, 0)], [[0], [8, 3], []]); // bought in the last turn: no turn yet to play it
  const flat = A.cards(vw, 0, m, true); for (const x of flat[1].cards[0]) assert.ok(x >= 0); [14, 5, 2, 2, 2].forEach((k, t) => assert.ok(Math.abs(flat[2].cards[0][t] - k / 25) < 1e-6)); // nothing known: 14 knights, 5 points, ... of 25
  const exact = deal([14, 5, 2, 2, 2], [0, 8, 3]), said = [c[1].cards[0], ...c[2].cards]; said.forEach((r, i) => r.forEach((x, t) => assert.ok(Math.abs(x - exact[i][t]) < 0.035, [i, t, x, exact[i][t]].join()))); assert.ok(said[1][1] > said[2][1] && said[2][1] > said[0][1], 'held longer, more likely a point');
  st.players[3].dev = ['V']; st.players[2].dev = ['V', 'V']; st.deck = st.deck.filter(k => k !== 'V'); m.own[3] = { t: 5, bought: [1] }; const near = copy(st); near.rules.vp = 2; const v = A.cards(AD.seatView(near, 0), 0, m)[2]; assert.deepStrictEqual([E.publicVP(near, 2), v.points.length], [0, 2], 'with two points it would have won');
  const all = copy(st); all.players[0].dev = ['V', 'V', 'V', 'V', 'V']; all.players[0].vpCards = 5; assert.ok(A.cards(AD.seatView(all, 0), 0, m)[2].points[0] > 1 - 1e-6, 'I hold every point card');
  // played cards are gone from what is left, and knights lying open
  st.stats = st.stats || st.players.map(() => ({ play: {} })); st.stats[1].play.K = 14; assert.ok(A.cards(AD.seatView(st, 0), 0, m)[1].knights < 1e-6);
});

test('numbers without a turn: rolls to a build, roads, knights, first at a corner (by hand)', () => {
  assert.strictEqual(A.until([1, 1, 1, 0, 0], [0, 0, 0, 6, 0], E.COST.settle, [4, 4, 4, 4, 4], 0), 6); // one wheat at 6 of 36
  assert.strictEqual(A.until([1, 1, 1, 1, 0], [0, 0, 0, 0, 0], E.COST.settle, [4, 4, 4, 4, 4], 2), 2); assert.strictEqual(A.until([0, 0, 0, 0, 0], [0, 0, 0, 0, 0], E.COST.road, [4, 4, 4, 4, 4], 0), 40);
  assert.strictEqual(A.until([0, 0, 0, 0, 0], [36, 0, 0, 0, 0], E.COST.road, [2, 4, 4, 4, 4], 0), 3); // three wood: one brick for two
  const g = newGame(3), t = (turn, phase) => [0, 1, 2, 3].map(p => A.rollsTo({ ...g, turn, phase }, p)); assert.deepStrictEqual([t(1, 'main'), t(1, 'roll')], [[3, 0, 1, 2], [4, 1, 2, 3]]);
  g.phase = 'main'; g.turn = 0; g.vOwner.fill(-1); const path = e => { const way = [], used = new Set([e]); let v = e; while (way.length < 5) { const k = E.G.V[v].edges.find(j => !used.has(E.G.E[j].v.find(u => u !== v))); if (k === undefined) return null; v = E.G.E[k].v.find(u => u !== v); used.add(v); way.push([k, v]); } return way; }, e = E.G.V.findIndex((v, i) => { const w = path(i); return w && E.G.V[w[1][1]].adj.length === 3; }); g.vOwner[e] = 0; g.vLevel[e] = 1; let x = numbers(AD.seatView(g, 0), 0, N.freshNotes(4), ['long'])[0]; assert.deepStrictEqual([x.lRoads, x.lKnights, x.lCut], [7, 3, 0]);
  const c4 = copy(g); let left = 5; c4.vOwner.forEach((o, i) => { if (o < 0 && left && !E.G.V[i].adj.some(u => c4.vOwner[u] >= 0)) { c4.vOwner[i] = 0; c4.vLevel[i] = left-- > 4 ? 1 : 2; } }); c4.players[0].res = [0, 0, 0, 2, 3]; const full = numbers(AD.seatView(c4, 0), 0, N.freshNotes(4), ['next'])[0].nCity; c4.vLevel[c4.vLevel.indexOf(2)] = 1; assert.deepStrictEqual([full, numbers(AD.seatView(c4, 0), 0, N.freshNotes(4), ['next'])[0].nCity], [0, 36], 'four cities is all there are');
  const way = path(e); way.slice(0, 4).forEach(([k]) => { g.eOwner[k] = 0; }); g.roadLen = [4, 0, 0, 0];
  g.players[0].knights = 2; x = numbers(AD.seatView(g, 0), 0, N.freshNotes(4), ['long'])[0]; assert.deepStrictEqual([x.lRoads, x.lKnights, x.lCut], [1, 1, 0]);
  const out = E.G.V[way[1][1]].edges.find(j => !way.some(w => w[0] === j)); g.eOwner[out] = 1; x = numbers(AD.seatView(g, 0), 0, N.freshNotes(4), ['long'])[0]; assert.strictEqual(x.lCut, 2); // four in a row, a town in the middle leaves two
});

test('no peeking and every kind of table: hidden cards swapped give the same numbers, in range, at 2 to 6 players, 8 to 13 points, any trade rule, wild tables', () => {
  let swapped = 0; const seen = {}, rng = mulberry(8);
  TABLES.forEach(([n, rules], i) => game(60 + i, n, rules, (st, notes) => {
    if (st.phase === 'setup' || rng() > 0.12) return; const p = Math.floor(rng() * n), k = copy(st), o = [...Array(n).keys()].filter(q => q !== p), pool = o.flatMap(q => k.players[q].res.flatMap((c, r) => Array(c).fill(r))), dev = o.flatMap(q => k.players[q].dev).concat(k.deck);
    for (const l of [pool, dev]) for (let j = l.length - 1; j > 0; j--) { const z = Math.floor(rng() * (j + 1)); [l[j], l[z]] = [l[z], l[j]]; }
    for (const q of o) { const Q = k.players[q], s = E.sum(Q.res), d = Q.dev.length, f = Q.fresh.length; Q.res = [0, 0, 0, 0, 0]; pool.splice(0, s).forEach(r => { Q.res[r]++; }); Q.dev = dev.splice(0, d); Q.vpCards = Q.dev.filter(c => c === 'V').length; Q.fresh = Q.dev.slice(0, f); } k.deck = dev; if (JSON.stringify(k.players) !== JSON.stringify(st.players)) swapped++;
    const a = A.encode(AD.seatView(st, p), p, { draft: notes[p].draft }, notes[p], A.GROUPS), b = A.encode(AD.seatView(k, p), p, { draft: notes[p].draft }, notes[p], A.GROUPS); assert.deepStrictEqual(b, a); assert.strictEqual(a.length, A.size(n, E.geo(st).V.length, A.GROUPS));
    A.fieldsOf(A.GROUPS).forEach(([name, r], f) => { for (let q = 0; q < n; q++) { const x = a[q * F.length + f]; assert.ok(x < r); if (x) seen[name] = 1; } }); for (const c of a.subarray(n * F.length)) assert.ok(c < A.RACE);
    // switched off = not there, switched on alone = the same numbers
    const win = numbers(AD.seatView(st, p), p, notes[p], ['win']), all = numbers(AD.seatView(st, p), p, notes[p]); win.forEach((w, q) => assert.strictEqual(w.nWin, all[q].nWin));
    if (rules !== 'wild' && rules.vp === undefined) { const far = { ...st, rules: { ...st.rules, vp: 13 } }; numbers(AD.seatView(far, p), p, notes[p], ['win']).forEach((w, q) => assert.ok(w.nWin <= win[q].nWin + 1)); }
  }));
  assert.ok(swapped > 200, swapped + ''); for (const f of F) assert.ok(seen[f], f);
});

test('a net with new numbers: at zero they change nothing, bit for bit; notes saved by an older version still work', () => {
  const Net = require('../js/own/own-net.js'), Player = require('../js/own/own-player.js'), { file } = require('./own-net-file.js'), S = N.SCHEMA, on = ['next', 'win', 'dev', 'race'], aids = A.schema(on); let n = 0;
  for (const simd of [true, false]) {
    const old = Player.brain(Net.load(file(S, 5), { simd })), zero = Player.brain(Net.load(file({ ...S, aids }, 5, 0), { simd })), full = Player.brain(Net.load(file({ ...S, aids }, 5, 1), { simd })); assert.throws(() => Player.brain(Net.load(file({ ...S, aids: { ...aids, seat: aids.seat.slice().reverse() } }, 5, 0))));
    for (const [k, rules] of [[4, {}], [3, { vp: 8 }]]) game(80, k, rules, (st, notes) => { if (st.turns % 7 || st.phase !== 'main') return; const p = st.turn, m = notes[p], ask = b => b.ask(AD.seatView(st, p), p, { draft: m.draft }, m), a = ask(old); assert.deepStrictEqual(ask(zero), a); assert.notDeepStrictEqual(ask(full), a); n++; });
  }
  assert.ok(n > 20, n + ''); game(81, 4, {}, (st, notes) => { if (st.turns < 40 || st.phase !== 'main') return; const m = copy(notes[0]); delete m.own; A.encode(AD.seatView(st, 0), 0, { draft: m.draft }, m, A.GROUPS); N.follow({ ...st, log: [] }, 0, m); assert.strictEqual(m.own.length, 4); }, 400);
});

test('teacher games played again from their picks: the same input byte for byte, also with older fields, and a changed pick is noticed', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), D = require('../tools/own/data.js'), T = require('../tools/own/teacher.js'), R = require('../tools/own/replay.js'), Player = require('../js/own/own-player.js'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aids-')), rng = mulberry(4);
  const brain = { everyOffer: true, offers: 2, ask: vw => { const a = N.idsOf(vw); return { logits: Float32Array.from({ length: a.count }, (_, i) => 3 * rng() + (i < a.tile ? 2 : i === a.open ? 3 : i === a.end ? 1.5 : 0)), value: 0.5 }; } }, base = path.join(dir, 'a'), w = new D.Writer(base); for (const b of [1000005, 1000046, 1000047]) w.game(b, D.play(b, T, { gs: Player.make(brain), brain })); w.close({ student: false, tables: '' });
  const s = R.file({ base, out: path.join(dir, 'z'), mode: 'aids', name: 'a' }); assert.deepStrictEqual([s.boards, s.broken, s.rows], [3, 0, w.choices], s.why.join()); const f = JSON.parse(fs.readFileSync(path.join(dir, 'z/a.json'))); assert.strictEqual(fs.statSync(path.join(dir, 'z/a.z')).size, w.choices * A.size(4, 54, A.GROUPS)); assert.strictEqual(fs.statSync(path.join(dir, 'z/a.x')).size, w.choices * f.info.length);
  const z0 = fs.readFileSync(base + '.z'), z1 = fs.readFileSync(path.join(dir, 'z/a.z')), m0 = fs.readFileSync(base + '.m'), w1 = A.size(4, 54, A.GROUPS) , all = F.length; let c = 0; assert.strictEqual(z0.length, m0.length / 16 * 40); // the numbers written while a game is made = those of the replay
  for (let i = 0; i < m0.length / 16; i++) { if (!(m0[i * 16 + 11] & 1)) continue; for (let p = 0; p < 4; p++) assert.ok(z0.subarray(i * 40 + p * 10, i * 40 + p * 10 + 10).equals(z1.subarray(c * w1 + p * all, c * w1 + p * all + 10))); c++; }
  const X = fs.readFileSync(base + '.x'), J = JSON.parse(fs.readFileSync(base + '.json')), old = { ...J.info.schema, table: J.info.schema.table.slice(0, -5), seat: J.info.schema.seat.slice(0, -6) }, keep = R.shrink(old, 4), L = J.info.length, rows = X.length / L, Y = Buffer.alloc(rows * keep.length); for (let i = 0; i < rows; i++) keep.forEach((c, j) => { Y[i * keep.length + j] = X[i * L + c]; });
  fs.writeFileSync(base + '.x', Y); fs.writeFileSync(base + '.json', JSON.stringify({ ...J, info: { ...J.info, schema: old, length: keep.length } })); const o = R.file({ base, out: '', mode: 'rates', name: 'a' }); assert.deepStrictEqual([o.boards, o.broken], [3, 0], o.why.join());
  const M = fs.readFileSync(base + '.m'); for (let i = 0; i < rows; i++) if (M[i * 16 + 10] === 5 && M.readUInt16LE(i * 16 + 4) === 208) { M.writeUInt16LE(M.readUInt16LE(i * 16 + 4) === 208 ? 276 : 208, i * 16 + 4); break; } fs.writeFileSync(base + '.m', M); let bad; try { bad = R.file({ base, out: '', mode: 'rates', name: 'a' }).broken; } catch (e) { bad = 1; } assert.ok(bad > 0); fs.rmSync(dir, { recursive: true });
});
test('5 and 6 players: building between turns counts, without trades; cards bought then may be played in the next own turn', () => {
  const st = E.newGame([0, 1, 2, 3, 4].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, 4); assert.ok(st.rules.big); st.phase = 'main'; st.turn = 0; st.hexNum = st.hexNum.map(() => 0); // nothing comes in
  st.players[0].res = [4, 0, 0, 0, 0]; const card = s => numbers(AD.seatView(s, 0), 0, N.freshNotes(5), ['next'])[0]; st.vOwner.fill(-1); st.eOwner.fill(-1); st.players[0].res = [5, 0, 0, 0, 0]; assert.strictEqual(card(st).nRoad, 36, 'four wood for a brick in my own turn'); // (bank 4:1)
  st.turn = 1; assert.strictEqual(card(st).nRoad, 0, 'no trades between turns'); st.players[0].res = [1, 1, 0, 0, 0]; assert.strictEqual(card(st).nRoad, 36);
  const s = (phase, turn, queue) => [0, 1, 2].map(p => A.soonest({ ...st, phase, turn, build: queue && { queue } }, p).join()); assert.deepStrictEqual([s('main', 1), s('roll', 1), s('build', 1, [2, 3])], [['0,false', '0,true', '0,false'], ['1,false', '1,true', '1,false'], ['1,false', '1,false', '0,false']]);
  assert.deepStrictEqual([0, 1, 2].map(p => A.rollsTo({ ...st, phase: 'build', turn: 1 }, p)), [4, 5, 1]);
  const m = N.freshNotes(5); let n = 0; const log = (...l) => N.follow({ n: 5, rules: { big: true }, phase: 'main', log: l.map(e => ({ n: ++n, ...e })) }, 0, m), roll = p => ({ k: 'roll', p });
  log(roll(2), { k: 'buy', p: 2 }, { k: 'end', p: 2 }); assert.deepStrictEqual(N.ages(m, 2, 1), [0]); log({ k: 'buy', p: 1 }, roll(1)); assert.deepStrictEqual(N.ages(m, 1, 1), [0]); log({ k: 'play', p: 1, card: 'K' }); assert.strictEqual(m.own[1].bought.length, 0, 'bought between turns, played in the next one'); log(roll(3), { k: 'buy', p: 3 }, { k: 'play', p: 3, card: 'K' }); assert.strictEqual(m.own[3].bought.length, 1, 'bought in this turn: can\'t be the one played');
});
test('a wild deck and bank: what is left to find is what the table began with', () => {
  const Z = require('../tools/own/wild.js'), st = newGame(5); Z.put(st, { ...Z.wild(1, { n: 4 }), n: 4, mix: [0, 6, 0, 0, 0], bank: 13 }); st.phase = 'main'; st.turn = 0; st.players[1].dev = ['V']; st.players[1].vpCards = 1; st.deck.pop(); const c = A.cards(AD.seatView(st, 0), 0, N.freshNotes(4))[1]; assert.ok(c.points[1] > 1 - 1e-6 && c.knights < 1e-6);
});
module.exports = { spots, brute, follow, copy, newGame };
