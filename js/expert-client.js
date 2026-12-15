// The page's side of the Expert computer: asks js/expert-worker.js (a Web Worker) for a move so the screen never
// freezes, and falls back to Hard when the worker is missing, fails or takes too long. The card-counting notes
// (Expert's tracker) live here, in the caller's Map, and travel to the worker with each question.
//   const XC = CatanExpertClient.make({ Expert, AI, E, worker: () => new Worker('js/expert-worker.js?v=1'), timeoutMs: 4000 });
//   XC.move(st, seat, memory, knobs).then(({ a, by, ms }) => ...)   by = 'expert' | 'hard' (fallback)
(function (root) {
  'use strict';
  function make(o) {
    const { Expert, AI } = o, timeoutMs = o.timeoutMs || 4000, capMs = o.capMs || 2500;
    let w = null, broken = false, seq = 0;
    const waiting = new Map();
    function worker() {
      if (w || broken || !o.worker) return w;
      try {
        w = o.worker();
        w.onmessage = ev => { const d = ev.data || {}, f = waiting.get(d.id); if (f) { waiting.delete(d.id); f(d); } };
        w.onerror = () => { broken = true; for (const f of waiting.values()) f({ error: 'worker error' }); waiting.clear(); };
      } catch (e) { broken = true; w = null; }
      return w;
    }
    // Hard plays the seat when Expert can't (same table, the seat counted as a Hard computer for this move)
    function hard(st, seat, rng) {
      const s = Object.assign({}, st, { players: st.players.map((P, i) => (i === seat ? Object.assign({}, P, { level: 'hard' }) : P)) });
      return AI.choose(s, seat, rng || Math.random);
    }
    function move(st, seat, memory, knobs, rng) {
      const ctx = { memory, knobs, key: o.key ? o.key(st) : 'game' };
      Expert.observe(st, seat, ctx); // the tracker follows the log on this side
      const view = Expert.seatView(st, seat), key = ctx.key + ':' + seat, t0 = Date.now();
      const ww = worker();
      if (!ww) { // no worker (old browser / Node): think here, with the time cap as a safety net
        try { return Promise.resolve({ a: Expert.decide(view, seat, rng || Math.random, Object.assign({}, ctx, { deadline: now() + capMs })), by: 'expert', ms: Date.now() - t0 }); }
        catch (e) { return Promise.resolve({ a: hard(st, seat, rng), by: 'hard', ms: Date.now() - t0, error: String(e && e.message || e) }); }
      }
      return new Promise(res => {
        const id = ++seq;
        const timer = setTimeout(() => { waiting.delete(id); res({ a: hard(st, seat, rng), by: 'hard', ms: Date.now() - t0, error: 'timeout' }); }, timeoutMs);
        waiting.set(id, d => {
          clearTimeout(timer);
          if (d.error || !d.a) { res({ a: hard(st, seat, rng), by: 'hard', ms: Date.now() - t0, error: d.error || 'no move' }); return; }
          if (d.tracker && memory) memory.set(key, d.tracker);
          res({ a: d.a, by: 'expert', ms: Date.now() - t0, think: d.ms });
        });
        try { ww.postMessage({ id, view, seat, knobs: knobs || null, key: ctx.key, tracker: memory ? memory.get(key) || null : null, capMs, seed: Math.floor(Math.random() * 2147483647) }); }
        catch (e) { waiting.delete(id); clearTimeout(timer); res({ a: hard(st, seat, rng), by: 'hard', ms: Date.now() - t0, error: 'post failed' }); }
      });
    }
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    return { move, hard, terminate() { if (w) w.terminate(); w = null; } };
  }
  const api = { make };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CatanExpertClient = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
