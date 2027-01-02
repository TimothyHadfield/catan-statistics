// Nothing hidden is used by the look-ahead TEST for Explorers in the exact forms that are ranked (FORMS in tools/x/ep-look.cjs): the other hands,
// the unexplored tiles, the number tokens AND the random seeds are changed, and not only the move but every number behind it must stay the same.
// Each scenario in its own thread. Three planted peeks must be caught in every scenario: 1 = plays on the real table, 2 = only the real
// random seeds, 3 = only the real unexplored tiles.   EP_FORM=A,B,C  EP_LOOKS=8 (looks a scenario)
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
if (!isMainThread) {
  const { mulberry, make, nextOf, walk, hide } = require('./x-ep-look-kit.cjs'), { scen, form, fair, peeks } = workerData, out = {};
  for (const [peek, most, step] of [[0, fair, 11], [1, peeks, 23], [2, peeks, 23], [3, peeks, 23]]) {
    let last = null; const L = make({ ...form, peek, onLook: x => { last = [x.kind, x.C.map(c => [c.key, c.q]), x.q, x.b]; } }), R = out[peek] = { looks: 0, off: 0, moves: 0, kinds: {} }; L.hard.tune({ MS: 1e12 }); // the same form, only never stopped by the clock
    const ask = (s, p, k) => { last = null; L.forget(); const r = mulberry(k), m = L.choose(nextOf(s, p, r), s, p, r); return [m, last]; };
    for (let seed = 60; R.looks < most; seed++) walk(scen, 4, seed, step, (st, p, k) => {
      const a = ask(st, p, k), b = ask(hide(st, p, k), p, k); if (a[1]) { R.looks++; R.kinds[a[1][0]] = (R.kinds[a[1][0]] || 0) + 1; }
      if (JSON.stringify(a) !== JSON.stringify(b)) { R.off++; if (!peek) R.first = `${st.phase} turn ${st.turns}`; } if (JSON.stringify(a[0]) !== JSON.stringify(b[0])) R.moves++; return R.looks >= most;
    });
  }
  parentPort.postMessage(out);
} else {
  const test = require('node:test'), assert = require('node:assert'), { SCEN } = require('../tools/x/kits.cjs'), { FORMS } = require('../tools/x/ep-look.cjs'), FAIR = +process.env.EP_LOOKS || 8;
  for (const name of (process.env.EP_FORM || 'A,B,C').split(',')) test(`form ${name} uses nothing hidden: other hands, tiles, tokens and seeds, every number the same; planted peeks are caught in every scenario`, async () => {
    const all = []; for (const two of [SCEN.slice(0, 2), SCEN.slice(2, 4), SCEN.slice(4)]) all.push(...await Promise.all(two.map(scen => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { scen, form: FORMS[name], fair: FAIR, peeks: 2 } }); w.on('message', ok); w.on('error', no); }))));
    all.forEach((R, i) => { console.log(name, SCEN[i], JSON.stringify(R)); assert.strictEqual(R[0].off, 0, `${SCEN[i]}: ${R[0].off} of ${R[0].looks} looks differ, ${R[0].first}`); assert.ok(R[0].looks >= FAIR); for (const k of [1, 2, 3]) assert.ok(R[k].off > 0, `${SCEN[i]}: planted peek ${k} was not noticed`); });
  });
}
