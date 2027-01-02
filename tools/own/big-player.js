// Our network at tables of 5 and 6 as a player for games.js and peek.js (docs/big-seats-plan.md, step 1).
//   player('big:FILE')         the network alone, with Master's limits on offers
//   player('big@NAME:FILE')    with the look-ahead: $OWN_PLAYERS holds { NAME: { limits, plans, looks, share } }; share = the part of the looks that
//        get their 8 tables, the rest get none, as the page's clock would give them; drawn by want(seed), a generator of its own
'use strict';
const fs = require('fs'), B = require('./big-load.js'), { netOf } = require('./big-games.js'), { mulberry } = require('../../tests/arena.js'), nets = {};
const net = f => nets[f] || (nets[f] = netOf(f));
function player(name) {
  const m = name.match(/^big(?:@([\w-]+))?:(.*)$/); if (!m) throw new Error('not a player: ' + name);
  if (!m[1]) return { ...B.Player.make(B.Player.brain(net(m[2])), { quick: true, limits: [2, 99] }), level: 'expert' };
  const o = JSON.parse(fs.readFileSync(process.env.OWN_PLAYERS, 'utf8'))[m[1]]; if (!o) throw new Error('no settings ' + m[1]); if (!(o.share > 0 && o.share <= 1)) throw new Error('share: 0 to 1');
  return { ...B.Deep.make(net(m[2]), o), level: 'expert', want: seed => { const r = mulberry((seed ^ 0x2f6e2b1) >>> 0); return () => r() < o.share; } };
}
module.exports = { player, net };
