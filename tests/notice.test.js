// The notice in the middle (js/notice.js): which log entries are big for a seat and what they say. Real games of the real rules.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const E = require('../js/engine.js'), CG = require('../js/adapter.js'), AI = require('../js/ai.js'), N = require('../js/notice.js');
const RES = E.RES, DEV = { K: 'Knight', M: 'Monopoly' }, card = k => DEV[k] || k;
const rng = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const look = (st, seat, from, was) => { // the notes a screen would make for this seat after a move
  const g = CG.seatView(st, seat), newer = g.log.filter(e => e.n > from), lost = g.stats && was ? g.stats[seat].monoLost - was[seat] : 0;
  return newer.map(e => N.base(g, seat, e, newer, { res: RES, card, lost, acts: E.actors(st) })).filter(Boolean);
};

test('over whole games: every robbery, big hand and Monopoly loss is told to the player it hit, and to nobody else', () => {
  const seen = { rob: 0, seven: 0, mono: 0, title: 0 };
  for (let seed = 1; seed <= 6; seed++) {
    const r = rng(seed); let st = E.newGame(['Ann', 'Bob', 'Cid', 'Dee'].map(name => ({ name, kind: 'cpu', level: 'medium' })), {}, seed);
    for (let i = 0; i < 3000 && st.phase !== 'over'; i++) {
      const p = E.actors(st)[0], from = st.logN, was = [0, 1, 2, 3].map(s => (st.stats ? st.stats[s].monoLost : 0)), hand = st.players.map(P => P.res.slice()), at = st.phase;
      st = E.apply(st, p, AI.choose(st, p, r)); const fresh = st.log.filter(e => e.n > from);
      for (let s = 0; s < 4; s++) {
        const L = look(st, s, from, was), rob = fresh.find(e => e.k === 'robber' && e.from === s), t = L.map(q => q.t + ' ' + q.d.join(' ')).join(' / ');
        assert.ok(!/undefined|NaN|null/.test(t), t);
        if (rob) { const lost = hand[s].findIndex((n, k) => st.players[s].res[k] < n); seen.rob++; assert.match(t, new RegExp(`${st.players[p].name} robbed you`)); if (lost >= 0) assert.ok(t.includes(`You lost 1 ${RES[lost]}.`), t); assert.match(t, /They (rolled a 7|played Knight)\./); }
        else assert.ok(!/robbed you/.test(t));
        if (st.phase === 'discard' && at === 'roll' && st.discard[s]) { seen.seven++; assert.match(t, new RegExp(`Give back ${st.discard[s]}\\.`)); assert.ok(t.includes(p === s ? 'You rolled a 7' : `${st.players[p].name} rolled a 7`), t); } else assert.ok(!/Give back/.test(t));
        const mono = st.stats ? st.stats[s].monoLost - was[s] : 0; if (mono) { seen.mono++; assert.match(t, new RegExp(`played Monopoly: all .*You lost ${mono} `)); } else assert.ok(!/Monopoly/.test(t));
        if (fresh.some(e => (e.k === 'army' || e.k === 'longest') && e.from === s && e.p !== s)) { seen.title++; assert.match(t, /You lose its 2 points/); }
      }
    }
  }
  assert.ok(seen.rob > 40 && seen.seven > 5 && seen.mono > 0 && seen.title > 0, JSON.stringify(seen));
});

test('a robbery of an empty hand and one with the pirate', () => {
  const g = { players: [{ name: 'Me', res: [0, 0, 0, 0, 0] }, { name: 'Bob', res: 2 }], phase: 'main', log: [{ n: 1, k: 'roll', p: 1, d: [3, 4] }] }, o = { res: RES, card, lost: 0, acts: [] };
  assert.deepEqual(N.base(g, 0, { n: 2, k: 'robber', p: 1, from: 0, r: -1 }, [], o), { t: 'Bob robbed you', d: ['You had no cards to take.', 'They rolled a 7.'] });
  assert.equal(N.base(g, 0, { n: 2, k: 'robber', pirate: 1, p: 1, from: 0, r: 2 }, [], o).t, 'Bob robbed you with the pirate');
  assert.equal(N.base(g, -1, { n: 2, k: 'robber', p: 1, from: 0, r: 2 }, [], o), null);
});
