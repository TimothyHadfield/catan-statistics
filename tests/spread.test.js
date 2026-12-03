// House rule "Spread resources" (Tim 2026-12-03: "make an option in settings where resources can't be
// connected in groups of 3+"): no group of 3 or more touching same-resource tiles on a random board.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');

const seats = n => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'easy' }));
// own cluster count (not the engine's), so this test also fails on code that lacks the rule
function biggest(st) {
  const adj = E.geo(st).hexAdj, res = st.hexRes, seen = res.map(() => false); let best = 0;
  res.forEach((r, i) => {
    if (seen[i] || r < 0) return;
    let size = 0; const stack = [i]; seen[i] = true;
    while (stack.length) { const h = stack.pop(); size++; adj[h].forEach(j => { if (!seen[j] && res[j] === r) { seen[j] = true; stack.push(j); } }); }
    best = Math.max(best, size);
  });
  return best;
}
const tally = st => { const c = {}; st.hexRes.forEach(r => { c[r] = (c[r] || 0) + 1; }); return c; };

for (const n of [4, 6]) {
  test(`${n} players: groups of 3+ happen without the rule`, () => {
    let big = 0; for (let s = 1; s <= 500; s++) if (biggest(E.newGame(seats(n), {}, s)) >= 3) big++;
    assert.ok(big > 50, `only ${big}/500 boards had a group of 3+`);
  });
  test(`${n} players: spread = no group of 3+ in 500 boards, same tiles`, () => {
    const plain = tally(E.newGame(seats(n), {}, 1));
    for (let s = 1; s <= 500; s++) {
      const st = E.newGame(seats(n), { spread: true }, s);
      assert.ok(biggest(st) <= 2, `seed ${s}: group of ${biggest(st)}`);
      assert.deepStrictEqual(tally(st), plain);
      assert.ok(st.hexNum.every((x, h) => (st.hexRes[h] < 0) === (x === 0)), `seed ${s}: numbers off`);
    }
  });
  test(`${n} players: spread + balanced keeps the balanced rules`, () => {
    for (let s = 1; s <= 100; s++) {
      const st = E.newGame(seats(n), { spread: true, balanced: true }, s), adj = E.geo(st).hexAdj;
      assert.ok(biggest(st) <= 1, `seed ${s}`);
      st.hexNum.forEach((x, h) => { if (x) adj[h].forEach(j => assert.notStrictEqual(st.hexNum[j], x)); });
    }
  });
}

test('spread off deals the same boards as before (seed for seed)', () => {
  for (const n of [4, 6]) for (let s = 1; s <= 20; s++) {
    const a = E.newGame(seats(n), {}, s), b = E.newGame(seats(n), { spread: false }, s);
    assert.deepStrictEqual(a.hexRes, b.hexRes);
  }
});
