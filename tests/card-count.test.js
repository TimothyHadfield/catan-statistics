// "Card counting" (js/card-count.js, Tim 2026-12-30: "this isn't just showing the user specific cards, this is just
// tracking where everything is that's confirmed"). Whole games, checked at every move from every seat against the true
// hands (tests/card-count-kit.cjs; bigger runs from the command line there), and each check seen failing on a planted mistake.
const test = require('node:test');
const assert = require('node:assert');
const { E, AI, AD, CC, broken, faults, game, mulberry, sum } = require('./card-count-kit.cjs');
const LV = ['easy', 'medium', 'hard'], ok = r => assert.deepStrictEqual(r.bad.slice(0, 5), []);

test('confirmed cards are never more than the truth, totals fit, the true hands stay possible: 3, 4 and 6 players', () => {
  const S = {};
  for (const [n, k] of [[3, 6], [4, 6], [6, 3]]) for (let i = 0; i < k; i++) ok(game({ n, levels: LV, seed: 900 + n * 20 + i, stats: S }));
  assert(S.known / S.cards > 0.8, `most cards are confirmed (${S.known / S.cards})`);
  assert.strictEqual(S.off, 0);
});
test('the same with the Expert at the table', () => {
  ok(game({ n: 4, levels: ['expert', 'hard', 'medium', 'easy'], seed: 77 }));
});
test('the Trading house rule: right in every version, and naming a price for an ask shows the cards asked for', () => {
  for (const trade of ['none', 'ask', 'open']) for (const [n, seed] of [[4, 31], [4, 32], [6, 33]]) {
    let named = 0;
    ok(game({ n, levels: trade === 'open' ? LV.concat('expert') : LV, seed, rules: { trade }, each(st, Ts) {
      const e = st.log[st.log.length - 1]; if (e.k !== 'answer') return;
      named++; Ts.forEach((T, me) => { if (me !== e.p) e.give.forEach((c, r) => assert(T.rep.players[e.p].known[r] >= c, 'the answer proves the cards')); });
    } }));
    assert(trade === 'none' ? !named : named > 0, trade + ': answers ' + named);
  }
});
test('bounds instead of worlds (as when there are too many): wider, never wrong', () => {
  const small = broken([['cap: 4000, back: 1500', 'cap: 6, back: 3']]), S = {};
  for (let i = 0; i < 4; i++) ok(game({ n: 4, levels: LV, seed: 500 + i, lib: small, stats: S }));
  ok(game({ n: 6, levels: LV, seed: 510, lib: small, stats: S }));
  assert(S.about > 100, `the bounds were really in use (${S.about})`);
});
test('looking only now and then (several moves at once) stays right', () => {
  for (const look of [3, 7, 19]) ok(game({ n: 4, levels: LV, seed: 600 + look, look }));
  ok(game({ n: 6, levels: LV, seed: 640, look: 11 }));
});

test('each check catches a planted mistake', () => {
  const caught = (swaps, re, name) => {
    const lib = broken(swaps); let hit = false;
    for (let i = 0; i < 8 && !hit; i++) { let r; try { r = game({ n: 4, levels: LV, seed: 700 + i, lib, stop: true, look: i % 2 ? 9 : 1 }); } catch (e) { hit = true; break; } hit = r.bad.some(b => re.test(b)); }
    assert(hit, 'not caught: ' + name);
  };
  caught([["for (let r = 0; r < 5; r++) { const c = A[a + f + r]; if (c && !C.add", "for (let r = 0, one = 0; r < 5; r++) { const c = one ? 0 : A[a + f + r]; if (c) one = 1; if (c && !C.add"]], /false confirmed|did not fit|true hands/, 'steal');
  caught([['for (let x = 0; x <= most; x++) {', 'for (let x = most; x >= most; x--) {']], /false confirmed|did not fit|true hands/, 'discard');
  caught([["if (sum(v)) H.change(S, q, v)", "if (sum(v) && q !== 1) H.change(S, q, v)"]], /did not fit/, 'a roll not booked');
  caught([["if (x < lo[c]) lo[c] = x;", "if (x > lo[c] || lo[c] === 99) lo[c] = x;"]], /false confirmed/, 'the most taken for certain');
  caught([["L[k] -= pl[k] || 0", "L[k] -= 0"]], /development/, 'played cards not taken off');
});

// every hidden thing changed for something else this seat can't tell apart: the report must be the same
test('no peeking: other hands, decks and stolen cards swapped behind the back change nothing', () => {
  for (const seed of [41, 42]) {
    const B = [0, 1, 2, 3].map(() => CC.create()), R = mulberry(seed); let n = 0;
    ok(game({ n: 4, levels: LV, seed, each(st, Ts) {
      for (let me = 0; me < 4; me++) {
        const f = JSON.parse(JSON.stringify(st)), pool = [];
        f.players.forEach((P, q) => { if (q !== me) P.res.forEach((k, r) => { for (let i = 0; i < k; i++) pool.push(r); }); });
        for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
        f.players.forEach((P, q) => { if (q === me) return; const k = sum(P.res); P.res = [0, 0, 0, 0, 0]; pool.splice(0, k).forEach(r => { P.res[r]++; }); });
        const devs = f.deck.concat(...f.players.map((P, q) => (q === me ? [] : P.dev))).reverse(); f.players.forEach((P, q) => { if (q !== me) P.dev = devs.splice(0, P.dev.length); }); f.deck = devs;
        f.log.forEach(e => { if (e.k === 'robber' && e.from >= 0 && e.p !== me && e.from !== me && e.r >= 0) e.r = (e.r + 1) % 5; });
        assert.deepStrictEqual(CC.observe(B[me], AD.seatView(f, me), me), Ts[me].rep); n++; // Ts = the counters that saw the real game
      }
    } }));
    assert(n > 400);
  }
});
test('the state itself (true hands) is not what it reads: it gets the seat\'s view, where they are only numbers', () => {
  const st = game({ n: 4, levels: LV, seed: 5 }).st, v = AD.seatView(Object.assign({}, st, { phase: 'main' }), 1);
  v.players.forEach((P, q) => assert.strictEqual(Array.isArray(P.res), q === 1));
});

test('undo: going back and playing on differently', () => {
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: LV[i % 3] })), { board: 'random' }, 12);
  const r = mulberry(12), T = CC.create(), old = [], copy = x => JSON.parse(JSON.stringify(x)); let undone = 0;
  for (let k = 0; st.phase !== 'over'; k++) {
    const p = E.actors(st)[0]; old.push(copy(st)); st = E.apply(st, p, AI.choose(st, p, r)); // (apply changes st itself)
    if (k % 23 === 22) { const i = old.length - 1 - (k % 5); st = old[i]; old.length = i; undone++; }
    assert.deepStrictEqual(faults(st, 0, CC.observe(T, AD.seatView(st, 0), 0), T, CC), []); assert(!T.off);
  }
  assert(undone > 5);
});

// a game in the middle: st and the tracker of seat 0
function middle(seed, turns = 30) {
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'medium' })), { board: 'random' }, seed); const r = mulberry(seed), T = CC.create();
  while (st.turns < turns) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); CC.observe(T, AD.seatView(st, 0), 0); }
  return { st, T, r };
}
test('joining late (the log no longer goes back to the start): mystery cards, then more and more known', () => {
  const { st: s0, r } = middle(8); let st = s0; const T = CC.create(), first = CC.observe(T, AD.seatView(st, 0), 0);
  assert.deepStrictEqual(faults(st, 0, first, T, CC), []);
  assert(first.players.some(R => R && R.mystery));
  let k0 = 0, all = 0;
  while (st.phase !== 'over') { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); const rep = CC.observe(T, AD.seatView(st, 0), 0); assert.deepStrictEqual(faults(st, 0, rep, T, CC), []); all++; if (rep.players.filter(Boolean).reduce((a, R) => a + R.mystery, 0) <= 3) k0++; }
  assert(k0 > all / 4, `it caught up (${k0} of ${all})`);
});
test('saved and loaded, it goes on as if nothing happened', () => {
  const { st: s0, T, r } = middle(9); let st = s0; const U = CC.load(JSON.parse(JSON.stringify(CC.save(T))));
  for (let i = 0; i < 60 && st.phase !== 'over'; i++) {
    const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r));
    const a = CC.observe(T, AD.seatView(st, 0), 0), b = CC.observe(U, AD.seatView(st, 0), 0);
    assert.deepStrictEqual(b.players.map(R => R && [R.known, R.mystery, R.kinds.map(k => k.r).sort()]), a.players.map(R => R && [R.known, R.mystery, R.kinds.map(k => k.r).sort()]));
  }
});
test('junk in the saved notes = a new start', () => { for (const o of [null, {}, { v: 1 }, { v: 1, bank: [1, 2, 3, 4, 5], a: '', w: [] }]) assert.doesNotThrow(() => { const { st } = middle(10, 6); const T = CC.load(o); assert.deepStrictEqual(faults(st, 0, CC.observe(T, AD.seatView(st, 0), 0), T, CC), []); }); });
test('a log entry it does not know: everything a mystery, nothing falsely confirmed', () => {
  const { st, T } = middle(11), v = AD.seatView(st, 0); v.log = v.log.concat({ k: 'someday', p: 1, n: v.log[v.log.length - 1].n + 1 });
  const before = CC.observe(CC.load(CC.save(T)), AD.seatView(st, 0), 0), rep = CC.observe(T, v, 0);
  assert.deepStrictEqual(faults(st, 0, rep, T, CC), []);
  assert(sum(rep.players.map(R => (R ? sum(R.known) : 0))) <= sum(before.players.map(R => (R ? sum(R.known) : 0))));
});
test('online, my own hand a moment behind the table: mystery for that look, then right again', () => {
  const { st: s0, T, r } = middle(13, 5); let st = s0, prev = s0, behind = 0;
  for (let i = 0; i < 150 && st.phase !== 'over'; i++) {
    const p = E.actors(st)[0]; prev = JSON.parse(JSON.stringify(st)); st = E.apply(st, p, AI.choose(st, p, r));
    const v = AD.seatView(st, 0); if (JSON.stringify(prev.players[0].res) !== JSON.stringify(st.players[0].res)) {
      v.players[0].res = prev.players[0].res.slice(); const rep = CC.observe(T, v, 0); behind++;
      rep.players.forEach((R, q) => { if (R) R.known.forEach((k, c) => assert(k <= st.players[q].res[c], 'false confirmed while behind')); });
    }
    assert.deepStrictEqual(faults(st, 0, CC.observe(T, AD.seatView(st, 0), 0), T, CC), []); assert(!T.off);
  }
  assert(behind > 5);
});
test('a first look with my hand a moment behind heals on the next one', () => {
  const { st } = middle(15), v = AD.seatView(st, 0), T = CC.create(), a = v.players[0].res.findIndex(x => x > 0), b = v.players[0].res.findIndex((x, r) => r !== a && v.bank[r] < 19);
  v.players[0].res[a]--; v.players[0].res[b]++; CC.observe(T, v, 0);
  assert.deepStrictEqual(faults(st, 0, CC.observe(T, AD.seatView(st, 0), 0), T, CC), []); assert(!T.off);
});
test('an expansion game is left alone', () => { const { st } = middle(14, 4), v = AD.seatView(st, 0); v.x = { on: ['ck'] }; assert.strictEqual(CC.observe(CC.create(), v, 0), null); });
