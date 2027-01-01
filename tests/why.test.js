// Free or cheaper things say why (Tim 2026-12-31: "make sure it's clear that you are using a progress card and not actually
// spending any resources"), and the progress cards carry their official names. Whole computer games. node --test tests/why.test.js
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const { E, CG, mulberry } = require('./x-base-kit.cjs'), el = () => ({ append() {}, appendChild() {}, style: {}, set textContent(v) {} });
global.window = globalThis; global.document = { createElement: el, head: el(), documentElement: el(), body: el(), getElementById: () => null, querySelector: () => null, addEventListener() {} };
global.CatanEngine = E; for (const k of ['ck', 'tb', 'ep', 'sea']) { require(`../js/x/${k}.js`); require(`../js/x/${k}-ai.js`); }
const UI = {}; E.X.uis = UI; E.X.ui = (k, u) => { UI[k] = u; }; for (const k of ['ck', 'tb', 'ep', 'sea']) require(`../js/x/${k}-ui.js`);
function lines(x, seeds, n, f, want) { // want(m, st) = a legal move to take whenever it is there
  const k = Object.keys(x)[0];
  for (let seed = 1; seed <= seeds; seed++) {
    const r = mulberry(seed * 31); let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'medium' })), Object.assign({ x }, x.ck ? { vp: 13 } : {}), seed);
    for (let i = 0; i < 2500 && st.phase !== 'over'; i++) {
      const p = E.actors(st)[0], from = st.logN; st = E.apply(st, p, (want && E.legal(st, p).find(m => want(m, st))) || CG.game.bot({ state: st }, p, r)); const g = CG.seatView(st, 0);
      g.log.filter(e => e.n > from).forEach(e => { const s = UI[k].describe(g, e, 0, e.p === 0 ? 'You' : 'P' + e.p); if (s) assert.ok(!/undefined|NaN|\[object/.test(s), s); f(e, s, g); });
    }
  }
}
test('Cities & Knights: each card that makes something free is named in the line', () => {
  const seen = {}, want = (k, s, re) => { seen[k] = (seen[k] || 0) + 1; assert.match(s, re); };
  lines({ ck: {} }, 14, 4, (e, s, g) => {
    const before = g.log.find(q => q.n === e.n - 1 && q.k === 'ck.play' && q.p === e.p);
    if (e.k === 'ck.wall' && e.free) want('wall', s, /free: Engineering/);
    if (e.k === 'ck.promote' && e.free) want('promote', s, /free: Smithing/);
    if (e.k === 'ck.post') want('post', s, /free: Treason/);
    if (e.k === 'ck.improve' && before && before.card === 'crane') want('crane', s, /Crane: 1 cheaper/);
    if (e.k === 'city' && before && before.card === 'medicine') want('city', s, /Medicine: 2 ore, 1 wheat/);
    if (e.k === 'ck.gain') want('gain', s, e.why === 'aqua' ? /Waterworks: empty roll/ : /Irrigation|Mining/);
    if (e.k === 'ck.mono') want('mono', s, /(Resource|Trade) Monopoly/);
    if (['ck.wall', 'ck.promote'].includes(e.k) && !e.free) assert.ok(!/free/.test(s), s);
  });
  for (const k of ['wall', 'promote', 'crane', 'city', 'gain', 'mono']) assert.ok(seen[k] > 0, JSON.stringify(seen));
});
test('Seafarers: a free ship names the card, one that was paid for says nothing; with Cities & Knights too', () => {
  const seen = {}, f = (e, s, g) => { if (e.k !== 'sea.ship' || e.setup) return; if (!e.free) { seen.paid = 1; return assert.ok(!/free/.test(s), s); }
    const m = /built a ship \(free: (Road Building|Diplomacy)\)$/.exec(s); assert.ok(m, s + ' ' + JSON.stringify(g.log.slice(-6))); seen[m[1]] = (seen[m[1]] || 0) + 1; };
  const ships = (m, st) => (m.t === 'sea.ship' && st.phase === 'roads') || (m.t === 'ck.roads' && m.s != null);
  lines({ sea: { scenario: 'four' } }, 6, 4, f, ships); assert.ok(seen.paid && seen['Road Building'] > 0, JSON.stringify(seen));
  seen['Road Building'] = 0; lines({ sea: {}, ck: {} }, 6, 4, f, ships); console.log(JSON.stringify(seen)); assert.ok(seen['Road Building'] > 0, JSON.stringify(seen));
  // Diplomacy on a ship of your own is rare in computers' games: the same line, asked directly
  const g = { log: [{ n: 1, k: 'roll', p: 0 }, { n: 2, k: 'ck.play', p: 0, card: 'diplomacy' }, { n: 3, k: 'ck.unroad', p: 0, q: 0, ship: 1 }, { n: 4, k: 'sea.ship', p: 0, free: 1 }], players: [{ name: 'P0' }] };
  assert.equal(UI.sea.describe(g, g.log[3], 0, 'You'), 'You built a ship (free: Diplomacy)');
  assert.match(UI.sea.rules({ scenario: 'shores' }, ['sea', 'ck']), /Road Building and Diplomacy work on ships too/);
});
test('Traders & Barbarians and Explorers & Pirates: cards taken and gold got say why', () => {
  const seen = {}, want = (k, s, re) => { seen[k] = (seen[k] || 0) + 1; assert.match(s, re); };
  const f = (e, s) => { if (e.k === 'tb.steal' && e.why) want('steal', s, /\((paid with|barbarian on|Seven|Conflict|Trade lead)/); if (e.k === 'tb.pick') want('pick', s, /\((Tournament|Calm seas|Plentiful year)\)/); if (e.k === 'tb.give') want('give', s, /Good neighbours/); if (e.k === 'ep.gold' && s) want('gold', s, /gold \((gold field|no card)/); };
  lines({ tb: { events: true } }, 3, 4, f); lines({ tb: { scenario: 'fish' } }, 2, 3, f); lines({ tb: { scenario: 'attack' } }, 2, 3, f); lines({ ep: { scenario: 's2' } }, 2, 3, f);
  for (const k of ['steal', 'pick', 'give', 'gold']) assert.ok(seen[k] > 0, JSON.stringify(seen));
});
test('the progress cards have their official names, on the same ids', () => {
  const N = { alchemy: 'Alchemy', crane: 'Crane', engineering: 'Engineering', invention: 'Invention', irrigation: 'Irrigation', medicine: 'Medicine', mining: 'Mining', roads: 'Road Building', smithing: 'Smithing', printing: 'Printing', harbor: 'Commercial Harbor', guild: 'Guild Dues', merchant: 'Merchant', fleet: 'Merchant Fleet', monoRes: 'Resource Monopoly', monoCom: 'Trade Monopoly', diplomacy: 'Diplomacy', encourage: 'Encouragement', spy: 'Espionage', intrigue: 'Intrigue', sabotage: 'Sabotage', tax: 'Taxation', treason: 'Treason', constitution: 'Constitution', wedding: 'Wedding' };
  assert.deepEqual(Object.fromEntries(Object.entries(UI.ck.cards).map(([k, v]) => [k, v.name])), N);
  assert.deepEqual(Object.keys(N).sort(), [].concat(...require('../js/x/ck.js').COUNT.map(q => Object.keys(q))).sort());
  for (const f of ['js/x/ck-ui.js', 'js/x/sea-ui.js', 'js/x/ck.js', 'tracker.html', 'js/app.js']) assert.ok(!/Market stall|Turncoat|Scaffolding|Bulk deal|Road crew|Road closed/.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')), f);
});
