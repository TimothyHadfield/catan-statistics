// The trade knobs of docs/expert-v4-plan.md (eighth audit), all off by default: ofr = the simulated offer search inside Expert's own
// limits, pick = no cancel just because the partner gains more, ans = a yes is checked on fresh lines and needs half a point.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js'), X = require('../js/expert.js'), AD = require('../js/adapter.js'), { mulberry } = require('./arena.js');
const plain = x => JSON.parse(JSON.stringify(x));

// one game, a knob string per seat; see(state, seat, move, ask) after every choice, ask(knobs) = the same decision with other knobs
function game(seed, knobs, see) {
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed);
  const mem = new Map();
  for (let i = 0; i < 6000 && st.phase !== 'over'; i++) {
    const p = E.actors(st)[0], s = st, ask = k => plain(X.decide(AD.seatView(s, p), p, mulberry(seed * 977 + i), { memory: mem, knobs: k })), a = ask(knobs[p]);
    see(s, p, a, ask);
    st = E.apply(st, p, a);
    for (let q = 0; q < 4; q++) X.observe(st, q, { memory: mem });
  }
  assert.strictEqual(st.phase, 'over');
}

test('ofr: at most 2 offers a turn, none twice, only 1:1, 2:1 and 1:2', () => {
  const kinds = {}; let two = 0, turn = '', made = [];
  for (let g = 0; g < 2; g++) game(8100 + g, ['b8/ofr', 'b8', 'b8', 'b8'], (st, p, a) => {
    const t = g + ':' + st.turns; if (t !== turn) { turn = t; made = []; }
    if (a.t !== 'offer' || p !== 0) return;
    const k = E.offerKey(a.give, a.get); assert.ok(!made.includes(k), 'offered twice in turn ' + t + ': ' + k);
    made.push(k); assert.ok(made.length <= 2, made.length + ' offers in turn ' + t);
    if (made.length === 2) two++;
    const kind = E.sum(a.give) + ':' + E.sum(a.get); kinds[kind] = (kinds[kind] || 0) + 1;
  });
  assert.deepStrictEqual(Object.keys(kinds).filter(k => !['1:1', '2:1', '1:2'].includes(k)), [], JSON.stringify(kinds));
  assert.ok(two > 5, 'the limit was reached: ' + two + ' turns with two offers, ' + JSON.stringify(kinds));
});

test('ofr leaves out the bigger swaps mine would offer from a lopsided hand', () => {
  let bigger = 0, ofr = 0; const small = ['1:1', '2:1', '1:2'];
  game(8301,['b8', 'b8', 'b8', 'b8'], (st, p) => {
    if (st.phase !== 'main' || st.offers || st.turns < 16 || st.turns % 3 || (bigger && ofr > 9)) return;
    const s = plain(st), R = s.players[p].res, k = st.turns % 5;
    for (let r = 0; r < 5; r++) { s.bank[r] += R[r]; R[r] = 0; }
    R[k] = Math.min(5, s.bank[k]); s.bank[k] -= R[k]; // the same table, but my hand is all one kind
    const kind = knobs => { const m = X.decide(AD.seatView(s, p), p, mulberry(st.turns), { knobs }); return m.t === 'offer' ? E.sum(m.give) + ':' + E.sum(m.get) : ''; };
    const m = kind('b8/mine'), o = kind('b8/ofr');
    if (m && !small.includes(m)) bigger++;
    if (o) { ofr++; assert.ok(small.includes(o), 'ofr offered ' + o); }
  });
  assert.ok(bigger > 0 && ofr > 0, `mine offered ${bigger} bigger swaps, ofr ${ofr} offers`);
});

test('pick only turns a cancel into a deal, ans only a yes into a no, and both happen', () => {
  let deals = 0, noes = 0, n = 0;
  for (let g = 0; g < 4; g++) game(8200 + g, ['b8', 'b8', 'b8', 'b8'], (st, p, base, ask) => {
    if (st.phase !== 'trade') return;
    if (st.offer.stage === 'ask') {
      if (!base.yes && n++ % 10) return; // a no stays a no: every tenth one is enough
      const ans = ask('b8/ans'); assert.deepStrictEqual(ask('b8/ofr/ans'), ans);
      if (base.yes && !ans.yes) noes++; else assert.deepStrictEqual(ans, plain(base));
      if (base.yes) assert.deepStrictEqual(ask('b8/pick'), plain(base));
    } else {
      const pick = ask('b8/pick'); assert.deepStrictEqual(ask('b8/ofr/ans'), pick);
      if (base.t === 'cancel' && pick.t === 'deal') deals++; else assert.deepStrictEqual(pick, plain(base));
    }
  });
  assert.ok(deals > 0 && noes > 0, `deals ${deals}, noes ${noes}`);
});
