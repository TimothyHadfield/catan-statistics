// Web Worker for the Expert computer (js/expert.js): thinks off the page's thread. The page passes the script
// versions in its URL (expert-worker.js?v=2&engine=12&ai=5.1&adapter=5&weights=3&net=1&netw=10&expert=13) so the worker loads the same files.
// Message in: { id, view (the seat view), seat, knobs, key, tracker, capMs, seed }; out: { id, a, ms, tracker } or { id, error }.
'use strict';
(function () {
  const q = new URLSearchParams(self.location.search), v = k => (q.get(k) ? '?v=' + q.get(k) : '');
  // the value net (Expert v2) when the page names it: weights.js (TrackerWeights), expert-net.js, expert-net-w.js (its weights)
  const net = q.get('net') ? ['weights.js' + v('weights'), 'expert-net.js' + v('net'), 'expert-net-w.js' + v('netw')] : [];
  self.importScripts('engine.js' + v('engine'), 'ai.js' + v('ai'), 'adapter.js' + v('adapter'), ...net, 'expert.js' + v('expert'));
  function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  self.onmessage = ev => {
    const d = ev.data || {};
    try {
      const memory = new Map(), key = (d.key || 'game') + ':' + d.seat;
      if (d.tracker) memory.set(key, d.tracker);
      const t0 = performance.now();
      const a = self.CatanExpert.decide(d.view, d.seat, mulberry(d.seed || 1), { memory, knobs: d.knobs, key: d.key || 'game', deadline: t0 + (d.capMs || 2500) });
      self.postMessage({ id: d.id, a, ms: performance.now() - t0, tracker: memory.get(key) || null });
    } catch (e) { self.postMessage({ id: d.id, error: String((e && e.message) || e) }); }
  };
})();
