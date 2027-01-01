// The page's side of the look-ahead (docs/look-live-plan.md): starts js/own/look-lead.js once somebody wants it, times it, and asks it for
// moves with the budget of js/own/look-clock.js. An answer that doesn't come in time, or a worker that fails, gives { error }: the caller
// (js/expert-client.js) then lets Expert v5.1 (MASTER.rest) play the move, which needs a few ms.
//   const L = CatanLookClient.make({ worker: () => new Worker('js/own/look-lead.js?v=1'), weights, limits, cores });
//   L.fit() -> Promise: is this device fast enough?   L.move({ view, seat, notes, tracker, budget }) -> Promise of { a, notes, looks } or { error }
(function (root) {
  'use strict';
  const FAST = 1, OPEN = 25000, SLACK = 700, STRIKES = 3; // FAST = questions a ms it takes for about 8 worlds a look in a full round; Tim's laptop makes 2 (docs/look-live-plan.md)
  // What Master plays with, by name: its own network, its limits on offers, its tag in the game log, and the Expert (that same network) that
  // plays what it can't. Today's Expert may change without it. form = the switch for how it thinks (own-look.js FORMS): another form needs another tag.
  const MASTER = { weights: 'v5.0', limits: [2, 99], form: 'today', tag: 'expert@v5.1-ahead/s30m', rest: 'v5.1' };
  function make(o) {
    let w = null, seq = 0, opening = null, broken = o.cores < 4 ? 'too few cores' : '', late = 0; const waiting = new Map(), me = { rest: MASTER.rest, rate: 0, moves: 0, fell: 0, last: null, looks: [] };
    const stop = why => { broken = broken || why; if (w) w.terminate(); w = null; for (const f of waiting.values()) f({ error: why }); waiting.clear(); };
    const ask = (msg, wait) => new Promise(done => {
      const id = ++seq, timer = setTimeout(() => { waiting.delete(id); done({ error: 'timeout' }); }, wait); waiting.set(id, d => { clearTimeout(timer); done(d); });
      try { w.postMessage(Object.assign({ id }, msg)); } catch (e) { waiting.delete(id); clearTimeout(timer); done({ error: 'post failed' }); }
    });
    /** Starts it (once) and says how fast it is; 0 = it can't here. */
    function open() {
      if (broken) return Promise.resolve(0); if (opening) return opening;
      try { w = o.worker(); } catch (e) { stop('no worker'); return Promise.resolve(0); }
      w.onmessage = ev => { const d = ev.data || {}; if (d.broken) { stop(d.broken); return; } const f = waiting.get(d.id); if (f) { waiting.delete(d.id); f(d); } };
      w.onerror = () => stop('worker error');
      return (opening = ask({ open: { weights: o.weights, limits: o.limits, form: o.form || MASTER.form, workers: Math.max(2, Math.min(6, Math.floor(o.cores / 2))) } }, OPEN).then(d => { if (!d.ok) stop(d.error || 'did not start'); me.form = d.form; return (me.rate = d.ok ? d.rate : 0); }));
    }
    async function move(q) {
      if (broken) return { error: broken }; if (!me.rate) { // the game began before it had started: wait a little, out of the same budget (a fixed number of worlds: until it is there)
        const t = Date.now(); let timer; await Promise.race([open(), new Promise(f => { timer = setTimeout(f, q.budget.worlds ? OPEN : 6000); })]); clearTimeout(timer); if (!me.rate) return { error: broken || 'not started yet' };
        if (!q.budget.worlds) q = Object.assign({}, q, { budget: Object.assign({}, q.budget, { left: Math.max(0, q.budget.left - (Date.now() - t)) }) });
      }
      const d = await ask(q, q.budget.free + q.budget.left + (o.slack || SLACK));
      if (d.a) { late = 0; me.moves++; me.rate = d.rate; for (const l of d.looks) me.looks.push(l); if (me.looks.length > 4000) me.looks.splice(0, 1000); return d; }
      if (d.gone) return d; me.fell++; me.last = d.error; if (d.error === 'timeout' && ++late >= STRIKES) stop('too slow'); return d; // three in a row: no more waiting for it in this visit
    }
    return Object.assign(me, { open, move, fit: () => open().then(r => r >= FAST), ok: () => !broken, close() { stop('closed'); broken = ''; opening = null; me.rate = 0; late = 0; } });
  }
  const api = { make, FAST, MASTER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CatanLookClient = api;
})(typeof window !== 'undefined' ? window : globalThis);
