// A finished 10-game Benchmark Hard series in the exact storage format the page writes (js/app.js startBench /
// benchDone -> js/bench.js finish): every move recorded, CL.track after each one, details from CL.details on the
// full state, build tag hard@5. Your seat is played by Hard (seeded), so the games are real, full-length games.
//   const F = require('./bench-fixture.cjs'); const { store, keys } = F.series({ quitDeal: 0 })
const E = require('../js/engine.js'), AI = require('../js/ai.js'), L = require('../js/gamelog.js');
const B = require('../js/bench.js');
const rngOf = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// the page's storage wrapper over a plain object of strings (= localStorage)
const memStore = (m = {}) => ({ m, get: (k, d) => (k in m ? JSON.parse(m[k]) : d), set: (k, v) => { m[k] = JSON.stringify(v); }, del: k => { delete m[k]; } });

function playOne(store, deal, opts = {}) {
  const lv = 'hard', r = rngOf(1000 + deal);
  let st = B.newGame(E, deal, lv); st.gid = 'fx' + deal;
  L.track(st);
  const actions = [];
  for (let k = 0; k < 20000 && st.phase !== 'over'; k++) {
    if (opts.quitAt && st.turns >= opts.quitAt) break;
    const p = E.actors(st)[0];
    const s = JSON.parse(JSON.stringify(st)); if (p === 0) s.players[0].level = 'hard'; // your seat: Hard's choice
    const a = AI.choose(s, p, r);
    st = E.apply(JSON.parse(JSON.stringify(st)), p, a); actions.push([p, a]); L.track(st);
  }
  const quit = st.phase !== 'over';
  store.set(B.gameKey(lv), { deal, level: lv, build: 'hard@5', st, actions });
  B.finish(store, lv, { E, st, deal, build: 'hard@5', actions, det: quit ? null : L.details(st, 0, st.lk), quit, t: 1765843200000 + deal * 3600000 });
  return st;
}
/** A whole series 1 (deals 1-10). quitDeal: that deal is quit after a few turns (counts as a loss). */
function series(o = {}) {
  const store = memStore(), finals = {};
  B.startSeries(store, 'hard');
  for (let d = 1; d <= 10; d++) finals[d] = playOne(store, d, d === o.quitDeal ? { quitAt: 6 } : {});
  return { store, finals };
}
module.exports = { series, playOne, memStore, rngOf };
