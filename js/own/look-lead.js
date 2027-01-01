// Web Worker that leads the look-ahead (js/own/own-look.js lead): holds the network, starts the workers that play the made-up tables
// (look-worker.js) and answers the page (js/own/look-client.js). The page's thread does none of it.
// In: { id, open: { weights, workers, limits } } -> { id, ok, rate (questions a ms), form }; { id, view, seat, notes, tracker, budget, seed }
// -> { id, a, notes, looks, rate, ms }, { id, gone } (a newer question came) or { id, error }.
'use strict';
(function () {
  const v = self.location.search; let lead = null, crew = [];
  self.importScripts(...['../engine.js', '../ai.js', '../adapter.js', '../weights.js', '../expert-net.js', '../expert.js', 'own-encode.js', 'own-net.js', 'own-fast-code.js', 'own-fast.js', 'own-player.js', 'own-deep.js', 'look-clock.js', 'own-look.js', 'own-expert.js'].map(f => f + v));
  const start = o => new Promise((ok, no) => {
    const w = new Worker('look-worker.js' + v); crew.push(w); w.onerror = e => no(new Error('worker ' + (e.message || '')));
    w.onmessage = e => (e.data.error ? no(new Error(e.data.error)) : ok(w)); w.postMessage({ weights: o.weights });
  });
  async function open(o) {
    self.importScripts('../nets/expert-net-w-' + o.weights + '.js'); const buf = self.CatanOwnExpert.buffer(self.CatanExpertNets[o.weights]), net = self.CatanOwnFast.best(buf); delete self.CatanExpertNets[o.weights];
    await Promise.all(Array.from({ length: o.workers }, () => start(o)));
    for (const w of crew) w.onerror = e => self.postMessage({ broken: 'worker ' + (e.message || '') }); // later: the page goes on without the look-ahead
    lead = self.CatanOwnLook.lead(net, self.CatanOwnLook.pool(crew), { limits: o.limits, form: o.form }); return { ok: true, rate: await lead.time(), form: net.fast || 'own-net' };
  }
  self.onmessage = ev => {
    const d = ev.data;
    (d.open ? open(d.open) : lead ? lead.move(d) : Promise.reject(new Error('not open'))).then(r => self.postMessage(Object.assign({ id: d.id }, r)), e => self.postMessage({ id: d.id, error: String((e && e.message) || e) }));
  };
})();
