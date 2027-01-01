// Trick bots for an expansion (test only): a Hard computer with one habit, to see whether the habit beats three Hards.
//   node tools/x/ck-arena.cjs --a tools/x/ck-trick.cjs --ap habit=spam --b js/x/ck-ai.js --games 2000
//   node tools/x/ck-arena.cjs --x sea --a tools/x/ck-trick.cjs --ap habit=pirate --b js/x/sea-ai.js --games 2000
// habit: spam   = makes all 3 offers every turn, 1-for-1 (else 2-for-1), whatever helps it at all, and always takes the deal
//        hater  = the robber (a 7, or a knight) always goes to the next seat's best tile and robs it; in ck it pushes that seat's knights away when it can
//        hoard  = pays for nothing and never trades with the bank while it holds fewer than 8 cards
//                 Explorers: the pirate always goes where it stops the most of the next seat's ships, robbing that seat if it can
//        pirate = Islands: the pirate always goes where it holds the most of the next seat's ships and robs it, a knight every turn it can
//                 Traders & Barbarians: every knight, barbarian, fish and steal goes to the next seat
//        gold   = Explorers, Traders & Barbarians (without gold: cards as in spam): offers 1 gold for the card that helps it most, 3 times every turn, whatever it helps, and always takes the deal
// base:  the player it is apart from the habit: today's Hard of the expansion, or in ck also tests/ck-ai-old.js (the first version)
'use strict';
const path = require('path'), ROOT = path.join(__dirname, '../..'), E = require(path.join(ROOT, 'js/engine.js')), AI = require(path.join(ROOT, 'js/ai.js'));
const xi = process.argv.indexOf('--x'), KIT = require('./kits.cjs').kits[xi < 0 ? 'ck' : process.argv[xi + 1]];
let habit = 'spam', base = null;
const PAID = new Set(['road', 'settle', 'city', 'bank', 'buy', 'ck.improve', 'ck.wall', 'ck.recruit', 'ck.activate', 'ck.promote', 'sea.ship', 'sea.wonder', 'ep.port', 'ep.ship', 'ep.settler', 'ep.crew', 'ep.buy', 'tb.goldBuy', 'tb.goldSell', 'tb.bridge', 'tb.path', 'tb.upgrade', 'tb.card', 'tb.repair']);

function worth(g, p, lvl, rng) { return base.judgeH ? base.judgeH(g, p) : base.value(g, p, base.ctx(g, p, lvl, rng)); }
function spamOffer(st, p, rng) {
  if (st.offers >= 3 || E.can(st, p, 'offer') !== true || !st.players.some((Q, i) => i !== p && E.sum(Q.res) > 0)) return null;
  const g = base.look(st, p), res = g.players[p].res, now = worth(g, p, 'hard', rng), made = st.offered || [];
  for (const k of [1, 2]) {
    let best = null, bv = now;
    for (let a = 0; a < res.length; a++) if (res[a] >= k) for (let b = 0; b < res.length; b++) {
      if (a === b) continue; const give = res.map(() => 0), get = res.map(() => 0); give[a] = k; get[b] = 1; if (made.includes(E.offerKey(give, get))) continue;
      res[a] -= k; res[b]++; const v = worth(g, p, 'hard', rng); res[a] += k; res[b]--; if (v > bv) { bv = v; best = { t: 'offer', give, get }; }
    }
    if (best) return best;
  }
  return null;
}
function goldOffer(st, p, rng) {
  const K = KIT.key, have = st.x[K].gold; if (!have) return spamOffer(st, p, rng); // Traders & Barbarians: three of its scenarios have no gold
  if (st.offers >= 3 || have[p] < 1 || E.can(st, p, 'offer') !== true || !st.players.some((Q, i) => i !== p && E.sum(Q.res) > 0)) return null;
  const g = base.look(st, p), res = g.players[p].res, made = st.offered || [], gx = { [K + '.gold']: 1 }; let best = null, bv = -Infinity; g.x[K].gold = g.x[K].gold.slice(); g.x[K].gold[p]--;
  for (let b = 0; b < res.length; b++) { const give = res.map(() => 0), get = res.map(() => 0); get[b] = 1; if (made.includes(E.offerKey(give, get, gx))) continue; res[b]++; const v = worth(g, p, 'hard', rng); res[b]--; if (v > bv) { bv = v; best = { t: 'offer', give, get, gx }; } }
  return best;
}
function pirateTo(st, p, t) { // Explorers: where the pirate stops the most of seat t's ships and the fewest of mine
  const near = E.X.mods.ep.api.tab(st).round, n = (q, h) => st.x.ep.ships.filter(s => s.p === q && near[h].includes(s.e)).length; let best = null, bs = 0;
  for (const m of E.legal(st, p)) { const c = n(t, m.h), s = c + (m.from === t ? 10 : 0) - 0.5 * n(p, m.h); if ((c || m.from === t) && s > bs) { bs = s; best = m; } } return best;
}
function spite(st, p, t, L) { // the robber move that hurts seat t most and me least; robbing t comes first
  const G = E.geo(st), w = AI.weights(st, 'hard'); let best = null, bs = 0;
  const hurt = h => { const r = st.hexRes[h]; let s = 0; if (r >= 0) for (const v of G.hexVerts[h]) { const o = st.vOwner[v], x = E.pips(st.hexNum[h]) * w[r] * st.vLevel[v]; if (o === t) s += x; else if (o === p) s -= 3 * x; } return s; };
  for (const m of L) { if (!G.hexVerts[m.h].some(v => st.vOwner[v] === t)) continue; const s = 0.01 + hurt(m.h) + (m.from === t ? 100 : 0); if (s > bs) { bs = s; best = m; } }
  return best;
}
const held = (st, t, h) => { let c = 0; if (h >= 0) for (let i = 0; i < 6; i++) if (st.x.sea.ship[E.edgeOf(E.geo(st), h, i)] === t) c++; return c; }; // t's ships beside tile h
function blockRoad(st, p, t) { // Traders & Barbarians: the barbarian on seat t's road nearest to its wagon, robbing it
  const N = E.X.mods.tb.fn.net(st), at = st.x.tb.traders.wagon[t], own = e => (e < N.nE ? st.eOwner[e] : st.x.tb.traders.inner[e - N.nE]) === t, L = E.legal(st, p).filter(m => m.e !== undefined && own(m.e)); return L.find(m => at >= 0 && N.at[at].includes(m.e)) || L[0];
}
function choose(next, st, p, rng) {
  const real = st.players.filter(P => P.kind !== 'none').length, mine = st.phase === 'main' && st.turn === p, t = (p + 1) % real, D = st.x.sea, knight = () => (D && !st.devUsed && E.can(st, p, 'play') === true && E.playable(st, p, 'K') > 0 ? { t: 'play', card: 'K' } : null);
  if (habit === 'spam' || habit === 'gold') {
    if (mine) { const o = habit === 'gold' ? goldOffer(st, p, rng) : spamOffer(st, p, rng); if (o) return o; }
    if (st.phase === 'trade' && st.offer.from === p && st.offer.stage !== 'ask') { const yes = st.offer.resp.map((x, i) => (x ? i : -1)).filter(i => i >= 0 && i !== p); return yes.length ? { t: 'deal', with: yes.sort((a, b) => E.publicVP(st, a) - E.publicVP(st, b))[0] } : { t: 'cancel' }; }
  } else if (habit === 'hater') {
    if (st.phase === 'robber' && st.turn === p) { const m = spite(st, p, t, E.legal(st, p).filter(x => x.t === 'robber')); if (m) return m; }
    if (st.phase === 'sea.take') { const m = E.legal(st, p).find(x => x.from === t); if (m) return m; }
    if (st.phase === 'ep.pirate' && st.turn === p) { const m = pirateTo(st, p, t); if (m) return m; }
    if (st.phase === 'tb.steal') { const m = E.legal(st, p).find(x => x.from === t); if (m) return m; }
    if (st.phase === 'tb.barb' || st.phase === 'tb.push') { const m = blockRoad(st, p, t); if (m) return m; }
    if (mine && KIT.key === 'tb') { const L = E.legal(st, p), m = L.find(x => x.t === 'tb.fishSteal' && x.from === t) || L.find(x => x.t === 'play' && (x.card === 'K' || x.card === 'tb.knight')); if (m) return m; } // every fish and every knight goes to the next seat
    if (mine && (KIT.key === 'ck' || KIT.key === 'sea')) {
      const L = E.legal(st, p), on = st.robber >= 0 && E.geo(st).hexVerts[st.robber].some(v => st.vOwner[v] === t);
      const m = D && !st.x.ck ? !on && knight() : (!on && spite(st, p, t, L.filter(x => x.t === 'ck.chase' && !x.pirate))) || L.find(x => x.t === 'ck.displace' && st.x.ck.kn.some(k => k.v === x.to && k.p === t)); if (m) return m;
    }
  } else if (habit === 'pirate') {
    if (st.phase === 'robber' && st.turn === p) {
      let best = null, bs = 0; for (const m of E.legal(st, p)) if (m.t === 'sea.pirate' && m.h >= 0) { const c = held(st, t, m.h), s = c + (c && m.from === t ? 10 : 0) - 0.5 * held(st, p, m.h); if (c && s > bs) { bs = s; best = m; } }
      if (best) return best;
    }
    if (mine && !held(st, t, D.pirate)) { const m = st.x.ck ? E.legal(st, p).filter(x => x.t === 'ck.chase' && x.pirate && held(st, t, x.h)).sort((a, b) => held(st, t, b.h) + (b.from === t ? 10 : 0) - held(st, t, a.h) - (a.from === t ? 10 : 0))[0] : knight(); if (m) return m; } // (with Cities & Knights: a knight beside the pirate)
  }
  const m = base.choose(next, st, p, rng);
  if (habit === 'hoard' && m && (st.phase === 'main' || st.phase === 'build') && PAID.has(m.t) && E.sum(st.players[p].res) < 8) return { t: st.phase === 'main' && st.x.ep && st.x.ep.ships.some(s => s.p === p) ? 'ep.sail' : 'end' };
  return m;
}
function setBase(file) { const f = require.resolve(path.join(ROOT, file)); delete require.cache[f]; base = require(f); delete require.cache[f]; }
setBase(KIT.ai);
module.exports = { choose, tune(o) { if (o.base) setBase(o.base); if (o.net && base.tune) base.tune({ net: o.net }); if (o.habit) { if (!['spam', 'hater', 'hoard'].concat(KIT === require('./kits.cjs').kits.pair ? ['pirate', 'gold'] : KIT.key === 'sea' ? 'pirate' : KIT.key === 'ep' || KIT.key === 'tb' ? 'gold' : []).includes(o.habit)) throw new Error('no such habit'); habit = o.habit; } } };
