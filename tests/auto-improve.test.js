// Auto improve (Tim 2026-12-31: "if you get the commodities to improve that type, it automatically pays for it at the end of
// your turn ... Make the default turned off") and why a card trades at its rate. Whole computer games, seat 0 ends its turns
// the way the page does. node --test tests/auto-improve.test.js
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { E, CG, mulberry } = require('./x-base-kit.cjs'), el = () => ({ append() {}, appendChild() {}, style: {}, set textContent(v) {} });
global.window = globalThis; global.document = { createElement: el, head: el(), documentElement: el(), body: el(), getElementById: () => null, querySelector: () => null, addEventListener() {} };
global.CatanEngine = E; const K = require('../js/x/ck.js'); require('../js/x/ck-ai.js');
const UI = {}; E.X.ui = (k, u) => { UI[k] = u; }; require('../js/x/ck-ui.js');
const PAYS = K.PAYS, view = (st, p) => ({ g: CG.seatView(st, p), seat: p, toAct: E.actors(st) });
function tools(mem, pref) { return { S: mem, mode: null, setMode(m) { this.mode = m; }, pref: (id, v) => (v === undefined ? pref[id] : (pref[id] = v)), esc: s => s, sheet() {} }; }
function play(seed, on, f) {
  const r = mulberry(seed * 77), pref = { auto: { P0: on, P1: [0, 1, 2] } }, mem = {};
  let st = E.newGame(['P0', 'P1', 'P2'].map(name => ({ name, kind: 'cpu', level: 'medium' })), { vp: 13, x: { ck: {} } }, seed);
  for (let i = 0; i < 2500 && st.phase !== 'over'; i++) {
    const p = E.actors(st)[0]; let a = CG.game.bot({ state: st }, p, r);
    if (p === 0 && st.phase === 'main' && a.t === 'ck.improve') a = { t: 'end' }; // seat 0 forgets to improve
    if (p === 0 && st.phase === 'main' && a.t === 'end') st = f(st, tools(mem, pref)); // its own End turn
    if (st.phase === 'over') break;
    if (st.phase !== 'main' && a.t === 'end') continue;
    st = E.apply(st, p, a);
  }
  return st;
}
test('End turn first pays for every lit track by the normal rules, and says each', () => {
  const seen = { bought: 0, asked: 0, two: 0 };
  for (let seed = 1; seed <= 10; seed++) for (const on of [[0, 1, 2], [2]]) play(seed, on, (st, T) => {
    let n = 0;
    for (let guard = 0; ; guard++) {
      assert.ok(guard < 20, 'never ends'); if (st.phase !== 'main') return st;
      const q = UI.ck.atEnd(view(st, 0), T); if (!q) break;
      assert.ok(q.say && !/undefined|NaN/.test(q.say), q.say);
      if (!q.do) { seen.asked++; q.then(); assert.equal(T.mode, 'ck.improve'); assert.ok(on.includes(T.S.imp.k)); assert.ok(E.legal(st, 0).filter(m => m.t === 'ck.improve' && m.k === T.S.imp.k).length > 1); continue; }
      const k = q.do.k, l = st.x.ck.lvl[0][k] + 1, kind = E.kindAt(st, PAYS[k]), had = st.players[0].res[kind]; assert.ok(on.includes(k), 'only a lit track');
      st = E.apply(st, 0, q.do); // throws if the rules refuse it
      assert.equal(st.x.ck.lvl[0][k], l); assert.equal(st.players[0].res[kind], had - l); assert.match(q.say, new RegExp(`${l}\\) for ${l} ${PAYS[k]}`)); n++; seen.bought++;
    }
    if (n > 1) seen.two++;
    if (st.phase === 'main') for (const k of on) assert.ok(E.legal(st, 0).filter(m => m.t === 'ck.improve' && m.k === k).length !== 1, 'nothing left that it could pay for');
    return st;
  });
  assert.ok(seen.bought > 40, JSON.stringify(seen)); assert.ok(seen.two > 0, JSON.stringify(seen)); assert.ok(seen.asked > 0, JSON.stringify(seen));
});
test('it is off until you light it, and each player at one device has their own', () => {
  let could = 0; const none = f => play(3, [], (st, T) => { could += E.legal(st, 0).some(m => m.t === 'ck.improve'); assert.equal(UI.ck.atEnd(view(st, 0), f(T)), null); return st; });
  none(T => T); none(T => Object.assign(T, { pref: () => undefined })); assert.ok(could > 0);
  const p = {}, T = tools({}, p), c = view(E.newGame(['Ann', 'Bo'].map(name => ({ name, kind: 'human' })), { x: { ck: {} } }, 1), 0);
  UI.ck.actions.ckAuto(c, T, '1'); assert.deepEqual(p.auto, { Ann: [1] }); UI.ck.actions.ckAuto(Object.assign({}, c, { seat: 1 }), T, '0'); UI.ck.actions.ckAuto(c, T, '1'); assert.deepEqual(p.auto, { Ann: [], Bo: [0] });
});
test('every 2:1 that no harbour explains has its true reason', () => {
  const seen = {};
  for (let seed = 1; seed <= 8; seed++) play(seed, [0, 1, 2], (st, T) => {
    for (let q; st.phase === 'main' && (q = UI.ck.atEnd(view(st, 0), T)) && q.do;) st = E.apply(st, 0, q.do); if (st.phase !== 'main') return st;
    const c = view(st, 0), P = E.portsOf(st, 0), D = st.x.ck;
    st.players[0].res.forEach((q, r) => {
      const rate = E.rate(st, 0, r), y = UI.ck.rateWhy(c, r, rate); if (rate !== 2) { assert.equal(y, null); return; } if (r < 5 && P.has(E.RES[r])) return;
      assert.ok(y, `a reason for ${r}`); seen[y] = (seen[y] || 0) + 1;
      if (y === 'your merchant') assert.ok(D.merch.p === 0 && st.hexRes[D.merch.h] === r); else if (/Fleet/.test(y)) assert.ok(D.fleet.includes(r)); else assert.ok(y === 'trade level 3' && r >= 5 && D.lvl[0][1] >= 3);
    });
    return st;
  });
  assert.ok(seen['your merchant'] && seen['trade level 3'], JSON.stringify(seen));
});
