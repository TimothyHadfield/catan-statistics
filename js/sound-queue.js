// One sound at a time (Tim 2026-12-31: "there's certain noises that make really unpleasent sounds when you combine them
// together"). Sits in front of the shared js/fx.js, which stays as it is: every FX.play of the page comes here first.
// Of sounds wanted at the same moment the most important one plays and the others are dropped; the dice always go first and
// the best of what the roll brought follows them. While one sounds, one other may wait, up to MAX_WAIT ms.
(function (root) {
  'use strict';
  // name: [importance, how long it sounds in ms]. The lengths are those of the recipes in js/fx.js and js/x/ck-ui.js.
  const SOUND = {
    win: [9, 960], lose: [9, 1100], cheer: [9, 1160], ckRaid: [8, 420], ckHeld: [8, 400], explosion: [8, 1120], ding: [7, 820], turn: [6, 640], stamp: [6, 140], error: [6, 280],
    ckShip: [5, 320], splash: [5, 570], capture: [5, 240], cardFlip: [4, 115], miss: [4, 240], diceRoll: [4, 720], shuffle: [4, 630], cardDeal: [3, 160], cardSlide: [3, 300],
    place: [2, 100], slide: [2, 320], chip: [1, 70], tap: [0, 60],
  };
  const OTHER = [3, 600], GAP = 30, MAX_WAIT = 1300, of = n => SOUND[n] || OTHER;

  function wrap(FX, o) {
    const real = FX.play, now = (o && o.now) || (() => performance.now()), later = (o && o.later) || ((f, ms) => setTimeout(f, ms)), soon = (o && o.soon) || (f => Promise.resolve().then(f));
    let till = 0, dice = null, wait = null, batch = null, timer = 0, own = false;
    const best = (a, b) => (!a || of(b.name)[0] >= of(a.name)[0] ? b : a); // of two alike the newer one
    function start(q) { own = true; let ok; try { ok = real(q.name, q.o); } finally { own = false; } if (ok) till = now() + of(q.name)[1] + GAP; return ok; }
    function next() {
      timer = 0; if (!dice && !wait) return; if (now() < till) { arm(); return; }
      if (dice) { const q = dice; dice = null; if (now() - q.at <= MAX_WAIT) start(q); if (wait) arm(); return; }
      const q = wait; wait = null; if (now() - q.at <= MAX_WAIT) start(q);
    }
    function arm() { if (!timer) timer = later(next, Math.max(0, till - now()) + 1) || 1; }
    function flush() {
      const L = batch; batch = null;
      L.forEach(q => { if (q.name === 'diceRoll') dice = q; else wait = best(wait, q); });
      if (now() >= till) next(); else arm();
    }
    FX.play = (name, opt) => {
      if (opt && opt.force) { start({ name, o: opt }); return true; } // the test button in Settings
      if (!batch) { batch = []; soon(flush); } batch.push({ name, o: opt, at: now() }); return true;
    };
    // two sounds fx.js plays by itself, past FX.play: a button's tap and the bell of a celebration. Same recipes, silent while something sounds.
    const alone = (name, cat, recipe) => FX.define(name, k => { if (!own) { if (now() < till) return; till = now() + of(name)[1] + GAP; } recipe(k); }, cat);
    alone('tap', 'ui', k => { k.tone({ f: 900, f2: 600, dur: 0.04, vol: 0.12 }); });
    alone('ding', 'moves', k => { k.tone({ f: 1320, dur: 0.8, vol: 0.18 }); k.tone({ f: 2653, dur: 0.4, vol: 0.05 }); k.tone({ f: 3960, dur: 0.2, vol: 0.025 }); });
    return FX;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { wrap, SOUND };
  else if (root.FX) wrap(root.FX);
})(typeof window !== 'undefined' ? window : globalThis);
