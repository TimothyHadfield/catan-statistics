// Shared by the tests of the look-ahead TEST for Explorers (tools/x/ep-look.cjs, docs/expansions/ep-look-log.md). Not on the site.
'use strict';
const assert = require('node:assert'), { E, CG, mulberry, copy } = require('./x-base-kit.cjs'), R = require('../js/x/ep.js'), HARD = require('../js/x/ep-ai.js'), { make } = require('../tools/x/ep-look.cjs'), K = require('../tools/x/kits.cjs');
const KIT = K.kits.ep, X = st => st.x.ep, sum = a => a.reduce((x, y) => x + y, 0), { HIDDEN, SEA } = E.TILE;
function start(scen, n, seed) { const G = KIT.game({ g: seed, n, seed, scen }), st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), Object.assign({ first: G.first }, G.rules), seed * 977 + n); st.stats = null; return st; }
const nextOf = (st, p, rng) => () => (st.phase.includes('.') ? null : require('../js/ai.js').chooseOwn(st, p, rng));
const ask = (ai, st, p, seed) => { const rng = mulberry(seed); if (ai.forget) ai.forget(); return ai.choose(nextOf(st, p, rng), st, p, rng); };
const looksAt = st => ['main', 'build', 'ep.move', 'ep.pirate', 'ep.setup'].includes(st.phase);
const QUICK = make({ mover: 'old' }).mover; QUICK.tune({ net: null }); // the first version's Hard leads the walks: quick, and the positions are as real
/** A game of the first Hard; at every step-th moment where a look could be, see(st, p, k). see answers true = enough. */
function walk(scen, n, seed, step, see) { const rng = mulberry(seed); let st = start(scen, n, seed), k = 0; while (st.phase !== 'over') { const p = E.actors(st)[0]; if (looksAt(st) && k++ % step === 0 && see(st, p, k)) return k; st = E.apply(st, p, QUICK.choose(nextOf(st, p, rng), st, p, rng)); } return k; }

// what every real table has: the printed box (js/x/ep.js deal), counted here over what was turned over and what was not
function check(st) {
  const D = X(st), size = st.rules.big ? 'big' : 'small', more = R.MORE[D.board], sort = L => L.slice().sort((a, b) => a - b), S = D.secret;
  st.bank.forEach((c, r) => assert.strictEqual(c + sum(st.players.map(P => P.res[r])), st.rules.big ? 24 : 19, 'cards of kind ' + r)); assert.ok(st.players.every(P => P.res.every(c => c >= 0)));
  const at = st.hexRes.map((r, h) => h).filter(h => st.hexRes[h] === HIDDEN); assert.deepStrictEqual(sort(Object.keys(S.tiles).map(Number)), at, 'a tile under every unexplored place and nowhere else');
  for (const w of [0, 1]) {
    const H = D.region.map((q, h) => h).filter(h => D.region[h] === w), T = H.map(h => (st.hexRes[h] === HIDDEN ? S.tiles[h] : { c: st.hexRes[h], num: D.shoal[h] ? D.shoal[h].num : D.village[h] ? D.village[h].num : 0, kind: D.village[h] && D.village[h].kind })), n = c => T.filter(t => t.c === c).length;
    R.LAND[size][w].forEach((c, r) => assert.strictEqual(n(r), c, `land of kind ${r} in region ${w}`)); assert.strictEqual(n(SEA), more.sea, 'sea'); assert.strictEqual(n(R.FIELD), more.field[w], 'gold fields'); assert.strictEqual(n(R.SHOAL), more.shoal ? more.shoal[w] : 0, 'fishing grounds');
    const sh = T.filter(t => t.c === R.SHOAL).map(t => t.num); assert.ok(new Set(sh).size === sh.length && sh.every(x => (w ? [4, 5, 6] : [1, 2, 3]).includes(x)), 'fishing numbers ' + sh);
    assert.deepStrictEqual(T.filter(t => t.c === R.VILLAGE).map(t => t.kind + (t.num || 0)).sort(), more.village ? ['guard' + (w ? 4 : 5), 'sale0', 'wind0'] : [], 'villages');
    assert.deepStrictEqual(sort(S.nums[w].concat(H.filter(h => st.hexRes[h] >= 0 && st.hexRes[h] < 5).map(h => st.hexNum[h]))), sort(R.NUMS[size][w]), 'number tokens of region ' + w);
  }
  assert.deepStrictEqual(sort(S.lairs.concat(Object.keys(D.lairs).filter(h => D.lairs[h].taken).map(h => st.hexNum[h]))), sort(R.LAIR_NUM[size]), 'hideout numbers');
}
/** The same table for seat me, with all it cannot know changed: the other hands dealt again, tiles and tokens moved, other random seeds. Still a possible table. */
function hide(st, me, salt) {
  const x = copy(st), S = X(x).secret, rng = mulberry(salt), mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const C = mix([].concat(...x.players.map((P, p) => (p === me ? [] : [].concat(...P.res.map((c, r) => Array(c).fill(r))))))); x.players.forEach((P, p) => { if (p === me) return; const k = sum(P.res), res = [0, 0, 0, 0, 0]; for (let i = 0; i < k; i++) res[C.pop()]++; P.res = res; });
  for (const w of [0, 1]) { const H = Object.keys(S.tiles).filter(h => X(x).region[h] === w), T = mix(H.map(h => S.tiles[h])); H.forEach((h, i) => { S.tiles[h] = T[i]; }); mix(S.nums[w]); } mix(S.lairs);
  x.seed = (x.seed ^ 0x5bd1e995) | 0 || 5; if (x.dseed != null) x.dseed = (x.dseed ^ 0x2545f491) | 0 || 5; return x;
}
module.exports = { E, CG, mulberry, copy, R, HARD, make, K, KIT, X, start, nextOf, ask, looksAt, QUICK, walk, check, hide };
