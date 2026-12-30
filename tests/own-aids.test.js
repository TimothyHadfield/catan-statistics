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
module.exports = { spots, brute, follow, copy, newGame };
