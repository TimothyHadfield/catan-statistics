// Web Worker for the Expert computer (js/expert.js): thinks off the page's thread. The page passes the script
// versions in its URL (expert-worker.js?v=3&engine=13&ai=5.2&adapter=5&weights=4&net=4&big=1&netw=18&expert=22) so the worker loads the same files.
// Message in: { id, view (the seat view), seat, knobs, key, tracker, capMs, seed }; out: { id, a, ms, tracker } or { id, error }.
'use strict';
(function () {
  const q = new URLSearchParams(self.location.search), v = k => (q.get(k) ? '?v=' + q.get(k) : '');
  // the value net (Expert v2) when the page names it: weights.js (TrackerWeights), expert-net.js, expert-net-w.js (its weights)
  const net = q.get('net') ? ['weights.js' + v('weights'), 'expert-net.js' + v('net'), 'expert-net-w.js' + v('netw')] : [];
  self.importScripts('engine.js' + v('engine'), 'ai.js' + v('ai'), 'adapter.js' + v('adapter'), ...net, 'expert.js' + v('expert'));
  // Benchmark vs an older Expert (js/bench.js KEPT): knobs.ver names the version. Today's code with that version's
  // net weights (js/nets/expert-net-w-<ver>.js, loaded the first time it plays); no ver or today's = the newest.
  const OLD = {};
  function expertFor(k) {
    const X = self.CatanExpert, ver = k && k.ver;
    if (!ver || ver === X.VERSION) return X;
    if (!OLD[ver]) {
      if (!/^v\d+(\.\d+)*$/.test(ver)) throw new Error('bad version ' + ver);
      self.importScripts('nets/expert-net-w-' + ver + '.js');
      const W = (self.CatanExpertNets || {})[ver];
      if (!W) throw new Error('no weights for ' + ver);
      OLD[ver] = X.make(self.CatanEngine, self.CatanAI, self.CatanGame, ver, self.CatanExpertNet, () => W);
    }
    return OLD[ver];
  }
  // the weights for 5-6 players (big=<version> in the URL): fetched the first time such a table comes up. Not there (offline) =
  // this move by the old search, and the next move asks again.
  function bigNet(view, k) {
    if (!q.get('big') || self.CatanExpertNetBigW || !(view && view.rules && view.rules.big) || expertFor(k) !== self.CatanExpert) return;
    try { self.importScripts('expert-net-big-w.js' + v('big')); } catch (e) { if (self.console) self.console.warn('Expert: 5-6 player net not loaded', String(e)); }
  }
  function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  self.onmessage = ev => {
    const d = ev.data || {};
    try {
      const memory = new Map(), key = (d.key || 'game') + ':' + d.seat;
      if (d.tracker) memory.set(key, d.tracker);
      bigNet(d.view, d.knobs);
      const t0 = performance.now();
      const a = expertFor(d.knobs).decide(d.view, d.seat, mulberry(d.seed || 1), { memory, knobs: d.knobs, key: d.key || 'game', deadline: t0 + (d.capMs || 2500) });
      self.postMessage({ id: d.id, a, ms: performance.now() - t0, tracker: memory.get(key) || null });
    } catch (e) { self.postMessage({ id: d.id, error: String((e && e.message) || e) }); }
  };
})();
