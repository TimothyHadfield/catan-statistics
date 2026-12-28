// Cities and Knights trick bots (test only): a Hard computer with one habit, to see whether the habit beats three Hards.
//   node tools/x/ck-arena.cjs --a tools/x/ck-trick.cjs --ap habit=spam --b js/x/ck-ai.js --games 2000
// habit: spam  = makes all 3 offers every turn, 1-for-1 (else 2-for-1), whatever helps it at all, and always takes the deal
//        hater = the robber (a 7, or a knight chasing it) always goes to the next seat's best tile and robs it; pushes that seat's knights away when it can
//        hoard = pays for nothing and never trades with the bank while it holds fewer than 8 cards
// base:  the player it is apart from the habit: js/x/ck-ai.js (today's Hard) or tests/ck-ai-old.js (the first version)
'use strict';
const path = require('path'), ROOT = path.join(__dirname, '../..'), E = require(path.join(ROOT, 'js/engine.js')), AI = require(path.join(ROOT, 'js/ai.js'));
let habit = 'spam', base = null;
const PAID = new Set(['road', 'settle', 'city', 'bank', 'ck.improve', 'ck.wall', 'ck.recruit', 'ck.activate', 'ck.promote']);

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
function spite(st, p, t, L) { // the robber move that hurts seat t most and me least; robbing t comes first
  const G = E.geo(st), w = AI.weights(st, 'hard'); let best = null, bs = 0;
  const hurt = h => { const r = st.hexRes[h]; let s = 0; if (r >= 0) for (const v of G.hexVerts[h]) { const o = st.vOwner[v], x = E.pips(st.hexNum[h]) * w[r] * st.vLevel[v]; if (o === t) s += x; else if (o === p) s -= 3 * x; } return s; };
  for (const m of L) { if (!G.hexVerts[m.h].some(v => st.vOwner[v] === t)) continue; const s = 0.01 + hurt(m.h) + (m.from === t ? 100 : 0); if (s > bs) { bs = s; best = m; } }
  return best;
}
function choose(next, st, p, rng) {
  const mine = st.phase === 'main' && st.turn === p;
  if (habit === 'spam') {
    if (mine) { const o = spamOffer(st, p, rng); if (o) return o; }
    if (st.phase === 'trade' && st.offer.from === p && st.offer.stage !== 'ask') { const yes = st.offer.resp.map((x, i) => (x ? i : -1)).filter(i => i >= 0 && i !== p); return yes.length ? { t: 'deal', with: yes.sort((a, b) => E.publicVP(st, a) - E.publicVP(st, b))[0] } : { t: 'cancel' }; }
  } else if (habit === 'hater') {
    const t = (p + 1) % st.n;
    if (st.phase === 'robber' && st.turn === p) { const m = spite(st, p, t, E.legal(st, p)); if (m) return m; }
    if (mine) {
      const L = E.legal(st, p), on = st.robber >= 0 && E.geo(st).hexVerts[st.robber].some(v => st.vOwner[v] === t);
      const m = (!on && spite(st, p, t, L.filter(x => x.t === 'ck.chase'))) || L.find(x => x.t === 'ck.displace' && st.x.ck.kn.some(k => k.v === x.to && k.p === t)); if (m) return m;
    }
  }
  const m = base.choose(next, st, p, rng);
  if (habit === 'hoard' && m && (st.phase === 'main' || st.phase === 'build') && PAID.has(m.t) && E.sum(st.players[p].res) < 8) return { t: 'end' };
  return m;
}
function setBase(file) { const f = require.resolve(path.join(ROOT, file)); delete require.cache[f]; base = require(f); delete require.cache[f]; }
setBase('js/x/ck-ai.js');
module.exports = { choose, tune(o) { if (o.base) setBase(o.base); if (o.habit) { if (!['spam', 'hater', 'hoard'].includes(o.habit)) throw new Error('no such habit'); habit = o.habit; } } };
