// The base game must stay byte for byte what it was before the expansion hooks (docs/expansions/API.md).
// tests/x-base-fixture.json was recorded on commit a81c1ed, BEFORE js/engine.js got any hook: whole games of
// Hard / Medium / Easy at 3-6 players with every house rule, plus games of random moves (many of them illegal, so the
// refusals are covered too). Per move it keeps a hash of the full state's JSON; per game a hash of all views
// (public, each seat's private and seatView) and the final state.
//   node --test tests/x-base.test.js            check
//   node tests/x-base.test.js record            write the fixture (only ever on known-good base code)
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), CG = require('../js/adapter.js');
const FILE = path.join(__dirname, 'x-base-fixture.json');
// st.stats[p].spent (card efficiency, 2026-12-28) and st.rec (the record for the Stats sheet, 2026-12-31) are newer than the
// recording: left out here, all the rest must be the same
const J = x => JSON.stringify(x, (k, v) => (k === 'spent' || k === 'rec' ? undefined : v));

const hash = (s, n = 6) => crypto.createHash('sha1').update(s).digest('hex').slice(0, n);
function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const H = 'hard', M = 'medium', Z = 'easy';
const AI_GAMES = [
  { lv: [H, H, H], seed: 11 }, { lv: [H, M, H, M], seed: 12, rules: { first: 2 } }, { lv: [H, H, M, H, M], seed: 13 }, { lv: [M, H, H, M, H, H], seed: 14, rules: { first: 5 } },
  { lv: [H, M, H], seed: 21, rules: { friendly: true } }, { lv: [H, H, M, M], seed: 22, rules: { balanced: true } }, { lv: [H, M, M, H], seed: 23, rules: { spread: true } },
  { lv: [M, H, H], seed: 24, rules: { board: 'beginner' } }, { lv: [H, H, H, H], seed: 25, rules: { vp: 8 } }, { lv: [H, M, H, M], seed: 26, rules: { vp: 13 } },
  { lv: [M, M, M, M, M, M], seed: 27, rules: { friendly: true, balanced: true } }, { lv: [H, M, Z, M, H], seed: 28, rules: { spread: true, vp: 9 } },
  { lv: [M, M, M], seed: 29, rules: { diceSeed: 77 } }, { lv: [Z, Z, Z, Z], seed: 30, rules: { friendly: true, assists: { odds: false } } },
];
const RANDOM_GAMES = [{ n: 3, seed: 41 }, { n: 4, seed: 42, rules: { friendly: true } }, { n: 5, seed: 43 }, { n: 6, seed: 44, rules: { balanced: true } }];

const views = st => J([E.view(st), st.players.map((_, p) => [CG.game.privateView(st, p), CG.seatView(st, p)])]);
const start = (n, lv, g) => E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: lv ? lv[i] : M })), Object.assign({}, g.rules), g.seed);

function aiGame(g) {
  let st = start(g.lv.length, g.lv, g); const rng = mulberry(g.seed * 7919), moves = [hash(J(st))], V = crypto.createHash('sha1');
  while (st.phase !== 'over') {
    const p = E.actors(st)[0], a = AI.choose(st, p, rng);
    st = E.apply(JSON.parse(JSON.stringify(st)), p, a);
    moves.push(hash(J([p, a, st]))); if (moves.length % 7 === 0) V.update(views(st));
  }
  V.update(views(st));
  return { moves: moves.join(''), views: V.digest('hex'), end: hash(J(st), 40) };
}
// any move at all, legal or not: what the engine answers (state or message) must stay the same
function randomMove(st, p, r) {
  const k = n => Math.floor(r() * n), geo = E.geo(st), pick = a => a[k(a.length)], hand = m => [0, 0, 0, 0, 0].map(() => (r() < 0.6 ? 0 : k(m)));
  if (r() < 0.12) return pick([null, 5, {}, { t: 'nope' }, { t: 'road', e: -1 }, { t: 'settle', v: 999 }, { t: 'robber', h: 99 }, { t: 'bank', give: 1, get: 1 }, { t: 'roll' }, { t: 'end' }, { t: 'answer', yes: true }, { t: 'cancel' }, { t: 'stop' }]);
  switch (st.phase) {
    case 'setup': return st.sub === 'settle' ? { t: 'settle', v: r() < 0.2 ? k(geo.V.length) : pick(E.setupSpots(st)) } : { t: 'road', e: r() < 0.3 ? k(geo.E.length) : pick(geo.V[st.lastV].edges) };
    case 'roll': return r() < 0.3 ? { t: 'play', card: pick(['K', 'R', 'P', 'M']), r1: k(6), r2: k(5) } : { t: 'roll' };
    case 'discard': { const h = st.players[p].res, c = [0, 0, 0, 0, 0]; let need = st.discard[p] + (r() < 0.1 ? 1 : 0); for (let i = 0; i < 200 && need; i++) { const q = k(5); if (c[q] < h[q]) { c[q]++; need--; } } return { t: 'discard', cards: c }; }
    case 'robber': { const h = r() < 0.2 ? k(geo.HEXES.length) : pick(E.robberHexes(st, p)), v = E.victims(st, p, h); return { t: 'robber', h, from: v.length ? pick(v) : -1 }; }
    case 'roads': return r() < 0.1 ? { t: 'stop' } : { t: 'road', e: pick(E.legalRoads(st, p)) };
    case 'trade': return st.offer.stage === 'ask' ? { t: 'answer', yes: r() < 0.5 } : r() < 0.3 ? { t: 'cancel' } : { t: 'deal', with: r() < 0.2 ? k(st.n) : st.offer.resp.indexOf(true) };
  }
  const L = [{ t: 'end' }, { t: 'buy' }, { t: 'play', card: pick(['K', 'R', 'P', 'M']), r1: k(5), r2: k(5) }, { t: 'bank', give: k(5), get: k(5) }, { t: 'offer', give: hand(2), get: hand(2) }];
  const e = E.legalRoads(st, p), s = E.legalSettles(st, p), c = st.vOwner.map((o, v) => (o === p && st.vLevel[v] === 1 ? v : -1)).filter(v => v >= 0);
  if (e.length) L.push({ t: 'road', e: pick(e) }); if (s.length) L.push({ t: 'settle', v: pick(s) }, { t: 'settle', v: pick(s) }); if (c.length) L.push({ t: 'city', v: pick(c) }, { t: 'city', v: pick(c) });
  return pick(L);
}
function randomGame(g) {
  let st = start(g.n, null, g); const r = mulberry(g.seed * 104729), moves = [hash(J(st))]; let refused = 0;
  for (let i = 0; i < 1800 && st.phase !== 'over'; i++) {
    const act = E.actors(st), p = r() < 0.04 ? Math.floor(r() * g.n) : act[Math.floor(r() * act.length)], a = randomMove(st, p, r), s = JSON.parse(JSON.stringify(st)); let out;
    try { st = E.apply(s, p, a); out = J(st); } catch (err) { refused++; out = err.message; }
    moves.push(hash(p + out, 4));
  }
  return { moves: moves.join(''), refused, views: hash(views(st), 40), end: hash(J(st), 40) };
}

if (process.argv[2] === 'record') {
  const out = { ai: AI_GAMES.map(aiGame), random: RANDOM_GAMES.map(randomGame) };
  fs.writeFileSync(FILE, JSON.stringify(out, null, 1));
  console.log('recorded', out.ai.map(g => g.moves.length / 6 - 1).join(' '), 'moves by the computers;', out.random.map(g => `${Math.floor(g.moves.length / 4) - 1} (${g.refused} refused)`).join(' '), 'random');
} else {
  const { test } = require('node:test'), assert = require('node:assert');
  const fix = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  // the first move whose state differs, so a failure says where to look
  const same = (got, want, w, label) => {
    if (got.moves !== want.moves) { let i = 0; while (got.moves.slice(i * w, i * w + w) === want.moves.slice(i * w, i * w + w)) i++; assert.fail(`${label}: the state differs from the base game's from step ${i} of ${want.moves.length / w}`); }
    assert.deepStrictEqual(got, want, label);
  };
  AI_GAMES.forEach((g, i) => test(`base game unchanged: ${g.lv.join(' ')} ${JSON.stringify(g.rules || {})}`, () => same(aiGame(g), fix.ai[i], 6, 'computers')));
  RANDOM_GAMES.forEach((g, i) => test(`base game unchanged: random moves, ${g.n} players ${JSON.stringify(g.rules || {})}`, () => same(randomGame(g), fix.random[i], 4, 'random')));
}
