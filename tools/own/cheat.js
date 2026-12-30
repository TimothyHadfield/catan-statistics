// TEST ONLY, NEVER FOR THE SITE: players that see other players' hidden cards (docs/own-aids-plan.md, test 2). They only measure how much
// knowing more could be worth at most. Nothing in js/ may use this file (tests/own-aids.test.js checks that). Names for tools/own/games.js:
//   cheat-own:FILE      our network, its estimates of the other hands replaced by the real hands
//   cheat-v42:hands     v4.2 knowing every hand          cheat-v42:cards = every development card (not the order of the deck)
//   cheat-v42:both      cheat-v42:none = v4.2 asked the same way with nothing shown (must play like v4.2)
'use strict';
const X = require('../../js/expert.js'), AD = require('../../js/adapter.js'), N = require('../../js/own/own-encode.js'), E = require('../../js/engine.js');
const Player = require('../../js/own/own-player.js'), { mulberry } = require('../../tests/arena.js');

const EST = N.SCHEMA.seat.findIndex(f => f[0] === 'est0'), nT = N.SCHEMA.table.length, nS = N.SCHEMA.seat.length;
function own(net) {
  let truth = null; const mind = { net, everyOffer: false, ask(vw, me, sit, notes) {
    const x = N.encode(vw, me, sit, notes); for (let k = 1; k < vw.n; k++) for (let r = 0; r < 5; r++) x[nT + k * nS + EST + r] = Math.min(80, 4 * truth.players[(me + k) % vw.n].res[r]);
    return net.run(x, E.geo(vw), vw.n);
  } }, p = Player.make(mind);
  return { ...p, choose: (st, me, rng, ctx) => { truth = st; return p.choose(st, me, rng, ctx); }, level: 'expert' };
}
function show(st, me, what) {
  const vw = AD.seatView({ ...st, hist: undefined, histVp: undefined }, me), hands = what === 'hands' || what === 'both', cards = what === 'cards' || what === 'both';
  st.players.forEach((P, q) => { if (q === me) return; const V = vw.players[q]; if (hands) V.res = P.res.slice(); if (cards) { V.dev = P.dev.slice(); V.fresh = P.fresh.slice(); V.vpCards = P.vpCards; } });
  if (cards) { // which cards are left is known, their order isn't: every world v4.2 thinks up copies the deck and gets a new order
    const d = st.deck.slice(), rng = mulberry((st.logN || 0) * 7919 + me); d.slice = () => { const a = Array.from(d); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }; d.slice(); vw.deck = d;
  }
  return vw;
}
function v42(what) {
  if (!['none', 'hands', 'cards', 'both'].includes(what)) throw new Error('cheat ' + what); const knobs = X.knobs('b180');
  return { choose: (st, p, rng, ctx) => X.decide(show(st, p, what), p, rng, Object.assign({}, ctx, { knobs })), observe: X.observe, level: 'expert' };
}
module.exports = { own, v42, show };
