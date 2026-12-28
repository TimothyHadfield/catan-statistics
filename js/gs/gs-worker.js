// Web Worker for the browser version of Good Settler (test build, docs/gs-web-plan.md).
//   in: { load: url, simd, search: null | { calls, far, prior } (gs-search.js) }   out: { loaded: { bytes, fetchMs, startMs, bits, simd, netBytes } }
//   in: { id, view (the seat view), seat, notes }        out: { id, a, ms, questions, notes }
//   in: { id, seen: view, seat, notes }                  out: the same without a move: after every move, for the seats that aren't on turn
// notes = what the seat remembers, plain data the page keeps with the game (null at the start).
'use strict';
importScripts('../engine.js', '../adapter.js', 'gs-board.js', 'gs-encode.js', 'gs-net.js', 'gs-player.js');
let ai = null, questions = 0;
self.onmessage = async ev => {
  const d = ev.data;
  try {
    if (d.load) {
      const t0 = performance.now(), r = await fetch(d.load); if (!r.ok) throw new Error('weights: ' + r.status);
      const buf = await r.arrayBuffer(), t1 = performance.now(), net = CatanGsNet.load(buf, { simd: d.simd !== false }), t2 = performance.now(), run = net.run;
      net.run = (...a) => { questions++; return run(...a); }; 
      if (d.search) importScripts('../ai.js', '../expert.js', 'gs-search.js'); ai = d.search ? CatanGsSearch.make(net, d.search) : CatanGsPlayer.make(net);
      self.postMessage({ loaded: { bytes: buf.byteLength, fetchMs: t1 - t0, startMs: t2 - t1, bits: net.bits, simd: net.simd, netBytes: net.bytes } }); return;
    }
    const ctx = { memory: new Map(d.notes || []) }, t0 = performance.now(); questions = 0;
    let a = null; if (d.seen) ai.observe(d.seen, d.seat, ctx); else a = ai.choose(d.view, d.seat, Math.random, ctx);
    self.postMessage({ id: d.id, a, ms: performance.now() - t0, questions, notes: [...ctx.memory] });
  } catch (e) { self.postMessage({ id: d.id, error: String((e && e.message) || e) }); }
};
