// Web Worker of the look-ahead (js/own/own-look.js): plays made-up tables on with the network in every seat and says how they went.
// First message { weights: the version's name, slow } -> { ready, form }; then { job, at, S, g } -> { job, at, v, calls } or { job, at, error }.
// A game is a made-up table (own-deep.js world): nothing here ever holds the real one. slow = own-net.js's arithmetic, for a comparison.
'use strict';
(function () {
  const v = self.location.search; let ai = null;
  self.importScripts(...['../engine.js', '../adapter.js', 'own-encode.js', 'own-net.js', 'own-fast-code.js', 'own-fast.js', 'own-player.js', 'own-deep.js', 'own-expert.js'].map(f => f + v));
  self.onmessage = ev => {
    const d = ev.data;
    try {
      if (d.weights) {
        self.importScripts('../nets/expert-net-w-' + d.weights + '.js'); const W = self.CatanExpertNets[d.weights], buf = self.CatanOwnExpert.buffer(W); delete self.CatanExpertNets[d.weights];
        const net = d.slow ? self.CatanOwnNet.load(buf, { simd: true }) : self.CatanOwnFast.best(buf); ai = self.CatanOwnDeep.make(net, {}); self.postMessage({ ready: true, form: net.fast || 'own-net' }); return;
      }
      const c = ai.counter.calls, r = ai.playout(d.g.w, { me: d.S.me, notes: d.S.notes, vw: { phase: d.S.setup ? 'setup' : 'main' } }, d.g.forced, d.g.rounds ? [d.g.rounds] : [], !d.g.rounds);
      self.postMessage({ job: d.job, at: d.at, v: d.g.rounds ? r.v[0] : r.win, calls: ai.counter.calls - c });
    } catch (e) { self.postMessage({ job: d.job, at: d.at, error: String((e && e.message) || e) }); }
  };
})();
