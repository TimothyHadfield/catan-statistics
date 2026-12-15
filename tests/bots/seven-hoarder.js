// Exploiter bot (test-only, Expert plan phase 0): frozen Hard with one habit, 7-HOARDER.
// It never builds (road, town, city, dev card) and never pays the bank while it holds fewer than 8 cards,
// so it sits on big hands and dares the table to roll a 7. At 8+ cards it plays exactly like Hard (which
// then builds and trades down). Offers to players, dev-card plays, answers, robber and setup are Hard's.
'use strict';
const E = require('../../js/engine.js');
const H = require('../hard-2026-12.js');
const BUILD = new Set(['road', 'settle', 'city', 'buy', 'bank']);

function choose(st, p, rng, ctx) {
  const a = H.choose(st, p, rng);
  if ((st.phase === 'main' || st.phase === 'build') && BUILD.has(a.t) && E.sum(st.players[p].res) < 8) return { t: 'end' };
  return a;
}

module.exports = { choose, bot: 'seven-hoarder' };
