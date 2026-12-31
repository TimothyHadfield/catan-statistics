// js/sound-queue.js: one sound at a time, by importance. A pretend js/fx.js and a pretend clock; the page itself: tests/x-ck-look.mjs sounds
const test = require('node:test'), assert = require('node:assert');
const { wrap, SOUND } = require('../js/sound-queue.js');

// a table with a clock of its own: play() writes down when each sound starts and ends
function table(queue = true) {
  let t = 0, id = 0; const timers = [], played = [], soons = [], R = {};
  const FX = { settings: {}, on: true, define: (name, fn) => { R[name] = fn; }, play: name => { if (!FX.on) return false; if (R[name]) { let n = 0; R[name]({ tone: () => { n++; } }); if (!n) return true; } played.push({ name, from: t, to: t + SOUND[name][1] }); return true; } };
  const own = { now: () => t, later: (f, ms) => { timers.push({ at: t + ms, f, id: ++id }); return id; }, soon: f => soons.push(f) };
  if (queue) wrap(FX, own);
  const flush = () => { while (soons.length) soons.shift()(); };
  return { FX, played, R, names: () => played.map(p => p.name), at(ms, f) { timers.push({ at: ms, f, id: ++id }); },
    run(end) { flush(); for (;;) { timers.sort((a, b) => a.at - b.at || a.id - b.id); if (!timers.length || timers[0].at > end) break; const q = timers.shift(); t = Math.max(t, q.at); q.f(); flush(); } t = end; } };
}
const overlaps = L => { const S = L.slice().sort((a, b) => a.from - b.from); let n = 0; for (let i = 1; i < S.length; i++) if (S[i].from < S[i - 1].to) n++; return n; };

// 200 rolls as the page plays them: dice and event die together, then the cards, a robber, an attack, what players build
function rolls(q, gap) {
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 200; i++) {
    const at = 100 + i * gap;
    q.at(at, () => { q.FX.play('diceRoll'); if (rnd() < 0.5) { q.FX.play('ckShip'); if (rnd() < 0.2) q.FX.play(rnd() < 0.5 ? 'ckRaid' : 'ckHeld'); } if (rnd() < 0.4) q.FX.play('cardFlip'); if (rnd() < 0.5) q.FX.play('cardDeal'); });
    q.at(at + 500, () => { if (rnd() < 0.2) q.FX.play('stamp'); }); q.at(at + 700, () => { q.FX.play('cardDeal'); });
    q.at(at + gap * 0.6, () => { const n = Math.floor(rnd() * 4); for (let k = 0; k < n; k++) q.FX.play(['chip', 'place', 'slide', 'ding', 'cardSlide'][Math.floor(rnd() * 5)]); });
  }
  q.run(200 * gap + 5000); return q;
}

test('200 rolls: never two sounds at once, at every speed, and every roll is heard', () => {
  for (const gap of [3000, 1200, 900]) {
    const q = rolls(table(), gap); assert.equal(overlaps(q.played), 0, 'gap ' + gap); assert.equal(q.names().filter(n => n === 'diceRoll').length, 200, 'gap ' + gap);
    assert.ok(overlaps(rolls(table(false), gap).played) > 200, 'the same rolls without the queue do play over each other');
  }
});
test('at the same moment the dice go first, then the most important one; the rest is dropped', () => {
  const q = table(); ['cardDeal', 'ckShip', 'diceRoll', 'ckRaid', 'cardFlip'].forEach(n => q.FX.play(n)); q.run(4000); assert.deepEqual(q.names(), ['diceRoll', 'ckRaid']);
  const w = table(); w.FX.play('chip'); w.FX.play('win'); w.run(2000); assert.deepEqual(w.names(), ['win']);
});
test('one sound may wait, not longer than a moment: it would no longer fit what is on the screen', () => {
  const q = table(); q.FX.play('win'); q.run(100); q.FX.play('chip'); q.run(200); q.FX.play('turn'); q.run(4000); assert.deepEqual(q.names(), ['win', 'turn']); assert.ok(q.played[1].from >= 960);
  const late = table(); late.FX.play('explosion'); late.run(10); late.FX.play('win'); late.run(20); late.FX.play('diceRoll'); late.run(9000); assert.deepEqual(late.names(), ['explosion', 'diceRoll']);
});
test('with the sound off nothing is held up; the Settings test button always sounds; a tap stays quiet under another sound', () => {
  const q = table(); q.FX.on = false; q.FX.play('win'); q.run(10); q.FX.on = true; q.FX.play('chip'); q.run(20); assert.deepEqual(q.names(), ['chip']);
  q.FX.play('ding', { force: true }); assert.equal(q.names().pop(), 'ding');
  let n = 0; const k = { tone: () => { n++; } }; q.R.tap(k); assert.equal(n, 0, 'fx.js plays taps by itself: silent now'); q.run(2000); q.R.tap(k); assert.equal(n, 1);
});
