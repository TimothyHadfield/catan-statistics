// Exploiter bot (test-only, Expert plan phase 0): frozen Hard with one habit, TRADE SPAMMER.
// On its own turn it makes the engine's maximum of 3 offers a turn: before any other move it offers the
// 1-for-1 (else 2-for-1) swap that most raises its own evaluation, as long as that gain is above 0
// (Hard only asks when a build needs the card, or a swap gains > 0.15, and at most 2 a turn).
// When someone accepts, it takes the deal whenever the deal still helps it (else cancels).
// Everything else (answers to others, builds, robber, setup) is frozen Hard.
'use strict';
const E = require('../../js/engine.js');
const H = require('../hard-2026-12.js');
const { evalX } = H._x;
const handOf = Q => (typeof Q.res === 'number' ? Q.res : E.sum(Q.res));

function gainOf(st, p, give, get) {
  const w = H.weights(st, 'hard'), P = st.players[p];
  const s = Object.assign({}, st, { players: st.players.slice() });
  const Q = Object.assign({}, P, { res: P.res.slice() });
  for (let r = 0; r < 5; r++) Q.res[r] += get[r] - give[r];
  s.players[p] = Q;
  return evalX(s, p, w, { endTurn: true }) - evalX(st, p, w, { endTurn: true });
}

function spamOffer(st, p) {
  if (st.offers >= 3 || !Array.isArray(st.players[p].res)) return null;
  if (!st.players.some((Q, i) => i !== p && handOf(Q) > 0)) return null;
  const P = st.players[p], made = st.offered || [];
  let best = null, bg = 0;
  for (const k of [1, 2]) {
    for (let g = 0; g < 5; g++) {
      if (P.res[g] < k) continue;
      for (let r = 0; r < 5; r++) {
        if (r === g) continue;
        const give = [0, 0, 0, 0, 0], get = [0, 0, 0, 0, 0]; give[g] = k; get[r] = 1;
        if (made.includes(E.offerKey(give, get))) continue;
        const gain = gainOf(st, p, give, get);
        if (gain > bg) { bg = gain; best = { t: 'offer', give, get }; }
      }
    }
    if (best) return best;
  }
  return null;
}

function choose(st, p, rng, ctx) {
  if (st.phase === 'main' && st.turn === p) { const o = spamOffer(st, p); if (o) return o; }
  if (st.phase === 'trade' && st.offer && st.offer.from === p && st.offer.stage !== 'ask') {
    const o = st.offer, yes = o.resp.map((x, i) => (x ? i : -1)).filter(i => i >= 0);
    if (yes.length && gainOf(st, p, o.give, o.get) > 0) { yes.sort((a, b) => E.publicVP(st, a) - E.publicVP(st, b)); return { t: 'deal', with: yes[0] }; }
    return { t: 'cancel' };
  }
  return H.choose(st, p, rng);
}

module.exports = { choose, bot: 'trade-spammer' };
