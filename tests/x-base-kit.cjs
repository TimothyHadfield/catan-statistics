// Checks every expansion runs (docs/expansions/API.md, section 9).
//   const K = require('./x-base-kit.cjs');
//   K.playRandom({ rules: { x: { sea: {} } }, n: 4, seed: 7 })      a whole game by random legal moves
//   K.playComputers({ rules: { x: { sea: {} } }, n: 4, seed: 7 })   a whole game by the computers
// Both return { st, moves, types: { moveType: times }, phases: { phase: times } } and throw on anything wrong.
// Options: levels (['hard', ...]), check(st) = your own check after every move, conserve: false when your rules create or
// destroy hand cards, maxMoves (default 20000), pick(moves, st, p, rng) = choose the random move yourself.
'use strict';
const assert = require('node:assert');
const E = require('../js/engine.js'), CG = require('../js/adapter.js');
const copy = o => JSON.parse(JSON.stringify(o));
function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const seatsOf = (n, levels) => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: (levels && levels[i]) || 'medium' }));
function start(o) { return E.newGame(seatsOf(o.n || 4, o.levels), copy(o.rules || {}), o.seed || 1); }

const totals = st => st.bank.map((b, r) => b + st.players.reduce((a, P) => a + P.res[r], 0));
// what must hold in any state of any expansion game
function sane(st, tot, o) {
  st.players.forEach((P, p) => P.res.forEach((c, r) => assert.ok(Number.isInteger(c) && c >= 0, `seat ${p} has ${c} of ${E.kinds(st)[r]}`)));
  if (o.conserve !== false) assert.deepStrictEqual(totals(st), tot, 'hand cards appeared or vanished');
  if (st.phase !== 'over') { const A = E.actors(st); assert.ok(A.length, 'nobody can act in ' + st.phase); assert.ok(A.every(p => st.players[p] && st.players[p].kind !== 'none'), 'a seat nobody plays must act in ' + st.phase); }
  if (o.check) o.check(st);
}
function views(st) {
  assert.deepStrictEqual(copy(st), JSON.parse(JSON.stringify(copy(st))));
  assertPlain(st, 'state');
  const g = E.view(st); assertPlain(g, 'view'); assert.ok(!('seed' in g) && !('dseed' in g), 'the seed is hidden');
  st.players.forEach((P, p) => {
    const s = CG.merge(g, copy(CG.game.privateView(st, p)), p);
    assert.deepStrictEqual(E.actors(s), E.actors(st), 'the page must know who acts from the public state');
    E.legal(s, p); // the page asks what is legal with only what this seat may know
    st.players.forEach((_, i) => { E.publicVP(s, i); E.pointRows(s, i); });
    CG.seatView(st, p);
  });
}
function assertPlain(o, where) { // survives JSON: no undefined, NaN, Map, functions
  if (o === null || typeof o === 'string' || typeof o === 'boolean') return;
  if (typeof o === 'number') return assert.ok(Number.isFinite(o), where + ' is ' + o);
  assert.ok(typeof o === 'object' && (Array.isArray(o) || Object.getPrototypeOf(o) === Object.prototype), where + ' does not survive JSON');
  for (const k of Object.keys(o)) { if (o[k] === undefined && !Array.isArray(o)) continue; assertPlain(o[k], where + '.' + k); }
}

function play(o, choose) {
  let st = start(o); const tot = totals(st), types = {}, phases = {}, max = o.maxMoves || 20000; let moves = 0;
  sane(st, tot, o); views(st);
  while (st.phase !== 'over') {
    if (moves >= max) assert.fail( `the game is not over after ${max} moves (turn ${st.turns}, phase ${st.phase}, points ${st.players.map((_, i) => E.vp(st, i))}, moves ${JSON.stringify(types)})`);
    const A = E.actors(st), p = A[moves % A.length], a = choose(st, p);
    phases[st.phase] = (phases[st.phase] || 0) + 1; types[a.t] = (types[a.t] || 0) + 1;
    if (moves % 40 === 17) { // saved and loaded: the same move must give the same state
      const again = E.apply(copy(st), p, copy(a)); st = E.apply(st, p, a);
      assert.deepStrictEqual(copy(again), copy(st), 'a reloaded game goes on differently'); st = again; views(st);
    } else { try { st = E.apply(st, p, a); } catch (e) { e.message = `${JSON.stringify(a)} in ${st.phase}: ${e.message}`; throw e; } }
    sane(st, tot, o); moves++;
  }
  views(st);
  return { st, moves, types, phases };
}
/** A whole game of random legal moves (and a few offers), by type first so that ending the turn stays common. */
function playRandom(o) {
  const r = mulberry((o.seed || 1) * 104729), any = a => a[Math.floor(r() * a.length)];
  return play(o, (st, p) => {
    const L = E.legal(st, p); assert.ok(L.length, 'no legal move in ' + st.phase);
    if (st.phase === 'main' && r() < 0.03 && E.can(st, p, 'offer') === true) { // now and then an offer, which legal() does not list
      const h = st.players[p].res, g = h.map((c, i) => (c ? i : -1)).filter(i => i >= 0), w = any(h.map((_, i) => i));
      if (g.length && any(g) !== w) { const give = h.map(() => 0), get = h.map(() => 0), x = g.find(i => i !== w); if (x !== undefined && st.offers < 3) { give[x] = 1; get[w] = 1; const a = { t: 'offer', give, get }; try { E.apply(copy(st), p, a); return a; } catch (e) { /* refused: something else */ } } }
    }
    if (o.pick) { const a = o.pick(L, st, p, r); if (a) return a; }
    const t = any([...new Set(L.map(m => m.t))]); return any(L.filter(m => m.t === t));
  });
}
/** A whole game by the computers. refused = moves they wanted that were not legal (should be 0 or nearly). */
function playComputers(o) {
  const r = mulberry((o.seed || 1) * 7919), before = CG.refused.n;
  const out = play(o, (st, p) => { const s = JSON.stringify(st), a = CG.game.bot({ state: st }, p, r); assert.strictEqual(JSON.stringify(st), s, 'the computer changed the game while thinking'); return a; });
  return Object.assign(out, { refused: CG.refused.n - before, lastRefused: CG.refused.last });
}
module.exports = { E, CG, start, playRandom, playComputers, views, copy, mulberry };
