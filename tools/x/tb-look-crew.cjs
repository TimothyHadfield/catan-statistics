// A TEST, not on the site: tb-look.cjs with its made-up tables played by several worker_threads at once. Who gets which table is the base
// game's Master's own code (js/own/own-look.js pool), so that this could become Web Workers on a page.
//   const C = await crew(6, options);   await C.choose(next, st, seat, rng);   C.close();
'use strict';
const path = require('path'), { Worker } = require('worker_threads'), { pool } = require('../../js/own/own-look.js');
/** options = those of make(), and x: 'ep' = ep-look.cjs instead of tb-look.cjs; fault (for the test): 'order' = the first two answers of a halving change places */
async function crew(n, options, fault) {
  const threads = [], faces = await Promise.all(Array.from({ length: n }, () => new Promise((ok, no) => {
    const t = new Worker(path.join(__dirname, 'tb-look-worker.cjs'), { workerData: options }), face = { postMessage: d => t.postMessage(d), onmessage: null }; threads.push(t); t.on('error', no);
    t.on('message', d => { if (d.ready) { ok(face); return; } if (fault === 'order' && d.at < 2) d.at ^= 1; face.onmessage({ data: d }); });
  })));
  const ai = require(`./${options.x || 'tb'}-look.cjs`).make(options), p = pool(faces), busy = { ms: 0 }, run = async (S, games, until) => { const t = performance.now(), r = await p.run(S, games, until); busy.ms += performance.now() - t; return r; };
  return { ai, busy, choose: (next, st, seat, rng, ctx) => ai.chooseWith({ run }, next, st, seat, rng, ctx), close: () => Promise.all(threads.map(t => t.terminate())) };
}
module.exports = { crew };
