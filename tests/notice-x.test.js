// The notice in the middle with the expansions: whole computer games of the real rules, and after every move the question
// "did somebody else's move take something from this seat?". If so, it must be told; and nothing it says may be broken.
// node --test tests/notice-x.test.js
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { E, CG, mulberry } = require('./x-base-kit.cjs'), N = require('../js/notice.js');
const el = () => ({ append() {}, appendChild() {}, style: {}, set textContent(v) {} });
global.window = globalThis; global.document = { createElement: el, head: el(), documentElement: el(), body: el(), getElementById: () => null, querySelector: () => null, addEventListener() {} };
global.CatanEngine = E;
const K = require('../js/x/ck.js'); require('../js/x/ck-ai.js'); require('../js/x/tb.js'); require('../js/x/tb-ai.js'); require('../js/x/ep.js'); require('../js/x/ep-ai.js'); require('../js/x/sea.js'); require('../js/x/sea-ai.js');
const UI = {}; if (!E.X.ui) E.X.ui = (k, u) => { UI[k] = u; }; else { const was = E.X.ui; E.X.ui = (k, u) => { UI[k] = u; return was(k, u); }; }
for (const f of ['ck', 'tb', 'ep', 'sea']) require(`../js/x/${f}-ui.js`);

const RES = E.RES, sum = a => a.reduce((x, y) => x + y, 0);
function play(x, seed, n, onStep, max, want) { // want(m) = a legal move to take whenever it is there (computers hardly rob cloth)
  const r = mulberry(seed); let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'Player' + i, kind: 'cpu', level: i % 2 ? 'medium' : 'easy' })), Object.assign({ x }, x.ck ? { vp: 13 } : {}), seed);
  const mem = Array.from({ length: n }, () => ({}));
  for (let i = 0; i < (max || 2500) && st.phase !== 'over'; i++) {
    const p = E.actors(st)[0], was = JSON.parse(JSON.stringify(st)), mv = (want && E.legal(st, p).find(want)) || CG.game.bot({ state: st }, p, r); st = E.apply(st, p, mv);
    const fresh = st.log.filter(e => e.n > was.logN), acts = E.actors(st);
    for (let s = 0; s < n; s++) {
      const g = CG.seatView(st, s), lost = was.stats && st.stats ? st.stats[s].monoLost - was.stats[s].monoLost : 0, c = { g, seat: s, toAct: acts, online: false }, k = Object.keys(x)[0], T = { S: mem[s] };
      if (k === 'ck') { mem[s].merch = was.x.ck.merch.p; }
      const o = { res: E.kinds(st).map((id, i) => RES[i] || id), card: id => (UI[k].cards && UI[k].cards[id] ? UI[k].cards[id].name : id), lost, acts }, newer = g.log.filter(e => e.n > was.logN);
      const L = newer.map(e => UI[k].notice(c, T, e, newer, o) || N.base(g, s, e, newer, o)).filter(Boolean), t = L.map(q => [q.t, ...(q.nums || []).map(z => z[0] + ' ' + z[1]), ...(q.d || [])].join(' ')).join(' / ');
      assert.ok(!/undefined|NaN|null|\[object/.test(t), t);
      onStep({ was, st, p, s, fresh, t, L, mv, acts });
    }
  }
  return st;
}
// what every expansion has in common: cards or a choice taken from a seat by somebody else's move
function taken(q, seen) {
  const { was, st, p, s, fresh, t, mv } = q; if (p === s) return;
  const a = sum(was.players[s].res), b = sum(st.players[s].res), dealt = fresh.some(e => e.k === 'deal' || e.k === 'roll' || e.k === 'gain');
  if (b < a && !dealt) { seen.cards = (seen.cards || 0) + 1; assert.ok(t, `seat ${s} lost ${a - b} cards to ${JSON.stringify(mv)} and was told nothing: ${JSON.stringify(fresh)}`); }
}

test('Cities & Knights: attacks for everybody with both strengths; cards, knights, roads and metropolises lost to others', () => {
  const seen = { attack: 0 }, titles = new Set();
  for (let seed = 1; seed <= 8; seed++) play({ ck: {} }, seed, 2 + (seed % 3) + (seed > 5 ? 1 : 0), q => {
    const { was, st, p, s, fresh, t, L } = q; L.forEach(n => titles.add(n.t.replace(/Player\d/g, 'X'))); taken(q, seen);
    const at = fresh.find(e => e.k === 'ck.attack');
    if (at) { seen.attack++; assert.match(t, new RegExp(`Barbarians ${at.barb} Knights ${at.def} The ${at.win ? 'knights' : 'barbarians'} won\\.`)); const fell = fresh.some(e => e.k === 'ck.fall' && e.p === s); if (fell || (st.phase === 'ck.pillage' && s in E.phaseData(st).left)) { seen.city = (seen.city || 0) + 1; assert.match(t, /You (lost|must give up) a city/); } else assert.ok(!/You (lost|must give up) a city/.test(t), t); }
    else assert.ok(!/barbarians attacked/.test(t));
    if (p !== s) {
      const kn = z => z.x.ck.kn.filter(k => k.p === s).length, roads = z => z.eOwner.filter(o => o === s).length, metro = z => z.x.ck.metro.filter(m => m && m.p === s).length;
      for (const [name, f] of [['knight', kn], ['road', roads], ['metro', metro]]) if (f(st) < f(was)) { seen[name] = (seen[name] || 0) + 1; assert.ok(t, `${name} lost, told nothing ${JSON.stringify(fresh)}`); }
      if (was.x.ck.merch.p === s && st.x.ck.merch.p !== s) { seen.merch = (seen.merch || 0) + 1; assert.match(t, /merchant/); }
      if (!at && was.phase === 'main' && st.phase.startsWith('ck.') && q.acts.includes(s)) { seen.must = (seen.must || 0) + 1; assert.ok(t || E.phaseData(st).why === 'harbor',`${st.phase} asked of ${s} without a word: ${JSON.stringify(fresh)}`); }
    }
  });
  console.log('ck', JSON.stringify(seen), [...titles].sort().join(' | '));
  assert.ok(seen.attack > 20 && seen.city > 3 && seen.cards > 10 && seen.must > 3 && seen.merch > 0, JSON.stringify(seen));
});

for (const [name, x, need] of [['event cards', { tb: { events: true } }, 'cards'], ['fishermen', { tb: { scenario: 'fish' } }, 'cards'], ['barbarian attack', { tb: { scenario: 'attack' } }, 'attack'], ['traders', { tb: { scenario: 'traders' } }, 'cards'], ['two players', { tb: { two: true } }, 'cards']])
  test(`Traders & Barbarians, ${name}: what others take is told, every landing and win shows`, () => {
    const seen = {}, titles = new Set();
    for (let seed = 1; seed <= 4; seed++) play(x, seed, x.tb.two ? 2 : 3 + (seed % 2), q => {
      taken(q, seen); q.L.forEach(n => titles.add(n.t.replace(/Player\d/g, 'X')));
      if (q.fresh.some(e => e.k === 'tb.attack')) { seen.attack = (seen.attack || 0) + 1; assert.match(q.t, /Barbarians landed/); }
      if (q.fresh.some(e => e.k === 'tb.victory')) { seen.win = (seen.win || 0) + 1; assert.match(q.t, /The knights won/); }
      if (q.fresh.some(e => e.k === 'tb.boot' && e.p === q.s && e.from >= 0 && e.from !== q.s)) { seen.boot = (seen.boot || 0) + 1; assert.match(q.t, /gave you the old boot/); }
    });
    console.log('tb', name, JSON.stringify(seen), [...titles].sort().join(' | ')); assert.ok(seen[need] > 2, JSON.stringify(seen));
  });

test('Seafarers: cloth and cards taken, the pirates at my towns and my fight at the fortress are told with the right numbers', () => {
  const seen = {}, titles = new Set(), add = k => { seen[k] = (seen[k] || 0) + 1; };
  const step = q => {
    taken(q, seen); q.L.forEach(n => titles.add(n.t.replace(/Player\d/g, 'X')));
    for (const e of q.fresh) {
      if (e.k === 'sea.robcloth' && e.from === q.s) { add('cloth'); assert.match(q.t, /robbed you with the pirate You lost 1 cloth\./); }
      if (e.k === 'robber' && e.pirate && q.st.x.sea.fleet && e.from === q.s && q.p !== q.s) { add('took'); assert.match(q.t, /took a card from you You lost 1 \w+\./); assert.ok(!/with the pirate/.test(q.t), q.t); }
      if (e.k === 'sea.raid' && e.p === q.s) { add(e.w > e.s ? 'beat' : e.w === e.s ? 'even' : e.c ? 'raided' : 'empty'); assert.ok(q.t.includes(`The pirates attacked you Pirates ${e.s} Your warships ${e.w} `), q.t);
        if (e.w < e.s) assert.ok(q.t.includes(e.c ? `You lost ${-e.c} card` : 'You had no cards to lose'), q.t); if (e.w > e.s) { assert.match(q.t, /You won\. Pick a card\./); assert.ok(q.st.phase === 'sea.gold' && q.acts.length, q.st.phase); } }
      if (e.k === 'sea.attack' && e.p === q.s) { add('fight'); assert.ok(q.t.includes(`Fortress ${e.d} Your warships ${e.w} `), q.t); if (e.lost) assert.ok(q.t.includes(`You lost ${e.lost} ship`), q.t); }
      if (e.k === 'sea.fort') { add('fort'); assert.match(q.t, e.p === q.s ? /Your fortress is yours again/ : /took their fortress back .* They win with 10 points\./); }
    }
  };
  for (let seed = 1; seed <= 5; seed++) { play({ sea: { scenario: 'cloth' } }, seed, 3, step, 0, m => m.cloth); play({ sea: { scenario: 'pirates' } }, seed, 3 + (seed % 2), step); }
  console.log('sea', JSON.stringify(seen), [...titles].sort().join(' | '));
  for (const k of ['cloth', 'took', 'raided', 'even', 'beat', 'fight', 'fort']) assert.ok(seen[k] > 0, k + ' ' + JSON.stringify(seen));
});

test('Explorers & Pirates: robbed by the pirate of a card or gold, and hideouts', () => {
  const seen = {}, titles = new Set();
  for (let seed = 1; seed <= 4; seed++) play({ ep: { scenario: seed % 2 ? 's5' : 's2' } }, seed, 3, q => {
    taken(q, seen); q.L.forEach(n => titles.add(n.t.replace(/Player\d/g, 'X')));
    if (q.fresh.some(e => e.k === 'ep.pirate' && e.gold && e.from === q.s)) { seen.gold = (seen.gold || 0) + 1; assert.match(q.t, /lost 1 gold/); }
    if (q.fresh.some(e => e.k === 'ep.lair' && e.who.includes(q.s))) { seen.lair = (seen.lair || 0) + 1; assert.match(q.t, /Hideout taken/); }
  });
  console.log('ep', JSON.stringify(seen), [...titles].sort().join(' | ')); assert.ok(seen.cards > 0 && seen.lair > 0, JSON.stringify(seen));
});
